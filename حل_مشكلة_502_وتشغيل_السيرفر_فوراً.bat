@echo off
cd /d "%~dp0"
title Fix 502 Bad Gateway - Ataa Al-Ghari Exchange Server
set PORT=3000
set NODE_ENV=production

where node >nul 2>nul
if %errorlevel% neq 0 (
    if exist "%~dp0node_runtime\node.exe" (
        set "PATH=%~dp0node_runtime;%PATH%"
    ) else (
        echo [ERROR] Node.js not found.
        pause
        exit /b 1
    )
)

node scripts/start_server.js
if %errorlevel% neq 0 (
    pause
)
