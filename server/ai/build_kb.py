#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
LeetCodeQuest — 算法知识库构建脚本（RAG Step 1）
════════════════════════════════════════════════════════
功能：
  1. 从 server/leetcode.db 读取全部题目（slug、title、tags、description、follow_up）
  2. 对每道题调用 Qwen 生成结构化知识文档（思路 + 常见错误 + 模板片段）
  3. 对每条文档调用 DashScope text_embedding_v1 生成向量
  4. 保存到 server/ai/kb_vectors.json

使用方式：
  cd server/ai
  python build_kb.py [--dry-run] [--limit N] [--from-id N]

参数：
  --dry-run   只读取题目、打印结构，不调用 API（用于测试）
  --limit N   只处理前 N 道题（默认全部）
  --from-id N 从题目 id >= N 开始处理（断点续传）
  --force     即使 kb_vectors.json 已有该 slug 的记录，也重新生成

注意：
  - 需要 DASHSCOPE_API_KEY 环境变量（或 server/.env 文件中配置）
  - 每道题需要 2 次 API 调用（LLM + Embedding），约 0.5 秒/题
  - 50 道题约需 5-10 分钟，产生约 200-400KB 的 kb_vectors.json
════════════════════════════════════════════════════════
"""

import os
import sys
import json
import time
import sqlite3
import argparse
import traceback
from pathlib import Path
from typing import Optional, List

# ── 路径配置 ──────────────────────────────────────────
BASE_DIR   = Path(__file__).resolve().parent          # server/ai/
SERVER_DIR = BASE_DIR.parent                          # server/
DB_PATH    = SERVER_DIR / "leetcode.db"
KB_PATH    = BASE_DIR   / "kb_vectors.json"
ENV_PATH   = SERVER_DIR / ".env"
PROMPTS_DIR = BASE_DIR / "prompts"

# ── 从 YAML 加载 prompt ──────────────────────────────
try:
    import yaml as _yaml
    _kb_prompt_path = PROMPTS_DIR / "knowledge_doc.yaml"
    if _kb_prompt_path.exists():
        with open(_kb_prompt_path, "r", encoding="utf-8") as _f:
            _KB_CFG = _yaml.safe_load(_f)
        SYSTEM_PROMPT = _KB_CFG.get("system", "")
        _USER_TPL     = _KB_CFG.get("user", "")
        print(f"[Prompt] [OK] 加载 knowledge_doc.yaml")
    else:
        print(f"[Prompt] [WARN] knowledge_doc.yaml 不存在")
        SYSTEM_PROMPT = _USER_TPL = ""
except ImportError:
    print("[Prompt] [WARN] PyYAML 未安装，使用默认提示词")
    SYSTEM_PROMPT = """你是资深算法工程师，负责为 LeetCode 题目生成教学知识文档。
输出严格 JSON，包含以下字段：
{
  "core_idea": "一句话概括核心解题思路（20字内）",
  "approach": "详细解题方法，包含关键步骤和数据结构选择（50-80字）",
  "time_complexity": "时间复杂度（如 O(n)）",
  "space_complexity": "空间复杂度（如 O(n)）",
  "common_errors": ["常见错误1（15字内）", "常见错误2（15字内）", "常见错误3（15字内，可选）"],
  "key_template": "伪代码模板或关键代码片段（30-60字，可含换行）",
  "related_patterns": "相关算法模式标签，逗号分隔（如：双指针,滑动窗口）"
}
只返回 JSON，不要有任何其他说明文字。"""
    _USER_TPL     = "题目：{title}（{slug}）\n难度：{difficulty}\n标签：{tags}\n请生成知识文档："


# ── 加载 .env ─────────────────────────────────────────
def load_env(env_path: Path):
    if not env_path.exists():
        return
    with open(env_path, "r") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, _, v = line.partition("=")
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k and v and k not in os.environ:
                    os.environ[k] = v

load_env(ENV_PATH)

API_KEY = os.getenv("DASHSCOPE_API_KEY", "")

# ── 引入 DashScope SDK ────────────────────────────────
try:
    import dashscope
    from dashscope import Generation, TextEmbedding
    dashscope.api_key = API_KEY
    SDK_AVAILABLE = True
except ImportError:
    SDK_AVAILABLE = False
    print("[Init] [WARN] dashscope SDK 未安装，请运行: pip install dashscope")
    print("       将使用 FALLBACK 模式（生成文档但跳过 Embedding）")


# ══════════════════════════════════════════════════════
# 1. 从数据库读取题目
# ══════════════════════════════════════════════════════

def load_problems(limit: int = None, from_id: int = None):
    """从 leetcode.db 读取所有题目，返回列表"""
    if not DB_PATH.exists():
        print(f"[DB] [ERROR] 数据库不存在: {DB_PATH}")
        sys.exit(1)

    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()

    sql = "SELECT id, slug, title, difficulty, tags, description, follow_up FROM problems"
    conditions = []
    params = []
    if from_id:
        conditions.append("id >= ?")
        params.append(from_id)
    if conditions:
        sql += " WHERE " + " AND ".join(conditions)
    sql += " ORDER BY id ASC"
    if limit:
        sql += f" LIMIT {limit}"

    cur.execute(sql, params)
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()
    print(f"[DB] [OK] 读取到 {len(rows)} 道题目")
    return rows


# ══════════════════════════════════════════════════════
# 2. 调用 Qwen 生成知识文档
# ══════════════════════════════════════════════════════

def generate_knowledge_doc(problem: dict) -> Optional[dict]:
    """调用 Qwen 生成题目的知识文档"""
    if not SDK_AVAILABLE or not API_KEY:
        return None

    title = problem.get("title", "")
    slug  = problem.get("slug", "")
    tags  = problem.get("tags", "")
    desc  = (problem.get("description") or "")[:300]  # 截取前300字
    follow_up = problem.get("follow_up", "") or ""

    user_prompt = _USER_TPL.format(
        title=title, slug=slug, difficulty=problem.get('difficulty','未知'),
        tags=tags, description=desc,
        follow_up_section=f"进阶要求：{follow_up}\n" if follow_up else "",
    )

    try:
        resp = Generation.call(
            model="qwen-plus",
            messages=[
                {"role": "system",  "content": SYSTEM_PROMPT},
                {"role": "user",    "content": user_prompt},
            ],
            result_format="message",
            temperature=0.3,
        )
        if resp.status_code != 200:
            print(f"  [WARN] LLM 调用失败: {resp.message}")
            return None

        raw = resp.output.choices[0].message.content.strip()
        # 去掉可能的 ```json ... ``` 包裹
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
        raw = raw.strip()
        doc = json.loads(raw)
        return doc

    except json.JSONDecodeError as e:
        print(f"  [WARN] JSON 解析失败: {e}\n  原始输出: {raw[:200]}")
        return None
    except Exception as e:
        print(f"  [WARN] LLM 异常: {e}")
        return None


# ══════════════════════════════════════════════════════
# 3. 调用 DashScope Embedding 生成向量
# ══════════════════════════════════════════════════════

def get_embedding(text: str) -> Optional[list]:
    """对文本调用 DashScope text_embedding_v1 生成向量"""
    if not SDK_AVAILABLE or not API_KEY:
        return None
    try:
        resp = TextEmbedding.call(
            api_key=API_KEY,
            model=TextEmbedding.Models.text_embedding_v1,
            input=[text],
        )
        if resp.status_code != 200:
            print(f"  [WARN] Embedding 调用失败: {resp.message}")
            return None
        return resp.output["embeddings"][0]["embedding"]
    except Exception as e:
        print(f"  [WARN] Embedding 异常: {e}")
        return None


# ══════════════════════════════════════════════════════
# 4. 构建每条知识库记录
# ══════════════════════════════════════════════════════

def build_content_text(problem: dict, doc: dict) -> str:
    """
    将题目信息和知识文档拼接为用于 Embedding 的文本
    这段文本会被向量化，后续检索时计算相似度
    """
    parts = [
        f"{problem['title']} {problem['slug']}",
        f"标签：{problem.get('tags','')}",
        f"核心思路：{doc.get('core_idea','')}",
        f"解法：{doc.get('approach','')}",
        f"常见错误：{' | '.join(doc.get('common_errors',[]))}",
        f"关联模式：{doc.get('related_patterns','')}",
    ]
    return "\n".join(p for p in parts if p.strip())


def build_record(problem: dict, doc: dict, embedding: Optional[list]) -> dict:
    """构造最终的知识库记录"""
    return {
        # 唯一标识
        "id": f"{problem['slug']}-pattern",
        # 检索展示字段
        "title": f"{problem['title']} · {doc.get('core_idea', problem.get('difficulty',''))}",
        "tags": problem.get("tags", ""),
        "problem_slug": problem["slug"],
        "difficulty": problem.get("difficulty", ""),
        # 知识内容（供 RAG Prompt 注入）
        "content": (
            f"核心思路：{doc.get('core_idea','')}\n"
            f"解法：{doc.get('approach','')}\n"
            f"复杂度：时间 {doc.get('time_complexity','?')}，空间 {doc.get('space_complexity','?')}\n"
            f"常见错误：{'; '.join(doc.get('common_errors',[]))}\n"
            f"模板：{doc.get('key_template','')}"
        ),
        # 结构化字段（可供未来前端使用）
        "core_idea":       doc.get("core_idea", ""),
        "approach":        doc.get("approach", ""),
        "time_complexity": doc.get("time_complexity", ""),
        "space_complexity":doc.get("space_complexity", ""),
        "common_errors":   doc.get("common_errors", []),
        "key_template":    doc.get("key_template", ""),
        "related_patterns":doc.get("related_patterns", ""),
        # 关键词（供 BM25 和 fallback 检索）
        "keywords": list(set(
            [problem["slug"], problem["title"]]
            + (problem.get("tags") or "").split(",")
            + (doc.get("related_patterns") or "").split(",")
        )),
        # 向量（可为 None，表示降级为关键词检索）
        "embedding": embedding,
    }


# ══════════════════════════════════════════════════════
# 5. 主流程
# ══════════════════════════════════════════════════════

def main():
    parser = argparse.ArgumentParser(description="构建 LeetCodeQuest 算法知识库")
    parser.add_argument("--dry-run",  action="store_true", help="只读题目，不调用 API")
    parser.add_argument("--limit",    type=int, default=None, help="只处理前 N 道题")
    parser.add_argument("--from-id",  type=int, default=None, help="从 id >= N 开始处理（断点续传）")
    parser.add_argument("--force",    action="store_true", help="强制重新生成已有记录")
    args = parser.parse_args()

    print("=" * 60)
    print("🔨  LeetCodeQuest 知识库构建脚本 (RAG Step 1)")
    print(f"   数据库：{DB_PATH}")
    print(f"   输出：  {KB_PATH}")
    print(f"   API Key: {'[OK] 已配置' if API_KEY else '[ERROR] 未配置'}")
    print(f"   SDK:     {'[OK] 可用' if SDK_AVAILABLE else '[WARN] 不可用（将跳过 Embedding）'}")
    print(f"   模式：  {'dry-run（不调用 API）' if args.dry_run else '正式构建'}")
    print("=" * 60)

    # 加载现有知识库（断点续传）
    existing_records = {}  # type: dict
    if KB_PATH.exists():
        try:
            with open(KB_PATH, "r", encoding="utf-8") as f:
                loaded = json.load(f)
            existing_records = {r["problem_slug"]: r for r in loaded if r.get("problem_slug")}
            print(f"[KB] 读取现有知识库：{len(existing_records)} 条记录")
        except Exception as e:
            print(f"[KB] [WARN] 读取现有知识库失败: {e}，将从头构建")

    # 读取题目
    problems = load_problems(limit=args.limit, from_id=args.from_id)

    if args.dry_run:
        print("\n[Dry-Run] 题目列表：")
        for p in problems:
            print(f"  #{p['id']:3d}  {p['slug']:<50} {p['tags']}")
        print(f"\n共 {len(problems)} 道题，dry-run 结束。")
        return

    # 逐题处理
    new_count    = 0
    skip_count   = 0
    error_count  = 0
    no_emb_count = 0

    for i, problem in enumerate(problems, 1):
        slug = problem["slug"]
        prefix = f"[{i:3d}/{len(problems)}] {slug}"

        # 断点续传：跳过已有记录
        if not args.force and slug in existing_records:
            print(f"{prefix}  ⏭  已存在，跳过")
            skip_count += 1
            continue

        print(f"{prefix}  → 生成知识文档...")

        # Step 2a: LLM 生成知识文档
        doc = generate_knowledge_doc(problem)
        if doc is None:
            # 降级：构造最小文档
            doc = {
                "core_idea": f"{problem.get('tags','').split(',')[0]} 基础题",
                "approach": f"参考标签：{problem.get('tags','')}",
                "time_complexity": "O(?)",
                "space_complexity": "O(?)",
                "common_errors": ["注意边界条件", "检查空输入"],
                "key_template": "# 参考题目描述",
                "related_patterns": problem.get("tags", ""),
            }
            print(f"{prefix}  [WARN] LLM 降级，使用最小文档")
            error_count += 1

        # Step 2b: Embedding 向量化
        content_text = build_content_text(problem, doc)
        embedding = None
        if SDK_AVAILABLE and API_KEY:
            print(f"{prefix}  → 向量化...")
            embedding = get_embedding(content_text)
            if embedding is None:
                no_emb_count += 1
                print(f"{prefix}  [WARN] Embedding 失败，将使用关键词检索")
        else:
            no_emb_count += 1

        # 构造记录
        record = build_record(problem, doc, embedding)
        existing_records[slug] = record
        new_count += 1

        # 每处理 5 道题保存一次（防止中途中断丢失进度）
        if new_count % 5 == 0:
            _save_kb(existing_records)
            print(f"  [SAVE] 已保存进度（共 {len(existing_records)} 条）")

        # 友好的 API 速率控制（避免 429）
        if SDK_AVAILABLE and API_KEY:
            time.sleep(0.8)

    # 最终保存
    _save_kb(existing_records)

    print("\n" + "=" * 60)
    print(f"[OK] 知识库构建完成！")
    print(f"   新增/更新：{new_count} 条")
    print(f"   跳过（已存在）：{skip_count} 条")
    print(f"   LLM 降级：{error_count} 条")
    print(f"   无 Embedding：{no_emb_count} 条")
    print(f"   总记录数：{len(existing_records)} 条")
    print(f"   输出文件：{KB_PATH}")
    if no_emb_count > 0:
        print(f"\n   [INFO] 有 {no_emb_count} 条记录无向量，将使用关键词检索模式（BM25）")
    print("=" * 60)


def _save_kb(records: dict):
    """将 slug→record 字典保存为列表格式的 JSON"""
    with open(KB_PATH, "w", encoding="utf-8") as f:
        json.dump(list(records.values()), f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
