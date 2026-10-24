@echo off
chcp 65001 >nul
title دمج شهادة SSL مع المفتاح الخاص لإنشاء ملف PFX لـ IIS
cls
echo ==============================================================================
echo        أداة دمج شهادة ataarates.net مع المفتاح الخاص وتوليد ملف PFX
echo ==============================================================================
echo.
echo هذه الأداة مخصصة لدمج:
echo   - الشهادة:      certs\ataarates_net.crt
echo   - المفتاح الخاص: certs\ataarates_net.key
echo   - سلسلة الوسيط: certs\ataarates_net.ca-bundle
echo إلى ملف حاوية PFX صالح للاستيراد بضغطة زر واحدة في IIS.
echo.

where openssl >nul 2>nul
if %errorlevel% neq 0 (
    echo [!] أداة OpenSSL غير مثبتة في مسار النظام PATH.
    echo.
    echo بدائل سهلة وسريعة:
    echo 1. إذا أنشأت طلب الشهادة أصلاً من داخل IIS عبر (Create Certificate Request):
    echo    فإن المفتاح الخاص موجود بالفعل داخل ويندوز! لا تحتاج لهذا الملف،
    echo    فقط افتح IIS واضغط (Complete Certificate Request) واختر ataarates_net.p7b.
    echo.
    echo 2. يمكنك استخدام أداة مجانية وسريعة مثل (DigiCert Certificate Utility) أو OpenSSL.
    echo.
    pause
    exit /b 1
)

if not exist "certs\ataarates_net.crt" (
    echo [خطأ] لم يتم العثور على ملف الشهادة certs\ataarates_net.crt
    echo يرجى نسخ ملف الشهادة إلى مجلد certs والمحاولة ثانية.
    pause
    exit /b 1
)

if not exist "certs\ataarates_net.key" (
    echo [خطأ] لم يتم العثور على المفتاح الخاص certs\ataarates_net.key
    echo يرجى وضع المفتاح الخاص المطابق باسم ataarates_net.key في مجلد certs.
    pause
    exit /b 1
)

echo [✓] جاري إنشاء ملف PFX المشفر...
openssl pkcs12 -export -out "certs\ataarates_net.pfx" -inkey "certs\ataarates_net.key" -in "certs\ataarates_net.crt" -certfile "certs\ataarates_net.ca-bundle"

if %errorlevel% equ 0 (
    echo.
    echo ==============================================================================
    echo  [✓] تم إنشاء ملف certs\ataarates_net.pfx بنجاح!
    echo  يمكنك الآن فتحه في ويندوز واستيراده مباشرة أو ربطه في IIS على المنفذ 443.
    echo ==============================================================================
) else (
    echo [خطأ] حدث خطأ أثناء الدمج. تأكد من تطابق المفتاح مع الشهادة.
)
echo.
pause
