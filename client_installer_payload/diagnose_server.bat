@echo off
title ATAA Rates Diagnostic Tool
cd /d "%~dp0"

echo ===================================================
echo             ATAA Rates Server Diagnostic
echo ===================================================
echo.

echo [1] Checking Node Runtime...
if exist "%~dp0runtime\node.exe" (
    echo [OK] runtime\node.exe found.
) else (
    echo [ERROR] runtime\node.exe missing!
)

echo [2] Checking Server Bundle...
if exist "%~dp0dist\server.cjs" (
    echo [OK] dist\server.cjs found.
) else (
    echo [ERROR] dist\server.cjs missing!
)

echo [3] Stopping old node processes...
taskkill /F /IM node.exe >nul 2>&1
timeout /t 1 /nobreak >nul

echo [4] Starting server in console mode...
echo (If there are any errors they will be shown below)
echo ===================================================
echo.

set NODE_ENV=production
set PORT=3000
"%~dp0runtime\node.exe" "%~dp0dist\server.cjs"
pause
