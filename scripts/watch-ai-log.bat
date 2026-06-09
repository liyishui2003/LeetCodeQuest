@echo off
chcp 65001 >nul
setlocal EnableExtensions

cd /d "%~dp0.."
if errorlevel 1 (
  echo [ERROR] cannot cd to project root from %~dp0
  pause
  exit /b 1
)

set "LOGFILE=%CD%\server\ai\ai_debug.log"
if not exist "%LOGFILE%" type nul > "%LOGFILE%"

title LeetCodeQuest AI Logs
echo.
echo [LeetCodeQuest] AI log monitor
echo   log file: %LOGFILE%
echo   (closing this window does not stop AI server)
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Content -LiteralPath '%LOGFILE%' -Wait -Tail 100 -Encoding UTF8"
set "PS_ERR=%ERRORLEVEL%"

if not "%PS_ERR%"=="0" (
  echo.
  echo [ERROR] log monitor failed, code=%PS_ERR%
  echo         check PowerShell or log file path.
)

echo.
pause
endlocal
