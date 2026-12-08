import express from "express";
import path from "path";
import fs from "fs";
import http from "http";
import https from "https";
import net from "net";
import crypto from "crypto";
import os from "os";
import { exec, execSync, spawn } from "child_process";
import AdmZip from "adm-zip";
import {
  ALLOWED_SSL_EXTENSIONS,
  SslListenerState,
  SslValidationReport,
  archivePrivateKeyToVault,
  backupSingleSslFileBeforeDelete,
  chmodSecureFile,
  clearSslStaging,
  ensureSecureCertsDir,
  formatPortBindErrorArabic,
  generateCsrAndPrivateKey,
  getCsrForDownload,
  getGeneratedKeysDir,
  getPrivateKeyForAdminDownload,
  getSslStagingDir,
  importOrRestoreCsrFile,
  inspectAndValidateSsl,
  isAllowedSslFileName,
  listKeyVaultEntries,
  listRecoverableSslFiles,
  listSslStagingFiles,
  listWindowsStoreCertificates,
  pairCertificateWithWindowsStore,
  performLiveHttpsCheck,
  promoteStagedCertFiles,
  readSslConfig,
  restoreCertFilesFromBackup,
  restoreDeletedSslFile,
  sanitizeSslFileName,
  syncMatchedGeneratedKeyIntoActiveDir,
  verifyAdminAuthorization,
  writeSslConfig,
} from "./src/utils/sslManager";

// Determine base execution directory (supports both standard node and pkg executable)
const getAppBaseDir = () => {
  // @ts-ignore
  if (process.pkg) {
    return path.dirname(process.execPath);
  }
  return process.cwd();
};

const BASE_DIR = getAppBaseDir();
const DATA_DIR = path.join(BASE_DIR, "data");
const DATABASE_FILE = path.join(DATA_DIR, "exchange_rates_database.json");

// Ensure data folder exists
if (!fs.existsSync(DATA_DIR)) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (e) {}
}

// Initial standard data for fresh installation
const defaultUsdData = {
  buy100: 154000,
  sell100: 154500,
  buy50: 153000,
  sell50: 153500,
  buy20: 152000,
  sell20: 152500,
  buy10: 151000,
  sell10: 151500,
  stockRate: 154250,
  officialRate: 1320,
  lastUpdated: new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }),
  isDirectManualPrice: false
};

const defaultShopInfo = {
  name: "شركة عطاء الغري للصرافة",
  subTitle: "أسعار الصرف والعملات الأجنبية المباشرة",
  phone: "07801234567",
  address: "بغداد - الكرادة خارج",
  tickerText: "سعر صرف الدولار يتغير لحظياً • الرجاء مراجعة الكاشير لتأكيد العمليات الكبيرة • أوقات الدوام من 9 صباحاً حتى 8 مساءً",
  showTicker: true,
  usdDisplayMode: "full",
  fontFamily: "cairo",
  fontSize: "normal",
  fontWeight: "bold",
  showOfficialRate: true
};

const defaultCurrencies = [
  { id: 'eur', nameAr: 'يورو أوروبي', nameEn: 'Euro', code: 'EUR', symbol: '€', buyRate: 167500, sellRate: 169000, unit: 100, enabled: true, change: 0, order: 1 },
  { id: 'try', nameAr: 'ليرة تركية', nameEn: 'Turkish Lira', code: 'TRY', symbol: '₺', buyRate: 4400, sellRate: 4600, unit: 100, enabled: true, change: 0, order: 2 },
  { id: 'irr', nameAr: 'تومان إيراني', nameEn: 'Iranian Toman', code: 'IRR', symbol: 'تومان', buyRate: 2500, sellRate: 2600, unit: 100000, enabled: true, change: 0, order: 3 },
  { id: 'aed', nameAr: 'درهم إماراتي', nameEn: 'UAE Dirham', code: 'AED', symbol: 'د.إ', buyRate: 41800, sellRate: 42300, unit: 100, enabled: true, change: 0, order: 4 },
  { id: 'sar', nameAr: 'ريال سعودي', nameEn: 'Saudi Riyal', code: 'SAR', symbol: 'ر.س', buyRate: 40900, sellRate: 41400, unit: 100, enabled: true, change: 0, order: 5 },
  { id: 'jod', nameAr: 'دينار أردني', nameEn: 'Jordanian Dinar', code: 'JOD', symbol: 'د.أ', buyRate: 216000, sellRate: 219000, unit: 100, enabled: true, change: 0, order: 6 },
  { id: 'gbp', nameAr: 'جنيه إسترليني', nameEn: 'British Pound', code: 'GBP', symbol: '£', buyRate: 194000, sellRate: 197000, unit: 100, enabled: true, change: 0, order: 7 },
  { id: 'kwd', nameAr: 'دينار كويتي', nameEn: 'Kuwaiti Dinar', code: 'KWD', symbol: 'د.ك', buyRate: 498000, sellRate: 505000, unit: 100, enabled: true, change: 0, order: 8 }
];

const defaultHistoryLogs = [
  { id: '1', timestamp: new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }), title: 'تشغيل النظام المكتبي', detail: 'تم تشغيل برنامج أسعار الصرف بنجاح.' }
];

// In-memory application state
let currentState: any = {
  usdData: defaultUsdData,
  currencies: defaultCurrencies,
  shopInfo: defaultShopInfo,
  historyLogs: defaultHistoryLogs,
  lastUpdated: new Date().toISOString(),
  lastUpdatedTimestamp: Date.now(),
  version: 100
};

// Load database from disk
try {
  if (fs.existsSync(DATABASE_FILE)) {
    const raw = fs.readFileSync(DATABASE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      currentState = {
        ...currentState,
        ...parsed,
        usdData: { ...defaultUsdData, ...(parsed.usdData || {}) },
        shopInfo: { ...defaultShopInfo, ...(parsed.shopInfo || {}) },
        currencies: Array.isArray(parsed.currencies) && parsed.currencies.length > 0 ? parsed.currencies : defaultCurrencies,
        historyLogs: Array.isArray(parsed.historyLogs) && parsed.historyLogs.length > 0 ? parsed.historyLogs : defaultHistoryLogs,
        version: typeof parsed.version === 'number' ? parsed.version : 100,
        lastUpdated: parsed.lastUpdated || new Date().toISOString(),
        lastUpdatedTimestamp: typeof parsed.lastUpdatedTimestamp === 'number' ? parsed.lastUpdatedTimestamp : Date.now()
      };
      console.log(`[Database] Loaded successfully from: ${DATABASE_FILE}`);
    }
  } else {
    fs.writeFileSync(DATABASE_FILE, JSON.stringify(currentState, null, 2), 'utf-8');
    console.log(`[Database] Initialized new database at: ${DATABASE_FILE}`);
  }
} catch (err) {
  console.error('[Database] Read error, using defaults:', err);
}

// Save database to disk
const saveStateToDisk = () => {
  try {
    fs.writeFileSync(DATABASE_FILE, JSON.stringify(currentState, null, 2), 'utf-8');
  } catch (e) {
    console.error('[Database] Failed to write database to disk:', e);
  }
};

// Connected SSE clients
let sseClients: any[] = [];

const broadcastSseUpdate = () => {
  if (sseClients.length === 0) return;
  const payload = JSON.stringify({
    type: 'STATE_SYNC',
    version: currentState.version,
    lastUpdated: currentState.lastUpdated,
    lastUpdatedTimestamp: currentState.lastUpdatedTimestamp,
    state: currentState
  });

  const deadClients: any[] = [];
  sseClients.forEach((client) => {
    try {
      client.res.write(`event: update\ndata: ${payload}\n\n`);
    } catch (e) {
      deadClients.push(client);
    }
  });

  if (deadClients.length > 0) {
    sseClients = sseClients.filter((c) => !deadClients.includes(c));
  }
};

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

const getCertsDir = (): string => ensureSecureCertsDir(path.join(BASE_DIR, 'certs'));

let activeHttpsHandler: https.Server | null = null;
let port443Server: https.Server | null = null;
const port443Sockets = new Set<net.Socket>();
const sslRuntime: SslListenerState = {
  port443Active: false,
  port443Error: null,
  port8844Active: false,
  port8844HttpsReady: false,
  port8844Error: null,
  isHttpsActive: false,
  lastReloadAt: null,
  activeFingerprint: null,
};

const syncRuntimeHttpsFlag = () => {
  sslRuntime.port8844HttpsReady = sslRuntime.port8844Active && Boolean(activeHttpsHandler);
  sslRuntime.isHttpsActive = sslRuntime.port443Active || sslRuntime.port8844HttpsReady;
};

const closePort443Server = async (): Promise<void> => {
  const srv = port443Server;
  port443Server = null;
  sslRuntime.port443Active = false;
  if (!srv) {
    syncRuntimeHttpsFlag();
    return;
  }
  await new Promise<void>((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      resolve();
    };
    const forceTimer = setTimeout(() => {
      for (const sock of port443Sockets) {
        try { sock.destroy(); } catch {}
      }
      port443Sockets.clear();
      finish();
    }, 450);
    try {
      if (typeof (srv as any).closeIdleConnections === 'function') {
        (srv as any).closeIdleConnections();
      }
      srv.close(() => {
        clearTimeout(forceTimer);
        for (const sock of port443Sockets) {
          try { sock.destroy(); } catch {}
        }
        port443Sockets.clear();
        finish();
      });
    } catch {
      clearTimeout(forceTimer);
      finish();
    }
  });
  syncRuntimeHttpsFlag();
};

const bindPort443Server = async (opts: https.ServerOptions): Promise<{ active: boolean; error: string | null }> => {
  await closePort443Server();
  return new Promise((resolve) => {
    let settled = false;
    const finish = (active: boolean, error: string | null) => {
      if (settled) return;
      settled = true;
      sslRuntime.port443Active = active;
      sslRuntime.port443Error = error;
      syncRuntimeHttpsFlag();
      resolve({ active, error });
    };

    try {
      const new443 = https.createServer(opts, app);
      new443.on('connection', (sock: net.Socket) => {
        port443Sockets.add(sock);
        sock.on('close', () => port443Sockets.delete(sock));
      });
      new443.on('clientError', (_err, sock) => {
        try { if (!sock.destroyed) sock.destroy(); } catch {}
      });
      new443.on('error', (err: any) => {
        const friendly = formatPortBindErrorArabic(err, 443);
        if (!settled) {
          try { new443.close(); } catch {}
          port443Server = null;
          finish(false, friendly);
        } else {
          console.error('[Desktop HTTPS 443 Runtime Error]:', friendly);
          sslRuntime.port443Active = false;
          sslRuntime.port443Error = friendly;
          syncRuntimeHttpsFlag();
        }
      });
      new443.listen(443, '0.0.0.0', () => {
        port443Server = new443;
        console.log(' [✓] Direct Node.js HTTPS active on port 443: https://0.0.0.0:443');
        finish(true, null);
      });
    } catch (e: any) {
      finish(false, formatPortBindErrorArabic(e, 443));
    }
  });
};

let reloadMutex: Promise<any> = Promise.resolve();
const reloadHttpsListeners = async (options?: {
  forceDisable?: boolean;
  overridePfxPassword?: string;
  targetDomain?: string;
}): Promise<{
  validation: SslValidationReport;
  runtime: SslListenerState;
}> => {
  const task = reloadMutex.then(async () => {
    const certsDir = getCertsDir();
    const targetDomain = options?.targetDomain || currentState.shopInfo?.customDomain || 'ataarates.net';
    const validation = await inspectAndValidateSsl(
      certsDir,
      targetDomain,
      options?.overridePfxPassword
    );

    const shouldEnable =
      !options?.forceDisable &&
      currentState.shopInfo?.enableHttps !== false &&
      validation.canActivate &&
      Boolean(validation.secureOptions);

    const prevHandler = activeHttpsHandler;
    if (shouldEnable && validation.secureOptions) {
      try {
        const nextHandler = https.createServer(validation.secureOptions, app);
        nextHandler.on('clientError', (_err, sock) => {
          try { if (!sock.destroyed) sock.destroy(); } catch {}
        });
        activeHttpsHandler = nextHandler;
        sslRuntime.activeFingerprint = validation.certDetails?.fingerprint256 || null;
      } catch (e: any) {
        console.error('[Desktop SSL] Could not create HTTPS handler:', e?.message);
        activeHttpsHandler = null;
        sslRuntime.activeFingerprint = null;
      }
    } else {
      activeHttpsHandler = null;
      sslRuntime.activeFingerprint = null;
    }

    if (prevHandler && prevHandler !== activeHttpsHandler) {
      try {
        if (typeof (prevHandler as any).closeIdleConnections === 'function') {
          (prevHandler as any).closeIdleConnections();
        }
        prevHandler.close();
      } catch {}
    }

    if (shouldEnable && validation.secureOptions) {
      await bindPort443Server(validation.secureOptions);
    } else {
      await closePort443Server();
      sslRuntime.port443Error = null;
    }

    sslRuntime.lastReloadAt = new Date().toISOString();
    syncRuntimeHttpsFlag();
    return { validation, runtime: { ...sslRuntime } };
  });

  reloadMutex = task.catch(() => {});
  return task;
};

// Enable JSON & binary bodies up to 200MB for update uploads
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
    return res.status(400).json({
      success: false,
      error: `خطأ في استقبال البيانات: ${err.message || String(err)}`
    });
  }
  next();
});

// CORS headers for all local network requests
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, X-Filename, X-Update-Type, X-Upload-Id, X-Chunk-Index, X-Total-Chunks");
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});

// SSE Live Events Endpoint
app.get("/api/events", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");

  const clientId = Date.now().toString() + Math.random().toString(36).substring(2, 6);
  const newClient = { id: clientId, res };
  sseClients.push(newClient);

  // Send immediate initial sync
  const initialPayload = JSON.stringify({
    type: 'STATE_SYNC',
    version: currentState.version,
    lastUpdated: currentState.lastUpdated,
    lastUpdatedTimestamp: currentState.lastUpdatedTimestamp,
    state: currentState
  });
  res.write(`event: initial\ndata: ${initialPayload}\n\n`);

  // Heartbeat every 20s
  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping\n\n`);
    } catch (e) {
      clearInterval(heartbeat);
    }
  }, 20000);

  req.on("close", () => {
    clearInterval(heartbeat);
    sseClients = sseClients.filter(c => c.id !== clientId);
  });
});

// State API Endpoints
const stateRoutes = ["/api/state", "/api/rates", "/api/history", "/api/status", "/api/all"];

app.get(stateRoutes, (_req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.json({
    success: true,
    ...currentState,
    isDirectManualPrice: true,
    serverUptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

const handlePostState = (req: any, res: any) => {
  try {
    const body = req.body || {};
    let hasChanges = false;

    if (body.usdData && typeof body.usdData === 'object') {
      currentState.usdData = { ...currentState.usdData, ...body.usdData };
      hasChanges = true;
    }
    if (Array.isArray(body.currencies)) {
      currentState.currencies = body.currencies;
      hasChanges = true;
    }
    if (body.shopInfo && typeof body.shopInfo === 'object') {
      currentState.shopInfo = { ...currentState.shopInfo, ...body.shopInfo };
      hasChanges = true;
    }
    if (Array.isArray(body.historyLogs)) {
      currentState.historyLogs = body.historyLogs.slice(0, 50);
      hasChanges = true;
    }
    if (Array.isArray(body.users)) {
      currentState.users = body.users;
      hasChanges = true;
    }

    if (hasChanges) {
      currentState.version = (currentState.version || 100) + 1;
      currentState.lastUpdated = new Date().toISOString();
      currentState.lastUpdatedTimestamp = Date.now();
      saveStateToDisk();
      broadcastSseUpdate();
    }

    return res.json({
      success: true,
      message: "تم حفظ وتطبيق البيانات بنجاح",
      version: currentState.version,
      state: currentState
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
};

app.post(stateRoutes, handlePostState);
app.put(stateRoutes, handlePostState);

// Factory Reset
app.post("/api/reset", (_req, res) => {
  currentState = {
    usdData: defaultUsdData,
    currencies: defaultCurrencies,
    shopInfo: defaultShopInfo,
    historyLogs: defaultHistoryLogs,
    lastUpdated: new Date().toISOString(),
    lastUpdatedTimestamp: Date.now(),
    version: (currentState.version || 100) + 1
  };
  saveStateToDisk();
  broadcastSseUpdate();
  res.json({ success: true, message: "تمت استعادة إعدادات المصنع بنجاح" });
});

// System Info
app.get("/api/system/info", (_req, res) => {
  res.json({
    success: true,
    version: currentState.version || 100,
    appRoot: BASE_DIR,
    databaseFile: DATABASE_FILE,
    databaseExists: fs.existsSync(DATABASE_FILE),
    databaseSize: fs.existsSync(DATABASE_FILE) ? fs.statSync(DATABASE_FILE).size : 0,
    nodeVersion: process.version,
    platform: process.platform,
    uptimeSeconds: Math.floor(process.uptime()),
    capabilities: {
      csrReissue: true,
      stagingSsl: true,
      windowsStorePair: true,
      restart: true,
    },
    lastUpdated: currentState.lastUpdated,
    timestamp: new Date().toISOString()
  });
});

// System Backup
app.get("/api/system/backup", (_req, res) => {
  const timestamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="exchange_rates_backup_${timestamp}.json"`);
  res.send(JSON.stringify(currentState, null, 2));
});

// Network & Online Domain Configuration Endpoint
app.get("/api/system/network-config", (_req, res) => {
  const interfaces = os.networkInterfaces();
  const localIps: string[] = [];
  for (const name of Object.keys(interfaces)) {
    for (const netIf of interfaces[name] || []) {
      if (netIf.family === 'IPv4' && !netIf.internal) {
        localIps.push(netIf.address);
      }
    }
  }

  syncRuntimeHttpsFlag();
  res.json({
    success: true,
    currentPort: PORT,
    customDomain: currentState.shopInfo?.customDomain || "ataarates.net",
    serverPort: currentState.shopInfo?.serverPort || (sslRuntime.isHttpsActive ? 443 : (PORT === 3000 ? 80 : PORT)),
    enableHttps: Boolean(currentState.shopInfo?.enableHttps),
    isHttpsActive: sslRuntime.isHttpsActive,
    port443Active: sslRuntime.port443Active,
    port8844Active: sslRuntime.port8844Active,
    localIps: localIps,
    activeConnections: sseClients.length
  });
});

app.post("/api/system/network-config", async (req, res) => {
  try {
    const { customDomain, serverPort, customPort, enableHttps } = req.body || {};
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
        currentState.shopInfo.serverPort = p;
      }
    }
    if (!currentState.shopInfo.serverPort) {
      currentState.shopInfo.serverPort = currentState.shopInfo.enableHttps ? 443 : 80;
    }

    if (enableHttps !== undefined) {
      const wantsHttps = Boolean(enableHttps);
      if (wantsHttps) {
        currentState.shopInfo.enableHttps = true;
        const { validation, runtime } = await reloadHttpsListeners({
          targetDomain: currentState.shopInfo.customDomain,
        });
        if (!validation.canActivate || !runtime.isHttpsActive) {
          currentState.shopInfo.enableHttps = false;
          await reloadHttpsListeners({ forceDisable: true });
          const reason =
            validation.missingFiles[0] ||
            validation.validationErrors[0] ||
            runtime.port443Error ||
            'تعذر تفعيل HTTPS لأن الشهادة غير مكتملة أو غير مفعلة على السيرفر.';
          return res.status(400).json({
            success: false,
            error: reason,
            validation,
            runtime,
          });
        }
      } else {
        currentState.shopInfo.enableHttps = false;
        await reloadHttpsListeners({ forceDisable: true });
      }
    }

    currentState.version = (currentState.version || 100) + 1;
    currentState.lastUpdated = new Date().toISOString();
    currentState.lastUpdatedTimestamp = Date.now();
    saveStateToDisk();
    broadcastSseUpdate();

    syncRuntimeHttpsFlag();
    return res.json({
      success: true,
      message: `تم حفظ إعدادات الشبكة والدومين (${currentState.shopInfo.enableHttps ? 'HTTPS المباشر' : 'HTTP'}) بنجاح!`,
      customDomain: currentState.shopInfo.customDomain,
      serverPort: currentState.shopInfo.serverPort,
      enableHttps: Boolean(currentState.shopInfo.enableHttps),
      isHttpsActive: sslRuntime.isHttpsActive,
      port443Active: sslRuntime.port443Active,
      port8844Active: sslRuntime.port8844Active,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'فشل حفظ إعدادات الشبكة' });
  }
});

// Upload SSL Certificate (.crt, .ca-bundle, .key, .pem, .pfx, .p12) securely into certs/
// Preserves active working certificate untouched inside .staging/ until the new cert + matching key pass full validation!
app.post("/api/system/upload-ssl", async (req, res) => {
  try {
    const { fileName, fileContent, autoSetDomain, pfxPassword, autoActivate } = req.body || {};
    if (!fileName || !fileContent) {
      return res.status(400).json({ success: false, error: 'الملف أو محتواه غير موجود.' });
    }

    const safeName = sanitizeSslFileName(fileName);
    if (!isAllowedSslFileName(safeName)) {
      return res.status(400).json({
        success: false,
        error: `صيغة الملف غير مدعومة. الصيغ المدعومة فقط: ${ALLOWED_SSL_EXTENSIONS.join(' , ')}`
      });
    }

    const certsDir = getCertsDir();

    let buffer: Buffer;
    const lowerName = safeName.toLowerCase();
    if (typeof fileContent === 'string' && fileContent.startsWith('data:')) {
      const base64Data = fileContent.split(',')[1] || '';
      buffer = Buffer.from(base64Data, 'base64');
    } else if (
      typeof fileContent === 'string' &&
      (lowerName.endsWith('.pfx') || lowerName.endsWith('.p12') || lowerName.endsWith('.p7b') || lowerName.endsWith('.cer'))
    ) {
      const maybeText = fileContent.trim();
      buffer = maybeText.startsWith('-----BEGIN ')
        ? Buffer.from(fileContent, 'utf-8')
        : Buffer.from(fileContent, 'base64');
    } else {
      buffer = Buffer.from(String(fileContent), 'utf-8');
    }

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ success: false, error: 'الملف المرفوع فارغ.' });
    }

    if (pfxPassword !== undefined) {
      writeSslConfig(certsDir, { pfxPassword: String(pfxPassword) });
    }

    const targetDomain = currentState.shopInfo?.customDomain || 'ataarates.net';

    if (lowerName.endsWith('.csr')) {
      const csrImported = importOrRestoreCsrFile(certsDir, safeName, buffer);
      const domainToCheck = autoSetDomain && csrImported.domain ? csrImported.domain : targetDomain;
      let validation = await inspectAndValidateSsl(certsDir, domainToCheck);
      let runtimeSnapshot: SslListenerState = { ...sslRuntime };

      if (csrImported.matchedKeyFileName && validation.canActivate && (autoActivate || currentState.shopInfo?.enableHttps)) {
        if (!currentState.shopInfo) currentState.shopInfo = { ...defaultShopInfo };
        currentState.shopInfo.enableHttps = true;
        const reloaded = await reloadHttpsListeners({ targetDomain: domainToCheck });
        runtimeSnapshot = reloaded.runtime;
        validation = reloaded.validation;
        if (runtimeSnapshot.isHttpsActive) {
          currentState.version = (currentState.version || 100) + 1;
          saveStateToDisk();
          broadcastSseUpdate();
        }
      }

      const msg = csrImported.matchedKeyFileName
        ? (runtimeSnapshot.isHttpsActive
            ? `تم استقبال ملف CSR (${csrImported.fileName}) ومطابقته واسترجاع المفتاح الخاص (${csrImported.matchedKeyFileName}) وتفعيل HTTPS بنجاح!`
            : `تم استقبال ملف CSR (${csrImported.fileName}) ومطابقته واسترجاع المفتاح الخاص (${csrImported.matchedKeyFileName}) بنجاح!`)
        : `تم استقبال وحفظ ملف CSR (${csrImported.fileName}) للدومين (${csrImported.domain}) بنجاح! إذا كان لديك ملف المفتاح الخاص (.key) ارفعه أيضاً لتشغيل الشهادة.`;

      return res.json({
        success: true,
        staged: false,
        csrRestored: true,
        fileName: csrImported.fileName,
        csrData: {
          csrPem: csrImported.csrPem,
          csrFileName: csrImported.fileName,
          keyFileName: csrImported.matchedKeyFileName || `${csrImported.domain}.key`,
          domain: csrImported.domain,
          domains: csrImported.domains,
        },
        keyMatched: Boolean(csrImported.matchedKeyFileName),
        matchedKeyFileName: csrImported.matchedKeyFileName,
        message: msg,
        validation,
        isHttpsActive: runtimeSnapshot.isHttpsActive,
        listeners: runtimeSnapshot,
      });
    }

    // Always preserve an immutable fingerprint-indexed backup of any uploaded private key inside certs/vault/
    if (
      lowerName.endsWith('.key') ||
      (lowerName.endsWith('.pem') && buffer.toString('utf-8').includes('PRIVATE KEY'))
    ) {
      archivePrivateKeyToVault(certsDir, safeName, buffer, {
        source: 'uploaded',
        domain: targetDomain,
        passphrase: typeof pfxPassword === 'string' && pfxPassword ? pfxPassword : undefined,
      });
    }

    const currentActiveValidation = await inspectAndValidateSsl(certsDir, targetDomain);
    const existingStaged = listSslStagingFiles(certsDir);
    const useStaging = Boolean(
      currentActiveValidation.canActivate ||
        sslRuntime.isHttpsActive ||
        existingStaged.length > 0
    );

    if (useStaging) {
      const stagingDir = ensureSecureCertsDir(getSslStagingDir(certsDir));
      const stagedFilePath = path.join(stagingDir, safeName);
      fs.writeFileSync(stagedFilePath, buffer, { mode: 0o600 });
      chmodSecureFile(stagedFilePath);

      const effectivePfxPwd =
        typeof pfxPassword === 'string'
          ? pfxPassword
          : readSslConfig(certsDir).pfxPassword || '';

      let stagedValidation = await inspectAndValidateSsl(
        stagingDir,
        targetDomain,
        effectivePfxPwd,
        [certsDir, getGeneratedKeysDir(certsDir)]
      );

      let stagedDomainCandidate = targetDomain;
      if (autoSetDomain && stagedValidation.extractedDomains.length > 0) {
        stagedDomainCandidate = stagedValidation.extractedDomains[0].replace(/^\*\./, '');
        stagedValidation = await inspectAndValidateSsl(
          stagingDir,
          stagedDomainCandidate,
          effectivePfxPwd,
          [certsDir, getGeneratedKeysDir(certsDir)]
        );
      }

      if (!stagedValidation.canActivate) {
        const stagedFiles = listSslStagingFiles(certsDir);
        let pendingMsg = '';
        if (stagedValidation.hasCertificate && !stagedValidation.hasPrivateKey) {
          pendingMsg =
            `تم فحص (${safeName}) في المسودة — لم يُعثر على مفتاح خاص مطابق له على السيرفر. تم الإبقاء على الشهادة الحالية دون أي تعديل.`;
        } else if (stagedValidation.hasCertificate && !stagedValidation.keyMatchesCert) {
          pendingMsg =
            `تنبيه: الشهادة (${safeName}) لا تطابق المفتاح الخاص المحفوظ! تم الإبقاء على الشهادة القديمة دون حذف.`;
        } else if (stagedValidation.hasCertificate && stagedValidation.keyMatchesCert && stagedValidation.missingFiles.length > 0) {
          pendingMsg =
            `تم حفظ (${safeName}) ومطابقته مع المفتاح الخاص بنجاح! تبقّى رفع (${stagedValidation.missingFiles.join(' ، ')}) لاستبدال الشهادة القديمة.`;
        } else if (stagedValidation.validationErrors.length > 0) {
          pendingMsg =
            `لم تجتز الشهادة الجديدة الاختبار (${stagedValidation.validationErrors[0]}) — تم الإبقاء على الشهادة القديمة كما هي.`;
        } else {
          pendingMsg =
            `تم حفظ (${safeName}) في مسودة الاختبار. ارفع باقي ملفات الشهادة لاختبارها قبل استبدال الشهادة الحالية.`;
        }

        return res.json({
          success: true,
          staged: true,
          stagedApplied: false,
          message: pendingMsg,
          fileName: safeName,
          sizeBytes: buffer.length,
          stagedFiles,
          stagedValidation,
          validation: currentActiveValidation,
          isHttpsActive: sslRuntime.isHttpsActive,
          listeners: { ...sslRuntime },
        });
      }

      const { backupDir } = promoteStagedCertFiles(certsDir, stagedValidation);
      if (!currentState.shopInfo) currentState.shopInfo = { ...defaultShopInfo };
      if (autoSetDomain && stagedDomainCandidate) {
        currentState.shopInfo.customDomain = stagedDomainCandidate;
      }
      const prevHttpsFlag = Boolean(currentState.shopInfo.enableHttps);
      currentState.shopInfo.enableHttps = true;

      const reloaded = await reloadHttpsListeners({ targetDomain: currentState.shopInfo.customDomain });
      if (!reloaded.runtime.isHttpsActive || !reloaded.validation.canActivate) {
        restoreCertFilesFromBackup(certsDir, backupDir);
        currentState.shopInfo.enableHttps = prevHttpsFlag;
        await reloadHttpsListeners({ targetDomain: currentState.shopInfo.customDomain });
        return res.status(500).json({
          success: false,
          error:
            reloaded.runtime.port443Error ||
            'تعذر تشغيل مستمع HTTPS بالشهادة الجديدة — تمت استعادة الشهادة القديمة تلقائياً دون انقطاع.',
          validation: reloaded.validation,
          listeners: reloaded.runtime,
        });
      }

      currentState.version = (currentState.version || 100) + 1;
      saveStateToDisk();
      broadcastSseUpdate();

      return res.json({
        success: true,
        staged: true,
        stagedApplied: true,
        message: `تم فحص الشهادة الجديدة والتأكد من تطابقها مع المفتاح الخاص، واستبدال الشهادة القديمة وتفعيل HTTPS بنجاح!`,
        fileName: safeName,
        sizeBytes: buffer.length,
        extractedDomains: reloaded.validation.extractedDomains,
        certDetails: reloaded.validation.certDetails,
        appliedDomain: currentState.shopInfo?.customDomain,
        validation: reloaded.validation,
        isHttpsActive: reloaded.runtime.isHttpsActive,
        listeners: reloaded.runtime,
      });
    }

    const targetFilePath = path.join(certsDir, safeName);
    fs.writeFileSync(targetFilePath, buffer, { mode: 0o600 });
    chmodSecureFile(targetFilePath);

    let validation = await inspectAndValidateSsl(certsDir, targetDomain);

    if (autoSetDomain && validation.extractedDomains.length > 0) {
      if (!currentState.shopInfo) currentState.shopInfo = { ...defaultShopInfo };
      const primary = validation.extractedDomains[0].replace(/^\*\./, '');
      currentState.shopInfo.customDomain = primary;
      validation = await inspectAndValidateSsl(certsDir, primary);
    }

    if (validation.matchedGeneratedKeyFile) {
      syncMatchedGeneratedKeyIntoActiveDir(certsDir, validation.matchedGeneratedKeyFile);
      validation = await inspectAndValidateSsl(certsDir, currentState.shopInfo?.customDomain || targetDomain);
    }

    let windowsPairResult: any = null;
    if (
      process.platform === 'win32' &&
      validation.hasCertificate &&
      !validation.hasPrivateKey &&
      (lowerName.endsWith('.crt') || lowerName.endsWith('.cer') || lowerName.endsWith('.p7b') || lowerName.endsWith('.pem'))
    ) {
      windowsPairResult = await pairCertificateWithWindowsStore(certsDir, {
        targetDomain: currentState.shopInfo?.customDomain || targetDomain,
        certFileName: safeName,
        pfxPassword: typeof pfxPassword === 'string' && pfxPassword.length > 0 ? pfxPassword : undefined,
      });
      if (windowsPairResult.success) {
        validation = await inspectAndValidateSsl(certsDir, currentState.shopInfo?.customDomain || targetDomain);
      }
    }

    let runtimeSnapshot: SslListenerState = { ...sslRuntime };
    if (validation.canActivate && (autoActivate || currentState.shopInfo?.enableHttps)) {
      if (!currentState.shopInfo) currentState.shopInfo = { ...defaultShopInfo };
      currentState.shopInfo.enableHttps = true;
      const reloaded = await reloadHttpsListeners({ targetDomain: currentState.shopInfo.customDomain });
      runtimeSnapshot = reloaded.runtime;
      validation = reloaded.validation;
      if (runtimeSnapshot.isHttpsActive) {
        currentState.version = (currentState.version || 100) + 1;
        saveStateToDisk();
        broadcastSseUpdate();
      } else {
        currentState.shopInfo.enableHttps = false;
        await reloadHttpsListeners({ forceDisable: true });
      }
    } else if (currentState.shopInfo?.enableHttps && !validation.canActivate) {
      const reloaded = await reloadHttpsListeners({ targetDomain: currentState.shopInfo.customDomain });
      runtimeSnapshot = reloaded.runtime;
    }

    let message = validation.canActivate
      ? (runtimeSnapshot.isHttpsActive
          ? `تم رفع (${safeName}) والتحقق من تطابق المفتاح الخاص وتفعيل HTTPS مباشرة!`
          : `تم رفع (${safeName}) واجتياز التحقق، لكن تعذر ربط منفذ HTTPS (${runtimeSnapshot.port443Error || ''}).`)
      : (validation.hasCertificate && validation.keyMatchesCert && validation.missingFiles.length > 0
          ? `تم رفع (${safeName}) ومطابقته تلقائياً مع المفتاح الخاص المحفوظ! تبقّى رفع: ${validation.missingFiles.join(' ، ')}`
          : `تم حفظ (${safeName}) داخل مجلد certs. يرجى استكمال المتطلبات الناقصة لتفعيل HTTPS.`);

    if (windowsPairResult?.success && runtimeSnapshot.isHttpsActive) {
      message = `تم ربط (${safeName}) بالمفتاح الخاص المحفوظ في سيرفر الويندوز وتفعيل HTTPS مباشرة!`;
    } else if (windowsPairResult && !windowsPairResult.success && !validation.hasPrivateKey) {
      message = `تم حفظ (${safeName}) داخل مجلد certs. ${windowsPairResult.error || 'لم يُعثر على مفتاح خاص مطابق — أنشئ CSR من البرنامج أو ارفع ملف .key المطابق.'}`;
    }

    return res.json({
      success: true,
      staged: false,
      message,
      fileName: safeName,
      sizeBytes: buffer.length,
      extractedDomains: validation.extractedDomains,
      certDetails: validation.certDetails,
      appliedDomain: currentState.shopInfo?.customDomain,
      windowsPairResult,
      validation,
      isHttpsActive: runtimeSnapshot.isHttpsActive,
      listeners: runtimeSnapshot,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'فشل رفع ملف الشهادة' });
  }
});

// Clear pending staged SSL files safely without affecting active cert
app.delete("/api/system/ssl-staging", async (_req, res) => {
  try {
    const certsDir = getCertsDir();
    clearSslStaging(certsDir);
    return res.json({
      success: true,
      message: 'تم إلغاء المسودة المؤقتة مع الإبقاء على الشهادة الحالية كما هي.',
      stagedFiles: [],
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'تعذر مسح المسودة' });
  }
});

// Generate PKCS#10 CSR + RSA 2048/4096-bit Private Key (.key) directly inside certs/generated/
app.post("/api/system/ssl-generate-csr", async (req, res) => {
  try {
    if (req.body?.requesterRole && req.body.requesterRole !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'غير مصرح: إنشاء مفتاح SSL وطلب CSR متاح لمدير النظام فقط.',
      });
    }
    const certsDir = getCertsDir();
    const targetDomain = String(
      req.body?.domain || currentState.shopInfo?.customDomain || 'ataarates.net'
    )
      .trim()
      .toLowerCase();

    const keySize = Number(req.body?.keySize) === 4096 ? 4096 : 2048;

    const csrResult = generateCsrAndPrivateKey(certsDir, {
      domain: targetDomain,
      keySize,
      includeWww: req.body?.includeWww !== false,
      extraDomains: Array.isArray(req.body?.extraDomains) ? req.body.extraDomains : undefined,
      country: req.body?.country || 'IQ',
      state: req.body?.state || 'NAJAF',
      locality: req.body?.locality || 'NAJAF',
      organization: req.body?.organization || 'ATAA',
      organizationalUnit: req.body?.organizationalUnit || 'ATAA',
    });

    const validation = await inspectAndValidateSsl(
      certsDir,
      currentState.shopInfo?.customDomain || targetDomain
    );

    return res.json({
      success: true,
      message: `تم توليد المفتاح الخاص (RSA ${keySize}-bit) وحفظه بأمان على السيرفر (${csrResult.keyFileName}) وإنشاء ملف CSR بنجاح!`,
      ...csrResult,
      validation,
      listeners: { ...sslRuntime },
    });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || 'تعذر إنشاء طلب الشهادة (CSR).',
    });
  }
});

// Download generated CSR (.csr) for Namecheap Reissue
app.get("/api/system/ssl-download-csr", async (req, res) => {
  try {
    const certsDir = getCertsDir();
    const fileName = typeof req.query.fileName === 'string' ? req.query.fileName : undefined;
    const csrData = getCsrForDownload(certsDir, fileName);
    if (!csrData) {
      return res.status(404).json({ success: false, error: 'لم يتم العثور على ملف CSR مُنشأ بعد.' });
    }
    res.setHeader('Content-Type', 'application/pkcs10; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${csrData.fileName}"`);
    return res.send(csrData.csrPem);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'تعذر تنزيل ملف CSR' });
  }
});

// Explicitly block unauthenticated GET download of the Private Key
app.get("/api/system/ssl-download-key", (_req, res) => {
  return res.status(403).json({
    success: false,
    error: 'غير مصرح: تنزيل المفتاح الخاص يتطلب تأكيد صلاحيات المدير عبر POST.',
  });
});

// Admin-only Private Key download (protected by verified admin password or PIN)
app.post("/api/system/ssl-download-key", async (req, res) => {
  try {
    const auth = verifyAdminAuthorization(currentState as any, {
      adminUsername: req.body?.adminUsername,
      adminPassword: req.body?.adminPassword,
      pinCode: req.body?.pinCode,
      requesterRole: req.body?.requesterRole,
    });

    if (!auth.authorized) {
      return res.status(403).json({
        success: false,
        error: auth.error || 'غير مصرح بتنزيل المفتاح الخاص.',
      });
    }

    const certsDir = getCertsDir();
    const keyData = getPrivateKeyForAdminDownload(
      certsDir,
      typeof req.body?.keyFileName === 'string' ? req.body.keyFileName : undefined,
      typeof req.body?.spkiSha256 === 'string' ? req.body.spkiSha256 : undefined
    );
    if (!keyData) {
      return res.status(404).json({
        success: false,
        error: 'لم يتم العثور على ملف مفتاح خاص (.key) محفوظ على السيرفر.',
      });
    }

    return res.json({
      success: true,
      fileName: keyData.fileName,
      keyPem: keyData.keyPem,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'تعذر قراءة المفتاح الخاص.',
    });
  }
});

// OPTION 2: List certificates / pending CSRs in Windows Certificate Store (Zero IIS touched)
app.get("/api/system/ssl-windows-certs", async (_req, res) => {
  try {
    const result = listWindowsStoreCertificates();
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      supported: process.platform === 'win32',
      certs: [],
      error: err?.message || 'فشل فحص مخزن شهادات ويندوز.',
    });
  }
});

// OPTION 2: Pair uploaded .crt/.cer/.p7b (or existing Windows Store cert) with private key on this server and export PFX
app.post("/api/system/ssl-pair-windows", async (req, res) => {
  try {
    const certsDir = getCertsDir();
    const targetDomain = String(
      req.body?.domain || currentState.shopInfo?.customDomain || 'ataarates.net'
    )
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');

    const pairResult = await pairCertificateWithWindowsStore(certsDir, {
      targetDomain,
      certFileName: req.body?.certFileName,
      thumbprint: req.body?.thumbprint,
      pfxPassword: typeof req.body?.pfxPassword === 'string' ? req.body.pfxPassword : undefined,
    });

    if (!pairResult.success) {
      const validation = await inspectAndValidateSsl(certsDir, targetDomain);
      return res.status(400).json({
        success: false,
        code: pairResult.code,
        error: pairResult.error,
        validation,
        listeners: { ...sslRuntime },
      });
    }

    if (!currentState.shopInfo) currentState.shopInfo = { ...defaultShopInfo };
    currentState.shopInfo.enableHttps = true;
    const reloaded = await reloadHttpsListeners({ targetDomain });
    const { validation, runtime } = reloaded;

    if (validation.canActivate && runtime.isHttpsActive) {
      if (req.body?.usePort443) {
        currentState.shopInfo.serverPort = 443;
      }
      currentState.version = (currentState.version || 100) + 1;
      currentState.lastUpdated = new Date().toISOString();
      currentState.lastUpdatedTimestamp = Date.now();
      saveStateToDisk();
      broadcastSseUpdate();
    } else {
      currentState.shopInfo.enableHttps = false;
    }

    return res.json({
      success: true,
      message: runtime.isHttpsActive
        ? `${pairResult.message} وتم تفعيل HTTPS مباشرة!`
        : `${pairResult.message} (${validation.validationErrors[0] || runtime.port443Error || 'يرجى استكمال التحقق'})`,
      pfxFileName: pairResult.pfxFileName,
      thumbprint: pairResult.thumbprint,
      store: pairResult.store,
      isHttpsActive: runtime.isHttpsActive,
      listeners: runtime,
      validation,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'فشل ربط الشهادة مع مخزن سيرفر الويندوز.',
    });
  }
});

// Save / test PFX password cleanly without exposing password back
app.post("/api/system/ssl-pfx-password", async (req, res) => {
  try {
    const password = typeof req.body?.pfxPassword === 'string' ? req.body.pfxPassword : '';
    const certsDir = getCertsDir();
    writeSslConfig(certsDir, { pfxPassword: password });
    const targetDomain = currentState.shopInfo?.customDomain || 'ataarates.net';
    const reloaded = await reloadHttpsListeners({ targetDomain });
    const { validation, runtime } = reloaded;

    if (!validation.canActivate) {
      return res.status(400).json({
        success: false,
        error: validation.validationErrors[0] || validation.missingFiles[0] || 'كلمة مرور PFX غير صالحة أو الشهادة غير مكتملة.',
        validation,
        listeners: runtime,
      });
    }

    if (req.body?.activate && currentState.shopInfo) {
      currentState.shopInfo.enableHttps = runtime.isHttpsActive;
      currentState.version = (currentState.version || 100) + 1;
      saveStateToDisk();
      broadcastSseUpdate();
    }

    return res.json({
      success: true,
      message: 'تم التحقق من كلمة مرور PFX ومطابقة الشهادة بنجاح!',
      validation,
      isHttpsActive: runtime.isHttpsActive,
      listeners: runtime,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'فشل حفظ كلمة مرور PFX' });
  }
});

// Explicitly activate or deactivate direct Node.js HTTPS after real verification
app.post("/api/system/ssl-activate", async (req, res) => {
  try {
    const enable = req.body?.enable !== false;
    const targetDomain = String(req.body?.domain || currentState.shopInfo?.customDomain || 'ataarates.net')
      .trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');

    if (!currentState.shopInfo) currentState.shopInfo = { ...defaultShopInfo };

    if (!enable) {
      currentState.shopInfo.enableHttps = false;
      if (currentState.shopInfo.serverPort === 443) {
        currentState.shopInfo.serverPort = 80;
      }
      const reloaded = await reloadHttpsListeners({ forceDisable: true, targetDomain });
      currentState.version = (currentState.version || 100) + 1;
      saveStateToDisk();
      broadcastSseUpdate();
      return res.json({
        success: true,
        message: 'تم إيقاف HTTPS وإرجاع السيرفر إلى HTTP بأمان.',
        isHttpsActive: false,
        listeners: reloaded.runtime,
        validation: reloaded.validation,
      });
    }

    const certsDirForActivate = getCertsDir();
    const preCheck = await inspectAndValidateSsl(certsDirForActivate, targetDomain);
    if (preCheck.matchedGeneratedKeyFile) {
      syncMatchedGeneratedKeyIntoActiveDir(certsDirForActivate, preCheck.matchedGeneratedKeyFile);
    }

    currentState.shopInfo.enableHttps = true;
    const reloaded = await reloadHttpsListeners({ targetDomain });
    const { validation, runtime } = reloaded;

    if (!validation.canActivate) {
      currentState.shopInfo.enableHttps = false;
      await reloadHttpsListeners({ forceDisable: true, targetDomain });
      return res.status(400).json({
        success: false,
        error:
          validation.missingFiles.length > 0
            ? `الملفات أو المتطلبات الناقصة: ${validation.missingFiles.join('، ')}`
            : (validation.validationErrors[0] || 'فشل التحقق من صحة الشهادة قبل التفعيل.'),
        validation,
        listeners: runtime,
        isHttpsActive: false,
      });
    }

    if (!runtime.isHttpsActive) {
      currentState.shopInfo.enableHttps = false;
      return res.status(500).json({
        success: false,
        error: runtime.port443Error || 'تم التحقق من الشهادة ولكن تعذر تشغيل مستمع HTTPS على المنفذ 443 أو 8844.',
        validation,
        listeners: runtime,
        isHttpsActive: false,
      });
    }

    if (req.body?.usePort443) {
      currentState.shopInfo.serverPort = 443;
    }
    currentState.version = (currentState.version || 100) + 1;
    currentState.lastUpdated = new Date().toISOString();
    currentState.lastUpdatedTimestamp = Date.now();
    saveStateToDisk();
    broadcastSseUpdate();

    return res.json({
      success: true,
      message: runtime.port443Active
        ? 'تم التحقق من الشهادة وتفعيل HTTPS مباشرة على المنفذ 443 (و8844) بنجاح!'
        : `تم تفعيل HTTPS على المنفذ 8844، لكن المنفذ 443 غير متاح: ${runtime.port443Error || ''}`,
      isHttpsActive: runtime.isHttpsActive,
      port443Active: runtime.port443Active,
      port443Error: runtime.port443Error,
      listeners: runtime,
      validation,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'فشل تفعيل HTTPS' });
  }
});

// Delete an uploaded SSL file cleanly
app.delete("/api/system/ssl-file", async (req, res) => {
  try {
    const fileName = String(req.query.fileName || req.body?.fileName || '');
    if (!fileName) return res.status(400).json({ success: false, error: 'اسم الملف مطلوب.' });

    const safeName = sanitizeSslFileName(fileName);
    const certsDir = getCertsDir();
    const filePath = path.join(certsDir, safeName);

    if (fs.existsSync(filePath)) {
      backupSingleSslFileBeforeDelete(certsDir, safeName);
      fs.unlinkSync(filePath);
      const reloaded = await reloadHttpsListeners();
      if (!reloaded.validation.canActivate && currentState.shopInfo?.enableHttps) {
        currentState.shopInfo.enableHttps = false;
        saveStateToDisk();
        broadcastSseUpdate();
      }
      return res.json({
        success: true,
        message: `تم حذف الملف ${safeName} (مع حفظ نسخة احتياطية قابلة للاسترجاع) وتحديث حالة HTTPS.`,
        isHttpsActive: reloaded.runtime.isHttpsActive,
        listeners: reloaded.runtime,
        validation: reloaded.validation,
      });
    } else {
      return res.status(404).json({ success: false, error: 'الملف غير موجود.' });
    }
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'فشل حذف الملف' });
  }
});

app.post("/api/system/ssl-restore-file", async (req, res) => {
  try {
    const fileName = String(req.body?.fileName || req.query.fileName || '');
    const spkiSha256 = typeof req.body?.spkiSha256 === 'string' ? req.body.spkiSha256 : undefined;
    const restoreAsName = typeof req.body?.restoreAsName === 'string' ? req.body.restoreAsName : undefined;
    if (!fileName && !spkiSha256) return res.status(400).json({ success: false, error: 'اسم الملف أو بصمة المفتاح مطلوبة.' });

    const certsDir = getCertsDir();
    const restored = restoreDeletedSslFile(certsDir, fileName, { spkiSha256, restoreAsName });
    if (!restored.success) {
      return res.status(404).json({ success: false, error: restored.error || 'تعذر استرجاع الملف.' });
    }

    const targetDomain = currentState.shopInfo?.customDomain || 'ataarates.net';
    let validation = await inspectAndValidateSsl(certsDir, targetDomain);
    let runtimeSnapshot: SslListenerState = { ...sslRuntime };

    if (validation.canActivate) {
      if (!currentState.shopInfo) currentState.shopInfo = { ...defaultShopInfo };
      currentState.shopInfo.enableHttps = true;
      const reloaded = await reloadHttpsListeners({ targetDomain });
      validation = reloaded.validation;
      runtimeSnapshot = reloaded.runtime;
      if (runtimeSnapshot.isHttpsActive) {
        currentState.version = (currentState.version || 100) + 1;
        saveStateToDisk();
        broadcastSseUpdate();
      }
    }

    return res.json({
      success: true,
      fileName: restored.fileName,
      message: runtimeSnapshot.isHttpsActive
        ? `تم استرجاع الملف (${restored.fileName}) وتفعيل HTTPS بنجاح!`
        : `تم استرجاع الملف (${restored.fileName}) إلى مجلد certs/ بنجاح!`,
      validation,
      isHttpsActive: runtimeSnapshot.isHttpsActive,
      listeners: runtimeSnapshot,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'فشل استرجاع الملف' });
  }
});

// Real SSL Diagnostic endpoint for Desktop server
app.get("/api/system/ssl-status", async (req, res) => {
  try {
    const targetDomain = String(req.query.domain || currentState.shopInfo?.customDomain || "ataarates.net")
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/:\d+$/, '');
    const certsDir = getCertsDir();
    const validation = await inspectAndValidateSsl(certsDir, targetDomain);
    const sslCfg = readSslConfig(certsDir);
    syncRuntimeHttpsFlag();

    const configuredPort = currentState.shopInfo?.serverPort || (sslRuntime.isHttpsActive ? 443 : 80);
    const proto = sslRuntime.isHttpsActive ? 'https' : 'http';
    const suffix =
      (proto === 'https' && configuredPort === 443) || (proto === 'http' && configuredPort === 80)
        ? ''
        : `:${configuredPort}`;

    res.json({
      success: true,
      platform: process.platform,
      isWindowsServer: process.platform === 'win32',
      configuredDomain: targetDomain,
      targetUrl: `${proto}://${targetDomain}${suffix}/`,
      currentPort: PORT,
      serverPort: configuredPort,
      enableHttps: Boolean(currentState.shopInfo?.enableHttps),
      isHttpsActive: sslRuntime.isHttpsActive,
      listeners: {
        ...sslRuntime,
        httpPrimaryPort: PORT,
      },
      activeMode: validation.activeMode,
      canActivate: validation.canActivate,
      hasCertificate: validation.hasCertificate,
      hasPrivateKey: validation.hasPrivateKey,
      keyMatchesCert: validation.keyMatchesCert,
      matchedGeneratedKeyFile: validation.matchedGeneratedKeyFile || null,
      caChainValid: validation.caChainValid,
      caChainTrustedToRoot: validation.caChainTrustedToRoot,
      caChainError: validation.caChainError,
      caCertCount: validation.caCertCount,
      isSelfSigned: validation.isSelfSigned,
      domainMatches: validation.domainMatches,
      isExpired: validation.isExpired,
      notYetValid: validation.notYetValid,
      daysRemaining: validation.daysRemaining,
      hasPfxPassword: validation.hasPfxPassword,
      pfxPasswordValid: validation.pfxPasswordValid,
      pfxPasswordRequired: validation.pfxPasswordRequired,
      missingFiles: validation.missingFiles,
      validationErrors: validation.validationErrors,
      warnings: validation.warnings,
      uploadedFiles: validation.uploadedFiles,
      stagingFiles: listSslStagingFiles(certsDir),
      recoverableFiles: listRecoverableSslFiles(certsDir),
      certPublicKeySha256: validation.certPublicKeySha256 || null,
      keyVault: listKeyVaultEntries(certsDir, validation.certPublicKeySha256),
      files: validation.files,
      certDetails: validation.certDetails,
      extractedDomains: validation.extractedDomains,
      lastCsr: sslCfg.lastCsrPem
        ? {
            csrPem: sslCfg.lastCsrPem,
            domain: sslCfg.lastCsrDomain || targetDomain,
            csrFileName: sslCfg.lastCsrFileName || `${targetDomain}.csr`,
            keyFileName: sslCfg.lastCsrKeyFileName || `${targetDomain}.key`,
            keyBits: sslCfg.lastCsrKeyBits || 2048,
            publicKeySpkiSha256: sslCfg.lastCsrPublicKeySha256 || null,
            createdAt: sslCfg.lastCsrCreatedAt || null,
          }
        : null,
      generatedCsrs: Array.isArray(sslCfg.generatedKeys)
        ? sslCfg.generatedKeys.map((g) => ({
            id: g.id,
            domain: g.domain,
            domains: g.domains,
            keyBits: g.keyBits,
            country: g.country,
            organization: g.organization,
            csrFileName: g.csrFileName,
            keyFileName: g.keyFileName,
            publicKeySpkiSha256: g.publicKeySpkiSha256,
            createdAt: g.createdAt,
            csrPem: g.csrPem,
          }))
        : [],
      capabilities: {
        csrReissue: true,
        stagingSsl: true,
        windowsStorePair: true,
        restart: true,
        keyVault: true,
      },
      engineMode: 'Direct Node.js HTTP & HTTPS (Ports 443 / 8844 / 3000)',
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'خطأ أثناء فحص حالة SSL' });
  }
});

app.post("/api/system/test-ssl", async (req, res) => {
  const domain = req.body?.domain || currentState.shopInfo?.customDomain || 'ataarates.net';
  const rawPort = req.body?.port || (sslRuntime.port443Active ? 443 : 8844);
  const parsedPort = parseInt(String(rawPort || '443'), 10);
  const testPort = !isNaN(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 443;
  const result = await performLiveHttpsCheck(String(domain), testPort);
  return res.json(result);
});

app.post("/api/system/test-http", async (req, res) => {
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
        : (rawMsg || `تعذر الوصول المباشر للدومين (${cleanDomain}) عبر HTTP حالياً`)
    });
  }
});

// Store chunked upload parts in a temp directory
const CHUNKS_DIR = path.join(DATA_DIR, 'upload_chunks');
if (!fs.existsSync(CHUNKS_DIR)) {
  try { fs.mkdirSync(CHUNKS_DIR, { recursive: true }); } catch (e) {}
}

const executeDesktopUpdate = async (buffer: Buffer, filename: string, updateType: string, res: express.Response) => {
  if (!filename) filename = 'update.zip';

  const isZip = (filename && filename.toLowerCase().endsWith('.zip')) || 
                updateType === 'zip' || 
                (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b);

  if (isZip) {
    let dbBackupRaw: string | null = null;
    if (fs.existsSync(DATABASE_FILE)) {
      try {
        dbBackupRaw = fs.readFileSync(DATABASE_FILE, 'utf-8');
      } catch (e) {}
    }

    const zip = new AdmZip(buffer);
    const zipEntries = zip.getEntries();
    const extractedFiles: string[] = [];
    const skippedFiles: string[] = [];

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

      if (entryName.includes('..') || entryName.startsWith('/')) continue;

      const lowerName = entryName.toLowerCase();

      // Skip running Windows binaries and OS temp files
      if (lowerName.endsWith('.exe') || lowerName.endsWith('.dll') || lowerName.endsWith('.node') || lowerName.endsWith('.tmp') || lowerName.endsWith('.log') || lowerName.includes('thumbs.db') || lowerName.includes('.ds_store')) {
        skippedFiles.push(entryName);
        continue;
      }

      // Skip system folders
      if (lowerName.startsWith('node_modules/') || lowerName.startsWith('.git/') || lowerName.startsWith('.vscode/') || lowerName.startsWith('data/')) {
        skippedFiles.push(entryName);
        continue;
      }

      // Protect active database
      if (lowerName.includes('exchange_rates_database.json')) {
        skippedFiles.push(entryName);
        continue;
      }

      try {
        const baseResolved = path.resolve(BASE_DIR);
        const fullDestPath = path.resolve(baseResolved, entryName);
        if (!fullDestPath.startsWith(baseResolved + path.sep)) continue;
        if (entry.isDirectory || entryName.endsWith('/')) {
          fs.mkdirSync(fullDestPath, { recursive: true });
        } else {
          const newContent = entry.getData();
          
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
        console.warn(`[Desktop Update] Could not write file ${entryName}, skipping:`, fileErr?.message || fileErr);
        skippedFiles.push(entryName);
      }
    }

    if (dbBackupRaw && (!fs.existsSync(DATABASE_FILE) || fs.statSync(DATABASE_FILE).size === 0)) {
      fs.writeFileSync(DATABASE_FILE, dbBackupRaw, 'utf-8');
    }

    const newVersion = (currentState.version || 100) + 1;
    const totalExamined = extractedFiles.length + skippedFiles.length;
    const detailMsg = skippedFiles.length > 0
      ? `تحديث تراكمي ذكي: تم فحص ${totalExamined} ملفاً • تم استبدال ${extractedFiles.length} ملف معدل • تخطي ${skippedFiles.length} ملف متطابق دون لمسها.`
      : `تم تحديث ${extractedFiles.length} ملف بنجاح.`;

    currentState.version = newVersion;
    currentState.lastUpdated = new Date().toISOString();
    currentState.lastUpdatedTimestamp = Date.now();
    saveStateToDisk();
    broadcastSseUpdate();
    rebuildDesktopDistIfSourceOnlyUpdate(extractedFiles);
    const willRestart = scheduleDesktopRestartIfNeeded(extractedFiles);

    return res.json({
      success: true,
      message: detailMsg,
      version: newVersion,
      filesCount: extractedFiles.length,
      skippedCount: skippedFiles.length,
      totalChecked: totalExamined,
      restarting: willRestart,
    });
  } else {
    const text = buffer.toString('utf-8');
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object') {
      if (parsed.usdData) currentState.usdData = { ...currentState.usdData, ...parsed.usdData };
      if (Array.isArray(parsed.currencies)) currentState.currencies = parsed.currencies;
      if (parsed.shopInfo) currentState.shopInfo = { ...currentState.shopInfo, ...parsed.shopInfo };
      currentState.version = (currentState.version || 100) + 1;
      currentState.lastUpdated = new Date().toISOString();
      currentState.lastUpdatedTimestamp = Date.now();
      saveStateToDisk();
      broadcastSseUpdate();
      return res.json({ success: true, message: 'تم استيراد حزمة البيانات بنجاح!' });
    }
    return res.status(400).json({ success: false, error: 'ملف JSON غير صالح' });
  }
};

// Chunked Upload Endpoint for Desktop Server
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

      console.log(`[Desktop Chunk Upload] All ${totalChunks} chunks received (${(fullBuffer.length / (1024*1024)).toFixed(2)} MB), applying update...`);
      return await executeDesktopUpdate(fullBuffer, filename, updateType, res);
    }

    return res.json({
      success: true,
      chunkReceived: chunkIndex,
      totalChunks,
      isComplete: false
    });
  } catch (err: any) {
    console.error('[Desktop Chunk Upload Error]:', err);
    return res.status(500).json({ success: false, error: `فشل معالجة الجزء: ${err.message}` });
  }
});

// In-app Update via Zip/Json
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
      return res.status(400).json({ success: false, error: 'لم يتم استلام ملف التحديث' });
    }

    return await executeDesktopUpdate(buffer, filename, updateType, res);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: `فشل التحديث: ${err.message}` });
  }
});

const rebuildDesktopDistIfSourceOnlyUpdate = (extractedFiles: string[]): boolean => {
  // @ts-ignore
  if (process.pkg) return false;
  const hasDistIndex = extractedFiles.some((f) => f.replace(/\\/g, "/").toLowerCase() === "dist/index.html");
  const hasDistServer = extractedFiles.some((f) => f.replace(/\\/g, "/").toLowerCase() === "dist/server.cjs");
  const hasSourceChanges = extractedFiles.some((f) => {
    const lower = f.replace(/\\/g, "/").toLowerCase();
    return (
      lower.startsWith("src/") ||
      lower === "index.html" ||
      lower === "server.ts" ||
      lower === "desktop_server.ts" ||
      lower.startsWith("public/")
    );
  });
  if (!hasSourceChanges || (hasDistIndex && hasDistServer)) return false;

  const pkgPath = path.join(BASE_DIR, "package.json");
  const viteBin = path.join(BASE_DIR, "node_modules", ".bin", process.platform === "win32" ? "vite.cmd" : "vite");
  if (!fs.existsSync(pkgPath) || !fs.existsSync(viteBin)) return false;

  try {
    execSync("npm run build", { cwd: BASE_DIR, stdio: "pipe", timeout: 180000 });
    if (!extractedFiles.includes("dist/server.cjs")) extractedFiles.push("dist/server.cjs");
    if (!extractedFiles.includes("dist/index.html")) extractedFiles.push("dist/index.html");
    return true;
  } catch {
    return false;
  }
};

const scheduleDesktopRestartIfNeeded = (extractedFiles: string[], forceRestart: boolean = false) => {
  const backendUpdated = forceRestart || extractedFiles.some((f) => {
    const lower = String(f || '').toLowerCase();
    return (
      lower.includes('server.cjs') ||
      lower.endsWith('server.ts') ||
      lower.endsWith('desktop_server.ts') ||
      lower.includes('start_server.js') ||
      lower.includes('sslmanager')
    );
  });
  if (!backendUpdated) return false;

  if (process.env.ATAA_SUPERVISED === '1') {
    setTimeout(() => {
      closePort443Server().catch(() => {}).finally(() => process.exit(75));
    }, 900);
    return true;
  }

  const startScript = path.join(BASE_DIR, 'scripts', 'start_server.js');
  const distBundle = path.join(BASE_DIR, 'dist', 'server.cjs');
  const nextEntry = fs.existsSync(startScript)
    ? startScript
    : (fs.existsSync(distBundle) ? distBundle : '');
  if (!nextEntry || !fs.existsSync(nextEntry)) return false;

  const runtimeNode = [
    path.join(BASE_DIR, 'runtime', 'node.exe'),
    path.join(BASE_DIR, 'node_runtime', 'node.exe'),
  ].find((p) => fs.existsSync(p));

  // @ts-ignore
  if (process.pkg && !runtimeNode) return false;

  const nodeBin = runtimeNode || process.execPath;

  setTimeout(() => {
    try {
      const spawnEnv = { ...process.env, NODE_ENV: 'production', PORT: String(PORT || 3000) };
      const launcherJs = `setTimeout(function(){try{require('child_process').spawn(${JSON.stringify(nodeBin)},[${JSON.stringify(nextEntry)}],{cwd:${JSON.stringify(BASE_DIR)},env:process.env,detached:true,stdio:'ignore',windowsHide:true}).unref();}catch(e){}},2600);`;
      spawn(nodeBin, ['-e', launcherJs], {
        cwd: BASE_DIR,
        env: spawnEnv,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      }).unref();
    } catch {}
    setTimeout(() => {
      closePort443Server().catch(() => {}).finally(() => process.exit(0));
    }, 300);
  }, 800);
  return true;
};

app.post(["/api/system/restart", "/api/system/restart/"], (_req, res) => {
  const restarting = scheduleDesktopRestartIfNeeded([], true);
  return res.json({
    success: true,
    restarting,
    message: restarting ? 'جاري إعادة تشغيل محرك السيرفر تلقائياً...' : 'الرجاء إعادة تشغيل البرنامج لتفعيل التحديث.',
  });
});

// Cloud Status and Remote Version Check Endpoint for Desktop Server
const handleDesktopCloudCheck = async (req: express.Request, res: express.Response) => {
  try {
    const defaultCloudUrl = "https://ais-pre-o6u3ibeckha3ihj7rkr3vf-543727373284.europe-west2.run.app";
    const rawCloudUrl = (req.query?.cloudUrl as string) || (req.body?.cloudUrl as string) || defaultCloudUrl;
    const cloudUrl = rawCloudUrl.replace(/\/+$/, "");

    const response = await fetch(`${cloudUrl}/api/system/info`, {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });

    const checkCt = response.headers.get("content-type") || "";
    if (response.status === 301 || response.status === 302 || checkCt.includes("text/html")) {
      return res.status(200).json({
        success: false,
        cloudConnected: false,
        error: "رابط السحابة محمي بتسجيل الدخول. صدّر حزمة التحديث (.zip) من داخل المنصة وارفعها يدوياً.",
      });
    }

    if (!response.ok) {
      return res.status(200).json({ 
        success: false, 
        cloudConnected: false,
        error: "تعذر الوصول إلى سيرفر السحابة حالياً. يرجى تصدير حزمة التحديث (.zip) ورفعها يدوياً." 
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

app.get("/api/system/cloud-check", handleDesktopCloudCheck);
app.all(["/api/system/check-cloud-updates", "/api/system/check-cloud-updates/"], handleDesktopCloudCheck);

// Cloud One-Click Direct OTA Sync Endpoint for Desktop Server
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

    console.log(`[Desktop Cloud Sync] Requesting update package from: ${cloudUrl}/api/system/cloud-bundle`);

    const targetUrl = `${cloudUrl}/api/system/cloud-bundle`;
    const response = await fetch(targetUrl, {
      headers: {
        "User-Agent": "ExchangeRates-Desktop-Client/1.0",
        "Accept": "application/zip, application/octet-stream",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(60000),
    });

    const respCt = response.headers.get("content-type") || "";
    const redir = response.headers.get("location") || "";
    if (response.status === 301 || response.status === 302 || respCt.includes("text/html") || redir.includes("__cookie_check")) {
      throw new Error("رابط السحابة محمي بتسجيل الدخول. الحل: افتح المنصة في متصفحك -> تحديث البرنامج -> حزم ومثبتات -> «تصدير حزمة التحديث» ثم ارفع ملف الـ ZIP يدوياً هنا.");
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(`تعذر استلام حزمة التحديث من السحابة (كود ${response.status}): ${errText.slice(0, 100)}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.length < 100) {
      throw new Error("حزمة التحديث فارغة أو غير مكتملة");
    }
    if (!(buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b)) {
      throw new Error("الرابط أعاد صفحة ويب وليس ملف تحديث ZIP. يرجى تنزيل حزمة التحديث (.zip) من المنصة ورفعها يدوياً.");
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

      const baseResolved = path.resolve(BASE_DIR);
      const fullDestPath = path.resolve(baseResolved, entryName);
      if (!fullDestPath.startsWith(baseResolved + path.sep)) continue;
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
      title: "تحديث سحابي مباشر (Cloud OTA) ⚡",
      detail: `تم تحديث ملفات البرنامج تلقائياً من منصة السحابة بنجاح (${extractedFiles.length} ملف محدث).`,
    };

    currentState.historyLogs = [updateLog, ...(currentState.historyLogs || [])].slice(0, 50);
    currentState.version = newVersion;
    currentState.lastUpdated = new Date().toISOString();
    currentState.lastUpdatedTimestamp = Date.now();
    saveStateToDisk();
    broadcastSseUpdate();
    rebuildDesktopDistIfSourceOnlyUpdate(extractedFiles);
    const willRestart = scheduleDesktopRestartIfNeeded(extractedFiles);

    return res.json({
      success: true,
      message: `تم تحديث البرنامج بنجاح من منصة السحابة مباشرة! (${extractedFiles.length} ملف)`,
      version: newVersion,
      filesCount: extractedFiles.length,
      restarting: willRestart,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: `فشل التحديث السحابي: ${err.message}` });
  }
});

// GitHub Check Info Endpoint for Desktop Server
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
      "User-Agent": "ExchangeRates-Desktop-GitHub/1.0",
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

// GitHub Sync Endpoint for Desktop Server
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

    console.log(`[Desktop GitHub Sync] Downloading repository: ${owner}/${repo} (branch: ${branch})`);

    let buffer: Buffer | null = null;
    let usedBranch = branch;

    const downloadZip = async (targetBranch: string) => {
      let zipUrl = `https://github.com/${owner}/${repo}/archive/refs/heads/${targetBranch}.zip`;
      let headers: Record<string, string> = {
        "User-Agent": "ExchangeRates-Desktop-GitHub/1.0",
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
        console.warn("[Desktop GitHub Sync] Primary fetch failed:", fetchErr?.message || fetchErr);
        return null;
      }

      if (resp.status === 302 || resp.status === 301) {
        const redirectLocation = resp.headers.get("location");
        if (redirectLocation) {
          try {
            resp = await fetch(redirectLocation, {
              headers: {
                "User-Agent": "ExchangeRates-Desktop-GitHub/1.0",
                ...(token ? { "Authorization": `Bearer ${token.trim()}` } : {})
              },
              redirect: "follow",
              signal: AbortSignal.timeout(15000),
            });
          } catch (redirErr: any) {
            console.warn("[Desktop GitHub Sync] Redirect fetch failed:", redirErr?.message || redirErr);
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

      const fullDestPath = path.join(BASE_DIR, entryName);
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
      detail: `تم تحديث البرنامج تلقائياً من GitHub (${owner}/${repo} - ${usedBranch}) بنجاح (${extractedFiles.length} ملف محدث).`,
    };

    currentState.historyLogs = [updateLog, ...(currentState.historyLogs || [])].slice(0, 50);
    currentState.version = newVersion;
    currentState.lastUpdated = new Date().toISOString();
    currentState.lastUpdatedTimestamp = Date.now();
    saveStateToDisk();
    broadcastSseUpdate();

    rebuildDesktopDistIfSourceOnlyUpdate(extractedFiles);
    const willRestart = scheduleDesktopRestartIfNeeded(extractedFiles);

    return res.json({
      success: true,
      message: `تم تحديث البرنامج بنجاح من مستودع GitHub! (${extractedFiles.length} ملف محدث)`,
      version: newVersion,
      filesCount: extractedFiles.length,
      restarting: willRestart,
    });
  } catch (err: any) {
    return res.status(200).json({ 
      success: false, 
      error: `تعذر التحديث من GitHub: ${err?.message || 'خطأ في الاتصال'}. يرجى استخدام حزمة التحديث الجاهزة (2.1 MB).` 
    });
  }
});

// =========================================================================
// Android TV APK & Multi-Branch TV Subsystem
// =========================================================================

const BRANCHES_FILE = path.join(DATA_DIR, 'branches.json');
const getBranchesList = (): any[] => {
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
    },
    {
      name: 'فرع النجف الأشرف',
      slug: 'najaf',
      subtitle: 'النجف - حي الأمير',
      createdAt: new Date().toISOString()
    },
    {
      name: 'فرع المثنى',
      slug: 'muthanna',
      subtitle: 'حي المثنى',
      createdAt: new Date().toISOString()
    },
    {
      name: 'فرع الكوفة',
      slug: 'kufa',
      subtitle: 'الكوفة - السوق المركزي',
      createdAt: new Date().toISOString()
    }
  ];
};

app.get("/api/branches", (_req, res) => {
  res.json({ success: true, branches: getBranchesList() });
});

app.get(["/api/discovery", "/api/system/discovery", "/api/tv-discovery"], (_req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.json({
    success: true,
    service: "ATAA_RATES",
    isAtaaRates: true,
    name: currentState.shopInfo?.name || "شركة عطاء الغري للصرافة",
    version: currentState.version || 103,
    apiStatePath: "/api/state",
    displayPath: "/display",
    branches: getBranchesList().map(b => ({ slug: b.slug, name: b.name })),
    timestamp: Date.now()
  });
});

function findBaseApk(): { buffer: Buffer; sourcePath: string } | null {
  const possiblePaths = [
    path.join(BASE_DIR, 'public', 'ATAA-Rates-TV.apk'),
    path.join(BASE_DIR, 'dist', 'ATAA-Rates-TV.apk'),
    path.join(BASE_DIR, 'ATAA-Rates-TV.apk'),
    path.join(process.cwd(), 'public', 'ATAA-Rates-TV.apk'),
    path.join(process.cwd(), 'dist', 'ATAA-Rates-TV.apk'),
    path.join(process.cwd(), 'ATAA-Rates-TV.apk'),
    path.join(__dirname, 'public', 'ATAA-Rates-TV.apk'),
    path.join(__dirname, 'dist', 'ATAA-Rates-TV.apk'),
    path.join(__dirname, 'ATAA-Rates-TV.apk')
  ];
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      try {
        const buf = fs.readFileSync(p);
        if (buf.length > 50000) {
          return { buffer: buf, sourcePath: p };
        }
      } catch (e) {}
    }
  }
  return null;
}

function injectBranchConfigToApk(baseApkBuf: Buffer, configObj: any): Buffer {
  try {
    const magic = Buffer.from('APK Sig Block 42');
    const magicIdx = baseApkBuf.indexOf(magic);
    if (magicIdx === -1) return baseApkBuf;

    const oldBlockSize = baseApkBuf.readBigUInt64LE(magicIdx - 8);
    const blockStart = magicIdx - Number(oldBlockSize) + 8;
    if (blockStart < 0 || blockStart >= magicIdx) return baseApkBuf;

    const payload = Buffer.from(JSON.stringify(configObj), 'utf8');
    const pairId = 0x71777777; // Walle channel block id
    const pairLength = 4 + payload.length;
    
    const pairHeader = Buffer.alloc(8 + 4);
    pairHeader.writeBigUInt64LE(BigInt(pairLength), 0);
    pairHeader.writeUInt32LE(pairId, 8);
    const pairBuf = Buffer.concat([pairHeader, payload]);

    const newBlockSize = oldBlockSize + BigInt(pairBuf.length);

    // Read EOCD
    const eocdMagic = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
    const eocdIdx = baseApkBuf.lastIndexOf(eocdMagic);
    if (eocdIdx === -1) return baseApkBuf;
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
    const found = findBaseApk();
    if (!found) {
      return res.status(404).json({ success: false, error: "ملف تطبيق التلفزيون غير موجود على السيرفر" });
    }

    let rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : (typeof req.query.displayUrl === 'string' ? req.query.displayUrl.trim() : '');
    let branchSlug = typeof req.query.branch === 'string' ? req.query.branch.trim() : '';
    let branchName = typeof req.query.branchName === 'string' ? req.query.branchName.trim() : '';
    const company = typeof req.query.company === 'string' ? req.query.company.trim() : '';
    const licenseKey = typeof req.query.licenseKey === 'string' ? req.query.licenseKey.trim() : '';

    if (rawUrl && !rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      rawUrl = 'https://' + rawUrl;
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

    const baseBuffer = found.buffer;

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
    const found = findBaseApk();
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
      displayUrl = 'https://' + displayUrl;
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

    const baseBuffer = found.buffer;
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
  const found = findBaseApk();
  if (!found) {
    return res.status(404).send("ATAA-Rates-TV.apk not found");
  }
  res.setHeader("Content-Type", "application/vnd.android.package-archive");
  res.setHeader("Content-Disposition", 'attachment; filename="ATAA-Rates-TV.apk"');
  res.setHeader("Content-Length", found.buffer.length.toString());
  res.setHeader("Cache-Control", "no-cache");
  return res.send(found.buffer);
});

const ensureDesktopAdsDir = () => {
  const adsDir = path.join(BASE_DIR, 'public', 'uploads', 'ads');
  if (!fs.existsSync(adsDir)) {
    fs.mkdirSync(adsDir, { recursive: true });
  }
  return adsDir;
};

app.use(['/uploads', '/display/uploads', '/admin/uploads'], (req, res, next) => {
  const uploadsDir = path.join(BASE_DIR, 'public', 'uploads');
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

app.post("/api/upload-ad-media-chunk", (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const adsDir = ensureDesktopAdsDir();
    const bodyObj = (!Buffer.isBuffer(req.body) && req.body && typeof req.body === 'object') ? req.body : {};
    const uploadId = String(req.query.uploadId || req.headers['x-upload-id'] || bodyObj.uploadId || '').replace(/[^a-zA-Z0-9_-]/g, '');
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
      return res.json({ success: true, completed: true, url: `/uploads/ads/${uniqueName}`, filename: uniqueName, size: finalStat.size });
    }
    const stat = fs.statSync(tempFilePath);
    return res.json({ success: true, completed: false, chunkIndex, receivedBytes: stat.size });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'فشل رفع جزء من الفيديو' });
  }
});

app.post("/api/upload-ad-media", (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const adsDir = ensureDesktopAdsDir();
    const rawHeaderName = (req.query.filename as string | undefined) || (req.headers['x-filename'] as string | undefined);
    const body = req.body || {};
    let originalName = rawHeaderName || body.filename || 'ad_media';
    try { originalName = decodeURIComponent(originalName); } catch {}
    originalName = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const ext = path.extname(originalName) || (body.type === 'video' ? '.mp4' : '.jpg');
    const uniqueName = `ad_${Date.now()}_${Math.random().toString(36).substring(2, 7)}${ext}`;
    const targetFilePath = path.join(adsDir, uniqueName);
    if (Buffer.isBuffer(req.body) && req.body.length > 0) {
      fs.writeFileSync(targetFilePath, req.body);
      return res.json({ success: true, url: `/uploads/ads/${uniqueName}`, filename: uniqueName, size: req.body.length });
    }
    const base64Data = body.data as string | undefined;
    if (base64Data && typeof base64Data === 'string') {
      const commaIdx = base64Data.indexOf(',');
      const cleanBase64 = commaIdx >= 0 ? base64Data.substring(commaIdx + 1) : base64Data;
      const fileBuffer = Buffer.from(cleanBase64, 'base64');
      fs.writeFileSync(targetFilePath, fileBuffer);
      return res.json({ success: true, url: `/uploads/ads/${uniqueName}`, filename: uniqueName, size: fileBuffer.length });
    }
    return res.status(400).json({ success: false, error: 'No media data provided or empty file' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Failed to save media' });
  }
});

app.get("/api/ad-media-files", (_req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const adsDir = ensureDesktopAdsDir();
    const files = fs.readdirSync(adsDir).filter(f => !f.startsWith('.tmp_'));
    const list = files.map(filename => {
      try {
        const stat = fs.statSync(path.join(adsDir, filename));
        const ext = path.extname(filename).toLowerCase();
        const isVideo = ext === '.mp4' || ext === '.webm' || ext === '.mov' || ext === '.m4v' || ext === '.mkv';
        return { filename, url: `/uploads/ads/${filename}`, size: stat.size, mtime: stat.mtimeMs, type: isVideo ? 'video' : 'image' };
      } catch {
        return null;
      }
    }).filter(Boolean).sort((a: any, b: any) => b.mtime - a.mtime);
    return res.json({ success: true, files: list });
  } catch (e: any) {
    return res.status(500).json({ success: false, error: e.message || 'Failed to list ad files' });
  }
});

// Serve Static Frontend
// 1. Check local dist folder next to the exe or cwd
// 2. Check bundled snapshot __dirname/dist
let distPath = path.join(BASE_DIR, 'dist');
if (!fs.existsSync(path.join(distPath, 'index.html'))) {
  const internalDist = path.join(__dirname, 'dist');
  if (fs.existsSync(path.join(internalDist, 'index.html'))) {
    distPath = internalDist;
  }
}

const desktopAssetsDir = path.join(distPath, 'assets');
if (fs.existsSync(desktopAssetsDir)) {
  app.use(['/assets', '/display/assets', '/admin/assets'], express.static(desktopAssetsDir));
}

const isDesktopApkRequest = (req: express.Request): boolean => {
  const ua = String(req.headers['user-agent'] || '');
  return ua.includes('AtaaRatesTV');
};

app.all(['/', '/index.html'], (req, res, next) => {
  if ((req.method === 'GET' || req.method === 'HEAD') && isDesktopApkRequest(req)) {
    return next();
  }
  return res.status(404).type('text/plain; charset=utf-8').send('404 Not Found');
});

const sanitizeDesktopBranchSlug = (slug: string): string => {
  let s = '';
  try {
    s = decodeURIComponent(String(slug || '')).trim().toLowerCase();
  } catch {
    s = String(slug || '').trim().toLowerCase();
  }
  s = s.replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 60);
  if (!s || s.replace(/[-_]/g, '').length === 0) return 'main';
  if (s === '-----') return 'muthanna';
  return s;
};

const buildDesktopDynamicManifest = (mode: 'admin' | 'display', rawBranch: string) => {
  const branchSlug = rawBranch ? sanitizeDesktopBranchSlug(rawBranch) : '';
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
        { src: '/icons/admin-icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
      ]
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
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  };
};

const applyDesktopScopedManifestToHtml = (html: string, req: express.Request): string => {
  const isAdmin = req.path.startsWith('/admin');
  const rawBranch = typeof req.query.branch === 'string' ? req.query.branch.trim() : '';
  const branchParam = rawBranch ? `&branch=${encodeURIComponent(sanitizeDesktopBranchSlug(rawBranch))}` : '';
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

// Dynamic PWA Web App Manifest: Isolates Display (/display) from Admin (/admin) on Desktop Server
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
  const manifest = buildDesktopDynamicManifest(mode, rawBranch);

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json(manifest);
});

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
  const manifest = buildDesktopDynamicManifest(isAdmin ? 'admin' : 'display', rawBranch);
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json(manifest);
});

app.get('/sw.js', (_req, res, next) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Service-Worker-Allowed', '/');
  next();
});

app.use(express.static(distPath, { index: false }));

app.get(['/', '/index.html', '/admin', '/admin/', '/display', '/display/'], (req, res) => {
  if ((req.path === '/' || req.path === '/index.html') && !isDesktopApkRequest(req)) {
    return res.status(404).type('text/plain; charset=utf-8').send('404 Not Found');
  }
  const indexPath = path.join(distPath, 'index.html');
  if (fs.existsSync(indexPath)) {
    try {
      const rawHtml = fs.readFileSync(indexPath, 'utf-8');
      const scopedHtml = applyDesktopScopedManifestToHtml(rawHtml, req);
      res.status(200).set({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate'
      }).send(scopedHtml);
    } catch {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(indexPath);
    }
  } else {
    res.status(500).send(`<h2>الرجاء وضع مجلد dist بجانب ملف التشغيل</h2>`);
  }
});

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found' });
  }
  return res.status(404).type('text/plain; charset=utf-8').send('404 Not Found');
});

// Helper to get local Wi-Fi / Ethernet IPv4 addresses
const getLocalIpAddresses = (): string[] => {
  const interfaces = os.networkInterfaces();
  const addresses: string[] = [];
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push(net.address);
      }
    }
  }
  return addresses;
};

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

      const isTls = firstByte[0] === 0x16;
      if (isTls) {
        if (activeHttpsHandler) {
          activeHttpsHandler.emit('connection', socket);
          socket.resume();
        } else {
          try { if (!socket.destroyed) socket.destroy(); } catch {}
        }
      } else {
        httpHandler.emit('connection', socket);
        socket.resume();
      }
    });
  });
};

async function startDesktopServer() {
  const httpServer = http.createServer(app);
  httpServer.on('clientError', (_err, sock) => {
    try { if (!sock.destroyed) sock.destroy(); } catch {}
  });

  if (PORT === 8844) {
    const primaryMux = createDualProtocolMuxServer(httpServer);
    primaryMux.on('error', (err: any) => {
      sslRuntime.port8844Active = false;
      sslRuntime.port8844Error = formatPortBindErrorArabic(err, 8844);
      syncRuntimeHttpsFlag();
      console.error(`[Dual-Protocol Listen Error on port 8844]:`, err.message);
    });
    primaryMux.listen(8844, '0.0.0.0', () => {
      sslRuntime.port8844Active = true;
      sslRuntime.port8844Error = null;
      syncRuntimeHttpsFlag();
      console.log(` [✓] ATAA Rates Dual-Protocol (HTTP + HTTPS) running on port 8844`);
    });
  } else {
    httpServer.listen(PORT, '0.0.0.0', () => {
      const localIps = getLocalIpAddresses();
      const mainIp = localIps[0] || '127.0.0.1';

      console.log("\n==========================================================================");
      console.log("          ★ برنامج إدارة وشاشات عرض أسعار الصرف - العراق ★");
      console.log("            Iraq Currency Exchange System - Desktop Edition");
      console.log("==========================================================================");
      console.log(` [✓] السيرفر يعمل بنجاح على المنفذ: ${PORT}`);
      console.log(` [✓] لوحة التحكم على هذا الحاسوب: http://localhost:${PORT}/admin`);
      console.log(` [✓] شاشة العرض للتلفزيون والموبايل: http://${mainIp}:${PORT}/display`);
      console.log(` [✓] Direct Node.js Web & SSL Engine (no IIS dependency)`);
      console.log(` [✓] قاعدة البيانات: ${DATABASE_FILE}`);
      console.log("==========================================================================\n");

      if (process.platform === 'win32') {
        try {
          exec(`start http://localhost:${PORT}/admin`);
        } catch (e) {}
      }
    });
  }

  // Direct Access Port 8844 (Dual-Protocol HTTP + HTTPS simultaneously)
  if (PORT !== 8844) {
    try {
      const secondaryHttp = http.createServer(app);
      secondaryHttp.on('clientError', (_err, sock) => {
        try { if (!sock.destroyed) sock.destroy(); } catch {}
      });
      const secondaryMux = createDualProtocolMuxServer(secondaryHttp);
      secondaryMux.on('error', (err: any) => {
        sslRuntime.port8844Active = false;
        sslRuntime.port8844Error = formatPortBindErrorArabic(err, 8844);
        syncRuntimeHttpsFlag();
      });
      secondaryMux.listen(8844, '0.0.0.0', () => {
        sslRuntime.port8844Active = true;
        sslRuntime.port8844Error = null;
        syncRuntimeHttpsFlag();
        console.log(` [✓] المنفذ المباشر 8844 نشط (HTTP + HTTPS معاً)`);
      });
    } catch (e: any) {
      sslRuntime.port8844Error = formatPortBindErrorArabic(e, 8844);
    }
  }

  // Inspect SSL certificates in certs/ and bind direct Node.js HTTPS on port 443 + 8844 TLS if valid
  await reloadHttpsListeners();
}

startDesktopServer().catch((err) => {
  console.error('[Desktop Server Startup Error]:', err);
});
