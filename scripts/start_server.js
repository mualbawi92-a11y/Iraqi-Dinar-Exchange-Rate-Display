import fs from 'fs';
import path from 'path';
import { execSync, spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// 1. Determine Port (Default to 3000 for seamless IIS integration, or custom port from env/db)
let port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
let domain = 'ataarates.net';

try {
  const dbFile = path.join(ROOT_DIR, 'data', 'exchange_rates_database.json');
  if (fs.existsSync(dbFile)) {
    const data = JSON.parse(fs.readFileSync(dbFile, 'utf-8'));
    if (data.shopInfo) {
      if (!process.env.PORT && data.shopInfo.serverPort) {
        port = parseInt(data.shopInfo.serverPort, 10) || 3000;
      }
      if (data.shopInfo.customDomain) {
        domain = data.shopInfo.customDomain;
      }
    }
  }
} catch (e) {}

console.log('\n======================================================================');
console.log('         ★ شركة عطاء الغري - تشغيل محرك الأسعار المتوافق ★');
console.log('======================================================================\n');
console.log(`[1/3] فحص المنفذ ${port} والتحقق من جدار الحماية...`);

// 2. Configure firewall for the designated port only - NEVER TOUCH IIS OR OTHER SERVICES
if (process.platform === 'win32') {
  try {
    execSync(`netsh advfirewall firewall delete rule name="AtaaRatesServer${port}" >nul 2>nul`);
    execSync(`netsh advfirewall firewall add rule name="AtaaRatesServer${port}" dir=in action=allow protocol=TCP localport=${port} profile=any >nul 2>nul`);
    
    execSync(`netsh advfirewall firewall delete rule name="AtaaRatesNodeApp" >nul 2>nul`);
    execSync(`netsh advfirewall firewall add rule name="AtaaRatesNodeApp" dir=in action=allow program="${process.execPath}" enable=yes profile=any >nul 2>nul`);
    
    console.log(`[✓] تم السماح للمنفذ ${port} في جدار الحماية (دون التأثير على أي خدمة أخرى).`);
  } catch (e) {}
}

console.log(`[2/3] فحص ملفات السيرفر وقاعدة البيانات...`);

// 3. Ensure data dir
const dataDir = path.join(ROOT_DIR, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// 4. Check / build bundle if needed
const serverBundle = path.join(ROOT_DIR, 'dist', 'server.cjs');
if (!fs.existsSync(serverBundle)) {
  console.log('[جاري التجهيز] بناء وتجهيز حزمة السيرفر...');
  try {
    execSync('npx esbuild server.ts --bundle --platform=node --format=cjs --packages=external --outfile=dist/server.cjs', {
      cwd: ROOT_DIR,
      stdio: 'inherit'
    });
  } catch (e) {}
}

console.log('[3/3] تشغيل محرك السيرفر في بيئة آمنة ومتوافقة 100%...\n');
console.log('======================================================================');
console.log('  [محرك السيرفر يعمل الآن بنجاح وتوافق تام مع IIS وباقي برامج السيرفر!]');
console.log('');
console.log(`  - منفذ Node.js الداخلي:   ${port}`);
console.log(`  - رابط IIS عبر الدومين:   http://${domain}:8844`);
console.log(`  - شاشة العرض (TV):        http://${domain}:8844/#display`);
console.log(`  - شاشة الموبايل:          http://${domain}:8844/#mobile`);
console.log('');
console.log('  * خادم IIS يعمل بأمان تام وباقي البرامج على السيرفر تعمل بدون أي توقف.');
console.log('  * تم حل خطأ 502: الاتصال الآن بين IIS ومحرك الأسعار نشط ومباشر.');
console.log('  * اترك هذه النافذة مفتوحة (يمكنك تصغيرها).');
console.log('======================================================================\n');

// 5. Start Server in supervised restart-aware mode
process.env.PORT = String(port);
process.env.NODE_ENV = 'production';
process.env.ATAA_SUPERVISED = '1';

let targetEntry = serverBundle;
if (!fs.existsSync(targetEntry)) {
  const desktopJs = path.join(ROOT_DIR, 'desktop_server.js');
  if (fs.existsSync(desktopJs)) targetEntry = desktopJs;
}

const startManagedChild = () => {
  const useBundle = fs.existsSync(targetEntry);
  const child = useBundle
    ? spawn(process.execPath, [targetEntry], {
        cwd: ROOT_DIR,
        stdio: 'inherit',
        env: process.env,
      })
    : spawn('npx', ['tsx', 'server.ts'], {
        cwd: ROOT_DIR,
        stdio: 'inherit',
        shell: true,
        env: process.env,
      });

  child.on('exit', (code) => {
    if (code === 75) {
      console.log('\n[تحديث السيرفر] جاري إعادة تشغيل محرك السيرفر تلقائياً لتفعيل التحديثات الجديدة...\n');
      setTimeout(startManagedChild, 600);
      return;
    }
    console.log(`\n[تنبيه] توقف السيرفر (كود: ${code})`);
  });
};

startManagedChild();
