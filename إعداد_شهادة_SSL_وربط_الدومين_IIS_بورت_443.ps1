<#
.SYNOPSIS
  إعداد شهادة SSL وربط دومين ataarates.net و www.ataarates.net على المنفذ 443 في IIS تلقائياً.
#>

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Write-Host "==============================================================================" -ForegroundColor Cyan
Write-Host "      أداة إعداد شهادة SSL وربط المنفذ 443 في IIS لدومين ataarates.net" -ForegroundColor Cyan
Write-Host "==============================================================================" -ForegroundColor Cyan
Write-Host ""

# 1. التأكد من صلاحيات المدير
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "[!] تنبيه: يرجى تشغيل هذا السكربت بصلاحيات مسؤول (Run as Administrator) لتعديل إعدادات IIS." -ForegroundColor Yellow
}

# 2. فحص وحدة WebAdministration
Import-Module WebAdministration -ErrorAction SilentlyContinue

$siteName = "Default Web Site"
$sites = Get-Website -ErrorAction SilentlyContinue
if ($sites) {
    # ابحث عن موقع مرتبط بـ ataarates أو اختر الموقع الأول النشط
    $targetSite = $sites | Where-Object { $_.Name -like "*Rates*" -or $_.Name -like "*Ataa*" } | Select-Object -First 1
    if ($targetSite) {
        $siteName = $targetSite.Name
    } elseif ($sites.Count -gt 0) {
        $siteName = $sites[0].Name
    }
}

Write-Host " [i] الموقع المستهدف في IIS: $siteName" -ForegroundColor White

# 3. فحص الشهادات المطابقة لـ ataarates.net في مخزن ويندوز
$cert = Get-ChildItem -Path Cert:\LocalMachine\My, Cert:\LocalMachine\WebHosting | 
    Where-Object { $_.Subject -like "*ataarates.net*" -or ($_.Extensions | Where-Object { $_.Format(1) -like "*ataarates.net*" }) } | 
    Select-Object -First 1

if ($cert) {
    Write-Host " [✓] تم العثور على شهادة صالحة في مخزن ويندوز: $($cert.Subject)" -ForegroundColor Green
    Write-Host "     تاريخ الانتهاء: $($cert.NotAfter.ToString('yyyy-MM-dd'))" -ForegroundColor Gray
    Write-Host "     بصمة الإبهام (Thumbprint): $($cert.Thumbprint)" -ForegroundColor Gray

    # إضافة أو تحديث الـ Binding لـ ataarates.net
    try {
        $existingBinding = Get-WebBinding -Name $siteName -Port 443 -HostHeader "ataarates.net" -ErrorAction SilentlyContinue
        if (-not $existingBinding) {
            New-WebBinding -Name $siteName -Protocol https -Port 443 -HostHeader "ataarates.net" -SslFlags 1
            Write-Host " [✓] تم إنشاء HTTPS Binding للمنفذ 443 لدومين ataarates.net" -ForegroundColor Green
        }
        
        # ربط الشهادة
        $binding = Get-Item "IIS:\SslBindings\0.0.0.0!443!ataarates.net" -ErrorAction SilentlyContinue
        if (-not $binding) {
            $cert | New-Item "IIS:\SslBindings\0.0.0.0!443!ataarates.net" -SslFlags 1 -Force
            Write-Host " [✓] تم ربط شهادة SSL بالدومين ataarates.net بنجاح!" -ForegroundColor Green
        }

        # الدومين الفرعي www.ataarates.net
        $existingWww = Get-WebBinding -Name $siteName -Port 443 -HostHeader "www.ataarates.net" -ErrorAction SilentlyContinue
        if (-not $existingWww) {
            New-WebBinding -Name $siteName -Protocol https -Port 443 -HostHeader "www.ataarates.net" -SslFlags 1
            $cert | New-Item "IIS:\SslBindings\0.0.0.0!443!www.ataarates.net" -SslFlags 1 -Force
            Write-Host " [✓] تم إنشاء وربط HTTPS Binding لـ www.ataarates.net" -ForegroundColor Green
        }
    } catch {
        Write-Host " [!] تنبيه أثناء الربط التلقائي: $($_.Exception.Message)" -ForegroundColor Yellow
    }
} else {
    Write-Host " [-] لم يتم العثور على شهادة مثبتة مسبقاً في مخزن Windows Certificate Store." -ForegroundColor Yellow
    Write-Host "     طريقة التثبيت السريعة:" -ForegroundColor White
    Write-Host "     1. افتح IIS Manager -> Server Certificates." -ForegroundColor White
    Write-Host "     2. اضغط Complete Certificate Request واختر ataarates_net.p7b" -ForegroundColor White
    Write-Host "     3. ثم أعد تشغيل هذا الملف لربط المنفذ 443 أوتوماتيكياً." -ForegroundColor White
}

Write-Host ""
Write-Host "==============================================================================" -ForegroundColor Cyan
Write-Host " الرابط المباشر الرسمي المعتمد: https://ataarates.net/" -ForegroundColor Green
Write-Host "==============================================================================" -ForegroundColor Cyan
