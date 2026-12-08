@echo off
cd /d "%~dp0"
title Ataa Al-Ghari Exchange - Direct Node.js HTTP/HTTPS Server
set PORT=3000
set NODE_ENV=production

set "NODE_EXE="
if exist "%~dp0runtime\node.exe" (
    set "NODE_EXE=%~dp0runtime\node.exe"
    set "PATH=%~dp0runtime;%PATH%"
) else if exist "%~dp0node_runtime\node.exe" (
    set "NODE_EXE=%~dp0node_runtime\node.exe"
    set "PATH=%~dp0node_runtime;%PATH%"
) else (
    for /f "delims=" %%I in ('where node 2^>nul') do (
        if not defined NODE_EXE set "NODE_EXE=%%I"
    )
)

if not defined NODE_EXE (
    echo [ERROR] Node.js not found in runtime\node.exe, node_runtime\node.exe, or PATH.
    if /I not "%~1"=="/silent" pause
    exit /b 1
)

if exist "%~dp0scripts\start_server.js" (
    "%NODE_EXE%" "%~dp0scripts\start_server.js"
) else (
    "%NODE_EXE%" "%~dp0dist\server.cjs"
)
if %errorlevel% neq 0 (
    if /I not "%~1"=="/silent" pause
)
