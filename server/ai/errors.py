# -*- coding: utf-8 -*-
"""
errors.py — 共享错误分类
统一 agent.py 和 api.py 的 LLM 异常分类逻辑。
"""


def classify_llm_error(err_msg: str) -> tuple:
    """分类 LLM 异常 -> (HTTP状态码, 用户友好消息)"""
    lower = str(err_msg).lower()

    if "insufficient" in lower or "balance" in lower or "quota" in lower:
        return 402, "[API欠费] DeepSeek 账户余额或额度不足，请前往 platform.deepseek.com 充值"
    if "InvalidApiKey" in err_msg or "invalid api key" in lower or "authentication" in lower:
        return 401, "[API密钥无效] DEEPSEEK_API_KEY 配置有误，请在设置页更新"
    if "Throttling" in err_msg or "RateLimit" in err_msg or "QPS" in err_msg:
        return 429, "[频率限制] API 调用过于频繁，请稍后重试"
    if "timeout" in lower or "timed out" in lower:
        return 503, "[网络超时] LLM API 响应超时，请检查网络或稍后重试"
    if "connect" in lower or "connection" in lower:
        return 503, "[网络错误] 无法连接到 LLM API，请检查网络状态"
    return 500, f"[服务异常] {str(err_msg)[:200]}"


def classify_llm_error_message(err_msg: str) -> str:
    """返回友好的单行消息（给 agent.py _node_invoke 使用）"""
    _, msg = classify_llm_error(err_msg)
    return msg
