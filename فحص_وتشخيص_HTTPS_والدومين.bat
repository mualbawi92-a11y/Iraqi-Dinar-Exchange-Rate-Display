@echo off
chcp 65001 >nul
title فحص وتشخيص دومين ataarates.net وشهادة HTTPS والمنفذ 443
cls
echo ==============================================================================
echo       أداة الفحص والتشخيص الذاتي لدومين ataarates.net وشهادة SSL (بورت 443)
echo ==============================================================================
echo.
echo [1/5] جاري فحص عمل محرك Node.js الداخلي (بورت 3000)...
powershell -NoProfile -Command "try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 3; Write-Host ' [✓] محرك البيانات الداخلي يعمل بنجاح على بورت 3000' -ForegroundColor Green } catch { Write-Host ' [!] تنبيه: السيرفر الداخلي على بورت 3000 غير مشتغل. يرجى تشغيل حل_مشكلة_502_وتشغيل_السيرفر_فوراً.bat' -ForegroundColor Yellow }"

echo.
echo [2/5] جاري فحص حالة خدمة IIS على الويندوز سيرفر...
powershell -NoProfile -Command "try { $s = Get-Service -Name W3SVC -ErrorAction SilentlyContinue; if ($s.Status -eq 'Running') { Write-Host ' [✓] خدمة IIS (W3SVC) تعمل بشكل سليم' -ForegroundColor Green } else { Write-Host ' [!] خدمة IIS ليست في وضع التشغيل حالياً' -ForegroundColor Yellow } } catch { Write-Host ' [-] تعذر التحقق من خدمة IIS' -ForegroundColor Gray }"

echo.
echo [3/5] جاري فحص استماع المنفذ 443 (HTTPS) على السيرفر...
powershell -NoProfile -Command "$p443 = Get-NetTCPConnection -LocalPort 443 -State Listen -ErrorAction SilentlyContinue; if ($p443) { Write-Host ' [✓] المنفذ 443 مفتوح ومستعد لاستقبال اتصالات HTTPS' -ForegroundColor Green } else { Write-Host ' [!] المنفذ 443 لا يستمع حالياً. يرجى إضافة HTTPS Binding في IIS' -ForegroundColor Yellow }"

echo.
echo [4/5] جاري فحص مطابقة الدومين ataarates.net وشهادة SSL...
powershell -NoProfile -Command "$domain = 'ataarates.net'; try { $req = [System.Net.HttpWebRequest]::Create('https://' + $domain); $req.Timeout = 5000; $resp = $req.GetResponse(); Write-Host (' [✓] تم الاتصال بالرابط الرسمي بنجاح: https://' + $domain + ' (كود الرد: ' + [int]$resp.StatusCode + ')') -ForegroundColor Green; $resp.Close(); } catch { Write-Host (' [!] تنبيه أثناء الاتصال الخارجي: ' + $_.Exception.Message) -ForegroundColor Yellow; Write-Host '     (ملاحظة: إذا كنت تختبر من داخل نفس شبكة السيرفر، تأكد من إعدادات NAT Loopback أو فحص الرابط عبر هاتفك)' -ForegroundColor Gray }"

echo.
echo [5/5] فحص شهادات SSL الموجودة في مجلد certs...
powershell -NoProfile -Command "if (Test-Path 'certs\ataarates_net.crt') { Write-Host ' [✓] ملف الشهادة ataarates_net.crt موجود في مجلد certs' -ForegroundColor Green } else { Write-Host ' [-] ملف ataarates_net.crt غير موجود في certs (يمكن تثبيته مباشرة في IIS)' -ForegroundColor Gray }; if (Test-Path 'certs\ataarates_net.p7b') { Write-Host ' [✓] ملف السلسلة ataarates_net.p7b موجود وجاهز للاستيراد في IIS' -ForegroundColor Green }"

echo.
echo ==============================================================================
echo  الروابط الرسمية المعتمدة لبرنامج عطاء الغري:
echo  1. لوحة التحكم:        https://ataarates.net/
echo  2. شاشة التلفزيون:     https://ataarates.net/#display
echo  3. تطبيق الموبايل:     https://ataarates.net/#mobile
echo ==============================================================================
echo.
pause
