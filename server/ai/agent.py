# -*- coding: utf-8 -*-
"""
agent.py — Agent 层
职责：
  · AgentState     — LangGraph 状态定义
  · Prompt 加载层  — YAML 优先，硬编码兜底，进程级缓存
  · 节点函数       — tool_selector / tool_executor / compile_error / debugger
                     reviewer / adversary / refiner
  · 路由函数       — route_by_result / route_quality
  · agent_app      — 编译好的 LangGraph CompiledGraph
"""

import json
import os
import re
from typing import Any, Dict, List, Literal, Optional, TypedDict

from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langgraph.graph import END, StateGraph

from config import (
    BASE_DIR, LLM_AVAILABLE, PROMPTS_DIR, YAML_AVAILABLE, _yaml, llm,
    COMPLEXITY_KWS, BOUNDARY_KWS, ALGO_KWS, AGENT_CODE_MIN_LEN, SESSION_HISTORY_MIN,
)
from errors import classify_llm_error_message
from memory import SESSION_MEMORY, build_history_context, load_user_memory_index
from tools import AVAILABLE_TOOLS, execute_tool


# ══════════════════════════════════════════════════════════════
# AgentState
# ══════════════════════════════════════════════════════════════

class AgentState(TypedDict):
    # 输入
    code: str
    error_context: str
    is_pass: bool
    problem_slug: str
    error_type: str
    rag_enabled: bool
    session_id: str
    user_message: str
    problem_tags: str

    # Tool Use
    tool_calls: List[dict]
    tool_results: dict

    # RAG
    rag_context: str
    rag_docs: List[dict]
    rag_mode: str
    rag_message: str

    # Memory
    history_context: str
    memory_index: str

    # 输出
    final_output: str

    # 对抗循环
    quality_score: int
    retry_count: int
    quality_feedback: str


# ══════════════════════════════════════════════════════════════
# Prompt 加载层（仅 YAML，无硬编码兜底）
# ══════════════════════════════════════════════════════════════

def _load_prompt_yaml(name: str) -> Optional[dict]:
    if not YAML_AVAILABLE:
        raise RuntimeError("PyYAML 未安装，无法加载 prompt 文件。请运行: pip install pyyaml")
    path = os.path.join(PROMPTS_DIR, f"{name}.yaml")
    if not os.path.exists(path):
        raise RuntimeError(f"Prompt 文件不存在: {path}")
    try:
        with open(path, "r", encoding="utf-8") as f:
            cfg = _yaml.safe_load(f)
        print(f"[Prompt] [OK] 从 YAML 加载: {name}.yaml")
        return cfg
    except Exception as e:
        raise RuntimeError(f"加载 {name}.yaml 失败: {e}")


def _build_prompt(name: str) -> ChatPromptTemplate:
    """从 YAML 加载 prompt，不存在则报错"""
    cfg = _load_prompt_yaml(name)
    sys_tpl  = (cfg.get("system") or "").rstrip("\n")
    user_tpl = (cfg.get("user")   or "").rstrip("\n")
    return ChatPromptTemplate.from_messages([("system", sys_tpl), ("user", user_tpl)])


# ── 进程级 Prompt 缓存：所有 prompt 全部来自 YAML ─────────
_P_COMPILE   = _build_prompt("compile_error")
_P_DEBUGGER  = _build_prompt("debugger")
_P_REVIEWER  = _build_prompt("reviewer")
_P_REFINER   = _build_prompt("refiner")
_P_ADVERSARY = _build_prompt("adversary")


# ══════════════════════════════════════════════════════════════
# 辅助函数
# ══════════════════════════════════════════════════════════════

_TOOL_FORMATTERS = {
    "analyze_complexity": lambda r: f"[复杂度分析] 时间:{r.get('time_complexity','?')}  空间:{r.get('space_complexity','?')}  {r.get('details','')}",
    "check_edge_cases": lambda r: f"[边界检测] {r.get('suggestion','')}",
    "get_user_error_pattern": lambda r: f"[用户错误模式] {r.get('advice','')}",
    "check_style": lambda r: (
        f"[代码风格] {r.get('summary','')}" + ("；建议：" + "；".join(r["suggestions"][:2]) if r.get("suggestions") else "")
    ),
}

def _build_tool_summary(state: AgentState) -> str:
    """将工具执行结果转为 prompt 上下文字符串"""
    results = state.get("tool_results", {})
    if not results:
        return ""
    parts = []
    for key, formatter in _TOOL_FORMATTERS.items():
        if key in results:
            parts.append(formatter(results[key]))
    for doc in results.get("search_knowledge_base", {}).get("docs", [])[:2]:
        if doc.get("content"):
            parts.append(f"[知识库] {doc['title']}：{doc['content'][:200]}")
    return "\n".join(parts)


def _llm_unavailable_msg() -> str:
    return (
        "⚠️ **AI 导师暂不可用**\n\n"
        "未配置 `DEEPSEEK_API_KEY`，无法调用大语言模型。\n\n"
        "如需启用 AI 功能，请在 `server/.env` 中添加：\n"
        "```\nDEEPSEEK_API_KEY=sk-你的key\n```"
    )


def _node_invoke(prompt, state, extra_vars: dict) -> str:
    """封装通用 chain.invoke，消除三个节点的重复代码"""
    tool_ctx     = _build_tool_summary(state)
    hist_ctx     = state.get("history_context", "")
    user_msg     = state.get("user_message", "")
    memory_index = state.get("memory_index", "") or load_user_memory_index()
    chain = prompt | llm | StrOutputParser()
    try:
        return chain.invoke({
            "memory_section":  f"\n\n[用户学习画像]\n{memory_index}\n" if memory_index else "",
            "history_section": f"\n\n对话历史：\n{hist_ctx}\n" if hist_ctx else "",
            "tool_section":    f"\n\n工具分析：\n{tool_ctx}\n" if tool_ctx else "",
            "user_msg_section": f"用户追问：{user_msg}\n\n" if user_msg else "",
            **extra_vars,
        })
    except Exception as e:
        err_msg = str(e)
        # 使用共享错误分类
        raise RuntimeError(classify_llm_error_message(err_msg)) from e


# ══════════════════════════════════════════════════════════════
# 节点函数
# ══════════════════════════════════════════════════════════════

def node_tool_selector(state: AgentState) -> dict:
    """
    根据情景自主选择工具（规则驱动 · 精简版）
    优化原则：减少不必要的工具调用，每次只调用真正有价值的工具，提升响应速度。
    """
    print(f"[Node: ToolSelector] slug={state['problem_slug']}")
    code       = state.get("code", "")
    error_type = state.get("error_type", "")
    user_msg   = state.get("user_message", "")
    session_id = state.get("session_id", "")
    tools_to_run = []

    # ── 复杂度分析：仅在用户明确询问复杂度/优化，或代码出现 TLE 时触发 ──
    if any(kw in (user_msg + error_type).lower() for kw in COMPLEXITY_KWS):
        if code and len(code.strip()) > AGENT_CODE_MIN_LEN:
            tools_to_run.append({"tool": "analyze_complexity",
                                  "params": {"code": code, "language": "python3"},
                                  "reason": "用户询问复杂度或 TLE"})

    # ── 边界检查：仅在用户提到边界/测试用例时触发 ──
    if any(kw in (user_msg + error_type).lower() for kw in BOUNDARY_KWS):
        tools_to_run.append({"tool": "check_edge_cases",
                              "params": {"code": code}, "reason": "检测边界条件覆盖"})

    # ── RAG 知识库检索：仅在用户明确问算法思路时触发 ──
    if any(kw in user_msg.lower() for kw in ALGO_KWS):
        query = f"{state['problem_slug']} {user_msg[:100]}"
        tools_to_run.append({"tool": "search_knowledge_base",
                              "params": {"query": query}, "reason": "用户询问算法思路"})

    # ── 历史错误模式：有一定对话历史时才有意义 ──
    if session_id and len(SESSION_MEMORY.get(session_id, [])) >= SESSION_HISTORY_MIN:
        tools_to_run.append({"tool": "get_user_error_pattern",
                              "params": {"problem_slug": state["problem_slug"]},
                              "reason": "分析用户历史错误规律"})

    print(f"[Node: ToolSelector] 选定 {len(tools_to_run)} 个工具: "
          f"{[t['tool'] for t in tools_to_run]}")
    return {"tool_calls": tools_to_run}


def node_tool_executor(state: AgentState) -> dict:
    """依次执行选定工具，整合 RAG 结果"""
    results = {}
    for tc in state.get("tool_calls", []):
        try:
            results[tc["tool"]] = execute_tool(tc["tool"], tc["params"])
            print(f"[Node: ToolExecutor] [OK] {tc['tool']}")
        except Exception as e:
            results[tc["tool"]] = {"tool": tc["tool"], "error": str(e)}

    rag_context = ""
    rag_docs    = []
    rag_mode    = "disabled"
    rag_message = ""
    if "search_knowledge_base" in results:
        kb = results["search_knowledge_base"]
        rag_mode    = kb.get("mode", "disabled")
        rag_message = kb.get("summary", "")
        for doc in kb.get("docs", []):
            if doc.get("relevance", 0) >= 0.3 and doc.get("content"):
                rag_context += f"\n【{doc['title']}】{doc['content']}\n"
            rag_docs.append({"title": doc.get("title", ""), "relevance": doc.get("relevance", 0.0),
                              "tags": doc.get("tags", ""), "related_problems": ""})

    print(f"[Node: ToolExecutor] 完成，结果键: {list(results.keys())}")
    return {"tool_results": results, "rag_context": rag_context,
            "rag_docs": rag_docs, "rag_mode": rag_mode, "rag_message": rag_message}


def node_compile_error(state: AgentState) -> dict:
    print(f"[Node: CompileError] {state['problem_slug']}")
    if not LLM_AVAILABLE:
        return {"final_output": _llm_unavailable_msg(), "quality_score": 0}
    result = _node_invoke(_P_COMPILE, state, {
        "slug": state["problem_slug"], "code": state["code"],
        "error_context": state["error_context"],
    })
    return {"final_output": result}


def node_debugger(state: AgentState) -> dict:
    print(f"[Node: Debugger] {state['problem_slug']} | {state['error_type']}")
    if not LLM_AVAILABLE:
        return {"final_output": _llm_unavailable_msg()}
    result = _node_invoke(_P_DEBUGGER, state, {
        "slug": state["problem_slug"], "code": state["code"],
        "error_type": state["error_type"], "error_context": state["error_context"],
    })
    return {"final_output": result}


def node_reviewer(state: AgentState) -> dict:
    print(f"[Node: Reviewer] {state['problem_slug']} [OK]")
    if not LLM_AVAILABLE:
        return {"final_output": _llm_unavailable_msg()}
    result = _node_invoke(_P_REVIEWER, state, {
        "slug": state["problem_slug"], "code": state["code"],
    })
    return {"final_output": result}


def node_adversary(state: AgentState) -> dict:
    """
    对抗验证节点：已简化为直接 pass，不再额外调 LLM。
    保留节点是为了保持图结构兼容性，以后可以按需重新启用。
    """
    retry_count = state.get("retry_count", 0)
    print(f"[Node: Adversary] 已跳过（fast-path），直接 pass，retry={retry_count}")
    return {"quality_score": 10, "quality_feedback": "", "retry_count": retry_count}


def node_refiner(state: AgentState) -> dict:
    """对抗驱动精炼：接收 attack_prompt，针对性重写回复"""
    print(f"[Node: Refiner] 第 {state.get('retry_count', 0) + 1} 次精炼")
    if not LLM_AVAILABLE:
        return {"final_output": state.get("final_output", ""),
                "retry_count": state.get("retry_count", 0) + 1}
    tool_ctx = _build_tool_summary(state)
    chain    = _P_REFINER | llm | StrOutputParser()
    result   = chain.invoke({
        "slug": state["problem_slug"], "code": state["code"],
        "attack": state.get("quality_feedback", "") or "无具体指摘",
        "tool_section": tool_ctx or "暂无",
        "prev_output": state.get("final_output", ""),
    })
    return {"final_output": result, "retry_count": state.get("retry_count", 0) + 1}


# ══════════════════════════════════════════════════════════════
# 路由函数
# ══════════════════════════════════════════════════════════════

def route_by_result(state: AgentState) -> Literal["compile_error", "debugger", "reviewer"]:
    if state["is_pass"]:
        return "reviewer"
    if state["error_type"] == "COMPILE_ERROR" or "Compile" in state["error_type"]:
        return "compile_error"
    return "debugger"


def route_quality(state: AgentState) -> Literal["refiner", "end"]:
    # adversary 节点已简化为直接 pass，score 始终 10，此路由始终走 end
    print(f"[Route: Quality] fast-path end")
    return "end"


# ══════════════════════════════════════════════════════════════
# LangGraph 状态机构建
# ══════════════════════════════════════════════════════════════

print("[Init] 正在构建 LangGraph 状态机...")

workflow = StateGraph(AgentState)
workflow.add_node("tool_selector", node_tool_selector)
workflow.add_node("tool_executor", node_tool_executor)
workflow.add_node("compile_error", node_compile_error)
workflow.add_node("debugger",      node_debugger)
workflow.add_node("reviewer",      node_reviewer)
workflow.add_node("adversary",     node_adversary)
workflow.add_node("refiner",       node_refiner)

workflow.set_entry_point("tool_selector")
workflow.add_edge("tool_selector", "tool_executor")
workflow.add_conditional_edges("tool_executor", route_by_result, {
    "compile_error": "compile_error",
    "debugger":      "debugger",
    "reviewer":      "reviewer",
})
workflow.add_edge("compile_error", "adversary")
workflow.add_edge("debugger",      "adversary")
workflow.add_edge("reviewer",      "adversary")
workflow.add_conditional_edges("adversary", route_quality, {"refiner": "refiner", "end": END})
workflow.add_edge("refiner", "adversary")

agent_app = workflow.compile()
print("[Init] [OK] LangGraph 状态机构建完成（Tool Use + Memory + 对抗验证循环）")
