# -*- coding: utf-8 -*-
"""
tools.py — Tool Use 层
职责：
  · 4 个工具函数实现（复杂度分析、边界检测、知识库检索、错误模式）
  · AVAILABLE_TOOLS 注册表（从 skills/*.yaml 加载，硬编码兜底）
  · execute_tool 统一分发器
"""

import json
import os
import re
import urllib.parse
import urllib.request
from collections import Counter
from typing import Any, Dict, List, Optional

import rag as _rag
from config import (
    BASE_DIR, SKILLS_DIR, YAML_AVAILABLE, _yaml,
    STYLE_FUNC_MAX_LINES, STYLE_MAX_NESTING, STYLE_SCORE_PER_ISSUE,
    STYLE_SCORE_MAX, STYLE_GRADE_A_MIN, STYLE_GRADE_B_MIN,
)
from memory import SESSION_MEMORY

# ══════════════════════════════════════════════════════════════
# AVAILABLE_TOOLS — 从 skills/ YAML 加载，硬编码兜底
# ══════════════════════════════════════════════════════════════

_SKILLS_FALLBACK: Dict[str, dict] = {
    "analyze_complexity": {
        "name": "analyze_complexity",
        "description": "静态分析代码的时间和空间复杂度，基于 AST 解析循环嵌套层数",
        "parameters": ["code", "language"],
    },
    "check_edge_cases": {
        "name": "check_edge_cases",
        "description": "检测代码中边界条件的覆盖情况，如空输入、负数、溢出等",
        "parameters": ["code"],
    },
    "search_knowledge_base": {
        "name": "search_knowledge_base",
        "description": "在算法知识库中检索相关模式，获取参考解题思路",
        "parameters": ["query"],
    },
    "get_user_error_pattern": {
        "name": "get_user_error_pattern",
        "description": "分析用户历史错误记录，找出反复出现的错误类型",
        "parameters": ["problem_slug"],
    },
}

_SKILL_YAML_FILES = ["complexity-analyzer", "edge-case-checker"]


def _load_skills_from_yaml() -> dict:
    if not YAML_AVAILABLE or not os.path.isdir(SKILLS_DIR):
        return _SKILLS_FALLBACK.copy()
    result = _SKILLS_FALLBACK.copy()
    for fname in _SKILL_YAML_FILES:
        path = os.path.join(SKILLS_DIR, f"{fname}.yaml")
        if not os.path.exists(path):
            continue
        try:
            with open(path, "r", encoding="utf-8") as f:
                cfg = _yaml.safe_load(f)
            tool_name = cfg.get("name")
            if not tool_name:
                continue
            params_raw = cfg.get("parameters", [])
            params = [p["name"] if isinstance(p, dict) else str(p) for p in params_raw]
            result[tool_name] = {
                "name":        tool_name,
                "description": cfg.get("description",
                                       result.get(tool_name, {}).get("description", "")),
                "parameters":  params or result.get(tool_name, {}).get("parameters", []),
            }
            print(f"[Skill] [OK] 从 YAML 加载: {fname}.yaml -> tool={tool_name}")
        except Exception as e:
            print(f"[Skill] [WARN] 加载 {fname}.yaml 失败: {e}，保留硬编码")
    return result


AVAILABLE_TOOLS = _load_skills_from_yaml()


# ══════════════════════════════════════════════════════════════
# 工具函数实现
# ══════════════════════════════════════════════════════════════

def tool_analyze_complexity(code: str, language: str = "python3") -> dict:
    """工具1：静态分析时间/空间复杂度（循环嵌套层数推断）"""
    result = {
        "tool": "analyze_complexity",
        "time_complexity": "O(?)", "space_complexity": "O(?)",
        "loop_depth": 0, "uses_hash": False, "uses_recursion": False, "details": "",
    }
    try:
        for_count   = len(re.findall(r'\bfor\b', code))
        while_count = len(re.findall(r'\bwhile\b', code))
        loop_total  = for_count + while_count

        func_names     = re.findall(r'def\s+(\w+)\s*\(', code)
        uses_recursion = any(len(re.findall(rf'\b{fn}\s*\(', code)) > 1 for fn in func_names)
        uses_hash      = bool(re.search(
            r'\bdict\b|\{\}|\bset\b|\bdefaultdict\b|HashMap|unordered_map|HashSet', code))

        _COMPLEXITY_RULES = [
            (lambda: loop_total == 0 and not uses_recursion, "O(1)"),
            (lambda: loop_total == 1 and not uses_recursion, "O(n)"),
            (lambda: loop_total == 2, lambda: "O(n²)" if re.search(r'for.*\n.*for|while.*\n.*for|for.*\n.*while', code, re.DOTALL) else "O(n)"),
            (lambda: loop_total >= 3, "O(n²) ~ O(n³)"),
            (lambda: uses_recursion, "O(2ⁿ) 待确认（递归）"),
        ]
        time_c = "O(n log n) 待确认"
        for cond, val in _COMPLEXITY_RULES:
            if cond():
                time_c = val() if callable(val) else val
                break

        space_c = "O(n)" if uses_hash else "O(1)"
        if uses_recursion:
            space_c = "O(n)（递归栈）"

        result.update({
            "time_complexity": time_c, "space_complexity": space_c,
            "loop_depth": loop_total, "uses_hash": uses_hash, "uses_recursion": uses_recursion,
            "details": (
                f"检测到 {for_count} 个 for 循环，{while_count} 个 while 循环"
                + ("，含哈希结构" if uses_hash else "")
                + ("，含递归调用" if uses_recursion else "")
            ),
        })
    except Exception as e:
        result["details"] = f"分析异常: {str(e)}"
    return result


def tool_check_edge_cases(code: str) -> dict:
    """工具2：检测边界条件覆盖情况"""
    checks = {
        "empty_input":     bool(re.search(r'len\s*\(\s*\w+\s*\)\s*==\s*0|not\s+\w+|isEmpty|\.length\s*==\s*0|== null|is None', code)),
        "negative_numbers":bool(re.search(r'<\s*0|>=\s*0|abs\s*\(|Math\.abs|negative', code)),
        "single_element":  bool(re.search(r'len\s*\(\s*\w+\s*\)\s*==\s*1|length\s*==\s*1|== 1', code)),
        "overflow_guard":  bool(re.search(r'INT_MAX|Integer\.MAX|Long\.|2\s*\*\*\s*31|overflow', code)),
        "null_check":      bool(re.search(r'is None|is not None|!= null|== null|if\s+not\s+\w+|if\s+\w+\s+is', code)),
    }
    covered = [k for k, v in checks.items() if v]
    missing = [k for k, v in checks.items() if not v]
    return {
        "tool": "check_edge_cases",
        "covered": covered, "missing": missing,
        "score": f"{len(covered)}/{len(checks)}",
        "suggestion": (
            f"边界检查覆盖 {len(covered)}/{len(checks)}。"
            + (f"建议补充：{', '.join(missing[:2])}" if missing else "边界处理较完整！")
        ),
    }


def tool_search_knowledge_base(query: str) -> dict:
    """工具3：RAG Hybrid Search 知识库检索"""
    records = _rag.KB_RECORDS if _rag.KB_RECORDS is not None else _rag.FALLBACK_KB
    api_key = _rag.KB_API_KEY
    try:
        results  = _rag.search_kb(query, records, api_key, top_k=2)
        has_vec  = bool(api_key and any(r.get("embedding") for r in records))
        has_bm25 = _rag.BM25_AVAILABLE and _rag._BM25_INDEX is not None
        mode = ("hybrid" if has_vec and has_bm25
                else "vector" if has_vec
                else "bm25"   if has_bm25
                else "fallback" if records is _rag.FALLBACK_KB
                else "keyword")
        docs = [{
            "title":     rec.get("title", ""),
            "relevance": round(max(0.0, min(1.0, float(sim))), 2),
            "tags":      rec.get("tags", ""),
            "content":   rec.get("content", "")[:300],
        } for sim, rec in results]
        return {
            "tool": "search_knowledge_base", "mode": mode, "docs": docs,
            "summary": f"检索到 {len(docs)} 条相关知识（{mode} 模式）",
        }
    except Exception as e:
        return {"tool": "search_knowledge_base", "mode": "error", "docs": [],
                "summary": f"知识库检索失败: {str(e)}"}


def tool_get_user_error_pattern(problem_slug: str) -> dict:
    """工具4：读取历史错误模式（HTTP → Express，降级内存扫描）"""
    url = (f"{os.getenv('EXPRESS_BASE_URL', 'http://localhost:3001')}"
           f"/api/error-patterns?slug={urllib.parse.quote(problem_slug)}")
    data = None
    try:
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=3) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        print(f"[ErrorPattern] HTTP 调用失败，降级内存扫描: {e}")

    if data is not None:
        top_errors = data.get("top_errors", [])
        if not top_errors:
            return {"tool": "get_user_error_pattern", "problem_slug": problem_slug,
                    "pattern": "暂无历史错误记录", "top_errors": [], "same_tag_errors": [],
                    "advice": "这是首次遇到此类题目，请继续积累。"}
        top = top_errors[0]
        same_tag_errors = data.get("same_tag_errors", [])
        note = f"同类题目常见问题：{same_tag_errors[0][:60]}" if same_tag_errors else ""
        total = data.get("total_errors", 0)
        return {
            "tool": "get_user_error_pattern", "problem_slug": problem_slug,
            "pattern": f"高频错误：{top['type']}（出现{top['count']}次，共{total}次失败）",
            "top_errors": top_errors, "same_tag_errors": same_tag_errors,
            "advice": f"你在此题上多次遇到 {top['type']}，建议重点检查。{note}",
        }

    # 降级：扫描内存会话
    error_types = [
        msg["error_type"]
        for history in SESSION_MEMORY.values()
        for msg in history
        if msg.get("role") == "tool_result" and "error_type" in msg
    ]
    counter = Counter(error_types).most_common(3)
    if not counter:
        return {"tool": "get_user_error_pattern", "problem_slug": problem_slug,
                "pattern": "暂无历史错误记录", "top_errors": [], "same_tag_errors": [],
                "advice": "这是首次分析，请继续刷题积累数据。"}
    return {
        "tool": "get_user_error_pattern", "problem_slug": problem_slug,
        "pattern": f"高频错误：{counter[0][0]}（出现{counter[0][1]}次）",
        "top_errors": [{"type": t, "count": c} for t, c in counter],
        "same_tag_errors": [],
        "advice": f"注意：你在此类题目中多次遇到 {counter[0][0]}，建议重点检查。",
    }


def tool_check_style(code: str, language: str = "python3") -> dict:
    """工具5：AC 后代码风格静态审查（命名/魔法数字/空格/函数长度/嵌套深度）"""
    issues: List[str] = []
    suggestions: List[str] = []

    lines = code.split("\n")
    non_empty = [l for l in lines if l.strip()]

    # ── 1. 单字母变量名（排除约定俗成的循环变量 i j k n m r c x y z）────
    ALLOWED_SINGLE = set("ijknmrczxy")  # 约定俗成的循环变量
    bad_names = set()
    for m in re.finditer(r'\b([a-zA-Z])\s*=(?!=)', code):
        ch = m.group(1).lower()
        if ch not in ALLOWED_SINGLE:
            bad_names.add(m.group(1))
    if bad_names:
        issues.append(f"单字母变量名: {', '.join(sorted(bad_names)[:3])}")
        suggestions.append("给变量起有语义的名字（如 result、stack、left）")

    # ── 2. 魔法数字（排除 0 1 -1 2）────────────────────────────────────────
    magic = set()
    for m in re.finditer(r'(?<![.\w])(\d{2,}|\b[3-9]\b)(?![.\w])', code):
        val = m.group(1)
        # 排除数组索引 [0] [1]，排除字符串内，以及行注释
        line_text = code[max(0, code.rfind('\n', 0, m.start())):m.end()]
        if '#' in line_text.split(m.group(1))[0]:
            continue
        magic.add(val)
    magic = sorted(magic)[:3]
    if magic:
        issues.append(f"魔法数字: {', '.join(magic)}")
        suggestions.append("将特殊数值提取为有意义的常量（如 MAX_SIZE = 100）")

    # ── 3. 运算符空格缺失（= += -= 前后无空格）──────────────────────────────
    spacing_bad = bool(re.search(r'[a-zA-Z0-9_][+\-*/%]=[a-zA-Z0-9_"\']', code))
    spacing_bad = spacing_bad or bool(re.search(r'[a-zA-Z0-9_"\']==[a-zA-Z0-9_"\']', code))
    if spacing_bad:
        issues.append("运算符周围缺少空格")
        suggestions.append("运算符两侧加空格（如 a += 1，而非 a+=1）")

    # ── 4. 函数体过长（单个函数超 30 行）────────────────────────────────────
    func_starts = [i for i, l in enumerate(lines) if re.match(r'\s*def\s+\w+', l)]
    for idx, start in enumerate(func_starts):
        end = func_starts[idx + 1] if idx + 1 < len(func_starts) else len(lines)
        func_lines = [l for l in lines[start:end] if l.strip()]
        if len(func_lines) > STYLE_FUNC_MAX_LINES:
            name_m = re.search(r'def\s+(\w+)', lines[start])
            fname = name_m.group(1) if name_m else "函数"
            issues.append(f"函数 {fname} 过长（{len(func_lines)} 行）")
            suggestions.append(f"将 {fname} 拆分为更小的子函数（建议 ≤ 25 行）")

    # ── 5. 嵌套深度过深（缩进超 4 层，python 以 4 空格为 1 层）──────────────
    max_depth = 0
    for line in non_empty:
        indent = len(line) - len(line.lstrip())
        depth = indent // 4
        if depth > max_depth:
            max_depth = depth
    if max_depth > STYLE_MAX_NESTING:
        issues.append(f"嵌套深度 {max_depth} 层，超过建议上限")
        suggestions.append("考虑提前 return / 提取子函数来降低嵌套深度")

    score = max(0, STYLE_SCORE_MAX - len(issues) * STYLE_SCORE_PER_ISSUE)
    grade = "A" if score >= STYLE_GRADE_A_MIN else "B" if score >= STYLE_GRADE_B_MIN else "C"

    return {
        "tool": "check_style",
        "score": score,
        "grade": grade,
        "issues": issues,
        "suggestions": suggestions,
        "summary": (
            f"风格评分 {score}/100 ({grade})" if not issues
            else f"风格评分 {score}/100 ({grade})，发现 {len(issues)} 处问题"
        ),
    }


# ══════════════════════════════════════════════════════════════
# 工具分发器
# ══════════════════════════════════════════════════════════════

def execute_tool(tool_name: str, params: dict) -> dict:
    dispatch = {
        "analyze_complexity":    lambda: tool_analyze_complexity(
            params.get("code", ""), params.get("language", "python3")),
        "check_edge_cases":      lambda: tool_check_edge_cases(params.get("code", "")),
        "search_knowledge_base": lambda: tool_search_knowledge_base(params.get("query", "")),
        "get_user_error_pattern":lambda: tool_get_user_error_pattern(params.get("problem_slug", "")),
        "check_style":           lambda: tool_check_style(
            params.get("code", ""), params.get("language", "python3")),
    }
    fn = dispatch.get(tool_name)
    return fn() if fn else {"tool": tool_name, "error": f"未知工具: {tool_name}"}
