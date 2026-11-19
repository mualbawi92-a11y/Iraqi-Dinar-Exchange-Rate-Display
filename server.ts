import express from "express";
import path from "path";
import fs from "fs";
import http from "http";
import https from "https";
import crypto from "crypto";
import os from "os";
import net from "net";
import dgram from "dgram";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
import AdmZip from "adm-zip";
import { generateProductKey, validateProductKey, calculateTrialStatus } from "./src/utils/licenseEngine";

const getDirname = () => {
  if (typeof __dirname !== 'undefined') {
    return __dirname;
  }
  try {
    if (typeof import.meta !== 'undefined' && import.meta && import.meta.url) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch (e) {}
  return process.cwd();
};

const _dirname = getDirname();

// Initial standard data for fresh installation
const defaultUsdData = {
  buy100: 167000,
  sell100: 168000,
  officialRate100: 132000,
  trend: 'stable',
  lastUpdated: new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }),
  notes: 'أسعار البورصة المباشرة',
  unitMode: '100usd',
};

const defaultShopInfo = {
  name: 'شركة عطاء الغري للصرافة',
  subTitle: 'أسعار الصرف والعملات الأجنبية المباشرة',
  phone: '0770 123 4567 | 0780 987 6543',
  location: 'النجف الأشرف - شارع الصادق',
  tickerText: 'ملاحظة: الأسعار متغيرة بحسب حركة البورصة المحلية والأنباء الاقتصادية. يرجى التأكد عند إجراء التحويل.',
  logoIcon: 'Building2',
  showOfficialRate: false,
  showTicker: true,
  showGoldSection: false,
  pinCode: '1234',
  tickerSpeedSeconds: 55,
  fontFamily: 'cairo',
  fontSize: 'normal',
  fontSizePx: 16,
  fontWeight: 'bold',
  theme: 'black',
};

const defaultCurrencies = [
  {
    id: 'eur',
    code: 'EUR',
    nameAr: 'اليورو',
    nameEn: 'Euro',
    flag: '🇪🇺',
    buyPrice: 164780,
    sellPrice: 166860,
    buyPriceUsd: 107,
    sellPriceUsd: 108,
    priceCalculationMode: 'usd_rate',
    unit: 100,
    unitNameAr: '100 يورو',
    trend: 'stable',
    lastUpdated: '10:30 ص',
    enabled: true,
  },
  {
    id: 'try',
    code: 'TRY',
    nameAr: 'ليرة تركي',
    nameEn: 'Turkish Lira',
    flag: '🇹🇷',
    buyPrice: 3850,
    sellPrice: 4100,
    buyPriceUsd: 2.5,
    sellPriceUsd: 2.65,
    priceCalculationMode: 'usd_rate',
    unit: 100,
    unitNameAr: '100 ليرة',
    trend: 'stable',
    lastUpdated: '10:30 ص',
    enabled: true,
  },
  {
    id: 'aed',
    code: 'AED',
    nameAr: 'درهم اماراتي',
    nameEn: 'UAE Dirham',
    flag: '🇦🇪',
    buyPrice: 41580,
    sellPrice: 42024,
    buyPriceUsd: 27,
    sellPriceUsd: 27.2,
    priceCalculationMode: 'usd_rate',
    unit: 100,
    unitNameAr: '100 درهم',
    trend: 'stable',
    lastUpdated: '10:00 ص',
    enabled: true,
  },
  {
    id: 'aud',
    code: 'AUD',
    nameAr: 'دولار استرالي',
    nameEn: 'Australian Dollar',
    flag: '🇦🇺',
    buyPrice: 97790,
    sellPrice: 99650,
    buyPriceUsd: 63.5,
    sellPriceUsd: 64.5,
    priceCalculationMode: 'usd_rate',
    unit: 100,
    unitNameAr: '100 دولار استرالي',
    trend: 'stable',
    lastUpdated: '10:00 ص',
    enabled: true,
  },
  {
    id: 'cad',
    code: 'CAD',
    nameAr: 'دولار كندي',
    nameEn: 'Canadian Dollar',
    flag: '🇨🇦',
    buyPrice: 108000,
    sellPrice: 110000,
    buyPriceUsd: 70,
    sellPriceUsd: 71.2,
    priceCalculationMode: 'usd_rate',
    unit: 100,
    unitNameAr: '100 دولار كندي',
    trend: 'stable',
    lastUpdated: '10:00 ص',
    enabled: true,
  },
  {
    id: 'gbp',
    code: 'GBP',
    nameAr: 'جنيه استرليني',
    nameEn: 'British Pound',
    flag: '🇬🇧',
    buyPrice: 194000,
    sellPrice: 196500,
    buyPriceUsd: 126,
    sellPriceUsd: 127.5,
    priceCalculationMode: 'usd_rate',
    unit: 100,
    unitNameAr: '100 باوند',
    trend: 'stable',
    lastUpdated: '10:00 ص',
    enabled: true,
  },
  {
    id: 'sar',
    code: 'SAR',
    nameAr: 'ريال سعودي',
    nameEn: 'Saudi Riyal',
    flag: '🇸🇦',
    buyPrice: 40800,
    sellPrice: 41300,
    buyPriceUsd: 26.5,
    sellPriceUsd: 26.8,
    priceCalculationMode: 'usd_rate',
    unit: 100,
    unitNameAr: '100 ريال',
    trend: 'stable',
    lastUpdated: '09:45 ص',
    enabled: true,
  },
  {
    id: 'kwd',
    code: 'KWD',
    nameAr: 'دينار كويتي',
    nameEn: 'Kuwaiti Dinar',
    flag: '🇰🇼',
    buyPrice: 4950,
    sellPrice: 5050,
    buyPriceUsd: 3.22,
    sellPriceUsd: 3.28,
    priceCalculationMode: 'iqd_direct',
    unit: 1,
    unitNameAr: '1 دينار كويتي',
    trend: 'stable',
    lastUpdated: '09:45 ص',
    enabled: true,
  },
  {
    id: 'jod',
    code: 'JOD',
    nameAr: 'دينار اردني',
    nameEn: 'Jordanian Dinar',
    flag: '🇯🇴',
    buyPrice: 2140,
    sellPrice: 2180,
    buyPriceUsd: 1.39,
    sellPriceUsd: 1.41,
    priceCalculationMode: 'iqd_direct',
    unit: 1,
    unitNameAr: '1 دينار اردني',
    trend: 'stable',
    lastUpdated: '09:45 ص',
    enabled: true,
  },
  {
    id: 'irr',
    code: 'IRR',
    nameAr: 'تومان ايراني',
    nameEn: 'Iranian Toman',
    flag: '🇮🇷',
    buyPrice: 1650,
    sellPrice: 1750,
    buyPriceUsd: 1.07,
    sellPriceUsd: 1.13,
    priceCalculationMode: 'iqd_direct',
    unit: 100000,
    unitNameAr: '100 الف تومان',
    trend: 'stable',
    lastUpdated: '09:30 ص',
    enabled: true,
  },
  {
    id: 'syp',
    code: 'SYP',
    nameAr: 'ليرة سورية',
    nameEn: 'Syrian Pound',
    flag: '🇸🇾',
    buyPrice: 95,
    sellPrice: 105,
    buyPriceUsd: 0.06,
    sellPriceUsd: 0.07,
    priceCalculationMode: 'iqd_direct',
    unit: 1000,
    unitNameAr: '1000 ليرة سورية',
    trend: 'stable',
    lastUpdated: '09:30 ص',
    enabled: true,
  },
  {
    id: 'chf',
    code: 'CHF',
    nameAr: 'فرنك سويسري',
    nameEn: 'Swiss Franc',
    flag: '🇨🇭',
    buyPrice: 172000,
    sellPrice: 174500,
    buyPriceUsd: 111.5,
    sellPriceUsd: 113,
    priceCalculationMode: 'usd_rate',
    unit: 100,
    unitNameAr: '100 فرنك',
    trend: 'stable',
    lastUpdated: '09:30 ص',
    enabled: true,
  }
];

const defaultHistoryLogs = [
  {
    id: '1',
    timestamp: new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }),
    title: 'افتتاح قاعدة البيانات',
    detail: 'تم إنشاء قاعدة بيانات الأسعار وسيرفر التخزين المحلي بنجاح.',
  }
];

const defaultUsers = [
  {
    id: 'user-admin',
    username: 'admin',
    fullName: 'المدير العام (مسؤول النظام)',
    password: 'admin',
    mustChangePassword: false,
    role: 'admin',
    permissions: {
      canEditUsd: true,
      canEditCurrencies: true,
      canEditShopInfo: true,
      canEditTypography: true,
      canManageUsers: true,
      canViewLogs: true,
    },
    createdAt: '2025-01-01',
  },
  {
    id: 'user-cashier',
    username: 'cashier',
    fullName: 'مسؤول الصرف والكاشير',
    password: '',
    mustChangePassword: true,
    role: 'custom',
    permissions: {
      canEditUsd: true,
      canEditCurrencies: false,
      canEditShopInfo: false,
      canEditTypography: false,
      canManageUsers: false,
      canViewLogs: true,
    },
    createdAt: '2025-01-01',
  },
];

// Determine central application root and data directory
const getAppRoot = () => {
  if (process.env.ATAA_APP_ROOT) return process.env.ATAA_APP_ROOT;
  // If running from inside dist/server.cjs, parent folder is the installation folder
  const normalized = _dirname.replace(/\\/g, '/');
  if (normalized.endsWith('/dist') || normalized.endsWith('dist')) {
    return path.resolve(_dirname, '..');
  }
  if (fs.existsSync(path.join(_dirname, '..', 'dist'))) {
    return path.resolve(_dirname, '..');
  }
  return _dirname || process.cwd();
};
const APP_ROOT = getAppRoot();
const DATA_DIR = path.join(APP_ROOT, 'data');
const DATABASE_FILE = path.join(DATA_DIR, 'exchange_rates_database.json');

// Persistent state holder
let currentState: any = {
  usdData: defaultUsdData,
  currencies: defaultCurrencies,
  shopInfo: defaultShopInfo,
  historyLogs: defaultHistoryLogs,
  users: defaultUsers,
  lastUpdated: new Date().toISOString(),
  lastUpdatedTimestamp: Date.now(),
  version: 100
};

// Automatic Database Initialization on Server Boot
function initServerDatabase() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        console.log(`[Database] Auto-created data directory at: ${DATA_DIR}`);
      } catch (mkdirErr) {
        console.warn(`[Database] Could not create DATA_DIR at ${DATA_DIR}, falling back to cwd:`, mkdirErr);
      }
    }

    // Check primary database file first, with fallback check in relative data folder
    const candidateFiles = [
      DATABASE_FILE,
      path.join(process.cwd(), 'data', 'exchange_rates_database.json'),
      path.join(_dirname, 'data', 'exchange_rates_database.json'),
      path.join(_dirname, '..', 'data', 'exchange_rates_database.json')
    ];

    let loadedData: any = null;
    for (const filePath of candidateFiles) {
      if (fs.existsSync(filePath)) {
        try {
          const raw = fs.readFileSync(filePath, 'utf-8');
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            loadedData = parsed;
            console.log(`[Database] Loaded existing database state from: ${filePath}`);
            break;
          }
        } catch {
          // try next candidate
        }
      }
    }

    if (loadedData && typeof loadedData === 'object') {
      currentState = {
        ...currentState,
        ...loadedData,
        usdData: loadedData.usdData || currentState.usdData,
        currencies: Array.isArray(loadedData.currencies) ? loadedData.currencies : currentState.currencies,
        shopInfo: loadedData.shopInfo ? { ...currentState.shopInfo, ...loadedData.shopInfo } : currentState.shopInfo,
        historyLogs: Array.isArray(loadedData.historyLogs) ? loadedData.historyLogs : currentState.historyLogs,
        users: Array.isArray(loadedData.users) && loadedData.users.length > 0 ? loadedData.users : (currentState.users || defaultUsers),
        lastUpdatedTimestamp: loadedData.lastUpdatedTimestamp || Date.now(),
        version: Math.max(loadedData.version || 100, 100)
      };
    } else {
      console.log(`[Database] Initializing brand new server database file at: ${DATABASE_FILE}`);
    }

    // If uploads/ads directory has uploaded ads and adsConfig has 0 ads, auto-populate from disk
    try {
      const adsDir = path.join(APP_ROOT, 'public', 'uploads', 'ads');
      if (fs.existsSync(adsDir)) {
        const files = fs.readdirSync(adsDir).filter(f => !f.startsWith('.'));
        if (files.length > 0 && (!currentState.shopInfo?.adsConfig || !currentState.shopInfo.adsConfig.ads || currentState.shopInfo.adsConfig.ads.length === 0)) {
          const defaultAds = files.map((filename, idx) => {
            const ext = path.extname(filename).toLowerCase();
            const isVideo = ext === '.mp4' || ext === '.webm' || ext === '.mov';
            return {
              id: 'ad_' + (Date.now() - (idx * 1000)),
              title: isVideo ? 'إعلان فيديو شركة عطاء الغري' : 'إعلان صورة تجاري',
              type: isVideo ? 'video' : 'image',
              url: `/uploads/ads/${filename}`,
              durationSeconds: isVideo ? 0 : 15,
              fitMode: 'cover',
              enabled: true,
              createdAt: '2026/11/12',
            };
          });
          currentState.shopInfo = {
            ...currentState.shopInfo,
            adsConfig: {
              enabled: true,
              intervalMinutes: 10,
              intervalSeconds: 600,
              playOrder: 'sequential',
              ads: defaultAds,
            }
          };
          console.log(`[Database] Auto-linked ${defaultAds.length} existing ad file(s) from disk into adsConfig!`);
        }
      }
    } catch (adSeedErr) {
      console.warn('[Database] Ad media auto-link warning:', adSeedErr);
    }

    // Persist to central file
    saveStateToDisk();
  } catch (err) {
    console.error('[Database] Error during automatic database initialization:', err);
    saveStateToDisk();
  }
}

// ONE SERVER = ONE LIVE STATE (data/exchange_rates_database.json)
function saveStateToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const jsonStr = JSON.stringify(currentState, null, 2);
    fs.writeFileSync(DATABASE_FILE, jsonStr, 'utf-8');
  } catch (e) {
    console.error('[Database] Failed to write database state to disk:', e);
  }
}

// Initialize database immediately
initServerDatabase();

async function startServer() {
  const app = express();
  const isCjsBundle = typeof __filename !== 'undefined' && __filename.endsWith('.cjs');
  const isDev = !isCjsBundle && process.env.NODE_ENV !== 'production';
  // Dev server must run on port 3000 per AI Studio runtime environment requirements
  const PORT = isDev ? 3000 : parseInt(process.env.PORT || "3000", 10);

  // Dynamic SSL loader & live HTTPS handler for dual-protocol port 8844
  const loadSslServerOptions = (): https.ServerOptions | null => {
    const searchDirs = [
      path.join(APP_ROOT, 'certs'),
      path.join(process.cwd(), 'certs'),
      path.join(APP_ROOT, 'ssl'),
      APP_ROOT,
      process.cwd()
    ];

    const findFileInDirs = (names: string[]): string | null => {
      for (const dir of searchDirs) {
        for (const name of names) {
          const p = path.join(dir, name);
          if (fs.existsSync(p)) return p;
        }
      }
      return null;
    };

    const findByExt = (exts: string[], excludeKeywords: string[] = []): string | null => {
      for (const dir of searchDirs) {
        if (fs.existsSync(dir)) {
          try {
            const files = fs.readdirSync(dir);
            const match = files.find(f => {
              const ext = path.extname(f).toLowerCase();
              const lower = f.toLowerCase();
              return exts.includes(ext) && !excludeKeywords.some(kw => lower.includes(kw));
            });
            if (match) return path.join(dir, match);
          } catch (e) {}
        }
      }
      return null;
    };

    const pfxPath = process.env.PFX_PATH || findFileInDirs(['ataarates_net.pfx', 'server.pfx', 'cert.pfx']) || findByExt(['.pfx', '.p12']);
    const pfxPassword = process.env.PFX_PASSWORD || '';
    const certPath = process.env.SSL_CERT_PATH || findFileInDirs(['ataarates_net.crt', 'server.crt', 'certificate.crt', 'cert.crt']) || findByExt(['.crt', '.pem', '.cer'], ['ca-bundle', 'chain', 'intermediate']);
    const keyPath = process.env.SSL_KEY_PATH || findFileInDirs(['ataarates_net.key', 'server.key', 'private.key']) || findByExt(['.key']);
    const caPath = process.env.SSL_CA_PATH || findFileInDirs(['ataarates_net.ca-bundle', 'ca-bundle.crt', 'ca.crt']) || findByExt(['.ca-bundle'], []);

    if (pfxPath && fs.existsSync(pfxPath)) {
      try {
        const opts: https.ServerOptions = { pfx: fs.readFileSync(pfxPath), passphrase: pfxPassword };
        console.log(`[SSL] Successfully loaded PFX certificate from: ${pfxPath}`);
        return opts;
      } catch (e: any) {
        console.error(`[SSL Error] Failed to read PFX certificate:`, e?.message);
      }
    } else if (certPath && keyPath && fs.existsSync(certPath) && fs.existsSync(keyPath)) {
      try {
        const cert = fs.readFileSync(certPath);
        const key = fs.readFileSync(keyPath);
        const ca = caPath && fs.existsSync(caPath) ? fs.readFileSync(caPath) : undefined;
        const opts: https.ServerOptions = { cert, key, ca };
        console.log(`[SSL] Successfully loaded CRT (${certPath}) and Private Key (${keyPath})`);
        return opts;
      } catch (e: any) {
        console.error(`[SSL Error] Failed to read CRT/KEY pair:`, e?.message);
      }
    }
    return null;
  };

  let activeHttpsHandler: https.Server | null = null;
  const refreshActiveHttpsHandler = (existingOpts?: https.ServerOptions | null): https.ServerOptions | null => {
    const opts = existingOpts !== undefined ? existingOpts : loadSslServerOptions();
    if (opts) {
      try {
        const newHttps = https.createServer(opts, app);
        newHttps.on('clientError', (_err, sock) => {
          try { if (!sock.destroyed) sock.destroy(); } catch {}
        });
        activeHttpsHandler = newHttps;
      } catch (e: any) {
        console.error('[SSL] Could not create HTTPS handler:', e?.message);
        activeHttpsHandler = null;
      }
    } else {
      activeHttpsHandler = null;
    }
    return opts;
  };

  // Normalize repeated/multiple slashes in incoming request URL (e.g. //api/state -> /api/state)
  app.use((req, _res, next) => {
    if (req.url && req.url.includes('//')) {
      req.url = req.url.replace(/\/+/g, '/');
    }
    next();
  });

  // Global CORS & JSON parser with high capacity for system updates (up to 200MB)
  app.use(express.json({ limit: '200mb' }));
  app.use(express.urlencoded({ extended: true, limit: '200mb' }));
  app.use(express.raw({ type: ['application/octet-stream', 'application/zip', 'application/x-zip-compressed', 'video/*', 'image/*'], limit: '500mb' }));

  // Safe JSON & Payload size error handler to prevent HTML error responses
  app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err) {
      if (err.type === 'entity.too.large' || err.status === 413) {
        return res.status(413).json({
          success: false,
          error: 'حجم الملف المرسل في الطلب الواحد تجاوز الحد المسموح. سيتم استخدام الرفع المجزأ تلقائياً.'
        });
      }
      if (err instanceof SyntaxError && 'body' in err) {
        return res.status(400).json({
          success: false,
          error: 'صيغة البيانات المرسلة غير صالحة (JSON غير صالح).'
        });
      }
      return res.status(500).json({
        success: false,
        error: `خطأ في استقبال البيانات: ${err.message || String(err)}`
      });
    }
    next();
  });

  app.use((_req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS, PUT, DELETE, PATCH");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization, Cache-Control, Pragma, X-Client-Version, X-Filename, X-Update-Type, X-Upload-Id, X-Chunk-Index, X-Total-Chunks");
    if (_req.method === "OPTIONS") {
      return res.sendStatus(200);
    }
    next();
  });

  // Safe HTTP Proxy for HTTPS clients to connect to HTTP remote servers without Mixed Content browser blocks
  app.all("/api/proxy", async (req, res) => {
    const targetUrl = (req.query.url as string) || (req.body?.targetUrl as string);
    if (!targetUrl) {
      return res.status(400).json({ error: "Missing 'url' query parameter" });
    }

    try {
      const fetchMethod = req.method === "POST" ? "POST" : "GET";
      const fetchHeaders: Record<string, string> = {
        "Accept": "application/json, text/plain, */*",
      };

      const fetchOptions: RequestInit = {
        method: fetchMethod,
        headers: fetchHeaders,
      };

      if (fetchMethod === "POST" && req.body) {
        fetchHeaders["Content-Type"] = "application/json";
        fetchOptions.body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
      }

      const remoteRes = await fetch(targetUrl, fetchOptions);
      const contentType = remoteRes.headers.get("content-type") || "application/json";
      res.setHeader("Content-Type", contentType);
      res.setHeader("Access-Control-Allow-Origin", "*");

      const data = await remoteRes.text();
      return res.status(remoteRes.status).send(data);
    } catch (err: any) {
      return res.status(502).json({
        error: "Failed to proxy request to remote server",
        details: err?.message || String(err),
        targetUrl
      });
    }
  });

  // Branches management helpers and storage
  const BRANCHES_FILE = path.join(DATA_DIR, 'branches.json');

  interface BranchItem {
    name: string;
    slug: string;
    subtitle?: string;
    shopInfo?: any;
    createdAt?: string;
  }

  const getBranchesList = (): BranchItem[] => {
    try {
      if (fs.existsSync(BRANCHES_FILE)) {
        const content = fs.readFileSync(BRANCHES_FILE, 'utf-8');
        const parsed = JSON.parse(content);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (err) {
      console.error('Error reading branches file:', err);
    }
    return [
      {
        name: currentState.shopInfo?.name || 'الفرع الرئيسي',
        slug: 'main',
        shopInfo: currentState.shopInfo,
        createdAt: new Date().toISOString()
      }
    ];
  };

  const saveBranchesList = (list: BranchItem[]) => {
    try {
      fs.writeFileSync(BRANCHES_FILE, JSON.stringify(list, null, 2), 'utf-8');
    } catch (err) {
      console.error('Error writing branches file:', err);
    }
  };

  const generateCleanSlug = (name: string): string => {
    const lower = name.toLowerCase();
    let base = '';
    if (lower.includes('رئيسي') || lower.includes('main')) base = 'main';
    else if (lower.includes('مثنى') || lower.includes('muthanna')) base = 'muthanna';
    else if (lower.includes('كوفة') || lower.includes('kufa')) base = 'kufa';
    else if (lower.includes('نجف') || lower.includes('najaf')) base = 'najaf';
    else if (lower.includes('سلام') || lower.includes('salam')) base = 'salam';
    else if (lower.includes('امير') || lower.includes('ameer') || lower.includes('amir')) base = 'ameer';
    else if (lower.includes('غري') || lower.includes('ghari')) base = 'ghari';
    else if (lower.includes('رافدين') || lower.includes('rafidain')) base = 'rafidain';
    else if (lower.includes('نور') || lower.includes('noor')) base = 'noor';
    else if (lower.includes('قدس') || lower.includes('quds')) base = 'quds';
    else if (lower.includes('بغداد') || lower.includes('baghdad')) base = 'baghdad';
    else if (lower.includes('بصرة') || lower.includes('basra')) base = 'basra';
    else if (lower.includes('كربلاء') || lower.includes('karbala')) base = 'karbala';

    const asciiLetters = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (asciiLetters.length >= 3) {
      return asciiLetters.slice(0, 30);
    }
    const suffix = Date.now().toString().slice(-4);
    return base ? `${base}-${suffix}` : `branch-${suffix}`;
  };

  const sanitizeBranchSlug = (slug: string, fallbackName?: string): string => {
    let s = '';
    try {
      s = decodeURIComponent(String(slug || '')).trim().toLowerCase();
    } catch {
      s = String(slug || '').trim().toLowerCase();
    }
    s = s.replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 60);
    // If slug is empty, or only hyphens/underscores (like '-----')
    if (!s || s.replace(/[-_]/g, '').length === 0) {
      if (fallbackName) {
        s = generateCleanSlug(fallbackName);
      } else {
        s = 'main';
      }
    }
    // Backward compatibility for the corrupted hyphen slug
    if (s === '-----') s = 'muthanna';
    return s || 'main';
  };

  const getBranchStatePath = (slug: string) => {
    const safeSlug = sanitizeBranchSlug(slug);
    if (safeSlug === 'main') return DATABASE_FILE;
    return path.join(DATA_DIR, `exchange_rates_branch_${safeSlug}.json`);
  };

  const getBranchState = (slug: string): any => {
    const safeSlug = sanitizeBranchSlug(slug);
    if (safeSlug === 'main') {
      return currentState;
    }
    const branches = getBranchesList();
    const b = branches.find(x => x.slug === safeSlug || (safeSlug === 'muthanna' && x.slug === '-----'));

    const branchFilePath = getBranchStatePath(safeSlug);
    if (fs.existsSync(branchFilePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(branchFilePath, 'utf-8'));
        if (b && parsed.shopInfo) {
          // Guarantee that the shopInfo name on display screen matches this branch/company name
          if (!parsed.shopInfo.name || parsed.shopInfo.name === 'الفرع الرئيسي' || parsed.shopInfo.name.includes('فرع حي الامير')) {
            parsed.shopInfo.name = b.name;
          }
        }
        return parsed;
      } catch (e) {
        console.error(`Error reading branch file ${branchFilePath}:`, e);
      }
    }

    const cloned = JSON.parse(JSON.stringify(currentState));
    if (b) {
      cloned.shopInfo = {
        ...cloned.shopInfo,
        ...(b.shopInfo || {}),
        name: b.name || b.shopInfo?.name || cloned.shopInfo?.name
      };
    }
    saveBranchState(safeSlug, cloned);
    return cloned;
  };

  const saveBranchState = (slug: string, state: any) => {
    const safeSlug = sanitizeBranchSlug(slug);
    if (safeSlug === 'main') {
      currentState = state;
      saveStateToDisk();
      return;
    }
    const branchFilePath = getBranchStatePath(safeSlug);
    try {
      fs.writeFileSync(branchFilePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (e) {
      console.error(`Error writing branch file ${branchFilePath}:`, e);
    }
  };

  // Server-Sent Events (SSE) client registry for real-time push updates to TV and Mobile screens
  interface SseClient {
    res: express.Response;
    branch: string;
  }
  const sseClients = new Set<SseClient>();

  const broadcastSseUpdate = (branchSlug: string = 'main', stateToBroadcast?: any) => {
    const safeSlug = sanitizeBranchSlug(branchSlug);
    const finalState = stateToBroadcast || getBranchState(safeSlug);
    const dataStr = `data: ${JSON.stringify(finalState)}\n\n`;

    for (const client of sseClients) {
      // ONLY send to clients watching this specific branch or wildcard
      if (client.branch === safeSlug || client.branch === '*') {
        try {
          client.res.write(dataStr);
        } catch (err) {
          sseClients.delete(client);
        }
      }
    }
  };

  // Keep-alive heartbeat every 15 seconds for persistent TV screen connections
  setInterval(() => {
    for (const client of sseClients) {
      try {
        client.res.write(': heartbeat\n\n');
      } catch (err) {
        sseClients.delete(client);
      }
    }
  }, 15000);

  // SSE Stream Endpoint for TV Displays and Mobile viewers
  const handleSseStream = (req: express.Request, res: express.Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const branchSlug = sanitizeBranchSlug(String(req.query.branch || 'main'));
    const initialState = getBranchState(branchSlug);

    // Send immediate initial authoritative state on connection
    res.write(`data: ${JSON.stringify(initialState)}\n\n`);

    const clientObj: SseClient = { res, branch: branchSlug };
    sseClients.add(clientObj);

    req.on('close', () => {
      sseClients.delete(clientObj);
    });
  };

  app.get("/api/events", handleSseStream);
  app.get("/api/stream", handleSseStream);

  // =========================================================================
  // Dedicated Ad Media Upload & Static Serving Endpoint (Videos & Images)
  // Saves files permanently to disk in public/uploads/ads/ so they stream smoothly and NEVER disappear
  // =========================================================================
  const ensureUploadsDirs = () => {
    const baseUploads = path.join(APP_ROOT, 'public', 'uploads');
    const adsUploads = path.join(baseUploads, 'ads');
    if (!fs.existsSync(baseUploads)) fs.mkdirSync(baseUploads, { recursive: true });
    if (!fs.existsSync(adsUploads)) fs.mkdirSync(adsUploads, { recursive: true });
    return adsUploads;
  };

  app.use(['/uploads', '/display/uploads', '/admin/uploads'], (req, res, next) => {
    const uploadsDir = path.join(APP_ROOT, 'public', 'uploads');
    express.static(uploadsDir, {
      maxAge: '7d',
      immutable: true,
      etag: true,
      acceptRanges: true,
      setHeaders: (res, filePath) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        const lower = filePath.toLowerCase();
        if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) {
          res.setHeader('Content-Type', 'video/mp4');
        } else if (lower.endsWith('.webm')) {
          res.setHeader('Content-Type', 'video/webm');
        } else if (lower.endsWith('.mov')) {
          res.setHeader('Content-Type', 'video/quicktime');
        } else if (lower.endsWith('.mkv')) {
          res.setHeader('Content-Type', 'video/x-matroska');
        }
      }
    })(req, res, next);
  });

  // Chunked streaming upload for large 1080p HD / 4K video ads (supports raw binary OR JSON base64 chunks + query params)
  app.post("/api/upload-ad-media-chunk", (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');

    try {
      const adsDir = ensureUploadsDirs();
      const bodyObj = (!Buffer.isBuffer(req.body) && req.body && typeof req.body === 'object') ? req.body : {};
      const uploadIdRaw = String(req.query.uploadId || req.headers['x-upload-id'] || bodyObj.uploadId || '');
      const uploadId = uploadIdRaw.replace(/[^a-zA-Z0-9_-]/g, '');
      const chunkIndex = parseInt(String(req.query.chunkIndex ?? req.headers['x-chunk-index'] ?? bodyObj.chunkIndex ?? '0'), 10);
      const totalChunks = parseInt(String(req.query.totalChunks ?? req.headers['x-total-chunks'] ?? bodyObj.totalChunks ?? '1'), 10);

      if (!uploadId || isNaN(chunkIndex) || isNaN(totalChunks) || totalChunks < 1 || chunkIndex < 0 || chunkIndex >= totalChunks) {
        return res.status(400).json({ success: false, error: 'بيانات تقسيم الرفع غير صالحة' });
      }

      let chunkBuffer: Buffer | null = null;
      if (Buffer.isBuffer(req.body) && req.body.length > 0) {
        chunkBuffer = req.body;
      } else if (typeof bodyObj.data === 'string' && bodyObj.data.length > 0) {
        const commaIdx = bodyObj.data.indexOf(',');
        const cleanB64 = commaIdx >= 0 ? bodyObj.data.substring(commaIdx + 1) : bodyObj.data;
        chunkBuffer = Buffer.from(cleanB64, 'base64');
      }

      if (!chunkBuffer || chunkBuffer.length === 0) {
        return res.status(400).json({ success: false, error: 'الجزء المرسل فارغ' });
      }

      let originalName = String(req.query.filename || req.headers['x-filename'] || bodyObj.filename || 'ad_video.mp4');
      try { originalName = decodeURIComponent(originalName); } catch {}
      originalName = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
      const ext = path.extname(originalName) || '.mp4';

      const tempFilePath = path.join(adsDir, `.tmp_${uploadId}`);
      if (chunkIndex === 0) {
        fs.writeFileSync(tempFilePath, chunkBuffer);
      } else {
        fs.appendFileSync(tempFilePath, chunkBuffer);
      }

      if (chunkIndex === totalChunks - 1) {
        const uniqueName = `ad_${Date.now()}_${Math.random().toString(36).substring(2, 7)}${ext}`;
        const finalPath = path.join(adsDir, uniqueName);
        fs.renameSync(tempFilePath, finalPath);
        const finalStat = fs.statSync(finalPath);
        const publicUrl = `/uploads/ads/${uniqueName}`;
        console.log(`[Ad Chunk Upload] Completed 1080p HD media: ${publicUrl} (${finalStat.size} bytes)`);
        return res.json({
          success: true,
          completed: true,
          url: publicUrl,
          filename: uniqueName,
          size: finalStat.size,
        });
      }

      const stat = fs.statSync(tempFilePath);
      return res.json({
        success: true,
        completed: false,
        chunkIndex,
        receivedBytes: stat.size,
      });
    } catch (err: any) {
      console.error('[Ad Chunk Upload] Error:', err);
      return res.status(500).json({ success: false, error: err?.message || 'فشل رفع جزء من الفيديو' });
    }
  });

  app.post("/api/upload-ad-media", (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');

    try {
      const adsDir = ensureUploadsDirs();
      const rawHeaderName = (req.query.filename as string | undefined) || (req.headers['x-filename'] as string | undefined);
      const body = req.body || {};

      let originalName = rawHeaderName || body.filename || 'ad_media';
      try {
        originalName = decodeURIComponent(originalName);
      } catch {}
      originalName = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
      
      const ext = path.extname(originalName) || (body.type === 'video' ? '.mp4' : '.jpg');
      const uniqueName = `ad_${Date.now()}_${Math.random().toString(36).substring(2, 7)}${ext}`;
      const targetFilePath = path.join(adsDir, uniqueName);

      // 1. Raw binary buffer upload (from fetch with direct file body or application/octet-stream)
      if (Buffer.isBuffer(req.body) && req.body.length > 0) {
        fs.writeFileSync(targetFilePath, req.body);
        const publicUrl = `/uploads/ads/${uniqueName}`;
        console.log(`[Ad Media Upload] Saved raw binary file: ${publicUrl} (${req.body.length} bytes)`);
        return res.json({ success: true, url: publicUrl, filename: uniqueName, size: req.body.length });
      }

      // 2. Base64 payload upload
      const base64Data = body.data as string | undefined;
      if (base64Data && typeof base64Data === 'string') {
        const commaIdx = base64Data.indexOf(',');
        const cleanBase64 = commaIdx >= 0 ? base64Data.substring(commaIdx + 1) : base64Data;
        const fileBuffer = Buffer.from(cleanBase64, 'base64');
        fs.writeFileSync(targetFilePath, fileBuffer);
        const publicUrl = `/uploads/ads/${uniqueName}`;
        console.log(`[Ad Media Upload] Saved base64 file: ${publicUrl} (${fileBuffer.length} bytes)`);
        return res.json({ success: true, url: publicUrl, filename: uniqueName, size: fileBuffer.length });
      }

      return res.status(400).json({ success: false, error: 'No media data provided or empty file' });
    } catch (err: any) {
      console.error('[Ad Media Upload] Error saving file:', err);
      return res.status(500).json({ success: false, error: err.message || 'Failed to save media' });
    }
  });

  // Get list of existing uploaded ad media files on server
  app.get("/api/ad-media-files", (_req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const adsDir = ensureUploadsDirs();
      const files = fs.readdirSync(adsDir).filter(f => !f.startsWith('.tmp_'));
      const list = files.map(filename => {
        try {
          const filePath = path.join(adsDir, filename);
          const stat = fs.statSync(filePath);
          const ext = path.extname(filename).toLowerCase();
          const isVideo = ext === '.mp4' || ext === '.webm' || ext === '.mov' || ext === '.m4v' || ext === '.mkv';
          return {
            filename,
            url: `/uploads/ads/${filename}`,
            size: stat.size,
            mtime: stat.mtimeMs,
            type: isVideo ? 'video' : 'image',
          };
        } catch {
          return null;
        }
      }).filter(Boolean).sort((a: any, b: any) => b.mtime - a.mtime);
      return res.json({ success: true, files: list });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e.message || 'Failed to list ad files' });
    }
  });

  // Branch Management Endpoints
  app.get("/api/branches", (_req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const branches = getBranchesList();
    res.json({ success: true, branches });
  });

  app.post("/api/branches", (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const { name, slug, subtitle, shopInfo } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Branch name is required' });
    }
    const trimmedName = name.trim();
    const safeSlug = sanitizeBranchSlug(slug, trimmedName);
    const branches = getBranchesList();
    const existingIndex = branches.findIndex(b => b.slug === safeSlug);

    const effectiveShopInfo = {
      ...(shopInfo || currentState.shopInfo || {}),
      name: trimmedName,
      subTitle: (subtitle || '').trim() || (shopInfo?.subTitle) || 'أسعار الصرف والعملات الأجنبية المباشرة'
    };

    const newBranch: BranchItem = {
      name: trimmedName,
      slug: safeSlug,
      subtitle: (subtitle || '').trim(),
      shopInfo: effectiveShopInfo,
      createdAt: existingIndex >= 0 ? branches[existingIndex].createdAt : new Date().toISOString()
    };
    if (existingIndex >= 0) {
      branches[existingIndex] = newBranch;
    } else {
      branches.push(newBranch);
    }
    saveBranchesList(branches);

    const branchState = getBranchState(safeSlug);
    branchState.shopInfo = {
      ...branchState.shopInfo,
      ...effectiveShopInfo,
      name: trimmedName
    };
    saveBranchState(safeSlug, branchState);

    return res.json({ success: true, branch: newBranch, branches });
  });

  app.delete("/api/branches/:slug", (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const slug = String(req.params.slug || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!slug || slug === 'main') {
      return res.status(400).json({ success: false, error: 'Cannot delete the main branch' });
    }
    let branches = getBranchesList();
    branches = branches.filter(b => b.slug !== slug);
    saveBranchesList(branches);
    const branchFilePath = getBranchStatePath(slug);
    if (fs.existsSync(branchFilePath)) {
      try { fs.unlinkSync(branchFilePath); } catch (e) {}
    }
    return res.json({ success: true, branches });
  });

  app.post("/api/branches/apply-settings-all", (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const { shopInfo } = req.body || {};
    if (!shopInfo || typeof shopInfo !== 'object') {
      return res.status(400).json({ success: false, error: 'shopInfo settings object is required' });
    }

    const settingsToPropagate = {
      fontFamily: shopInfo.fontFamily,
      fontSize: shopInfo.fontSize,
      fontSizePx: shopInfo.fontSizePx,
      fontWeight: shopInfo.fontWeight,
      theme: shopInfo.theme,
      tickerSpeedSeconds: shopInfo.tickerSpeedSeconds,
      currencyPriceFontSizePx: shopInfo.currencyPriceFontSizePx,
      currencyPriceFontFamily: shopInfo.currencyPriceFontFamily,
      currencyPriceFontWeight: shopInfo.currencyPriceFontWeight,
      currencyNameFontSizePx: shopInfo.currencyNameFontSizePx,
      flagWidthPx: shopInfo.flagWidthPx,
      usdFlagWidthPx: shopInfo.usdFlagWidthPx,
      tableRowHeightPx: shopInfo.tableRowHeightPx,
      showOfficialRate: shopInfo.showOfficialRate,
      showTicker: shopInfo.showTicker,
      showGoldSection: shopInfo.showGoldSection,
    };

    // 1. Update currentState.shopInfo (main branch)
    currentState.shopInfo = {
      ...currentState.shopInfo,
      ...settingsToPropagate
    };
    currentState.version = (currentState.version || 0) + 1;
    currentState.lastUpdatedTimestamp = Date.now();
    currentState.lastUpdated = new Date().toISOString();
    saveStateToDisk();
    broadcastSseUpdate('main', currentState);

    // 2. Update all branches in branches.json and each branch state file
    const branches = getBranchesList();
    for (const b of branches) {
      b.shopInfo = {
        ...(b.shopInfo || {}),
        ...settingsToPropagate
      };
      const safeSlug = sanitizeBranchSlug(b.slug);
      if (safeSlug !== 'main') {
        const bState = getBranchState(safeSlug);
        bState.shopInfo = {
          ...bState.shopInfo,
          ...settingsToPropagate
        };
        bState.version = (bState.version || 0) + 1;
        bState.lastUpdatedTimestamp = Date.now();
        bState.lastUpdated = new Date().toISOString();
        saveBranchState(safeSlug, bState);
        broadcastSseUpdate(safeSlug, bState);
      }
    }
    saveBranchesList(branches);

    return res.json({ 
      success: true, 
      message: `تم تطبيق إعدادات المظهر وتباعد الأسطر على جميع الشركات والفروع (${branches.length + 1}) بنجاح!`,
      appliedSettings: settingsToPropagate
    });
  });

  app.post("/api/branches/users", (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const { userId, branches } = req.body || {};
    if (!userId) {
      return res.status(400).json({ success: false, error: 'userId is required' });
    }
    const branchList = Array.isArray(branches) ? branches : [branches || 'main'];
    if (Array.isArray(currentState.users)) {
      const user = currentState.users.find((u: any) => u.id === userId);
      if (user) {
        user.assignedBranches = branchList;
        saveStateToDisk();
      }
    }
    return res.json({ success: true, message: 'User branch permissions updated' });
  });

  // API Health check & Database Status
  app.get("/api/health", (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json({ 
      status: "ok", 
      database: "ready", 
      databasePath: DATABASE_FILE,
      clients: sseClients.size, 
      currenciesCount: currentState.currencies.length,
      version: currentState.version || 100,
      lastUpdatedTimestamp: currentState.lastUpdatedTimestamp || Date.now(),
      timestamp: new Date().toISOString() 
    });
  });

  // GET State endpoint: Single Authoritative Source of Truth for all devices
  const handleGetState = (req: express.Request, res: express.Response) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');

    const branchSlug = sanitizeBranchSlug(String(req.query.branch || 'main'));
    const state = getBranchState(branchSlug);
    res.json(state);
  };

  const stateRoutes = [
    "/api/state",
    "/api/state/",
    "/api/database",
    "/api/database/",
    "/api/db",
    "/api/db/",
    "/api/rates",
    "/api/rates/",
    "/api.php",
    "/app_storage_state.json"
  ];

  app.get(stateRoutes, handleGetState);

  // POST State endpoint: Saves updates from Admin panel to Central Server Database
  const handlePostState = (req: express.Request, res: express.Response) => {
    if (!req.body || typeof req.body !== 'object') {
      return res.status(400).json({ success: false, error: 'Invalid payload received' });
    }

    const branchSlug = sanitizeBranchSlug(String(req.query.branch || req.body?.branch || 'main'));
    let targetState = getBranchState(branchSlug);

    const { usdData, currencies, shopInfo, historyLogs, users, currencySettings } = req.body;

    // Validate and apply updates
    if (usdData && typeof usdData === 'object') {
      targetState.usdData = { ...targetState.usdData, ...usdData };
    }
    if (currencies !== undefined && Array.isArray(currencies)) {
      targetState.currencies = currencies;
    }

    // Automatically synchronize foreign currency IQD rates with the USD rate ($1 = usdRate / 100)
    const bRate = (targetState.usdData?.buy100 || 0) / 100;
    const sRate = (targetState.usdData?.sell100 || 0) / 100;
    if (Array.isArray(targetState.currencies) && bRate > 0 && sRate > 0) {
      targetState.currencies = targetState.currencies.map(c => {
        if (c.priceCalculationMode !== 'manual_iqd') {
          const rawBUsd = bRate > 0 ? (c.buyPrice / bRate) : 0;
          const rawSUsd = sRate > 0 ? (c.sellPrice / sRate) : 0;
          const bUsd = (c.buyPriceUsd !== undefined && c.buyPriceUsd > 0)
            ? c.buyPriceUsd
            : (c.buyPrice && bRate > 0 ? (rawBUsd >= 1 ? Number(rawBUsd.toFixed(4)) : Number(rawBUsd.toFixed(12))) : 0);
          const sUsd = (c.sellPriceUsd !== undefined && c.sellPriceUsd > 0)
            ? c.sellPriceUsd
            : (c.sellPrice && sRate > 0 ? (rawSUsd >= 1 ? Number(rawSUsd.toFixed(4)) : Number(rawSUsd.toFixed(12))) : 0);
          return {
            ...c,
            buyPriceUsd: bUsd,
            sellPriceUsd: sUsd,
            buyPrice: bUsd > 0 ? (bUsd >= 1 ? Math.round(bUsd * bRate) : Number((bUsd * bRate).toFixed(12))) : c.buyPrice,
            sellPrice: sUsd > 0 ? (sUsd >= 1 ? Math.round(sUsd * sRate) : Number((sUsd * sRate).toFixed(12))) : c.sellPrice,
          };
        }
        return c;
      });
    }
    if (shopInfo && typeof shopInfo === 'object') {
      targetState.shopInfo = { ...targetState.shopInfo, ...shopInfo };
      if (shopInfo.name && typeof shopInfo.name === 'string' && shopInfo.name.trim()) {
        const branches = getBranchesList();
        const bIdx = branches.findIndex(b => b.slug === branchSlug);
        if (bIdx >= 0) {
          branches[bIdx].name = shopInfo.name.trim();
          if (shopInfo.subTitle) branches[bIdx].subtitle = shopInfo.subTitle;
          branches[bIdx].shopInfo = targetState.shopInfo;
          saveBranchesList(branches);
        }
      }
    }
    if (currencySettings && typeof currencySettings === 'object') {
      targetState.currencySettings = { ...targetState.currencySettings, ...currencySettings };
    }
    if (historyLogs && Array.isArray(historyLogs)) {
      targetState.historyLogs = historyLogs;
    }
    if (users && Array.isArray(users)) {
      targetState.users = users;
      if (branchSlug !== 'main') {
        currentState.users = users;
        saveStateToDisk();
      }
    }

    // Authoritative Server-side Versioning & Timestamp
    const previousVersion = typeof targetState.version === 'number' ? targetState.version : 100;
    targetState.version = Math.max(previousVersion, 100) + 1;
    targetState.lastUpdatedTimestamp = Date.now();
    targetState.lastUpdated = new Date().toISOString();

    // Persist to disk
    saveBranchState(branchSlug, targetState);

    // Broadcast immediately to all connected display screens via SSE
    broadcastSseUpdate(branchSlug, targetState);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');

    return res.json({
      success: true,
      message: `Data successfully persisted to central server database for branch ${branchSlug}`,
      lastUpdated: targetState.lastUpdated,
      lastUpdatedTimestamp: targetState.lastUpdatedTimestamp,
      version: targetState.version,
      state: targetState
    });
  };

  app.post(stateRoutes, handlePostState);
  app.put(stateRoutes, handlePostState);

  // Download Windows EXE endpoint
  app.get("/api/download/windows-exe", (_req, res) => {
    const possiblePaths = [
      path.join(APP_ROOT, "public/downloads/ExchangeRates_System.exe"),
      path.join(APP_ROOT, "dist/downloads/ExchangeRates_System.exe")
    ];
    const exePath = possiblePaths.find(p => fs.existsSync(p));
    if (!exePath) {
      return res.status(404).json({ error: "ملف EXE غير متوفر حالياً" });
    }
    res.download(exePath, "ExchangeRates_System.exe");
  });

  // Download Windows Full Package ZIP endpoint
  app.get("/api/download/windows-package", (_req, res) => {
    const possiblePaths = [
      path.join(APP_ROOT, "public/downloads/ExchangeRates_Package.zip"),
      path.join(APP_ROOT, "dist/downloads/ExchangeRates_Package.zip")
    ];
    const zipPath = possiblePaths.find(p => fs.existsSync(p));
    if (!zipPath) {
      return res.status(404).json({ error: "حزمة البرنامج غير متوفرة حالياً" });
    }
    res.download(zipPath, "ExchangeRates_Package.zip");
  });

  // =========================================================================
  // Client Licenses & Master Admin Licensing Subsystem
  // =========================================================================
  const EXPORTED_LICENSES_FILE = path.join(DATA_DIR, 'exported_licenses.json');
  const CLIENT_LICENSE_FILE = path.join(DATA_DIR, 'client_license.json');

  interface ExportedClientLicense {
    id: string;
    companyName: string;
    clientPhone?: string;
    notes?: string;
    exportDate: string;
    version: number;
    licenseKey: string;
    trialDays: number;
    trialEndsAt: string;
    status: 'trial' | 'activated' | 'expired';
  }

  interface LocalClientLicense {
    companyName: string;
    edition: 'client' | 'master_admin';
    exportDate: string;
    firstRunDate: string;
    trialDays: number;
    isActivated: boolean;
    licenseKey?: string;
    activatedAt?: string;
  }

  const getExportedLicenses = (): ExportedClientLicense[] => {
    try {
      if (fs.existsSync(EXPORTED_LICENSES_FILE)) {
        const data = JSON.parse(fs.readFileSync(EXPORTED_LICENSES_FILE, 'utf-8'));
        if (Array.isArray(data)) return data;
      }
    } catch (e) {
      console.warn('[Licenses] Error reading exported licenses:', e);
    }
    return [];
  };

  const saveExportedLicenses = (licenses: ExportedClientLicense[]) => {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(EXPORTED_LICENSES_FILE, JSON.stringify(licenses, null, 2), 'utf-8');
    } catch (e) {
      console.error('[Licenses] Error saving exported licenses:', e);
    }
  };

  const getLocalClientLicense = (): LocalClientLicense => {
    const isCloudPlatform = Boolean(process.env.K_SERVICE || process.env.GOOGLE_CLOUD_PROJECT || process.env.AI_STUDIO_APPLET);
    try {
      if (fs.existsSync(CLIENT_LICENSE_FILE)) {
        const data = JSON.parse(fs.readFileSync(CLIENT_LICENSE_FILE, 'utf-8'));
        if (data && typeof data === 'object') {
          if (isCloudPlatform) {
            data.edition = 'master_admin';
            data.isActivated = true;
          }
          return data;
        }
      }
    } catch (e) {}

    // Default to master_admin so any server or local PC installation starts with full Master Admin capabilities!
    const defaultLic: LocalClientLicense = {
      companyName: 'عطاء الغري - الإدارة المركزية',
      edition: 'master_admin',
      exportDate: new Date().toISOString(),
      firstRunDate: new Date().toISOString(),
      trialDays: 9999,
      isActivated: true
    };

    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(CLIENT_LICENSE_FILE, JSON.stringify(defaultLic, null, 2), 'utf-8');
    } catch (e) {}

    return defaultLic;
  };

  const saveLocalClientLicense = (lic: LocalClientLicense) => {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(CLIENT_LICENSE_FILE, JSON.stringify(lic, null, 2), 'utf-8');
    } catch (e) {
      console.error('[Licenses] Error saving client license:', e);
    }
  };

  // Switch edition between master_admin and client (instant toggle for administrator)
  app.post("/api/system/license/set-edition", (req, res) => {
    try {
      const { edition } = req.body || {};
      if (!edition || (edition !== 'master_admin' && edition !== 'client')) {
        return res.status(400).json({ success: false, error: "Invalid edition. Must be 'master_admin' or 'client'" });
      }
      const localLic = getLocalClientLicense();
      localLic.edition = edition;
      if (edition === 'master_admin') {
        localLic.isActivated = true;
        localLic.trialDays = 9999;
      }
      saveLocalClientLicense(localLic);
      res.json({
        success: true,
        message: edition === 'master_admin' ? 'تم التبديل إلى وضع المدير بنجاح 👑' : 'تم التبديل إلى وضع العميل 💻',
        edition: localLic.edition,
        isAdminMaster: localLic.edition === 'master_admin'
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // System Info Endpoint
  app.get(["/api/system/info", "/api/system/info/", "/api/info", "/api/info/", "/api/version"], (_req, res) => {
    const localLic = getLocalClientLicense();
    const isPlatform = Boolean(
      process.env.K_SERVICE || 
      process.env.GOOGLE_CLOUD_PROJECT || 
      process.env.AI_STUDIO_APPLET || 
      localLic.edition === 'master_admin'
    );
    res.json({
      success: true,
      version: currentState.version || 100,
      isPlatform,
      isAdminMaster: localLic.edition === 'master_admin' || isPlatform,
      edition: localLic.edition,
      companyName: localLic.companyName,
      appRoot: APP_ROOT,
      databaseFile: DATABASE_FILE,
      databaseExists: fs.existsSync(DATABASE_FILE),
      databaseSize: fs.existsSync(DATABASE_FILE) ? fs.statSync(DATABASE_FILE).size : 0,
      nodeVersion: process.version,
      platform: process.platform,
      uptimeSeconds: Math.floor(process.uptime()),
      lastUpdated: currentState.lastUpdated,
      timestamp: new Date().toISOString()
    });
  });

  // Helper to generate a live project update ZIP bundle for OTA Cloud sync
  const generateProjectUpdateBundle = (): Buffer => {
    const zip = new AdmZip();

    // Helper to recursively add files excluding heavy directories (downloads, node_modules, etc.)
    const addDirectoryRecursively = (dir: string, zipPrefix: string) => {
      if (!fs.existsSync(dir)) return;
      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const lower = entry.name.toLowerCase();
          // Allow ATAA-Rates-TV.apk in update bundle so customer servers and TV screens receive the updated APK
          const isAtaaApk = lower === "ataa-rates-tv.apk";
          if (
            lower === "downloads" ||
            lower === "uploads" ||
            lower === "node_modules" ||
            lower === ".git" ||
            lower === "data" ||
            lower === ".vite" ||
            lower === "android_tv_app" ||
            lower === "packages" ||
            lower === "aistudio" ||
            (!isAtaaApk && lower.endsWith(".apk")) ||
            lower.endsWith(".idsig") ||
            lower.endsWith(".map") ||
            lower.endsWith(".tsbuildinfo") ||
            lower.endsWith(".wav") ||
            lower.endsWith(".zip") ||
            lower.endsWith(".exe") ||
            lower.endsWith(".tar") ||
            lower.endsWith(".tar.gz")
          ) {
            continue;
          }

          const fullPath = path.join(dir, entry.name);
          const targetZipPath = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name;

          if (entry.isDirectory()) {
            addDirectoryRecursively(fullPath, targetZipPath);
          } else {
            try {
              zip.addLocalFile(fullPath, zipPrefix);
            } catch (e) {}
          }
        }
      } catch (err) {
        console.warn(`[Bundle] Error reading directory ${dir}:`, err);
      }
    };

    // Add source and asset directories
    addDirectoryRecursively(path.join(APP_ROOT, "src"), "src");
    addDirectoryRecursively(path.join(APP_ROOT, "public"), "public");
    addDirectoryRecursively(path.join(APP_ROOT, "scripts"), "scripts");
    if (fs.existsSync(path.join(APP_ROOT, "dist"))) {
      addDirectoryRecursively(path.join(APP_ROOT, "dist"), "dist");
    }

    // Root project files to include
    const filesToInclude = [
      "index.html",
      "package.json",
      "server.ts",
      "desktop_server.ts",
      "tsconfig.json",
      "vite.config.ts",
      "web.config",
      ".env.example",
      "ATAA-Rates-TV.apk",
    ];

    try {
      const rootFiles = fs.readdirSync(APP_ROOT);
      for (const f of rootFiles) {
        if (f.endsWith(".bat") || f.endsWith(".md") || f.endsWith(".sql")) {
          filesToInclude.push(f);
        }
      }
    } catch (e) {}

    for (const f of filesToInclude) {
      const fullPath = path.join(APP_ROOT, f);
      if (fs.existsSync(fullPath) && !fs.statSync(fullPath).isDirectory()) {
        try {
          zip.addLocalFile(fullPath, "");
        } catch (err) {}
      }
    }

    // Explicitly embed fresh ATAA-Rates-TV.apk into public/, dist/, and root of the update package
    const apkCandidates = [
      path.join(APP_ROOT, "public", "ATAA-Rates-TV.apk"),
      path.join(APP_ROOT, "dist", "ATAA-Rates-TV.apk"),
      path.join(APP_ROOT, "ATAA-Rates-TV.apk"),
      path.join(process.cwd(), "public", "ATAA-Rates-TV.apk"),
      path.join(process.cwd(), "ATAA-Rates-TV.apk")
    ];
    const foundApk = apkCandidates.find(p => fs.existsSync(p));
    if (foundApk) {
      try {
        const apkBuffer = fs.readFileSync(foundApk);
        zip.addFile("public/ATAA-Rates-TV.apk", apkBuffer);
        zip.addFile("dist/ATAA-Rates-TV.apk", apkBuffer);
        zip.addFile("ATAA-Rates-TV.apk", apkBuffer);
        console.log(`[Bundle] Successfully embedded ATAA-Rates-TV.apk (${apkBuffer.length} bytes) into update package.`);
      } catch (apkErr) {
        console.warn("[Bundle] Warning embedding ATAA-Rates-TV.apk:", apkErr);
      }
    }

    // Embed master admin license so any updated device automatically becomes a Master Admin Edition
    const masterLicenseData = {
      edition: "master_admin",
      companyName: "عطاء الغري - الإدارة المركزية",
      isActivated: true,
      trialDays: 9999,
      exportDate: new Date().toISOString()
    };
    zip.addFile("data/client_license.json", Buffer.from(JSON.stringify(masterLicenseData, null, 2), "utf-8"));

    return zip.toBuffer();
  };

  // Update Package Export Endpoint (Supports export-update-package, export-package, cloud-bundle, etc.)
  app.get([
    "/api/system/export-package",
    "/api/system/export-package/",
    "/api/system/export-update-package",
    "/api/system/export-update-package/",
    "/api/system/cloud-bundle",
    "/api/system/cloud-bundle/",
    "/api/cloud-bundle",
    "/api/cloud-bundle/",
    "/api/system/download-update-package"
  ], (_req, res) => {
    try {
      const versionNum = currentState.version || 100;
      const filename = `ATAA-Rates-Update-v${versionNum}.zip`;

      let buffer: Buffer | null = null;
      try {
        buffer = generateProjectUpdateBundle();
      } catch (genErr: any) {
        console.warn("[Export Update Package] Dynamic generation error:", genErr?.message || genErr);
      }

      if (buffer && buffer.length > 0 && buffer.length < 150 * 1024 * 1024) {
        res.setHeader("Content-Type", "application/zip");
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        res.setHeader("Content-Length", buffer.length.toString());
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        return res.send(buffer);
      }

      // Static fallback if buffer exceeds 30MB or failed
      const candidateZips = [
        path.join(APP_ROOT, "public", "downloads", "exchange_rates_update.zip"),
        path.join(APP_ROOT, "dist", "downloads", "exchange_rates_update.zip"),
        path.join(process.cwd(), "public", "downloads", "exchange_rates_update.zip"),
      ];
      const staticZip = candidateZips.find(p => fs.existsSync(p));
      if (staticZip) {
        res.setHeader("Content-Type", "application/zip");
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        return res.sendFile(staticZip);
      }

      if (buffer && buffer.length > 0) {
        res.setHeader("Content-Type", "application/zip");
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        return res.send(buffer);
      }

      throw new Error("تعذر إنشاء أو العثور على حزمة التحديث");
    } catch (err: any) {
      console.error("[Export Update Package Error]:", err);
      res.status(500).json({ success: false, error: `فشل تجهيز حزمة التحديث: ${err.message}` });
    }
  });

  // Helper to inject branch/company config into APK Signing Block without breaking v2 signature
  function injectBranchConfigToApk(baseApkBuf: Buffer, configObj: any): Buffer {
    try {
      const payload = Buffer.from(JSON.stringify(configObj), 'utf8');
      const pairId = 0x71777777; // Walle channel block id
      const pairLength = 4 + payload.length; // 4 bytes ID + payload
      
      const pairBuf = Buffer.alloc(8 + 4 + payload.length);
      pairBuf.writeBigUInt64LE(BigInt(pairLength), 0);
      pairBuf.writeUInt32LE(pairId, 8);
      payload.copy(pairBuf, 12);

      const magic = Buffer.from('APK Sig Block 42');
      const eocdMagic = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
      const magicIdx = baseApkBuf.indexOf(magic);

      if (magicIdx !== -1) {
        const oldBlockSize = baseApkBuf.readBigUInt64LE(magicIdx - 8);
        const blockStart = magicIdx - Number(oldBlockSize) + 8;
        if (blockStart >= 0 && blockStart < magicIdx) {
          const newBlockSize = oldBlockSize + BigInt(pairBuf.length);

          const eocdIdx = baseApkBuf.lastIndexOf(eocdMagic);
          if (eocdIdx !== -1) {
            const oldCdOffset = baseApkBuf.readUInt32LE(eocdIdx + 16);
            const newCdOffset = oldCdOffset + pairBuf.length;

            const part1 = baseApkBuf.subarray(0, blockStart);
            const firstBlockSizeBuf = Buffer.alloc(8);
            firstBlockSizeBuf.writeBigUInt64LE(newBlockSize, 0);

            const existingPairs = baseApkBuf.subarray(blockStart + 8, magicIdx - 8);

            const secondBlockSizeBuf = Buffer.alloc(8);
            secondBlockSizeBuf.writeBigUInt64LE(newBlockSize, 0);

            const magicBuf = baseApkBuf.subarray(magicIdx, magicIdx + 16);
            const cdBuf = baseApkBuf.subarray(magicIdx + 16, eocdIdx);

            const eocdBuf = Buffer.from(baseApkBuf.subarray(eocdIdx));
            eocdBuf.writeUInt32LE(newCdOffset, 16);

            return Buffer.concat([
              part1,
              firstBlockSizeBuf,
              existingPairs,
              pairBuf,
              secondBlockSizeBuf,
              magicBuf,
              cdBuf,
              eocdBuf
            ]);
          }
        }
      }

      // If no APK Signing Block yet, synthesize one directly before the Central Directory
      const eocdIdx = baseApkBuf.lastIndexOf(eocdMagic);
      if (eocdIdx !== -1) {
        const cdOffset = baseApkBuf.readUInt32LE(eocdIdx + 16);
        if (cdOffset > 0 && cdOffset <= eocdIdx) {
          const blockSize = BigInt(pairBuf.length + 8 + 16);
          const blockSizeBuf = Buffer.alloc(8);
          blockSizeBuf.writeBigUInt64LE(blockSize, 0);

          const fullBlock = Buffer.concat([
            blockSizeBuf,
            pairBuf,
            blockSizeBuf,
            magic
          ]);

          const newCdOffset = cdOffset + fullBlock.length;
          const beforeCd = baseApkBuf.subarray(0, cdOffset);
          const cdAndEocd = Buffer.from(baseApkBuf.subarray(cdOffset));

          // Offset of EOCD within cdAndEocd is (eocdIdx - cdOffset)
          const eocdOffsetInSlice = eocdIdx - cdOffset;
          cdAndEocd.writeUInt32LE(newCdOffset, eocdOffsetInSlice + 16);

          return Buffer.concat([
            beforeCd,
            fullBlock,
            cdAndEocd
          ]);
        }
      }

      return baseApkBuf;
    } catch (err: any) {
      console.warn('[APK Customization Warning]:', err?.message);
      return baseApkBuf;
    }
  }

  // Dedicated Android TV APK Download Endpoint with Custom URL, Branch & Company Support
  app.get([
    "/api/system/download-android-tv-apk",
    "/api/system/download-android-tv-apk/",
    "/api/system/export-android-tv-apk",
    "/api/system/export-tv-apk"
  ], (req, res) => {
    try {
      const candidates = [
        path.join(APP_ROOT, 'public', 'ATAA-Rates-TV.apk'),
        path.join(APP_ROOT, 'ATAA-Rates-TV.apk'),
        path.join(process.cwd(), 'public', 'ATAA-Rates-TV.apk'),
        path.join(process.cwd(), 'ATAA-Rates-TV.apk'),
        path.join(APP_ROOT, 'dist', 'ATAA-Rates-TV.apk'),
      ];
      const found = candidates.find(p => fs.existsSync(p));
      if (!found) {
        return res.status(404).json({ success: false, error: "ملف تطبيق التلفزيون غير موجود على السيرفر" });
      }

      let rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : (typeof req.query.displayUrl === 'string' ? req.query.displayUrl.trim() : '');
      let branchSlug = typeof req.query.branch === 'string' ? req.query.branch.trim() : '';
      let branchName = typeof req.query.branchName === 'string' ? req.query.branchName.trim() : '';
      const company = typeof req.query.company === 'string' ? req.query.company.trim() : '';
      const licenseKey = typeof req.query.licenseKey === 'string' ? req.query.licenseKey.trim() : '';

      // If user provided a displayUrl, ensure proper http scheme and extract branch if present
      if (rawUrl && !rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
        rawUrl = 'http://' + rawUrl;
      }
      if (rawUrl && !branchSlug) {
        const branchMatch = rawUrl.match(/[?&]branch=([a-zA-Z0-9_-]+)/);
        if (branchMatch && branchMatch[1]) {
          branchSlug = branchMatch[1];
        }
      }
      if (branchSlug && !branchName) {
        const branches = getBranchesList();
        const foundB = branches.find(b => b.slug === branchSlug);
        if (foundB) {
          branchName = foundB.name;
        } else {
          branchName = branchSlug === 'main' ? 'الفرع الرئيسي' : ('فرع ' + branchSlug);
        }
      }

      const baseBuffer = fs.readFileSync(found);

      // If custom URL, branch or company specified, inject custom configuration into APK
      if (rawUrl || branchSlug || company || branchName) {
        const branchConfig = {
          displayUrl: rawUrl || '',
          branchSlug: branchSlug || 'main',
          branchName: branchName || (branchSlug === 'main' ? 'الفرع الرئيسي' : branchSlug),
          companyName: company || currentState.shopInfo?.name || 'شركة عطاء الغري للصرافة',
          licenseKey: licenseKey || '',
          generatedAt: new Date().toISOString()
        };

        const customizedBuf = injectBranchConfigToApk(baseBuffer, branchConfig);

        const asciiSafe = (branchSlug || 'custom').replace(/[^a-zA-Z0-9_-]/g, '_') || 'custom';
        const cleanName = (branchName || company || branchSlug || 'custom')
          .replace(/[/\\?%*:|"<>]/g, '_')
          .replace(/\s+/g, '_');
        const utf8Filename = `ATAA-Rates-TV-${cleanName}.apk`;
        const encodedFilename = encodeURIComponent(utf8Filename);

        res.setHeader("Content-Type", "application/vnd.android.package-archive");
        res.setHeader("Content-Disposition", `attachment; filename="ATAA-Rates-TV-${asciiSafe}.apk"; filename*=UTF-8''${encodedFilename}`);
        res.setHeader("Content-Length", customizedBuf.length.toString());
        res.setHeader("Cache-Control", "no-cache");
        return res.send(customizedBuf);
      }

      // Default generic master APK
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader("Content-Disposition", 'attachment; filename="ATAA-Rates-TV.apk"');
      res.setHeader("Content-Length", baseBuffer.length.toString());
      res.setHeader("Cache-Control", "no-cache");
      return res.send(baseBuffer);
    } catch (err: any) {
      console.error("[Download Android TV APK Error]:", err);
      res.status(500).json({ success: false, error: `فشل تحميل تطبيق التلفزيون: ${err.message}` });
    }
  });

  // POST endpoint to build/verify custom TV APK with user-specified Display URL
  app.post("/api/system/export-custom-tv-apk", (req, res) => {
    try {
      const candidates = [
        path.join(APP_ROOT, 'public', 'ATAA-Rates-TV.apk'),
        path.join(APP_ROOT, 'ATAA-Rates-TV.apk'),
        path.join(process.cwd(), 'public', 'ATAA-Rates-TV.apk'),
        path.join(process.cwd(), 'ATAA-Rates-TV.apk'),
        path.join(APP_ROOT, 'dist', 'ATAA-Rates-TV.apk'),
      ];
      const found = candidates.find(p => fs.existsSync(p));
      if (!found) {
        return res.status(404).json({ 
          success: false, 
          error: "ملف قالب تطبيق التلفزيون الأساسي (ATAA-Rates-TV.apk) غير موجود على السيرفر." 
        });
      }

      let { displayUrl, branchSlug, branchName, companyName } = req.body || {};
      displayUrl = typeof displayUrl === 'string' ? displayUrl.trim() : '';
      branchSlug = typeof branchSlug === 'string' ? branchSlug.trim() : '';
      branchName = typeof branchName === 'string' ? branchName.trim() : '';
      companyName = typeof companyName === 'string' ? companyName.trim() : '';

      if (displayUrl && !displayUrl.startsWith('http://') && !displayUrl.startsWith('https://')) {
        displayUrl = 'http://' + displayUrl;
      }

      if (displayUrl && !branchSlug) {
        const branchMatch = displayUrl.match(/[?&]branch=([a-zA-Z0-9_-]+)/);
        if (branchMatch && branchMatch[1]) {
          branchSlug = branchMatch[1];
        }
      }

      if (branchSlug && !branchName) {
        const branches = getBranchesList();
        const foundB = branches.find(b => b.slug === branchSlug);
        if (foundB) {
          branchName = foundB.name;
        } else {
          branchName = branchSlug === 'main' ? 'الفرع الرئيسي' : ('فرع ' + branchSlug);
        }
      }

      const branchConfig = {
        displayUrl: displayUrl || '',
        branchSlug: branchSlug || 'main',
        branchName: branchName || 'الفرع الرئيسي',
        companyName: companyName || currentState.shopInfo?.name || 'شركة عطاء الغري للصرافة',
        generatedAt: new Date().toISOString()
      };

      const baseBuffer = fs.readFileSync(found);
      const customizedBuf = injectBranchConfigToApk(baseBuffer, branchConfig);

      const cleanName = (branchName || branchSlug || 'custom')
        .replace(/[/\\?%*:|"<>]/g, '_')
        .replace(/\s+/g, '_');
      const filename = `ATAA-Rates-TV-${cleanName}.apk`;

      const downloadUrl = `/api/system/download-android-tv-apk?url=${encodeURIComponent(displayUrl)}&branch=${encodeURIComponent(branchSlug)}&branchName=${encodeURIComponent(branchName)}&company=${encodeURIComponent(companyName)}`;

      return res.json({
        success: true,
        message: "تم تجهيز وتخصيص تطبيق التلفزيون بالرابط المحدد بنجاح!",
        filename,
        size: customizedBuf.length,
        sizeFormatted: (customizedBuf.length / (1024 * 1024)).toFixed(2) + ' MB',
        downloadUrl,
        config: branchConfig
      });
    } catch (err: any) {
      console.error("[Export Custom TV APK Error]:", err);
      res.status(500).json({ success: false, error: `فشل بناء ملف APK: ${err.message}` });
    }
  });

  // Direct root download route for generic APK
  app.get("/ATAA-Rates-TV.apk", (_req, res) => {
    const candidates = [
      path.join(APP_ROOT, 'public', 'ATAA-Rates-TV.apk'),
      path.join(APP_ROOT, 'ATAA-Rates-TV.apk'),
      path.join(process.cwd(), 'public', 'ATAA-Rates-TV.apk'),
      path.join(process.cwd(), 'ATAA-Rates-TV.apk'),
      path.join(APP_ROOT, 'dist', 'ATAA-Rates-TV.apk'),
    ];
    const found = candidates.find(p => fs.existsSync(p));
    if (!found) {
      return res.status(404).send("ATAA-Rates-TV.apk not found");
    }
    const stat = fs.statSync(found);
    res.setHeader("Content-Type", "application/vnd.android.package-archive");
    res.setHeader("Content-Disposition", 'attachment; filename="ATAA-Rates-TV.apk"');
    res.setHeader("Content-Length", stat.size.toString());
    res.setHeader("Cache-Control", "no-cache");
    const stream = fs.createReadStream(found);
    stream.pipe(res);
  });

  // =========================================================================
  // Master Admin & Client Licenses Management API
  // =========================================================================

  // 0. API Discovery & Identification Endpoint (Used by Android TV to discover ATAA Rates)
  app.get(["/api/discovery", "/api/system/discovery", "/api/tv-discovery"], (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    const branches = getBranchesList().map(b => ({ slug: b.slug, name: b.name }));
    res.json({
      success: true,
      service: "ATAA_RATES",
      isAtaaRates: true,
      name: currentState.shopInfo?.name || "شركة عطاء الغري للصرافة",
      version: currentState.version || 103,
      apiStatePath: "/api/state",
      displayPath: "/display",
      branches,
      timestamp: Date.now()
    });
  });

  // 1. Get all exported client licenses
  app.get("/api/system/licenses", (_req, res) => {
    try {
      const licenses = getExportedLicenses();
      res.json({ success: true, licenses });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // 2. Export and record a new client edition with Windows-style license key
  app.post("/api/system/licenses/export-client", (req, res) => {
    try {
      const { companyName, clientPhone = "", notes = "", customKey = "", preActivated = false } = req.body || {};
      if (!companyName || !companyName.trim()) {
        return res.status(400).json({ success: false, error: "اسم الشركة أو العميل مطلوب" });
      }

      const cleanName = companyName.trim();
      const licenseKey = customKey && customKey.trim().length >= 25 
        ? customKey.trim().toUpperCase() 
        : generateProductKey(cleanName);

      const versionNum = currentState.version || 100;
      const newLicense: ExportedClientLicense = {
        id: `lic_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        companyName: cleanName,
        clientPhone: clientPhone.trim(),
        notes: notes.trim(),
        exportDate: new Date().toISOString(),
        version: versionNum,
        licenseKey,
        trialDays: 30,
        trialEndsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        status: preActivated ? "activated" : "trial"
      };

      const existing = getExportedLicenses();
      saveExportedLicenses([newLicense, ...existing]);

      console.log(`[License System] Exported new client license for: ${cleanName} (Key: ${licenseKey})`);
      res.json({
        success: true,
        message: "تم تسجيل وتصدير نسخة العميل بنجاح!",
        license: newLicense
      });
    } catch (e: any) {
      console.error("[Export Client Error]:", e);
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // 3. Update license activation status
  app.post("/api/system/licenses/update-status", (req, res) => {
    try {
      const { id, status } = req.body || {};
      if (!id || !status) {
        return res.status(400).json({ success: false, error: "المعرف والحالة مطلوبان" });
      }

      const licenses = getExportedLicenses();
      const idx = licenses.findIndex(l => l.id === id);
      if (idx === -1) {
        return res.status(404).json({ success: false, error: "سجل الترخيص غير موجود" });
      }

      licenses[idx].status = status;
      saveExportedLicenses(licenses);
      res.json({ success: true, license: licenses[idx] });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // 4. Delete license from log
  app.delete("/api/system/licenses/:id", (req, res) => {
    try {
      const { id } = req.params;
      const licenses = getExportedLicenses();
      const filtered = licenses.filter(l => l.id !== id);
      saveExportedLicenses(filtered);
      res.json({ success: true, message: "تم حذف السجل بنجاح" });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // 5. Download customized Client Setup (.exe Windows Installer)
  app.get(["/api/system/licenses/download-client-setup/:id", "/api/system/licenses/download-package/:id"], async (req, res) => {
    try {
      const { id } = req.params;
      const licenses = getExportedLicenses();
      const lic = licenses.find(l => l.id === id);
      const safeName = lic ? lic.companyName.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, "_").slice(0, 30) : "Client";
      const filename = `ATAA-Rates-Client-Setup-${safeName}.exe`;

      const candidatePaths = [
        path.join(APP_ROOT, "packages", "ATAA-Rates-Client-Setup.exe"),
        path.join(APP_ROOT, "public", "downloads", "ATAA-Rates-Client-Setup.exe"),
        path.join(APP_ROOT, "dist", "downloads", "ATAA-Rates-Client-Setup.exe"),
        path.join(APP_ROOT, "downloads", "ATAA-Rates-Client-Setup.exe"),
        path.join(APP_ROOT, "ATAA-Rates-Client-Setup.exe"),
        path.join(process.cwd(), "packages", "ATAA-Rates-Client-Setup.exe"),
        path.join(process.cwd(), "public", "downloads", "ATAA-Rates-Client-Setup.exe"),
        path.join(process.cwd(), "dist", "downloads", "ATAA-Rates-Client-Setup.exe"),
        path.join(process.cwd(), "downloads", "ATAA-Rates-Client-Setup.exe"),
        path.join(process.cwd(), "ATAA-Rates-Client-Setup.exe"),
        path.join(_dirname, "..", "packages", "ATAA-Rates-Client-Setup.exe"),
        path.join(_dirname, "..", "public", "downloads", "ATAA-Rates-Client-Setup.exe"),
        path.join(_dirname, "packages", "ATAA-Rates-Client-Setup.exe"),
        path.join(_dirname, "ATAA-Rates-Client-Setup.exe"),
      ];

      // Also check standard Windows install locations
      if (process.platform === "win32") {
        const localAppData = process.env.LOCALAPPDATA || "";
        const progFiles = process.env.ProgramFiles || "C:\\Program Files";
        if (localAppData) {
          candidatePaths.push(
            path.join(localAppData, "Programs", "ATAA Rates", "packages", "ATAA-Rates-Client-Setup.exe"),
            path.join(localAppData, "Programs", "ATAA Rates", "public", "downloads", "ATAA-Rates-Client-Setup.exe"),
            path.join(localAppData, "Programs", "ATAA Rates", "ATAA-Rates-Client-Setup.exe"),
            path.join(localAppData, "Programs", "Exchange Rates", "packages", "ATAA-Rates-Client-Setup.exe")
          );
        }
        if (progFiles) {
          candidatePaths.push(
            path.join(progFiles, "ATAA Rates", "packages", "ATAA-Rates-Client-Setup.exe"),
            path.join(progFiles, "ATAA Rates", "ATAA-Rates-Client-Setup.exe")
          );
        }
      }

      const clientExePath = candidatePaths.find(p => fs.existsSync(p));
      if (clientExePath) {
        res.setHeader("Content-Type", "application/octet-stream");
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);
        return res.download(clientExePath, filename);
      }

      // If not found locally on desktop, fetch from Cloud Platform or Domain
      const remoteUrls = [
        "https://ataarates.net/downloads/ATAA-Rates-Client-Setup.exe",
        "http://ataarates.net:8844/downloads/ATAA-Rates-Client-Setup.exe",
        "https://ais-pre-o6u3ibeckha3ihj7rkr3vf-543727373284.europe-west2.run.app/downloads/ATAA-Rates-Client-Setup.exe",
        "https://ais-dev-o6u3ibeckha3ihj7rkr3vf-543727373284.europe-west2.run.app/downloads/ATAA-Rates-Client-Setup.exe",
      ];

      for (const cloudDownloadUrl of remoteUrls) {
        try {
          console.log(`[Client Export] Local setup binary not found. Trying cloud mirror: ${cloudDownloadUrl}`);
          const controller = new AbortController();
          const timeoutId = setTimeout(() => {
            try { controller.abort(new Error('timeout')); } catch { controller.abort(); }
          }, 6000);
          let cloudRes: Response;
          try {
            cloudRes = await fetch(cloudDownloadUrl, { signal: controller.signal });
          } finally {
            clearTimeout(timeoutId);
          }

          if (cloudRes.ok && cloudRes.body) {
            const arrayBuf = await cloudRes.arrayBuffer();
            const buffer = Buffer.from(arrayBuf);
            if (buffer.length > 100000) {
              // Cache locally into packages folder for future instant offline exports!
              try {
                const packagesDir = path.join(APP_ROOT, "packages");
                if (!fs.existsSync(packagesDir)) fs.mkdirSync(packagesDir, { recursive: true });
                fs.writeFileSync(path.join(packagesDir, "ATAA-Rates-Client-Setup.exe"), buffer);
                console.log(`[Client Export] Cached client setup binary into: ${packagesDir}`);
              } catch (cacheErr) {
                console.warn("[Client Export] Failed to cache binary locally:", cacheErr);
              }

              res.setHeader("Content-Type", "application/octet-stream");
              res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);
              res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
              return res.send(buffer);
            }
          }
        } catch (cloudErr) {
          console.warn(`[Client Export] Mirror ${cloudDownloadUrl} failed:`, cloudErr);
        }
      }

      // Fallback: generate portable client zip bundle safely
      const buffer = generateProjectUpdateBundle();
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="ATAA-Rates-Client-${safeName}.zip"`);
      return res.send(buffer);
    } catch (e: any) {
      console.error("[Download Client Setup Error]:", e);
      res.status(500).json({ success: false, error: `فشل تنزيل مثبت العميل: ${e.message}` });
    }
  });

  // 5b. Download License Document Text File
  app.get("/api/system/licenses/download-doc/:id", (req, res) => {
    try {
      const { id } = req.params;
      const licenses = getExportedLicenses();
      const lic = licenses.find(l => l.id === id);
      if (!lic) return res.status(404).send("السجل غير موجود");

      const docText = `========================================================================
وثيقة ترخيص رسمية - نظام شاشة أسعار الصرف والعملات
شركة عطاء الغري للبرمجيات والحلول المالية
========================================================================

اسم العميل / الشركة : ${lic.companyName}
${lic.clientPhone ? `رقم هاتف العميل     : ${lic.clientPhone}\n` : ''}تاريخ تصدير النسخة  : ${new Date(lic.exportDate).toLocaleDateString('ar-IQ')}
رقم الإصدار         : v${lic.version}
فترة التجربة المجانية : 30 يوماً من تاريخ التثبيت
حالة الترخيص        : ${lic.status === 'activated' ? 'مفعل مدى الحياة' : 'تجريبي لمدة 30 يوماً'}

------------------------------------------------------------------------
🔑 كود التفعيل المعتمد (Product License Key):
${lic.licenseKey}
------------------------------------------------------------------------

خطوات التثبيت والتفعيل:
1. قم بتشغيل ملف التثبيت: ATAA-Rates-Client-Setup.exe
2. اتبع التعليمات البسيطة واضغط [التالي] ثم [إنهاء].
3. سيعمل البرنامج على الفور بفترة تجريبية 30 يوماً.
4. لتفعيل البرنامج مدى الحياة في أي وقت، افتح لوحة التحكم، واضغط على "تفعيل البرنامج" وادخل كود التفعيل أعلاه.

الدعم الفني والمساعدة:
شركة عطاء الغري للصرافة والبرمجيات
========================================================================
`;
      const safeName = lic.companyName.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, "_").slice(0, 30);
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(`وثيقة_ترخيص_${safeName}.txt`)}"`);
      res.send(Buffer.from(docText, 'utf-8'));
    } catch (e: any) {
      res.status(500).send(e.message);
    }
  });

  // 6. Export Master Admin Edition (.exe Windows Setup Installer)
  app.get(["/api/system/licenses/export-master-setup", "/api/system/licenses/export-master-package"], (_req, res) => {
    try {
      const candidatePaths = [
        path.join(APP_ROOT, "public", "downloads", "ATAA-Rates-Setup.exe"),
        path.join(APP_ROOT, "dist", "downloads", "ATAA-Rates-Setup.exe"),
        path.join(process.cwd(), "public", "downloads", "ATAA-Rates-Setup.exe"),
        path.join(process.cwd(), "dist", "downloads", "ATAA-Rates-Setup.exe"),
        path.join(APP_ROOT, "ATAA-Rates-Setup.exe"),
        path.join(process.cwd(), "ATAA-Rates-Setup.exe")
      ];
      const masterExePath = candidatePaths.find(p => fs.existsSync(p));
      if (masterExePath) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
        res.setHeader("Content-Type", "application/octet-stream");
        return res.download(masterExePath, "ATAA-Rates-Admin-Master-Setup.exe", (err) => {
          if (err && !res.headersSent) {
            console.error("[Download Error]:", err);
            res.status(500).send("فشل تحميل ملف التثبيت");
          }
        });
      }

      // Fallback
      const buffer = generateProjectUpdateBundle();
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", 'attachment; filename="ATAA-Rates-Admin-Master.zip"');
      res.send(buffer);
    } catch (e: any) {
      console.error("[Export Master Setup Error]:", e);
      res.status(500).send(`فشل تصدير مثبت الأدمن: ${e.message}`);
    }
  });

  // 6b. Export Master Admin Zip Package (.zip containing installer and tools)
  app.get("/api/system/licenses/export-master-zip", (_req, res) => {
    try {
      const candidateZips = [
        path.join(APP_ROOT, "public", "downloads", "ATAA-Rates-Admin-Master-Setup.zip"),
        path.join(APP_ROOT, "dist", "downloads", "ATAA-Rates-Admin-Master-Setup.zip"),
        path.join(process.cwd(), "public", "downloads", "ATAA-Rates-Admin-Master-Setup.zip"),
        path.join(process.cwd(), "dist", "downloads", "ATAA-Rates-Admin-Master-Setup.zip"),
        path.join(APP_ROOT, "public", "downloads", "ExchangeRates_Package.zip"),
      ];
      const zipPath = candidateZips.find(p => fs.existsSync(p));
      if (zipPath) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Content-Type", "application/zip");
        return res.download(zipPath, "ATAA-Rates-Admin-Master-Setup.zip");
      }
      const buffer = generateProjectUpdateBundle();
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", 'attachment; filename="ATAA-Rates-Admin-Master-Setup.zip"');
      res.send(buffer);
    } catch (e: any) {
      console.error("[Export Master Zip Error]:", e);
      res.status(500).send(`فشل تصدير حزمة الأدمن: ${e.message}`);
    }
  });

  // 7. Local License Status Endpoint (Checks 30-day trial and activation)
  app.get("/api/system/license/status", (_req, res) => {
    try {
      const localLic = getLocalClientLicense();
      const isCloudPlatform = Boolean(process.env.K_SERVICE || process.env.GOOGLE_CLOUD_PROJECT || process.env.AI_STUDIO_APPLET);
      const isMaster = isCloudPlatform || localLic.edition === "master_admin";

      const trialStatus = calculateTrialStatus(localLic.firstRunDate, localLic.trialDays || 30);

      res.json({
        success: true,
        companyName: localLic.companyName,
        edition: localLic.edition,
        isAdminMaster: isMaster,
        isActivated: isMaster || localLic.isActivated,
        firstRunDate: localLic.firstRunDate,
        trialDays: localLic.trialDays || 30,
        remainingDays: isMaster || localLic.isActivated ? 9999 : trialStatus.remainingDays,
        isExpired: isMaster || localLic.isActivated ? false : trialStatus.isExpired,
        licenseKey: localLic.licenseKey || ""
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // 8. Local License Activation Endpoint (Customer enters 25-char key)
  app.post("/api/system/license/activate", (req, res) => {
    try {
      const { licenseKey, companyName } = req.body || {};
      if (!licenseKey) {
        return res.status(400).json({ success: false, error: "كود التفعيل مطلوب" });
      }

      const localLic = getLocalClientLicense();
      const targetCompany = companyName || localLic.companyName;

      const isValid = validateProductKey(targetCompany, licenseKey);
      if (!isValid) {
        return res.status(400).json({
          success: false,
          error: "كود التفعيل غير صالح لاسم هذه الشركة. يرجى التأكد من كتابة الكود بدقة كما هو مزود لك من الإدارة."
        });
      }

      localLic.isActivated = true;
      localLic.licenseKey = licenseKey.trim().toUpperCase();
      localLic.activatedAt = new Date().toISOString();
      saveLocalClientLicense(localLic);

      console.log(`[License Activation] Successfully activated license for: ${targetCompany}`);
      res.json({
        success: true,
        message: "تم تفعيل البرنامج بنجاح مدى الحياة! مبروك 🎉",
        license: localLic
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // Cloud Status and Remote Version Check Endpoint
  const handleCloudCheck = async (req: express.Request, res: express.Response) => {
    try {
      const defaultCloudUrl = "https://ais-pre-o6u3ibeckha3ihj7rkr3vf-543727373284.europe-west2.run.app";
      const rawCloudUrl = (req.query?.cloudUrl as string) || (req.body?.cloudUrl as string) || defaultCloudUrl;
      const cloudUrl = rawCloudUrl.replace(/\/+$/, "");

      // If checking self / cloud run internally
      const isInternal = 
        cloudUrl.includes("localhost") || 
        cloudUrl.includes("127.0.0.1") || 
        (process.env.K_SERVICE && cloudUrl.includes("run.app"));

      if (isInternal) {
        return res.json({
          success: true,
          cloudConnected: true,
          cloudVersion: currentState.version || 100,
          localVersion: currentState.version || 100,
          hasUpdate: false,
          cloudLastUpdated: currentState.lastUpdated,
          cloudUrl,
          isSelf: true
        });
      }

      const response = await fetch(`${cloudUrl}/api/system/info`, {
        headers: {
          "User-Agent": "ExchangeRates-OTA-Client/1.0",
          "Cookie": req.headers.cookie || ""
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        return res.status(200).json({ 
          success: false, 
          cloudConnected: false,
          error: "تعذر الوصول إلى سيرفر السحابة حالياً (استجابة غير متوقعة). يرجى تنزيل حزمة التحديث الجاهزة (2.1 MB) وتثبيتها بنقرة واحدة." 
        });
      }

      const cloudData: any = await response.json();
      return res.json({
        success: true,
        cloudConnected: true,
        cloudVersion: cloudData.version || 100,
        localVersion: currentState.version || 100,
        hasUpdate: (cloudData.version || 100) > (currentState.version || 100),
        cloudLastUpdated: cloudData.lastUpdated,
        cloudUrl,
      });
    } catch (err: any) {
      return res.status(200).json({
        success: false,
        cloudConnected: false,
        error: `فشل فحص السحابة: ${err.message}`,
      });
    }
  };

  app.get(["/api/system/cloud-check", "/api/system/cloud-check/", "/api/cloud-check", "/api/cloud-check/"], handleCloudCheck);
  app.all(["/api/system/check-cloud-updates", "/api/system/check-cloud-updates/"], handleCloudCheck);

  const scheduleSupervisedRestartIfNeeded = (extractedFiles: string[], forceRestart: boolean = false) => {
    if (isDev || process.env.K_SERVICE) {
      return false;
    }
    const backendUpdated = forceRestart || extractedFiles.some((f) => {
      const lower = String(f || '').toLowerCase();
      return (
        lower.includes('server.cjs') ||
        lower.endsWith('server.ts') ||
        lower.endsWith('desktop_server.ts') ||
        lower.includes('start_server.js')
      );
    });
    if (!backendUpdated) return false;

    if (process.env.ATAA_SUPERVISED === '1') {
      console.log('[Auto Restart] Backend updated under supervisor. Restarting process in 1000ms...');
      setTimeout(() => {
        process.exit(75);
      }, 1000);
      return true;
    }

    // Unsupervised standalone restart: spawn detached delayed launcher, then exit cleanly so ports 3000/8844 are freed
    const startServerScript = path.join(APP_ROOT, 'scripts', 'start_server.js');
    const distBundle = path.join(APP_ROOT, 'dist', 'server.cjs');
    const nextEntry = fs.existsSync(startServerScript) ? startServerScript : distBundle;
    if (!fs.existsSync(nextEntry)) return false;

    console.log(`[Auto Restart] Spawning detached self-restart launcher for ${nextEntry}...`);
    setTimeout(() => {
      try {
        const launcherJs = `setTimeout(function(){try{require('child_process').spawn(process.execPath,[${JSON.stringify(nextEntry)}],{cwd:${JSON.stringify(APP_ROOT)},detached:true,stdio:'ignore',windowsHide:true}).unref();}catch(e){}},1400);`;
        const helper = spawn(process.execPath, ['-e', launcherJs], {
          cwd: APP_ROOT,
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        });
        helper.unref();
      } catch (e) {
        console.error('[Auto Restart] Failed spawning detached launcher:', e);
      }
      setTimeout(() => process.exit(0), 250);
    }, 800);
    return true;
  };

  app.post(["/api/system/restart", "/api/system/restart/"], (_req, res) => {
    if (isDev || process.env.K_SERVICE) {
      return res.json({
        success: true,
        restarting: false,
        message: 'خادم المعاينة السحابي يعمل بأحدث نسخة تلقائياً.',
      });
    }
    const restarting = scheduleSupervisedRestartIfNeeded([], true);
    return res.json({
      success: true,
      restarting,
      message: restarting
        ? 'جاري إعادة تشغيل محرك السيرفر تلقائياً لتطبيق التحديثات...'
        : 'تعذر جدولة إعادة التشغيل التلقائية.',
    });
  });

  // Cloud One-Click Direct OTA Sync Endpoint
  app.post([
    "/api/system/cloud-sync",
    "/api/system/cloud-sync/",
    "/api/system/cloud-update",
    "/api/system/cloud-update/",
    "/api/cloud-sync",
    "/api/cloud-sync/",
  ], async (req, res) => {
    try {
      const defaultCloudUrl = "https://ais-pre-o6u3ibeckha3ihj7rkr3vf-543727373284.europe-west2.run.app";
      const cloudUrl = (req.body && req.body.cloudUrl ? req.body.cloudUrl : defaultCloudUrl).replace(/\/+$/, "");

      let buffer: Buffer;

      // Check if self / internal loopback
      const isInternal = 
        cloudUrl.includes("localhost") || 
        cloudUrl.includes("127.0.0.1") || 
        (process.env.K_SERVICE && cloudUrl.includes("run.app")) ||
        req.headers["x-internal-sync"] === "true";

      if (isInternal) {
        console.log(`[Cloud Sync] Internal self-update requested. Generating fresh in-memory bundle.`);
        buffer = generateProjectUpdateBundle();
      } else {
        console.log(`[Cloud Sync] Requesting update package directly from: ${cloudUrl}/api/system/cloud-bundle`);
        const targetUrl = `${cloudUrl}/api/system/cloud-bundle`;
        const response = await fetch(targetUrl, {
          headers: {
            "User-Agent": "ExchangeRates-OTA-Client/1.0",
            "Accept": "application/zip, application/octet-stream",
            "Cookie": req.headers.cookie || ""
          },
          signal: AbortSignal.timeout(60000),
        });

        if (!response.ok) {
          const errText = await response.text().catch(() => "");
          throw new Error(`تعذر تحميل حزمة التحديث من السحابة (كود ${response.status}): ${errText.slice(0, 100)}`);
        }

        const arrayBuffer = await response.arrayBuffer();
        buffer = Buffer.from(arrayBuffer);
      }

      if (buffer.length < 100) {
        throw new Error("حزمة التحديث المستلمة من السحابة فارغة أو غير مكتملة");
      }

      // Security & Format Verification: Check Magic Bytes (PK\x03\x04 or PK\x05\x06)
      const isPkZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4B;
      if (!isPkZip) {
        const textSample = buffer.toString("utf-8", 0, 120).replace(/<[^>]*>?/gm, "").trim();
        throw new Error(`البيانات المستلمة ليست حزمة ZIP صالحة (${textSample.slice(0, 50)}...).`);
      }

      // 1. Backup existing database in memory before extracting
      let dbBackupRaw: string | null = null;
      if (fs.existsSync(DATABASE_FILE)) {
        try {
          dbBackupRaw = fs.readFileSync(DATABASE_FILE, "utf-8");
        } catch (e) {}
      }

      // 2. Unzip into APP_ROOT using AdmZip
      const zip = new AdmZip(buffer);
      const zipEntries = zip.getEntries();
      const extractedFiles: string[] = [];

      let commonPrefix = "";
      const validEntries = zipEntries.filter((e) => !e.entryName.startsWith("__MACOSX"));
      if (validEntries.length > 0) {
        const firstSlash = validEntries[0].entryName.indexOf("/");
        if (firstSlash > 0) {
          const potentialPrefix = validEntries[0].entryName.slice(0, firstSlash + 1);
          if (validEntries.every((e) => e.entryName.startsWith(potentialPrefix))) {
            commonPrefix = potentialPrefix;
          }
        }
      }

      for (const entry of zipEntries) {
        let entryName = entry.entryName;
        if (commonPrefix && entryName.startsWith(commonPrefix)) {
          entryName = entryName.slice(commonPrefix.length);
        }
        if (!entryName || entryName === "/") continue;

        // Security: Prevent path traversal
        if (entryName.includes("..") || entryName.startsWith("/") || entryName.startsWith("\\")) {
          continue;
        }
        // Protect runtime directories & user databases
        if (entryName.startsWith("node_modules/") || entryName.startsWith(".git/")) {
          continue;
        }
        if (entryName.includes("exchange_rates_database.json") && dbBackupRaw) {
          continue;
        }

        const fullDestPath = path.join(APP_ROOT, entryName);
        if (entry.isDirectory) {
          fs.mkdirSync(fullDestPath, { recursive: true });
        } else {
          const parentDir = path.dirname(fullDestPath);
          if (!fs.existsSync(parentDir)) {
            fs.mkdirSync(parentDir, { recursive: true });
          }
          fs.writeFileSync(fullDestPath, entry.getData());
          extractedFiles.push(entryName);
        }
      }

      // 3. Restore database if it was somehow removed or empty
      if (dbBackupRaw && (!fs.existsSync(DATABASE_FILE) || fs.statSync(DATABASE_FILE).size === 0)) {
        fs.writeFileSync(DATABASE_FILE, dbBackupRaw, "utf-8");
      }

      // 4. Log update in history
      const newVersion = (currentState.version || 100) + 1;
      const updateLog = {
        id: Date.now().toString(),
        timestamp: new Date().toLocaleTimeString("ar-IQ", { hour: "2-digit", minute: "2-digit" }),
        title: "تحديث سحابي مباشر (Cloud OTA) ⚡",
        detail: `تم تحديث النظام ومزامنة الملفات تلقائياً من منصة السحابة بنجاح (${extractedFiles.length} ملف تم استبداله وتحديثه).`,
      };

      currentState.historyLogs = [updateLog, ...(currentState.historyLogs || [])].slice(0, 50);
      currentState.version = newVersion;
      currentState.lastUpdated = new Date().toISOString();
      currentState.lastUpdatedTimestamp = Date.now();

      saveStateToDisk();
      broadcastSseUpdate();

      console.log(`[Cloud OTA] Successfully updated from cloud: ${extractedFiles.length} files updated`);
      const willAutoRestart = scheduleSupervisedRestartIfNeeded(extractedFiles);

      return res.json({
        success: true,
        message: `تم تحديث البرنامج بنجاح من منصة السحابة مباشرة! (${extractedFiles.length} ملف محدث)`,
        version: newVersion,
        filesCount: extractedFiles.length,
        restarting: willAutoRestart,
      });
    } catch (err: any) {
      console.error("[Cloud Sync Error]:", err);
      return res.status(500).json({
        success: false,
        error: `فشل التحديث السحابي: ${err.message}`,
      });
    }
  });

  // GitHub Check Info Endpoint
  app.get("/api/system/github-check", async (req, res) => {
    try {
      let repoUrl = (req.query.repoUrl as string) || "https://github.com/mualbawi92-a11y/-";
      let branch = (req.query.branch as string) || "main";
      const token = req.query.token as string;

      const match = repoUrl.match(/github\.com\/([^\/]+)\/([^\/\#\?]+)/);
      if (!match) {
        return res.status(400).json({ success: false, error: "رابط GitHub غير صالح" });
      }

      const owner = match[1].trim();
      const repo = match[2].trim().replace(/\.git$/, "");

      const headers: Record<string, string> = {
        "User-Agent": "ExchangeRates-GitHub-OTA/1.0",
      };
      if (token && token.trim()) {
        headers["Authorization"] = `Bearer ${token.trim()}`;
      }

      const apiRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/commits/${branch}`, {
        headers,
        signal: AbortSignal.timeout(8000),
      });

      if (!apiRes.ok) {
        if (apiRes.status === 404) {
          return res.json({
            success: false,
            exists: false,
            error: "المستودع أو الفرع غير موجود على GitHub (أو أنه خاص Private ويتطلب Token)",
          });
        }
        return res.json({ success: false, error: `استجابة GitHub: ${apiRes.status}` });
      }

      const commitData: any = await apiRes.json();
      return res.json({
        success: true,
        exists: true,
        repo: `${owner}/${repo}`,
        branch,
        commitSha: commitData.sha ? commitData.sha.slice(0, 7) : null,
        commitMessage: commitData.commit?.message || "أحدث إصدار",
        commitAuthor: commitData.commit?.author?.name || commitData.author?.login,
        commitDate: commitData.commit?.author?.date,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // GitHub Sync & Update Endpoint
  app.post("/api/system/github-sync", async (req, res) => {
    try {
      let { repoUrl, branch = "main", token } = req.body || {};
      if (!repoUrl) {
        repoUrl = "https://github.com/mualbawi92-a11y/-";
      }

      const match = repoUrl.match(/github\.com\/([^\/]+)\/([^\/\#\?]+)/);
      if (!match) {
        return res.status(400).json({
          success: false,
          error: "رابط GitHub غير صالح. الصيغة المطلوبة: https://github.com/username/repository",
        });
      }

      const owner = match[1].trim();
      const repo = match[2].trim().replace(/\.git$/, "");
      branch = (branch || "main").trim();

      console.log(`[GitHub Sync] Downloading repository: ${owner}/${repo} (branch: ${branch})`);

      let buffer: Buffer | null = null;
      let usedBranch = branch;

      const downloadZip = async (targetBranch: string) => {
        let zipUrl = `https://github.com/${owner}/${repo}/archive/refs/heads/${targetBranch}.zip`;
        let headers: Record<string, string> = {
          "User-Agent": "ExchangeRates-GitHub-OTA/1.0",
        };

        if (token && token.trim()) {
          zipUrl = `https://api.github.com/repos/${owner}/${repo}/zipball/${targetBranch}`;
          headers["Authorization"] = `Bearer ${token.trim()}`;
          headers["Accept"] = "application/vnd.github+json";
          headers["X-GitHub-Api-Version"] = "2022-11-28";
        }

        let resp: Response;
        try {
          resp = await fetch(zipUrl, {
            headers,
            redirect: "manual",
            signal: AbortSignal.timeout(12000),
          });
        } catch (fetchErr: any) {
          console.warn("[GitHub Sync] Primary fetch failed:", fetchErr?.message || fetchErr);
          return null;
        }

        // GitHub redirects zipball requests (302) to codeload.github.com.
        // Node native fetch drops Authorization headers on cross-origin redirects,
        // so we manually follow the redirect and preserve the token.
        if (resp.status === 302 || resp.status === 301) {
          const redirectLocation = resp.headers.get("location");
          if (redirectLocation) {
            try {
              resp = await fetch(redirectLocation, {
                headers: {
                  "User-Agent": "ExchangeRates-GitHub-OTA/1.0",
                  ...(token ? { "Authorization": `Bearer ${token.trim()}` } : {})
                },
                redirect: "follow",
                signal: AbortSignal.timeout(15000),
              });
            } catch (redirErr: any) {
              console.warn("[GitHub Sync] Redirect fetch failed:", redirErr?.message || redirErr);
              return null;
            }
          }
        }

        if (resp.ok) {
          const ab = await resp.arrayBuffer();
          return Buffer.from(ab);
        }
        return null;
      };

      buffer = await downloadZip(branch);
      if (!buffer && branch === "main") {
        console.log(`[GitHub Sync] Branch 'main' not found, trying 'master'...`);
        buffer = await downloadZip("master");
        if (buffer) usedBranch = "master";
      }

      if (!buffer || buffer.length < 50) {
        return res.status(200).json({
          success: false,
          error: `تعذر الوصول إلى المستودع (${owner}/${repo}) على GitHub. المستودع قد يكون خاصاً (Private) ويتطلب Token، أو أن الرابط غير متاح حالياً. يرجى استخدام حزمة التحديث الجاهزة (2.1 MB) وتثبيتها بنقرة واحدة.`,
        });
      }

      const isPkZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
      if (!isPkZip) {
        return res.status(400).json({
          success: false,
          error: "الملف المستلم من GitHub ليس ملف ZIP صالحاً.",
        });
      }

      let dbBackupRaw: string | null = null;
      if (fs.existsSync(DATABASE_FILE)) {
        try {
          dbBackupRaw = fs.readFileSync(DATABASE_FILE, "utf-8");
        } catch (e) {}
      }

      const zip = new AdmZip(buffer);
      const zipEntries = zip.getEntries();
      const extractedFiles: string[] = [];

      let commonPrefix = "";
      const validEntries = zipEntries.filter((e) => !e.entryName.startsWith("__MACOSX"));
      if (validEntries.length > 0) {
        const firstSlash = validEntries[0].entryName.indexOf("/");
        if (firstSlash > 0) {
          const potentialPrefix = validEntries[0].entryName.slice(0, firstSlash + 1);
          if (validEntries.every((e) => e.entryName.startsWith(potentialPrefix))) {
            commonPrefix = potentialPrefix;
          }
        }
      }

      for (const entry of zipEntries) {
        let entryName = entry.entryName;
        if (commonPrefix && entryName.startsWith(commonPrefix)) {
          entryName = entryName.slice(commonPrefix.length);
        }
        if (!entryName || entryName === "/") continue;

        if (entryName.includes("..") || entryName.startsWith("/") || entryName.startsWith("\\")) continue;
        if (entryName.startsWith("node_modules/") || entryName.startsWith(".git/")) continue;
        if (entryName.includes("exchange_rates_database.json") && dbBackupRaw) continue;

        const fullDestPath = path.join(APP_ROOT, entryName);
        if (entry.isDirectory) {
          fs.mkdirSync(fullDestPath, { recursive: true });
        } else {
          const parentDir = path.dirname(fullDestPath);
          if (!fs.existsSync(parentDir)) {
            fs.mkdirSync(parentDir, { recursive: true });
          }
          fs.writeFileSync(fullDestPath, entry.getData());
          extractedFiles.push(entryName);
        }
      }

      if (dbBackupRaw && (!fs.existsSync(DATABASE_FILE) || fs.statSync(DATABASE_FILE).size === 0)) {
        fs.writeFileSync(DATABASE_FILE, dbBackupRaw, "utf-8");
      }

      const newVersion = (currentState.version || 100) + 1;
      const updateLog = {
        id: Date.now().toString(),
        timestamp: new Date().toLocaleTimeString("ar-IQ", { hour: "2-digit", minute: "2-digit" }),
        title: "تحديث من مستودع GitHub 🐙",
        detail: `تم تحديث البرنامج ومزامنة الملفات تلقائياً من GitHub (${owner}/${repo} - ${usedBranch}) بنجاح (${extractedFiles.length} ملف محدث).`,
      };

      currentState.historyLogs = [updateLog, ...(currentState.historyLogs || [])].slice(0, 50);
      currentState.version = newVersion;
      currentState.lastUpdated = new Date().toISOString();
      currentState.lastUpdatedTimestamp = Date.now();

      saveStateToDisk();
      broadcastSseUpdate();

      console.log(`[GitHub OTA] Successfully updated from GitHub: ${extractedFiles.length} files updated`);
      const willAutoRestart = scheduleSupervisedRestartIfNeeded(extractedFiles);

      return res.json({
        success: true,
        message: `تم تحديث البرنامج بنجاح من مستودع GitHub! (${extractedFiles.length} ملف محدث)`,
        version: newVersion,
        filesCount: extractedFiles.length,
        restarting: willAutoRestart,
      });
    } catch (err: any) {
      console.error("[GitHub Sync Error]:", err);
      return res.status(200).json({
        success: false,
        error: `تعذر التحديث من GitHub: ${err?.message || 'خطأ في الاتصال'}. يرجى استخدام حزمة التحديث الجاهزة (2.1 MB).`,
      });
    }
  });

  // System Backup Export Endpoint
  app.get("/api/system/backup", (_req, res) => {
    const timestamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="exchange_rates_backup_${timestamp}.json"`);
    res.send(JSON.stringify(currentState, null, 2));
  });

  // Windows Desktop Installer Endpoint
  app.get("/api/system/download-installer", (_req, res) => {
    const candidatePaths = [
      path.join(APP_ROOT, 'public', 'downloads', 'ATAA-Rates-Setup.exe'),
      path.join(APP_ROOT, 'dist', 'downloads', 'ATAA-Rates-Setup.exe'),
      path.join(process.cwd(), 'public', 'downloads', 'ATAA-Rates-Setup.exe'),
      path.join(process.cwd(), 'dist', 'downloads', 'ATAA-Rates-Setup.exe'),
      path.join(APP_ROOT, 'ATAA-Rates-Setup.exe')
    ];
    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
        res.setHeader('Content-Disposition', 'attachment; filename="ATAA-Rates-Setup.exe"');
        return res.sendFile(p);
      }
    }
    return res.status(404).json({ success: false, error: 'Installer file not found' });
  });

  app.get("/downloads/ATAA-Rates-Setup.exe", (_req, res) => {
    const candidatePaths = [
      path.join(APP_ROOT, 'public', 'downloads', 'ATAA-Rates-Setup.exe'),
      path.join(APP_ROOT, 'dist', 'downloads', 'ATAA-Rates-Setup.exe'),
      path.join(process.cwd(), 'public', 'downloads', 'ATAA-Rates-Setup.exe'),
      path.join(process.cwd(), 'dist', 'downloads', 'ATAA-Rates-Setup.exe'),
      path.join(APP_ROOT, 'ATAA-Rates-Setup.exe')
    ];
    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
        res.setHeader('Content-Disposition', 'attachment; filename="ATAA-Rates-Setup.exe"');
        return res.sendFile(p);
      }
    }
    return res.status(404).send('Installer not found');
  });

  // Network & Online Domain Configuration Endpoint
  app.get("/api/system/network-config", (_req, res) => {
    const interfaces = os.networkInterfaces();
    const localIps: string[] = [];
    for (const name of Object.keys(interfaces)) {
      for (const net of interfaces[name] || []) {
        if (net.family === 'IPv4' && !net.internal) {
          localIps.push(net.address);
        }
      }
    }

      const configuredPort = currentState.shopInfo?.serverPort;
      res.json({
        success: true,
        currentPort: PORT,
        customDomain: currentState.shopInfo?.customDomain || "ataarates.net",
        serverPort: (configuredPort && configuredPort !== 443) ? configuredPort : (PORT === 3000 ? 80 : PORT),
        enableHttps: false,
        localIps: localIps,
        activeConnections: sseClients.size
      });
    });

    app.post("/api/system/network-config", (req, res) => {
      try {
        const { customDomain, serverPort, customPort } = req.body || {};
        if (!currentState.shopInfo) {
          currentState.shopInfo = { ...defaultShopInfo };
        }

        if (customDomain !== undefined) {
          currentState.shopInfo.customDomain = String(customDomain).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        }
        const rawPortInput = serverPort !== undefined ? serverPort : customPort;
        if (rawPortInput !== undefined) {
          const p = parseInt(String(rawPortInput), 10);
          if (!isNaN(p) && p > 0 && p <= 65535) {
            currentState.shopInfo.serverPort = p === 443 ? 80 : p;
          }
        } else if (currentState.shopInfo.serverPort === 443) {
          currentState.shopInfo.serverPort = 80;
        }
        if (!currentState.shopInfo.serverPort || currentState.shopInfo.serverPort === 443) {
          currentState.shopInfo.serverPort = 80;
        }
        currentState.shopInfo.enableHttps = false;

        currentState.version = (currentState.version || 100) + 1;
        currentState.lastUpdated = new Date().toISOString();
        currentState.lastUpdatedTimestamp = Date.now();

        const updateLog = {
          id: Date.now().toString(),
          timestamp: new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }),
          title: 'تحديث إعدادات الشبكة والدومين 🌐',
          detail: `تم تحديث عنوان الدومين إلى (${currentState.shopInfo.customDomain}) والمنفذ (${currentState.shopInfo.serverPort || 80}) عبر بروتوكول HTTP.`
        };
        currentState.historyLogs = [updateLog, ...(currentState.historyLogs || [])].slice(0, 50);

        saveStateToDisk();
        broadcastSseUpdate();

        return res.json({
          success: true,
          message: 'تم حفظ إعدادات الشبكة والدومين (HTTP) بنجاح!',
          customDomain: currentState.shopInfo.customDomain,
          serverPort: currentState.shopInfo.serverPort,
          enableHttps: false
        });
      } catch (err: any) {
        return res.status(500).json({ success: false, error: err?.message || 'فشل حفظ إعدادات الشبكة' });
      }
    });

  // Upload SSL Certificate, CA Chain, P7B, or Key dynamically for ANY domain
  app.post("/api/system/upload-ssl", (req, res) => {
    try {
      const { fileName, fileContent, fileType, autoSetDomain } = req.body || {};
      if (!fileName || !fileContent) {
        return res.status(400).json({ success: false, error: 'الملف أو محتواه غير موجود.' });
      }

      // Ensure certs directory exists
      const certsDir = path.join(APP_ROOT, 'certs');
      if (!fs.existsSync(certsDir)) {
        fs.mkdirSync(certsDir, { recursive: true });
      }

      // Sanitize filename to prevent directory traversal
      const safeName = path.basename(String(fileName)).replace(/[^a-zA-Z0-9._-]/g, '_');
      const targetFilePath = path.join(certsDir, safeName);

      // Handle binary (base64) vs text
      let buffer: Buffer;
      if (typeof fileContent === 'string' && fileContent.startsWith('data:')) {
        const base64Data = fileContent.split(',')[1] || '';
        buffer = Buffer.from(base64Data, 'base64');
      } else if (typeof fileContent === 'string' && safeName.endsWith('.pfx')) {
        buffer = Buffer.from(fileContent, 'base64');
      } else {
        buffer = Buffer.from(String(fileContent), 'utf-8');
      }

      fs.writeFileSync(targetFilePath, buffer);
      console.log(`[SSL Manager] Successfully saved SSL file: ${targetFilePath} (${buffer.length} bytes)`);
      refreshActiveHttpsHandler();

      // If it's a certificate file (.crt, .pem, .cer), inspect it and extract domains
      let extractedDomains: string[] = [];
      let certDetails: any = null;

      if (safeName.endsWith('.crt') || safeName.endsWith('.pem') || safeName.endsWith('.cer')) {
        try {
          const x509 = new crypto.X509Certificate(buffer);
          const san = x509.subjectAltName || '';
          
          // Parse all DNS: entries
          const matches = san.matchAll(/DNS:([a-zA-Z0-9.-]+)/g);
          for (const m of matches) {
            if (m[1] && !extractedDomains.includes(m[1].toLowerCase())) {
              extractedDomains.push(m[1].toLowerCase());
            }
          }

          // Also check CN in Subject
          const cnMatch = x509.subject.match(/CN=([a-zA-Z0-9.-]+)/i);
          if (cnMatch && cnMatch[1] && !extractedDomains.includes(cnMatch[1].toLowerCase())) {
            extractedDomains.unshift(cnMatch[1].toLowerCase());
          }

          const now = Date.now();
          const validToDate = new Date(x509.validTo);
          const daysRemaining = Math.max(0, Math.round((validToDate.getTime() - now) / (1000 * 60 * 60 * 24)));

          certDetails = {
            subject: x509.subject,
            issuer: x509.issuer,
            validFrom: x509.validFrom,
            validTo: x509.validTo,
            subjectAltName: x509.subjectAltName,
            fingerprint256: x509.fingerprint256,
            daysRemaining,
            isExpired: validToDate.getTime() < now,
            extractedDomains
          };

          // Optionally auto-set primary domain if requested or if no customDomain set
          if (autoSetDomain && extractedDomains.length > 0) {
            if (!currentState.shopInfo) currentState.shopInfo = { ...defaultShopInfo };
            const primary = extractedDomains[0].replace(/^\*\./, '');
            currentState.shopInfo.customDomain = primary;
            currentState.shopInfo.enableHttps = true;
            currentState.version = (currentState.version || 100) + 1;
            saveStateToDisk();
            broadcastSseUpdate();
          }
        } catch (e: any) {
          console.warn('[SSL Manager] Could not parse uploaded certificate as X509:', e?.message);
        }
      }

      return res.json({
        success: true,
        message: `تم رفع ملف (${safeName}) بنجاح وحفظه في السيرفر!`,
        fileName: safeName,
        sizeBytes: buffer.length,
        extractedDomains,
        certDetails,
        appliedDomain: currentState.shopInfo?.customDomain
      });
    } catch (err: any) {
      console.error('[SSL Manager Error]:', err);
      return res.status(500).json({ success: false, error: err?.message || 'فشل رفع ملف الشهادة' });
    }
  });

  // Delete an uploaded SSL file
  app.delete("/api/system/ssl-file", (req, res) => {
    try {
      const fileName = String(req.query.fileName || req.body?.fileName || '');
      if (!fileName) return res.status(400).json({ success: false, error: 'اسم الملف مطلوب.' });

      const safeName = path.basename(fileName);
      const filePath = path.join(APP_ROOT, 'certs', safeName);

      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        refreshActiveHttpsHandler();
        return res.json({ success: true, message: `تم حذف الملف ${safeName} بنجاح.` });
      } else {
        return res.status(404).json({ success: false, error: 'الملف غير موجود.' });
      }
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'فشل حذف الملف' });
    }
  });

  // Dynamic SSL Certificate and Multi-Domain Diagnostic Endpoint
  app.get("/api/system/ssl-status", (req, res) => {
    try {
      const targetDomain = String(req.query.domain || currentState.shopInfo?.customDomain || "ataarates.net").trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      const certsDir = path.join(APP_ROOT, 'certs');
      
      const uploadedFiles: Array<{ name: string; size: number; ext: string; mtime: string }> = [];
      if (fs.existsSync(certsDir)) {
        try {
          const files = fs.readdirSync(certsDir);
          for (const f of files) {
            const p = path.join(certsDir, f);
            const st = fs.statSync(p);
            if (st.isFile()) {
              uploadedFiles.push({
                name: f,
                size: st.size,
                ext: path.extname(f).toLowerCase(),
                mtime: st.mtime.toISOString()
              });
            }
          }
        } catch (e) {}
      }

      // Find best matching certificate and key
      const certFile = uploadedFiles.find(f => ['.crt', '.pem', '.cer'].includes(f.ext));
      const caBundleFile = uploadedFiles.find(f => f.name.includes('ca-bundle') || f.name.includes('chain') || (f.ext === '.crt' && f !== certFile));
      const p7bFile = uploadedFiles.find(f => f.ext === '.p7b');
      const keyFile = uploadedFiles.find(f => f.ext === '.key');
      const pfxFile = uploadedFiles.find(f => ['.pfx', '.p12'].includes(f.ext));

      let certDetails: any = null;
      let hasCertificate = false;
      let domainMatches = false;
      let extractedDomains: string[] = [];
      let daysRemaining = 0;
      let isExpired = false;

      if (certFile) {
        try {
          const certPath = path.join(certsDir, certFile.name);
          const certData = fs.readFileSync(certPath);
          const x509 = new crypto.X509Certificate(certData);
          hasCertificate = true;

          const now = Date.now();
          const validToDate = new Date(x509.validTo);
          daysRemaining = Math.max(0, Math.round((validToDate.getTime() - now) / (1000 * 60 * 60 * 24)));
          isExpired = validToDate.getTime() < now;

          // Parse domains from SAN and Subject
          const san = x509.subjectAltName || '';
          const matches = san.matchAll(/DNS:([a-zA-Z0-9.-]+)/g);
          for (const m of matches) {
            if (m[1] && !extractedDomains.includes(m[1].toLowerCase())) {
              extractedDomains.push(m[1].toLowerCase());
            }
          }
          const cnMatch = x509.subject.match(/CN=([a-zA-Z0-9.-]+)/i);
          if (cnMatch && cnMatch[1] && !extractedDomains.includes(cnMatch[1].toLowerCase())) {
            extractedDomains.unshift(cnMatch[1].toLowerCase());
          }

          // Check if targetDomain matches
          if (targetDomain) {
            domainMatches = x509.checkHost(targetDomain) !== undefined || 
                            san.toLowerCase().includes(targetDomain) || 
                            x509.subject.toLowerCase().includes(targetDomain);
          }

          certDetails = {
            subject: x509.subject,
            issuer: x509.issuer,
            validFrom: x509.validFrom,
            validTo: x509.validTo,
            subjectAltName: x509.subjectAltName,
            fingerprint256: x509.fingerprint256,
            daysRemaining,
            isExpired,
            extractedDomains,
            domainMatches
          };
        } catch (e: any) {
          certDetails = { error: 'تعذر قراءة محتوى الشهادة بتنسيق X509: ' + (e?.message || '') };
        }
      }

      const hasPrivateKey = Boolean(keyFile) || Boolean(pfxFile) || Boolean(process.env.SSL_KEY_PATH);
      const webConfigExists = fs.existsSync(path.join(APP_ROOT, 'web.config')) || fs.existsSync(path.join(process.cwd(), 'web.config'));

      res.json({
        success: true,
        configuredDomain: targetDomain,
        targetUrl: `http://${targetDomain}/`,
        currentPort: PORT,
        isHttpsActive: false,
        uploadedFiles,
        files: {
          certFile: Boolean(certFile),
          certFileName: certFile?.name || null,
          caBundleFile: Boolean(caBundleFile),
          caBundleFileName: caBundleFile?.name || null,
          p7bFile: Boolean(p7bFile),
          p7bFileName: p7bFile?.name || null,
          privateKeyFile: Boolean(keyFile),
          privateKeyFileName: keyFile?.name || null,
          pfxFile: Boolean(pfxFile),
          pfxFileName: pfxFile?.name || null
        },
        hasPrivateKey,
        hasCertificate,
        certDetails,
        extractedDomains,
        domainMatches,
        iis: {
          webConfigExists,
          recommended: true,
          mode: 'IIS Reverse Proxy to Port 3000 via HTTP Port 80'
        }
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'خطأ أثناء فحص الحالة' });
    }
  });

  // Test live HTTP connection to domain
  app.post(["/api/system/test-ssl", "/api/system/test-http"], async (req, res) => {
    const domain = req.body?.domain || currentState.shopInfo?.customDomain || 'ataarates.net';
    const cleanDomain = String(domain).trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    const rawPort = req.body?.port || currentState.shopInfo?.serverPort;
    const parsedPort = parseInt(String(rawPort || '80'), 10);
    const effectivePort = (!isNaN(parsedPort) && parsedPort > 0 && parsedPort !== 443) ? parsedPort : 80;
    const portSuffix = effectivePort !== 80 ? `:${effectivePort}` : '';
    const url = `http://${cleanDomain}${portSuffix}/api/health`;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        try { controller.abort(new Error('timeout')); } catch { controller.abort(); }
      }, 6000);
      let response: Response;
      try {
        response = await fetch(url, { signal: controller.signal });
      } finally {
        clearTimeout(timeoutId);
      }

      return res.json({
        success: true,
        testedUrl: url,
        status: response.status,
        statusText: response.statusText,
        ok: response.ok,
        message: `تم الاتصال بالدومين (${cleanDomain}) عبر HTTP بنجاح!`
      });
    } catch (err: any) {
      const rawMsg = typeof err === 'string' ? err : (err?.message || '');
      const isAbort = err?.name === 'AbortError' || rawMsg.toLowerCase().includes('abort') || rawMsg === 'timeout';
      return res.json({
        success: false,
        testedUrl: url,
        error: isAbort
          ? `انتهت مهلة فحص HTTP للدومين (${cleanDomain}) - تأكد من فتح المنفذ ${effectivePort} وتوجيه الدومين نحو السيرفر.`
          : (rawMsg || `تعذر الوصول المباشر للدومين (${cleanDomain}) عبر HTTP حالياً (تأكد من توجيه DNS وضبط IIS على المنفذ ${effectivePort})`)
      });
    }
  });

  // Store chunked upload parts in a temp directory
  const CHUNKS_DIR = path.join(DATA_DIR, 'upload_chunks');
  if (!fs.existsSync(CHUNKS_DIR)) {
    try { fs.mkdirSync(CHUNKS_DIR, { recursive: true }); } catch (e) {}
  }

  // Core System Update Processor (shared between single-request and chunked uploads)
  const executeSystemUpdate = async (buffer: Buffer, filename: string, updateType: string, res: express.Response) => {
    if (!filename) filename = 'update.zip';

    const isZip = (filename && filename.toLowerCase().endsWith('.zip')) || 
                  updateType === 'zip' || 
                  (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b);

    if (isZip) {
      // 1. Backup existing database in memory before touching anything
      let dbBackupRaw: string | null = null;
      if (fs.existsSync(DATABASE_FILE)) {
        try {
          dbBackupRaw = fs.readFileSync(DATABASE_FILE, 'utf-8');
        } catch (e) {}
      }

      // 2. Unzip into APP_ROOT using AdmZip
      const zip = new AdmZip(buffer);
      const zipEntries = zip.getEntries();
      const extractedFiles: string[] = [];
      const skippedFiles: string[] = [];

      // Check if all non-empty entries share a single root folder (e.g. from GitHub zip exports)
      let commonPrefix = '';
      const validEntries = zipEntries.filter(e => !e.entryName.startsWith('__MACOSX'));
      if (validEntries.length > 0) {
        const firstSlash = validEntries[0].entryName.indexOf('/');
        if (firstSlash > 0) {
          const potentialPrefix = validEntries[0].entryName.slice(0, firstSlash + 1);
          if (validEntries.every(e => e.entryName.startsWith(potentialPrefix))) {
            commonPrefix = potentialPrefix;
          }
        }
      }

      for (const entry of zipEntries) {
        let entryName = entry.entryName.replace(/\\/g, '/');
        if (entryName.startsWith('./')) {
          entryName = entryName.slice(2);
        }
        if (commonPrefix && entryName.startsWith(commonPrefix)) {
          entryName = entryName.slice(commonPrefix.length);
        }
        if (!entryName || entryName === '/') continue;

        // Security: Prevent path traversal
        if (entryName.includes('..') || entryName.startsWith('/')) {
          continue;
        }

        const lowerName = entryName.toLowerCase();

        // Protect active runtime binaries on Windows/Linux (cannot be overwritten while running)
        if (lowerName.endsWith('.exe') || lowerName.endsWith('.dll') || lowerName.endsWith('.node') || lowerName.endsWith('.tmp') || lowerName.endsWith('.log') || lowerName.includes('thumbs.db') || lowerName.includes('.ds_store')) {
          skippedFiles.push(entryName);
          continue;
        }

        // Protect system/heavy directories
        if (lowerName.startsWith('node_modules/') || lowerName.startsWith('.git/') || lowerName.startsWith('.vscode/') || lowerName.startsWith('data/')) {
          skippedFiles.push(entryName);
          continue;
        }

        // Never wipe out active database with default data from zip
        if (lowerName.includes('exchange_rates_database.json')) {
          skippedFiles.push(entryName);
          continue;
        }

        try {
          const fullDestPath = path.join(APP_ROOT, entryName);
          if (entry.isDirectory || entryName.endsWith('/')) {
            fs.mkdirSync(fullDestPath, { recursive: true });
          } else {
            const newContent = entry.getData();
            
            // Smart Differential Update: Compare contents before touching disk
            let isIdentical = false;
            if (fs.existsSync(fullDestPath)) {
              try {
                const currentContent = fs.readFileSync(fullDestPath);
                if (currentContent.equals(newContent)) {
                  isIdentical = true;
                }
              } catch (e) {}
            }

            if (isIdentical) {
              skippedFiles.push(entryName);
            } else {
              const parentDir = path.dirname(fullDestPath);
              if (!fs.existsSync(parentDir)) {
                fs.mkdirSync(parentDir, { recursive: true });
              }
              fs.writeFileSync(fullDestPath, newContent);
              extractedFiles.push(entryName);
            }
          }
        } catch (fileErr: any) {
          console.warn(`[Update] Could not write file ${entryName}, skipping safely:`, fileErr?.message || fileErr);
          skippedFiles.push(entryName);
        }
      }

      // 3. Restore database if it was somehow removed or corrupted
      if (dbBackupRaw && (!fs.existsSync(DATABASE_FILE) || fs.statSync(DATABASE_FILE).size === 0)) {
        fs.writeFileSync(DATABASE_FILE, dbBackupRaw, 'utf-8');
      }

      // 4. Log update in history
      const newVersion = (currentState.version || 100) + 1;
      const totalExamined = extractedFiles.length + skippedFiles.length;
      const detailMsg = skippedFiles.length > 0
        ? `تحديث تراكمي ذكي: تم فحص ${totalExamined} ملفاً • تم استبدال ${extractedFiles.length} ملف معدل • تخطي ${skippedFiles.length} ملف متطابق دون لمسها.`
        : `تم تحديث ${extractedFiles.length} ملف بنجاح.`;

      const updateLog = {
        id: Date.now().toString(),
        timestamp: new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }),
        title: 'تحديث تراكمي تفاضلي ذكي ⚡',
        detail: detailMsg
      };

      currentState.historyLogs = [updateLog, ...(currentState.historyLogs || [])].slice(0, 50);
      currentState.version = newVersion;
      currentState.lastUpdated = new Date().toISOString();
      currentState.lastUpdatedTimestamp = Date.now();

      saveStateToDisk();
      broadcastSseUpdate();

      console.log(`[Differential Update] Examined ${totalExamined} files: ${extractedFiles.length} modified/written, ${skippedFiles.length} identical/skipped.`);
      const willAutoRestart = scheduleSupervisedRestartIfNeeded(extractedFiles);

      return res.json({
        success: true,
        message: detailMsg,
        version: newVersion,
        filesCount: extractedFiles.length,
        skippedCount: skippedFiles.length,
        totalChecked: totalExamined,
        restarting: willAutoRestart,
      });
    } else {
      // JSON data update package
      try {
        const text = buffer.toString('utf-8');
        const parsed = JSON.parse(text);

        if (parsed && typeof parsed === 'object') {
          if (parsed.usdData && typeof parsed.usdData === 'object') {
            currentState.usdData = { ...currentState.usdData, ...parsed.usdData };
          }
          if (Array.isArray(parsed.currencies) && parsed.currencies.length > 0) {
            currentState.currencies = parsed.currencies;
          }
          if (parsed.shopInfo && typeof parsed.shopInfo === 'object') {
            currentState.shopInfo = { ...currentState.shopInfo, ...parsed.shopInfo };
          }
          if (Array.isArray(parsed.historyLogs)) {
            currentState.historyLogs = parsed.historyLogs;
          }

          currentState.version = (currentState.version || 100) + 1;
          currentState.lastUpdated = new Date().toISOString();
          currentState.lastUpdatedTimestamp = Date.now();

          const updateLog = {
            id: Date.now().toString(),
            timestamp: new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }),
            title: 'تحديث بيانات البرنامج بنجاح 📦',
            detail: `تم استيراد حزمة البيانات المحدثة (${filename || 'data_update.json'}) بنجاح.`
          };
          currentState.historyLogs = [updateLog, ...(currentState.historyLogs || [])].slice(0, 50);

          saveStateToDisk();
          broadcastSseUpdate();

          return res.json({
            success: true,
            message: 'تم استيراد حزمة البيانات وتحديث النظام بنجاح!',
            version: currentState.version
          });
        }
        return res.status(400).json({ success: false, error: 'ملف JSON لا يحتوي على بيانات متوافقة مع النظام' });
      } catch (jsonErr: any) {
        return res.status(400).json({ success: false, error: 'صيغة ملف التحديث غير مدعومة (يجب أن يكون ملف ZIP أو JSON صالح)' });
      }
    }
  };

  // Chunked Upload Endpoint for large files (seamlessly bypasses 32MB Cloud Run and proxy limits)
  app.post(["/api/system/upload-chunk", "/api/system/upload-chunk/"], async (req, res) => {
    try {
      const uploadId = (req.headers['x-upload-id'] as string || 'default').replace(/[^a-zA-Z0-9_-]/g, '');
      const chunkIndex = parseInt(req.headers['x-chunk-index'] as string || '0', 10);
      const totalChunks = parseInt(req.headers['x-total-chunks'] as string || '1', 10);
      const filename = req.headers['x-filename'] ? decodeURIComponent(req.headers['x-filename'] as string) : 'update.zip';
      const updateType = (req.headers['x-update-type'] as string) || 'zip';

      let chunkBuffer: Buffer;
      if (Buffer.isBuffer(req.body) && req.body.length > 0) {
        chunkBuffer = req.body;
      } else {
        return res.status(400).json({ success: false, error: 'لم يتم استلام محتوى الجزء المرفوع' });
      }

      const sessionDir = path.join(CHUNKS_DIR, uploadId);
      if (!fs.existsSync(sessionDir)) {
        fs.mkdirSync(sessionDir, { recursive: true });
      }

      const chunkPath = path.join(sessionDir, `part_${chunkIndex.toString().padStart(5, '0')}.tmp`);
      fs.writeFileSync(chunkPath, chunkBuffer);

      const files = fs.readdirSync(sessionDir).filter(f => f.startsWith('part_') && f.endsWith('.tmp'));
      if (files.length === totalChunks) {
        files.sort();
        const buffers: Buffer[] = [];
        for (const file of files) {
          buffers.push(fs.readFileSync(path.join(sessionDir, file)));
        }
        const fullBuffer = Buffer.concat(buffers);

        try {
          fs.rmSync(sessionDir, { recursive: true, force: true });
        } catch (e) {}

        console.log(`[Chunk Upload] All ${totalChunks} chunks received (${(fullBuffer.length / (1024*1024)).toFixed(2)} MB), applying system update...`);
        return await executeSystemUpdate(fullBuffer, filename, updateType, res);
      }

      return res.json({
        success: true,
        chunkReceived: chunkIndex,
        totalChunks,
        isComplete: false
      });
    } catch (err: any) {
      console.error('[Chunk Upload Error]:', err);
      return res.status(500).json({ success: false, error: `فشل معالجة الجزء المرفوع: ${err.message}` });
    }
  });

  // System Update Upload & Installation Endpoint (Direct single request)
  app.post(["/api/system/update", "/api/system/update/", "/api/update", "/api/update/"], async (req, res) => {
    try {
      let buffer: Buffer;
      let filename = req.headers['x-filename'] ? decodeURIComponent(req.headers['x-filename'] as string) : '';
      let updateType = (req.headers['x-update-type'] as string) || '';

      if (Buffer.isBuffer(req.body) && req.body.length > 0) {
        buffer = req.body;
      } else if (req.body && req.body.fileBase64) {
        buffer = Buffer.from(req.body.fileBase64, 'base64');
        if (req.body.filename) filename = req.body.filename;
        if (req.body.updateType) updateType = req.body.updateType;
      } else {
        return res.status(400).json({ success: false, error: 'لم يتم استلام ملف التحديث (No file content provided)' });
      }

      return await executeSystemUpdate(buffer, filename, updateType, res);
    } catch (err: any) {
      console.error('[Update] Failed to install update:', err);
      return res.status(500).json({ success: false, error: `فشل تثبيت التحديث: ${err?.message || String(err)}` });
    }
  });

  // Universal fallback for any POST or PUT targeting state endpoints (e.g. /api/save, /api/update, /api/rates)
  app.use('/api', (req, res, next) => {
    if (req.method === 'POST' || req.method === 'PUT') {
      if (
        req.path === '/proxy' ||
        req.path === '/reset' ||
        req.path === '/clear' ||
        req.path === '/restore-defaults' ||
        req.path.startsWith('/system') ||
        req.path.startsWith('/upload')
      ) {
        return next();
      }
      return handlePostState(req, res);
    }
    next();
  });

  // Empty / Wipe all rates and currencies for clean testing
  app.post(["/api/clear", "/api/wipe", "/api/empty-data"], (_req, res) => {
    currentState.currencies = [];
    currentState.usdData = {
      buy100: 0,
      sell100: 0,
      officialRate100: 0,
      trend: "stable",
      lastUpdated: "",
      notes: "",
      unitMode: "100usd"
    };
    currentState.historyLogs = [];
    currentState.version = (currentState.version || 100) + 1;
    currentState.lastUpdated = new Date().toISOString();
    currentState.lastUpdatedTimestamp = Date.now();
    saveStateToDisk();
    broadcastSseUpdate('main', currentState);
    res.json({ success: true, message: "تم تفريغ كافة بيانات العملات والأسعار بنجاح للاختبار", state: currentState });
  });

  // Restore factory demo currencies
  app.post("/api/restore-defaults", (_req, res) => {
    currentState.currencies = defaultCurrencies;
    currentState.usdData = defaultUsdData;
    currentState.historyLogs = defaultHistoryLogs;
    currentState.shopInfo = defaultShopInfo;
    currentState.version = (currentState.version || 100) + 1;
    currentState.lastUpdated = new Date().toISOString();
    currentState.lastUpdatedTimestamp = Date.now();
    saveStateToDisk();
    broadcastSseUpdate('main', currentState);
    res.json({ success: true, message: "تمت استعادة العملات والبيانات الافتراضية بنجاح", state: currentState });
  });

  // Reset database to factory defaults endpoint (for admin maintenance)
  app.post("/api/reset", (_req, res) => {
    currentState = {
      usdData: defaultUsdData,
      currencies: defaultCurrencies,
      shopInfo: defaultShopInfo,
      historyLogs: defaultHistoryLogs,
      lastUpdated: new Date().toISOString(),
      lastUpdatedTimestamp: Date.now(),
      version: (currentState.version || 0) + 1
    };
    saveStateToDisk();
    broadcastSseUpdate();
    res.json({ success: true, message: "Database reset to defaults successfully" });
  });

  const buildDynamicManifest = (mode: 'admin' | 'display', rawBranch: string) => {
    const branchSlug = rawBranch ? sanitizeBranchSlug(rawBranch) : '';
    const shopName = currentState.shopInfo?.name || 'شركة عطاء الغري للصرافة';

    const startUrl = mode === 'admin'
      ? (branchSlug ? `/admin?branch=${encodeURIComponent(branchSlug)}` : '/admin')
      : (branchSlug ? `/display?branch=${encodeURIComponent(branchSlug)}` : '/display');

    if (mode === 'admin') {
      return {
        id: startUrl,
        name: `لوحة التحكم - ${shopName}`,
        short_name: 'لوحة التحكم',
        description: 'لوحة إدارة والتحكم بأسعار الصرف والعملات',
        start_url: startUrl,
        scope: '/admin',
        display: 'standalone',
        orientation: 'any',
        dir: 'rtl',
        lang: 'ar',
        background_color: '#081426',
        theme_color: '#0b1f3a',
        icons: [
          { src: '/icons/admin-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/admin-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/admin-icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      };
    }

    return {
      id: startUrl,
      name: `شاشة الأسعار - ${shopName}`,
      short_name: 'أسعار الصرف',
      description: 'شاشة عرض أسعار الصرف والعملات المباشرة',
      start_url: startUrl,
      scope: '/display',
      display: 'standalone',
      orientation: 'any',
      dir: 'rtl',
      lang: 'ar',
      background_color: '#0a0f1d',
      theme_color: '#008751',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    };
  };

  // Dynamic PWA Web App Manifest: Isolates Display Web App (/display) from Admin Web App (/admin)
  app.get('/api/manifest.json', (req, res) => {
    const referer = String(req.headers.referer || '');
    const mode =
      req.query.mode === 'admin' || (!req.query.mode && referer.includes('/admin'))
        ? 'admin'
        : 'display';
    let rawBranch = typeof req.query.branch === 'string' ? req.query.branch.trim() : '';
    if (!rawBranch && referer) {
      try {
        const refUrl = new URL(referer);
        rawBranch = refUrl.searchParams.get('branch') || '';
      } catch {}
    }
    const manifest = buildDynamicManifest(mode, rawBranch);

    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(manifest);
  });

  // Fallback dynamic manifest endpoints in case browser/OS resolves ./manifest.json or /manifest.json directly
  app.get(['/manifest.json', '/admin/manifest.json', '/display/manifest.json'], (req, res) => {
    const referer = String(req.headers.referer || '');
    const isAdmin =
      req.path.startsWith('/admin') ||
      req.query.mode === 'admin' ||
      (!req.path.startsWith('/display') && referer.includes('/admin'));
    let rawBranch = typeof req.query.branch === 'string' ? req.query.branch.trim() : '';
    if (!rawBranch && referer) {
      try {
        const refUrl = new URL(referer);
        rawBranch = refUrl.searchParams.get('branch') || '';
      } catch {}
    }
    const manifest = buildDynamicManifest(isAdmin ? 'admin' : 'display', rawBranch);
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(manifest);
  });

  // Ensure /sw.js is always served fresh with explicit Service-Worker-Allowed header
  app.get('/sw.js', (_req, res, next) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Service-Worker-Allowed', '/');
    next();
  });

  // Strictly protect API: return JSON 404 for any unhandled /api/* request to guarantee it never falls through to index.html
  app.all('/api/*', (req, res) => {
    console.warn(`[API 404] Requested endpoint not found: ${req.method} ${req.originalUrl}`);
    res.status(404).json({ 
      success: false, 
      error: `API endpoint not found on central server (${req.method} ${req.path})`,
      requestedPath: req.path,
      method: req.method
    });
  });

  const isAllowedHtmlPageRoute = (reqPath: string): boolean => {
    return (
      reqPath === '/admin' ||
      reqPath === '/admin/' ||
      reqPath === '/display' ||
      reqPath === '/display/'
    );
  };

  const isAndroidTvApkRequest = (req: express.Request): boolean => {
    const ua = String(req.headers['user-agent'] || '');
    const apkHeader = String(req.headers['x-ataa-tv-apk'] || '');
    return ua.includes('AtaaRatesTV') || apkHeader === '1' || apkHeader === 'true';
  };

  const applyScopedManifestToHtml = (html: string, req: express.Request): string => {
    const isAdmin = req.path.startsWith('/admin');
    const rawBranch = typeof req.query.branch === 'string' ? req.query.branch.trim() : '';
    const branchParam = rawBranch ? `&branch=${encodeURIComponent(sanitizeBranchSlug(rawBranch))}` : '';
    const manifestHref = `/api/manifest.json?mode=${isAdmin ? 'admin' : 'display'}${branchParam}`;
    const shopName = currentState.shopInfo?.name || 'شركة عطاء الغري للصرافة';

    let out = html
      .replace(/href=(["'])(?:\.?\/)?(?:api\/)?manifest\.json(?:\?[^"']*)?\1/gi, `href="${manifestHref}"`)
      .replace(/href=(["'])\.?\/favicon\.ico\1/gi, 'href="/favicon.ico"')
      .replace(
        /href=(["'])\.?\/icons\/icon-192\.png\1/gi,
        `href="${isAdmin ? '/icons/admin-icon-192.png' : '/icons/icon-192.png'}"`
      )
      .replace(
        /href=(["'])\.?\/apple-touch-icon\.png\1/gi,
        `href="${isAdmin ? '/icons/admin-apple-touch-icon.png' : '/apple-touch-icon.png'}"`
      );

    if (isAdmin) {
      out = out
        .replace(/<title>[^<]*<\/title>/i, `<title>لوحة التحكم - ${shopName}</title>`)
        .replace(
          /(<meta\s+name=["']apple-mobile-web-app-title["']\s+content=["'])[^"']*(["'][^>]*>)/i,
          '$1لوحة التحكم$2'
        )
        .replace(
          /(<meta\s+name=["']theme-color["']\s+content=["'])[^"']*(["'][^>]*>)/i,
          '$1#0b1f3a$2'
        )
        .replace(
          /(<meta\s+name=["']description["']\s+content=["'])[^"']*(["'][^>]*>)/i,
          '$1لوحة إدارة والتحكم بأسعار الصرف والعملات$2'
        );
    } else {
      out = out
        .replace(/<title>[^<]*<\/title>/i, `<title>شاشة الأسعار - ${shopName}</title>`)
        .replace(
          /(<meta\s+name=["']apple-mobile-web-app-title["']\s+content=["'])[^"']*(["'][^>]*>)/i,
          '$1أسعار الصرف$2'
        )
        .replace(
          /(<meta\s+name=["']theme-color["']\s+content=["'])[^"']*(["'][^>]*>)/i,
          '$1#008751$2'
        )
        .replace(
          /(<meta\s+name=["']description["']\s+content=["'])[^"']*(["'][^>]*>)/i,
          '$1شاشة عرض أسعار الصرف والعملات المباشرة$2'
        );
    }
    return out;
  };

  // Strictly block root `/` and `/index.html` for all regular browsers,
  // while isolating & allowing the Android TV APK (User-Agent: AtaaRatesTV) to connect cleanly without needing /display
  app.all(['/', '/index.html'], (req, res, next) => {
    if ((req.method === 'GET' || req.method === 'HEAD') && isAndroidTvApkRequest(req)) {
      return next();
    }
    return res.status(404).type('text/plain; charset=utf-8').send('404 Not Found');
  });

  // In production (bundled CJS), serve static files. In development (AI Studio), mount Vite middlewares
  if (!isDev) {
    const distCandidates = [
      path.resolve(__dirname), // when server.cjs is inside dist/
      path.resolve(__dirname, 'dist'),
      path.resolve(process.cwd(), 'dist'),
      path.resolve(APP_ROOT, 'dist'),
    ];
    const staticDistPath = distCandidates.find(p => fs.existsSync(path.join(p, 'index.html'))) || path.resolve(APP_ROOT, 'dist');
    console.log(`[Static Web Server] Serving pre-compiled frontend from: ${staticDistPath}`);
    
    // Robust asset serving: serve assets whether accessed on /admin, /admin/, /display, or /display/
    const assetsDir = path.join(staticDistPath, 'assets');
    if (fs.existsSync(assetsDir)) {
      app.use(['/assets', '/display/assets', '/admin/assets'], express.static(assetsDir));
    }
    
    // Disable directory index fallback so `/` NEVER serves index.html to normal browsers
    app.use(express.static(staticDistPath, { index: false }));

    // Serve SPA HTML exclusively on /admin, /display, or isolated Android TV APK requests on /
    app.get(['/', '/index.html', '/admin', '/admin/', '/display', '/display/'], (req, res) => {
      if ((req.path === '/' || req.path === '/index.html') && !isAndroidTvApkRequest(req)) {
        return res.status(404).type('text/plain; charset=utf-8').send('404 Not Found');
      }
      const indexHtmlPath = path.join(staticDistPath, 'index.html');
      const rawHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
      const scopedHtml = applyScopedManifestToHtml(rawHtml, req);
      res.status(200).set({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      }).send(scopedHtml);
    });

    // Reject all unknown routes with strict HTTP 404 (no fallback to index.html)
    app.use((_req, res) => {
      res.status(404).type('text/plain; charset=utf-8').send('404 Not Found');
    });
  } else {
    // Development mode: mount Vite with appType 'custom' so Vite never serves index.html on `/` or unknown routes
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "custom",
    });

    app.get(['/', '/index.html', '/admin', '/admin/', '/display', '/display/'], async (req, res, next) => {
      if ((req.path === '/' || req.path === '/index.html') && !isAndroidTvApkRequest(req)) {
        return res.status(404).type('text/plain; charset=utf-8').send('404 Not Found');
      }
      try {
        const indexHtmlPath = path.join(APP_ROOT, 'index.html');
        const rawHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, applyScopedManifestToHtml(rawHtml, req));
        res.status(200).set({
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        }).send(transformed);
      } catch (e) {
        next(e);
      }
    });

    // Serve public/ assets (like /manifest.json, /icons/*, /sounds/*, /ATAA-Rates-TV.apk) while blocking / and /index.html for browsers
    app.use(vite.middlewares);

    // Reject any remaining unknown routes with strict HTTP 404 (only allow /admin, /display, or isolated APK root)
    app.use((req, res, next) => {
      if (isAllowedHtmlPageRoute(req.path) || ((req.path === '/' || req.path === '/index.html') && isAndroidTvApkRequest(req))) {
        return next();
      }
      return res.status(404).type('text/plain; charset=utf-8').send('404 Not Found');
    });
  }

  // Resolve SSL Credentials (supports PFX or standard PEM CRT + KEY + CA-BUNDLE)
  const sslServerOptions = refreshActiveHttpsHandler();

  // Dual-protocol HTTP + HTTPS TCP multiplexer (used on port 8844 so BOTH http:// and https:// work,
  // or fast-rejects TLS when no SSL cert is present so browsers fall back to http:// immediately)
  const createDualProtocolMuxServer = (httpHandler: http.Server): net.Server => {
    return net.createServer({ pauseOnConnect: true }, (socket) => {
      socket.on('error', () => {
        try { if (!socket.destroyed) socket.destroy(); } catch {}
      });
      socket.setTimeout(10000);
      const onPrePeekTimeout = () => {
        try { if (!socket.destroyed) socket.destroy(); } catch {}
      };
      socket.once('timeout', onPrePeekTimeout);

      socket.once('readable', () => {
        socket.removeListener('timeout', onPrePeekTimeout);
        socket.setTimeout(0);
        const firstByte = socket.read(1) as Buffer | null;
        if (!firstByte || firstByte.length === 0) {
          try { if (!socket.destroyed) socket.destroy(); } catch {}
          return;
        }
        socket.unshift(firstByte);

        // 0x16 = TLS Handshake (ClientHello)
        const isTls = firstByte[0] === 0x16;
        if (isTls) {
          if (activeHttpsHandler) {
            activeHttpsHandler.emit('connection', socket);
            socket.resume();
          } else {
            // Reject TLS immediately (instead of hanging) so browser HTTPS-First upgrades fall back to HTTP cleanly
            try { if (!socket.destroyed) socket.destroy(); } catch {}
          }
        } else {
          httpHandler.emit('connection', socket);
          socket.resume();
        }
      });
    });
  };

  // 1. Primary Server on PORT (default 3000 for dev / IIS reverse proxy; dual-protocol if PORT === 8844)
  const httpServer = http.createServer(app);
  httpServer.on('clientError', (_err, sock) => {
    try { if (!sock.destroyed) sock.destroy(); } catch {}
  });

  if (PORT === 8844) {
    const primaryMux = createDualProtocolMuxServer(httpServer);
    primaryMux.on('error', (err: any) => {
      console.error(`[Dual-Protocol Listen Error on port ${PORT}]:`, err.message);
    });
    primaryMux.listen(8844, "0.0.0.0", () => {
      console.log(`==========================================================================`);
      console.log(` [✓] ATAA Rates Dual-Protocol Server (HTTP + HTTPS) running on port 8844`);
      console.log(` [✓] Central Database: ${DATABASE_FILE}`);
      console.log(`==========================================================================`);
    });
  } else {
    httpServer.on('error', (err: any) => {
      console.error(`[HTTP Listen Error on port ${PORT}]:`, err.message);
    });
    httpServer.listen(PORT, "0.0.0.0", () => {
      console.log(`==========================================================================`);
      console.log(` [✓] ATAA Rates Server running on http://0.0.0.0:${PORT}`);
      console.log(` [✓] In IIS / Cloudflare mode: Proxies traffic to internal port ${PORT} seamlessly.`);
      console.log(` [✓] Central Database: ${DATABASE_FILE}`);
      console.log(`==========================================================================`);
    });
  }

  // 2. Direct Access Port 8844: Dual-protocol HTTP + HTTPS (for direct external or Android TV access)
  if (PORT !== 8844) {
    try {
      const secondaryHttp = http.createServer(app);
      secondaryHttp.on('clientError', (_err, sock) => {
        try { if (!sock.destroyed) sock.destroy(); } catch {}
      });
      const secondaryMux = createDualProtocolMuxServer(secondaryHttp);
      secondaryMux.on('error', (err: any) => {
        if (err.code === 'EADDRINUSE') {
          console.log(` [Info] Port 8844 is handled by IIS or already in use.`);
        }
      });
      secondaryMux.listen(8844, "0.0.0.0", () => {
        console.log(` [Direct Access] Port 8844 active (Dual-Protocol HTTP${activeHttpsHandler ? ' + HTTPS' : ' + Fast TLS Fallback'})`);
      });
    } catch (e) {}
  }

  // 3. Optional Direct HTTPS server (port 443) if SSL certificates exist and port 443 is available
  if (sslServerOptions) {
    try {
      const httpsServer = https.createServer(sslServerOptions, app);
      httpsServer.on('error', (err: any) => {
        if (err.code === 'EADDRINUSE') {
          console.log(` [SSL Notice] Port 443 is bound by Windows IIS / Web Server (IIS terminates SSL for ataarates.net).`);
        } else {
          console.error(`[HTTPS Error on port 443]:`, err?.message);
        }
      });
      httpsServer.listen(443, "0.0.0.0", () => {
        console.log(` [✓] Direct HTTPS active on port 443: https://0.0.0.0:443`);
      });
    } catch (sslErr: any) {
      console.log(`[SSL Note] Direct 443 binding skipped (handled by IIS/Proxy):`, sslErr?.message);
    }
  }

  // Start local network UDP auto-discovery service for Android TV
  startUdpDiscoveryService(PORT, getBranchesList);
}

function startUdpDiscoveryService(httpPort: number = 3000, branchesGetter?: () => any[]) {
  try {
    const udpServer = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const DISCOVERY_PORT = 38844;

    udpServer.on('error', (err) => {
      console.warn('[UDP Discovery] Warning:', err.message);
      try { udpServer.close(); } catch {}
    });

    udpServer.on('message', (msg, rinfo) => {
      const text = msg.toString().trim();
      if (text.includes('ATAA_RATES') || text.includes('DISCOVER')) {
        const branches = branchesGetter ? branchesGetter().map((b: any) => ({ slug: b.slug, name: b.name })) : [];
        const payload = JSON.stringify({
          service: 'ATAA_RATES',
          isAtaaRates: true,
          name: currentState.shopInfo?.name || 'شركة عطاء الغري للصرافة',
          port: httpPort,
          version: currentState.version || 103,
          apiStatePath: '/api/state',
          displayPath: '/display',
          branches
        });
        const respBuf = Buffer.from(payload);
        udpServer.send(respBuf, 0, respBuf.length, rinfo.port, rinfo.address, () => {});
      }
    });

    udpServer.bind(DISCOVERY_PORT, () => {
      try {
        udpServer.setBroadcast(true);
        console.log(` [✓] ATAA Rates UDP Discovery Beacon active on UDP port ${DISCOVERY_PORT}`);
      } catch (e: any) {}
    });
  } catch (err: any) {
    console.warn('[UDP Discovery] Could not initialize:', err.message);
  }
}

startServer();
