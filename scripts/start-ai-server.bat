@echo off
chcp 65001 >nul
cd /d "%~dp0..\server\ai"
if errorlevel 1 (
  echo [ERROR] cannot cd to server\ai
  pause
  exit /b 1
)

title LeetCodeQuest AI Server

if not defined PYTHON_CMD (
  where python >nul 2>&1 && (set "PYTHON_CMD=python") || set "PYTHON_CMD=python3"
)

echo [AI] cwd: %CD%
echo [AI] python: %PYTHON_CMD%
echo.

%PYTHON_CMD% ai_server.py

echo.
echo [AI] process exited. see errors above.
pause
