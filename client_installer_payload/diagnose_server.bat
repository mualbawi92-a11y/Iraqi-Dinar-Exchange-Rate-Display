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

echo [2] Checking Server Bundle and Certs Folder...
if exist "%~dp0dist\server.cjs" (
    echo [OK] dist\server.cjs found.
) else (
    echo [ERROR] dist\server.cjs missing!
)
if not exist "%~dp0certs" mkdir "%~dp0certs" >nul 2>&1

echo [3] Stopping previous ATAA Node server instances only...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$dir = '%~dp0'.ToLower(); Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" -ErrorAction SilentlyContinue | Where-Object { ($_.ExecutablePath -and $_.ExecutablePath.ToLower().StartsWith($dir)) -or ($_.CommandLine -and $_.CommandLine.ToLower().Contains('server.cjs')) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
timeout /t 1 /nobreak >nul

echo [4] Starting Direct Node.js HTTP / HTTPS server in console mode...
echo ===================================================
echo.

set NODE_ENV=production
set PORT=3000
"%~dp0runtime\node.exe" "%~dp0dist\server.cjs"
pause
