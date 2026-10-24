import AdmZip from 'adm-zip';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

const zip = new AdmZip();

const exePath = path.join(root, 'public', 'downloads', 'ATAA-Rates-Setup.exe');
if (fs.existsSync(exePath)) {
  zip.addLocalFile(exePath, '', 'ATAA-Rates-Admin-Master-Setup.exe');
}

const startBat = path.join(root, 'installer_payload', 'start_server.bat');
if (fs.existsSync(startBat)) {
  zip.addLocalFile(startBat, '', 'start_server.bat');
}

const diagBat = path.join(root, 'installer_payload', 'diagnose_server.bat');
if (fs.existsSync(diagBat)) {
  zip.addLocalFile(diagBat, '', 'diagnose_server.bat');
}

const readmeContent = `========================================================================
ATAA Rates - Currency Exchange Rates System (Master Admin Edition)
========================================================================

Installation & Running Instructions:
1. Double click to run the setup installer:
   ATAA-Rates-Admin-Master-Setup.exe

2. Click [Next] then [Install].
   This will install the program and create desktop shortcuts:
   - "ATAA Rates" (Main App)
   - "Start Server" (Server Runner)
   - "Diagnose Server" (Diagnostic Console)

3. Launch the app from the "ATAA Rates" desktop shortcut.
   Default local URL: http://127.0.0.1:3000

If connection is ever refused or blocked:
- Simply double-click "Diagnose Server.bat" to start in console mode.

========================================================================
`;

zip.addFile('readme.txt', Buffer.from(readmeContent, 'utf-8'));

const outDir = path.join(root, 'public', 'downloads');
const zipOut = path.join(outDir, 'ATAA-Rates-Admin-Master-Setup.zip');
zip.writeZip(zipOut);
console.log(`[Success] Created Admin Master ZIP at: ${zipOut} (${(fs.statSync(zipOut).size / 1024 / 1024).toFixed(2)} MB)`);

// Also copy to dist/downloads if dist exists
const distDownloads = path.join(root, 'dist', 'downloads');
if (fs.existsSync(distDownloads)) {
  fs.copyFileSync(zipOut, path.join(distDownloads, 'ATAA-Rates-Admin-Master-Setup.zip'));
}
