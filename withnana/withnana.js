/**
 * 千里暖居 · 栖光 (/withnana/) — Dedicated Private Long-Distance Couple Space Controller
 * Features:
 * - Zero-flash dual-role auth (4-digit Starlight Keyhole / Partner Passphrase / Invite Link / Owner SSO)
 * - Living Twin-City Cottage & Cat/Dog Warm Nest + Daily Twin-City Mood Check-In Streak
 * - Boarding-pass Reunion Dossiers with auto mileage + live checkable trip highlights + photo linkage
 * - Quiet Gallery + Polaroid String Wall + Annual Color Spectrum + Shake-to-Develop Darkroom
 * - 3D Flip Dual His & Hers Back-Notes + Inline Metadata Editing + Touch Swipe Navigation
 * - Fullscreen Candlelight Cinema (Ken Burns + crossfade + dual subtitles + Web Audio ambience)
 * - Museum Postcard & 35mm 4-Strip Film Printer
 * - Open When Wax-Seal Letters (with edit support) + Sealed Future Capsules + Blind Mutual-Reveal Q&A
 * - Real Geographic Footprints Map (Leaflet + AutoNavi / Global + 34 Provinces + Polaroid Pins + Flyover Tour)
 * - 100 Little Things Wish Film Wall (with category filter & edit/delete) + Forget-Me-Not Notebook
 */
(function () {
  "use strict";

  const DATA = window.WithNanaData;
  const CONSTRAINTS = DATA.CONSTRAINTS;
  const API_BASE = "/api/journal/withnana";
  const OWNER_LOGIN_URL = "/api/journal/auth/login";
  const OWNER_LOGOUT_URL = "/api/journal/auth/logout";
  const THEME_KEY = "withnana-theme";
  const WEATHER_CACHE_KEY = "withnana-weather-v1";
  const SWR_CACHE_KEY = "withnana-swr-v1";
  const SEEN_NOTES_PREFIX = "withnana-seen-notes-v2:";
  let weatherInFlight = null;
  const ALL_TABS = ["now", "reunions", "chat", "gallery", "letters", "footprints"];

  const $ = (id) => document.getElementById(id);

  // Lazy-loaded real map controller & deduplicated asset loader promise
  let realMap = null;
  let footprintReport = null;
  let reportLoadPromise = null;
  let mapEngineLoadPromise = null;
  const dirtyTabs = new Set(ALL_TABS);

  const state = {
    authenticated: false,
    viewer: { role: "him", isOwner: false, name: "振国" },
    profile: null,
    reunions: [],
    photos: [],
    fullPhotoCache: new DATA.BoundedLruCache(CONSTRAINTS.MAX_LRU_PHOTOS, CONSTRAINTS.MAX_LRU_BYTES),
    letters: [],
    prompts: [],
    wishes: [],
    home: null,
    cottageV2: null,
    pets: [],
    petLogs: [],
    souvenirs: [],
    twinWeather: null,

    activeTab: "now",
    featuredPhotoId: null,
    galleryLayout: "editorial", // editorial | polaroid
    galleryLimit: CONSTRAINTS.GALLERY_PAGE_SIZE,
    filterReunion: "all",
    filterCity: "all",
    filterColor: "",
    filterStarred: false,
    filterUnread: false,
    letterFilter: "all",
    wishFilter: "all",
    wishCategory: "all",
    fmnTab: "forHer",
    fmnDirty: false,

    // Modals & Players
    lightboxList: [],
    lightboxIndex: 0,
    lightboxFlipped: false,
    lightboxEditing: false,
    activeDossierReunionId: null,
    dosChecklistBusy: false,
    activeReadLetterId: null,
    uploadDraft: null,
    uploadFrame: "polaroid",
    uploadFilter: "original",
    developProgress: 1,
    developRaf: 0,

    // Postcard printer
    pcMode: "single",
    pcTheme: "ivory",
    pcSelectedIds: [],
    pcRenderSeq: 0,
    pcQuoteTimer: 0,

    // Candlelight Cinema
    cinemaList: [],
    cinemaIdx: 0,
    cinemaTimer: 0,
    cinemaPlaying: true,

    // City Album -> Create Reunion & Auto-Bind linkage
    pendingBindPhotoIds: [],
    pendingBindOnDone: null
  };

  /* ==================== 100x FAST GALLERY THUMBNAIL VAULT (L1 RAM + PERSISTENT INDEXEDDB + 1-RTT BATCH HYDRATOR) ==================== */
  const THUMB_DB_NAME = "withnana-thumb-vault-v1";
  const THUMB_STORE_NAME = "thumbs";
  const BLANK_THUMB_URI = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  const thumbMemCache = new Map(); // photoId -> data:image/...
  const thumbFetchingIds = new Set();
  const thumbFailedIds = new Set();
  let thumbDbPromise = null;
  let thumbVaultLoaded = false;
  let thumbVaultHydratePromise = null;
  let thumbIdleWarmTimer = 0;

  function openThumbVaultDb() {
    if (typeof indexedDB === "undefined") return Promise.resolve(null);
    if (thumbDbPromise) return thumbDbPromise;
    thumbDbPromise = new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      const guard = window.setTimeout(() => done(null), 1200);
      try {
        const req = indexedDB.open(THUMB_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(THUMB_STORE_NAME)) {
            db.createObjectStore(THUMB_STORE_NAME, { keyPath: "id" });
          }
        };
        req.onsuccess = () => { window.clearTimeout(guard); done(req.result); };
        req.onerror = () => { window.clearTimeout(guard); done(null); };
        req.onblocked = () => { window.clearTimeout(guard); done(null); };
      } catch {
        window.clearTimeout(guard);
        done(null);
      }
    });
    return thumbDbPromise;
  }

  function getPhotoThumbSrc(ph, allowDeferToBatch = false) {
    if (!ph || ph.isSealed) return "";
    const mem = thumbMemCache.get(ph.id);
    if (mem) return mem;
    if (typeof ph.thumbData === "string" && ph.thumbData.startsWith("data:image/")) {
      thumbMemCache.set(ph.id, ph.thumbData);
      return ph.thumbData;
    }
    // Avoid firing 24-48 competing individual HTTP /thumb requests while 1-RTT batch /photos/thumbs is hydrating!
    if (allowDeferToBatch && !thumbFailedIds.has(ph.id)) {
      return BLANK_THUMB_URI;
    }
    return ph.thumbData || "";
  }

  function patchMountedThumbImages(entries) {
    if (!entries || !entries.length) return;
    const map = new Map(entries.map((e) => [e.id, e.data]));
    document.querySelectorAll("img[data-thumb-pid]").forEach((img) => {
      const pid = img.dataset.thumbPid;
      const dataUrl = map.get(pid);
      if (dataUrl && img.getAttribute("src") !== dataUrl) {
        img.decoding = "sync";
        img.src = dataUrl;
      }
    });
  }

  function predecodeThumbUrls(urls) {
    if (typeof Image === "undefined") return;
    urls.slice(0, 12).forEach((src) => {
      if (!src || !src.startsWith("data:image/")) return;
      try {
        const im = new Image();
        im.decoding = "async";
        im.src = src;
        if (typeof im.decode === "function") im.decode().catch(() => {});
      } catch {}
    });
  }

  async function putThumbsIntoVault(entries) {
    const valid = (entries || []).filter((e) => e && e.id && typeof e.data === "string" && e.data.startsWith("data:image/"));
    if (!valid.length) return;
    const byId = new Map();
    valid.forEach((e) => {
      thumbMemCache.set(e.id, e.data);
      byId.set(e.id, e.data);
    });
    state.photos.forEach((ph) => {
      const d = byId.get(ph.id);
      if (d && !ph.isSealed) ph.thumbData = d;
    });
    patchMountedThumbImages(valid);
    const db = await openThumbVaultDb();
    if (!db) return;
    try {
      await new Promise((resolve) => {
        const tx = db.transaction(THUMB_STORE_NAME, "readwrite");
        const store = tx.objectStore(THUMB_STORE_NAME);
        valid.forEach((e) => store.put({ id: e.id, data: e.data }));
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch {}
  }

  async function deleteThumbsFromVault(ids) {
    const list = [...new Set((ids || []).filter(Boolean))];
    if (!list.length) return;
    list.forEach((id) => thumbMemCache.delete(id));
    const db = await openThumbVaultDb();
    if (!db) return;
    try {
      await new Promise((resolve) => {
        const tx = db.transaction(THUMB_STORE_NAME, "readwrite");
        const store = tx.objectStore(THUMB_STORE_NAME);
        list.forEach((id) => store.delete(id));
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {}
  }

  async function clearThumbVault() {
    thumbMemCache.clear();
    thumbFetchingIds.clear();
    thumbFailedIds.clear();
    thumbVaultLoaded = false;
    thumbVaultHydratePromise = null;
    if (thumbIdleWarmTimer) {
      window.clearTimeout(thumbIdleWarmTimer);
      thumbIdleWarmTimer = 0;
    }
    const db = await openThumbVaultDb();
    if (!db) return;
    try {
      await new Promise((resolve) => {
        const tx = db.transaction(THUMB_STORE_NAME, "readwrite");
        tx.objectStore(THUMB_STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {}
  }

  function applyMemThumbsToPhotos(photos) {
    let applied = 0;
    (photos || []).forEach((ph) => {
      if (!ph || ph.isSealed) return;
      const cached = thumbMemCache.get(ph.id);
      if (cached) {
        ph.thumbData = cached;
        applied++;
      } else if (typeof ph.thumbData === "string" && ph.thumbData.startsWith("data:image/")) {
        thumbMemCache.set(ph.id, ph.thumbData);
      }
    });
    return applied;
  }

  async function hydrateThumbsFromVault(photos = state.photos) {
    applyMemThumbsToPhotos(photos);
    if (thumbVaultLoaded) return;
    if (thumbVaultHydratePromise) {
      await thumbVaultHydratePromise;
      applyMemThumbsToPhotos(photos);
      return;
    }
    thumbVaultHydratePromise = (async () => {
      const db = await openThumbVaultDb();
      if (!db) {
        thumbVaultLoaded = true;
        return;
      }
      try {
        const rows = await new Promise((resolve) => {
          const tx = db.transaction(THUMB_STORE_NAME, "readonly");
          const req = tx.objectStore(THUMB_STORE_NAME).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        });
        const patched = [];
        rows.forEach((r) => {
          if (r && r.id && typeof r.data === "string" && r.data.startsWith("data:image/")) {
            thumbMemCache.set(r.id, r.data);
            patched.push({ id: r.id, data: r.data });
          }
        });
        thumbVaultLoaded = true;
        applyMemThumbsToPhotos(state.photos);
        if (patched.length) {
          patchMountedThumbImages(patched);
          // Warm GPU decode of newest 8 gallery thumbnails so switching to 影壁 is 0ms instant!
          const topDataUrls = state.photos
            .filter((p) => !p.isSealed && thumbMemCache.has(p.id))
            .slice(0, 8)
            .map((p) => thumbMemCache.get(p.id));
          predecodeThumbUrls(topDataUrls);
        }
      } catch {
        thumbVaultLoaded = true;
      }
    })().finally(() => {
      thumbVaultHydratePromise = null;
    });
    await thumbVaultHydratePromise;
  }

  async function warmPhotoThumbnails(priorityIds = null, urgent = false) {
    if (!state.authenticated || !state.photos.length) return;
    await hydrateThumbsFromVault(state.photos);
    const unsealedById = new Map();
    state.photos.forEach((p) => {
      if (p && !p.isSealed && p.id) unsealedById.set(p.id, p);
    });
    const ordered = [];
    const seen = new Set();
    const pushIfMissing = (id) => {
      if (!id || seen.has(id) || !unsealedById.has(id)) return;
      if (thumbMemCache.has(id) || thumbFetchingIds.has(id)) return;
      seen.add(id);
      ordered.push(id);
    };
    if (Array.isArray(priorityIds)) priorityIds.forEach(pushIfMissing);
    state.photos.forEach((p) => pushIfMissing(p?.id));
    if (!ordered.length) return;

    const CHUNK = 48;
    const chunks = [];
    for (let i = 0; i < ordered.length; i += CHUNK) {
      chunks.push(ordered.slice(i, i + CHUNK));
    }
    const fetchChunk = async (chunkIds) => {
      chunkIds.forEach((id) => thumbFetchingIds.add(id));
      try {
        const res = await apiFetch(`/photos/thumbs?ids=${encodeURIComponent(chunkIds.join(","))}`);
        if (res.ok && res.data?.thumbs) {
          const entries = Object.entries(res.data.thumbs)
            .map(([id, obj]) => ({ id, data: typeof obj === "string" ? obj : obj?.data || "" }))
            .filter((e) => e.data.startsWith("data:image/"));
          const hitSet = new Set(entries.map((e) => e.id));
          if (entries.length) {
            await putThumbsIntoVault(entries);
            if (chunks[0] === chunkIds) predecodeThumbUrls(entries.map((e) => e.data));
          }
          // Fallback any photo missing from batch to direct /thumb URL
          const missed = chunkIds.filter((id) => !hitSet.has(id));
          if (missed.length) {
            missed.forEach((id) => thumbFailedIds.add(id));
            const fbEntries = missed
              .map((id) => {
                const ph = unsealedById.get(id);
                return ph?.thumbData ? { id, data: ph.thumbData } : null;
              })
              .filter(Boolean);
            patchMountedThumbImages(fbEntries);
          }
        } else {
          chunkIds.forEach((id) => thumbFailedIds.add(id));
          const fbEntries = chunkIds
            .map((id) => {
              const ph = unsealedById.get(id);
              return ph?.thumbData ? { id, data: ph.thumbData } : null;
            })
            .filter(Boolean);
          patchMountedThumbImages(fbEntries);
        }
      } finally {
        chunkIds.forEach((id) => thumbFetchingIds.delete(id));
      }
    };

    // Concurrency-2 ultra-fast 1-RTT batch hydration (48 thumbs per request!)
    let cursor = 0;
    const runWorker = async () => {
      while (cursor < chunks.length && state.authenticated) {
        await fetchChunk(chunks[cursor++]);
      }
    };
    await Promise.all(Array.from({ length: Math.min(urgent ? 2 : 1, chunks.length) }, runWorker));
  }

  /* ==================== HELPERS ==================== */
  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getBeijingToday() {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function addBeijingDays(isoDate, deltaDays = 0) {
    const baseMs = isoDate ? Date.parse(`${isoDate}T00:00:00+08:00`) : Date.now();
    if (!Number.isFinite(baseMs)) return getBeijingToday();
    return new Date(baseMs + (8 * 3600 + Number(deltaDays || 0) * 86400) * 1000).toISOString().slice(0, 10);
  }

  function formatBeijingDate(iso) {
    if (!iso) return "";
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return String(iso).slice(0, 10);
    return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function daysBetween(dateA, dateB) {
    if (!dateA || !dateB) return null;
    const a = Date.parse(`${dateA}T00:00:00Z`);
    const b = Date.parse(`${dateB}T00:00:00Z`);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return Math.round((b - a) / 86400000);
  }

  function relativeTimeZh(iso) {
    if (!iso) return "";
    const diffMs = Date.now() - Date.parse(iso);
    if (!Number.isFinite(diffMs) || diffMs < 0) return "刚刚";
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "刚刚";
    if (mins < 60) return `${mins} 分钟前`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} 小时前`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days} 天前`;
    return formatBeijingDate(iso);
  }

  let toastTimer = 0;
  let toastHideTimer = 0;
  function dismissToastNow() {
    const el = $("wn-toast");
    if (!el) return;
    if (toastTimer) { window.clearTimeout(toastTimer); toastTimer = 0; }
    if (toastHideTimer) { window.clearTimeout(toastHideTimer); toastHideTimer = 0; }
    el.classList.remove("is-visible", "has-action");
    el.hidden = true;
    el.innerHTML = "";
  }
  function showToast(msg, msOrOpts = 2400) {
    const el = $("wn-toast");
    if (!el) return;
    const opts = typeof msOrOpts === "object" && msOrOpts !== null ? msOrOpts : { duration: Number(msOrOpts) || 2400 };
    const duration = Math.max(1200, Number(opts.duration) || (opts.action ? 4600 : 2400));
    const action = opts.action && typeof opts.action.onClick === "function" ? opts.action : null;

    if (toastTimer) { window.clearTimeout(toastTimer); toastTimer = 0; }
    if (toastHideTimer) { window.clearTimeout(toastHideTimer); toastHideTimer = 0; }

    el.innerHTML = "";
    const msgSpan = document.createElement("span");
    msgSpan.className = "wn-toast-msg";
    msgSpan.textContent = String(msg || "");
    el.appendChild(msgSpan);

    if (action) {
      const actBtn = document.createElement("button");
      actBtn.type = "button";
      actBtn.className = "wn-toast-act";
      actBtn.textContent = String(action.label || "查看 ›");
      actBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        dismissToastNow();
        try { action.onClick(); } catch {}
      });
      el.appendChild(actBtn);
    }

    el.classList.toggle("has-action", Boolean(action));
    el.hidden = false;
    el.classList.remove("is-visible");
    void el.offsetWidth;
    el.classList.add("is-visible");

    const scheduleHide = (waitMs) => {
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        toastTimer = 0;
        el.classList.remove("is-visible");
        toastHideTimer = window.setTimeout(() => {
          toastHideTimer = 0;
          if (!el.classList.contains("is-visible")) {
            el.hidden = true;
            el.innerHTML = "";
          }
        }, 200);
      }, waitMs);
    };

    el.onpointerenter = (ev) => {
      if (ev.pointerType !== "mouse") return;
      if (toastTimer) { window.clearTimeout(toastTimer); toastTimer = 0; }
    };
    el.onpointerleave = (ev) => {
      if (ev.pointerType !== "mouse") return;
      if (!el.hidden && el.classList.contains("is-visible")) scheduleHide(1600);
    };
    el.onclick = (ev) => {
      if (ev.target?.closest?.(".wn-toast-act")) return;
      dismissToastNow();
    };
    scheduleHide(duration);
  }

  function showSwUpdateToast() {
    window.__WN_SW_UPDATE_READY = false;
    showToast("✨ 小屋已更新至最新版，保存完当前内容后点击刷新", {
      duration: 15000,
      action: {
        label: "立即刷新",
        onClick: () => {
          window.__WN_SW_RELOADING = true;
          location.reload();
        }
      }
    });
  }
  window.__WN_SHOW_SW_UPDATE_TOAST = showSwUpdateToast;
  window.addEventListener("wn-sw-update-ready", showSwUpdateToast);
  if (window.__WN_SW_UPDATE_READY) {
    window.setTimeout(showSwUpdateToast, 600);
  }

  async function apiFetch(subPath, opts = {}) {
    const url = subPath.startsWith("/api/") ? subPath : `${API_BASE}${subPath}`;
    const headers = { ...(opts.headers || {}) };
    if (opts.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const timeoutMs = Number(opts.timeoutMs) || CONSTRAINTS.API_TIMEOUT_MS;
    const ctrl = !opts.signal && typeof AbortController !== "undefined" ? new AbortController() : null;
    const tid = ctrl ? window.setTimeout(() => ctrl.abort(), timeoutMs) : 0;
    try {
      const resp = await fetch(url, {
        credentials: "include",
        ...opts,
        signal: opts.signal || ctrl?.signal,
        headers
      });
      const data = await resp.json().catch(() => null);
      return { ok: resp.ok, status: resp.status, data };
    } catch (err) {
      const isAbort = err?.name === "AbortError";
      return {
        ok: false,
        status: 0,
        data: { error: isAbort ? "网络响应超时，请稍后再试" : err?.message || "网络连接波动，请稍后再试" }
      };
    } finally {
      if (tid) window.clearTimeout(tid);
    }
  }

  function getSeenNotesKey() {
    return `${SEEN_NOTES_PREFIX}${state.viewer?.role || "him"}`;
  }

  function getSeenNotesMap() {
    try {
      return JSON.parse(localStorage.getItem(getSeenNotesKey()) || "{}") || {};
    } catch {
      return {};
    }
  }

  function hasUnreadPartnerNote(photo) {
    if (!photo || photo.isSealed) return false;
    const isHim = state.viewer.role === "him";
    const partnerNote = isHim ? photo.backNoteHer : photo.backNoteHim;
    const partnerAt = isHim ? photo.backNoteHerAt : photo.backNoteHimAt;
    if (!partnerNote || !partnerAt) return false;
    const seen = getSeenNotesMap();
    return seen[photo.id] !== partnerAt;
  }

  function markPartnerNoteRead(photo) {
    if (!photo) return false;
    const isHim = state.viewer.role === "him";
    const partnerNote = isHim ? photo.backNoteHer : photo.backNoteHim;
    const partnerAt = isHim ? photo.backNoteHerAt : photo.backNoteHimAt;
    if (!partnerNote || !partnerAt) return false;
    const seen = getSeenNotesMap();
    if (seen[photo.id] === partnerAt) return false;
    seen[photo.id] = partnerAt;
    try {
      localStorage.setItem(getSeenNotesKey(), JSON.stringify(seen));
    } catch {}
    return true;
  }

  function getLutClass(filterStyle) {
    if (!filterStyle || filterStyle === "original") return "";
    return `lut-${filterStyle}`;
  }

  function hasBlockingOverlay() {
    if (document.documentElement.classList.contains("wn-portal-open")) return true;
    if ([...document.querySelectorAll(".wn-modal, .kr-modal")].some((m) => !m.hidden)) return true;
    const cinemaOpen = !($("wn-cinema-overlay")?.hidden ?? true);
    const storyOpen = !($("wn-story-cinema")?.hidden ?? true);
    const nyeOpen = !($("wn-nye-gala")?.hidden ?? true);
    return cinemaOpen || storyOpen || nyeOpen;
  }

  function syncVisualOverlayPause() {
    const paused = hasBlockingOverlay();
    try { cottage?.setOverlayPaused?.(paused); } catch {}
    try { realMap?.setOverlayPaused?.(paused); } catch {}
  }

  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.hidden = false;
    document.body.style.overflow = "hidden";
    syncVisualOverlayPause();
  }

  function closeModal(id) {
    const el = $(id);
    if (!el) return;
    el.hidden = true;
    if (id === "wn-city-album-modal" && realMap) {
      realMap.selectMode = false;
      realMap.coverPickMode = false;
      realMap.selectedPhotoIds?.clear?.();
    } else if (id === "wn-upload-modal") {
      if (state.developRaf) {
        cancelAnimationFrame(state.developRaf);
        state.developRaf = 0;
      }
    } else if (id === "wn-lightbox-modal") {
      // Release high-res decoded GPU image buffer immediately when lightbox closes
      const lbImg = $("wn-lb-img");
      if (lbImg) lbImg.removeAttribute("src");
    } else if (id === "wn-postcard-modal") {
      const pc = $("wn-postcard-canvas");
      if (pc) { pc.width = 0; pc.height = 0; }
    } else if (id === "wn-footprint-report-modal") {
      footprintReport?.releaseBuffer?.();
      const rc = $("wn-rep-canvas");
      if (rc) { rc.width = 0; rc.height = 0; }
    }
    const anyOpen = [...document.querySelectorAll(".wn-modal, .kr-modal")].some((m) => !m.hidden);
    const cinemaOpen = !($("wn-cinema-overlay")?.hidden ?? true);
    const storyOpen = !($("wn-story-cinema")?.hidden ?? true);
    if (!anyOpen && !cinemaOpen && !storyOpen) {
      document.body.style.overflow = "";
    }
    syncVisualOverlayPause();
  }

  function setFmnDirty(flag) {
    state.fmnDirty = Boolean(flag);
    const pill = $("wn-fmn-dirty");
    if (pill) pill.hidden = !state.fmnDirty;
  }

  /* ==================== THEME & SCROLLBAR ENGINE ==================== */
  function applyTheme(mode) {
    const dark = mode === "dark";
    document.body.classList.toggle("is-candlelight", dark);
    document.documentElement.classList.toggle("is-candlelight-init", dark);
    const metaTheme = $("wn-theme-color");
    if (metaTheme) metaTheme.setAttribute("content", dark ? "#14110E" : "#FAF6EE");
    document.querySelectorAll("[data-theme-label]").forEach((el) => {
      el.textContent = dark ? "暖昼棉纸" : "深夜烛光";
    });
    document.querySelectorAll(".wn-theme-ico").forEach((el) => {
      el.textContent = dark ? "☀" : "☾";
    });
    try {
      localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
    } catch {}
    if (typeof cottage !== "undefined" && cottage && cottage.mounted) {
      cottage.render();
    }
    if (typeof realMap !== "undefined" && realMap && realMap.map) {
      realMap.renderProvinceOverlay();
    }
  }

  function initThemeAndScrollbars() {
    let saved = "";
    try { saved = localStorage.getItem(THEME_KEY) || ""; } catch {}
    const bjHr = new Date(Date.now() + 8 * 3600 * 1000).getUTCHours();
    applyTheme(saved || (bjHr >= 21 || bjHr < 6 ? "dark" : "light"));

    let scrollTid = 0;
    let scrollRaf = 0;
    window.addEventListener(
      "scroll",
      () => {
        if (scrollRaf) return;
        scrollRaf = requestAnimationFrame(() => {
          scrollRaf = 0;
          document.documentElement.classList.add("is-scrolling");
          if (scrollTid) window.clearTimeout(scrollTid);
          scrollTid = window.setTimeout(() => document.documentElement.classList.remove("is-scrolling"), 900);
        });
      },
      { passive: true }
    );
  }

  /* ==================== AUTH, ROMANTIC KEYHOLE & BOOTSTRAP ==================== */
  const pinState = {
    digits: "",
    busy: false,
    errorTimer: 0,
    tokenLoginEnabled: true,
    altOpen: false
  };

  let keyholeAudioCtx = null;
  function getKeyholeAudioCtx() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!keyholeAudioCtx) keyholeAudioCtx = new Ctx();
      if (keyholeAudioCtx.state === "suspended") keyholeAudioCtx.resume().catch(() => {});
      return keyholeAudioCtx;
    } catch {
      return null;
    }
  }

  function playKeyholeChime(stepIdx) {
    try {
      const ctx = getKeyholeAudioCtx();
      if (!ctx) return;
      const notes = [523.25, 587.33, 659.25, 783.99]; // C5 D5 E5 G5 warm pentatonic music box
      const freq = notes[Math.max(0, Math.min(3, stepIdx))] || 523.25;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      overtone.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      overtone.frequency.setValueAtTime(freq * 2, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      osc.connect(gain);
      overtone.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      overtone.start(now);
      osc.stop(now + 0.36);
      overtone.stop(now + 0.36);
    } catch {}
  }

  function playKeyholeUnlockChord() {
    try {
      const ctx = getKeyholeAudioCtx();
      if (!ctx) return;
      const chord = [523.25, 659.25, 783.99, 987.77, 1174.66]; // Cmaj9 gentle harp bloom
      const base = ctx.currentTime;
      chord.forEach((freq, i) => {
        const t = base + i * 0.055;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.042, t + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.76);
      });
    } catch {}
  }

  function playKeyholeErrorTone() {
    try {
      const ctx = getKeyholeAudioCtx();
      if (!ctx) return;
      const base = ctx.currentTime;
      [311.13, 261.63].forEach((freq, i) => {
        const t = base + i * 0.085;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.036, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.19);
      });
    } catch {}
  }

  function renderPinSlots(mode = "idle") {
    const slots = document.querySelectorAll("#wn-pin-slots .wn-pin-slot");
    const len = pinState.digits.length;
    slots.forEach((slot, idx) => {
      const filled = idx < len;
      slot.classList.toggle("is-filled", filled);
      slot.classList.toggle("is-current", mode === "idle" && idx === Math.min(len, 3) && len < 4);
      slot.classList.toggle("is-verifying", mode === "verifying");
      slot.classList.toggle("is-error", mode === "error");
    });
  }

  function resetPinInput(clearBanner = false) {
    if (pinState.errorTimer) {
      window.clearTimeout(pinState.errorTimer);
      pinState.errorTimer = 0;
    }
    pinState.digits = "";
    pinState.busy = false;
    $("wn-pin-slots")?.classList.remove("is-shaking");
    renderPinSlots("idle");
    if (clearBanner) showAuthBanner("");
  }

  function flashNumpadKey(digit) {
    const btn = document.querySelector(`#wn-numpad .wn-num-key[data-num="${digit}"]`);
    if (!btn) return;
    btn.classList.add("is-pressed");
    window.setTimeout(() => btn.classList.remove("is-pressed"), 140);
  }

  function setAltAuthOpen(open) {
    pinState.altOpen = Boolean(open);
    const panel = $("wn-alt-auth-panel");
    const btn = $("wn-alt-auth-toggle");
    if (panel) panel.hidden = !pinState.altOpen;
    if (btn) {
      btn.setAttribute("aria-expanded", String(pinState.altOpen));
      btn.textContent = pinState.altOpen ? "收起其他登录方式 ▴" : "使用长恋爱密语或主理人账号登录 ▾";
    }
  }

  function buildWelcomeCopy(role, displayName, sessionDays = 15) {
    const bjHour = new Date(Date.now() + 8 * 3600 * 1000).getUTCHours();
    const isHer = role === "her";
    const resolvedName = displayName || (isHer ? "娜娜" : "王振国");
    let sub = "";
    if (isHer) {
      if (bjHour >= 6 && bjHour < 12) sub = "早安娜娜，上海的思念已经乘着晨光抵达太原啦";
      else if (bjHour >= 12 && bjHour < 18) sub = "下午好呀，壁炉暖暖的，糯米和豆包正竖起耳朵等你";
      else if (bjHour >= 18 && bjHour < 22) sub = "欢迎回家，今天不管累不累，推开这扇门就只有温柔";
      else sub = "晚安娜娜，屋里的烛火和他的晚安都为你一直亮着";
    } else {
      if (bjHour >= 6 && bjHour < 12) sub = "早安，上海的风很轻，太原的娜娜正醒在同片日光里";
      else if (bjHour >= 12 && bjHour < 18) sub = "午后偷闲来看看小屋吧，糯米和豆包正窝在阳光里等你";
      else if (bjHour >= 18 && bjHour < 22) sub = "辛苦啦，屋里壁炉已点亮，这一刻只属于你们两个人";
      else sub = "夜深了，一盏暖灯为你留着，千里之外也有晚安陪伴";
    }
    return {
      kicker: isHer ? "TAIYUAN ⇄ SHANGHAI · WELCOME HOME" : "SHANGHAI ⇄ TAIYUAN · WELCOME HOME",
      title: `欢迎回家，${resolvedName}`,
      sub,
      note: `已开启 ${sessionDays} 天免密温馨陪伴`
    };
  }

  async function playWelcomeAndBoot(loginMeta = {}) {
    const role = loginMeta.role === "her" ? "her" : "him";
    const copy = buildWelcomeCopy(role, loginMeta.displayName, loginMeta.sessionDays || 15);
    const veil = $("wn-welcome-ritual");

    if (veil) {
      veil.classList.remove("is-leaving", "is-him", "is-her");
      veil.classList.add(role === "her" ? "is-her" : "is-him");
      if ($("wn-welcome-kicker")) $("wn-welcome-kicker").textContent = copy.kicker;
      if ($("wn-welcome-title")) $("wn-welcome-title").textContent = copy.title;
      if ($("wn-welcome-sub")) $("wn-welcome-sub").textContent = copy.sub;
      if ($("wn-welcome-session-note")) $("wn-welcome-session-note").textContent = copy.note;
      veil.hidden = false;
    }

    const minDelay = new Promise((resolve) => window.setTimeout(resolve, 1120));
    const [bootOk] = await Promise.all([bootWorkspace(), minDelay]);

    if (veil) {
      if (!bootOk) {
        veil.hidden = true;
        veil.classList.remove("is-leaving", "is-him", "is-her");
        return false;
      }
      veil.classList.add("is-leaving");
      window.setTimeout(() => {
        veil.hidden = true;
        veil.classList.remove("is-leaving", "is-him", "is-her");
      }, 560);
    }
    return bootOk;
  }

  async function submitPinToken(token) {
    pinState.busy = true;
    renderPinSlots("verifying");
    const res = await apiFetch("/auth/token-login", {
      method: "POST",
      body: JSON.stringify({ token })
    });

    if (!res.ok || !res.data?.ok) {
      playKeyholeErrorTone();
      try { navigator.vibrate?.([26, 36, 26]); } catch {}
      const slotsEl = $("wn-pin-slots");
      if (slotsEl) {
        slotsEl.classList.remove("is-shaking");
        void slotsEl.offsetWidth;
        slotsEl.classList.add("is-shaking");
      }
      renderPinSlots("error");
      showAuthBanner(res.data?.error || "时光信物未匹配，再轻轻试一次吧");
      pinState.errorTimer = window.setTimeout(() => {
        resetPinInput(false);
      }, 520);
      return;
    }

    playKeyholeUnlockChord();
    try { navigator.vibrate?.(18); } catch {}
    resetPinInput(true);
    window.SanctuarySSO?.broadcastLogin?.();
    await playWelcomeAndBoot({
      role: res.data.role,
      displayName: res.data.displayName,
      sessionDays: res.data.sessionDays || 30
    });
  }

  function pushPinDigit(digit) {
    if (pinState.busy) return;
    if (!/^[0-9]$/.test(digit)) return;
    if (pinState.errorTimer) resetPinInput(false);
    if (pinState.digits.length >= 4) return;

    showAuthBanner("");
    const stepIdx = pinState.digits.length;
    pinState.digits += digit;
    playKeyholeChime(stepIdx);
    try { navigator.vibrate?.(10); } catch {}
    renderPinSlots("idle");

    if (pinState.digits.length === 4) {
      const code = pinState.digits;
      pinState.busy = true;
      window.setTimeout(() => {
        submitPinToken(code);
      }, 140);
    }
  }

  function popPinDigit() {
    if (pinState.busy) return;
    if (!pinState.digits.length) return;
    pinState.digits = pinState.digits.slice(0, -1);
    renderPinSlots("idle");
  }

  function dismissBootVeil() {
    const veil = $("wn-boot-veil");
    if (veil) veil.classList.add("is-done");
  }

  function showAuthBanner(msg) {
    const b = $("wn-auth-banner");
    if (!b) return;
    if (!msg) {
      b.hidden = true;
      b.textContent = "";
      return;
    }
    b.textContent = msg;
    b.hidden = false;
  }

  function setAuthTab(mode) {
    document.querySelectorAll("[data-auth-mode]").forEach((btn) => {
      const active = btn.dataset.authMode === mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    $("wn-partner-form").hidden = mode !== "partner";
    $("wn-owner-form").hidden = mode !== "owner";
    showAuthBanner("");
  }

  let phoneAuthWidget = null;

  function showAuthGate(opts = {}) {
    const passkeyEnabled = typeof opts === "object" && opts ? Boolean(opts.passkeyEnabled) : false;
    const googleEnabled = typeof opts === "object" && opts ? Boolean(opts.googleQuickLoginEnabled || opts.googleEnabled) : false;
    const sec = window.WithNanaSecurity;
    const wechatTip = $("wn-wechat-tip");
    if (wechatTip) wechatTip.hidden = !sec?.isWeChatBrowser?.();

    const slot = $("wn-unified-auth-slot");
    if (slot && sec?.mountUnifiedAuthGate) {
      if (!phoneAuthWidget) {
        phoneAuthWidget = sec.mountUnifiedAuthGate(slot, {
          passkeyEnabled,
          googleEnabled,
          nextPath: "/withnana/",
          sessionDays: 30,
          onError: (msg) => showAuthBanner(msg),
          onClearError: () => showAuthBanner(""),
          onSuccess: async (d) => {
            showAuthBanner("");
            playKeyholeUnlockChord();
            try { navigator.vibrate?.(18); } catch {}
            window.SanctuarySSO?.broadcastLogin?.();
            await playWelcomeAndBoot({
              role: d?.role === "her" ? "her" : "him",
              displayName: d?.displayName || d?.name || (d?.role === "her" ? "娜娜" : "王振国"),
              sessionDays: d?.sessionDays || 30
            });
          }
        });
      } else {
        phoneAuthWidget.update?.({ passkeyEnabled, googleEnabled, sessionDays: 30 });
      }
    }

    pinState.tokenLoginEnabled = false;
    $("wn-app").hidden = true;
    $("wn-auth-gate").hidden = false;
    const sub = $("wn-auth-sub");
    if (sub) sub.textContent = "统一身份验证 · 30 天安全免登";
    dismissBootVeil();
  }

  function hydrateBootData(d, resetFmnTab = true) {
    state.authenticated = true;
    state.viewer = d.viewer || { role: "him", isOwner: false, name: "振国", displayName: "王振国" };
    state.profile = d.profile;
    state.reunions = d.reunions || [];
    state.photos = (d.photos || []).map(DATA.stripHeavyPhoto);
    applyMemThumbsToPhotos(state.photos);
    hydrateThumbsFromVault(state.photos).catch(() => {});
    state.letters = d.letters || [];
    state.prompts = d.prompts || [];
    state.wishes = d.wishes || [];
    state.home = d.home || null;
    state.cottageV2 = d.cottageV2 || null;
    if (d.presence && typeof d.presence === "object") {
      state.presence = d.presence;
    }
    state.serverNowMs = Number(d.serverNowMs) || Date.now();
    state.pets = d.pets || [];
    state.petLogs = d.petLogs || [];
    state.souvenirs = d.souvenirs || [];
    state.gymSummary = d.gymSummary || null;
    state.studySummary = state.viewer.isOwner ? (d.studySummary || null) : null;
    if (resetFmnTab) state.fmnTab = state.viewer.role === "her" ? "forHim" : "forHer";
  }

  function scheduleIdleMapPrefetch() {
    // Intent-driven zero-waste prefetch: ONLY pre-load Leaflet + 178KB China GeoJSON when user hovers/presses the Footprints tab!
    if (mapEngineLoadPromise || realMap) return;
    document.querySelectorAll('[data-wn-tab="footprints"]').forEach((btn) => {
      if (btn.dataset.mapPrefetchBound) return;
      btn.dataset.mapPrefetchBound = "1";
      const warm = () => {
        if (state.authenticated && !mapEngineLoadPromise && !realMap) {
          ensureMapEngineLoaded().catch(() => {});
        }
      };
      btn.addEventListener("pointerenter", warm, { passive: true, once: true });
      btn.addEventListener("pointerdown", warm, { passive: true, once: true });
    });
  }

  let swrSaveTimer = 0;
  let swrPendingData = null;

  function flushSwrBootSnapshotNow(data) {
    try {
      if (!data || !data.ok || !data.profile) return;
      const allPhotos = Array.isArray(data.photos) ? data.photos : [];
      const visiblePhotos = allPhotos.filter((p) => p && !p.isSealed);
      const starredFirst = [
        ...visiblePhotos.filter((p) => p.isStarred),
        ...visiblePhotos.filter((p) => !p.isStarred)
      ];
      const wf = data.cottageV2?.prefs?.wallFrames || {};
      const readSlotId = (raw) => {
        if (!raw) return "";
        if (typeof raw === "string") return raw;
        return String(raw.id || "");
      };
      const pinnedIds = new Set();
      [readSlotId(wf.frame1), readSlotId(wf.frame2)].forEach((id) => {
        if (id && id !== "__none__") pinnedIds.add(id);
      });
      // Always include top-2 fallback photos too so both right-wall photo frames render at 0ms
      starredFirst.slice(0, 2).forEach((p) => { if (p?.id) pinnedIds.add(p.id); });

      const picked = [];
      const seen = new Set();
      const pushUnique = (p) => {
        if (!p || !p.id || seen.has(p.id)) return;
        seen.add(p.id);
        picked.push(p);
      };
      allPhotos.forEach((p) => { if (p && pinnedIds.has(p.id)) pushUnique(p); });
      allPhotos.forEach((p) => { if (picked.length < 80) pushUnique(p); });

      const lightPhotos = picked.map((p) => {
        const isWallFrame = pinnedIds.has(p.id);
        const fallbackUrl = p.isSealed
          ? ""
          : `/api/journal/withnana/photos/${encodeURIComponent(p.id)}/thumb?v=${encodeURIComponent(p.updatedAt || p.createdAt || "1")}`;
        const thumbData =
          isWallFrame && typeof p.thumbData === "string" && p.thumbData.length <= 140_000
            ? p.thumbData
            : fallbackUrl;
        return {
          id: p.id, city: p.city, takenDate: p.takenDate, caption: p.caption,
          dominantColor: p.dominantColor || "#C59A5B",
          isStarred: p.isStarred, filterStyle: p.filterStyle, frameStyle: p.frameStyle,
          reunionId: p.reunionId, isSealed: p.isSealed,
          createdAt: p.createdAt || "", updatedAt: p.updatedAt || "",
          thumbData
        };
      });
      const snap = {
        savedAt: Date.now(),
        data: {
          ok: true,
          viewer: data.viewer,
          profile: data.profile,
          home: data.home,
          cottageV2: data.cottageV2,
          pets: data.pets,
          reunions: data.reunions,
          souvenirs: data.souvenirs,
          gymSummary: data.gymSummary || null,
          studySummary: data.viewer?.isOwner ? (data.studySummary || null) : null,
          photos: lightPhotos,
          letters: (data.letters || []).map(({ body: _b, ...rest }) => rest),
          prompts: [],
          wishes: [],
          petLogs: []
        }
      };
      const serialized = JSON.stringify(snap);
      if (serialized.length <= (CONSTRAINTS.SWR_MAX_BYTES || 520_000)) {
        // Unified localStorage persistence (debounced, avoids redundant synchronous double-writes to sessionStorage)
        try { localStorage.setItem(SWR_CACHE_KEY, serialized); } catch {}
      }
    } catch {}
  }

  function saveSwrBootSnapshot(data, immediate = false) {
    if (!data || !data.ok || !data.profile) return;
    swrPendingData = data;
    if (swrSaveTimer) {
      window.clearTimeout(swrSaveTimer);
      swrSaveTimer = 0;
    }
    if (immediate) {
      const target = swrPendingData;
      swrPendingData = null;
      flushSwrBootSnapshotNow(target);
      return;
    }
    swrSaveTimer = window.setTimeout(() => {
      swrSaveTimer = 0;
      const target = swrPendingData;
      swrPendingData = null;
      if (target) flushSwrBootSnapshotNow(target);
    }, 240);
  }

  window.addEventListener("pagehide", () => {
    if (swrSaveTimer && swrPendingData) {
      window.clearTimeout(swrSaveTimer);
      swrSaveTimer = 0;
      const target = swrPendingData;
      swrPendingData = null;
      flushSwrBootSnapshotNow(target);
    }
  });

  function loadSwrBootSnapshot() {
    try {
      const raw = localStorage.getItem(SWR_CACHE_KEY) || sessionStorage.getItem(SWR_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed?.savedAt || !parsed?.data?.ok) return null;
      // 24h persistent cold-start TTL (always silently revalidated in background by /bootstrap)
      if (Date.now() - parsed.savedAt > 24 * 3600 * 1000) return null;
      return parsed.data;
    } catch {
      return null;
    }
  }

  function clearSwrBootSnapshot() {
    if (swrSaveTimer) {
      window.clearTimeout(swrSaveTimer);
      swrSaveTimer = 0;
    }
    swrPendingData = null;
    try { localStorage.removeItem(SWR_CACHE_KEY); } catch {}
    try { sessionStorage.removeItem(SWR_CACHE_KEY); } catch {}
  }

  async function bootWorkspace(silentAuthGate = false) {
    // 1. Instant SWR Hydration (<20ms FCP on return/reload, zero boot veil wait!)
    let swrHydrated = false;
    if (silentAuthGate) {
      const swr = loadSwrBootSnapshot();
      if (swr) {
        hydrateBootData(swr, true);
        $("wn-auth-gate").hidden = true;
        $("wn-app").hidden = false;
        dismissBootVeil();
        syncRoleUi();
        renderAll();
        cottage?.setActive(state.activeTab === "now");
        swrHydrated = true;
      }
    }

    // 2. Consume speculative early /bootstrap fetch started in <head> (zero JS->API waterfall!)
    let res = null;
    if (window.__WN_EARLY_BOOT) {
      const early = window.__WN_EARLY_BOOT;
      window.__WN_EARLY_BOOT = null;
      try { res = await early; } catch { res = null; }
    }
    if (!res) {
      res = await apiFetch("/bootstrap");
    }

    if (!res.ok || !res.data?.ok) {
      const isAuthRejected = res.status === 401 || res.status === 403;
      if (!isAuthRejected && swrHydrated) {
        showToast("当前网络波动，已保留上次缓存的小屋画面，稍后可重试同步", {
          duration: 4200,
          action: { label: "重试", onClick: () => bootWorkspace(true) }
        });
        return false;
      }
      clearSwrBootSnapshot();
      if (swrHydrated) {
        $("wn-app").hidden = true;
      }
      showAuthGate({
        passkeyEnabled: Boolean(res.data?.passkeyEnabled),
        googleQuickLoginEnabled: Boolean(res.data?.googleQuickLoginEnabled)
      });
      if (!silentAuthGate) {
        showAuthBanner(res.data?.error || "登录状态已过期，请重新验证身份");
      }
      return false;
    }

    saveSwrBootSnapshot(res.data);
    hydrateBootData(res.data, true);

    $("wn-auth-gate").hidden = true;
    $("wn-app").hidden = false;
    dismissBootVeil();

    syncRoleUi();
    syncPasskeyNudgeUi();
    renderAll();
    cottage?.setActive(state.activeTab === "now");
    cottage?.checkLiveSyncFromState?.();
    const openOuterLightboxById = openLightboxById;
    window.WithNanaChatBridge?.onCottageBoot?.(state, {
      showToast,
      switchTab,
      getPhotoThumbSrc,
      warmPhotoThumbnails,
      onOverlayToggle: syncVisualOverlayPause,
      openLightboxById: (pid, openBack = false) => {
        const list = state.photos.filter((p) => !p.isSealed);
        if (!list.some((p) => p.id === pid)) return;
        openOuterLightboxById(pid, list);
        if (openBack) {
          state.lightboxFlipped = true;
          renderLightboxCurrent();
        }
      }
    });
    if (window.location.hash === "#chat" || new URLSearchParams(window.location.search).get("tab") === "chat") {
      switchTab("chat");
    }
    if (res.data?.presence && state.activeTab === "now") {
      cottage?.applyPresenceSnapshot?.(res.data.presence, { isBoot: true, source: "boot" });
    }
    fetchTwinCityWeather(false);
    maybeAutoSyncGeolocation(!silentAuthGate);
    scheduleIdleMapPrefetch();
    // Prioritize Living Room WebP + wall frames + care sanctuary first; warm photo vault & Gym quietly on idle!
    if (thumbIdleWarmTimer) {
      window.clearTimeout(thumbIdleWarmTimer);
      thumbIdleWarmTimer = 0;
    }
    const saveData = Boolean(navigator.connection?.saveData);
    thumbIdleWarmTimer = window.setTimeout(() => {
      if (!state.authenticated || document.hidden) return;
      const runThumbWarm = () => warmPhotoThumbnails(null, true).catch(() => {});
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(runThumbWarm, { timeout: 3000 });
      } else {
        runThumbWarm();
      }
    }, saveData ? 3200 : 1400);
    // Proactively pre-warm Gym SWR snapshot on idle (3.2s, skipped on Save-Data) so tapping "运动间" opens fast!
    if (!saveData) {
      window.setTimeout(() => {
        if (state.authenticated && !document.hidden) warmGymSwrCache();
      }, 3200);
    }
    return true;
  }

  function syncPasskeyNudgeUi(forceShow = false) {
    const el = $("wn-passkey-nudge");
    const sec = window.WithNanaSecurity;
    if (!el || !sec) return;
    const dismissed = (() => {
      try {
        const until = Number(localStorage.getItem("wn-pk-nudge-dismissed-until") || 0);
        if (until > Date.now()) return true;
        return sessionStorage.getItem("wn-pk-nudge-dismissed") === "1";
      } catch { return false; }
    })();
    const myCount = Number(state.viewer?.myPasskeyCount || 0);
    const canBind = sec.isPasskeySupported() && !sec.isWeChatBrowser();
    el.hidden = !(canBind && (forceShow || (myCount === 0 && !dismissed)));
  }

  async function checkSessionOnBoot() {
    // 1. Check one-time 10-min or legacy Invite Token in URL (?invite=...)
    try {
      const url = new URL(window.location.href);
      const inviteToken = url.searchParams.get("invite");
      if (inviteToken) {
        url.searchParams.delete("invite");
        window.history.replaceState({}, "", url.pathname + (url.search || "") + url.hash);
        const invRes = await apiFetch("/auth/invite", {
          method: "POST",
          body: JSON.stringify({ token: inviteToken })
        });
        if (invRes.ok && invRes.data?.ok) {
          const invRole = invRes.data.role === "him" ? "him" : "her";
          const invName = invRes.data.name || (invRole === "him" ? "王振国" : "娜娜");
          await playWelcomeAndBoot({ role: invRole, displayName: invName, sessionDays: invRes.data.sessionDays || 30 });
          if (invRes.data.promptBindPasskey) syncPasskeyNudgeUi(true);
          return;
        }
        showAuthGate({ partnerPassEnabled: true, tokenLoginEnabled: true, passkeyEnabled: true });
        showAuthBanner(invRes.data?.error || "授权链接已失效或已使用，请联系对方重新生成");
        return;
      }
    } catch {}

    // 2. Single-RTT Direct Boot (eliminates serial /health -> /bootstrap waterfall!)
    await bootWorkspace(true);
  }

  function syncRoleUi() {
    const isHer = state.viewer.role === "her";
    document.body.classList.toggle("role-her", isHer);
    document.body.classList.toggle("role-him", !isHer);

    const badge = $("wn-role-badge");
    if (badge) {
      const displayName =
        state.viewer.displayName || (isHer ? state.profile?.her?.name || "娜娜" : state.profile?.him?.name || "王振国");
      badge.textContent = displayName;
      badge.classList.toggle("is-her", isHer);
      const days = state.viewer.sessionDays || 15;
      badge.title =
        state.viewer.authVia === "token"
          ? `当前身份：${displayName} · 已开启 ${days} 天免密温馨陪伴`
          : state.viewer.hasJournalSso
            ? `当前身份：${displayName} · 书房主理人联动登录`
            : `当前身份：${displayName} · 专属伴侣通行`;
    }
    // Strictly hide owner-only Study & Security controls from Nana!
    const isOwner = Boolean(state.viewer.isOwner);
    document.body.classList.toggle("is-owner-mode", isOwner);
    const hdrStudyLink = $("wn-header-study-link");
    if (hdrStudyLink) hdrStudyLink.hidden = !isOwner;
    const homeStudyBar = $("wn-home-study-bar");
    if (homeStudyBar) homeStudyBar.hidden = !isOwner;
    const spacesGrid = $("wn-home-spaces-grid");
    if (spacesGrid) spacesGrid.classList.toggle("has-study", isOwner);
    const mobStudyLink = $("wn-mob-study-link");
    if (mobStudyLink) mobStudyLink.hidden = !isOwner;
    const secCard = $("wn-partner-security-card");
    if (secCard) secCard.hidden = !isOwner;
    if (isOwner && !window.__WN_STUDY_WARMED) {
      window.__WN_STUDY_WARMED = true;
      window.setTimeout(() => {
        fetch("../journal/", { credentials: "same-origin" }).catch(() => {});
      }, 1400);
    }
  }

  function performLocalLogoutCleanup() {
    state.authenticated = false;
    state.photos = [];
    state.reunions = [];
    state.letters = [];
    state.prompts = [];
    state.wishes = [];
    state.pets = [];
    state.petLogs = [];
    state.souvenirs = [];
    state.fullPhotoCache.clear();
    clearThumbVault().catch(() => {});
    state.filterReunion = "all";
    state.filterCity = "all";
    state.filterColor = "";
    state.filterStarred = false;
    state.filterUnread = false;
    state.wishCategory = "all";
    state.galleryLimit = CONSTRAINTS.GALLERY_PAGE_SIZE;
    ALL_TABS.forEach((t) => dirtyTabs.add(t));
    setFmnDirty(false);
    clearSwrBootSnapshot();
    try { localStorage.removeItem("kinetic-swr-v2"); } catch {}
    try { sessionStorage.removeItem("kinetic-swr-v1"); } catch {}
    try { sessionStorage.removeItem("study-bootstrap-swr-v1"); } catch {}
    try { localStorage.removeItem(WEATHER_CACHE_KEY); } catch {}
    try { sessionStorage.removeItem(WEATHER_CACHE_KEY); } catch {}

    if (typeof closeRoomPortal === "function") closeRoomPortal({ fromPopState: true });
    if (typeof cottage !== "undefined" && cottage) cottage.destroy();
    if (typeof realMap !== "undefined" && realMap) realMap.destroy();
    try { window.WithNanaChatBridge?.onLogout?.(); } catch {}
    try { window.WithNanaPeriodSanctuary?.stopHeatTimer?.(); } catch {}
    if (!$("wn-cinema-overlay")?.hidden) closeCinema();
    try { DATA.CinemaAudio.stop(); } catch {}
    try { window.WithNanaCottageData?.CottageAudio?.stopAll?.(); } catch {}
    document.querySelectorAll(".wn-modal, .kr-modal").forEach((m) => { m.hidden = true; });
    document.body.style.overflow = "";
    document.body.classList.remove(
      "role-him",
      "role-her",
      "is-owner-mode",
      "is-period-sanctuary",
      "is-period-day1",
      "is-wn-chat-tab",
      "is-wn-kb-open",
      "wn-modal-open"
    );
    showAuthGate({
      phoneAuthEnabled: true,
      passkeyEnabled: true,
      partnerPassEnabled: Boolean(state.profile?.hasPartnerPassphrase),
      tokenLoginEnabled: false
    });
  }

  function updateNavBadges() {
    const p = state.profile;
    if (p) {
      const title = p.siteTitle || "千里暖居 · 栖光";
      const himName = p.him?.name || "振国";
      const herName = p.her?.name || "娜娜";
      const himCity = p.him?.city || "上海";
      const herCity = p.her?.city || "太原";
      const distKm = Number(p.distanceKm || 0);
      $("wn-header-title").textContent = title;
      document.title = `${title} — ${himName}与${herName}的双城小屋`;
      $("wn-header-sub").textContent = `${himCity} ⇄ ${herCity} · ${distKm.toLocaleString()} km`;
    }
    $("nav-cnt-reunions").textContent = String(state.reunions.length);
    $("nav-cnt-photos").textContent = String(state.photos.length);

    const hasPendingLetter = state.letters.some((l) => !l.isOpened && !l.isLocked && l.author !== state.viewer.role);
    const dot = $("nav-dot-letters");
    if (dot) dot.hidden = !hasPendingLetter;
    const mobDot = $("mob-dot-letters");
    if (mobDot) mobDot.hidden = !hasPendingLetter;
  }

  function loadStyleOnce(href) {
    return new Promise((resolve) => {
      if (document.querySelector(`link[data-lazy-href="${href}"]`)) { resolve(); return; }
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.dataset.lazyHref = href;
      link.onload = () => resolve();
      link.onerror = () => resolve();
      document.head.appendChild(link);
    });
  }

  function loadScriptOnce(src, opts = {}) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-lazy-src="${src}"]`);
      if (existing) {
        if (existing.dataset.loaded === "1") { resolve(); return; }
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), { once: true });
        return;
      }
      const s = document.createElement("script");
      s.src = src;
      s.async = false;
      if (opts && opts.fetchPriority) {
        s.fetchPriority = opts.fetchPriority;
        s.setAttribute("fetchpriority", opts.fetchPriority);
      }
      s.dataset.lazySrc = src;
      s.onload = () => { s.dataset.loaded = "1"; resolve(); };
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });
  }

  async function ensureMapEngineLoaded() {
    if (realMap) return realMap;
    if (!mapEngineLoadPromise) {
      mapEngineLoadPromise = (async () => {
        await loadStyleOnce("vendor/leaflet/leaflet.css?v=1.9.4");
        if (typeof window.L === "undefined") {
          await loadScriptOnce("vendor/leaflet/leaflet.js?v=1.9.4", { fetchPriority: "low" });
        }
        if (typeof window.WithNanaMapController === "undefined") {
          await loadScriptOnce("withnana-map.js?v=20270101d", { fetchPriority: "low" });
        }
        if (!realMap && window.WithNanaMapController) {
          realMap = new window.WithNanaMapController({
            getState: () => state,
            showToast,
            openModal,
            closeModal,
            openLightboxById,
            openReunionDossier,
            openReunionModal,
            openUploadModal,
            jumpGalleryToCity,
            openAddFootprintModal,
            saveFootprintCity,
            batchUploadCityPhotos,
            batchDeletePhotos,
            openBatchBindReunionPicker,
            setCityAlbumCover,
            getPhotoThumbSrc,
            warmPhotoThumbnails
          });
        }
        return realMap;
      })().catch((err) => {
        mapEngineLoadPromise = null;
        throw err;
      });
    }
    return mapEngineLoadPromise;
  }

  async function ensureFootprintReportLoaded() {
    if (footprintReport) return footprintReport;
    if (!reportLoadPromise) {
      reportLoadPromise = (async () => {
        if (typeof window.WithNanaFootprintReport === "undefined") {
          await loadScriptOnce("withnana-report.js?v=20270101d", { fetchPriority: "low" });
        }
        if (!footprintReport && window.WithNanaFootprintReport) {
          footprintReport = new window.WithNanaFootprintReport({
            getState: () => state,
            getProvinceGeo: () => realMap?.provinceGeoRaw || null,
            getPhotoThumbSrc,
            warmPhotoThumbnails,
            openModal,
            closeModal,
            showToast
          });
        }
        return footprintReport;
      })().catch((err) => {
        reportLoadPromise = null;
        throw err;
      });
    }
    return reportLoadPromise;
  }

  function flushTab(tab) {
    if (!state.profile) return;
    dirtyTabs.delete(tab);
    if (tab === "now") renderNowView();
    else if (tab === "reunions") renderReunionsView();
    else if (tab === "gallery") renderGalleryView();
    else if (tab === "letters") renderLettersView();
    else if (tab === "footprints") renderFootprintsView();
  }

  function invalidateTabs(...tabs) {
    const targets = tabs.length ? tabs : ALL_TABS;
    targets.forEach((t) => dirtyTabs.add(t));
    if (!state.profile) return;
    updateNavBadges();
    if (dirtyTabs.has(state.activeTab)) {
      flushTab(state.activeTab);
    }
  }

  let livePulseInFlight = null;
  let lastLivePulseAt = 0;

  async function refreshLivePulse(force = false) {
    if (!state.authenticated) return;
    const now = Date.now();
    if (!force && livePulseInFlight) return livePulseInFlight;
    if (!force && now - lastLivePulseAt < 1200) return;
    lastLivePulseAt = now;
    livePulseInFlight = (async () => {
      const res = await apiFetch("/bootstrap?silent=1");
      if (!res.ok || !res.data?.ok) return;
      hydrateBootData(res.data, false);
      ALL_TABS.forEach((t) => dirtyTabs.add(t));
      updateNavBadges();

      if (state.activeTab === "now") {
        flushTab("now");
      } else if (state.activeTab === "reunions") {
        flushTab("reunions");
      } else if (state.activeTab === "gallery") {
        flushTab("gallery");
      } else if (state.activeTab === "letters") {
        const activeEl = document.activeElement;
        const editingPrompt = Boolean(activeEl && activeEl.closest?.("#wn-prompts-list"));
        if (!editingPrompt) flushTab("letters");
      } else if (state.activeTab === "footprints") {
        realMap?.renderData();
        if (!state.fmnDirty) flushTab("footprints");
      }
    })().finally(() => {
      livePulseInFlight = null;
    });
    return livePulseInFlight;
  }

  async function fetchTwinCityWeather(force = false) {
    const p = state.profile;
    const cityKey = p ? `${p.him.city}|${p.her.city}` : "";
    if (!force && cityKey) {
      try {
        const cached = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) || sessionStorage.getItem(WEATHER_CACHE_KEY) || "null");
        if (cached && cached.cityKey === cityKey && Date.now() - cached.savedAt < Math.max(CONSTRAINTS.WEATHER_CACHE_TTL_MS || 0, 30 * 60 * 1000) && cached.data?.ok) {
          state.twinWeather = cached.data;
          if (state.activeTab === "now") {
            renderNowView();
            cottage?.syncState?.(false);
          } else dirtyTabs.add("now");
          return;
        }
      } catch {}
    }
    if (weatherInFlight) return weatherInFlight;
    weatherInFlight = apiFetch("/twin-weather").finally(() => { weatherInFlight = null; });
    const res = await weatherInFlight;
    if (res.ok && res.data?.ok) {
      state.twinWeather = res.data;
      try {
        const payload = JSON.stringify({ cityKey, savedAt: Date.now(), data: res.data });
        localStorage.setItem(WEATHER_CACHE_KEY, payload);
        sessionStorage.setItem(WEATHER_CACHE_KEY, payload);
      } catch {}
      if (state.activeTab === "now") {
        renderNowView();
        cottage?.syncState?.(false);
      } else dirtyTabs.add("now");
      if (state.activeTab === "footprints" && realMap?.map) {
        realMap.renderData();
      }
    }
  }

  /* ==================== TAB NAVIGATION (ZERO-IDLE LIFECYCLE + LAZY RENDER) ==================== */
  function switchTab(tab) {
    if (!ALL_TABS.includes(tab)) return;
    const prevTab = state.activeTab;
    if (prevTab && prevTab !== "letters" && tab === "letters") {
      state.prevMainTab = prevTab;
    }
    state.activeTab = tab;

    document.querySelectorAll(".wn-view").forEach((sec) => {
      const active = sec.id === `wn-view-${tab}`;
      sec.hidden = !active;
      sec.classList.toggle("is-active", active);
    });
    document.querySelectorAll("[data-wn-tab]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.wnTab === tab);
    });

    // Gate live RAF/timer loops AFTER views are un-hidden so canvas & layout dimensions are valid!
    cottage?.setActive(tab === "now");
    window.WithNanaChatBridge?.onTabChange?.(tab);
    if (prevTab === "footprints" && tab !== "footprints") {
      realMap?.setActive(false);
    }

    if (dirtyTabs.has(tab)) {
      flushTab(tab);
    }

    if (tab === "gallery") {
      const visibleIds = getFilteredPhotos().slice(0, state.galleryLimit + CONSTRAINTS.GALLERY_PAGE_SIZE).map((p) => p.id);
      warmPhotoThumbnails(visibleIds, true).catch(() => {});
    }

    if (tab === "footprints") {
      ensureMapEngineLoaded()
        .then((mapCtrl) => {
          if (!mapCtrl || state.activeTab !== "footprints") return;
          mapCtrl.mount($("wn-leaflet-map"));
          mapCtrl.setActive(true);
          mapCtrl.renderData();
          mapCtrl.invalidate();
        })
        .catch(() => showToast("地图引擎加载稍慢，请刷新重试"));
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  /* ==================== LAZY DIRTY-TAB RENDER ALL ==================== */
  function renderAll() {
    invalidateTabs(...ALL_TABS);
  }

  /* ==================== TAB 1: NOW (TWIN-CITY HORIZON) ==================== */
  function getActiveOrNextReunion() {
    const today = getBeijingToday();
    const active = state.reunions.find(
      (r) => r.status === "active" || (r.status === "planned" && r.startDate <= today && (r.endDate || r.startDate) >= today)
    );
    if (active) return { mode: "active", reunion: active };
    const planned = state.reunions
      .filter((r) => r.status === "planned" && r.startDate >= today)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
    if (planned) return { mode: "planned", reunion: planned };
    return { mode: "none", reunion: state.reunions[0] || null };
  }

  /* ==================== REAL-TIME GPS GEOLOCATION & COUPLE SIGNALS ==================== */
  const GEO_AUTO_PROMPTED_KEY = "withnana-geo-auto-ran-v1";
  let geoSyncInFlight = false;

  function getPositionWithFallback() {
    const req = (opts) =>
      new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, opts);
      });
    return req({ enableHighAccuracy: true, timeout: 7500, maximumAge: 60 * 1000 }).catch((err) => {
      // Do not retry if user explicitly denied permission (code 1)
      if (err && err.code === 1) throw err;
      return req({ enableHighAccuracy: false, timeout: 9000, maximumAge: 5 * 60 * 1000 });
    });
  }

  async function syncMyGeolocation(silent = false) {
    if (geoSyncInFlight) return;
    if (!navigator.geolocation) {
      if (!silent) showToast("当前浏览器不支持定位服务");
      return;
    }
    const btn = $("wn-sync-geo-btn");
    geoSyncInFlight = true;
    if (btn && !silent) {
      btn.disabled = true;
      btn.textContent = "📍 定位中…";
    }
    try {
      const prevCity = state.viewer?.role === "her" ? state.profile?.her?.city : state.profile?.him?.city;
      const pos = await getPositionWithFallback();
      const lat = pos?.coords?.latitude;
      const lon = pos?.coords?.longitude;
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error("coords_invalid");
      const res = await apiFetch("/location", {
        method: "POST",
        body: JSON.stringify({ lat, lon })
      });
      if (res.ok && res.data?.profile) {
        state.profile = res.data.profile;
        // If fresh GPS proves the couple are > 80 km apart, clear any stale manual "Together" toggle
        if (Number(state.profile.distanceKm) > 80 && window.WithNanaDelight?.isManualTogetherOn?.()) {
          window.WithNanaDelight.setManualTogether(false);
        }
        if (res.data.twinWeather?.ok) {
          state.twinWeather = res.data.twinWeather;
          try {
            const ck = `${state.profile.him.city}|${state.profile.her.city}`;
            const weatherPayload = JSON.stringify({ cityKey: ck, savedAt: Date.now(), data: res.data.twinWeather });
            localStorage.setItem(WEATHER_CACHE_KEY, weatherPayload);
            sessionStorage.setItem(WEATHER_CACHE_KEY, weatherPayload);
          } catch {}
        }
        try { localStorage.setItem(GEO_AUTO_PROMPTED_KEY, String(Date.now())); } catch {}
        renderNowView();
        cottage?.syncState?.(false);
        realMap?.renderData?.();
        if (!silent) {
          showToast(`📍 已同步你的实时位置：${res.data.city} · 双城天气与距离已联动更新`, 2400);
        } else if (res.data.city && prevCity && res.data.city !== prevCity) {
          showToast(`📍 已自动定位到你当前所在城市：${res.data.city}`, 2200);
        }
      } else if (!silent) {
        showToast(res.data?.error || "定位同步失败");
      }
    } catch (err) {
      if (!silent) {
        if (err && err.code === 1) showToast("请在 iPhone 设置 → Safari → 位置 中允许定位权限", 3000);
        else showToast("未能获取定位，请稍后重试");
      }
    } finally {
      geoSyncInFlight = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = "📍 同步我的定位";
      }
    }
  }

  function maybeAutoSyncGeolocation() {
    if (!navigator.geolocation || !state.authenticated) return;
    try {
      if (localStorage.getItem(GEO_AUTO_PROMPTED_KEY)) return;
    } catch {}
    setTimeout(() => {
      if (!state.authenticated || document.hidden) return;
      try {
        if (localStorage.getItem(GEO_AUTO_PROMPTED_KEY)) return;
        localStorage.setItem(GEO_AUTO_PROMPTED_KEY, String(Date.now()));
      } catch {}
      syncMyGeolocation(true);
    }, 650);
  }

  function renderSignalIsland() {
    const island = $("wn-signal-island");
    if (!island || !state.profile) return;
    const signals = Array.isArray(state.cottageV2?.signals) ? state.cottageV2.signals : [];
    const unread = signals.find((s) => s && s.to === state.viewer.role && !s.readAt);
    const todayPill = $("wn-today-signals-pill");
    const todayCnt = Number(state.cottageV2?.todaySignalsCount) || 0;
    if (todayPill) {
      todayPill.hidden = todayCnt <= 0;
      if (todayCnt > 0) todayPill.textContent = `💕 今日互动 ${todayCnt} 次`;
    }
    if (!unread) {
      island.hidden = true;
      island.dataset.signalId = "";
      return;
    }
    const fromName = unread.from === "him" ? (state.profile.him?.name || "振国") : (state.profile.her?.name || "娜娜");
    $("wn-si-emoji").textContent = unread.emoji || "💕";
    $("wn-si-title").textContent = `${fromName}：${unread.text || "发来一份想念"}`;
    $("wn-si-time").textContent = unread.createdAt ? relativeTimeZh(unread.createdAt) : "刚刚";
    const playBtn = $("wn-si-play-btn");
    if (playBtn) {
      if (unread.audioData) {
        playBtn.hidden = false;
        playBtn.textContent = `▶ 听 ${unread.audioDuration || 5}" 语音`;
        playBtn.dataset.audioData = unread.audioData;
      } else {
        playBtn.hidden = true;
        playBtn.dataset.audioData = "";
      }
    }
    const replyMap = {
      kiss: { label: "回亲一口 😘", kind: "kiss", emoji: "😘", text: "也回亲你一大口" },
      miss: { label: "我也想你 💭", kind: "miss", emoji: "💭", text: "我此刻也超级想你" },
      hug: { label: "抱紧你 🫂", kind: "hug", emoji: "🫂", text: "稳稳接住并抱紧你" },
      meal: { label: "好哒 🍚", kind: "meal", emoji: "🍚", text: "收到啦，这就好好吃饭" },
      sleep: { label: "晚安呀 🌙", kind: "sleep", emoji: "🌙", text: "晚安好梦，梦里见" },
      note: { label: "回个亲亲 😘", kind: "kiss", emoji: "😘", text: "收到你的悄悄话啦，亲亲你" },
      voice: { label: "回个亲亲 😘", kind: "kiss", emoji: "😘", text: "听完你的声音好开心，亲亲你" }
    };
    const r = replyMap[unread.kind] || replyMap.kiss;
    const replyBtn = $("wn-si-reply-btn");
    if (replyBtn) {
      replyBtn.textContent = r.label;
      replyBtn.dataset.replyKind = r.kind;
      replyBtn.dataset.replyEmoji = r.emoji;
      replyBtn.dataset.replyText = r.text;
      replyBtn.dataset.replyToId = unread.id;
    }
    island.dataset.signalId = unread.id;
    island.hidden = false;
  }

  let signalInFlight = false;
  async function sendCoupleSignal(kind, emoji, text, replyToId = "", extra = {}) {
    if (signalInFlight) return;
    signalInFlight = true;
    try {
      spawnEmojiShower(emoji || "💕", 15);
      playKeyholeChime(2);
      if (navigator.vibrate) try { navigator.vibrate(14); } catch {}
      cottage?.triggerShootingStar?.(state.viewer.role);
      const res = await apiFetch("/signals", {
        method: "POST",
        body: JSON.stringify({ kind, emoji, text, replyToId, ...extra })
      });
      if (res.ok && res.data?.ok) {
        if (res.data.cottageV2) state.cottageV2 = res.data.cottageV2;
        if (res.data.home) state.home = res.data.home;
        renderSignalIsland();
        cottage?.syncState?.(false);
        const otherName = state.viewer.role === "him" ? (state.profile?.her?.name || "娜娜") : (state.profile?.him?.name || "振国");
        showToast(`${emoji} 已传给${otherName}，TA 一打开就能第一眼看见 ✦`, 2200);
      } else {
        showToast(res.data?.error || "发送失败，请稍后重试");
      }
    } finally {
      signalInFlight = false;
    }
  }

  async function ackPartnerSignals() {
    const island = $("wn-signal-island");
    if (island) island.hidden = true;
    const res = await apiFetch("/signals/ack", { method: "POST" });
    if (res.ok && res.data?.cottageV2) {
      state.cottageV2 = res.data.cottageV2;
      renderSignalIsland();
    }
  }

  function openCustomSignalModal() {
    $("wn-simple-title").textContent = "传一句悄悄话";
    $("wn-simple-body").innerHTML = `
      <form id="wn-custom-signal-form" class="wn-form-stack">
        <div class="wn-field-row-2">
          <label class="wn-field">
            <span>表情</span>
            <input id="wn-cs-emoji" type="text" maxlength="6" value="💌">
          </label>
          <label class="wn-field">
            <span>想对 TA 说（对方打开即见）</span>
            <input id="wn-cs-text" type="text" maxlength="60" required placeholder="例如：今天下班早，想和你视频呀">
          </label>
        </div>
        <div class="wn-modal-foot">
          <button type="button" class="wn-ghost-btn" data-close-modal="wn-simple-modal">取消</button>
          <button type="submit" class="wn-btn-primary">发送心意</button>
        </div>
      </form>
    `;
    $("wn-custom-signal-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const emoji = $("wn-cs-emoji").value.trim() || "💌";
      const text = $("wn-cs-text").value.trim();
      if (!text) return;
      closeModal("wn-simple-modal");
      await sendCoupleSignal("note", emoji, text);
    });
    openModal("wn-simple-modal");
    setTimeout(() => $("wn-cs-text")?.focus(), 80);
  }

  function sortStatePhotosNewestFirst() {
    if (typeof DATA.sortPhotosNewestFirst === "function") {
      DATA.sortPhotosNewestFirst(state.photos);
    } else {
      state.photos.sort(
        (a, b) =>
          String(b?.takenDate || "").localeCompare(String(a?.takenDate || "")) ||
          String(b?.createdAt || "").localeCompare(String(a?.createdAt || ""))
      );
    }
  }

  async function prepareChronologicalUploadQueue(fileList) {
    const rawFiles = Array.from(fileList || []).filter((f) => f && f.type && f.type.startsWith("image/"));
    if (!rawFiles.length) return [];
    const items = await Promise.all(
      rawFiles.map(async (file, origIdx) => {
        let info = { takenDate: "", takenTs: 0, source: "" };
        try {
          if (typeof DATA.extractExifDateTime === "function") {
            info = await DATA.extractExifDateTime(file);
          }
        } catch {}
        return { file, origIdx, takenDate: info.takenDate || "", takenTs: info.takenTs || 0, source: info.source || "" };
      })
    );
    // Upload oldest -> newest so server created_at timestamps preserve exact second-level order for same-day shots!
    items.sort((a, b) => {
      if (a.takenDate !== b.takenDate) {
        if (!a.takenDate) return 1;
        if (!b.takenDate) return -1;
        return a.takenDate.localeCompare(b.takenDate);
      }
      if (a.takenTs !== b.takenTs) return a.takenTs - b.takenTs;
      return a.origIdx - b.origIdx;
    });
    return items;
  }

  async function batchDeletePhotos(photoIds, onProgress = null) {
    const uniqueIds = [...new Set((photoIds || []).filter(Boolean))];
    if (!uniqueIds.length) return { deletedCount: 0, failedCount: 0 };
    let completed = 0;
    let deletedCount = 0;
    let failedCount = 0;
    const deletedSet = new Set();

    // Concurrency-4 parallel deletion for snappy mobile/desktop feedback
    let cursor = 0;
    const worker = async () => {
      while (cursor < uniqueIds.length) {
        const pid = uniqueIds[cursor++];
        try {
          const res = await apiFetch(`/photos/${encodeURIComponent(pid)}`, { method: "DELETE" });
          if (res.ok) {
            deletedSet.add(pid);
            deletedCount++;
          } else {
            failedCount++;
          }
        } catch {
          failedCount++;
        } finally {
          completed++;
          if (typeof onProgress === "function") onProgress(completed, uniqueIds.length);
        }
      }
    };
    const workers = Array.from({ length: Math.min(4, uniqueIds.length) }, () => worker());
    await Promise.all(workers);

    if (deletedSet.size > 0) {
      state.photos = state.photos.filter((x) => !deletedSet.has(x.id));
      deletedSet.forEach((id) => state.fullPhotoCache.delete(id));
      deleteThumbsFromVault([...deletedSet]).catch(() => {});
      state.reunions.forEach((r) => { if (deletedSet.has(r.coverPhotoId)) r.coverPhotoId = null; });
      state.wishes.forEach((w) => { if (deletedSet.has(w.photoId)) w.photoId = null; });
      sortStatePhotosNewestFirst();
      saveSwrBootSnapshot({ ok: true, ...state });
      updateNavBadges();
      dirtyTabs.add("now");
      dirtyTabs.add("gallery");
      dirtyTabs.add("reunions");
      dirtyTabs.add("footprints");
      renderNowView();
      renderGalleryView();
      realMap?.renderData?.();
      cottage?.syncState?.(false);
    }
    if (deletedCount > 0 && failedCount === 0) {
      showToast(`已批量删除 ${deletedCount} 张照片（并同步移出云盘）✦`, 2600);
    } else if (deletedCount > 0) {
      showToast(`已删除 ${deletedCount} 张，${failedCount} 张未能删除`, 3000);
    } else {
      showToast("删除未完成，请稍后重试");
    }
    return { deletedCount, failedCount };
  }

  async function batchBindPhotosToReunion(photoIds, reunionId) {
    const uniqueIds = [...new Set((photoIds || []).filter(Boolean))];
    if (!uniqueIds.length) return { ok: false };
    const cleanReuId = reunionId ? String(reunionId).trim() : "";
    const res = await apiFetch("/photos/batch-reunion", {
      method: "PUT",
      body: JSON.stringify({ photoIds: uniqueIds, reunionId: cleanReuId })
    });
    if (!res.ok || !res.data?.ok) {
      showToast(res.data?.error || "关联相聚失败，请稍后重试");
      return { ok: false };
    }
    const idSet = new Set(uniqueIds);
    const resolvedReuId = cleanReuId || null;
    state.photos.forEach((ph) => {
      if (idSet.has(ph.id)) ph.reunionId = resolvedReuId;
    });
    if (res.data.updatedReunion) {
      const rIdx = state.reunions.findIndex((r) => r.id === res.data.updatedReunion.id);
      if (rIdx !== -1) state.reunions[rIdx] = res.data.updatedReunion;
    }
    saveSwrBootSnapshot({ ok: true, ...state });
    dirtyTabs.add("now");
    dirtyTabs.add("reunions");
    dirtyTabs.add("gallery");
    dirtyTabs.add("footprints");
    renderNowView();
    if (state.activeTab === "reunions") renderReunionsView();
    if (state.activeTab === "gallery") renderGalleryView();
    realMap?.renderData?.();
    if (state.activeDossierReunionId && !$("wn-dossier-modal")?.hidden) {
      openReunionDossier(state.activeDossierReunionId);
    }
    const targetReu = resolvedReuId ? state.reunions.find((r) => r.id === resolvedReuId) : null;
    if (targetReu) {
      showToast(`🎫 已将 ${uniqueIds.length} 张照片关联至「${formatReunionLabel(targetReu, "本次相聚")}」并同步相聚卷宗 ✦`, 2800);
    } else {
      showToast(`已取消 ${uniqueIds.length} 张照片的相聚关联 ✦`, 2200);
    }
    return { ok: true, reunion: targetReu };
  }

  function openBatchBindReunionPicker({ photoIds = [], cityName = "", onDone = null } = {}) {
    const uniqueIds = [...new Set((photoIds || []).filter(Boolean))];
    if (!uniqueIds.length) return;
    const pickedPhotos = state.photos.filter((p) => uniqueIds.includes(p.id));
    const hasAnyBound = pickedPhotos.some((p) => Boolean(p.reunionId));
    const dates = pickedPhotos.map((p) => String(p.takenDate || "").slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    const minDate = dates[0] || "";
    const maxDate = dates[dates.length - 1] || minDate;

    const normCity = typeof DATA.normalizeCityName === "function" ? DATA.normalizeCityName(cityName) : cityName;
    const countMap = new Map();
    state.photos.forEach((p) => {
      if (p.reunionId) countMap.set(p.reunionId, (countMap.get(p.reunionId) || 0) + 1);
    });

    const scoredReunions = [...state.reunions]
      .map((r) => {
        const rc = typeof DATA.normalizeCityName === "function" ? DATA.normalizeCityName(r.city || r.toCity) : (r.city || r.toCity || "");
        const cityHit = Boolean(normCity && rc && rc === normCity);
        const rStart = String(r.startDate || "").slice(0, 10);
        const rEnd = String(r.endDate || r.startDate || "").slice(0, 10);
        const dateOverlap = Boolean(minDate && rStart && rStart <= maxDate && rEnd >= minDate);
        return { r, score: (dateOverlap ? 4 : 0) + (cityHit ? 2 : 0), cityHit, dateOverlap };
      })
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return String(b.r.startDate || "").localeCompare(String(a.r.startDate || ""));
      });

    $("wn-simple-title").textContent = `关联相聚 · 已选 ${uniqueIds.length} 张照片`;
    const body = $("wn-simple-body");
    body.innerHTML = `
      <div class="wn-form-stack wn-bind-reu-wrap">
        <p class="wn-bind-reu-hint">选择要绑定的那次相聚，照片将自动联动显示在「相聚卷宗」「影壁」与「城市相册」中 ✦</p>
        ${
          scoredReunions.length
            ? `<div class="wn-bind-reu-list">
                ${scoredReunions
                  .map(({ r, cityHit, dateOverlap }) => {
                    const cnt = countMap.get(r.id) || 0;
                    const range = r.endDate && r.endDate !== r.startDate ? `${r.startDate} ~ ${r.endDate}` : r.startDate || "";
                    return `
                      <button type="button" class="wn-bind-reu-item${cityHit || dateOverlap ? " is-recommended" : ""}" data-bind-reu-id="${escapeHtml(r.id)}">
                        <span class="wn-bind-reu-ep">🎫 ${escapeHtml((r.startDate || "").slice(5, 10).replace(/-/g, ".") || "相聚")}</span>
                        <span class="wn-bind-reu-main">
                          <strong>${escapeHtml(r.title || "我们的相聚")}${dateOverlap ? '<em class="wn-bind-reu-tag">日期吻合</em>' : cityHit ? '<em class="wn-bind-reu-tag">同城</em>' : ""}</strong>
                          <small>${escapeHtml(range)} · ${escapeHtml(r.city || r.toCity || "")} · 当前 ${cnt} 张合影</small>
                        </span>
                        <span class="wn-bind-reu-go">绑定 ›</span>
                      </button>`;
                  })
                  .join("")}
              </div>`
            : `<div class="wn-empty" style="padding:1.2rem;"><p>还没有记录过相聚车票，先点下方新建一次相聚，保存后会自动把这 ${uniqueIds.length} 张照片归入其中 ✦</p></div>`
        }
        <div class="wn-bind-reu-foot">
          <button type="button" class="wn-btn-primary wn-btn-sm wn-flex-1" id="wn-bind-new-reu-btn">+ 新建一次相聚并自动绑定</button>
          ${hasAnyBound ? `<button type="button" class="wn-ghost-btn wn-btn-sm is-danger" id="wn-bind-clear-reu-btn">取消关联</button>` : ""}
        </div>
      </div>
    `;

    body.querySelectorAll("[data-bind-reu-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const rid = btn.dataset.bindReuId;
        if (!rid) return;
        btn.disabled = true;
        const result = await batchBindPhotosToReunion(uniqueIds, rid);
        if (result.ok) {
          closeModal("wn-simple-modal");
          if (typeof onDone === "function") onDone(rid);
        } else {
          btn.disabled = false;
        }
      });
    });

    body.querySelector("#wn-bind-clear-reu-btn")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      const result = await batchBindPhotosToReunion(uniqueIds, "");
      if (result.ok) {
        closeModal("wn-simple-modal");
        if (typeof onDone === "function") onDone("");
      } else {
        btn.disabled = false;
      }
    });

    body.querySelector("#wn-bind-new-reu-btn")?.addEventListener("click", () => {
      state.pendingBindPhotoIds = uniqueIds;
      state.pendingBindOnDone = typeof onDone === "function" ? onDone : null;
      closeModal("wn-simple-modal");
      openReunionModal(null, {
        city: cityName,
        startDate: minDate || getBeijingToday(),
        endDate: maxDate || minDate || getBeijingToday(),
        status: minDate && minDate <= getBeijingToday() ? "completed" : "planned"
      });
    });

    openModal("wn-simple-modal");
  }

  async function batchUploadGalleryPhotos(fileList) {
    const queue = await prepareChronologicalUploadQueue(fileList);
    if (!queue.length) return;
    const statusEl = $("wn-gallery-batch-status");
    const myCity = state.filterCity && state.filterCity !== "all"
      ? state.filterCity
      : (state.viewer.role === "him" ? (state.profile?.him?.city || "上海") : (state.profile?.her?.city || "太原"));
    const reuId = state.filterReunion && state.filterReunion !== "all" ? state.filterReunion : "";
    let okCount = 0;
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = `正在读取拍摄时间并上传 0 / ${queue.length} 张…`;
    }
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      if (statusEl) statusEl.textContent = `正在压缩并上传 ${i + 1} / ${queue.length} 张…`;
      try {
        const processed = await DATA.processUploadedPhoto(item.file);
        const takenDate = item.takenDate || processed.takenDate || getBeijingToday();
        const res = await apiFetch("/photos", {
          method: "POST",
          body: JSON.stringify({
            imageData: processed.imageData,
            thumbData: processed.thumbData,
            width: processed.width,
            height: processed.height,
            dominantColor: processed.dominantColor,
            caption: "",
            city: myCity,
            takenDate,
            reunionId: reuId,
            frameStyle: "polaroid",
            filterStyle: "original",
            tags: myCity ? [myCity] : [],
            isStarred: false,
            isMoment: false
          })
        });
        if (res.ok && res.data?.photo) {
          const created = DATA.stripHeavyPhoto(res.data.photo);
          if (processed.thumbData) {
            created.thumbData = processed.thumbData;
            putThumbsIntoVault([{ id: created.id, data: processed.thumbData }]).catch(() => {});
          }
          state.photos.push(created);
          if (res.data.home) state.home = res.data.home;
          okCount++;
        }
      } catch (e) {
        console.warn("Gallery batch upload error:", e);
      }
    }
    if (statusEl) {
      statusEl.textContent = okCount ? `✦ 已批量上传 ${okCount} 张至「${myCity}」并按拍摄时间倒序排列` : "上传未完成，请重试";
      setTimeout(() => { if (statusEl) statusEl.hidden = true; }, 3200);
    }
    if (okCount) {
      sortStatePhotosNewestFirst();
      saveSwrBootSnapshot({ ok: true, ...state });
      updateNavBadges();
      dirtyTabs.add("now");
      dirtyTabs.add("reunions");
      dirtyTabs.add("footprints");
      renderGalleryView();
      realMap?.renderData?.();
      cottage?.syncState?.(false);
      showToast(`📷 已批量上传 ${okCount} 张并按时间倒序排列 ✦`, 2400);
    }
  }

  /* ==================== SMART CENTER "+" DUAL-MODE CREATION HUB (4-TAB LINKED) ==================== */
  function setQuickHubMode(mode = "photo") {
    const isReu = mode === "reunion";
    const tabPhoto = $("wn-qp-tab-photo");
    const tabReu = $("wn-qp-tab-reunion");
    const panelPhoto = $("wn-qp-panel-photo");
    const panelReu = $("wn-qp-panel-reunion");
    const titleEl = $("wn-qp-sheet-title");
    if (tabPhoto) {
      tabPhoto.classList.toggle("is-active", !isReu);
      tabPhoto.setAttribute("aria-selected", String(!isReu));
    }
    if (tabReu) {
      tabReu.classList.toggle("is-active", isReu);
      tabReu.setAttribute("aria-selected", String(isReu));
    }
    if (panelPhoto) panelPhoto.hidden = isReu;
    if (panelReu) panelReu.hidden = !isReu;
    if (titleEl) titleEl.textContent = isReu ? "记一次相聚" : "传城市相册";
  }

  function applyQuickReunionPreset(preset) {
    const p = state.profile;
    const himCity = p?.him?.city || "上海";
    const herCity = p?.her?.city || "太原";
    const himName = p?.him?.name || "振国";
    const herName = p?.her?.name || "娜娜";
    const fromInp = $("wn-qpr-from");
    const toInp = $("wn-qpr-to");
    const trInp = $("wn-qpr-traveler");
    const modeSel = $("wn-qpr-transport");
    const titleInp = $("wn-qpr-title");
    if (preset === "him-to-her") {
      if (fromInp) fromInp.value = himCity;
      if (toInp) toInp.value = herCity;
      if (trInp) trInp.value = "him";
      if (modeSel) modeSel.value = "train";
      if (titleInp && !titleInp.value.trim()) titleInp.value = `去${herCity}看${herName}`;
    } else if (preset === "her-to-him") {
      if (fromInp) fromInp.value = herCity;
      if (toInp) toInp.value = himCity;
      if (trInp) trInp.value = "her";
      if (modeSel) modeSel.value = "train";
      if (titleInp && !titleInp.value.trim()) titleInp.value = `去${himCity}看${himName}`;
    } else if (preset === "both") {
      if (fromInp) fromInp.value = `${himCity}·${herCity}`;
      if (toInp) toInp.value = "";
      if (trInp) trInp.value = "both";
      if (modeSel) modeSel.value = "flight";
      if (titleInp && !titleInp.value.trim()) titleInp.value = "双城奔赴之旅";
      toInp?.focus();
    }
    document.querySelectorAll("[data-qpr-preset]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.qprPreset === preset);
    });
  }

  function openQuickPhotoSheet(initialMode = "") {
    const cityInp = $("wn-qp-city");
    const chipsWrap = $("wn-qp-city-chips");
    const reuSel = $("wn-qp-reunion");
    const capInp = $("wn-qp-caption");
    const statusEl = $("wn-qp-status");
    if (statusEl) { statusEl.hidden = true; statusEl.textContent = ""; }
    if (capInp) capInp.value = "";

    const p = state.profile;
    const himCity = p?.him?.city || "上海";
    const herCity = p?.her?.city || "太原";
    const myCity = state.viewer.role === "him" ? himCity : herCity;
    const otherCity = state.viewer.role === "him" ? herCity : himCity;
    const nextInfo = getActiveOrNextReunion();

    // Context-aware default city & reunion
    let defaultCity = myCity;
    if (state.activeTab === "gallery" && state.filterCity && state.filterCity !== "all") {
      defaultCity = state.filterCity;
    } else if (nextInfo.mode === "active" && nextInfo.reunion) {
      defaultCity = nextInfo.reunion.city || nextInfo.reunion.toCity || myCity;
    }
    if (cityInp) cityInp.value = defaultCity;

    // 1-tap City Quick Chips (Him City, Her City + Recent Lit Footprint Cities)
    if (chipsWrap) {
      const cityList = [];
      const pushCity = (c) => {
        const clean = String(c || "").trim();
        if (clean && !cityList.includes(clean)) cityList.push(clean);
      };
      pushCity(myCity);
      pushCity(otherCity);
      (state.cottageV2?.footprints || []).filter((f) => f.status !== "want").forEach((f) => pushCity(f.city));
      (state.reunions || []).forEach((r) => pushCity(r.city || r.toCity));
      chipsWrap.innerHTML = cityList
        .slice(0, 6)
        .map((c) => `<button type="button" class="wn-qp-chip${c === defaultCity ? " is-active" : ""}" data-qp-city="${escapeHtml(c)}">${escapeHtml(c)}</button>`)
        .join("");
      chipsWrap.querySelectorAll("[data-qp-city]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (cityInp) cityInp.value = btn.dataset.qpCity || "";
          chipsWrap.querySelectorAll("[data-qp-city]").forEach((b) => b.classList.toggle("is-active", b === btn));
        });
      });
    }

    // Reunion selector (auto-select active reunion or current gallery reunion filter)
    if (reuSel) {
      const defReu =
        (state.activeTab === "gallery" && state.filterReunion && state.filterReunion !== "all" ? state.filterReunion : "") ||
        (nextInfo.mode === "active" && nextInfo.reunion ? nextInfo.reunion.id : "");
      reuSel.innerHTML =
        `<option value="">不关联（存入影壁与城市相册）</option>` +
        (state.reunions || [])
          .map(
            (r) =>
              `<option value="${escapeHtml(r.id)}"${r.id === defReu ? " selected" : ""}>${escapeHtml(formatReunionLabel(r))}</option>`
          )
          .join("");
    }

    // Pre-populate Mode 2 (Quick Reunion Form) with dynamic city names & sensible upcoming date!
    const presetH2S = document.querySelector('[data-qpr-preset="him-to-her"]');
    const presetS2H = document.querySelector('[data-qpr-preset="her-to-him"]');
    if (presetH2S) presetH2S.textContent = `🚄 ${himCity} → ${herCity}`;
    if (presetS2H) presetS2H.textContent = `🚄 ${herCity} → ${himCity}`;
    const qprTitle = $("wn-qpr-title");
    const qprStart = $("wn-qpr-start");
    const qprEnd = $("wn-qpr-end");
    const qprStatus = $("wn-qpr-status");
    const todayStr = getBeijingToday();
    const soonDate = addBeijingDays(todayStr, 5);
    if (qprTitle) qprTitle.value = "";
    if (qprStart) qprStart.value = soonDate;
    if (qprEnd) qprEnd.value = addBeijingDays(soonDate, 2);
    if (qprStatus) qprStatus.value = "planned";
    applyQuickReunionPreset(state.viewer.role === "her" ? "her-to-him" : "him-to-her");

    const mode = initialMode || (state.activeTab === "reunions" ? "reunion" : "photo");
    setQuickHubMode(mode);
    openModal("wn-quick-photo-sheet");
  }

  async function runConcurrencyPool(items, limit, workerFn) {
    let cursor = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        await workerFn(items[idx], idx);
      }
    });
    await Promise.all(workers);
  }

  async function setCityAlbumCover(cityKey, photoId, cityLabel = "") {
    if (!cityKey || !photoId) return false;
    const res = await apiFetch("/home/prefs", {
      method: "PUT",
      body: JSON.stringify({ cityCovers: { [cityKey]: photoId } })
    });
    if (!res.ok) {
      showToast(res.data?.error || "设置城市封面失败");
      return false;
    }
    if (res.data?.cottageV2) {
      state.cottageV2 = res.data.cottageV2;
    } else {
      state.cottageV2 = state.cottageV2 || {};
      state.cottageV2.prefs = state.cottageV2.prefs || {};
      state.cottageV2.prefs.cityCovers = { ...(state.cottageV2.prefs.cityCovers || {}), [cityKey]: photoId };
    }
    saveSwrBootSnapshot({ ok: true, ...state });
    realMap?.renderData?.();
    realMap?.refreshOpenCityAlbum?.();
    showToast(`★ 已设为「${cityLabel || cityKey}」城市相册与地图封面 ✦`, 2400);
    return true;
  }

  async function ensureCityFootprintLit(cityName) {
    const clean = String(cityName || "").trim();
    if (!clean) return;
    const existing = (state.cottageV2?.footprints || []).find((f) => f.city === clean);
    if (existing && existing.status === "visited") return;
    let lat = null, lon = null, province = "";
    const p = state.profile;
    if (p?.him?.city === clean && Number.isFinite(Number(p.him.lat)) && Number.isFinite(Number(p.him.lon))) {
      lat = Number(p.him.lat); lon = Number(p.him.lon);
    } else if (p?.her?.city === clean && Number.isFinite(Number(p.her.lat)) && Number.isFinite(Number(p.her.lon))) {
      lat = Number(p.her.lat); lon = Number(p.her.lon);
    } else {
      const hit = typeof DATA.lookupCityCoords === "function" ? DATA.lookupCityCoords(clean) : null;
      if (hit) { lat = hit.lat; lon = hit.lon; province = hit.province || ""; }
    }
    if (lat === null || lon === null) return;
    const fpRes = await apiFetch("/footprints", {
      method: "PUT",
      body: JSON.stringify({
        action: "upsert",
        city: clean,
        province,
        lat,
        lon,
        status: "visited",
        date: existing?.date || getBeijingToday(),
        note: existing?.note || ""
      })
    });
    if (fpRes.ok && fpRes.data?.cottageV2) {
      state.cottageV2 = fpRes.data.cottageV2;
    }
  }

  async function runQuickPhotoBatchUpload(fileList) {
    const queue = await prepareChronologicalUploadQueue(fileList);
    if (!queue.length) return;
    const userCity = ($("wn-qp-city")?.value || "").trim();
    const userReunionId = $("wn-qp-reunion")?.value || "";
    const caption = ($("wn-qp-caption")?.value || "").trim();
    const fallbackCity = state.viewer.role === "him" ? (state.profile?.him?.city || "上海") : (state.profile?.her?.city || "太原");
    const statusEl = $("wn-qp-status");
    const batchBtn = $("wn-qp-batch-btn");
    if (batchBtn) batchBtn.disabled = true;
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = `正在识别拍摄信息并上传 0 / ${queue.length} 张…`;
    }
    let okCount = 0;
    let doneCount = 0;
    let exifMatchedCount = 0;
    const litCities = new Set();
    await runConcurrencyPool(queue, 2, async (item) => {
      try {
        const exif = window.WithNanaDelight ? await window.WithNanaDelight.parsePhotoExif(item.file) : { takenDate: "", lat: null, lon: null };
        const takenDate = exif.takenDate || item.takenDate || getBeijingToday();
        let photoCity = userCity || fallbackCity;
        if (exif.lat !== null && exif.lon !== null && typeof DATA.findNearestAtlasCity === "function") {
          const near = DATA.findNearestAtlasCity(exif.lat, exif.lon);
          if (near && near.distanceKm <= 65) {
            photoCity = near.name;
            exifMatchedCount++;
          }
        } else if (exif.takenDate || item.takenDate) {
          exifMatchedCount++;
        }
        let photoReunionId = userReunionId;
        if (!photoReunionId && takenDate) {
          const matchedReu = (state.reunions || []).find(
            (r) => r && r.startDate && r.startDate <= takenDate && (r.endDate || r.startDate) >= takenDate
          );
          if (matchedReu) photoReunionId = matchedReu.id;
        }
        const processed = await DATA.processUploadedPhoto(item.file);
        const res = await apiFetch("/photos", {
          method: "POST",
          body: JSON.stringify({
            imageData: processed.imageData,
            thumbData: processed.thumbData,
            width: processed.width,
            height: processed.height,
            dominantColor: processed.dominantColor,
            caption,
            city: photoCity,
            cityLat: exif.lat,
            cityLon: exif.lon,
            takenDate,
            reunionId: photoReunionId,
            frameStyle: "polaroid",
            filterStyle: "original",
            tags: photoCity ? [photoCity] : [],
            isStarred: false,
            isMoment: false
          })
        });
        if (res.ok && res.data?.photo) {
          const created = DATA.stripHeavyPhoto(res.data.photo);
          if (processed.thumbData) {
            created.thumbData = processed.thumbData;
            putThumbsIntoVault([{ id: created.id, data: processed.thumbData }]).catch(() => {});
          }
          state.photos.push(created);
          if (res.data.home) state.home = res.data.home;
          if (photoCity) litCities.add(photoCity);
          okCount++;
        }
      } catch (e) {
        console.warn("Quick photo batch upload error:", e);
      } finally {
        doneCount++;
        if (statusEl) statusEl.textContent = `正在并发压缩并上传 ${doneCount} / ${queue.length} 张…`;
      }
    });
    if (batchBtn) batchBtn.disabled = false;
    if (okCount > 0) {
      sortStatePhotosNewestFirst();
      saveSwrBootSnapshot({ ok: true, ...state });
      for (const cName of litCities) await ensureCityFootprintLit(cName);
      updateNavBadges();
      dirtyTabs.add("now");
      dirtyTabs.add("reunions");
      dirtyTabs.add("gallery");
      dirtyTabs.add("footprints");
      flushTab(state.activeTab);
      cottage?.syncState?.(false);
      realMap?.renderData?.();
      closeModal("wn-quick-photo-sheet");
      const cityLabel = [...litCities].slice(0, 2).join("·") || fallbackCity;
      const exifHint = exifMatchedCount > 0 ? "（已按拍摄时间从晚到早自动排序）" : "";
      showToast(`📷 已上传 ${okCount} 张至「${cityLabel}」并同步四栏 ${exifHint}✦`, 3000);
    } else if (statusEl) {
      statusEl.textContent = "上传未完成，请稍后重试";
    }
  }

  function buildWeatherCareTip(tw, himCity, herCity, herName, himName) {
    if (!tw?.him || !tw?.her) return "";
    const otherW = state.viewer.role === "him" ? tw.her : tw.him;
    const myW = state.viewer.role === "him" ? tw.him : tw.her;
    const otherName = state.viewer.role === "him" ? herName : himName;
    const otherCity = state.viewer.role === "him" ? herCity : himCity;
    const d = String(otherW.detail || "");
    if (d === "thunder") return `⛈️ ${otherCity}正下${otherW.label || "雷阵雨"}，提醒${otherName}避雷少出门`;
    if (d === "downpour" || d === "heavy-rain") return `🌧️ ${otherCity}正下${otherW.label || "大雨"}，叮嘱${otherName}带好伞防湿鞋`;
    if (d === "sleet") return `🌨️ ${otherCity}下${otherW.label || "雨夹雪"}，路滑又冷提醒${otherName}慢行`;
    if (d === "drizzle-light" || d === "drizzle-moderate") return `🌂 ${otherCity}飘着${otherW.label || "毛毛雨"}，提醒${otherName}备把轻伞`;
    if (otherW.fx === "rain") return `☂️ ${otherCity}正在下${otherW.label || "雨"}，提醒${otherName}带伞`;
    if (d === "blizzard" || d === "heavy-snow") return `❄️ ${otherCity}下${otherW.label || "大雪"}啦，叮嘱${otherName}注意保暖防滑`;
    if (otherW.fx === "snow") return `❄️ ${otherCity}飘着${otherW.label || "小雪"}，叮嘱${otherName}多穿暖些`;
    if (d === "fog-dense" || d === "rime-fog") return `🌫️ ${otherCity}有${otherW.label || "浓雾"}能见度低，提醒${otherName}出门慢行`;
    if (typeof myW.tempC === "number" && typeof otherW.tempC === "number") {
      const diff = myW.tempC - otherW.tempC;
      if (diff >= 6) return `🧥 ${otherCity}比你低 ${diff}°C，提醒${otherName}加件外套`;
      if (diff <= -6) return `🧥 你这边比${otherCity}低 ${Math.abs(diff)}°C，记得保暖`;
    }
    if (typeof otherW.tempC === "number" && otherW.tempC <= 8) return `🧣 ${otherCity}仅 ${otherW.tempC}°C，注意防寒`;
    if (otherW.fx === "clear" && myW.fx === "clear") return `☀️ 双城晴好，适合晒太阳`;
    return "";
  }

  function buildWeatherWhisper(tw, himCity, herCity, herName, himName) {
    if (!tw?.him || !tw?.her) return "同看一片天空，隔着千里也很近";
    const himW = tw.him;
    const herW = tw.her;
    const otherW = state.viewer.role === "him" ? herW : himW;
    const otherName = state.viewer.role === "him" ? herName : himName;
    const otherCity = state.viewer.role === "him" ? herCity : himCity;
    const d = String(otherW.detail || "");
    if (d === "drizzle-light" || d === "drizzle-moderate") return `${otherCity}飘着细细的${otherW.label || "毛毛雨"}，空气湿润温柔 🌂`;
    if (d === "thunder") return `${otherCity}正在下${otherW.label || "雷阵雨"}，记得提醒${otherName}躲雨注意安全 ⛈`;
    if (otherW.fx === "rain") return `${otherCity}正在下${otherW.label || "雨"}，记得提醒${otherName}带伞 ☂`;
    if (d === "blizzard" || d === "heavy-snow") return `${otherCity}正飘${otherW.label || "大雪"}，叮嘱${otherName}穿厚实些 ❄`;
    if (otherW.fx === "snow") return `${otherCity}飘着${otherW.label || "雪"}，叮嘱${otherName}多穿一点 ❄`;
    if (d === "fog-dense" || d === "rime-fog") return `${otherCity}笼在${otherW.label || "浓雾"}里，提醒${otherName}出行留心路况 🌫`;
    if (d === "fog-light" || d === "fog-moderate") return `${otherCity}此刻有${otherW.label || "淡雾"}轻笼，天光柔柔的 🌫`;
    if (typeof himW.tempC === "number" && typeof herW.tempC === "number") {
      const diff = Math.abs(himW.tempC - herW.tempC);
      if (diff >= 8) return `两城温差 ${diff}°C，早晚记得照顾好自己`;
    }
    if (himW.fx === "clear" && herW.fx === "clear") return `${himCity}与${herCity}同晴，抬头是同一片天空 ✦`;
    return `${himCity}与${herCity}隔空相望，心意零时差`;
  }

  function refreshNowCareTip() {
    const p = state.profile;
    const careEl = $("now-care-tip");
    if (!p || !careEl) return;
    const myRole = state.viewer?.role || "him";
    const himName = p.him?.name || "振国";
    const herName = p.her?.name || "娜娜";
    const pcState = window.WithNanaCottageController?.computePeriodCareState?.(state.cottageV2?.prefs?.periodCare);

    careEl.classList.remove("is-period-sos", "is-period-warn", "is-period-tea");
    careEl.dataset.careAct = "";

    const syncSanctuary = () => {
      try {
        window.WithNanaPeriodSanctuary?.sync?.(state, {
          apiFetch,
          showToast,
          switchTab,
          getState: () => state,
          onUpdated: () => {
            cottage?.syncCupsVisual?.();
            refreshNowCareTip();
          }
        });
      } catch {}
    };

    if (pcState && myRole === "him" && pcState.sosActive) {
      careEl.textContent = `❤️‍🩹 ${herName}说肚子不舒服 · 点这里看看并安抚她`;
      careEl.classList.add("is-period-sos");
      careEl.dataset.careAct = "period";
      careEl.hidden = false;
      syncSanctuary();
      return;
    }
    if (pcState && myRole === "him" && pcState.isOnPeriod) {
      careEl.textContent = pcState.periodDay === 1
        ? `❤️‍🩹 ${herName}姨妈第 1 天 · 多哄哄她`
        : `🫖 ${herName}经期第 ${pcState.periodDay} 天 · 多陪陪她`;
      careEl.classList.add(pcState.periodDay === 1 ? "is-period-sos" : "is-period-warn");
      careEl.dataset.careAct = "period";
      careEl.hidden = false;
      syncSanctuary();
      return;
    }
    if (pcState && myRole === "him" && pcState.prePeriodAlert) {
      const dLbl = pcState.daysUntilNext > 0 ? `还有 ${pcState.daysUntilNext} 天` : "就在这两天";
      careEl.textContent = `🤫 距${herName}第 9 天姨妈期${dLbl} · 这两天多顺着她～`;
      careEl.classList.add("is-period-warn");
      careEl.dataset.careAct = "period";
      careEl.hidden = false;
      syncSanctuary();
      return;
    }
    if (pcState && myRole === "her" && pcState.sosRespondedFresh && pcState.sos?.responseText) {
      careEl.textContent = `💌 ${himName}给你留了贴心回应 · 点开看看 ♡`;
      careEl.classList.add("is-period-tea");
      careEl.dataset.careAct = "period";
      careEl.hidden = false;
      syncSanctuary();
      return;
    }
    if (pcState && myRole === "her" && pcState.isOnPeriod) {
      careEl.textContent = pcState.periodDay === 1
        ? "🫖 姨妈第 1 天 · 乖乖保暖 ♡"
        : `🫖 经期第 ${pcState.periodDay} 天 · 记得保暖 ♡`;
      careEl.classList.add("is-period-tea");
      careEl.dataset.careAct = "period";
      careEl.hidden = false;
      syncSanctuary();
      return;
    }
    if (pcState && myRole === "her" && pcState.monthlyCrampAsk) {
      careEl.textContent = `🌷 距上次经期第 ${pcState.dayFromLastPeriod} 天啦 · 肚子疼了吗？点这里记录`;
      careEl.classList.add("is-period-warn");
      careEl.dataset.careAct = "period";
      careEl.hidden = false;
      syncSanctuary();
      return;
    }
    if (state.twinWeather?.him && state.twinWeather?.her) {
      const careTip = buildWeatherCareTip(state.twinWeather, p.him.city, p.her.city, herName, himName);
      careEl.textContent = careTip;
      careEl.hidden = !careTip;
    } else {
      careEl.textContent = "";
      careEl.hidden = true;
    }
    syncSanctuary();
  }

  function syncPresenceRoomBadges(pres) {
    const p = state.profile;
    const myRole = state.viewer?.role || "him";
    const partnerRole = myRole === "him" ? "her" : "him";
    const himWrap = $("now-him-room-wrap");
    const himBadge = $("now-him-room-badge");
    const herWrap = $("now-her-room-wrap");
    const herBadge = $("now-her-room-badge");

    const applySide = (wrap, badge, role) => {
      if (!wrap || !badge) return;
      // Show live room indicator specifically for partner so the Horizon Card stays focused and clutter-free
      const side = role === "him" ? pres?.him : pres?.her;
      const show = Boolean(role === partnerRole && side?.online);
      if (!show) {
        wrap.hidden = true;
        badge.dataset.space = "";
        return;
      }
      const sp = side.space || "cottage";
      const label =
        sp === "study"
          ? "此刻在书房"
          : sp === "gym"
            ? "此刻在运动间 →"
            : "此刻在小屋";
      const icon = sp === "study" ? "📖" : sp === "gym" ? "🏃" : "🏡";
      wrap.hidden = false;
      badge.dataset.space = sp;
      badge.title =
        sp === "gym"
          ? "TA 正在运动间 · 点击一起去运动间"
          : sp === "study"
            ? "TA 正在书房里 · 点击悄悄打个招呼"
            : "TA 此刻也在小屋里 · 点击打个招呼";
      badge.innerHTML = `<span class="wn-rlb-dot" aria-hidden="true"></span><span>${icon} ${label}</span>`;
      if (!badge.dataset.boundRoomClick) {
        badge.dataset.boundRoomClick = "1";
        badge.addEventListener("click", () => {
          const curSp = badge.dataset.space;
          if (curSp === "gym") {
            const gymLink = $("wn-home-gym-bar");
            if (gymLink) gymLink.click();
            else window.location.href = "../gym/";
          } else {
            cottage?.sendPresenceWave?.();
          }
        });
      }
    };

    applySide(himWrap, himBadge, "him");
    applySide(herWrap, herBadge, "her");

    // Live-highlight Gym doorway bar whenever partner is actively inside Kinetic Room
    const gymBar = $("wn-home-gym-bar");
    const gymSub = $("wn-home-gym-sub");
    if (gymBar && gymSub) {
      const partnerName = myRole === "him" ? (p?.her?.name || "娜娜") : (p?.him?.name || "振国");
      const partnerInGym = Boolean(pres?.partnerOnline && pres?.partnerSpace === "gym");
      gymBar.classList.toggle("is-partner-live", partnerInGym);
      if (partnerInGym) {
        if (!gymSub.dataset.baseText) gymSub.dataset.baseText = gymSub.textContent || "";
        gymSub.textContent = `● ${partnerName}此刻正在运动间里 · 点此进去陪TA一起练`;
      } else if (gymSub.dataset.baseText) {
        gymSub.textContent = gymSub.dataset.baseText;
        delete gymSub.dataset.baseText;
      }
    }
  }
  window.__WN_SYNC_ROOM_PRESENCE__ = syncPresenceRoomBadges;

  function renderNowView() {
    const p = state.profile;
    if (!p) return;
    const today = getBeijingToday();

    // 0. Render Dynamic Island Unread Partner Signal + Living Twin-City Cottage
    renderSignalIsland();
    if (cottage) {
      const mountEl = $("wn-cottage-mount");
      if (mountEl) {
        if (!cottage.mounted) cottage.mount(mountEl);
        else cottage.render();
      }
    }

    $("now-him-name").textContent = p.him.name;
    $("now-him-city").textContent = p.him.city;
    $("now-him-status").textContent = `${p.him.emoji || "☕"} ${p.him.status || "在上海想你"}`;

    $("now-her-name").textContent = p.her.name;
    $("now-her-city").textContent = p.her.city;
    $("now-her-status").textContent = `${p.her.emoji || "🌷"} ${p.her.status || "在太原好好生活"}`;

    const togetherInfo = window.WithNanaDelight
      ? window.WithNanaDelight.detectTogetherMode(state, today)
      : { active: false, city: "", source: "" };
    state.togetherMode = togetherInfo;
    const distEl = $("now-distance-label");
    const togBtn = $("wn-together-toggle-btn");
    const horizonCard = document.querySelector(".wn-horizon-card");
    if (horizonCard) horizonCard.classList.toggle("is-together-now", togetherInfo.active);
    if (distEl) {
      distEl.textContent = togetherInfo.active
        ? `0 km · 同在${togetherInfo.city} ✦`
        : `${p.distanceKm.toLocaleString()} km`;
      distEl.classList.toggle("is-together-now", togetherInfo.active);
    }
    if (togBtn) {
      togBtn.textContent = togetherInfo.active ? "💕 相聚中" : "💕 见面啦";
      togBtn.classList.toggle("is-active", togetherInfo.active);
    }

    if (state.twinWeather?.him && state.twinWeather?.her) {
      const hw = state.twinWeather.him;
      const rw = state.twinWeather.her;
      $("now-him-weather").textContent = `${hw.label || "晴朗"}${typeof hw.tempC === "number" ? ` · ${hw.tempC}°C` : ""}`;
      $("now-her-weather").textContent = `${rw.label || "晴朗"}${typeof rw.tempC === "number" ? ` · ${rw.tempC}°C` : ""}`;
      $("now-weather-whisper").textContent = buildWeatherWhisper(state.twinWeather, p.him.city, p.her.city, p.her.name, p.him.name);
    }
    refreshNowCareTip();

    // 1. Together Days (concise date sub-label so 3-col mobile KPI never truncates!)
    const togetherDays = p.startDate ? daysBetween(p.startDate, today) : null;
    if (togetherDays !== null && togetherDays >= 0) {
      $("now-together-days").textContent = `${togetherDays + 1} 天`;
      $("now-together-sub").textContent = `${p.startDate.replace(/-/g, ".")} · 日历 ▸`;
    } else {
      $("now-together-days").textContent = "设纪念日";
      $("now-together-sub").textContent = "点击查看日历";
    }

    // 2. Countdown & Arc Plane Progress
    const nextInfo = getActiveOrNextReunion();
    const planeEl = $("wn-arc-plane");
    let arcT = 0.5;
    if (nextInfo.mode === "active" && nextInfo.reunion) {
      const dayIdx = Math.max(1, (daysBetween(nextInfo.reunion.startDate, today) || 0) + 1);
      $("now-countdown-kicker").textContent = "正在相聚";
      $("now-countdown-val").textContent = `第 ${dayIdx} 天 ✦`;
      $("now-countdown-sub").textContent = `${nextInfo.reunion.city} · ${nextInfo.reunion.title}`;
      arcT = nextInfo.reunion.traveler === "her" ? 0.08 : 0.92;
    } else if (nextInfo.mode === "planned" && nextInfo.reunion) {
      const left = Math.max(0, daysBetween(today, nextInfo.reunion.startDate) || 0);
      $("now-countdown-kicker").textContent = "下次奔赴";
      $("now-countdown-val").textContent = left === 0 ? "就是今天 ✦" : `${left} 天`;
      $("now-countdown-sub").textContent = `${nextInfo.reunion.startDate} · ${nextInfo.reunion.toCity || nextInfo.reunion.city || nextInfo.reunion.title || "即将相见"}`;
      const progress = Math.max(0.12, Math.min(0.88, 1 - Math.min(45, left) / 45));
      arcT = nextInfo.reunion.traveler === "her" ? 1 - progress : progress;
    } else {
      $("now-countdown-kicker").textContent = "下次重逢";
      $("now-countdown-val").textContent = "预约见面";
      $("now-countdown-sub").textContent = "添张车票";
      arcT = 0.5;
    }
    if (planeEl) {
      // Quadratic Bezier point M(18,58) Q(130,4) (242,58)
      const u = 1 - arcT;
      const px = u * u * 18 + 2 * u * arcT * 130 + arcT * arcT * 242;
      const py = u * u * 58 + 2 * u * arcT * 4 + arcT * arcT * 58;
      planeEl.setAttribute("transform", `translate(${px.toFixed(1)}, ${py.toFixed(1)})`);
    }

    // 3. Reunion Aggregate Stats
    const completed = state.reunions.filter((r) => r.status !== "planned");
    const totalKm = completed.reduce((acc, r) => acc + (Number(r.distanceKm) || 0), 0);
    const totalDaysTogether = completed.reduce((acc, r) => {
      const d = daysBetween(r.startDate, r.endDate || r.startDate);
      return acc + Math.max(1, (d || 0) + 1);
    }, 0);
    $("now-reunion-stats").textContent = `${completed.length} 次 · ${totalKm.toLocaleString()}km`;
    $("now-reunion-sub").textContent = completed.length
      ? `共度 ${totalDaysTogether} 天 · ${state.photos.length} 帧`
      : "累计里程";

    // 4. Heartbeat & Partner Name
    const otherHb = state.viewer.role === "him" ? p.her.heartbeatAt : p.him.heartbeatAt;
    const otherName = state.viewer.role === "him" ? p.her.name : p.him.name;
    const hbEl = $("wn-heartbeat-note");
    if (hbEl) hbEl.textContent = otherHb ? `${otherName} ${relativeTimeZh(otherHb)} 想了你 ✦` : "";

    // Mark clickable self city (1-tap GPS sync with subtle pin) & self status (1-tap edit)
    const myCityEl = state.viewer.role === "him" ? $("now-him-city") : $("now-her-city");
    const otherCityEl = state.viewer.role === "him" ? $("now-her-city") : $("now-him-city");
    const myStatusEl = state.viewer.role === "him" ? $("now-him-status") : $("now-her-status");
    const otherStatusEl = state.viewer.role === "him" ? $("now-her-status") : $("now-him-status");
    if (myCityEl) {
      myCityEl.textContent = `${state.viewer.role === "him" ? p.him.city : p.her.city} 📍`;
      myCityEl.classList.add("is-tap-target");
      myCityEl.title = "点击重新定位我的实时城市与天气";
    }
    if (otherCityEl) { otherCityEl.classList.remove("is-tap-target"); otherCityEl.title = ""; }
    if (myStatusEl) { myStatusEl.classList.add("is-tap-target"); myStatusEl.title = "点击更新我的此刻状态"; }
    if (otherStatusEl) { otherStatusEl.classList.remove("is-tap-target"); otherStatusEl.title = ""; }

    const SEEN_GYM_WK_KEY = "withnana-seen-gym-wk-v1";
    let seenGymWkId = "";
    try { seenGymWkId = localStorage.getItem(SEEN_GYM_WK_KEY) || ""; } catch {}
    const otherRoleKey = state.viewer.role === "him" ? "her" : "him";
    const latestWk = state.gymSummary?.[otherRoleKey]?.latestWorkout;
    const isUnseenPartnerToday = Boolean(
      latestWk &&
      latestWk.workoutDate === today &&
      latestWk.id &&
      latestWk.id !== seenGymWkId &&
      state.cheeredGymWorkoutId !== latestWk.id
    );

    // Update live-linked Kinetic Room (Gym) Home Doorway Strip & Header Badge
    const gymSubEl = $("wn-home-gym-sub");
    const gymBadgeEl = $("wn-home-gym-badge");
    const gs = state.gymSummary || null;
    if (gymSubEl) {
      const himCnt = Number(gs?.him?.weekWorkouts ?? gs?.him?.weekCount ?? gs?.him?.weeklyCount ?? 0);
      const herCnt = Number(gs?.her?.weekWorkouts ?? gs?.her?.weekCount ?? gs?.her?.weeklyCount ?? 0);
      const latestPartner = latestWk;
      const latestMine = gs?.[state.viewer.role]?.latestWorkout;
      if (latestPartner && latestPartner.workoutDate === today) {
        gymSubEl.textContent = isUnseenPartnerToday
          ? `${otherName}今天刚练了 ${latestPartner.durationMin || 30} 分钟${latestPartner.label || "训练"} · 去互动`
          : `${otherName}今天已练 ${latestPartner.durationMin || 30} 分钟${latestPartner.label || "训练"}${himCnt + herCnt > 0 ? ` · 本周共 ${himCnt + herCnt} 次` : ""}`;
      } else if (latestMine && latestMine.workoutDate === today) {
        gymSubEl.textContent = `今日已打卡 ${latestMine.durationMin || 30} 分钟 · 本周共 ${himCnt + herCnt} 次`;
      } else if (himCnt + herCnt > 0) {
        gymSubEl.textContent = `本周 ${p.him.name} ${himCnt} 次 · ${p.her.name} ${herCnt} 次 · 推门去打卡`;
      } else {
        gymSubEl.textContent = "双人运动打卡 · 体态蜕变与陪练联动";
      }
    }
    if (gymBadgeEl) {
      const unreadGym =
        Number(gs?.unreadChatCount || 0) +
        Number(gs?.pendingInviteCount || 0) +
        (isUnseenPartnerToday ? 1 : 0);
      gymBadgeEl.hidden = unreadGym <= 0;
      if (unreadGym > 0) gymBadgeEl.textContent = unreadGym > 99 ? "99+" : String(unreadGym);
    }

    // Update Owner-Only Live-Linked Study Corridor Card (strictly hidden for partner)
    const studySubEl = $("wn-home-study-sub");
    const studyCtaEl = $("wn-home-study-cta");
    if (state.viewer.isOwner && studySubEl) {
      const ss = state.studySummary;
      if (ss) {
        const habitTxt = ss.habitsTotal > 0 ? ` · 习惯 ${ss.habitsDone}/${ss.habitsTotal}` : "";
        if (ss.todayWritten) {
          studySubEl.textContent = `今日格志已写${ss.streakDays > 0 ? ` · 连记 ${ss.streakDays} 天` : ""}${habitTxt}`;
        } else if (ss.streakDays > 0) {
          studySubEl.textContent = `连记 ${ss.streakDays} 天${habitTxt} · 去写今日格志`;
        } else {
          studySubEl.textContent = `共藏 ${ss.totalEntries || 0} 篇格志${habitTxt} · 推门入书房`;
        }
        if (studyCtaEl) studyCtaEl.textContent = ss.todayWritten ? "入书房 →" : "去书写 →";
      } else {
        studySubEl.textContent = "格志反思 · 书架与灵感漫游";
        if (studyCtaEl) studyCtaEl.textContent = "进入 →";
      }
    }

    // Auto-archive 2026->2027 New Year Monograph card off the home page from 2027-01-03 (UTC+8) onward
    // (Preserved permanently inside Settings / Mobile "更多功能" -> 2026 岁末典藏 and /withnana/2026/)
    const yearBarEl = $("wn-home-year-bar");
    if (yearBarEl) {
      yearBarEl.hidden = today >= "2027-01-03";
    }

    // Sync live partner room badges on Twin-City Horizon Card & Gym Doorway Bar
    syncPresenceRoomBadges(state.presence || null);

    // 5. Top 3 Upcoming Important Dates & Contextual Ribbons
    const ribbons = [];
    const hmsWrap = $("wn-home-milestones");
    const hmsList = $("wn-hms-list");
    const hmsAllBtn = $("wn-hms-open-cal");
    if (hmsAllBtn && !hmsAllBtn.dataset.bound) {
      hmsAllBtn.dataset.bound = "1";
      hmsAllBtn.addEventListener("click", () => openAnniversaryCalendar());
    }
    if (window.WithNanaDelight) {
      const allMs = window.WithNanaDelight.buildAllMilestones?.(p, today) || [];
      const top3 = allMs.slice(0, 3);
      if (hmsWrap && hmsList) {
        if (top3.length) {
          hmsWrap.hidden = false;
          hmsList.innerHTML = top3.map((m, idx) => {
            const dateMeta = m.lunarLabel ? `${m.targetDate} · ${m.lunarLabel}` : (m.targetDate || m.subtitle || "");
            const badge = m.isToday ? "就是今天 ✦" : `还有 ${m.daysLeft} 天`;
            return `
              <button type="button" class="wn-hms-item${m.isToday ? " is-today" : ""}${idx === 0 ? " is-next" : ""}" data-hms-open="1">
                <span class="wn-hms-ico" aria-hidden="true">${escapeHtml(m.icon || "✦")}</span>
                <span class="wn-hms-copy">
                  <strong>${escapeHtml(m.title)}</strong>
                  <small>${escapeHtml(dateMeta)}</small>
                </span>
                <span class="wn-hms-days">${escapeHtml(badge)}</span>
              </button>
            `;
          }).join("");
          hmsList.querySelectorAll("[data-hms-open]").forEach((btn) => {
            btn.addEventListener("click", () => openAnniversaryCalendar());
          });
        } else {
          hmsWrap.hidden = true;
          hmsList.innerHTML = "";
        }
      }
      // Keep celebratory petal burst only when a milestone is literally TODAY
      for (const m of top3) {
        if (m.isToday) {
          ribbons.push({ label: `${m.icon} 今天是「${m.title}」✦ 点此撒花庆祝`, action: () => { window.WithNanaDelight.triggerCelebrationPetals(); openAnniversaryCalendar(); } });
          window.WithNanaDelight.triggerCelebrationPetals(`${today}:${m.targetDate || m.id}`);
        }
      }
    }
    if (window.__wnGymRibbonExpireTimer) {
      window.clearTimeout(window.__wnGymRibbonExpireTimer);
      window.__wnGymRibbonExpireTimer = 0;
    }
    const CHEERED_GYM_WK_KEY = "withnana-cheered-gym-wk-v1";
    let cheeredWkId = state.cheeredGymWorkoutId || "";
    if (!cheeredWkId) {
      try { cheeredWkId = localStorage.getItem(CHEERED_GYM_WK_KEY) || ""; } catch {}
    }
    if (latestWk && latestWk.id && cheeredWkId !== latestWk.id && latestWk.createdAt) {
      const wkCreatedMs = Date.parse(latestWk.createdAt);
      const wkAgeMs = Number.isFinite(wkCreatedMs) ? Date.now() - wkCreatedMs : Infinity;
      const GYM_RIBBON_WINDOW_MS = 30 * 60 * 1000; // Strictly show only within 30 minutes of check-in
      if (Number.isFinite(wkAgeMs) && wkAgeMs >= -60000 && wkAgeMs <= GYM_RIBBON_WINDOW_MS) {
        const remainMs = Math.max(1000, GYM_RIBBON_WINDOW_MS - Math.max(0, wkAgeMs) + 500);
        window.__wnGymRibbonExpireTimer = window.setTimeout(() => {
          window.__wnGymRibbonExpireTimer = 0;
          renderNowView();
        }, remainMs);
        ribbons.push({
          label: `⚡ ${otherName}刚完成了 ${latestWk.durationMin} 分钟${latestWk.label || "运动"} · 点此递冰水鼓励 🧊`,
          action: async () => {
            state.cheeredGymWorkoutId = latestWk.id;
            try { localStorage.setItem(CHEERED_GYM_WK_KEY, latestWk.id); } catch {}
            spawnEmojiShower("🧊", 14);
            const r = await apiFetch("/gym/cheers", {
              method: "POST",
              body: JSON.stringify({
                targetRole: otherRoleKey,
                workoutId: latestWk.id,
                emoji: "🧊",
                message: "运动辛苦啦！从暖居给你递一瓶冰水 ✦"
              })
            });
            if (r.ok) {
              showToast(`🧊 已给${otherName}送出运动鼓励并同步至运动间 ✦`, 2400);
              renderNowView();
            }
          }
        });
      }
    }
    const mmdd = today.slice(5);
    const onThisDay = state.photos.filter((ph) => !ph.isSealed && ph.takenDate && ph.takenDate.slice(5) === mmdd && ph.takenDate.slice(0, 4) !== today.slice(0, 4));
    if (onThisDay.length) {
      ribbons.push({ label: `✦ 那年今日 · 往年今天留有 ${onThisDay.length} 帧回忆，点击重温`, action: () => openLightboxById(onThisDay[0].id) });
    }
    const unreadPhotos = state.photos.filter(hasUnreadPartnerNote);
    if (unreadPhotos.length) {
      ribbons.push({
        label: `💌 ${otherName}在 ${unreadPhotos.length} 张照片背面留了新纸条`,
        action: () => {
          state.filterUnread = true;
          switchTab("gallery");
        }
      });
    }
    const unreadLetter = state.letters.find((l) => !l.isOpened && !l.isLocked && l.author !== state.viewer.role);
    if (unreadLetter) {
      ribbons.push({ label: `✉ 收到一封未拆封的火漆信「${unreadLetter.title}」`, action: () => openLetterReader(unreadLetter.id) });
    }
    const ribBox = $("wn-now-ribbons");
    if (ribbons.length) {
      ribBox.hidden = false;
      ribBox.innerHTML = ribbons.map((r, i) => `<button type="button" class="wn-ribbon-chip" data-rib-idx="${i}">${escapeHtml(r.label)}</button>`).join("");
      ribBox.querySelectorAll("[data-rib-idx]").forEach((btn) => {
        btn.addEventListener("click", () => ribbons[Number(btn.dataset.ribIdx)]?.action?.());
      });
    } else {
      ribBox.hidden = true;
      ribBox.innerHTML = "";
    }

    // 6. Featured Curated Memory & Topbar Gym Unread Badge
    renderGymDoorwayCard();
    renderFeaturedMemory();
  }

  function renderFeaturedMemory() {
    const box = $("wn-featured-memory");
    const pool = state.photos.filter((ph) => !ph.isSealed);
    if (!pool.length) {
      box.innerHTML = `
        <div class="wn-empty">
          <strong>拾光馆的第一帧，留给你们</strong>
          <p>上传一张最喜欢的合影，自动提取色调并可 3D 翻面写下两个人的背面悄悄话。</p>
          <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-first-photo-btn">+ 冲印第一张照片</button>
        </div>
      `;
      $("wn-first-photo-btn")?.addEventListener("click", () => openUploadModal());
      return;
    }
    let chosen = pool.find((ph) => ph.id === state.featuredPhotoId);
    if (!chosen) {
      const starred = pool.filter((ph) => ph.isStarred);
      const src = starred.length ? starred : pool;
      chosen = src[0];
      state.featuredPhotoId = chosen.id;
    }
    const reu = chosen.reunionId ? state.reunions.find((r) => r.id === chosen.reunionId) : null;
    const notesPreview = [];
    if (chosen.backNoteHim) notesPreview.push(`${state.profile.him.name}：“${chosen.backNoteHim.slice(0, 26)}${chosen.backNoteHim.length > 26 ? "…" : ""}”`);
    if (chosen.backNoteHer) notesPreview.push(`${state.profile.her.name}：“${chosen.backNoteHer.slice(0, 26)}${chosen.backNoteHer.length > 26 ? "…" : ""}”`);

    box.innerHTML = `
      <div class="wn-featured-card" data-open-featured="${escapeHtml(chosen.id)}">
        <div class="wn-featured-img-box">
          <img class="${getLutClass(chosen.filterStyle)}" src="${chosen.thumbData}" alt="${escapeHtml(chosen.caption || "珍藏合影")}">
        </div>
        <div class="wn-featured-foot">
          <span class="wn-featured-meta">${escapeHtml(chosen.takenDate || "")}${chosen.city ? ` · ${escapeHtml(chosen.city)}` : ""}${reu ? ` · ${escapeHtml(formatReunionLabel(reu))}` : ""}</span>
          <p class="wn-featured-cap">${escapeHtml(chosen.caption || chosen.title || "点击放大，或 3D 翻面写下两个人的背面手记")}</p>
          ${notesPreview.length ? `<div class="wn-featured-notes-preview">${notesPreview.map((n) => `<span>${escapeHtml(n)}</span>`).join("")}</div>` : ""}
        </div>
      </div>
    `;
    box.querySelector("[data-open-featured]")?.addEventListener("click", () => openLightboxById(chosen.id));
  }

  function getTransportIconSvg(mode) {
    if (mode === "flight") {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>';
    }
    if (mode === "car") {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17h14v-5l-2-5H7l-2 5v5z"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/><path d="M5 12h14"/></svg>';
    }
    // Default: high-speed rail / train
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="14" rx="3"/><path d="M4 11h16"/><path d="M12 3v8"/><circle cx="8" cy="14" r="1"/><circle cx="16" cy="14" r="1"/><path d="M8 17l-2 4"/><path d="M16 17l2 4"/></svg>';
  }

  function formatOpenWhenLabel(raw) {
    const t = String(raw || "").trim();
    if (!t) return "日常小情书";
    return /^当你/.test(t) ? t : `当你 ${t}`;
  }

  function formatReunionLabel(r, fallback = "相聚") {
    if (!r) return fallback;
    const base = String(r.title || r.city || r.toCity || fallback).trim() || fallback;
    const ym = String(r.startDate || "").replace(/[^0-9]/g, "").slice(0, 6);
    if (ym.length === 6 && !base.includes(ym)) return `${base}${ym}`;
    return base;
  }

  /* ==================== TAB 2: REUNIONS (BOARDING PASS DOSSIERS) ==================== */
  function buildTicketCardHtml(r, compact = false) {
    const photos = state.photos.filter((ph) => ph.reunionId === r.id && !ph.isSealed);
    const cover = photos.find((ph) => ph.id === r.coverPhotoId) || photos[0] || null;
    const statusMap = { planned: "待检票 · 期待重逢", active: "✦ 正在相聚中", completed: "已检票 · 永久珍藏" };
    const transMap = { train: "高铁", flight: "航班", car: "自驾" };
    const travelerMap = {
      him: `${state.profile?.him?.name || "他"}奔赴${state.profile?.her?.name || "她"}`,
      her: `${state.profile?.her?.name || "她"}奔赴${state.profile?.him?.name || "他"}`,
      both: "双向奔赴"
    };
    const days = Math.max(1, (daysBetween(r.startDate, r.endDate || r.startDate) || 0) + 1);

    return `
      <article class="wn-ticket-card is-${escapeHtml(r.status)}${compact ? " is-compact" : ""}" data-open-dossier="${escapeHtml(r.id)}">
        <div class="wn-ticket-postmark" aria-hidden="true">Z &amp; N<span>${escapeHtml((r.startDate || "").replace(/-/g, "."))}</span></div>
        <div class="wn-ticket-main">
          <div class="wn-ticket-top">
            <span class="wn-ticket-ep">REUNION · ${escapeHtml(transMap[r.transport] || "高铁")}${r.ticketNo ? ` ${escapeHtml(r.ticketNo)}` : ""}</span>
            <span class="wn-ticket-badge is-${escapeHtml(r.status)}">${statusMap[r.status] || "已珍藏"}</span>
          </div>
          <div class="wn-ticket-route">
            <span>${escapeHtml(r.fromCity || "上海")}</span>
            <span class="wn-ticket-arrow">—— ${getTransportIconSvg(r.transport || "train")} ——</span>
            <span>${escapeHtml(r.toCity || r.city || "太原")}</span>
          </div>
          <h3 class="wn-ticket-title">${escapeHtml(r.title)}</h3>
          <div class="wn-ticket-meta">
            <span>${escapeHtml(r.startDate)}${r.endDate && r.endDate !== r.startDate ? ` ~ ${escapeHtml(r.endDate)}` : ""} (${days}天)</span>
            <span>${escapeHtml(travelerMap[r.traveler] || "")}</span>
            <span>${Number(r.distanceKm || 0).toLocaleString()} km</span>
            <span>${photos.length} 帧合影</span>
          </div>
        </div>
        ${
          compact
            ? ""
            : `
        <div class="wn-ticket-stub">
          <div class="wn-ticket-cover">
            ${cover ? `<img data-thumb-pid="${escapeHtml(cover.id)}" class="${getLutClass(cover.filterStyle)}" src="${getPhotoThumbSrc(cover)}" alt="${escapeHtml(r.title)}" loading="lazy">` : "<span>待收入合影</span>"}
          </div>
          <div class="wn-ticket-stub-foot">
            <span>${escapeHtml(r.city || r.toCity || "")}</span>
            <span>翻开卷宗 →</span>
          </div>
        </div>`
        }
      </article>
    `;
  }

  function renderReunionsView() {
    const completed = state.reunions.filter((r) => r.status !== "planned");
    const plannedCount = state.reunions.filter((r) => r.status === "planned").length;
    const totalKm = completed.reduce((a, r) => a + (Number(r.distanceKm) || 0), 0);
    const totalDays = completed.reduce((a, r) => a + Math.max(1, (daysBetween(r.startDate, r.endDate || r.startDate) || 0) + 1), 0);
    const cities = new Set(completed.map((r) => r.city || r.toCity).filter(Boolean));

    $("wn-reunion-kpis").innerHTML = `
      <div class="wn-kpi-box"><span>已跨越相聚</span><strong>${completed.length} 次</strong></div>
      <div class="wn-kpi-box"><span>累计奔赴里程</span><strong>${totalKm.toLocaleString()} km</strong></div>
      <div class="wn-kpi-box"><span>共度相聚天数</span><strong>${totalDays} 天</strong></div>
      <div class="wn-kpi-box"><span>点亮相聚城市 / 预约</span><strong>${cities.size} 城 · ${plannedCount} 待赴</strong></div>
    `;

    const list = $("wn-reunions-list");
    if (!state.reunions.length) {
      list.innerHTML = `
        <div class="wn-empty">
          <strong>还没有记录第一次相聚</strong>
          <p>点击右上角「记录 / 预约一次相聚」，写下上海 ⇄ 太原的车次、日期与小清单，每次相聚都会自动长成一本精装回忆卷宗。</p>
          <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-empty-reu-btn">+ 创建第一张相聚车票</button>
        </div>
      `;
      $("wn-empty-reu-btn")?.addEventListener("click", () => openReunionModal(null));
      return;
    }

    // Put planned/active first, then completed newest-first
    const sorted = [...state.reunions].sort((a, b) => {
      const rank = { active: 0, planned: 1, completed: 2 };
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return b.startDate.localeCompare(a.startDate);
    });
    list.innerHTML = sorted.map((r) => buildTicketCardHtml(r, false)).join("");
    list.querySelectorAll("[data-open-dossier]").forEach((card) => {
      card.addEventListener("click", () => openReunionDossier(card.dataset.openDossier));
    });
  }

  function openReunionDossier(rid) {
    const r = state.reunions.find((x) => x.id === rid);
    if (!r) return;
    state.activeDossierReunionId = rid;
    $("wn-dos-kicker").textContent = `REUNION · ${r.fromCity} ⇄ ${r.toCity}${r.ticketNo ? ` · ${r.ticketNo}` : ""} · ${Number(r.distanceKm || 0).toLocaleString()} km`;
    $("wn-dos-title").textContent = r.title;

    const photos = state.photos.filter((ph) => ph.reunionId === r.id);
    const body = $("wn-dos-body");
    const highlights = Array.isArray(r.highlights) ? r.highlights : [];
    const himName = state.profile?.him?.name || "振国";
    const herName = state.profile?.her?.name || "娜娜";

    body.innerHTML = `
      <div class="wn-form-stack">
        ${
          r.status === "planned"
            ? `<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.75rem;padding:0.8rem 1rem;border-radius:14px;background:var(--rose-soft);border:1px solid rgba(184,93,75,0.28);">
                <span style="font-family:var(--font-serif);font-size:0.86rem;color:var(--rose);">✦ 这是一张待检票的相聚预告票（${escapeHtml(r.startDate)}）</span>
                <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-dos-checkin-btn">检票启程 / 标记已相聚</button>
              </div>`
            : r.status === "active"
              ? `<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.75rem;padding:0.8rem 1rem;border-radius:14px;background:var(--gold-soft);border:1px solid rgba(182,130,67,0.34);">
                  <span style="font-family:var(--font-serif);font-size:0.86rem;color:var(--gold-deep);">✦ 你们正在享受这场相聚（${escapeHtml(r.city || r.toCity)}）</span>
                  <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-dos-complete-btn">标记此次相聚已圆满结束 ✦</button>
                </div>`
              : ""
        }

        <div>
          <span class="wn-kicker">TRIP CHECKLIST · 这次一起想做的小事（${highlights.filter((h) => h.done).length}/${highlights.length}）</span>
          <div style="display:grid;gap:0.45rem;margin-top:0.5rem;">
            ${
              highlights.length
                ? highlights
                    .map(
                      (h, idx) => `
                  <label class="wn-wish-row${h.done ? " is-done" : ""}" style="cursor:pointer;">
                    <input type="checkbox" data-dos-hl="${idx}" ${h.done ? "checked" : ""}>
                    <span style="font-family:var(--font-serif);font-size:0.88rem;${h.done ? "text-decoration:line-through;opacity:0.72;" : ""}">${escapeHtml(h.text)}</span>
                  </label>
                `
                    )
                    .join("")
                : `<p style="margin:0;font-size:0.82rem;color:var(--muted);">还没有行程小清单，下面随手添一条吧 ✦</p>`
            }
          </div>
          <form id="wn-dos-add-hl-form" class="wn-prompt-form" style="margin-top:0.55rem;">
            <input id="wn-dos-new-hl" type="text" maxlength="80" placeholder="顺手加一条本次想一起做的小事…">
            <button type="submit" class="wn-ghost-btn wn-btn-sm">+ 添加</button>
          </form>
        </div>

        <div class="wn-dual-notes-grid">
          <div class="wn-dual-note-box is-him">
            <div class="wn-dual-note-head"><span class="wn-person-dot is-him"></span><strong>${escapeHtml(himName)}的相聚后记</strong></div>
            <p style="margin:0;font-family:var(--font-serif);font-size:0.88rem;line-height:1.75;white-space:pre-wrap;">${escapeHtml(r.noteHim || "点击右上角「编辑票根」写下这次重逢最难忘的瞬间……")}</p>
          </div>
          <div class="wn-dual-note-box is-her">
            <div class="wn-dual-note-head"><span class="wn-person-dot is-her"></span><strong>${escapeHtml(herName)}的相聚后记</strong></div>
            <p style="margin:0;font-family:var(--font-serif);font-size:0.88rem;line-height:1.75;white-space:pre-wrap;">${escapeHtml(r.noteHer || "等待写下另一半的视角与悄悄话……")}</p>
          </div>
        </div>

        <div>
          <span class="wn-kicker">REUNION GALLERY · 本次相聚合影（${photos.length} 帧）</span>
          ${
            photos.length
              ? `<div class="wn-gallery-grid is-editorial" style="margin-top:0.65rem;">
                  ${photos
                    .map(
                      (ph) => `
                    <div class="wn-photo-card" data-dos-photo="${escapeHtml(ph.id)}">
                      <div class="wn-photo-media" style="background:${escapeHtml(ph.dominantColor || "#E8DFD1")};">
                        ${ph.isSealed ? `<div class="wn-photo-sealed-box"><div><div class="wn-wax-dot">封</div><small>封存至 ${escapeHtml(ph.sealUnlockDate)}</small></div></div>` : `<img data-thumb-pid="${escapeHtml(ph.id)}" class="${getLutClass(ph.filterStyle)}" src="${getPhotoThumbSrc(ph)}" alt="${escapeHtml(ph.caption || "")}" loading="eager" decoding="${getPhotoThumbSrc(ph).startsWith("data:") ? "sync" : "async"}">`}
                      </div>
                      <div class="wn-photo-info">
                        <div class="wn-photo-top-row"><span>${escapeHtml(ph.takenDate)}</span><span>${escapeHtml(ph.city || "")}</span></div>
                        <p class="wn-photo-cap">${escapeHtml(ph.caption || ph.title || "珍藏合影")}</p>
                      </div>
                    </div>`
                    )
                    .join("")}
                </div>`
              : `<div class="wn-empty" style="margin-top:0.65rem;padding:1.6rem;"><p>这次相聚还没有合影，点击右上角「+ 往本次相聚传合影」立刻归档！</p></div>`
          }
        </div>
      </div>
    `;

    $("wn-dos-checkin-btn")?.addEventListener("click", async () => {
      const nextSt = r.startDate <= getBeijingToday() && (r.endDate || r.startDate) >= getBeijingToday() ? "active" : "completed";
      const res = await apiFetch(`/reunions/${encodeURIComponent(r.id)}`, {
        method: "PUT",
        body: JSON.stringify({ status: nextSt })
      });
      if (res.ok && res.data?.reunion) {
        const idx = state.reunions.findIndex((x) => x.id === r.id);
        if (idx !== -1) state.reunions[idx] = res.data.reunion;
        renderAll();
        openReunionDossier(r.id);
        showToast(nextSt === "active" ? "✦ 已检票启程，祝你们相聚愉快！" : "✦ 本次相聚已珍藏并计入总里程！", 2600);
      }
    });

    $("wn-dos-complete-btn")?.addEventListener("click", async () => {
      const res = await apiFetch(`/reunions/${encodeURIComponent(r.id)}`, {
        method: "PUT",
        body: JSON.stringify({ status: "completed" })
      });
      if (res.ok && res.data?.reunion) {
        const idx = state.reunions.findIndex((x) => x.id === r.id);
        if (idx !== -1) state.reunions[idx] = res.data.reunion;
        if (res.data.home) state.home = res.data.home;
        if (res.data.souvenirs) state.souvenirs = res.data.souvenirs;
        invalidateTabs("now", "reunions", "footprints");
        openReunionDossier(r.id);
        showToast("✦ 这场重逢已装帧入卷，并点亮壁炉纪念摆件！", 2600);
      }
    });

    body.querySelectorAll("[data-dos-hl]").forEach((chk) => {
      chk.addEventListener("change", async () => {
        if (state.dosChecklistBusy) {
          chk.checked = !chk.checked;
          return;
        }
        state.dosChecklistBusy = true;
        const latestReu = state.reunions.find((x) => x.id === r.id) || r;
        const curList = Array.isArray(latestReu.highlights) ? latestReu.highlights : [];
        const i = Number(chk.dataset.dosHl);
        const nextList = curList.map((item, idx) => (idx === i ? { ...item, done: chk.checked } : item));
        const res = await apiFetch(`/reunions/${encodeURIComponent(r.id)}`, {
          method: "PUT",
          body: JSON.stringify({ highlights: nextList })
        });
        state.dosChecklistBusy = false;
        if (res.ok && res.data?.reunion) {
          const idx = state.reunions.findIndex((x) => x.id === r.id);
          if (idx !== -1) state.reunions[idx] = res.data.reunion;
          openReunionDossier(r.id);
        }
      });
    });

    $("wn-dos-add-hl-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (state.dosChecklistBusy) return;
      const inp = $("wn-dos-new-hl");
      const text = inp?.value?.trim();
      if (!text) return;
      state.dosChecklistBusy = true;
      const latestReu = state.reunions.find((x) => x.id === r.id) || r;
      const curList = Array.isArray(latestReu.highlights) ? latestReu.highlights : [];
      const nextList = [...curList, { text, done: false }];
      const res = await apiFetch(`/reunions/${encodeURIComponent(r.id)}`, {
        method: "PUT",
        body: JSON.stringify({ highlights: nextList })
      });
      state.dosChecklistBusy = false;
      if (res.ok && res.data?.reunion) {
        const idx = state.reunions.findIndex((x) => x.id === r.id);
        if (idx !== -1) state.reunions[idx] = res.data.reunion;
        openReunionDossier(r.id);
        showToast("✦ 已加入本次行程小清单");
      }
    });

    body.querySelectorAll("[data-dos-photo]").forEach((card) => {
      card.addEventListener("click", () => openLightboxById(card.dataset.dosPhoto));
    });

    openModal("wn-dossier-modal");
  }

  function openReunionModal(reunion, prefill = {}) {
    const p = state.profile;
    $("wn-reunion-modal-title").textContent = reunion ? `编辑相聚 · ${formatReunionLabel(reunion)}` : "记录 / 预约一次相聚";
    $("wn-reu-id").value = reunion?.id || "";
    const preCity = !reunion && prefill?.city ? String(prefill.city).trim() : "";
    const preTitle = !reunion && prefill?.title ? String(prefill.title).trim() : "";
    const preStart = prefill?.startDate || prefill?.date || "";
    const preEnd = prefill?.endDate || "";
    $("wn-reu-title").value = reunion?.title || preTitle || (preCity ? `一起去${preCity}看山海` : "");
    const maxEp = state.reunions.reduce((m, r) => Math.max(m, r.episodeNum || 0), 0);
    $("wn-reu-ep").value = String(reunion?.episodeNum || maxEp + 1);
    $("wn-reu-start").value = reunion?.startDate || preStart || getBeijingToday();
    $("wn-reu-end").value = reunion?.endDate || preEnd || reunion?.startDate || preStart || getBeijingToday();
    const fromCity = reunion?.fromCity || p?.him?.city || "上海";
    const toCity = reunion?.toCity || preCity || p?.her?.city || "太原";
    $("wn-reu-from").value = fromCity;
    $("wn-reu-to").value = toCity;
    let km = reunion?.distanceKm;
    if (km === undefined || km === null) {
      const g1 = DATA.lookupCityCoords(fromCity);
      const g2 = DATA.lookupCityCoords(toCity);
      km = g1 && g2 ? DATA.haversineKm(g1.lat, g1.lon, g2.lat, g2.lon) : p?.distanceKm ?? 1089;
    }
    $("wn-reu-km").value = String(km);
    const isThirdCity = preCity && DATA.normalizeCityName(preCity) !== DATA.normalizeCityName(p?.him?.city) && DATA.normalizeCityName(preCity) !== DATA.normalizeCityName(p?.her?.city);
    $("wn-reu-traveler").value = reunion?.traveler || (isThirdCity ? "both" : "him");
    $("wn-reu-transport").value = reunion?.transport || "train";
    $("wn-reu-ticket").value = reunion?.ticketNo || "";
    $("wn-reu-status").value = reunion?.status || prefill?.status || "planned";
    $("wn-reu-highlights").value = (reunion?.highlights || []).map((h) => h.text).join("\n");
    $("wn-reu-notehim-lbl").textContent = `${p?.him?.name || "振国"}的相聚后记`;
    $("wn-reu-noteher-lbl").textContent = `${p?.her?.name || "娜娜"}的相聚后记`;
    $("wn-reu-notehim").value = reunion?.noteHim || "";
    $("wn-reu-noteher").value = reunion?.noteHer || "";
    $("wn-reu-delete-btn").hidden = !reunion;
    openModal("wn-reunion-modal");
  }

  /* ==================== TAB 3: GALLERY, POLAROID WALL & COLOR SPECTRUM ==================== */
  function hasAnyBackNote(ph) {
    return Boolean(ph && ((ph.backNoteHim || "").trim() || (ph.backNoteHer || "").trim()));
  }

  function getFilteredPhotos() {
    const filtered = state.photos.filter((ph) => {
      if (state.filterReunion !== "all" && ph.reunionId !== state.filterReunion) return false;
      if (state.filterCity !== "all" && ph.city !== state.filterCity) return false;
      if (state.filterStarred && !ph.isStarred) return false;
      if (state.filterUnread && !hasAnyBackNote(ph)) return false;
      if (state.filterColor && ph.dominantColor !== state.filterColor) return false;
      return true;
    });
    // Strict newest-first timeline ordering: latest at top, scrolling down goes back in time
    return filtered.sort((a, b) => {
      const da = String(a.takenDate || "").slice(0, 10);
      const db = String(b.takenDate || "").slice(0, 10);
      if (db !== da) return db.localeCompare(da);
      const ca = String(a.createdAt || "");
      const cb = String(b.createdAt || "");
      if (cb !== ca) return cb.localeCompare(ca);
      return String(b.id || "").localeCompare(String(a.id || ""));
    });
  }

  function renderGalleryView() {
    // Sync filter dropdowns
    const reuSel = $("wn-filter-reunion");
    if (reuSel) {
      const prev = state.filterReunion;
      reuSel.innerHTML =
        '<option value="all">全部时光</option>' +
        state.reunions
          .map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(formatReunionLabel(r))}</option>`)
          .join("");
      reuSel.value = [...reuSel.options].some((o) => o.value === prev) ? prev : "all";
    }
    const citySel = $("wn-filter-city");
    if (citySel) {
      const prevC = state.filterCity;
      const cities = [...new Set(state.photos.map((p) => p.city).filter(Boolean))];
      if (prevC && prevC !== "all" && !cities.includes(prevC)) {
        cities.unshift(prevC);
      }
      citySel.innerHTML =
        '<option value="all">全部城市</option>' +
        cities.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
      citySel.value = [...citySel.options].some((o) => o.value === prevC) ? prevC : "all";
    }

    $("wn-filter-starred")?.classList.toggle("is-active", state.filterStarred);
    const backNoteCount = state.photos.filter((p) => !p.isSealed && hasAnyBackNote(p)).length;
    const backNoteBtn = $("wn-filter-unread");
    if (backNoteBtn) {
      backNoteBtn.classList.toggle("is-active", state.filterUnread);
      backNoteBtn.textContent = backNoteCount > 0 ? `↺ 背面有字 (${backNoteCount})` : "↺ 背面有字";
    }
    document.querySelectorAll("[data-gallery-layout]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.galleryLayout === state.galleryLayout);
    });

    // Annual Color Spectrum Ribbon (optional if mounted)
    const specBar = $("wn-spectrum-bar");
    if (specBar) {
      const uniqueColors = [...new Set(state.photos.filter((p) => !p.isSealed && p.dominantColor).map((p) => p.dominantColor))].slice(0, 24);
      const specSwatches = $("wn-spectrum-swatches");
      const specClear = $("wn-spectrum-clear");
      if (uniqueColors.length >= 1 && specSwatches && specClear) {
        specBar.hidden = false;
        specClear.hidden = !state.filterColor;
        specSwatches.innerHTML = uniqueColors
          .map(
            (hex) => `<button type="button" class="wn-swatch-dot${state.filterColor === hex ? " is-active" : ""}" data-color-pick="${hex}" style="background:${hex};" title="筛选色调 ${hex}"></button>`
          )
          .join("");
        specSwatches.querySelectorAll("[data-color-pick]").forEach((btn) => {
          btn.addEventListener("click", () => {
            state.filterColor = state.filterColor === btn.dataset.colorPick ? "" : btn.dataset.colorPick;
            renderGalleryView();
          });
        });
      } else {
        specBar.hidden = true;
      }
    }

    const list = getFilteredPhotos();
    const grid = $("wn-gallery-grid");
    grid.className = `wn-gallery-grid is-${state.galleryLayout}`;

    if (!list.length) {
      grid.innerHTML = `
        <div class="wn-empty" style="grid-column:1/-1;">
          <strong>${state.photos.length ? "当前筛选下暂无照片" : "影壁正在等你们的第一张合影"}</strong>
          <p>${state.photos.length ? "试试切换回「全部时光 / 全部城市」查看所有珍藏。" : "点右上角「+ 冲印新照片」，体验拍立得吐片显影、6 支胶片色调与 3D 翻面双人小纸条。"}</p>
          ${state.photos.length ? `<button type="button" class="wn-ghost-btn" id="wn-reset-gal-filters">重置筛选</button>` : `<button type="button" class="wn-btn-primary wn-btn-sm" id="wn-empty-gal-up">+ 冲印第一张照片</button>`}
        </div>
      `;
      $("wn-reset-gal-filters")?.addEventListener("click", () => {
        state.filterReunion = "all";
        state.filterCity = "all";
        state.filterColor = "";
        state.filterStarred = false;
        state.filterUnread = false;
        renderGalleryView();
      });
      $("wn-empty-gal-up")?.addEventListener("click", () => openUploadModal());
      return;
    }

    const masterTotal = state.photos.length;
    const sortedMaster = [...state.photos].sort((a, b) => {
      const da = String(a.takenDate || "").slice(0, 10);
      const db = String(b.takenDate || "").slice(0, 10);
      if (db !== da) return db.localeCompare(da);
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });
    const masterIdxMap = new Map(sortedMaster.map((p, i) => [p.id, masterTotal - i]));
    const reunionMap = new Map(state.reunions.map((r) => [r.id, r]));
    const visibleList = list.slice(0, state.galleryLimit);
    const remainingCount = Math.max(0, list.length - visibleList.length);
    state.galleryLayout = "editorial";
    const isPolaroid = false;

    // Group chronologically by YYYY-MM (newest month on top -> older months below)
    const monthGroups = [];
    const monthIndex = new Map();
    visibleList.forEach((ph) => {
      const rawDate = String(ph.takenDate || "").slice(0, 7);
      const key = /^\d{4}-\d{2}$/.test(rawDate) ? rawDate : "undated";
      if (!monthIndex.has(key)) {
        const label = key === "undated" ? "更早珍藏" : `${key.slice(0, 4)}年${Number(key.slice(5, 7))}月`;
        const grp = { key, label, items: [], cities: new Set() };
        monthIndex.set(key, grp);
        monthGroups.push(grp);
      }
      const g = monthIndex.get(key);
      g.items.push(ph);
      if (ph.city) g.cities.add(ph.city);
    });

    const renderPhotoCard = (ph, idxInGroup, globalIdx = 0) => {
      const frameCls = !isPolaroid ? ` frame-${escapeHtml(ph.frameStyle || "editorial")}` : "";
      const unread = hasUnreadPartnerNote(ph);
      const reu = ph.reunionId ? reunionMap.get(ph.reunionId) : null;
      const serialNum = masterIdxMap.get(ph.id) || 1;
      const noTag = `No.${String(serialNum).padStart(3, "0")}`;
      const hasNotes = Boolean(ph.backNoteHim || ph.backNoteHer);
      const gentleTilt = isPolaroid ? (idxInGroup % 2 === 0 ? -1.3 : 1.2) : 0;
      const thumbSrc = getPhotoThumbSrc(ph, true);
      const isLocalData = thumbSrc.startsWith("data:") && thumbSrc !== BLANK_THUMB_URI;
      const eagerAttr = globalIdx < 12 || isLocalData ? "eager" : "lazy";
      const decodeAttr = isLocalData ? "sync" : "async";
      const prioAttr = globalIdx < 8 ? ' fetchpriority="high"' : "";
      const bgStyle = ` style="background:${escapeHtml(ph.dominantColor || "#E8DFD1")};"`;

      if (ph.isSealed) {
        const canDel = ph.uploadedBy === state.viewer.role || state.viewer.isOwner;
        return `
          <article class="wn-photo-card is-sealed" style="--tilt:${gentleTilt}deg" data-photo-card="${escapeHtml(ph.id)}">
            ${canDel ? `<div class="wn-photo-badges"><button type="button" class="wn-pbadge wn-pbadge-del" data-del-sealed="${escapeHtml(ph.id)}" title="撤回此封存相纸">撤回 ×</button></div>` : ""}
            <div class="wn-photo-sealed-box">
              <div>
                <div class="wn-wax-dot">封</div>
                <strong style="display:block;font-family:var(--font-serif);font-size:0.94rem;">未来胶囊相纸</strong>
                <small style="color:var(--muted);">将于 ${escapeHtml(ph.sealUnlockDate)} 自动显影</small>
              </div>
            </div>
            <div class="wn-photo-info">
              <div class="wn-photo-top-row"><span>${noTag}</span><span>${escapeHtml(ph.city || "未来")}</span></div>
              <p class="wn-photo-cap">${escapeHtml(ph.title || "一帧写给未来的合影")}</p>
            </div>
          </article>
        `;
      }

      if (isPolaroid) {
        const dateDot = String(ph.takenDate || "").replace(/-/g, ".");
        const locTxt = reu ? formatReunionLabel(reu) : ph.city || "双城";
        const notePreview = (ph.backNoteHer || ph.backNoteHim || "").trim();
        return `
          <article class="wn-photo-card is-instax" style="--tilt:${gentleTilt}deg" data-photo-card="${escapeHtml(ph.id)}">
            <span class="wn-washi-tape" aria-hidden="true"></span>
            <div class="wn-photo-badges">
              ${unread ? '<span class="wn-pbadge is-unread">✦ 新纸条</span>' : ""}
              ${ph.isStarred ? '<span class="wn-pbadge">★</span>' : ""}
            </div>
            <div class="wn-photo-media"${bgStyle}>
              <img data-thumb-pid="${escapeHtml(ph.id)}" class="${getLutClass(ph.filterStyle)}" src="${thumbSrc}" alt="${escapeHtml(ph.caption || "拍立得照片")}" loading="${eagerAttr}" decoding="${decodeAttr}"${prioAttr}>
            </div>
            <div class="wn-instax-chin">
              <p class="wn-instax-hand">${escapeHtml(ph.caption || ph.title || "定格这一刻的温柔")}</p>
              ${notePreview ? `<p class="wn-instax-whisper">“${escapeHtml(notePreview.slice(0, 26))}${notePreview.length > 26 ? "…" : ""}”</p>` : ""}
              <div class="wn-instax-foot">
                <span class="wn-instax-stamp">${escapeHtml(dateDot || noTag)} · ${escapeHtml(locTxt)}</span>
                <button type="button" class="wn-instax-flip" data-flip-back="${escapeHtml(ph.id)}" title="直接翻看或写背面小纸条">${hasNotes ? "↺ 纸条" : "↺ 写背面"}</button>
              </div>
            </div>
          </article>
        `;
      }

      const capText = (ph.caption || ph.title || "").trim();
      return `
        <article class="wn-photo-card${frameCls}" data-photo-card="${escapeHtml(ph.id)}">
          <div class="wn-photo-badges">
            ${unread ? '<span class="wn-pbadge is-unread">✦ 新背面留言</span>' : ""}
            ${ph.isStarred ? '<span class="wn-pbadge">★</span>' : ""}
            ${hasNotes && !unread ? '<span class="wn-pbadge">↺ 背面有字</span>' : ""}
          </div>
          <div class="wn-photo-media"${bgStyle}>
            <img data-thumb-pid="${escapeHtml(ph.id)}" class="${getLutClass(ph.filterStyle)}" src="${thumbSrc}" alt="${escapeHtml(capText || "回忆照片")}" loading="${eagerAttr}" decoding="${decodeAttr}"${prioAttr}>
          </div>
          <div class="wn-photo-info">
            <div class="wn-photo-top-row">
              <span>${noTag} · ${escapeHtml(ph.takenDate || "")}</span>
              <span>${escapeHtml(reu ? formatReunionLabel(reu) : ph.city || "")}</span>
            </div>
            ${capText ? `<p class="wn-photo-cap">${escapeHtml(capText)}</p>` : ""}
          </div>
        </article>
      `;
    };

    const polaroidBarHtml = isPolaroid
      ? `<div class="wn-polaroid-banner">
           <span class="wn-pb-title">✦ 拍立得时光手账</span>
           <button type="button" class="wn-ghost-btn wn-btn-sm" id="wn-polaroid-print-btn">🎞 印明信片</button>
         </div>`
      : "";

    let cardCursor = 0;
    const timelineHtml = monthGroups
      .map((grp, gIdx) => {
        const cityHint = [...grp.cities].slice(0, 3).join(" · ");
        return `
          <section class="wn-tl-section${gIdx === 0 ? " is-latest" : ""}" data-tl-month="${escapeHtml(grp.key)}">
            <div class="wn-tl-head">
              <span class="wn-tl-dot" aria-hidden="true"></span>
              <h3 class="wn-tl-title">${escapeHtml(grp.label)}</h3>
              <span class="wn-tl-meta" data-tl-meta="${escapeHtml(grp.key)}">${grp.items.length} 帧${cityHint ? ` · ${escapeHtml(cityHint)}` : ""}</span>
              ${gIdx === 0 ? '<span class="wn-tl-latest-pill">最新</span>' : ""}
            </div>
            <div class="wn-tl-cards${isPolaroid ? " is-polaroid" : " is-editorial"}">
              ${grp.items.map((ph, idx) => renderPhotoCard(ph, idx, cardCursor++)).join("")}
            </div>
          </section>
        `;
      })
      .join("");

    grid.className = `wn-gallery-grid wn-gallery-timeline is-${state.galleryLayout}`;
    grid._wnCurrentList = list;
    grid._wnRenderedCount = visibleList.length;
    grid.innerHTML =
      polaroidBarHtml +
      timelineHtml +
      (remainingCount > 0
        ? `<div class="wn-tl-more-wrap" id="wn-gallery-sentinel" aria-hidden="true">
             <span class="wn-tl-auto-hint">向下滑动自动展开更多回忆…</span>
           </div>`
        : "");

    // Zero-flicker incremental infinite scroll append (NEVER wipes already-painted <img> DOM nodes!)
    const appendGallerySlice = () => {
      const prevCount = Number(grid._wnRenderedCount) || 0;
      const curList = grid._wnCurrentList || list;
      if (prevCount >= curList.length) return;
      const nextLimit = Math.min(curList.length, prevCount + CONSTRAINTS.GALLERY_PAGE_SIZE);
      state.galleryLimit = Math.max(state.galleryLimit, nextLimit);
      const slice = curList.slice(prevCount, nextLimit);
      const sentEl = grid.querySelector("#wn-gallery-sentinel");
      let gIdxCounter = prevCount;

      slice.forEach((ph) => {
        const rawDate = String(ph.takenDate || "").slice(0, 7);
        const key = /^\d{4}-\d{2}$/.test(rawDate) ? rawDate : "undated";
        const lastSec = grid.querySelector(".wn-tl-section:last-of-type");
        if (lastSec && lastSec.dataset.tlMonth === key) {
          const cardsWrap = lastSec.querySelector(".wn-tl-cards");
          if (cardsWrap) {
            cardsWrap.insertAdjacentHTML("beforeend", renderPhotoCard(ph, cardsWrap.children.length, gIdxCounter++));
            const metaEl = lastSec.querySelector("[data-tl-meta]");
            if (metaEl) metaEl.textContent = `${cardsWrap.children.length} 帧`;
          }
        } else {
          const label = key === "undated" ? "更早珍藏" : `${key.slice(0, 4)}年${Number(key.slice(5, 7))}月`;
          const cityHint = ph.city ? ` · ${escapeHtml(ph.city)}` : "";
          const secHtml = `
            <section class="wn-tl-section" data-tl-month="${escapeHtml(key)}">
              <div class="wn-tl-head">
                <span class="wn-tl-dot" aria-hidden="true"></span>
                <h3 class="wn-tl-title">${escapeHtml(label)}</h3>
                <span class="wn-tl-meta" data-tl-meta="${escapeHtml(key)}">1 帧${cityHint}</span>
              </div>
              <div class="wn-tl-cards${isPolaroid ? " is-polaroid" : " is-editorial"}">
                ${renderPhotoCard(ph, 0, gIdxCounter++)}
              </div>
            </section>`;
          if (sentEl) sentEl.insertAdjacentHTML("beforebegin", secHtml);
          else grid.insertAdjacentHTML("beforeend", secHtml);
        }
      });

      grid._wnRenderedCount = nextLimit;
      warmPhotoThumbnails(slice.map((p) => p.id), true).catch(() => {});
      if (nextLimit >= curList.length) {
        if (grid._wnGalleryIo) {
          try { grid._wnGalleryIo.disconnect(); } catch {}
          grid._wnGalleryIo = null;
        }
        sentEl?.remove();
      }
    };

    if (grid._wnGalleryIo) {
      try { grid._wnGalleryIo.disconnect(); } catch {}
      grid._wnGalleryIo = null;
    }
    const sentinel = grid.querySelector("#wn-gallery-sentinel");
    if (sentinel && remainingCount > 0) {
      if (typeof IntersectionObserver !== "undefined") {
        grid._wnGalleryIo = new IntersectionObserver(
          (entries) => {
            if (!entries.some((e) => e.isIntersecting)) return;
            if (state.activeTab !== "gallery") return;
            appendGallerySlice();
          },
          { rootMargin: "420px 0px" }
        );
        grid._wnGalleryIo.observe(sentinel);
      } else {
        appendGallerySlice();
      }
    }

    // Prioritize hydrating any visible thumbnails not yet in L1 RAM / IndexedDB
    if (state.activeTab === "gallery") {
      warmPhotoThumbnails(visibleList.map((p) => p.id), true).catch(() => {});
    }

    if (!grid._wnDelegated) {
      grid._wnDelegated = true;
      grid.addEventListener("click", async (ev) => {
        const moreBtn = ev.target.closest("#wn-gallery-load-more");
        if (moreBtn) {
          state.galleryLimit += CONSTRAINTS.GALLERY_PAGE_SIZE;
          renderGalleryView();
          return;
        }
        const printBtn = ev.target.closest("#wn-polaroid-print-btn");
        if (printBtn) {
          $("wn-postcard-btn")?.click();
          return;
        }
        const delBtn = ev.target.closest("[data-del-sealed]");
        if (delBtn) {
          ev.stopPropagation();
          const pid = delBtn.dataset.delSealed;
          if (!pid || !window.confirm("确定撤回并删除这张未到期的未来胶囊相纸吗？")) return;
          const res = await apiFetch(`/photos/${encodeURIComponent(pid)}`, { method: "DELETE" });
          if (res.ok) {
            state.photos = state.photos.filter((x) => x.id !== pid);
            state.fullPhotoCache.delete(pid);
            deleteThumbsFromVault([pid]).catch(() => {});
            renderAll();
            showToast("已撤回该封存相纸");
          }
          return;
        }
        const flipBtn = ev.target.closest("[data-flip-back]");
        if (flipBtn) {
          ev.stopPropagation();
          const pid = flipBtn.dataset.flipBack;
          if (pid) {
            await openLightboxById(pid, grid._wnCurrentList || getFilteredPhotos());
            setTimeout(() => {
              const card = $("wn-lb-flip-card");
              if (card && !card.classList.contains("is-flipped")) $("wn-lb-flip-btn")?.click();
            }, 140);
          }
          return;
        }
        const card = ev.target.closest("[data-photo-card]");
        if (card) {
          openLightboxById(card.dataset.photoCard, grid._wnCurrentList || getFilteredPhotos());
        }
      });
    }
  }

  /* ==================== PHOTO UPLOAD & SHAKE-TO-DEVELOP DARKROOM ==================== */
  function openUploadModal({ reunionId = "", wishId = "", isMoment = false, city = "", date = "" } = {}) {
    state.uploadDraft = null;
    state.uploadFrame = isMoment ? "polaroid" : "polaroid";
    state.uploadFilter = "original";
    $("wn-upload-heading").textContent = isMoment ? "随手拍此刻 · 两城日常" : "暗房冲印新照片";
    $("wn-file-input").value = "";
    $("wn-dropzone-empty").hidden = false;
    $("wn-develop-stage").hidden = true;
    $("wn-up-caption").value = "";
    if ($("wn-preview-caption-live")) $("wn-preview-caption-live").textContent = "写一句此刻手记……";
    $("wn-up-date").value = date || getBeijingToday();
    $("wn-up-city").value = city || (state.viewer.role === "him" ? state.profile?.him?.city || "上海" : state.profile?.her?.city || "太原");
    $("wn-up-backnote").value = "";
    $("wn-up-tags").value = "";
    $("wn-up-seal-date").value = "";
    $("wn-up-starred").checked = false;
    const momChk = $("wn-up-moment");
    if (momChk) momChk.checked = Boolean(isMoment);

    // Populate reunion & wish dropdowns
    const reuSel = $("wn-up-reunion");
    reuSel.innerHTML =
      '<option value="">不绑定相聚（日常影壁）</option>' +
      state.reunions
        .map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(formatReunionLabel(r))}</option>`)
        .join("");
    if (reunionId) reuSel.value = reunionId;

    const wishSel = $("wn-up-wish");
    wishSel.innerHTML =
      '<option value="">不关联心愿</option>' +
      state.wishes
        .filter((w) => w.status !== "done" || w.id === wishId)
        .map((w) => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.title)}</option>`)
        .join("");
    if (wishId) wishSel.value = wishId;

    syncDarkroomPreviewStyle();
    openModal("wn-upload-modal");
  }

  function syncDarkroomPreviewStyle() {
    const frame = $("wn-preview-frame");
    const img = $("wn-preview-img");
    if (frame) {
      frame.className = `wn-preview-frame is-${state.uploadFrame}`;
    }
    if (img) {
      img.className = getLutClass(state.uploadFilter);
    }
    document.querySelectorAll("#wn-frame-choices button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.frame === state.uploadFrame);
    });
    document.querySelectorAll("#wn-filter-choices button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.filter === state.uploadFilter);
    });
  }

  function startPolaroidDevelopAnim() {
    if (state.developRaf) cancelAnimationFrame(state.developRaf);
    state.developProgress = 0;
    const veil = $("wn-develop-veil");
    const img = $("wn-preview-img");
    const hint = $("wn-shake-hint");
    if (hint) hint.textContent = "✦ 银盐显影中… 在相纸上左右轻晃可加速显影";

    let lastT = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.08, (now - lastT) / 1000);
      lastT = now;
      state.developProgress = Math.min(1, state.developProgress + dt * 0.36);
      const p = state.developProgress;
      if (veil) veil.style.opacity = String(Math.max(0, (1 - p) * 0.92).toFixed(3));
      if (img) {
        const blurPx = (1 - p) * 6;
        img.style.transform = `scale(${(1.03 - p * 0.03).toFixed(3)})`;
        img.style.opacity = String((0.35 + p * 0.65).toFixed(3));
        if (blurPx > 0.15) img.style.filter = `blur(${blurPx.toFixed(1)}px) saturate(${(0.4 + p * 0.6).toFixed(2)})`;
        else img.style.filter = "";
      }
      if (p < 1) {
        state.developRaf = requestAnimationFrame(tick);
      } else {
        state.developRaf = 0;
        if (hint) hint.textContent = "✦ 显影完成！可调整相纸框与胶片色温后定格";
      }
    };
    state.developRaf = requestAnimationFrame(tick);
  }

  async function handleFileChosen(file) {
    if (!file) return;
    try {
      const processed = await DATA.processUploadedPhoto(file);
      state.uploadDraft = processed;
      $("wn-dropzone-empty").hidden = true;
      $("wn-develop-stage").hidden = false;
      $("wn-preview-img").src = processed.thumbData;
      if (processed.takenDate && !$("wn-up-reunion").value) {
        $("wn-up-date").value = processed.takenDate;
      }
      syncDarkroomPreviewStyle();
      startPolaroidDevelopAnim();
    } catch (err) {
      showToast(err?.message || "图片处理失败");
    }
  }

  /* ==================== 3D FLIP LIGHTBOX ==================== */
  async function openLightboxById(photoId, listOverride = null) {
    const list = (listOverride || state.photos).filter((ph) => !ph.isSealed);
    const idx = list.findIndex((ph) => ph.id === photoId);
    if (idx === -1) {
      const sealed = state.photos.find((ph) => ph.id === photoId && ph.isSealed);
      if (sealed) showToast(`这帧胶囊相纸将于 ${sealed.sealUnlockDate} 自动显影，再等等哦 ✦`, 2600);
      return;
    }
    state.lightboxList = list;
    state.lightboxIndex = idx;
    state.lightboxFlipped = false;
    state.lightboxEditing = false;
    renderLightboxCurrent();
    openModal("wn-lightbox-modal");
  }

  function setLbBtnLabel(btn, text, active = false) {
    if (!btn) return;
    const lbl = btn.querySelector(".wn-lb-lbl");
    if (lbl) lbl.textContent = text;
    else btn.textContent = text;
    btn.classList.toggle("is-active", Boolean(active));
  }

  function setLightboxEditMode(editing) {
    state.lightboxEditing = Boolean(editing);
    const ph = state.lightboxList[state.lightboxIndex];
    const form = $("wn-lb-edit-form");
    const meta = $("wn-lb-front-meta");
    const editBtn = $("wn-lb-edit-btn");
    if (state.lightboxEditing && ph) {
      if (state.lightboxFlipped) {
        state.lightboxFlipped = false;
        $("wn-lb-flip-card")?.classList.remove("is-flipped");
        setLbBtnLabel($("wn-lb-flip-btn"), "手记", false);
      }
      $("wn-lbe-caption").value = ph.caption || ph.title || "";
      $("wn-lbe-city").value = ph.city || "";
      $("wn-lbe-date").value = ph.takenDate || "";
      $("wn-lbe-frame").value = ph.frameStyle || "editorial";
      $("wn-lbe-filter").value = ph.filterStyle || "original";
    }
    if (form) form.hidden = !state.lightboxEditing;
    if (meta) meta.hidden = state.lightboxEditing;
    setLbBtnLabel(editBtn, state.lightboxEditing ? "取消" : "编辑", state.lightboxEditing);
  }

  async function renderLightboxCurrent() {
    const ph = state.lightboxList[state.lightboxIndex];
    if (!ph) return;
    const p = state.profile;
    const reu = ph.reunionId ? state.reunions.find((r) => r.id === ph.reunionId) : null;

    setLightboxEditMode(false);
    const masterIdx = state.photos.findIndex((x) => x.id === ph.id);
    const noPrefix = masterIdx !== -1 ? `No.${String(state.photos.length - masterIdx).padStart(3, "0")} · ` : "";
    $("wn-lb-stamp").textContent = `${noPrefix}${ph.takenDate || ""}${ph.city ? ` · ${ph.city}` : ""}${reu ? ` · ${formatReunionLabel(reu)}` : ""}`;
    setLbBtnLabel($("wn-lb-star-btn"), ph.isStarred ? "已精选" : "精选", Boolean(ph.isStarred));
    const lbCoverBtn = $("wn-lb-cover-btn");
    if (lbCoverBtn) {
      const cityKey = typeof DATA.normalizeCityName === "function" ? DATA.normalizeCityName(ph.city || "") : String(ph.city || "").trim();
      if (cityKey) {
        const covers = state.cottageV2?.prefs?.cityCovers || {};
        const isCurrentCover = covers[cityKey] === ph.id || covers[ph.city] === ph.id;
        lbCoverBtn.hidden = false;
        setLbBtnLabel(lbCoverBtn, isCurrentCover ? "已封面" : "封面", isCurrentCover);
        lbCoverBtn.title = isCurrentCover ? `已是「${cityKey}」城市相册与地图封面` : `将这张照片设为「${cityKey}」城市相册与地图封面`;
      } else {
        lbCoverBtn.hidden = true;
      }
    }
    $("wn-lb-flip-card").classList.toggle("is-flipped", state.lightboxFlipped);
    setLbBtnLabel($("wn-lb-flip-btn"), state.lightboxFlipped ? "正面" : "手记", Boolean(state.lightboxFlipped));

    const imgEl = $("wn-lb-img");
    imgEl.className = getLutClass(ph.filterStyle);
    const cachedFull = state.fullPhotoCache.get(ph.id);
    imgEl.src = cachedFull || ph.imageData || getPhotoThumbSrc(ph);

    $("wn-lb-caption").textContent = ph.caption || ph.title || "点击「翻转背面手记」写下此刻的心事";
    const chips = [];
    if (reu) chips.push(`🎫 ${formatReunionLabel(reu)}`);
    if (ph.city) chips.push(`📍 ${ph.city}`);
    (ph.tags || []).forEach((t) => chips.push(`#${t}`));
    $("wn-lb-chips").innerHTML = chips.map((c) => `<span class="wn-lb-chip">${escapeHtml(c)}</span>`).join("");

    // Dual back notes
    $("wn-lb-back-postmark").textContent = `${p?.him?.city || "上海"} ⇄ ${p?.her?.city || "太原"} · ${ph.takenDate || ""}`;
    $("wn-back-him-label").textContent = `${p?.him?.name || "振国"}的记忆`;
    $("wn-back-her-label").textContent = `${p?.her?.name || "娜娜"}的记忆`;
    $("wn-back-him-time").textContent = ph.backNoteHimAt ? relativeTimeZh(ph.backNoteHimAt) : "";
    $("wn-back-her-time").textContent = ph.backNoteHerAt ? relativeTimeZh(ph.backNoteHerAt) : "";

    const himInput = $("wn-back-him-input");
    const herInput = $("wn-back-her-input");
    const notesGrid = document.querySelector("#wn-lightbox-modal .wn-dual-notes-grid");
    if (notesGrid) notesGrid.classList.toggle("is-viewer-her", state.viewer.role === "her");
    const samePhotoFocused = (el) =>
      el && document.activeElement === el && el.dataset.photoId === String(ph.id || "");
    if (!samePhotoFocused(himInput)) {
      himInput.value = ph.backNoteHim || "";
      himInput.dataset.photoId = String(ph.id || "");
    }
    if (!samePhotoFocused(herInput)) {
      herInput.value = ph.backNoteHer || "";
      herInput.dataset.photoId = String(ph.id || "");
    }
    himInput.readOnly = state.viewer.role !== "him" && !state.viewer.isOwner;
    herInput.readOnly = state.viewer.role !== "her" && !state.viewer.isOwner;

    if (state.lightboxFlipped && markPartnerNoteRead(ph)) {
      invalidateTabs("now", "gallery");
    }

    // Lazy load high-res imageData + silently preload adjacent prev/next photos for 0ms instant swiping!
    const preloadOne = async (targetPh, isCurrent) => {
      if (!targetPh || targetPh.imageData || state.fullPhotoCache.has(targetPh.id)) return;
      const fullRes = await apiFetch(`/photos/${encodeURIComponent(targetPh.id)}`);
      if (fullRes.ok && fullRes.data?.photo?.imageData) {
        state.fullPhotoCache.set(targetPh.id, fullRes.data.photo.imageData);
        if (isCurrent && !$("wn-lightbox-modal")?.hidden && state.lightboxList[state.lightboxIndex]?.id === targetPh.id) {
          imgEl.src = fullRes.data.photo.imageData;
        }
      }
    };
    await preloadOne(ph, true);
    if (state.lightboxList.length > 1) {
      const nextPh = state.lightboxList[(state.lightboxIndex + 1) % state.lightboxList.length];
      const prevPh = state.lightboxList[(state.lightboxIndex - 1 + state.lightboxList.length) % state.lightboxList.length];
      preloadOne(nextPh, false).catch(() => {});
      if (prevPh && prevPh.id !== nextPh?.id) preloadOne(prevPh, false).catch(() => {});
    }
  }

  /* ==================== TAB 4: LETTERS & BLIND Q&A ==================== */
  function renderLettersView() {
    document.querySelectorAll("[data-letter-filter]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.letterFilter === state.letterFilter);
    });

    const filteredLetters = state.letters.filter((l) => state.letterFilter === "all" || l.kind === state.letterFilter);
    const lGrid = $("wn-letters-grid");
    const himName = state.profile?.him?.name || "振国";
    const herName = state.profile?.her?.name || "娜娜";

    if (!filteredLetters.length) {
      lGrid.innerHTML = `
        <div class="wn-empty" style="grid-column:1/-1;">
          <strong>封一封「当你……时打开」的火漆信</strong>
          <p>写一封《当你非常想我的时候》或《送站回程车上打开》，让对方在低落或思念时随时拆开你的温柔。</p>
          <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-empty-ltr-btn">+ 写第一封火漆信</button>
        </div>
      `;
      $("wn-empty-ltr-btn")?.addEventListener("click", () => openLetterComposer());
    } else {
      lGrid.innerHTML = filteredLetters
        .map((l) => {
          const fromName = l.author === "him" ? himName : herName;
          const badge =
            l.kind === "capsule"
              ? l.isLocked
                ? `🔒 ${l.unlockDate} 解封`
                : "✦ 胶囊已启封"
              : formatOpenWhenLabel(l.triggerLabel);
          return `
            <article class="wn-envelope-card" data-open-letter="${escapeHtml(l.id)}">
              <div class="wn-env-top">
                <span class="wn-env-trigger">${escapeHtml(badge)}</span>
                <span class="wn-env-wax is-${escapeHtml(l.waxColor || "cinnabar")}">${l.isLocked ? "🔒" : "Z&amp;N"}</span>
              </div>
              <h3>${escapeHtml(l.title)}</h3>
              <div class="wn-env-foot">
                <span>${escapeHtml(fromName)} 落笔</span>
                <span>${l.isLocked ? "待到期" : l.isOpened ? "已读" : "✦ 待拆封"}</span>
              </div>
            </article>
          `;
        })
        .join("");
      lGrid.querySelectorAll("[data-open-letter]").forEach((card) => {
        card.addEventListener("click", () => openLetterReader(card.dataset.openLetter));
      });
    }
  }

  function openLetterComposer(letter = null) {
    const isEdit = Boolean(letter && letter.id);
    const kind = letter?.kind || "open_when";
    $("wn-ltr-id").value = isEdit ? letter.id : "";
    const heading = document.querySelector("#wn-letter-modal .wn-modal-head h3");
    if (heading) heading.textContent = isEdit ? "修改这封火漆信" : "写给对方的一封信";
    const submitBtn = document.querySelector("#wn-letter-form button[type='submit']");
    if (submitBtn) submitBtn.textContent = isEdit ? "保存修改并重新封缄 ✦" : "滴蜡封缄 ✦";

    $("wn-ltr-kind").value = kind;
    $("wn-ltr-wax").value = letter?.waxColor || "cinnabar";
    $("wn-ltr-trigger").value = letter?.triggerLabel || "";
    $("wn-ltr-unlock").value = letter?.unlockDate || "";
    $("wn-ltr-title").value = letter?.title || "";
    $("wn-ltr-body").value = letter?.body || "";
    $("wn-ltr-trigger-wrap").hidden = kind !== "open_when";
    $("wn-ltr-unlock-wrap").hidden = kind !== "capsule";
    openModal("wn-letter-modal");
  }

  function openCustomPromptModal() {
    $("wn-simple-title").textContent = "自己出一道双人盲盒问答";
    $("wn-simple-body").innerHTML = `
      <form id="wn-custom-prompt-form" class="wn-form-stack">
        <label class="wn-field">
          <span>你想问彼此什么问题？</span>
          <textarea id="wn-cp-question" rows="3" maxlength="200" placeholder="比如：如果下周能立刻放假三天，你最想拉我去做什么？" required></textarea>
        </label>
        <label class="wn-field">
          <span>问题氛围</span>
          <select id="wn-cp-cat">
            <option value="memory">独家回忆</option>
            <option value="daily">两城日常</option>
            <option value="deep">深夜真心话</option>
            <option value="future">未来蓝图</option>
            <option value="playful">轻松脑洞</option>
          </select>
        </label>
        <div class="wn-modal-foot">
          <button type="button" class="wn-ghost-btn" data-close-modal="wn-simple-modal">取消</button>
          <button type="submit" class="wn-btn-primary">投入盲盒慢话匣 ✦</button>
        </div>
      </form>
    `;
    let customPromptSubmitting = false;
    $("wn-custom-prompt-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (customPromptSubmitting) return;
      const q = $("wn-cp-question").value.trim();
      if (!q) return;
      const submitBtn = ev.currentTarget.querySelector('button[type="submit"]');
      customPromptSubmitting = true;
      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await apiFetch("/prompts", {
          method: "POST",
          body: JSON.stringify({ question: q, category: $("wn-cp-cat").value })
        });
        if (res.ok && res.data?.prompt) {
          state.prompts.unshift(res.data.prompt);
          closeModal("wn-simple-modal");
          renderLettersView();
          showToast("✦ 已把你们的专属问题放进盲盒！");
        } else {
          showToast(res.data?.error || "创建失败");
        }
      } finally {
        customPromptSubmitting = false;
        if (submitBtn && submitBtn.isConnected) submitBtn.disabled = false;
      }
    });
    openModal("wn-simple-modal");
  }

  async function openLetterReader(lid) {
    const l = state.letters.find((x) => x.id === lid);
    if (!l) return;
    if (l.isLocked && l.author !== state.viewer.role) {
      showToast(`这封未来胶囊信将于 ${l.unlockDate} 自动解封，再等等哦 ✦`, 2600);
      return;
    }
    const openRes = await apiFetch(`/letters/${encodeURIComponent(lid)}/open`, { method: "POST" });
    const latest = openRes.ok && openRes.data?.letter ? openRes.data.letter : l;
    const idx = state.letters.findIndex((x) => x.id === lid);
    if (idx !== -1) state.letters[idx] = latest;

    state.activeReadLetterId = lid;
    const fromName = latest.author === "him" ? state.profile?.him?.name || "振国" : state.profile?.her?.name || "娜娜";
    $("wn-lread-kicker").textContent = latest.triggerLabel ? `OPEN WHEN · ${formatOpenWhenLabel(latest.triggerLabel)}` : latest.kind === "capsule" ? `TIME CAPSULE · 解封日 ${latest.unlockDate}` : "LOVE NOTE · 展信佳";
    $("wn-lread-title").textContent = latest.title;
    $("wn-lread-body").textContent = latest.body;
    $("wn-lread-signoff").textContent = `—— ${fromName} · ${formatBeijingDate(latest.createdAt)}`;
    const canManage = latest.author === state.viewer.role || state.viewer.isOwner;
    $("wn-lread-del-btn").hidden = !canManage;
    if ($("wn-lread-edit-btn")) $("wn-lread-edit-btn").hidden = !canManage;
    renderAll();
    openModal("wn-letter-read-modal");
  }

  /* ==================== TAB 5: REAL GEOGRAPHIC MAP, WISHES & FORGET-ME-NOT ==================== */
  function jumpGalleryToCity(cityName) {
    state.filterReunion = "all";
    state.filterColor = "";
    state.filterStarred = false;
    state.filterUnread = false;
    state.filterCity = cityName;
    switchTab("gallery");
    showToast(`已筛选「${cityName}」的回忆合影 ✦`, 1900);
  }

  async function saveFootprintCity(payload) {
    const res = await apiFetch("/footprints", {
      method: "PUT",
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      showToast(res.data?.error || "足迹保存失败");
      return false;
    }
    if (res.data.cottageV2) state.cottageV2 = res.data.cottageV2;
    if (res.data.home) state.home = res.data.home;
    if (res.data.petLogs) state.petLogs = res.data.petLogs;
    realMap?.renderData();
    cottage?.render();
    if (payload.action === "delete") {
      realMap?.closeCityDossier();
      showToast(`已从地图移除「${payload.city}」`);
    } else if (res.data.newlyLit) {
      showToast(`✦ 已在真实版图上点亮「${payload.city}」！小屋暖意 +15`, 2800);
    } else {
      showToast(`✦ 已保存「${payload.city}」的城市印记`);
    }
    return true;
  }

  function openAddFootprintModal(prefill = {}) {
    const initCity = prefill.city || "";
    const initStatus = prefill.status === "want" ? "want" : "visited";
    const initLat = prefill.lat !== undefined && prefill.lat !== null ? Number(prefill.lat) : null;
    const initLon = prefill.lon !== undefined && prefill.lon !== null ? Number(prefill.lon) : null;
    const hasPinnedCoord = Number.isFinite(initLat) && Number.isFinite(initLon);

    $("wn-simple-title").textContent = hasPinnedCoord ? "在地图落点处点亮城市" : "点亮城市 / 加入想去清单";
    $("wn-simple-body").innerHTML = `
      <form id="wn-fp-form" class="wn-form-stack">
        ${hasPinnedCoord ? `<div class="wn-pin-coord-hint">📍 已锁定地图坐标：${initLat.toFixed(4)}°N, ${initLon.toFixed(4)}°E</div>` : ""}
        <div class="wn-field-row-2">
          <label class="wn-field">
            <span>城市名称</span>
            <input id="wn-fp-city" type="text" list="wn-city-datalist" maxlength="32" value="${escapeHtml(initCity)}" placeholder="输入或选择：杭州 / 大理 / 东京…" required>
          </label>
          <label class="wn-field">
            <span>足迹状态</span>
            <select id="wn-fp-status">
              <option value="visited" ${initStatus === "visited" ? "selected" : ""}>✦ 已共同点亮</option>
              <option value="want" ${initStatus === "want" ? "selected" : ""}>♡ 想一起去</option>
            </select>
          </label>
        </div>
        <label class="wn-field">
          <span>抵达日期（选填）</span>
          <input id="wn-fp-date" type="date" value="${initStatus === "visited" ? getBeijingToday() : ""}">
        </label>
        <label class="wn-field">
          <span>专属城市记忆 / 约定（选填）</span>
          <input id="wn-fp-note" type="text" maxlength="200" placeholder="比如：想和你秋天去西湖边骑车、冬天去雪乡看星星…">
        </label>
        <div class="wn-modal-foot">
          <button type="button" class="wn-ghost-btn" data-close-modal="wn-simple-modal">取消</button>
          <button type="submit" class="wn-btn-primary">落点到真实地图 ✦</button>
        </div>
      </form>
    `;
    let fpSubmitting = false;
    $("wn-fp-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (fpSubmitting) return;
      const city = $("wn-fp-city").value.trim();
      if (!city) return;
      const atlas = DATA.lookupCityCoords(city);
      const lat = hasPinnedCoord && (!atlas || DATA.normalizeCityName(city) === DATA.normalizeCityName(initCity)) ? initLat : atlas?.lat ?? initLat;
      const lon = hasPinnedCoord && (!atlas || DATA.normalizeCityName(city) === DATA.normalizeCityName(initCity)) ? initLon : atlas?.lon ?? initLon;
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        showToast("内置图谱暂未收录此地名，请点「📍 地图点选落点」直接在地图上点一下即可精确定位 ✦", 3400);
        return;
      }
      const submitBtn = ev.currentTarget.querySelector('button[type="submit"]');
      fpSubmitting = true;
      if (submitBtn) submitBtn.disabled = true;
      try {
        const ok = await saveFootprintCity({
          action: "upsert",
          city: atlas?.name || city,
          province: atlas?.province || prefill.province || "",
          lat,
          lon,
          status: $("wn-fp-status").value,
          date: $("wn-fp-date").value || "",
          note: $("wn-fp-note").value.trim()
        });
        if (ok) {
          closeModal("wn-simple-modal");
          realMap?.selectCity(DATA.normalizeCityName(atlas?.name || city), true);
        }
      } finally {
        fpSubmitting = false;
        if (submitBtn && submitBtn.isConnected) submitBtn.disabled = false;
      }
    });
    openModal("wn-simple-modal");
  }

  async function batchUploadCityPhotos(cityName, fileList) {
    const queue = await prepareChronologicalUploadQueue(fileList);
    if (!queue.length) return;
    const statusEl = $("wn-ca-upload-status");
    const btn = $("wn-ca-batch-btn");
    const geo = DATA.lookupCityCoords(cityName);
    if (btn) btn.disabled = true;
    let uploaded = 0;
    let done = 0;
    let exifDatesFound = 0;
    try {
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.textContent = `正在并发处理并上传 0 / ${queue.length}…`;
      }
      await runConcurrencyPool(queue, 2, async (item) => {
        try {
          const processed = await DATA.processUploadedPhoto(item.file);
          const resolvedDate = item.takenDate || processed.takenDate || getBeijingToday();
          if (item.takenDate || processed.takenDate) exifDatesFound += 1;
          const res = await apiFetch("/photos", {
            method: "POST",
            body: JSON.stringify({
              reunionId: null,
              wishId: null,
              thumbData: processed.thumbData,
              imageData: processed.imageData,
              width: processed.width,
              height: processed.height,
              dominantColor: processed.dominantColor,
              takenDate: resolvedDate,
              city: cityName,
              cityLat: geo?.lat ?? null,
              cityLon: geo?.lon ?? null,
              caption: "",
              tags: [],
              frameStyle: "polaroid",
              filterStyle: "original",
              backNote: "",
              sealUnlockDate: "",
              isStarred: false,
              isMoment: false
            })
          });
          if (res.ok && res.data?.photo) {
            const created = DATA.stripHeavyPhoto(res.data.photo);
            if (processed.thumbData) {
              created.thumbData = processed.thumbData;
              putThumbsIntoVault([{ id: created.id, data: processed.thumbData }]).catch(() => {});
            }
            state.photos.push(created);
            if (res.data.home) state.home = res.data.home;
            uploaded += 1;
          }
        } catch {}
        finally {
          done += 1;
          if (statusEl) {
            statusEl.hidden = false;
            statusEl.textContent = `正在并发处理并上传 ${done} / ${queue.length}…`;
          }
        }
      });
      if (uploaded > 0) {
        sortStatePhotosNewestFirst();
        await ensureCityFootprintLit(cityName);
        saveSwrBootSnapshot({ ok: true, ...state });
        updateNavBadges();
        dirtyTabs.add("gallery");
        dirtyTabs.add("now");
        dirtyTabs.add("reunions");
        realMap?.renderData();
        cottage?.syncState?.(false);
        spawnEmojiShower("📷", 10);
        const sortNote = exifDatesFound > 0 ? " · 已按拍摄时间从晚到早排好" : "";
        showToast(`已收入「${cityName}」相册 ${uploaded} 张${sortNote} ✦`, 2600);
      } else {
        showToast("上传未完成，请重试");
      }
    } finally {
      if (btn) btn.disabled = false;
      if (statusEl) {
        statusEl.hidden = true;
        statusEl.textContent = "";
      }
    }
  }

  function renderFootprintsView() {
    if (!state.profile) return;
    realMap?.renderData();
  }

  function syncFmnDomToState(keepBlankRows = false) {
    if (!state.profile?.forgetMeNot) return { droppedCount: 0 };
    const rows = [...document.querySelectorAll("#wn-fmn-list .wn-fmn-row")];
    let droppedCount = 0;
    const mapped = rows.map((row, idx) => ({
      id: state.profile.forgetMeNot[state.fmnTab]?.[idx]?.id || `fmn_${Date.now()}_${idx}`,
      label: row.querySelector('[data-fmn-field="label"]')?.value?.trim() || "",
      value: row.querySelector('[data-fmn-field="value"]')?.value?.trim() || ""
    }));
    if (keepBlankRows) {
      state.profile.forgetMeNot[state.fmnTab] = mapped;
    } else {
      state.profile.forgetMeNot[state.fmnTab] = mapped.filter((x) => {
        if (!x.label && x.value) droppedCount += 1;
        return Boolean(x.label);
      });
    }
    return { droppedCount };
  }

  /* ==================== CANDLELIGHT CINEMA ==================== */
  function openCinema(photoList = null) {
    const src = (photoList || getFilteredPhotos()).filter((ph) => !ph.isSealed);
    const list = src.length ? src : state.photos.filter((ph) => !ph.isSealed);
    if (!list.length) {
      showToast("先冲印几张合影，再来开启深夜烛光放映厅吧 ✦");
      return;
    }
    state.cinemaList = list;
    state.cinemaIdx = 0;
    state.cinemaPlaying = true;
    $("wn-cinema-overlay").hidden = false;
    document.body.style.overflow = "hidden";
    syncVisualOverlayPause();
    renderCinemaFrame();
    restartCinemaTimer();
  }

  function renderCinemaFrame() {
    const ph = state.cinemaList[state.cinemaIdx];
    if (!ph) return;
    $("wn-cinema-counter").textContent = `${String(state.cinemaIdx + 1).padStart(2, "0")} / ${String(state.cinemaList.length).padStart(2, "0")}`;
    const img = $("wn-cinema-img");
    const nextSrc = state.fullPhotoCache.get(ph.id) || ph.imageData || ph.thumbData;
    img.classList.add("is-fading");
    window.setTimeout(() => {
      if (state.cinemaList[state.cinemaIdx]?.id !== ph.id) return;
      img.src = nextSrc;
      img.className = `wn-cinema-img ${getLutClass(ph.filterStyle)}`;
    }, 150);
    $("wn-cinema-meta").textContent = `${ph.takenDate || ""}${ph.city ? ` · ${ph.city}` : ""}`;
    $("wn-cinema-caption").textContent = ph.caption || ph.title || "";
    const parts = [];
    if (ph.backNoteHim) parts.push(`${state.profile.him.name}：${ph.backNoteHim}`);
    if (ph.backNoteHer) parts.push(`${state.profile.her.name}：${ph.backNoteHer}`);
    $("wn-cinema-dual-sub").textContent = parts.join("   ·   ");
    $("wn-cinema-play-btn").textContent = state.cinemaPlaying ? "❚❚ 暂停" : "▶ 继续播放";

    if (!state.fullPhotoCache.has(ph.id)) {
      apiFetch(`/photos/${encodeURIComponent(ph.id)}`).then((r) => {
        if (r.ok && r.data?.photo?.imageData) {
          state.fullPhotoCache.set(ph.id, r.data.photo.imageData);
          if (state.cinemaList[state.cinemaIdx]?.id === ph.id) {
            img.src = r.data.photo.imageData;
          }
        }
      });
    }
  }

  function stepCinema(delta) {
    if (state.cinemaList.length < 2) return;
    state.cinemaIdx = (state.cinemaIdx + delta + state.cinemaList.length) % state.cinemaList.length;
    renderCinemaFrame();
    restartCinemaTimer();
  }

  function restartCinemaTimer() {
    if (state.cinemaTimer) window.clearInterval(state.cinemaTimer);
    if (!state.cinemaPlaying || state.cinemaList.length < 2) return;
    state.cinemaTimer = window.setInterval(() => {
      state.cinemaIdx = (state.cinemaIdx + 1) % state.cinemaList.length;
      renderCinemaFrame();
    }, 6200);
  }

  function closeCinema() {
    if (state.cinemaTimer) window.clearInterval(state.cinemaTimer);
    state.cinemaTimer = 0;
    DATA.CinemaAudio.stop();
    $("wn-cinema-sound-btn").textContent = "♫ 声景：静音";
    const cImg = $("wn-cinema-img");
    if (cImg) cImg.removeAttribute("src");
    $("wn-cinema-overlay").hidden = true;
    const anyModalOpen = [...document.querySelectorAll(".wn-modal, .kr-modal")].some((m) => !m.hidden);
    const storyOpen = !($("wn-story-cinema")?.hidden ?? true);
    if (!anyModalOpen && !storyOpen) document.body.style.overflow = "";
    syncVisualOverlayPause();
  }

  /* ==================== POSTCARD & 4-STRIP FILM PRINTER ==================== */
  function openPostcardModal(initialPhotoId = null) {
    const unsealed = state.photos.filter((ph) => !ph.isSealed);
    if (!unsealed.length) {
      showToast("先冲印至少一张照片，即可生成高清明信片与胶片四连拍");
      return;
    }
    state.pcSelectedIds = initialPhotoId ? [initialPhotoId] : [unsealed[0].id];
    $("wn-pc-quote").value = "";
    renderPostcardPicker();
    refreshPostcardCanvas();
    openModal("wn-postcard-modal");
  }

  function renderPostcardPicker() {
    const unsealed = state.photos.filter((ph) => !ph.isSealed);
    const maxPick = state.pcMode === "strip4" ? 4 : 1;
    $("wn-pc-pick-hint").textContent =
      state.pcMode === "strip4"
        ? `点选最多 4 张照片组成四连拍（已选 ${state.pcSelectedIds.length}/4）`
        : "点选 1 张照片印制博物馆明信片";

    const picker = $("wn-pc-picker");
    picker.innerHTML = unsealed
      .map((ph) => {
        const orderIdx = state.pcSelectedIds.indexOf(ph.id);
        return `
          <button type="button" class="wn-pc-pick-btn${orderIdx !== -1 ? " is-picked" : ""}" data-pc-id="${escapeHtml(ph.id)}" data-order="${orderIdx + 1}">
            <img src="${ph.thumbData}" alt="">
          </button>
        `;
      })
      .join("");
    picker.querySelectorAll("[data-pc-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.pcId;
        if (maxPick === 1) {
          state.pcSelectedIds = [id];
        } else {
          const i = state.pcSelectedIds.indexOf(id);
          if (i !== -1) state.pcSelectedIds.splice(i, 1);
          else if (state.pcSelectedIds.length < 4) state.pcSelectedIds.push(id);
        }
        renderPostcardPicker();
        refreshPostcardCanvas();
      });
    });
  }

  async function refreshPostcardCanvas() {
    const seq = ++state.pcRenderSeq;
    const selected = [];
    for (const id of state.pcSelectedIds) {
      const base = state.photos.find((ph) => ph.id === id);
      if (!base) continue;
      let full = state.fullPhotoCache.get(id);
      if (!full) {
        const res = await apiFetch(`/photos/${encodeURIComponent(id)}`);
        if (res.ok && res.data?.photo?.imageData) {
          full = res.data.photo.imageData;
          state.fullPhotoCache.set(id, full);
        }
      }
      selected.push({ ...base, imageData: full || base.thumbData });
    }
    if (seq !== state.pcRenderSeq) return;
    const togetherDays = state.profile?.startDate ? (daysBetween(state.profile.startDate, getBeijingToday()) ?? 0) + 1 : null;
    await DATA.renderPostcardCanvas($("wn-postcard-canvas"), {
      mode: state.pcMode,
      theme: state.pcTheme,
      photos: selected,
      quote: $("wn-pc-quote").value.trim(),
      profile: state.profile,
      togetherDays
    });
  }

  /* ==================== PLAYFUL EMOJI SHOWER + DATE/FOOD GACHA MACHINE ==================== */
  function spawnEmojiShower(emoji = "✨", count = 14) {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i += 1) {
      const span = document.createElement("span");
      span.className = "wn-emoji-rain";
      span.textContent = emoji;
      span.style.left = `${8 + Math.random() * 84}vw`;
      span.style.fontSize = `${1.25 + Math.random() * 0.95}rem`;
      span.style.animationDelay = `${Math.round(Math.random() * 340)}ms`;
      span.style.animationDuration = `${1100 + Math.round(Math.random() * 550)}ms`;
      frag.appendChild(span);
      window.setTimeout(() => span.remove(), 1900);
    }
    document.body.appendChild(frag);
  }

  const GACHA_POOLS = {
    food: [
      "🍜 刀削面", "🍲 潮汕牛肉火锅", "🍣 日料寿司", "🧋 芋泥波波奶茶",
      "🍗 韩式炸鸡", "🥟 手工小笼包", "🥘 寿喜烧", "🍢 深夜烧烤",
      "🍝 奶油意面", "🍧 芒果绵绵冰", "🌮 墨西哥塔可", "🍛 咖喱蛋包饭",
      "🥩 炭烤牛排", "🥗 轻食能量碗", "🍡 糖葫芦配板栗", "🦀 蟹黄拌面"
    ],
    play: [
      "🎬 同步看一部老电影", "🎧 语音一起散步 20 分钟", "🎨 互相画一幅简笔画头像",
      "📸 各自拍此刻的天空", "🎵 互相推 3 首私藏歌", "🏃 同步去运动间打卡",
      "☕ 云干杯喝同款饮品", "🎮 连麦下一盘五子棋", "📷 翻一张旧合影写背面",
      "💌 写一封 3 句话小情书", "🌅 明天互相早安打卡", "🎁 互相挑件 30 元小惊喜"
    ],
    travel: [
      "🏯 太原晋祠古风散步", "🌃 上海外滩吹晚风", "🌊 青岛海边看日落",
      "🍵 杭州西湖慢骑行", "🐼 成都吃火锅看熊猫", "🏝 厦门鼓浪屿听海",
      "🍁 南京梧桐大道漫步", "🌸 苏州平江路喝茶", "🏔 大理洱海自驾",
      "❄️ 哈尔滨看雪吃马迭尔", "🏮 重庆洪崖洞夜景", "🌅 舟山海岛看日出"
    ]
  };

  function openGachaModal() {
    let activeCat = "pocket";
    let spinning = false;

    const renderPocketModal = () => {
      const pocket = Array.isArray(state.cottageV2?.datePocket) ? state.cottageV2.datePocket : [];
      const todoPocket = pocket.filter((x) => !x.done);
      $("wn-simple-title").textContent = "🎲 下次见面愿望口袋";
      $("wn-simple-body").innerHTML = `
        <div class="wn-gacha-wrap">
          <form id="wn-dp-add-form" class="wn-dp-add-row">
            <input id="wn-dp-title" type="text" maxlength="50" placeholder="随手记一条下次想一起吃的店 / 电影 / 地方…" required>
            <button type="submit" class="wn-btn-primary wn-btn-sm">+ 放进口袋</button>
          </form>

          <div class="wn-mini-tabs wn-gacha-tabs" id="wn-gacha-tabs">
            <button type="button" class="wn-mini-tab ${activeCat === "pocket" ? "is-active" : ""}" data-gcat="pocket">💕 我们的口袋 (${todoPocket.length})</button>
            <button type="button" class="wn-mini-tab ${activeCat === "food" ? "is-active" : ""}" data-gcat="food">🍜 吃什么</button>
            <button type="button" class="wn-mini-tab ${activeCat === "play" ? "is-active" : ""}" data-gcat="play">🎬 一起玩</button>
            <button type="button" class="wn-mini-tab ${activeCat === "travel" ? "is-active" : ""}" data-gcat="travel">🗺 去哪玩</button>
          </div>

          <div class="wn-gacha-stage" id="wn-gacha-stage">
            <div class="wn-gacha-orb">🎲</div>
            <strong class="wn-gacha-result" id="wn-gacha-result">${todoPocket.length ? "从你们攒的愿望里随机抽一个" : "先往口袋塞一条，或直接摇灵感"}</strong>
          </div>

          <div class="wn-gacha-actions">
            <button type="button" class="wn-btn-primary wn-flex-1" id="wn-gacha-spin-btn">🎲 摇一颗</button>
          </div>

          ${
            pocket.length
              ? `<div class="wn-dp-list">
                   ${pocket
                     .slice(0, 14)
                     .map(
                       (item) => `
                     <div class="wn-dp-item${item.done ? " is-done" : ""}">
                       <button type="button" class="wn-dp-check" data-dp-toggle="${escapeHtml(item.id)}" data-dp-done="${item.done ? "1" : "0"}">${item.done ? "✓" : "○"}</button>
                       <span class="wn-dp-txt">${escapeHtml(item.title)}</span>
                       <button type="button" class="wn-dp-del" data-dp-del="${escapeHtml(item.id)}" aria-label="删除">×</button>
                     </div>`
                     )
                     .join("")}
                 </div>`
              : ""
          }
        </div>
      `;

      const resultEl = $("wn-gacha-result");
      const stageEl = $("wn-gacha-stage");
      const spinBtn = $("wn-gacha-spin-btn");

      let dpAddSubmitting = false;
      $("wn-dp-add-form")?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        if (dpAddSubmitting) return;
        const inp = $("wn-dp-title");
        const title = (inp?.value || "").trim();
        if (!title) return;
        const submitBtn = ev.currentTarget.querySelector('button[type="submit"]');
        dpAddSubmitting = true;
        if (submitBtn) submitBtn.disabled = true;
        try {
          const r = await apiFetch("/date-pocket", {
            method: "POST",
            body: JSON.stringify({ title, cat: activeCat === "pocket" ? "date" : activeCat })
          });
          if (r.ok && r.data?.cottageV2) {
            state.cottageV2 = r.data.cottageV2;
            activeCat = "pocket";
            showToast("✦ 已放进你们的愿望口袋", 1600);
            renderPocketModal();
          }
        } finally {
          dpAddSubmitting = false;
          if (submitBtn && submitBtn.isConnected) submitBtn.disabled = false;
        }
      });

      document.querySelectorAll("#wn-gacha-tabs button").forEach((b) => {
        b.addEventListener("click", () => {
          if (spinning) return;
          activeCat = b.dataset.gcat;
          document.querySelectorAll("#wn-gacha-tabs button").forEach((x) => x.classList.toggle("is-active", x === b));
          resultEl.textContent = activeCat === "pocket" && todoPocket.length ? "从你们攒的愿望里随机抽一个" : "点一下，摇出灵感";
        });
      });

      document.querySelectorAll("[data-dp-toggle]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.dataset.dpToggle;
          const nextDone = btn.dataset.dpDone !== "1";
          const r = await apiFetch(`/date-pocket/${encodeURIComponent(id)}`, {
            method: "PUT",
            body: JSON.stringify({ done: nextDone })
          });
          if (r.ok && r.data?.cottageV2) {
            state.cottageV2 = r.data.cottageV2;
            if (nextDone) spawnEmojiShower("✨", 12);
            renderPocketModal();
          }
        });
      });

      document.querySelectorAll("[data-dp-del]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.dataset.dpDel;
          const r = await apiFetch(`/date-pocket/${encodeURIComponent(id)}`, { method: "DELETE" });
          if (r.ok && r.data?.cottageV2) {
            state.cottageV2 = r.data.cottageV2;
            renderPocketModal();
          }
        });
      });

      spinBtn?.addEventListener("click", () => {
        if (spinning) return;
        spinning = true;
        stageEl.classList.add("is-spinning");
        spinBtn.disabled = true;
        const pocketPool = todoPocket.map((x) => x.title);
        const pool = activeCat === "pocket" && pocketPool.length ? pocketPool : (GACHA_POOLS[activeCat] || GACHA_POOLS.food);
        let step = 0;
        const totalSteps = 16;
        const runStep = () => {
          if ($("wn-simple-modal")?.hidden || !resultEl.isConnected) {
            spinning = false;
            return;
          }
          const item = pool[Math.floor(Math.random() * pool.length)];
          resultEl.textContent = item;
          step += 1;
          if (step < totalSteps) {
            const delay = 45 + step * step * 1.4;
            window.setTimeout(runStep, delay);
          } else {
            spinning = false;
            spinBtn.disabled = false;
            stageEl.classList.remove("is-spinning");
            stageEl.classList.remove("is-pop");
            void stageEl.offsetWidth;
            stageEl.classList.add("is-pop");
            playKeyholeUnlockChord();
            if (navigator.vibrate) try { navigator.vibrate([14, 24, 18]); } catch {}
            spawnEmojiShower(item.split(" ")[0] || "✨", 12);
          }
        };
        runStep();
      });
    };

    renderPocketModal();
    openModal("wn-simple-modal");
  }

  /* ==================== SIMPLE QUICK MODAL (STATUS / NEW WISH) ==================== */
  function openStatusModal() {
    const isHer = state.viewer.role === "her";
    const cur = isHer ? state.profile?.her : state.profile?.him;
    const presets = isHer
      ? [
          ["🌷", "好好生活中", "🌷 好好生活"],
          ["🍵", "泡杯热茶歇口气", "🍵 歇口气"],
          ["🍜", "正在干饭中", "🍜 干饭中"],
          ["🌧", "突然很想你", "🌧 很想你"],
          ["🌙", "准备睡觉啦", "🌙 晚安"]
        ]
      : [
          ["☕", "搬砖也在想你", "☕ 搬砖中"],
          ["🚇", "刚下班回家", "🚇 刚下班"],
          ["🍜", "正在干饭中", "🍜 干饭中"],
          ["🌧", "突然很想你", "🌧 很想你"],
          ["🌙", "准备睡觉啦", "🌙 晚安"]
        ];
    $("wn-simple-title").textContent = "更新状态";
    $("wn-simple-body").innerHTML = `
      <form id="wn-quick-status-form" class="wn-form-stack">
        <div class="wn-pill-choices" id="wn-status-presets">
          ${presets.map(([ico, txt, lbl]) => `<button type="button" data-st="${ico}|${txt}">${lbl}</button>`).join("")}
        </div>
        <div class="wn-field-row-2" style="grid-template-columns:76px 1fr;">
          <label class="wn-field"><span>图标</span><input id="wn-qs-emoji" type="text" maxlength="6" value="${escapeHtml(cur?.emoji || "✦")}"></label>
          <label class="wn-field"><span>自定义</span><input id="wn-qs-text" type="text" maxlength="80" value="${escapeHtml(cur?.status || "")}" placeholder="写一句…" required></label>
        </div>
        <div class="wn-modal-foot">
          <button type="button" class="wn-ghost-btn" data-close-modal="wn-simple-modal">取消</button>
          <button type="submit" class="wn-btn-primary">同步 ✦</button>
        </div>
      </form>
    `;
    let statusSubmitting = false;
    const syncStatus = async (emoji, text) => {
      if (statusSubmitting) return;
      statusSubmitting = true;
      const formEl = $("wn-quick-status-form");
      const btns = formEl ? [...formEl.querySelectorAll("button")] : [];
      btns.forEach((b) => { b.disabled = true; });
      try {
        const res = await apiFetch("/status", {
          method: "PUT",
          body: JSON.stringify({ emoji, status: text })
        });
        if (res.ok && res.data?.profile) {
          state.profile = res.data.profile;
          renderNowView();
          closeModal("wn-simple-modal");
          spawnEmojiShower(emoji || "✦", 10);
          showToast(`${emoji} ${text}`, 1800);
        }
      } finally {
        statusSubmitting = false;
        btns.forEach((b) => { if (b.isConnected) b.disabled = false; });
      }
    };
    // 1-Tap Instant Sync on Preset Chips (Zero Extra Confirm Tap!)
    document.querySelectorAll("#wn-status-presets button").forEach((b) => {
      b.addEventListener("click", () => {
        const [em, tx] = b.dataset.st.split("|");
        syncStatus(em, tx);
      });
    });
    $("wn-quick-status-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      await syncStatus($("wn-qs-emoji").value.trim(), $("wn-qs-text").value.trim());
    });
    openModal("wn-simple-modal");
  }

  function openNewWishModal(existingWish = null) {
    const isEdit = Boolean(existingWish && existingWish.id);
    const curCat = existingWish?.category || "reunion";
    $("wn-simple-title").textContent = isEdit ? "修改这件小心愿" : "添一件想一起做的小事";
    $("wn-simple-body").innerHTML = `
      <form id="wn-quick-wish-form" class="wn-form-stack">
        <label class="wn-field">
          <span>小心愿</span>
          <input id="wn-qw-title" type="text" maxlength="120" value="${escapeHtml(existingWish?.title || "")}" placeholder="比如：一起去大同看悬空寺、冬天一起堆雪人…" required>
        </label>
        <label class="wn-field">
          <span>分类</span>
          <select id="wn-qw-cat">
            <option value="reunion" ${curCat === "reunion" ? "selected" : ""}>见面必做</option>
            <option value="remote" ${curCat === "remote" ? "selected" : ""}>异地也能做</option>
            <option value="travel" ${curCat === "travel" ? "selected" : ""}>山海旅行</option>
            <option value="food" ${curCat === "food" ? "selected" : ""}>一起吃顿好的</option>
            <option value="life" ${curCat === "life" ? "selected" : ""}>未来小家</option>
          </select>
        </label>
        <div class="wn-modal-foot">
          <button type="button" class="wn-ghost-btn" data-close-modal="wn-simple-modal">取消</button>
          <button type="submit" class="wn-btn-primary">${isEdit ? "保存修改 ✦" : "收入心愿清单 ✦"}</button>
        </div>
      </form>
    `;
    let wishSubmitting = false;
    $("wn-quick-wish-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (wishSubmitting) return;
      const title = $("wn-qw-title").value.trim();
      const category = $("wn-qw-cat").value;
      if (!title) return;
      const submitBtn = ev.currentTarget.querySelector('button[type="submit"]');
      wishSubmitting = true;
      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await apiFetch(isEdit ? `/wishes/${encodeURIComponent(existingWish.id)}` : "/wishes", {
          method: isEdit ? "PUT" : "POST",
          body: JSON.stringify({ title, category })
        });
        if (res.ok && res.data?.wish) {
          if (isEdit) {
            const idx = state.wishes.findIndex((x) => x.id === existingWish.id);
            if (idx !== -1) state.wishes[idx] = res.data.wish;
          } else {
            state.wishes.unshift(res.data.wish);
          }
          renderFootprintsView();
          closeModal("wn-simple-modal");
          showToast(isEdit ? "✦ 已更新这条小心愿" : "已加入你们的心愿清单 ✦");
        }
      } finally {
        wishSubmitting = false;
        if (submitBtn && submitBtn.isConnected) submitBtn.disabled = false;
      }
    });
    openModal("wn-simple-modal");
  }

  function openAnniversaryCalendar() {
    if (!state.profile || !window.WithNanaDelight?.openMilestonesModal) {
      openSettingsModal();
      return;
    }
    window.WithNanaDelight.openMilestonesModal({
      profile: state.profile,
      today: getBeijingToday(),
      openModal,
      closeModal,
      showToast,
      onOpenSettings: () => {
        closeModal("wn-simple-modal");
        openSettingsModal();
      },
      onSaveMilestones: async (nextList) => {
        const res = await apiFetch("/profile", {
          method: "PUT",
          body: JSON.stringify({ milestones: nextList })
        });
        if (res.ok && res.data?.profile) {
          state.profile = res.data.profile;
          renderNowView();
          return state.profile;
        }
        showToast(res.data?.error || "保存失败，请稍后重试");
        return null;
      }
    });
  }

  function openSettingsModal() {
    const p = state.profile;
    if (!p) return;
    $("wn-set-title").value = p.siteTitle || "";
    $("wn-set-start").value = p.startDate || "";
    $("wn-set-him-name").value = p.him.name || "";
    $("wn-set-him-city").value = p.him.city || "";
    $("wn-set-her-name").value = p.her.name || "";
    $("wn-set-her-city").value = p.her.city || "";
    $("wn-partner-key-status").textContent = p.hasPartnerPassphrase ? "✦ 已开启恋爱密语" : "尚未设置恋爱密语";
    $("wn-new-partner-pass").value = "";
    $("wn-invite-output").hidden = true;
    openModal("wn-settings-modal");
    window.WithNanaSecurity?.renderSecurityCenterInto?.($("wn-security-center-slot"), {
      names: { him: p.him.name || "振国", her: p.her.name || "娜娜" },
      onToast: (m) => showToast(m, 2600),
      onPasskeyChanged: (d) => {
        if (state.viewer) state.viewer.myPasskeyCount = Number(d?.myPasskeyCount || 1);
        syncPasskeyNudgeUi();
      }
    });
  }

  /* ==================== EVENT BINDINGS ==================== */
  function bindEvents() {
    // Populate city datalist
    const dl = $("wn-city-datalist");
    if (dl) {
      dl.innerHTML = DATA.CITY_ATLAS.map((c) => `<option value="${c.name}"></option>`).join("");
    }

    // Theme toggles
    const toggleTheme = () => applyTheme(document.body.classList.contains("is-candlelight") ? "light" : "dark");
    $("wn-auth-theme-btn")?.addEventListener("click", toggleTheme);
    $("wn-theme-toggle-btn")?.addEventListener("click", toggleTheme);

    // Password visibility toggles
    document.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const inp = $(btn.dataset.togglePw);
        if (!inp) return;
        const show = inp.type === "password";
        inp.type = show ? "text" : "password";
        btn.textContent = show ? "隐藏" : "显示";
      });
    });

    // Romantic 4-digit keyhole numpad + keyboard + paste
    $("wn-numpad")?.addEventListener("click", (ev) => {
      const btn = ev.target.closest(".wn-num-key");
      if (!btn) return;
      if (btn.dataset.num) {
        pushPinDigit(btn.dataset.num);
      } else if (btn.dataset.numAction === "backspace") {
        popPinDigit();
      } else if (btn.dataset.numAction === "clear") {
        resetPinInput(true);
      }
    });

    document.addEventListener("keydown", (ev) => {
      const gate = $("wn-auth-gate");
      if (!gate || gate.hidden || !pinState.tokenLoginEnabled || pinState.altOpen) return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (/^[0-9]$/.test(ev.key)) {
        ev.preventDefault();
        flashNumpadKey(ev.key);
        pushPinDigit(ev.key);
      } else if (ev.key === "Backspace") {
        ev.preventDefault();
        popPinDigit();
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        resetPinInput(true);
      }
    });

    document.addEventListener("paste", (ev) => {
      const gate = $("wn-auth-gate");
      if (!gate || gate.hidden || !pinState.tokenLoginEnabled || pinState.altOpen || pinState.busy) return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const raw = (ev.clipboardData?.getData("text") || "").replace(/\D/g, "").slice(0, 4);
      if (raw.length === 4) {
        ev.preventDefault();
        pinState.digits = raw;
        pinState.busy = true;
        renderPinSlots("idle");
        playKeyholeChime(3);
        window.setTimeout(() => submitPinToken(raw), 110);
      }
    });

    // Toggle secondary legacy / owner login panel
    $("wn-alt-auth-toggle")?.addEventListener("click", () => {
      setAltAuthOpen(!pinState.altOpen);
    });

    // Auth mode tabs
    document.querySelectorAll("[data-auth-mode]").forEach((btn) => {
      btn.addEventListener("click", () => setAuthTab(btn.dataset.authMode));
    });

    // Face ID / Passkey Hero Unlock + One-Tap Onboarding Bind
    $("wn-passkey-login-btn")?.addEventListener("click", async () => {
      const btn = $("wn-passkey-login-btn");
      if (!btn || !window.WithNanaSecurity) return;
      showAuthBanner("");
      btn.disabled = true;
      const oldHtml = btn.innerHTML;
      btn.textContent = "等待面容 ID 验证…";
      try {
        const res = await window.WithNanaSecurity.loginWithPasskey();
        if (!res.ok || !res.data?.ok) {
          showAuthBanner(res.error || res.data?.error || "面容 ID 解锁未通过，请重试");
          return;
        }
        playKeyholeUnlockChord();
        try { navigator.vibrate?.(18); } catch {}
        window.SanctuarySSO?.broadcastLogin?.();
        await playWelcomeAndBoot({
          role: res.data.role,
          displayName: res.data.displayName,
          sessionDays: res.data.sessionDays || 30
        });
      } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
      }
    });

    $("wn-nudge-bind-btn")?.addEventListener("click", async () => {
      const btn = $("wn-nudge-bind-btn");
      if (!btn || !window.WithNanaSecurity) return;
      btn.disabled = true;
      btn.textContent = "面容验证中…";
      const r = await window.WithNanaSecurity.registerPasskey();
      if (r.ok) {
        if (state.viewer) state.viewer.myPasskeyCount = Number(r.data?.myPasskeyCount || 1);
        syncPasskeyNudgeUi();
        showToast("✦ iPhone 面容 ID 绑定成功！暖居与运动间通用，0.3 秒刷脸即进", 3200);
      } else {
        btn.disabled = false;
        btn.textContent = "立即绑定";
        showToast(r.error || "绑定未完成，请重试");
      }
    });

    $("wn-nudge-dismiss-btn")?.addEventListener("click", () => {
      try {
        sessionStorage.setItem("wn-pk-nudge-dismissed", "1");
        localStorage.setItem("wn-pk-nudge-dismissed-until", String(Date.now() + 14 * 86400 * 1000));
      } catch {}
      const el = $("wn-passkey-nudge");
      if (el) el.hidden = true;
    });

    // Partner passphrase login
    $("wn-partner-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const pass = $("wn-partner-pass").value.trim();
      if (!pass) return;
      showAuthBanner("");
      const res = await apiFetch("/auth/partner-login", {
        method: "POST",
        body: JSON.stringify({ passphrase: pass })
      });
      if (!res.ok) {
        showAuthBanner(res.data?.error || "密语校验未通过，请重试");
        return;
      }
      $("wn-partner-pass").value = "";
      playKeyholeUnlockChord();
      window.SanctuarySSO?.broadcastLogin?.();
      await playWelcomeAndBoot({ role: "her", displayName: "娜娜", sessionDays: res.data?.sessionDays || 30 });
    });

    // Owner login
    $("wn-owner-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      showAuthBanner("");
      const res = await apiFetch(OWNER_LOGIN_URL, {
        method: "POST",
        body: JSON.stringify({
          username: $("wn-owner-user").value.trim(),
          password: $("wn-owner-pass").value,
          remember: true
        })
      });
      if (!res.ok) {
        showAuthBanner(res.data?.error || "账号或密码不正确");
        return;
      }
      $("wn-owner-pass").value = "";
      playKeyholeUnlockChord();
      window.SanctuarySSO?.broadcastLogin?.();
      await playWelcomeAndBoot({ role: "him", displayName: "王振国", sessionDays: 30 });
    });

    // Logout
    $("wn-logout-btn")?.addEventListener("click", async () => {
      const hadJournalSso = Boolean(state.viewer.hasJournalSso);
      await apiFetch("/auth/logout", { method: "POST" });
      if (hadJournalSso) {
        await apiFetch(OWNER_LOGOUT_URL, { method: "POST" });
      }
      try { window.SanctuarySSO?.broadcastLogout?.(); } catch {}
      performLocalLogoutCleanup();
      showToast("已安全退出千里暖居");
    });

    // Lazy-Loaded Wedding Keepsake Suite (0 KB initial boot cost — loads strictly on demand!)
    async function fetchFullPhoto(photoId) {
      if (!photoId) return "";
      const cached = state.fullPhotoCache.get(photoId);
      if (cached) return cached;
      const res = await apiFetch(`/photos/${encodeURIComponent(photoId)}`);
      const imgData = res.ok ? res.data?.photo?.imageData || "" : "";
      if (imgData) state.fullPhotoCache.set(photoId, imgData);
      return imgData;
    }

    let weddingSuite = null;
    async function ensureWeddingSuite() {
      if (weddingSuite) return weddingSuite;
      if (typeof window.WithNanaWeddingSuite !== "function") {
        await loadScriptOnce("withnana-wedding.js?v=20270101d", { fetchPriority: "low" });
      }
      if (typeof window.WithNanaWeddingSuite === "function") {
        weddingSuite = new window.WithNanaWeddingSuite({
          getState: () => state,
          openModal,
          closeModal,
          showToast,
          getPhotoThumbSrc,
          fetchFullPhoto,
          onOverlayToggle: syncVisualOverlayPause
        });
      }
      return weddingSuite;
    }
    $("wn-wedding-suite-btn")?.addEventListener("click", async () => {
      const ws = await ensureWeddingSuite();
      ws?.openKeepsakeStudio?.();
    });

    // Mobile More Tools Bottom Sheet
    $("wn-mob-more-btn")?.addEventListener("click", () => openModal("wn-mob-more-sheet"));
    document.querySelectorAll("[data-mob-act]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        closeModal("wn-mob-more-sheet");
        const act = btn.dataset.mobAct;
        if (act === "milestones") openAnniversaryCalendar();
        else if (act === "festival") cottage?.openFestivalDecorModal?.();
        else if (act === "letters") switchTab("letters");
        else if (act === "upload") openQuickPhotoSheet();
        else if (act === "wedding") {
          const ws = await ensureWeddingSuite();
          ws?.openKeepsakeStudio?.();
        }
        else if (act === "postcard") $("wn-postcard-btn")?.click();
        else if (act === "cinema") {
          const ws = await ensureWeddingSuite();
          if (ws) ws.openStoryCinema();
          else $("wn-cinema-trigger-btn")?.click();
        }
        else if (act === "geo-sync") syncMyGeolocation(false);
        else if (act === "pwa-guide") window.WithNanaDelight?.openPwaInstallGuideModal?.({ openModal, closeModal });
        else if (act === "settings") openSettingsModal();
        else if (act === "logout") $("wn-logout-btn")?.click();
      });
    });

    // Keep Forget-Me-Not open on wide desktop, collapsed by default on mobile/tablet
    const fmnFold = $("wn-fmn-fold");
    if (fmnFold && window.innerWidth > 960) fmnFold.open = true;

    // Tab navigation + Center "+" Quick Photo Upload Hub + Letters Back Navigation
    document.querySelectorAll("[data-wn-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.wnTab));
    });
    document.querySelectorAll("[data-wn-jump]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.wnJump));
    });
    $("wn-brand-home")?.addEventListener("click", () => switchTab("now"));
    $("wn-letters-back-btn")?.addEventListener("click", () => switchTab(state.prevMainTab || "now"));

    document.querySelectorAll("[data-quick-photo-trigger]").forEach((btn) => {
      btn.addEventListener("click", () => openQuickPhotoSheet());
    });
    document.querySelectorAll("[data-qp-mode]").forEach((btn) => {
      btn.addEventListener("click", () => setQuickHubMode(btn.dataset.qpMode));
    });
    document.querySelectorAll("[data-qpr-preset]").forEach((btn) => {
      btn.addEventListener("click", () => applyQuickReunionPreset(btn.dataset.qprPreset));
    });
    $("wn-qp-batch-btn")?.addEventListener("click", () => $("wn-qp-batch-input")?.click());
    $("wn-qp-batch-input")?.addEventListener("change", (ev) => {
      runQuickPhotoBatchUpload(ev.target.files);
      ev.target.value = "";
    });
    $("wn-qp-darkroom-btn")?.addEventListener("click", () => {
      const city = ($("wn-qp-city")?.value || "").trim();
      const reunionId = $("wn-qp-reunion")?.value || "";
      closeModal("wn-quick-photo-sheet");
      openUploadModal({ city, reunionId });
    });
    $("wn-qpr-full-btn")?.addEventListener("click", () => {
      const toCity = ($("wn-qpr-to")?.value || "").trim();
      const startDate = $("wn-qpr-start")?.value || "";
      const endDate = $("wn-qpr-end")?.value || "";
      const status = $("wn-qpr-status")?.value || "planned";
      const title = ($("wn-qpr-title")?.value || "").trim();
      closeModal("wn-quick-photo-sheet");
      openReunionModal(null, { city: toCity, startDate, endDate, status, title });
    });
    $("wn-qp-panel-reunion")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const btn = $("wn-qpr-submit-btn");
      const fromCity = ($("wn-qpr-from")?.value || "").trim() || (state.profile?.him?.city || "上海");
      const toCity = ($("wn-qpr-to")?.value || "").trim() || (state.profile?.her?.city || "太原");
      const title = ($("wn-qpr-title")?.value || "").trim() || `${fromCity}→${toCity} 相聚`;
      const startDate = $("wn-qpr-start")?.value || getBeijingToday();
      const endDate = $("wn-qpr-end")?.value || startDate;
      const transport = $("wn-qpr-transport")?.value || "train";
      const status = $("wn-qpr-status")?.value || "planned";
      const traveler = $("wn-qpr-traveler")?.value || "him";
      const toGeo = DATA.lookupCityCoords(toCity);
      const fromGeo = DATA.lookupCityCoords(fromCity);
      const maxEp = state.reunions.reduce((m, r) => Math.max(m, Number(r.episodeNum) || 0), 0);
      let distanceKm = Number(state.profile?.distanceKm) || 1089;
      if (fromGeo && toGeo && typeof DATA.haversineKm === "function") {
        distanceKm = Math.round(DATA.haversineKm(fromGeo.lat, fromGeo.lon, toGeo.lat, toGeo.lon));
      }
      if (btn) btn.disabled = true;
      try {
        const res = await apiFetch("/reunions", {
          method: "POST",
          body: JSON.stringify({
            episodeNum: maxEp + 1,
            title,
            status,
            startDate,
            endDate,
            city: toCity,
            cityLat: toGeo?.lat ?? null,
            cityLon: toGeo?.lon ?? null,
            fromCity,
            toCity,
            traveler,
            transport,
            ticketNo: "",
            distanceKm,
            highlights: [],
            noteHim: "",
            noteHer: ""
          })
        });
        if (!res.ok || !res.data?.reunion) {
          showToast(res.data?.error || "保存相聚失败");
          return;
        }
        state.reunions.unshift(res.data.reunion);
        if (res.data.home) state.home = res.data.home;
        if (res.data.souvenirs) state.souvenirs = res.data.souvenirs;
        if (status !== "planned") await ensureCityFootprintLit(toCity);
        saveSwrBootSnapshot({ ok: true, ...state });
        closeModal("wn-quick-photo-sheet");
        invalidateTabs("now", "reunions", "gallery", "footprints");
        cottage?.syncState?.(false);
        realMap?.renderData?.();
        spawnEmojiShower(transport === "flight" ? "✈️" : transport === "car" ? "🚗" : "🚄", 10);
        showToast(
          status === "planned"
            ? `🎫 已预约「${title}」· 首页倒计时与足迹地图动效已同步点亮 ✦`
            : `🎫 「${title}」已收入相聚卷宗并同步至足迹与影壁 ✦`,
          3000
        );
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    // Delegated modal close handler (works for both static & dynamically rendered modals!)
    document.addEventListener("click", (ev) => {
      const closer = ev.target?.closest?.("[data-close-modal]");
      if (closer) closeModal(closer.dataset.closeModal);
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        if (!$("wn-cinema-overlay").hidden) {
          closeCinema();
          return;
        }
        const openModals = [...document.querySelectorAll(".wn-modal")].filter((m) => !m.hidden);
        if (openModals.length) closeModal(openModals[openModals.length - 1].id);
        return;
      }
      const activeTag = document.activeElement?.tagName;
      if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") return;

      if (!$("wn-cinema-overlay").hidden) {
        if (ev.key === "ArrowLeft") { ev.preventDefault(); stepCinema(-1); }
        else if (ev.key === "ArrowRight") { ev.preventDefault(); stepCinema(1); }
        else if (ev.key === " ") {
          ev.preventDefault();
          state.cinemaPlaying = !state.cinemaPlaying;
          $("wn-cinema-play-btn").textContent = state.cinemaPlaying ? "❚❚ 暂停" : "▶ 继续播放";
          restartCinemaTimer();
        }
        return;
      }

      if (!$("wn-lightbox-modal").hidden && !state.lightboxEditing) {
        if (ev.key === "ArrowLeft" && state.lightboxList.length > 1) {
          state.lightboxIndex = (state.lightboxIndex - 1 + state.lightboxList.length) % state.lightboxList.length;
          state.lightboxFlipped = false;
          renderLightboxCurrent();
        } else if (ev.key === "ArrowRight" && state.lightboxList.length > 1) {
          state.lightboxIndex = (state.lightboxIndex + 1) % state.lightboxList.length;
          state.lightboxFlipped = false;
          renderLightboxCurrent();
        } else if (ev.key.toLowerCase() === "f") {
          state.lightboxFlipped = !state.lightboxFlipped;
          renderLightboxCurrent();
        }
      }
    });

    // Daily Dual-City Mood Check-In Pills
    document.querySelectorAll("#wn-mood-pills .wn-mood-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const [mood, note] = (btn.dataset.mood || "☀️|今日份晴朗开心").split("|");
        btn.disabled = true;
        const res = await apiFetch("/home/checkin", {
          method: "POST",
          body: JSON.stringify({ mood, note })
        });
        btn.disabled = false;
        if (!res.ok) {
          showToast(res.data?.error || "签到失败，请稍后重试");
          return;
        }
        if (res.data.cottageV2) state.cottageV2 = res.data.cottageV2;
        if (res.data.profile) state.profile = res.data.profile;
        if (res.data.home) state.home = res.data.home;
        if (res.data.petLogs) state.petLogs = res.data.petLogs;
        renderNowView();
        if (res.data.justCompletedBoth) {
          cottage?.triggerShootingStar?.(state.viewer.role);
          showToast(`✦ 双城默契签到达成！连续 ${state.cottageV2?.dailyCheckin?.streak || 1} 天 · 暖意 +20`, 3000);
        } else {
          showToast(`${mood} 已记录今日心情并同步双城卡片 ✦`, 2200);
        }
      });
    });

    // Now view actions
    $("now-together-card")?.addEventListener("click", openAnniversaryCalendar);
    $("wn-milestones-btn")?.addEventListener("click", openAnniversaryCalendar);
    $("now-countdown-card")?.addEventListener("click", () => {
      const next = getActiveOrNextReunion();
      if (next.reunion && next.mode !== "none") openReunionDossier(next.reunion.id);
      else openReunionModal(null);
    });
    $("wn-heartbeat-btn")?.addEventListener("click", async () => {
      const btn = $("wn-heartbeat-btn");
      btn.classList.remove("is-pulsing");
      void btn.offsetWidth;
      btn.classList.add("is-pulsing");
      if (cottage && cottage.mounted) {
        cottage.triggerShootingStar(state.viewer.role);
      }
      const res = await apiFetch("/heartbeat", { method: "POST" });
      if (res.ok && res.data?.profile) {
        state.profile = res.data.profile;
        if (res.data.home) state.home = res.data.home;
        renderNowView();
        const other = state.viewer.role === "him" ? state.profile.her.name : state.profile.him.name;
        showToast(`✦ 一颗思念流星已划过夜空飞向 ${other}！小屋暖意 +8`, 2800);
      }
    });
    $("wn-edit-status-btn")?.addEventListener("click", openStatusModal);
    $("now-him-status")?.addEventListener("click", () => { if (state.viewer?.role === "him") openStatusModal(); });
    $("now-her-status")?.addEventListener("click", () => { if (state.viewer?.role === "her") openStatusModal(); });
    $("now-him-city")?.addEventListener("click", () => { if (state.viewer?.role === "him") syncMyGeolocation(false); });
    $("now-her-city")?.addEventListener("click", () => { if (state.viewer?.role === "her") syncMyGeolocation(false); });
    $("now-care-tip")?.addEventListener("click", () => {
      if ($("now-care-tip")?.dataset.careAct === "period") {
        cottage?.openCupsModal?.("period");
      }
    });
    $("wn-sync-geo-btn")?.addEventListener("click", () => syncMyGeolocation(false));
    $("wn-settings-pwa-btn")?.addEventListener("click", () => {
      closeModal("wn-settings-modal");
      window.WithNanaDelight?.openPwaInstallGuideModal?.({ openModal, closeModal });
    });
    $("wn-together-toggle-btn")?.addEventListener("click", () => {
      if (!window.WithNanaDelight) return;
      const cur = window.WithNanaDelight.isManualTogetherOn();
      window.WithNanaDelight.setManualTogether(!cur);
      renderNowView();
      cottage?.syncState?.(false);
      if (!cur) {
        window.WithNanaDelight.triggerCelebrationPetals();
        showToast("💕 已开启同城相聚 0 km 模式，好好享受见面时光 ✦", 2600);
      } else {
        showToast("已恢复双城实时距离显示");
      }
    });
    $("wn-si-play-btn")?.addEventListener("click", (ev) => {
      const btn = ev.currentTarget;
      const audio = btn?.dataset.audioData;
      if (audio) window.WithNanaDelight?.playSignalAudio?.(audio, btn);
    });
    $("wn-voice-signal-btn")?.addEventListener("click", () => {
      window.WithNanaDelight?.openVoiceRecorderModal?.({
        openModal,
        closeModal,
        showToast,
        onSend: async (audioData, audioDuration) => {
          await sendCoupleSignal("voice", "🎙️", `发来一条 ${audioDuration}" 语音悄悄话`, "", { audioData, audioDuration });
        }
      });
    });
    document.querySelectorAll("#wn-back-stickers [data-back-sticker]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const text = btn.dataset.backSticker || "";
        const inp = state.viewer.role === "him" ? $("wn-back-him-input") : $("wn-back-her-input");
        if (!inp || !text) return;
        inp.value = inp.value.trim() ? `${inp.value.trim()} ${text}` : text;
        inp.focus();
      });
    });
    const pwaTile = $("wn-mob-pwa-tile");
    if (pwaTile && window.WithNanaSecurity?.isStandalonePwa?.()) pwaTile.hidden = true;
    const pwaSetBtn = $("wn-settings-pwa-btn");
    if (pwaSetBtn && window.WithNanaSecurity?.isStandalonePwa?.()) pwaSetBtn.hidden = true;
    $("wn-si-reply-btn")?.addEventListener("click", () => {
      const btn = $("wn-si-reply-btn");
      sendCoupleSignal(
        btn?.dataset.replyKind || "kiss",
        btn?.dataset.replyEmoji || "😘",
        btn?.dataset.replyText || "也回亲你一口",
        btn?.dataset.replyToId || ""
      );
    });
    $("wn-si-ack-btn")?.addEventListener("click", () => ackPartnerSignals());
    $("wn-custom-signal-btn")?.addEventListener("click", openCustomSignalModal);

    // Persistent Couple Signal Dock (Instant Emoji Rain + Dynamic Island Delivery!)
    document.querySelectorAll("#wn-poke-strip [data-signal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [kind, emoji, text] = (btn.dataset.signal || "miss|💭|此刻很想你").split("|");
        sendCoupleSignal(kind, emoji, text);
      });
    });

    // Sky Fireworks Button (Smart Day vs Night!) + Date/Food Gacha Machine
    $("wn-firework-btn")?.addEventListener("click", async () => {
      const lp = typeof window.WithNanaResolveSolar === "function" ? window.WithNanaResolveSolar(state.twinWeather?.him).phase : "day";
      const rp = typeof window.WithNanaResolveSolar === "function" ? window.WithNanaResolveSolar(state.twinWeather?.her).phase : "day";
      const isNightNow = lp === "night" || rp === "night" || lp === "dusk" || rp === "dusk";
      if (isNightNow) {
        cottage?.triggerSkyFireworks?.();
        spawnEmojiShower("🎇", 12);
        showToast("🎇 跨城烟花已在夜空绽放 ✦", 1800);
      } else {
        cottage?.triggerShootingStar?.(state.viewer.role);
        spawnEmojiShower("✨", 14);
        showToast("✨ 已向对方洒下一捧日光星芒 ✦", 1800);
      }
      const res = await apiFetch("/heartbeat", { method: "POST" });
      if (res.ok && res.data?.profile) {
        state.profile = res.data.profile;
        if (res.data.home) state.home = res.data.home;
        renderNowView();
      }
    });
    $("wn-gacha-open-btn")?.addEventListener("click", openGachaModal);

    // 1-Tap Upload Sticker Chips, Reunion Route Presets & Letter Starters
    document.querySelectorAll("#wn-up-quick-chips [data-up-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [cap, tag] = (btn.dataset.upChip || "").split("|");
        if ($("wn-up-caption")) {
          $("wn-up-caption").value = cap;
          $("wn-preview-caption-live").textContent = cap;
        }
        if ($("wn-up-tags") && tag) $("wn-up-tags").value = tag;
      });
    });
    document.querySelectorAll("#wn-reu-presets [data-reu-pre]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [from, to, km, trav, trans, title] = (btn.dataset.reuPre || "").split("|");
        if ($("wn-reu-from")) $("wn-reu-from").value = from;
        if ($("wn-reu-to")) $("wn-reu-to").value = to;
        if ($("wn-reu-km")) $("wn-reu-km").value = km;
        if ($("wn-reu-traveler")) $("wn-reu-traveler").value = trav;
        if ($("wn-reu-transport")) $("wn-reu-transport").value = trans;
        if ($("wn-reu-title") && !$("wn-reu-title").value.trim()) $("wn-reu-title").value = title;
      });
    });
    document.querySelectorAll("#wn-ltr-starters [data-ltr-st]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [title, body] = (btn.dataset.ltrSt || "").split("|");
        if ($("wn-ltr-title")) $("wn-ltr-title").value = title;
        if ($("wn-ltr-body")) $("wn-ltr-body").value = body;
      });
    });
    $("wn-shuffle-memory-btn")?.addEventListener("click", () => {
      const pool = state.photos.filter((ph) => !ph.isSealed);
      if (pool.length < 2) {
        showToast("多冲印几张照片后，每次点这里都会遇见不同回忆 ✦");
        return;
      }
      const rest = pool.filter((ph) => ph.id !== state.featuredPhotoId);
      const pick = rest[Math.floor(Math.random() * rest.length)];
      state.featuredPhotoId = pick.id;
      renderFeaturedMemory();
    });

    // Unified Gallery Upload triggers (Batch multi-photo + Darkroom single)
    $("wn-gallery-batch-btn")?.addEventListener("click", () => $("wn-gallery-batch-input")?.click());
    $("wn-gallery-batch-input")?.addEventListener("change", (ev) => {
      batchUploadGalleryPhotos(ev.target.files);
      ev.target.value = "";
    });
    $("wn-gallery-upload-btn")?.addEventListener("click", () => openUploadModal());
    $("wn-change-photo-btn")?.addEventListener("click", () => $("wn-file-input")?.click());
    $("wn-file-input")?.addEventListener("change", (ev) => handleFileChosen(ev.target.files?.[0]));

    const dz = $("wn-dropzone");
    if (dz) {
      dz.addEventListener("dragover", (ev) => { ev.preventDefault(); dz.style.borderColor = "var(--gold)"; });
      dz.addEventListener("dragleave", () => { dz.style.borderColor = ""; });
      dz.addEventListener("drop", (ev) => {
        ev.preventDefault();
        dz.style.borderColor = "";
        handleFileChosen(ev.dataTransfer?.files?.[0]);
      });
    }
    document.addEventListener("paste", (ev) => {
      if ($("wn-upload-modal").hidden) return;
      const item = [...(ev.clipboardData?.items || [])].find((it) => it.type.startsWith("image/"));
      if (item) handleFileChosen(item.getAsFile());
    });

    // Shake polaroid with cursor to accelerate chemical developing!
    let lastShakeX = 0;
    $("wn-preview-frame")?.addEventListener("pointermove", (ev) => {
      if (!state.developRaf || state.developProgress >= 1) return;
      const dx = Math.abs(ev.clientX - lastShakeX);
      lastShakeX = ev.clientX;
      if (dx > 8) {
        state.developProgress = Math.min(1, state.developProgress + 0.045);
      }
    }, { passive: true });

    $("wn-up-caption")?.addEventListener("input", () => {
      $("wn-preview-caption-live").textContent = $("wn-up-caption").value.trim() || "写一句此刻手记……";
    });
    document.querySelectorAll("#wn-frame-choices button").forEach((b) => {
      b.addEventListener("click", () => { state.uploadFrame = b.dataset.frame; syncDarkroomPreviewStyle(); });
    });
    document.querySelectorAll("#wn-filter-choices button").forEach((b) => {
      b.addEventListener("click", () => { state.uploadFilter = b.dataset.filter; syncDarkroomPreviewStyle(); });
    });
    $("wn-up-reunion")?.addEventListener("change", () => {
      const r = state.reunions.find((x) => x.id === $("wn-up-reunion").value);
      if (r) {
        if (r.city) $("wn-up-city").value = r.city;
        if (r.startDate) $("wn-up-date").value = r.startDate;
      }
    });

    $("wn-upload-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (!state.uploadDraft) {
        showToast("请先选择或拖入一张照片哦");
        return;
      }
      const btn = $("wn-upload-submit");
      btn.disabled = true;
      btn.textContent = "正在定格保存…";
      const cityName = $("wn-up-city").value.trim();
      const geo = DATA.lookupCityCoords(cityName);
      const rawTags = $("wn-up-tags").value.split(/[\s,，#]+/).map((s) => s.trim()).filter(Boolean);

      const res = await apiFetch("/photos", {
        method: "POST",
        body: JSON.stringify({
          reunionId: $("wn-up-reunion").value || null,
          wishId: $("wn-up-wish").value || null,
          thumbData: state.uploadDraft.thumbData,
          imageData: state.uploadDraft.imageData,
          width: state.uploadDraft.width,
          height: state.uploadDraft.height,
          dominantColor: state.uploadDraft.dominantColor,
          takenDate: $("wn-up-date").value || getBeijingToday(),
          city: cityName,
          cityLat: geo?.lat ?? null,
          cityLon: geo?.lon ?? null,
          caption: $("wn-up-caption").value.trim(),
          tags: rawTags,
          frameStyle: state.uploadFrame,
          filterStyle: state.uploadFilter,
          backNote: $("wn-up-backnote").value.trim(),
          sealUnlockDate: $("wn-up-seal-date").value || "",
          isStarred: $("wn-up-starred").checked,
          isMoment: Boolean($("wn-up-moment")?.checked)
        })
      });
      btn.disabled = false;
      btn.textContent = "定格并挂上影壁 ✦";
      if (!res.ok || !res.data?.photo) {
        showToast(res.data?.error || "上传失败，请稍后重试");
        return;
      }
      const created = DATA.stripHeavyPhoto(res.data.photo);
      if (!created.isSealed && state.uploadDraft?.thumbData) {
        created.thumbData = state.uploadDraft.thumbData;
        putThumbsIntoVault([{ id: created.id, data: state.uploadDraft.thumbData }]).catch(() => {});
      }
      state.photos.push(created);
      sortStatePhotosNewestFirst();
      saveSwrBootSnapshot({ ok: true, ...state });
      if (!created.isSealed && state.uploadDraft?.imageData) {
        state.fullPhotoCache.set(created.id, state.uploadDraft.imageData);
      }
      if (res.data.home) state.home = res.data.home;
      if (res.data.updatedReunion) {
        const rIdx = state.reunions.findIndex((r) => r.id === res.data.updatedReunion.id);
        if (rIdx !== -1) state.reunions[rIdx] = res.data.updatedReunion;
      }
      if (res.data.updatedWish) {
        const wIdx = state.wishes.findIndex((w) => w.id === res.data.updatedWish.id);
        if (wIdx !== -1) state.wishes[wIdx] = res.data.updatedWish;
      }
      state.uploadDraft = null;
      closeModal("wn-upload-modal");
      invalidateTabs("now", "reunions", "gallery", "footprints");
      showToast(created.isSealed ? `✦ 胶囊相纸已封存，将于 ${created.sealUnlockDate} 显影` : "✦ 照片已冲印定格，挂上影壁！", 2500);
    });

    // Lightbox controls
    $("wn-lb-prev")?.addEventListener("click", () => {
      if (state.lightboxList.length < 2) return;
      state.lightboxIndex = (state.lightboxIndex - 1 + state.lightboxList.length) % state.lightboxList.length;
      state.lightboxFlipped = false;
      renderLightboxCurrent();
    });
    $("wn-lb-next")?.addEventListener("click", () => {
      if (state.lightboxList.length < 2) return;
      state.lightboxIndex = (state.lightboxIndex + 1) % state.lightboxList.length;
      state.lightboxFlipped = false;
      renderLightboxCurrent();
    });
    const flipAction = () => {
      state.lightboxFlipped = !state.lightboxFlipped;
      renderLightboxCurrent();
    };
    $("wn-lb-flip-btn")?.addEventListener("click", flipAction);
    $("wn-lb-flip-return")?.addEventListener("click", flipAction);

    // Lightbox touch swipe left/right on mobile
    let lbTouchX = 0;
    let lbTouchY = 0;
    const flipScene = document.querySelector("#wn-lightbox-modal .wn-flip-scene");
    flipScene?.addEventListener("touchstart", (ev) => {
      const t = ev.touches?.[0];
      if (!t) return;
      lbTouchX = t.clientX;
      lbTouchY = t.clientY;
    }, { passive: true });
    flipScene?.addEventListener("touchend", (ev) => {
      if (state.lightboxEditing || state.lightboxFlipped || state.lightboxList.length < 2) return;
      const t = ev.changedTouches?.[0];
      if (!t) return;
      const dx = t.clientX - lbTouchX;
      const dy = t.clientY - lbTouchY;
      if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        state.lightboxIndex = (state.lightboxIndex + (dx < 0 ? 1 : -1) + state.lightboxList.length) % state.lightboxList.length;
        state.lightboxFlipped = false;
        renderLightboxCurrent();
      }
    }, { passive: true });

    // Lightbox inline metadata editor
    $("wn-lb-edit-btn")?.addEventListener("click", () => {
      setLightboxEditMode(!state.lightboxEditing);
    });
    $("wn-lbe-cancel")?.addEventListener("click", () => {
      setLightboxEditMode(false);
    });
    let lbEditSaving = false;
    $("wn-lb-edit-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (lbEditSaving) return;
      const ph = state.lightboxList[state.lightboxIndex];
      if (!ph) return;
      const submitBtn = ev.currentTarget.querySelector('button[type="submit"]');
      lbEditSaving = true;
      if (submitBtn) submitBtn.disabled = true;
      try {
        const cityName = $("wn-lbe-city").value.trim();
        const geo = DATA.lookupCityCoords(cityName);
        const payload = {
          caption: $("wn-lbe-caption").value.trim(),
          city: cityName,
          cityLat: geo?.lat ?? null,
          cityLon: geo?.lon ?? null,
          takenDate: $("wn-lbe-date").value || ph.takenDate,
          frameStyle: $("wn-lbe-frame").value,
          filterStyle: $("wn-lbe-filter").value
        };
        const res = await apiFetch(`/photos/${encodeURIComponent(ph.id)}`, {
          method: "PUT",
          body: JSON.stringify(payload)
        });
        if (res.ok && res.data?.photo) {
          const light = DATA.stripHeavyPhoto(res.data.photo);
          const idx = state.photos.findIndex((x) => x.id === ph.id);
          if (idx !== -1) {
            const prevThumb = state.photos[idx]?.thumbData || "";
            state.photos[idx] = { ...state.photos[idx], ...light };
            if (!state.photos[idx].thumbData && prevThumb) state.photos[idx].thumbData = prevThumb;
          }
          sortStatePhotosNewestFirst();
          saveSwrBootSnapshot({ ok: true, ...state });
          state.lightboxList[state.lightboxIndex] = state.photos.find((x) => x.id === ph.id) || light;
          renderLightboxCurrent();
          invalidateTabs("now", "reunions", "gallery", "footprints");
          cottage?.syncState?.(false);
          realMap?.renderData?.();
          if (state.activeDossierReunionId && !$("wn-dossier-modal")?.hidden) {
            openReunionDossier(state.activeDossierReunionId);
          }
          showToast("✦ 照片信息与拍摄排序已更新");
        } else {
          showToast(res.data?.error || "保存失败");
        }
      } finally {
        lbEditSaving = false;
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    let lbNotesSaving = false;
    $("wn-lb-save-notes")?.addEventListener("click", async () => {
      if (lbNotesSaving) return;
      const ph = state.lightboxList[state.lightboxIndex];
      if (!ph) return;
      const saveBtn = $("wn-lb-save-notes");
      const himEl = $("wn-back-him-input");
      const herEl = $("wn-back-her-input");
      const body = {};
      if (state.viewer.role === "him" || state.viewer.isOwner) body.backNoteHim = (himEl?.value || "").trim();
      if (state.viewer.role === "her" || state.viewer.isOwner) body.backNoteHer = (herEl?.value || "").trim();
      if (!Object.keys(body).length) {
        if (herEl && !herEl.readOnly) body.backNoteHer = (herEl.value || "").trim();
        else if (himEl && !himEl.readOnly) body.backNoteHim = (himEl.value || "").trim();
      }
      lbNotesSaving = true;
      const prevBtnText = saveBtn?.textContent || "保存背面手记 ✦";
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = "正在保存…";
      }
      try {
        const res = await apiFetch(`/photos/${encodeURIComponent(ph.id)}`, { method: "PUT", body: JSON.stringify(body) });
        if (res.ok && res.data?.photo) {
          const light = DATA.stripHeavyPhoto(res.data.photo);
          const idx = state.photos.findIndex((x) => x.id === ph.id);
          if (idx !== -1) {
            const prevThumb = state.photos[idx]?.thumbData || "";
            state.photos[idx] = { ...state.photos[idx], ...light };
            if (!state.photos[idx].thumbData && prevThumb) state.photos[idx].thumbData = prevThumb;
          }
          if (res.data.home) state.home = res.data.home;
          saveSwrBootSnapshot({ ok: true, ...state });
          state.lightboxList[state.lightboxIndex] = (idx !== -1 ? state.photos[idx] : null) || light;
          if (document.activeElement === himEl || document.activeElement === herEl) {
            try { document.activeElement.blur(); } catch {}
          }
          renderLightboxCurrent();
          invalidateTabs("now", "gallery", "reunions");
          showToast("✦ 背面手记已悄悄留存在相纸上");
        } else {
          const msg = res?.data?.error || (res?.status === 401 ? "登录状态已过期，请刷新页面后重试" : "背面手记保存失败，请再点一次试试");
          showToast(msg, 3000);
        }
      } catch {
        showToast("网络开小差了，背面手记未能保存，请稍后再试", 3000);
      } finally {
        lbNotesSaving = false;
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = prevBtnText;
        }
      }
    });

    let lbStarInFlight = false;
    $("wn-lb-star-btn")?.addEventListener("click", async () => {
      if (lbStarInFlight) return;
      const ph = state.lightboxList[state.lightboxIndex];
      if (!ph) return;
      const btn = $("wn-lb-star-btn");
      lbStarInFlight = true;
      if (btn) btn.disabled = true;
      try {
        const res = await apiFetch(`/photos/${encodeURIComponent(ph.id)}`, {
          method: "PUT",
          body: JSON.stringify({ isStarred: !ph.isStarred })
        });
        if (res.ok && res.data?.photo) {
          const idx = state.photos.findIndex((x) => x.id === ph.id);
          if (idx !== -1) state.photos[idx].isStarred = res.data.photo.isStarred;
          ph.isStarred = res.data.photo.isStarred;
          saveSwrBootSnapshot({ ok: true, ...state });
          renderLightboxCurrent();
          invalidateTabs("now", "gallery");
          cottage?.syncState?.(false);
          showToast(ph.isStarred ? "★ 已收入精选画廊" : "已取消精选");
        }
      } finally {
        lbStarInFlight = false;
        if (btn) btn.disabled = false;
      }
    });

    $("wn-lb-cover-btn")?.addEventListener("click", async () => {
      const ph = state.lightboxList[state.lightboxIndex];
      if (!ph || !ph.city) return;
      const cityKey = typeof DATA.normalizeCityName === "function" ? DATA.normalizeCityName(ph.city) : String(ph.city).trim();
      if (!cityKey) return;
      const btn = $("wn-lb-cover-btn");
      if (btn) btn.disabled = true;
      try {
        const ok = await setCityAlbumCover(cityKey, ph.id, ph.city);
        if (ok) renderLightboxCurrent();
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    $("wn-lb-postcard-btn")?.addEventListener("click", () => {
      const ph = state.lightboxList[state.lightboxIndex];
      closeModal("wn-lightbox-modal");
      if (ph) openPostcardModal(ph.id);
    });

    let lbDelInFlight = false;
    $("wn-lb-del-btn")?.addEventListener("click", async () => {
      if (lbDelInFlight) return;
      const ph = state.lightboxList[state.lightboxIndex];
      if (!ph || !window.confirm("确定要把这张照片从影壁移除吗？删除后也会同步移出云盘备份。")) return;
      const btn = $("wn-lb-del-btn");
      lbDelInFlight = true;
      if (btn) btn.disabled = true;
      try {
        const res = await apiFetch(`/photos/${encodeURIComponent(ph.id)}`, { method: "DELETE" });
        if (res.ok) {
          state.photos = state.photos.filter((x) => x.id !== ph.id);
          state.fullPhotoCache.delete(ph.id);
          deleteThumbsFromVault([ph.id]).catch(() => {});
          state.reunions.forEach((r) => { if (r.coverPhotoId === ph.id) r.coverPhotoId = null; });
          state.wishes.forEach((w) => { if (w.photoId === ph.id) w.photoId = null; });
          state.lightboxList = state.lightboxList.filter((x) => x.id !== ph.id);
          saveSwrBootSnapshot({ ok: true, ...state });
          if (state.lightboxList.length > 0) {
            state.lightboxIndex = Math.min(state.lightboxIndex, state.lightboxList.length - 1);
            renderLightboxCurrent();
          } else {
            closeModal("wn-lightbox-modal");
          }
          updateNavBadges();
          renderNowView();
          renderGalleryView();
          realMap?.renderData?.();
          cottage?.syncState?.(false);
          showToast("已移除该照片 ✦");
        }
      } finally {
        lbDelInFlight = false;
        if (btn) btn.disabled = false;
      }
    });

    // Reunion modal & dossier
    $("wn-new-reunion-btn")?.addEventListener("click", () => openReunionModal(null));
    const recalcReuKm = () => {
      const g1 = DATA.lookupCityCoords($("wn-reu-from").value);
      const g2 = DATA.lookupCityCoords($("wn-reu-to").value);
      if (g1 && g2) $("wn-reu-km").value = String(DATA.haversineKm(g1.lat, g1.lon, g2.lat, g2.lon));
    };
    $("wn-reu-from")?.addEventListener("change", recalcReuKm);
    $("wn-reu-to")?.addEventListener("change", recalcReuKm);
    $("wn-reu-traveler")?.addEventListener("change", () => {
      const p = state.profile;
      if (!p) return;
      if ($("wn-reu-traveler").value === "her") {
        $("wn-reu-from").value = p.her.city;
        $("wn-reu-to").value = p.him.city;
        recalcReuKm();
      } else if ($("wn-reu-traveler").value === "him") {
        $("wn-reu-from").value = p.him.city;
        $("wn-reu-to").value = p.her.city;
        recalcReuKm();
      }
    });

    let reunionSaving = false;
    $("wn-reunion-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (reunionSaving) return;
      const submitBtn = ev.currentTarget.querySelector('button[type="submit"]');
      reunionSaving = true;
      if (submitBtn) submitBtn.disabled = true;
      try {
        const id = $("wn-reu-id").value;
        const toCity = $("wn-reu-to").value.trim() || "太原";
        const toGeo = DATA.lookupCityCoords(toCity);
        const hlLines = $("wn-reu-highlights").value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        const existing = id ? state.reunions.find((r) => r.id === id) : null;
        const prevMap = new Map((existing?.highlights || []).map((h) => [h.text, h.done]));
        const highlights = hlLines.map((text) => ({ text, done: Boolean(prevMap.get(text)) }));

        const payload = {
          episodeNum: Number($("wn-reu-ep").value) || 1,
          title: $("wn-reu-title").value.trim(),
          status: $("wn-reu-status").value,
          startDate: $("wn-reu-start").value,
          endDate: $("wn-reu-end").value || $("wn-reu-start").value,
          city: toCity,
          cityLat: toGeo?.lat ?? null,
          cityLon: toGeo?.lon ?? null,
          fromCity: $("wn-reu-from").value.trim() || "上海",
          toCity,
          traveler: $("wn-reu-traveler").value,
          transport: $("wn-reu-transport").value,
          ticketNo: $("wn-reu-ticket").value.trim(),
          distanceKm: Number($("wn-reu-km").value) || 0,
          highlights,
          noteHim: $("wn-reu-notehim").value.trim(),
          noteHer: $("wn-reu-noteher").value.trim()
        };

        const res = await apiFetch(id ? `/reunions/${encodeURIComponent(id)}` : "/reunions", {
          method: id ? "PUT" : "POST",
          body: JSON.stringify(payload)
        });
        if (!res.ok || !res.data?.reunion) {
          showToast(res.data?.error || "保存失败");
          return;
        }
        if (id) {
          const idx = state.reunions.findIndex((r) => r.id === id);
          if (idx !== -1) state.reunions[idx] = res.data.reunion;
        } else {
          state.reunions.unshift(res.data.reunion);
        }
        if (res.data.home) state.home = res.data.home;
        if (res.data.souvenirs) state.souvenirs = res.data.souvenirs;
        if (payload.status !== "planned") await ensureCityFootprintLit(toCity);
        closeModal("wn-reunion-modal");
        if (!id && state.pendingBindPhotoIds.length > 0) {
          const bindIds = [...state.pendingBindPhotoIds];
          const doneCb = state.pendingBindOnDone;
          state.pendingBindPhotoIds = [];
          state.pendingBindOnDone = null;
          await batchBindPhotosToReunion(bindIds, res.data.reunion.id);
          if (typeof doneCb === "function") doneCb(res.data.reunion.id);
          return;
        }
        saveSwrBootSnapshot({ ok: true, ...state });
        invalidateTabs("now", "reunions", "gallery", "footprints");
        cottage?.syncState?.(false);
        realMap?.renderData?.();
        if (id && !$("wn-dossier-modal").hidden) openReunionDossier(id);
        showToast(payload.status === "planned" ? "✦ 已预约下一次相聚，首页倒计时与地图奔赴动画已点亮！" : "✦ 相聚票根已收入卷宗！", 2600);
      } finally {
        reunionSaving = false;
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    let reuDelInFlight = false;
    $("wn-reu-delete-btn")?.addEventListener("click", async () => {
      if (reuDelInFlight) return;
      const id = $("wn-reu-id").value;
      if (!id || !window.confirm("确定删除这次相聚票根吗？（合影本身会保留在影壁里）")) return;
      const btn = $("wn-reu-delete-btn");
      reuDelInFlight = true;
      if (btn) btn.disabled = true;
      try {
        const res = await apiFetch(`/reunions/${encodeURIComponent(id)}`, { method: "DELETE" });
        if (res.ok) {
          state.reunions = state.reunions.filter((r) => r.id !== id);
          state.photos.forEach((p) => { if (p.reunionId === id) p.reunionId = null; });
          if (res.data?.souvenirs) state.souvenirs = res.data.souvenirs;
          saveSwrBootSnapshot({ ok: true, ...state });
          closeModal("wn-reunion-modal");
          closeModal("wn-dossier-modal");
          invalidateTabs("now", "reunions", "gallery", "footprints");
          cottage?.syncState?.(false);
          realMap?.renderData?.();
          showToast("已删除该相聚票根");
        }
      } finally {
        reuDelInFlight = false;
        if (btn) btn.disabled = false;
      }
    });

    $("wn-dos-edit-btn")?.addEventListener("click", () => {
      const r = state.reunions.find((x) => x.id === state.activeDossierReunionId);
      if (r) openReunionModal(r);
    });
    $("wn-dos-upload-btn")?.addEventListener("click", () => {
      const r = state.reunions.find((x) => x.id === state.activeDossierReunionId);
      closeModal("wn-dossier-modal");
      if (r) openUploadModal({ reunionId: r.id, city: r.city || r.toCity, date: r.startDate });
    });

    // Gallery toolbar & filters (reset pagination chunk cleanly on filter change)
    const resetAndRenderGallery = () => {
      state.galleryLimit = CONSTRAINTS.GALLERY_PAGE_SIZE;
      renderGalleryView();
    };
    document.querySelectorAll("[data-gallery-layout]").forEach((b) => {
      b.addEventListener("click", () => { state.galleryLayout = b.dataset.galleryLayout; resetAndRenderGallery(); });
    });
    $("wn-filter-reunion")?.addEventListener("change", (ev) => { state.filterReunion = ev.target.value; resetAndRenderGallery(); });
    $("wn-filter-city")?.addEventListener("change", (ev) => { state.filterCity = ev.target.value; resetAndRenderGallery(); });
    $("wn-filter-starred")?.addEventListener("click", () => { state.filterStarred = !state.filterStarred; resetAndRenderGallery(); });
    $("wn-filter-unread")?.addEventListener("click", () => { state.filterUnread = !state.filterUnread; resetAndRenderGallery(); });
    $("wn-spectrum-clear")?.addEventListener("click", () => { state.filterColor = ""; resetAndRenderGallery(); });

    // Cinema controls (Header Play lazy-loads and launches 5-Act 《我们的故事》 Wedding Cinema!)
    $("wn-cinema-trigger-btn")?.addEventListener("click", async () => {
      const ws = await ensureWeddingSuite();
      if (ws) ws.openStoryCinema();
      else openCinema(null);
    });
    $("wn-gallery-cinema-btn")?.addEventListener("click", () => openCinema(getFilteredPhotos()));
    $("wn-cinema-close-btn")?.addEventListener("click", closeCinema);
    $("wn-cinema-prev")?.addEventListener("click", () => stepCinema(-1));
    $("wn-cinema-next")?.addEventListener("click", () => stepCinema(1));
    let cinTouchX = 0;
    $("wn-cinema-overlay")?.addEventListener("touchstart", (ev) => {
      cinTouchX = ev.touches?.[0]?.clientX || 0;
    }, { passive: true });
    $("wn-cinema-overlay")?.addEventListener("touchend", (ev) => {
      const endX = ev.changedTouches?.[0]?.clientX || 0;
      const dx = endX - cinTouchX;
      if (Math.abs(dx) > 54) stepCinema(dx < 0 ? 1 : -1);
    }, { passive: true });
    $("wn-cinema-play-btn")?.addEventListener("click", () => {
      state.cinemaPlaying = !state.cinemaPlaying;
      $("wn-cinema-play-btn").textContent = state.cinemaPlaying ? "❚❚ 暂停" : "▶ 继续播放";
      restartCinemaTimer();
    });
    $("wn-cinema-sound-btn")?.addEventListener("click", () => {
      const on = DATA.CinemaAudio.toggle();
      $("wn-cinema-sound-btn").textContent = on ? "♫ 声景：暖雨轻响" : "♫ 声景：静音";
    });

    // Postcard printer
    $("wn-postcard-btn")?.addEventListener("click", () => openPostcardModal(null));
    document.querySelectorAll("#wn-pc-mode-choices button").forEach((b) => {
      b.addEventListener("click", () => {
        state.pcMode = b.dataset.pcMode;
        document.querySelectorAll("#wn-pc-mode-choices button").forEach((x) => x.classList.toggle("is-active", x === b));
        if (state.pcMode === "single" && state.pcSelectedIds.length > 1) state.pcSelectedIds = [state.pcSelectedIds[0]];
        renderPostcardPicker();
        refreshPostcardCanvas();
      });
    });
    document.querySelectorAll("#wn-pc-theme-choices button").forEach((b) => {
      b.addEventListener("click", () => {
        state.pcTheme = b.dataset.pcTheme;
        document.querySelectorAll("#wn-pc-theme-choices button").forEach((x) => x.classList.toggle("is-active", x === b));
        refreshPostcardCanvas();
      });
    });
    $("wn-pc-quote")?.addEventListener("input", () => {
      if (state.pcQuoteTimer) window.clearTimeout(state.pcQuoteTimer);
      state.pcQuoteTimer = window.setTimeout(refreshPostcardCanvas, 180);
    });
    $("wn-pc-download-btn")?.addEventListener("click", () => {
      const cv = $("wn-postcard-canvas");
      const a = document.createElement("a");
      a.download = `qianli-nuanju-${state.pcMode}-${getBeijingToday()}.png`;
      a.href = cv.toDataURL("image/png");
      a.click();
      showToast("✦ 高清纪念海报已保存！");
    });

    // Letters & Blind Q&A
    $("wn-new-letter-btn")?.addEventListener("click", () => openLetterComposer(null));
    $("wn-custom-prompt-btn")?.addEventListener("click", openCustomPromptModal);
    $("wn-ltr-kind")?.addEventListener("change", (ev) => {
      const k = ev.target.value;
      $("wn-ltr-trigger-wrap").hidden = k !== "open_when";
      $("wn-ltr-unlock-wrap").hidden = k !== "capsule";
    });
    let letterSaving = false;
    $("wn-letter-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (letterSaving) return;
      const submitBtn = ev.currentTarget.querySelector('button[type="submit"]');
      letterSaving = true;
      if (submitBtn) submitBtn.disabled = true;
      try {
        const editId = $("wn-ltr-id")?.value?.trim() || "";
        const payload = {
          kind: $("wn-ltr-kind").value,
          waxColor: $("wn-ltr-wax").value,
          triggerLabel: $("wn-ltr-trigger").value.trim(),
          unlockDate: $("wn-ltr-unlock").value || "",
          title: $("wn-ltr-title").value.trim(),
          body: $("wn-ltr-body").value.trim()
        };
        const res = await apiFetch(editId ? `/letters/${encodeURIComponent(editId)}` : "/letters", {
          method: editId ? "PUT" : "POST",
          body: JSON.stringify(payload)
        });
        if (res.ok && res.data?.letter) {
          if (editId) {
            const idx = state.letters.findIndex((l) => l.id === editId);
            if (idx !== -1) state.letters[idx] = res.data.letter;
          } else {
            state.letters.unshift(res.data.letter);
          }
          if (res.data.home) state.home = res.data.home;
          closeModal("wn-letter-modal");
          renderAll();
          showToast(editId ? "✦ 火漆信已修改并重新封缄" : "✦ 火漆信已封缄入箱！小屋暖意 +20");
        } else {
          showToast(res.data?.error || "封信失败");
        }
      } finally {
        letterSaving = false;
        if (submitBtn) submitBtn.disabled = false;
      }
    });
    $("wn-lread-edit-btn")?.addEventListener("click", () => {
      const letter = state.letters.find((l) => l.id === state.activeReadLetterId);
      if (!letter) return;
      closeModal("wn-letter-read-modal");
      openLetterComposer(letter);
    });
    let letterDelInFlight = false;
    $("wn-lread-del-btn")?.addEventListener("click", async () => {
      if (letterDelInFlight) return;
      const lid = state.activeReadLetterId;
      if (!lid || !window.confirm("确定撤回并删除这封信吗？")) return;
      const btn = $("wn-lread-del-btn");
      letterDelInFlight = true;
      if (btn) btn.disabled = true;
      try {
        const res = await apiFetch(`/letters/${encodeURIComponent(lid)}`, { method: "DELETE" });
        if (res.ok) {
          state.letters = state.letters.filter((l) => l.id !== lid);
          closeModal("wn-letter-read-modal");
          renderAll();
          showToast("已撤回该信件");
        } else {
          showToast(res.data?.error || "撤回失败");
        }
      } finally {
        letterDelInFlight = false;
        if (btn) btn.disabled = false;
      }
    });
    document.querySelectorAll("[data-letter-filter]").forEach((b) => {
      b.addEventListener("click", () => { state.letterFilter = b.dataset.letterFilter; renderLettersView(); });
    });

    $("wn-draw-prompt-btn")?.addEventListener("click", async () => {
      const asked = new Set(state.prompts.map((q) => q.question));
      const pool = DATA.PROMPT_LIBRARY.filter((p) => !asked.has(p.question));
      const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : DATA.PROMPT_LIBRARY[Math.floor(Math.random() * DATA.PROMPT_LIBRARY.length)];
      const res = await apiFetch("/prompts", { method: "POST", body: JSON.stringify(pick) });
      if (res.ok && res.data?.prompt) {
        state.prompts.unshift(res.data.prompt);
        renderLettersView();
        showToast("✦ 已为你们抽出一道新盲盒问题！");
      }
    });

    // Immersive Footprints Map Controls & City Album Filter
    $("wn-map-layer-cycle-btn")?.addEventListener("click", () => realMap?.cycleTileLayer());
    $("wn-map-view-cycle-btn")?.addEventListener("click", () => realMap?.cycleCameraView());
    $("wn-map-tour-btn")?.addEventListener("click", () => realMap?.toggleTour());
    $("wn-map-pick-btn")?.addEventListener("click", () => realMap?.setPickMode(!realMap.pickMode));
    $("wn-map-add-btn")?.addEventListener("click", () => openAddFootprintModal());
    $("wn-open-report-btn")?.addEventListener("click", async () => {
      try {
        const rep = await ensureFootprintReportLoaded();
        await rep?.openModal();
      } catch {
        showToast("报告卡引擎加载失败，请稍后重试");
      }
    });
    document.querySelectorAll("[data-album-filter]").forEach((btn) => {
      btn.addEventListener("click", () => realMap?.setAlbumFilter(btn.dataset.albumFilter));
    });

    // Authenticated Full Archive Export
    $("wn-export-btn")?.addEventListener("click", async () => {
      const btn = $("wn-export-btn");
      if (btn) btn.disabled = true;
      try {
        const resp = await fetch(`${API_BASE}/export`, { credentials: "include" });
        if (!resp.ok) {
          showToast("导出失败，请重新验证身份后重试");
          return;
        }
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `qianli-nuanju-memories-${getBeijingToday()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        showToast("✦ 完整双城回忆档案 (JSON) 已保存！");
      } catch {
        showToast("网络波动，导出未完成，请稍后重试");
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    // Settings & Partner Access
    $("wn-settings-btn")?.addEventListener("click", openSettingsModal);
    let profileSaving = false;
    $("wn-profile-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (profileSaving) return;
      const submitBtn = ev.currentTarget.querySelector('button[type="submit"]');
      profileSaving = true;
      if (submitBtn) submitBtn.disabled = true;
      try {
        const himCity = $("wn-set-him-city").value.trim() || "上海";
        const herCity = $("wn-set-her-city").value.trim() || "太原";
        const himGeo = DATA.lookupCityCoords(himCity);
        const herGeo = DATA.lookupCityCoords(herCity);
        const res = await apiFetch("/profile", {
          method: "PUT",
          body: JSON.stringify({
            siteTitle: $("wn-set-title").value.trim(),
            startDate: $("wn-set-start").value || "",
            himName: $("wn-set-him-name").value.trim(),
            himCity,
            himLat: himGeo?.lat ?? state.profile.him.lat,
            himLon: himGeo?.lon ?? state.profile.him.lon,
            herName: $("wn-set-her-name").value.trim(),
            herCity,
            herLat: herGeo?.lat ?? state.profile.her.lat,
            herLon: herGeo?.lon ?? state.profile.her.lon
          })
        });
        if (res.ok && res.data?.profile) {
          state.profile = res.data.profile;
          renderAll();
          fetchTwinCityWeather(true);
          showToast("✦ 双城与纪念日设定已保存");
        }
      } finally {
        profileSaving = false;
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    $("wn-save-partner-pass-btn")?.addEventListener("click", async () => {
      const pass = $("wn-new-partner-pass").value.trim();
      if (pass.length < 4) {
        showToast("请设置至少 4 位专属恋爱密语");
        return;
      }
      const res = await apiFetch("/partner-access", {
        method: "PUT",
        body: JSON.stringify({ passphrase: pass })
      });
      if (res.ok && res.data?.profile) {
        state.profile = res.data.profile;
        $("wn-partner-key-status").textContent = "✦ 已开启恋爱密语";
        $("wn-new-partner-pass").value = "";
        showToast("✦ 已为娜娜设好专属恋爱密语（与书房完全隔离）", 2600);
      } else {
        showToast(res.data?.error || "保存密语失败");
      }
    });

    $("wn-gen-invite-btn")?.addEventListener("click", async () => {
      const res = await apiFetch("/partner-access", {
        method: "PUT",
        body: JSON.stringify({ generateInvite: true })
      });
      if (res.ok && res.data?.inviteToken) {
        const inviteUrl = `${window.location.origin}${window.location.pathname}?invite=${encodeURIComponent(res.data.inviteToken)}`;
        $("wn-invite-url-box").value = inviteUrl;
        $("wn-invite-output").hidden = false;
        showToast("✦ 专属邀请链接已生成，发给娜娜点开即可直达", 2600);
      }
    });

    $("wn-copy-invite-btn")?.addEventListener("click", async () => {
      const val = $("wn-invite-url-box").value;
      if (!val) return;
      try {
        await navigator.clipboard.writeText(val);
        showToast("✦ 已复制邀请链接，可以直接发给娜娜啦");
      } catch {
        $("wn-invite-url-box").select();
        showToast("请手动复制上方邀请链接");
      }
    });

    $("wn-revoke-partner-btn")?.addEventListener("click", async () => {
      if (!window.confirm("确定作废旧邀请链接并让娜娜当前登录态重新验证吗？")) return;
      const res = await apiFetch("/partner-access", {
        method: "PUT",
        body: JSON.stringify({ revokeAll: true })
      });
      if (res.ok) {
        $("wn-invite-output").hidden = true;
        showToast("已作废旧邀请与旧登录态");
      }
    });
  }

  /* ==================== LIVING COTTAGE CONTROLLER INSTANCE (MAP ENGINE IS LAZY-LOADED) ==================== */
  const cottage = window.WithNanaCottageController
    ? new window.WithNanaCottageController({
        getState: () => state,
        apiFetch,
        showToast,
        openModal,
        closeModal,
        openLightboxById,
        openReunionDossier,
        openReunionModal,
        openUploadModal,
        openQuickPhotoSheet,
        refreshTwinWeather: () => fetchTwinCityWeather(true),
        switchTab,
        invalidateTabs,
        onPhotoCreated: (photo, thumbData = "") => {
          if (!photo) return;
          const created = DATA.stripHeavyPhoto(photo);
          if (thumbData) {
            created.thumbData = thumbData;
            putThumbsIntoVault([{ id: created.id, data: thumbData }]).catch(() => {});
          }
          state.photos = [created, ...state.photos.filter((x) => x && x.id !== created.id)];
          sortStatePhotosNewestFirst();
          saveSwrBootSnapshot({ ok: true, ...state });
          updateNavBadges();
          invalidateTabs("now", "reunions", "gallery", "footprints");
          realMap?.renderData?.();
          cottage?.syncState?.(false);
        },
        refreshAll: bootWorkspace,
        refreshLivePulse,
        refreshCareTip: refreshNowCareTip
      })
    : null;

  if (window.SanctuarySSO?.subscribe) {
    window.SanctuarySSO.subscribe((msg) => {
      if (msg?.type === "logout" && state.authenticated && state.viewer.hasJournalSso) {
        performLocalLogoutCleanup();
      }
    });
  }

  function renderGymDoorwayCard() {
    const hdrBadge = $("wn-header-gym-badge");
    const gs = state.gymSummary;
    const unread = Number(gs?.unreadChatCount || 0);
    const pendingInv = Number(gs?.pendingInviteCount || 0);
    const totalAlert = Math.max(unread, pendingInv);
    if (hdrBadge) {
      hdrBadge.hidden = !gs || totalAlert <= 0;
      hdrBadge.textContent = totalAlert > 99 ? "99+" : String(totalAlert);
    }
    const titleEl = $("wn-gym-door-title");
    const metaEl = $("wn-gym-door-meta");
    const chatShortcut = $("wn-gym-door-chat-link");
    const chatLbl = $("wn-gym-door-chat-lbl");
    const chatUnreadEl = $("wn-gym-door-unread");
    if (!titleEl || !metaEl) return;
    const p = state.profile;
    const himNm = p?.him?.name || "振国";
    const herNm = p?.her?.name || "娜娜";
    const myRole = state.viewer?.role === "her" ? "her" : "him";
    const partnerNm = myRole === "her" ? himNm : herNm;
    if (!gs || !gs.him || !gs.her) {
      titleEl.textContent = "栖光运动间";
      metaEl.textContent = "打卡、蜕变与双人陪练";
      if (hdrBadge) hdrBadge.hidden = true;
      if (chatShortcut) chatShortcut.hidden = true;
      return;
    }
    const coupleWk = Number(gs.coupleWeekWorkouts || 0);
    const coupleMin = Number(gs.coupleWeekMinutes || 0);
    const coDays = Number(gs.coWorkoutDaysWeek || 0);
    titleEl.textContent =
      coupleWk > 0
        ? `本周 ${coupleWk} 练 · ${coupleMin} 分钟${coDays > 0 ? ` · 🤝 合练${coDays}天` : ""}`
        : "栖光运动间";
    const himTxt = `${himNm} ${gs.him.weekWorkouts}/${gs.him.weeklyGoal}`;
    const herTxt = `${herNm} ${gs.her.weekWorkouts}/${gs.her.weeklyGoal}`;
    const pst = gs.partnerStatus;
    const statusChunk = pst?.isRestToday
      ? ` · 🫖 ${partnerNm}温柔休整中`
      : pst?.statusText
        ? ` · ${partnerNm} ${pst.statusEmoji || "✨"}${pst.statusText}`
        : " · 陪练与体态时间线";
    metaEl.textContent = `${himTxt} · ${herTxt}${statusChunk}`;

    if (chatShortcut) {
      chatShortcut.hidden = totalAlert <= 0;
      if (chatLbl) chatLbl.textContent = pendingInv > 0 ? "💌 约练" : "💬 陪练";
      if (chatUnreadEl) chatUnreadEl.textContent = totalAlert > 99 ? "99+" : String(totalAlert);
    }
  }

  /* ==================== INSTANT ZERO-DELAY COTTAGE <-> KINETIC ROOM SWITCH ==================== */
  let gymPrefetchStarted = false;
  function warmGymSwrCache() {
    if (gymPrefetchStarted || !state.authenticated) return;
    gymPrefetchStarted = true;
    fetch("/api/journal/withnana/gym/bootstrap", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !data.viewer) return;
        const snap = {
          savedAt: Date.now(),
          data: {
            viewer: data.viewer,
            names: data.names,
            today: data.today,
            weekStart: data.weekStart,
            workouts: (data.workouts || []).slice(0, 40),
            photos: (data.photos || []).filter((p) => p && p.visibility !== "private").slice(0, 8).map(({ imageData: _img, ...rest }) => rest),
            metrics: (data.metrics || []).slice(0, 30),
            goals: data.goals,
            cheers: (data.cheers || []).slice(0, 20),
            messages: (data.messages || []).slice(-20).map((m) => {
              if (!m || !m.payload) return m;
              const p = { ...m.payload };
              if (typeof p.imageData === "string" && p.imageData.length > 2000) delete p.imageData;
              if (typeof p.audioData === "string" && p.audioData.length > 2000) delete p.audioData;
              return { ...m, payload: p };
            }),
            coupons: data.coupons || [],
            activeInvites: data.activeInvites || [],
            restDays: data.restDays,
            partnerStatuses: data.partnerStatuses,
            unreadChatCount: data.unreadChatCount || 0,
            serverTime: data.serverTime
          }
        };
        const raw = JSON.stringify(snap);
        if (raw.length <= 240000) {
          try { localStorage.setItem("kinetic-swr-v2", raw); } catch {}
        }
      })
      .catch(() => {});
  }

  /* ==================== ZERO-CUT PERSISTENT AUDIO PORTAL (GYM & STUDY) ==================== */
  const PORTAL_VINYL_POS_KEY = "wn-portal-vinyl-pos-v1";
  const portalState = {
    open: false,
    room: "",
    expanded: false,
    unsub: null,
    volTimer: 0,
    loaderTimer: 0,
    clearTimer: 0,
    baseTitle: document.title || "千里暖居 · 栖光 — 振国与娜娜的双城小屋",
    initialized: false
  };

  function getCottageAudio() {
    return window.WithNanaCottageData?.CottageAudio || null;
  }

  function ensurePortalAudioHooks() {
    const audio = getCottageAudio();
    if (!audio) return null;
    if (state.cottageV2?.prefs?.music) {
      audio.hydrateServerMusicPrefs?.(state.cottageV2.prefs.music);
    }
    if (cottage && !audio.musicEndedHandler) {
      audio.musicEndedHandler = () => { cottage.playTrackByOffset?.(1); };
    }
    if (cottage && !audio.musicNavHandler) {
      audio.musicNavHandler = (delta) => { cottage.playTrackByOffset?.(delta); };
    }
    return audio;
  }

  function persistPortalMusicVolCloud() {
    const audio = getCottageAudio();
    if (!audio || !state.authenticated) return;
    if (portalState.volTimer) clearTimeout(portalState.volTimer);
    portalState.volTimer = window.setTimeout(() => {
      const ms = audio.getMusicState();
      const payload = {
        trackId: ms.track?.id || state.cottageV2?.prefs?.music?.trackId || "",
        trackTitle: ms.track?.title || state.cottageV2?.prefs?.music?.trackTitle || "",
        loopMode: ms.loopMode || "shuffle",
        volume: ms.volume ?? 0.28,
        backgroundPlay: ms.backgroundPlay !== false,
        autoPlayDaily: Boolean(ms.autoPlayDaily),
        favoritesOnly: Boolean(ms.favoritesOnly),
        favorites: audio.getFavoriteTrackIds?.() || []
      };
      if (state.cottageV2?.prefs) {
        state.cottageV2.prefs.music = { ...(state.cottageV2.prefs.music || {}), ...payload };
      }
      apiFetch("/home/prefs", { method: "PUT", body: JSON.stringify({ music: payload }) }).catch(() => {});
    }, 420);
  }

  function applyPortalVinylPosition(side, bottomPx) {
    const dock = $("wn-portal-vinyl");
    if (!dock) return;
    const isMobile = window.innerWidth <= 760;
    const minBottom = isMobile ? 84 : 18;
    const maxBottom = Math.max(minBottom + 20, window.innerHeight - 86);
    const clampedBottom = Math.round(Math.max(minBottom, Math.min(maxBottom, Number(bottomPx) || (isMobile ? 98 : 24))));
    const normSide = side === "left" ? "left" : "right";
    dock.dataset.side = normSide;
    dock.style.bottom = `${clampedBottom}px`;
    dock.style.top = "auto";
    if (normSide === "left") {
      dock.style.left = isMobile ? "12px" : "18px";
      dock.style.right = "auto";
    } else {
      dock.style.right = isMobile ? "12px" : "18px";
      dock.style.left = "auto";
    }
  }

  function restorePortalVinylPosition() {
    const isMobile = window.innerWidth <= 760;
    let side = "right";
    let bottom = isMobile ? 98 : 24;
    try {
      const raw = JSON.parse(localStorage.getItem(PORTAL_VINYL_POS_KEY) || "null");
      if (raw && (raw.side === "left" || raw.side === "right") && Number.isFinite(raw.bottom)) {
        side = raw.side;
        bottom = raw.bottom;
      }
    } catch {}
    applyPortalVinylPosition(side, bottom);
  }

  const PV_SVG = {
    play: `<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="7 4.5 20 12 7 19.5 7 4.5"/></svg>`,
    pause: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4.4" height="15" rx="1.4"/><rect x="13.6" y="4.5" width="4.4" height="15" rx="1.4"/></svg>`,
    heart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.4l-1.35-1.23C5.6 14.6 2.5 11.78 2.5 8.32 2.5 5.48 4.72 3.3 7.52 3.3c1.6 0 3.14.75 4.48 2.02 1.34-1.27 2.88-2.02 4.48-2.02 2.8 0 5.02 2.18 5.02 5.02 0 3.46-3.1 6.28-8.15 10.86L12 20.4z"/></svg>`,
    heartFilled: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.4l-1.35-1.23C5.6 14.6 2.5 11.78 2.5 8.32 2.5 5.48 4.72 3.3 7.52 3.3c1.6 0 3.14.75 4.48 2.02 1.34-1.27 2.88-2.02 4.48-2.02 2.8 0 5.02 2.18 5.02 5.02 0 3.46-3.1 6.28-8.15 10.86L12 20.4z"/></svg>`,
    volMute: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`,
    volLow: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>`,
    volHigh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9.5 9.5 0 0 1 0 14"/></svg>`
  };

  function syncPortalVinylUi() {
    const dock = $("wn-portal-vinyl");
    if (!dock) return;
    const audio = getCottageAudio();
    const ms = audio?.getMusicState?.() || { track: null, playing: false, volume: 0.28, loopMode: "shuffle", nativeVolumeManaged: false };
    const isPlaying = Boolean(ms.playing || audio?.hasActiveSound?.());
    const volPct = Math.round((ms.volume ?? 0.28) * 100);
    const nativeVol = Boolean(ms.nativeVolumeManaged);

    dock.classList.toggle("is-playing", isPlaying);
    const badge = $("wn-pv-badge");
    if (badge) badge.textContent = isPlaying ? "♫" : "♪";

    const card = $("wn-pv-card");
    const fab = $("wn-pv-fab");
    if (card) card.hidden = !portalState.expanded;
    if (fab) {
      fab.setAttribute("aria-expanded", String(portalState.expanded));
      fab.title = ms.track
        ? `${isPlaying ? "正在播放" : "已暂停"}：${ms.track.title}（点击展开播控，可拖动位置）`
        : "随身黑胶唱片 · 点击展开播放，可拖动位置";
    }

    const titleEl = $("wn-pv-title");
    const subEl = $("wn-pv-sub");
    const playBtn = $("wn-pv-play-btn");
    const playIco = $("wn-pv-play-ico");
    const favBtn = $("wn-pv-fav-btn");
    const favIco = $("wn-pv-fav-ico");
    const volEl = $("wn-pv-vol");
    const volPctEl = $("wn-pv-vol-pct");
    const muteIco = $("wn-pv-mute-ico");
    const nativeNote = $("wn-pv-native-note");

    if (titleEl) {
      titleEl.textContent = ms.track?.title || (isPlaying ? "客厅黑胶暖音" : "客厅黑胶唱片机");
    }
    if (subEl) {
      if (ms.track) {
        const modeTxt = ms.favoritesOnly ? "只放喜欢" : ms.loopMode === "single" ? "单曲循环" : ms.loopMode === "list" ? "列表循环" : "随机播放";
        subEl.textContent = `${ms.track.artist ? `${ms.track.artist} · ` : ""}${ms.playing ? modeTxt : "已暂停"}`;
      } else {
        subEl.textContent = isPlaying ? "环境白噪播放中 · 点歌单切换" : "轻点播放云端黑胶";
      }
    }
    if (favBtn) {
      const liked = Boolean(ms.track?.id && audio?.isFavoriteTrack?.(ms.track.id));
      favBtn.hidden = !ms.track?.id;
      favBtn.classList.toggle("is-liked", liked);
      favBtn.setAttribute("aria-label", liked ? "取消喜欢" : "加入喜欢");
      if (favIco) favIco.innerHTML = liked ? PV_SVG.heartFilled : PV_SVG.heart;
    }
    if (playBtn) {
      playBtn.setAttribute("aria-label", isPlaying ? "暂停播放" : "开始播放");
    }
    if (playIco) {
      playIco.innerHTML = isPlaying ? PV_SVG.pause : PV_SVG.play;
    }
    if (volEl) {
      volEl.hidden = nativeVol;
      if (!nativeVol && document.activeElement !== volEl) volEl.value = String(volPct);
    }
    if (volPctEl) {
      volPctEl.hidden = nativeVol;
      volPctEl.textContent = `${volPct}%`;
    }
    if (nativeNote) {
      nativeNote.hidden = !nativeVol;
      nativeNote.textContent = volPct <= 0 ? "已静音 · 点左侧图标恢复" : "后台播放中 · 手机侧键调音量";
    }
    if (muteIco) {
      muteIco.innerHTML = (volPct <= 0 || ms.localMuted) ? PV_SVG.volMute : volPct <= 40 ? PV_SVG.volLow : PV_SVG.volHigh;
    }
  }

  function setPortalVinylExpanded(expanded) {
    portalState.expanded = Boolean(expanded);
    syncPortalVinylUi();
  }

  function initPortalControlsOnce() {
    if (portalState.initialized) return;
    portalState.initialized = true;

    const portalEl = $("wn-room-portal");
    const frameEl = $("wn-room-portal-frame");
    const dock = $("wn-portal-vinyl");
    const fab = $("wn-pv-fab");
    const card = $("wn-pv-card");
    const collapseBtn = $("wn-pv-collapse");
    const volEl = $("wn-pv-vol");

    frameEl?.addEventListener("load", () => {
      if (portalState.open) {
        if (portalState.loaderTimer) { clearTimeout(portalState.loaderTimer); portalState.loaderTimer = 0; }
        portalEl?.classList.add("is-loaded");
      }
    });

    collapseBtn?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      setPortalVinylExpanded(false);
    });

    card?.addEventListener("click", async (ev) => {
      const btn = ev.target?.closest?.("[data-pv-act]");
      if (!btn) return;
      ev.stopPropagation();
      const act = btn.dataset.pvAct;
      const audio = ensurePortalAudioHooks();
      if (!audio) return;

      if (act === "toggle") {
        const ms = audio.getMusicState();
        if (ms.playing) {
          if (cottage?.coListeningWith) {
            audio.setLocalMute?.(true);
            audio.pauseCloudTrack();
            showToast(`🔇 已仅本机静音暂停，不打扰${cottage.coListeningWith}继续听歌`, 2400);
          } else {
            audio.pauseCloudTrack();
            cottage?.broadcastLiveSync?.({ playing: false, track: ms.track, positionSec: ms.currentTime });
          }
        } else if (ms.track) {
          if (audio.localMuted) audio.setLocalMute?.(false);
          if (cottage) {
            cottage.coListeningWith = "";
            cottage.remoteLiveSync = null;
          }
          const ok = await audio.playCloudTrack(ms.track, { fadeIn: true });
          if (ok) cottage?.broadcastLiveSync?.({ playing: true, track: ms.track, positionSec: ms.currentTime });
        } else if (audio.hasActiveSound?.()) {
          audio.stopAll?.();
        } else if (cottage?.playTrackByOffset) {
          if (audio.localMuted) audio.setLocalMute?.(false);
          const subEl = $("wn-pv-sub");
          if (subEl) subEl.textContent = "正在调取云端黑胶…";
          const started = await cottage.playTrackByOffset(0);
          if (!started) {
            showToast("正在打开唱片机歌单…", 1800);
            setPortalVinylExpanded(false);
            cottage.openMixerModal?.();
          }
        }
        syncPortalVinylUi();
      } else if (act === "fav") {
        const ms = audio.getMusicState();
        if (ms.track?.id) cottage?.toggleTrackFavorite?.(ms.track.id);
        syncPortalVinylUi();
      } else if (act === "prev") {
        if (audio.localMuted) audio.setLocalMute?.(false);
        await cottage?.playTrackByOffset?.(-1);
        syncPortalVinylUi();
      } else if (act === "next") {
        if (audio.localMuted) audio.setLocalMute?.(false);
        await cottage?.playTrackByOffset?.(1);
        syncPortalVinylUi();
      } else if (act === "mute") {
        audio.toggleMute?.();
        persistPortalMusicVolCloud();
        syncPortalVinylUi();
      } else if (act === "studio") {
        setPortalVinylExpanded(false);
        cottage?.openMixerModal?.();
      }
    });

    volEl?.addEventListener("input", (ev) => {
      const audio = ensurePortalAudioHooks();
      if (!audio) return;
      const pct = Math.max(0, Math.min(100, Number(ev.target.value) || 0));
      audio.setMusicVolume(pct / 100);
      const volPctEl = $("wn-pv-vol-pct");
      const muteIco = $("wn-pv-mute-ico");
      if (volPctEl) volPctEl.textContent = `${pct}%`;
      if (muteIco) muteIco.innerHTML = pct <= 0 ? PV_SVG.volMute : pct <= 40 ? PV_SVG.volLow : PV_SVG.volHigh;
      persistPortalMusicVolCloud();
    });

    // Draggable edge-snap spinning mini vinyl disc (distinguishes <7px tap vs >=7px drag)
    if (fab && dock) {
      let drag = null;
      fab.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0 && ev.pointerType === "mouse") return;
        const rect = fab.getBoundingClientRect();
        drag = {
          id: ev.pointerId,
          startX: ev.clientX,
          startY: ev.clientY,
          originLeft: rect.left,
          originTop: rect.top,
          moved: false
        };
        try { fab.setPointerCapture(ev.pointerId); } catch {}
      });

      fab.addEventListener("pointermove", (ev) => {
        if (!drag || ev.pointerId !== drag.id) return;
        const dx = ev.clientX - drag.startX;
        const dy = ev.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) >= 7) {
          drag.moved = true;
          dock.classList.add("is-dragging");
          if (portalState.expanded) setPortalVinylExpanded(false);
        }
        if (!drag.moved) return;
        const maxLeft = Math.max(8, window.innerWidth - 56);
        const maxTop = Math.max(12, window.innerHeight - 62);
        const nx = Math.max(8, Math.min(maxLeft, drag.originLeft + dx));
        const ny = Math.max(12, Math.min(maxTop, drag.originTop + dy));
        dock.style.left = `${Math.round(nx)}px`;
        dock.style.top = `${Math.round(ny)}px`;
        dock.style.right = "auto";
        dock.style.bottom = "auto";
      });

      const finishDrag = (ev) => {
        if (!drag || ev.pointerId !== drag.id) return;
        const wasMoved = drag.moved;
        drag = null;
        try { fab.releasePointerCapture(ev.pointerId); } catch {}
        dock.classList.remove("is-dragging");
        if (wasMoved) {
          const rect = fab.getBoundingClientRect();
          const side = rect.left + rect.width / 2 < window.innerWidth / 2 ? "left" : "right";
          const bottom = Math.round(window.innerHeight - rect.bottom);
          applyPortalVinylPosition(side, bottom);
          try {
            localStorage.setItem(PORTAL_VINYL_POS_KEY, JSON.stringify({ side, bottom }));
          } catch {}
        } else {
          setPortalVinylExpanded(!portalState.expanded);
        }
      };
      fab.addEventListener("pointerup", finishDrag);
      fab.addEventListener("pointercancel", finishDrag);
    }

    // Auto-collapse expanded mini player card when user taps inside the Gym/Study iframe or presses Escape
    window.addEventListener("blur", () => {
      if (!portalState.open || !portalState.expanded) return;
      const simpleModal = $("wn-simple-modal");
      if (simpleModal && !simpleModal.hidden) return;
      setPortalVinylExpanded(false);
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && portalState.open && portalState.expanded) {
        setPortalVinylExpanded(false);
      }
    });
    window.addEventListener("resize", () => {
      if (portalState.open) restorePortalVinylPosition();
    });

    // Browser Back button / iOS PWA swipe-back returns cleanly to 暖居 without blank screen or music cut
    const closeIfPortalPopped = () => {
      if (portalState.open && !window.history.state?.wnPortal && !String(window.location.hash || "").startsWith("#portal-")) {
        closeRoomPortal({ fromPopState: true });
      }
    };
    window.addEventListener("popstate", closeIfPortalPopped);
    window.addEventListener("hashchange", closeIfPortalPopped);
    window.addEventListener("pageshow", (ev) => {
      const veil = $("wn-boot-veil");
      if (veil && state.authenticated) veil.hidden = true;
      const curtain = $("wn-door-curtain");
      if (curtain) curtain.hidden = true;
      if (ev.persisted || (portalState.open && !String(window.location.hash || "").startsWith("#portal-"))) {
        closeIfPortalPopped();
      }
    });
    $("wn-rp-escape-btn")?.addEventListener("click", () => closeRoomPortal());

    // Same-origin cross-room doorway bridge (Gym <-> Study <-> Cottage)
    window.addEventListener("message", (ev) => {
      if (ev.origin !== window.location.origin) return;
      const data = ev.data;
      if (!data || typeof data !== "object") return;
      if (data.type === "wn-portal-nav") {
        if (data.target === "cottage") {
          closeRoomPortal();
        } else if (data.target === "gym" || (data.target === "journal" && state.viewer?.isOwner)) {
          openRoomPortal(data.target, data.href, { replaceHistory: true });
        }
      } else if (data.type === "wn-portal-top" && typeof data.href === "string" && data.href) {
        window.location.href = data.href;
      } else if (data.type === "wn-portal-ready") {
        if (portalState.open) {
          if (portalState.loaderTimer) { clearTimeout(portalState.loaderTimer); portalState.loaderTimer = 0; }
          $("wn-room-portal")?.classList.add("is-loaded");
        }
      } else if (data.type === "wn-portal-close") {
        closeRoomPortal();
      }
    });
  }

  function resolvePortalRoomUrl(room, rawHref) {
    const fallback = room === "journal" ? "../journal/" : "../gym/";
    try {
      const url = new URL(rawHref || fallback, window.location.href);
      if (url.origin !== window.location.origin) return fallback;
      url.searchParams.set("portal", "1");
      return url.pathname + url.search + url.hash;
    } catch {
      return fallback;
    }
  }

  function openRoomPortal(room, href, { replaceHistory = false } = {}) {
    if (room === "journal" && !state.viewer?.isOwner) return;
    const portalEl = $("wn-room-portal");
    const stageEl = $("wn-room-portal-stage");
    if (!portalEl || !stageEl) {
      window.location.href = href || (room === "journal" ? "../journal/" : "../gym/");
      return;
    }
    initPortalControlsOnce();
    if (portalState.clearTimer) { clearTimeout(portalState.clearTimer); portalState.clearTimer = 0; }
    if (portalState.loaderTimer) { clearTimeout(portalState.loaderTimer); portalState.loaderTimer = 0; }
    if (portalState.escapeTimer) { clearTimeout(portalState.escapeTimer); portalState.escapeTimer = 0; }

    // Close mobile More Sheet if open so returning to 暖居 is clean
    const moreSheet = $("wn-mob-more-sheet");
    if (moreSheet && !moreSheet.hidden) closeModal("wn-mob-more-sheet");

    const wasOpen = portalState.open;
    if (!wasOpen) {
      portalState.baseTitle = document.title || portalState.baseTitle;
    }
    portalState.open = true;
    portalState.room = room;
    portalState.expanded = false; // Default collapsed into spinning mini vinyl disc!

    // Entering Kinetic Room marks the partner's latest workout as seen so returning clears the red dot!
    if (room === "gym") {
      const otherKey = state.viewer?.role === "him" ? "her" : "him";
      const seenId = state.gymSummary?.[otherKey]?.latestWorkout?.id || "";
      if (seenId) {
        state.cheeredGymWorkoutId = seenId;
        try { localStorage.setItem("withnana-seen-gym-wk-v1", seenId); } catch {}
        renderNowView();
      }
    }

    const loaderTxt = $("wn-rp-loader-txt");
    if (loaderTxt) loaderTxt.textContent = room === "journal" ? "正在推门进入午后书房…" : "正在推门进入栖光运动间…";
    const escBtn = $("wn-rp-escape-btn");
    if (escBtn) escBtn.hidden = true;

    const frameTitle = room === "journal" ? "午后书房 · Journal" : "栖光运动间 · Kinetic Room";
    document.title = frameTitle;

    portalEl.classList.remove("is-loaded");
    portalEl.hidden = false;
    document.documentElement.classList.add("wn-portal-open");
    requestAnimationFrame(() => portalEl.classList.add("is-visible"));

    // Pause Cottage & Map visual loops (RAF/pet canvas/glider) to save GPU while keeping CottageAudio playing!
    try { cottage?.setActive?.(false); } catch {}
    syncVisualOverlayPause();

    const audio = ensurePortalAudioHooks();
    if (portalState.unsub) { try { portalState.unsub(); } catch {} portalState.unsub = null; }
    if (audio?.onMusicChange) {
      portalState.unsub = audio.onMusicChange((_snap, reason) => {
        if (reason === "state") syncPortalVinylUi();
      });
    }
    restorePortalVinylPosition();
    syncPortalVinylUi();

    const targetUrl = resolvePortalRoomUrl(room, href);
    try {
      const nextHash = `#portal-${room}`;
      if (!wasOpen && !replaceHistory) {
        window.history.pushState({ wnPortal: room, url: targetUrl }, "", nextHash);
      } else {
        window.history.replaceState({ wnPortal: room, url: targetUrl }, "", nextHash);
      }
    } catch {}

    // Mount a brand-new iframe with src set BEFORE inserting into DOM:
    // Eliminates the iOS PWA joint-session-history `about:blank -> /gym/` trap that caused blank swipe-back screens!
    stageEl.innerHTML = "";
    const freshFrame = document.createElement("iframe");
    freshFrame.id = "wn-room-portal-frame";
    freshFrame.className = "wn-room-portal-frame";
    freshFrame.title = frameTitle;
    freshFrame.setAttribute("allow", "autoplay; fullscreen; geolocation; clipboard-write");
    freshFrame.addEventListener("load", () => {
      if (!portalState.open) return;
      try {
        const curHref = freshFrame.contentWindow?.location?.href || "";
        // Watchdog: if iOS WebKit ever navigates the iframe to about:blank on swipe-back, close portal immediately!
        if (!curHref || curHref === "about:blank") {
          closeRoomPortal({ fromPopState: true });
          return;
        }
      } catch {}
      if (portalState.loaderTimer) { clearTimeout(portalState.loaderTimer); portalState.loaderTimer = 0; }
      if (portalState.escapeTimer) { clearTimeout(portalState.escapeTimer); portalState.escapeTimer = 0; }
      if (escBtn) escBtn.hidden = true;
      portalEl.classList.add("is-loaded");
    });
    freshFrame.src = targetUrl;
    stageEl.appendChild(freshFrame);

    portalState.escapeTimer = window.setTimeout(() => {
      if (portalState.open && escBtn && !portalEl.classList.contains("is-loaded")) {
        escBtn.hidden = false;
      }
    }, 2400);
  }

  function closeRoomPortal({ fromPopState = false } = {}) {
    if (!portalState.open) return;
    const portalEl = $("wn-room-portal");
    const stageEl = $("wn-room-portal-stage");
    const escBtn = $("wn-rp-escape-btn");
    if (escBtn) escBtn.hidden = true;

    const closingRoom = portalState.room;
    portalState.open = false;
    portalState.room = "";
    portalState.expanded = false;
    if (closingRoom === "gym") {
      const otherKey = state.viewer?.role === "him" ? "her" : "him";
      const seenId = state.gymSummary?.[otherKey]?.latestWorkout?.id || "";
      if (seenId) {
        state.cheeredGymWorkoutId = seenId;
        try { localStorage.setItem("withnana-seen-gym-wk-v1", seenId); } catch {}
      }
      renderNowView();
      renderGymDoorwayCard();
    }
    if (portalState.loaderTimer) { clearTimeout(portalState.loaderTimer); portalState.loaderTimer = 0; }
    if (portalState.escapeTimer) { clearTimeout(portalState.escapeTimer); portalState.escapeTimer = 0; }
    if (portalState.unsub) { try { portalState.unsub(); } catch {} portalState.unsub = null; }

    document.documentElement.classList.remove("wn-portal-open");
    document.title = portalState.baseTitle || "千里暖居 · 栖光 — 振国与娜娜的双城小屋";

    if (portalEl) {
      portalEl.classList.remove("is-visible");
      portalState.clearTimer = window.setTimeout(() => {
        if (!portalState.open) {
          portalEl.hidden = true;
          portalEl.classList.remove("is-loaded");
          // Completely unmount iframe node instead of navigating to about:blank (zero history pollution!)
          if (stageEl) stageEl.innerHTML = "";
        }
      }, 190);
    }

    if (state.activeTab === "now") {
      try { cottage?.setActive?.(true); } catch {}
    }
    syncVisualOverlayPause();
    if (state.authenticated) {
      try { cottage?.notifyPresenceEnter?.(); } catch {}
      refreshLivePulse(closingRoom === "gym").catch(() => {});
    }

    if (!fromPopState && (window.history.state?.wnPortal || String(window.location.hash || "").startsWith("#portal-"))) {
      try { window.history.back(); } catch {}
      window.setTimeout(() => {
        if (!portalState.open && String(window.location.hash || "").startsWith("#portal-")) {
          try { window.history.replaceState({}, "", window.location.pathname + window.location.search); } catch {}
        }
      }, 260);
    } else if (fromPopState && String(window.location.hash || "").startsWith("#portal-")) {
      try { window.history.replaceState({}, "", window.location.pathname + window.location.search); } catch {}
    }
  }

  function playDoorTransitionToGym(href) {
    openRoomPortal("gym", href || "../gym/");
  }

  function playDoorTransitionToStudy(href) {
    openRoomPortal("journal", href || "../journal/");
  }

  function playReturnFromGymIfNeeded() {
    try { sessionStorage.removeItem("cottage-door-transition"); } catch {}
  }

  /* ==================== INIT ==================== */
  initThemeAndScrollbars();
  window.WithNanaSecurity?.initPrivacyCurtain?.();
  playReturnFromGymIfNeeded();
  bindEvents();
  document.querySelectorAll('[data-door-target="gym"]').forEach((link) => {
    link.addEventListener("pointerenter", warmGymSwrCache, { passive: true });
    link.addEventListener("pointerdown", warmGymSwrCache, { passive: true });
    link.addEventListener("touchstart", warmGymSwrCache, { passive: true });
    link.addEventListener("click", (ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
      ev.preventDefault();
      playDoorTransitionToGym(link.getAttribute("href"));
    });
  });
  document.querySelectorAll('[data-door-target="journal"]').forEach((link) => {
    link.addEventListener("click", (ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
      ev.preventDefault();
      playDoorTransitionToStudy(link.getAttribute("href"));
    });
  });
  // Trim decoded high-res photo LRU cache when backgrounded to keep idle tab memory minimal
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state.fullPhotoCache.size > 2) {
      state.fullPhotoCache.clear();
    }
  });
  checkSessionOnBoot();
})();
