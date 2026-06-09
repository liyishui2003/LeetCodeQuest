#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ai_server.py — 服务入口（精简版）
════════════════════════════════════════════════════════════
只负责：把模块目录加入 sys.path，然后启动 FastAPI app。

业务逻辑分布：
  config.py   — 常量 / LLM 初始化 / YAML 工具
  memory.py   — 会话历史 / MemoryIndex / 蒸馏 / Microcompact
  rag.py      — FALLBACK_KB / BM25 / 向量 / RRF 混合检索
  tools.py    — 4 个工具函数 / AVAILABLE_TOOLS / 分发器
  agent.py    — AgentState / Prompt 层 / LangGraph 节点 / 状态机
  api.py      — Pydantic 模型 / FastAPI 路由 / 复盘 SSE pipeline
════════════════════════════════════════════════════════════
"""

import os
import sys

# Windows 中文控制台 GBK 编码无法输出 emoji/特殊字符，强制 UTF-8
# 必须在任何 print() 之前执行，否则 import 阶段就可能崩溃
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
if hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

# 确保 server/ai/ 目录在模块搜索路径中（直接执行本文件时生效）
_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import uvicorn
from api import app  # noqa: F401 — 触发所有子模块的初始化

if __name__ == "__main__":
    print("=" * 65)
    print("[START] LeetCode AI 陪练服务 v3.0 启动中...")
    print("    地址:     http://localhost:8000")
    print("    健康检查: http://localhost:8000/health")
    print("    API 文档: http://localhost:8000/docs")
    print()
    print("  - 思路三 Tool Use: 4 个工具（复杂度/边界/知识库/错误模式）")
    print("  - 思路四 Memory: 多轮对话记忆（/api/agent/chat）")
    print("  - 思路六 反馈循环: 质量评估 + 最多 2 次自动精炼")
    print("=" * 65)
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=False)
