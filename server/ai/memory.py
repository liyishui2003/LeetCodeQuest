# -*- coding: utf-8 -*-
"""
memory.py — 记忆层
职责：
  · SESSION_MEMORY  — 进程内会话历史（按 session_id 隔离）
  · MemoryIndex     — 跨会话持久化画像（HTTP → Express → SQLite），带 TTL 缓存
  · Microcompact    — 工具结果写入时压缩（< 20 token/条）
  · distill_session_memory — 每次提交后异步蒸馏为结构化记忆
"""

import json
import re
import time as _time
import urllib.parse
import urllib.request
from collections import defaultdict
from typing import Any, Dict, List, Optional

from config import (
    MAX_HISTORY_TURNS, MEMORY_CACHE_TTL, EXPRESS_BASE,
    LANG_DETECT_RULES, SLUG_TAG_RULES, ERROR_LABEL_MAP,
)

# ── 进程内会话存储 ────────────────────────────────────────────
SESSION_MEMORY: Dict[str, List[dict]] = defaultdict(list)

# ── MemoryIndex 进程缓存 ──────────────────────────────────────
_MEMORY_CACHE: Dict[str, Any] = {}


# ══════════════════════════════════════════════════════════════
# HTTP 工具（轻量，stdlib only）
# ══════════════════════════════════════════════════════════════

def _http_get(url: str, timeout: int = 3) -> Optional[dict]:
    """带超时的 GET，失败返回 None"""
    try:
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        print(f"[Memory] HTTP GET 失败 {url}: {e}")
        return None


def _http_post(url: str, body: dict, timeout: int = 3) -> Optional[dict]:
    """带超时的 POST，失败返回 None"""
    try:
        data = json.dumps(body).encode("utf-8")
        req = urllib.request.Request(
            url, data=data,
            headers={"Content-Type": "application/json", "Accept": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        print(f"[Memory] HTTP POST 失败 {url}: {e}")
        return None


# ══════════════════════════════════════════════════════════════
# MemoryIndex — 轻量用户画像索引，始终注入 system prompt
# ══════════════════════════════════════════════════════════════

def load_user_memory_index() -> str:
    """
    加载用户画像索引（对应 ClaudeCode MEMORY.md 始终加载策略）。
    控制在 200 token 以内；带 TTL 缓存避免每请求都 HTTP 调用。
    """
    now = _time.time()
    cached = _MEMORY_CACHE.get("memory_index")
    if cached and now - cached["ts"] < MEMORY_CACHE_TTL:
        return cached["text"]

    data = _http_get(f"{EXPRESS_BASE}/api/memory/index")
    text = data.get("index_text", "") if data else ""

    _MEMORY_CACHE["memory_index"] = {"text": text, "ts": now}
    print(f"[Memory] 索引加载: {text[:80]}{'...' if len(text) > 80 else ''}")
    return text


def invalidate_memory_cache():
    """写入记忆后主动清除缓存，下次请求重新拉取"""
    _MEMORY_CACHE.pop("memory_index", None)


# ══════════════════════════════════════════════════════════════
# 会话历史 CRUD
# ══════════════════════════════════════════════════════════════

def get_session_history(session_id: str) -> List[dict]:
    """获取会话历史，自动裁剪到最近 MAX_HISTORY_TURNS 轮"""
    history = SESSION_MEMORY[session_id]
    if len(history) > MAX_HISTORY_TURNS * 2:
        system_msgs = [m for m in history if m["role"] == "system"]
        other_msgs  = [m for m in history if m["role"] != "system"]
        SESSION_MEMORY[session_id] = system_msgs + other_msgs[-(MAX_HISTORY_TURNS * 2):]
    return SESSION_MEMORY[session_id]


def add_to_session(session_id: str, role: str, content: str, extra: dict = None):
    """向会话历史追加一条消息"""
    msg = {"role": role, "content": content}
    if extra:
        msg.update(extra)
    SESSION_MEMORY[session_id].append(msg)


def clear_session(session_id: str):
    """清空指定 session 的记忆"""
    SESSION_MEMORY[session_id] = []


# ══════════════════════════════════════════════════════════════
# Microcompact — 工具结果写入时压缩（< 20 token/条）
# ══════════════════════════════════════════════════════════════

_TOOL_COMPACTORS = {
    "analyze_complexity":
        lambda r: f"复杂度: {r.get('time_complexity','?')} / {r.get('space_complexity','?')}",
    "check_edge_cases":
        lambda r: (f"边界覆盖: {r['score']}，缺失: {', '.join(r['missing'][:2])}"
                   if r.get("missing") else f"边界覆盖: {r.get('score','?')} [OK]"),
    "search_knowledge_base":
        lambda r: (f"知识库命中: {', '.join(d['title'] for d in r['docs'][:2] if d.get('title'))}"
                   if r.get("docs") else "知识库: 无命中"),
    "get_user_error_pattern":
        lambda r: "错误记录: 首次" if "暂无" in r.get("pattern","") else f"历史错误: {r['pattern'][:50]}",
}


def microcompact_tool_result(tool_name: str, result: dict) -> str:
    """写入时压缩工具结果，只保留 AI 下一轮推理实际需要的最小字段。"""
    compactor = _TOOL_COMPACTORS.get(tool_name)
    return compactor(result) if compactor else json.dumps(result, ensure_ascii=False)[:60]


# ══════════════════════════════════════════════════════════════
# build_history_context — Microcompact Filter-on-Read
# ══════════════════════════════════════════════════════════════

_HISTORY_ROLE_HANDLERS = {
    "system": lambda content, pending: (pending, None),
    "tool_result": lambda content, pending: (pending + [content], None),
    "assistant": lambda content, pending: (
        [],
        f"【AI】{content[:150]}..." + (f"（工具: {' | '.join(pending)}）" if pending else ""),
    ),
    "user": lambda content, pending: (
        [],
        f"【用户】{content[:100]}",
    ),
}


def build_history_context(session_id: str) -> str:
    """
    格式化会话历史为 LLM 上下文。
    工具摘要（已在写入时压缩）合并为括注附在 AI 回复后，不单独占行。
    最多保留最近 6 条用户/AI 对话。
    """
    history = get_session_history(session_id)
    if not history:
        return ""

    lines: List[str] = []
    pending: List[str] = []

    for msg in history:
        handler = _HISTORY_ROLE_HANDLERS.get(msg["role"])
        if handler is None:
            continue
        pending, line = handler(msg["content"], pending)
        if line:
            lines.append(line)

    return "\n".join(lines[-6:]) if lines else ""


# ══════════════════════════════════════════════════════════════
# distill_session_memory — 每次提交后异步蒸馏持久化记忆
# ══════════════════════════════════════════════════════════════

def distill_session_memory(
    session_id: str,
    problem_slug: str,
    is_pass: bool,
    error_type: str,
    code: str,
    tags: str = "",
) -> None:
    """
    将本轮对话归纳为结构化记忆写入 Express/SQLite。
    对应 ClaudeCode Session Memory 蒸馏策略（简化版：每次提交后执行）。
    写入三类记忆：habit / mastery / error_pattern
    """
    if not problem_slug:
        return

    memories: List[dict] = []

    # ── 1. habit：从代码推断偏好语言 ─────────────────────────
    detected_lang = "python3"
    for pattern, lang in LANG_DETECT_RULES:
        if re.search(pattern, code):
            detected_lang = lang
            break

    memories.append({
        "memory_type":  "habit",
        "memory_key":   "preferred_lang",
        "memory_value": json.dumps({"lang": detected_lang, "summary": detected_lang},
                                   ensure_ascii=False),
        "confidence":   0.8,
    })

    # ── 2. mastery / error_pattern：按题目标签分类 ───────────
    tag_list = [t.strip() for t in tags.split(",") if t.strip()] if tags else []
    if not tag_list:
        slug_lower = problem_slug.lower()
        for keyword, tag in SLUG_TAG_RULES:
            if keyword in slug_lower:
                tag_list = [tag]
                break

    _MEMORY_TYPES = {
        True:  ("mastery",      0.9, lambda: {"tag": tag, "example_slug": problem_slug, "summary": f"掌握 {tag}（{problem_slug}）"}),
        False: ("error_pattern", 0.85, lambda: {"tag": tag, "error_type": error_type, "summary": f"{tag} - {ERROR_LABEL_MAP.get(error_type, error_type)}", "example_slug": problem_slug}),
    }
    for tag in tag_list[:2]:
        mem_type, conf, val_fn = _MEMORY_TYPES[is_pass]
        memories.append({
            "memory_type": mem_type, "memory_key": tag,
            "memory_value": json.dumps(val_fn(), ensure_ascii=False),
            "confidence": conf,
        })

    if not memories:
        return

    result = _http_post(f"{EXPRESS_BASE}/api/memory/batch-upsert", {"memories": memories})
    if result and result.get("ok"):
        invalidate_memory_cache()
        print(f"[Memory] 蒸馏完成，写入 {len(memories)} 条（{problem_slug}）")
    else:
        print(f"[Memory] 蒸馏写入失败（{problem_slug}）")
