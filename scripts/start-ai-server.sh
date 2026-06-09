#!/usr/bin/env bash
# 独立窗口运行：前台启动 ai_server.py，控制台可见 uvicorn / 启动报错
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/server/ai"

# shellcheck source=resolve-python.sh
source "$(dirname "$0")/resolve-python.sh"

if [ -z "${PYTHON_BIN:-}" ]; then
  PYTHON_BIN="$(resolve_python)" || true
fi
if [ -z "${PYTHON_BIN:-}" ]; then
  echo "[ERROR] No working Python found."
  echo "        Git Bash 常会误用 Windows Store 的 python3 (exit 49)."
  echo "        Install Anaconda/Python and ensure 'python' works: python -c \"import sys\""
  read -rp "Press Enter to close..."
  exit 1
fi

if [ -f "$ROOT/server/.env" ]; then
  DEEPSEEK_API_KEY=$(grep '^DEEPSEEK_API_KEY' "$ROOT/server/.env" | cut -d'=' -f2- | tr -d '"' | tr -d "'" | tr -d ' ')
  export DEEPSEEK_API_KEY
  DASHSCOPE_API_KEY=$(grep '^DASHSCOPE_API_KEY' "$ROOT/server/.env" | cut -d'=' -f2- | tr -d '"' | tr -d "'" | tr -d ' ')
  export DASHSCOPE_API_KEY
fi

PY_EXE="$($PYTHON_BIN -c 'import sys; print(sys.executable)' 2>&1)"
PY_VER="$($PYTHON_BIN --version 2>&1)"

echo "========================================"
echo " LeetCodeQuest AI Server  :8000"
echo " cwd:  $(pwd)"
echo " cmd:  $PYTHON_BIN"
echo " exe:  $PY_EXE"
echo " ver:  $PY_VER"
if [ -n "$DEEPSEEK_API_KEY" ]; then
  echo " key:  DEEPSEEK_API_KEY is set (${DEEPSEEK_API_KEY:0:8}****)"
else
  echo " key:  DEEPSEEK_API_KEY is NOT set — edit server/.env"
fi
echo " health: http://localhost:8000/health"
echo "========================================"
echo ""

set +e
$PYTHON_BIN -u ai_server.py 2>&1
CODE=$?

echo ""
echo "[AI] process exited, code=$CODE"
if [ "$CODE" -ne 0 ]; then
  echo "     if code=49 on Git Bash: usually wrong python3 stub — should show anaconda python above"
fi
read -rp "Press Enter to close this window..."
