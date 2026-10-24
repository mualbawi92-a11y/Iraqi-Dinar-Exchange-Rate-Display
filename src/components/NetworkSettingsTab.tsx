import React, { useState, useEffect, useRef } from 'react';
import { 
  Globe, 
  Server, 
  CheckCircle2, 
  Copy, 
  ExternalLink, 
  Tv, 
  Smartphone, 
  ShieldCheck, 
  Download, 
  Flame, 
  Radio, 
  Info,
  RefreshCw,
  AlertTriangle,
  Lock,
  Layers,
  Key,
  FileCheck,
  Check,
  Sparkles,
  Terminal,
  ShieldAlert,
  UploadCloud,
  File,
  Trash2,
  Plus
} from 'lucide-react';
import QRCode from 'qrcode';
import { ShopInfo } from '../types';

interface NetworkSettingsTabProps {
  shopInfo: ShopInfo;
  onUpdateShopInfo: (updated: Partial<ShopInfo>) => Promise<boolean | void>;
}

export const NetworkSettingsTab: React.FC<NetworkSettingsTabProps> = ({
  shopInfo,
  onUpdateShopInfo,
}) => {
  const [domain, setDomain] = useState<string>(shopInfo.customDomain || 'ataarates.net');
  const [port, setPort] = useState<string>(shopInfo.serverPort ? String(shopInfo.serverPort) : '443');
  const [protocol, setProtocol] = useState<'http' | 'https'>(shopInfo.enableHttps === false ? 'http' : 'https');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
  const [localIps, setLocalIps] = useState<string[]>([]);
  const [activeConnections, setActiveConnections] = useState<number>(1);
  const [isLoadingInfo, setIsLoadingInfo] = useState(false);

  // SSL Diagnostic and Upload state
  const [sslStatus, setSslStatus] = useState<any>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<{ success: boolean; text: string } | null>(null);
  const [isTestingSsl, setIsTestingSsl] = useState(false);
  const [sslTestResult, setSslTestResult] = useState<{ success: boolean; message: string; testedUrl?: string } | null>(null);
  const [extractedDomainsFromUpload, setExtractedDomainsFromUpload] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync state if shopInfo updates externally
  useEffect(() => {
    if (shopInfo.customDomain) setDomain(shopInfo.customDomain);
    if (shopInfo.serverPort) setPort(String(shopInfo.serverPort));
    if (shopInfo.enableHttps !== undefined) setProtocol(shopInfo.enableHttps ? 'https' : 'http');
  }, [shopInfo.customDomain, shopInfo.serverPort, shopInfo.enableHttps]);

  // Fetch local server network info and SSL status for current domain
  const fetchNetworkInfo = async (checkDomain?: string) => {
    setIsLoadingInfo(true);
    const target = checkDomain || domain || shopInfo.customDomain || 'ataarates.net';
    try {
      const [netRes, sslRes] = await Promise.all([
        fetch('/api/system/network-config'),
        fetch(`/api/system/ssl-status?domain=${encodeURIComponent(target)}`)
      ]);

      if (netRes.ok) {
        const data = await netRes.json();
        if (data.success) {
          if (data.localIps && Array.isArray(data.localIps)) setLocalIps(data.localIps);
          if (data.activeConnections) setActiveConnections(data.activeConnections);
          if (data.customDomain && !shopInfo.customDomain) setDomain(data.customDomain);
          if (data.serverPort && !shopInfo.serverPort) setPort(String(data.serverPort));
        }
      }

      if (sslRes.ok) {
        const sslData = await sslRes.json();
        if (sslData.success) {
          setSslStatus(sslData);
          if (sslData.extractedDomains && sslData.extractedDomains.length > 0) {
            setExtractedDomainsFromUpload(sslData.extractedDomains);
          }
        }
      }
    } catch (e) {
      // Fallback
    } finally {
      setIsLoadingInfo(false);
    }
  };

  useEffect(() => {
    fetchNetworkInfo();
  }, []);

  // Compute clean URLs dynamically based on user input
  const cleanDomain = domain.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '') || 'ataarates.net';
  const cleanPort = port.trim();
  const portSuffix = cleanPort && cleanPort !== '80' && cleanPort !== '443' ? `:${cleanPort}` : '';
  const baseUrl = cleanDomain ? `${protocol}://${cleanDomain}${portSuffix}` : 'https://ataarates.net';

  const links = {
    admin: baseUrl ? `${baseUrl}/` : 'https://ataarates.net/',
    display: baseUrl ? `${baseUrl}/#display` : 'https://ataarates.net/#display',
    mobile: baseUrl ? `${baseUrl}/#mobile` : 'https://ataarates.net/#mobile',
  };

  // Generate QR Code for the live display or mobile view
  useEffect(() => {
    const targetUrl = links.display || links.admin;
    if (targetUrl) {
      QRCode.toDataURL(targetUrl, {
        width: 200,
        margin: 1,
        color: {
          dark: '#004d2e',
          light: '#ffffff'
        }
      })
        .then(url => setQrCodeUrl(url))
        .catch(() => setQrCodeUrl(''));
    } else {
      setQrCodeUrl('');
    }
  }, [links.display, links.admin]);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleSave = async (e?: React.FormEvent, overrideDomain?: string) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setSaveSuccess(false);

    const targetDomainToSave = overrideDomain || cleanDomain;
    const parsedPort = parseInt(cleanPort, 10);
    const validPort = !isNaN(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 443;

    const payload: Partial<ShopInfo> = {
      customDomain: targetDomainToSave,
      serverPort: validPort,
      enableHttps: protocol === 'https'
    };

    try {
      await onUpdateShopInfo(payload);

      try {
        await fetch('/api/system/network-config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } catch (err) {}

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4000);
      fetchNetworkInfo(targetDomainToSave);
    } catch (err) {
      console.error('Failed to save network config:', err);
    } finally {
      setIsSaving(false);
    }
  };

  // Upload handler for user-provided certificates (.crt, .ca-bundle, .p7b, .key, .pfx)
  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsUploading(true);
    setUploadMessage(null);

    let successCount = 0;
    let lastExtracted: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const fileContent = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          if (file.name.endsWith('.pfx') || file.name.endsWith('.p12') || file.name.endsWith('.p7b')) {
            reader.readAsDataURL(file);
          } else {
            reader.readAsText(file);
          }
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = (e) => reject(e);
        });

        const res = await fetch('/api/system/upload-ssl', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            fileContent,
            autoSetDomain: false
          })
        });

        const data = await res.json();
        if (data.success) {
          successCount++;
          if (data.extractedDomains && data.extractedDomains.length > 0) {
            lastExtracted = data.extractedDomains;
            setExtractedDomainsFromUpload(data.extractedDomains);
          }
        }
      } catch (e: any) {
        console.error('Error uploading file:', file.name, e);
      }
    }

    setIsUploading(false);

    if (successCount > 0) {
      setUploadMessage({
        success: true,
        text: `تم رفع (${successCount}) ملف شهادة بنجاح إلى السيرفر!`
      });
      fetchNetworkInfo();
    } else {
      setUploadMessage({
        success: false,
        text: 'فشل رفع الملفات. يرجى التأكد من صلاحية الملف والمحاولة ثانية.'
      });
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Delete an uploaded file
  const handleDeleteFile = async (fileName: string) => {
    if (!confirm(`هل أنت متأكد من حذف ملف (${fileName}) من السيرفر؟`)) return;
    try {
      const res = await fetch(`/api/system/ssl-file?fileName=${encodeURIComponent(fileName)}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (data.success) {
        setUploadMessage({ success: true, text: `تم حذف (${fileName}) بنجاح.` });
        fetchNetworkInfo();
      }
    } catch (e) {
      console.error('Failed to delete file:', e);
    }
  };

  // Apply domain extracted from certificate
  const handleApplyExtractedDomain = (d: string) => {
    const clean = d.replace(/^\*\./, '');
    setDomain(clean);
    setProtocol('https');
    setPort('443');
    handleSave(undefined, clean);
  };

  // Live SSL connection test
  const handleTestSsl = async () => {
    setIsTestingSsl(true);
    setSslTestResult(null);
    try {
      const res = await fetch('/api/system/test-ssl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: cleanDomain })
      });
      const data = await res.json();
      setSslTestResult({
        success: Boolean(data.success),
        message: data.message || data.error || 'تم إجراء فحص الاتصال.',
        testedUrl: data.testedUrl
      });
    } catch (err: any) {
      setSslTestResult({
        success: false,
        message: 'فشل الفحص: ' + (err?.message || 'تعذر الاتصال بالخادم')
      });
    } finally {
      setIsTestingSsl(false);
    }
  };

  // Script Download Helpers (Dynamically tailored to the user's active domain)
  const downloadFile = (filename: string, content: string, type: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const downloadIisSetupScript = () => {
    const targetDomain = cleanDomain;
    const certFileName = sslStatus?.files?.p7bFileName || sslStatus?.files?.certFileName || 'certificate.p7b';
    const script = `# ==============================================================================
# سكربت تثبيت شهادة SSL وضبط المنفذ 443 في IIS لدومين ${targetDomain}
# تم توليد هذا السكربت ديناميكياً ليتطابق مع دومينك المختار
# ==============================================================================
Import-Module WebAdministration -ErrorAction SilentlyContinue

$siteName = "Default Web Site"
$targetDomain = "${targetDomain}"
$wwwDomain = "www." + $targetDomain

$sites = Get-Website -ErrorAction SilentlyContinue
if ($sites) {
    $target = $sites | Where-Object { $_.Name -like "*Rates*" -or $_.Name -like "*Ataa*" } | Select-Object -First 1
    if ($target) { $siteName = $target.Name }
}

Write-Host "الموقع المستهدف في IIS: $siteName" -ForegroundColor Cyan
Write-Host "الدومين المستهدف: $targetDomain" -ForegroundColor Yellow

# البحث عن شهادة مطابقة للدومين
$cert = Get-ChildItem -Path Cert:\\LocalMachine\\My, Cert:\\LocalMachine\\WebHosting | 
    Where-Object { $_.Subject -like "*$targetDomain*" -or ($_.Extensions | Where-Object { $_.Format(1) -like "*$targetDomain*" }) } | 
    Select-Object -First 1

if ($cert) {
    Write-Host "[✓] تم العثور على الشهادة: $($cert.Subject)" -ForegroundColor Green
    
    # 1. ربط الدومين الأساسي
    if (-not (Get-WebBinding -Name $siteName -Port 443 -HostHeader $targetDomain -ErrorAction SilentlyContinue)) {
        New-WebBinding -Name $siteName -Protocol https -Port 443 -HostHeader $targetDomain -SslFlags 1
    }
    $cert | New-Item "IIS:\\SslBindings\\0.0.0.0!443!$targetDomain" -SslFlags 1 -Force -ErrorAction SilentlyContinue

    # 2. ربط الدومين الفرعي www
    if (-not (Get-WebBinding -Name $siteName -Port 443 -HostHeader $wwwDomain -ErrorAction SilentlyContinue)) {
        New-WebBinding -Name $siteName -Protocol https -Port 443 -HostHeader $wwwDomain -SslFlags 1
    }
    $cert | New-Item "IIS:\\SslBindings\\0.0.0.0!443!$wwwDomain" -SslFlags 1 -Force -ErrorAction SilentlyContinue

    Write-Host "[✓] تم ربط المنفذ 443 بنجاح! الرابط: https://$targetDomain/" -ForegroundColor Green
} else {
    Write-Host "[!] افتح IIS Manager واضغط Complete Certificate Request واختر ملف (${certFileName}) أولاً" -ForegroundColor Yellow
}
pause
`;
    downloadFile(`تثبيت_شهادة_SSL_وضبط_IIS_لدومين_${targetDomain}.ps1`, script, 'text/plain;charset=utf-8');
  };

  const downloadDirectServerBat = () => {
    const targetPort = cleanPort || '443';
    const batContent = `@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Exchange Rates Server - Port ${targetPort}
set PORT=${targetPort}
set NODE_ENV=production

where node >nul 2>nul
if %errorlevel% neq 0 (
    if exist "%~dp0node_runtime\\node.exe" (
        set "PATH=%~dp0node_runtime;%PATH%"
    ) else (
        echo [ERROR] Node.js not found. Please install Node.js.
        pause
        exit /b 1
    )
)

echo [✓] تشغيل السيرفر على المنفذ: ${targetPort}...
node scripts/start_server.js
if %errorlevel% neq 0 (
    pause
)
`;
    downloadFile(`تشغيل_السيرفر_المباشر_بورت_${targetPort}.bat`, batContent, 'text/plain;charset=utf-8');
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      
      {/* Top Banner: Dynamic Domain & HTTPS Status */}
      <div className="bg-gradient-to-r from-[#003822] via-[#004d2e] to-[#046c42] rounded-3xl p-6 sm:p-7 text-white shadow-lg relative overflow-hidden">
        <div className="absolute top-0 left-0 w-80 h-80 bg-emerald-400/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 bg-emerald-500/20 text-emerald-200 px-3 py-1 rounded-full text-xs font-bold border border-emerald-400/30">
              <Sparkles className="w-4 h-4 text-emerald-300" />
              <span>إدارة شهادات SSL الحرة والدومينات المخصصة (بدون قيود)</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              الدومين الفعّال حالياً: <span className="text-emerald-300 font-mono" dir="ltr">{baseUrl}/</span>
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100/90 max-w-2xl leading-relaxed">
              ارفع ملف شهادتك (<span className="font-mono text-emerald-200">.crt / .p7b / .ca-bundle / .key / .pfx</span>) مباشرة، وسيقوم النظام بالتعامل معها تلقائياً وقراءة الدومينات المسجلة فيها وتطبيقها على المنفذ <strong>443</strong> بدون قيود على اسم دومين محدد.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={handleTestSsl}
              disabled={isTestingSsl}
              className="flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-bold rounded-xl text-xs transition shadow-md disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isTestingSsl ? 'animate-spin' : ''}`} />
              <span>{isTestingSsl ? 'جاري الفحص المباشر...' : 'فحص اتصال HTTPS المباشر'}</span>
            </button>

            <a
              href={baseUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 active:scale-95 text-white font-bold rounded-xl text-xs transition border border-white/20"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>فتح الرابط المباشر</span>
            </a>
          </div>
        </div>

        {/* Live Test Result Banner if triggered */}
        {sslTestResult && (
          <div className={`mt-4 p-3.5 rounded-2xl border flex items-center justify-between text-xs font-bold ${
            sslTestResult.success 
              ? 'bg-emerald-950/70 border-emerald-400/50 text-emerald-200' 
              : 'bg-rose-950/70 border-rose-400/50 text-rose-200'
          }`}>
            <div className="flex items-center gap-2">
              {sslTestResult.success ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />}
              <span>{sslTestResult.message}</span>
            </div>
            {sslTestResult.testedUrl && (
              <span className="font-mono text-[11px] opacity-75" dir="ltr">{sslTestResult.testedUrl}</span>
            )}
          </div>
        )}
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* Left Column: Direct File Uploader & Domain Config (7 cols) */}
        <div className="lg:col-span-7 space-y-6">

          {/* 1. Direct SSL File Upload Box (رفع ملف الشهادة للبرنامج) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <UploadCloud className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-slate-800 text-sm">رفع ملفات شهادة SSL للسيرفر</h3>
              </div>
              <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                يدعم .crt, .p7b, .ca-bundle, .key, .pfx
              </span>
            </div>

            {/* Drag & Drop Area */}
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleUploadFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all duration-200 ${
                isDragging 
                  ? 'border-emerald-500 bg-emerald-50/60 scale-[1.01]' 
                  : 'border-slate-300 hover:border-emerald-600 hover:bg-slate-50/70 bg-slate-50/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".crt,.cer,.pem,.ca-bundle,.p7b,.key,.pfx,.p12"
                onChange={(e) => handleUploadFiles(e.target.files)}
                className="hidden"
              />

              <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mb-3 shadow-xs">
                {isUploading ? (
                  <RefreshCw className="w-6 h-6 animate-spin text-emerald-700" />
                ) : (
                  <UploadCloud className="w-6 h-6" />
                )}
              </div>

              <h4 className="text-sm font-bold text-slate-800">
                {isUploading ? 'جاري رفع وفحص ملف الشهادة...' : 'اسحب وأفلت ملفات الشهادة هنا، أو اضغط للاختيار من جهازك'}
              </h4>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
                يمكنك رفع ملف الشهادة الأساسي (<span className="font-mono font-bold text-slate-700">.crt / .p7b</span>)، ملف السلسلة (<span className="font-mono font-bold text-slate-700">.ca-bundle</span>)، أو المفتاح الخاص (<span className="font-mono font-bold text-slate-700">.key / .pfx</span>).
              </p>
            </div>

            {/* Upload Notification Message */}
            {uploadMessage && (
              <div className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-bold ${
                uploadMessage.success ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}>
                {uploadMessage.success ? <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />}
                <span>{uploadMessage.text}</span>
              </div>
            )}

            {/* Extracted Domains from uploaded certificate */}
            {extractedDomainsFromUpload.length > 0 && (
              <div className="p-4 bg-emerald-50/70 rounded-2xl border border-emerald-200/80 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-950">
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>تم استخراج الدومينات التالية تلقائياً من شهادتك المرفوعة:</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {extractedDomainsFromUpload.map((d) => {
                    const isSelected = domain.toLowerCase() === d.toLowerCase().replace(/^\*\./, '');
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => handleApplyExtractedDomain(d)}
                        className={`text-xs px-3 py-1.5 rounded-xl border font-mono font-bold transition flex items-center gap-1.5 shadow-2xs ${
                          isSelected
                            ? 'bg-[#004d2e] text-white border-[#004d2e]'
                            : 'bg-white hover:bg-emerald-100/60 text-emerald-900 border-emerald-300'
                        }`}
                        title="اضغط لاعتماد هذا الدومين كدومين رئيسي"
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                        <span>{d}</span>
                        {!isSelected && <span className="text-[10px] opacity-75 font-sans">(اضغط للاعتماد)</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* List of Files Currently Saved on Server */}
            {sslStatus?.uploadedFiles && sslStatus.uploadedFiles.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="text-xs font-bold text-slate-700 flex items-center justify-between">
                  <span>ملفات الشهادة المخزنة حالياً في السيرفر ({sslStatus.uploadedFiles.length}):</span>
                  <span className="text-[10px] text-slate-400 font-mono">certs/</span>
                </div>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden bg-slate-50/50">
                  {sslStatus.uploadedFiles.map((file: any) => (
                    <div key={file.name} className="p-2.5 flex items-center justify-between text-xs hover:bg-white transition">
                      <div className="flex items-center gap-2 min-w-0">
                        <File className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span className="font-mono font-bold text-slate-800 truncate" dir="ltr">{file.name}</span>
                        <span className="text-[10px] text-slate-400 font-mono shrink-0">
                          ({(file.size / 1024).toFixed(1)} KB)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteFile(file.name)}
                        className="p-1 hover:bg-rose-100 text-slate-400 hover:text-rose-600 rounded-lg transition"
                        title="حذف الملف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. Custom Domain & Network Form */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#004d2e]" />
                <h3 className="font-bold text-slate-800 text-sm">ضبط الدومين المخصص والمنفذ</h3>
              </div>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                أي دومين تريده (حر 100%)
              </span>
            </div>

            <form onSubmit={(e) => handleSave(e)} className="space-y-5">
              {/* Domain Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  اسم الدومين الذي تريده للنظام:
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                    <Globe className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                    placeholder="اكتب أي دومين تريده (مثال: mydomain.com أو ataarates.net)"
                    dir="ltr"
                    className="w-full pr-10 pl-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:bg-white focus:border-[#004d2e] focus:ring-2 focus:ring-[#004d2e]/20 outline-none transition"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  اكتب أي دومين يخص شركتك أو موقعك، وسيتعامل معه البرنامج بصورة متكاملة بدون قيود.
                </p>
              </div>

              {/* Port Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  رقم المنفذ العام (Server Port):
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                    <Radio className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={port}
                    onChange={(e) => setPort(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="443"
                    dir="ltr"
                    className="w-full pr-10 pl-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:bg-white focus:border-[#004d2e] focus:ring-2 focus:ring-[#004d2e]/20 outline-none transition"
                  />
                </div>

                {/* Port Presets */}
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <span className="text-[11px] text-slate-500 font-medium">منافذ:</span>
                  {[
                    { p: '443', label: '443 (HTTPS الرسمي - بدون كتابة بورت)' },
                    { p: '80', label: '80 (HTTP القياسي)' },
                    { p: '8844', label: '8844 (منفذ مباشر بديل)' },
                    { p: '3000', label: '3000 (محرك Node الداخلي)' },
                  ].map((preset) => (
                    <button
                      key={preset.p}
                      type="button"
                      onClick={() => {
                        setPort(preset.p);
                        if (preset.p === '443') setProtocol('https');
                        if (preset.p === '80') setProtocol('http');
                      }}
                      className={`text-xs px-2.5 py-1 rounded-lg border font-bold transition ${
                        port === preset.p
                          ? 'bg-[#004d2e] text-white border-[#004d2e]'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Protocol Radios */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  بروتوكول الأمان:
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label
                    className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                      protocol === 'https'
                        ? 'border-[#004d2e] bg-[#004d2e]/5 text-[#004d2e] font-bold'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="protocol"
                      value="https"
                      checked={protocol === 'https'}
                      onChange={() => setProtocol('https')}
                      className="sr-only"
                    />
                    <div className="w-4 h-4 rounded-full border border-slate-300 flex items-center justify-center shrink-0">
                      {protocol === 'https' && <div className="w-2 h-2 rounded-full bg-[#004d2e]" />}
                    </div>
                    <div className="text-xs">
                      <span className="font-mono font-bold block flex items-center gap-1">
                        <Lock className="w-3 h-3 text-emerald-600" />
                        HTTPS (مشفر وآمن - موصى به)
                      </span>
                      <span className="text-[10px] text-slate-500">يعمل على المنفذ 443 بدون أرقام</span>
                    </div>
                  </label>

                  <label
                    className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                      protocol === 'http'
                        ? 'border-[#004d2e] bg-[#004d2e]/5 text-[#004d2e] font-bold'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="protocol"
                      value="http"
                      checked={protocol === 'http'}
                      onChange={() => setProtocol('http')}
                      className="sr-only"
                    />
                    <div className="w-4 h-4 rounded-full border border-slate-300 flex items-center justify-center shrink-0">
                      {protocol === 'http' && <div className="w-2 h-2 rounded-full bg-[#004d2e]" />}
                    </div>
                    <div className="text-xs">
                      <span className="font-mono font-bold block">HTTP (غير مشفر)</span>
                      <span className="text-[10px] text-slate-500">للاختبار المحلي فقط</span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Save Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-[#004d2e] hover:bg-[#003822] active:scale-[0.99] text-white font-bold rounded-xl text-sm transition shadow-md disabled:opacity-50"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>جاري الحفظ والتفعيل...</span>
                    </>
                  ) : saveSuccess ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                      <span>تم حفظ وتفعيل إعدادات الدومين والـ HTTPS بنجاح! 🚀</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>حفظ وتفعيل إعدادات الدومين ({cleanDomain})</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

        </div>

        {/* Right Column: Live Links, QR Code & Dynamic Scripts (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Live Generated Links Card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-600 animate-pulse" />
                <h3 className="font-bold text-slate-800 text-sm">الروابط المباشرة أونلاين (بدون منافذ)</h3>
              </div>
              <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-mono">
                {protocol.toUpperCase()} / {cleanPort || '443'}
              </span>
            </div>

            {/* 1. Main Admin Link */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70 space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Server className="w-3.5 h-3.5 text-[#004d2e]" />
                  <span>لوحة التحكم الرئيسية (Admin):</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleCopy(links.admin, 'admin')}
                    className="p-1 hover:bg-slate-200 text-slate-500 rounded text-xs transition"
                    title="نسخ الرابط"
                  >
                    {copiedKey === 'admin' ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <a
                    href={links.admin}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1 hover:bg-slate-200 text-slate-500 rounded text-xs transition"
                    title="فتح في علامة تبويب جديدة"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
              <div className="font-mono text-xs text-slate-800 font-bold truncate bg-white px-2 py-1 rounded border border-slate-200/60" dir="ltr">
                {links.admin}
              </div>
            </div>

            {/* 2. TV Live Display Link */}
            <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200/70 space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                  <Tv className="w-3.5 h-3.5 text-emerald-700" />
                  <span>شاشة العرض للتلفزيون (Smart TV):</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleCopy(links.display, 'display')}
                    className="p-1 hover:bg-emerald-200/60 text-emerald-700 rounded text-xs transition"
                    title="نسخ الرابط"
                  >
                    {copiedKey === 'display' ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <a
                    href={links.display}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1 hover:bg-emerald-200/60 text-emerald-700 rounded text-xs transition"
                    title="فتح شاشة التلفزيون"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
              <div className="font-mono text-xs text-emerald-950 font-bold truncate bg-white px-2 py-1 rounded border border-emerald-200/60" dir="ltr">
                {links.display}
              </div>
            </div>

            {/* 3. Mobile Cashier Link */}
            <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/70 space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <Smartphone className="w-3.5 h-3.5 text-amber-700" />
                  <span>شاشة الموبايل والكاشير السريعة:</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleCopy(links.mobile, 'mobile')}
                    className="p-1 hover:bg-amber-200/60 text-amber-700 rounded text-xs transition"
                    title="نسخ الرابط"
                  >
                    {copiedKey === 'mobile' ? <CheckCircle2 className="w-3.5 h-3.5 text-amber-700" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <a
                    href={links.mobile}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1 hover:bg-amber-200/60 text-amber-700 rounded text-xs transition"
                    title="فتح نسخة الموبايل"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
              <div className="font-mono text-xs text-amber-950 font-bold truncate bg-white px-2 py-1 rounded border border-amber-200/60" dir="ltr">
                {links.mobile}
              </div>
            </div>

            {/* QR Code Preview */}
            {qrCodeUrl && (
              <div className="pt-2 flex flex-col items-center justify-center p-4 bg-slate-50 rounded-xl border border-slate-200/70 text-center">
                <div className="p-2 bg-white rounded-xl shadow-sm border border-slate-200">
                  <img src={qrCodeUrl} alt="QR Code" className="w-32 h-32 object-contain" />
                </div>
                <span className="text-[11px] font-bold text-slate-700 mt-2">
                  امسح الباركود لفتح شاشة العرض مباشرة على التلفزيون أو الهاتف
                </span>
                <span className="text-[10px] text-slate-500 font-mono mt-0.5" dir="ltr">
                  {links.display}
                </span>
              </div>
            )}
          </div>

          {/* Dynamic Helper Scripts for Windows Server */}
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-xs pb-2 border-b border-slate-200">
              <Terminal className="w-4 h-4 text-emerald-600" />
              <span>سكربتات الإعداد التلقائي المخصصة لدومين ({cleanDomain}):</span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              يقوم النظام بتوليد سكربتات ويندوز مخصصة فورياً باسم الدومين الذي حددته أعلاه، لتسهيل ضبط IIS وفتح المنافذ بضغطة زر واحدة:
            </p>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={downloadIisSetupScript}
                className="w-full flex items-center justify-between p-3 bg-white hover:bg-emerald-50/50 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 transition shadow-2xs group"
              >
                <div className="flex items-center gap-2">
                  <Download className="w-4 h-4 text-emerald-600 group-hover:scale-110 transition" />
                  <span>تحميل سكربت IIS بورت 443 لدومين ({cleanDomain})</span>
                </div>
                <span className="text-[10px] font-mono text-slate-400">.ps1</span>
              </button>

              <button
                type="button"
                onClick={downloadDirectServerBat}
                className="w-full flex items-center justify-between p-3 bg-white hover:bg-emerald-50/50 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 transition shadow-2xs group"
              >
                <div className="flex items-center gap-2">
                  <Download className="w-4 h-4 text-slate-600 group-hover:scale-110 transition" />
                  <span>تحميل ملف تشغيل السيرفر المباشر بورت ({cleanPort || '443'})</span>
                </div>
                <span className="text-[10px] font-mono text-slate-400">.bat</span>
              </button>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
};
