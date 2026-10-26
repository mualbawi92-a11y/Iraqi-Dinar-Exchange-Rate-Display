import React, { useState, useEffect, useMemo } from 'react';
import { 
  UsdRateData, 
  CurrencyItem, 
  ShopInfo, 
  ThemeMode, 
  PriceHistoryLog, 
  AppUser,
  AppUserPermissions 
} from '../types';
import { 
  DollarSign, 
  Building2, 
  Building, 
  Palette, 
  Users, 
  User, 
  UserCheck, 
  FileText, 
  History, 
  RefreshCw, 
  Link2, 
  Link as LinkIcon, 
  QrCode, 
  Search, 
  Plus, 
  Edit3, 
  Edit, 
  Check, 
  CheckCircle2, 
  AlertCircle, 
  Trash2, 
  Sun, 
  Moon, 
  Share2, 
  Download, 
  ExternalLink, 
  Menu, 
  X, 
  Settings, 
  Home, 
  Coins, 
  MoreHorizontal, 
  Sparkles, 
  Calculator, 
  Monitor, 
  ChevronLeft, 
  ChevronRight, 
  UploadCloud, 
  Copy, 
  Phone, 
  MapPin, 
  Clock, 
  Image as ImageIcon,
  LogOut,
  FolderArchive,
  Info,
  CheckCircle,
  Lock,
  Shield,
  Tv,
  KeyRound,
  ArrowUpDown
} from 'lucide-react';
import { FlagIcon } from './Flags';
import { formatNumber, formatPreciseNumber, getCurrentTimeArabic, toEnglishDigits } from '../utils/formatters';
import { applySettingsToAllBranches } from '../utils/api';
import { AddCurrencyModal } from './AddCurrencyModal';
import { QuickEditModal } from './QuickEditModal';
import QRCode from 'qrcode';

export type MobileScreenId = 
  | 'menu'          // Screen 1: لوحة التحكم (القائمة الرئيسية)
  | 'currencies'    // Screen 2: أسعار العملات الأجنبية
  | 'usd'           // Screen 3: سعر صرف الدولار
  | 'shop'          // Screen 4: بيانات الشركة والفرع
  | 'typography'    // Screen 5: تخصيص الخط والمظهر
  | 'users'         // Screen 6: المستخدمين والصلاحيات
  | 'companies'     // Screen 7: إدارة الشركات والفروع
  | 'logs'          // Screen 8: سجل التعديلات
  | 'update'        // Screen 9: تحديث البرنامج
  | 'links'         // Screen 10: الروابط و QR
  | 'display';      // Screen 11: شاشة العرض المباشرة بالموبايل (مرتبة وأنيقة)

interface MobileAppViewProps {
  usdData: UsdRateData;
  setUsdData: React.Dispatch<React.SetStateAction<UsdRateData>>;
  currencies: CurrencyItem[];
  setCurrencies: React.Dispatch<React.SetStateAction<CurrencyItem[]>>;
  shopInfo: ShopInfo;
  setShopInfo: React.Dispatch<React.SetStateAction<ShopInfo>>;
  onSaveSuccess: (msg?: any, dataOverride?: any) => Promise<any>;
  onResetDefaults?: () => void;
  addHistoryLog: (title: string, detail: string) => void;
  onBackToDisplay: () => void;
  historyLogs: PriceHistoryLog[];
  onOpenCalculator: () => void;
  onOpenPoster: () => void;
  currentUser: AppUser | null;
  onLogout: () => void;
  users: AppUser[];
  setUsers: (users: AppUser[]) => void;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  activeBranch: string;
  onSwitchBranch: (slug: string) => void;
  onToggleDesktopMode?: () => void;
}

export const MobileAppView: React.FC<MobileAppViewProps> = ({
  usdData,
  setUsdData,
  currencies,
  setCurrencies,
  shopInfo,
  setShopInfo,
  onSaveSuccess,
  onResetDefaults,
  addHistoryLog,
  onBackToDisplay,
  historyLogs,
  onOpenCalculator,
  onOpenPoster,
  currentUser,
  onLogout,
  users,
  setUsers,
  themeMode,
  setThemeMode,
  activeBranch,
  onSwitchBranch,
  onToggleDesktopMode,
}) => {
  // Navigation State - الرئيسية هي لوحة التحكم بشكل افتراضي
  const [currentScreen, setCurrentScreen] = useState<MobileScreenId>('menu');
  const [activeBottomTab, setActiveBottomTab] = useState<'home' | 'usd' | 'currencies' | 'display' | 'more'>('home');
  const [isMoreDrawerOpen, setIsMoreDrawerOpen] = useState(false);

  // Search & Filter States
  const [currencySearch, setCurrencySearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userBranchFilter, setUserBranchFilter] = useState('all');
  const [logFilterDays, setLogFilterDays] = useState('7');
  const [logFilterAction, setLogFilterAction] = useState('all');

  // Modals inside mobile view
  const [isAddCurrencyModalOpen, setIsAddCurrencyModalOpen] = useState(false);
  const [editingCurrency, setEditingCurrency] = useState<CurrencyItem | null>(null);
  const [mobileBuyStr, setMobileBuyStr] = useState<string>('');
  const [mobileSellStr, setMobileSellStr] = useState<string>('');

  const openEditCurrencyModal = (c: CurrencyItem) => {
    setEditingCurrency(c);
    setMobileBuyStr(c.buyPrice !== undefined ? formatPreciseNumber(c.buyPrice) : '');
    setMobileSellStr(c.sellPrice !== undefined ? formatPreciseNumber(c.sellPrice) : '');
  };

  // Local Form States
  // USD Form State - string based to prevent resetting/jumping while typing
  const [usdBuyStr, setUsdBuyStr] = useState<string>(() => usdData.buy100 ? String(usdData.buy100) : '');
  const [usdSellStr, setUsdSellStr] = useState<string>(() => usdData.sell100 ? String(usdData.sell100) : '');
  const [usdNotes, setUsdNotes] = useState<string>(usdData.notes || '');
  const isEditingUsdRef = React.useRef(false);

  // Direct Inline Currency Editing Drafts
  const [currencyDrafts, setCurrencyDrafts] = useState<Record<string, string>>({});
  const [hasUnsavedCurrencyChanges, setHasUnsavedCurrencyChanges] = useState<boolean>(false);

  // Shop Form State
  const [shopName, setShopName] = useState<string>(shopInfo.name || '');
  const [shopSubTitle, setShopSubTitle] = useState<string>(shopInfo.subTitle || '');
  const [shopLocation, setShopLocation] = useState<string>(shopInfo.location || '');
  const [shopPhone, setShopPhone] = useState<string>(shopInfo.phone || '');
  const [shopTicker, setShopTicker] = useState<string>(shopInfo.tickerText || '');

  // Typography Form State
  const [appLanguage, setAppLanguage] = useState<string>('ar');
  const [fontFamily, setFontFamily] = useState<string>(shopInfo.fontFamily || 'cairo');
  const [fontSize, setFontSize] = useState<string>(shopInfo.fontSize || 'normal');
  const [selectedTheme, setSelectedTheme] = useState<string>(shopInfo.theme || 'white');
  const [primaryColor, setPrimaryColor] = useState<string>('emerald');
  const [tableRowHeightPx, setTableRowHeightPx] = useState<number>(() => shopInfo.tableRowHeightPx || 42);
  const [isApplyingToAll, setIsApplyingToAll] = useState<boolean>(false);

  // Branches list
  const [branchesList, setBranchesList] = useState<any[]>([]);
  const [isAddBranchModalOpen, setIsAddBranchModalOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');

  // Add User Form State & Permissions
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<'admin' | 'custom'>('custom');
  const [newUserPermissions, setNewUserPermissions] = useState<AppUserPermissions>({
    canEditUsd: true,
    canEditCurrencies: false,
    canEditShopInfo: false,
    canEditTypography: false,
    canManageUsers: false,
    canViewLogs: true
  });

  // User Operations Modal State (إجراء العمليات وتعديل الصلاحيات)
  const [operatingUser, setOperatingUser] = useState<AppUser | null>(null);
  const [opFullName, setOpFullName] = useState('');
  const [opUsername, setOpUsername] = useState('');
  const [opPassword, setOpPassword] = useState('');
  const [opRole, setOpRole] = useState<'admin' | 'custom'>('custom');
  const [opPermissions, setOpPermissions] = useState<AppUserPermissions>({
    canEditUsd: true,
    canEditCurrencies: false,
    canEditShopInfo: false,
    canEditTypography: false,
    canManageUsers: false,
    canViewLogs: true
  });

  // Live Clock & Date for Mobile Display Board
  const [liveClockStr, setLiveClockStr] = useState<string>('');
  const [liveDateStr, setLiveDateStr] = useState<string>('');

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const t = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
      const d = now.toLocaleDateString('ar-IQ-u-nu-latn', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
      setLiveClockStr(toEnglishDigits(t));
      setLiveDateStr(toEnglishDigits(d));
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  // Permission Check Helper
  const canPerform = (permissionKey: keyof AppUserPermissions): boolean => {
    if (!currentUser) return true;
    if (currentUser.role === 'admin') return true;
    return !!(currentUser.permissions && currentUser.permissions[permissionKey]);
  };

  // QR Code State for Screen 10
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Synchronize local states with incoming props (only when user is not actively typing)
  useEffect(() => {
    if (!isEditingUsdRef.current) {
      setUsdBuyStr(usdData.buy100 ? String(usdData.buy100) : '');
      setUsdSellStr(usdData.sell100 ? String(usdData.sell100) : '');
      setUsdNotes(usdData.notes || '');
    }
  }, [usdData]);

  useEffect(() => {
    setShopName(shopInfo.name || '');
    setShopSubTitle(shopInfo.subTitle || '');
    setShopLocation(shopInfo.location || '');
    setShopPhone(shopInfo.phone || '');
    setShopTicker(shopInfo.tickerText || '');
    setFontFamily(shopInfo.fontFamily || 'cairo');
    setFontSize(shopInfo.fontSize || 'normal');
    setSelectedTheme(shopInfo.theme || 'white');
    if (shopInfo.tableRowHeightPx) {
      setTableRowHeightPx(shopInfo.tableRowHeightPx);
    }
  }, [shopInfo]);

  // Load branches
  useEffect(() => {
    const fetchBranches = async () => {
      try {
        const res = await fetch('/api/branches?t=' + Date.now());
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.branches)) {
            setBranchesList(data.branches);
          }
        }
      } catch {}
    };
    fetchBranches();
  }, [activeBranch]);

  // Generate QR Code for Screen 10
  const activeDisplayUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://ataarates.net';
    const origin = window.location.origin;
    const branchParam = activeBranch ? `&branch=${encodeURIComponent(activeBranch)}` : '';
    return `${origin}/?display=true${branchParam}#display`;
  }, [activeBranch]);

  useEffect(() => {
    if (currentScreen === 'links' || currentScreen === 'menu') {
      QRCode.toDataURL(activeDisplayUrl, {
        width: 320,
        margin: 2,
        color: {
          dark: '#004d2e',
          light: '#ffffff'
        }
      }).then(setQrCodeDataUrl).catch(() => {});
    }
  }, [currentScreen, activeDisplayUrl]);

  // Handle Tab Switch - الصفحة الرئيسية هي لوحة التحكم
  const handleTabChange = (tab: 'home' | 'usd' | 'currencies' | 'display' | 'more') => {
    setActiveBottomTab(tab);
    if (tab === 'home') {
      setCurrentScreen('menu'); // لوحة التحكم
    } else if (tab === 'usd') {
      setCurrentScreen('usd');  // سعر صرف الدولار
    } else if (tab === 'currencies') {
      setCurrentScreen('currencies'); // العملات
    } else if (tab === 'display') {
      setCurrentScreen('display'); // شاشة العرض المرتبة للموبايل
    } else if (tab === 'more') {
      setIsMoreDrawerOpen(true);
    }
  };

  // Screen Title Map
  const SCREEN_TITLES: Record<MobileScreenId, string> = {
    menu: 'لوحة التحكم',
    currencies: 'أسعار العملات الأجنبية',
    usd: 'سعر صرف الدولار',
    shop: 'بيانات الشركة والفرع',
    typography: 'تخصيص الخط والمظهر',
    users: 'المستخدمين والصلاحيات',
    companies: 'إدارة الشركات',
    logs: 'سجل التعديلات',
    update: 'تحديث البرنامج',
    links: 'الروابط و QR',
    display: 'شاشة العرض المباشرة'
  };

  // Filtered Currencies for Screen 2
  const filteredCurrencies = useMemo(() => {
    if (!currencySearch.trim()) return currencies;
    const q = currencySearch.toLowerCase().trim();
    return currencies.filter(c => 
      c.nameAr.toLowerCase().includes(q) || 
      c.code.toLowerCase().includes(q) ||
      (c.nameEn && c.nameEn.toLowerCase().includes(q))
    );
  }, [currencies, currencySearch]);

  // Filtered Users for Screen 6
  const filteredUsers = useMemo(() => {
    let list = users;
    if (userSearch.trim()) {
      const q = userSearch.toLowerCase().trim();
      list = list.filter(u => 
        u.username.toLowerCase().includes(q) || 
        (u.fullName && u.fullName.toLowerCase().includes(q))
      );
    }
    return list;
  }, [users, userSearch]);

  // Filtered Logs for Screen 8
  const filteredLogs = useMemo(() => {
    let list = historyLogs;
    if (logFilterAction !== 'all') {
      list = list.filter(l => l.title.includes(logFilterAction));
    }
    return list;
  }, [historyLogs, logFilterAction]);

  // Handle Save USD
  const handleSaveUsd = async () => {
    isEditingUsdRef.current = false;
    const bNum = parseFloat(toEnglishDigits(usdBuyStr)) || 0;
    const sNum = parseFloat(toEnglishDigits(usdSellStr)) || 0;
    const updatedUsd = {
      ...usdData,
      buy100: bNum,
      sell100: sNum,
      notes: usdNotes,
      lastUpdated: getCurrentTimeArabic()
    };
    setUsdData(updatedUsd);
    addHistoryLog('تعديل سعر عملة', `تم تعديل سعر صرف الدولار: شراء ${bNum} د.ع - بيع ${sNum} د.ع`);
    await onSaveSuccess('تم حفظ سعر صرف الدولار بنجاح ✅', { usdData: updatedUsd });
    setCurrentScreen('menu');
  };

  // Direct Inline Currency Editing Handlers
  const handleCurrencyInputChange = (id: string, field: 'buyPrice' | 'sellPrice', value: string) => {
    setCurrencyDrafts(prev => ({ ...prev, [`${id}_${field}`]: value }));
    setHasUnsavedCurrencyChanges(true);
  };

  const handleSaveAllCurrenciesDrafts = async () => {
    const updated = currencies.map(c => {
      const buyDraft = currencyDrafts[`${c.id}_buy`];
      const sellDraft = currencyDrafts[`${c.id}_sell`];
      const newBuy = buyDraft !== undefined ? (parseFloat(toEnglishDigits(buyDraft)) || 0) : c.buyPrice;
      const newSell = sellDraft !== undefined ? (parseFloat(toEnglishDigits(sellDraft)) || 0) : c.sellPrice;
      return {
        ...c,
        buyPrice: newBuy,
        sellPrice: newSell,
        lastUpdated: getCurrentTimeArabic()
      };
    });
    setCurrencies(updated);
    setCurrencyDrafts({});
    setHasUnsavedCurrencyChanges(false);
    addHistoryLog('تعديل أسعار العملات', 'تم تحديث أسعار العملات الأجنبية مباشرة من شاشة الموبايل');
    await onSaveSuccess('تم حفظ وتحديث أسعار العملات بنجاح ✅', { currencies: updated });
  };

  // Handle Save Shop Info
  const handleSaveShop = async () => {
    const updatedShop = {
      ...shopInfo,
      name: shopName.trim() || shopInfo.name,
      subTitle: shopSubTitle.trim() || shopInfo.subTitle,
      location: shopLocation.trim(),
      phone: shopPhone.trim(),
      tickerText: shopTicker.trim() || shopInfo.tickerText
    };
    setShopInfo(updatedShop);
    addHistoryLog('تعديل بيانات الشركة', `تم تحديث بيانات الشركة والفرع (${updatedShop.name})`);
    await onSaveSuccess('تم حفظ بيانات الشركة والفرع بنجاح ✅', { shopInfo: updatedShop });
    setCurrentScreen('menu');
  };

  // Handle Save Typography & Appearance
  const handleSaveTypography = async () => {
    const updatedShop: ShopInfo = {
      ...shopInfo,
      fontFamily: fontFamily as any,
      fontSize: fontSize as any,
      theme: selectedTheme as any,
      tableRowHeightPx: tableRowHeightPx || 42
    };
    setShopInfo(updatedShop);
    addHistoryLog('تعديل المظهر', `تم تحديث نمط العرض والثيم (${selectedTheme})، الخط (${fontFamily})، وتباعد الأسطر (${tableRowHeightPx}px)`);
    await onSaveSuccess('تم حفظ إعدادات الخط والمظهر بنجاح ✅', { shopInfo: updatedShop });
    setCurrentScreen('menu');
  };

  // Handle Apply Typography & Appearance to All Companies
  const handleApplyTypographyToAllCompanies = async () => {
    if (isApplyingToAll) return;
    setIsApplyingToAll(true);
    const updatedShop: ShopInfo = {
      ...shopInfo,
      fontFamily: fontFamily as any,
      fontSize: fontSize as any,
      theme: selectedTheme as any,
      tableRowHeightPx: tableRowHeightPx || 42
    };
    setShopInfo(updatedShop);
    try {
      await onSaveSuccess('جاري تطبيق الإعدادات على جميع الشركات...', { shopInfo: updatedShop });
      const res = await applySettingsToAllBranches(updatedShop);
      if (res.success) {
        addHistoryLog('تعميم الإعدادات', `تم تطبيق إعدادات الخط والمظهر وتباعد الأسطر (${tableRowHeightPx}px) على جميع الشركات`);
        alert('تم تطبيق إعدادات الخط والمظهر وتباعد الأسطر على جميع الشركات والفروع بنجاح ✅');
      } else {
        alert(res.error || 'تعذر تطبيق الإعدادات على جميع الشركات');
      }
    } catch {
      alert('حدث خطأ أثناء تطبيق الإعدادات على جميع الشركات');
    } finally {
      setIsApplyingToAll(false);
    }
  };

  // Handle Add Branch
  const handleCreateBranch = async () => {
    if (!newBranchName.trim()) return;
    try {
      const res = await fetch('/api/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newBranchName.trim(),
          subtitle: 'فرع شركة صرافة',
          shopInfo: { ...shopInfo, name: newBranchName.trim() }
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.branches) setBranchesList(data.branches);
        setIsAddBranchModalOpen(false);
        setNewBranchName('');
        addHistoryLog('إضافة فرع', `تم إنشاء فرع جديد: ${newBranchName}`);
        await onSaveSuccess(`تم إضافة ${newBranchName} بنجاح ✅`);
      }
    } catch {}
  };

  // Handle Add User with detailed permissions
  const handleCreateUser = async () => {
    if (!newUsername.trim() || !newFullName.trim()) return;
    const newUser: AppUser = {
      id: `user-${Date.now()}`,
      username: newUsername.trim().toLowerCase(),
      fullName: newFullName.trim(),
      password: newPassword.trim() || '1234',
      mustChangePassword: !newPassword.trim(),
      role: newUserRole,
      permissions: newUserRole === 'admin' ? {
        canEditUsd: true,
        canEditCurrencies: true,
        canEditShopInfo: true,
        canEditTypography: true,
        canManageUsers: true,
        canViewLogs: true
      } : { ...newUserPermissions },
      createdAt: new Date().toISOString()
    };
    const updatedUsers = [...users, newUser];
    setUsers(updatedUsers);
    setIsAddUserModalOpen(false);
    setNewUsername('');
    setNewFullName('');
    setNewPassword('');
    setNewUserRole('custom');
    setNewUserPermissions({
      canEditUsd: true,
      canEditCurrencies: false,
      canEditShopInfo: false,
      canEditTypography: false,
      canManageUsers: false,
      canViewLogs: true
    });
    addHistoryLog('إضافة مستخدم', `تم إنشاء مستخدم جديد وتحديد الصلاحيات: ${newUser.fullName} (${newUser.username})`);
    await onSaveSuccess('تم إنشاء المستخدم وتحديد الصلاحيات بنجاح ✅', { users: updatedUsers });
  };

  // Open User Operations & Permissions Modal
  const handleOpenUserOperations = (user: AppUser) => {
    setOperatingUser(user);
    setOpFullName(user.fullName || '');
    setOpUsername(user.username || '');
    setOpPassword('');
    setOpRole(user.role || 'custom');
    setOpPermissions(user.permissions ? { ...user.permissions } : {
      canEditUsd: true,
      canEditCurrencies: false,
      canEditShopInfo: false,
      canEditTypography: false,
      canManageUsers: false,
      canViewLogs: true
    });
  };

  // Save User Operations & Permissions
  const handleSaveUserOperations = async () => {
    if (!operatingUser) return;
    const updatedUsers = users.map(u => {
      if (u.id === operatingUser.id) {
        return {
          ...u,
          fullName: opFullName.trim() || u.fullName,
          username: opUsername.trim().toLowerCase() || u.username,
          password: opPassword.trim() ? opPassword.trim() : u.password,
          role: opRole,
          permissions: opRole === 'admin' ? {
            canEditUsd: true,
            canEditCurrencies: true,
            canEditShopInfo: true,
            canEditTypography: true,
            canManageUsers: true,
            canViewLogs: true
          } : { ...opPermissions }
        };
      }
      return u;
    });

    setUsers(updatedUsers);
    setOperatingUser(null);
    addHistoryLog('تعديل صلاحيات مستخدم', `تم تعديل بيانات وصلاحيات المستخدم: ${opFullName}`);
    await onSaveSuccess('تم حفظ بيانات وصلاحيات المستخدم بنجاح ✅', { users: updatedUsers });
  };

  // Delete User
  const handleDeleteUser = async (user: AppUser) => {
    if (user.id === currentUser?.id) {
      alert('لا يمكنك حذف حسابك الحالي الذي تستخدمه لتسجيل الدخول!');
      return;
    }
    if (window.confirm(`هل أنت متأكد من حذف المستخدم "${user.fullName || user.username}" نهائياً من النظام؟`)) {
      const updatedUsers = users.filter(u => u.id !== user.id);
      setUsers(updatedUsers);
      setOperatingUser(null);
      addHistoryLog('حذف مستخدم', `تم حذف المستخدم: ${user.fullName || user.username}`);
      await onSaveSuccess('تم حذف المستخدم بنجاح ✅', { users: updatedUsers });
    }
  };

  // Copy display link helper
  const handleCopyLink = () => {
    try {
      navigator.clipboard.writeText(activeDisplayUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {}
  };

  // Share display link helper
  const handleShareLink = () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({
        title: shopInfo.name || 'شاشة أسعار الصرف',
        text: 'رابط العرض المباشر لشاشة أسعار العملات',
        url: activeDisplayUrl
      }).catch(() => handleCopyLink());
    } else {
      handleCopyLink();
    }
  };

  return (
    <div className="w-full min-h-screen bg-slate-900/5 sm:bg-slate-200 flex justify-center items-start overflow-x-hidden">
      <div className="w-full max-w-[480px] min-h-screen bg-[#f3f4f6] text-slate-800 dir-rtl font-fam-cairo flex flex-col justify-between select-none relative pb-16 shadow-2xl sm:border-x sm:border-slate-300">
      
      {/* ========================================================================= */}
      {/* 1. TOP MOBILE HEADER (الأخضر الداكن المعتمد في التصميم المرجعي)             */}
      {/* ========================================================================= */}
      <header className="bg-[#004d2e] text-white px-4 pt-3 pb-3.5 sticky top-0 z-40 shadow-md">
        <div className="flex items-center justify-between gap-3">
          
          {/* Right Icon Button (Back button on sub-screens, Hamburger on main menu) */}
          {currentScreen === 'menu' ? (
            <button 
              type="button"
              onClick={() => setIsMoreDrawerOpen(true)}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center transition shrink-0 cursor-pointer"
              title="القائمة"
            >
              <Menu className="w-5 h-5 text-white" />
            </button>
          ) : (
            <button 
              type="button"
              onClick={() => setCurrentScreen('menu')}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center transition shrink-0 cursor-pointer"
              title="رجوع"
            >
              <ChevronRight className="w-6 h-6 text-white" />
            </button>
          )}

          {/* Center Title and Subtitle */}
          <div className="text-center flex-1 min-w-0">
            <h1 className="text-base font-black text-white leading-tight truncate">
              {SCREEN_TITLES[currentScreen]}
            </h1>
            {currentScreen === 'menu' && (
              <p className="text-[11px] text-emerald-200/90 font-medium leading-tight mt-0.5 truncate">
                إدارة شاملة وسهلة لعملك
              </p>
            )}
          </div>

          {/* Left Icon Button (Settings or Action) */}
          {currentScreen === 'menu' ? (
            <button 
              type="button"
              onClick={() => setCurrentScreen('shop')}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center transition shrink-0 cursor-pointer"
              title="الإعدادات"
            >
              <Settings className="w-5 h-5 text-white" />
            </button>
          ) : (
            <button 
              type="button"
              onClick={onBackToDisplay}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center transition shrink-0 cursor-pointer text-[11px] font-bold"
              title="مشاهدة الشاشة الحية"
            >
              <Home className="w-4 h-4 text-emerald-300" />
            </button>
          )}

        </div>
      </header>

      {/* ========================================================================= */}
      {/* 2. SCREEN BODY CONTENT                                                    */}
      {/* ========================================================================= */}
      <main className="flex-1 p-3.5 sm:p-4 max-w-lg mx-auto w-full">

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 1: لوحة التحكم (Main Menu Dashboard)                              */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'menu' && (
          <div className="space-y-2.5 animate-in fade-in duration-200">
            
            {/* Menu Item 0: شاشة العرض المباشرة بالموبايل (مرتبة وأنيقة) */}
            <div 
              onClick={() => { setCurrentScreen('display'); setActiveBottomTab('display'); }}
              className="bg-gradient-to-r from-emerald-50 via-white to-emerald-50 rounded-2xl p-3.5 flex items-center justify-between border-2 border-emerald-500 shadow-xs hover:shadow-md active:scale-98 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#004d2e] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Monitor className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-[#004d2e]">شاشة العرض المباشرة (شاشة الموبايل)</h3>
                    <span className="text-[9px] bg-emerald-600 text-white font-black px-1.5 py-0.5 rounded-full animate-pulse">مباشر</span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">عرض الأسعار المباشرة بهيئة أنيقة ومرتبة للموبايل</p>
                </div>
              </div>
              <ChevronLeft className="w-5 h-5 text-emerald-600 shrink-0" />
            </div>

            {/* Menu Item 1: سعر صرف الدولار (USD) */}
            <div 
              onClick={() => {
                if (!canPerform('canEditUsd')) {
                  alert('عذراً! حسابك لا يمتلك صلاحية تعديل سعر صرف الدولار 🔒');
                  return;
                }
                setCurrentScreen('usd');
                setActiveBottomTab('usd');
              }}
              className="bg-white rounded-2xl p-3.5 flex items-center justify-between border border-slate-200/80 shadow-2xs hover:shadow-xs active:scale-98 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                  <DollarSign className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-slate-800">سعر صرف الدولار (USD)</h3>
                    {!canPerform('canEditUsd') && <Lock className="w-3.5 h-3.5 text-amber-500" />}
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">إعداد سعر بيع وشراء الدولار</p>
                </div>
              </div>
              <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
            </div>

            {/* Menu Item 2: أسعار العملات الأجنبية */}
            <div 
              onClick={() => {
                if (!canPerform('canEditCurrencies')) {
                  alert('عذراً! حسابك لا يمتلك صلاحية تعديل أسعار العملات الأجنبية 🔒');
                  return;
                }
                setCurrentScreen('currencies');
                setActiveBottomTab('currencies');
              }}
              className="bg-white rounded-2xl p-3.5 flex items-center justify-between border border-slate-200/80 shadow-2xs hover:shadow-xs active:scale-98 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-600 flex items-center justify-center shrink-0">
                  <Coins className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-slate-800">أسعار العملات الأجنبية</h3>
                    {!canPerform('canEditCurrencies') && <Lock className="w-3.5 h-3.5 text-amber-500" />}
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">تعديل أسعار العملات وإدارتها</p>
                </div>
              </div>
              <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
            </div>

            {/* Menu Item 3: بيانات الشركة والفرع */}
            <div 
              onClick={() => {
                if (!canPerform('canEditShopInfo')) {
                  alert('عذراً! حسابك لا يمتلك صلاحية تعديل بيانات الشركة 🔒');
                  return;
                }
                setCurrentScreen('shop');
              }}
              className="bg-white rounded-2xl p-3.5 flex items-center justify-between border border-slate-200/80 shadow-2xs hover:shadow-xs active:scale-98 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-600 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-slate-800">بيانات الشركة والفرع</h3>
                    {!canPerform('canEditShopInfo') && <Lock className="w-3.5 h-3.5 text-amber-500" />}
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">معلومات الشركة والشريط الإخباري</p>
                </div>
              </div>
              <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
            </div>

            {/* Menu Item 4: تخصيص الخط والمظهر */}
            <div 
              onClick={() => {
                if (!canPerform('canEditTypography')) {
                  alert('عذراً! حسابك لا يمتلك صلاحية تخصيص الخط والمظهر 🔒');
                  return;
                }
                setCurrentScreen('typography');
              }}
              className="bg-white rounded-2xl p-3.5 flex items-center justify-between border border-slate-200/80 shadow-2xs hover:shadow-xs active:scale-98 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
                  <Palette className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-slate-800">تخصيص الخط والمظهر</h3>
                    {!canPerform('canEditTypography') && <Lock className="w-3.5 h-3.5 text-amber-500" />}
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">الألوان والخطوط ونمط العرض</p>
                </div>
              </div>
              <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
            </div>

            {/* Menu Item 5: المستخدمين والصلاحيات */}
            <div 
              onClick={() => {
                if (!canPerform('canManageUsers')) {
                  alert('عذراً! حسابك لا يمتلك صلاحية إدارة المستخدمين والصلاحيات 🔒');
                  return;
                }
                setCurrentScreen('users');
              }}
              className="bg-white rounded-2xl p-3.5 flex items-center justify-between border border-slate-200/80 shadow-2xs hover:shadow-xs active:scale-98 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600/15 text-blue-600 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-slate-800">المستخدمين والصلاحيات</h3>
                    {!canPerform('canManageUsers') && <Lock className="w-3.5 h-3.5 text-amber-500" />}
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">إدارة المستخدمين وتوزيع الصلاحيات</p>
                </div>
              </div>
              <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
            </div>

            {/* Menu Item 6: إدارة الشركات */}
            <div 
              onClick={() => setCurrentScreen('companies')}
              className="bg-white rounded-2xl p-3.5 flex items-center justify-between border border-slate-200/80 shadow-2xs hover:shadow-xs active:scale-98 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-500/15 text-teal-600 flex items-center justify-center shrink-0">
                  <Building className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800">إدارة الشركات</h3>
                  <p className="text-[11px] text-slate-500 font-medium">إضافة وتعديل الشركات والفروع</p>
                </div>
              </div>
              <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
            </div>

            {/* Menu Item 7: سجل التعديلات */}
            <div 
              onClick={() => setCurrentScreen('logs')}
              className="bg-white rounded-2xl p-3.5 flex items-center justify-between border border-slate-200/80 shadow-2xs hover:shadow-xs active:scale-98 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-600 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800">سجل التعديلات</h3>
                  <p className="text-[11px] text-slate-500 font-medium">عرض جميع العمليات والتغييرات</p>
                </div>
              </div>
              <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
            </div>

            {/* Menu Item 8: تحديث البرنامج */}
            <div 
              onClick={() => setCurrentScreen('update')}
              className="bg-white rounded-2xl p-3.5 flex items-center justify-between border border-slate-200/80 shadow-2xs hover:shadow-xs active:scale-98 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-600/15 text-sky-600 flex items-center justify-center shrink-0">
                  <RefreshCw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800">تحديث البرنامج</h3>
                  <p className="text-[11px] text-slate-500 font-medium">التحقق من وجود تحديثات</p>
                </div>
              </div>
              <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
            </div>

            {/* Menu Item 9: الروابط و QR */}
            <div 
              onClick={() => setCurrentScreen('links')}
              className="bg-white rounded-2xl p-3.5 flex items-center justify-between border border-slate-200/80 shadow-2xs hover:shadow-xs active:scale-98 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-600 flex items-center justify-center shrink-0">
                  <Link2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800">الروابط و QR</h3>
                  <p className="text-[11px] text-slate-500 font-medium">روابط العرض والمشاركة</p>
                </div>
              </div>
              <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 2: أسعار العملات الأجنبية (Foreign Currencies Rates)              */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'currencies' && (
          <div className="space-y-3 animate-in fade-in duration-200">
            
            {/* Search Input */}
            <div className="relative">
              <input 
                type="text"
                value={currencySearch}
                onChange={e => setCurrencySearch(e.target.value)}
                placeholder="بحث عن عملة..."
                className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pr-9 pl-4 text-xs font-bold text-slate-800 shadow-2xs outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
              />
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
            </div>

            {/* Add Currency Button & Quick Save Bar */}
            <div className="flex items-center gap-2">
              <button 
                type="button"
                onClick={() => setIsAddCurrencyModalOpen(true)}
                className="flex-1 bg-[#004d2e] hover:bg-[#003822] text-white py-2.5 rounded-xl font-black text-xs shadow-md transition active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>إضافة عملة جديدة</span>
              </button>
              {hasUnsavedCurrencyChanges && (
                <button
                  type="button"
                  onClick={handleSaveAllCurrenciesDrafts}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs shadow-md transition flex items-center gap-1.5 active:scale-95 animate-pulse cursor-pointer shrink-0"
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  <span>حفظ الأسعار فورياً</span>
                </button>
              )}
            </div>

            {/* Direct Save Banner Notification */}
            {hasUnsavedCurrencyChanges && (
              <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-2.5 shadow-2xs flex items-center justify-between text-xs animate-in fade-in">
                <span className="font-bold text-emerald-900 text-[11px]">
                  ✍️ كتبت أسعار جديدة مباشرة! اضغط "حفظ" لتطبيقها فورياً.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCurrencyDrafts({});
                    setHasUnsavedCurrencyChanges(false);
                  }}
                  className="text-slate-500 hover:text-slate-800 text-[11px] font-bold px-2 py-0.5 rounded-md hover:bg-slate-200 transition"
                >
                  إلغاء التعديلات
                </button>
              </div>
            )}

            {/* Currencies Table matching screenshot */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="grid grid-cols-12 bg-slate-50/90 text-slate-700 text-[11px] font-black py-2.5 px-3 border-b border-slate-200 text-center">
                <div className="col-span-3 text-right">العملة</div>
                <div className="col-span-4">سعر الشراء (مباشر)</div>
                <div className="col-span-4">سعر البيع (مباشر)</div>
                <div className="col-span-1">خيارات</div>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredCurrencies.map(c => {
                  const buyVal = currencyDrafts[`${c.id}_buy`] !== undefined 
                    ? currencyDrafts[`${c.id}_buy`] 
                    : (c.buyPrice !== undefined ? formatPreciseNumber(c.buyPrice) : '');
                  const sellVal = currencyDrafts[`${c.id}_sell`] !== undefined 
                    ? currencyDrafts[`${c.id}_sell`] 
                    : (c.sellPrice !== undefined ? formatPreciseNumber(c.sellPrice) : '');

                  return (
                    <div 
                      key={c.id} 
                      style={{ minHeight: `${tableRowHeightPx ? Math.max(38, tableRowHeightPx - 2) : 44}px` }}
                      className="grid grid-cols-12 items-center py-2 px-2.5 text-xs hover:bg-slate-50/60 transition gap-1.5"
                    >
                      {/* Currency Name & Flag */}
                      <div className="col-span-3 flex items-center gap-1.5 text-right min-w-0">
                        <FlagIcon 
                          code={c.code} 
                          flagEmoji={c.flag} 
                          className="w-5 h-3.5 rounded shadow-2xs border border-slate-200 object-cover shrink-0" 
                        />
                        <span className="font-mono font-black text-slate-900 text-xs truncate">{c.code}</span>
                      </div>

                      {/* Buy Price Direct Input */}
                      <div className="col-span-4">
                        <input 
                          type="text"
                          inputMode="decimal"
                          value={buyVal}
                          onChange={e => handleCurrencyInputChange(c.id, 'buyPrice', e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') handleSaveAllCurrenciesDrafts();
                          }}
                          placeholder="0"
                          className="w-full text-center font-mono font-black text-xs text-emerald-700 bg-emerald-50/70 focus:bg-white border border-emerald-200 rounded-lg py-1 px-1 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
                        />
                      </div>

                      {/* Sell Price Direct Input */}
                      <div className="col-span-4">
                        <input 
                          type="text"
                          inputMode="decimal"
                          value={sellVal}
                          onChange={e => handleCurrencyInputChange(c.id, 'sellPrice', e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') handleSaveAllCurrenciesDrafts();
                          }}
                          placeholder="0"
                          className="w-full text-center font-mono font-black text-xs text-rose-600 bg-rose-50/70 focus:bg-white border border-rose-200 rounded-lg py-1 px-1 outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition"
                        />
                      </div>

                      {/* Action Edit Button */}
                      <div className="col-span-1 flex items-center justify-center">
                        <button 
                          type="button"
                          onClick={() => openEditCurrencyModal(c)}
                          className="w-6 h-6 rounded-md border border-slate-200 bg-slate-50 hover:bg-emerald-50 text-slate-500 hover:text-emerald-700 flex items-center justify-center transition active:scale-95 cursor-pointer shadow-2xs"
                          title="تعديل التفاصيل والتفعيل"
                        >
                          <Edit className="w-3 h-3" />
                        </button>
                      </div>

                    </div>
                  );
                })}
              </div>
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 3: سعر صرف الدولار (USD Rate Setting)                             */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'usd' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            
            {/* Top USD Banner Card */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs text-center flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-full overflow-hidden shadow-xs mb-2 border-2 border-white ring-2 ring-emerald-500/20">
                <FlagIcon code="USD" className="w-full h-full object-cover" />
              </div>
              <div className="text-xs font-bold text-slate-500">سعر الدولار الحالي</div>
              <div className="text-3xl font-black font-mono text-[#004d2e] mt-1 tracking-tight">
                {formatNumber(parseFloat(toEnglishDigits(usdBuyStr)) || usdData.buy100 || 1320)} <span className="text-sm font-sans text-slate-500">د.ع</span>
              </div>
            </div>

            {/* Input Form Card */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3.5">
              
              {/* Buy Price */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">سعر الشراء</label>
                <div className="relative">
                  <input 
                    type="text"
                    inputMode="numeric"
                    value={usdBuyStr}
                    onFocus={() => { isEditingUsdRef.current = true; }}
                    onChange={e => {
                      isEditingUsdRef.current = true;
                      setUsdBuyStr(e.target.value);
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 pr-3 pl-12 text-sm font-black font-mono text-slate-900 outline-none focus:border-emerald-500 focus:bg-white transition"
                    placeholder="157000"
                  />
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">د.ع</span>
                </div>
              </div>

              {/* Sell Price */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">سعر البيع</label>
                <div className="relative">
                  <input 
                    type="text"
                    inputMode="numeric"
                    value={usdSellStr}
                    onFocus={() => { isEditingUsdRef.current = true; }}
                    onChange={e => {
                      isEditingUsdRef.current = true;
                      setUsdSellStr(e.target.value);
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 pr-3 pl-12 text-sm font-black font-mono text-slate-900 outline-none focus:border-emerald-500 focus:bg-white transition"
                    placeholder="158000"
                  />
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">د.ع</span>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">ملاحظات (اختياري)</label>
                <input 
                  type="text"
                  value={usdNotes}
                  onChange={e => setUsdNotes(e.target.value)}
                  placeholder="أدخل ملاحظات..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500 focus:bg-white transition"
                />
              </div>

            </div>

            {/* Save Button */}
            <button 
              type="button"
              onClick={handleSaveUsd}
              className="w-full bg-[#004d2e] hover:bg-[#003822] text-white py-3.5 rounded-xl font-black text-sm shadow-md transition active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>حفظ التغييرات</span>
            </button>

            {/* Info Callout */}
            <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 flex items-start gap-2 text-[11px] text-sky-800 font-bold leading-relaxed">
              <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span>سيتم تطبيق هذا السعر على جميع العمليات التي تستخدم الدولار كعملة أساسية وبثه مباشرة إلى شاشات العرض.</span>
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 4: بيانات الشركة والفرع (Company & Branch Info)                   */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'shop' && (
          <div className="space-y-3.5 animate-in fade-in duration-200">
            
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3">
              
              {/* Company Select */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">الشركة / الفرع المحدد</label>
                <select 
                  value={activeBranch}
                  onChange={e => onSwitchBranch(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                >
                  <option value="main">الفرع الرئيسي</option>
                  {branchesList.filter(b => b.slug !== 'main').map(b => (
                    <option key={b.slug} value={b.slug}>{b.name}</option>
                  ))}
                </select>
              </div>

              {/* Company Name Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">اسم الشركة</label>
                <input 
                  type="text"
                  value={shopName}
                  onChange={e => setShopName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                />
              </div>

              {/* Address Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">العنوان</label>
                <input 
                  type="text"
                  value={shopLocation}
                  onChange={e => setShopLocation(e.target.value)}
                  placeholder="النجف الأشرف - حي الفرات"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                />
              </div>

              {/* Phone Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">رقم الهاتف</label>
                <input 
                  type="text"
                  value={shopPhone}
                  onChange={e => setShopPhone(e.target.value)}
                  placeholder="07801234567"
                  dir="ltr"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500 text-right"
                />
              </div>

              {/* Logo Upload Box */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">الشعار</label>
                <label className="border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl p-5 flex flex-col items-center justify-center gap-2 cursor-pointer bg-slate-50 hover:bg-slate-100 transition">
                  <div className="w-10 h-10 rounded-full bg-white shadow-2xs flex items-center justify-center text-slate-500">
                    <UploadCloud className="w-5 h-5 text-emerald-600" />
                  </div>
                  <span className="text-xs font-bold text-slate-600">اضغط لاختيار صورة الشعار</span>
                  <input type="file" accept="image/*" className="hidden" onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = ev => {
                        const b64 = ev.target?.result as string;
                        setShopInfo(prev => ({ ...prev, customLogoUrl: b64 }));
                      };
                      reader.readAsDataURL(file);
                    }
                  }} />
                </label>
              </div>

            </div>

            {/* Save Button */}
            <button 
              type="button"
              onClick={handleSaveShop}
              className="w-full bg-[#004d2e] hover:bg-[#003822] text-white py-3.5 rounded-xl font-black text-sm shadow-md transition active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>حفظ البيانات</span>
            </button>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 5: تخصيص الخط والمظهر (Typography & Appearance)                   */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'typography' && (
          <div className="space-y-3.5 animate-in fade-in duration-200">
            
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3.5">
              
              {/* Language */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">اللغة</label>
                <select 
                  value={appLanguage}
                  onChange={e => setAppLanguage(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 outline-none"
                >
                  <option value="ar">العربية</option>
                  <option value="en">English</option>
                </select>
              </div>

              {/* Font Family */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">نوع الخط</label>
                <select 
                  value={fontFamily}
                  onChange={e => setFontFamily(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 outline-none"
                >
                  <option value="cairo">Cairo (الافتراضي المعياري)</option>
                  <option value="tajawal">Tajawal</option>
                  <option value="almarai">Almarai</option>
                  <option value="alexandria">Alexandria</option>
                  <option value="noto-sans-arabic">Noto Sans Arabic</option>
                </select>
              </div>

              {/* Font Size */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">حجم الخط</label>
                <select 
                  value={fontSize}
                  onChange={e => setFontSize(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 outline-none"
                >
                  <option value="compact">صغير (Compact)</option>
                  <option value="normal">متوسط (Normal)</option>
                  <option value="large">كبير (Large)</option>
                </select>
              </div>

              {/* Theme Mode Toggle (مطابق للصورة: الوضع الفاتح & الوضع الداكن) */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">النمط</label>
                <div className="grid grid-cols-2 gap-2.5">
                  
                  {/* Light Mode */}
                  <div 
                    onClick={() => setSelectedTheme('white')}
                    className={`border-2 rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition ${
                      selectedTheme === 'white' 
                        ? 'border-emerald-600 bg-emerald-50/50 text-emerald-900 shadow-xs' 
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Sun className="w-4 h-4 text-amber-500" />
                      <span className="text-xs font-black">الوضع الفاتح</span>
                      {selectedTheme === 'white' && <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />}
                    </div>
                  </div>

                  {/* Dark Mode */}
                  <div 
                    onClick={() => setSelectedTheme('black')}
                    className={`border-2 rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition ${
                      selectedTheme === 'black' 
                        ? 'border-emerald-600 bg-slate-900 text-white shadow-xs' 
                        : 'border-slate-800 bg-[#0f172a] text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Moon className="w-4 h-4 text-amber-300" />
                      <span className="text-xs font-black">الوضع الداكن</span>
                      {selectedTheme === 'black' && <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />}
                    </div>
                  </div>

                </div>

                {/* Third theme: سمائي بلمعة ✨ */}
                <div 
                  onClick={() => setSelectedTheme('sky')}
                  className={`mt-2 border-2 rounded-2xl p-2.5 flex items-center justify-center gap-2 cursor-pointer transition ${
                    selectedTheme === 'sky' 
                      ? 'border-sky-500 bg-sky-50 text-sky-900 shadow-xs font-black' 
                      : 'border-slate-200 bg-white text-slate-600 font-bold'
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-sky-500 animate-pulse" />
                  <span className="text-xs">النمط السمائي الكريستالي اللامع ✨</span>
                  {selectedTheme === 'sky' && <CheckCircle className="w-3.5 h-3.5 text-sky-600" />}
                </div>

              </div>

              {/* Primary Color Dots */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">اللون الرئيسي</label>
                <div className="flex items-center justify-center gap-3 py-1">
                  {[
                    { id: 'emerald', bg: 'bg-[#004d2e]' },
                    { id: 'blue', bg: 'bg-blue-600' },
                    { id: 'red', bg: 'bg-red-600' },
                    { id: 'purple', bg: 'bg-purple-600' },
                    { id: 'orange', bg: 'bg-amber-500' }
                  ].map(c => (
                    <button 
                      key={c.id}
                      type="button"
                      onClick={() => setPrimaryColor(c.id)}
                      className={`w-7 h-7 rounded-full ${c.bg} flex items-center justify-center transition active:scale-90 shadow-2xs ${
                        primaryColor === c.id ? 'ring-2 ring-offset-2 ring-emerald-600' : ''
                      }`}
                    >
                      {primaryColor === c.id && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Preview Box */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">معاينة الخط</label>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                  <div className="text-[11px] font-bold text-slate-500 mb-0.5">مثال على النص</div>
                  <div className={`text-xs font-black text-slate-800 font-fam-${fontFamily}`}>
                    هذا مثال يوضح شكل الخط والمظهر
                  </div>
                </div>
              </div>

              {/* ========================================================================= */}
              {/* LINE SPACING / ROW SPACING CONTROL (تباعد الأسطر - أنت تحدد المسافة)      */}
              {/* ========================================================================= */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                      <ArrowUpDown className="w-4 h-4" />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-slate-800">
                        تباعد الأسطر (ارتفاع صفوف العملات)
                      </label>
                      <span className="text-[10px] text-slate-500 font-bold block">
                        أنت تحدد المسافة التي تناسبك بدقة (بالبكسل px)
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-black bg-indigo-100 text-indigo-900 px-2.5 py-1 rounded-lg border border-indigo-200 shadow-2xs">
                    {tableRowHeightPx} px
                  </span>
                </div>

                {/* Direct Number Input + Stepper Buttons */}
                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-slate-700">المسافة الدقيقة:</span>
                  
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTableRowHeightPx(prev => Math.max(24, prev - 2))}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 active:scale-95 text-slate-800 font-black text-base flex items-center justify-center transition shadow-2xs cursor-pointer"
                      title="تقليل 2px"
                    >
                      -
                    </button>

                    <div className="relative">
                      <input
                        type="number"
                        min="24"
                        max="80"
                        value={tableRowHeightPx}
                        onChange={e => {
                          const v = parseInt(e.target.value, 10);
                          if (!isNaN(v) && v >= 20 && v <= 90) {
                            setTableRowHeightPx(v);
                          }
                        }}
                        className="w-16 text-center font-mono font-black text-sm py-1 px-1 bg-white border border-indigo-300 rounded-lg text-indigo-950 outline-none"
                      />
                      <span className="absolute left-1 top-1 text-[9px] font-mono text-slate-400 pointer-events-none">px</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setTableRowHeightPx(prev => Math.min(80, prev + 2))}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 active:scale-95 text-slate-800 font-black text-base flex items-center justify-center transition shadow-2xs cursor-pointer"
                      title="زيادة 2px"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Slider */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-bold text-slate-500">
                    <span>مدمج (26px)</span>
                    <span className="font-mono text-indigo-600 font-black">{tableRowHeightPx}px</span>
                    <span>متباعد جداً (75px)</span>
                  </div>
                  <input
                    type="range"
                    min="26"
                    max="75"
                    step="1"
                    value={tableRowHeightPx}
                    onChange={e => setTableRowHeightPx(parseInt(e.target.value, 10))}
                    className="w-full accent-indigo-600 cursor-pointer h-2 bg-slate-200 rounded-lg"
                  />
                </div>

                {/* Quick Presets */}
                <div className="grid grid-cols-5 gap-1.5 pt-0.5">
                  {[
                    { label: 'ضيق', val: 30 },
                    { label: 'مدمج', val: 36 },
                    { label: 'متناسق', val: 44 },
                    { label: 'متباعد', val: 52 },
                    { label: 'عريض', val: 60 },
                  ].map(p => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => setTableRowHeightPx(p.val)}
                      className={`py-1.5 px-1 rounded-lg border text-center transition cursor-pointer ${
                        tableRowHeightPx === p.val
                          ? 'border-indigo-600 bg-indigo-600 text-white font-black shadow-2xs'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 font-bold'
                      }`}
                    >
                      <div className="text-[10px] leading-none">{p.label}</div>
                      <div className="text-[9px] font-mono opacity-80 mt-0.5">{p.val}px</div>
                    </button>
                  ))}
                </div>

                {/* Live Preview of Rows at this Spacing */}
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white space-y-1.5">
                  <div className="text-[10px] font-black text-slate-300 flex items-center justify-between border-b border-slate-800 pb-1">
                    <span>معاينة حية لشكل وتباعد الأسطر بالمسافة المختارة:</span>
                    <span className="text-indigo-400 font-mono">{tableRowHeightPx}px</span>
                  </div>

                  <div className="space-y-1 pt-1">
                    <div 
                      style={{ minHeight: `${tableRowHeightPx}px`, height: `${tableRowHeightPx}px` }}
                      className="grid grid-cols-12 items-center bg-[#0d1629] rounded-lg px-2 border border-slate-700/80 text-[11px]"
                    >
                      <div className="col-span-5 flex items-center gap-1.5 min-w-0 pr-1">
                        <FlagIcon code="EUR" flagEmoji="🇪🇺" className="w-5 h-3.5 rounded object-cover shrink-0" />
                        <span className="font-black text-white truncate">يورو EUR</span>
                      </div>
                      <div className="col-span-3 text-center font-mono font-black text-[#00e676]">164,750</div>
                      <div className="col-span-4 text-center font-mono font-black text-[#ff3b30]">166,500</div>
                    </div>

                    <div 
                      style={{ minHeight: `${tableRowHeightPx}px`, height: `${tableRowHeightPx}px` }}
                      className="grid grid-cols-12 items-center bg-[#09101d] rounded-lg px-2 border border-slate-700/80 text-[11px]"
                    >
                      <div className="col-span-5 flex items-center gap-1.5 min-w-0 pr-1">
                        <FlagIcon code="SAR" flagEmoji="🇸🇦" className="w-5 h-3.5 rounded object-cover shrink-0" />
                        <span className="font-black text-white truncate">ريال SAR</span>
                      </div>
                      <div className="col-span-3 text-center font-mono font-black text-[#00e676]">41,250</div>
                      <div className="col-span-4 text-center font-mono font-black text-[#ff3b30]">41,800</div>
                    </div>
                  </div>
                </div>

              </div>

            </div>

            {/* Action Buttons: Apply to All Companies + Save */}
            <div className="space-y-2 pt-1">
              
              {/* Button 1: تطبيق على كل الشركات (زر تطبيق على كل الشركات تطبيق الاعدادت على كل الشركات) */}
              <button 
                type="button"
                onClick={handleApplyTypographyToAllCompanies}
                disabled={isApplyingToAll}
                className="w-full bg-gradient-to-r from-emerald-600 via-[#008751] to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white py-3.5 rounded-xl font-black text-xs shadow-md transition active:scale-98 flex items-center justify-center gap-2 cursor-pointer border border-emerald-400/40 disabled:opacity-50"
              >
                {isApplyingToAll ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>جاري تطبيق الإعدادات على جميع الشركات...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-emerald-200" />
                    <span>تطبيق الإعدادات على كل الشركات</span>
                  </>
                )}
              </button>

              {/* Button 2: حفظ الإعدادات للشركة الحالية */}
              <button 
                type="button"
                onClick={handleSaveTypography}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white py-3 rounded-xl font-black text-xs shadow-sm transition active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                <span>حفظ الإعدادات للفرع الحالي</span>
              </button>

            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 6: المستخدمين والصلاحيات (Users & Permissions)                     */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'users' && (
          <div className="space-y-3 animate-in fade-in duration-200">
            
            {/* Search Input */}
            <div className="relative">
              <input 
                type="text"
                value={userSearch}
                onChange={e => setUserSearch(e.target.value)}
                placeholder="بحث عن مستخدم..."
                className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pr-9 pl-4 text-xs font-bold text-slate-800 shadow-2xs outline-none focus:border-emerald-500"
              />
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
            </div>

            {/* Add User Button */}
            <button 
              type="button"
              onClick={() => setIsAddUserModalOpen(true)}
              className="w-full bg-[#004d2e] hover:bg-[#003822] text-white py-3 rounded-xl font-black text-xs shadow-md transition active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>مستخدم جديد</span>
            </button>

            {/* Filters Row */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <select className="bg-white border border-slate-200 rounded-xl py-2 px-3 font-bold text-slate-700 outline-none">
                <option value="all">الكل</option>
                <option value="admin">مدراء</option>
                <option value="cashier">كاشير</option>
              </select>
              <select 
                value={userBranchFilter}
                onChange={e => setUserBranchFilter(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl py-2 px-3 font-bold text-slate-700 outline-none"
              >
                <option value="all">جميع الفروع</option>
                <option value="main">الفرع الرئيسي</option>
                {branchesList.filter(b => b.slug !== 'main').map(b => (
                  <option key={b.slug} value={b.slug}>{b.name}</option>
                ))}
              </select>
            </div>

            {/* Users Table */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="grid grid-cols-12 bg-slate-50 text-slate-700 text-[11px] font-black py-2.5 px-3 border-b border-slate-200 text-center">
                <div className="col-span-4 text-right">اسم المستخدم</div>
                <div className="col-span-3">الفرع</div>
                <div className="col-span-3">الحالة</div>
                <div className="col-span-2">العمليات</div>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredUsers.map(u => (
                  <div 
                    key={u.id} 
                    onClick={() => handleOpenUserOperations(u)}
                    className="grid grid-cols-12 items-center py-2.5 px-3 text-xs hover:bg-emerald-50/40 transition cursor-pointer"
                  >
                    
                    {/* User Full Name & Username */}
                    <div className="col-span-4 text-right min-w-0 pr-1">
                      <div className="font-bold text-slate-900 truncate">{u.fullName || u.username}</div>
                      <div className="text-[10px] text-slate-400 font-mono truncate">@{u.username}</div>
                    </div>

                    {/* Branch */}
                    <div className="col-span-3 text-center text-[11px] font-bold text-slate-600 truncate">
                      الرئيسي
                    </div>

                    {/* Role & Status Badge */}
                    <div className="col-span-3 flex flex-col items-center justify-center gap-0.5">
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                        u.role === 'admin' 
                          ? 'bg-purple-50 text-purple-700 border border-purple-200' 
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}>
                        {u.role === 'admin' ? 'مدير عام' : 'كاشير'}
                      </span>
                    </div>

                    {/* Operations Button */}
                    <div className="col-span-2 flex items-center justify-center">
                      <button 
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenUserOperations(u);
                        }}
                        className="px-2 py-1 rounded-lg border border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[10px] flex items-center gap-1 transition active:scale-95 shadow-2xs cursor-pointer"
                        title="إجراء العمليات وتعديل الصلاحيات"
                      >
                        <Edit className="w-3 h-3 text-emerald-700" />
                        <span>الصلاحيات</span>
                      </button>
                    </div>

                  </div>
                ))}
              </div>

              {/* Total Users Footer */}
              <div className="p-2.5 bg-slate-50/80 border-t border-slate-200 text-center text-xs font-bold text-slate-500">
                إجمالي المستخدمين: {filteredUsers.length}
              </div>
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 7: إدارة الشركات والفروع (Companies & Branches Management)         */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'companies' && (
          <div className="space-y-3 animate-in fade-in duration-200">
            
            {/* Add Branch Button */}
            <button 
              type="button"
              onClick={() => setIsAddBranchModalOpen(true)}
              className="w-full bg-[#004d2e] hover:bg-[#003822] text-white py-3 rounded-xl font-black text-xs shadow-md transition active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>شركة / فرع جديد</span>
            </button>

            {/* Companies List matching screenshot */}
            <div className="space-y-2">
              
              {/* Main Branch */}
              <div 
                onClick={() => onSwitchBranch('main')}
                className={`bg-white rounded-2xl p-3.5 flex items-center justify-between border shadow-2xs hover:shadow-xs transition active:scale-98 cursor-pointer ${
                  activeBranch === 'main' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-600 flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900">{shopInfo.name || 'شركة عطاء الغري للصرافة'}</h3>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      الفرع الرئيسي
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {activeBranch === 'main' && <CheckCircle className="w-4 h-4 text-emerald-600" />}
                  <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
                </div>
              </div>

              {/* Dynamic Branches */}
              {branchesList.filter(b => b.slug !== 'main').map(b => (
                <div 
                  key={b.slug}
                  onClick={() => onSwitchBranch(b.slug)}
                  className={`bg-white rounded-2xl p-3.5 flex items-center justify-between border shadow-2xs hover:shadow-xs transition active:scale-98 cursor-pointer ${
                    activeBranch === b.slug ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-teal-500/15 text-teal-600 flex items-center justify-center shrink-0">
                      <Building className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900">{b.name}</h3>
                      <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                        {b.subtitle || 'فرعي'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {activeBranch === b.slug && <CheckCircle className="w-4 h-4 text-emerald-600" />}
                    <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
                  </div>
                </div>
              ))}

              {/* Demo partners if list is small */}
              {branchesList.length <= 1 && (
                <>
                  <div className="bg-white rounded-2xl p-3.5 flex items-center justify-between border border-slate-200 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-purple-500/15 text-purple-600 flex items-center justify-center shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-slate-900">شركة النخبة للتحويل المالي</h3>
                        <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                          شريك
                        </span>
                      </div>
                    </div>
                    <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
                  </div>
                </>
              )}

            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 8: سجل التعديلات (Audit Logs)                                     */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'logs' && (
          <div className="space-y-3 animate-in fade-in duration-200">
            
            {/* Filters Row */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <select 
                value={logFilterDays}
                onChange={e => setLogFilterDays(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl py-2 px-3 font-bold text-slate-700 outline-none"
              >
                <option value="7">آخر 7 أيام</option>
                <option value="30">آخر 30 يوم</option>
                <option value="all">كافة السجلات</option>
              </select>
              <select 
                value={logFilterAction}
                onChange={e => setLogFilterAction(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl py-2 px-3 font-bold text-slate-700 outline-none"
              >
                <option value="all">جميع العمليات</option>
                <option value="تعديل سعر">تعديل سعر عملة</option>
                <option value="مستخدم">إضافة مستخدم</option>
                <option value="الشركة">بيانات الشركة</option>
              </select>
            </div>

            {/* Logs List */}
            <div className="space-y-2">
              {filteredLogs.map(l => (
                <div key={l.id} className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                      {l.title.includes('سعر') ? <DollarSign className="w-5 h-5 stroke-[2.5]" /> :
                       l.title.includes('مستخدم') ? <User className="w-5 h-5" /> :
                       l.title.includes('شركة') ? <Building2 className="w-5 h-5" /> :
                       l.title.includes('حذف') ? <Trash2 className="w-5 h-5 text-rose-600" /> :
                       <History className="w-5 h-5" />}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-black text-slate-800 truncate">{l.title}</h4>
                      <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">{l.detail}</p>
                    </div>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 font-bold shrink-0 text-left" dir="ltr">
                    {l.timestamp}
                  </div>
                </div>
              ))}
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 9: تحديث البرنامج (App & System Update)                           */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'update' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            
            {/* Version Card */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs text-center flex flex-col items-center justify-center">
              <div className="w-16 h-16 rounded-full bg-emerald-50 border-2 border-emerald-500/30 text-emerald-600 flex items-center justify-center shadow-xs mb-3">
                <UploadCloud className="w-8 h-8" />
              </div>
              <div className="text-xs font-bold text-slate-500">النسخة الحالية</div>
              <div className="text-2xl font-black font-mono text-slate-900 mt-1">v1.3.2</div>
            </div>

            {/* Action 1: Instant 1-Click Update */}
            <div className="bg-gradient-to-r from-emerald-700 to-teal-800 text-white rounded-2xl p-4 shadow-md flex items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-black text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>تحديث فوري مباشر بنقرة واحدة</span>
                </h4>
                <p className="text-[11px] text-emerald-100 font-medium mt-0.5">يسحب ويثبت أحدث نسخة فوراً (2.1 MB)</p>
              </div>
              <button 
                type="button"
                onClick={async () => {
                  try {
                    let blob: Blob | null = null;
                    const res = await fetch('/api/system/cloud-bundle');
                    if (res.ok) {
                      blob = await res.blob();
                    } else {
                      const directRes = await fetch('/downloads/exchange_rates_update.zip');
                      if (directRes.ok) blob = await directRes.blob();
                    }

                    if (!blob) throw new Error('Failed to fetch bundle');

                    const upRes = await fetch('/api/system/update', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/octet-stream',
                        'X-Filename': 'exchange_rates_update.zip',
                        'X-Update-Type': 'zip'
                      },
                      body: blob
                    });

                    if (upRes.ok) {
                      alert('تم تثبيت التحديث وتطبيقه على النظام بنجاح 🚀 سيتم إعادة التحميل الآن');
                      window.location.reload();
                    } else {
                      alert('تعذر تثبيت التحديث على السيرفر');
                    }
                  } catch (e) {
                    alert('تعذر إتمام التحديث الفوري');
                  }
                }}
                className="px-3 py-2 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 active:scale-95 flex items-center justify-center gap-1.5 transition font-black text-xs shadow-xs cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>تحديث الآن</span>
              </button>
            </div>

            {/* Divider "أو" */}
            <div className="relative text-center my-1">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200"></div></div>
              <span className="relative bg-[#f3f4f6] px-3 text-xs font-bold text-slate-400">أو</span>
            </div>

            {/* Action 2: Install Update from ZIP file */}
            <label className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 transition block">
              <div>
                <h4 className="text-xs font-black text-slate-800">تثبيت تحديث من ملف</h4>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">اختر ملف التحديث (.ZIP)</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <FolderArchive className="w-5 h-5" />
              </div>
              <input type="file" accept=".zip,.json" className="hidden" onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const reader = new FileReader();
                  reader.onload = async ev => {
                    const raw = ev.target?.result as string;
                    const base64 = raw.split(',')[1] || raw;
                    try {
                      const res = await fetch('/api/system/update', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          filename: file.name,
                          fileBase64: base64,
                          updateType: file.name.endsWith('.zip') ? 'zip' : 'json'
                        })
                      });
                      if (res.ok) {
                        alert('تم تثبيت التحديث وتطبيقه على النظام بنجاح 🚀');
                        window.location.reload();
                      }
                    } catch {}
                  };
                  reader.readAsDataURL(file);
                }
              }} />
            </label>

            {/* Info Callout */}
            <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 flex items-start gap-2 text-[11px] text-sky-800 font-bold leading-relaxed">
              <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span>سيتم تثبيت التحديث وإعادة تشغيل التطبيق تلقائياً دون فقدان بيانات العملات المخزنة.</span>
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 10: الروابط و QR (Links & QR Codes)                                */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'links' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            
            {/* QR Card */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-2xs text-center flex flex-col items-center justify-center">
              
              {/* QR Image */}
              <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-inner mb-3">
                {qrCodeDataUrl ? (
                  <img src={qrCodeDataUrl} alt="QR Code" className="w-44 h-44 object-contain" />
                ) : (
                  <div className="w-44 h-44 bg-slate-100 flex items-center justify-center rounded-xl text-slate-400">
                    جاري توليد QR...
                  </div>
                )}
              </div>

              <div className="text-xs font-black text-slate-700 mb-2">رابط العرض المباشر</div>

              {/* URL Display with Copy Button */}
              <div className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs font-mono font-bold text-slate-700">
                <span className="truncate text-left dir-ltr flex-1">{activeDisplayUrl}</span>
                <button 
                  type="button"
                  onClick={handleCopyLink}
                  className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:text-emerald-700 transition shrink-0 cursor-pointer shadow-2xs"
                  title="نسخ الرابط"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              {/* Share Button */}
              <button 
                type="button"
                onClick={handleShareLink}
                className="w-full mt-3 bg-[#004d2e] hover:bg-[#003822] text-white py-3 rounded-xl font-black text-xs shadow-md transition active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>مشاركة الرابط</span>
              </button>

            </div>

            {/* Additional Options matching screenshot */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
              <h4 className="text-xs font-black text-slate-500 mb-2">خيارات إضافية</h4>
              <div className="space-y-1 divide-y divide-slate-100 text-xs font-bold text-slate-700">
                
                {/* Download QR image */}
                <a 
                  href={qrCodeDataUrl} 
                  download="exchange_rates_qr.png"
                  className="py-2.5 flex items-center justify-between hover:text-emerald-700 transition cursor-pointer"
                >
                  <span>تحميل QR كصورة</span>
                  <Download className="w-4 h-4 text-slate-400" />
                </a>

                {/* Regenerate Link */}
                <button 
                  type="button"
                  onClick={() => {
                    handleCopyLink();
                  }}
                  className="w-full py-2.5 flex items-center justify-between hover:text-emerald-700 transition cursor-pointer text-right"
                >
                  <span>إعادة توليد الرابط</span>
                  <RefreshCw className="w-4 h-4 text-slate-400" />
                </button>

                {/* Open Link */}
                <a 
                  href={activeDisplayUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2.5 flex items-center justify-between hover:text-emerald-700 transition cursor-pointer"
                >
                  <span>فتح الرابط</span>
                  <ExternalLink className="w-4 h-4 text-slate-400" />
                </a>

              </div>
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 11: شاشة العرض المرتبة للموبايل (Mobile Live Display Board)       */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'display' && (
          <div className="space-y-3.5 animate-in fade-in duration-200">
            
            {/* 1. Header Card: Logo, Company Name, Live Time & Pulse */}
            <div className={`rounded-2xl p-3.5 border shadow-xs flex items-center justify-between gap-3 ${
              selectedTheme === 'black'
                ? 'bg-slate-900 border-slate-800 text-white'
                : selectedTheme === 'sky'
                  ? 'bg-gradient-to-r from-sky-50 via-white to-sky-50 border-sky-200 text-slate-900'
                  : 'bg-white border-slate-200 text-slate-900'
            }`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#004d2e] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-black truncate">{shopInfo.name || 'شركة عطاء الغري للصرافة'}</h2>
                  <p className="text-[10px] text-slate-500 font-bold truncate">
                    {activeBranch === 'main' ? 'الفرع الرئيسي' : activeBranch} • {shopInfo.subTitle || 'أسعار الصرف المباشرة'}
                  </p>
                </div>
              </div>

              {/* Time & Live indicator */}
              <div className="flex flex-col items-end shrink-0">
                <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span className="text-[10px] font-black text-emerald-800">مباشر</span>
                </div>
                <span className="text-[11px] font-black font-mono text-slate-700 mt-1" dir="ltr">
                  {liveClockStr || 'LIVE'}
                </span>
              </div>
            </div>

            {/* Quick Theme Switcher Pills */}
            <div className="flex items-center justify-between gap-2 p-1.5 bg-white border border-slate-200 rounded-xl shadow-2xs">
              <span className="text-[11px] font-black text-slate-600 px-2 flex items-center gap-1">
                <Palette className="w-3.5 h-3.5 text-emerald-700" />
                <span>نمط العرض:</span>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTheme('white');
                    setShopInfo({ ...shopInfo, theme: 'white' });
                    onSaveSuccess('تم تطبيق الوضع الفاتح', { shopInfo: { ...shopInfo, theme: 'white' } });
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-1 ${
                    selectedTheme === 'white' ? 'bg-emerald-700 text-white shadow-xs' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Sun className="w-3 h-3 text-amber-400" />
                  <span>فاتح</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTheme('black');
                    setShopInfo({ ...shopInfo, theme: 'black' });
                    onSaveSuccess('تم تطبيق الوضع الداكن', { shopInfo: { ...shopInfo, theme: 'black' } });
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-1 ${
                    selectedTheme === 'black' ? 'bg-slate-900 text-white shadow-xs' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Moon className="w-3 h-3 text-sky-300" />
                  <span>داكن</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTheme('sky');
                    setShopInfo({ ...shopInfo, theme: 'sky' });
                    onSaveSuccess('تم تطبيق النمط السمائي', { shopInfo: { ...shopInfo, theme: 'sky' } });
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-1 ${
                    selectedTheme === 'sky' ? 'bg-sky-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  <span>سمائي</span>
                </button>
              </div>
            </div>

            {/* 2. USD Rate Section - مثبت في أعلى الشاشة (سعر صرف الدولار بالدينار) */}
            <div className="sticky top-14 z-20 -mx-3.5 px-3.5 py-2 bg-[#f3f4f6]/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <FlagIcon code="USD" className="w-4.5 h-3 rounded shadow-2xs object-cover" />
                  <span>سعر صرف 100 دولار أمريكي (USD)</span>
                </span>
                {canPerform('canEditUsd') && (
                  <button
                    type="button"
                    onClick={() => setCurrentScreen('usd')}
                    className="text-[11px] text-emerald-700 hover:text-emerald-800 font-black flex items-center gap-0.5 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>تعديل السعر</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                
                {/* SELL CARD (سعر البيع - RED) */}
                <div 
                  onClick={() => canPerform('canEditUsd') && setCurrentScreen('usd')}
                  className={`p-2.5 sm:p-3 rounded-2xl border-2 transition active:scale-98 shadow-xs flex flex-col justify-between cursor-pointer ${
                    selectedTheme === 'black'
                      ? 'bg-slate-900 border-rose-600/70 text-white'
                      : 'bg-gradient-to-b from-rose-50/70 via-white to-white border-rose-400 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-rose-600">سعر البيع</span>
                    <span className="text-[10px] font-bold text-rose-600 bg-rose-100/80 px-1.5 py-0.5 rounded-md">للزبون</span>
                  </div>
                  <div className="my-1.5 text-center">
                    <div className="text-2xl min-[380px]:text-3xl font-black font-mono tracking-tight text-rose-600 tabular-nums">
                      {formatNumber(usdData.sell100)}
                    </div>
                    <span className="text-[11px] font-bold text-slate-400">دينار عراقي</span>
                  </div>
                </div>

                {/* BUY CARD (سعر الشراء - GREEN) */}
                <div 
                  onClick={() => canPerform('canEditUsd') && setCurrentScreen('usd')}
                  className={`p-2.5 sm:p-3 rounded-2xl border-2 transition active:scale-98 shadow-xs flex flex-col justify-between cursor-pointer ${
                    selectedTheme === 'black'
                      ? 'bg-slate-900 border-emerald-500/70 text-white'
                      : 'bg-gradient-to-b from-emerald-50/70 via-white to-white border-emerald-500 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-emerald-700">سعر الشراء</span>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/80 px-1.5 py-0.5 rounded-md">من الزبون</span>
                  </div>
                  <div className="my-1.5 text-center">
                    <div className="text-2xl min-[380px]:text-3xl font-black font-mono tracking-tight text-emerald-700 tabular-nums">
                      {formatNumber(usdData.buy100)}
                    </div>
                    <span className="text-[11px] font-bold text-slate-400">دينار عراقي</span>
                  </div>
                </div>

              </div>
            </div>

            {/* 3. Foreign Currencies Section - Clean Mobile Card List */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-sky-600" />
                  <span>أسعار صرف العملات الأجنبية</span>
                </span>
                {canPerform('canEditCurrencies') && (
                  <button
                    type="button"
                    onClick={() => setCurrentScreen('currencies')}
                    className="text-[11px] text-sky-700 hover:text-sky-800 font-black flex items-center gap-0.5 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>إدارة العملات</span>
                  </button>
                )}
              </div>

              {/* Currency Cards List */}
              <div className="space-y-2">
                {currencies.filter(c => c.enabled !== false).map(c => (
                  <div 
                    key={c.id}
                    onClick={() => canPerform('canEditCurrencies') && openEditCurrencyModal(c)}
                    style={{ minHeight: `${tableRowHeightPx ? Math.max(42, tableRowHeightPx + 4) : 48}px` }}
                    className="bg-white rounded-2xl p-3 border border-slate-200/90 shadow-2xs hover:shadow-xs transition active:scale-99 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    {/* Right: Flag & Currency Info */}
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FlagIcon code={c.code} flagEmoji={c.flag} className="w-7 h-5 rounded shadow-2xs object-cover shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black text-slate-800 truncate">{c.nameAr}</span>
                          <span className="text-[10px] font-black font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            {c.code}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 font-bold truncate mt-0.5">
                          {c.unitNameAr || `لكل ${c.unit || 100} ${c.nameAr}`}
                        </p>
                      </div>
                    </div>

                    {/* Left: Buy and Sell Badges */}
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-center bg-emerald-50 border border-emerald-200/80 rounded-xl px-2.5 py-1">
                        <div className="text-[9px] font-bold text-emerald-800">شراء</div>
                        <div className="text-xs font-black font-mono text-emerald-700 tabular-nums">
                          {formatNumber(c.buyPrice)}
                        </div>
                      </div>
                      <div className="text-center bg-rose-50 border border-rose-200/80 rounded-xl px-2.5 py-1">
                        <div className="text-[9px] font-bold text-rose-800">بيع</div>
                        <div className="text-xs font-black font-mono text-rose-700 tabular-nums">
                          {formatNumber(c.sellPrice)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Moving Ticker Bar - ثابت في أسفل شاشة الموبايل */}
            {shopInfo.showTicker !== false && (
              <div className="sticky bottom-14 z-20 -mx-3.5 px-3.5 py-1.5 bg-[#f3f4f6]/95 backdrop-blur-md border-t border-slate-200/80">
                <div className="bg-[#004d2e] text-white p-2 sm:p-2.5 rounded-2xl shadow-xs overflow-hidden flex items-center gap-2">
                  <div className="bg-amber-400 text-slate-900 font-black text-[10px] px-2 py-0.5 rounded-lg shrink-0">
                    شريط الأخبار
                  </div>
                  <div className="overflow-hidden whitespace-nowrap text-[11px] font-bold text-emerald-100 flex-1">
                    <span>{shopInfo.tickerText || 'الأسعار متغيرة بحسب حركة البورصة المباشرة'}</span>
                    {shopInfo.phone && <span className="mx-2">• هاتف: {shopInfo.phone}</span>}
                    {shopInfo.location && <span className="mx-2">• {shopInfo.location}</span>}
                  </div>
                </div>
              </div>
            )}

            {/* 5. TV Mode Launch Button */}
            <button
              type="button"
              onClick={onBackToDisplay}
              className="w-full bg-slate-800 hover:bg-slate-900 text-white py-3 rounded-2xl font-black text-xs flex items-center justify-center gap-2 transition active:scale-98 shadow-sm cursor-pointer"
            >
              <Tv className="w-4 h-4 text-emerald-400" />
              <span>فتح شاشة العرض الكبيرة (TV Live Board)</span>
            </button>

          </div>
        )}

      </main>

      {/* ========================================================================= */}
      {/* 3. FIXED BOTTOM NAVIGATION BAR - مطابق لجميع الملاحظات                       */}
      {/* ========================================================================= */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-1.5 py-1.5 flex items-center justify-around select-none">
        
        {/* Tab 1: الرئيسية (لوحة التحكم) */}
        <button
          type="button"
          onClick={() => handleTabChange('home')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1 transition cursor-pointer active:scale-95 ${
            activeBottomTab === 'home' || currentScreen === 'menu' ? 'text-[#004d2e] font-black' : 'text-slate-400 hover:text-slate-600 font-bold'
          }`}
        >
          <Home className={`w-5 h-5 ${activeBottomTab === 'home' || currentScreen === 'menu' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px]">الرئيسية</span>
        </button>

        {/* Tab 2: سعر الصرف (سعر صرف الدولار) - مضاف بالشريط السفلي جنب العملات */}
        <button
          type="button"
          onClick={() => handleTabChange('usd')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1 transition cursor-pointer active:scale-95 ${
            activeBottomTab === 'usd' || currentScreen === 'usd' ? 'text-[#004d2e] font-black' : 'text-slate-400 hover:text-slate-600 font-bold'
          }`}
        >
          <DollarSign className={`w-5 h-5 ${activeBottomTab === 'usd' || currentScreen === 'usd' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px]">سعر الصرف</span>
        </button>

        {/* Tab 3: العملات (أسعار العملات الأجنبية) */}
        <button
          type="button"
          onClick={() => handleTabChange('currencies')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1 transition cursor-pointer active:scale-95 ${
            activeBottomTab === 'currencies' || currentScreen === 'currencies' 
              ? 'text-[#004d2e] font-black' 
              : 'text-slate-400 hover:text-slate-600 font-bold'
          }`}
        >
          <Coins className={`w-5 h-5 ${activeBottomTab === 'currencies' || currentScreen === 'currencies' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px]">العملات</span>
        </button>

        {/* Tab 4: شاشة العرض (شاشة العرض المرتبة للموبايل) */}
        <button
          type="button"
          onClick={() => handleTabChange('display')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1 transition cursor-pointer active:scale-95 ${
            activeBottomTab === 'display' || currentScreen === 'display' 
              ? 'text-[#004d2e] font-black' 
              : 'text-slate-400 hover:text-slate-600 font-bold'
          }`}
        >
          <Monitor className={`w-5 h-5 ${activeBottomTab === 'display' || currentScreen === 'display' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px]">شاشة العرض</span>
        </button>

        {/* Tab 5: المزيد (More Drawer) */}
        <button
          type="button"
          onClick={() => handleTabChange('more')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1 transition cursor-pointer active:scale-95 ${
            isMoreDrawerOpen ? 'text-[#004d2e] font-black' : 'text-slate-400 hover:text-slate-600 font-bold'
          }`}
        >
          <MoreHorizontal className="w-5 h-5" />
          <span className="text-[10px]">المزيد</span>
        </button>

      </nav>

      {/* ========================================================================= */}
      {/* 4. "المزيد" DRAWER MODAL                                                   */}
      {/* ========================================================================= */}
      {isMoreDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex flex-col justify-end p-0 animate-in fade-in duration-200">
          <div 
            onClick={() => setIsMoreDrawerOpen(false)}
            className="flex-1"
          />
          <div className="bg-white rounded-t-3xl p-5 border-t border-slate-200 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
            
            {/* Drawer Handle & Header */}
            <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto mb-2" />
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#004d2e]/10 text-[#004d2e] flex items-center justify-center">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-slate-800">{currentUser?.fullName || currentUser?.username || 'مدير النظام'}</h3>
                  <p className="text-[10px] text-slate-400 font-bold">{shopInfo.name}</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setIsMoreDrawerOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Actions List */}
            <div className="space-y-1.5 text-xs font-bold text-slate-700">
              
              {/* Financial Calculator */}
              <div 
                onClick={() => { setIsMoreDrawerOpen(false); onOpenCalculator(); }}
                className="p-3 bg-slate-50 hover:bg-slate-100 rounded-xl flex items-center justify-between cursor-pointer transition active:scale-98"
              >
                <div className="flex items-center gap-2.5">
                  <Calculator className="w-4 h-4 text-emerald-600" />
                  <span>حاسبة التحويل المالي المباشرة</span>
                </div>
                <ChevronLeft className="w-4 h-4 text-slate-400" />
              </div>

              {/* Poster Export */}
              <div 
                onClick={() => { setIsMoreDrawerOpen(false); onOpenPoster(); }}
                className="p-3 bg-slate-50 hover:bg-slate-100 rounded-xl flex items-center justify-between cursor-pointer transition active:scale-98"
              >
                <div className="flex items-center gap-2.5">
                  <ImageIcon className="w-4 h-4 text-blue-600" />
                  <span>تصدير بوستر أسعار العملات (صورة)</span>
                </div>
                <ChevronLeft className="w-4 h-4 text-slate-400" />
              </div>

              {/* Toggle Desktop View */}
              {onToggleDesktopMode && (
                <div 
                  onClick={() => { setIsMoreDrawerOpen(false); onToggleDesktopMode(); }}
                  className="p-3 bg-slate-50 hover:bg-slate-100 rounded-xl flex items-center justify-between cursor-pointer transition active:scale-98"
                >
                  <div className="flex items-center gap-2.5">
                    <Monitor className="w-4 h-4 text-purple-600" />
                    <span>التبديل إلى عرض الحاسبة (Desktop Mode)</span>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-slate-400" />
                </div>
              )}

              {/* View TV Live Board */}
              <div 
                onClick={() => { setIsMoreDrawerOpen(false); onBackToDisplay(); }}
                className="p-3 bg-emerald-50 text-emerald-800 rounded-xl flex items-center justify-between cursor-pointer transition active:scale-98"
              >
                <div className="flex items-center gap-2.5">
                  <Home className="w-4 h-4 text-emerald-600" />
                  <span>فتح شاشة العرض الحية الرئيسية</span>
                </div>
                <ChevronLeft className="w-4 h-4 text-emerald-600" />
              </div>

              {/* Logout */}
              <div 
                onClick={() => { setIsMoreDrawerOpen(false); onLogout(); }}
                className="p-3 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-xl flex items-center justify-between cursor-pointer transition active:scale-98"
              >
                <div className="flex items-center gap-2.5">
                  <LogOut className="w-4 h-4 text-rose-600" />
                  <span>تسجيل الخروج</span>
                </div>
                <ChevronLeft className="w-4 h-4 text-rose-400" />
              </div>

            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. EDIT CURRENCY MODAL (INLINE POPUP)                                      */}
      {/* ========================================================================= */}
      {editingCurrency && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-5 w-full max-w-sm border border-slate-200 shadow-2xl space-y-4">
            
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <FlagIcon code={editingCurrency.code} className="w-6 h-4.5 rounded shadow-2xs object-cover" />
                <h3 className="text-sm font-black text-slate-900">{editingCurrency.nameAr} ({editingCurrency.code})</h3>
              </div>
              <button onClick={() => setEditingCurrency(null)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">سعر الشراء (د.ع)</label>
                <input 
                  type="text"
                  inputMode="decimal"
                  value={mobileBuyStr}
                  onChange={e => setMobileBuyStr(e.target.value)}
                  placeholder="مثال: 0.000000015 أو 154000"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm font-black font-mono text-emerald-700 dir-ltr text-left"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">سعر البيع (د.ع)</label>
                <input 
                  type="text"
                  inputMode="decimal"
                  value={mobileSellStr}
                  onChange={e => setMobileSellStr(e.target.value)}
                  placeholder="مثال: 0.000000015 أو 154500"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm font-black font-mono text-rose-600 dir-ltr text-left"
                />
              </div>

              <div className="flex items-center justify-between p-2 bg-slate-50 rounded-xl">
                <span className="text-xs font-bold text-slate-700">تفعيل العملة في الشاشة</span>
                <input 
                  type="checkbox"
                  checked={editingCurrency.enabled !== false}
                  onChange={e => setEditingCurrency({ ...editingCurrency, enabled: e.target.checked })}
                  className="w-4 h-4 accent-emerald-600"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  const bVal = parseFloat(mobileBuyStr) || 0;
                  const sVal = parseFloat(mobileSellStr) || 0;
                  const updatedItem: CurrencyItem = {
                    ...editingCurrency,
                    buyPrice: bVal,
                    sellPrice: sVal
                  };
                  const updated = currencies.map(c => c.id === editingCurrency.id ? updatedItem : c);
                  setCurrencies(updated);
                  setEditingCurrency(null);
                  addHistoryLog('تعديل سعر عملة', `تم تعديل أسعار ${updatedItem.nameAr}: شراء ${formatPreciseNumber(bVal)} - بيع ${formatPreciseNumber(sVal)}`);
                  await onSaveSuccess(`تم تحديث سعر ${updatedItem.nameAr} بنجاح ✅`, { currencies: updated });
                }}
                className="flex-1 bg-[#004d2e] hover:bg-[#003822] text-white py-2.5 rounded-xl font-black text-xs shadow-md transition active:scale-95"
              >
                حفظ التعديل
              </button>
              <button
                type="button"
                onClick={() => setEditingCurrency(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl"
              >
                إلغاء
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. ADD CURRENCY MODAL                                                     */}
      {/* ========================================================================= */}
      <AddCurrencyModal
        isOpen={isAddCurrencyModalOpen}
        onClose={() => setIsAddCurrencyModalOpen(false)}
        existingCurrencies={currencies}
        currencies={currencies}
        usdRateData={usdData}
        setCurrencies={setCurrencies}
        onAddCurrency={async (newCurrency) => {
          const updated = [...currencies, newCurrency];
          setCurrencies(updated);
          setIsAddCurrencyModalOpen(false);
          addHistoryLog('إضافة عملة جديدة', `تمت إضافة عملة ${newCurrency.nameAr} (${newCurrency.code})`);
          await onSaveSuccess(`تمت إضافة عملة ${newCurrency.nameAr} بنجاح ✅`, { currencies: updated });
        }}
        onSaveSuccess={async (msg, data) => {
          setIsAddCurrencyModalOpen(false);
          await onSaveSuccess(msg, data);
        }}
      />

      {/* ========================================================================= */}
      {/* 7. ADD BRANCH MODAL                                                       */}
      {/* ========================================================================= */}
      {isAddBranchModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-5 w-full max-w-sm border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-black text-slate-800">إضافة شركة أو فرع جديد</h3>
              <button onClick={() => setIsAddBranchModalOpen(false)} className="p-1 rounded-lg text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-black text-slate-700 mb-1">اسم الفرع / الشركة</label>
              <input 
                type="text"
                value={newBranchName}
                onChange={e => setNewBranchName(e.target.value)}
                placeholder="مثال: فرع الكوفة"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <button 
                type="button"
                onClick={handleCreateBranch}
                className="flex-1 bg-[#004d2e] hover:bg-[#003822] text-white py-2.5 rounded-xl font-black text-xs shadow-md"
              >
                إنشاء الفرع
              </button>
              <button 
                type="button"
                onClick={() => setIsAddBranchModalOpen(false)}
                className="px-4 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. ADD USER MODAL                                                         */}
      {/* ========================================================================= */}
      {isAddUserModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white rounded-3xl p-5 w-full max-w-sm border border-slate-200 shadow-2xl space-y-3.5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-xs font-black text-slate-800">إضافة مستخدم وتحديد الصلاحيات</h3>
              <button onClick={() => setIsAddUserModalOpen(false)} className="p-1 rounded-lg text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-black text-slate-700 mb-0.5">الاسم الكامل</label>
              <input 
                type="text"
                value={newFullName}
                onChange={e => setNewFullName(e.target.value)}
                placeholder="مثال: علي محمد"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-black text-slate-700 mb-0.5">اسم المستخدم (Username)</label>
              <input 
                type="text"
                value={newUsername}
                onChange={e => setNewUsername(e.target.value)}
                placeholder="ali"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-black text-slate-700 mb-0.5">كلمة المرور</label>
              <input 
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="اترك فارغاً لتعيينها عند أول دخول"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-black text-slate-700 mb-0.5">نوع الحساب</label>
              <select 
                value={newUserRole}
                onChange={e => setNewUserRole(e.target.value as any)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold"
              >
                <option value="custom">كاشير / موظف صرف (صلاحيات مخصصة)</option>
                <option value="admin">مدير عام (صلاحيات كاملة)</option>
              </select>
            </div>

            {/* Custom Permissions for New User */}
            {newUserRole === 'custom' && (
              <div className="space-y-1.5 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <span className="block text-[11px] font-black text-slate-800 mb-1">العمليات المسموحة:</span>
                <label className="flex items-center justify-between p-1 hover:bg-white rounded text-xs font-bold text-slate-700 cursor-pointer">
                  <span>تعديل سعر صرف الدولار</span>
                  <input 
                    type="checkbox" 
                    checked={newUserPermissions.canEditUsd}
                    onChange={e => setNewUserPermissions({ ...newUserPermissions, canEditUsd: e.target.checked })}
                    className="accent-emerald-600 rounded"
                  />
                </label>
                <label className="flex items-center justify-between p-1 hover:bg-white rounded text-xs font-bold text-slate-700 cursor-pointer">
                  <span>تعديل العملات الأجنبية</span>
                  <input 
                    type="checkbox" 
                    checked={newUserPermissions.canEditCurrencies}
                    onChange={e => setNewUserPermissions({ ...newUserPermissions, canEditCurrencies: e.target.checked })}
                    className="accent-emerald-600 rounded"
                  />
                </label>
                <label className="flex items-center justify-between p-1 hover:bg-white rounded text-xs font-bold text-slate-700 cursor-pointer">
                  <span>تعديل بيانات الشركة والشريط</span>
                  <input 
                    type="checkbox" 
                    checked={newUserPermissions.canEditShopInfo}
                    onChange={e => setNewUserPermissions({ ...newUserPermissions, canEditShopInfo: e.target.checked })}
                    className="accent-emerald-600 rounded"
                  />
                </label>
                <label className="flex items-center justify-between p-1 hover:bg-white rounded text-xs font-bold text-slate-700 cursor-pointer">
                  <span>تخصيص الخط والمظهر</span>
                  <input 
                    type="checkbox" 
                    checked={newUserPermissions.canEditTypography}
                    onChange={e => setNewUserPermissions({ ...newUserPermissions, canEditTypography: e.target.checked })}
                    className="accent-emerald-600 rounded"
                  />
                </label>
                <label className="flex items-center justify-between p-1 hover:bg-white rounded text-xs font-bold text-slate-700 cursor-pointer">
                  <span>إدارة المستخدمين والصلاحيات</span>
                  <input 
                    type="checkbox" 
                    checked={newUserPermissions.canManageUsers}
                    onChange={e => setNewUserPermissions({ ...newUserPermissions, canManageUsers: e.target.checked })}
                    className="accent-emerald-600 rounded"
                  />
                </label>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button 
                type="button"
                onClick={handleCreateUser}
                className="flex-1 bg-[#004d2e] hover:bg-[#003822] text-white py-2.5 rounded-xl font-black text-xs shadow-md cursor-pointer"
              >
                حفظ المستخدم
              </button>
              <button 
                type="button"
                onClick={() => setIsAddUserModalOpen(false)}
                className="px-4 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 9. USER OPERATIONS & PERMISSIONS MODAL (إجراء العمليات وتعديل الصلاحيات)     */}
      {/* ========================================================================= */}
      {operatingUser && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-5 w-full max-w-sm border border-slate-200 shadow-2xl space-y-3.5 max-h-[92vh] overflow-y-auto">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b pb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-slate-800">إجراء العمليات وتعديل الصلاحيات</h3>
                  <p className="text-[10px] text-slate-400 font-mono truncate">@{operatingUser.username}</p>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => setOperatingUser(null)} 
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Inputs: Full Name & Username */}
            <div className="space-y-2">
              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-0.5">الاسم الكامل</label>
                <input 
                  type="text"
                  value={opFullName}
                  onChange={e => setOpFullName(e.target.value)}
                  placeholder="الاسم الكامل"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-0.5">اسم الدخول (Username)</label>
                <input 
                  type="text"
                  value={opUsername}
                  onChange={e => setOpUsername(e.target.value)}
                  placeholder="اسم المستخدم"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-0.5">كلمة المرور الجديدة</label>
                <input 
                  type="password"
                  value={opPassword}
                  onChange={e => setOpPassword(e.target.value)}
                  placeholder="اترك فارغاً للإبقاء على الحالية"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-800"
                />
              </div>
            </div>

            {/* Role Switcher */}
            <div>
              <label className="block text-[11px] font-black text-slate-700 mb-1">نوع الحساب والصلاحيات</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOpRole('custom');
                  }}
                  className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                    opRole === 'custom' 
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-800 font-black shadow-2xs' 
                      : 'bg-slate-50 border-slate-200 text-slate-600 font-bold'
                  }`}
                >
                  <span className="text-xs">كاشير / موظف</span>
                  <div className="text-[9px] text-slate-400 mt-0.5">صلاحيات مخصصة</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpRole('admin');
                  }}
                  className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                    opRole === 'admin' 
                      ? 'bg-purple-50 border-purple-600 text-purple-800 font-black shadow-2xs' 
                      : 'bg-slate-50 border-slate-200 text-slate-600 font-bold'
                  }`}
                >
                  <span className="text-xs">مدير عام</span>
                  <div className="text-[9px] text-slate-400 mt-0.5">كامل الصلاحيات</div>
                </button>
              </div>
            </div>

            {/* Permissions Checkbox Matrix */}
            {opRole === 'custom' ? (
              <div className="space-y-1.5 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                  <span className="text-[11px] font-black text-slate-800">قائمة العمليات المسموحة:</span>
                  <span className="text-[9px] text-emerald-700 font-bold">حدد الصلاحيات</span>
                </div>

                {/* 1. canEditUsd */}
                <label className="flex items-center justify-between p-1.5 hover:bg-white rounded-lg transition cursor-pointer">
                  <span className="text-xs font-bold text-slate-700">تعديل سعر صرف الدولار</span>
                  <input 
                    type="checkbox"
                    checked={opPermissions.canEditUsd}
                    onChange={e => setOpPermissions({ ...opPermissions, canEditUsd: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                {/* 2. canEditCurrencies */}
                <label className="flex items-center justify-between p-1.5 hover:bg-white rounded-lg transition cursor-pointer">
                  <span className="text-xs font-bold text-slate-700">تعديل العملات الأجنبية</span>
                  <input 
                    type="checkbox"
                    checked={opPermissions.canEditCurrencies}
                    onChange={e => setOpPermissions({ ...opPermissions, canEditCurrencies: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                {/* 3. canEditShopInfo */}
                <label className="flex items-center justify-between p-1.5 hover:bg-white rounded-lg transition cursor-pointer">
                  <span className="text-xs font-bold text-slate-700">تعديل بيانات الشركة والشريط</span>
                  <input 
                    type="checkbox"
                    checked={opPermissions.canEditShopInfo}
                    onChange={e => setOpPermissions({ ...opPermissions, canEditShopInfo: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                {/* 4. canEditTypography */}
                <label className="flex items-center justify-between p-1.5 hover:bg-white rounded-lg transition cursor-pointer">
                  <span className="text-xs font-bold text-slate-700">تخصيص الخط والمظهر</span>
                  <input 
                    type="checkbox"
                    checked={opPermissions.canEditTypography}
                    onChange={e => setOpPermissions({ ...opPermissions, canEditTypography: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                {/* 5. canManageUsers */}
                <label className="flex items-center justify-between p-1.5 hover:bg-white rounded-lg transition cursor-pointer">
                  <span className="text-xs font-bold text-slate-700">إدارة المستخدمين والصلاحيات</span>
                  <input 
                    type="checkbox"
                    checked={opPermissions.canManageUsers}
                    onChange={e => setOpPermissions({ ...opPermissions, canManageUsers: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                {/* 6. canViewLogs */}
                <label className="flex items-center justify-between p-1.5 hover:bg-white rounded-lg transition cursor-pointer">
                  <span className="text-xs font-bold text-slate-700">عرض سجل التعديلات</span>
                  <input 
                    type="checkbox"
                    checked={opPermissions.canViewLogs}
                    onChange={e => setOpPermissions({ ...opPermissions, canViewLogs: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                {/* Presets */}
                <div className="pt-2 border-t border-slate-200 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOpPermissions({
                        canEditUsd: true,
                        canEditCurrencies: false,
                        canEditShopInfo: false,
                        canEditTypography: false,
                        canManageUsers: false,
                        canViewLogs: true
                      });
                    }}
                    className="flex-1 py-1 bg-white border border-slate-200 rounded-md text-[9px] font-black text-slate-600 hover:bg-slate-100"
                  >
                    دولار فقط
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpPermissions({
                        canEditUsd: true,
                        canEditCurrencies: true,
                        canEditShopInfo: false,
                        canEditTypography: false,
                        canManageUsers: false,
                        canViewLogs: true
                      });
                    }}
                    className="flex-1 py-1 bg-white border border-slate-200 rounded-md text-[9px] font-black text-slate-600 hover:bg-slate-100"
                  >
                    جميع الأسعار
                  </button>
                </div>

              </div>
            ) : (
              <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-center text-xs font-bold text-purple-900">
                ✅ المدير العام يمتلك حق الوصول وإجراء جميع العمليات والصلاحيات بالكامل.
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-2 pt-1">
              <button 
                type="button"
                onClick={handleSaveUserOperations}
                className="w-full bg-[#004d2e] hover:bg-[#003822] text-white py-2.5 rounded-xl font-black text-xs shadow-md transition active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>حفظ التعديلات والصلاحيات</span>
              </button>

              <div className="flex items-center gap-2">
                <button 
                  type="button"
                  onClick={() => handleDeleteUser(operatingUser)}
                  className="flex-1 bg-rose-50 hover:bg-rose-100 text-rose-700 py-2 rounded-xl font-black text-[11px] border border-rose-200 transition active:scale-98 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف المستخدم</span>
                </button>
                <button 
                  type="button"
                  onClick={() => setOperatingUser(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl font-bold text-[11px] cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      </div>
    </div>
  );
};
