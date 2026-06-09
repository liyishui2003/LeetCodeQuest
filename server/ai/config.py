# -*- coding: utf-8 -*-
"""
config.py — 全局配置层
职责：常量定义、LLM 初始化、YAML 可选依赖、BASE_DIR
其他模块均从这里 import，不重复做初始化。
"""

import os
from typing import Optional, List, Dict, Any

try:
    import yaml as _yaml
    YAML_AVAILABLE = True
except ImportError:
    _yaml = None
    YAML_AVAILABLE = False
    print("[Init] [WARN] PyYAML 未安装，Prompt/Skill 工程化降级为硬编码；可运行: pip install pyyaml")

from langchain_openai import ChatOpenAI

# RAG 向量仍用 DashScope Embedding（LLM 已切 DeepSeek，此处保留可选）
try:
    from dashscope import TextEmbedding
except Exception:
    TextEmbedding = None

# ── 路径常量 ──────────────────────────────────────────────────
BASE_DIR     = os.path.dirname(os.path.abspath(__file__))
PROMPTS_DIR  = os.path.join(BASE_DIR, "prompts")
SKILLS_DIR   = os.path.join(BASE_DIR, "skills")


def load_prompt_yaml(name: str) -> Optional[dict]:
    """加载 prompts/{name}.yaml，共享给 agent.py / api.py / build_kb.py"""
    if not YAML_AVAILABLE:
        print(f"[Prompt] [WARN] PyYAML 未安装，无法加载 {name}.yaml")
        return None
    path = os.path.join(PROMPTS_DIR, f"{name}.yaml")
    if not os.path.exists(path):
        print(f"[Prompt] [WARN] 文件不存在: {path}")
        return None
    try:
        with open(path, "r", encoding="utf-8") as f:
            cfg = _yaml.safe_load(f)
        print(f"[Prompt] [OK] 加载 {name}.yaml")
        return cfg
    except Exception as e:
        print(f"[Prompt] [WARN] 加载 {name}.yaml 失败: {e}")
        return None

# ── 会话配置 ──────────────────────────────────────────────────
MAX_HISTORY_TURNS  = 8   # 每个 session 保留的最近对话轮数
MEMORY_CACHE_TTL   = 30  # MemoryIndex 缓存秒数
DEFAULT_CONFIDENCE = 1.0  # 默认记忆置信度
MAX_TOOL_RESULTS   = 3   # 工具结果显示上限
RAG_TOP_K          = 3   # RAG 默认 top_k
RAG_RRF_K          = 60  # RRF 融合常数
RAG_RELEVANCE_THRESHOLD = 0.3  # RAG 相关性阈值
RAG_MIN_BM25_HITS = 0    # BM25 最小命中数
AGENT_CODE_MIN_LEN = 10  # 触发工具分析的最小代码长度
SESSION_HISTORY_MIN = 3  # 历史错误模式的最小对话轮数
STYLE_FUNC_MAX_LINES = 30   # 函数最大行数
STYLE_MAX_NESTING  = 4   # 最大嵌套深度
STYLE_SCORE_PER_ISSUE = 20  # 风格评分每条扣分
STYLE_SCORE_MAX    = 100  # 风格评分满分
STYLE_GRADE_A_MIN  = 80   # A 级最低分
STYLE_GRADE_B_MIN  = 60   # B 级最低分

# ── 工具关键词列表 ────────────────────────────────────────────
COMPLEXITY_KWS = ["复杂度", "时间复杂度", "空间复杂度", "优化", "tle", "超时", "time limit"]
BOUNDARY_KWS   = ["边界", "测试用例", "特殊情况", "none", "null", "负数", "空列表", "edge case"]
ALGO_KWS       = ["思路", "算法", "怎么做", "如何解", "hint", "提示", "不会", "方法"]

# ── 代码语言检测规则 ─────────────────────────────────────────
LANG_DETECT_RULES = [
    (r'def\s+\w+\(self|class Solution:', 'python3'),
    (r'#include|using namespace std|vector<', 'cpp'),
    (r'public class Solution|System\.out', 'java'),
    (r'func\s+\w+\(|package main', 'golang'),
]

# ── Slug→Tag 映射规则 ────────────────────────────────────────
SLUG_TAG_RULES = [
    ("linked", "链表"), ("list", "链表"),
    ("tree", "二叉树"),
    ("hash", "哈希表"), ("two-sum", "哈希表"),
    ("window", "滑动窗口"), ("substring", "滑动窗口"),
    ("binary", "二分查找"), ("search", "二分查找"),
]

# ── 错误类型标签映射 ─────────────────────────────────────────
ERROR_LABEL_MAP = {
    "Wrong Answer": "逻辑错误", "Time Limit Exceeded": "性能不足",
    "Runtime Error": "运行时异常", "Compile Error": "编译错误",
}

# ── Express 地址（MemoryIndex HTTP 调用目标）─────────────────
EXPRESS_BASE = os.getenv("EXPRESS_BASE_URL", "http://localhost:4000")

# ── DeepSeek LLM ──────────────────────────────────────────────
DEEPSEEK_BASE_URL = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com")
DEEPSEEK_MODEL    = os.getenv("DEEPSEEK_MODEL", "deepseek-v4-flash")


def _load_env_key(key_name: str) -> str:
    val = os.getenv(key_name)
    if val:
        return val
    env_path = os.path.join(os.path.dirname(BASE_DIR), ".env")
    if not os.path.exists(env_path):
        return ""
    with open(env_path, "r", encoding="utf-8") as _f:
        for _line in _f:
            _line = _line.strip()
            if _line.startswith(key_name):
                _val = _line.split("=", 1)[-1].strip().strip('"').strip("'")
                if _val:
                    os.environ[key_name] = _val
                    print(f"[Init] [INFO] 从 .env 加载 {key_name}")
                    return _val
    return ""


print("[Init] 正在初始化 DeepSeek 模型...")
_DEEPSEEK_API_KEY = _load_env_key("DEEPSEEK_API_KEY")

try:
    if not _DEEPSEEK_API_KEY:
        raise ValueError("未找到 DEEPSEEK_API_KEY")
    llm = ChatOpenAI(
        model=DEEPSEEK_MODEL,
        api_key=_DEEPSEEK_API_KEY,
        base_url=DEEPSEEK_BASE_URL,
        temperature=0.7,
    )
    LLM_AVAILABLE = True
    print(f"[Init] [OK] DeepSeek 模型初始化成功 ({DEEPSEEK_MODEL})")
except Exception as e:
    print(f"[Init] [WARN] DeepSeek 初始化跳过: {e}")
    llm = None
    LLM_AVAILABLE = False
