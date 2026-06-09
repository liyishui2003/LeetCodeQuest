# -*- coding: utf-8 -*-
"""
rag.py — RAG 检索层
职责：
  · FALLBACK_KB     — 轻量兜底知识库（无任何外部依赖）
  · BM25 检索       — 可选，需 pip install rank-bm25
  · 向量检索        — 可选，需 dashscope TextEmbedding
  · RRF 融合        — Reciprocal Rank Fusion 混合检索
  · search_kb       — 对外统一入口，自动降级
"""

import json
import math
import os
import re
from typing import Any, List, Optional, Tuple

from config import BASE_DIR, TextEmbedding

# ── BM25 可选依赖 ─────────────────────────────────────────────
try:
    from rank_bm25 import BM25Okapi
    BM25_AVAILABLE = True
except ImportError:
    BM25Okapi = None
    BM25_AVAILABLE = False
    print("[RAG] [INFO] rank_bm25 未安装，BM25 降级关键词匹配；可运行: pip install rank-bm25")

# ── jieba 中文分词（可选）────────────────────────────────────
try:
    import jieba
    JIEBA_AVAILABLE = True
except ImportError:
    jieba = None
    JIEBA_AVAILABLE = False

# ── 进程级 BM25 索引 ──────────────────────────────────────────
_BM25_INDEX:   Optional[Any]         = None
_BM25_RECORDS: Optional[List[dict]]  = None

# ══════════════════════════════════════════════════════════════
# 兜底知识库
# ══════════════════════════════════════════════════════════════

def _load_fallback_kb() -> List[dict]:
    """从 data/fallback_kb.json 加载兜底知识库"""
    path = os.path.join(BASE_DIR, "data", "fallback_kb.json")
    try:
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
    except Exception as e:
        print(f"[RAG] [WARN] 加载 fallback_kb.json 失败: {e}")
    return []

FALLBACK_KB: List[dict] = _load_fallback_kb()


# ══════════════════════════════════════════════════════════════
# 向量知识库加载
# ══════════════════════════════════════════════════════════════

def init_vector_store(kb_path: str = None) -> Tuple[Optional[List[dict]], Optional[str]]:
    """加载 kb_vectors.json，返回 (records, api_key)；失败返回 (None, None)"""
    if kb_path is None:
        kb_path = os.path.join(BASE_DIR, "kb_vectors.json")
    api_key = os.getenv("DASHSCOPE_API_KEY")
    if not os.path.exists(kb_path):
        print(f"[RAG] [WARN] 未找到 {kb_path}，使用 FALLBACK 知识库")
        return None, None
    try:
        with open(kb_path, "r", encoding="utf-8") as f:
            records = json.load(f)
        vec_count = sum(1 for r in records if r.get("embedding"))
        print(f"[RAG] [OK] 知识库加载成功，共 {len(records)} 条（{vec_count} 条含向量）")
        return records, api_key
    except Exception as e:
        print(f"[RAG] [WARN] 知识库加载失败: {e}")
        return None, None


# ══════════════════════════════════════════════════════════════
# 工具函数
# ══════════════════════════════════════════════════════════════

def _tokenize(text: str) -> List[str]:
    """简单分词：jieba（中文）/ 正则（英文），全部小写化"""
    if not text:
        return []
    if JIEBA_AVAILABLE:
        tokens = list(jieba.cut_for_search(text.lower()))
    else:
        tokens = re.split(r'[^a-zA-Z0-9\u4e00-\u9fff]+', text.lower())
    return [t for t in tokens if t and len(t) > 1]


def cosine_similarity(a: list, b: list) -> float:
    dot    = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(x * x for x in b))
    return 0.0 if (norm_a == 0 or norm_b == 0) else dot / (norm_a * norm_b)


def get_embedding(text: str, api_key: str) -> list:
    resp = TextEmbedding.call(
        api_key=api_key,
        model=TextEmbedding.Models.text_embedding_v1,
        input=[text],
    )
    if resp.status_code != 200:
        raise RuntimeError(f"Embedding 调用失败: {resp.message}")
    return resp.output["embeddings"][0]["embedding"]


# ══════════════════════════════════════════════════════════════
# BM25 索引构建与检索
# ══════════════════════════════════════════════════════════════

def build_bm25_index(records: List[dict]):
    """启动时调用一次，为知识库记录构建 BM25 索引"""
    global _BM25_INDEX, _BM25_RECORDS
    if not BM25_AVAILABLE or not records:
        return
    corpus = []
    for rec in records:
        text = " ".join([
            rec.get("title", ""), rec.get("tags", ""),
            rec.get("content", ""), " ".join(rec.get("keywords", [])),
        ])
        corpus.append(_tokenize(text))
    _BM25_INDEX   = BM25Okapi(corpus)
    _BM25_RECORDS = records
    print(f"[RAG] [OK] BM25 索引构建完成（{len(records)} 条文档）")


def _bm25_search(query: str, records: List[dict], top_k: int) -> List[Tuple[float, dict]]:
    if not BM25_AVAILABLE or _BM25_INDEX is None:
        return []
    tokens = _tokenize(query)
    if not tokens:
        return []
    scores    = _BM25_INDEX.get_scores(tokens)
    max_score = max(scores) if max(scores) > 0 else 1.0
    ranked    = sorted(
        [(float(scores[i]) / max_score, records[i]) for i in range(len(records))],
        key=lambda x: x[0], reverse=True,
    )
    return ranked[:top_k * 3]


def _vector_search(query: str, records: List[dict], api_key: str,
                   top_k: int) -> List[Tuple[float, dict]]:
    if TextEmbedding is None or not api_key:
        return []
    vec_records = [r for r in records if r.get("embedding")]
    if not vec_records:
        return []
    try:
        query_vec = get_embedding(query, api_key)
        scored    = [(cosine_similarity(query_vec, r["embedding"]), r) for r in vec_records]
        scored.sort(key=lambda x: x[0], reverse=True)
        return scored[:top_k * 3]
    except Exception as e:
        print(f"[RAG] [WARN] 向量检索失败: {e}")
        return []


def _rrf_fusion(bm25_results: List[Tuple[float, dict]],
                vec_results:  List[Tuple[float, dict]],
                k: int = 60, top_k: int = 3) -> List[Tuple[float, dict]]:
    """Reciprocal Rank Fusion：RRF_score = Σ 1/(k + rank_i)"""
    def doc_id(rec): return rec.get("problem_slug", rec.get("id", ""))

    bm25_rank = {doc_id(r): i for i, (_, r) in enumerate(bm25_results)}
    vec_rank  = {doc_id(r): i for i, (_, r) in enumerate(vec_results)}
    all_records = {doc_id(r): r for _, r in bm25_results + vec_results}
    n = len(bm25_results) + len(vec_results)

    rrf_scores = {
        did: 1.0 / (k + bm25_rank.get(did, n)) + 1.0 / (k + vec_rank.get(did, n))
        for did in all_records
    }
    ranked = sorted(rrf_scores.items(), key=lambda x: x[1], reverse=True)[:top_k]
    return [(score, all_records[did]) for did, score in ranked if did in all_records]


def _kb_fallback(query: str, records: list, top_k: int) -> List[Tuple[float, dict]]:
    """关键词匹配兜底检索"""
    q = (query or "").lower()
    scored = []
    for rec in records:
        hit = sum(1 for kw in rec.get("keywords", []) if kw and kw.lower() in q)
        if hit > 0:
            scored.append((min(0.95, 0.35 + 0.12 * hit), rec))
    scored.sort(key=lambda x: x[0], reverse=True)
    return scored[:top_k]


# ══════════════════════════════════════════════════════════════
# 对外统一检索入口
# ══════════════════════════════════════════════════════════════

def search_kb(query: str, records: list, api_key: Optional[str],
              top_k: int = 3) -> List[Tuple[float, dict]]:
    """
    自动选择最优模式：hybrid > vector > bm25 > fallback。
    返回 [(score, record), ...]
    """
    has_vec  = bool(api_key and TextEmbedding is not None
                    and any(r.get("embedding") for r in records))
    has_bm25 = BM25_AVAILABLE and _BM25_INDEX is not None

    def _hybrid():
        bm25_res = _bm25_search(query, records, top_k)
        vec_res  = _vector_search(query, records, api_key, top_k)
        return _rrf_fusion(bm25_res, vec_res, top_k=top_k)
    _SEARCH_DISPATCH = [
        (has_vec and has_bm25, _hybrid, "hybrid"),
        (has_vec, lambda: _vector_search(query, records, api_key, top_k), "vector"),
        (has_bm25, lambda: _bm25_search(query, records, top_k)[:top_k], "bm25"),
        (True, lambda: _kb_fallback(query, records, top_k), "fallback"),
    ]
    for cond, search_fn, m in _SEARCH_DISPATCH:
        if cond:
            results, mode = search_fn(), m
            break

    print(f"[RAG] search_kb mode={mode}, got {len(results)} results")
    return results


# ── 模块加载时初始化 ─────────────────────────────────────────
print("[Init] 正在加载向量知识库...")
KB_RECORDS, KB_API_KEY = init_vector_store()
_records_for_bm25 = KB_RECORDS if KB_RECORDS else FALLBACK_KB
build_bm25_index(_records_for_bm25)
