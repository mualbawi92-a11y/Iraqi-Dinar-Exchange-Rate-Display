#!/bin/bash
set -e

echo "1. Building frontend..."
npm run build

echo "2. Bundling desktop server..."
npx esbuild desktop_server.ts --bundle --platform=node --format=cjs --outfile=dist/desktop_bundle.cjs

echo "3. Compiling Windows EXE..."
mkdir -p public/downloads
npx --yes pkg@5.8.1 -t node18-win-x64 dist/desktop_bundle.cjs -o public/downloads/ExchangeRates_System.exe

echo "4. Creating Windows Distribution Directory..."
rm -rf /tmp/windows_dist
mkdir -p /tmp/windows_dist/ExchangeRates_App
cp public/downloads/ExchangeRates_System.exe /tmp/windows_dist/ExchangeRates_App/
cp -r dist /tmp/windows_dist/ExchangeRates_App/
mkdir -p /tmp/windows_dist/ExchangeRates_App/data
mkdir -p /tmp/windows_dist/ExchangeRates_App/certs
cp data/exchange_rates_database.json /tmp/windows_dist/ExchangeRates_App/data/ 2>/dev/null || true

# Add one-click launcher BAT
cat << 'EOF' > /tmp/windows_dist/ExchangeRates_App/تشغيل_البرنامج.bat
@echo off
chcp 65001 >nul
title برنامج إدارة وشاشات عرض أسعار الصرف - العراق
color 0A
echo ======================================================================
echo    جاري تشغيل برنامج إدارة وعرض أسعار الصرف (Node.js مباشر)...
echo ======================================================================
start "" "%~dp0ExchangeRates_System.exe"
timeout /t 2 >nul
start http://localhost:3000/admin
exit
EOF

# Add instructions text file
cat << 'EOF' > /tmp/windows_dist/ExchangeRates_App/README_دليل_التشغيل.txt
======================================================================
     برنامج إدارة وشاشات عرض أسعار الصرف والعملات الأجنبية - العراق
======================================================================

طريقة التشغيل السريع:
1. انقر نقرتين مزدوجتين على ملف:
   ExchangeRates_System.exe
   أو ملف الاختصار: تشغيل_البرنامج.bat

2. سيفتح البرنامج تلقائياً في المتصفح على العنوان:
   - لوحة التحكم:  http://localhost:3000/admin
   - المنفذ المباشر (HTTP + HTTPS معاً): http://localhost:8844/display

----------------------------------------------------------------------
طريقة ربط شاشات التلفزيون (Smart TV) والموبايل:
1. تأكد أن شاشة التلفزيون أو الهاتف متصل بنفس شبكة الواي فاي (Wi-Fi) أو الراوتر.
2. افتح الرابط على الشاشة أو الهاتف:
   http://<SERVER-IP>:8844/display
3. لتشغيل HTTPS مباشرة على المنفذ 443 و 8844 من داخل Node.js بدون IIS:
   - افتح لوحة التحكم -> الشبكة والدومين (Domain & Network)
   - ارفع ملفات شهادة SSL (.crt + .ca-bundle + .key أو .pem أو .pfx / .p12)
   - أدخل كلمة مرور PFX إن وجدت ثم فعّل HTTPS مباشرة.

مع خالص التحية، نتمنى لكم التوفيق والرزق الواسع.
======================================================================
EOF

echo "5. Compressing into public/downloads/ExchangeRates_Package.zip..."
node ./scripts/make_zip.js

# Also copy the zip and exe to dist/downloads so it is served in production static build too
mkdir -p dist/downloads
cp public/downloads/ExchangeRates_System.exe dist/downloads/
cp public/downloads/ExchangeRates_Package.zip dist/downloads/

echo "Done! Windows EXE and Package ready in public/downloads and dist/downloads!"
