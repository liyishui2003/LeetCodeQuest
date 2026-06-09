# -*- coding: utf-8 -*-
"""
api.py — FastAPI 路由层
职责：
  · Pydantic 数据模型
  · /health, /api/agent/analyze, /api/agent/chat
  · /api/session/<id>, /api/tools, /api/tools/run
  · /api/review/generate（四阶段 SSE 复盘 pipeline）
"""

import asyncio
import json
import os
import time as _time
import traceback
from datetime import datetime
from typing import Any, List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, field_validator

from agent import AgentState, agent_app
from config import DEEPSEEK_MODEL, LLM_AVAILABLE, PROMPTS_DIR, SKILLS_DIR, _yaml, YAML_AVAILABLE, llm, load_prompt_yaml
from errors import classify_llm_error
from memory import (
    SESSION_MEMORY, add_to_session, build_history_context,
    clear_session, distill_session_memory, get_session_history,
    load_user_memory_index, microcompact_tool_result,
)
import rag as _rag
from tools import AVAILABLE_TOOLS, execute_tool

# ══════════════════════════════════════════════════════════════
# FastAPI App
# ══════════════════════════════════════════════════════════════

app = FastAPI(
    title="LeetCode AI 陪练服务 v3.0（Tool Use + Memory + 反馈循环）",
    version="3.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── API 请求/响应日志中间件 ─────────────────────────────────
@app.middleware("http")
async def log_requests(request, call_next):
    """打印每个 API 调用的方法、路径、请求体（截断）、耗时和状态码。"""
    start = _time.time()
    method = request.method
    path = request.url.path
    qs = request.url.query
    full_path = f"{path}?{qs}" if qs else path

    # 读取并缓存请求体（Stream 只能读一次）
    body_bytes = await request.body()
    body_str = body_bytes.decode("utf-8", errors="replace")[:200]
    body_display = body_str.replace("\n", " ").replace("\r", "")
    print(f"[API] >>> {method} {full_path}  body=「{body_display}」")

    response = await call_next(request)

    elapsed = _time.time() - start
    print(f"[API] <<< {method} {full_path}  status={response.status_code}  time={elapsed:.2f}s")
    return response

# ── 请求/响应日志中间件 ─────────────────────────────────────
AI_LOG = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ai_debug.log")

def _safe_truncate(obj, max_len=300):
    """安全截断请求体/响应体，避免日志过大"""
    s = str(obj)
    return s if len(s) <= max_len else s[:max_len] + f"...(truncated, total {len(s)} chars)"

@app.middleware("http")
async def log_requests(request, call_next):
    """记录所有 AI 请求的输入/输出到 ai_debug.log"""
    ts = datetime.now().strftime("[%m-%d %H:%M:%S]")
    body = ""
    if request.method in ("POST", "PUT"):
        try:
            raw = await request.body()
            body = raw.decode("utf-8", errors="replace")
        except Exception:
            body = "(无法读取请求体)"

    start = _time.time()
    try:
        response = await call_next(request)
        elapsed = _time.time() - start
        with open(AI_LOG, "a", encoding="utf-8") as f:
            f.write(f"{ts} {request.method} {request.url.path} -> {response.status_code} ({elapsed:.2f}s)\n")
            if body and "/api/agent/" in request.url.path:
                f.write(f"  REQ: {_safe_truncate(body)}\n")
        return response
    except Exception as e:
        elapsed = _time.time() - start
        with open(AI_LOG, "a", encoding="utf-8") as f:
            f.write(f"{ts} {request.method} {request.url.path} -> CRASH ({elapsed:.2f}s)\n")
            f.write(f"  ERROR: {e}\n")
        raise


# ══════════════════════════════════════════════════════════════
# Pydantic 模型
# ══════════════════════════════════════════════════════════════

class JudgeResult(BaseModel):
    isPass: bool
    type: str
    details: Any

    @field_validator("details", mode="before")
    @classmethod
    def coerce_details_to_str(cls, v: Any) -> str:
        if isinstance(v, str):
            return v
        if isinstance(v, dict):
            label_map = {
                "status_msg": "Result", "status_runtime": "Runtime",
                "status_memory": "Memory", "input": "Input",
                "code_output": "Output", "expected_output": "Expected",
                "full_compile_error": "Compile Error",
                "runtime_error": "Runtime Error",
            }
            parts = [f"{label_map[k]}: {v[k]}" for k in label_map if v.get(k)]
            return "\n".join(parts) if parts else json.dumps(v, ensure_ascii=False)
        return str(v)


class AnalysisRequest(BaseModel):
    problemId: str = ""
    problemSlug: str
    code: str
    judgeResult: JudgeResult
    ragEnabled: bool = False
    sessionId: str = ""
    userMessage: str = ""


class ChatRequest(BaseModel):
    sessionId: str
    problemSlug: str
    problemId: str = ""
    code: str = ""
    message: str
    ragEnabled: bool = False


class RagDoc(BaseModel):
    title: str
    relevance: float
    tags: str
    related_problems: str


class AIResponse(BaseModel):
    ai_response: str
    rag_docs: List[RagDoc] = []
    rag_mode: str = "disabled"
    rag_message: str = ""
    tool_calls: List[dict] = []
    tool_results: dict = {}
    quality_score: int = 10
    retry_count: int = 0
    session_id: str = ""


class ReviewRequest(BaseModel):
    problemId: str = ""
    problemSlug: str
    problemTitle: str = ""
    currentCode: str = ""
    currentStatus: str = ""
    historySubmissions: List[dict] = []


# ══════════════════════════════════════════════════════════════
# 通用辅助
# ══════════════════════════════════════════════════════════════

def _build_initial_state(
    code: str, error_context: str, is_pass: bool,
    problem_slug: str, error_type: str, rag_enabled: bool,
    session_id: str, user_message: str,
    hist_ctx: str, memory_index: str,
) -> dict:
    return {
        "code": code, "error_context": error_context, "is_pass": is_pass,
        "problem_slug": problem_slug, "error_type": error_type,
        "rag_enabled": rag_enabled, "session_id": session_id,
        "user_message": user_message, "problem_tags": "",
        "history_context": hist_ctx, "memory_index": memory_index,
        "tool_calls": [], "tool_results": {},
        "rag_context": "", "rag_docs": [], "rag_mode": "disabled", "rag_message": "",
        "final_output": "", "quality_score": 10, "retry_count": 0, "quality_feedback": "",
    }


def _build_rag_docs(raw: list) -> List[RagDoc]:
    out = []
    for d in raw:
        if isinstance(d, dict):
            out.append(RagDoc(
                title=str(d.get("title", "")),
                relevance=float(d.get("relevance", 0.0)),
                tags=str(d.get("tags", "")),
                related_problems=str(d.get("related_problems", "")),
            ))
        else:
            out.append(d)
    return out


def _enrich_tool_calls(result: dict) -> list:
    raw  = result.get("tool_calls", [])
    rmap = result.get("tool_results", {})
    return [{**tc, "result": rmap.get(tc["tool"])} for tc in raw]


_classify_error = classify_llm_error


# ══════════════════════════════════════════════════════════════
# 路由
# ══════════════════════════════════════════════════════════════

@app.get("/health")
async def health_check():
    kb_records     = _rag.KB_RECORDS or []
    vector_ready   = bool(_rag.KB_RECORDS and any(r.get("embedding") for r in _rag.KB_RECORDS))
    bm25_ready     = _rag.BM25_AVAILABLE and _rag._BM25_INDEX is not None
    fallback_ready = len(_rag.FALLBACK_KB) > 0
    vec_count      = sum(1 for r in kb_records if r.get("embedding"))

    mode = "disabled"
    for cond, m in [(vector_ready and bm25_ready, "hybrid"), (vector_ready, "vector"), (bm25_ready, "bm25"), (fallback_ready, "fallback")]:
        if cond:
            mode = m
            break

    if not LLM_AVAILABLE:
        rag_msg = "AI 模型未配置（请设置 DEEPSEEK_API_KEY）"
    else:
        tmpl = {
            "hybrid": f"混合检索可用（BM25 + 向量，{len(kb_records)} 条，{vec_count} 条含向量）",
            "bm25": f"BM25 检索可用（{len(kb_records)} 条文档）",
            "vector": f"向量检索可用（{len(kb_records)} 条）",
            "fallback": f"已降级为关键词知识库（{len(_rag.FALLBACK_KB)} 条）",
        }
        rag_msg = tmpl.get(mode, "知识库不可用")

    return {
        "status": "ok", "llm_available": LLM_AVAILABLE,
        "rag_enabled": mode != "disabled" and LLM_AVAILABLE,
        "rag_mode": mode, "rag_message": rag_msg,
        "rag_vector_ready": vector_ready, "rag_bm25_ready": bm25_ready,
        "rag_fallback_ready": fallback_ready,
        "kb_size": len(kb_records), "fallback_kb_size": len(_rag.FALLBACK_KB),
        "features": {
            "tool_use": True, "memory": True, "feedback_loop": True,
            "hybrid_search": bm25_ready, "vector_search": vector_ready,
            "error_memory": True, "active_sessions": len(SESSION_MEMORY),
        },
    }


@app.post("/api/agent/analyze", response_model=AIResponse)
async def analyze_code(request: AnalysisRequest):
    """提交代码后的 AI 分析（整合三种能力）"""
    session_id = request.sessionId or f"auto_{request.problemSlug}"
    try:
        hist_ctx     = build_history_context(session_id)
        memory_index = load_user_memory_index()
        result = await agent_app.ainvoke(_build_initial_state(
            code=request.code,
            error_context=request.judgeResult.details,
            is_pass=request.judgeResult.isPass,
            problem_slug=request.problemSlug,
            error_type=request.judgeResult.type,
            rag_enabled=request.ragEnabled,
            session_id=session_id,
            user_message=request.userMessage,
            hist_ctx=hist_ctx,
            memory_index=memory_index,
        ))

        ai_response  = result["final_output"]
        judge_summary = f"提交结果: {'通过' if request.judgeResult.isPass else request.judgeResult.type}"
        add_to_session(session_id, "user",
                       f"[代码提交] {judge_summary}\n代码片段: {request.code[:200]}...")
        add_to_session(session_id, "assistant", ai_response)

        if result.get("tool_results"):
            for tool_name, tool_res in result["tool_results"].items():
                compact = microcompact_tool_result(tool_name, tool_res)
                add_to_session(session_id, "tool_result", compact,
                               extra={"error_type": request.judgeResult.type})

        asyncio.get_event_loop().run_in_executor(
            None, distill_session_memory,
            session_id, request.problemSlug, request.judgeResult.isPass,
            request.judgeResult.type, request.code, "",
        )

        return AIResponse(
            ai_response=ai_response,
            rag_docs=_build_rag_docs(result.get("rag_docs", [])),
            rag_mode=result.get("rag_mode", "disabled"),
            rag_message=result.get("rag_message", ""),
            tool_calls=_enrich_tool_calls(result),
            tool_results=result.get("tool_results", {}),
            quality_score=result.get("quality_score", 10),
            retry_count=result.get("retry_count", 0),
            session_id=session_id,
        )
    except Exception as e:
        print(f"[ERROR] analyze_code: {e}")
        traceback.print_exc()
        status_code, detail = _classify_error(e)
        raise HTTPException(status_code=status_code, detail=detail)


@app.post("/api/agent/chat", response_model=AIResponse)
async def chat_with_agent(request: ChatRequest):
    """用户主动多轮对话（不依赖提交结果）"""
    session_id = request.sessionId or f"chat_{request.problemSlug}"
    try:
        hist_ctx     = build_history_context(session_id)
        memory_index = load_user_memory_index()
        result = await agent_app.ainvoke(_build_initial_state(
            code=request.code,
            error_context=request.message,
            is_pass=False,
            problem_slug=request.problemSlug,
            error_type="UserQuestion",
            rag_enabled=request.ragEnabled,
            session_id=session_id,
            user_message=request.message,
            hist_ctx=hist_ctx,
            memory_index=memory_index,
        ))

        ai_response = result["final_output"]
        add_to_session(session_id, "user", request.message)
        add_to_session(session_id, "assistant", ai_response)

        return AIResponse(
            ai_response=ai_response,
            rag_docs=_build_rag_docs(result.get("rag_docs", [])),
            rag_mode=result.get("rag_mode", "disabled"),
            rag_message=result.get("rag_message", ""),
            tool_calls=_enrich_tool_calls(result),
            quality_score=result.get("quality_score", 10),
            retry_count=result.get("retry_count", 0),
            session_id=session_id,
        )
    except Exception as e:
        print(f"[ERROR] chat: {e}")
        traceback.print_exc()
        status_code, detail = _classify_error(e)
        raise HTTPException(status_code=status_code, detail=detail)


@app.get("/api/session/{session_id}")
async def get_session(session_id: str):
    history = get_session_history(session_id)
    return {"session_id": session_id, "message_count": len(history), "messages": history}


@app.delete("/api/session/{session_id}")
async def delete_session(session_id: str):
    clear_session(session_id)
    return {"success": True, "message": f"会话 {session_id} 已清除"}


@app.get("/api/tools")
async def list_tools():
    return {"tools": list(AVAILABLE_TOOLS.values()), "count": len(AVAILABLE_TOOLS)}


@app.post("/api/tools/run")
async def run_tool(body: dict):
    tool_name = body.get("tool")
    if not tool_name:
        raise HTTPException(status_code=400, detail="缺少 tool 参数")
    return execute_tool(tool_name, body.get("params", {}))


# ══════════════════════════════════════════════════════════════
# Prompt 加载（进程级缓存，模块加载时执行一次）
# ══════════════════════════════════════════════════════════════

_REVIEW_STAGES    = load_prompt_yaml("review_stages") or {}
_QUALITY_AUDITOR  = load_prompt_yaml("quality_auditor")
_SKILL_REVIEW     = load_prompt_yaml("skills/review-report") or {}


# ══════════════════════════════════════════════════════════════
# 四阶段复盘 SSE pipeline
# ══════════════════════════════════════════════════════════════

def _sse(event_type: str, data: dict) -> str:
    return f"data: {json.dumps({'type': event_type, **data}, ensure_ascii=False)}\n\n"


def _fmt_prompt(template: str, **kwargs) -> str:
    """安全填充 prompt 模板变量"""
    try:
        return template.format(**kwargs)
    except KeyError:
        return template


async def _review_stream(req: ReviewRequest):
    def fmt_history(history: List[dict]) -> str:
        if not history:
            return "暂无历史提交记录"
        return "\n".join(
            f"第 {i} 次提交:\n- 状态: {s.get('status','未知')}\n"
            f"- 时间: {s.get('created_at','未知')}\n- 语言: {s.get('language','未知')}\n"
            f"- 运行时间: {s.get('runtime_ms','N/A')}\n- 内存: {s.get('memory_kb','N/A')}"
            for i, s in enumerate(history, 1)
        )

    async def call_llm(system_prompt: str, user_prompt: str) -> str:
        if not LLM_AVAILABLE:
            return "（AI 模型未配置，请在 server/.env 设置 DEEPSEEK_API_KEY）"
        loop = asyncio.get_event_loop()
        msgs = [SystemMessage(content=system_prompt), HumanMessage(content=user_prompt)]
        result = await loop.run_in_executor(None, lambda: llm.invoke(msgs))
        return result.content

    history_text = fmt_history(req.historySubmissions)
    code   = req.currentCode or ""
    title  = req.problemTitle or req.problemSlug
    status = req.currentStatus or "Unknown"
    n      = len(req.historySubmissions)

    # ── Stage 1: Code Analyzer ─────────────────────────────
    s1 = _REVIEW_STAGES.get("stage1_code_analyzer", {})
    for pct in s1.get("progress_steps", [0, 20, 40, 60, 80]):
        yield _sse("agent_update", {"agent": "Code Analyzer", "status": "running",
                                    "progress": pct, "thought": f"分析代码结构和复杂度... {pct}%"})
        await asyncio.sleep(0.15)
    analysis = await call_llm(
        s1.get("system", ""),
        _fmt_prompt(s1.get("user", ""), title=title, code=code,
                    history_count=n, history_text=history_text),
    )
    yield _sse("agent_update", {"agent": "Code Analyzer", "status": "complete",
                                "progress": 100, "thought": "代码分析完成"})

    # ── Stage 2: Error Detector ────────────────────────────
    s2 = _REVIEW_STAGES.get("stage2_error_detector", {})
    for pct in s2.get("progress_steps", [0, 25, 50, 75]):
        yield _sse("agent_update", {"agent": "Error Detector", "status": "running",
                                    "progress": pct, "thought": f"检测错误模式和进步趋势... {pct}%"})
        await asyncio.sleep(0.15)
    errors = await call_llm(
        s2.get("system", ""),
        _fmt_prompt(s2.get("user", ""), status=status,
                    history_count=n, history_text=history_text),
    )
    yield _sse("agent_update", {"agent": "Error Detector", "status": "complete",
                                "progress": 100, "thought": "错误检测完成"})

    # ── Stage 3: Improvement Advisor ───────────────────────
    s3 = _REVIEW_STAGES.get("stage3_improvement_advisor", {})
    for pct in s3.get("progress_steps", [0, 30, 60, 90]):
        yield _sse("agent_update", {"agent": "Improvement Advisor", "status": "running",
                                    "progress": pct, "thought": f"生成个性化改进建议... {pct}%"})
        await asyncio.sleep(0.15)
    advice = await call_llm(
        s3.get("system", ""),
        _fmt_prompt(s3.get("user", ""), analysis=analysis, errors=errors,
                    history_count=n, slug=req.problemSlug),
    )
    yield _sse("agent_update", {"agent": "Improvement Advisor", "status": "complete",
                                "progress": 100, "thought": "建议生成完成"})

    # ── Stage 4: Report Generator (缓冲生成，质量通过后才展示) ──
    s4 = _REVIEW_STAGES.get("stage4_report_generator", {})
    yield _sse("agent_update", {"agent": "Report Generator", "status": "running",
                                "progress": 10, "thought": "正在生成复盘报告..."})

    # 从 review-report.yaml summary_rules 加载总结语
    ac_count = sum(1 for s in req.historySubmissions if s.get("status") == "Accepted")
    summary_rules = _SKILL_REVIEW.get("summary_rules", [])
    summary_text = ""
    for rule in summary_rules:
        cond = rule.get("condition", "")
        text = rule.get("text", "")
        if (cond == "total == 0" and n == 0) or \
           (cond == "total == 1" and n == 1) or \
           (cond == "ac_count == total and total > 1" and ac_count == n and n > 1) or \
           (cond == "default"):
            summary_text = text
            break
    summary = _fmt_prompt(summary_text, total=n, ac_count=ac_count,
                          fail_count=n - ac_count) if summary_text else \
              f"你已完成{n}次提交，{ac_count}次通过。"

    ai_model = f"DeepSeek ({DEEPSEEK_MODEL})" if LLM_AVAILABLE else "模拟模式"

    def build_report(analysis_text, errors_text, advice_text, summary_text):
        return (
            f"# LeetCode 智能复盘报告\n\n## 题目: {title}\n\n"
            f"**生成时间**: {_time.strftime('%Y-%m-%d %H:%M:%S')}  \n"
            f"**AI模型**: {ai_model}  \n**提交总数**: {n}次\n\n---\n\n"
            f"## 1. 代码分析\n\n{analysis_text}\n\n---\n\n"
            f"## 2. 错误诊断与进步趋势\n\n{errors_text}\n\n---\n\n"
            f"## 3. 改进建议\n\n{advice_text}\n\n---\n"
            f"## 总结\n\n{summary_text}\n\n**继续加油！** 每一次提交都是进步的阶梯。\n\n---\n\n"
            f"*本报告由AI生成，建议仅供参考。*\n"
        )

    def _clean_stage_output(text):
        """清理阶段输出：去掉 markdown 标题行、空行合并、去重相似行。"""
        import re as _re
        lines = text.strip().split("\n")
        # 去掉 markdown 标题行（如 # 1. 代码分析）
        lines = [l for l in lines if not _re.match(r'^#{1,6}\s', l.strip())]
        # 去掉序号标题行（如 1. 代码分析）
        lines = [l for l in lines if not _re.match(r'^\d+\.\s+\S', l.strip()) and
                 not l.strip().startswith("---")]
        # 去重相似行（若两行内容差异小于50%则保留第一条）
        deduped = []
        for l in lines:
            stripped = l.strip()
            if not stripped:
                continue
            is_dup = False
            for prev in deduped:
                if len(stripped) > 5 and len(prev) > 5:
                    overlap = len(set(stripped) & set(prev)) / max(len(set(stripped)), len(set(prev)))
                    if overlap > 0.7:
                        is_dup = True
                        break
            if not is_dup:
                deduped.append(stripped)
        return "\n".join(deduped)

    analysis = _clean_stage_output(analysis)
    errors = _clean_stage_output(errors)
    advice = _clean_stage_output(advice)

    report = build_report(analysis, errors, advice, summary)

    # ── Stage 5: Quality Auditor（LLM-as-Judge，基于统一检查项）──
    # 检查项（与 quality_auditor.yaml 完全一致）：
    # ① 复杂度分析  ② 错误模式  ③ 进步趋势  ④ 优化建议  ⑤ 相关题目推荐
    CHECK_ITEMS = ["复杂度分析", "错误模式", "进步趋势", "优化建议", "相关题目推荐"]
    MAX_RETRIES = 3
    retry_count = 0
    quality_score = 0
    quality_comment = ""
    key_strength = ""
    approved = False

    while retry_count <= MAX_RETRIES and not approved:
        yield _sse("agent_update", {"agent": "Quality Auditor", "status": "running",
                                    "progress": 30, "thought": "质量自审中..."})

        quality_score = 0
        quality_comment = "待评审。"

        if LLM_AVAILABLE and _QUALITY_AUDITOR:
            try:
                audit_raw = await call_llm(
                    _QUALITY_AUDITOR.get("system", ""),
                    _fmt_prompt(_QUALITY_AUDITOR.get("user", ""),
                                title=title, status=status, count=n, report_snippet=report[:2000]),
                )
                import re as _re, json as _json
                cleaned = _re.sub(r"^```[a-z]*\n?|```$", "", audit_raw.strip(), flags=_re.MULTILINE).strip()
                obj = _json.loads(cleaned)
                quality_score   = max(0, min(10, int(obj.get("score", 8))))
                quality_comment = str(obj.get("comment", "")) or "报告质量良好。"
                key_strength    = str(obj.get("key_strength", ""))
            except Exception as _e:
                print(f"[Review] Quality Auditor 解析失败: {_e}")
                quality_comment = "质量自审完成。"
                key_strength    = ""
        else:
            key_strength = ""

        if quality_score >= 7:
            approved = True
            yield _sse("agent_update", {"agent": "Quality Auditor", "status": "complete",
                                        "progress": 100, "thought": f"质量分 {quality_score}/10，通过 ✓"})
        elif retry_count < MAX_RETRIES:
            retry_count += 1
            print(f"[Review] 质量 {quality_score}/10 < 7，第 {retry_count} 次重写...")
            yield _sse("agent_update", {"agent": "Report Generator", "status": "running",
                                        "progress": 50, "thought": f"质量分 {quality_score}/10，正在进行第 {retry_count} 次精炼..."})
            # 用统一检查项指导重写
            refiner_prompt = (
                f"你是一名算法题复盘报告撰写专家。\n\n"
                f"### 当前报告\n\n"
                f"{report}\n\n"
                f"### 评分标准（报告必须覆盖以下 5 项检查项）\n"
                f"1. 复杂度分析 - 必须包含时间/空间复杂度\n"
                f"2. 错误模式 - 必须指出具体的错误类型\n"
                f"3. 进步趋势 - 必须有与历史提交的对比\n"
                f"4. 优化建议 - 必须有具体可操作的改进点\n"
                f"5. 相关题目推荐 - 必须推荐 3-5 道相关题目\n\n"
                f"覆盖 4-5 项得 7-8 分，覆盖 3 项得 6 分否则不合格。\n\n"
                f"### 上一版反馈\n{quality_comment}\n\n"
                f"### 要求\n"
                f"请基于当前报告进行改进，确保覆盖所有检查项。\n"
                f"修正内容重复、格式混乱的问题。\n"
                f"格式为 Markdown，直接输出报告正文，不要额外说明。"
            )
            try:
                rewritten = await call_llm(
                    "你是一名专业的算法学习复盘报告撰写助手，擅长用结构化语言输出高质量分析报告。",
                    refiner_prompt,
                )
                if rewritten and len(rewritten) > 100:
                    report = rewritten
                    print(f"[Review] 第 {retry_count} 次精炼完成，新报告长度 {len(rewritten)} 字符")
            except Exception as _e:
                print(f"[Review] 重写失败: {_e}")
        else:
            approved = True
            yield _sse("agent_update", {"agent": "Quality Auditor", "status": "complete",
                                        "progress": 100, "thought": f"质量分 {quality_score}/10（已达最大重试次数）"})

    # ── 推送报告 ──
    yield _sse("agent_update", {"agent": "Report Generator", "status": "complete",
                                "progress": 100, "thought": "报告生成完成"})

    for line in report.split("\n"):
        yield _sse("report_chunk", {"content": line + "\n"})
        await asyncio.sleep(0.02)

    yield _sse("quality_score", {
        "score":        quality_score,
        "comment":      quality_comment,
        "key_strength": key_strength,
    })

    yield _sse("complete", {})


@app.post("/api/review/generate")
async def generate_review(request: ReviewRequest):
    """流式复盘报告生成（SSE）"""
    return StreamingResponse(
        _review_stream(request),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive",
                 "X-Accel-Buffering": "no"},
    )
