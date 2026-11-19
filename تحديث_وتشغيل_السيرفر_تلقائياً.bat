@echo off
chcp 65001 >nul
cd /d "%~dp0"
title تحديث وإعادة تشغيل سيرفر عطاء الغري تلقائياً
color 0A
cls

echo ======================================================================
echo      ★ تحديث وإعادة تشغيل سيرفر عطاء الغري للصرافة تلقائياً ★
echo ======================================================================
echo.
echo [1/4] إيقاف النسخة القديمة من السيرفر على المنافذ 3000 و 8844 (إن وجدت)...

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ports = @(3000, 8844); foreach ($p in $ports) { try { Get-NetTCPConnection -LocalPort $p -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { if ($_ -gt 4) { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } } } catch {} }" >nul 2>&1

for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr ":3000 :8844" ^| findstr "LISTENING"') do (
    if not "%%a"=="0" taskkill /PID %%a /F >nul 2>&1
)

timeout /t 1 /nobreak >nul

echo [2/4] تجهيز مجلدات الفيديوهات والإعلانات (1080p HD)...
if not exist "%~dp0public\uploads\ads" mkdir "%~dp0public\uploads\ads" >nul 2>&1
if not exist "%~dp0data" mkdir "%~dp0data" >nul 2>&1

echo [3/4] التحقق من بيئة Node.js وتشغيل المحرك الجديد في الخلفية...
where node >nul 2>nul
if %errorlevel% neq 0 (
    if exist "%~dp0node_runtime\node.exe" (
        set "PATH=%~dp0node_runtime;%PATH%"
    ) else (
        echo [خطأ] لم يتم العثور على Node.js على هذا الجهاز!
        pause
        exit /b 1
    )
)

set "VBS_BG=%~dp0تشغيل_السيرفر_بالخلفية.vbs"
set "BAT_RUN=%~dp0حل_مشكلة_502_وتشغيل_السيرفر_فوراً.bat"
(
echo Set WshShell = CreateObject^("WScript.Shell"^)
echo WshShell.CurrentDirectory = "%~dp0."
echo WshShell.Run "cmd /c """"%BAT_RUN%""""", 0, False
echo Set WshShell = Nothing
) > "%VBS_BG%"

wscript.exe "%VBS_BG%"

echo [4/4] انتظار جاهزية السيرفر وفحص الاتصال...
timeout /t 3 /nobreak >nul

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3000/api/health' -UseBasicParsing -TimeoutSec 5; if ($r.StatusCode -eq 200) { Write-Host '[✓] السيرفر يعمل الآن بأحدث نسخة ومستعد لرفع فيديوهات 1080p HD!' -ForegroundColor Green } else { Write-Host '[!] السيرفر قيد التشغيل، حاول فتح اللوحة بعد ثوانٍ.' -ForegroundColor Yellow } } catch { Write-Host '[!] يرجى الانتظار 5 ثوانٍ ثم تحديث الصفحة (Ctrl+F5).' -ForegroundColor Yellow }"

echo.
echo ======================================================================
echo   تمت العملية بنجاح! حدّث صفحة لوحة التحكم بالمتصفح (Ctrl+F5) وارفع الفيديو.
echo ======================================================================
echo.
pause
