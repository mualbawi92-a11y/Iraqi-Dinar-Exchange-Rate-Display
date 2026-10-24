@echo off
title ATAA Rates Server Launcher
cd /d "%~dp0"

echo [1/3] Checking engine files...
if not exist "%~dp0runtime\node.exe" (
    echo [ERROR] runtime\node.exe not found!
    pause
    exit /b 1
)
if not exist "%~dp0dist\server.cjs" (
    echo [ERROR] dist\server.cjs not found!
    pause
    exit /b 1
)

echo [2/3] Cleaning stale sessions and starting server...
taskkill /F /IM node.exe >nul 2>&1
timeout /t 1 /nobreak >nul

set NODE_ENV=production
set PORT=3000
start "ATAA Rates Server Engine" /D "%~dp0" "%~dp0runtime\node.exe" "%~dp0dist\server.cjs"

echo [3/3] Checking port 3000...
timeout /t 3 /nobreak >nul

echo Opening browser...
start http://127.0.0.1:3000

echo.
echo ===================================================
echo ATAA Rates Server is running on http://127.0.0.1:3000
echo ===================================================
timeout /t 4 >nul
exit
