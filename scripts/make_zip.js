import AdmZip from "adm-zip";
import path from "path";
import fs from "fs";

const sourceDir = "/tmp/windows_dist/ExchangeRates_App";
const outputZip = "public/downloads/ExchangeRates_Package.zip";

if (!fs.existsSync(sourceDir)) {
  console.error(`Source directory not found: ${sourceDir}`);
  process.exit(1);
}

const zip = new AdmZip();
zip.addLocalFolder(sourceDir, "ExchangeRates_App");
zip.writeZip(outputZip);
console.log(`[ZIP] Successfully created package: ${outputZip} (${(fs.statSync(outputZip).size / (1024 * 1024)).toFixed(2)} MB)`);
