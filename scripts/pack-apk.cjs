const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const root = path.resolve(__dirname, '..');
const buildScript = path.join(root, 'scripts', 'build_android_tv_apk.sh');
const distDir = path.join(root, 'dist');

if (!fs.existsSync(distDir)) {
  console.error('dist directory not found. Please run npm run build first.');
  process.exit(1);
}

// Check if aapt and dx are available in PATH
let hasAndroidTools = false;
try {
  execSync('which aapt && which dx', { stdio: 'ignore' });
  hasAndroidTools = true;
} catch {}

if (!hasAndroidTools) {
  console.warn('aapt / dx tools not found in build container. Preserving prebuilt signed APK in public/ATAA-Rates-TV.apk.');
  if (fs.existsSync(path.join(root, 'public', 'ATAA-Rates-TV.apk')) && fs.existsSync(distDir)) {
    try {
      fs.copyFileSync(
        path.join(root, 'public', 'ATAA-Rates-TV.apk'),
        path.join(distDir, 'ATAA-Rates-TV.apk')
      );
    } catch {}
  }
  process.exit(0);
}

console.log('=== Building, Packaging, Aligning & Signing Android TV APK ===');
try {
  execSync(`bash "${buildScript}"`, { stdio: 'inherit', cwd: root });
  console.log('=== Android TV APK successfully built, aligned, and signed! ===');
} catch (err) {
  console.error('Error during build_android_tv_apk.sh:', err.message);
  if (fs.existsSync(path.join(root, 'public', 'ATAA-Rates-TV.apk'))) {
    console.warn('Preserving existing signed APK in public/ATAA-Rates-TV.apk.');
    process.exit(0);
  }
  process.exit(1);
}
