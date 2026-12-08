const CACHE = "ataa-v111-shell";
const PRECACHE_ASSETS = [
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/apple-touch-icon.png",
  "/icons/admin-icon-192.png",
  "/icons/admin-icon-512.png",
  "/icons/admin-icon-maskable-512.png",
  "/icons/admin-apple-touch-icon.png",
  "/sounds/usd_rate_airport_alert.wav",
  "/sounds/usd_rate_airport_alert_dingdong.wav"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(PRECACHE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  if (req.headers.has("range")) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API/state/SSE, manifest endpoints, or video/image uploads
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/uploads/") ||
    url.pathname === "/manifest.json" ||
    url.pathname.endsWith("/manifest.json")
  ) {
    return;
  }

  // Always pass navigation requests straight to network first without cross-caching HTML
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() =>
        caches.match(req).then(cached => cached || new Response("Offline", { status: 503, statusText: "Offline" }))
      )
    );
    return;
  }

  // Network-first for static shell assets. Only cache complete HTTP 200 responses.
  event.respondWith(
    fetch(req).then(res => {
      if (res.ok && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() =>
      caches.match(req).then(cached => cached || new Response("Offline", { status: 503, statusText: "Offline" }))
    )
  );
});
