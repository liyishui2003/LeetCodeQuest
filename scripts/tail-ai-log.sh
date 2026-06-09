#!/usr/bin/env bash
# 独立窗口运行：实时输出 AI 服务日志
cd "$(dirname "$0")/.." || exit 1
LOG="server/ai/ai_debug.log"
touch "$LOG"

echo "========================================"
echo " LeetCodeQuest AI Log"
echo " file: $(pwd)/$LOG"
echo " Ctrl+C 仅停止本窗口，不关闭 AI 服务"
echo "========================================"
echo ""

tail -n 50 -f "$LOG"
