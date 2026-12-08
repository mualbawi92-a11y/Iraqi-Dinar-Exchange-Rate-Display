import fs from 'fs';
import path from 'path';
import { execSync, spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Keep primary internal Node HTTP port on 3000 (or explicit non-443 env PORT),
// because port 443 is dedicated to direct Node.js HTTPS and port 8844 runs Dual-Protocol (HTTP + HTTPS).
let port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
if (isNaN(port) || port <= 0 || port === 443) {
  port = 3000;
}

let domain = 'ataarates.net';
let enableHttps = false;

try {
  const dbFile = path.join(ROOT_DIR, 'data', 'exchange_rates_database.json');
  if (fs.existsSync(dbFile)) {
    const data = JSON.parse(fs.readFileSync(dbFile, 'utf-8'));
    if (data.shopInfo) {
      if (data.shopInfo.customDomain) {
        domain = data.shopInfo.customDomain;
      }
      enableHttps = Boolean(data.shopInfo.enableHttps);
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
console.log('      ATAA Rates - Direct Node.js HTTP & HTTPS Server Engine');
console.log('======================================================================\n');
console.log(`[1/3] Configuring firewall for ports (${port}, 8844, 443)...`);

// Configure firewall ONLY for Node.js & application ports — NEVER touch IIS or other services
if (process.platform === 'win32') {
  try {
    const portsToOpen = Array.from(new Set([port, 8844, 443]));
    for (const p of portsToOpen) {
      execSync(`netsh advfirewall firewall delete rule name="AtaaRatesServer${p}" >nul 2>nul`);
      execSync(`netsh advfirewall firewall add rule name="AtaaRatesServer${p}" dir=in action=allow protocol=TCP localport=${p} profile=any >nul 2>nul`);
    }

    execSync(`netsh advfirewall firewall delete rule name="AtaaRatesNodeApp" >nul 2>nul`);
    execSync(`netsh advfirewall firewall add rule name="AtaaRatesNodeApp" dir=in action=allow program="${process.execPath}" enable=yes profile=any >nul 2>nul`);

    console.log(`[OK] Firewall rules configured for ports (${portsToOpen.join(', ')}).`);
  } catch (e) {}
}

console.log('[2/3] Checking data and SSL certs directories...');

const dataDir = path.join(ROOT_DIR, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const certsDir = path.join(ROOT_DIR, 'certs');
if (!fs.existsSync(certsDir)) {
  fs.mkdirSync(certsDir, { recursive: true, mode: 0o700 });
}

const serverBundle = path.join(ROOT_DIR, 'dist', 'server.cjs');
if (!fs.existsSync(serverBundle)) {
  console.log('[Build] Rebuilding server bundle dist/server.cjs...');
  try {
    execSync('npx esbuild server.ts --bundle --platform=node --format=cjs --external:vite --outfile=dist/server.cjs', {
      cwd: ROOT_DIR,
      stdio: 'inherit'
    });
  } catch (e) {}
}

const hasCertFiles = fs.readdirSync(certsDir).some((f) => !f.startsWith('.'));

console.log('[3/3] Starting Direct Node.js Server Engine (no IIS)...\n');
console.log('======================================================================');
console.log(`  - Primary HTTP Admin:       http://localhost:${port}/admin`);
console.log(`  - Dual-Protocol (8844):     http://${domain}:8844/display`);
console.log(`  - Direct HTTPS (443):       ${hasCertFiles ? `https://${domain}/admin (if valid certs in certs/)` : 'Waiting for SSL upload in Admin > Network'}`);
console.log(`  - Admin Panel URL:          ${enableHttps ? 'https' : 'http'}://${domain}${enableHttps ? '' : ':8844'}/admin`);
console.log(`  - Display Screen URL:       ${enableHttps ? 'https' : 'http'}://${domain}${enableHttps ? '' : ':8844'}/display`);
console.log('');
console.log('  * Runs directly on Node.js without any IIS dependency.');
console.log('======================================================================\n');

process.env.PORT = String(port);
process.env.NODE_ENV = 'production';
process.env.ATAA_SUPERVISED = '1';

const resolveEntry = () => {
  if (!fs.existsSync(serverBundle) && fs.existsSync(path.join(ROOT_DIR, 'server.ts'))) {
    console.log('[Build] Rebuilding dist/server.cjs...');
    try {
      execSync('npx esbuild server.ts --bundle --platform=node --format=cjs --external:vite --outfile=dist/server.cjs', {
        cwd: ROOT_DIR,
        stdio: 'inherit'
      });
    } catch (e) {}
  }
  if (fs.existsSync(serverBundle)) return serverBundle;
  const desktopJs = path.join(ROOT_DIR, 'desktop_server.js');
  if (fs.existsSync(desktopJs)) return desktopJs;
  return '';
};

const startManagedChild = () => {
  const targetEntry = resolveEntry();
  const useBundle = Boolean(targetEntry) && fs.existsSync(targetEntry);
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
      console.log('\n[Auto-Restart] Reloading updated server engine automatically...\n');
      setTimeout(startManagedChild, 700);
      return;
    }
    console.log(`\n[Notice] Server process exited (code: ${code})`);
  });
};

startManagedChild();
