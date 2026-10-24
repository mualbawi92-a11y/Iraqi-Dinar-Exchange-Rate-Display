/**
 * Safe in-memory blob downloader for AI Studio and Web environments.
 * Prevents iframe cookie truncation and blocks HTML pages from being saved as .exe/.zip.
 * Automatically fails over to Cloud Platform mirror if a local desktop server returns 500/404.
 */

const CLOUD_FALLBACK_BASE = 'https://ais-dev-o6u3ibeckha3ihj7rkr3vf-543727373284.europe-west2.run.app';

export async function downloadAuthenticatedBlob(
  url: string,
  fallbackFilename: string,
  onProgress?: (percent: number, loadedMb: string, totalMb: string) => void,
  explicitFallbackUrl?: string
): Promise<void> {
  // Determine automatic cloud fallback url if running on localhost / 127.0.0.1
  let calculatedFallbackUrl = explicitFallbackUrl;
  if (!calculatedFallbackUrl && typeof window !== 'undefined') {
    const isLocalhost = window.location.hostname === '127.0.0.1' || 
                        window.location.hostname === 'localhost' ||
                        window.location.hostname.startsWith('192.168.');
    if (isLocalhost) {
      if (url.startsWith('/')) {
        calculatedFallbackUrl = `${CLOUD_FALLBACK_BASE}${url}`;
      } else if (url.includes(':3000/')) {
        const pathPart = url.substring(url.indexOf(':3000/') + 5);
        calculatedFallbackUrl = `${CLOUD_FALLBACK_BASE}${pathPart}`;
      }
    }
  }

  let response: Response | null = null;
  let lastError: any = null;

  try {
    response = await fetch(url, {
      credentials: 'same-origin',
    });
    // If not OK (e.g. 500 or 404) and fallback available, try fallback
    if (!response.ok && calculatedFallbackUrl) {
      console.warn(`[Downloader] Primary URL returned status ${response.status}. Attempting cloud mirror: ${calculatedFallbackUrl}`);
      try {
        const fallbackRes = await fetch(calculatedFallbackUrl);
        if (fallbackRes.ok) {
          response = fallbackRes;
        }
      } catch (fbErr) {
        console.warn('[Downloader] Fallback fetch failed:', fbErr);
      }
    }
  } catch (netErr: any) {
    lastError = netErr;
    if (calculatedFallbackUrl) {
      console.warn(`[Downloader] Network error on primary URL. Attempting cloud mirror: ${calculatedFallbackUrl}`, netErr);
      try {
        response = await fetch(calculatedFallbackUrl);
      } catch (fbErr) {
        lastError = fbErr;
      }
    }
  }

  if (!response || !response.ok) {
    const statusMsg = response ? `كود الخطأ: ${response.status}` : (lastError?.message || 'تعذر الاتصال');
    throw new Error(`فشل التحميل من السيرفر (${statusMsg})`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    throw new Error('استلم المتصفح صفحة HTML بدلاً من ملف التثبيت الثنائي. يرجى التأكد من اتصالك.');
  }

  // Get filename from Content-Disposition if present
  let filename = fallbackFilename;
  const disposition = response.headers.get('content-disposition');
  if (disposition && disposition.includes('filename=')) {
    const match = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
    if (match && match[1]) {
      try {
        filename = decodeURIComponent(match[1].trim());
      } catch {
        filename = match[1].trim();
      }
    }
  }

  const contentLength = response.headers.get('content-length');
  const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;

  let blob: Blob;

  if (response.body && totalBytes > 0 && onProgress) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let receivedBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        receivedBytes += value.length;
        const percent = Math.min(100, Math.round((receivedBytes / totalBytes) * 100));
        const loadedMb = (receivedBytes / (1024 * 1024)).toFixed(1);
        const totalMb = (totalBytes / (1024 * 1024)).toFixed(1);
        onProgress(percent, loadedMb, totalMb);
      }
    }

    blob = new Blob(chunks, { type: contentType || 'application/octet-stream' });
  } else {
    blob = await response.blob();
  }

  // Safety check: ensure file is not a tiny 1KB corrupted error page
  if (blob.size < 50000 && (fallbackFilename.endsWith('.exe') || fallbackFilename.endsWith('.zip'))) {
    throw new Error(`حجم الملف المحمل صغير جداً (${(blob.size / 1024).toFixed(1)} KB) وغير مكتمل.`);
  }

  // Create local memory blob URL
  const blobUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();

  setTimeout(() => {
    if (document.body.contains(a)) {
      document.body.removeChild(a);
    }
    window.URL.revokeObjectURL(blobUrl);
  }, 2000);
}
