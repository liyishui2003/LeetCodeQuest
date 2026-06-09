@echo off
setlocal EnableExtensions
chcp 65001 >nul
title LeetCodeQuest Launcher

echo.
echo ========================================
echo        LeetCodeQuest starting...
echo ========================================
echo.

:: 切换到脚本所在目录
cd /d "%~dp0"
if errorlevel 1 (
    echo [ERROR] cannot cd to project folder: %~dp0
    pause
    exit /b 1
)
set "LCQ_ROOT=%~dp0"

:: ── 1. 清理旧进程（释放端口 4000 / 8000）────────────────────
echo [1/5] 清理旧进程（端口 4000 / 8000）...

for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":4000 " ^| findstr "LISTENING" 2^>nul') do (
    echo     终止占用 4000 端口的进程 PID: %%a
    taskkill /F /PID %%a >nul 2>&1
)

for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8000 " ^| findstr "LISTENING" 2^>nul') do (
    echo     终止占用 8000 端口的进程 PID: %%a
    taskkill /F /PID %%a >nul 2>&1
)

echo     旧进程已清理
timeout /t 1 /nobreak >nul

:: ── 2. 检查环境 ─────────────────────────────────────────────
echo.
echo [2/5] 检查环境...
node -v >nul 2>&1
if errorlevel 1 (
    echo [错误] 未找到 Node.js！
    echo        请先安装 Node.js: https://nodejs.org
    pause
    exit /b 1
)
for /f %%v in ('node -v') do echo     Node.js: %%v

:: 检查 Python
python --version >nul 2>&1
if errorlevel 1 (
    python3 --version >nul 2>&1
    if errorlevel 1 (
        echo [错误] 未找到 Python！
        echo        请先安装 Python 3: https://www.python.org
        echo        安装时记得勾选 "Add Python to PATH"
        pause
        exit /b 1
    )
    set PYTHON_CMD=python3
) else (
    set PYTHON_CMD=python
)
for /f %%v in ('%PYTHON_CMD% --version') do echo     Python: %%v

:: 检查 node_modules
if not exist "node_modules" (
    echo.
    echo [提示] 未找到 node_modules，正在安装依赖（首次运行需要几分钟）...
    npm install
    if errorlevel 1 (
        echo [错误] npm install 失败，请检查网络后重试
        pause
        exit /b 1
    )
)

if not exist "server\node_modules" (
    echo     安装 server 依赖...
    cd server
    npm install
    cd ..
)

:: 检查 Python 依赖
%PYTHON_CMD% -c "import fastapi" >nul 2>&1
if errorlevel 1 (
    echo.
    echo [提示] Python 依赖未安装，正在安装（首次运行需要几分钟）...
    %PYTHON_CMD% -m pip install -r server\ai\requirements.txt
    if errorlevel 1 (
        echo [错误] Python 依赖安装失败，请检查网络后重试
        pause
        exit /b 1
    )
    echo     Python 依赖安装完成
)

:: ── 3. 打包前端代码 ──────────────────────────────────────────
echo.
echo [3/5] Webpack 打包前端...
call npx webpack --config webpack.config.js
if errorlevel 1 (
    echo [错误] Webpack 打包失败
    pause
    exit /b 1
)
echo     打包完成

:: ── 4. 启动 AI 服务 + 日志监控窗口 (端口 8000) ───────────────
echo.
echo [4/5] 启动 AI 服务 (端口 8000)...

if not exist "server\ai\ai_debug.log" (
    type nul > "server\ai\ai_debug.log"
)

:: 窗口 1：AI 服务（uvicorn 控制台输出 / 启动报错）
start "LeetCodeQuest AI Server" cmd /k call "%LCQ_ROOT%scripts\start-ai-server.bat"

:: 窗口 2：实时 tail ai_debug.log（请求/响应与 API 层记录的异常）
start "LeetCodeQuest AI Logs" cmd /k call "%LCQ_ROOT%scripts\watch-ai-log.bat"

echo     AI 服务窗口: LeetCodeQuest AI Server
echo     日志监控窗口: LeetCodeQuest AI Logs  （实时刷新 ai_debug.log）
echo     等待 AI 服务就绪...
timeout /t 5 /nobreak >nul

:: ── 5. 启动 Electron ─────────────────────────────────────────
echo.
echo [5/5] 启动 Electron 应用...
echo     提示：窗口出现后，AI 服务约需 3-5 秒初始化
echo.
call npx electron .

echo.
echo 应用已关闭。
pause
