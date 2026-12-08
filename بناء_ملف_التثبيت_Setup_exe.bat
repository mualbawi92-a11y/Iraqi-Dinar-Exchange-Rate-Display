@echo off
chcp 65001 >nul
title بناء مثبت الويندوز ATAA-Rates-Setup.exe
echo ========================================================
echo   جاري بناء ملف التثبيت الاحترافي ATAA-Rates-Setup.exe
echo ========================================================

if not exist "node_modules" (
    echo [1/4] جاري تثبيت حزم المشروع...
    call npm install
)

echo [2/4] جاري بناء واجهات ومحرك التطبيق (npm run build)...
call npm run build

echo [3/4] جاري تنزيل محرك Node.js المستقل للويندوز...
if not exist "installer_payload\runtime\node.exe" (
    mkdir "installer_payload\runtime" 2>nul
    powershell -Command "Invoke-WebRequest -Uri 'https://nodejs.org/dist/v20.18.0/win-x64/node.exe' -OutFile 'installer_payload\runtime\node.exe'"
)
if not exist "client_installer_payload\runtime\node.exe" (
    mkdir "client_installer_payload\runtime" 2>nul
    powershell -Command "Invoke-WebRequest -Uri 'https://nodejs.org/dist/v20.18.0/win-x64/node.exe' -OutFile 'client_installer_payload\runtime\node.exe'"
)

echo [4/4] جاري تجميع المثبت عبر NSIS...
where makensis >nul 2>nul
if %errorlevel% neq 0 (
    echo.
    echo تنبيه: يلزم تثبيت برنامج NSIS المجاني (https://nsis.sourceforge.io) لضغط وتوليد ملف .exe
    echo أو يمكنك تحميل الملف الجاهز والمبني مسبقاً مباشرة من السيرفر.
    pause
    exit /b
)

cd installer_build
makensis build_launcher.nsi
copy "ATAA Rates.exe" "..\installer_payload\" /Y >nul
makensis installer.nsi
cd ..

echo.
echo ========================================================
echo   تم بناء ملف التثبيت بنجاح: ATAA-Rates-Setup.exe
echo ========================================================
pause
