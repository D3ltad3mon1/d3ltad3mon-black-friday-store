// Deltastore service worker — minimal and safe.
// - API routes (/api/*) and /admin are NEVER cached: live data only.
// - Same-origin static assets are cached first (fast, offline-friendly).
// - Page navigations are network-first with a cache fallback when offline.
const CACHE = "deltastore-v2-20261215"; // bumped: new Supabase project bundle
const STATIC_ASSETS = [
  "/",
  "/manifest.webmanifest",
  "/loading.gif",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-512-maskable.png",
  "/favicon.ico",
  "/og-image.jpg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Live data — never serve from cache.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin")) return;

  const isStatic =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname.startsWith("/icons/") ||
    ["/loading.gif", "/manifest.webmanifest", "/favicon.ico", "/og-image.jpg"].includes(url.pathname);

  if (isStatic) {
    // Cache-first for static assets.
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req)
            .then((res) => {
              const copy = res.clone();
              caches
                .open(CACHE)
                .then((cache) => cache.put(req, copy))
                .catch(() => undefined);
              return res;
            })
            .catch(() => undefined)
      )
    );
    return;
  }

  if (req.mode === "navigate") {
    // Network-first for pages; fall back to the cached shell when offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches
            .open(CACHE)
            .then((cache) => cache.put(req, copy))
            .catch(() => undefined);
          return res;
        })
        .catch(() =>
          caches.match(req).then((hit) => hit || caches.match("/"))
        )
    );
  }
});
