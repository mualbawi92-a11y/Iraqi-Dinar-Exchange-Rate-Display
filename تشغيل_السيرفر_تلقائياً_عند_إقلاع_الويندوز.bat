@echo off
chcp 65001 >nul
title تثبيت التشغيل التلقائي لسيرفر عطاء الغري
color 0A
cls

echo ======================================================================
echo     تثبيت التشغيل التلقائي لسيرفر عطاء الغري مع بدء تشغيل الويندوز
echo ======================================================================
echo.

set "STARTUP_FOLDER=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "SHORTCUT_PATH=%STARTUP_FOLDER%\AtaaRatesServer.vbs"
set "CURRENT_DIR=%~dp0"

echo Set WshShell = CreateObject("WScript.Shell") > "%SHORTCUT_PATH%"
echo WshShell.CurrentDirectory = "%CURRENT_DIR:~0,-1%" >> "%SHORTCUT_PATH%"
echo WshShell.Run "cmd /c ""%CURRENT_DIR%حل_مشكلة_502_وتشغيل_السيرفر_فوراً.bat""", 0, False >> "%SHORTCUT_PATH%"
echo Set WshShell = Nothing >> "%SHORTCUT_PATH%"

echo [✓] تم التثبيت بنجاح تام!
echo السيرفر سيعمل الآن تلقائياً في الخلفية في كل مرة يتم فيها تشغيل أو إعادة تشغيل الويندوز سيرفر.
echo لن تواجه خطأ 502 بعد الآن حتى لو أُعيد تشغيل الجهاز!
echo.
pause
