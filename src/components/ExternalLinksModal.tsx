import React, { useState, useEffect } from 'react';
import { 
  X, 
  Copy, 
  Check, 
  ExternalLink, 
  Tv, 
  Home,
  Store,
  MapPin,
  Phone,
  Info,
  Globe,
  Download
} from 'lucide-react';
import QRCode from 'qrcode';
import { CustomTvApkExportModal } from './CustomTvApkExportModal';

export interface BranchLinkItem {
  name: string;
  slug: string;
  subtitle?: string;
  location?: string;
  phone?: string;
  isMain?: boolean;
  color?: 'emerald' | 'blue' | 'amber' | 'purple' | 'indigo' | 'rose';
  shopInfo?: any;
}

interface ExternalLinksModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToAdmin?: () => void;
  branches?: Array<{
    name: string;
    slug: string;
    subtitle?: string;
    shopInfo?: any;
  }>;
  shopInfo?: any;
}

// Default branches matching the exact design and metadata from the user reference
const DEFAULT_BRANCH_ITEMS: BranchLinkItem[] = [
  {
    name: 'الفرع الرئيسي',
    slug: 'main',
    subtitle: 'شركة عطاء الغري للصرافة',
    location: 'النجف - حي السلام',
    phone: '0770 123 4567',
    isMain: true,
    color: 'emerald',
  },
  {
    name: 'شركة الغري للصرافة',
    slug: 'najaf',
    subtitle: '',
    location: 'النجف الأشرف - حي السلام',
    phone: '0780 234 5678',
    isMain: false,
    color: 'blue',
  },
  {
    name: 'شركة عطاء الغري للصرافة',
    slug: 'muthanna',
    subtitle: '',
    location: 'حي المثنى - النجف',
    phone: '0781 345 6789',
    isMain: false,
    color: 'amber',
  },
  {
    name: 'فرع الكوفة',
    slug: 'kufa',
    subtitle: '',
    location: 'الكوفة - السوق المركزي',
    phone: '0782 456 7890',
    isMain: false,
    color: 'purple',
  },
];

export const ExternalLinksModal: React.FC<ExternalLinksModalProps> = ({
  isOpen,
  onClose,
  branches: propBranches,
  shopInfo,
}) => {
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [qrCodeUrls, setQrCodeUrls] = useState<Record<string, string>>({});
  const [branchItems, setBranchItems] = useState<BranchLinkItem[]>(DEFAULT_BRANCH_ITEMS);
  const [useProductionDomain, setUseProductionDomain] = useState<boolean>(false);
  const [isApkModalOpen, setIsApkModalOpen] = useState<boolean>(false);
  const [selectedApkBranchSlug, setSelectedApkBranchSlug] = useState<string>('main');
  const [selectedApkDisplayUrl, setSelectedApkDisplayUrl] = useState<string>('');

  // Determine protocol-aware production URLs (HTTP or Direct Node.js HTTPS)
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://ataarates.net';
  const customDomain = shopInfo?.customDomain || 'ataarates.net';
  const isHttpsMode = Boolean(shopInfo?.enableHttps);
  const rawServerPort = shopInfo?.serverPort;
  const effectivePort = rawServerPort || (isHttpsMode ? 443 : 80);
  const proto = isHttpsMode ? 'https' : 'http';
  const portSuffix =
    (isHttpsMode && effectivePort === 443) || (!isHttpsMode && effectivePort === 80)
      ? ''
      : `:${effectivePort}`;
  const productionBaseUrl = `${proto}://${customDomain}${portSuffix}`;

  const activeBaseUrl = useProductionDomain ? productionBaseUrl : origin;

  // Build display URL for a given branch slug
  const getDisplayUrl = (slug: string) => {
    return `${activeBaseUrl}/display?branch=${encodeURIComponent(slug)}`;
  };

  // Synchronize branches with props or API if available
  useEffect(() => {
    const loadBranches = async () => {
      try {
        const res = await fetch('/api/branches?t=' + Date.now());
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.branches) && data.branches.length > 0) {
            mergeBranches(data.branches);
            return;
          }
        }
      } catch {
        // Fallback to props or default
      }

      if (propBranches && propBranches.length > 0) {
        mergeBranches(propBranches);
      }
    };

    if (isOpen) {
      loadBranches();
    }
  }, [isOpen, propBranches]);

  const mergeBranches = (fetchedList: any[]) => {
    const colorPalette: Array<'emerald' | 'blue' | 'amber' | 'purple' | 'indigo' | 'rose'> = [
      'emerald', 'blue', 'amber', 'purple', 'indigo', 'rose'
    ];

    const merged: BranchLinkItem[] = fetchedList.map((item, index) => {
      const slug = item.slug || 'main';
      const isMain = slug === 'main';
      const existingDefault = DEFAULT_BRANCH_ITEMS.find(d => d.slug === slug);

      const name = item.name || existingDefault?.name || (isMain ? 'الفرع الرئيسي' : `فرع ${slug}`);
      const subtitle = item.subtitle !== undefined 
        ? item.subtitle 
        : (existingDefault?.subtitle || (isMain ? (shopInfo?.name || 'شركة عطاء الغري للصرافة') : ''));
      const location = item.shopInfo?.location || item.location || existingDefault?.location || 'النجف الأشرف';
      const phone = item.shopInfo?.phone || item.phone || existingDefault?.phone || '0770 123 4567';
      const color = existingDefault?.color || colorPalette[index % colorPalette.length];

      return {
        name,
        slug,
        subtitle,
        location,
        phone,
        isMain,
        color,
        shopInfo: item.shopInfo
      };
    });

    setBranchItems(merged);
  };

  // Generate QR codes for all branches whenever branchItems or base URL changes
  useEffect(() => {
    if (!isOpen) return;

    branchItems.forEach(async (b) => {
      const url = getDisplayUrl(b.slug);
      try {
        const qrData = await QRCode.toDataURL(url, {
          width: 200,
          margin: 1,
          color: {
            dark: '#000000',
            light: '#ffffff'
          }
        });
        setQrCodeUrls(prev => ({ ...prev, [b.slug]: qrData }));
      } catch {
        // Fallback to QR server API
        setQrCodeUrls(prev => ({
          ...prev,
          [b.slug]: `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(url)}`
        }));
      }
    });
  }, [isOpen, branchItems, activeBaseUrl]);

  if (!isOpen) return null;

  const handleCopy = (text: string, slug: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 2500);
    });
  };

  const openDisplayScreen = (slug: string) => {
    const targetUrl = `${origin}/display?branch=${encodeURIComponent(slug)}`;
    window.open(targetUrl, '_blank');
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs dir-rtl animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-3xl shadow-2xl border border-slate-200/90 w-full max-w-5xl overflow-hidden flex flex-col max-h-[95vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-[#0e2238] text-white px-6 py-4 sm:px-8 sm:py-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-white shrink-0 shadow-inner">
              <Tv className="w-7 h-7 stroke-[1.8]" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                روابط شاشات العرض حسب الشركة / الفرع
              </h2>
              <p className="text-xs sm:text-sm text-slate-300/90 font-medium mt-0.5">
                استخدم هذه الروابط لعرض الأسعار على شاشات التلفزيون / الزبائن في كل فرع بشكل مستقل.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center border border-white/10 transition shrink-0"
            title="إغلاق النافذة"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 bg-slate-50/60 flex-1">

          {/* Branch Link Cards */}
          {branchItems.map((branch) => {
            const displayUrl = getDisplayUrl(branch.slug);
            const qrUrl = qrCodeUrls[branch.slug] || `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(displayUrl)}`;
            const isCopied = copiedSlug === branch.slug;

            // Theme-specific styling matching image
            let cardClasses = "border border-slate-200 bg-white hover:border-slate-300";
            let iconContainerClasses = "bg-blue-100 text-blue-600";
            let badgeClasses = "bg-blue-100 text-blue-800";
            
            if (branch.isMain || branch.color === 'emerald') {
              cardClasses = "border-2 border-emerald-300 bg-[#f0fdf9]";
              iconContainerClasses = "bg-[#d1fae5] text-[#059669]";
              badgeClasses = "bg-[#d1fae5] text-[#065f46]";
            } else if (branch.color === 'amber') {
              cardClasses = "border border-amber-100/80 bg-white hover:border-amber-200";
              iconContainerClasses = "bg-[#fef3c7] text-[#d97706]";
              badgeClasses = "bg-[#fef3c7] text-[#92400e]";
            } else if (branch.color === 'purple') {
              cardClasses = "border border-purple-100/80 bg-white hover:border-purple-200";
              iconContainerClasses = "bg-[#f3e8ff] text-[#9333ea]";
              badgeClasses = "bg-[#f3e8ff] text-[#6b21a8]";
            }

            return (
              <div 
                key={branch.slug}
                className={`rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-center justify-between gap-4 transition shadow-xs ${cardClasses}`}
              >
                {/* 1. Right Side: Branch Information */}
                <div className="flex items-center gap-3.5 w-full md:w-auto md:min-w-[260px] shrink-0">
                  <div className={`w-13 h-13 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 ${iconContainerClasses}`}>
                    {branch.isMain ? (
                      <Home className="w-7 h-7 stroke-[1.8]" />
                    ) : (
                      <Store className="w-7 h-7 stroke-[1.8]" />
                    )}
                  </div>

                  <div className="text-right flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-black text-slate-900 text-base sm:text-lg">
                        {branch.name}
                      </h3>
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${badgeClasses}`}>
                        {branch.isMain ? 'فرع رئيسي' : 'فرع'}
                      </span>
                    </div>

                    {branch.subtitle && (
                      <p className="text-xs font-semibold text-slate-600 mt-0.5">
                        {branch.subtitle}
                      </p>
                    )}

                    {branch.location && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>{branch.location}</span>
                      </div>
                    )}

                    {branch.phone && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-0.5">
                        <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="font-mono dir-ltr">{branch.phone}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Middle: URL and Action Buttons */}
                <div className="flex-1 w-full flex flex-col justify-center space-y-2">
                  <div className="text-xs text-slate-500 font-medium text-right">
                    رابط خاص بشاشة العرض لهذا الفرع فقط
                  </div>

                  {/* URL Display Input with embedded Copy Icon */}
                  <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-2xs">
                    <span 
                      className="font-mono text-xs sm:text-[13px] text-slate-700 truncate dir-ltr select-all flex-1 text-left"
                      title={displayUrl}
                    >
                      {displayUrl}
                    </span>
                    <button
                      onClick={() => handleCopy(displayUrl, branch.slug)}
                      className="p-1 text-slate-400 hover:text-slate-700 transition shrink-0"
                      title="نسخ الرابط"
                    >
                      {isCopied ? (
                        <Check className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {/* Buttons Row below input */}
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={() => handleCopy(displayUrl, branch.slug)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shrink-0 ${
                        isCopied 
                          ? 'bg-emerald-600 text-white' 
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>تم النسخ!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-600" />
                          <span>نسخ الرابط</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={() => openDisplayScreen(branch.slug)}
                      className="px-4 py-2 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-300/80 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-2xs shrink-0"
                      title="فتح شاشة العرض لهذا الفرع في نافذة جديدة"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-sky-600" />
                      <span>فتح الشاشة</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedApkBranchSlug(branch.slug);
                        setSelectedApkDisplayUrl(displayUrl);
                        setIsApkModalOpen(true);
                      }}
                      className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-2xs shrink-0 cursor-pointer"
                      title={`تخصيص وتنزيل ملف APK لشاشة تلفزيون ${branch.name}`}
                    >
                      <Tv className="w-3.5 h-3.5 text-indigo-600" />
                      <span>تخصيص وتنزيل APK للفرع 📺</span>
                    </button>
                  </div>
                </div>

                {/* 3. Left Side: QR Code */}
                <div className="bg-white border border-slate-200 rounded-2xl p-2 sm:p-2.5 flex flex-col items-center justify-center shrink-0 shadow-2xs w-24 sm:w-26">
                  <img 
                    src={qrUrl} 
                    alt={`QR Code ${branch.name}`}
                    className="w-18 h-18 sm:w-20 sm:h-20 object-contain rounded-md"
                  />
                  <span className="text-[11px] font-bold text-slate-700 mt-1">
                    امسح QR
                  </span>
                </div>
              </div>
            );
          })}

          {/* Dedicated Android TV APK Section */}
          <div className="bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 border border-sky-500/30 rounded-2xl p-4 sm:p-5 text-white flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg">
            <div className="flex items-center gap-3.5 text-right w-full sm:w-auto">
              <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-400 shrink-0">
                <Tv className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm sm:text-base font-black text-white">
                    تطبيق شاشة التلفزيون المستقل (Android TV APK)
                  </h4>
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    جاهز للتثبيت
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  تطبيق APK مخصص لشاشات تلفزيون Hisense و Android TV بدون لوحة تحكم، ملء الشاشة تلقائياً، دعم الريموت والتشغيل التلقائي.
                </p>
              </div>
            </div>

            <a
              href="/ATAA-Rates-TV.apk"
              download="ATAA-Rates-TV.apk"
              className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-sky-500/20 transition shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>تحميل ملف APK للتلفزيون (USB)</span>
            </a>
          </div>

          {/* Important Notes Box matching image */}
          <div className="bg-[#f0f9ff] border border-sky-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5 text-right">
            <div className="w-8 h-8 rounded-full bg-sky-100 flex items-center justify-center shrink-0 text-sky-600 mt-0.5">
              <Info className="w-5 h-5" />
            </div>
            <div className="space-y-1 text-right flex-1">
              <h4 className="text-sm font-black text-sky-950 mb-1.5">ملاحظات مهمة:</h4>
              <ul className="text-xs sm:text-[13px] text-slate-700 space-y-1">
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0" />
                  <span>كل رابط خاص بالفرع المحدد ويعرض بياناته فقط.</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0" />
                  <span>يمكنك فتح الرابط على أي جهاز (تلفزيون / شاشة) عبر المتصفح.</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0" />
                  <span>عند تحديث الأسعار في الفرع سيتم تحديث شاشة العرض مباشرة.</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0" />
                  <span>استخدم رمز QR للفتح السريع على الموبايل أو الشاشة.</span>
                </li>
              </ul>
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 bg-white border-t border-slate-100 flex items-center justify-between shrink-0">
          {/* Close button on left */}
          <button
            onClick={onClose}
            className="px-8 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-sm transition"
          >
            إغلاق
          </button>

          {/* Quick Domain Switcher Toggle */}
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Globe className="w-4 h-4 text-slate-400" />
            <span>نطاق الرابط:</span>
            <button
              onClick={() => setUseProductionDomain(!useProductionDomain)}
              className={`px-3 py-1 rounded-lg font-mono text-[11px] border transition ${
                useProductionDomain 
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold' 
                  : 'bg-slate-100 text-slate-700 border-slate-300'
              }`}
              title="اضغط للتبديل بين دومين ataarates.net والرابط الحالي"
            >
              {useProductionDomain ? (customDomain || 'ataarates.net') : (typeof window !== 'undefined' ? window.location.host : 'المحلي')}
            </button>
          </div>
        </div>

      </div>

      {/* Branch-Specific Custom Android TV APK Modal */}
      <CustomTvApkExportModal
        isOpen={isApkModalOpen}
        onClose={() => setIsApkModalOpen(false)}
        shopInfo={shopInfo}
        defaultBranchSlug={selectedApkBranchSlug}
        initialUrl={selectedApkDisplayUrl}
      />
    </div>
  );
};
