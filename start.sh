#!/bin/bash
# ============================================================
#  LeetCodeQuest 一键启动脚本（推荐 Git Bash 运行）
#  用法：bash start.sh
#  AI 服务在后台静默运行，日志写入文件，不再弹新窗口
#  架构：start.sh 负责启动 Node Server + Python AI + Electron
#        main.js 只负责 UI 窗口（不再自动拉起子进程）
# ============================================================

set -e
cd "$(dirname "$0")"
PROJECT_DIR="$(pwd)"

echo ""
echo "╔══════════════════════════════════════╗"
echo "║       LeetCodeQuest  启动中...        ║"
echo "╚══════════════════════════════════════╝"
echo ""

# ── 1. 清理旧进程 ────────────────────────────────────────
echo "▶ [1/6] 清理旧进程（端口 4000 / 8000）..."

# Git Bash on Windows: lsof 不可靠，配合 netstat + findstr / kill
# 优先用 lsof（类 Unix），回退到 netstat（Windows）
PORT4000_PID=$(lsof -ti tcp:4000 2>/dev/null || true)
if [ -z "$PORT4000_PID" ]; then
  PORT4000_PID=$(netstat -ano 2>/dev/null | grep ":4000 " | grep LISTEN | awk '{print $NF}' | head -1 || true)
fi
_kill_port_pid() {
  local pid=$1 port=$2
  echo "    终止占用 ${port} 端口的进程: $pid"
  kill -9 "$pid" 2>/dev/null || taskkill.exe /F /PID "$pid" > /dev/null 2>&1 || true
}

if [ -n "$PORT4000_PID" ]; then
  _kill_port_pid "$PORT4000_PID" 4000
fi

PORT8000_PID=$(lsof -ti tcp:8000 2>/dev/null || true)
if [ -z "$PORT8000_PID" ]; then
  PORT8000_PID=$(netstat -ano 2>/dev/null | grep ":8000 " | grep LISTEN | awk '{print $NF}' | head -1 || true)
fi
if [ -n "$PORT8000_PID" ]; then
  _kill_port_pid "$PORT8000_PID" 8000
fi

pkill -f "ai_server.py" 2>/dev/null || true
sleep 1
echo "    ✓ 旧进程已清理"

# ── 2. 检查依赖 ──────────────────────────────────────────
echo ""
echo "▶ [2/6] 检查依赖..."

# 检查 npm 依赖
if [ ! -d "node_modules" ]; then
  echo "    正在安装 npm 依赖..."
  npm install
fi
if [ ! -d "server/node_modules" ]; then
  echo "    正在安装 server 依赖..."
  cd server && npm install && cd ..
fi

# 检查 Python（Git Bash 下 python3 常为 Windows Store 占位，会 exit 49）
# shellcheck source=scripts/resolve-python.sh
source "$PROJECT_DIR/scripts/resolve-python.sh"
PYTHON_BIN="$(resolve_python)" || true
if [ -z "$PYTHON_BIN" ]; then
  echo "错误：未找到可用的 Python（请确保 anaconda 的 python 在 PATH 里）"
  exit 1
fi
echo "    Python: $($PYTHON_BIN --version 2>&1) ($($PYTHON_BIN -c 'import sys; print(sys.executable)' 2>&1))"
export PYTHON_BIN

# 读取 .env 中的 API Key（LLM + 可选 RAG）
if [ -f "server/.env" ]; then
  DEEPSEEK_API_KEY=$(grep '^DEEPSEEK_API_KEY' server/.env | cut -d'=' -f2- | tr -d '"' | tr -d "'" | tr -d ' ')
  export DEEPSEEK_API_KEY
  DASHSCOPE_API_KEY=$(grep '^DASHSCOPE_API_KEY' server/.env | cut -d'=' -f2- | tr -d '"' | tr -d "'" | tr -d ' ')
  export DASHSCOPE_API_KEY
  LEETCODE_COOKIE=$(grep '^LEETCODE_COOKIE' server/.env | cut -d'=' -f2- | tr -d '"' | tr -d "'")
  export LEETCODE_COOKIE
  LEETCODE_CSRF_TOKEN=$(grep '^LEETCODE_CSRF_TOKEN' server/.env | cut -d'=' -f2- | tr -d '"' | tr -d "'")
  export LEETCODE_CSRF_TOKEN
fi

# ── 3. 打包前端代码 ─────────────────────────────────────
echo ""
echo "▶ [3/6] Webpack 打包前端..."
npx webpack --config webpack.config.js
echo "    ✓ 打包完成"

# ── 4. 初始化数据库 ─────────────────────────────────────────
echo ""
echo "▶ [4/6] 初始化数据库..."

if [ -f "server/init_db.js" ]; then
  node server/init_db.js
  echo "    ✓ 数据库已初始化（已有数据不会覆盖）"
else
  echo "    - 跳过（未找到 init_db.js）"
fi

# ── 5. 启动后端服务 ─────────────────────────────────────
echo ""
echo "▶ [5/6] 启动后端服务..."

# 5a. 启动 Node Express 服务（端口 4000）
node server/index.js &
SERVER_PID=$!
echo "    ✓ Node Server 已启动 (PID: $SERVER_PID)"

# 5b. 后台启动 Python AI（端口 8000），日志写入文件，同时实时输出片段
AI_SERVER_SCRIPT="$PROJECT_DIR/scripts/start-ai-server.sh"
AI_LOG="$PROJECT_DIR/server/ai/ai_debug.log"
> "$AI_LOG"   # 清空旧日志，避免干扰排查

echo ">> 后台启动 AI 服务 (ai_server.py :8000) ..."
bash "$AI_SERVER_SCRIPT" >> "$AI_LOG" 2>&1 &
AI_PID=$!
echo "    AI 服务 PID: $AI_PID"
echo ""
echo "    ── 启动日志（实时）──────────────────"

# 等待 Node 服务就绪
echo ""
echo "▶ [5.5/6] 等待 Node 服务就绪..."
for i in $(seq 1 20); do
  if curl -s http://localhost:4000/api/stats > /dev/null 2>&1; then
    echo "    ✓ Node 服务已就绪"
    break
  fi
  sleep 0.5
done

echo ""
echo "▶ [5.6/6] 等待 AI 服务就绪..."
AI_READY=0
LAST_LOG_LEN=0
for i in $(seq 1 80); do
  # 每 1s 输出新增日志（方便实时看 import / key 错误）
  if [ -f "$AI_LOG" ]; then
    CURR_LEN=$(wc -c < "$AI_LOG" 2>/dev/null || echo 0)
    if [ "$CURR_LEN" -gt "$LAST_LOG_LEN" ] 2>/dev/null; then
      tail -n +$((LAST_LOG_LEN == 0 ? 1 : 999999)) "$AI_LOG" 2>/dev/null \
        | head -c $((CURR_LEN - LAST_LOG_LEN)) \
        | while IFS= read -r line; do echo "      | $line"; done
      LAST_LOG_LEN=$CURR_LEN
    fi
  fi

  RESPONSE=$(curl -s http://localhost:8000/health 2>/dev/null || true)
  if [ -n "$RESPONSE" ]; then
    echo ""
    echo "    ✓ AI 服务已就绪：$RESPONSE"
    echo ""
    echo "    ── API 日志持续输出（按 Ctrl+C 退出） ──"
    # 后台持续 tail AI 日志到终端，让用户实时看到每次 API 调用
    tail -f "$AI_LOG" &
    TAIL_PID=$!
    AI_READY=1
    break
  fi
  sleep 0.5
done

echo "    ────────────────────────────────────"
if [ "$AI_READY" -eq 0 ]; then
  echo ""
  echo "    ✗ AI 未在 40s 内就绪"
  echo ""
  echo "    📋 最近 30 行日志："
  tail -30 "$AI_LOG" 2>/dev/null | while IFS= read -r line; do echo "      $line"; done
  echo ""
  echo "    📋 /health 实际响应："
  curl -sv http://localhost:8000/health 2>&1 || echo "      （端口无响应，服务可能未启动或崩溃）"
  echo ""
  echo "    🔍 排查方向："
  echo "      1. 检查 server/.env 是否配置了 DEEPSEEK_API_KEY"
  echo "      2. 安装依赖: pip install -r server/ai/requirements.txt"
  echo "      3. Python 路径不对: bash scripts/resolve-python.sh 单独测试"
  echo "      4. 端口 8000 被占用: netstat -ano | findstr 8000"
  echo "      5. 查看完整日志: tail -f server/ai/ai_debug.log"
fi

# ── 6. 启动 Electron ─────────────────────────────────────
echo ""
echo "▶ [6/6] 启动 Electron 应用..."
echo "    提示：窗口出现后即可使用"
echo ""

# 清理函数：退出时关闭所有子进程
cleanup() {
  echo ""
  echo "▶ 正在关闭所有服务..."
  kill $TAIL_PID 2>/dev/null || true
  kill $SERVER_PID 2>/dev/null || true
  kill $AI_PID 2>/dev/null || true
  pkill -f "ai_server.py" 2>/dev/null || true
  echo "    ✓ 所有服务已关闭"
}
trap cleanup EXIT INT TERM

# 启动 Electron（前台运行，等待退出）
npx electron .
