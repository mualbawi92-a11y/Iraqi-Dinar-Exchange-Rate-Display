import express from "express";
import path from "path";
import fs from "fs";
import http from "http";
import https from "https";
import crypto from "crypto";
import os from "os";
import { exec, spawn } from "child_process";
import AdmZip from "adm-zip";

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
    for (const net of interfaces[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        localIps.push(net.address);
      }
    }
  }

  res.json({
    success: true,
    currentPort: PORT,
    customDomain: currentState.shopInfo?.customDomain || "ataarates.net",
    serverPort: currentState.shopInfo?.serverPort || (PORT === 3000 ? 443 : PORT),
    enableHttps: currentState.shopInfo?.enableHttps !== false,
    localIps: localIps,
    activeConnections: sseClients.length
  });
});

app.post("/api/system/network-config", (req, res) => {
  try {
    const { customDomain, serverPort, enableHttps } = req.body || {};
    if (!currentState.shopInfo) {
      currentState.shopInfo = { ...defaultShopInfo };
    }

    if (customDomain !== undefined) {
      currentState.shopInfo.customDomain = String(customDomain).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    }
    if (serverPort !== undefined) {
      const p = parseInt(String(serverPort), 10);
      if (!isNaN(p) && p > 0 && p <= 65535) {
        currentState.shopInfo.serverPort = p;
      }
    }
    if (enableHttps !== undefined) {
      currentState.shopInfo.enableHttps = Boolean(enableHttps);
    }

    currentState.version = (currentState.version || 100) + 1;
    currentState.lastUpdated = new Date().toISOString();
    currentState.lastUpdatedTimestamp = Date.now();
    saveStateToDisk();
    broadcastSseUpdate();

    return res.json({
      success: true,
      message: 'تم حفظ إعدادات الشبكة والدومين بنجاح!',
      customDomain: currentState.shopInfo.customDomain,
      serverPort: currentState.shopInfo.serverPort,
      enableHttps: currentState.shopInfo.enableHttps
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

    const certsDir = path.join(BASE_DIR, 'certs');
    if (!fs.existsSync(certsDir)) {
      fs.mkdirSync(certsDir, { recursive: true });
    }

    const safeName = path.basename(String(fileName)).replace(/[^a-zA-Z0-9._-]/g, '_');
    const targetFilePath = path.join(certsDir, safeName);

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

    let extractedDomains: string[] = [];
    let certDetails: any = null;

    if (safeName.endsWith('.crt') || safeName.endsWith('.pem') || safeName.endsWith('.cer')) {
      try {
        const x509 = new crypto.X509Certificate(buffer);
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
        console.warn('[Desktop SSL] Could not parse certificate as X509:', e?.message);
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
    return res.status(500).json({ success: false, error: err?.message || 'فشل رفع ملف الشهادة' });
  }
});

// Delete an uploaded SSL file
app.delete("/api/system/ssl-file", (req, res) => {
  try {
    const fileName = String(req.query.fileName || req.body?.fileName || '');
    if (!fileName) return res.status(400).json({ success: false, error: 'اسم الملف مطلوب.' });

    const safeName = path.basename(fileName);
    const filePath = path.join(BASE_DIR, 'certs', safeName);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return res.json({ success: true, message: `تم حذف الملف ${safeName} بنجاح.` });
    } else {
      return res.status(404).json({ success: false, error: 'الملف غير موجود.' });
    }
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'فشل حذف الملف' });
  }
});

// SSL Diagnostic endpoint for Desktop server
app.get("/api/system/ssl-status", (req, res) => {
  try {
    const targetDomain = String(req.query.domain || currentState.shopInfo?.customDomain || "ataarates.net").trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    const certsDir = path.join(BASE_DIR, 'certs');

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
        certDetails = { error: e?.message };
      }
    }

    const hasPrivateKey = Boolean(keyFile) || Boolean(pfxFile) || Boolean(process.env.SSL_KEY_PATH);
    const webConfigExists = fs.existsSync(path.join(BASE_DIR, 'web.config')) || fs.existsSync(path.join(process.cwd(), 'web.config'));

    res.json({
      success: true,
      configuredDomain: targetDomain,
      targetUrl: `https://${targetDomain}/`,
      currentPort: PORT,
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
        recommended: true
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'خطأ أثناء فحص حالة SSL' });
  }
});

app.post("/api/system/test-ssl", async (req, res) => {
  const domain = req.body?.domain || currentState.shopInfo?.customDomain || 'ataarates.net';
  const clean = String(domain).trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const url = `https://${clean}/api/health`;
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
      message: 'تم الاتصال بالدومين الرسمي عبر HTTPS بنجاح!'
    });
  } catch (err: any) {
    const rawMsg = typeof err === 'string' ? err : (err?.message || '');
    const isAbort = err?.name === 'AbortError' || rawMsg.toLowerCase().includes('abort') || rawMsg === 'timeout';
    return res.json({
      success: false,
      testedUrl: url,
      error: isAbort
        ? `انتهت مهلة فحص HTTPS للدومين (${clean}) - تأكد من فتح المنفذ 443 وتوجيه الدومين نحو السيرفر.`
        : (rawMsg || 'تعذر الوصول المباشر للدومين حالياً')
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
        const fullDestPath = path.join(BASE_DIR, entryName);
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

const scheduleDesktopRestartIfNeeded = (extractedFiles: string[], forceRestart: boolean = false) => {
  const backendUpdated = forceRestart || extractedFiles.some((f) => {
    const lower = String(f || '').toLowerCase();
    return lower.includes('server.cjs') || lower.endsWith('server.ts') || lower.endsWith('desktop_server.ts') || lower.includes('start_server.js');
  });
  if (!backendUpdated) return false;

  if (process.env.ATAA_SUPERVISED === '1') {
    setTimeout(() => process.exit(75), 1000);
    return true;
  }

  // @ts-ignore
  if (process.pkg) return false;

  const startScript = path.join(BASE_DIR, 'scripts', 'start_server.js');
  const distBundle = path.join(BASE_DIR, 'dist', 'server.cjs');
  const nextEntry = fs.existsSync(startScript) ? startScript : distBundle;
  if (!fs.existsSync(nextEntry)) return false;

  setTimeout(() => {
    try {
      const launcherJs = `setTimeout(function(){try{require('child_process').spawn(process.execPath,[${JSON.stringify(nextEntry)}],{cwd:${JSON.stringify(BASE_DIR)},detached:true,stdio:'ignore',windowsHide:true}).unref();}catch(e){}},1400);`;
      spawn(process.execPath, ['-e', launcherJs], {
        cwd: BASE_DIR,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      }).unref();
    } catch {}
    setTimeout(() => process.exit(0), 250);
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
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(`تعذر استلام حزمة التحديث من السحابة (كود ${response.status}): ${errText.slice(0, 100)}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.length < 100) {
      throw new Error("حزمة التحديث فارغة أو غير مكتملة");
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
      title: "تحديث سحابي مباشر (Cloud OTA) ⚡",
      detail: `تم تحديث ملفات البرنامج تلقائياً من منصة السحابة بنجاح (${extractedFiles.length} ملف محدث).`,
    };

    currentState.historyLogs = [updateLog, ...(currentState.historyLogs || [])].slice(0, 50);
    currentState.version = newVersion;
    currentState.lastUpdated = new Date().toISOString();
    currentState.lastUpdatedTimestamp = Date.now();
    saveStateToDisk();
    broadcastSseUpdate();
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

    return res.json({
      success: true,
      message: `تم تحديث البرنامج بنجاح من مستودع GitHub! (${extractedFiles.length} ملف محدث)`,
      version: newVersion,
      filesCount: extractedFiles.length,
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

// Start Server
const server = app.listen(PORT, '0.0.0.0', () => {
  const localIps = getLocalIpAddresses();
  const mainIp = localIps[0] || '127.0.0.1';

  console.log("\n==========================================================================");
  console.log("          ★ برنامج إدارة وشاشات عرض أسعار الصرف - العراق ★");
  console.log("            Iraq Currency Exchange System - Desktop Edition");
  console.log("==========================================================================");
  console.log(` [✓] السيرفر يعمل بنجاح على المنفذ: ${PORT}`);
  console.log(` [✓] لوحة التحكم على هذا الحاسوب:`);
  console.log(`     http://localhost:${PORT}/admin`);
  console.log(` [✓] شاشة العرض للتلفزيون (Smart TV) والموبايل على نفس الشبكة:`);
  console.log(`     http://${mainIp}:${PORT}/display`);
  if (localIps.length > 1) {
    console.log(` [✓] عناوين IP البديلة للشبكة المحلية:`);
    localIps.slice(1).forEach(ip => {
      console.log(`     http://${ip}:${PORT}/display`);
    });
  }
  console.log("==========================================================================");
  console.log(" [✓] مسار قاعدة البيانات الآمنة:");
  console.log(`     ${DATABASE_FILE}`);
  console.log("==========================================================================");
  console.log(" اضغط Ctrl+C لإيقاف السيرفر.\n");

  // Automatically open browser on Windows
  if (process.platform === 'win32') {
    try {
      exec(`start http://localhost:${PORT}/admin`);
    } catch (e) {}
  }
});

// Dual-port listening: Support both IIS proxy port (3000) and direct access port (8844)
if (PORT === 3000) {
  try {
    const sec = http.createServer(app);
    sec.on('error', (err: any) => {
      if (err.code === 'EADDRINUSE') {
        console.log(` [✓] المنفذ 8844 يعمل عليه IIS وسيقوم بتحويل طلبات API إلى منفذ 3000 تلقائياً.`);
      }
    });
    sec.listen(8844, '0.0.0.0', () => {
      console.log(` [✓] السيرفر يعمل أيضاً على المنفذ المباشر: 8844 (http://localhost:8844)`);
    });
  } catch (e) {}
} else if (PORT === 8844) {
  try {
    const sec = http.createServer(app);
    sec.on('error', () => {});
    sec.listen(3000, '0.0.0.0', () => {
      console.log(` [✓] منفذ IIS الخلفي (3000) يعمل وجاهز لاستقبال طلبات السيرفر.`);
    });
  } catch (e) {}
}
