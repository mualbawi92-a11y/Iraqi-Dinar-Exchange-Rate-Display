import React, { useState, useEffect, useRef } from 'react';
import { 
  Globe, 
  Server, 
  CheckCircle2, 
  Copy, 
  ExternalLink, 
  Radio, 
  Info,
  RefreshCw,
  RotateCcw,
  Save,
  Building2,
  Monitor
} from 'lucide-react';
import QRCode from 'qrcode';
import { ShopInfo } from '../types';

interface NetworkSettingsTabProps {
  shopInfo: ShopInfo;
  onUpdateShopInfo: (updated: Partial<ShopInfo>) => Promise<boolean | void>;
  onDraftChange?: (updated: Partial<ShopInfo>) => void;
  savedCounter?: number;
}

const normalizeHttpPort = (rawPort?: number | string | null): string => {
  if (rawPort === undefined || rawPort === null || rawPort === '') return '80';
  const str = String(rawPort).trim();
  if (!str || str === '443') return '80';
  return str;
};

export const NetworkSettingsTab: React.FC<NetworkSettingsTabProps> = ({
  shopInfo,
  onUpdateShopInfo,
  onDraftChange,
  savedCounter,
}) => {
  const [domain, setDomain] = useState<string>(shopInfo.customDomain || 'ataarates.net');
  const [port, setPort] = useState<string>(() => normalizeHttpPort(shopInfo.serverPort));
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isSavingLinks, setIsSavingLinks] = useState(false);
  const [linksSaved, setLinksSaved] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
  const [localIps, setLocalIps] = useState<string[]>([]);
  const [activeConnections, setActiveConnections] = useState<number>(1);
  const [branches, setBranches] = useState<Array<{ slug: string; name: string }>>([
    { slug: 'main', name: 'الفرع الرئيسي' },
  ]);
  const [selectedLinkBranch, setSelectedLinkBranch] = useState<string>(shopInfo.selectedLinkBranch || 'main');
  const [customWebsiteUrl, setCustomWebsiteUrl] = useState<string | null>(
    shopInfo.customWebsiteUrl ? shopInfo.customWebsiteUrl : null
  );
  const [customWebAppDisplayUrl, setCustomWebAppDisplayUrl] = useState<string | null>(
    shopInfo.customWebAppDisplayUrl ? shopInfo.customWebAppDisplayUrl : null
  );
  const [customWebAppAdminUrl, setCustomWebAppAdminUrl] = useState<string | null>(
    shopInfo.customWebAppAdminUrl ? shopInfo.customWebAppAdminUrl : null
  );

  const isDirtyDomainRef = useRef<boolean>(false);
  const isDirtyLinksRef = useRef<boolean>(false);

  // Reset dirty locks whenever parent ControlPanel completes a full save
  useEffect(() => {
    if (savedCounter && savedCounter > 0) {
      isDirtyDomainRef.current = false;
      isDirtyLinksRef.current = false;
    }
  }, [savedCounter]);

  // Sync state if shopInfo updates externally and user is not editing
  useEffect(() => {
    if (!isDirtyDomainRef.current) {
      if (shopInfo.customDomain !== undefined) setDomain(shopInfo.customDomain || 'ataarates.net');
      if (shopInfo.serverPort !== undefined) setPort(normalizeHttpPort(shopInfo.serverPort));
    }
    if (!isDirtyLinksRef.current) {
      if (shopInfo.selectedLinkBranch !== undefined) setSelectedLinkBranch(shopInfo.selectedLinkBranch || 'main');
      if (shopInfo.customWebsiteUrl !== undefined) {
        setCustomWebsiteUrl(shopInfo.customWebsiteUrl ? shopInfo.customWebsiteUrl : null);
      }
      if (shopInfo.customWebAppDisplayUrl !== undefined) {
        setCustomWebAppDisplayUrl(shopInfo.customWebAppDisplayUrl ? shopInfo.customWebAppDisplayUrl : null);
      }
      if (shopInfo.customWebAppAdminUrl !== undefined) {
        setCustomWebAppAdminUrl(shopInfo.customWebAppAdminUrl ? shopInfo.customWebAppAdminUrl : null);
      }
    }
  }, [
    shopInfo.customDomain,
    shopInfo.serverPort,
    shopInfo.selectedLinkBranch,
    shopInfo.customWebsiteUrl,
    shopInfo.customWebAppDisplayUrl,
    shopInfo.customWebAppAdminUrl,
  ]);

  // Fetch local server network info and registered branches
  const fetchNetworkInfo = async () => {
    try {
      const [netRes, branchesRes] = await Promise.all([
        fetch('/api/system/network-config'),
        fetch('/api/branches'),
      ]);

      if (netRes.ok) {
        const data = await netRes.json();
        if (data.success) {
          if (data.localIps && Array.isArray(data.localIps)) setLocalIps(data.localIps);
          if (data.activeConnections) setActiveConnections(data.activeConnections);
          if (data.customDomain && !shopInfo.customDomain && !isDirtyDomainRef.current) {
            setDomain(data.customDomain);
          }
          if (data.serverPort && !shopInfo.serverPort && !isDirtyDomainRef.current) {
            setPort(normalizeHttpPort(data.serverPort));
          }
        }
      }

      if (branchesRes.ok) {
        const bData = await branchesRes.json();
        if (bData?.success && Array.isArray(bData.branches)) {
          const seen = new Set<string>();
          const normalizedList: Array<{ slug: string; name: string }> = [];
          const hasMain = bData.branches.some((b: any) => b?.slug === 'main');
          if (!hasMain) {
            seen.add('main');
            normalizedList.push({ slug: 'main', name: shopInfo.name || 'الفرع الرئيسي' });
          }
          for (const b of bData.branches) {
            const slug = typeof b?.slug === 'string' ? b.slug.trim() : '';
            if (!slug || seen.has(slug)) continue;
            seen.add(slug);
            normalizedList.push({
              slug,
              name: typeof b?.name === 'string' && b.name.trim() ? b.name.trim() : slug,
            });
          }
          if (normalizedList.length > 0) {
            setBranches(normalizedList);
          }
        }
      }
    } catch {
      // Ignore fallback errors
    }
  };

  useEffect(() => {
    fetchNetworkInfo();
  }, []);

  // Compute clean HTTP-only URLs dynamically (/admin & /display?branch=...)
  const cleanDomain = domain.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '') || 'ataarates.net';
  const cleanPort = normalizeHttpPort(port);
  const portSuffix = cleanPort && cleanPort !== '80' ? `:${cleanPort}` : '';
  const baseUrl = cleanDomain ? `http://${cleanDomain}${portSuffix}` : 'http://ataarates.net';

  const normalizedBranch = selectedLinkBranch.trim() || 'main';
  const branchQuery = `?branch=${encodeURIComponent(normalizedBranch)}`;

  const defaultLinks = {
    website: `${baseUrl}/display${branchQuery}`,
    webAppDisplay: `${baseUrl}/display${branchQuery}`,
    webAppAdmin: `${baseUrl}/admin`,
  };

  const effectiveWebsiteUrl = (customWebsiteUrl ?? '').trim() || defaultLinks.website;
  const effectiveWebAppDisplayUrl = (customWebAppDisplayUrl ?? '').trim() || defaultLinks.webAppDisplay;
  const effectiveWebAppAdminUrl = (customWebAppAdminUrl ?? '').trim() || defaultLinks.webAppAdmin;

  // Generate QR Code strictly for the Display-only Web App URL
  useEffect(() => {
    const targetUrl = effectiveWebAppDisplayUrl;
    if (targetUrl) {
      QRCode.toDataURL(targetUrl, {
        width: 200,
        margin: 1,
        color: {
          dark: '#004d2e',
          light: '#ffffff',
        },
      })
        .then((url) => setQrCodeUrl(url))
        .catch(() => setQrCodeUrl(''));
    } else {
      setQrCodeUrl('');
    }
  }, [effectiveWebAppDisplayUrl]);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const normalizeCustomUrl = (rawVal: string | null, defaultVal: string): string => {
    if (rawVal === null) return '';
    const trimmed = rawVal.trim();
    if (!trimmed || trimmed === defaultVal) return '';
    return trimmed;
  };

  const buildFullNetworkPayload = (overrides?: {
    domainVal?: string;
    portVal?: string;
    branchVal?: string;
    websiteVal?: string | null;
    webAppDisplayVal?: string | null;
    webAppAdminVal?: string | null;
  }): Partial<ShopInfo> => {
    const rawDomain = overrides?.domainVal !== undefined ? overrides.domainVal : domain;
    const rawPort = overrides?.portVal !== undefined ? overrides.portVal : port;
    const targetBranch = (overrides?.branchVal !== undefined ? overrides.branchVal : selectedLinkBranch).trim() || 'main';

    const targetDomain = rawDomain.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '') || 'ataarates.net';
    const parsedPort = parseInt(String(rawPort).trim(), 10);
    const validPort =
      !isNaN(parsedPort) && parsedPort > 0 && parsedPort <= 65535 && parsedPort !== 443 ? parsedPort : 80;

    const suffix = validPort !== 80 ? `:${validPort}` : '';
    const computedBase = `http://${targetDomain}${suffix}`;
    const q = `?branch=${encodeURIComponent(targetBranch)}`;
    const defaultsForPayload = {
      website: `${computedBase}/display${q}`,
      webAppDisplay: `${computedBase}/display${q}`,
      webAppAdmin: `${computedBase}/admin`,
    };

    const websiteCandidate = overrides?.websiteVal !== undefined ? overrides.websiteVal : customWebsiteUrl;
    const displayCandidate = overrides?.webAppDisplayVal !== undefined ? overrides.webAppDisplayVal : customWebAppDisplayUrl;
    const adminCandidate = overrides?.webAppAdminVal !== undefined ? overrides.webAppAdminVal : customWebAppAdminUrl;

    return {
      customDomain: targetDomain,
      serverPort: validPort,
      enableHttps: false,
      selectedLinkBranch: targetBranch,
      customWebsiteUrl: normalizeCustomUrl(websiteCandidate, defaultsForPayload.website),
      customWebAppDisplayUrl: normalizeCustomUrl(displayCandidate, defaultsForPayload.webAppDisplay),
      customWebAppAdminUrl: normalizeCustomUrl(adminCandidate, defaultsForPayload.webAppAdmin),
    };
  };

  const syncDraftToParent = (overrides?: Parameters<typeof buildFullNetworkPayload>[0]) => {
    if (!onDraftChange) return;
    onDraftChange(buildFullNetworkPayload(overrides));
  };

  const handleSaveCustomLinks = async () => {
    setIsSavingLinks(true);
    setLinksSaved(false);
    isDirtyLinksRef.current = true;
    const payload = buildFullNetworkPayload();
    try {
      const saved = await onUpdateShopInfo(payload);
      if (saved !== false) {
        isDirtyDomainRef.current = false;
        isDirtyLinksRef.current = false;
        setLinksSaved(true);
        setTimeout(() => setLinksSaved(false), 3500);
      }
    } catch (err) {
      console.error('Failed to save custom links:', err);
    } finally {
      setIsSavingLinks(false);
    }
  };

  const handleSave = async (e?: React.FormEvent, overrideDomain?: string) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setSaveSuccess(false);
    isDirtyDomainRef.current = true;
    isDirtyLinksRef.current = true;

    const payload = buildFullNetworkPayload(overrideDomain ? { domainVal: overrideDomain } : undefined);

    try {
      const saved = await onUpdateShopInfo(payload);
      if (saved !== false) {
        isDirtyDomainRef.current = false;
        isDirtyLinksRef.current = false;
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 4000);
      }
    } catch (err) {
      console.error('Failed to save network config:', err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* Left Column: Domain & HTTP Port Config (7 cols) */}
        <div className="lg:col-span-7 space-y-6">

          {/* Custom Domain & Network Form */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#004d2e]" />
                <h3 className="font-bold text-slate-800 text-sm">ضبط الدومين المخصص ومنفذ HTTP</h3>
              </div>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                HTTP مباشر ومستقر 100%
              </span>
            </div>

            <form onSubmit={(e) => handleSave(e)} className="space-y-5">
              {/* Domain Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  اسم الدومين أو عنوان IP السيرفر:
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                    <Globe className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={domain}
                    onChange={(e) => {
                      const nextDomain = e.target.value;
                      isDirtyDomainRef.current = true;
                      setDomain(nextDomain);
                      syncDraftToParent({ domainVal: nextDomain });
                    }}
                    placeholder="مثال: ataarates.net أو 192.168.1.50"
                    dir="ltr"
                    className="w-full pr-10 pl-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:bg-white focus:border-[#004d2e] focus:ring-2 focus:ring-[#004d2e]/20 outline-none transition"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  اكتب الدومين الخاص بك أو IP السيرفر، وسيتم اعتماد روابط العرض ولوحة التحكم وتطبيق التلفاز على <span className="font-mono font-bold">http://</span> تلقائياً.
                </p>
              </div>

              {/* Port Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  رقم المنفذ العام (HTTP Port):
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                    <Radio className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={port}
                    onChange={(e) => {
                      const nextPort = e.target.value.replace(/[^0-9]/g, '');
                      isDirtyDomainRef.current = true;
                      setPort(nextPort);
                      syncDraftToParent({ portVal: nextPort });
                    }}
                    placeholder="80"
                    dir="ltr"
                    className="w-full pr-10 pl-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:bg-white focus:border-[#004d2e] focus:ring-2 focus:ring-[#004d2e]/20 outline-none transition"
                  />
                </div>

                {/* HTTP Port Presets */}
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <span className="text-[11px] text-slate-500 font-medium">منافذ HTTP:</span>
                  {[
                    { p: '80', label: '80 (HTTP القياسي - بدون رقم منفذ بالرابط)' },
                    { p: '8844', label: '8844 (منفذ مباشر بديل)' },
                    { p: '3000', label: '3000 (محرك Node الداخلي)' },
                  ].map((preset) => (
                    <button
                      key={preset.p}
                      type="button"
                      onClick={() => {
                        isDirtyDomainRef.current = true;
                        setPort(preset.p);
                        syncDraftToParent({ portVal: preset.p });
                      }}
                      className={`text-xs px-2.5 py-1 rounded-lg border font-bold transition cursor-pointer ${
                        cleanPort === preset.p
                          ? 'bg-[#004d2e] text-white border-[#004d2e]'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* HTTP-Only Notice */}
              <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-950 space-y-1.5 leading-relaxed">
                <div className="flex items-center gap-1.5 font-black text-emerald-900">
                  <Info className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>وضع الاتصال النشط: HTTP مباشر بدون HTTPS / SSL</span>
                </div>
                <p className="text-[11px] text-emerald-900/90">
                  تم إيقاف متطلبات HTTPS والشهادات من إعدادات الدومين لكي يفتح الرابط فوراً وبثبات على جميع شاشات العرض، أجهزة Android TV APK، ومتصفحات الهواتف دون رسائل تحذير أو أخطاء شهادة.
                </p>
              </div>

              {/* Local Server IPs Reference */}
              {localIps.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>عناوين الشبكة المحلية المتوفرة على السيرفر ({activeConnections} اتصال نشط):</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {localIps.map((ip) => (
                      <button
                        key={ip}
                        type="button"
                        onClick={() => {
                          isDirtyDomainRef.current = true;
                          setDomain(ip);
                          syncDraftToParent({ domainVal: ip });
                        }}
                        className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-emerald-600 text-slate-800 transition cursor-pointer"
                        title="اضغط لاستخدام هذا الـ IP كدومين"
                      >
                        http://{ip}{portSuffix}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Save Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-[#004d2e] hover:bg-[#003822] active:scale-[0.99] text-white font-bold rounded-xl text-sm transition shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>جاري الحفظ والتفعيل...</span>
                    </>
                  ) : saveSuccess ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                      <span>تم حفظ وتفعيل إعدادات الدومين (HTTP) بنجاح! 🚀</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>حفظ وتفعيل إعدادات الدومين (http://{cleanDomain}{portSuffix})</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

        </div>

        {/* Right Column: Live Links, QR Code & Dynamic Scripts (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Live Customizable Links & Web App Isolation Card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-600 animate-pulse" />
                <h3 className="font-bold text-slate-800 text-sm">تخصيص الروابط المباشرة والويب آب</h3>
              </div>
              <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-mono">
                HTTP / {cleanPort}
              </span>
            </div>

            {/* Branch Selector for Generated Display Links */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                <span>الفرع المستهدف لروابط الشاشة والويب سايت:</span>
              </label>
              <select
                value={normalizedBranch}
                onChange={(e) => {
                  const nextBranch = e.target.value;
                  isDirtyLinksRef.current = true;
                  setSelectedLinkBranch(nextBranch);
                  syncDraftToParent({ branchVal: nextBranch });
                }}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:border-[#004d2e] focus:ring-2 focus:ring-[#004d2e]/15 outline-none transition"
              >
                {branches.map((b) => (
                  <option key={b.slug} value={b.slug}>
                    {b.name} ({b.slug})
                  </option>
                ))}
              </select>
            </div>

            {/* 1. Website Link */}
            <div className="p-3.5 bg-sky-50/50 rounded-xl border border-sky-200/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-950">
                  <Globe className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span>رابط الويب سايت (للعملاء وشاشة العرض):</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {customWebsiteUrl !== null && customWebsiteUrl.trim() !== '' && customWebsiteUrl.trim() !== defaultLinks.website && (
                    <button
                      type="button"
                      onClick={() => {
                        isDirtyLinksRef.current = true;
                        setCustomWebsiteUrl(null);
                        syncDraftToParent({ websiteVal: null });
                      }}
                      className="px-1.5 py-0.5 hover:bg-sky-200/70 text-sky-800 rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                      title="إرجاع للرابط التلقائي"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>افتراضي</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopy(effectiveWebsiteUrl, 'website')}
                    className="p-1 hover:bg-sky-200/60 text-sky-800 rounded text-xs transition cursor-pointer"
                    title="نسخ الرابط"
                  >
                    {copiedKey === 'website' ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <a
                    href={effectiveWebsiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1 hover:bg-sky-200/60 text-sky-800 rounded text-xs transition"
                    title="فتح رابط الويب سايت"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
              <input
                type="text"
                dir="ltr"
                value={customWebsiteUrl !== null ? customWebsiteUrl : defaultLinks.website}
                onChange={(e) => {
                  const val = e.target.value;
                  isDirtyLinksRef.current = true;
                  setCustomWebsiteUrl(val);
                  syncDraftToParent({ websiteVal: val });
                }}
                onBlur={() => {
                  if (customWebsiteUrl !== null && (!customWebsiteUrl.trim() || customWebsiteUrl.trim() === defaultLinks.website)) {
                    setCustomWebsiteUrl(null);
                    syncDraftToParent({ websiteVal: null });
                  }
                }}
                placeholder={defaultLinks.website}
                className="w-full font-mono text-xs text-sky-950 font-bold bg-white px-2.5 py-2 rounded-lg border border-sky-200 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 outline-none transition"
              />
            </div>

            {/* 2. Display-Only Web App Link */}
            <div className="p-3.5 bg-emerald-50/70 rounded-xl border border-emerald-300 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-950 flex-wrap">
                  <Monitor className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>رابط تطبيق الويب آب للشاشة فقط:</span>
                  <span className="text-[10px] font-bold bg-emerald-700 text-white px-2 py-0.5 rounded-full">
                    بدون لوحة تحكم • PWA
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {customWebAppDisplayUrl !== null && customWebAppDisplayUrl.trim() !== '' && customWebAppDisplayUrl.trim() !== defaultLinks.webAppDisplay && (
                    <button
                      type="button"
                      onClick={() => {
                        isDirtyLinksRef.current = true;
                        setCustomWebAppDisplayUrl(null);
                        syncDraftToParent({ webAppDisplayVal: null });
                      }}
                      className="px-1.5 py-0.5 hover:bg-emerald-200/70 text-emerald-800 rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                      title="إرجاع للرابط التلقائي"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>افتراضي</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopy(effectiveWebAppDisplayUrl, 'webapp-display')}
                    className="p-1 hover:bg-emerald-200/60 text-emerald-800 rounded text-xs transition cursor-pointer"
                    title="نسخ الرابط"
                  >
                    {copiedKey === 'webapp-display' ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <a
                    href={effectiveWebAppDisplayUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1 hover:bg-emerald-200/60 text-emerald-800 rounded text-xs transition"
                    title="فتح تطبيق الويب آب للشاشة"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
              <input
                type="text"
                dir="ltr"
                value={customWebAppDisplayUrl !== null ? customWebAppDisplayUrl : defaultLinks.webAppDisplay}
                onChange={(e) => {
                  const val = e.target.value;
                  isDirtyLinksRef.current = true;
                  setCustomWebAppDisplayUrl(val);
                  syncDraftToParent({ webAppDisplayVal: val });
                }}
                onBlur={() => {
                  if (customWebAppDisplayUrl !== null && (!customWebAppDisplayUrl.trim() || customWebAppDisplayUrl.trim() === defaultLinks.webAppDisplay)) {
                    setCustomWebAppDisplayUrl(null);
                    syncDraftToParent({ webAppDisplayVal: null });
                  }
                }}
                placeholder={defaultLinks.webAppDisplay}
                className="w-full font-mono text-xs text-emerald-950 font-bold bg-white px-2.5 py-2 rounded-lg border border-emerald-300 focus:border-[#004d2e] focus:ring-2 focus:ring-[#004d2e]/15 outline-none transition"
              />
              <p className="text-[11px] text-emerald-800/90 leading-relaxed">
                عند فتح هذا الرابط أو تثبيته كتطبيق ويب، يفتح شاشة الأسعار فقط ولا يسمح بالوصول إلى لوحة التحكم.
              </p>
            </div>

            {/* 3. Admin Control Web App Link */}
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 flex-wrap">
                  <Server className="w-3.5 h-3.5 text-[#004d2e] shrink-0" />
                  <span>رابط ويب آب التحكم (لوحة الإدارة):</span>
                  <span className="text-[10px] font-mono font-bold bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full">
                    /admin
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {customWebAppAdminUrl !== null && customWebAppAdminUrl.trim() !== '' && customWebAppAdminUrl.trim() !== defaultLinks.webAppAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        isDirtyLinksRef.current = true;
                        setCustomWebAppAdminUrl(null);
                        syncDraftToParent({ webAppAdminVal: null });
                      }}
                      className="px-1.5 py-0.5 hover:bg-slate-200 text-slate-700 rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                      title="إرجاع للرابط التلقائي"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>افتراضي</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopy(effectiveWebAppAdminUrl, 'webapp-admin')}
                    className="p-1 hover:bg-slate-200 text-slate-600 rounded text-xs transition cursor-pointer"
                    title="نسخ الرابط"
                  >
                    {copiedKey === 'webapp-admin' ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <a
                    href={effectiveWebAppAdminUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1 hover:bg-slate-200 text-slate-600 rounded text-xs transition"
                    title="فتح ويب آب التحكم"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
              <input
                type="text"
                dir="ltr"
                value={customWebAppAdminUrl !== null ? customWebAppAdminUrl : defaultLinks.webAppAdmin}
                onChange={(e) => {
                  const val = e.target.value;
                  isDirtyLinksRef.current = true;
                  setCustomWebAppAdminUrl(val);
                  syncDraftToParent({ webAppAdminVal: val });
                }}
                onBlur={() => {
                  if (customWebAppAdminUrl !== null && (!customWebAppAdminUrl.trim() || customWebAppAdminUrl.trim() === defaultLinks.webAppAdmin)) {
                    setCustomWebAppAdminUrl(null);
                    syncDraftToParent({ webAppAdminVal: null });
                  }
                }}
                placeholder={defaultLinks.webAppAdmin}
                className="w-full font-mono text-xs text-slate-800 font-bold bg-white px-2.5 py-2 rounded-lg border border-slate-300 focus:border-[#004d2e] focus:ring-2 focus:ring-[#004d2e]/15 outline-none transition"
              />
            </div>

            {/* Save Custom Links Button */}
            <button
              type="button"
              onClick={handleSaveCustomLinks}
              disabled={isSavingLinks}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#004d2e] hover:bg-[#003822] active:scale-[0.99] text-white font-bold rounded-xl text-xs transition shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {isSavingLinks ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>جاري حفظ الروابط المخصصة...</span>
                </>
              ) : linksSaved ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  <span>تم حفظ وتطبيق الروابط المخصصة بنجاح</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ وتطبيق الروابط المخصصة</span>
                </>
              )}
            </button>

            {/* QR Code Preview */}
            {qrCodeUrl && (
              <div className="pt-2 flex flex-col items-center justify-center p-4 bg-slate-50 rounded-xl border border-slate-200/70 text-center">
                <div className="p-2 bg-white rounded-xl shadow-sm border border-slate-200">
                  <img src={qrCodeUrl} alt="QR Code" className="w-32 h-32 object-contain" />
                </div>
                <span className="text-[11px] font-bold text-slate-700 mt-2">
                  امسح الباركود لتشغيل أو تثبيت تطبيق الويب آب للشاشة فقط (HTTP)
                </span>
                <span className="text-[10px] text-slate-500 font-mono mt-0.5 break-all" dir="ltr">
                  {effectiveWebAppDisplayUrl}
                </span>
              </div>
            )}
          </div>

        </div>

      </div>
    </div>
  );
};
