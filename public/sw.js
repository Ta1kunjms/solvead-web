// SolveAd service worker.
// Privacy: pages are personalized (student/teacher data) and devices are often
// shared at school, so page HTML is NEVER cached. Only the public app shell and
// static, non-personal assets are cached. The page posts {type:"solvead:clear-cache"}
// on sign-out to drop everything.
const CACHE_NAME = "solvead-pwa-v2";
const APP_SHELL = ["/offline", "/manifest.webmanifest", "/favicon.png"];
const CACHEABLE_PREFIXES = ["/_next/static/", "/assets/", "/icons/"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => Promise.all(cacheNames.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name)))),
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "solvead:clear-cache") {
    event.waitUntil(
      caches
        .keys()
        .then((cacheNames) => Promise.all(cacheNames.map((name) => caches.delete(name))))
        .then(() => caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))),
    );
  }
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;
  if (requestUrl.pathname.startsWith("/api/")) return;

  // Pages: network only, with the generic offline page as fallback.
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(async () => (await caches.match("/offline")) || Response.error()));
    return;
  }

  // Static assets: cache first (Next.js static chunks are content-hashed).
  if (!CACHEABLE_PREFIXES.some((prefix) => requestUrl.pathname.startsWith(prefix))) return;

  event.respondWith(
    caches.match(event.request).then(
      (cached) =>
        cached ||
        fetch(event.request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        }),
    ),
  );
});
