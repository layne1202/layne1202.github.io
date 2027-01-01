/**
 * 栖光运动间 · Kinetic Room (/gym/) — Dual-Person Fitness & Physique Transformation Engine
 * Built with 1-RTT boot, 6 MB BoundedLruCache, dirty-tab lazy rendering, zero-idle loops,
 * WebP+EXIF-strip compression, touch-drag Before/After slider, Time-Lapse replay & Cottage doorway sync.
 */
(function () {
  "use strict";

  const GYM_CLIENT_CONSTRAINTS = Object.freeze({
    API_BASE: "/api/journal/withnana",
    GYM_BASE: "/api/journal/withnana/gym",
    API_TIMEOUT_MS: 25000,
    PHOTO_CACHE_MAX_BYTES: 6 * 1024 * 1024,
    MAX_UPLOAD_SIDE: 1280,
    MAX_THUMB_SIDE: 360,
    THEME_KEY: "kinetic-theme-mode",
    PRIVACY_BLUR_KEY: "kinetic-privacy-blur"
  });

  const SPORTS = [
    { id: "badminton", name: "羽毛球", icon: "🏸", unit: "", showDist: false },
    { id: "posture", name: "体态改善", icon: "🧘‍♀️", unit: "", showDist: false },
    { id: "fitness", name: "健身", icon: "🏋️", unit: "", showDist: false },
    { id: "swim", name: "游泳", icon: "🏊", unit: "m", showDist: true },
    { id: "cycle", name: "骑行", icon: "🚴", unit: "km", showDist: true },
    { id: "walk", name: "散步", icon: "🚶", unit: "km", showDist: true },
    { id: "incline", name: "爬坡", icon: "⛰️", unit: "km", showDist: true },
    { id: "hiit", name: "HIIT", icon: "🔥", unit: "", showDist: false }
  ];
  const LEGACY_SPORT_MAP = {
    ball: "badminton",
    yoga: "posture",
    strength: "fitness",
    hike: "incline",
    run: "walk"
  };
  const SPORT_MAP = Object.fromEntries(SPORTS.map((s) => [s.id, s]));
  function normalizeSportType(raw) {
    if (SPORT_MAP[raw]) return raw;
    if (LEGACY_SPORT_MAP[raw]) return LEGACY_SPORT_MAP[raw];
    return SPORTS[0].id;
  }

  const POSE_LABELS = {
    front: "正面",
    side: "侧面",
    back: "背面",
    gym: "训练随拍"
  };

  const INTENSITY_LABELS = {
    easy: "轻松恢复",
    moderate: "酣畅燃脂",
    hard: "突破极限"
  };

  const $ = (id) => document.getElementById(id);

  /* ==================== BOUNDED 6 MB LRU CACHE FOR FULL-RES PHOTOS ==================== */
  class BoundedLruCache {
    constructor(maxBytes) {
      this.maxBytes = maxBytes;
      this.totalBytes = 0;
      this.map = new Map();
    }
    get(key) {
      if (!this.map.has(key)) return null;
      const entry = this.map.get(key);
      this.map.delete(key);
      this.map.set(key, entry);
      return entry.value;
    }
    set(key, value) {
      const size = typeof value === "string" ? value.length * 2 : 1024;
      if (this.map.has(key)) {
        this.totalBytes -= this.map.get(key).size;
        this.map.delete(key);
      }
      while (this.totalBytes + size > this.maxBytes && this.map.size > 0) {
        const oldestKey = this.map.keys().next().value;
        this.totalBytes -= this.map.get(oldestKey).size;
        this.map.delete(oldestKey);
      }
      this.map.set(key, { value, size });
      this.totalBytes += size;
    }
    delete(key) {
      if (!this.map.has(key)) return;
      this.totalBytes -= this.map.get(key).size;
      this.map.delete(key);
    }
    clear() {
      this.map.clear();
      this.totalBytes = 0;
    }
  }

  const fullPhotoCache = new BoundedLruCache(GYM_CLIENT_CONSTRAINTS.PHOTO_CACHE_MAX_BYTES);
  const fullPhotoInFlight = new Map();

  /* ==================== APPLICATION STATE ==================== */
  const state = {
    authenticated: false,
    authConfirmed: false,
    viewer: { role: "him", isOwner: true, name: "振国", hasJournalSso: false },
    names: { him: "振国", her: "娜娜" },
    today: "",
    weekStart: "",
    workouts: [],
    photos: [],
    metrics: [],
    goals: { him: null, her: null },
    cheers: [],
    messages: [],
    coupons: [],
    activeInvites: [],
    restDays: { him: [], her: [] },
    partnerStatuses: { him: null, her: null },
    unreadChatCount: 0,
    lastChatSyncAt: "",
    postcardDataUrl: "",
    summary: null,

    activeTab: "today",
    dirtyTabs: new Set(["today", "transform", "logs", "guides"]),

    // UI Filters
    heatmapScope: "me", // me | partner | both
    photoOwnerFilter: "me", // me | partner
    poseFilter: "all", // all | front | side | back | gym
    metricChartKind: "weightKg", // weightKg | bodyFatPct | waistCm
    logsOwnerFilter: "all", // all | me | partner
    logsTypeFilter: "all",
    privacyBlur: false,
    themeMode: "auto", // auto | light | dark

    // Workout modal working state
    wkType: "badminton",
    wkIntensity: "moderate",

    // Photo upload working state
    pendingPhoto: null, // { imageData, thumbData, width, height }
    phPose: "front",
    phVis: "private",

    // Compare studio state
    cmpMode: "slider", // slider | side
    cmpList: [],
    cmpIdA: "",
    cmpIdB: "",
    cmpSplitPct: 50,

    // Time-lapse theater state
    tlFrames: [],
    tlIdx: 0,
    tlPlaying: false,
    tlSpeedMs: 1100,
    tlTimer: null,
    tlActiveLayer: "a",
    tlSessionGen: 0
  };

  let initialRouteApplied = false;

  /* ==================== UTILITIES ==================== */
  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function hasFiniteNum(v) {
    return v != null && v !== "" && Number.isFinite(Number(v));
  }

  function safeImageDataUrl(raw) {
    if (typeof raw !== "string") return "";
    const s = raw.trim();
    if (!s) return "";
    if (/^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return escapeHtml(s);
    if (/^\/api\/[^\s"'<>]+$/.test(s)) return escapeHtml(s);
    return "";
  }

  function getBeijingToday() {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function shiftDate(dateStr, deltaDays) {
    const [y, m, d] = (dateStr || getBeijingToday()).split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    return dt.toISOString().slice(0, 10);
  }

  function daysBetween(dateA, dateB) {
    if (!dateA || !dateB) return 0;
    const ms = Date.parse(`${dateB}T00:00:00Z`) - Date.parse(`${dateA}T00:00:00Z`);
    return Math.round(ms / 86400000);
  }

  function formatShortDate(dateStr) {
    if (!dateStr) return "";
    const parts = dateStr.split("-");
    return parts.length === 3 ? `${Number(parts[1])}月${Number(parts[2])}日` : dateStr;
  }

  function myRole() {
    return state.viewer?.role === "her" ? "her" : "him";
  }

  function partnerRole() {
    return myRole() === "him" ? "her" : "him";
  }

  function roleName(r) {
    return r === "her" ? state.names.her || "娜娜" : state.names.him || "振国";
  }

  function formatPace(type, durationMin, distanceKm) {
    if (!distanceKm || distanceKm <= 0 || !durationMin || durationMin <= 0) return "";
    if (type === "swim") {
      const meters = distanceKm * 1000;
      const secPer100m = Math.round((durationMin * 60) / (meters / 100));
      const m = Math.floor(secPer100m / 60);
      const s = String(secPer100m % 60).padStart(2, "0");
      return `${m}'${s}" /100m`;
    }
    if (type === "walk" || type === "incline" || type === "run" || type === "hike") {
      const secPerKm = Math.round((durationMin * 60) / distanceKm);
      const m = Math.floor(secPerKm / 60);
      const s = String(secPerKm % 60).padStart(2, "0");
      return `${m}'${s}" /km`;
    }
    if (type === "cycle") {
      const kmh = (distanceKm / (durationMin / 60)).toFixed(1);
      return `${kmh} km/h`;
    }
    return "";
  }

  function formatDistDisplay(type, distanceKm) {
    if (!distanceKm || distanceKm <= 0) return "";
    if (type === "swim") return `${Math.round(distanceKm * 1000)} m`;
    return `${Number(distanceKm).toFixed(distanceKm % 1 === 0 ? 0 : 1)} km`;
  }

  let toastTimer = null;
  function showToast(msg, ms = 2200) {
    const el = $("kr-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, ms);
  }

  async function apiFetch(fullPath, options = {}) {
    const { timeoutMs = GYM_CLIENT_CONSTRAINTS.API_TIMEOUT_MS, ...rest } = options;
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(fullPath, {
        credentials: "include",
        headers: {
          ...(rest.body ? { "Content-Type": "application/json" } : {}),
          ...(rest.headers || {})
        },
        ...rest,
        signal: ctrl?.signal
      });
      let data = null;
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        data = await res.json().catch(() => null);
      }
      return { ok: res.ok, status: res.status, data };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /* ==================== INTELLIGENT CIRCADIAN DUAL THEME ==================== */
  function isBeijingNight() {
    const bj = new Date(Date.now() + 8 * 3600 * 1000);
    const mins = bj.getUTCHours() * 60 + bj.getUTCMinutes();
    return mins >= 19 * 60 + 30 || mins < 6 * 60;
  }

  function applyThemeMode(mode, notify = false) {
    state.themeMode = ["auto", "light", "dark"].includes(mode) ? mode : "auto";
    try {
      localStorage.setItem(GYM_CLIENT_CONSTRAINTS.THEME_KEY, state.themeMode);
    } catch {}
    const isDark = state.themeMode === "dark" || (state.themeMode === "auto" && isBeijingNight());
    document.documentElement.classList.toggle("is-kinetic-dark", isDark);
    const meta = $("gym-theme-color") || document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isDark ? "#0B0D11" : "#F5F2EC");
    const appleStatus = $("gym-apple-status-bar") || document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (appleStatus) appleStatus.setAttribute("content", isDark ? "black-translucent" : "default");

    const icon = state.themeMode === "auto" ? "◐" : state.themeMode === "dark" ? "☾" : "☀";
    const text = state.themeMode === "auto" ? "智能双境" : state.themeMode === "dark" ? "暗夜馆" : "晨光白";
    document.querySelectorAll("[data-theme-icon]").forEach((el) => { el.textContent = icon; });
    document.querySelectorAll("[data-theme-text]").forEach((el) => { el.textContent = text; });
    if (notify) {
      showToast(
        state.themeMode === "auto"
          ? `已切至智能双境（当前为${isDark ? "暗夜运动馆" : "建筑晨光白"}）`
          : state.themeMode === "dark"
            ? "已锁定轻奢暗夜运动馆 ☾"
            : "已锁定建筑晨光白 ☀",
        1700
      );
    }
  }

  function cycleThemeMode() {
    const order = ["auto", "light", "dark"];
    const next = order[(order.indexOf(state.themeMode) + 1) % order.length];
    applyThemeMode(next, true);
  }

  /* ==================== PUBLIC PRIVACY SOFT-BLUR SHIELD ==================== */
  function applyPrivacyBlur(enabled, notify = false) {
    state.privacyBlur = Boolean(enabled);
    try {
      localStorage.setItem(GYM_CLIENT_CONSTRAINTS.PRIVACY_BLUR_KEY, state.privacyBlur ? "1" : "0");
    } catch {}
    document.body.classList.toggle("is-privacy-blur", state.privacyBlur);
    const pill = $("kr-transform-privacy-btn");
    const lbl = $("kr-privacy-pill-label");
    if (pill) {
      pill.classList.toggle("is-active", state.privacyBlur);
      pill.setAttribute("aria-pressed", String(state.privacyBlur));
    }
    if (lbl) lbl.textContent = state.privacyBlur ? "隐私柔焦：开（点图预览）" : "隐私柔焦：关";
    if (notify) {
      showToast(state.privacyBlur ? "已开启公共场合隐私柔焦 · 点按图片即可局部清晰" : "已关闭隐私柔焦", 1800);
    }
  }

  /* ==================== SEAMLESS COTTAGE ⇄ KINETIC ROOM DOORWAY ==================== */
  function playArrivalDoorwayIfNeeded() {
    try {
      sessionStorage.removeItem("kinetic-door-transition");
      document.documentElement.classList.remove("is-arriving-cottage");
      const curtain = $("kr-door-curtain");
      if (curtain) curtain.hidden = true;
    } catch {}
  }

  let cottagePrefetchStarted = false;
  function warmCottageSwrCache() {
    if (cottagePrefetchStarted || !state.authenticated) return;
    cottagePrefetchStarted = true;
    fetch("/api/journal/withnana/bootstrap?silent=1", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !data.ok || !data.profile) return;
        const allPhotos = Array.isArray(data.photos) ? data.photos : [];
        const visiblePhotos = allPhotos.filter((p) => p && !p.isSealed);
        const starredFirst = [
          ...visiblePhotos.filter((p) => p.isStarred),
          ...visiblePhotos.filter((p) => !p.isStarred)
        ];
        const wf = data.cottageV2?.prefs?.wallFrames || {};
        const readSlotId = (raw) => (!raw ? "" : typeof raw === "string" ? raw : String(raw.id || ""));
        const pinnedIds = new Set();
        [readSlotId(wf.frame1), readSlotId(wf.frame2)].forEach((id) => {
          if (id && id !== "__none__") pinnedIds.add(id);
        });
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
          const maxThumb = pinnedIds.has(p.id) ? 140000 : 24000;
          return {
            id: p.id, city: p.city, takenDate: p.takenDate, caption: p.caption,
            isStarred: p.isStarred, filterStyle: p.filterStyle, frameStyle: p.frameStyle,
            reunionId: p.reunionId, isSealed: p.isSealed,
            thumbData: typeof p.thumbData === "string" && p.thumbData.length <= maxThumb ? p.thumbData : ""
          };
        });
        const raw = JSON.stringify({
          savedAt: Date.now(),
          data: {
            ok: true, viewer: data.viewer, profile: data.profile, home: data.home,
            cottageV2: data.cottageV2, pets: data.pets, reunions: data.reunions,
            souvenirs: data.souvenirs, photos: lightPhotos,
            letters: (data.letters || []).map(({ body: _b, ...rest }) => rest),
            prompts: [], wishes: [], petLogs: []
          }
        });
        if (raw.length <= 520000) sessionStorage.setItem("withnana-swr-v1", raw);
      })
      .catch(() => {});
  }

  function isEmbeddedInWithNanaPortal() {
    try {
      return Boolean(window.parent && window.parent !== window && window.parent.location?.origin === window.location.origin);
    } catch {
      return false;
    }
  }

  function navigateBackToCottage(href) {
    if (isEmbeddedInWithNanaPortal()) {
      try {
        window.parent.postMessage({ type: "wn-portal-nav", target: "cottage", href: href || "../withnana/" }, window.location.origin);
        return;
      } catch {}
    }
    // Instant zero-delay return to Cottage (eliminated 260ms+660ms fake curtain lag!)
    window.location.href = href || "../withnana/";
  }

  // Native-feeling iOS PWA left-edge right-swipe back to Cottage + bfcache recovery
  (function initMobileEdgeSwipeBack() {
    let swipe = null;
    function isInsideScrolledHorizontalStrip(target) {
      let el = target && target.nodeType === 1 ? target : target?.parentElement;
      while (el && el !== document.body && el !== document.documentElement) {
        if (el.scrollWidth > el.clientWidth + 2 && el.scrollLeft > 0) return true;
        el = el.parentElement;
      }
      return false;
    }
    document.addEventListener("touchstart", (ev) => {
      if (ev.touches.length !== 1) { swipe = null; return; }
      const t = ev.touches[0];
      if (t.clientX > 28) { swipe = null; return; }
      // Don't hijack swipes while a modal, lightbox, or scrolled horizontal strip is active
      const lb = $("kr-xhs-lightbox");
      if ((lb && !lb.hidden) || document.querySelector(".kr-modal:not([hidden])") || isInsideScrolledHorizontalStrip(ev.target)) {
        swipe = null;
        return;
      }
      swipe = { x: t.clientX, y: t.clientY, at: Date.now() };
    }, { passive: true });
    document.addEventListener("touchend", (ev) => {
      if (!swipe || !ev.changedTouches.length) return;
      const t = ev.changedTouches[0];
      const dx = t.clientX - swipe.x;
      const dy = Math.abs(t.clientY - swipe.y);
      const dt = Date.now() - swipe.at;
      swipe = null;
      if (dt <= 650 && dx >= 68 && dy <= 48 && dx > dy * 1.75) {
        navigateBackToCottage("../withnana/");
      }
    }, { passive: true });
    window.addEventListener("pageshow", (ev) => {
      const curtain = $("kr-door-curtain");
      if (curtain) curtain.hidden = true;
      const veil = $("kr-boot-veil");
      if (ev.persisted && veil && state.authenticated) veil.hidden = true;
    });
  })();

  /* ==================== AUTH GATE (4-DIGIT KEYHOLE) ==================== */
  const pinState = { digits: "", busy: false, errorTimer: 0 };

  function renderPinSlots(mode = "idle") {
    const slots = document.querySelectorAll("#kr-pin-slots .kr-pin-slot");
    const len = pinState.digits.length;
    slots.forEach((slot, idx) => {
      slot.classList.toggle("is-filled", idx < len);
      slot.classList.toggle("is-current", mode === "idle" && idx === Math.min(len, 3) && len < 4);
      slot.classList.toggle("is-error", mode === "error");
    });
  }

  function showAuthBanner(msg) {
    const el = $("kr-auth-banner");
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = "";
    } else {
      el.hidden = false;
      el.textContent = msg;
    }
  }

  async function submitPinToken() {
    if (pinState.busy || pinState.digits.length !== 4) return;
    pinState.busy = true;
    showAuthBanner("");
    try {
      const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.API_BASE}/auth/token-login`, {
        method: "POST",
        body: JSON.stringify({ token: pinState.digits })
      });
      if (!res.ok) {
        renderPinSlots("error");
        showAuthBanner(res.data?.error || "时光信物不匹配，请重新轻触 4 位数字");
        if (pinState.errorTimer) clearTimeout(pinState.errorTimer);
        pinState.errorTimer = setTimeout(() => {
          pinState.digits = "";
          pinState.busy = false;
          renderPinSlots("idle");
        }, 420);
        return;
      }
      pinState.digits = "";
      pinState.busy = false;
      window.SanctuarySSO?.broadcastLogin?.();
      await bootKineticRoom();
      showToast(`欢迎来到栖光运动间，${state.viewer.name} ✦`, 1900);
    } catch {
      pinState.busy = false;
      pinState.digits = "";
      renderPinSlots("error");
      showAuthBanner("网络异常，请稍后重试");
    }
  }

  function handlePinDigit(num) {
    if (pinState.busy || pinState.digits.length >= 4) return;
    showAuthBanner("");
    pinState.digits += String(num);
    renderPinSlots("idle");
    if (pinState.digits.length === 4) {
      setTimeout(submitPinToken, 90);
    }
  }

  function dismissBootVeil() {
    const veil = $("kr-boot-veil");
    if (!veil || veil.hidden) return;
    veil.classList.add("is-done");
    setTimeout(() => { veil.hidden = true; }, 280);
  }

  let krPhoneWidget = null;

  function showAuthGate(opts = {}) {
    state.authenticated = false;
    state.authConfirmed = false;
    $("kr-app").hidden = true;
    $("kr-auth-gate").hidden = false;
    const sec = window.WithNanaSecurity;
    const passkeyEnabled = Boolean(opts?.passkeyEnabled);
    const googleEnabled = Boolean(opts?.googleQuickLoginEnabled || opts?.googleEnabled);
    const wechatTip = $("kr-wechat-tip");
    if (wechatTip) wechatTip.hidden = !sec?.isWeChatBrowser?.();
    const slot = $("kr-unified-auth-slot");
    if (slot && sec?.mountUnifiedAuthGate) {
      if (!krPhoneWidget) {
        krPhoneWidget = sec.mountUnifiedAuthGate(slot, {
          passkeyEnabled,
          googleEnabled,
          nextPath: "/gym/",
          sessionDays: 30,
          onError: (msg) => showAuthBanner(msg),
          onClearError: () => showAuthBanner(""),
          onSuccess: async () => {
            showAuthBanner("");
            window.SanctuarySSO?.broadcastLogin?.();
            await bootKineticRoom();
            if (state.authenticated) {
              showToast(`欢迎来到栖光运动间，${state.viewer.name} ✦`, 1900);
            }
          }
        });
      } else {
        krPhoneWidget.update?.({ passkeyEnabled, googleEnabled, sessionDays: 30 });
      }
    }
    const sub = $("kr-auth-sub");
    if (sub) sub.textContent = "统一身份验证 · 30 天安全免登";
    dismissBootVeil();
  }

  function clearAllPeekingPhotos() {
    document.querySelectorAll(".kr-physique-photo.is-peeking").forEach((img) => {
      if (img._peekTimer) {
        clearTimeout(img._peekTimer);
        img._peekTimer = 0;
      }
      img.classList.remove("is-peeking");
    });
  }

  function syncPasskeyNudgeUi() {
    const el = $("kr-passkey-nudge");
    const sec = window.WithNanaSecurity;
    if (!el || !sec) return;
    const dismissed = (() => {
      try { return sessionStorage.getItem("kr-pk-nudge-dismissed") === "1"; } catch { return false; }
    })();
    const myCount = Number(state.viewer?.myPasskeyCount || 0);
    const canBind = sec.isPasskeySupported() && !sec.isWeChatBrowser();
    el.hidden = !(canBind && myCount === 0 && !dismissed);
  }

  function openSecurityModal() {
    openModal("kr-security-modal");
    window.WithNanaSecurity?.renderSecurityCenterInto?.($("kr-security-center-slot"), {
      names: state.names,
      onToast: (m) => showToast(m, 2600),
      onPasskeyChanged: (d) => {
        if (state.viewer) state.viewer.myPasskeyCount = Number(d?.myPasskeyCount || 1);
        syncPasskeyNudgeUi();
      }
    });
  }

  function getPartnerName() {
    return state.viewer?.role === "him" ? (state.names?.her || "娜娜") : (state.names?.him || "振国");
  }

  function renderGymPartnerPresence(pres) {
    const pill = $("kr-partner-presence-pill");
    if (!pill) return;
    if (!pres || !pres.partnerOnline) {
      pill.hidden = true;
      pill.dataset.space = "";
      return;
    }
    const sp = pres.partnerSpace || "cottage";
    const partnerName = getPartnerName();
    const meta = window.SpacePresence?.getMeta?.(sp) || { label: "小屋", icon: "🏡" };
    const text = sp === "gym"
      ? `${partnerName}也在运动间`
      : sp === "study"
        ? `${partnerName}此刻在书房`
        : `${partnerName}此刻在小屋`;
    pill.hidden = false;
    pill.dataset.space = sp;
    pill.title = `${text} · 点击隔空挥手打招呼`;
    pill.innerHTML = `<span class="kr-pres-dot" aria-hidden="true"></span><span>${escapeHtml(meta.icon)} ${escapeHtml(text)}</span><span class="kr-pres-wave" aria-hidden="true">👋</span>`;
  }

  function startGymPresence() {
    if (!window.SpacePresence) return;
    const pill = $("kr-partner-presence-pill");
    if (pill && !pill.dataset.boundWave) {
      pill.dataset.boundWave = "1";
      pill.addEventListener("click", async () => {
        const sp = pill.dataset.space || "cottage";
        const meta = window.SpacePresence.getMeta(sp);
        await window.SpacePresence.wave();
        showToast(`👋 已向${meta.label}里的${getPartnerName()}挥手加油啦 ♡`, 2500);
      });
    }
    window.SpacePresence.start({
      space: "gym",
      onPresence: (pres) => renderGymPartnerPresence(pres),
      onWave: (_pres, fromMeta) => {
        showToast(`👋 ${getPartnerName()}${fromMeta.fromText}给你挥手加油啦 ♡`, 3200);
      }
    });
  }

  function showAppShell() {
    $("kr-auth-gate").hidden = true;
    $("kr-app").hidden = false;
    dismissBootVeil();
    startGymPresence();
  }

  function normalizeGoal(g, role, today) {
    const raw = g && typeof g === "object" ? g : {};
    return {
      ...raw,
      ownerRole: role,
      weeklyWorkouts: Math.max(1, Number(raw.weeklyWorkouts) || Number(raw.weeklySessions) || (role === "him" ? 4 : 3)),
      weeklyMinutes: Math.max(30, Number(raw.weeklyMinutes) || (role === "him" ? 180 : 150)),
      weeklyCardioKm: Math.max(1, Number(raw.weeklyCardioKm) || (role === "him" ? 15 : 10)),
      targetWeightKg: hasFiniteNum(raw.targetWeightKg) ? Number(raw.targetWeightKg) : null,
      targetBodyFatPct: hasFiniteNum(raw.targetBodyFatPct) ? Number(raw.targetBodyFatPct) : null,
      targetWaistCm: hasFiniteNum(raw.targetWaistCm) ? Number(raw.targetWaistCm) : null,
      challengeTitle:
        typeof raw.challengeTitle === "string" && raw.challengeTitle.trim()
          ? raw.challengeTitle.trim()
          : "90天体态重塑计划",
      challengeTargetSessions: Math.max(4, Number(raw.challengeTargetSessions) || 40),
      challengeStartDate: raw.challengeStartDate || today,
      challengeEndDate: raw.challengeEndDate || shiftDate(today, 90)
    };
  }

  /* ==================== COMPUTED METRICS & SUMMARY (CLIENT-SIDE O(N) SYNC) ==================== */
  function recomputeClientSummary() {
    const today = state.today || getBeijingToday();
    const weekStart = state.weekStart || computeWeekStart(today);
    state.goals = {
      him: normalizeGoal(state.goals?.him, "him", today),
      her: normalizeGoal(state.goals?.her, "her", today)
    };
    const build = (role) => {
      const list = state.workouts.filter((w) => w.ownerRole === role);
      const goal = state.goals[role];
      let weekWorkouts = 0;
      let weekMinutes = 0;
      let weekCardioKm = 0;
      let weekCalories = 0;
      let totalMinutes = 0;
      let totalCalories = 0;
      let longestRunKm = 0;
      let longestCardioKm = 0;
      let longestSwimM = 0;
      let longestSessionMin = 0;
      const activeDates = new Set();

      for (const w of list) {
        const t = normalizeSportType(w.type);
        const durMin = Number(w.durationMin) || 0;
        const kcal = Number(w.calories) || 0;
        activeDates.add(w.workoutDate);
        totalMinutes += durMin;
        totalCalories += kcal;
        if (durMin > longestSessionMin) longestSessionMin = durMin;
        if ((t === "walk" || t === "incline") && w.distanceKm > longestRunKm) longestRunKm = w.distanceKm;
        if (["walk", "incline", "cycle"].includes(t) && w.distanceKm > longestCardioKm) longestCardioKm = w.distanceKm;
        if (t === "swim" && w.distanceKm) {
          const m = Math.round(w.distanceKm * 1000);
          if (m > longestSwimM) longestSwimM = m;
        }
        if (w.workoutDate >= weekStart && w.workoutDate <= today) {
          weekWorkouts += 1;
          weekMinutes += durMin;
          weekCalories += kcal;
          if (w.distanceKm && ["swim", "cycle", "walk", "incline"].includes(t)) {
            weekCardioKm += w.distanceKm;
          }
        }
      }

      const restSet = new Set(state.restDays?.[role] || []);
      const yesterday = shiftDate(today, -1);
      let streak = 0;
      let cursor =
        activeDates.has(today) || restSet.has(today)
          ? today
          : activeDates.has(yesterday) || restSet.has(yesterday)
            ? yesterday
            : "";
      let guard = 0;
      while (cursor && (activeDates.has(cursor) || restSet.has(cursor)) && guard < 400) {
        if (activeDates.has(cursor)) streak += 1;
        cursor = shiftDate(cursor, -1);
        guard += 1;
      }

      const combined = [...new Set([...activeDates, ...restSet])].sort();
      let bestStreak = 0;
      let run = 0;
      for (let i = 0; i < combined.length; i++) {
        const d = combined[i];
        const contiguous = i > 0 && shiftDate(combined[i - 1], 1) === d;
        if (!contiguous) run = 0;
        if (activeDates.has(d)) run += 1;
        if (run > bestStreak) bestStreak = run;
      }

      const chStart = goal.challengeStartDate || "";
      const chEnd = goal.challengeEndDate || "";
      const challengeSessions = list.filter(
        (w) => (!chStart || w.workoutDate >= chStart) && (!chEnd || w.workoutDate <= chEnd)
      ).length;

      return {
        weekWorkouts,
        weekMinutes,
        weekCardioKm: Math.round(weekCardioKm * 100) / 100,
        weekCalories,
        totalWorkouts: list.length,
        totalMinutes,
        totalCalories,
        streak,
        bestStreak,
        longestRunKm: Math.round(longestRunKm * 100) / 100,
        longestCardioKm: Math.round(longestCardioKm * 100) / 100,
        longestSwimM,
        longestSessionMin,
        challengeSessions,
        isRestToday: restSet.has(today),
        lastWorkoutDate: list[0]?.workoutDate || "",
        lastWorkoutType: list[0]?.type || ""
      };
    };

    const himDates = new Set(
      state.workouts.filter((w) => w.ownerRole === "him" && w.workoutDate >= weekStart && w.workoutDate <= today).map((w) => w.workoutDate)
    );
    const herDates = new Set(
      state.workouts.filter((w) => w.ownerRole === "her" && w.workoutDate >= weekStart && w.workoutDate <= today).map((w) => w.workoutDate)
    );
    let coWorkoutDaysWeek = 0;
    for (const d of himDates) if (herDates.has(d)) coWorkoutDaysWeek += 1;

    state.summary = { today, weekStart, coWorkoutDaysWeek, him: build("him"), her: build("her") };
  }

  function computeWeekStart(dateStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dow = dt.getUTCDay();
    dt.setUTCDate(dt.getUTCDate() + (dow === 0 ? -6 : 1 - dow));
    return dt.toISOString().slice(0, 10);
  }

  /* ==================== 1-RTT BOOTSTRAP ==================== */
  const KR_SWR_KEY = "kinetic-swr-v2";
  const KR_SWR_LEGACY_KEY = "kinetic-swr-v1";
  const KR_SWR_TTL_MS = 24 * 60 * 60 * 1000;

  function stripMessageMediaForSwr(m) {
    if (!m || typeof m !== "object") return m;
    if (!m.payload || typeof m.payload !== "object") return m;
    const { imageData: _img, audioData: _aud, ...restPayload } = m.payload;
    return { ...m, payload: restPayload };
  }

  function stripStatusesMediaForSwr(statuses) {
    if (!statuses || typeof statuses !== "object") return { him: null, her: null };
    const out = {};
    for (const [role, st] of Object.entries(statuses)) {
      if (st && typeof st === "object") {
        const { avatarData: _av, ...rest } = st;
        out[role] = rest;
      } else {
        out[role] = st;
      }
    }
    return out;
  }

  function buildSwrPayload(d, includeThumbs = true) {
    return {
      savedAt: Date.now(),
      data: {
        viewer: d.viewer,
        names: d.names,
        today: d.today,
        weekStart: d.weekStart,
        workouts: (d.workouts || []).slice(0, 40),
        photos: (d.photos || [])
          .filter((p) => p && typeof p === "object" && p.visibility !== "private")
          .slice(0, 8)
          .map((p) => {
            const { imageData: _img, thumbData, ...rest } = p;
            return {
              ...rest,
              thumbData: includeThumbs && typeof thumbData === "string" && thumbData.length <= 24000 ? thumbData : ""
            };
          }),
        metrics: (d.metrics || []).slice(0, 30),
        goals: d.goals,
        cheers: (d.cheers || []).slice(0, 20),
        messages: (d.messages || []).slice(-20).map(stripMessageMediaForSwr),
        coupons: (d.coupons || []).slice(0, 20).map(stripMessageMediaForSwr),
        activeInvites: (d.activeInvites || []).slice(0, 8).map(stripMessageMediaForSwr),
        restDays: d.restDays,
        partnerStatuses: stripStatusesMediaForSwr(d.partnerStatuses),
        unreadChatCount: d.unreadChatCount || 0,
        serverTime: d.serverTime
      }
    };
  }

  function saveKineticSwr(d) {
    try {
      if (!d || !d.viewer) return;
      let raw = JSON.stringify(buildSwrPayload(d, true));
      if (raw.length > 150000) {
        raw = JSON.stringify(buildSwrPayload(d, false));
      }
      if (raw.length > 180000) return;
      try {
        localStorage.setItem(KR_SWR_KEY, raw);
      } catch {
        try { sessionStorage.setItem(KR_SWR_KEY, raw); } catch {}
      }
    } catch {}
  }

  function saveCurrentSwrSnapshot() {
    if (!state.authenticated || !state.viewer) return;
    saveKineticSwr({
      viewer: state.viewer,
      names: state.names,
      today: state.today,
      weekStart: state.weekStart,
      workouts: state.workouts,
      photos: state.photos,
      metrics: state.metrics,
      goals: state.goals,
      cheers: state.cheers,
      messages: state.messages,
      coupons: state.coupons,
      activeInvites: state.activeInvites,
      restDays: state.restDays,
      partnerStatuses: state.partnerStatuses,
      unreadChatCount: state.unreadChatCount,
      serverTime: state.lastChatSyncAt || new Date().toISOString()
    });
  }

  function loadKineticSwr() {
    try {
      let raw = null;
      try { raw = localStorage.getItem(KR_SWR_KEY); } catch {}
      if (!raw) {
        try { raw = sessionStorage.getItem(KR_SWR_KEY); } catch {}
      }
      if (!raw) return null;
      const p = JSON.parse(raw);
      if (!p?.savedAt || !p?.data?.viewer || Date.now() - p.savedAt > KR_SWR_TTL_MS) return null;
      return p.data;
    } catch { return null; }
  }

  function clearKineticSwr() {
    try { localStorage.removeItem(KR_SWR_KEY); } catch {}
    try { localStorage.removeItem(KR_SWR_LEGACY_KEY); } catch {}
    try { sessionStorage.removeItem(KR_SWR_KEY); } catch {}
    try { sessionStorage.removeItem(KR_SWR_LEGACY_KEY); } catch {}
  }

  function applyKineticBootPayload(d, isFinal = true) {
    state.authenticated = true;
    state.authConfirmed = Boolean(isFinal);
    state.viewer = d.viewer || state.viewer;
    state.names = d.names || state.names;
    state.today = d.today || getBeijingToday();
    state.weekStart = d.weekStart || computeWeekStart(state.today);
    state.workouts = (d.workouts || []).map((w) => ({ ...w, type: normalizeSportType(w.type) }));
    // Sync latest partner workout ID into shared localStorage so Cottage doorway badge clears even after direct /gym/ visits!
    try {
      const otherKey = (d.viewer?.role || state.viewer?.role) === "her" ? "him" : "her";
      const latestPartnerWk = state.workouts.find((w) => w.ownerRole === otherKey && w.id);
      if (latestPartnerWk?.id) localStorage.setItem("withnana-seen-gym-wk-v1", latestPartnerWk.id);
    } catch {}
    state.photos = d.photos || [];
    state.metrics = d.metrics || [];
    state.goals = d.goals || state.goals;
    state.cheers = d.cheers || [];
    state.messages = d.messages || [];
    state.coupons = d.coupons || [];
    state.activeInvites = d.activeInvites || [];
    state.restDays = d.restDays || { him: [], her: [] };
    state.partnerStatuses = d.partnerStatuses || { him: null, her: null };
    state.unreadChatCount = Number(d.unreadChatCount || 0);
    state.lastChatSyncAt = d.serverTime || new Date().toISOString();
    recomputeClientSummary();

    const badge = $("kr-viewer-badge");
    if (badge) {
      badge.textContent = state.viewer.name;
      badge.classList.toggle("is-her", myRole() === "her");
    }
    const isOwner = Boolean(state.viewer.isOwner);
    const studyLink = $("kr-owner-study-link");
    if (studyLink) studyLink.hidden = !isOwner;
    const hdrStudyBtn = $("kr-header-study-btn");
    if (hdrStudyBtn) hdrStudyBtn.hidden = !isOwner;
    if (isOwner && !window.__KR_STUDY_WARMED) {
      window.__KR_STUDY_WARMED = true;
      window.setTimeout(() => {
        fetch("../journal/", { credentials: "same-origin" }).catch(() => {});
      }, 1400);
    }

    showAppShell();
    if (isFinal) syncPasskeyNudgeUi();
    markAllTabsDirty();
    renderNavBadges();
    if (isFinal) window.KineticGuides?.onBoot?.();
    if (isFinal) window.KineticStrength?.onBoot?.();
    if (!initialRouteApplied) {
      initialRouteApplied = true;
      const wantGuides =
        window.location.hash === "#guides" || new URLSearchParams(window.location.search).get("tab") === "guides";
      if (wantGuides) {
        switchTab("guides");
        return;
      }
    }
    renderActiveTab();
  }

  async function bootKineticRoom() {
    let swrShown = false;
    const swr = loadKineticSwr();
    if (swr) {
      applyKineticBootPayload(swr, false);
      swrShown = true;
    }
    try {
      let res = null;
      if (window.__KR_EARLY_BOOT) {
        const early = window.__KR_EARLY_BOOT;
        window.__KR_EARLY_BOOT = null;
        try { res = await early; } catch { res = null; }
      }
      if (!res || res.status === 0 || res.status >= 502) {
        res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/bootstrap`);
      }
      if (!res || res.status === 0 || res.status >= 502) {
        await new Promise((r) => setTimeout(r, 550));
        res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/bootstrap`);
      }
      if (res.status === 401 || res.status === 403) {
        clearKineticSwr();
        showAuthGate({
          passkeyEnabled: Boolean(res.data?.passkeyEnabled),
          googleQuickLoginEnabled: Boolean(res.data?.googleQuickLoginEnabled)
        });
        return;
      }
      if (!res.ok || !res.data) {
        if (!swrShown) {
          showAuthGate({ phoneAuthEnabled: true });
          showAuthBanner(res.data?.error || "暂时无法连接到运动间服务，请稍后重试");
        } else {
          showToast("当前网络开小差，已先展示本地缓存 · 恢复后自动同步", 2800);
        }
        return;
      }
      saveKineticSwr(res.data);
      applyKineticBootPayload(res.data, true);
      // Proactively pre-warm Cottage SWR snapshot on idle (1.2s) so returning to "暖居" opens in <30ms!
      window.setTimeout(() => {
        if (state.authenticated && !document.hidden) warmCottageSwrCache();
      }, 1200);
    } catch {
      if (!swrShown) {
        showAuthGate({ phoneAuthEnabled: true });
        showAuthBanner("网络连接异常，请检查网络后重试");
      } else {
        showToast("当前离线模式，已先展示本地缓存", 2800);
      }
    }
  }

  /* ==================== DIRTY-TAB SCHEDULER ==================== */
  function markTabsDirty(...tabs) {
    for (const t of tabs.flat()) {
      if (typeof t === "string" && t) state.dirtyTabs.add(t);
    }
    renderNavBadges();
    if (state.dirtyTabs.has(state.activeTab)) {
      renderActiveTab();
    }
  }

  function upsertWorkoutLocal(workout) {
    if (!workout || !workout.id) return null;
    const saved = { ...workout, type: normalizeSportType(workout.type) };
    const idx = state.workouts.findIndex((x) => x.id === saved.id);
    if (idx >= 0) state.workouts[idx] = saved;
    else state.workouts.unshift(saved);
    state.workouts.sort(
      (a, b) =>
        String(b.workoutDate || "").localeCompare(String(a.workoutDate || "")) ||
        String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    );
    recomputeClientSummary();
    saveCurrentSwrSnapshot();
    markTabsDirty("today", "logs");
    renderNavBadges();
    renderActiveTab();
    return saved;
  }

  function markAllTabsDirty() {
    state.dirtyTabs.add("today");
    state.dirtyTabs.add("transform");
    state.dirtyTabs.add("logs");
    state.dirtyTabs.add("guides");
  }

  function renderNavBadges() {
    const pCnt = $("kr-nav-photo-cnt");
    if (pCnt) pCnt.textContent = String(state.photos.filter((p) => p.ownerRole === myRole()).length);
    const wCnt = $("kr-nav-wk-cnt");
    if (wCnt) wCnt.textContent = String(state.workouts.length);
    const unread = Math.max(0, Number(state.unreadChatCount || 0));
    const badgeText = unread > 99 ? "99+" : String(unread);
    const navUnread = $("kr-nav-chat-unread");
    if (navUnread) {
      navUnread.hidden = unread === 0;
      navUnread.textContent = badgeText;
    }
    const dockUnread = $("kr-dock-chat-unread");
    if (dockUnread) {
      dockUnread.hidden = unread === 0;
      dockUnread.textContent = badgeText;
    }
  }

  function switchTab(tab) {
    if (tab === "chat") {
      navigateBackToCottage("../withnana/#chat");
      return;
    }
    if (!["today", "transform", "logs", "guides"].includes(tab)) return;
    initialRouteApplied = true;
    clearAllPeekingPhotos();
    state.activeTab = tab;
    document.querySelectorAll(".kr-view").forEach((sec) => {
      const active = sec.id === `kr-view-${tab}`;
      sec.hidden = !active;
      sec.classList.toggle("is-active", active);
    });
    document.querySelectorAll("[data-kr-tab]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.krTab === tab);
    });
    renderActiveTab();
    window.KineticGuides?.onTabChange?.(tab);
    window.KineticStrength?.onTabChange?.(tab);
    window.scrollTo({ top: 0, behavior: "instant" });
    if (document.body) document.body.scrollTop = 0;
    if (document.documentElement) document.documentElement.scrollTop = 0;
  }

  function renderActiveTab() {
    if (!state.authenticated) return;
    const tab = state.activeTab;
    if (!state.dirtyTabs.has(tab)) return;
    state.dirtyTabs.delete(tab);
    if (tab === "today") renderTodayView();
    else if (tab === "transform") renderTransformView();
    else if (tab === "logs") renderLogsView();
    else if (tab === "guides") window.KineticGuides?.render?.();
  }

  /* ==================== TAB 1: TODAY DASHBOARD ==================== */
  function buildRingSvg(workoutsPct, minutesPct, cardioPct) {
    const ring = (r, pct, stroke) => {
      const c = 2 * Math.PI * r;
      const clamped = Math.max(0.02, Math.min(1, pct));
      const dash = (c * clamped).toFixed(2);
      const gap = c.toFixed(2);
      return `
        <circle cx="54" cy="54" r="${r}" fill="none" stroke="var(--kr-ring-track)" stroke-width="8"/>
        <circle cx="54" cy="54" r="${r}" fill="none" stroke="${stroke}" stroke-width="8" stroke-linecap="round"
                stroke-dasharray="${dash} ${gap}"/>
      `;
    };
    return `
      <svg viewBox="0 0 108 108" aria-hidden="true">
        ${ring(45, workoutsPct, "var(--kr-amber)")}
        ${ring(34, minutesPct, "var(--kr-mint)")}
        ${ring(23, cardioPct, "var(--kr-blue)")}
      </svg>
    `;
  }

  function renderTodayView() {
    const me = myRole();
    const other = partnerRole();
    const sumMe = state.summary[me];
    const sumOther = state.summary[other];
    const goalMe = state.goals[me];
    const goalOther = state.goals[other];

    // Greeting & couple pill
    const bjHr = new Date(Date.now() + 8 * 3600 * 1000).getUTCHours();
    const greet =
      bjHr < 5
        ? `夜深了，${roleName(me)}`
        : bjHr < 11
          ? `早安，${roleName(me)}`
          : bjHr < 14
            ? `午安，${roleName(me)}`
            : bjHr < 18
              ? `午后充能，${roleName(me)}`
              : `夜训时刻，${roleName(me)}`;
    $("kr-hero-greeting").textContent = greet;
    $("kr-date-kicker").textContent = `WEEK OF ${state.weekStart.slice(5)} · 本周运动`;
    const coDays = Number(state.summary.coWorkoutDaysWeek || 0);
    $("kr-couple-week-pill").innerHTML = `
      <span class="kr-pulse-dot"></span>
      <span>本周双人 ${sumMe.weekWorkouts + sumOther.weekWorkouts} 练 · ${sumMe.weekMinutes + sumOther.weekMinutes}m${coDays > 0 ? ` · 🤝 合练${coDays}天` : ""}</span>
    `;

    // Gentle Rest Day Partner Care Strip (with inline 1-tap 🫖 递姜茶 care button!)
    const otherRestToday = Boolean(state.partnerStatuses?.[other]?.isRestToday || sumOther.isRestToday);
    const restBanner = $("kr-rest-care-banner");
    if (restBanner) {
      if (otherRestToday) {
        restBanner.hidden = false;
        restBanner.innerHTML = `
          <div class="kr-rest-care-copy">
            <span class="kr-rest-care-ico">🫖</span>
            <span><strong>${escapeHtml(roleName(other))}</strong> 今天开启了温柔休整日（连胜保护盾生效），多抱抱少催促 🫶</span>
          </div>
          <button type="button" class="kr-mini-pill-btn" id="kr-rest-tea-btn">🫖 递姜茶</button>
        `;
      } else {
        restBanner.hidden = true;
        restBanner.innerHTML = "";
      }
    }

    // Active Couple Invite Countdown & 1-Tap Check-In Strip
    renderActiveInviteStrip();

    // Dual Concentric Rings Grid (Me first, then Partner; leader wears subtle 👑)
    const mMin = Number(sumMe.weekMinutes || 0);
    const oMin = Number(sumOther.weekMinutes || 0);
    const myLead = mMin > oMin && mMin > 0;
    const otherLead = oMin > mMin && oMin > 0;
    const renderRingCard = (role, s, g, isSelf, isLeader) => {
      const pWk = s.weekWorkouts / Math.max(1, g.weeklyWorkouts);
      const pMin = s.weekMinutes / Math.max(1, g.weeklyMinutes);
      const pKm = s.weekCardioKm / Math.max(1, g.weeklyCardioKm);
      const overallPct = Math.round(((Math.min(1, pWk) + Math.min(1, pMin) + Math.min(1, pKm)) / 3) * 100);
      const isRest = Boolean(state.partnerStatuses?.[role]?.isRestToday || s.isRestToday);
      return `
        <div class="kr-ring-card${isSelf ? " is-self" : ""}">
          <div class="kr-rings-svg-wrap">
            ${buildRingSvg(pWk, pMin, pKm)}
            <div class="kr-ring-center">
              <strong>${overallPct}%</strong>
              <small>周闭环</small>
            </div>
          </div>
          <div class="kr-ring-meta">
            <div class="kr-ring-meta-head">
              <span class="kr-ring-person">${isLeader ? "👑 " : ""}${escapeHtml(roleName(role))}${isSelf ? " · 我" : ""}</span>
              <span class="kr-streak-tag">${isRest ? "🛡️ 休整" : `🔥 ${s.streak}天`}</span>
            </div>
            <div class="kr-ring-stats">
              <div class="kr-ring-row">
                <span class="kr-ring-row-lbl"><i class="kr-dot is-amber"></i>次数</span>
                <strong>${s.weekWorkouts}/${g.weeklyWorkouts}</strong>
              </div>
              <div class="kr-ring-row">
                <span class="kr-ring-row-lbl"><i class="kr-dot is-mint"></i>时长</span>
                <strong>${s.weekMinutes}/${g.weeklyMinutes}m</strong>
              </div>
              <div class="kr-ring-row">
                <span class="kr-ring-row-lbl"><i class="kr-dot is-blue"></i>有氧</span>
                <strong>${s.weekCardioKm}/${g.weeklyCardioKm}km</strong>
              </div>
            </div>
          </div>
        </div>
      `;
    };

    $("kr-dual-rings-grid").innerHTML =
      renderRingCard(me, sumMe, goalMe, true, myLead) + renderRingCard(other, sumOther, goalOther, false, otherLead);

    // Single-Line Whisper-Clean Companion Chat Pulse Strip
    const nonRecalled = [...(state.messages || [])].reverse().filter((m) => !m.recalled);
    const partnerLatest = nonRecalled.find((m) => (m.fromRole || m.senderRole) === other);
    const latestMsg = state.unreadChatCount > 0 && partnerLatest ? partnerLatest : nonRecalled[0];
    const cheerEl = $("kr-latest-cheer-line");
    if (cheerEl) {
      if (latestMsg) {
        const msgRole = state.unreadChatCount > 0 ? other : (latestMsg.fromRole || latestMsg.senderRole || other);
        const fromNm = roleName(msgRole);
        const unreadTag = state.unreadChatCount > 0 ? ` · ${state.unreadChatCount}条未读` : "";
        const preview = latestMsg.textContent || latestMsg.body || "发来一条互动消息";
        cheerEl.innerHTML = `
          <span class="kr-cheer-badge">💬 ${escapeHtml(fromNm)}${escapeHtml(unreadTag)}</span>
          <span class="kr-cheer-preview-txt">${escapeHtml(preview)}</span>
          <span class="kr-pulse-arrow" aria-hidden="true">→</span>
        `;
      } else {
        cheerEl.innerHTML = `
          <span class="kr-cheer-badge">💬 小屋聊天</span>
          <span class="kr-cheer-preview-txt">去小屋聊天室和 ${escapeHtml(roleName(other))} 聊聊或互相打气</span>
          <span class="kr-pulse-arrow" aria-hidden="true">→</span>
        `;
      }
    }

    // Recent Couple Activity Feed (Top 6, full-width uncluttered stream)
    const feedEl = $("kr-recent-feed");
    const recent = state.workouts.slice(0, 6);
    if (!recent.length) {
      feedEl.innerHTML = `
        <div class="kr-empty">
          <strong>暂无打卡</strong>
          <p>点击底部「+」或右上角「+ 记一练」开启第一次流汗</p>
        </div>`;
    } else {
      feedEl.innerHTML = recent.map((w) => renderWorkoutRowHtml(w)).join("");
    }
    window.KineticGuides?.renderTodayShowcase?.();

    // PC Desktop 14-Day Duo Rhythm Matrix (zero extra network requests, computed in <0.2ms!)
    const pcBody = $("kr-pc-rhythm-body");
    if (pcBody) {
      const todayIso = state.today || getBeijingToday();
      const baseMs = Date.parse(`${todayIso}T00:00:00Z`) || Date.now();
      const days14 = [];
      for (let offset = 13; offset >= 0; offset--) {
        const d = new Date(baseMs - offset * 86400000);
        const iso = d.toISOString().slice(0, 10);
        days14.push({ iso, md: iso.slice(5).replace("-", "/"), isToday: offset === 0 });
      }
      const byRoleDate = { him: new Map(), her: new Map() };
      (state.workouts || []).forEach((w) => {
        const r = w.ownerRole === "her" ? "her" : "him";
        const dk = String(w.workoutDate || "").slice(0, 10);
        if (!dk) return;
        const cur = byRoleDate[r].get(dk) || { count: 0, mins: 0 };
        cur.count += 1;
        cur.mins += Number(w.durationMin) || 0;
        byRoleDate[r].set(dk, cur);
      });
      const renderRoleRow = (rKey, cls) => {
        const activeDays = days14.filter((d) => byRoleDate[rKey].has(d.iso)).length;
        const totalMins14 = days14.reduce((acc, d) => acc + (byRoleDate[rKey].get(d.iso)?.mins || 0), 0);
        return `
          <div class="kr-pcr-row">
            <div class="kr-pcr-who">
              <strong class="kr-pcr-name">${escapeHtml(roleName(rKey))}</strong>
              <small>${activeDays}/14 天 · ${totalMins14}m</small>
            </div>
            <div class="kr-pcr-dots">
              ${days14
                .map((d) => {
                  const info = byRoleDate[rKey].get(d.iso);
                  const lvl = !info ? 0 : info.mins >= 45 || info.count >= 2 ? 2 : 1;
                  return `<span class="kr-pcr-cell is-${cls} lvl-${lvl}${d.isToday ? " is-today" : ""}" title="${escapeHtml(d.iso)} ${escapeHtml(roleName(rKey))}${info ? ` · ${info.count} 练 ${info.mins} 分钟` : " · 休整"}"><em>${escapeHtml(d.iso.slice(8))}</em></span>`;
                })
                .join("")}
            </div>
          </div>
        `;
      };
      const coDays14 = days14.filter((d) => byRoleDate.him.has(d.iso) && byRoleDate.her.has(d.iso)).length;
      const totalAll14 = days14.reduce(
        (acc, d) => acc + (byRoleDate.him.get(d.iso)?.count || 0) + (byRoleDate.her.get(d.iso)?.count || 0),
        0
      );
      pcBody.innerHTML = `
        <div class="kr-pcr-matrix">
          ${renderRoleRow(me, me === "her" ? "coral" : "amber")}
          ${renderRoleRow(other, other === "her" ? "coral" : "amber")}
        </div>
        <div class="kr-pcr-foot">
          <span>近 14 日双人共 <b>${totalAll14}</b> 次运动 · 同天合练 <b>${coDays14}</b> 天</span>
          <span class="kr-pcr-legend"><i class="is-amber"></i> 打卡 <i class="is-strong"></i> 45m+ 深度燃脂</span>
        </div>
      `;
    }
  }

  function hasJoinedPartnerWorkout(w) {
    if (!w || w.ownerRole === myRole()) return false;
    return state.workouts.some(
      (x) =>
        x.ownerRole === myRole() &&
        (x.joinedFromId === w.id ||
          (x.workoutDate === w.workoutDate && normalizeSportType(x.type) === normalizeSportType(w.type) && x.durationMin === w.durationMin))
    );
  }

  function renderActiveInviteStrip() {
    const strip = $("kr-active-invite-strip");
    if (!strip) return;
    const me = myRole();
    const list = (state.activeInvites || []).filter((m) => !m.recalled && m.msgType === "invite");
    const accepted = list.find((m) => m.payload?.status === "accepted");
    const pendingForMe = list.find((m) => m.payload?.status === "pending" && m.toRole === me);
    const active = accepted || pendingForMe;
    if (!active) {
      strip.hidden = true;
      strip.innerHTML = "";
      return;
    }
    const p = active.payload || {};
    const sp = SPORT_MAP[normalizeSportType(p.sport)] || SPORTS[0];
    const loc = p.location ? ` · ${p.location}` : "";
    strip.hidden = false;
    if (p.status === "accepted") {
      strip.innerHTML = `
        <div class="kr-ais-copy">
          <span class="kr-ais-badge is-accepted">🤝 待赴约</span>
          <strong>${sp.icon} ${escapeHtml(p.sportLabel || sp.name)} · ${escapeHtml(p.scheduledTime || "今晚")}${escapeHtml(loc)}</strong>
        </div>
        <div class="kr-ais-acts">
          <button type="button" class="kr-mini-pill-btn is-accent" data-strip-checkin="${escapeHtml(active.id)}">⚡ 去打卡</button>
          <button type="button" class="kr-mini-pill-btn" data-strip-cal="${escapeHtml(active.id)}">📅 加日历</button>
        </div>
      `;
    } else {
      strip.innerHTML = `
        <div class="kr-ais-copy">
          <span class="kr-ais-badge is-pending">💌 收到约练</span>
          <strong>${escapeHtml(roleName(active.fromRole))}约你 ${sp.icon} ${escapeHtml(p.sportLabel || sp.name)} · ${escapeHtml(p.scheduledTime || "今晚")}${escapeHtml(loc)}</strong>
        </div>
        <div class="kr-ais-acts">
          <button type="button" class="kr-mini-pill-btn is-accent" data-strip-accept="${escapeHtml(active.id)}">✅ 应战</button>
          <button type="button" class="kr-mini-pill-btn" data-kr-jump="chat">去陪练 →</button>
        </div>
      `;
    }
  }

  function renderWorkoutRowHtml(w) {
    const sp = SPORT_MAP[normalizeSportType(w.type)] || SPORTS[0];
    const isMine = w.ownerRole === myRole();
    const whoLabel = roleName(w.ownerRole);
    const distStr = formatDistDisplay(w.type, w.distanceKm);
    const paceStr = formatPace(w.type, w.durationMin, w.distanceKm);
    const isRecentPartner = !isMine && Math.abs(daysBetween(w.workoutDate, state.today || getBeijingToday())) <= 2;
    const alreadyJoined = isRecentPartner && hasJoinedPartnerWorkout(w);

    return `
      <article class="kr-log-item" data-wk-id="${escapeHtml(w.id)}">
        <div class="kr-log-ico" aria-hidden="true">${sp.icon}</div>
        <div class="kr-log-main">
          <div class="kr-log-top">
            <div class="kr-log-title">
              <span>${escapeHtml(w.title || sp.name)}</span>
              <span class="kr-tag ${w.ownerRole === "her" ? "is-coral" : "is-amber"}">${escapeHtml(whoLabel)}</span>
              ${w.joinedFromId ? `<span class="kr-tag is-mint">🤝 合练</span>` : ""}
            </div>
            <span class="kr-log-date">${escapeHtml(w.workoutDate)}</span>
          </div>
          <div class="kr-log-metrics">
            <span class="kr-tag is-mint">${w.durationMin} 分钟</span>
            ${distStr ? `<span class="kr-tag is-blue">${escapeHtml(distStr)}</span>` : ""}
            ${paceStr ? `<span class="kr-tag">${escapeHtml(paceStr)}</span>` : ""}
            ${Number(w.calories) > 0 ? `<span class="kr-tag">${Math.round(Number(w.calories))} kcal</span>` : ""}
            <span class="kr-tag">${escapeHtml(INTENSITY_LABELS[w.intensity] || "酣畅燃脂")}</span>
            ${w.location ? `<span class="kr-tag">📍 ${escapeHtml(w.location)}</span>` : ""}
          </div>
          ${w.note ? `<p class="kr-log-note">${escapeHtml(w.note)}</p>` : ""}
          <div class="kr-log-actions">
            ${
              isMine
                ? `<button type="button" class="kr-mini-btn" data-edit-wk="${escapeHtml(w.id)}">编辑</button>
                   <button type="button" class="kr-mini-btn" data-note-wk="${escapeHtml(w.id)}">📕 晒笔记</button>
                   <button type="button" class="kr-mini-btn" data-share-wk="${escapeHtml(w.id)}">💬 发聊天</button>
                   <button type="button" class="kr-mini-btn is-danger" data-del-wk="${escapeHtml(w.id)}">删除</button>
                   ${w.cheeredByPartner ? `<span class="kr-mini-btn is-cheered">👏 ${escapeHtml(roleName(partnerRole()))}：${escapeHtml(w.cheerNote || "加油！")}</span>` : ""}`
                : `${
                     isRecentPartner
                       ? alreadyJoined
                         ? `<span class="kr-mini-btn is-joined">🤝 已合练 ✓</span>`
                         : `<button type="button" class="kr-mini-btn is-join-cta" data-join-wk="${escapeHtml(w.id)}">🤝 我也一起练了</button>`
                       : ""
                   }
                   <button type="button" class="kr-mini-btn${w.cheeredByPartner ? " is-cheered" : ""}" data-cheer-wk="${escapeHtml(w.id)}">
                     ${w.cheeredByPartner ? `👏 已夸夸` : `👏 夸夸`}
                   </button>`
            }
          </div>
        </div>
      </article>
    `;
  }

  function renderHeatmap() {
    const wrap = $("kr-heatmap-wrap");
    const foot = $("kr-heatmap-foot");
    if (!wrap) return;
    const scope = state.heatmapScope;
    const me = myRole();
    const other = partnerRole();
    const filtered =
      scope === "both"
        ? state.workouts
        : state.workouts.filter((w) => w.ownerRole === (scope === "me" ? me : other));

    const minByDate = new Map();
    for (const w of filtered) {
      minByDate.set(w.workoutDate, (minByDate.get(w.workoutDate) || 0) + w.durationMin);
    }

    // 13 weeks (~3 months / 91 days) compact crisp matrix ending today
    const weeks = 13;
    const today = state.today || getBeijingToday();
    const endDt = new Date(`${today}T00:00:00Z`);
    const endDow = (endDt.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
    const totalCells = (weeks - 1) * 7 + (endDow + 1);
    const startStr = shiftDate(today, -(totalCells - 1));

    const recentWorkouts = filtered.filter((w) => w.workoutDate >= startStr && w.workoutDate <= today).length;
    let activeDays = 0;
    const cells = [];
    for (let i = 0; i < totalCells; i++) {
      const dStr = shiftDate(startStr, i);
      const mins = minByDate.get(dStr) || 0;
      let lv = 0;
      if (mins > 0) {
        activeDays += 1;
        lv = mins >= 90 ? 4 : mins >= 55 ? 3 : mins >= 30 ? 2 : 1;
      }
      cells.push(`<div class="kr-hm-cell" data-lv="${lv}" title="${dStr}${mins ? ` · ${mins} 分钟` : " · 休息日"}"></div>`);
    }
    wrap.innerHTML = `<div class="kr-hm-grid">${cells.join("")}</div>`;
    if (foot) {
      foot.innerHTML = `
        <span>近 3 个月累计流汗 <strong>${activeDays}</strong> 天 · 共 <strong>${recentWorkouts}</strong> 次打卡</span>
        <span class="kr-hm-legend">少 <i class="kr-hm-cell" data-lv="0"></i><i class="kr-hm-cell" data-lv="1"></i><i class="kr-hm-cell" data-lv="2"></i><i class="kr-hm-cell" data-lv="3"></i><i class="kr-hm-cell" data-lv="4"></i> 多</span>
      `;
    }
  }

  /* ==================== TAB 2: BODY TRANSFORMATION TIMELINE ==================== */
  function getFilteredPhotos() {
    const targetRole = state.photoOwnerFilter === "partner" ? partnerRole() : myRole();
    return state.photos.filter((p) => {
      if (p.ownerRole !== targetRole) return false;
      if (state.poseFilter !== "all" && p.pose !== state.poseFilter) return false;
      return true;
    });
  }

  function renderTransformView() {
    const banner = $("kr-compare-banner");
    const tl = $("kr-photo-timeline");
    if (!state.authConfirmed) {
      if (banner) {
        banner.hidden = true;
        banner.innerHTML = "";
      }
      if (tl) {
        tl.innerHTML = `<div class="kr-empty"><strong>正在校验私密体态档案…</strong><p>服务端身份验证通过后立即安全呈现你的体态时间线</p></div>`;
      }
      return;
    }

    const list = getFilteredPhotos();
    const isViewingMine = state.photoOwnerFilter === "me";

    // Dynamic partner shared count & 1-tap "Lock All Private" control
    const mySharedCount = state.photos.filter((p) => p.ownerRole === myRole() && p.visibility === "shared").length;
    const partnerSharedCount = state.photos.filter((p) => p.ownerRole === partnerRole() && p.visibility === "shared").length;
    const lockAllBtn = $("kr-lock-all-photos-btn");
    const lockAllLbl = $("kr-lock-all-label");
    if (lockAllBtn) {
      lockAllBtn.hidden = !(isViewingMine && mySharedCount > 0);
      if (lockAllLbl) lockAllLbl.textContent = `全部私密 (${mySharedCount})`;
    }
    const partnerTabBtn = document.querySelector('#kr-photo-owner-seg button[data-photo-owner="partner"]');
    if (partnerTabBtn) {
      partnerTabBtn.textContent = partnerSharedCount > 0 ? `TA 开放 (${partnerSharedCount})` : "TA 的";
    }
    const tlBtn = $("kr-open-timelapse-btn");
    const heroBtns = document.querySelector("#kr-view-transform .kr-hero-btns");
    if (tlBtn) tlBtn.hidden = list.length < 5;
    if (heroBtns) heroBtns.classList.toggle("is-two-btns", list.length < 5);

    // Quick First vs Latest Compare Banner
    if (list.length >= 2) {
      const newest = list[0];
      const oldest = list[list.length - 1];
      const span = Math.max(0, daysBetween(oldest.takenDate, newest.takenDate));
      const dw =
        hasFiniteNum(oldest.weightKg) && hasFiniteNum(newest.weightKg)
          ? ` · 体重 ${Number(newest.weightKg) - Number(oldest.weightKg) >= 0 ? "+" : ""}${(Number(newest.weightKg) - Number(oldest.weightKg)).toFixed(1)} kg`
          : "";
      const dwst =
        hasFiniteNum(oldest.waistCm) && hasFiniteNum(newest.waistCm)
          ? ` · 腰围 ${Number(newest.waistCm) - Number(oldest.waistCm) >= 0 ? "+" : ""}${(Number(newest.waistCm) - Number(oldest.waistCm)).toFixed(1)} cm`
          : "";
      banner.hidden = false;
      banner.innerHTML = `
        <div class="kr-cb-thumbs">
          <img src="${safeImageDataUrl(oldest.thumbData)}" alt="起点" class="kr-physique-photo" loading="lazy" decoding="async">
          <span class="kr-cb-arrow">→</span>
          <img src="${safeImageDataUrl(newest.thumbData)}" alt="最新" class="kr-physique-photo" loading="lazy" decoding="async">
          <div class="kr-cb-copy">
            <strong>Day 1 ⇄ Day ${span + 1} · 一键滑动对比</strong>
            <small>${oldest.takenDate} → ${newest.takenDate}（跨度 ${span} 天${dw}${dwst}）</small>
          </div>
        </div>
        <button type="button" class="kr-btn-primary" id="kr-banner-cmp-go">⇄ 立即拉帘对比</button>
      `;
      $("kr-banner-cmp-go")?.addEventListener("click", () => openCompareStudio(oldest.id, newest.id));
    } else {
      banner.hidden = true;
      banner.innerHTML = "";
    }

    if (!list.length) {
      tl.innerHTML = `
        <div class="kr-empty">
          <strong>${isViewingMine ? "时间线虚位以待" : `🔒 ${escapeHtml(roleName(partnerRole()))} 暂未开放体态照`}</strong>
          <p>${isViewingMine ? "体态照默认仅自己可见，随时可单张设为对 TA 开放。" : "双方体态照默认严格私密；当对方主动开放某张蜕变照时，会呈现在这里供你夸夸鼓励。"}</p>
          ${
            isViewingMine
              ? `<button type="button" class="kr-btn-primary" id="kr-tl-empty-upload">+ 拍第 1 张私密体态照</button>`
              : `<button type="button" class="kr-btn-ghost" id="kr-tl-cheer-partner">👏 去给 ${escapeHtml(roleName(partnerRole()))} 的运动加油</button>`
          }
        </div>`;
      $("kr-tl-empty-upload")?.addEventListener("click", () => openPhotoUploadModal());
      $("kr-tl-cheer-partner")?.addEventListener("click", () => switchTab("today"));
      return;
    }

    // Compute Day 1 baseline from earliest photo in this person's timeline
    const baselineDate = list[list.length - 1].takenDate;
    tl.innerHTML = list
      .map((p, idx) => {
        const dayNum = Math.max(1, daysBetween(baselineDate, p.takenDate) + 1);
        const isFirst = idx === list.length - 1;
        const visBadge =
          p.visibility === "private"
            ? `<span class="kr-tag is-coral">🔒 仅自己</span>`
            : `<span class="kr-tag is-mint">✦ 对TA开放</span>`;
        const quickVisPill = isViewingMine
          ? `<button type="button" class="kr-tl-vis-pill${p.visibility === "shared" ? " is-shared" : ""}" data-toggle-vis="${escapeHtml(p.id)}" title="${p.visibility === "private" ? "点击对 TA 开放此照" : "点击设为仅自己可见"}">${p.visibility === "private" ? "🔒 私密" : "✦ 已开放"}</button>`
          : "";
        return `
          <article class="kr-tl-item${isFirst ? " is-first" : ""}" data-photo-id="${escapeHtml(p.id)}">
            <span class="kr-tl-node" aria-hidden="true"></span>
            <div class="kr-tl-photo-wrap">
              <button type="button" class="kr-tl-photo-btn" data-open-photo="${escapeHtml(p.id)}" title="点击查看高清原图">
                <img src="${safeImageDataUrl(p.thumbData)}" alt="${escapeHtml(p.takenDate)} 体态照" class="kr-physique-photo" loading="lazy" decoding="async">
                <span class="kr-tl-pose-chip">${escapeHtml(POSE_LABELS[p.pose] || p.pose)}</span>
              </button>
              ${quickVisPill}
            </div>
            <div class="kr-tl-info">
              <div>
                <div class="kr-tl-head">
                  <span class="kr-tl-day-badge">
                    <span class="kr-day-pill">DAY ${dayNum}</span>
                    <span>${escapeHtml(p.takenDate)}</span>
                  </span>
                  ${isViewingMine ? visBadge : ""}
                </div>
                <div class="kr-tl-stats">
                  ${hasFiniteNum(p.weightKg) ? `<span class="kr-tag is-amber">体重 ${Number(p.weightKg)} kg</span>` : ""}
                  ${hasFiniteNum(p.bodyFatPct) ? `<span class="kr-tag is-blue">体脂 ${Number(p.bodyFatPct)}%</span>` : ""}
                  ${hasFiniteNum(p.waistCm) ? `<span class="kr-tag is-mint">腰围 ${Number(p.waistCm)} cm</span>` : ""}
                </div>
                ${p.note ? `<p class="kr-tl-note">${escapeHtml(p.note)}</p>` : ""}
              </div>
              <div class="kr-tl-actions">
                <button type="button" class="kr-mini-btn" data-open-photo="${escapeHtml(p.id)}">查看详情</button>
                ${list.length >= 2 ? `<button type="button" class="kr-mini-btn" data-cmp-from="${escapeHtml(p.id)}">⇄ 选此照对比</button>` : ""}
                ${
                  isViewingMine
                    ? `<button type="button" class="kr-mini-btn" data-toggle-vis="${escapeHtml(p.id)}">${p.visibility === "private" ? "改为对TA开放" : "设为仅自己"}</button>
                       ${p.cheeredByPartner ? `<span class="kr-mini-btn is-cheered">👏 ${escapeHtml(roleName(partnerRole()))}夸赞过</span>` : ""}`
                    : `<button type="button" class="kr-mini-btn${p.cheeredByPartner ? " is-cheered" : ""}" data-cheer-photo="${escapeHtml(p.id)}">${p.cheeredByPartner ? "👏 已夸赞" : "👏 夸夸变化"}</button>`
                }
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  /* ==================== TAB 3: LOGS, SUMMARY STRIP, METRIC CURVE & HEATMAP ==================== */
  function renderLogsView() {
    const s = state.summary[myRole()];
    const hours = (s.totalMinutes / 60).toFixed(1);
    $("kr-pb-grid").innerHTML = `
      <div class="kr-pb-card">
        <div class="kr-pb-lbl">累计打卡</div>
        <div class="kr-pb-val">${s.totalWorkouts}<small>次</small></div>
        <div class="kr-pb-sub">共流汗 ${hours} 小时</div>
      </div>
      <div class="kr-pb-card">
        <div class="kr-pb-lbl">自律连胜</div>
        <div class="kr-pb-val">${s.streak}<small>天</small></div>
        <div class="kr-pb-sub">最长纪录 ${s.bestStreak} 天</div>
      </div>
      <div class="kr-pb-card">
        <div class="kr-pb-lbl">累计燃脂</div>
        <div class="kr-pb-val">${s.totalCalories.toLocaleString()}<small>kcal</small></div>
        <div class="kr-pb-sub">最长单次 ${s.longestSessionMin} 分钟</div>
      </div>
    `;

    renderBodyMetricChart();
    renderHeatmap();

    // Type filter chips
    const typeBar = $("kr-logs-type-filter");
    if (typeBar) {
      typeBar.innerHTML = [
        `<button type="button" class="${state.logsTypeFilter === "all" ? "is-active" : ""}" data-log-type="all">全部项目</button>`,
        ...SPORTS.map(
          (sp) =>
            `<button type="button" class="${state.logsTypeFilter === sp.id ? "is-active" : ""}" data-log-type="${sp.id}">${sp.icon} ${sp.name}</button>`
        )
      ].join("");
    }

    const filtered = state.workouts.filter((w) => {
      if (state.logsOwnerFilter === "me" && w.ownerRole !== myRole()) return false;
      if (state.logsOwnerFilter === "partner" && w.ownerRole !== partnerRole()) return false;
      if (state.logsTypeFilter !== "all" && w.type !== state.logsTypeFilter) return false;
      return true;
    });

    const listEl = $("kr-logs-list");
    if (!filtered.length) {
      listEl.innerHTML = `<div class="kr-empty"><strong>该筛选条件下暂无打卡记录</strong><p>切换上方筛选或点击右上角记录一次新训练。</p></div>`;
    } else {
      listEl.innerHTML = filtered.map((w) => renderWorkoutRowHtml(w)).join("");
    }
  }

  function renderBodyMetricChart() {
    const kind = state.metricChartKind;
    const cfg = {
      weightKg: { title: "体重走势 (kg)", unit: "kg", color: "var(--kr-amber)", goalKey: "targetWeightKg" },
      bodyFatPct: { title: "体脂率走势 (%)", unit: "%", color: "var(--kr-blue)", goalKey: "targetBodyFatPct" },
      waistCm: { title: "腰围走势 (cm)", unit: "cm", color: "var(--kr-mint)", goalKey: "targetWaistCm" }
    }[kind];
    $("kr-metric-chart-title").textContent = cfg.title;

    const myMetrics = state.metrics
      .filter((m) => m.ownerRole === myRole() && hasFiniteNum(m[kind]))
      .slice()
      .sort((a, b) => a.logDate.localeCompare(b.logDate))
      .slice(-24);

    const box = $("kr-metric-chart-box");
    const mini = $("kr-metric-recent-list");
    const rawGoalVal = state.goals[myRole()]?.[cfg.goalKey];
    const goalVal = hasFiniteNum(rawGoalVal) ? Number(rawGoalVal) : null;

    if (!myMetrics.length) {
      box.innerHTML = `<div class="kr-empty"><strong>尚未记录${cfg.title.slice(0, 2)}数据</strong><p>上传体态照时填上体重/腰围，或点击「+ 体征」即可生成趋势曲线。</p></div>`;
      mini.innerHTML = "";
      return;
    }

    const vals = myMetrics.map((m) => Number(m[kind]));
    if (goalVal !== null) vals.push(goalVal);
    const minV = Math.floor(Math.min(...vals) - 1);
    const maxV = Math.ceil(Math.max(...vals) + 1);
    const span = Math.max(1, maxV - minV);

    const W = 480;
    const H = 190;
    const pad = { top: 18, right: 18, bottom: 26, left: 36 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;
    const xOf = (i) => pad.left + (myMetrics.length === 1 ? iw / 2 : (iw * i) / (myMetrics.length - 1));
    const yOf = (v) => pad.top + ih - ((v - minV) / span) * ih;

    const pts = myMetrics.map((m, i) => ({ x: xOf(i), y: yOf(Number(m[kind])), val: Number(m[kind]), date: m.logDate }));
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const cx = ((pts[i - 1].x + pts[i].x) / 2).toFixed(1);
      d += ` C ${cx} ${pts[i - 1].y.toFixed(1)}, ${cx} ${pts[i].y.toFixed(1)}, ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
    }
    const area = `${d} L ${pts[pts.length - 1].x.toFixed(1)} ${(pad.top + ih).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(pad.top + ih).toFixed(1)} Z`;

    const goalLine =
      goalVal !== null
        ? `<line x1="${pad.left}" y1="${yOf(goalVal).toFixed(1)}" x2="${W - pad.right}" y2="${yOf(goalVal).toFixed(1)}" stroke="${cfg.color}" stroke-dasharray="4 4" stroke-opacity="0.7"/>
           <text x="${W - pad.right}" y="${(yOf(goalVal) - 5).toFixed(1)}" text-anchor="end" font-size="10" fill="${cfg.color}">目标 ${goalVal}${cfg.unit}</text>`
        : "";
    const latestPt = pts[pts.length - 1];

    box.innerHTML = `
      <div class="kr-chart-readout" id="kr-metric-readout">
        <span>轻点曲线节点</span>
        <strong>${escapeHtml(latestPt.date)} · ${latestPt.val}${cfg.unit}</strong>
      </div>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${cfg.title}">
        <defs>
          <linearGradient id="krMetricGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${cfg.color}" stop-opacity="0.24"/>
            <stop offset="100%" stop-color="${cfg.color}" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <line x1="${pad.left}" y1="${pad.top}" x2="${W - pad.right}" y2="${pad.top}" stroke="currentColor" stroke-opacity="0.1"/>
        <line x1="${pad.left}" y1="${pad.top + ih / 2}" x2="${W - pad.right}" y2="${pad.top + ih / 2}" stroke="currentColor" stroke-opacity="0.1"/>
        <line x1="${pad.left}" y1="${pad.top + ih}" x2="${W - pad.right}" y2="${pad.top + ih}" stroke="currentColor" stroke-opacity="0.14"/>
        <text x="${pad.left - 6}" y="${pad.top + 4}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.6">${maxV}</text>
        <text x="${pad.left - 6}" y="${pad.top + ih + 3}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.6">${minV}</text>
        ${goalLine}
        ${pts.length > 1 ? `<path d="${area}" fill="url(#krMetricGrad)"/><path d="${d}" fill="none" stroke="${cfg.color}" stroke-width="2.6" stroke-linecap="round"/>` : ""}
        ${pts
          .map(
            (p, idx) =>
              `<g data-metric-pt="${idx}" style="cursor:pointer">
                 <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="14" fill="transparent" tabindex="0" role="button" aria-label="${escapeHtml(p.date)} ${p.val}${cfg.unit}"></circle>
                 <circle class="kr-chart-dot" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${idx === pts.length - 1 ? 5 : 4}" fill="${cfg.color}" stroke="var(--kr-surface-solid)" stroke-width="1.6"><title>${escapeHtml(p.date)} · ${p.val}${cfg.unit}</title></circle>
               </g>`
          )
          .join("")}
        ${
          pts.length === 1
            ? `<text x="${pts[0].x.toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.72">${escapeHtml(pts[0].date.slice(5))} (${pts[0].val}${cfg.unit})</text>`
            : `<text x="${pts[0].x.toFixed(1)}" y="${H - 6}" text-anchor="start" font-size="10" fill="currentColor" opacity="0.65">${escapeHtml(pts[0].date.slice(5))}</text>
               <text x="${pts[pts.length - 1].x.toFixed(1)}" y="${H - 6}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.65">${escapeHtml(pts[pts.length - 1].date.slice(5))} (${pts[pts.length - 1].val}${cfg.unit})</text>`
        }
      </svg>
    `;

    const selectPt = (idx) => {
      const p = pts[idx];
      if (!p) return;
      const ro = $("kr-metric-readout");
      if (ro) ro.innerHTML = `<span>已选中节点</span><strong>${escapeHtml(p.date)} · ${p.val}${cfg.unit}</strong>`;
      box.querySelectorAll(".kr-chart-dot").forEach((dot, i) => {
        dot.setAttribute("r", i === idx ? "6" : "4");
      });
    };
    box.querySelectorAll("[data-metric-pt]").forEach((gEl) => {
      const idx = Number(gEl.dataset.metricPt);
      gEl.addEventListener("click", () => selectPt(idx));
      gEl.addEventListener("pointerenter", () => selectPt(idx));
      gEl.addEventListener("focusin", () => selectPt(idx));
    });

    const recentChips = myMetrics.slice(-5).reverse();
    mini.innerHTML = recentChips
      .map(
        (m) => `
        <span class="kr-metric-chip">
          <span>${m.logDate.slice(5)} · <strong>${m[kind]}${cfg.unit}</strong></span>
          <button type="button" data-del-metric="${escapeHtml(m.id)}" title="删除这条记录" aria-label="删除">×</button>
        </span>`
      )
      .join("");
  }

  /* ==================== MODAL 8: UNIFIED SETTINGS HUB ==================== */
  function openGoalsModal() {
    renderGoalsView();
    openModal("kr-goals-modal");
  }

  function renderGoalsView() {
    const me = myRole();
    const other = partnerRole();
    const g = state.goals[me];
    const s = state.summary[me];
    const gOther = state.goals[other];
    const sOther = state.summary[other];
    if (!g || !s || !$("kr-challenge-hero")) return;

    // Stage Challenge Hero
    const pct = Math.min(100, Math.round((s.challengeSessions / Math.max(1, g.challengeTargetSessions)) * 100));
    const daysLeft = Math.max(0, daysBetween(state.today, g.challengeEndDate || state.today));
    $("kr-challenge-hero").innerHTML = `
      <div class="kr-ch-top">
        <div>
          <span class="kr-kicker">ACTIVE CHALLENGE · 当前阶段挑战</span>
          <h2>${escapeHtml(g.challengeTitle)}</h2>
        </div>
        <strong style="font-size:1.35rem;font-variant-numeric:tabular-nums;">${s.challengeSessions} / ${g.challengeTargetSessions} 练 (${pct}%)</strong>
      </div>
      <div class="kr-ch-progress-track">
        <div class="kr-ch-progress-fill" style="width:${pct}%"></div>
      </div>
      <div class="kr-ch-meta">
        <span>周期：${escapeHtml(g.challengeStartDate)} → ${escapeHtml(g.challengeEndDate)}</span>
        <span>剩余 <strong>${daysLeft}</strong> 天 · 还差 <strong>${Math.max(0, g.challengeTargetSessions - s.challengeSessions)}</strong> 练达成</span>
      </div>
    `;

    // Populate Form
    $("kr-goal-wk").value = g.weeklyWorkouts;
    $("kr-goal-min").value = g.weeklyMinutes;
    $("kr-goal-km").value = g.weeklyCardioKm;
    $("kr-goal-weight").value = g.targetWeightKg ?? "";
    $("kr-goal-fat").value = g.targetBodyFatPct ?? "";
    $("kr-goal-waist").value = g.targetWaistCm ?? "";
    $("kr-goal-ch-title").value = g.challengeTitle;
    $("kr-goal-ch-sessions").value = g.challengeTargetSessions;
    $("kr-goal-ch-start").value = g.challengeStartDate;
    $("kr-goal-ch-end").value = g.challengeEndDate;

    // Body Gap Summary Card
    const myLatestWeight = state.metrics.find((m) => m.ownerRole === me && hasFiniteNum(m.weightKg))?.weightKg ?? null;
    const myLatestFat = state.metrics.find((m) => m.ownerRole === me && hasFiniteNum(m.bodyFatPct))?.bodyFatPct ?? null;
    const myLatestWaist = state.metrics.find((m) => m.ownerRole === me && hasFiniteNum(m.waistCm))?.waistCm ?? null;
    const gapRow = (lbl, cur, target, unit) => {
      const hasCur = hasFiniteNum(cur);
      const hasTgt = hasFiniteNum(target);
      if (!hasTgt && !hasCur) return "";
      const diff = hasCur && hasTgt ? (Number(cur) - Number(target)).toFixed(1) : null;
      return `
        <div class="kr-ring-row" style="padding:8px 0;border-bottom:1px solid var(--kr-border);">
          <span style="color:var(--kr-muted)">${lbl}</span>
          <strong>当前 ${hasCur ? `${Number(cur)}${unit}` : "—"} · 目标 ${hasTgt ? `${Number(target)}${unit}` : "未设"}${diff !== null ? `（差 ${Number(diff) > 0 ? `+${diff}` : diff}${unit}）` : ""}</strong>
        </div>`;
    };
    const gapRows = [
      gapRow("体重里程碑", myLatestWeight, g.targetWeightKg, "kg"),
      gapRow("体脂率目标", myLatestFat, g.targetBodyFatPct, "%"),
      gapRow("腰围里程碑", myLatestWaist, g.targetWaistCm, "cm")
    ].filter(Boolean).join("");

    $("kr-body-gap-card").innerHTML = `
      <div class="kr-card-head">
        <div>
          <span class="kr-kicker">BODY MILESTONES · 身体目标进度</span>
          <h2>与理想状态的距离</h2>
        </div>
        <button type="button" class="kr-text-btn" id="kr-goals-add-metric">+ 记指标</button>
      </div>
      ${gapRows || `<div class="kr-empty"><strong>尚未设定体重/腰围目标</strong><p>在左侧填上理想目标，每一次称重都会自动计算进度。</p></div>`}
    `;
    $("kr-goals-add-metric")?.addEventListener("click", () => {
      closeModal("kr-goals-modal");
      openMetricModal();
    });

    // Partner Goals Glance Card
    const otherPct = Math.min(100, Math.round((sOther.challengeSessions / Math.max(1, gOther.challengeTargetSessions)) * 100));
    $("kr-partner-goals-card").innerHTML = `
      <div class="kr-card-head">
        <div>
          <span class="kr-kicker">PARTNER ACCOUNTABILITY · TA 的目标</span>
          <h2>${escapeHtml(roleName(other))} · ${escapeHtml(gOther.challengeTitle)}</h2>
        </div>
        <button type="button" class="kr-chip-btn" id="kr-goals-cheer-partner">🔥 打气</button>
      </div>
      <div class="kr-ch-progress-track"><div class="kr-ch-progress-fill" style="width:${otherPct}%"></div></div>
      <div class="kr-ch-meta">
        <span>本周 ${sOther.weekWorkouts}/${gOther.weeklyWorkouts} 练 · ${sOther.weekMinutes}/${gOther.weeklyMinutes} 分钟</span>
        <span>阶段 ${sOther.challengeSessions}/${gOther.challengeTargetSessions} 练 (${otherPct}%)</span>
      </div>
    `;
    $("kr-goals-cheer-partner")?.addEventListener("click", () => sendQuickCheer("cheer"));
  }

  /* ==================== MODAL HELPERS & FULL-RES PHOTO LOADER ==================== */
  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.hidden = false;
    document.body.classList.add("is-modal-open");
    document.body.style.overflow = "hidden";
  }

  function closeModal(id) {
    const el = $(id);
    if (!el) return;
    const wasOpen = !el.hidden;
    el.hidden = true;
    if (id === "kr-timelapse-modal") {
      stopTimelapse();
      state.tlSessionGen += 1;
      ["kr-tl-img-a", "kr-tl-img-b"].forEach((imgId) => {
        const img = $(imgId);
        if (img) img.removeAttribute("src");
      });
    }
    if (id === "kr-photo-detail-modal") {
      const body = $("kr-pd-body");
      if (body) body.innerHTML = "";
    }
    if (id === "kr-compare-modal") {
      ["kr-cmp-img-before", "kr-cmp-img-after", "kr-cmp-side-before", "kr-cmp-side-after"].forEach((imgId) => {
        const img = $(imgId);
        if (img) img.removeAttribute("src");
      });
    }
    if (wasOpen && id === "kr-guide-player-modal") {
      window.KineticGuides?.cleanupGuidePlayer?.();
    }
    if (wasOpen && id === "kr-guide-create-modal") {
      window.KineticGuides?.cleanupPublisher?.();
    }
    if (wasOpen && id === "kr-og-active-modal") {
      window.KineticStrength?.cleanupActiveModal?.(true);
    }
    const anyOpen = [...document.querySelectorAll(".kr-modal")].some((m) => !m.hidden);
    if (!anyOpen) {
      document.body.classList.remove("is-modal-open");
      document.body.style.overflow = "";
    }
  }

  async function fetchFullPhotoData(photoId) {
    const cached = fullPhotoCache.get(photoId);
    if (cached) return cached;
    if (fullPhotoInFlight.has(photoId)) return fullPhotoInFlight.get(photoId);
    const p = apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/photos/${encodeURIComponent(photoId)}`)
      .then((res) => {
        fullPhotoInFlight.delete(photoId);
        if (res.ok && res.data?.photo?.imageData) {
          fullPhotoCache.set(photoId, res.data.photo.imageData);
          return res.data.photo.imageData;
        }
        const fallback = state.photos.find((x) => x.id === photoId)?.thumbData || "";
        return fallback;
      })
      .catch(() => {
        fullPhotoInFlight.delete(photoId);
        return state.photos.find((x) => x.id === photoId)?.thumbData || "";
      });
    fullPhotoInFlight.set(photoId, p);
    return p;
  }

  /* ==================== MODAL 1: WORKOUT CHECK-IN ==================== */
  function updateWorkoutModalUi() {
    const sp = SPORT_MAP[state.wkType] || SPORTS[0];
    document.querySelectorAll("#kr-wk-type-picker button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.sportType === state.wkType);
    });
    document.querySelectorAll("#kr-wk-intensity-picker button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.intensity === state.wkIntensity);
    });
    const distWrap = $("kr-wk-dist-wrap");
    const distLbl = $("kr-wk-dist-label");
    const distInp = $("kr-wk-distance");
    const inclineRow = $("kr-wk-incline-presets");
    if (inclineRow) inclineRow.hidden = sp.id !== "incline";
    if (distWrap) distWrap.hidden = !sp.showDist;
    if (distLbl && distInp) {
      if (sp.id === "swim") {
        distLbl.textContent = "游泳距离 (米 · 选填)";
        distInp.placeholder = "例如 1000";
        distInp.step = "50";
        distInp.max = "20000";
      } else {
        distLbl.textContent = "距离 (km · 选填)";
        distInp.placeholder = sp.id === "cycle" ? "例如 20.0" : sp.id === "incline" ? "例如 3.5" : "例如 5.0";
        distInp.step = "0.05";
        distInp.max = "300";
      }
    }
    updatePacePreview();
  }

  function updatePacePreview() {
    const el = $("kr-wk-pace-preview");
    if (!el) return;
    const dur = Number($("kr-wk-duration").value) || 0;
    const rawDist = Number($("kr-wk-distance").value) || 0;
    const distKm = state.wkType === "swim" ? rawDist / 1000 : rawDist;
    const pace = formatPace(state.wkType, dur, distKm);
    if (pace) {
      el.hidden = false;
      el.textContent = `✦ 自动换算配速：${pace}`;
    } else {
      el.hidden = true;
    }
  }

  function buildSmartRepeatPresets() {
    const mine = state.workouts.filter((w) => w.ownerRole === myRole());
    if (!mine.length) return [];
    const presets = [];
    const seenKeys = new Set();
    for (const w of mine) {
      const t = normalizeSportType(w.type);
      const key = `${t}|${w.durationMin}|${w.location || ""}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      presets.push(w);
      if (presets.length >= 2) break;
    }
    return presets;
  }

  function applyWorkoutPresetToForm(w) {
    if (!w) return;
    const t = normalizeSportType(w.type);
    state.wkType = t;
    state.wkIntensity = w.intensity || "moderate";
    const dur = Math.max(1, Math.round(Number(w.durationMin) || 45));
    const durInp = $("kr-wk-duration");
    durInp.min = String(Math.min(5, dur));
    durInp.max = String(Math.max(180, dur));
    durInp.value = String(dur);
    $("kr-wk-dur-display").textContent = `${dur} 分钟`;
    $("kr-wk-distance").value =
      hasFiniteNum(w.distanceKm)
        ? t === "swim"
          ? String(Math.round(Number(w.distanceKm) * 1000))
          : String(Number(w.distanceKm))
        : "";
    $("kr-wk-title").value = w.title || "";
    $("kr-wk-location").value = w.location || "";
    const optDetails = $("kr-wk-opt-details");
    if (optDetails && (w.title || w.location)) optDetails.open = true;
    document.querySelectorAll("#kr-wk-dur-presets button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.dur === String(dur));
    });
    updateWorkoutModalUi();
  }

  function openWorkoutModal(editWorkout = null, preselectedType = null, opts = {}) {
    const picker = $("kr-wk-type-picker");
    if (picker && !picker.children.length) {
      picker.innerHTML = SPORTS.map(
        (s) => `<button type="button" data-sport-type="${s.id}"><span>${s.icon}</span><span>${s.name}</span></button>`
      ).join("");
      picker.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-sport-type]");
        if (!b) return;
        state.wkType = b.dataset.sportType;
        $("kr-wk-distance").value = "";
        // Auto-recall user's last duration & intensity for this sport on new workouts!
        if (!$("kr-wk-edit-id").value) {
          const prev = state.workouts.find((w) => w.ownerRole === myRole() && normalizeSportType(w.type) === state.wkType);
          if (prev) {
            const dur = Math.max(5, Math.min(180, Number(prev.durationMin) || 45));
            $("kr-wk-duration").value = String(dur);
            $("kr-wk-dur-display").textContent = `${dur} 分钟`;
            state.wkIntensity = prev.intensity || "moderate";
            document.querySelectorAll("#kr-wk-dur-presets button").forEach((x) => {
              x.classList.toggle("is-active", x.dataset.dur === String(dur));
            });
          }
        }
        updateWorkoutModalUi();
      });
    }

    const smartBox = $("kr-wk-smart-presets");
    if ($("kr-wk-invite-id")) $("kr-wk-invite-id").value = opts.inviteId || "";

    if (editWorkout) {
      if (smartBox) smartBox.hidden = true;
      $("kr-wk-modal-title").textContent = "编辑训练打卡";
      $("kr-wk-edit-id").value = editWorkout.id;
      state.wkType = normalizeSportType(editWorkout.type);
      state.wkIntensity = editWorkout.intensity || "moderate";
      const editDur = Math.max(1, Math.round(Number(editWorkout.durationMin) || 45));
      const durInp = $("kr-wk-duration");
      durInp.min = String(Math.min(5, editDur));
      durInp.max = String(Math.max(180, editDur));
      durInp.value = String(editDur);
      $("kr-wk-dur-display").textContent = `${editDur} 分钟`;
      $("kr-wk-distance").value =
        hasFiniteNum(editWorkout.distanceKm)
          ? editWorkout.type === "swim"
            ? String(Math.round(Number(editWorkout.distanceKm) * 1000))
            : String(Number(editWorkout.distanceKm))
          : "";
      $("kr-wk-date").value = editWorkout.workoutDate;
      $("kr-wk-title").value = editWorkout.title || "";
      $("kr-wk-location").value = editWorkout.location || "";
      $("kr-wk-note").value = editWorkout.note || "";
      const delBtn = $("kr-wk-delete-btn");
      if (delBtn) {
        if (delBtn._armTimer) { clearTimeout(delBtn._armTimer); delBtn._armTimer = 0; }
        delBtn.hidden = false;
        delBtn.disabled = false;
        delBtn.dataset.armed = "";
        delBtn.dataset.deleting = "";
        delBtn.classList.remove("is-armed");
        delBtn.textContent = "删除";
      }
      $("kr-wk-submit-btn").textContent = "保存修改 ✓";
      if ($("kr-wk-share-wrap")) $("kr-wk-share-wrap").hidden = true;
      const optDetails = $("kr-wk-opt-details");
      if (optDetails) optDetails.open = Boolean(editWorkout.title || editWorkout.location || editWorkout.note);
    } else {
      $("kr-wk-modal-title").textContent = opts.inviteId ? "🤝 赴约运动打卡" : "快速运动打卡";
      $("kr-wk-edit-id").value = "";
      state.wkType = preselectedType ? normalizeSportType(preselectedType) : SPORTS[0].id;
      const prevSame = state.workouts.find((w) => w.ownerRole === myRole() && normalizeSportType(w.type) === state.wkType);
      const initDur = prevSame ? Math.max(5, Math.min(180, Math.round(Number(prevSame.durationMin) || 45))) : 45;
      state.wkIntensity = prevSame?.intensity || "moderate";
      const durInp = $("kr-wk-duration");
      durInp.min = "5";
      durInp.max = "180";
      durInp.value = String(initDur);
      $("kr-wk-dur-display").textContent = `${initDur} 分钟`;
      $("kr-wk-distance").value = "";
      $("kr-wk-date").value = state.today || getBeijingToday();
      $("kr-wk-title").value = opts.title || "";
      $("kr-wk-location").value = opts.location || "";
      $("kr-wk-note").value = "";
      $("kr-wk-delete-btn").hidden = true;
      $("kr-wk-submit-btn").textContent = opts.inviteId ? "完成赴约打卡 🏆" : "完成打卡 ✦";
      if ($("kr-wk-share-wrap")) $("kr-wk-share-wrap").hidden = false;
      if ($("kr-wk-share-chat")) $("kr-wk-share-chat").checked = true;
      const optDetails = $("kr-wk-opt-details");
      if (optDetails) optDetails.open = Boolean(opts.title || opts.location);

      // Render 1-Tap Smart Repeat Presets ("⚡ 复刻上次")
      if (smartBox) {
        const presets = buildSmartRepeatPresets();
        if (presets.length) {
          smartBox.hidden = false;
          smartBox.innerHTML = presets
            .map((w, idx) => {
              const sp = SPORT_MAP[normalizeSportType(w.type)] || SPORTS[0];
              const loc = w.location ? `·${w.location}` : "";
              const prefix = idx === 0 ? "⚡ 上次：" : "⚡ ";
              return `<button type="button" class="kr-smart-chip" data-smart-idx="${idx}">${prefix}${sp.icon} ${escapeHtml(sp.name)}·${w.durationMin}m${escapeHtml(loc)}</button>`;
            })
            .join("");
          smartBox._presets = presets;
        } else {
          smartBox.hidden = true;
        }
      }
    }
    document.querySelectorAll("#kr-wk-dur-presets button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.dur === $("kr-wk-duration").value);
    });
    updateWorkoutModalUi();
    openModal("kr-workout-modal");
  }

  async function handleWorkoutSubmit(ev) {
    ev.preventDefault();
    const editId = $("kr-wk-edit-id").value;
    const inviteMessageId = $("kr-wk-invite-id")?.value || "";
    const dur = Number($("kr-wk-duration").value) || 30;
    const rawDist = $("kr-wk-distance").value.trim();
    const distKm = rawDist !== "" ? (state.wkType === "swim" ? Number(rawDist) / 1000 : Number(rawDist)) : null;

    const payload = {
      type: state.wkType,
      durationMin: dur,
      distanceKm:
        distKm && Number.isFinite(distKm) && distKm > 0
          ? state.wkType === "swim"
            ? Math.round(distKm * 1000) / 1000
            : Math.round(distKm * 100) / 100
          : null,
      intensity: state.wkIntensity,
      workoutDate: $("kr-wk-date").value || state.today,
      title: $("kr-wk-title").value.trim(),
      location: $("kr-wk-location").value.trim(),
      note: $("kr-wk-note").value.trim(),
      shareToChat: !editId && Boolean($("kr-wk-share-chat")?.checked),
      ...(inviteMessageId && !editId ? { inviteMessageId } : {})
    };

    const btn = $("kr-wk-submit-btn");
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const url = editId
        ? `${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/workouts/${encodeURIComponent(editId)}`
        : `${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/workouts`;
      const res = await apiFetch(url, { method: editId ? "PUT" : "POST", body: JSON.stringify(payload) });
      if (!res.ok || !res.data?.workout) {
        showToast(res.data?.error || "保存失败，请重试");
        return;
      }
      if (res.data.completedInvite) {
        const ci = res.data.completedInvite;
        const mIdx = state.messages.findIndex((m) => m.id === ci.id);
        if (mIdx >= 0) state.messages[mIdx] = ci;
        state.activeInvites = (state.activeInvites || []).filter((m) => m.id !== ci.id);
      }
      const saved = upsertWorkoutLocal(res.data.workout);
      const shouldShareToChat = !editId && Boolean($("kr-wk-share-chat")?.checked);
      closeModal("kr-workout-modal");
      markAllTabsDirty();
      renderNavBadges();
      renderActiveTab();
      if (!editId) window._spawnKineticConfetti?.();
      if (shouldShareToChat && window.KineticChat?.shareWorkoutCard) {
        window.KineticChat.shareWorkoutCard(saved.id, { silentSwitch: true });
      }
      if (editId) {
        showToast("已更新 ✓", 1800);
      } else {
        const extra = [];
        if (res.data.completedInvite) extra.push("约练已赴约 🏆");
        if (res.data.coWorkoutTriggered) extra.push("双人共振暖意 +25");
        else extra.push("暖意 +10");
        if (res.data.studyHabitSynced) extra.push("书房习惯已勾选");
        showToast(`打卡成功 · ${extra.join(" · ")} ✦`, 2600);
      }
    } finally {
      btn.disabled = false;
    }
  }

  /* ==================== MODAL 2: PHYSIQUE PHOTO UPLOAD + WEBP EXIF-STRIP + GHOST OVERLAY ==================== */
  function compressPhysiqueImage(file) {
    return new Promise((resolve, reject) => {
      const objUrl = URL.createObjectURL(file);
      const img = new Image();
      const cleanup = () => {
        try { URL.revokeObjectURL(objUrl); } catch {}
      };
      img.onerror = () => {
        cleanup();
        reject(new Error("图片解码失败，请换一张尝试"));
      };
      img.onload = () => {
        try {
          const nw = img.naturalWidth || img.width;
          const nh = img.naturalHeight || img.height;
          const renderSized = (maxSide, quality) => {
            let w = nw;
            let h = nh;
            if (w > maxSide || h > maxSide) {
              if (w >= h) {
                h = Math.round((h * maxSide) / w);
                w = maxSide;
              } else {
                w = Math.round((w * maxSide) / h);
                h = maxSide;
              }
            }
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0, w, h); // Canvas redraw strips all EXIF GPS/camera metadata
            let dataUrl = c.toDataURL("image/webp", quality);
            if (!dataUrl.startsWith("data:image/webp")) dataUrl = c.toDataURL("image/jpeg", quality);
            c.width = 0;
            c.height = 0;
            return { dataUrl, w, h };
          };
          let full = renderSized(GYM_CLIENT_CONSTRAINTS.MAX_UPLOAD_SIDE, 0.82);
          if (full.dataUrl.length > 790_000) {
            full = renderSized(1040, 0.72);
          }
          const thumb = renderSized(GYM_CLIENT_CONSTRAINTS.MAX_THUMB_SIDE, 0.76);
          resolve({ imageData: full.dataUrl, thumbData: thumb.dataUrl, width: full.w, height: full.h });
        } catch (err) {
          reject(err);
        } finally {
          cleanup();
        }
      };
      img.src = objUrl;
    });
  }

  function compressChatImage(file) {
    return new Promise((resolve, reject) => {
      const objUrl = URL.createObjectURL(file);
      const img = new Image();
      const cleanup = () => {
        try { URL.revokeObjectURL(objUrl); } catch {}
      };
      img.onerror = () => {
        cleanup();
        reject(new Error("图片解码失败，请换一张尝试"));
      };
      img.onload = () => {
        try {
          const nw = img.naturalWidth || img.width;
          const nh = img.naturalHeight || img.height;
          const renderSized = (maxSide, quality) => {
            let w = nw;
            let h = nh;
            if (w > maxSide || h > maxSide) {
              if (w >= h) {
                h = Math.round((h * maxSide) / w);
                w = maxSide;
              } else {
                w = Math.round((w * maxSide) / h);
                h = maxSide;
              }
            }
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0, w, h); // Canvas redraw strips all EXIF GPS/camera metadata
            let dataUrl = c.toDataURL("image/webp", quality);
            if (!dataUrl.startsWith("data:image/webp")) dataUrl = c.toDataURL("image/jpeg", quality);
            c.width = 0;
            c.height = 0;
            return { dataUrl, w, h };
          };
          let out = renderSized(1080, 0.78);
          if (out.dataUrl.length > 330_000) out = renderSized(840, 0.68);
          if (out.dataUrl.length > 330_000) out = renderSized(680, 0.6);
          resolve({ imageData: out.dataUrl, width: out.w, height: out.h });
        } catch (err) {
          reject(err);
        } finally {
          cleanup();
        }
      };
      img.src = objUrl;
    });
  }

  function syncGhostReference() {
    const ghostBar = $("kr-ghost-bar");
    const ghostImg = $("kr-upload-ghost-img");
    const alignGrid = $("kr-align-grid");
    const toggle = $("kr-ghost-toggle");
    const myPosePhotos = state.photos.filter((p) => p.ownerRole === myRole() && p.pose === state.phPose);
    const refPhoto = myPosePhotos[0] || state.photos.find((p) => p.ownerRole === myRole()) || null;

    if (!refPhoto || !state.pendingPhoto) {
      if (ghostBar) ghostBar.hidden = true;
      if (ghostImg) ghostImg.hidden = true;
      if (alignGrid) alignGrid.hidden = true;
      return;
    }
    ghostBar.hidden = false;
    const on = Boolean(toggle?.checked);
    ghostImg.hidden = !on;
    alignGrid.hidden = !on;
    if (on) {
      ghostImg.src = refPhoto.thumbData;
      ghostImg.style.opacity = String((Number($("kr-ghost-opacity").value) || 32) / 100);
    }
  }

  function openPhotoUploadModal() {
    state.pendingPhoto = null;
    state.phPose = state.poseFilter !== "all" ? state.poseFilter : "front";
    state.phVis = "private";
    $("kr-photo-file-input").value = "";
    $("kr-upload-empty").hidden = false;
    $("kr-upload-preview-wrap").hidden = true;
    $("kr-upload-preview-img").removeAttribute("src");
    $("kr-ghost-toggle").checked = false;
    $("kr-ghost-bar").hidden = true;
    $("kr-ph-date").value = state.today || getBeijingToday();
    $("kr-ph-weight").value = "";
    $("kr-ph-fat").value = "";
    $("kr-ph-waist").value = "";
    $("kr-ph-note").value = "";
    document.querySelectorAll("#kr-ph-pose-seg button").forEach((b) => b.classList.toggle("is-active", b.dataset.phPose === state.phPose));
    document.querySelectorAll("#kr-ph-vis-picker button").forEach((b) => b.classList.toggle("is-active", b.dataset.phVis === state.phVis));
    openModal("kr-photo-modal");
  }

  async function handlePhotoUploadSubmit(ev) {
    ev.preventDefault();
    if (!state.pendingPhoto) {
      showToast("请先挑选或拍摄一张体态照片");
      return;
    }
    const btn = $("kr-ph-submit-btn");
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = "正在加密压缩入库…";
    try {
      const payload = {
        ...state.pendingPhoto,
        takenDate: $("kr-ph-date").value || state.today,
        pose: state.phPose,
        visibility: state.phVis,
        weightKg: $("kr-ph-weight").value.trim() !== "" ? Number($("kr-ph-weight").value) : null,
        bodyFatPct: $("kr-ph-fat").value.trim() !== "" ? Number($("kr-ph-fat").value) : null,
        waistCm: $("kr-ph-waist").value.trim() !== "" ? Number($("kr-ph-waist").value) : null,
        note: $("kr-ph-note").value.trim()
      };
      const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/photos`, {
        method: "POST",
        body: JSON.stringify(payload)
      });
      if (!res.ok || !res.data?.photo) {
        showToast(res.data?.error || "上传失败，请重试");
        return;
      }
      const saved = res.data.photo;
      fullPhotoCache.set(saved.id, state.pendingPhoto.imageData);
      state.photos.unshift(saved);
      state.photos.sort((a, b) => b.takenDate.localeCompare(a.takenDate) || b.createdAt.localeCompare(a.createdAt));
      if (res.data.metric) {
        const m = res.data.metric;
        const mIdx = state.metrics.findIndex((x) => x.id === m.id);
        if (mIdx >= 0) state.metrics[mIdx] = m;
        else state.metrics.unshift(m);
        state.metrics.sort((a, b) => b.logDate.localeCompare(a.logDate));
      }
      state.pendingPhoto = null;
      saveCurrentSwrSnapshot();
      closeModal("kr-photo-modal");
      markAllTabsDirty();
      renderNavBadges();
      renderActiveTab();
      showToast(saved.visibility === "shared" ? "已收录并对 TA 开放 ✦" : "已收录（仅自己可见 🔒）", 2200);
    } finally {
      btn.disabled = false;
      btn.textContent = "收录进体态时间线 ✦";
    }
  }

  /* ==================== MODAL 3: INTERACTIVE BEFORE/AFTER COMPARISON STUDIO ==================== */
  function setCompareSplit(pct) {
    const clamped = Math.max(2, Math.min(98, pct));
    state.cmpSplitPct = clamped;
    const clip = $("kr-cmp-before-clip");
    const div = $("kr-cmp-divider");
    if (clip) clip.style.clipPath = `inset(0 ${(100 - clamped).toFixed(2)}% 0 0)`;
    if (div) {
      div.style.left = `${clamped.toFixed(2)}%`;
      div.setAttribute("aria-valuenow", String(Math.round(clamped)));
    }
  }

  async function renderComparePair() {
    const pA = state.cmpList.find((x) => x.id === state.cmpIdA) || state.cmpList[state.cmpList.length - 1];
    const pB = state.cmpList.find((x) => x.id === state.cmpIdB) || state.cmpList[0];
    if (!pA || !pB) return;

    const spanDays = Math.abs(daysBetween(pA.takenDate, pB.takenDate));
    const pills = [
      `<span class="kr-delta-pill is-good">相隔 ${spanDays} 天</span>`
    ];
    if (hasFiniteNum(pA.weightKg) && hasFiniteNum(pB.weightKg)) {
      const d = Number(pB.weightKg) - Number(pA.weightKg);
      pills.push(`<span class="kr-delta-pill${d <= 0 ? " is-good" : ""}">体重 ${d > 0 ? "+" : ""}${d.toFixed(1)} kg</span>`);
    }
    if (hasFiniteNum(pA.waistCm) && hasFiniteNum(pB.waistCm)) {
      const d = Number(pB.waistCm) - Number(pA.waistCm);
      pills.push(`<span class="kr-delta-pill${d <= 0 ? " is-good" : ""}">腰围 ${d > 0 ? "+" : ""}${d.toFixed(1)} cm</span>`);
    }
    if (hasFiniteNum(pA.bodyFatPct) && hasFiniteNum(pB.bodyFatPct)) {
      const d = Number(pB.bodyFatPct) - Number(pA.bodyFatPct);
      pills.push(`<span class="kr-delta-pill${d <= 0 ? " is-good" : ""}">体脂 ${d > 0 ? "+" : ""}${d.toFixed(1)}%</span>`);
    }
    $("kr-cmp-delta-strip").innerHTML = pills.join("");

    // Show crisp thumbnails immediately, then hot-swap full resolution from BoundedLruCache
    const tagA = `${pA.takenDate}${hasFiniteNum(pA.weightKg) ? ` · ${Number(pA.weightKg)}kg` : ""}`;
    const tagB = `${pB.takenDate}${hasFiniteNum(pB.weightKg) ? ` · ${Number(pB.weightKg)}kg` : ""}`;
    $("kr-cmp-tag-before").textContent = tagA;
    $("kr-cmp-tag-after").textContent = tagB;
    $("kr-cmp-side-cap-before").textContent = `起点 · ${tagA}`;
    $("kr-cmp-side-cap-after").textContent = `此刻 · ${tagB}`;

    $("kr-cmp-img-before").src = pA.thumbData;
    $("kr-cmp-img-after").src = pB.thumbData;
    $("kr-cmp-side-before").src = pA.thumbData;
    $("kr-cmp-side-after").src = pB.thumbData;

    const [fullA, fullB] = await Promise.all([fetchFullPhotoData(pA.id), fetchFullPhotoData(pB.id)]);
    if (state.cmpIdA === pA.id && fullA) {
      $("kr-cmp-img-before").src = fullA;
      $("kr-cmp-side-before").src = fullA;
    }
    if (state.cmpIdB === pB.id && fullB) {
      $("kr-cmp-img-after").src = fullB;
      $("kr-cmp-side-after").src = fullB;
    }
  }

  function openCompareStudio(idA = "", idB = "") {
    const pool = getFilteredPhotos();
    const list = pool.length >= 2 ? pool : state.photos.filter((p) => p.ownerRole === (state.photoOwnerFilter === "partner" ? partnerRole() : myRole()));
    if (list.length < 2) {
      showToast("至少上传 2 张体态照后即可开启滑动对比工坊", 2200);
      return;
    }
    state.cmpList = list;
    state.cmpIdA = idA && list.some((x) => x.id === idA) ? idA : list[list.length - 1].id;
    state.cmpIdB = idB && list.some((x) => x.id === idB) ? idB : list[0].id;
    if (state.cmpIdA === state.cmpIdB && list.length >= 2) {
      state.cmpIdB = list.find((x) => x.id !== state.cmpIdA)?.id || state.cmpIdB;
    }

    const optsHtml = list
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}">${escapeHtml(p.takenDate)} · ${escapeHtml(POSE_LABELS[p.pose] || p.pose)}${hasFiniteNum(p.weightKg) ? ` (${Number(p.weightKg)}kg)` : ""}</option>`
      )
      .join("");
    $("kr-cmp-select-a").innerHTML = optsHtml;
    $("kr-cmp-select-b").innerHTML = optsHtml;
    $("kr-cmp-select-a").value = state.cmpIdA;
    $("kr-cmp-select-b").value = state.cmpIdB;
    state.cmpActiveSlot = "a";
    syncCompareFilmstripUi();

    setCompareMode(state.cmpMode);
    setCompareSplit(50);
    openModal("kr-compare-modal");
    renderComparePair();
  }

  function syncCompareFilmstripUi() {
    const strip = $("kr-cmp-filmstrip");
    if (!strip) return;
    document.querySelectorAll("#kr-cmp-slot-seg button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.cmpSlot === (state.cmpActiveSlot || "a"));
    });
    strip.innerHTML = (state.cmpList || [])
      .map((p) => {
        const isA = p.id === state.cmpIdA;
        const isB = p.id === state.cmpIdB;
        const cls = `kr-cmp-thumb${isA ? " is-a" : ""}${isB ? " is-b" : ""}`;
        const badge = isA && isB ? "A·B" : isA ? "A" : isB ? "B" : "";
        return `
          <button type="button" class="${cls}" data-cmp-pick="${escapeHtml(p.id)}">
            <img src="${safeImageDataUrl(p.thumbData)}" alt="${escapeHtml(p.takenDate)}" loading="lazy" decoding="async">
            ${badge ? `<span class="kr-cmp-thumb-badge">${badge}</span>` : ""}
            <span class="kr-cmp-thumb-date">${escapeHtml(p.takenDate.slice(5))}</span>
          </button>`;
      })
      .join("");
  }

  function setCompareMode(mode) {
    state.cmpMode = mode === "side" ? "side" : "slider";
    document.querySelectorAll("#kr-cmp-mode-seg button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.cmpMode === state.cmpMode);
    });
    $("kr-cmp-slider-stage").hidden = state.cmpMode !== "slider";
    $("kr-cmp-side-stage").hidden = state.cmpMode !== "side";
  }

  async function exportComparePosterPng() {
    const pA = state.cmpList.find((x) => x.id === state.cmpIdA);
    const pB = state.cmpList.find((x) => x.id === state.cmpIdB);
    if (!pA || !pB) return;
    showToast("正在渲染高清蜕变对比海报…", 1600);
    const [srcA, srcB] = await Promise.all([fetchFullPhotoData(pA.id), fetchFullPhotoData(pB.id)]);
    const loadImg = (src) =>
      new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = src;
      });
    try {
      const [imA, imB] = await Promise.all([loadImg(srcA), loadImg(srcB)]);
      const c = $("kr-poster-canvas");
      const W = 1200;
      const H = 980;
      c.width = W;
      c.height = H;
      const ctx = c.getContext("2d");

      // Obsidian luxury gallery card
      ctx.fillStyle = "#0D1016";
      ctx.fillRect(0, 0, W, H);

      // Header typography
      ctx.fillStyle = "#F5A54A";
      ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText("KINETIC ROOM · 栖光运动间", 56, 68);
      ctx.fillStyle = "#F4F1EA";
      ctx.font = '700 36px "Noto Serif SC", Georgia, serif';
      const span = Math.abs(daysBetween(pA.takenDate, pB.takenDate));
      ctx.fillText(`体态蜕变档案 · 相隔 ${span} 天`, 56, 118);

      // Draw cover-cropped dual portraits
      const drawCover = (im, x, y, w, h) => {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 22);
        ctx.clip();
        const scale = Math.max(w / im.width, h / im.height);
        const dw = im.width * scale;
        const dh = im.height * scale;
        ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
        ctx.restore();
      };
      drawCover(imA, 56, 152, 526, 680);
      drawCover(imB, 618, 152, 526, 680);

      // Footer captions
      ctx.fillStyle = "#C8C2B8";
      ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`BEFORE · ${pA.takenDate}${hasFiniteNum(pA.weightKg) ? ` · ${Number(pA.weightKg)} kg` : ""}`, 56, 876);
      ctx.fillText(`AFTER · ${pB.takenDate}${hasFiniteNum(pB.weightKg) ? ` · ${Number(pB.weightKg)} kg` : ""}`, 618, 876);

      const deltaParts = [];
      if (hasFiniteNum(pA.weightKg) && hasFiniteNum(pB.weightKg)) {
        const d = Number(pB.weightKg) - Number(pA.weightKg);
        deltaParts.push(`体重 ${d > 0 ? "+" : ""}${d.toFixed(1)} kg`);
      }
      if (hasFiniteNum(pA.waistCm) && hasFiniteNum(pB.waistCm)) {
        const d = Number(pB.waistCm) - Number(pA.waistCm);
        deltaParts.push(`腰围 ${d > 0 ? "+" : ""}${d.toFixed(1)} cm`);
      }
      ctx.fillStyle = "#2DD4A0";
      ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(deltaParts.join("  ·  ") || "时间不会辜负每一次认真流汗 ✦", 56, 926);

      const url = c.toDataURL("image/png");
      // Release canvas VRAM immediately
      c.width = 0;
      c.height = 0;
      const a = document.createElement("a");
      a.href = url;
      a.download = `kinetic-transform-${pA.takenDate}-to-${pB.takenDate}.png`;
      a.click();
      showToast("高清对比海报已下载 ✓", 2000);
    } catch {
      const c = $("kr-poster-canvas");
      if (c) { c.width = 0; c.height = 0; }
      showToast("海报生成失败，请重试");
    }
  }

  /* ==================== MODAL 4: TIME-LAPSE REPLAY THEATER ==================== */
  function stopTimelapse() {
    state.tlPlaying = false;
    if (state.tlTimer) {
      clearInterval(state.tlTimer);
      state.tlTimer = null;
    }
    const btn = $("kr-tl-play-btn");
    if (btn) btn.textContent = "▶ 播放";
  }

  function showTimelapseFrame(idx) {
    const frames = state.tlFrames;
    if (!frames.length) return;
    const safeIdx = ((idx % frames.length) + frames.length) % frames.length;
    state.tlIdx = safeIdx;
    const p = frames[safeIdx];
    const baseDate = frames[0].takenDate;
    const dayNum = Math.max(1, daysBetween(baseDate, p.takenDate) + 1);

    const nextLayer = state.tlActiveLayer === "a" ? "b" : "a";
    const curEl = $(`kr-tl-img-${state.tlActiveLayer}`);
    const nextEl = $(`kr-tl-img-${nextLayer}`);
    nextEl.src = fullPhotoCache.get(p.id) || p.thumbData;
    nextEl.classList.add("is-shown");
    curEl.classList.remove("is-shown");
    state.tlActiveLayer = nextLayer;

    // Warm full-res in background for subsequent loops (guarded by sessionGen so close never repaints!)
    const gen = state.tlSessionGen;
    fetchFullPhotoData(p.id).then((full) => {
      if (state.tlSessionGen === gen && state.tlIdx === safeIdx && full) nextEl.src = full;
    });

    $("kr-tl-day").textContent = `DAY ${dayNum}`;
    $("kr-tl-meta").textContent = `${p.takenDate}${hasFiniteNum(p.weightKg) ? ` · ${Number(p.weightKg)} kg` : ""}${hasFiniteNum(p.waistCm) ? ` · 腰围 ${Number(p.waistCm)} cm` : ""}`;
    $("kr-tl-scrubber").value = String(safeIdx);
  }

  function startTimelapseLoop() {
    stopTimelapse();
    state.tlPlaying = true;
    $("kr-tl-play-btn").textContent = "❚❚ 暂停";
    state.tlTimer = setInterval(() => {
      if (document.hidden) return;
      showTimelapseFrame(state.tlIdx + 1);
    }, state.tlSpeedMs);
  }

  function openTimelapseTheater() {
    const pool = getFilteredPhotos().slice().reverse(); // Chronological oldest -> newest
    if (pool.length < 2) {
      showToast("当前筛选下至少需要 2 张体态照才能播放延时蜕变", 2200);
      return;
    }
    state.tlSessionGen += 1;
    state.tlFrames = pool;
    state.tlIdx = 0;
    const scrub = $("kr-tl-scrubber");
    scrub.min = "0";
    scrub.max = String(pool.length - 1);
    scrub.value = "0";
    openModal("kr-timelapse-modal");
    showTimelapseFrame(0);
    startTimelapseLoop();
  }

  /* ==================== MODAL 5 & 6: BODY METRIC & PHOTO DETAIL ==================== */
  function openMetricModal() {
    $("kr-mt-date").value = state.today || getBeijingToday();
    $("kr-mt-weight").value = "";
    $("kr-mt-fat").value = "";
    $("kr-mt-waist").value = "";
    $("kr-mt-note").value = "";
    openModal("kr-metric-modal");
  }

  async function openPhotoDetailModal(photoId) {
    const p = state.photos.find((x) => x.id === photoId);
    if (!p) return;
    const isMine = p.ownerRole === myRole();
    $("kr-pd-title").textContent = `${p.takenDate} · ${POSE_LABELS[p.pose] || p.pose}`;
    const body = $("kr-pd-body");
    body.innerHTML = `
      <div class="kr-pd-photo-wrap">
        <img id="kr-pd-full-img" src="${safeImageDataUrl(p.thumbData)}" alt="体态高清原图">
      </div>
      ${
        isMine
          ? `
        <form id="kr-pd-edit-form" class="kr-form">
          <div class="kr-field-grid-2">
            <label class="kr-field"><span>拍摄日期</span><input id="kr-pd-date" type="date" value="${escapeHtml(p.takenDate)}"></label>
            <label class="kr-field">
              <span>可见范围</span>
              <select id="kr-pd-vis">
                <option value="shared"${p.visibility === "shared" ? " selected" : ""}>✦ 对 TA 开放展示</option>
                <option value="private"${p.visibility === "private" ? " selected" : ""}>🔒 仅自己可见</option>
              </select>
            </label>
          </div>
          <div class="kr-field-grid-3">
            <label class="kr-field"><span>体重 (kg)</span><input id="kr-pd-weight" type="number" step="0.1" value="${p.weightKg ?? ""}"></label>
            <label class="kr-field"><span>体脂 (%)</span><input id="kr-pd-fat" type="number" step="0.1" value="${p.bodyFatPct ?? ""}"></label>
            <label class="kr-field"><span>腰围 (cm)</span><input id="kr-pd-waist" type="number" step="0.5" value="${p.waistCm ?? ""}"></label>
          </div>
          <label class="kr-field"><span>阶段手记</span><input id="kr-pd-note" type="text" maxlength="260" value="${escapeHtml(p.note || "")}"></label>
          <div class="kr-modal-foot">
            <button type="button" class="kr-btn-ghost is-danger" id="kr-pd-del-btn">删除照片</button>
            <button type="submit" class="kr-btn-primary kr-flex-1">保存修改 ✓</button>
          </div>
        </form>`
          : `
        <div class="kr-tl-stats">
          ${hasFiniteNum(p.weightKg) ? `<span class="kr-tag is-amber">体重 ${Number(p.weightKg)} kg</span>` : ""}
          ${hasFiniteNum(p.bodyFatPct) ? `<span class="kr-tag is-blue">体脂 ${Number(p.bodyFatPct)}%</span>` : ""}
          ${hasFiniteNum(p.waistCm) ? `<span class="kr-tag is-mint">腰围 ${Number(p.waistCm)} cm</span>` : ""}
        </div>
        ${p.note ? `<p class="kr-tl-note">${escapeHtml(p.note)}</p>` : ""}
        <button type="button" class="kr-btn-primary kr-btn-full" id="kr-pd-cheer-btn">${p.cheeredByPartner ? "👏 已夸赞过TA的蜕变" : `👏 夸夸 ${escapeHtml(roleName(p.ownerRole))} 的变化`}</button>
      `
      }
    `;
    openModal("kr-photo-detail-modal");

    // Upgrade to full-resolution lazily
    const full = await fetchFullPhotoData(p.id);
    const imgEl = $("kr-pd-full-img");
    if (imgEl && full) imgEl.src = full;

    $("kr-pd-edit-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const subBtn = ev.currentTarget.querySelector('button[type="submit"]');
      if (subBtn?.disabled) return;
      if (subBtn) subBtn.disabled = true;
      try {
        const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/photos/${encodeURIComponent(p.id)}`, {
          method: "PUT",
          body: JSON.stringify({
            takenDate: $("kr-pd-date").value,
            visibility: $("kr-pd-vis").value,
            weightKg: $("kr-pd-weight").value !== "" ? Number($("kr-pd-weight").value) : null,
            bodyFatPct: $("kr-pd-fat").value !== "" ? Number($("kr-pd-fat").value) : null,
            waistCm: $("kr-pd-waist").value !== "" ? Number($("kr-pd-waist").value) : null,
            note: $("kr-pd-note").value.trim()
          })
        });
        if (res.ok && res.data?.photo) {
          const idx = state.photos.findIndex((x) => x.id === p.id);
          if (idx >= 0) state.photos[idx] = res.data.photo;
          state.photos.sort((a, b) => b.takenDate.localeCompare(a.takenDate) || b.createdAt.localeCompare(a.createdAt));
          if (res.data.metric) {
            const m = res.data.metric;
            const mIdx = state.metrics.findIndex((x) => x.id === m.id);
            if (mIdx >= 0) state.metrics[mIdx] = m;
            else state.metrics.unshift(m);
            state.metrics.sort((a, b) => b.logDate.localeCompare(a.logDate));
          }
          saveCurrentSwrSnapshot();
          closeModal("kr-photo-detail-modal");
          markTabsDirty("today", "transform", "logs");
          showToast("体态照片信息已更新 ✓");
        } else {
          showToast(res.data?.error || "保存体态信息失败，请重试");
        }
      } finally {
        if (subBtn) subBtn.disabled = false;
      }
    });

    $("kr-pd-del-btn")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      if (btn.disabled) return;
      if (btn.dataset.armed !== "1") {
        btn.dataset.armed = "1";
        btn.textContent = "再点确认删除";
        window.setTimeout(() => {
          if (btn.dataset.armed === "1") { btn.dataset.armed = ""; btn.textContent = "删除照片"; }
        }, 3500);
        return;
      }
      btn.dataset.armed = "";
      btn.disabled = true;
      const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/photos/${encodeURIComponent(p.id)}`, { method: "DELETE" });
      if (res.ok) {
        state.photos = state.photos.filter((x) => x.id !== p.id);
        fullPhotoCache.delete(p.id);
        saveCurrentSwrSnapshot();
        closeModal("kr-photo-detail-modal");
        markTabsDirty("today", "transform");
        showToast("已删除体态照");
      } else {
        btn.disabled = false;
        btn.textContent = "删除照片";
      }
    });

    $("kr-pd-cheer-btn")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        await togglePhotoCheer(p.id);
        closeModal("kr-photo-detail-modal");
      } finally {
        btn.disabled = false;
      }
    });
  }

  /* ==================== INTERACTIVE ACTIONS (CHEERS / GOALS / LOGOUT) ==================== */
  const actionInFlight = new Set();

  async function sendQuickCheer(kind, customMsg = "") {
    const lockKey = `cheer:${kind}`;
    if (actionInFlight.has(lockKey)) return;
    actionInFlight.add(lockKey);
    try {
      const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/cheers`, {
        method: "POST",
        body: JSON.stringify({
          kind,
          emoji: kind === "nudge" ? "⚡" : kind === "praise" ? "👏" : "🔥",
          message: customMsg
        })
      });
      if (res.ok && res.data?.cheer) {
        state.cheers.unshift(res.data.cheer);
        if (res.data.message) {
          state.messages.push(res.data.message);
          window.KineticChat?.onExternalMessage?.(res.data.message);
        }
        saveCurrentSwrSnapshot();
        markTabsDirty("today", "chat");
        showToast(`已送达给 ${roleName(partnerRole())} ✦`, 1900);
      }
    } finally {
      actionInFlight.delete(lockKey);
    }
  }

  async function toggleWorkoutCheer(wkId) {
    const lockKey = `wk-cheer:${wkId}`;
    if (actionInFlight.has(lockKey)) return;
    actionInFlight.add(lockKey);
    try {
      const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/workouts/${encodeURIComponent(wkId)}/cheer`, {
        method: "POST",
        body: JSON.stringify({})
      });
      if (res.ok && res.data?.workout) {
        const idx = state.workouts.findIndex((x) => x.id === wkId);
        if (idx >= 0) state.workouts[idx] = res.data.workout;
        saveCurrentSwrSnapshot();
        markTabsDirty("today", "logs");
        showToast(res.data.workout.cheeredByPartner ? `已为 ${roleName(partnerRole())} 鼓掌加油 👏` : "已取消点赞", 1600);
      }
    } finally {
      actionInFlight.delete(lockKey);
    }
  }

  async function togglePhotoCheer(photoId) {
    const lockKey = `ph-cheer:${photoId}`;
    if (actionInFlight.has(lockKey)) return;
    actionInFlight.add(lockKey);
    try {
      const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/photos/${encodeURIComponent(photoId)}/cheer`, {
        method: "POST",
        body: JSON.stringify({})
      });
      if (res.ok && res.data?.photo) {
        const idx = state.photos.findIndex((x) => x.id === photoId);
        if (idx >= 0) state.photos[idx] = res.data.photo;
        saveCurrentSwrSnapshot();
        markTabsDirty("transform");
        showToast(res.data.photo.cheeredByPartner ? "已夸赞 TA 的体态变化 👏" : "已取消夸赞", 1600);
      }
    } finally {
      actionInFlight.delete(lockKey);
    }
  }

  async function joinPartnerWorkout(workoutId) {
    if (!workoutId) return null;
    const lockKey = `join-wk:${workoutId}`;
    if (actionInFlight.has(lockKey)) return null;
    actionInFlight.add(lockKey);
    try {
      const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/workouts/${encodeURIComponent(workoutId)}/join`, {
        method: "POST",
        body: JSON.stringify({})
      });
      if (!res.ok || !res.data?.workout) {
        showToast(res.data?.error || "合练打卡失败，请重试");
        return null;
      }
      if (res.data.message && !state.messages.some((m) => m.id === res.data.message.id)) {
        state.messages.push(res.data.message);
        window.KineticChat?.onExternalMessage?.(res.data.message);
      }
      const saved = upsertWorkoutLocal(res.data.workout);
      markAllTabsDirty();
      renderNavBadges();
      renderActiveTab();
      if (!res.data.alreadyJoined) {
        window._spawnKineticConfetti?.();
        const habitTag = res.data.studyHabitSynced ? " · 书房习惯已勾选" : "";
        showToast(`🤝 双人合练达成！暖居双倍暖意 +25${habitTag} ✦`, 2600);
      } else {
        showToast("你已经合练打卡过这条啦 ✓", 1600);
      }
      return saved;
    } finally {
      actionInFlight.delete(lockKey);
    }
  }

  function downloadInviteIcs(inviteMsg) {
    if (!inviteMsg) return;
    const p = inviteMsg.payload || {};
    const sp = SPORT_MAP[normalizeSportType(p.sport)] || SPORTS[0];
    const todayStr = state.today || getBeijingToday();
    const raw = String(p.scheduledTime || "");
    const tMatch = raw.match(/(\d{1,2})\s*[:：]\s*(\d{2})/);
    const hh = tMatch ? String(Math.min(23, Number(tMatch[1]))).padStart(2, "0") : /早|晨/.test(raw) ? "07" : "20";
    const mm = tMatch ? String(Math.min(59, Number(tMatch[2]))).padStart(2, "0") : /早|晨/.test(raw) ? "30" : "00";
    let dStr = todayStr;
    if (/明天|明早|明晚/.test(raw)) dStr = shiftDate(todayStr, 1);
    else if (/后天/.test(raw)) dStr = shiftDate(todayStr, 2);
    const ymd = dStr.replace(/-/g, "");
    const hhNum = Number(hh);
    const endYmd = hhNum === 23 ? shiftDate(dStr, 1).replace(/-/g, "") : ymd;
    const endHh = String((hhNum + 1) % 24).padStart(2, "0");
    const escIcs = (s) =>
      String(s ?? "")
        .replace(/\\/g, "\\\\")
        .replace(/\r?\n/g, "\\n")
        .replace(/;/g, "\\;")
        .replace(/,/g, "\\,");
    const summary = escIcs(`🤝 和${roleName(partnerRole())}约练 · ${p.sportLabel || sp.name}`);
    const desc = escIcs([p.note || "", "来自栖光运动间 · Kinetic Room"].filter(Boolean).join("\n"));
    const locLine = p.location ? `LOCATION:${escIcs(p.location)}` : "";
    const alarmDesc = escIcs(`30分钟后一起去${p.sportLabel || sp.name}啦`);
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//KineticRoom//CoupleInvite//CN",
      "BEGIN:VEVENT",
      `UID:${inviteMsg.id}@kineticroom`,
      `DTSTART;TZID=Asia/Shanghai:${ymd}T${hh}${mm}00`,
      `DTEND;TZID=Asia/Shanghai:${endYmd}T${endHh}${mm}00`,
      `SUMMARY:${summary}`,
      locLine,
      `DESCRIPTION:${desc}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT30M",
      "ACTION:DISPLAY",
      `DESCRIPTION:${alarmDesc}`,
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR"
    ]
      .filter(Boolean)
      .join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kinetic-invite-${ymd}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("已生成日历提醒文件 (.ics)，轻点即可导入手机日历 📅", 2400);
  }

  async function syncInviteToCalendar(inviteMsg) {
    if (!inviteMsg) return;
    if (state.viewer?.isOwner && myRole() === "him") {
      const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/invites/${encodeURIComponent(inviteMsg.id)}/calendar`, {
        method: "POST",
        body: JSON.stringify({})
      });
      if (res.ok) {
        showToast("已一键同步到你的 Google 日历 📅✦", 2400);
        return;
      }
    }
    downloadInviteIcs(inviteMsg);
  }

  /* ==================== MODAL 11: WEEKLY COUPLE POSTCARD GENERATOR ==================== */
  function buildWeeklyPostcardImage() {
    const c = $("kr-poster-canvas");
    if (!c) return { pngUrl: "", webpUrl: "" };
    const W = 1080;
    const H = 1360;
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");

    const himSum = state.summary.him;
    const herSum = state.summary.her;
    const himGoal = state.goals.him;
    const herGoal = state.goals.her;
    const himName = roleName("him");
    const herName = roleName("her");
    const totalWk = himSum.weekWorkouts + herSum.weekWorkouts;
    const totalMin = himSum.weekMinutes + herSum.weekMinutes;
    const totalKcal = himSum.weekCalories + herSum.weekCalories;
    const coDays = Number(state.summary.coWorkoutDaysWeek || 0);
    const weekStartMs = Date.parse(`${state.weekStart}T00:00:00+08:00`);
    const weekMsgs = (state.messages || []).filter((m) => {
      if (m.recalled || !m.createdAt) return false;
      const ms = Date.parse(m.createdAt);
      return Number.isFinite(ms) && Number.isFinite(weekStartMs) && ms >= weekStartMs;
    });
    const redeemedCnt = (state.coupons || []).filter((m) => m.payload?.status === "redeemed").length;

    // Warm obsidian-gold editorial backdrop
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, "#12151D");
    grad.addColorStop(0.55, "#191B24");
    grad.addColorStop(1, "#0E1016");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Ambient warm radial blooms
    const bloom1 = ctx.createRadialGradient(880, 180, 30, 880, 180, 420);
    bloom1.addColorStop(0, "rgba(245, 165, 74, 0.22)");
    bloom1.addColorStop(1, "rgba(245, 165, 74, 0)");
    ctx.fillStyle = bloom1;
    ctx.fillRect(0, 0, W, H);
    const bloom2 = ctx.createRadialGradient(180, 1140, 30, 180, 1140, 420);
    bloom2.addColorStop(0, "rgba(45, 212, 160, 0.18)");
    bloom2.addColorStop(1, "rgba(45, 212, 160, 0)");
    ctx.fillStyle = bloom2;
    ctx.fillRect(0, 0, W, H);

    // Outer architectural frame
    ctx.strokeStyle = "rgba(255, 248, 236, 0.12)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(38, 38, W - 76, H - 76, 36);
    ctx.stroke();

    // Header
    ctx.fillStyle = "#F5A54A";
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`KINETIC ROOM · WEEK OF ${state.weekStart}`, 82, 112);

    ctx.fillStyle = "#F7F3EC";
    ctx.font = '700 54px "Noto Serif SC", Georgia, serif';
    ctx.fillText("每周双人运动明信片", 82, 182);

    ctx.fillStyle = "#A5AAB5";
    ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${himName} × ${herName} · 把自律过成并肩的日常`, 82, 228);

    // Draw dual person ring cards
    const drawPersonCard = (x, y, w, h, name, sum, goal, accent, isLead) => {
      ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
      ctx.strokeStyle = isLead ? "rgba(245, 165, 74, 0.48)" : "rgba(255, 255, 255, 0.1)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 28);
      ctx.fill();
      ctx.stroke();

      const pWk = Math.min(1, sum.weekWorkouts / Math.max(1, goal.weeklyWorkouts));
      const pMin = Math.min(1, sum.weekMinutes / Math.max(1, goal.weeklyMinutes));
      const pKm = Math.min(1, sum.weekCardioKm / Math.max(1, goal.weeklyCardioKm));
      const pct = Math.round(((pWk + pMin + pKm) / 3) * 100);

      const cx = x + 112;
      const cy = y + 140;
      const drawRing = (r, p, col) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,255,255,0.09)";
        ctx.lineWidth = 11;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.03, p));
        ctx.strokeStyle = col;
        ctx.lineCap = "round";
        ctx.lineWidth = 11;
        ctx.stroke();
      };
      drawRing(68, pWk, "#F5A54A");
      drawRing(51, pMin, "#2DD4A0");
      drawRing(34, pKm, "#5AA2F8");

      ctx.fillStyle = "#F7F3EC";
      ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(`${pct}%`, cx, cy + 10);
      ctx.textAlign = "left";

      ctx.fillStyle = accent;
      ctx.font = '700 30px "Noto Serif SC", serif';
      ctx.fillText(`${isLead ? "👑 " : ""}${name}`, x + 206, y + 92);

      ctx.fillStyle = "#E6E1D8";
      ctx.font = '600 23px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`打卡  ${sum.weekWorkouts} / ${goal.weeklyWorkouts} 练`, x + 206, y + 144);
      ctx.fillText(`时长  ${sum.weekMinutes} / ${goal.weeklyMinutes}m`, x + 206, y + 184);
      ctx.fillText(`连续  🔥 ${sum.streak} 天`, x + 206, y + 224);
    };

    const himLead = himSum.weekMinutes > herSum.weekMinutes;
    const herLead = herSum.weekMinutes > himSum.weekMinutes;
    drawPersonCard(82, 276, 444, 282, himName, himSum, himGoal, "#F5A54A", himLead);
    drawPersonCard(554, 276, 444, 282, herName, herSum, herGoal, "#F16D58", herLead);

    // 4-Cell Couple KPI Bento
    const kpis = [
      { lbl: "本周双人总练次", val: `${totalWk} 次`, sub: `合练共振 ${coDays} 天`, col: "#F5A54A" },
      { lbl: "累计流汗时长", val: `${totalMin} m`, sub: `约 ${(totalMin / 60).toFixed(1)} 小时`, col: "#2DD4A0" },
      { lbl: "共同燃烧热量", val: `${totalKcal}`, sub: "kcal 元气消耗", col: "#F16D58" },
      { lbl: "陪练互动瞬间", val: `${weekMsgs.length} 条`, sub: `累计核销 ${redeemedCnt} 张券`, col: "#5AA2F8" }
    ];
    kpis.forEach((k, i) => {
      const colIdx = i % 2;
      const rowIdx = Math.floor(i / 2);
      const kx = 82 + colIdx * 472;
      const ky = 594 + rowIdx * 194;
      ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(kx, ky, 444, 168, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#9AA0AB";
      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(k.lbl, kx + 30, ky + 48);

      ctx.fillStyle = k.col;
      ctx.font = '800 48px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(k.val, kx + 30, ky + 108);

      ctx.fillStyle = "#C8C2B8";
      ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(k.sub, kx + 30, ky + 144);
    });

    // Warm poetic closing banner
    ctx.fillStyle = "rgba(245, 165, 74, 0.11)";
    ctx.strokeStyle = "rgba(245, 165, 74, 0.34)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(82, 1002, W - 164, 198, 28);
    ctx.fill();
    ctx.stroke();

    const quote =
      coDays >= 2
        ? `这周有 ${coDays} 天并肩出汗，最好的浪漫是和你一起变得更轻盈闪光。`
        : totalWk >= 4
          ? `本周一共完成 ${totalWk} 次打卡，每一次流汗都在悄悄雕刻更好的我们。`
          : `慢慢来也没关系，只要彼此牵着手在动，每一步都算数 ✦`;
    ctx.fillStyle = "#F5A54A";
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText("WEEKLY NOTE · 本周寄语", 118, 1054);

    ctx.fillStyle = "#F7F3EC";
    ctx.font = '600 28px "Noto Serif SC", serif';
    const line1 = quote.slice(0, 24);
    const line2 = quote.slice(24);
    ctx.fillText(line1, 118, 1108);
    if (line2) ctx.fillText(line2, 118, 1152);

    // Footer stamp
    ctx.fillStyle = "#7D838F";
    ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`GENERATED ${state.today}  ·  栖光运动间 KINETIC ROOM`, 82, 1272);

    const pngUrl = c.toDataURL("image/png");
    let webpUrl = c.toDataURL("image/webp", 0.78);
    if (!webpUrl.startsWith("data:image/webp") || webpUrl.length > 330_000) {
      webpUrl = c.toDataURL("image/jpeg", 0.72);
    }
    // Immediate VRAM release
    c.width = 0;
    c.height = 0;
    return { pngUrl, webpUrl };
  }

  function openPostcardModal() {
    const imgs = buildWeeklyPostcardImage();
    state.postcardDataUrl = imgs.pngUrl;
    state.postcardWebpUrl = imgs.webpUrl;
    const prev = $("kr-postcard-preview-img");
    if (prev && imgs.pngUrl) prev.src = imgs.pngUrl;
    openModal("kr-postcard-modal");
  }

  function performLocalLogoutCleanup() {
    window.SpacePresence?.stop?.();
    renderGymPartnerPresence(null);
    stopTimelapse();
    state.tlSessionGen += 1;
    state.authConfirmed = false;
    ["kr-tl-img-a", "kr-tl-img-b"].forEach((imgId) => {
      const img = $(imgId);
      if (img) img.removeAttribute("src");
    });
    clearAllPeekingPhotos();
    document.querySelectorAll(".kr-modal").forEach((m) => { m.hidden = true; });
    const xhsLb = $("kr-xhs-lightbox");
    if (xhsLb) xhsLb.hidden = true;
    document.body.classList.remove("is-modal-open");
    document.body.style.overflow = "";
    ["kr-challenge-hero", "kr-body-gap-card", "kr-partner-goals-card", "kr-pd-body"].forEach((id) => {
      const el = $(id);
      if (el) el.innerHTML = "";
    });
    clearKineticSwr();
    fullPhotoCache.clear();
    fullPhotoInFlight.clear();
    state.workouts = [];
    state.photos = [];
    state.metrics = [];
    state.cheers = [];
    state.messages = [];
    state.coupons = [];
    state.activeInvites = [];
    state.unreadChatCount = 0;
    window.KineticGuides?.onLogout?.();
    window.KineticStrength?.onLogout?.();
    window.KineticChat?.onLogout?.();
    const c = $("kr-poster-canvas");
    if (c) { c.width = 0; c.height = 0; }
    showAuthGate({ phoneAuthEnabled: true, passkeyEnabled: true });
  }

  async function handleLogout() {
    try {
      await apiFetch(`${GYM_CLIENT_CONSTRAINTS.API_BASE}/auth/logout`, { method: "POST" });
    } catch {}
    window.SanctuarySSO?.broadcastLogout?.();
    performLocalLogoutCleanup();
    showToast("已安全退出栖光运动间");
  }

  /* ==================== GLOBAL EVENT BINDING ==================== */
  function bindEvents() {
    // Instant zero-delay return to Cottage with pointerdown SWR warmup
    document.querySelectorAll('[data-door-target="cottage"]').forEach((link) => {
      link.addEventListener("pointerenter", warmCottageSwrCache, { passive: true });
      link.addEventListener("pointerdown", warmCottageSwrCache, { passive: true });
      link.addEventListener("touchstart", warmCottageSwrCache, { passive: true });
      link.addEventListener("click", (ev) => {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
        ev.preventDefault();
        navigateBackToCottage(link.getAttribute("href"));
      });
    });

    // Zero-cut cross-room navigation when embedded in WithNana Persistent Audio Portal
    if (isEmbeddedInWithNanaPortal()) {
      try { window.parent.postMessage({ type: "wn-portal-ready" }, window.location.origin); } catch {}
      document.addEventListener("click", (ev) => {
        if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
        const a = ev.target?.closest?.("a[href]");
        if (!a || a.hasAttribute("download") || a.target === "_blank") return;
        const rawHref = a.getAttribute("href") || "";
        if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("javascript:")) return;
        try {
          const u = new URL(rawHref, window.location.href);
          if (u.origin !== window.location.origin) return;
          if (/^\/withnana(\/|$)/.test(u.pathname)) {
            ev.preventDefault();
            window.parent.postMessage({ type: "wn-portal-nav", target: "cottage", href: rawHref }, window.location.origin);
          } else if (/^\/journal(\/|$)/.test(u.pathname)) {
            ev.preventDefault();
            window.parent.postMessage({ type: "wn-portal-nav", target: "journal", href: rawHref }, window.location.origin);
          }
        } catch {}
      }, true);
    }

    // PC Desktop Studio Quick-Action Buttons
    $("kr-pc-studio-card")?.addEventListener("click", (ev) => {
      const btn = ev.target?.closest?.("[data-pc-act]");
      if (!btn) return;
      const act = btn.dataset.pcAct;
      if (act === "workout") openWorkoutModal();
      else if (act === "metric") openMetricModal?.();
      else if (act === "photo") openPhotoUploadModal?.();
      else if (act === "guides") switchTab("guides");
      else if (act === "chat") switchTab("chat");
    });

    // Theme & Privacy controls
    $("kr-auth-theme-btn")?.addEventListener("click", cycleThemeMode);
    $("kr-theme-cycle-btn")?.addEventListener("click", cycleThemeMode);
    $("kr-transform-privacy-btn")?.addEventListener("click", () => applyPrivacyBlur(!state.privacyBlur, true));
    $("kr-lock-all-photos-btn")?.addEventListener("click", async () => {
      const myShared = state.photos.filter((p) => p.ownerRole === myRole() && p.visibility === "shared");
      if (!myShared.length) return;
      const btn = $("kr-lock-all-photos-btn");
      btn.disabled = true;
      try {
        const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/photos/visibility-all`, {
          method: "PUT",
          body: JSON.stringify({ visibility: "private" })
        });
        if (!res.ok) {
          showToast(res.data?.error || "操作失败，请重试");
          return;
        }
        state.photos.forEach((p) => {
          if (p.ownerRole === myRole()) p.visibility = "private";
        });
        saveCurrentSwrSnapshot();
        markAllTabsDirty();
        renderActiveTab();
        showToast(`已将你的 ${res.data?.updatedCount || myShared.length} 张体态照全部设为仅自己可见 🔒`, 2400);
      } finally {
        btn.disabled = false;
      }
    });
    $("kr-logout-btn")?.addEventListener("click", handleLogout);

    // 4-Digit Starlight Keyhole
    $("kr-numpad")?.addEventListener("click", (ev) => {
      const btn = ev.target.closest("button");
      if (!btn) return;
      if (btn.dataset.num !== undefined) handlePinDigit(btn.dataset.num);
      else if (btn.dataset.numAction === "clear") {
        pinState.digits = "";
        renderPinSlots("idle");
      } else if (btn.dataset.numAction === "backspace") {
        pinState.digits = pinState.digits.slice(0, -1);
        renderPinSlots("idle");
      }
    });

    // Keyboard PIN entry (guarded strictly for legacy PIN DOM) + Layered Escape / Lightbox keys
    document.addEventListener("keydown", (ev) => {
      if (!$("kr-auth-gate")?.hidden) {
        if ($("kr-pin-slots") && !ev.target?.closest?.("input, textarea, select, [contenteditable]")) {
          if (/^[0-9]$/.test(ev.key)) handlePinDigit(ev.key);
          else if (ev.key === "Backspace") {
            pinState.digits = pinState.digits.slice(0, -1);
            renderPinSlots("idle");
          }
        }
        return;
      }

      const lb = $("kr-xhs-lightbox");
      if (lb && !lb.hidden) {
        if (ev.key === "Escape") {
          ev.preventDefault();
          if (window.KineticGuides?.closeImageLightbox) window.KineticGuides.closeImageLightbox();
          else lb.hidden = true;
          return;
        }
        if (ev.key === "ArrowLeft") {
          ev.preventDefault();
          window.KineticGuides?.navigateLightbox?.(-1);
          return;
        }
        if (ev.key === "ArrowRight") {
          ev.preventDefault();
          window.KineticGuides?.navigateLightbox?.(1);
          return;
        }
      }

      if (ev.key === "Escape") {
        const exitSheet = $("kr-xhs-exit-sheet");
        if (exitSheet && !exitSheet.hidden) {
          if (window.KineticGuides?.closeExitSheet) window.KineticGuides.closeExitSheet();
          else exitSheet.hidden = true;
          return;
        }
        const previewOv = $("kr-xhs-preview-overlay");
        if (previewOv && !previewOv.hidden) {
          if (window.KineticGuides?.closePreviewOverlay) window.KineticGuides.closePreviewOverlay();
          else previewOv.hidden = true;
          return;
        }
        const drawer = $("kr-xhs-drawer");
        if (drawer && !drawer.hidden) {
          if (window.KineticGuides?.closeDrawer) window.KineticGuides.closeDrawer();
          else drawer.hidden = true;
          return;
        }
        const open = [...document.querySelectorAll(".kr-modal")].filter((m) => !m.hidden);
        if (open.length) {
          open.sort((a, b) => (parseInt(getComputedStyle(a).zIndex, 10) || 0) - (parseInt(getComputedStyle(b).zIndex, 10) || 0));
          const topId = open[open.length - 1].id;
          if (topId === "kr-guide-create-modal" && window.KineticGuides?.requestClosePublisher) {
            window.KineticGuides.requestClosePublisher();
          } else {
            closeModal(topId);
          }
        }
      }
    });

    // Tab navigation (Desktop + Mobile Dock + inline jump links)
    document.querySelectorAll("[data-kr-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.krTab));
    });
    document.querySelectorAll("[data-kr-jump]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.krJump));
    });

    // Primary Check-In, Unified Settings Hub & Metric triggers
    $("kr-header-checkin-btn")?.addEventListener("click", () => openWorkoutModal());
    $("kr-mobile-fab-btn")?.addEventListener("click", () => openWorkoutModal());
    $("kr-open-goals-btn")?.addEventListener("click", openGoalsModal);
    $("kr-open-postcard-btn")?.addEventListener("click", () => {
      closeModal("kr-goals-modal");
      openPostcardModal();
    });
    $("kr-logs-metric-btn")?.addEventListener("click", openMetricModal);

    // Inline Gentle Rest-Day Ginger Tea Care Button
    $("kr-rest-care-banner")?.addEventListener("click", (ev) => {
      const teaBtn = ev.target.closest("#kr-rest-tea-btn");
      if (!teaBtn) return;
      window._spawnEmojiBomb?.("🫖", 12);
      sendQuickCheer("cheer", "给你端来一杯热乎乎的红糖姜茶，今天好好休整充电呀 🫖🫶");
    });

    // Postcard Download & 1-Tap Share to 「陪练」
    $("kr-postcard-download-btn")?.addEventListener("click", () => {
      if (!state.postcardDataUrl) return;
      const a = document.createElement("a");
      a.href = state.postcardDataUrl;
      a.download = `kinetic-weekly-postcard-${state.weekStart}.png`;
      a.click();
      showToast("高清双人周报明信片已保存 ✓", 2000);
    });
    $("kr-postcard-share-btn")?.addEventListener("click", async () => {
      if (!state.postcardWebpUrl) return;
      const btn = $("kr-postcard-share-btn");
      btn.disabled = true;
      try {
        const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/messages`, {
          method: "POST",
          body: JSON.stringify({
            msgType: "photo",
            payload: { imageData: state.postcardWebpUrl, width: 1080, height: 1360, caption: `📮 本周双人运动明信片 (${state.weekStart})` }
          })
        });
        if (res.ok && res.data?.message) {
          state.messages.push(res.data.message);
          window.KineticChat?.onExternalMessage?.(res.data.message);
          closeModal("kr-postcard-modal");
          switchTab("chat");
          window._spawnKineticConfetti?.();
          showToast("双人周报已发到「小屋聊天」留念 📮✦", 2000);
        } else {
          showToast(res.data?.error || "发送失败，请重试");
        }
      } finally {
        btn.disabled = false;
      }
    });

    // Active Couple Invite Strip Actions (Today Hero)
    $("kr-active-invite-strip")?.addEventListener("click", async (ev) => {
      const ckBtn = ev.target.closest("[data-strip-checkin]");
      if (ckBtn) {
        const inv = (state.activeInvites || []).find((m) => m.id === ckBtn.dataset.stripCheckin);
        if (inv) {
          const p = inv.payload || {};
          openWorkoutModal(null, p.sport, { inviteId: inv.id, title: p.sportLabel || "", location: p.location || "" });
        }
        return;
      }
      const calBtn = ev.target.closest("[data-strip-cal]");
      if (calBtn) {
        const inv = (state.activeInvites || []).find((m) => m.id === calBtn.dataset.stripCal);
        if (inv) syncInviteToCalendar(inv);
        return;
      }
      const accBtn = ev.target.closest("[data-strip-accept]");
      if (accBtn) {
        if (accBtn.disabled) return;
        accBtn.disabled = true;
        try {
          const id = accBtn.dataset.stripAccept;
          const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/messages/${encodeURIComponent(id)}/interact`, {
            method: "POST",
            body: JSON.stringify({ action: "invite_respond", decision: "accepted", note: "一言为定，准时赴约！" })
          });
          if (res.ok && res.data?.message) {
            const m = res.data.message;
            const mIdx = state.messages.findIndex((x) => x.id === m.id);
            if (mIdx >= 0) state.messages[mIdx] = m;
            const aIdx = state.activeInvites.findIndex((x) => x.id === m.id);
            if (aIdx >= 0) state.activeInvites[aIdx] = m;
            saveCurrentSwrSnapshot();
            renderActiveInviteStrip();
            markTabsDirty("chat");
            window._spawnKineticConfetti?.();
            showToast("已应战赴约！期待一起流汗 ✦", 2000);
          }
        } finally {
          accBtn.disabled = false;
        }
        return;
      }
      const jumpBtn = ev.target.closest("[data-kr-jump]");
      if (jumpBtn) switchTab(jumpBtn.dataset.krJump);
    });

    // Heatmap Scope (now lives in 「足迹」)
    $("kr-heatmap-scope")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-hm-scope]");
      if (!b) return;
      state.heatmapScope = b.dataset.hmScope;
      $("kr-heatmap-scope").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
      renderHeatmap();
    });

    // Transform Toolbar
    $("kr-upload-photo-btn")?.addEventListener("click", openPhotoUploadModal);
    $("kr-open-compare-btn")?.addEventListener("click", () => openCompareStudio());
    $("kr-open-timelapse-btn")?.addEventListener("click", openTimelapseTheater);

    $("kr-photo-owner-seg")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-photo-owner]");
      if (!b) return;
      state.photoOwnerFilter = b.dataset.photoOwner;
      $("kr-photo-owner-seg").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
      renderTransformView();
    });
    $("kr-pose-filter-bar")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-pose-filter]");
      if (!b) return;
      state.poseFilter = b.dataset.poseFilter;
      $("kr-pose-filter-bar").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
      renderTransformView();
    });

    // Delegated Timeline Actions (Privacy-blur tap-to-peek handled by unified capture listener below)
    $("kr-photo-timeline")?.addEventListener("click", async (ev) => {
      const openBtn = ev.target.closest("[data-open-photo]");
      if (openBtn) {
        openPhotoDetailModal(openBtn.dataset.openPhoto);
        return;
      }
      const cmpBtn = ev.target.closest("[data-cmp-from]");
      if (cmpBtn) {
        const list = getFilteredPhotos();
        const latestId = list[0]?.id || "";
        const pickId = cmpBtn.dataset.cmpFrom;
        openCompareStudio(pickId === latestId ? list[list.length - 1]?.id : pickId, latestId);
        return;
      }
      const visBtn = ev.target.closest("[data-toggle-vis]");
      if (visBtn) {
        if (visBtn.disabled) return;
        const p = state.photos.find((x) => x.id === visBtn.dataset.toggleVis);
        if (!p) return;
        visBtn.disabled = true;
        try {
          const nextVis = p.visibility === "private" ? "shared" : "private";
          const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/photos/${encodeURIComponent(p.id)}`, {
            method: "PUT",
            body: JSON.stringify({ visibility: nextVis })
          });
          if (res.ok && res.data?.photo) {
            const idx = state.photos.findIndex((x) => x.id === p.id);
            if (idx >= 0) state.photos[idx] = res.data.photo;
            saveCurrentSwrSnapshot();
            renderTransformView();
            showToast(nextVis === "private" ? "已设为 🔒 仅自己可见" : "已设为 ✦ 对 TA 开放展示", 1700);
          }
        } finally {
          visBtn.disabled = false;
        }
        return;
      }
      const cheerBtn = ev.target.closest("[data-cheer-photo]");
      if (cheerBtn) {
        await togglePhotoCheer(cheerBtn.dataset.cheerPhoto);
      }
    });

    // Shared Workout Deletion Helper (syncs D1, client rings/streaks/heatmap & SWR cache cleanly)
    const deleteWorkoutById = async (id, btnEl = null, closeEditSheet = false) => {
      if (!id) return false;
      if (btnEl?.dataset.deleting === "1") return false;
      if (btnEl) {
        if (btnEl._armTimer) { clearTimeout(btnEl._armTimer); btnEl._armTimer = 0; }
        btnEl.dataset.deleting = "1";
        btnEl.dataset.armed = "";
        btnEl.disabled = true;
        btnEl.textContent = "删除中…";
      }
      try {
        const deletedWk = state.workouts.find((w) => w.id === id) || null;
        const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/workouts/${encodeURIComponent(id)}`, { method: "DELETE" });
        if (res.ok) {
          state.workouts = state.workouts.filter((w) => w.id !== id);
          if (deletedWk) {
            try { window.KineticStrength?.removeLinkedSession?.(deletedWk); } catch {}
          }
          recomputeClientSummary();
          saveCurrentSwrSnapshot();
          if (closeEditSheet) closeModal("kr-workout-modal");
          markAllTabsDirty();
          renderNavBadges();
          renderActiveTab();
          showToast("已删除这条训练打卡 ✓", 2000);
          return true;
        }
        showToast(res.data?.error || "删除失败，请稍后重试", 2400);
        return false;
      } catch {
        showToast("网络开小差了，删除未能完成", 2400);
        return false;
      } finally {
        if (btnEl && btnEl.isConnected) {
          btnEl.dataset.deleting = "";
          btnEl.disabled = false;
          btnEl.classList.remove("is-armed");
          btnEl.textContent = "删除";
        }
      }
    };

    // Delegated Workout Edit, 2-Tap Inline Delete, 1-Tap Co-Workout Join, Cheer & Share to 「陪练」
    const handleFeedClick = (ev) => {
      const editBtn = ev.target.closest("[data-edit-wk]");
      if (editBtn) {
        const wk = state.workouts.find((w) => w.id === editBtn.dataset.editWk);
        if (wk) openWorkoutModal(wk);
        return;
      }
      const delBtn = ev.target.closest("[data-del-wk]");
      if (delBtn) {
        const wkId = delBtn.dataset.delWk;
        if (!wkId || delBtn.dataset.deleting === "1") return;
        if (delBtn.dataset.armed !== "1") {
          delBtn.dataset.armed = "1";
          delBtn.classList.add("is-armed");
          delBtn.textContent = "确认删除？";
          if (delBtn._armTimer) clearTimeout(delBtn._armTimer);
          delBtn._armTimer = window.setTimeout(() => {
            if (delBtn.isConnected && delBtn.dataset.deleting !== "1") {
              delBtn.dataset.armed = "";
              delBtn.classList.remove("is-armed");
              delBtn.textContent = "删除";
            }
          }, 3500);
          return;
        }
        deleteWorkoutById(wkId, delBtn, false);
        return;
      }
      const joinBtn = ev.target.closest("[data-join-wk]");
      if (joinBtn) {
        joinBtn.disabled = true;
        joinPartnerWorkout(joinBtn.dataset.joinWk).finally(() => {
          joinBtn.disabled = false;
        });
        return;
      }
      const noteWkBtn = ev.target.closest("[data-note-wk]");
      if (noteWkBtn) {
        const wk = state.workouts.find((x) => x.id === noteWkBtn.dataset.noteWk);
        if (wk && window.KineticGuides?.openShareWorkoutNote) {
          window.KineticGuides.openShareWorkoutNote(wk);
        }
        return;
      }
      const shareBtn = ev.target.closest("[data-share-wk]");
      if (shareBtn) {
        const wid = shareBtn.dataset.shareWk;
        if (wid) {
          shareBtn.disabled = true;
          apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/messages`, {
            method: "POST",
            body: JSON.stringify({ msgType: "workout_card", workoutId: wid })
          })
            .then((r) => {
              showToast(r.ok ? "🏅 战报已发到「小屋聊天」✦" : (r.data?.error || "发送失败"), 2200);
            })
            .finally(() => {
              shareBtn.disabled = false;
            });
        }
        return;
      }
      const cheerBtn = ev.target.closest("[data-cheer-wk]");
      if (cheerBtn) {
        toggleWorkoutCheer(cheerBtn.dataset.cheerWk);
      }
    };
    $("kr-recent-feed")?.addEventListener("click", handleFeedClick);
    $("kr-logs-list")?.addEventListener("click", handleFeedClick);

    // Logs Tab filters & charts
    $("kr-metric-kind-seg")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-metric-kind]");
      if (!b) return;
      state.metricChartKind = b.dataset.metricKind;
      $("kr-metric-kind-seg").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
      renderBodyMetricChart();
    });
    $("kr-metric-recent-list")?.addEventListener("click", async (ev) => {
      const b = ev.target.closest("[data-del-metric]");
      if (!b || b.disabled) return;
      b.disabled = true;
      try {
        const id = b.dataset.delMetric;
        const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/metrics/${encodeURIComponent(id)}`, { method: "DELETE" });
        if (res.ok) {
          state.metrics = state.metrics.filter((m) => m.id !== id);
          saveCurrentSwrSnapshot();
          markTabsDirty("logs");
          showToast("已删除该条指标记录");
        }
      } finally {
        b.disabled = false;
      }
    });
    $("kr-logs-owner-seg")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-logs-owner]");
      if (!b) return;
      state.logsOwnerFilter = b.dataset.logsOwner;
      $("kr-logs-owner-seg").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
      renderLogsView();
    });
    $("kr-logs-type-filter")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-log-type]");
      if (!b) return;
      state.logsTypeFilter = b.dataset.logType;
      renderLogsView();
    });

    // Goals Form & Export
    $("kr-goals-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const btn = $("kr-goals-save-btn");
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/goals`, {
          method: "PUT",
          body: JSON.stringify({
            weeklyWorkouts: Number($("kr-goal-wk").value),
            weeklyMinutes: Number($("kr-goal-min").value),
            weeklyCardioKm: Number($("kr-goal-km").value),
            targetWeightKg: $("kr-goal-weight").value !== "" ? Number($("kr-goal-weight").value) : null,
            targetBodyFatPct: $("kr-goal-fat").value !== "" ? Number($("kr-goal-fat").value) : null,
            targetWaistCm: $("kr-goal-waist").value !== "" ? Number($("kr-goal-waist").value) : null,
            challengeTitle: $("kr-goal-ch-title").value.trim(),
            challengeTargetSessions: Number($("kr-goal-ch-sessions").value),
            challengeStartDate: $("kr-goal-ch-start").value,
            challengeEndDate: $("kr-goal-ch-end").value
          })
        });
        if (res.ok && res.data?.goal) {
          state.goals[myRole()] = res.data.goal;
          recomputeClientSummary();
          saveCurrentSwrSnapshot();
          renderGoalsView();
          markAllTabsDirty();
          renderActiveTab();
          closeModal("kr-goals-modal");
          showToast("目标契约已更新 ✓", 1800);
        }
      } finally {
        btn.disabled = false;
      }
    });
    $("kr-export-json-btn")?.addEventListener("click", () => {
      window.location.href = `${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/export`;
    });

    // Modal Backdrop & Close Buttons
    document.querySelectorAll("[data-close-modal]").forEach((el) => {
      el.addEventListener("click", () => closeModal(el.dataset.closeModal));
    });

    // Modal 1: Smart Repeat Presets + Incline Quick Presets
    $("kr-wk-smart-presets")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-smart-idx]");
      if (!b) return;
      const presets = $("kr-wk-smart-presets")?._presets || [];
      const pick = presets[Number(b.dataset.smartIdx)];
      if (!pick) return;
      applyWorkoutPresetToForm(pick);
      $("kr-wk-smart-presets").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
      showToast("已一键复刻常练参数，点下方完成即可 ⚡", 1600);
    });
    $("kr-wk-incline-presets")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-incline]");
      if (!b) return;
      const preset = b.dataset.incline || "";
      const titleInp = $("kr-wk-title");
      if (titleInp) titleInp.value = `爬坡 · ${preset}`;
      const det = $("kr-wk-opt-details");
      if (det) det.open = true;
      $("kr-wk-incline-presets").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
      showToast(`已套用模板：${preset}`, 1400);
    });
    $("kr-wk-dur-presets")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-dur]");
      if (!b) return;
      $("kr-wk-duration").value = b.dataset.dur;
      $("kr-wk-dur-display").textContent = `${b.dataset.dur} 分钟`;
      $("kr-wk-dur-presets").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
      updatePacePreview();
    });
    $("kr-wk-duration")?.addEventListener("input", (ev) => {
      $("kr-wk-dur-display").textContent = `${ev.target.value} 分钟`;
      $("kr-wk-dur-presets").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x.dataset.dur === ev.target.value));
      updatePacePreview();
    });
    $("kr-wk-distance")?.addEventListener("input", updatePacePreview);
    $("kr-wk-intensity-picker")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-intensity]");
      if (!b) return;
      state.wkIntensity = b.dataset.intensity;
      updateWorkoutModalUi();
    });
    $("kr-workout-form")?.addEventListener("submit", handleWorkoutSubmit);
    $("kr-wk-delete-btn")?.addEventListener("click", async () => {
      const btn = $("kr-wk-delete-btn");
      const id = $("kr-wk-edit-id").value;
      if (!id || !btn || btn.dataset.deleting === "1") return;
      if (btn.dataset.armed !== "1") {
        btn.dataset.armed = "1";
        btn.classList.add("is-armed");
        btn.textContent = "再点确认删除";
        if (btn._armTimer) clearTimeout(btn._armTimer);
        btn._armTimer = window.setTimeout(() => {
          if (btn.isConnected && btn.dataset.deleting !== "1") {
            btn.dataset.armed = "";
            btn.classList.remove("is-armed");
            btn.textContent = "删除";
          }
        }, 3500);
        return;
      }
      await deleteWorkoutById(id, btn, true);
    });

    // Modal 2: Photo Upload + Ghost Overlay
    const fileInput = $("kr-photo-file-input");
    $("kr-upload-stage")?.addEventListener("click", (ev) => {
      if (ev.target.closest("#kr-reselect-photo-btn")) return;
      if (!state.pendingPhoto) fileInput?.click();
    });
    $("kr-reselect-photo-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      fileInput?.click();
    });
    fileInput?.addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      try {
        const compressed = await compressPhysiqueImage(file);
        state.pendingPhoto = compressed;
        $("kr-upload-preview-img").src = compressed.imageData;
        $("kr-upload-empty").hidden = true;
        $("kr-upload-preview-wrap").hidden = false;
        syncGhostReference();
      } catch (err) {
        showToast(err.message || "图片处理失败");
      }
    });
    $("kr-ghost-toggle")?.addEventListener("change", syncGhostReference);
    $("kr-ghost-opacity")?.addEventListener("input", syncGhostReference);
    $("kr-ph-pose-seg")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-ph-pose]");
      if (!b) return;
      state.phPose = b.dataset.phPose;
      $("kr-ph-pose-seg").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
      syncGhostReference();
    });
    $("kr-ph-vis-picker")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-ph-vis]");
      if (!b) return;
      state.phVis = b.dataset.phVis;
      $("kr-ph-vis-picker").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
    });
    $("kr-photo-form")?.addEventListener("submit", handlePhotoUploadSubmit);

    // Modal 3: Interactive Touch-Drag Split Curtain Slider + Visual Filmstrip Quick-Picker
    $("kr-cmp-mode-seg")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-cmp-mode]");
      if (b) setCompareMode(b.dataset.cmpMode);
    });
    $("kr-cmp-slot-seg")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-cmp-slot]");
      if (!b) return;
      state.cmpActiveSlot = b.dataset.cmpSlot === "b" ? "b" : "a";
      syncCompareFilmstripUi();
    });
    $("kr-cmp-filmstrip")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-cmp-pick]");
      if (!b) return;
      const pid = b.dataset.cmpPick;
      if ((state.cmpActiveSlot || "a") === "b") {
        state.cmpIdB = pid;
        $("kr-cmp-select-b").value = pid;
      } else {
        state.cmpIdA = pid;
        $("kr-cmp-select-a").value = pid;
      }
      syncCompareFilmstripUi();
      renderComparePair();
    });
    $("kr-cmp-select-a")?.addEventListener("change", (ev) => {
      state.cmpIdA = ev.target.value;
      syncCompareFilmstripUi();
      renderComparePair();
    });
    $("kr-cmp-select-b")?.addEventListener("change", (ev) => {
      state.cmpIdB = ev.target.value;
      syncCompareFilmstripUi();
      renderComparePair();
    });
    $("kr-cmp-swap-btn")?.addEventListener("click", () => {
      const tmp = state.cmpIdA;
      state.cmpIdA = state.cmpIdB;
      state.cmpIdB = tmp;
      $("kr-cmp-select-a").value = state.cmpIdA;
      $("kr-cmp-select-b").value = state.cmpIdB;
      syncCompareFilmstripUi();
      renderComparePair();
    });
    $("kr-cmp-export-btn")?.addEventListener("click", exportComparePosterPng);

    const sliderStage = $("kr-cmp-slider-stage");
    if (sliderStage) {
      let dragging = false;
      let cachedRect = null;
      let sliderRafId = 0;
      let pendingClientX = 0;
      const updateFromClientX = (clientX) => {
        const r = cachedRect || (cachedRect = sliderStage.getBoundingClientRect());
        if (!r.width) return;
        const pct = ((clientX - r.left) / r.width) * 100;
        setCompareSplit(pct);
      };
      sliderStage.addEventListener("pointerdown", (ev) => {
        dragging = true;
        cachedRect = sliderStage.getBoundingClientRect();
        sliderStage.setPointerCapture?.(ev.pointerId);
        updateFromClientX(ev.clientX);
      });
      sliderStage.addEventListener("pointermove", (ev) => {
        if (!dragging) return;
        pendingClientX = ev.clientX;
        if (!sliderRafId) {
          sliderRafId = requestAnimationFrame(() => {
            sliderRafId = 0;
            if (dragging) updateFromClientX(pendingClientX);
          });
        }
      });
      const stopDrag = () => {
        dragging = false;
        cachedRect = null;
        if (sliderRafId) {
          cancelAnimationFrame(sliderRafId);
          sliderRafId = 0;
        }
      };
      sliderStage.addEventListener("pointerup", stopDrag);
      sliderStage.addEventListener("pointercancel", stopDrag);
      $("kr-cmp-divider")?.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowLeft") setCompareSplit(state.cmpSplitPct - 4);
        else if (ev.key === "ArrowRight") setCompareSplit(state.cmpSplitPct + 4);
      });
    }

    // Modal 4: Time-Lapse Controls
    $("kr-tl-play-btn")?.addEventListener("click", () => {
      if (state.tlPlaying) stopTimelapse();
      else startTimelapseLoop();
    });
    $("kr-tl-scrubber")?.addEventListener("input", (ev) => {
      stopTimelapse();
      showTimelapseFrame(Number(ev.target.value));
    });
    $("kr-tl-speed-seg")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-tl-ms]");
      if (!b) return;
      state.tlSpeedMs = Number(b.dataset.tlMs) || 1100;
      $("kr-tl-speed-seg").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
      if (state.tlPlaying) startTimelapseLoop();
    });

    // Modal 5: Body Metric Form
    $("kr-metric-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const subBtn = ev.currentTarget.querySelector('button[type="submit"]');
      if (subBtn?.disabled) return;
      if (subBtn) subBtn.disabled = true;
      try {
        const res = await apiFetch(`${GYM_CLIENT_CONSTRAINTS.GYM_BASE}/metrics`, {
          method: "POST",
          body: JSON.stringify({
            logDate: $("kr-mt-date").value || state.today,
            weightKg: $("kr-mt-weight").value !== "" ? Number($("kr-mt-weight").value) : null,
            bodyFatPct: $("kr-mt-fat").value !== "" ? Number($("kr-mt-fat").value) : null,
            waistCm: $("kr-mt-waist").value !== "" ? Number($("kr-mt-waist").value) : null,
            note: $("kr-mt-note").value.trim()
          })
        });
        if (!res.ok || !res.data?.metric) {
          showToast(res.data?.error || "保存失败");
          return;
        }
        const m = res.data.metric;
        const idx = state.metrics.findIndex((x) => x.id === m.id);
        if (idx >= 0) state.metrics[idx] = m;
        else state.metrics.unshift(m);
        state.metrics.sort((a, b) => b.logDate.localeCompare(a.logDate));
        saveCurrentSwrSnapshot();
        closeModal("kr-metric-modal");
        markTabsDirty("logs");
        showToast("身体指标已记录 ✓", 1800);
      } finally {
        if (subBtn) subBtn.disabled = false;
      }
    });

    // Modal 6 / 7: Security Center (inside Settings Hub), Face ID Login & Tap-to-Peek Physique Blur
    $("kr-security-btn")?.addEventListener("click", () => {
      closeModal("kr-goals-modal");
      openSecurityModal();
    });

    // Subtle Audio Feedback, Emoji Rain & Celebration Confetti
    function playKineticBeep(freq = 660, ms = 90) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + ms / 1000);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + ms / 1000);
        setTimeout(() => ctx.close?.(), ms + 80);
      } catch {}
    }

    function spawnEmojiBomb(emoji = "🔥", count = 14) {
      const frag = document.createDocumentFragment();
      for (let i = 0; i < count; i += 1) {
        const el = document.createElement("span");
        el.className = "kr-emoji-rain";
        el.textContent = emoji;
        el.style.left = `${8 + Math.random() * 84}vw`;
        el.style.fontSize = `${1.25 + Math.random() * 0.9}rem`;
        el.style.animationDelay = `${Math.round(Math.random() * 280)}ms`;
        frag.appendChild(el);
        setTimeout(() => el.remove(), 1700);
      }
      document.body.appendChild(frag);
    }

    function spawnKineticConfetti() {
      const colors = ["#F5A54A", "#22C79A", "#F27968", "#58A6FF", "#FFF6E5"];
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 26; i += 1) {
        const p = document.createElement("span");
        p.className = "kr-confetti-piece";
        p.style.left = `${10 + Math.random() * 80}vw`;
        p.style.background = colors[i % colors.length];
        p.style.setProperty("--drift", `${Math.round((Math.random() - 0.5) * 140)}px`);
        p.style.animationDelay = `${Math.round(Math.random() * 260)}ms`;
        frag.appendChild(p);
        setTimeout(() => p.remove(), 1800);
      }
      document.body.appendChild(frag);
      playKineticBeep(587, 110);
      setTimeout(() => playKineticBeep(880, 180), 110);
      if (navigator.vibrate) try { navigator.vibrate([16, 26, 20]); } catch {}
    }
    window._spawnKineticConfetti = spawnKineticConfetti;
    window._spawnEmojiBomb = spawnEmojiBomb;
    window._playKineticBeep = playKineticBeep;
    $("kr-passkey-login-btn")?.addEventListener("click", async () => {
      const btn = $("kr-passkey-login-btn");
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
        window.SanctuarySSO?.broadcastLogin?.();
        await bootKineticRoom();
        showToast(`面容解锁成功，欢迎 ${state.viewer.name} ✦`, 1900);
      } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
      }
    });
    $("kr-nudge-bind-btn")?.addEventListener("click", async () => {
      const btn = $("kr-nudge-bind-btn");
      if (!btn || !window.WithNanaSecurity) return;
      btn.disabled = true;
      btn.textContent = "面容验证中…";
      const r = await window.WithNanaSecurity.registerPasskey();
      if (r.ok) {
        if (state.viewer) state.viewer.myPasskeyCount = Number(r.data?.myPasskeyCount || 1);
        syncPasskeyNudgeUi();
        showToast("✦ iPhone 面容 ID 绑定成功！暖居与运动间通用", 3000);
      } else {
        btn.disabled = false;
        btn.textContent = "立即绑定";
        showToast(r.error || "绑定未完成，请重试");
      }
    });
    $("kr-nudge-dismiss-btn")?.addEventListener("click", () => {
      try { sessionStorage.setItem("kr-pk-nudge-dismissed", "1"); } catch {}
      const el = $("kr-passkey-nudge");
      if (el) el.hidden = true;
    });

    // Unified Privacy-Blur Capture Listener: tap once to peek clearly for 3.8s, tap again to open details
    document.addEventListener(
      "click",
      (ev) => {
        if (!state.privacyBlur) return;
        const img = ev.target?.closest?.(".kr-physique-photo");
        if (!img) return;
        if (!img.classList.contains("is-peeking")) {
          ev.preventDefault();
          ev.stopPropagation();
          img.classList.add("is-peeking");
          if (img._peekTimer) clearTimeout(img._peekTimer);
          img._peekTimer = window.setTimeout(() => {
            img.classList.remove("is-peeking");
            img._peekTimer = 0;
          }, 3800);
          showToast("已临时清晰预览 3.8 秒 · 再次点按查看详情", 1700);
        }
      },
      true
    );

    // Cross-tab SSO sync & hash tab navigation
    window.addEventListener("hashchange", () => {
      if (state.authenticated && window.location.hash === "#chat") {
        switchTab("chat");
      }
    });
    window.SanctuarySSO?.subscribe?.({
      onLogout: () => {
        if (state.authenticated) performLocalLogoutCleanup();
      },
      onLogin: () => {
        if (!state.authenticated) bootKineticRoom();
      }
    });
  }

  /* ==================== INIT ==================== */
  function init() {
    try {
      const savedTheme = localStorage.getItem(GYM_CLIENT_CONSTRAINTS.THEME_KEY) || "auto";
      applyThemeMode(savedTheme, false);
      const savedBlur = localStorage.getItem(GYM_CLIENT_CONSTRAINTS.PRIVACY_BLUR_KEY) === "1";
      applyPrivacyBlur(savedBlur, false);
    } catch {
      applyThemeMode("auto", false);
    }
    playArrivalDoorwayIfNeeded();
    window.WithNanaSecurity?.initPrivacyCurtain?.({
      getAuthenticated: () => state.authenticated,
      brandTitle: "栖光运动间 · Kinetic Room",
      brandSub: "隐私保护中",
      onHidden: clearAllPeekingPhotos
    });
    bindEvents();
    bootKineticRoom();
  }

  window.KineticRoom = {
    GYM_CLIENT_CONSTRAINTS,
    SPORTS,
    SPORT_MAP,
    normalizeSportType,
    getState: () => state,
    apiFetch,
    myRole,
    partnerRole,
    roleName,
    escapeHtml,
    formatDistDisplay,
    formatPace,
    showToast,
    openModal,
    closeModal,
    openGoalsModal,
    openPostcardModal,
    openWorkoutModal,
    openPhotoUploadModal,
    openCompareStudio,
    openTimelapseTheater,
    joinPartnerWorkout,
    hasJoinedPartnerWorkout,
    syncInviteToCalendar,
    recomputeClientSummary,
    upsertWorkoutLocal,
    saveCurrentSwrSnapshot,
    switchTab,
    markTabsDirty,
    renderActiveTab,
    renderNavBadges,
    compressChatImage,
    spawnEmojiBomb: (...args) => window._spawnEmojiBomb?.(...args),
    spawnKineticConfetti: (...args) => window._spawnKineticConfetti?.(...args),
    playKineticBeep: (...args) => window._playKineticBeep?.(...args)
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
