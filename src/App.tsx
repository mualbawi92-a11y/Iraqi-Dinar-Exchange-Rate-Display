import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { 
  UsdRateData, 
  CurrencyItem, 
  ShopInfo, 
  ThemeMode, 
  PriceHistoryLog,
  AppViewMode,
  AppUser
} from './types';
import { 
  initialUsdData, 
  initialShopInfo, 
  initialCurrencies,
  initialUsers
} from './data/defaultData';
import { loadSavedData, saveLocalData, getCurrentTimeArabic } from './utils/formatters';
import { 
  fetchServerState, 
  saveServerState, 
  subscribeToServerUpdates, 
  AppServerState,
  getActiveBranch,
  setActiveBranchStorage
} from './utils/api';

import { Header } from './components/Header';
import { UsdRateBanner } from './components/UsdRateBanner';
import { CurrenciesGrid } from './components/CurrenciesGrid';
import { ControlPanel } from './components/ControlPanel';
import { MobileAppView } from './components/MobileAppView';
import { AdminLoginScreen } from './components/AdminLoginScreen';
import { CurrencyConverterModal } from './components/CurrencyConverterModal';
import { TickerBar } from './components/TickerBar';
import { PosterExportModal } from './components/PosterExportModal';
import { ExternalLinksModal } from './components/ExternalLinksModal';
import { TvLiveDisplayBoard } from './components/TvLiveDisplayBoard';
import { FullscreenAdPlayer } from './components/FullscreenAdPlayer';
import { PwaMobileInstallGuide, isHandheldMobilePhone } from './components/PwaMobileInstallGuide';
import { playUsdRateChangeAlert } from './utils/audioAlert';
import { useDeviceDetector, isTvApk } from './utils/deviceDetector';
import { CommercialAdItem } from './types';
import { preloadCommercialAds } from './utils/adMediaCache';

import { CheckCircle2, AlertCircle, Radio } from 'lucide-react';

const SYNC_CHANNEL_NAME = 'iraq_currency_exchange_sync_channel';

type RouteMode = 'admin-panel' | 'display-main' | 'not-found';

// Strict Frontend Router:
// - /admin -> Admin Control Panel
// - /display -> Live Exchange Rates Display Screen (reads ?branch=...)
// - Isolated Android TV APK (AtaaRatesTV User-Agent / bundled offline assets) -> display-main even on /
// - Root / and any unknown route in regular browsers -> not-found (NO redirect, NO data, NO UI)
const isAndroidTvApkClient = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    if (
      window.location.protocol === 'file:' ||
      window.location.hostname === 'appassets.local' ||
      window.location.href.includes('android_asset')
    ) {
      return true;
    }
    const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
    if (ua.includes('AtaaRatesTV')) return true;
    if ((window as any).__IS_TV_APK__ === true) return true;
  } catch {}
  return false;
};

const resolveRouteMode = (): RouteMode => {
  if (typeof window === 'undefined') return 'not-found';
  try {
    const rawPath = window.location.pathname || '/';
    const normalizedPath = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;

    if (normalizedPath === '/admin') {
      return 'admin-panel';
    }
    if (normalizedPath === '/display') {
      return 'display-main';
    }

    if (isAndroidTvApkClient() && (normalizedPath === '/' || normalizedPath === '/index.html')) {
      return 'display-main';
    }

    return 'not-found';
  } catch {
    return 'not-found';
  }
};

export default function App() {
  // Authoritative State: Initialized from local cache for instant zero-lag rendering, then synchronized with Central Server
  const [usdData, setUsdData] = useState<UsdRateData>(() =>
    loadSavedData('usd_data_v60', initialUsdData)
  );
  const [currencies, setCurrencies] = useState<CurrencyItem[]>(() =>
    loadSavedData('currencies_data_v60', initialCurrencies)
  );
  const [shopInfo, setShopInfo] = useState<ShopInfo>(() =>
    loadSavedData('shop_info_v60', initialShopInfo)
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(() =>
    loadSavedData('theme_mode_v60', 'modern-light')
  );
  const [historyLogs, setHistoryLogs] = useState<PriceHistoryLog[]>([
    {
      id: '1',
      timestamp: getCurrentTimeArabic(),
      title: 'افتتاح البورصة',
      detail: 'تم بدء شاشة عرض أسعار الصرف بنجاح.',
    },
  ]);

  // App Users with RBAC and Password expiry state
  const [users, setUsers] = useState<AppUser[]>(initialUsers);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    try {
      const saved = localStorage.getItem('current_user_v60') || sessionStorage.getItem('current_user_v60');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [routeMode, setRouteMode] = useState<RouteMode>(() => resolveRouteMode());
  const [viewMode, setViewMode] = useState<AppViewMode>(() =>
    resolveRouteMode() === 'display-main' ? 'display-main' : 'admin-panel'
  );
  const [activeBranch, setActiveBranch] = useState<string>(() => getActiveBranch());
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState<boolean>(false);
  const [isPosterOpen, setIsPosterOpen] = useState<boolean>(false);
  const [isExternalLinksOpen, setIsExternalLinksOpen] = useState<boolean>(false);
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [lastUpdatedTime, setLastUpdatedTime] = useState<string>(() => getCurrentTimeArabic());
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'syncing' | 'offline' | 'reconnecting'>('syncing');
  const isServerConnected = connectionStatus === 'connected' || connectionStatus === 'syncing';
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const deviceInfo = useDeviceDetector();
  const [adminLayoutOverride, setAdminLayoutOverride] = useState<'auto' | 'mobile' | 'desktop'>('auto');
  const isMobileLayout = adminLayoutOverride === 'auto' ? deviceInfo.isMobile : adminLayoutOverride === 'mobile';

  const activeBranchRef = useRef<string>(activeBranch);
  const branchVersionsRef = useRef<Record<string, number>>({});
  const branchLastSavedTsRef = useRef<Record<string, number>>({});
  const branchAppliedSigRef = useRef<Record<string, string>>({});
  const isSavingRef = useRef<boolean>(false);
  const activeSaveCountRef = useRef<number>(0);
  const saveQueueRef = useRef<Promise<any>>(Promise.resolve());
  const saveCooldownTimerRef = useRef<any>(null);
  const hasPendingAdminEditsRef = useRef<boolean>(false);
  const isAdPlayingRef = useRef<boolean>(false);
  const lastUsdRateRef = useRef<{ buy100: number; sell100: number } | null>(null);
  const viewModeRef = useRef<AppViewMode>(viewMode);
  const usdDataRef = useRef<UsdRateData>(usdData);
  const currenciesRef = useRef<CurrencyItem[]>(currencies);
  const shopInfoRef = useRef<ShopInfo>(shopInfo);
  const historyLogsRef = useRef<PriceHistoryLog[]>(historyLogs);
  const usersRef = useRef<AppUser[]>(users);

  useEffect(() => { usdDataRef.current = usdData; }, [usdData]);
  useEffect(() => { currenciesRef.current = currencies; }, [currencies]);
  useEffect(() => { shopInfoRef.current = shopInfo; }, [shopInfo]);
  useEffect(() => { historyLogsRef.current = historyLogs; }, [historyLogs]);
  useEffect(() => { usersRef.current = users; }, [users]);

  // Commercial Fullscreen Ads (TV APK Takeover) State
  const [isAdPlaying, setIsAdPlaying] = useState<boolean>(false);
  const [currentAdIndex, setCurrentAdIndex] = useState<number>(0);
  const [activeCommercialAd, setActiveCommercialAd] = useState<CommercialAdItem | null>(null);
  const [previewAd, setPreviewAd] = useState<CommercialAdItem | null>(null);

  // Stable serialized key so 3.5s background polling does NOT reset the countdown timer!
  const adsConfigKey = useMemo(() => {
    const c = shopInfo.adsConfig;
    if (!c) return '';
    return JSON.stringify({
      enabled: !!c.enabled,
      intervalMinutes: c.intervalMinutes || 10,
      intervalSeconds: c.intervalSeconds || 0,
      playOrder: c.playOrder || 'sequential',
      startAfterSaveDelaySeconds: c.startAfterSaveDelaySeconds ?? -1,
      adsUpdatedAt: c.adsUpdatedAt || 0,
      ads: (c.ads || []).map((a) => ({
        id: a.id,
        url: a.url,
        enabled: a.enabled,
        type: a.type,
        durationSeconds: a.durationSeconds,
        fitMode: a.fitMode,
      })),
    });
  }, [shopInfo.adsConfig]);

  const latestAdsConfigRef = useRef(shopInfo.adsConfig);
  useEffect(() => {
    latestAdsConfigRef.current = shopInfo.adsConfig;
  }, [shopInfo.adsConfig]);

  // Background pre-caching of enabled commercial ads on Android TV Display mode (delayed 3s after initial board render)
  useEffect(() => {
    if (routeMode !== 'display-main' || viewMode !== 'display-main') return;
    if (!isTvApk()) return;
    const adsConfig = latestAdsConfigRef.current;
    if (!adsConfig || !adsConfig.enabled || !Array.isArray(adsConfig.ads)) return;
    const t = setTimeout(() => {
      preloadCommercialAds(adsConfig.ads);
    }, 3000);
    return () => clearTimeout(t);
  }, [routeMode, viewMode, adsConfigKey]);

  // Auto-reload TV Display screen silently when server deploys a new frontend bundle after an update
  const initialBundleScriptRef = useRef<string | null>(null);
  useEffect(() => {
    if (routeMode !== 'display-main' || typeof window === 'undefined') return;
    if (window.location.hostname === 'appassets.local' || window.location.protocol === 'file:') return;

    if (!initialBundleScriptRef.current) {
      const scripts = Array.from(document.querySelectorAll('script[src]'));
      const matched = scripts.find((s) => /\/assets\/index-[^"']+\.js/i.test(s.getAttribute('src') || ''));
      if (matched) {
        initialBundleScriptRef.current = matched.getAttribute('src');
      }
    }

    const checkLiveBundleUpdate = async () => {
      if (!initialBundleScriptRef.current || isAdPlayingRef.current || navigator.onLine === false) return;
      try {
        const res = await fetch(`${window.location.pathname}?_bcheck=${Date.now()}`, {
          method: 'GET',
          cache: 'no-store',
        });
        if (!res.ok) return;
        const html = await res.text();
        const m = html.match(/src=["']([^"']*\/assets\/index-[^"']+\.js)["']/i);
        if (m && m[1] && m[1] !== initialBundleScriptRef.current) {
          if (typeof caches !== 'undefined') {
            try {
              const keys = await caches.keys();
              await Promise.all(keys.filter((k) => k.startsWith('ataa-')).map((k) => caches.delete(k)));
            } catch {}
          }
          window.location.reload();
        }
      } catch {}
    };

    const timer = setInterval(checkLiveBundleUpdate, 45000);
    const startupCheck = setTimeout(checkLiveBundleUpdate, 8000);
    return () => {
      clearInterval(timer);
      clearTimeout(startupCheck);
    };
  }, [routeMode]);

  // Fullscreen Ad Takeover Scheduling (Strictly on TV APK and Display Mode)
  useEffect(() => {
    // 1. Never trigger outside display mode or in Admin Panel / 404
    if (routeMode !== 'display-main' || viewMode !== 'display-main') {
      setIsAdPlaying(false);
      return;
    }

    // 2. Must be running inside the TV APK (or ?apk=true)
    if (!isTvApk()) {
      setIsAdPlaying(false);
      return;
    }

    const adsConfig = latestAdsConfigRef.current;
    if (!adsConfig || !adsConfig.enabled) {
      setIsAdPlaying(false);
      return;
    }

    const validAds = (adsConfig.ads || []).filter(
      (ad) => ad.enabled && ad.url && ad.url.trim().length > 0
    );
    if (validAds.length === 0) {
      setIsAdPlaying(false);
      return;
    }

    // If an ad is currently playing, don't schedule another one yet
    if (isAdPlaying) return;

    const triggerAd = () => {
      let chosenAd: CommercialAdItem;
      if (adsConfig.playOrder === 'random') {
        const randIdx = Math.floor(Math.random() * validAds.length);
        chosenAd = validAds[randIdx];
      } else {
        const nextIdx = currentAdIndex % validAds.length;
        chosenAd = validAds[nextIdx];
      }

      setActiveCommercialAd(chosenAd);
      setIsAdPlaying(true);
    };

    // Check if post-save delay is configured and hasn't triggered for this save timestamp yet
    const startDelaySec = adsConfig.startAfterSaveDelaySeconds;
    const savedAt = adsConfig.adsUpdatedAt;
    let shouldTriggerPostSave = false;

    if (typeof startDelaySec === 'number' && startDelaySec >= 0 && typeof savedAt === 'number' && savedAt > 0) {
      try {
        const lastHandled = localStorage.getItem('ataa_last_triggered_ads_save_ts');
        const ageMs = Date.now() - savedAt;
        if (lastHandled !== String(savedAt) && ageMs >= -5000 && ageMs < 15 * 60 * 1000) {
          shouldTriggerPostSave = true;
        }
      } catch {}
    }

    if (shouldTriggerPostSave && typeof startDelaySec === 'number' && typeof savedAt === 'number') {
      const delayMs = Math.max(2000, startDelaySec * 1000);
      const postSaveTimer = setTimeout(() => {
        try {
          localStorage.setItem('ataa_last_triggered_ads_save_ts', String(savedAt));
        } catch {}
        triggerAd();
      }, delayMs);

      return () => clearTimeout(postSaveTimer);
    }

    const intervalSec = (adsConfig.intervalMinutes ? adsConfig.intervalMinutes * 60 : 0) || adsConfig.intervalSeconds || 600;
    const intervalMs = Math.max(5, intervalSec) * 1000;

    const adTimer = setTimeout(() => {
      triggerAd();
    }, intervalMs);

    return () => clearTimeout(adTimer);
  }, [routeMode, viewMode, adsConfigKey, isAdPlaying, currentAdIndex]);

  const handleAdCompleted = useCallback(() => {
    setIsAdPlaying(false);
    setActiveCommercialAd(null);
    setPreviewAd(null);
    setCurrentAdIndex((prev) => prev + 1);
  }, []);

  useEffect(() => {
    isAdPlayingRef.current = isAdPlaying || Boolean(previewAd);
  }, [isAdPlaying, previewAd]);

  useEffect(() => {
    viewModeRef.current = viewMode;
    if (typeof window !== 'undefined') {
      (window as any).__IS_DISPLAY_SCREEN__ = (viewMode === 'display-main');
      (window as any).__IS_CONTROL_PANEL__ = (viewMode === 'admin-panel');
    }
  }, [viewMode]);

  useEffect(() => {
    activeBranchRef.current = activeBranch;
  }, [activeBranch]);

  // Clean obsolete legacy keys without deleting custom server or active cache
  useEffect(() => {
    try {
      localStorage.removeItem('usd_rate_data_v60');
      localStorage.removeItem('foreign_currencies_v60');
      localStorage.removeItem('shop_info_data_v60');
      localStorage.removeItem('history_logs_v60');
      localStorage.removeItem('app_users_v60');
      localStorage.removeItem('rates_last_updated_timestamp');
    } catch (e) {}
  }, []);

  // Central State Applier: The central server is the absolute single source of truth
  const applyServerState = useCallback((serverState: AppServerState, options?: { force?: boolean; branch?: string }) => {
    if (!serverState) return;

    // Do not apply incoming state while a local save is actively in progress or admin has unsaved edits
    if (!options?.force && (isSavingRef.current || hasPendingAdminEditsRef.current)) {
      return;
    }

    const branchKey = options?.branch || activeBranchRef.current || 'main';
    const stateSig = `${serverState.version || 0}_${serverState.lastUpdatedTimestamp || 0}_${serverState.shopInfo?.adsConfig?.adsUpdatedAt || 0}`;

    // Skip completely identical state snapshots to avoid redundant re-renders and synchronous localStorage writes
    if (!options?.force && branchAppliedSigRef.current[branchKey] === stateSig) {
      setConnectionStatus((prev) => (prev === 'connected' ? prev : 'connected'));
      return;
    }

    // Ignore older version or older timestamp responses within the same branch, unless force is true (e.g. switching branches)
    if (!options?.force) {
      if (typeof serverState.version === 'number') {
        const lastKnownVersion = branchVersionsRef.current[branchKey] || 0;
        if (lastKnownVersion > 0 && serverState.version < lastKnownVersion) {
          return;
        }
      }
      if (typeof serverState.lastUpdatedTimestamp === 'number') {
        const lastKnownTs = branchLastSavedTsRef.current[branchKey] || 0;
        if (lastKnownTs > 0 && serverState.lastUpdatedTimestamp < lastKnownTs) {
          return;
        }
      }
    }

    const isUserTypingNow = !options?.force && typeof document !== 'undefined' && document.activeElement && 
      (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA' || document.activeElement.tagName === 'SELECT' || (document.activeElement as HTMLElement).isContentEditable);

    if (isUserTypingNow) {
      return;
    }

    if (serverState.version) {
      branchVersionsRef.current[branchKey] = serverState.version;
    }
    if (serverState.lastUpdatedTimestamp) {
      branchLastSavedTsRef.current[branchKey] = Math.max(
        branchLastSavedTsRef.current[branchKey] || 0,
        serverState.lastUpdatedTimestamp
      );
    }
    branchAppliedSigRef.current[branchKey] = stateSig;

    if (serverState.usdData && typeof serverState.usdData === 'object') {
      const newBuy = Number(serverState.usdData.buy100);
      const newSell = Number(serverState.usdData.sell100);

      // Only trigger alert if this is NOT a forced branch switch AND USD buy/sell rate actually changed
      if (!options?.force && lastUsdRateRef.current !== null) {
        const oldBuy = lastUsdRateRef.current.buy100;
        const oldSell = lastUsdRateRef.current.sell100;

        const isUsdChanged =
          (oldBuy > 0 && newBuy > 0 && oldBuy !== newBuy) ||
          (oldSell > 0 && newSell > 0 && oldSell !== newSell);

        if (isUsdChanged && viewModeRef.current === 'display-main') {
          // Play Airport Chime ("طن... طن...") followed by soft female voice ONLY on Display Screen (never in Control Panel)
          playUsdRateChangeAlert();
        }
      }

      if (newBuy > 0 || newSell > 0) {
        lastUsdRateRef.current = { buy100: newBuy, sell100: newSell };
      }

      usdDataRef.current = serverState.usdData;
      setUsdData(serverState.usdData);
      setTimeout(() => {
        if (!isSavingRef.current && !hasPendingAdminEditsRef.current) {
          saveLocalData('usd_data_v60', usdDataRef.current);
        }
      }, 0);
    }

    if (serverState.currencies !== undefined && Array.isArray(serverState.currencies)) {
      currenciesRef.current = serverState.currencies;
      setCurrencies(serverState.currencies);
      setTimeout(() => {
        if (!isSavingRef.current && !hasPendingAdminEditsRef.current) {
          saveLocalData('currencies_data_v60', currenciesRef.current);
        }
      }, 0);
    }

    if (serverState.shopInfo && typeof serverState.shopInfo === 'object') {
      const mergedShop = {
        ...initialShopInfo,
        ...serverState.shopInfo,
        showTicker: serverState.shopInfo.showTicker !== undefined ? serverState.shopInfo.showTicker : true
      };
      shopInfoRef.current = mergedShop;
      setShopInfo(mergedShop);
      setTimeout(() => {
        if (!isSavingRef.current && !hasPendingAdminEditsRef.current) {
          saveLocalData('shop_info_v60', shopInfoRef.current);
        }
      }, 0);
    }

    if (serverState.historyLogs && Array.isArray(serverState.historyLogs)) {
      historyLogsRef.current = serverState.historyLogs;
      setHistoryLogs(serverState.historyLogs);
    }

    if (serverState.users && Array.isArray(serverState.users)) {
      usersRef.current = serverState.users;
      setUsers(serverState.users);
    }

    setLastUpdatedTime(getCurrentTimeArabic());
    setConnectionStatus('connected');
  }, []);

  // Server state sync helper: Queries authoritative GET /api/state
  const syncFromServer = useCallback(async (branchToSync?: string, silent: boolean = true) => {
    if (!silent) setIsSyncing(true);
    try {
      const slug = branchToSync || activeBranchRef.current;
      const serverState = await fetchServerState(slug);
      if (serverState) {
        applyServerState(serverState, { branch: slug });
        setConnectionStatus((prev) => (prev === 'connected' ? prev : 'connected'));
      } else {
        setConnectionStatus((prev) => (prev === 'connected' ? 'reconnecting' : 'offline'));
      }
    } catch (e) {
      console.warn('Sync from server database error:', e);
      setConnectionStatus('offline');
    } finally {
      if (!silent) setIsSyncing(false);
    }
  }, [applyServerState]);

  // Branch Switcher handler: Instantly fetches and applies target branch data without being blocked by older versions
  const handleBranchSwitch = useCallback(async (slug: string) => {
    const clean = setActiveBranchStorage(slug);
    setActiveBranch(clean);
    activeBranchRef.current = clean;

    // Update URL query parameter without a full reload so the page remains on the branch
    try {
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.set('branch', clean);
        window.history.replaceState({}, '', url.toString());
      }
    } catch (e) {}

    setIsSyncing(true);
    try {
      const branchState = await fetchServerState(clean);
      if (branchState) {
        applyServerState(branchState, { force: true, branch: clean });
        showToast(`تم التبديل إلى ${branchState.shopInfo?.name || clean} بنجاح ✅`);
      }
    } catch (e) {
      console.warn('Error fetching branch on switch:', e);
    } finally {
      setIsSyncing(false);
    }
  }, [applyServerState]);

  // Manual refresh logic (Reloads the page directly)
  const handleManualRefresh = useCallback(() => {
    try {
      window.location.reload();
    } catch {
      syncFromServer(activeBranchRef.current, false);
      showToast('تم تحديث الصفحة والأسعار بنجاح ✅');
    }
  }, [syncFromServer]);

  // Handle Toast helper
  const showToast = useCallback((message: any) => {
    const text = typeof message === 'string' ? message : 'تم حفظ وتحديث الأسعار وبثها فورياً لشاشة العرض';
    setToastMsg(text);
    setLastUpdatedTime(getCurrentTimeArabic());
    setTimeout(() => {
      setToastMsg(null);
    }, 3200);
  }, []);

  // Broadcast Real-time sync to all open tabs/windows
  const broadcastSyncUpdate = (
    newUsd: UsdRateData,
    newCurrencies: CurrencyItem[],
    newShop: ShopInfo,
    newLogs: PriceHistoryLog[],
    branchSlugOverride?: string
  ) => {
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        channel.postMessage({
          type: 'RATES_UPDATED',
          payload: {
            branch: branchSlugOverride || activeBranchRef.current || activeBranch || 'main',
            usd: newUsd,
            currencies: newCurrencies,
            shop: newShop,
            logs: newLogs,
            time: getCurrentTimeArabic(),
          },
        });
        channel.close();
      }
    } catch (err) {
      console.warn('Broadcast sync error:', err);
    }
  };

  // User Authentication Handlers
  const handleUserLogin = (user: AppUser) => {
    setCurrentUser(user);
    try {
      sessionStorage.setItem('current_user_v60', JSON.stringify(user));
      localStorage.setItem('current_user_v60', JSON.stringify(user));
    } catch (e) {}
    showToast(`مرحباً بك يا ${user.fullName || user.username}، تم تسجيل الدخول بنجاح`);
  };

  const handleUserLogout = () => {
    setCurrentUser(null);
    try {
      sessionStorage.removeItem('current_user_v60');
      localStorage.removeItem('current_user_v60');
    } catch (e) {}
    showToast('تم تسجيل الخروج بنجاح');
  };

  const handleUpdateUsers = useCallback((newUsers: AppUser[], skipServerSave: boolean = false) => {
    usersRef.current = newUsers;
    setUsers(newUsers);
    if (currentUser) {
      const updatedCurrent = newUsers.find((u) => u.id === currentUser.id);
      if (updatedCurrent) {
        setCurrentUser(updatedCurrent);
        try {
          sessionStorage.setItem('current_user_v60', JSON.stringify(updatedCurrent));
          localStorage.setItem('current_user_v60', JSON.stringify(updatedCurrent));
        } catch (e) {}
      }
    }
    if (!skipServerSave) {
      const currentBranch = activeBranchRef.current || activeBranch || 'main';
      saveServerState({
        usdData: usdDataRef.current,
        currencies: currenciesRef.current,
        shopInfo: shopInfoRef.current,
        historyLogs: historyLogsRef.current,
        users: newUsers,
      }, currentBranch).then((res) => {
        if (res.success && res.version) {
          branchVersionsRef.current[currentBranch] = Math.max(branchVersionsRef.current[currentBranch] || 0, res.version);
          if (res.lastUpdatedTimestamp) {
            branchLastSavedTsRef.current[currentBranch] = Math.max(branchLastSavedTsRef.current[currentBranch] || 0, res.lastUpdatedTimestamp);
          }
          branchAppliedSigRef.current[currentBranch] = `${res.version || 0}_${res.lastUpdatedTimestamp || 0}_${shopInfoRef.current?.adsConfig?.adsUpdatedAt || 0}`;
        }
      }).catch(() => {});
    }
  }, [currentUser, activeBranch]);

  // Central Save & Broadcast Handler: Strictly authoritative through Central Server with serialized FIFO saves
  const handleSaveSuccess = useCallback(async (
    customMsg?: any,
    dataOverride?: {
      usdData?: UsdRateData;
      currencies?: CurrencyItem[];
      shopInfo?: ShopInfo;
      historyLogs?: PriceHistoryLog[];
      users?: AppUser[];
    }
  ) => {
    if (saveCooldownTimerRef.current) {
      clearTimeout(saveCooldownTimerRef.current);
      saveCooldownTimerRef.current = null;
    }
    activeSaveCountRef.current += 1;
    isSavingRef.current = true;
    setIsSyncing(true);
    setConnectionStatus('syncing');

    const nextUsd = dataOverride?.usdData !== undefined ? dataOverride.usdData : usdDataRef.current;
    const nextCurrencies = dataOverride?.currencies !== undefined ? dataOverride.currencies : currenciesRef.current;
    const nextShop = dataOverride?.shopInfo !== undefined ? dataOverride.shopInfo : shopInfoRef.current;
    const nextLogs = dataOverride?.historyLogs !== undefined ? dataOverride.historyLogs : historyLogsRef.current;
    const nextUsers = dataOverride?.users !== undefined ? dataOverride.users : usersRef.current;

    // Immediately advance ref mirrors so consecutive saves never use stale data
    usdDataRef.current = nextUsd;
    currenciesRef.current = nextCurrencies;
    shopInfoRef.current = nextShop;
    historyLogsRef.current = nextLogs;
    usersRef.current = nextUsers;

    // Pre-commit optimistic React state once per save
    if (dataOverride?.usdData !== undefined) setUsdData(nextUsd);
    if (dataOverride?.currencies !== undefined) setCurrencies(nextCurrencies);
    if (dataOverride?.shopInfo !== undefined) setShopInfo(nextShop);
    if (dataOverride?.historyLogs !== undefined) setHistoryLogs(nextLogs);
    if (dataOverride?.users !== undefined) {
      setUsers(nextUsers);
      if (currentUser) {
        const updatedCurrent = nextUsers.find((u) => u.id === currentUser.id);
        if (updatedCurrent) {
          setCurrentUser(updatedCurrent);
          try {
            sessionStorage.setItem('current_user_v60', JSON.stringify(updatedCurrent));
            localStorage.setItem('current_user_v60', JSON.stringify(updatedCurrent));
          } catch (e) {}
        }
      }
    }

    const newBuy = Number(nextUsd.buy100);
    const newSell = Number(nextUsd.sell100);
    if (lastUsdRateRef.current !== null) {
      const oldBuy = lastUsdRateRef.current.buy100;
      const oldSell = lastUsdRateRef.current.sell100;
      const isUsdChanged =
        (oldBuy > 0 && newBuy > 0 && oldBuy !== newBuy) ||
        (oldSell > 0 && newSell > 0 && oldSell !== newSell);

      if (isUsdChanged && viewModeRef.current === 'display-main') {
        playUsdRateChangeAlert();
      }
    }
    if (newBuy > 0 || newSell > 0) {
      lastUsdRateRef.current = { buy100: newBuy, sell100: newSell };
    }

    const currentBranch = activeBranchRef.current || activeBranch || 'main';
    const saveTimestamp = Date.now();

    const executeServerSave = async () => {
      try {
        const result = await saveServerState({
          usdData: nextUsd,
          currencies: nextCurrencies,
          shopInfo: nextShop,
          historyLogs: nextLogs,
          users: nextUsers,
          lastUpdatedTimestamp: saveTimestamp,
        }, currentBranch);

        if (!result.success) {
          throw new Error(result.error || 'فشل الحفظ في السيرفر المركزي');
        }

        // Lock version, timestamp & applied signature immediately so SSE/polling cannot overwrite with stale state
        if (result.version) {
          branchVersionsRef.current[currentBranch] = Math.max(
            branchVersionsRef.current[currentBranch] || 0,
            result.version
          );
        }
        const confirmedTs = result.lastUpdatedTimestamp || saveTimestamp;
        branchLastSavedTsRef.current[currentBranch] = Math.max(
          branchLastSavedTsRef.current[currentBranch] || 0,
          confirmedTs
        );
        const adsTs = result.state?.shopInfo?.adsConfig?.adsUpdatedAt ?? nextShop?.adsConfig?.adsUpdatedAt ?? 0;
        branchAppliedSigRef.current[currentBranch] = `${result.version || 0}_${confirmedTs}_${adsTs}`;

        // Persist confirmed snapshot to localStorage asynchronously
        setTimeout(() => {
          saveLocalData('usd_data_v60', nextUsd);
          saveLocalData('currencies_data_v60', nextCurrencies);
          saveLocalData('shop_info_v60', nextShop);
          saveLocalData('history_logs_v60', nextLogs);
        }, 0);

        // Broadcast to local tabs/windows via BroadcastChannel for instant local reflection
        broadcastSyncUpdate(nextUsd, nextCurrencies, nextShop, nextLogs, currentBranch);

        setConnectionStatus('connected');
        const msgText = typeof customMsg === 'string' 
          ? customMsg 
          : `تم حفظ وتحديث السيرفر المركزي وشاشات العرض بنجاح (الإصدار: v${result.version || ''}) ✅`;
        showToast(msgText);
        return result;
      } catch (err: any) {
        setConnectionStatus('offline');
        const errMsg = err?.message || 'تعذر الاتصال بالسيرفر المركزي لحفظ التعديلات ❌';
        showToast(errMsg);
        throw err;
      } finally {
        activeSaveCountRef.current = Math.max(0, activeSaveCountRef.current - 1);
        if (activeSaveCountRef.current === 0) {
          setIsSyncing(false);
          saveCooldownTimerRef.current = setTimeout(() => {
            if (activeSaveCountRef.current === 0) {
              isSavingRef.current = false;
            }
            saveCooldownTimerRef.current = null;
          }, 800);
        }
      }
    };

    // Serialize server requests in FIFO order so rapid edits/saves never overwrite newer saves
    const queuedSave = saveQueueRef.current.then(
      () => executeServerSave(),
      () => executeServerSave()
    );
    saveQueueRef.current = queuedSave.catch(() => undefined);
    return await queuedSave;
  }, [activeBranch, currentUser, showToast]);

  // Auto-sync theme to localStorage
  useEffect(() => {
    saveLocalData('theme_mode_v60', themeMode);
  }, [themeMode]);

  // Real-time synchronization listeners (SSE Push + BroadcastChannel + Periodic Polling fallback)
  useEffect(() => {
    // Strictly do NOT fetch or subscribe to any server data on invalid/404 routes
    if (routeMode === 'not-found') {
      return;
    }

    // 1. Initial Authoritative Fetch on Startup
    syncFromServer(activeBranch);

    // 2. Connect to Server-Sent Events (SSE) for instant zero-latency push to TVs and mobile devices
    const unsubscribeSse = subscribeToServerUpdates(
      (incomingState) => {
        applyServerState(incomingState, { branch: activeBranch });
        setConnectionStatus('connected');
      },
      (status) => {
        setConnectionStatus(status);
        if (status === 'connected') {
          syncFromServer(activeBranch);
        }
      },
      activeBranch
    );

    // 3. Network Online / Offline Listeners
    const handleOnline = () => {
      setConnectionStatus('syncing');
      syncFromServer(activeBranch);
    };
    const handleOffline = () => {
      setConnectionStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // 4. Custom branch change event (e.g. from dropdown or other components)
    const handleBranchChangeEvent = (e: any) => {
      if (e.detail?.branch && e.detail.branch !== activeBranchRef.current) {
        handleBranchSwitch(e.detail.branch);
      }
    };
    window.addEventListener('ataa-branch-change', handleBranchChangeEvent);

    // 5. BroadcastChannel listener for instant cross-tab sync in same browser
    let channel: BroadcastChannel | null = null;
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        channel.onmessage = (event) => {
          if (event.data?.type === 'RATES_UPDATED' && event.data.payload) {
            if (isSavingRef.current || hasPendingAdminEditsRef.current) {
              return;
            }
            const { branch: payloadBranch, usd, currencies: newCurr, shop, logs, time } = event.data.payload;
            const currentActive = activeBranchRef.current || 'main';
            if (payloadBranch && payloadBranch !== currentActive) {
              return;
            }
            if (!payloadBranch && currentActive !== 'main') {
              return;
            }
            if (usd) {
              const newBuy = Number(usd.buy100);
              const newSell = Number(usd.sell100);
              if (lastUsdRateRef.current !== null) {
                const oldBuy = lastUsdRateRef.current.buy100;
                const oldSell = lastUsdRateRef.current.sell100;
                const isUsdChanged =
                  (oldBuy > 0 && newBuy > 0 && oldBuy !== newBuy) ||
                  (oldSell > 0 && newSell > 0 && oldSell !== newSell);

                if (isUsdChanged && viewModeRef.current === 'display-main') {
                  playUsdRateChangeAlert();
                }
              }
              if (newBuy > 0 || newSell > 0) {
                lastUsdRateRef.current = { buy100: newBuy, sell100: newSell };
              }
              usdDataRef.current = usd;
              setUsdData(usd);
            }
            if (newCurr) {
              currenciesRef.current = newCurr;
              setCurrencies(newCurr);
            }
            if (shop) {
              const merged = { ...initialShopInfo, ...shop };
              shopInfoRef.current = merged;
              setShopInfo(merged);
            }
            if (logs) {
              historyLogsRef.current = logs;
              setHistoryLogs(logs);
            }
            if (time) setLastUpdatedTime(time);
          }
        };
      }
    } catch (err) {
      console.warn('BroadcastChannel error:', err);
    }

    // 6. URL Navigation & PopState listener
    const handleUrlChange = () => {
      const nextRoute = resolveRouteMode();
      setRouteMode(nextRoute);
      if (nextRoute === 'display-main') {
        setViewMode('display-main');
      } else if (nextRoute === 'admin-panel') {
        setViewMode('admin-panel');
      }
      const branchFromUrl = getActiveBranch();
      if (nextRoute !== 'not-found' && branchFromUrl && branchFromUrl !== activeBranch) {
        handleBranchSwitch(branchFromUrl);
      }
    };

    // 7. Keyboard shortcut (F2 or Ctrl+Shift+A or Alt+A) for admin access
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'F2' ||
        (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') || 
        (e.altKey && e.key.toLowerCase() === 'a')
      ) {
        e.preventDefault();
        navigateToView(viewModeRef.current === 'admin-panel' ? 'display-main' : 'admin-panel');
      }
    };

    // Helper to check if user is actively typing in any input/textarea
    const isUserTyping = () => {
      if (typeof document === 'undefined') return false;
      const active = document.activeElement;
      if (!active) return false;
      const tag = active.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || (active as HTMLElement).isContentEditable;
    };

    // 8. Safety Polling fallback (every 10 seconds, skipped during ad playback; SSE handles 0ms instant pushes)
    const livePollingInterval = setInterval(() => {
      if (!isSavingRef.current && !isAdPlayingRef.current && !isUserTyping()) {
        syncFromServer(activeBranch, true);
      }
    }, 10000);

    // 9. Visibility and Focus listeners: Immediately sync when mobile screen wakes up or TV display refocuses
    const handleVisibilityChange = () => {
      if (!document.hidden && !isSavingRef.current && !isAdPlayingRef.current && !isUserTyping()) {
        syncFromServer(activeBranch, true);
      }
    };
    const handleWindowFocus = () => {
      if (!isSavingRef.current && !isAdPlayingRef.current && !isUserTyping()) {
        syncFromServer(activeBranch, true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      unsubscribeSse();
      clearInterval(livePollingInterval);
      channel?.close();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('ataa-branch-change', handleBranchChangeEvent);
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [routeMode, activeBranch, handleBranchSwitch, syncFromServer, applyServerState]);

  // History logger
  const addHistoryLog = (title: string, detail: string) => {
    const newLog: PriceHistoryLog = {
      id: Date.now().toString(),
      timestamp: getCurrentTimeArabic(),
      title,
      detail,
    };
    setHistoryLogs((prev) => [newLog, ...prev.slice(0, 49)]);
  };

  const handleResetDefaults = () => {
    if (window.confirm('هل أنت متأكد من استعادة جميع الأسعار والعملات إلى الوضع الافتراضي؟')) {
      handleSaveSuccess('تمت استعادة الإعدادات والأسعار الافتراضية', {
        usdData: initialUsdData,
        currencies: initialCurrencies,
        shopInfo: initialShopInfo,
        historyLogs: [
          {
            id: Date.now().toString(),
            timestamp: getCurrentTimeArabic(),
            title: 'استعادة الافتراضي',
            detail: 'تمت استعادة جميع الأسعار والإعدادات الافتراضية.'
          }
        ]
      });
    }
  };

  const toggleUsdUnitMode = () => {
    setUsdData((prev) => ({
      ...prev,
      unitMode: prev.unitMode === '100usd' ? '1usd' : '100usd',
    }));
  };

  const toggleFullScreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullScreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      setIsFullScreen(false);
    }
  }, []);

  // Switch view cleanly between /admin and /display?branch=...
  const navigateToView = useCallback((mode: AppViewMode) => {
    const targetMode: RouteMode = mode === 'admin-panel' ? 'admin-panel' : 'display-main';
    setRouteMode(targetMode);
    setViewMode(mode);
    try {
      const targetBranch = activeBranchRef.current || 'main';
      if (mode === 'admin-panel') {
        const branchQuery = targetBranch && targetBranch !== 'main' ? `?branch=${encodeURIComponent(targetBranch)}` : '';
        window.history.pushState({}, '', `/admin${branchQuery}`);
      } else {
        window.history.pushState({}, '', `/display?branch=${encodeURIComponent(targetBranch)}`);
      }
    } catch (e) {}
  }, []);

  const handleRequestAdminAccess = useCallback(() => {
    navigateToView('admin-panel');
  }, [navigateToView]);

  // Keep manifest link, document title, icons, theme-color, and iOS web-app title strictly isolated between /admin and /display
  useEffect(() => {
    if (typeof document === 'undefined' || routeMode === 'not-found') return;
    const isAdmin = viewMode === 'admin-panel';

    // Preserve explicit URL branch query parameter; avoid silently changing plain /admin into another branch
    let branchQuery = '';
    try {
      const urlBranch = new URLSearchParams(window.location.search).get('branch');
      const targetBranch = urlBranch || (activeBranch && activeBranch !== 'main' ? activeBranch : '');
      if (targetBranch && targetBranch !== 'main') {
        branchQuery = `&branch=${encodeURIComponent(targetBranch)}`;
      }
    } catch {
      if (activeBranch && activeBranch !== 'main') {
        branchQuery = `&branch=${encodeURIComponent(activeBranch)}`;
      }
    }

    const targetManifestHref = `/api/manifest.json?mode=${isAdmin ? 'admin' : 'display'}${branchQuery}`;
    const manifestLink = document.querySelector('link[rel="manifest"]');
    if (manifestLink && manifestLink.getAttribute('href') !== targetManifestHref) {
      manifestLink.setAttribute('href', targetManifestHref);
    }

    const shopName = shopInfo?.name || 'شركة عطاء الغري للصرافة';
    document.title = isAdmin ? `لوحة التحكم - ${shopName}` : `شاشة الأسعار - ${shopName}`;

    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) {
      appleTitle.setAttribute('content', isAdmin ? 'لوحة التحكم' : 'أسعار الصرف');
    }

    const appleTouchIcon = document.querySelector('link[rel="apple-touch-icon"]');
    if (appleTouchIcon) {
      appleTouchIcon.setAttribute(
        'href',
        isAdmin ? '/icons/admin-apple-touch-icon.png' : '/apple-touch-icon.png'
      );
    }

    const icon192 = document.querySelector('link[rel="icon"][sizes="192x192"]');
    if (icon192) {
      icon192.setAttribute(
        'href',
        isAdmin ? '/icons/admin-icon-192.png' : '/icons/icon-192.png'
      );
    }

    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) {
      themeColor.setAttribute('content', isAdmin ? '#0b1f3a' : '#008751');
    }

    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute(
        'content',
        isAdmin
          ? 'لوحة إدارة والتحكم بأسعار الصرف والعملات'
          : 'شاشة عرض أسعار الصرف والعملات المباشرة'
      );
    }
  }, [routeMode, viewMode, activeBranch, shopInfo?.name]);

  const handleTvThemeChange = useCallback((newTheme: 'sky' | 'black' | 'white') => {
    const nextShop = { ...shopInfoRef.current, theme: newTheme };
    shopInfoRef.current = nextShop;
    setShopInfo(nextShop);
    handleSaveSuccess(`تم تطبيق الثيم وحفظه بنجاح`, { shopInfo: nextShop });
  }, [handleSaveSuccess]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullScreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    // Prevent unexpected zooming or enlargement on mouse clicks / double clicks on display screen
    const handleGlobalDblClick = (e: MouseEvent) => {
      if (viewModeRef.current !== 'display-main') return;
      const target = e.target as HTMLElement;
      if (target?.tagName !== 'INPUT' && target?.tagName !== 'TEXTAREA') {
        e.preventDefault();
      }
    };
    const handleCtrlWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
      }
    };

    window.addEventListener('dblclick', handleGlobalDblClick, { passive: false });
    window.addEventListener('wheel', handleCtrlWheel, { passive: false });

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('dblclick', handleGlobalDblClick);
      window.removeEventListener('wheel', handleCtrlWheel);
    };
  }, []);

  const currentFontSizePx = shopInfo.fontSizePx || (
    shopInfo.fontSize === 'compact' ? 14 :
    shopInfo.fontSize === 'large' ? 18 :
    shopInfo.fontSize === 'extra-large' ? 22 : 16
  );

  const fontFamilyClass = `font-fam-${shopInfo.fontFamily || 'cairo'}`;
  const fontWeightClass = `font-w-${shopInfo.fontWeight || 'bold'}`;
  const fontSizeClass = `font-sz-${shopInfo.fontSize || 'normal'}`;

  if (routeMode === 'not-found') {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#040814] text-slate-400 select-none" dir="ltr">
        <div className="text-center space-y-2">
          <h1 className="text-5xl font-black text-slate-200 tracking-tight">404</h1>
          <p className="text-sm text-slate-500">Not Found</p>
        </div>
      </div>
    );
  }

  return (
    <div 
      id="root-app-container"
      className={`${
        viewMode === 'display-main' 
          ? 'w-full h-full max-h-full overflow-hidden' 
          : 'w-full h-full max-h-full overflow-hidden bg-[#f8fafc] text-slate-900'
      } flex flex-col justify-between transition-colors duration-200 select-none`}
      style={{ 
        zoom: (deviceInfo.isMobile || isMobileLayout || zoomLevel === 100) ? undefined : `${zoomLevel}%` 
      }}
    >
      {/* Save / Feedback Toast */}
      {toastMsg && (() => {
        const lowerToast = toastMsg.toLowerCase();
        const isError =
          toastMsg.includes('فشل') ||
          toastMsg.includes('تعذر') ||
          toastMsg.includes('خطأ') ||
          toastMsg.includes('انتهت مهلة') ||
          toastMsg.includes('404') ||
          toastMsg.includes('❌') ||
          lowerToast.includes('abort') ||
          lowerToast.includes('error') ||
          lowerToast.includes('failed');
        return (
          <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 ${
            isError ? 'bg-rose-600 border-rose-200 shadow-rose-900/40' : 'bg-[#008751] border-white shadow-emerald-900/30'
          } text-white px-6 py-3 rounded-2xl shadow-2xl font-bold text-xs sm:text-sm flex items-center gap-2 animate-bounce border-2`}>
            {isError ? (
              <AlertCircle className="w-5 h-5 text-rose-200 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
            )}
            <span>{toastMsg}</span>
          </div>
        );
      })()}

      {/* ADMIN CONTROL PANEL VIEW - DEDICATED FULL-SCREEN ENTERPRISE LAYOUT */}
      {viewMode === 'admin-panel' ? (
        <div className="w-full flex-1 flex flex-col font-fam-cairo h-full max-h-full overflow-hidden bg-[#f8fafc]">
          {!currentUser ? (
            <AdminLoginScreen
              users={users}
              onLoginSuccess={handleUserLogin}
              onUpdateUsers={handleUpdateUsers}
              onBackToDisplay={() => navigateToView('display-main')}
              shopInfo={shopInfo}
            />
          ) : isMobileLayout ? (
            <MobileAppView
              usdData={usdData}
              setUsdData={setUsdData}
              currencies={currencies}
              setCurrencies={setCurrencies}
              shopInfo={shopInfo}
              setShopInfo={setShopInfo}
              onSaveSuccess={handleSaveSuccess}
              onResetDefaults={handleResetDefaults}
              addHistoryLog={addHistoryLog}
              onBackToDisplay={() => navigateToView('display-main')}
              historyLogs={historyLogs}
              onOpenCalculator={() => setIsCalculatorOpen(true)}
              onOpenPoster={() => setIsPosterOpen(true)}
              currentUser={currentUser}
              onLogout={handleUserLogout}
              users={users}
              setUsers={(nextList) => handleUpdateUsers(nextList, true)}
              themeMode={themeMode}
              setThemeMode={setThemeMode}
              activeBranch={activeBranch}
              onSwitchBranch={handleBranchSwitch}
              onToggleDesktopMode={() => setAdminLayoutOverride('desktop')}
              onPreviewAd={(ad) => setPreviewAd(ad)}
              onDirtyStateChange={(dirty) => {
                hasPendingAdminEditsRef.current = dirty;
              }}
            />
          ) : (
            <ControlPanel
              usdData={usdData}
              setUsdData={setUsdData}
              currencies={currencies}
              setCurrencies={setCurrencies}
              shopInfo={shopInfo}
              setShopInfo={setShopInfo}
              onSaveSuccess={handleSaveSuccess}
              onResetDefaults={handleResetDefaults}
              addHistoryLog={addHistoryLog}
              onBackToDisplay={() => navigateToView('display-main')}
              historyLogs={historyLogs}
              onOpenCalculator={() => setIsCalculatorOpen(true)}
              onOpenPoster={() => setIsPosterOpen(true)}
              currentUser={currentUser}
              onLogout={handleUserLogout}
              users={users}
              setUsers={(nextList) => handleUpdateUsers(nextList, true)}
              themeMode={themeMode}
              setThemeMode={setThemeMode}
              activeBranch={activeBranch}
              onSwitchBranch={handleBranchSwitch}
              onPreviewAd={(ad) => setPreviewAd(ad)}
              onDirtyStateChange={(dirty) => {
                hasPendingAdminEditsRef.current = dirty;
              }}
            />
          )}
        </div>
      ) : (
        /* DISPLAY MODE VIEW - 100% HIDDEN WHEN AD IS PLAYING */
        <div className={`w-full h-full ${(isAdPlaying || Boolean(previewAd)) ? 'hidden' : 'block'}`}>
          <TvLiveDisplayBoard
            usdData={usdData}
            currencies={currencies}
            shopInfo={shopInfo}
            onRequestAdminAccess={handleRequestAdminAccess}
            isFullScreen={isFullScreen}
            toggleFullScreen={toggleFullScreen}
            refreshSecondsLeft={30}
            onManualRefresh={handleManualRefresh}
            activeBranch={activeBranch}
            onSwitchBranch={handleBranchSwitch}
            onThemeChange={handleTvThemeChange}
          />
        </div>
      )}

      {/* FULLSCREEN COMMERCIAL AD TAKEOVER (TV APK ONLY OR MANUAL ADMIN PREVIEW) */}
      {(isAdPlaying || previewAd) && (previewAd || activeCommercialAd) && (
        <FullscreenAdPlayer
          ad={previewAd || activeCommercialAd!}
          onAdCompleted={handleAdCompleted}
          allowManualDismiss={Boolean(previewAd)}
        />
      )}

      {/* Calculator Modal */}
      <CurrencyConverterModal
        isOpen={isCalculatorOpen}
        onClose={() => setIsCalculatorOpen(false)}
        usdData={usdData}
        currencies={currencies}
      />

      {/* Poster Export Modal */}
      <PosterExportModal
        isOpen={isPosterOpen}
        onClose={() => setIsPosterOpen(false)}
        shopInfo={shopInfo}
        usdData={usdData}
        currencies={currencies}
      />

      {/* External Links & Remote Control Modal */}
      <ExternalLinksModal
        isOpen={isExternalLinksOpen}
        onClose={() => setIsExternalLinksOpen(false)}
        shopInfo={shopInfo}
        onNavigateToAdmin={() => {
          setIsExternalLinksOpen(false);
          navigateToView('admin-panel');
        }}
      />

      {/* PWA Mobile Installation Guide & Prompt: Strictly on handheld mobile phones viewing mobile view (NEVER on TV Live Display Board) */}
      {viewMode === 'display-mobile' && isHandheldMobilePhone() && (
        <PwaMobileInstallGuide currentViewName="شاشة أسعار الموبايل" />
      )}

    </div>
  );
}
