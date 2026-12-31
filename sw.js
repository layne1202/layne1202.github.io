/* ==========================================================================
   With Nana (/withnana/) <-> Kinetic Room (/gym/) Instant App-Shell Service Worker
   - Serves Cottage & Gym HTML/CSS/JS/WebP from local device storage in ~2ms!
   - Solves iOS Safari ignoring <link rel="prefetch"> & Cloudflare DYNAMIC HTML RTT (~1.37s)
   - STRICT SECURITY INVARIANT: NEVER caches /api/* requests!
   - Auto-updates HTML via Stale-While-Revalidate & purges old caches on version bump
   ========================================================================== */
const SW_VERSION = "20270101b";
const CACHE_NAME = `wn-shell-${SW_VERSION}`;

const PRECACHE_URLS = [
  "/withnana/",
  "/withnana/favicon-64.png?v=20261214s",
  "/withnana/icon-192.png?v=20261214s",
  "/withnana/withnana.css?v=20261214s",
  "/withnana/withnana-cottage.css?v=20270101b",
  "/withnana/withnana-luxury.css?v=20270101b",
  "/withnana/withnana-period-sanctuary.js?v=20270101b",
  "/withnana/withnana-nye-gala.js?v=20270101a",
  "/withnana/2026/",
  "/withnana/2026/memory-2026.css?v=20261231d",
  "/withnana/2026/memory-2026.js?v=20261231f",
  "/withnana/2026/art/eve-bokeh-banner.webp?v=20261231d",
  "/withnana/2026/art/eve-candle-glow.webp?v=20261231d",
  "/withnana/withnana-data.js?v=20261207zu",
  "/withnana/withnana-vista.js?v=20261209c",
  "/withnana/withnana-cottage-data.js?v=20261229a",
  "/withnana/withnana-cottage.js?v=20270101b",
  "/withnana/withnana-delight.js?v=20261207y",
  "/withnana/withnana.js?v=20270101b",
  "/withnana/withnana-chat-bridge.js?v=20261214u",
  "/withnana/withnana-chat-theme.css?v=20261214i",
  "/withnana/withnana-map.js?v=20261214h",
  "/withnana/withnana-report.js?v=20261208i",
  "/withnana/art/living-day.webp?v=20261228b",
  "/withnana/art/living-night.webp?v=20261228b",
  "/withnana/art/lamp-off-patch.webp?v=20261207zg",
  "/gym/",
  "/gym/gym.css?v=20261231g",
  "/gym/gym-chat.css?v=20261207zp",
  "/gym/gym-guides.css?v=20261215a",
  "/gym/gym-strength.css?v=20261227c",
  "/gym/gym.js?v=20261231g",
  "/gym/gym-chat.js?v=20261214j",
  "/gym/gym-guides.js?v=20261215a",
  "/gym/gym-strength.js?v=20261229a",
  "/assets/site-sso.js?v=20261207m",
  "/assets/withnana-security.js?v=20261214s",
  "/assets/space-presence.js?v=20261231g"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Fault-tolerant parallel precache so one slow/missing asset never blocks installation
      await Promise.allSettled(
        PRECACHE_URLS.map((u) =>
          fetch(u, { credentials: "same-origin", cache: u.endsWith("/") ? "no-store" : "default" })
            .then((res) => (res && res.ok ? cache.put(u, res) : null))
            .catch(() => null)
        )
      );
    })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("wn-shell-") && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isAppShellPath(pathname) {
  return (
    pathname.startsWith("/withnana/") ||
    pathname === "/withnana" ||
    pathname.startsWith("/gym/") ||
    pathname === "/gym" ||
    pathname.startsWith("/journal/") ||
    pathname === "/journal" ||
    pathname.startsWith("/assets/")
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // STRICT INVARIANT: NEVER intercept or cache any API or auth endpoint!
  if (url.pathname.startsWith("/api/")) return;
  if (!isAppShellPath(url.pathname)) return;

  const isNav = req.mode === "navigate" || url.pathname === "/withnana/" || url.pathname === "/gym/" || url.pathname === "/journal/" || url.pathname.endsWith(".html");

  if (isNav) {
    // True Native-Speed Stale-While-Revalidate (~2ms instant shell from cache + silent background refresh!)
    if (url.searchParams.has("invite")) return;
    const cacheKey = url.pathname.endsWith(".html")
      ? url.pathname.replace(/index\.html$/, "")
      : url.pathname.endsWith("/")
        ? url.pathname
        : `${url.pathname}/`;
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = (await cache.match(cacheKey)) || (await cache.match(req));
        const netPromise = fetch(req, { cache: "no-store" })
          .then((res) => {
            if (res && res.ok && res.status === 200) {
              cache.put(cacheKey, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => null);
        if (cached) {
          event.waitUntil(netPromise);
          return cached;
        }
        return (await netPromise) || fetch(req);
      })
    );
    return;
  }

  // Versioned static assets & WebP art plates (?v=... CSS/JS/WebP): Cache-First (~1ms) with persistent art cache
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: url.pathname.startsWith("/withnana/art/") });
      if (cached) return cached;
      const res = await fetch(req);
      if (res && res.ok && res.status === 200) {
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    })
  );
});
