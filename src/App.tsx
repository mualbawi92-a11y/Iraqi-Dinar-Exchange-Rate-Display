import React, { useState, useEffect, useCallback, useRef } from 'react';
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
import { PwaMobileInstallGuide } from './components/PwaMobileInstallGuide';
import { playUsdRateChangeAlert } from './utils/audioAlert';
import { useDeviceDetector } from './utils/deviceDetector';

import { CheckCircle2, AlertCircle, Radio } from 'lucide-react';

const SYNC_CHANNEL_NAME = 'iraq_currency_exchange_sync_channel';

// Helper to determine whether the current URL points to the Admin Control Panel
const checkIsAdminRoute = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const url = new URL(window.location.href);
    const path = url.pathname.toLowerCase();
    const search = url.searchParams;
    const hash = window.location.hash.toLowerCase();

    return (
      path.endsWith('/admin') ||
      path.includes('/admin/') ||
      search.get('view') === 'admin' ||
      search.get('mode') === 'admin' ||
      search.get('admin') === 'true' ||
      hash === '#admin' ||
      hash.includes('admin')
    );
  } catch (e) {
    return false;
  }
};

// Helper to determine whether the current URL points to the TV Display Screen
const checkIsDisplayRoute = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const url = new URL(window.location.href);
    const path = url.pathname.toLowerCase();
    const search = url.searchParams;
    const hash = window.location.hash.toLowerCase();

    return (
      path.endsWith('/display') ||
      path.includes('/display/') ||
      path.endsWith('/screen') ||
      path.includes('/screen/') ||
      path.endsWith('/tv') ||
      path.includes('/tv/') ||
      search.get('view') === 'display' ||
      search.get('mode') === 'display' ||
      search.get('display') === 'true' ||
      search.get('screen') === 'true' ||
      hash === '#display' ||
      hash === '#screen' ||
      hash.includes('display') ||
      hash.includes('screen')
    );
  } catch (e) {
    return false;
  }
};

export default function App() {
  // Authoritative State: Initialized in-memory, always populated from Central Server Database
  const [usdData, setUsdData] = useState<UsdRateData>(initialUsdData);
  const [currencies, setCurrencies] = useState<CurrencyItem[]>(initialCurrencies);
  const [shopInfo, setShopInfo] = useState<ShopInfo>(initialShopInfo);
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

  // 1. When opening via Screen Link (e.g. sent to clients or TV with ?display=true or #display) -> Open Price Screen (display-main)
  // 2. When opening the program software normally -> Open Control Panel (admin-panel)
  const [viewMode, setViewMode] = useState<AppViewMode>(() =>
    checkIsDisplayRoute() ? 'display-main' : 'admin-panel'
  );
  const [activeBranch, setActiveBranch] = useState<string>(() => getActiveBranch());
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState<boolean>(false);
  const [isPosterOpen, setIsPosterOpen] = useState<boolean>(false);
  const [isExternalLinksOpen, setIsExternalLinksOpen] = useState<boolean>(false);
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [lastUpdatedTime, setLastUpdatedTime] = useState<string>(() => getCurrentTimeArabic());
  const [refreshCountdown, setRefreshCountdown] = useState<number>(30);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'syncing' | 'offline' | 'reconnecting'>('syncing');
  const isServerConnected = connectionStatus === 'connected' || connectionStatus === 'syncing';
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const deviceInfo = useDeviceDetector();
  const isMobileLayout = deviceInfo.isMobile;

  const activeBranchRef = useRef<string>(activeBranch);
  const branchVersionsRef = useRef<Record<string, number>>({});
  const isSavingRef = useRef<boolean>(false);
  const lastUsdRateRef = useRef<{ buy100: number; sell100: number } | null>(null);
  const viewModeRef = useRef<AppViewMode>(viewMode);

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

  // Clear any legacy local storage data to prevent old device caches from lingering
  useEffect(() => {
    try {
      localStorage.removeItem('usd_rate_data_v60');
      localStorage.removeItem('foreign_currencies_v60');
      localStorage.removeItem('shop_info_data_v60');
      localStorage.removeItem('history_logs_v60');
      localStorage.removeItem('app_users_v60');
      localStorage.removeItem('rates_last_updated_timestamp');
      localStorage.removeItem('custom_backend_url');
      localStorage.removeItem('custom_api_url');
      localStorage.removeItem('server_url');
    } catch (e) {}
  }, []);

  // Central State Applier: The central server is the absolute single source of truth
  const applyServerState = useCallback((serverState: AppServerState, options?: { force?: boolean; branch?: string }) => {
    if (!serverState) return;

    // Do not apply incoming state while a local save is actively in progress
    if (isSavingRef.current && !options?.force) {
      return;
    }

    const branchKey = options?.branch || activeBranchRef.current || 'main';

    // Ignore older version responses ONLY within the same branch, unless force is true (e.g. switching branches)
    if (!options?.force && typeof serverState.version === 'number') {
      const lastKnownVersion = branchVersionsRef.current[branchKey] || 0;
      if (lastKnownVersion > 0 && serverState.version < lastKnownVersion) {
        return;
      }
    }

    if (serverState.version) {
      branchVersionsRef.current[branchKey] = serverState.version;
    }

    const isUserTypingNow = !options?.force && typeof document !== 'undefined' && document.activeElement && 
      (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA' || (document.activeElement as HTMLElement).isContentEditable);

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

      if (!isUserTypingNow) {
        setUsdData(serverState.usdData);
      }
    }

    if (serverState.currencies !== undefined && Array.isArray(serverState.currencies)) {
      if (!isUserTypingNow) {
        setCurrencies(serverState.currencies);
      }
    }

    if (serverState.shopInfo && typeof serverState.shopInfo === 'object') {
      setShopInfo({
        ...initialShopInfo,
        ...serverState.shopInfo,
        showTicker: serverState.shopInfo.showTicker !== undefined ? serverState.shopInfo.showTicker : true
      });
    }

    if (serverState.historyLogs && Array.isArray(serverState.historyLogs)) {
      setHistoryLogs(serverState.historyLogs);
    }

    if (serverState.users && Array.isArray(serverState.users)) {
      setUsers(serverState.users);
    }

    setLastUpdatedTime(getCurrentTimeArabic());
    setConnectionStatus('connected');
  }, []);

  // Server state sync helper: Queries authoritative GET /api/state
  const syncFromServer = useCallback(async (branchToSync?: string) => {
    setIsSyncing(true);
    try {
      const slug = branchToSync || activeBranchRef.current;
      const serverState = await fetchServerState(slug);
      if (serverState) {
        applyServerState(serverState, { branch: slug });
        setConnectionStatus('connected');
      } else {
        setConnectionStatus((prev) => (prev === 'connected' ? 'reconnecting' : 'offline'));
      }
    } catch (e) {
      console.warn('Sync from server database error:', e);
      setConnectionStatus('offline');
    } finally {
      setIsSyncing(false);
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
  const handleManualRefresh = () => {
    try {
      window.location.reload();
    } catch {
      syncFromServer(activeBranch);
      setRefreshCountdown(30);
      showToast('تم تحديث الصفحة والأسعار بنجاح ✅');
    }
  };

  // Handle Toast helper
  const showToast = (message: any) => {
    const text = typeof message === 'string' ? message : 'تم حفظ وتحديث الأسعار وبثها فورياً لشاشة العرض';
    setToastMsg(text);
    setLastUpdatedTime(getCurrentTimeArabic());
    setTimeout(() => {
      setToastMsg(null);
    }, 3200);
  };

  // Broadcast Real-time sync to all open tabs/windows
  const broadcastSyncUpdate = (
    newUsd: UsdRateData,
    newCurrencies: CurrencyItem[],
    newShop: ShopInfo,
    newLogs: PriceHistoryLog[]
  ) => {
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        channel.postMessage({
          type: 'RATES_UPDATED',
          payload: {
            branch: activeBranch,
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

  const handleUpdateUsers = (newUsers: AppUser[]) => {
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
    saveServerState({
      usdData,
      currencies,
      shopInfo,
      historyLogs,
      users: newUsers,
    });
  };

  // Central Save & Broadcast Handler: Strictly authoritative through Central Server
  const handleSaveSuccess = async (
    customMsg?: any,
    dataOverride?: {
      usdData?: UsdRateData;
      currencies?: CurrencyItem[];
      shopInfo?: ShopInfo;
      historyLogs?: PriceHistoryLog[];
      users?: AppUser[];
    }
  ) => {
    isSavingRef.current = true;
    setIsSyncing(true);
    setConnectionStatus('syncing');

    const nextUsd = dataOverride?.usdData || usdData;
    const nextCurrencies = dataOverride?.currencies !== undefined ? dataOverride.currencies : currencies;
    const nextShop = dataOverride?.shopInfo || shopInfo;
    const nextLogs = dataOverride?.historyLogs || historyLogs;
    const nextUsers = dataOverride?.users !== undefined ? dataOverride.users : users;

    // Pre-commit locally to ensure cashier/admin edits are never lost
    setUsdData(nextUsd);
    setCurrencies(nextCurrencies);
    setShopInfo(nextShop);
    setHistoryLogs(nextLogs);
    saveLocalData('usd_data_v60', nextUsd);
    saveLocalData('currencies_data_v60', nextCurrencies);
    saveLocalData('shop_info_v60', nextShop);
    saveLocalData('history_logs_v60', nextLogs);

    try {
      // 1. Authoritative Save to Central Server Database (POST /api/state)
      const currentBranch = activeBranchRef.current || activeBranch || 'main';
      const result = await saveServerState({
        usdData: nextUsd,
        currencies: nextCurrencies,
        shopInfo: nextShop,
        historyLogs: nextLogs,
        users: nextUsers,
      }, currentBranch);

      if (!result.success) {
        throw new Error(result.error || 'فشل الحفظ في السيرفر المركزي');
      }

      // 2. Server confirmed save successfully!
      if (result.version) {
        branchVersionsRef.current[currentBranch] = result.version;
      }

      // 3. Update React Local States with confirmed data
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

      setUsdData(nextUsd);
      setCurrencies(nextCurrencies);
      setShopInfo(nextShop);
      setHistoryLogs(nextLogs);
      if (dataOverride?.users) {
        setUsers(dataOverride.users);
        if (currentUser) {
          const updatedCurrent = dataOverride.users.find((u) => u.id === currentUser.id);
          if (updatedCurrent) {
            setCurrentUser(updatedCurrent);
            try {
              sessionStorage.setItem('current_user_v60', JSON.stringify(updatedCurrent));
              localStorage.setItem('current_user_v60', JSON.stringify(updatedCurrent));
            } catch (e) {}
          }
        }
      }

      // 4. Broadcast to local tabs/windows via BroadcastChannel for instant local reflection
      broadcastSyncUpdate(nextUsd, nextCurrencies, nextShop, nextLogs);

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
      setIsSyncing(false);
      setTimeout(() => {
        isSavingRef.current = false;
      }, 400);
    }
  };

  // Auto-sync theme to localStorage
  useEffect(() => {
    saveLocalData('theme_mode_v60', themeMode);
  }, [themeMode]);

  // Real-time synchronization listeners (SSE Push + BroadcastChannel + Periodic Polling fallback)
  useEffect(() => {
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
              setUsdData(usd);
            }
            if (newCurr) setCurrencies(newCurr);
            if (shop) setShopInfo({ ...initialShopInfo, ...shop });
            if (logs) setHistoryLogs(logs);
            if (time) setLastUpdatedTime(time);
          }
        };
      }
    } catch (err) {
      console.warn('BroadcastChannel error:', err);
    }

    // 6. URL Navigation & PopState listener
    const handleUrlChange = () => {
      const isDisplay = checkIsDisplayRoute();
      setViewMode(isDisplay ? 'display-main' : 'admin-panel');
      const branchFromUrl = getActiveBranch();
      if (branchFromUrl && branchFromUrl !== activeBranch) {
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
        navigateToView(viewMode === 'admin-panel' ? 'display-main' : 'admin-panel');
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

    // 8. Safety Polling fallback (every 3.5 seconds) ensuring state consistency across all network conditions
    const livePollingInterval = setInterval(() => {
      if (!isSavingRef.current && !isUserTyping()) {
        syncFromServer(activeBranch);
      }
    }, 3500);

    // 9. Auto-Refresh countdown timer (visual 30s cycle for display screens)
    const autoRefreshInterval = setInterval(() => {
      setRefreshCountdown((prev) => {
        if (prev <= 1) {
          if (!isSavingRef.current && !isUserTyping()) {
            syncFromServer(activeBranch);
          }
          return 30;
        }
        return prev - 1;
      });
    }, 1000);

    // 10. Visibility and Focus listeners: Immediately sync when mobile screen wakes up or TV display refocuses
    const handleVisibilityChange = () => {
      if (!document.hidden && !isSavingRef.current && !isUserTyping()) {
        syncFromServer(activeBranch);
      }
    };
    const handleWindowFocus = () => {
      if (!isSavingRef.current && !isUserTyping()) {
        syncFromServer(activeBranch);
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
      clearInterval(autoRefreshInterval);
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
  }, [activeBranch, handleBranchSwitch, syncFromServer, applyServerState]);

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

  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullScreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      setIsFullScreen(false);
    }
  };

  // Switch view with clean URL synchronization
  const navigateToView = (mode: AppViewMode) => {
    setViewMode(mode);
    try {
      const targetBranch = activeBranchRef.current || activeBranch || 'main';
      const url = new URL(window.location.href);
      url.searchParams.set('branch', targetBranch);
      if (mode === 'admin-panel') {
        url.searchParams.set('admin', 'true');
        url.searchParams.delete('display');
        url.searchParams.delete('screen');
        window.history.pushState({}, '', `${url.pathname}?admin=true&branch=${encodeURIComponent(targetBranch)}#admin`);
      } else {
        url.searchParams.delete('admin');
        url.searchParams.delete('mode');
        url.searchParams.delete('view');
        url.searchParams.delete('display');
        url.searchParams.delete('screen');
        if (window.location.hash.includes('admin')) {
          window.location.hash = '';
        }
        window.history.pushState({}, '', `${url.pathname}?branch=${encodeURIComponent(targetBranch)}`);
      }
    } catch (e) {}
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullScreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    // Prevent unexpected zooming or enlargement on mouse clicks / double clicks on display screen
    const handleGlobalDblClick = (e: MouseEvent) => {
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

  return (
    <div 
      className={`${
        viewMode === 'display-main' 
          ? 'h-[100dvh] max-h-[100dvh] overflow-hidden' 
          : 'h-screen max-h-screen overflow-hidden bg-[#f8fafc] text-slate-900'
      } flex flex-col justify-between transition-colors duration-200 select-none`}
      style={{ 
        zoom: (deviceInfo.isMobile || isMobileLayout) ? '100%' : `${zoomLevel}%` 
      }}
    >
      {/* Save / Feedback Toast */}
      {toastMsg && (() => {
        const isError = toastMsg.includes('فشل') || toastMsg.includes('تعذر') || toastMsg.includes('خطأ') || toastMsg.includes('404');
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
              setUsers={handleUpdateUsers}
              themeMode={themeMode}
              setThemeMode={setThemeMode}
              activeBranch={activeBranch}
              onSwitchBranch={handleBranchSwitch}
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
              setUsers={handleUpdateUsers}
              themeMode={themeMode}
              setThemeMode={setThemeMode}
              activeBranch={activeBranch}
              onSwitchBranch={handleBranchSwitch}
            />
          )}
        </div>
      ) : (
        /* DISPLAY MODE VIEW - NEW DESIGN MATCHING EXACT USER REFERENCE IMAGE */
        <TvLiveDisplayBoard
          usdData={usdData}
          currencies={currencies}
          shopInfo={shopInfo}
          onRequestAdminAccess={() => navigateToView('admin-panel')}
          isFullScreen={isFullScreen}
          toggleFullScreen={toggleFullScreen}
          refreshSecondsLeft={refreshCountdown}
          onManualRefresh={handleManualRefresh}
          activeBranch={activeBranch}
          onSwitchBranch={handleBranchSwitch}
          onThemeChange={(newTheme) => {
            const nextShop = { ...shopInfo, theme: newTheme };
            setShopInfo(nextShop);
            handleSaveSuccess(`تم تطبيق الثيم وحفظه بنجاح`, { shopInfo: nextShop });
          }}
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

      {/* PWA Mobile Installation Guide & Prompt */}
      <PwaMobileInstallGuide 
        currentViewName={viewMode === 'admin-panel' ? 'لوحة التحكم' : 'شاشة الأسعار'} 
      />

    </div>
  );
}
