/* ==========================================================================
   With Nana (/withnana/) <-> Kinetic Room (/gym/) Instant App-Shell Service Worker
   - Serves Cottage & Gym HTML/CSS/JS/WebP from local device storage in ~2ms!
   - Solves iOS Safari ignoring <link rel="prefetch"> & Cloudflare DYNAMIC HTML RTT (~1.37s)
   - STRICT SECURITY INVARIANT: NEVER caches /api/* requests!
   - Auto-updates HTML via Stale-While-Revalidate & purges old caches on version bump
   ========================================================================== */
const SW_VERSION = "20270101g";
const CACHE_NAME = `wn-shell-${SW_VERSION}`;
const MAX_CACHE_ENTRIES = 95;
const SLASHLESS_DIRS = new Set(["/gym", "/withnana", "/journal", "/withnana/2026"]);

const PRECACHE_URLS = [
  "/withnana/",
  "/withnana/favicon-64.png?v=20261214s",
  "/withnana/icon-192.png?v=20261214s",
  "/withnana/withnana.css?v=20270101d",
  "/withnana/withnana-cottage.css?v=20270101d",
  "/withnana/withnana-luxury.css?v=20270101d",
  "/withnana/withnana-period-sanctuary.js?v=20270101d",
  "/withnana/withnana-nye-gala.js?v=20270101d",
  "/withnana/withnana-data.js?v=20270101d",
  "/withnana/withnana-vista.js?v=20270101g",
  "/withnana/withnana-cottage-data.js?v=20270101e",
  "/withnana/withnana-cottage.js?v=20270101e",
  "/withnana/withnana-delight.js?v=20270101d",
  "/withnana/withnana.js?v=20270101d",
  "/withnana/withnana-chat-bridge.js?v=20270101d",
  "/withnana/withnana-chat-theme.css?v=20270101d",
  "/withnana/withnana-map.js?v=20270101d",
  "/withnana/withnana-report.js?v=20270101d",
  "/withnana/art/living-day.webp?v=20261228b",
  "/withnana/art/living-night.webp?v=20261228b",
  "/withnana/art/lamp-off-patch.webp?v=20261207zg",
  "/gym/",
  "/gym/gym.css?v=20270101d",
  "/gym/gym-chat.css?v=20270101d",
  "/gym/gym-guides.css?v=20270101d",
  "/gym/gym-strength.css?v=20270101c",
  "/gym/gym.js?v=20270101d",
  "/gym/gym-chat.js?v=20270101d",
  "/gym/gym-guides.js?v=20270101d",
  "/gym/gym-strength.js?v=20270101d",
  "/assets/site-sso.js?v=20270101d",
  "/assets/withnana-security.js?v=20270101d",
  "/assets/space-presence.js?v=20270101c"
];

function isCacheableResponse(res) {
  if (!res || res.status !== 200 || res.type !== "basic" || res.redirected) return false;
  const cc = (res.headers.get("cache-control") || "").toLowerCase();
  if (cc.includes("no-store")) return false;
  return true;
}

async function putWithEviction(cache, cacheKey, res, reqUrl) {
  if (!isCacheableResponse(res)) return;
  try {
    if (reqUrl && reqUrl.searchParams.has("v")) {
      const keys = await cache.keys();
      await Promise.all(
        keys.map((k) => {
          try {
            const ku = new URL(k.url);
            if (ku.origin === reqUrl.origin && ku.pathname === reqUrl.pathname && ku.href !== reqUrl.href) {
              return cache.delete(k);
            }
          } catch {}
          return null;
        })
      );
    }
    await cache.put(cacheKey, res);
    const allKeys = await cache.keys();
    if (allKeys.length > MAX_CACHE_ENTRIES) {
      const excess = allKeys.length - MAX_CACHE_ENTRIES;
      await Promise.all(allKeys.slice(0, excess).map((k) => cache.delete(k)));
    }
  } catch {}
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Fault-tolerant parallel precache so one slow/missing asset never blocks installation
      await Promise.allSettled(
        PRECACHE_URLS.map((u) =>
          fetch(u, { credentials: "same-origin", cache: u.endsWith("/") ? "no-store" : "default" })
            .then((res) => (isCacheableResponse(res) ? cache.put(u, res) : null))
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
      .then(() => self.clients.matchAll({ type: "window", includeUncontrolled: true }))
      .then((clients) => {
        clients.forEach((client) => {
          try {
            client.postMessage({ type: "SW_UPDATED", version: SW_VERSION });
          } catch {}
        });
      })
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
  // Bypass SW interception for byte-range requests (iOS Safari <video>/<audio> streaming)
  if (req.headers.has("range")) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // STRICT INVARIANT: NEVER intercept or cache any API or auth endpoint!
  if (url.pathname.startsWith("/api/")) return;
  if (!isAppShellPath(url.pathname)) return;

  // Redirect slashless directory URLs cleanly so relative paths never resolve against parent directory
  if (SLASHLESS_DIRS.has(url.pathname)) {
    if (req.mode === "navigate") {
      event.respondWith(Response.redirect(new URL(`${url.pathname}/${url.search}`, url.origin).href, 308));
    }
    return;
  }

  const isNav =
    req.mode === "navigate" ||
    url.pathname === "/withnana/" ||
    url.pathname === "/gym/" ||
    url.pathname === "/journal/" ||
    url.pathname === "/withnana/2026/" ||
    url.pathname.endsWith(".html");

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
            if (isCacheableResponse(res)) {
              return putWithEviction(cache, cacheKey, res.clone(), null).then(() => res);
            }
            return res;
          })
          .catch(() => null);
        if (cached) {
          event.waitUntil(netPromise);
          return cached;
        }
        return (await netPromise) || new Response("Offline", { status: 503, statusText: "Offline" });
      })
    );
    return;
  }

  // Versioned static assets (?v=...): Cache-First (~1ms) with same-path old-version eviction
  if (url.searchParams.has("v")) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const res = await fetch(req);
          if (isCacheableResponse(res)) {
            event.waitUntil(putWithEviction(cache, req, res.clone(), url));
          }
          return res;
        } catch {
          return new Response("Offline", { status: 503, statusText: "Offline" });
        }
      })
    );
    return;
  }

  // Unversioned static assets: Stale-While-Revalidate so updates propagate without stale lock-in
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      const netPromise = fetch(req)
        .then((res) => {
          if (isCacheableResponse(res)) {
            return putWithEviction(cache, req, res.clone(), url).then(() => res);
          }
          return res;
        })
        .catch(() => null);
      if (cached) {
        event.waitUntil(netPromise);
        return cached;
      }
      return (await netPromise) || new Response("Offline", { status: 503, statusText: "Offline" });
    })
  );
});
