import React, { useState, useEffect } from 'react';
import { UsdRateData, CurrencyItem, ShopInfo } from '../types';
import { formatNumber, toEnglishDigits } from '../utils/formatters';
import { FlagIcon } from './Flags';
import { 
  Building2,
  Clock,
  Globe, 
  ChevronsUp, 
  ChevronsDown, 
  PhoneCall, 
  MapPin, 
  Radio,
  TrendingUp,
  Sparkles,
  ShieldCheck
} from 'lucide-react';

interface TvLiveDisplayBoardProps {
  usdData: UsdRateData;
  currencies: CurrencyItem[];
  shopInfo: ShopInfo;
  onRequestAdminAccess: () => void;
  isFullScreen?: boolean;
  toggleFullScreen?: () => void;
  refreshSecondsLeft?: number;
  onManualRefresh?: () => void;
  onThemeChange?: (newTheme: 'sky' | 'black' | 'white') => void;
  activeBranch?: string;
  onSwitchBranch?: (slug: string) => void;
}

export const TvLiveDisplayBoard: React.FC<TvLiveDisplayBoardProps> = ({
  usdData,
  currencies,
  shopInfo,
  onRequestAdminAccess,
  refreshSecondsLeft = 30,
  onManualRefresh,
}) => {
  const [timeStr, setTimeStr] = useState<string>('');
  const [dateStr, setDateStr] = useState<string>('');

  // Support sky (سمائي فاتح بلمعة), black (أسود بلمعة فاخرة), and white themes
  const [activeTheme, setActiveTheme] = useState<'sky' | 'black' | 'white'>(() => {
    if (shopInfo?.theme === 'black' || shopInfo?.theme === 'dark') return 'black';
    if (shopInfo?.theme === 'white' || shopInfo?.theme === 'light') return 'white';
    return 'sky'; // Default to glossy sky-blue theme
  });

  useEffect(() => {
    if (shopInfo?.theme) {
      if (shopInfo.theme === 'black' || shopInfo.theme === 'dark') setActiveTheme('black');
      else if (shopInfo.theme === 'white' || shopInfo.theme === 'light') setActiveTheme('white');
      else setActiveTheme('sky');
    }
  }, [shopInfo?.theme]);

  const isDark = activeTheme === 'black';
  const isSky = activeTheme === 'sky';
  const isWhite = activeTheme === 'white';

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const time = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
      const rawDate = now.toLocaleDateString('ar-IQ-u-nu-latn', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      setTimeStr(toEnglishDigits(time));
      setDateStr(toEnglishDigits(rawDate));
    };
    
    updateClock();
    const clockTimer = setInterval(updateClock, 1000);
    return () => clearInterval(clockTimer);
  }, []);

  const buyPrice = usdData?.buy100 || 156000;
  const sellPrice = usdData?.sell100 || 157000;

  // Filter enabled currencies
  const enabledCurrencies = (currencies || []).filter((c) => c.enabled !== false);

  // Divide into two groups for the dual-table layout
  const halfCount = Math.ceil(enabledCurrencies.length / 2);
  const rightCurrencies = enabledCurrencies.slice(0, halfCount);
  const leftCurrencies = enabledCurrencies.slice(halfCount);

  // Compact layout: only row count needed, eliminating oversized gaps
  const maxRows = Math.max(rightCurrencies.length, leftCurrencies.length);

  // Dynamic font styles for currency names and price numbers (تخصيص نوع وحجم خط العملات والأسعار والأعلام)
  const currencyPriceFontSize = shopInfo.currencyPriceFontSizePx || 30; // Default to 30px (bold, large, and clear!)
  const currencyNameFontSize = shopInfo.currencyNameFontSizePx || 20; // Default to 20px
  const currencyPriceFont = shopInfo.currencyPriceFontFamily || 'mono';
  const currencyPriceWeight = shopInfo.currencyPriceFontWeight || 'black';
  const flagWidth = shopInfo.flagWidthPx || 38; // Default flag width
  const flagHeight = Math.round(flagWidth * 0.65);
  const usdFlagWidth = shopInfo.usdFlagWidthPx || 40; // Default USD flag width
  const usdFlagHeight = Math.round(usdFlagWidth * 0.65);
  const rowHeightPx = shopInfo.tableRowHeightPx || 42; // Compact row height (eliminating excessive gaps)

  const durationSec = shopInfo.tickerSpeedSeconds || 50;

  const renderTickerContent = (keySuffix: string) => (
    <div key={keySuffix} dir="rtl" className="flex items-center flex-nowrap gap-6 sm:gap-8 shrink-0 px-4 sm:px-6">
      {/* Primary Ticker Message with elegant financial live badge */}
      <span className="text-amber-300 font-black flex items-center gap-2.5 whitespace-nowrap text-xs sm:text-base">
        <span className="bg-gradient-to-r from-amber-500/20 to-yellow-500/10 text-amber-300 border border-amber-400/40 px-2.5 py-0.5 rounded-lg text-xs font-black inline-flex items-center gap-1.5 shadow-2xs">
          <TrendingUp className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>تنويه البورصة:</span>
        </span>
        <span>{shopInfo.tickerText || 'ملاحظة: الأسعار متغيرة بحسب حركة البورصة المحلية والأنباء الاقتصادية. يرجى التأكد عند إجراء التحويل.'}</span>
      </span>

      <span className="text-white/40 font-black shrink-0">•</span>

      {/* Phone numbers */}
      {shopInfo.phone && (
        <>
          <span className="flex items-center gap-1.5 text-emerald-300 font-bold whitespace-nowrap text-xs sm:text-base">
            <PhoneCall className="w-4 h-4 text-emerald-400 inline shrink-0" />
            <span className="text-slate-300">للحوالات والاستفسار:</span>
            <span className="font-mono text-white tracking-wide font-black" dir="ltr">{toEnglishDigits(shopInfo.phone)}</span>
          </span>
          <span className="text-white/40 font-black shrink-0">•</span>
        </>
      )}

      {/* Location */}
      {shopInfo.location && (
        <>
          <span className="flex items-center gap-1.5 text-slate-200 font-bold whitespace-nowrap text-xs sm:text-base">
            <MapPin className="w-4 h-4 text-sky-400 inline shrink-0" />
            <span className="text-slate-300">العنوان:</span>
            <span className="text-white font-bold">{shopInfo.location}</span>
          </span>
          <span className="text-white/40 font-black shrink-0">•</span>
        </>
      )}

      {/* Branches & Trust Badges */}
      <span className="flex items-center gap-2 text-sky-200 font-bold whitespace-nowrap text-xs sm:text-base">
        <ShieldCheck className="w-4 h-4 text-emerald-400 inline shrink-0" />
        <span>فروعنا في النجف - بغداد - البصرة • أمان في التعاملات • سرعة في التحويل</span>
      </span>

      <span className="text-white/40 font-black shrink-0">•</span>

      {/* Company Motto */}
      <span className="text-amber-200 font-black whitespace-nowrap text-xs sm:text-base">
        {shopInfo.name || 'شركة عطاء الغري للصرافة'} — ثقة .. سرعة .. أمان
      </span>

      <span className="text-white/40 font-black shrink-0">•</span>
    </div>
  );

  return (
    <div 
      onDoubleClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
      className={`w-full h-[100dvh] max-h-[100dvh] overflow-hidden dir-rtl select-none flex flex-col justify-between font-fam-cairo relative transition-colors duration-300 ${
        isDark ? 'text-white' : 'text-slate-900'
      }`}
      style={{
        background: isDark 
          ? 'radial-gradient(ellipse at 50% -12%, #1a3356 0%, #0d1a2d 38%, #040811 100%)' 
          : isSky 
            ? 'linear-gradient(180deg, #38bdf8 0%, #7dd3fc 16%, #bae6fd 42%, #e0f2fe 72%, #ffffff 100%)'
            : 'linear-gradient(180deg, #2f95e5 0%, #58abed 22%, #95cff7 55%, #d1ecfb 85%, #f8fafc 100%)',
      }}
    >
      {/* Glossy ambient luster shimmer (لمعة الشاشة الزجاجية اللامعة للسمائي والأسود) */}
      <div 
        className={`absolute inset-0 pointer-events-none transition-opacity duration-300 ${
          isDark 
            ? 'bg-[radial-gradient(ellipse_95%_50%_at_50%_-15%,rgba(56,189,248,0.22),transparent_75%)]' 
            : isSky 
              ? 'bg-[radial-gradient(ellipse_95%_55%_at_50%_-10%,rgba(255,255,255,0.85),transparent_75%)]'
              : 'bg-[radial-gradient(ellipse_90%_40%_at_50%_0%,rgba(255,255,255,0.35),transparent)]'
        }`}
      />
      {/* Dynamic diagonal crystal gloss reflection overlay */}
      <div 
        className={`absolute inset-0 pointer-events-none transition-opacity duration-300 ${
          isDark 
            ? 'bg-[linear-gradient(120deg,rgba(56,189,248,0.12)_0%,rgba(255,255,255,0.05)_15%,transparent_35%,rgba(0,230,118,0.06)_70%,transparent_100%)]' 
            : isSky 
              ? 'bg-[linear-gradient(120deg,rgba(255,255,255,0.7)_0%,rgba(255,255,255,0.25)_20%,transparent_45%,rgba(255,255,255,0.45)_75%,transparent_100%)]'
              : 'hidden'
        }`}
      />
      
      {/* ========================================================================= */}
      {/* 1. TOP HEADER (اسم الشركة على اليمين & مؤقت الثواني والوقت والتاريخ على اليسار)  */}
      {/* ========================================================================= */}
      <header className={`px-3 sm:px-6 py-1.5 sm:py-2 shadow-sm w-full shrink-0 dir-rtl select-none transition-colors duration-200 relative z-10 ${
        isDark 
          ? 'bg-[#0a0f1d]/90 backdrop-blur-md border-b border-sky-500/20 text-white' 
          : isSky 
            ? 'bg-white/90 backdrop-blur-md border-b border-sky-200/90 text-slate-900 shadow-[0_4px_20px_rgba(56,189,248,0.15)]'
            : 'bg-white/95 backdrop-blur-xs border-b border-slate-200/80 text-slate-900'
      }`}>
        <div className="w-full max-w-[1920px] mx-auto flex items-center justify-between gap-3 sm:gap-4">
          
          {/* Right Section: Company Logo & Info (اسم الشركة فقط بدون زر) */}
          <div 
            className="flex items-center gap-2 sm:gap-3 min-w-0 select-none"
          >
            <div 
              className="w-9 h-9 sm:w-11 sm:h-11 bg-[#008751] text-white rounded-xl sm:rounded-2xl flex items-center justify-center shadow-xs shrink-0"
            >
              <Building2 className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="text-right min-w-0">
              <h1 className={`text-sm sm:text-xl font-black tracking-tight leading-tight truncate ${
                isDark ? 'text-white' : 'text-[#0f172a]'
              }`}>
                {shopInfo.name || 'شركة عطاء الغري للصرافة'}
              </h1>
              <p className={`text-[10px] sm:text-xs font-bold mt-0.5 truncate ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}>
                {shopInfo.subTitle || 'أسعار الصرف والعملات الأجنبية المباشرة'}
              </p>
            </div>
          </div>

          {/* Left Section: Live Time, Date, and countdown badge */}
          <div className="flex items-center gap-2 shrink-0">
            <div className={`flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-1.5 rounded-2xl border shadow-2xs ${
              isDark 
                ? 'bg-[#121a2c] border-slate-800 text-white' 
                : 'bg-[#f1f5f9] border-slate-200 text-slate-800'
            }`}>
              
              {/* 1. Live Time & Date (عرض فقط بدون تكبير أو فتح) */}
              <div 
                className="flex items-center gap-1.5 sm:gap-2 select-none"
              >
                <Clock className={`w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0 ${isDark ? 'text-emerald-400' : 'text-[#008751]'}`} />
                <div className="text-right dir-rtl leading-tight">
                  <div className={`text-xs sm:text-sm font-black font-mono tracking-tight ${isDark ? 'text-emerald-400' : 'text-[#008751]'}`}>
                    {timeStr}
                  </div>
                  <div className={`text-[10px] font-bold hidden md:block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {dateStr}
                  </div>
                </div>
              </div>
              
              <div className={`w-px h-5 ${isDark ? 'bg-slate-700' : 'bg-slate-300'}`}></div>

              {/* 2. Automatic 30s Countdown Timer Badge */}
              <div 
                className={`font-mono font-black text-xs sm:text-sm px-2.5 py-0.5 rounded-xl border shadow-2xs select-none ${
                  isDark 
                    ? 'bg-emerald-950/60 border-emerald-600/50 text-emerald-300' 
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                }`}
              >
                {refreshSecondsLeft}ث
              </div>

              {/* 3. Control Panel Quick Return / Admin access */}
              {onRequestAdminAccess && (
                <button
                  type="button"
                  onClick={onRequestAdminAccess}
                  title="الرجوع إلى لوحة التحكم والإدارة"
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-black transition cursor-pointer shadow-2xs ${
                    isDark 
                      ? 'bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700' 
                      : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-300'
                  }`}
                >
                  <span className="hidden sm:inline">لوحة التحكم</span>
                  <span className="text-[10px]">⚙️</span>
                </button>
              )}

            </div>
          </div>

        </div>
      </header>

      {/* ========================================================================= */}
      {/* 2. TOP USD RATE SECTION (سعر صرف الدولار بالدينار - ثابت في أعلى الشاشة)  */}
      {/* ========================================================================= */}
      <div className="w-full shrink-0 z-20 px-2 sm:px-3 md:px-4 pt-1 sm:pt-2 pb-1 sm:pb-2 max-w-[1920px] mx-auto select-none">
        <div className="grid grid-cols-2 gap-2 sm:gap-4 md:gap-5 w-full">
          
          {/* RIGHT CARD: SELL (سعر البيع - RED) */}
          <div className={`rounded-xl sm:rounded-3xl border-2 sm:border-[3px] shadow-lg px-2.5 sm:px-6 py-1.5 sm:py-2 flex flex-col justify-between relative overflow-hidden transition-all duration-200 ${
            isDark 
              ? 'bg-gradient-to-b from-[#180e14] via-[#10080d] to-[#0a0508] border-[#ea3943]/80 shadow-[0_8px_30px_rgba(234,57,67,0.25)] ring-1 ring-[#ea3943]/30' 
              : isSky 
                ? 'bg-gradient-to-b from-white via-rose-50/25 to-white/95 border-[#ea3943] shadow-[0_8px_28px_rgba(234,57,67,0.18)] ring-1 ring-rose-200/60'
                : 'bg-white border-[#ea3943] shadow-md'
          }`}>
            {/* Top Title Bar inside Card */}
            <div className="flex items-center justify-between w-full">
              {/* Right: Red Circle Double Up Arrow + Text */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                <div className="w-6 h-6 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full bg-[#e31b23] text-white flex items-center justify-center shadow-xs shrink-0">
                  <ChevronsUp className="w-3.5 h-3.5 sm:w-6 sm:h-6 stroke-[3]" />
                </div>
                <span className="text-base sm:text-2xl md:text-3xl font-black text-[#e31b23] tracking-tight">
                  سعر البيع
                </span>
              </div>

              {/* Left: Navy US Flag Badge (متناسق وأنيق مع تحكم ديناميكي بالحجم) */}
              <div className={`text-white px-2 sm:px-3.5 py-0.5 sm:py-1.5 rounded-lg sm:rounded-2xl flex items-center gap-1.5 sm:gap-2 shadow-xs shrink-0 ${
                isDark ? 'bg-[#182338] border border-slate-700' : 'bg-[#0b2b52]'
              }`}>
                <FlagIcon 
                  code="USD" 
                  style={{ width: `${usdFlagWidth}px`, height: `${usdFlagHeight}px` }}
                  className="rounded shadow-xs border border-white/30 object-cover shrink-0" 
                />
                <span className="font-black text-xs sm:text-base font-mono tracking-wider">
                  USD
                </span>
              </div>
            </div>

            {/* Number Display Body */}
            <div className="flex items-baseline justify-center gap-1 sm:gap-3 my-auto py-0.5 sm:py-1">
              <span className={`text-xs sm:text-2xl md:text-3xl font-black font-sans shrink-0 ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}>
                د.ع
              </span>
              <span className={`font-black font-mono tracking-tight text-2xl min-[360px]:text-3xl sm:text-6xl md:text-7xl lg:text-8xl xl:text-9xl leading-none tabular-nums truncate ${
                isDark 
                  ? 'text-[#ff3b30] drop-shadow-[0_2px_14px_rgba(255,59,48,0.45)]' 
                  : 'text-[#e31b23] drop-shadow-2xs'
              }`}>
                {formatNumber(sellPrice)}
              </span>
            </div>
          </div>

          {/* LEFT CARD: BUY (سعر الشراء - GREEN) */}
          <div className={`rounded-xl sm:rounded-3xl border-2 sm:border-[3px] shadow-lg px-2.5 sm:px-6 py-1.5 sm:py-2 flex flex-col justify-between relative overflow-hidden transition-all duration-200 ${
            isDark 
              ? 'bg-gradient-to-b from-[#0e1d17] via-[#08130e] to-[#040c08] border-[#009b4e]/80 shadow-[0_8px_30px_rgba(0,155,78,0.25)] ring-1 ring-[#009b4e]/30' 
              : isSky 
                ? 'bg-gradient-to-b from-white via-emerald-50/25 to-white/95 border-[#009b4e] shadow-[0_8px_28px_rgba(0,155,78,0.18)] ring-1 ring-emerald-200/60'
                : 'bg-white border-[#009b4e] shadow-md'
          }`}>
            {/* Top Title Bar inside Card */}
            <div className="flex items-center justify-between w-full">
              {/* Right: Green Circle Double Down Arrow + Text */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                <div className="w-6 h-6 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full bg-[#008751] text-white flex items-center justify-center shadow-xs shrink-0">
                  <ChevronsDown className="w-3.5 h-3.5 sm:w-6 sm:h-6 stroke-[3]" />
                </div>
                <span className="text-base sm:text-2xl md:text-3xl font-black text-[#008751] tracking-tight">
                  سعر الشراء
                </span>
              </div>

              {/* Left: Navy US Flag Badge (متناسق وأنيق مع تحكم ديناميكي بالحجم) */}
              <div className={`text-white px-2 sm:px-3.5 py-0.5 sm:py-1.5 rounded-lg sm:rounded-2xl flex items-center gap-1.5 sm:gap-2 shadow-xs shrink-0 ${
                isDark ? 'bg-[#182338] border border-slate-700' : 'bg-[#0b2b52]'
              }`}>
                <FlagIcon 
                  code="USD" 
                  style={{ width: `${usdFlagWidth}px`, height: `${usdFlagHeight}px` }}
                  className="rounded shadow-xs border border-white/30 object-cover shrink-0" 
                />
                <span className="font-black text-xs sm:text-base font-mono tracking-wider">
                  USD
                </span>
              </div>
            </div>

            {/* Number Display Body */}
            <div className="flex items-baseline justify-center gap-1 sm:gap-3 my-auto py-0.5 sm:py-1">
              <span className={`text-xs sm:text-2xl md:text-3xl font-black font-sans shrink-0 ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}>
                د.ع
              </span>
              <span className={`font-black font-mono tracking-tight text-2xl min-[360px]:text-3xl sm:text-6xl md:text-7xl lg:text-8xl xl:text-9xl leading-none tabular-nums truncate ${
                isDark 
                  ? 'text-[#00e676] drop-shadow-[0_2px_14px_rgba(0,230,118,0.45)]' 
                  : 'text-[#008751] drop-shadow-2xs'
              }`}>
                {formatNumber(buyPrice)}
              </span>
            </div>
          </div>

        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. CURRENCIES BOARD (وسط الشاشة - قابل للتمرير بسلاسة على الموبايل)       */}
      {/* ========================================================================= */}
      <main className="w-full flex-1 min-h-0 flex flex-col px-2 sm:px-3 md:px-4 pb-1 sm:pb-2 max-w-[1920px] mx-auto overflow-hidden">
        
        {/* Dual / Unified Currencies Board */}
        <div className={`w-full flex-1 min-h-0 flex flex-col rounded-xl sm:rounded-3xl border-2 shadow-xl overflow-hidden transition-all duration-200 ${
          isDark 
            ? 'bg-[#080d19]/95 backdrop-blur-md border-sky-500/30 shadow-[0_12px_45px_rgba(0,0,0,0.85),0_0_25px_rgba(14,165,233,0.12)]' 
            : isSky 
              ? 'bg-white/95 backdrop-blur-md border-sky-300 shadow-[0_12px_35px_rgba(56,189,248,0.25)] ring-1 ring-sky-200/60'
              : 'bg-white border-white/80'
        }`}>
          
          {/* Title Ribbon */}
          <div className={`text-white px-3 sm:px-6 py-1 sm:py-1.5 flex items-center justify-between shrink-0 border-b ${
            isDark 
              ? 'bg-gradient-to-r from-[#061020] via-[#091a35] to-[#061020] border-sky-500/20' 
              : isSky 
                ? 'bg-gradient-to-r from-[#0369a1] via-[#0284c7] to-[#0369a1] border-sky-400/40'
                : 'bg-gradient-to-r from-[#0a2f60] via-[#0d3f80] to-[#0a2f60] border-white/10'
          }`}>
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 sm:w-7 sm:h-7 rounded-full bg-white/10 flex items-center justify-center text-sky-200">
                <Globe className="w-3.5 h-3.5 sm:w-4.5 sm:h-4.5" />
              </div>
              <span className="text-xs sm:text-base md:text-lg font-black tracking-wide">
                أسعار صرف العملات الأجنبية (مقابل الدينار)
              </span>
            </div>

            <div className="flex items-center gap-1.5 bg-white/10 px-2 sm:px-3 py-0.5 rounded-full border border-white/20">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400"></span>
              <span className="text-[10px] sm:text-xs font-black text-white">
                مباشر
              </span>
            </div>
          </div>

          {/* A. MOBILE VIEW (< md): Single Unified Smooth-Scrolling Table */}
          <div className="flex md:hidden flex-col flex-1 min-h-0 overflow-hidden">
            {/* Mobile Sticky Table Header Row */}
            <div className="grid grid-cols-12 text-center text-white font-black text-xs shrink-0 select-none shadow-2xs">
              <div className={`col-span-5 py-1.5 text-center font-black border-l ${
                isDark ? 'bg-[#0a1e38] text-sky-200 border-slate-700/60' : isSky ? 'bg-[#0284c7] text-white border-white/20' : 'bg-[#0d3f80] border-white/20'
              }`}>
                العملة
              </div>
              <div className={`col-span-3 py-1.5 text-center font-black border-l ${
                isDark ? 'bg-[#064e3b] text-emerald-200 border-slate-700/60' : 'bg-[#00703c] text-white border-white/20'
              }`}>
                سعر الشراء (د.ع)
              </div>
              <div className={`col-span-4 py-1.5 text-center font-black ${
                isDark ? 'bg-[#7f1d1d] text-rose-200' : 'bg-[#c8102e] text-white'
              }`}>
                سعر البيع (د.ع)
              </div>
            </div>

            {/* Mobile Scrollable Body for all currencies (Only this scrolls smoothly) */}
            <div className={`flex-1 min-h-0 flex flex-col justify-start divide-y overflow-y-auto overscroll-contain touch-pan-y ${
              isDark ? 'divide-slate-800/80' : isSky ? 'divide-sky-100' : 'divide-slate-200'
            }`}>
              {enabledCurrencies.map((c, idx) => {
                const isEven = idx % 2 === 0;
                return (
                  <div 
                    key={c.id || idx}
                    style={{ minHeight: `${Math.max(40, rowHeightPx)}px` }}
                    className={`grid grid-cols-12 items-center transition-colors ${
                      isDark 
                        ? (isEven ? 'bg-[#080d19]' : 'bg-[#0d1527]') 
                        : isSky 
                          ? (isEven ? 'bg-white' : 'bg-sky-50/40')
                          : (isEven ? 'bg-white' : 'bg-[#f8fafc]')
                    }`}
                  >
                    {/* Currency Name & Flag */}
                    <div className={`col-span-5 flex items-center justify-between px-2 border-l min-w-0 h-full ${
                      isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'
                    }`}>
                      <div className="flex items-center gap-1 min-w-0">
                        <span 
                          style={{ fontSize: `${Math.min(17, currencyNameFontSize)}px` }}
                          className={`font-black leading-tight truncate ${
                            isDark ? 'text-white' : 'text-[#0f2d59]'
                          }`}
                        >
                          {c.nameAr}
                        </span>
                        <span className={`text-[9px] font-mono font-bold px-1 py-0.2 rounded shrink-0 ${
                          isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-500'
                        }`}>
                          {c.code}
                        </span>
                      </div>
                      <FlagIcon 
                        code={c.code} 
                        flagEmoji={c.flag} 
                        style={{ width: `${Math.min(32, flagWidth)}px`, height: `${Math.round(Math.min(32, flagWidth) * 0.65)}px` }}
                        className={`rounded-md shadow-xs border object-cover shrink-0 ml-1 ${
                          isDark ? 'border-slate-700/80 shadow-slate-950/40' : 'border-slate-300 shadow-2xs'
                        }`} 
                      />
                    </div>

                    {/* Buy Price */}
                    <div className={`col-span-3 px-1 text-center border-l flex items-center justify-center h-full ${
                      isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'
                    }`}>
                      <span 
                        style={{ fontSize: `${Math.min(22, currencyPriceFontSize)}px` }}
                        className={`tracking-tight leading-none tabular-nums font-fam-${currencyPriceFont} font-w-${currencyPriceWeight} ${
                          isDark ? 'text-[#00e676] drop-shadow-[0_1px_10px_rgba(0,230,118,0.35)]' : 'text-[#00703c]'
                        }`}
                      >
                        {formatNumber(c.buyPrice)}
                      </span>
                    </div>

                    {/* Sell Price */}
                    <div className="col-span-4 px-1 text-center flex items-center justify-center h-full">
                      <span 
                        style={{ fontSize: `${Math.min(22, currencyPriceFontSize)}px` }}
                        className={`tracking-tight leading-none tabular-nums font-fam-${currencyPriceFont} font-w-${currencyPriceWeight} ${
                          isDark ? 'text-[#ff3b30] drop-shadow-[0_1px_10px_rgba(255,59,48,0.35)]' : 'text-[#d60000]'
                        }`}
                      >
                        {formatNumber(c.sellPrice)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* B. DESKTOP VIEW (hidden md:grid): Dual Tables Side-by-Side with Clean Vertical Divider */}
          <div className={`hidden md:grid md:grid-cols-2 flex-1 min-h-0 overflow-hidden relative ${
            isDark 
              ? 'bg-[#080d19]' 
              : isSky 
                ? 'bg-white'
                : 'bg-white'
          }`}>
            {/* Elegant Central Divider Between the Two Columns */}
            <div 
              className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px] pointer-events-none z-20 ${
                isDark 
                  ? 'bg-gradient-to-b from-sky-400/40 via-sky-500/70 to-sky-400/30 shadow-[0_0_8px_rgba(56,189,248,0.4)]' 
                  : isSky 
                    ? 'bg-gradient-to-b from-sky-200 via-sky-400/60 to-sky-200' 
                    : 'bg-gradient-to-b from-slate-200 via-slate-400/80 to-slate-200 shadow-xs'
              }`} 
            />
            
            {/* RIGHT SUB-TABLE */}
            <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Table Header Row */}
              <div className="grid grid-cols-12 text-center text-white font-black text-xs sm:text-sm md:text-base shrink-0 select-none shadow-2xs">
                <div className={`col-span-5 py-1.5 sm:py-2 text-center font-black border-l ${
                  isDark ? 'bg-[#0a1e38] text-sky-200 border-slate-700/60' : isSky ? 'bg-[#0284c7] text-white border-white/20' : 'bg-[#0d3f80] border-white/20'
                }`}>
                  العملة
                </div>
                <div className={`col-span-3 py-1.5 sm:py-2 text-center font-black border-l ${
                  isDark ? 'bg-[#064e3b] text-emerald-200 border-slate-700/60' : 'bg-[#00703c] text-white border-white/20'
                }`}>
                  سعر الشراء (د.ع)
                </div>
                <div className={`col-span-4 py-1.5 sm:py-2 text-center font-black ${
                  isDark ? 'bg-[#7f1d1d] text-rose-200' : 'bg-[#c8102e] text-white'
                }`}>
                  سعر البيع (د.ع)
                </div>
              </div>

              {/* Table Body Rows with controllable height / spacing */}
              <div className={`flex-1 min-h-0 flex flex-col justify-start divide-y overflow-y-auto ${
                isDark ? 'divide-slate-800/80' : isSky ? 'divide-sky-100' : 'divide-slate-200'
              }`}>
                {Array.from({ length: maxRows }).map((_, idx) => {
                  const c = rightCurrencies[idx];
                  const isEven = idx % 2 === 0;

                  if (!c) {
                    return (
                      <div 
                        key={`empty-r-${idx}`} 
                        style={{ minHeight: `${rowHeightPx}px`, height: `${rowHeightPx}px` }}
                        className={`hidden md:grid grid-cols-12 py-1 ${
                          isDark 
                            ? (isEven ? 'bg-[#080d19]' : 'bg-[#0d1527]') 
                            : isSky 
                              ? (isEven ? 'bg-white' : 'bg-sky-50/40')
                              : (isEven ? 'bg-white' : 'bg-slate-50/60')
                        }`}
                      >
                        <div className={`col-span-5 border-l ${isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'}`}>&nbsp;</div>
                        <div className={`col-span-3 border-l ${isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'}`}>&nbsp;</div>
                        <div className="col-span-4">&nbsp;</div>
                      </div>
                    );
                  }

                  return (
                    <div 
                      key={c.id || idx}
                      style={{ minHeight: `${rowHeightPx}px`, height: `${rowHeightPx}px` }}
                      className={`grid grid-cols-12 items-center transition-colors ${
                        isDark 
                          ? (isEven ? 'bg-[#080d19]' : 'bg-[#0d1527]') 
                          : isSky 
                            ? (isEven ? 'bg-white' : 'bg-sky-50/40')
                            : (isEven ? 'bg-white' : 'bg-[#f8fafc]')
                      }`}
                    >
                      {/* Currency Name & Balanced Flag */}
                      <div className={`col-span-5 flex items-center justify-between px-2 sm:px-3 border-l min-w-0 h-full ${
                        isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'
                      }`}>
                        <span 
                          style={{ fontSize: `${currencyNameFontSize}px` }}
                          className={`font-black leading-tight truncate ${
                            isDark ? 'text-white' : 'text-[#0f2d59]'
                          }`}
                        >
                          {c.nameAr}
                        </span>
                        {/* Neat, dynamic balanced flag */}
                        <FlagIcon 
                          code={c.code} 
                          flagEmoji={c.flag} 
                          style={{ width: `${flagWidth}px`, height: `${flagHeight}px` }}
                          className={`rounded-md shadow-xs border object-cover shrink-0 ml-1 ${
                            isDark ? 'border-slate-700/80 shadow-slate-950/40' : 'border-slate-300 shadow-2xs'
                          }`} 
                        />
                      </div>

                      {/* Buy Price */}
                      <div className={`col-span-3 px-1 sm:px-2 text-center border-l flex items-center justify-center h-full ${
                        isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'
                      }`}>
                        <span 
                          style={{ fontSize: `${currencyPriceFontSize}px` }}
                          className={`tracking-tight leading-none tabular-nums font-fam-${currencyPriceFont} font-w-${currencyPriceWeight} ${
                            isDark ? 'text-[#00e676] drop-shadow-[0_1px_10px_rgba(0,230,118,0.35)]' : 'text-[#00703c]'
                          }`}
                        >
                          {formatNumber(c.buyPrice)}
                        </span>
                      </div>

                      {/* Sell Price */}
                      <div className="col-span-4 px-1 sm:px-2 text-center flex items-center justify-center h-full">
                        <span 
                          style={{ fontSize: `${currencyPriceFontSize}px` }}
                          className={`tracking-tight leading-none tabular-nums font-fam-${currencyPriceFont} font-w-${currencyPriceWeight} ${
                            isDark ? 'text-[#ff3b30] drop-shadow-[0_1px_10px_rgba(255,59,48,0.35)]' : 'text-[#d60000]'
                          }`}
                        >
                          {formatNumber(c.sellPrice)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* LEFT SUB-TABLE */}
            <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Table Header Row */}
              <div className="grid grid-cols-12 text-center text-white font-black text-xs sm:text-sm md:text-base shrink-0 select-none shadow-2xs">
                <div className={`col-span-5 py-1.5 sm:py-2 text-center font-black border-l ${
                  isDark ? 'bg-[#0a1e38] text-sky-200 border-slate-700/60' : isSky ? 'bg-[#0284c7] text-white border-white/20' : 'bg-[#0d3f80] border-white/20'
                }`}>
                  العملة
                </div>
                <div className={`col-span-3 py-1.5 sm:py-2 text-center font-black border-l ${
                  isDark ? 'bg-[#064e3b] text-emerald-200 border-slate-700/60' : 'bg-[#00703c] text-white border-white/20'
                }`}>
                  سعر الشراء (د.ع)
                </div>
                <div className={`col-span-4 py-1.5 sm:py-2 text-center font-black ${
                  isDark ? 'bg-[#7f1d1d] text-rose-200' : 'bg-[#c8102e] text-white'
                }`}>
                  سعر البيع (د.ع)
                </div>
              </div>

              {/* Table Body Rows with controllable height / spacing */}
              <div className={`flex-1 min-h-0 flex flex-col justify-start divide-y overflow-y-auto ${
                isDark ? 'divide-slate-800/80' : isSky ? 'divide-sky-100' : 'divide-slate-200'
              }`}>
                {Array.from({ length: maxRows }).map((_, idx) => {
                  const c = leftCurrencies[idx];
                  const isEven = idx % 2 === 0;

                  if (!c) {
                    return (
                      <div 
                        key={`empty-l-${idx}`} 
                        style={{ minHeight: `${rowHeightPx}px`, height: `${rowHeightPx}px` }}
                        className={`hidden md:grid grid-cols-12 py-1 ${
                          isDark 
                            ? (isEven ? 'bg-[#080d19]' : 'bg-[#0d1527]') 
                            : isSky 
                              ? (isEven ? 'bg-white' : 'bg-sky-50/40')
                              : (isEven ? 'bg-white' : 'bg-slate-50/60')
                        }`}
                      >
                        <div className={`col-span-5 border-l ${isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'}`}>&nbsp;</div>
                        <div className={`col-span-3 border-l ${isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'}`}>&nbsp;</div>
                        <div className="col-span-4">&nbsp;</div>
                      </div>
                    );
                  }

                  return (
                    <div 
                      key={c.id || idx}
                      style={{ minHeight: `${rowHeightPx}px`, height: `${rowHeightPx}px` }}
                      className={`grid grid-cols-12 items-center transition-colors ${
                        isDark 
                          ? (isEven ? 'bg-[#080d19]' : 'bg-[#0d1527]') 
                          : isSky 
                            ? (isEven ? 'bg-white' : 'bg-sky-50/40')
                            : (isEven ? 'bg-white' : 'bg-[#f8fafc]')
                      }`}
                    >
                      {/* Currency Name & Balanced Flag */}
                      <div className={`col-span-5 flex items-center justify-between px-2 sm:px-3 border-l min-w-0 h-full ${
                        isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'
                      }`}>
                        <span 
                          style={{ fontSize: `${currencyNameFontSize}px` }}
                          className={`font-black leading-tight truncate ${
                            isDark ? 'text-white' : 'text-[#0f2d59]'
                          }`}
                        >
                          {c.nameAr}
                        </span>
                        {/* Neat, dynamic balanced flag */}
                        <FlagIcon 
                          code={c.code} 
                          flagEmoji={c.flag} 
                          style={{ width: `${flagWidth}px`, height: `${flagHeight}px` }}
                          className={`rounded-md shadow-xs border object-cover shrink-0 ml-1 ${
                            isDark ? 'border-slate-700/80 shadow-slate-950/40' : 'border-slate-300 shadow-2xs'
                          }`} 
                        />
                      </div>

                      {/* Buy Price */}
                      <div className={`col-span-3 px-1 sm:px-2 text-center border-l flex items-center justify-center h-full ${
                        isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'
                      }`}>
                        <span 
                          style={{ fontSize: `${currencyPriceFontSize}px` }}
                          className={`tracking-tight leading-none tabular-nums font-fam-${currencyPriceFont} font-w-${currencyPriceWeight} ${
                            isDark ? 'text-[#00e676] drop-shadow-[0_1px_10px_rgba(0,230,118,0.35)]' : 'text-[#00703c]'
                          }`}
                        >
                          {formatNumber(c.buyPrice)}
                        </span>
                      </div>

                      {/* Sell Price */}
                      <div className="col-span-4 px-1 sm:px-2 text-center flex items-center justify-center h-full">
                        <span 
                          style={{ fontSize: `${currencyPriceFontSize}px` }}
                          className={`tracking-tight leading-none tabular-nums font-fam-${currencyPriceFont} font-w-${currencyPriceWeight} ${
                            isDark ? 'text-[#ff3b30] drop-shadow-[0_1px_10px_rgba(255,59,48,0.35)]' : 'text-[#d60000]'
                          }`}
                        >
                          {formatNumber(c.sellPrice)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

        </div>

      </main>

      {/* ========================================================================= */}
      {/* 4. CONTINUOUS SCROLLING NEWS TICKER BAR (الشريط الإخباري المتحرك بالكامل) */}
      {/* ========================================================================= */}
      {shopInfo.showTicker !== false && (
        <div className={`w-full border-t h-9 sm:h-12 shadow-2xl relative z-30 overflow-hidden flex items-center shrink-0 select-none ${
          isDark 
            ? 'bg-[#040812] border-sky-500/30 text-white' 
            : isSky 
              ? 'bg-gradient-to-r from-[#0369a1] via-[#0284c7] to-[#0369a1] border-sky-300 text-white'
              : 'bg-[#041a38] border-white/10 text-white'
        }`}>
          {/* Pinned Right Badge: Fixed Live News Header (مثل القنوات التلفزيونية والبورصة) */}
          <div className="h-full bg-gradient-to-r from-red-600 via-rose-600 to-red-700 text-white px-3 sm:px-4.5 flex items-center gap-2 text-xs sm:text-sm font-black shrink-0 z-40 border-l border-red-400/40 shadow-[4px_0_15px_rgba(0,0,0,0.5)] select-none">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-90"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
            </span>
            <Radio className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white shrink-0" />
            <span className="whitespace-nowrap font-black tracking-wide">شريط الأخبار</span>
          </div>

          {/* Continuous scrolling track */}
          <div className="relative overflow-hidden w-full h-full flex items-center select-none" dir="ltr">
            <div 
              key={`ticker-speed-${durationSec}`}
              className="animate-marquee-arabic flex items-center flex-nowrap h-full"
              style={{ 
                '--ticker-duration': `${durationSec}s`,
                animationDuration: `${durationSec}s`
              } as React.CSSProperties}
            >
              {renderTickerContent('chunk-1')}
              {renderTickerContent('chunk-2')}
              {renderTickerContent('chunk-3')}
              {renderTickerContent('chunk-4')}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
