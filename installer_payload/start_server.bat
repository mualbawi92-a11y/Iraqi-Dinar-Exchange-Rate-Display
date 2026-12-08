@echo off
title ATAA Rates Server Launcher
cd /d "%~dp0"

echo [1/3] Checking engine files and certs folder...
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
if not exist "%~dp0data" mkdir "%~dp0data" >nul 2>&1
if not exist "%~dp0certs" mkdir "%~dp0certs" >nul 2>&1

echo [2/3] Stopping previous ATAA Node instances (without touching other services)...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$dir = '%~dp0'.ToLower().TrimEnd('\\'); Get-CimInstance Win32_Process -Filter \"Name='node.exe' OR Name='ExchangeRates_System.exe'\" -ErrorAction SilentlyContinue | Where-Object { ($_.ExecutablePath -and $_.ExecutablePath.ToLower().StartsWith($dir)) -or ($_.CommandLine -and ($_.CommandLine.ToLower().Contains('server.cjs') -or $_.CommandLine.ToLower().Contains('start_server.js') -or $_.CommandLine.ToLower().Contains('desktop_server'))) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; $ports = @(3000, 8844, 443); foreach ($p in $ports) { try { Get-NetTCPConnection -LocalPort $p -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { if ($_ -gt 4) { $proc = Get-Process -Id $_ -ErrorAction SilentlyContinue; if ($proc -and ($proc.ProcessName -ieq 'node' -or $proc.ProcessName -ieq 'ExchangeRates_System')) { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } } } } catch {} }" >nul 2>&1
timeout /t 2 /nobreak >nul

set NODE_ENV=production
set PORT=3000
if exist "%~dp0scripts\start_server.js" (
    start "ATAA Rates Server Engine" /D "%~dp0" "%~dp0runtime\node.exe" "%~dp0scripts\start_server.js"
) else (
    start "ATAA Rates Server Engine" /D "%~dp0" "%~dp0runtime\node.exe" "%~dp0dist\server.cjs"
)

echo [3/3] Opening Admin Panel (Direct Node.js HTTP / HTTPS Engine)...
timeout /t 3 /nobreak >nul
start http://127.0.0.1:3000/admin

echo.
echo ===================================================
echo ATAA Rates Node.js Server is running:
echo - Admin: http://127.0.0.1:3000/admin
echo - Dual-Protocol Port 8844 (HTTP + HTTPS)
echo - Direct HTTPS Port 443 (if valid SSL certs exist in certs\)
echo ===================================================
timeout /t 4 >nul
exit
