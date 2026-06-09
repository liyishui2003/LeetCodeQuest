#!/usr/bin/env bash
# 选出能真正执行 import sys 的 Python（避开 Windows Store 的 python3 占位，exit 49）
resolve_python() {
  local c exe
  for c in python python3 "py -3" py; do
    case "$c" in
      "py -3")
        if command -v py >/dev/null 2>&1 && py -3 -c "import sys" >/dev/null 2>&1; then
          echo "py -3"
          return 0
        fi
        ;;
      py)
        if command -v py >/dev/null 2>&1 && py -3 -c "import sys" >/dev/null 2>&1; then
          echo "py -3"
          return 0
        fi
        ;;
      *)
        if command -v "$c" >/dev/null 2>&1 && "$c" -c "import sys" >/dev/null 2>&1; then
          echo "$c"
          return 0
        fi
        ;;
    esac
  done
  return 1
}
