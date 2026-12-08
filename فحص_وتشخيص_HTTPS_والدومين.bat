@echo off
title ATAA Rates - HTTPS & Domain SSL Diagnostic (Ports 443 & 8844)
cls
echo ==============================================================================
echo   ATAA Rates - Direct Node.js HTTPS & SSL Diagnostic Tool (No IIS)
echo ==============================================================================
echo.
echo [1/5] Checking internal Node.js engine (port 3000)...
powershell -NoProfile -Command "try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 3; Write-Host (' [OK] Node.js engine running on port 3000 (version v' + $r.version + ')') -ForegroundColor Green } catch { Write-Host ' [!] Server is NOT running on port 3000. Run update_and_restart_server.bat or start_server.bat.' -ForegroundColor Yellow }"

echo.
echo [2/5] Checking SSL & Key Vault status from /api/system/ssl-status...
powershell -NoProfile -Command "try { $s = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/system/ssl-status' -TimeoutSec 4; Write-Host ('  - Configured Domain: ' + $s.configuredDomain) -ForegroundColor Cyan; Write-Host ('  - Certificate Valid (canActivate): ' + $s.canActivate) -ForegroundColor Cyan; Write-Host ('  - HTTPS Active (isHttpsActive): ' + $s.isHttpsActive) -ForegroundColor Cyan; Write-Host ('  - Port 443 Active: ' + $s.listeners.port443Active) -ForegroundColor Cyan; Write-Host ('  - Port 8844 (HTTP+HTTPS): ' + $s.listeners.port8844HttpsReady) -ForegroundColor Cyan; Write-Host ('  - Key Vault Supported: ' + [bool]$s.capabilities.keyVault) -ForegroundColor Cyan; if ($s.missingFiles.Count -gt 0) { Write-Host (' [!] Missing Files: ' + ($s.missingFiles -join ', ')) -ForegroundColor Yellow }; if ($s.validationErrors.Count -gt 0) { Write-Host (' [!] Validation Errors: ' + ($s.validationErrors -join ' | ')) -ForegroundColor Red } } catch { Write-Host ' [-] Could not query /api/system/ssl-status' -ForegroundColor Gray }"

echo.
echo [3/5] Checking TCP listeners on ports 443 and 8844...
powershell -NoProfile -Command "$p443 = Get-NetTCPConnection -LocalPort 443 -State Listen -ErrorAction SilentlyContinue; if ($p443) { Write-Host ' [OK] Port 443 is listening' -ForegroundColor Green } else { Write-Host ' [!] Port 443 is NOT listening (requires valid matched SSL cert + Admin privileges)' -ForegroundColor Yellow }; $p8844 = Get-NetTCPConnection -LocalPort 8844 -State Listen -ErrorAction SilentlyContinue; if ($p8844) { Write-Host ' [OK] Port 8844 is listening (Dual HTTP + HTTPS)' -ForegroundColor Green }"

echo.
echo [4/5] Checking certs folder (.crt, .ca-bundle, .key, .pem, .pfx, .p12)...
powershell -NoProfile -Command "if (Test-Path 'certs') { $files = Get-ChildItem 'certs' -File | Where-Object { -not $_.Name.StartsWith('.') }; if ($files.Count -gt 0) { foreach ($f in $files) { Write-Host (' [OK] ' + $f.Name + ' (' + $f.Length + ' bytes)') -ForegroundColor Green } } else { Write-Host ' [!] certs folder is empty -- upload SSL files in Admin > Network & Domain' -ForegroundColor Yellow } } else { Write-Host ' [!] certs folder missing' -ForegroundColor Yellow }"

echo.
echo [5/5] Testing live HTTPS connectivity on ports 443 and 8844...
powershell -NoProfile -Command "$domain = 'ataarates.net'; try { $s = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/system/ssl-status' -TimeoutSec 3; if ($s.configuredDomain) { $domain = $s.configuredDomain } } catch {}; foreach ($p in @(443, 8844)) { $u = if ($p -eq 443) { 'https://' + $domain + '/api/health' } else { 'https://' + $domain + ':' + $p + '/api/health' }; try { $req = [System.Net.HttpWebRequest]::Create($u); $req.Timeout = 5000; $resp = $req.GetResponse(); Write-Host (' [OK] Live HTTPS passed: ' + $u + ' (HTTP ' + [int]$resp.StatusCode + ')') -ForegroundColor Green; $resp.Close(); } catch { Write-Host (' [!] Failed ' + $u + ': ' + $_.Exception.Message) -ForegroundColor Yellow } }"

echo.
echo ==============================================================================
echo  All URLs run directly via Node.js (without IIS):
echo  - Admin Panel:    https://ataarates.net/admin  or  http://ataarates.net:8844/admin
echo  - Display Screen: https://ataarates.net/display or http://ataarates.net:8844/display
echo ==============================================================================
echo.
pause
