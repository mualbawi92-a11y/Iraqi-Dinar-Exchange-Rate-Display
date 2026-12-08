@echo off
cd /d "%~dp0"
title ATAA Rates - Update and Restart Server (Direct Node.js)
color 0A

set "ATAA_BAT=%~f0"
set "ATAA_DIR=%~dp0"

net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [*] Requesting Administrator privileges to restart the server engine...
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath $env:ATAA_BAT -Verb RunAs" >nul 2>&1
    if %errorlevel% equ 0 exit /b 0
)

cls

echo ======================================================================
echo   ATAA Rates Server - Update and Restart Engine (Direct Node.js)
echo ======================================================================
echo.
echo [*] Working Folder: %ATAA_DIR%
echo [1/4] Stopping old server processes in memory (IIS untouched)...

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$dir = $env:ATAA_DIR.ToLower().TrimEnd('\'); " ^
  "Get-CimInstance Win32_Process -Filter \"Name='node.exe' OR Name='ExchangeRates_System.exe'\" -ErrorAction SilentlyContinue | Where-Object { " ^
  "  ($_.ExecutablePath -and $_.ExecutablePath.ToLower().StartsWith($dir)) -or " ^
  "  ($_.CommandLine -and ($_.CommandLine.ToLower().Contains('server.cjs') -or $_.CommandLine.ToLower().Contains('start_server.js') -or $_.CommandLine.ToLower().Contains('desktop_server'))) " ^
  "} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; " ^
  "$ports = @(3000, 8844, 443); foreach ($p in $ports) { try { Get-NetTCPConnection -LocalPort $p -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { if ($_ -gt 4) { $proc = Get-Process -Id $_ -ErrorAction SilentlyContinue; if ($proc -and ($proc.ProcessName -ieq 'node' -or $proc.ProcessName -ieq 'ExchangeRates_System')) { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } } } } catch {} }" >nul 2>&1

timeout /t 2 /nobreak >nul

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$stuck = @(); foreach ($p in @(3000, 8844)) { try { Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | ForEach-Object { if ($_.OwningProcess -gt 4) { $pr = Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue; if ($pr) { $stuck += ($pr.ProcessName + ' (PID:' + $pr.Id + ' Port:' + $p + ')') } } } } catch {} }; " ^
  "if ($stuck.Count -gt 0) { Write-Host ('[!] WARNING: Port still in use by: ' + ($stuck -join ', ') + ' -- Run as Administrator or close ExchangeRates_System.exe.') -ForegroundColor Yellow }"

echo [2/4] Ensuring data, certs, and uploads directories exist...
if not exist "%~dp0public\uploads\ads" mkdir "%~dp0public\uploads\ads" >nul 2>&1
if not exist "%~dp0data" mkdir "%~dp0data" >nul 2>&1
if not exist "%~dp0certs" mkdir "%~dp0certs" >nul 2>&1

echo [3/4] Locating Node.js runtime and starting updated server engine...
set "NODE_EXE="
if exist "%~dp0runtime\node.exe" (
    set "NODE_EXE=%~dp0runtime\node.exe"
    set "PATH=%~dp0runtime;%PATH%"
) else if exist "%~dp0node_runtime\node.exe" (
    set "NODE_EXE=%~dp0node_runtime\node.exe"
    set "PATH=%~dp0node_runtime;%PATH%"
) else if exist "%LOCALAPPDATA%\Programs\ATAA Rates\runtime\node.exe" (
    set "NODE_EXE=%LOCALAPPDATA%\Programs\ATAA Rates\runtime\node.exe"
    set "PATH=%LOCALAPPDATA%\Programs\ATAA Rates\runtime;%PATH%"
) else (
    for /f "delims=" %%I in ('where node 2^>nul') do (
        if not defined NODE_EXE set "NODE_EXE=%%I"
    )
)

if not defined NODE_EXE (
    echo [ERROR] Node.js not found in runtime\node.exe, node_runtime\node.exe, or PATH!
    pause
    exit /b 1
)

if not exist "%~dp0dist\server.cjs" (
    echo [ERROR] dist\server.cjs was not found inside (%~dp0^)!
    echo         Make sure you extracted the update (.zip^) into the actual server folder.
    pause
    exit /b 1
)

set "ENTRY_SCRIPT=%~dp0dist\server.cjs"
if exist "%~dp0scripts\start_server.js" (
    set "ENTRY_SCRIPT=%~dp0scripts\start_server.js"
)

echo     - Node:  %NODE_EXE%
echo     - Entry: %ENTRY_SCRIPT%

set "PORT=3000"
set "NODE_ENV=production"
set "ATAA_NODE=%NODE_EXE%"
set "ATAA_ENTRY=%ENTRY_SCRIPT%"

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$q=[char]34; Start-Process -FilePath $env:ATAA_NODE -ArgumentList ($q + $env:ATAA_ENTRY + $q) -WorkingDirectory $env:ATAA_DIR -WindowStyle Hidden"

echo [4/4] Verifying updated engine and SSL / Key Vault endpoints on port 3000...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ok = $false; $code = 0; " ^
  "for ($i = 0; $i -lt 15; $i++) { " ^
  "  Start-Sleep -Seconds 1; " ^
  "  try { " ^
  "    $r = Invoke-WebRequest -Uri ('http://127.0.0.1:3000/api/system/ssl-status?t=' + $i) -UseBasicParsing -TimeoutSec 3; " ^
  "    $code = $r.StatusCode; " ^
  "    if ($code -eq 200 -and ($r.Content -match 'keyVault' -or $r.Content -match 'csrReissue')) { $ok = $true; break } " ^
  "  } catch {} " ^
  "}; " ^
  "if ($ok) { Write-Host '[OK] Server updated and restarted with the latest engine (Key Vault + CSR + SSL ready)!' -ForegroundColor Green } " ^
  "elseif ($code -eq 200) { Write-Host '[!] Port 3000 responded, but an OLD server instance is still active. Close ExchangeRates_System.exe or run as Administrator.' -ForegroundColor Yellow } " ^
  "else { Write-Host '[!] Server did not answer on port 3000 within 15s. Run diagnose_server.bat to inspect startup logs.' -ForegroundColor Yellow }"

echo.
echo ======================================================================
echo   Done! Server is running via Node.js on ports 3000, 8844, and 443.
echo   Refresh your browser with Ctrl+F5.
echo ======================================================================
echo.
pause
