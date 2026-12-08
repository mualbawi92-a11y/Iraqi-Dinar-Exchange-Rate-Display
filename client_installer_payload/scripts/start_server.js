import fs from 'fs';
import path from 'path';
import { execSync, spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

let port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
if (isNaN(port) || port <= 0 || port === 443) {
  port = 3000;
}

let domain = 'ataarates.net';

try {
  const dbFile = path.join(ROOT_DIR, 'data', 'exchange_rates_database.json');
  if (fs.existsSync(dbFile)) {
    const data = JSON.parse(fs.readFileSync(dbFile, 'utf-8'));
    if (data.shopInfo) {
      if (data.shopInfo.customDomain) {
        domain = data.shopInfo.customDomain;
      }
      if (!process.env.PORT && data.shopInfo.serverPort) {
        const dbPort = parseInt(data.shopInfo.serverPort, 10);
        if (!isNaN(dbPort) && dbPort > 0 && dbPort !== 443 && dbPort !== 80) {
          port = dbPort;
        }
      }
    }
  }
} catch (e) {}

console.log('\n======================================================================');
console.log('      ★ نظام أسعار الصرف - محرك Node.js المباشر (HTTP & HTTPS) ★');
console.log('======================================================================\n');
console.log(`[1/3] فحص المنافذ (${port}, 8844, 443) وتهيئة جدار الحماية لـ Node.js...`);

if (process.platform === 'win32') {
  try {
    const portsToOpen = Array.from(new Set([port, 8844, 443]));
    for (const p of portsToOpen) {
      execSync(`netsh advfirewall firewall delete rule name="AtaaRatesServer${p}" >nul 2>nul`);
      execSync(`netsh advfirewall firewall add rule name="AtaaRatesServer${p}" dir=in action=allow protocol=TCP localport=${p} profile=any >nul 2>nul`);
    }

    execSync(`netsh advfirewall firewall delete rule name="AtaaRatesNodeApp" >nul 2>nul`);
    execSync(`netsh advfirewall firewall add rule name="AtaaRatesNodeApp" dir=in action=allow program="${process.execPath}" enable=yes profile=any >nul 2>nul`);

    console.log(`[✓] تم السماح للمنافذ (${portsToOpen.join(', ')}) في جدار الحماية دون المساس بأي خدمة أخرى.`);
  } catch (e) {}
}

console.log('[2/3] فحص مجلدات البيانات والشهادات (data / certs)...');

const dataDir = path.join(ROOT_DIR, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const certsDir = path.join(ROOT_DIR, 'certs');
if (!fs.existsSync(certsDir)) {
  fs.mkdirSync(certsDir, { recursive: true, mode: 0o700 });
}

const serverBundle = path.join(ROOT_DIR, 'dist', 'server.cjs');
const hasCertFiles = fs.readdirSync(certsDir).some((f) => !f.startsWith('.'));

console.log('[3/3] تشغيل محرك السيرفر المباشر عبر Node.js بدون IIS...\n');
console.log('======================================================================');
console.log(`  - منفذ HTTP الرئيسي:        http://localhost:${port}/admin`);
console.log(`  - منفذ HTTP + HTTPS معاً:   http://${domain}:8844/display`);
console.log(`  - منفذ HTTPS المباشر (443): ${hasCertFiles ? `https://${domain}/admin (حسب صحة الشهادات في certs/)` : 'يتطلب رفع شهادة SSL من لوحة التحكم'}`);
console.log('');
console.log('  * يعمل النظام بالكامل على Node.js المدمج بدون أي اعتماد على IIS.');
console.log('  * اترك هذه النافذة مفتوحة (يمكنك تصغيرها).');
console.log('======================================================================\n');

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
      console.log('\n[تحديث السيرفر] جاري إعادة تشغيل محرك السيرفر تلقائياً...\n');
      setTimeout(startManagedChild, 600);
      return;
    }
    console.log(`\n[تنبيه] توقف السيرفر (كود: ${code})`);
  });
};

startManagedChild();
