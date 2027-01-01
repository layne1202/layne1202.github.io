/**
 * 2026 — 2027 Archival Monograph & Cinematic Midnight Gala (With Nana / 千里暖居 · 栖光)
 * - Hydrated dynamically from authenticated Cottage APIs (zero private data / PII in static source)
 * - Prominent Together-Days Monument + Heartfelt Love Preface + Rotating Affectionate Whispers
 * - Full-Screen Cinema Midnight Countdown (auto-triggers at 2026-12-31 23:59:50 UTC+8 + anytime preview)
 * - Multi-Shell Hanabi Physics Fireworks (Golden Willow, Rose Peony, Saturn Ring, Heart Constellation, Crackle Brocade)
 *   with floating warm Kongming sky-lanterns and gentle procedural bell/bloom Web Audio
 */
(function () {
  "use strict";

  const API_BASE = "/api/journal/withnana";
  const TARGET_YEAR = "2026";
  const NEXT_YEAR = "2027";
  const NEW_YEAR_2027_UTC_MS = Date.parse("2027-01-01T00:00:00+08:00");
  const BJ_OFFSET_MS = 8 * 3600 * 1000;
  const CONTACT_PAGE_SIZE = 24;

  const REDUCED_MOTION =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const FALLBACK_CITIES = {
    上海: { name: "上海", province: "上海市", lat: 31.2304, lon: 121.4737 },
    太原: { name: "太原", province: "山西省", lat: 37.8706, lon: 112.5489 },
    北京: { name: "北京", province: "北京市", lat: 39.9042, lon: 116.4074 },
    杭州: { name: "杭州", province: "浙江省", lat: 30.2741, lon: 120.1551 },
    苏州: { name: "苏州", province: "江苏省", lat: 31.2989, lon: 120.5853 },
    南京: { name: "南京", province: "江苏省", lat: 32.0603, lon: 118.7969 },
    成都: { name: "成都", province: "四川省", lat: 30.5728, lon: 104.0668 },
    西安: { name: "西安", province: "陕西省", lat: 34.3416, lon: 108.9398 },
    青岛: { name: "青岛", province: "山东省", lat: 36.0671, lon: 120.3826 },
    厦门: { name: "厦门", province: "福建省", lat: 24.4798, lon: 118.0894 }
  };

  const MONTH_LABELS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
  const MONTH_CN = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
  const SEASONS = [
    { key: "spring", label: "春 · SPRING", months: [3, 4, 5] },
    { key: "summer", label: "夏 · SUMMER", months: [6, 7, 8] },
    { key: "autumn", label: "秋 · AUTUMN", months: [9, 10, 11] },
    { key: "winter", label: "冬 · WINTER", months: [12, 1, 2] }
  ];

  const BREED_LABELS = {
    orange: "橘猫", ragdoll: "布偶猫", calico: "三花猫", silver: "银渐层", tuxedo: "奶牛猫",
    shiba: "柴犬", corgi: "柯基", golden: "金毛", bichon: "比熊", border: "边牧"
  };

  const TRANSPORT_LABELS = { train: "高铁", flight: "航班", car: "自驾", ship: "航船" };
  const LETTER_KIND_LABELS = { open_when: "情绪锦囊", capsule: "时间胶囊", love_note: "私密情书" };

  const LOVE_WHISPERS = [
    "今晚零点的烟花，想和你一起看。",
    "不管多累，跟你打个电话、说几句废话，心情很快就好了。",
    "以前觉得一年挺长的，跟你在一起以后，感觉一眨眼就又过了一年。",
    "高铁站台风再大，只要看见你在出口等我，就一点都不冷了。",
    "2027 年希望我们能多见很多次面，最好早点不用再算下次什么时候见。",
    "平时嘴笨，好多话当面不好意思说，但我是真的很喜欢你。",
    "谢谢你这一年包容我的小脾气，明年我一定继续好好表现。",
    "和你在一起的时候，哪怕什么都不干、就待在一起发呆，也很开心。",
    "新的一年别太辛苦，照顾好自己，不开心了一定要第一时间告诉我。",
    "2026 过得很快，好在一直有你。2027 我们继续慢慢走。"
  ];

  const COUNTDOWN_WHISPERS = {
    10: "还有十秒就 2027 啦…",
    9: "想一想今年最开心的一件事吧",
    8: "上海和太原，此刻看着同一片夜空",
    7: "谢谢你陪我走完 2026",
    6: "准备好许个新年愿望",
    5: "五秒啦，别眨眼",
    4: "新的一年马上就来",
    3: "三、二、一…",
    2: "娜娜，准备好了吗",
    1: "2027 来啦，新年快乐！"
  };

  const state = {
    boot: null,
    music: null,
    gym: null,
    daysTogether: 365,
    photosScope: [],
    photosIsFallback: false,
    reunionsScope: [],
    reunionsIsFallback: false,
    lettersScope: [],
    promptsScope: [],
    whisperIdx: 0,
    contactFilter: { type: "all", value: "all", label: "全部底片" },
    contactLimit: CONTACT_PAGE_SIZE,
    lightboxList: [],
    lightboxIdx: 0,
    lightboxFlipped: false,
    fullImageCache: new Map(),
    audio: null,
    musicTracks: [],
    musicTrackIdx: 0,
    musicPlaying: false,
    countdownTimer: null,
    liveGalaTriggered: false,
    midnightCelebrated: false,
    toastTimer: null,
    finaleFireworks: null,
    gala: null,
    starfield: null
  };

  /* ==================== SAFE UTILITIES ==================== */
  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeCityName(name) {
    if (window.WithNanaData?.normalizeCityName) {
      return window.WithNanaData.normalizeCityName(name);
    }
    return String(name || "")
      .trim()
      .replace(/(特别行政区|自治区|市|省)$/u, "");
  }

  function lookupCity(name) {
    const clean = normalizeCityName(name);
    if (!clean) return null;
    if (window.WithNanaData?.lookupCityCoords) {
      const hit = window.WithNanaData.lookupCityCoords(clean);
      if (hit) return hit;
    }
    return FALLBACK_CITIES[clean] || null;
  }

  function normalizeProvinceKey(name) {
    return String(name || "")
      .replace(/省|市|回族自治区|维吾尔自治区|壮族自治区|自治区|特别行政区/g, "")
      .trim();
  }

  function getIsoDate(str) {
    const m = String(str || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[0] : "";
  }

  function getYear(str) {
    const d = getIsoDate(str);
    return d ? d.slice(0, 4) : "";
  }

  function getMonthNum(str) {
    const d = getIsoDate(str);
    return d ? Number(d.slice(5, 7)) : 0;
  }

  function formatArchivalDate(str) {
    const d = getIsoDate(str);
    if (!d) return "2026";
    return d.replace(/-/g, ".");
  }

  function calcDaysTogether(startDateStr) {
    if (!startDateStr) return 0;
    const bjNow = new Date(Date.now() + BJ_OFFSET_MS).toISOString().slice(0, 10);
    const t0 = Date.parse(`${String(startDateStr).slice(0, 10)}T00:00:00Z`);
    const t1 = Date.parse(`${bjNow}T00:00:00Z`);
    if (!Number.isFinite(t0) || !Number.isFinite(t1)) return 0;
    return Math.max(1, Math.floor((t1 - t0) / 86400000) + 1);
  }

  function calcSpanDays(startDate, endDate) {
    const t0 = Date.parse(`${String(startDate || "").slice(0, 10)}T00:00:00Z`);
    const t1 = Date.parse(`${String(endDate || startDate || "").slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(t0) || !Number.isFinite(t1)) return 1;
    return Math.max(1, Math.round((t1 - t0) / 86400000) + 1);
  }

  function photoThumbUrl(p) {
    if (!p || p.isSealed) return "";
    if (p.thumbData) return p.thumbData;
    const v = encodeURIComponent(p.updatedAt || p.createdAt || "1");
    return `${API_BASE}/photos/${encodeURIComponent(p.id)}/thumb?v=${v}`;
  }

  function makeFallbackPrintDataUrl(cityLabel, dateLabel) {
    const safeCity = esc(cityLabel || "上海 ⇄ 太原");
    const safeDate = esc(dateLabel || "2026 — 2027");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#241C18"/>
          <stop offset="100%" stop-color="#120D0B"/>
        </linearGradient>
      </defs>
      <rect width="800" height="1000" fill="url(#g)"/>
      <rect x="44" y="44" width="712" height="912" fill="none" stroke="#D6A969" stroke-opacity="0.42" stroke-width="1.5"/>
      <rect x="60" y="60" width="680" height="880" fill="none" stroke="#D6A969" stroke-opacity="0.18" stroke-width="1"/>
      <circle cx="400" cy="430" r="144" fill="none" stroke="#D6A969" stroke-opacity="0.30" stroke-width="1"/>
      <text x="400" y="416" text-anchor="middle" fill="#D6A969" font-family="Georgia,serif" font-size="24" letter-spacing="8">LOVE ARCHIVE</text>
      <text x="400" y="472" text-anchor="middle" fill="#FCF6EC" font-family="Georgia,serif" font-size="68" font-style="italic">2026</text>
      <text x="400" y="640" text-anchor="middle" fill="#EFE6D8" font-family="serif" font-size="26" letter-spacing="6">${safeCity}</text>
      <text x="400" y="690" text-anchor="middle" fill="#B0A08E" font-family="monospace" font-size="18" letter-spacing="4">${safeDate}</text>
    </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function showToast(msg) {
    const el = $("m26-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 3400);
  }

  function animateCounter(el, target) {
    if (!el) return;
    const end = Math.max(1, Math.round(Number(target) || 1));
    if (REDUCED_MOTION || end <= 3) {
      el.textContent = end.toLocaleString();
      return;
    }
    const start = Math.max(1, Math.floor(end * 0.72));
    const dur = 1150;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = Math.round(start + (end - start) * eased);
      el.textContent = cur.toLocaleString();
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ==================== EDITION TOGGLE & MODERN WEB GUIDANCE FALLBACKS ==================== */
  function applyEdition(ed) {
    const next = ed === "linen" ? "linen" : "candle";
    document.documentElement.dataset.edition = next;
    try {
      localStorage.setItem("m26-edition", next);
    } catch {}
    const meta = $("m26-theme-color");
    if (meta) meta.setAttribute("content", next === "linen" ? "#F7F1E6" : "#100C0A");
    const lbl = $("m26-edition-label");
    if (lbl) lbl.textContent = next === "linen" ? "烛夜金箔" : "暖宣纸版";
  }

  function setupEditionAndChrome() {
    applyEdition(document.documentElement.dataset.edition || "candle");

    $("m26-edition-btn")?.addEventListener("click", () => {
      const cur = document.documentElement.dataset.edition === "linen" ? "linen" : "candle";
      const next = cur === "linen" ? "candle" : "linen";
      applyEdition(next);
      showToast(next === "linen" ? "已切换为暖宣纸印刷版" : "已切换为深夜烛光金箔版");
    });

    const masthead = $("m26-masthead");
    const mastTitle = $("m26-masthead-title");
    const mastPill = $("m26-masthead-gala-btn");
    const progressFill = $("m26-progress-fill");
    const supportsScrollTimeline =
      !REDUCED_MOTION &&
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("animation-timeline", "scroll()");

    let scrollRaf = 0;
    const syncScrollUi = () => {
      scrollRaf = 0;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      if (masthead) masthead.classList.toggle("is-scrolled", y > 28);
      if (state.boot && mastPill && mastTitle) {
        const showPill = y > 360;
        mastPill.hidden = !showPill;
        mastTitle.hidden = showPill;
      }
      if (!supportsScrollTimeline && progressFill) {
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const pct = Math.max(0, Math.min(1, y / max));
        progressFill.style.transform = `scaleX(${pct.toFixed(4)})`;
      }
    };
    window.addEventListener(
      "scroll",
      () => {
        if (!scrollRaf) scrollRaf = requestAnimationFrame(syncScrollUi);
      },
      { passive: true }
    );
    syncScrollUi();

    // Scroll reveal fallback when CSS view() animation-timeline is unavailable
    const supportsViewTimeline =
      !REDUCED_MOTION &&
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("(animation-timeline: view()) and (animation-range: entry)");

    if (!supportsViewTimeline && !REDUCED_MOTION && "IntersectionObserver" in window) {
      const targets = document.querySelectorAll(".m26-reveal");
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-js-visible");
              entry.target.classList.remove("is-js-pending");
              io.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.04 }
      );
      targets.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.92) {
          el.classList.add("is-js-visible");
        } else {
          el.classList.add("is-js-pending");
          io.observe(el);
        }
      });
    }

    // Safari fallback for native <dialog closedby="any"> light-dismiss
    if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
      document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
        dialog.addEventListener("click", (e) => {
          if (e.target !== dialog) return;
          const rect = dialog.getBoundingClientRect();
          const outside =
            e.clientX < rect.left ||
            e.clientX > rect.right ||
            e.clientY < rect.top ||
            e.clientY > rect.bottom;
          if (outside) dialog.close();
        });
      });
    }
  }

  /* ==================== NETWORK HYDRATION ==================== */
  async function fetchJsonSafe(url, opts = {}) {
    try {
      const res = await fetch(url, { credentials: "include", ...opts });
      const data = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, data };
    } catch {
      return { ok: false, status: 0, data: null };
    }
  }

  async function bootAll() {
    const bootPromise = window.__M26_EARLY_BOOT
      ? window.__M26_EARLY_BOOT
      : fetchJsonSafe(`${API_BASE}/bootstrap?silent=1`);

    const bootRes = await bootPromise;
    if (!bootRes || !bootRes.ok || !bootRes.data || !bootRes.data.ok) {
      showPrivateGate();
      return;
    }

    state.boot = bootRes.data;

    const [musicRes, gymRes] = await Promise.all([
      fetchJsonSafe(`${API_BASE}/music`),
      fetchJsonSafe(`${API_BASE}/gym/bootstrap`)
    ]);
    if (musicRes.ok && musicRes.data) state.music = musicRes.data;
    if (gymRes.ok && gymRes.data) state.gym = gymRes.data;

    deriveScopes();
    renderMonograph();
    initSoundtrack();
    revealBook();
  }

  function hideLoader() {
    const loader = $("m26-loader");
    if (!loader) return;
    loader.classList.add("is-done");
    setTimeout(() => {
      loader.hidden = true;
    }, 520);
  }

  function showPrivateGate() {
    const gate = $("m26-gate");
    const book = $("m26-book");
    if (book) book.hidden = true;
    if (gate) gate.hidden = false;
    hideLoader();
  }

  function revealBook() {
    const gate = $("m26-gate");
    const book = $("m26-book");
    const dock = $("m26-atmos-dock");
    if (gate) gate.hidden = true;
    if (book) book.hidden = false;
    if (dock) dock.hidden = false;
    hideLoader();

    setupAmbienceControls();
    mountFairyGarland();

    // Initialize Real-Physics 3D Hanabi Fireworks Engines (inline finale + full-screen midnight gala)
    state.finaleFireworks = createHanabiStage($("m26-fw-canvas"), $("sec-2027"), {
      inlineMode: true,
      enableLanterns: false
    });
    state.gala = createMidnightGalaController();

    if (!REDUCED_MOTION) {
      state.starfield = createOpticalBokehCanvas($("m26-star-canvas"));
    }

    startCountdowns();

    // If opened right after midnight on New Year's Day (00:00 - 01:00 UTC+8), greet with midnight celebration!
    const diffMs = NEW_YEAR_2027_UTC_MS - Date.now();
    if (diffMs <= 0 && diffMs >= -3600 * 1000) {
      setTimeout(() => {
        state.gala?.openCelebrationDirect();
      }, 900);
    }
  }

  /* ==================== DATA SCOPING (2026 PRIMARY + GRACEFUL FALLBACK) ==================== */
  function deriveScopes() {
    const boot = state.boot || {};
    const viewerRole = boot.viewer?.role || "him";
    const rawDays = calcDaysTogether(boot.profile?.startDate);
    state.daysTogether = rawDays > 0 ? rawDays : 365;

    const visiblePhotos = (boot.photos || []).filter((p) => p && !p.isSealed);
    const photos2026 = visiblePhotos.filter((p) => getYear(p.takenDate || p.createdAt) === TARGET_YEAR);
    if (photos2026.length > 0) {
      state.photosScope = photos2026;
      state.photosIsFallback = false;
    } else {
      state.photosScope = visiblePhotos;
      state.photosIsFallback = visiblePhotos.length > 0;
    }

    const doneReunions = (boot.reunions || []).filter((r) => r && r.status !== "planned");
    const reunions2026 = doneReunions.filter((r) => getYear(r.startDate || r.endDate) === TARGET_YEAR);
    if (reunions2026.length > 0) {
      state.reunionsScope = reunions2026;
      state.reunionsIsFallback = false;
    } else {
      state.reunionsScope = doneReunions;
      state.reunionsIsFallback = doneReunions.length > 0;
    }

    const readableLetters = (boot.letters || []).filter(
      (l) => l && !l.isLocked && String(l.body || "").trim() && (l.isOpened || l.author === viewerRole)
    );
    const letters2026 = readableLetters.filter((l) => getYear(l.createdAt || l.openedAt) === TARGET_YEAR);
    state.lettersScope = letters2026.length > 0 ? letters2026 : readableLetters;

    const bothPrompts = (boot.prompts || []).filter((p) => p && p.bothAnswered && p.answerHim && p.answerHer);
    const prompts2026 = bothPrompts.filter((p) => getYear(p.updatedAt || p.createdAt) === TARGET_YEAR);
    state.promptsScope = prompts2026.length > 0 ? prompts2026 : bothPrompts;
  }

  function extractGym2026Stats() {
    const workouts = Array.isArray(state.gym?.workouts) ? state.gym.workouts : [];
    const wk2026 = workouts.filter((w) => getYear(w.workoutDate || w.workout_date || w.createdAt) === TARGET_YEAR);
    const pool = wk2026.length > 0 ? wk2026 : workouts;
    let totalMins = 0;
    let himCount = 0;
    let herCount = 0;
    let totalKcal = 0;
    pool.forEach((w) => {
      totalMins += Number(w.durationMin ?? w.duration_min ?? 0) || 0;
      totalKcal += Number(w.calories ?? 0) || 0;
      const role = w.ownerRole || w.owner_role || "";
      if (role === "her") herCount++;
      else himCount++;
    });

    if (pool.length > 0) {
      return {
        sessions: pool.length,
        totalMins: Math.round(totalMins),
        totalKcal: Math.round(totalKcal),
        himCount,
        herCount,
        isYearScoped: wk2026.length > 0
      };
    }

    const gs = state.boot?.gymSummary;
    const himW = Number(gs?.him?.weekSessions || gs?.him?.totalSessions || 0);
    const herW = Number(gs?.her?.weekSessions || gs?.her?.totalSessions || 0);
    const mins = Number(gs?.him?.weekMins || 0) + Number(gs?.her?.weekMins || 0);
    return { sessions: himW + herW, totalMins: Math.round(mins), totalKcal: 0, himCount: himW, herCount: herW, isYearScoped: true };
  }

  function collectVisitedCities() {
    const profile = state.boot?.profile || {};
    const himCity = normalizeCityName(profile.him?.city || "上海");
    const herCity = normalizeCityName(profile.her?.city || "太原");

    const validCoord = (val, min, max) => {
      if (val === null || val === undefined || val === "") return null;
      const n = Number(val);
      if (!Number.isFinite(n) || n === 0 || n < min || n > max) return null;
      return n;
    };

    const map = new Map();
    const ensureCity = (rawName, lat = null, lon = null, isHome = false) => {
      const name = normalizeCityName(rawName);
      if (!name) return null;
      const vLat = validCoord(lat, -90, 90);
      const vLon = validCoord(lon, -180, 180);
      let entry = map.get(name);
      if (!entry) {
        const atlas = lookupCity(name);
        entry = {
          name,
          province: atlas?.province || "",
          lat: vLat ?? atlas?.lat ?? null,
          lon: vLon ?? atlas?.lon ?? null,
          isHome,
          photoCount: 0,
          reunionCount: 0
        };
        map.set(name, entry);
      } else if (isHome) {
        entry.isHome = true;
      }
      if ((entry.lat === null || entry.lon === null) && vLat !== null && vLon !== null) {
        entry.lat = vLat;
        entry.lon = vLon;
      }
      return entry;
    };

    ensureCity(himCity, profile.him?.lat, profile.him?.lon, true);
    ensureCity(herCity, profile.her?.lat, profile.her?.lon, true);

    state.photosScope.forEach((p) => {
      const c = ensureCity(p.city, p.cityLat, p.cityLon, false);
      if (c) c.photoCount++;
    });

    state.reunionsScope.forEach((r) => {
      const cTo = ensureCity(r.city || r.toCity, r.cityLat, r.cityLon, false);
      if (cTo) cTo.reunionCount++;
      if (r.fromCity) ensureCity(r.fromCity, null, null, false);
    });

    return {
      himCity,
      herCity,
      cities: [...map.values()].sort((a, b) => {
        if (a.isHome !== b.isHome) return a.isHome ? -1 : 1;
        return b.photoCount + b.reunionCount * 3 - (a.photoCount + a.reunionCount * 3);
      })
    };
  }

  /* ==================== RENDER ORCHESTRATOR ==================== */
  function renderMonograph() {
    renderCover();
    renderLovePreface();
    renderChapterMeasure();
    renderChapterAtlas();
    renderChapterPhotos();
    renderChapterWords();
    renderChapterCottage();
    renderChapter2027();
    bindDialogsAndForms();
  }

  /* ==================== PROLOGUE · ROMANTIC COVER & TOGETHER-DAYS MONUMENT ==================== */
  function renderCover() {
    const profile = state.boot?.profile || {};
    const himName = profile.him?.name || "振国";
    const herName = profile.her?.name || "娜娜";
    const himCity = normalizeCityName(profile.him?.city || "上海");
    const herCity = normalizeCityName(profile.her?.city || "太原");
    const isPastMidnight = Date.now() >= NEW_YEAR_2027_UTC_MS;

    const routeEl = $("m26-cover-route");
    if (routeEl) routeEl.textContent = `${himCity} ⇄ ${herCity} · ${Number(profile.distanceKm || 1089).toLocaleString()} KM`;

    const namesEl = $("m26-cover-names");
    if (namesEl) namesEl.textContent = `给我的${herName} · 2026 回忆录`;

    // Hero Monumental Together-Days Plaque
    const days = state.daysTogether;
    animateCounter($("m26-days-num"), days);
    const prefixEl = $("m26-days-prefix");
    if (prefixEl) prefixEl.textContent = `和${herName}在一起的第`;
    const sinceEl = $("m26-days-since");
    if (sinceEl) {
      sinceEl.textContent = profile.startDate
        ? `从 ${formatArchivalDate(profile.startDate)} 开始`
        : "从在一起的那天开始";
    }
    const poeticEl = $("m26-days-poetic");
    if (poeticEl) {
      poeticEl.textContent = isPastMidnight
        ? `2027 来啦，我们继续好好的`
        : `过了今晚零点，就是第 ${(days + 1).toLocaleString()} 天啦`;
    }

    const leadEl = $("m26-cover-lead");
    if (leadEl) {
      const photoCount = state.photosScope.length;
      if (photoCount > 0) {
        leadEl.textContent = `这一年在${himCity}和${herCity}之间来来回回，小屋里存下了 ${photoCount} 张照片和好多小事。马上 2027 了，今晚零点一起看场烟花吧。`;
      } else {
        leadEl.textContent = `这一年在${himCity}和${herCity}之间来来回回，小屋里记下了我们的好多小事。马上 2027 了，今晚零点一起看场烟花吧。`;
      }
    }

    // Select hero cover print
    const coverPhoto = state.photosScope.find((p) => p.isStarred) || state.photosScope[0] || null;
    const imgEl = $("m26-cover-img");
    const capDate = $("m26-cover-cap-date");
    const capText = $("m26-cover-cap-text");
    const frameEl = $("m26-cover-frame");

    if (coverPhoto && imgEl) {
      const thumbSrc = photoThumbUrl(coverPhoto);
      imgEl.src = thumbSrc || makeFallbackPrintDataUrl(`${himCity} ⇄ ${herCity}`, "2026 — 2027");
      imgEl.alt = coverPhoto.title || coverPhoto.caption || "2026 年度封面定格";
      imgEl.onerror = () => {
        imgEl.onerror = null;
        imgEl.src = makeFallbackPrintDataUrl(`${himCity} ⇄ ${herCity}`, formatArchivalDate(coverPhoto.takenDate));
      };
      if (capDate) capDate.textContent = formatArchivalDate(coverPhoto.takenDate || coverPhoto.createdAt);
      if (capText) {
        const place = normalizeCityName(coverPhoto.city);
        const title = coverPhoto.title || coverPhoto.caption || "年度封面底片";
        capText.textContent = place ? `${place} · ${title}` : title;
      }
      if (frameEl) {
        frameEl.style.cursor = "pointer";
        frameEl.setAttribute("tabindex", "0");
        frameEl.setAttribute("role", "button");
        const openCover = () => openPhotoLightbox([coverPhoto, ...state.photosScope.filter((x) => x.id !== coverPhoto.id)], 0);
        frameEl.onclick = openCover;
        frameEl.onkeydown = (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openCover();
          }
        };
      }
      fetchFullPhoto(coverPhoto.id).then((full) => {
        if (full?.imageData && imgEl.isConnected) imgEl.src = full.imageData;
      });
    } else if (imgEl) {
      imgEl.src = makeFallbackPrintDataUrl(`${himCity} ⇄ ${herCity}`, "DEC 31, 2026");
      if (capDate) capDate.textContent = "DEC 31, 2026";
      if (capText) capText.textContent = "ARCHIVE PLATE · 2026 — 2027";
    }
  }

  /* ==================== DEDICATION INTERLUDE · LOVE PREFACE ==================== */
  function renderLovePreface() {
    const boot = state.boot || {};
    const profile = boot.profile || {};
    const himName = profile.him?.name || "振国";
    const herName = profile.her?.name || "娜娜";
    const himCity = normalizeCityName(profile.him?.city || "上海");
    const herCity = normalizeCityName(profile.her?.city || "太原");
    const days = state.daysTogether;
    const petNames = (boot.pets || []).map((p) => p.name).filter(Boolean).join("和") || "糯米和豆包";

    const titleEl = $("h-preface");
    if (titleEl) titleEl.textContent = `写给我的${herName}`;

    const bodyEl = $("m26-preface-body");
    if (bodyEl) {
      const p1 = `今天是 2026 年的最后一天，也是我们在一起的第 ${days.toLocaleString()} 天。这一年还是${himCity}和${herCity}两头跑，坐过不少次车，也攒了好多张票。其实路上累不累早就记不太清了，记得最清楚的，还是每次出站第一眼看见你的时候。`;
      const p2 = `谢谢你一直陪着我。平时见不到面的时候，就靠着这个小屋凑在一起。翻翻影壁里存下的 ${state.photosScope.length} 张照片，看看相片背面写的小字，一起喂喂${petNames}，互相催着去运动，聊聊天说声晚安，异地的日子好像也没那么难熬了。`;
      const p3 = `马上就要 2027 了。新的一年没什么太大的愿望，就希望你开开心心、平平安安，少生点气，也别太累着自己。我们还要一起去很多地方，拍很多照片。${herName}，新年快乐，2027 我们继续好好在一起。`;

      bodyEl.innerHTML = `
        <p>${esc(p1)}</p>
        <p>${esc(p2)}</p>
        <p>${esc(p3)}</p>
        <p class="m26-preface-sign">—— ${esc(himName)} · 2026 年最后一天</p>`;
    }

    const whisperText = $("m26-whisper-text");
    const nextBtn = $("m26-whisper-next");
    if (whisperText && nextBtn) {
      whisperText.textContent = LOVE_WHISPERS[0];
      nextBtn.addEventListener("click", () => {
        state.whisperIdx = (state.whisperIdx + 1) % LOVE_WHISPERS.length;
        whisperText.style.opacity = "0";
        setTimeout(() => {
          whisperText.textContent = LOVE_WHISPERS[state.whisperIdx];
          whisperText.style.opacity = "1";
        }, 180);
      });
    }
  }

  /* ==================== CHAPTER I · THE MEASURE OF 2026 ==================== */
  function renderChapterMeasure() {
    const boot = state.boot || {};
    const profile = boot.profile || {};
    const himName = profile.him?.name || "振国";
    const herName = profile.her?.name || "娜娜";

    const { cities } = collectVisitedCities();
    const himCity = normalizeCityName(profile.him?.city || "上海");
    const herCity = normalizeCityName(profile.her?.city || "太原");
    const backNoteCount = state.photosScope.filter((p) => (p.backNoteHim || "").trim() || (p.backNoteHer || "").trim()).length;

    const vb = boot.cottageV2?.prefs?.visitBook || {};
    const himVisits = Number(vb.him?.count || 0);
    const herVisits = Number(vb.her?.count || 0);
    const totalVisits = himVisits + herVisits;

    const doneWishes = (boot.wishes || []).filter((w) => w.status === "done").length;
    const todoWishes = (boot.wishes || []).filter((w) => w.status !== "done").length;

    const pets = boot.pets || [];
    const maxPetLv = pets.reduce((m, p) => Math.max(m, Number(p.level) || 1), 1);
    const petNames = pets.map((p) => p.name).filter(Boolean).join(" & ") || "糯米 & 豆包";
    const gymStats = extractGym2026Stats();

    const ledgerItems = [
      {
        num: state.daysTogether.toLocaleString(),
        unit: "天",
        label: "并肩相爱的日子",
        sub: profile.startDate ? `始于 ${formatArchivalDate(profile.startDate)}，岁岁常安` : "这一年的每个日夜，皆有回响"
      },
      {
        num: state.photosScope.length.toLocaleString(),
        unit: "帧",
        label: state.photosIsFallback ? "影壁珍藏底片" : "2026 光影底片",
        sub: backNoteCount > 0 ? `其中 ${backNoteCount} 张背面留有双人手记` : "把日常光线都仔细妥帖保存"
      },
      {
        num: cities.length.toLocaleString(),
        unit: "座",
        label: "点亮的城市足迹",
        sub: `跨越${himCity}与${herCity} ${Number(profile.distanceKm || 1089).toLocaleString()} km 的山海灯火`
      },
      {
        num: totalVisits > 0 ? totalVisits.toLocaleString() : String(boot.home?.warmth || 120),
        unit: totalVisits > 0 ? "次" : "暖意",
        label: totalVisits > 0 ? "推门归巢印记" : "小屋累计暖意",
        sub: totalVisits > 0 ? `${himName} ${himVisits} 次 · ${herName} ${herVisits} 次推门亮灯` : `绿植已长至「${boot.home?.plantStage?.name || "初绽花影"}」`
      },
      {
        num: (state.lettersScope.length + state.promptsScope.length).toLocaleString(),
        unit: "篇",
        label: "纸短情长记录",
        sub: `${state.lettersScope.length} 封火漆信笺 · ${state.promptsScope.length} 题双人默契问答`
      },
      {
        num: doneWishes.toLocaleString(),
        unit: "件",
        label: "已兑现小心愿",
        sub: todoWishes > 0 ? `另有 ${todoWishes} 件心愿，留给 ${NEXT_YEAR} 逐一完成` : `等待写下 ${NEXT_YEAR} 的第一个约定`
      },
      {
        num: `Lv.${maxPetLv}`,
        unit: "",
        label: "屋檐下的毛孩成长",
        sub: `${petNames} 陪伴在双城客厅的暖灯旁`
      },
      {
        num: gymStats.totalMins > 0 ? gymStats.totalMins.toLocaleString() : String(gymStats.sessions),
        unit: gymStats.totalMins > 0 ? "分钟" : "次",
        label: "运动间并肩流汗",
        sub: gymStats.sessions > 0 ? `共完成 ${gymStats.sessions} 次训练，一起变得更好` : `在 ${NEXT_YEAR} 继续彼此打气`
      }
    ];

    const ledgerEl = $("m26-index-ledger");
    if (ledgerEl) {
      ledgerEl.innerHTML = ledgerItems
        .map(
          (item) => `
          <div class="m26-ledger-cell">
            <div class="m26-ledger-num">${esc(item.num)}${item.unit ? `<small>${esc(item.unit)}</small>` : ""}</div>
            <div>
              <div class="m26-ledger-label">${esc(item.label)}</div>
              <div class="m26-ledger-sub">${esc(item.sub)}</div>
            </div>
          </div>`
        )
        .join("");
    }

    const monthPhotos = Array(12).fill(0);
    const monthActivity = Array(12).fill(0);
    state.photosScope.forEach((p) => {
      const m = getMonthNum(p.takenDate || p.createdAt);
      if (m >= 1 && m <= 12) {
        monthPhotos[m - 1]++;
        monthActivity[m - 1]++;
      }
    });
    state.reunionsScope.forEach((r) => {
      const m = getMonthNum(r.startDate);
      if (m >= 1 && m <= 12) monthActivity[m - 1] += 2;
    });

    const maxAct = Math.max(1, ...monthActivity);
    const barsEl = $("m26-rhythm-bars");
    if (barsEl) {
      barsEl.innerHTML = MONTH_LABELS.map((lbl, idx) => {
        const cnt = monthPhotos[idx];
        const act = monthActivity[idx];
        const pct = act > 0 ? Math.max(14, Math.round((act / maxAct) * 100)) : 4;
        const hasPhoto = cnt > 0;
        return `
          <button
            type="button"
            class="m26-month-col${hasPhoto ? " has-data" : ""}"
            role="listitem"
            data-month="${idx + 1}"
            ${hasPhoto ? "" : "disabled"}
            aria-label="${MONTH_CN[idx]}，${cnt} 张底片"
          >
            <span class="m26-month-count">${cnt > 0 ? cnt : ""}</span>
            <span class="m26-month-bar-wrap">
              <span class="m26-month-bar" style="height:${pct}%"></span>
            </span>
            <span class="m26-month-name">${lbl}</span>
          </button>`;
      }).join("");

      barsEl.querySelectorAll(".m26-month-col.has-data").forEach((btn) => {
        btn.addEventListener("click", () => {
          const m = Number(btn.dataset.month);
          applyContactFilter({ type: "month", value: m, label: `${MONTH_CN[m - 1]}底片` });
          $("sec-contact")?.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth" });
        });
      });
    }
  }

  /* ==================== CHAPTER II · TWIN-CITY ATLAS & REUNIONS ==================== */
  async function renderChapterAtlas() {
    const { himCity, herCity, cities } = collectVisitedCities();

    const kmEl = $("m26-reunion-total-km");
    if (kmEl) {
      kmEl.textContent = state.reunionsScope.length > 0 ? `已收录 ${state.reunionsScope.length} 张票根` : "ARCHIVED TICKETS";
    }

    const cityIndexEl = $("m26-city-index");
    if (cityIndexEl) {
      cityIndexEl.innerHTML = cities
        .map((c) => {
          const count = c.photoCount;
          const badge = count > 0 ? `<em>${count}</em>` : c.isHome ? `<em>灯</em>` : "";
          return `<button type="button" class="m26-city-tag" data-city="${esc(c.name)}">${esc(c.name)}${badge}</button>`;
        })
        .join("");

      cityIndexEl.querySelectorAll(".m26-city-tag").forEach((btn) => {
        btn.addEventListener("click", () => {
          const cityName = btn.dataset.city;
          const hasPhotos = state.photosScope.some((p) => normalizeCityName(p.city) === cityName);
          if (!hasPhotos) {
            showToast(`${cityName} 尚未上传 2026 底片，待下次一起补拍一帧`);
            return;
          }
          applyContactFilter({ type: "city", value: cityName, label: `${cityName}底片` });
          $("sec-contact")?.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth" });
        });
      });
    }

    const reuListEl = $("m26-reunion-list");
    if (reuListEl) {
      if (state.reunionsScope.length === 0) {
        reuListEl.innerHTML = `<div class="m26-empty-note">尚未归档相聚车票。在千里暖居「相聚」页记下你们的每一次奔赴，这里会自动绘出票根志。</div>`;
      } else {
        reuListEl.innerHTML = state.reunionsScope
          .slice(0, 8)
          .map((r) => {
            const from = normalizeCityName(r.fromCity || himCity);
            const to = normalizeCityName(r.toCity || r.city || herCity);
            const days = calcSpanDays(r.startDate, r.endDate);
            const mode = TRANSPORT_LABELS[r.transport] || "奔赴";
            const note = r.noteHer || r.noteHim || (Array.isArray(r.highlights) && r.highlights.length ? r.highlights.slice(0, 3).join(" · ") : "");
            const dateStr = r.endDate && r.endDate !== r.startDate
              ? `${formatArchivalDate(r.startDate)} — ${formatArchivalDate(r.endDate).slice(5)}`
              : formatArchivalDate(r.startDate);
            return `
              <article class="m26-ticket">
                <div class="m26-ticket-top">
                  <div class="m26-ticket-city">${esc(r.title || `${from} → ${to}`)}</div>
                  <span class="m26-ticket-date">${esc(dateStr)}</span>
                </div>
                ${note ? `<p class="m26-ticket-note">${esc(note)}</p>` : ""}
                <div class="m26-ticket-meta">
                  <span>EP.${String(r.episodeNum || 1).padStart(2, "0")}</span>
                  <span>${esc(from)} → ${esc(to)}</span>
                  <span>${esc(mode)}${r.ticketNo ? ` ${esc(r.ticketNo)}` : ""}</span>
                  <span>${days} 天${r.distanceKm ? ` · ${Number(r.distanceKm).toLocaleString()} km` : ""}</span>
                </div>
              </article>`;
          })
          .join("");
      }
    }

    let geo = null;
    try {
      const res = await fetch("../vendor/china-provinces.json");
      if (res.ok) geo = await res.json();
    } catch {}

    renderChinaAtlasSvg($("m26-china-svg"), geo, cities, himCity, herCity);
  }

  function renderChinaAtlasSvg(svgEl, geo, cities, himCity, herCity) {
    if (!svgEl) return;
    const W = 800;
    const H = 620;
    const lonMin = 73.2;
    const lonMax = 135.4;
    const latMin = 17.6;
    const latMax = 53.8;
    const cosMid = Math.cos((35 * Math.PI) / 180);
    const spanX = (lonMax - lonMin) * cosMid;
    const spanY = latMax - latMin;
    const padX = 34;
    const padY = 26;
    const scale = Math.min((W - padX * 2) / spanX, (H - padY * 2) / spanY);
    const projW = spanX * scale;
    const projH = spanY * scale;
    const offX = (W - projW) / 2;
    const offY = (H - projH) / 2 + 4;

    const project = (lat, lon) => [
      offX + (lon - lonMin) * cosMid * scale,
      offY + (latMax - lat) * scale
    ];

    const litProvinces = new Set(cities.map((c) => normalizeProvinceKey(c.province)).filter(Boolean));
    const parts = [];

    parts.push('<g opacity="0.22" stroke="currentColor" stroke-width="0.5">');
    for (let x = 80; x < W; x += 80) parts.push(`<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke-dasharray="2 6"/>`);
    for (let y = 78; y < H; y += 78) parts.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke-dasharray="2 6"/>`);
    parts.push("</g>");

    if (geo && Array.isArray(geo.features)) {
      const ringToPath = (ring) => {
        if (!Array.isArray(ring) || ring.length < 2) return "";
        let d = "";
        for (let i = 0; i < ring.length; i++) {
          const [x, y] = project(ring[i][1], ring[i][0]);
          d += (i === 0 ? "M" : "L") + x.toFixed(1) + "," + y.toFixed(1);
        }
        return d + "Z";
      };

      const basePaths = [];
      const litPaths = [];
      geo.features.forEach((feat) => {
        const g = feat?.geometry;
        if (!g) return;
        let d = "";
        if (g.type === "Polygon") d = (g.coordinates || []).map(ringToPath).join("");
        else if (g.type === "MultiPolygon") d = (g.coordinates || []).map((poly) => (poly || []).map(ringToPath).join("")).join("");
        if (!d) return;
        const pk = normalizeProvinceKey(feat?.properties?.name || "");
        if (pk && litProvinces.has(pk)) litPaths.push(`<path class="m26-map-prov is-lit" d="${d}"/>`);
        else basePaths.push(`<path class="m26-map-prov" d="${d}"/>`);
      });
      parts.push(`<g>${basePaths.join("")}${litPaths.join("")}</g>`);
    }

    const cnCities = cities.filter(
      (c) => Number.isFinite(c.lat) && Number.isFinite(c.lon) && c.lon >= 72 && c.lon <= 137 && c.lat >= 16 && c.lat <= 55
    );
    const homeA = cnCities.find((c) => c.name === himCity) || cnCities[0];
    const homeB = cnCities.find((c) => c.name === herCity) || cnCities[1];

    const arcPath = (c1, c2, bend = 0.22) => {
      const [x1, y1] = project(c1.lat, c1.lon);
      const [x2, y2] = project(c2.lat, c2.lon);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const lift = Math.min(92, Math.max(20, dist * bend));
      return `M${x1.toFixed(1)},${y1.toFixed(1)} Q${mx.toFixed(1)},${(my - lift).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
    };

    const arcSvg = [];
    if (homeA && homeB && homeA.name !== homeB.name) {
      arcSvg.push(`<path class="m26-map-arc is-main" d="${arcPath(homeA, homeB, 0.24)}"/>`);
    }
    cnCities.forEach((c) => {
      if (c === homeA || c === homeB) return;
      const anchor = homeA || homeB;
      if (anchor) arcSvg.push(`<path class="m26-map-arc" d="${arcPath(anchor, c, 0.18)}"/>`);
    });
    parts.push(`<g>${arcSvg.join("")}</g>`);

    const placedLabels = [];
    const nodeSvg = [];
    cnCities.slice(0, 18).forEach((c) => {
      const [x, y] = project(c.lat, c.lon);
      const r = c.isHome ? 5.2 : 3.6;
      const ringR = c.isHome ? 11.5 : 7.5;
      nodeSvg.push(`<circle class="m26-map-dot-ring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${ringR}"/>`);
      nodeSvg.push(`<circle class="m26-map-dot${c.isHome ? " is-home" : ""}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}"/>`);

      const offsets = [[10, 4], [-34, 4], [8, -11], [8, 16], [-36, -11]];
      let chosen = offsets[0];
      for (const [dx, dy] of offsets) {
        const lx = x + dx;
        const ly = y + dy;
        const collides = placedLabels.some((p) => Math.abs(p.x - lx) < 34 && Math.abs(p.y - ly) < 15);
        if (!collides && lx > 14 && lx < W - 44 && ly > 18 && ly < H - 10) {
          chosen = [dx, dy];
          break;
        }
      }
      const lx = x + chosen[0];
      const ly = y + chosen[1];
      placedLabels.push({ x: lx, y: ly });
      nodeSvg.push(`<text class="m26-map-label" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}">${esc(c.name)}</text>`);
    });
    parts.push(`<g>${nodeSvg.join("")}</g>`);

    svgEl.innerHTML = parts.join("");
  }

  /* ==================== CHAPTER III · EDITORIAL SPREADS & CONTACT SHEET ==================== */
  function pickCuratedSpreads(photos) {
    if (!photos.length) return [];
    const scored = photos.map((p, idx) => {
      let score = 0;
      if (p.isStarred) score += 5;
      if ((p.backNoteHim || "").trim()) score += 3;
      if ((p.backNoteHer || "").trim()) score += 3;
      if ((p.caption || "").trim()) score += 1.5;
      if ((p.title || "").trim()) score += 1;
      return { p, score, idx };
    });

    const top = scored
      .sort((a, b) => b.score - a.score || a.idx - b.idx)
      .slice(0, Math.min(6, photos.length))
      .map((x) => x.p)
      .sort((a, b) => String(a.takenDate || a.createdAt).localeCompare(String(b.takenDate || b.createdAt)));

    const pairs = [];
    for (let i = 0; i < top.length; i += 2) {
      if (top[i + 1]) pairs.push([top[i], top[i + 1]]);
      else if (pairs.length === 0) pairs.push([top[i], null]);
    }
    return pairs.slice(0, 3);
  }

  function renderChapterPhotos() {
    const spreadsEl = $("m26-spreads");
    const pairs = pickCuratedSpreads(state.photosScope);

    if (spreadsEl) {
      if (pairs.length === 0) {
        spreadsEl.innerHTML = `<div class="m26-empty-note">影壁尚未收录照片。在千里暖居「影壁」冲印你们的第一张底片后，这里将自动排印为跨页胶片画册。</div>`;
      } else {
        spreadsEl.innerHTML = pairs
          .map(([a, b], idx) => {
            const reversed = idx % 2 === 1 ? " is-reversed" : "";
            const renderCard = (photo, roleCls) => {
              if (!photo) return "";
              const thumb = photoThumbUrl(photo);
              const title = photo.title || photo.caption || normalizeCityName(photo.city) || "光影定格";
              const dateMeta = `${formatArchivalDate(photo.takenDate || photo.createdAt)}${photo.city ? ` · ${normalizeCityName(photo.city)}` : ""}`;
              const pullNote = (photo.backNoteHer || photo.backNoteHim || photo.caption || "").trim();
              const showPull = roleCls === "m26-spread-secondary" && pullNote && pullNote !== title;
              return `
                <figure class="m26-spread-card ${roleCls}" data-photo-id="${esc(photo.id)}">
                  <div class="m26-spread-mat">
                    <div class="m26-spread-frame">
                      <img src="${esc(thumb)}" alt="${esc(title)}" loading="lazy" decoding="async">
                    </div>
                    <figcaption class="m26-spread-cap">
                      <strong>${esc(title)}</strong>
                      <span>${esc(dateMeta)}</span>
                    </figcaption>
                    ${showPull ? `<p class="m26-spread-editorial-note">“${esc(pullNote)}”</p>` : ""}
                  </div>
                </figure>`;
            };
            return `<div class="m26-spread${reversed}">${renderCard(a, "m26-spread-primary")}${renderCard(b, "m26-spread-secondary")}</div>`;
          })
          .join("");

        spreadsEl.querySelectorAll(".m26-spread-card").forEach((card) => {
          const pid = card.dataset.photoId;
          card.addEventListener("click", () => {
            const idx = state.photosScope.findIndex((x) => x.id === pid);
            openPhotoLightbox(state.photosScope, idx >= 0 ? idx : 0);
          });
        });
      }
    }

    renderPhotoFilters();
    renderContactGrid();

    const moreBtn = $("m26-contact-more-btn");
    if (moreBtn) {
      moreBtn.onclick = () => {
        state.contactLimit += CONTACT_PAGE_SIZE;
        renderContactGrid();
      };
    }
  }

  function renderPhotoFilters() {
    const row = $("m26-photo-filters");
    if (!row) return;

    const buttons = [{ type: "all", value: "all", label: "全部底片" }];
    SEASONS.forEach((s) => {
      const count = state.photosScope.filter((p) => s.months.includes(getMonthNum(p.takenDate || p.createdAt))).length;
      if (count > 0) buttons.push({ type: "season", value: s.key, label: `${s.label} (${count})` });
    });

    const noteCount = state.photosScope.filter((p) => (p.backNoteHim || "").trim() || (p.backNoteHer || "").trim()).length;
    if (noteCount > 0) buttons.push({ type: "noted", value: "noted", label: `背面有手记 (${noteCount})` });
    if (state.contactFilter.type === "month" || state.contactFilter.type === "city") buttons.push({ ...state.contactFilter });

    row.innerHTML = buttons
      .map((b) => {
        const active = state.contactFilter.type === b.type && String(state.contactFilter.value) === String(b.value);
        return `<button type="button" class="m26-filter-btn${active ? " is-active" : ""}" role="tab" aria-selected="${active}" data-ftype="${esc(b.type)}" data-fval="${esc(b.value)}" data-flabel="${esc(b.label)}">${esc(b.label)}</button>`;
      })
      .join("");

    row.querySelectorAll(".m26-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyContactFilter({
          type: btn.dataset.ftype,
          value: btn.dataset.ftype === "month" ? Number(btn.dataset.fval) : btn.dataset.fval,
          label: btn.dataset.flabel
        });
      });
    });
  }

  function applyContactFilter(filter) {
    state.contactFilter = filter;
    state.contactLimit = CONTACT_PAGE_SIZE;
    renderPhotoFilters();
    renderContactGrid();
  }

  function getFilteredPhotos() {
    const f = state.contactFilter;
    if (f.type === "season") {
      const s = SEASONS.find((x) => x.key === f.value);
      return s ? state.photosScope.filter((p) => s.months.includes(getMonthNum(p.takenDate || p.createdAt))) : state.photosScope;
    }
    if (f.type === "noted") {
      return state.photosScope.filter((p) => (p.backNoteHim || "").trim() || (p.backNoteHer || "").trim());
    }
    if (f.type === "month") {
      return state.photosScope.filter((p) => getMonthNum(p.takenDate || p.createdAt) === Number(f.value));
    }
    if (f.type === "city") {
      return state.photosScope.filter((p) => normalizeCityName(p.city) === String(f.value));
    }
    return state.photosScope;
  }

  function renderContactGrid() {
    const grid = $("m26-contact-grid");
    const countEl = $("m26-contact-count");
    const moreWrap = $("m26-contact-more-wrap");
    if (!grid) return;

    const filtered = getFilteredPhotos();
    if (countEl) countEl.textContent = `${filtered.length} FRAMES`;

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="m26-empty-note" style="grid-column:1/-1;">该筛选下暂无底片，可切回「全部底片」浏览完整影集。</div>`;
      if (moreWrap) moreWrap.hidden = true;
      return;
    }

    const slice = filtered.slice(0, state.contactLimit);
    grid.innerHTML = slice
      .map((p, idx) => {
        const thumb = photoThumbUrl(p);
        const cap = p.title || p.caption || normalizeCityName(p.city) || formatArchivalDate(p.takenDate || p.createdAt);
        const hasBack = Boolean((p.backNoteHim || "").trim() || (p.backNoteHer || "").trim());
        const num = String(idx + 1).padStart(2, "0");
        return `
          <figure class="m26-frame-item" data-idx="${idx}" tabindex="0" role="button" aria-label="${esc(cap)}">
            <div class="m26-frame-imgbox">
              <img src="${esc(thumb)}" alt="${esc(cap)}" loading="lazy" decoding="async">
              ${hasBack ? '<span class="m26-frame-note-dot">背面有字</span>' : ""}
            </div>
            <figcaption class="m26-frame-foot">
              <span class="m26-frame-cap">${esc(cap)}</span>
              <span class="m26-frame-idx">#${num}</span>
            </figcaption>
          </figure>`;
      })
      .join("");

    grid.querySelectorAll(".m26-frame-item").forEach((item) => {
      const openItem = () => openPhotoLightbox(filtered, Number(item.dataset.idx) || 0);
      item.addEventListener("click", openItem);
      item.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openItem();
        }
      });
    });

    if (moreWrap) {
      const remain = filtered.length - slice.length;
      moreWrap.hidden = remain <= 0;
      const moreBtn = $("m26-contact-more-btn");
      if (moreBtn && remain > 0) moreBtn.textContent = `展开其余 ${remain} 张底片`;
    }
  }

  /* ==================== CHAPTER IV · LETTERS & DUAL-VOICE Q&A ==================== */
  function renderChapterWords() {
    const profile = state.boot?.profile || {};
    const himName = profile.him?.name || "振国";
    const herName = profile.her?.name || "娜娜";

    const lettersEl = $("m26-letter-stack");
    const lettersCnt = $("m26-letters-count");
    if (lettersCnt) lettersCnt.textContent = `${state.lettersScope.length} LETTERS`;

    if (lettersEl) {
      if (state.lettersScope.length === 0) {
        lettersEl.innerHTML = `<div class="m26-empty-note">尚未展阅过火漆信笺。写一封信封进千里暖居，未拆封的惊喜会严格保留神秘，已展阅的信件会收编进这里。</div>`;
      } else {
        lettersEl.innerHTML = state.lettersScope
          .slice(0, 6)
          .map((l, idx) => {
            const fromName = l.author === "her" ? herName : himName;
            const kindLbl = LETTER_KIND_LABELS[l.kind] || "火漆信笺";
            const dateStr = formatArchivalDate(l.createdAt || l.openedAt);
            return `
              <button type="button" class="m26-letter-card" data-letter-idx="${idx}">
                <div class="m26-letter-head">
                  <span class="m26-kicker">${esc(kindLbl)} · ${esc(fromName)}致</span>
                  <span class="m26-mono-note">${esc(dateStr)}</span>
                </div>
                <h3 class="m26-letter-title">${esc(l.title || "无题信笺")}</h3>
                <p class="m26-letter-excerpt">${esc(l.body)}</p>
                <div class="m26-letter-foot">
                  <span>${l.triggerLabel ? `契机 · ${esc(l.triggerLabel)}` : "已妥帖归档"}</span>
                  <span>展信阅读 →</span>
                </div>
              </button>`;
          })
          .join("");

        lettersEl.querySelectorAll(".m26-letter-card").forEach((btn) => {
          btn.addEventListener("click", () => {
            const letter = state.lettersScope[Number(btn.dataset.letterIdx)];
            if (letter) openLetterDialog(letter);
          });
        });
      }
    }

    const qaEl = $("m26-qa-stack");
    const qaCnt = $("m26-qa-count");
    if (qaCnt) qaCnt.textContent = `${state.promptsScope.length} DIALOGUES`;

    if (qaEl) {
      if (state.promptsScope.length === 0) {
        qaEl.innerHTML = `<div class="m26-empty-note">你们在小屋里共同揭晓的双人默契问答，将会左右对照地印在这里。</div>`;
      } else {
        qaEl.innerHTML = state.promptsScope
          .slice(0, 5)
          .map(
            (q) => `
            <article class="m26-qa-card">
              <h3 class="m26-qa-q">${esc(q.question)}</h3>
              <div class="m26-qa-pair">
                <div class="m26-qa-voice">
                  <span>${esc(himName)}</span>
                  <p>${esc(q.answerHim)}</p>
                </div>
                <div class="m26-qa-voice is-her">
                  <span>${esc(herName)}</span>
                  <p>${esc(q.answerHer)}</p>
                </div>
              </div>
            </article>`
          )
          .join("");
      }
    }
  }

  /* ==================== CHAPTER V · DOMESTIC WARMTH ==================== */
  function renderChapterCottage() {
    const mount = $("m26-cottage-editorial");
    if (!mount) return;

    const boot = state.boot || {};
    const profile = boot.profile || {};
    const himName = profile.him?.name || "振国";
    const herName = profile.her?.name || "娜娜";
    const pets = boot.pets || [];
    const home = boot.home || {};
    const v2Prefs = boot.cottageV2?.prefs || {};
    const gymStats = extractGym2026Stats();

    const petRows = pets.length
      ? pets
          .map((p) => {
            const breed = BREED_LABELS[p.breed] || (p.species === "dog" ? "小狗" : "小猫");
            return `<li><span>${esc(p.name)}（${esc(breed)} · ${esc(p.stage || "守屋搭档")}）</span><em>Lv.${Number(p.level || 1)} · 亲密 ${Number(p.affection || 80)}%</em></li>`;
          })
          .join("")
      : `<li><span>糯米 & 豆包</span><em>正在暖灯下打盹</em></li>`;
    const recentLog = (boot.petLogs || [])[0]?.message || "两只小毛孩这一年一直守着客厅壁炉，等你们推门回家。";

    const vb = v2Prefs.visitBook || {};
    const himV = Number(vb.him?.count || 0);
    const herV = Number(vb.her?.count || 0);
    const trackCount = Array.isArray(state.music?.tracks) ? state.music.tracks.length : 0;
    const vinylLabel = v2Prefs.music?.trackTitle || home.vinyl?.trackTitle || "客厅黑胶旋律";
    const rugFund = Number(v2Prefs.rugFund || 0);
    const ritualRows = [
      `<li><span>客厅暖意累计</span><em>${Number(home.totalWarmthEarned || home.warmth || 120).toLocaleString()}</em></li>`,
      `<li><span>窗台绿植阶段</span><em>${esc(home.plantStage?.name || "初绽花影")}</em></li>`,
      `<li><span>推门来访手札</span><em>${esc(himName)} ${himV} · ${esc(herName)} ${herV}</em></li>`,
      `<li><span>客厅黑胶常驻</span><em>${esc(trackCount > 0 ? `${trackCount} 首云曲库` : vinylLabel.slice(0, 14))}</em></li>`
    ];
    if (rugFund > 0) ritualRows.push(`<li><span>地毯小金库归公</span><em>¥${rugFund.toFixed(0)}</em></li>`);

    const gymRows = [
      `<li><span>${gymStats.isYearScoped ? "2026 累计训练" : "累计训练打卡"}</span><em>${gymStats.sessions} 次</em></li>`,
      `<li><span>总计挥汗时长</span><em>${gymStats.totalMins.toLocaleString()} min</em></li>`,
      `<li><span>${esc(himName)} / ${esc(herName)} 打卡</span><em>${gymStats.himCount} · ${gymStats.herCount}</em></li>`
    ];
    if (gymStats.totalKcal > 0) gymRows.push(`<li><span>共同燃烧热量</span><em>${gymStats.totalKcal.toLocaleString()} kcal</em></li>`);

    mount.innerHTML = `
      <article class="m26-warmth-panel">
        <span class="m26-kicker">01 · COMPANIONS</span>
        <h3>毛孩守候</h3>
        <p>${esc(recentLog)}</p>
        <ul class="m26-warmth-list">${petRows}</ul>
      </article>
      <article class="m26-warmth-panel">
        <span class="m26-kicker">02 · DAILY RITUALS</span>
        <h3>灯火与黑胶</h3>
        <p>异地并不只有想念，还有同一首放给彼此听的歌、添满的猫粮盆，以及藏在沙发与相框后的小小惊喜。</p>
        <ul class="m26-warmth-list">${ritualRows.join("")}</ul>
      </article>
      <article class="m26-warmth-panel">
        <span class="m26-kicker">03 · KINETIC ROOM</span>
        <h3>栖光运动间</h3>
        <p>相隔千里也要照顾好彼此的身体，每一次在运动间敲下的打卡，都是为了更长久地奔赴对方。</p>
        <ul class="m26-warmth-list">${gymRows.join("")}</ul>
      </article>`;
  }

  /* ==================== CHAPTER VI · CROSSING INTO 2027 ==================== */
  function renderChapter2027() {
    const boot = state.boot || {};
    const profile = boot.profile || {};
    const viewer = boot.viewer || {};
    const himName = profile.him?.name || "振国";
    const herName = profile.her?.name || "娜娜";
    const myName = viewer.role === "her" ? herName : himName;
    const partnerName = viewer.role === "her" ? himName : herName;

    const badgeEl = $("m26-ft-love-badge");
    if (badgeEl) {
      const isPast = Date.now() >= NEW_YEAR_2027_UTC_MS;
      badgeEl.textContent = isPast
        ? `与${herName}相爱第 ${state.daysTogether.toLocaleString()} 天 · 2027 岁岁长安`
        : `与${herName}相爱第 ${state.daysTogether.toLocaleString()} 天 · 今晚 23:59:50 自动开启十秒倒计时`;
    }

    const authorEl = $("m26-vow-author");
    if (authorEl) authorEl.textContent = `落款 · ${myName}`;

    const inputEl = $("m26-vow-input");
    if (inputEl) {
      inputEl.placeholder = `写下想和${partnerName}在 ${NEXT_YEAR} 年一起完成的第一件事，或一句跨年悄悄话…`;
    }

    const colMeta = $("m26-colophon-meta");
    if (colMeta) {
      colMeta.textContent = `EDITION 2026 → 2027 · ${himName} & ${herName} · PRIVATE LOVE ARCHIVE`;
    }

    render2027Wishes();
  }

  function render2027Wishes() {
    const container = $("m26-wishes-2027");
    if (!container) return;
    const boot = state.boot || {};
    const profile = boot.profile || {};
    const himName = profile.him?.name || "振国";
    const herName = profile.her?.name || "娜娜";

    const wishes = (boot.wishes || []).slice();
    wishes.sort((a, b) => {
      const aVow = String(a.note || "").includes("2027") || String(a.title || "").includes("2027") ? 1 : 0;
      const bVow = String(b.note || "").includes("2027") || String(b.title || "").includes("2027") ? 1 : 0;
      if (aVow !== bVow) return bVow - aVow;
      if (a.status !== b.status) return a.status === "todo" ? -1 : 1;
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });

    const display = wishes.slice(0, 6);
    if (!display.length) {
      container.innerHTML = "";
      return;
    }

    container.innerHTML = display
      .map((w) => {
        const byName = w.createdBy === "her" ? herName : himName;
        const isVow = String(w.note || "").includes("2027");
        const statusTag = w.status === "done" ? "✓ 已兑现" : isVow ? "✦ 2027 封缄共愿" : "待共同完成";
        return `
          <article class="m26-wish-slip">
            <p>${esc(w.title)}</p>
            <footer>
              <span>${esc(byName)} · ${esc(formatArchivalDate(w.createdAt))}</span>
              <span>${esc(statusTag)}</span>
            </footer>
          </article>`;
      })
      .join("");
  }

  /* ==================== LIVE BEIJING-TIME COUNTDOWN & AUTO 23:59:50 GALA TRIGGER ==================== */
  function startCountdowns() {
    const tick = () => {
      const now = Date.now();
      const diffMs = NEW_YEAR_2027_UTC_MS - now;
      const coverLbl = $("m26-cd-label");
      const coverTip = $("m26-cd-tip");
      const coverClk = $("m26-cd-clock");
      const mpText = $("m26-mp-countdown");
      const finKicker = $("m26-ft-kicker");
      const hEl = $("m26-cd-h");
      const mEl = $("m26-cd-m");
      const sEl = $("m26-cd-s");

      // Refresh daysTogether right across midnight Beijing Time!
      if (document.hidden) return;
      const freshDays = calcDaysTogether(state.boot?.profile?.startDate);
      if (freshDays > 0 && freshDays !== state.daysTogether) {
        state.daysTogether = freshDays;
        const daysEl = $("m26-days-num");
        if (daysEl) daysEl.textContent = freshDays.toLocaleString();
      }

      // Automatic Live 10-Second Midnight Countdown Trigger (23:59:50 → 00:00:00 UTC+8)
      if (diffMs > 0 && diffMs <= 10500 && !state.liveGalaTriggered) {
        state.liveGalaTriggered = true;
        state.gala?.openLiveCountdown();
      }

      if (diffMs <= 0) {
        if (!state.midnightDomUpdated) {
          state.midnightDomUpdated = true;
          if (coverLbl) coverLbl.textContent = "2027 新岁已至 · HAPPY NEW YEAR";
          if (coverTip) coverTip.textContent = "零点烟花为你而绽，点击下方随时重温盛典";
          if (coverClk) coverClk.textContent = "2027 · 01 · 01";
          if (mpText) mpText.textContent = "2027 新年快乐";
          if (finKicker) finKicker.textContent = "HAPPY NEW YEAR 2027 · 新岁共启";
          if (hEl) hEl.textContent = "20";
          if (mEl) mEl.textContent = "27";
          if (sEl) sEl.textContent = "✦";
        }
        if (!state.midnightCelebrated) {
          state.midnightCelebrated = true;
          state.finaleFireworks?.launchSymphony();
        }
        if (state.countdownTimer && !state.countdownDowngraded) {
          clearInterval(state.countdownTimer);
          state.countdownDowngraded = true;
          state.countdownTimer = setInterval(tick, 60000);
        }
        return;
      }

      const totalSec = Math.ceil(diffMs / 1000);
      const hrs = Math.floor(totalSec / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      const secs = totalSec % 60;
      const pad = (n) => String(n).padStart(2, "0");
      const clockStr = `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
      if (clockStr === state.lastCountdownClock) return;
      state.lastCountdownClock = clockStr;

      if (coverClk) coverClk.textContent = clockStr;
      if (mpText) mpText.textContent = `距 2027 · ${clockStr}`;
      if (hEl) hEl.textContent = pad(hrs);
      if (mEl) mEl.textContent = pad(mins);
      if (sEl) sEl.textContent = pad(secs);
    };

    state.countdownDowngraded = false;
    state.midnightDomUpdated = false;
    state.lastCountdownClock = "";
    tick();
    clearInterval(state.countdownTimer);
    if (!state.countdownDowngraded) {
      state.countdownTimer = setInterval(tick, 250);
    }
  }

  /* ==================== PHOTO LIGHTBOX, LETTER DIALOG & GALA TRIGGERS ==================== */
  const MAX_FULL_IMAGE_CACHE = 10;

  async function fetchFullPhoto(id) {
    if (!id) return null;
    if (state.fullImageCache.has(id)) {
      const hit = state.fullImageCache.get(id);
      state.fullImageCache.delete(id);
      state.fullImageCache.set(id, hit);
      return hit;
    }
    const res = await fetchJsonSafe(`${API_BASE}/photos/${encodeURIComponent(id)}`);
    if (res.ok && res.data?.photo) {
      if (state.fullImageCache.size >= MAX_FULL_IMAGE_CACHE) {
        const oldestKey = state.fullImageCache.keys().next().value;
        if (oldestKey !== undefined) state.fullImageCache.delete(oldestKey);
      }
      state.fullImageCache.set(id, res.data.photo);
      return res.data.photo;
    }
    return null;
  }

  function openPhotoLightbox(list, index) {
    const dialog = $("m26-lightbox");
    if (!dialog || !Array.isArray(list) || !list.length) return;
    state.lightboxList = list;
    state.lightboxIdx = Math.max(0, Math.min(list.length - 1, index));
    state.lightboxFlipped = false;
    paintLightboxFrame();
    if (!dialog.open) dialog.showModal();
  }

  function paintLightboxFrame() {
    const photo = state.lightboxList[state.lightboxIdx];
    if (!photo) return;
    const profile = state.boot?.profile || {};
    const himName = profile.him?.name || "振国";
    const herName = profile.her?.name || "娜娜";

    const kicker = $("m26-lb-kicker");
    const title = $("m26-lb-title");
    const img = $("m26-lb-img");
    const cap = $("m26-lb-caption");
    const counter = $("m26-lb-counter");
    const flipBtn = $("m26-lb-flip-btn");
    const backFace = $("m26-lb-back");
    const backNotes = $("m26-lb-back-notes");
    const frontFace = img?.closest(".m26-lb-face");

    const place = normalizeCityName(photo.city);
    const dateStr = formatArchivalDate(photo.takenDate || photo.createdAt);
    if (kicker) kicker.textContent = `${dateStr}${place ? ` · ${place}` : ""}`;
    if (title) title.textContent = photo.title || place || "光影定格";
    if (cap) cap.textContent = photo.caption || (place ? `摄于${place}` : "2026 岁末底片");
    if (counter) counter.textContent = `${state.lightboxIdx + 1} / ${state.lightboxList.length}`;

    const hasHim = Boolean((photo.backNoteHim || "").trim());
    const hasHer = Boolean((photo.backNoteHer || "").trim());
    const hasBack = hasHim || hasHer;

    if (flipBtn) {
      flipBtn.hidden = !hasBack;
      flipBtn.textContent = state.lightboxFlipped ? "翻回相片正面" : "翻转看背面批注";
    }
    if (frontFace) frontFace.hidden = state.lightboxFlipped;
    if (backFace) backFace.hidden = !state.lightboxFlipped;

    if (backNotes && hasBack) {
      const blocks = [];
      if (hasHim) blocks.push(`<div class="m26-back-note-entry"><strong>${esc(himName)}的手记</strong><p>${esc(photo.backNoteHim)}</p></div>`);
      if (hasHer) blocks.push(`<div class="m26-back-note-entry"><strong>${esc(herName)}的手记</strong><p>${esc(photo.backNoteHer)}</p></div>`);
      backNotes.innerHTML = blocks.join("");
    }

    if (img) {
      const currentId = photo.id;
      const cached = state.fullImageCache.get(currentId);
      img.src = cached?.imageData || photoThumbUrl(photo);
      img.alt = photo.title || photo.caption || "回忆照片";
      if (!cached) {
        fetchFullPhoto(currentId).then((full) => {
          const active = state.lightboxList[state.lightboxIdx];
          if (full?.imageData && active && active.id === currentId) img.src = full.imageData;
        });
      }
    }
  }

  function openLetterDialog(letter) {
    const dialog = $("m26-letter-dialog");
    if (!dialog || !letter) return;
    const profile = state.boot?.profile || {};
    const himName = profile.him?.name || "振国";
    const herName = profile.her?.name || "娜娜";
    const fromName = letter.author === "her" ? herName : himName;
    const toName = letter.author === "her" ? himName : herName;

    const meta = $("m26-ld-meta");
    const title = $("m26-ld-title");
    const body = $("m26-ld-body");
    if (meta) meta.textContent = `${LETTER_KIND_LABELS[letter.kind] || "火漆信笺"} · ${fromName} → ${toName} · ${formatArchivalDate(letter.createdAt)}`;
    if (title) title.textContent = letter.title || "致最爱的人";
    if (body) body.textContent = letter.body || "";
    if (!dialog.open) dialog.showModal();
  }

  function bindDialogsAndForms() {
    const lb = $("m26-lightbox");
    lb?.addEventListener("close", () => {
      const lbImg = $("m26-lb-img");
      if (lbImg) lbImg.removeAttribute("src");
    });
    $("m26-lb-close")?.addEventListener("click", () => lb?.close());
    $("m26-lb-prev")?.addEventListener("click", () => {
      if (!state.lightboxList.length) return;
      state.lightboxIdx = (state.lightboxIdx - 1 + state.lightboxList.length) % state.lightboxList.length;
      state.lightboxFlipped = false;
      paintLightboxFrame();
    });
    $("m26-lb-next")?.addEventListener("click", () => {
      if (!state.lightboxList.length) return;
      state.lightboxIdx = (state.lightboxIdx + 1) % state.lightboxList.length;
      state.lightboxFlipped = false;
      paintLightboxFrame();
    });
    $("m26-lb-flip-btn")?.addEventListener("click", () => {
      state.lightboxFlipped = !state.lightboxFlipped;
      paintLightboxFrame();
    });

    const lbStage = lb?.querySelector(".m26-lb-stage");
    if (lbStage) {
      let swipeStartX = 0;
      let swipeStartY = 0;
      let swipeTracking = false;
      lbStage.addEventListener("touchstart", (ev) => {
        if (!ev.touches || ev.touches.length !== 1) {
          swipeTracking = false;
          return;
        }
        swipeStartX = ev.touches[0].clientX;
        swipeStartY = ev.touches[0].clientY;
        swipeTracking = true;
      }, { passive: true });
      lbStage.addEventListener("touchend", (ev) => {
        if (!swipeTracking || !ev.changedTouches || !ev.changedTouches.length) return;
        swipeTracking = false;
        const dx = ev.changedTouches[0].clientX - swipeStartX;
        const dy = ev.changedTouches[0].clientY - swipeStartY;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
          if (dx > 0) $("m26-lb-prev")?.click();
          else $("m26-lb-next")?.click();
        }
      }, { passive: true });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && state.gala?.isOpen()) {
        state.gala.close();
        return;
      }
      if (!lb || !lb.open) return;
      if (e.key === "ArrowLeft") $("m26-lb-prev")?.click();
      else if (e.key === "ArrowRight") $("m26-lb-next")?.click();
    });

    $("m26-ld-close")?.addEventListener("click", () => $("m26-letter-dialog")?.close());

    // Open Full-Screen Midnight Fireworks Gala triggers
    $("m26-cover-gala-btn")?.addEventListener("click", () => state.gala?.openPreview(5));
    $("m26-masthead-gala-btn")?.addEventListener("click", () => state.gala?.openPreview(5));
    $("m26-open-gala-btn")?.addEventListener("click", () => state.gala?.openPreview(5));

    // Inline Heart Firework Burst in Chapter VI
    $("m26-launch-fw-btn")?.addEventListener("click", () => {
      state.finaleFireworks?.launchHeartAndWillow();
      if (REDUCED_MOTION) showToast("✦ 新岁将至，2027 岁岁长安");
    });

    // 2027 Wax-Seal Vow Submission -> Persists directly to Cottage D1 /wishes
    const vowForm = $("m26-vow-form");
    if (vowForm) {
      vowForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = $("m26-vow-input");
        const submitBtn = $("m26-vow-submit");
        const text = String(input?.value || "").trim();
        if (!text) {
          showToast("先写下一句 2027 心愿，再盖上火漆吧");
          input?.focus();
          return;
        }
        if (submitBtn) submitBtn.disabled = true;
        const res = await fetchJsonSafe(`${API_BASE}/wishes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: text,
            category: "reunion",
            note: "封缄于 2026→2027 岁末光影典藏册"
          })
        });
        if (submitBtn) submitBtn.disabled = false;

        if (!res.ok || !res.data?.wish) {
          showToast(res.data?.error || "封缄保存未成功，请稍后重试");
          return;
        }

        if (!Array.isArray(state.boot.wishes)) state.boot.wishes = [];
        state.boot.wishes.unshift(res.data.wish);
        if (input) input.value = "";
        render2027Wishes();
        state.finaleFireworks?.launchSymphony();
        showToast("✦ 已盖上火漆，封入 2027 并同步至小屋愿望口袋");
      });
    }
  }

  /* ==================== AMBIENCE LIGHTING & LIVING FAIRY-LIGHT GARLAND ==================== */
  const AMBIENCE_META = {
    festive: { label: "璀璨暖灯", toast: "🕯️ 已点亮璀璨暖灯与实景串灯" },
    candle: { label: "微醺烛光", toast: "🕯️ 已切换微醺烛光氛围" },
    quiet: { label: "静夜星河", toast: "✦ 已切换极简静夜星河" }
  };
  const AMBIENCE_ORDER = ["festive", "candle", "quiet"];

  function applyAmbience(mode) {
    const next = AMBIENCE_META[mode] ? mode : "festive";
    document.documentElement.dataset.ambience = next;
    try {
      localStorage.setItem("m26-ambience", next);
    } catch {}
    const lbl = AMBIENCE_META[next].label;
    if ($("m26-lamp-label")) $("m26-lamp-label").textContent = lbl;
    if ($("m26-dock-lamp-label")) $("m26-dock-lamp-label").textContent = lbl;
  }

  function setupAmbienceControls() {
    applyAmbience(document.documentElement.dataset.ambience || "festive");
    const cycle = () => {
      const cur = document.documentElement.dataset.ambience || "festive";
      const idx = (AMBIENCE_ORDER.indexOf(cur) + 1) % AMBIENCE_ORDER.length;
      const next = AMBIENCE_ORDER[idx];
      applyAmbience(next);
      showToast(AMBIENCE_META[next].toast);
    };
    $("m26-lamp-btn")?.addEventListener("click", cycle);
    $("m26-dock-lamp-btn")?.addEventListener("click", cycle);
  }

  function mountFairyGarland() {
    const host = $("m26-fairy-garland");
    if (!host) return;
    // Two intersecting catenary warm-tungsten wire arcs with 15 asynchronously breathing bulbs
    const bulbs = [
      { x: 4, y: 16 }, { x: 11, y: 38 }, { x: 19, y: 54 }, { x: 27, y: 61 },
      { x: 35, y: 55 }, { x: 43, y: 40 }, { x: 50, y: 24 }, { x: 57, y: 42 },
      { x: 65, y: 58 }, { x: 73, y: 63 }, { x: 81, y: 55 }, { x: 89, y: 39 },
      { x: 96, y: 16 }, { x: 31, y: 28 }, { x: 69, y: 28 }
    ];
    const bulbHtml = bulbs
      .map((b, i) => {
        const dur = (3.6 + ((i * 1.17) % 2.8)).toFixed(2);
        const del = (-((i * 0.83) % 4.2)).toFixed(2);
        return `<span class="m26-bulb" style="left:${b.x}%;top:${b.y}%;--b-dur:${dur}s;--b-del:${del}s"></span>`;
      })
      .join("");
    host.innerHTML = `
      <svg class="m26-fairy-wire" viewBox="0 0 1000 120" preserveAspectRatio="none">
        <path d="M 0,4 Q 250,118 500,26 Q 750,118 1000,4"/>
        <path d="M 140,0 Q 500,72 860,0" opacity="0.55"/>
      </svg>${bulbHtml}`;
  }

  /* ==================== DUAL-ENGINE ROMANTIC SOUNDTRACK (FELT PIANO + CLOUD VINYL) ==================== */
  function createFeltPianoComposer() {
    let ctx = null;
    let masterGain = null;
    let convolver = null;
    let timer = null;
    let playing = false;
    let stepIdx = 0;

    // Warm Concert-Hall Stereo Impulse Response (2.6s silky decay)
    const buildHallImpulse = (ac) => {
      const len = Math.floor(ac.sampleRate * 2.5);
      const buf = ac.createBuffer(2, len, ac.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          const env = Math.pow(1 - i / len, 2.7);
          data[i] = (Math.random() * 2 - 1) * env * 0.36;
        }
      }
      return buf;
    };

    const ensureGraph = () => {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) {
        try {
          ctx = new AC();
          masterGain = ctx.createGain();
          masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);

          convolver = ctx.createConvolver();
          convolver.buffer = buildHallImpulse(ctx);

          const wetGain = ctx.createGain();
          wetGain.gain.value = 0.48;
          const dryGain = ctx.createGain();
          dryGain.gain.value = 0.62;

          masterGain.connect(dryGain);
          masterGain.connect(convolver);
          convolver.connect(wetGain);
          dryGain.connect(ctx.destination);
          wetGain.connect(ctx.destination);
        } catch {
          return null;
        }
      }
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    };

    const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

    const strikeFeltNote = (midi, delaySec, durSec, vel = 0.14) => {
      if (!ctx || !masterGain || !midi) return;
      const t = ctx.currentTime + delaySec;
      const freq = midiToHz(midi);

      // Soft warm felt-piano harmonic voice (fundamental + tender 2nd harmonic)
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = "triangle";
      osc2.type = "sine";
      osc1.frequency.setValueAtTime(freq, t);
      osc2.frequency.setValueAtTime(freq * 2, t);

      const g2 = ctx.createGain();
      g2.gain.value = 0.18;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(Math.min(2200, freq * 3.8), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.15), t + durSec);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(vel, t + 0.032);
      env.gain.exponentialRampToValueAtTime(vel * 0.42, t + durSec * 0.45);
      env.gain.exponentialRampToValueAtTime(0.0001, t + durSec);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(env);
      env.connect(masterGain);

      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + durSec + 0.05);
      osc2.stop(t + durSec + 0.05);
    };

    const swellStringPad = (midis, durSec, vel = 0.032) => {
      if (!ctx || !masterGain) return;
      const t = ctx.currentTime;
      midis.forEach((m) => {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(midiToHz(m), t);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(vel, t + durSec * 0.35);
        env.gain.exponentialRampToValueAtTime(0.0001, t + durSec + 0.6);
        osc.connect(env);
        env.connect(masterGain);
        osc.start(t);
        osc.stop(t + durSec + 0.65);
      });
    };

    // Tender 8-Bar Romantic Nocturne in D Major (inspired by Sakamoto & warm winter cinema)
    // Dmaj9 -> Bm9 -> Gmaj9 -> A13sus4 -> F#m7 -> Bm9 -> Em9 -> A9sus4
    const SCORE = [
      { pad: [50, 57, 66], arp: [50, 57, 61, 64, 66, 61], mel: [[0.2, 78, 2.2], [1.9, 76, 1.4], [2.9, 74, 1.6]] },
      { pad: [47, 54, 62], arp: [47, 54, 57, 61, 62, 57], mel: [[0.15, 74, 2.0], [1.8, 73, 1.5], [2.85, 71, 1.8]] },
      { pad: [43, 50, 59], arp: [43, 50, 54, 57, 59, 54], mel: [[0.2, 71, 1.9], [1.6, 69, 1.5], [2.7, 66, 1.2], [3.3, 69, 1.4]] },
      { pad: [45, 52, 61], arp: [45, 52, 55, 59, 61, 55], mel: [[0.18, 73, 2.4], [2.2, 71, 1.4], [3.0, 69, 1.6]] },
      { pad: [42, 49, 57], arp: [42, 49, 54, 57, 61, 57], mel: [[0.2, 81, 2.2], [1.9, 78, 1.4], [2.9, 76, 1.6]] },
      { pad: [47, 54, 62], arp: [47, 54, 59, 62, 66, 62], mel: [[0.15, 74, 2.1], [1.85, 76, 1.4], [2.85, 78, 1.8]] },
      { pad: [40, 47, 55], arp: [40, 47, 52, 55, 59, 55], mel: [[0.2, 76, 2.2], [2.0, 74, 1.5], [3.0, 71, 1.6]] },
      { pad: [45, 52, 61], arp: [45, 52, 57, 61, 64, 57], mel: [[0.15, 73, 2.6], [2.4, 74, 2.0]] }
    ];

    const BAR_MS = 4000;

    const scheduleBar = () => {
      if (!playing || !ctx || document.hidden || ctx.state !== "running") return;
      const bar = SCORE[stepIdx % SCORE.length];
      stepIdx++;
      swellStringPad(bar.pad, 4.1, 0.026);
      bar.arp.forEach((n, i) => {
        const rubato = (Math.random() - 0.5) * 0.03;
        strikeFeltNote(n, i * 0.62 + Math.max(0, rubato), 2.5, i === 0 ? 0.11 : 0.072);
      });
      bar.mel.forEach(([offset, note, dur]) => {
        strikeFeltNote(note, offset, dur + 0.7, 0.115);
      });
    };

    return {
      start: () => {
        const c = ensureGraph();
        if (!c || playing) return Boolean(c);
        playing = true;
        masterGain.gain.cancelScheduledValues(c.currentTime);
        masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), c.currentTime);
        masterGain.gain.linearRampToValueAtTime(0.85, c.currentTime + 1.1);
        scheduleBar();
        timer = setInterval(scheduleBar, BAR_MS);
        return true;
      },
      stop: () => {
        playing = false;
        clearInterval(timer);
        timer = null;
        if (ctx && masterGain) {
          masterGain.gain.cancelScheduledValues(ctx.currentTime);
          masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), ctx.currentTime);
          masterGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
        }
      },
      isPlaying: () => playing
    };
  }

  function initSoundtrack() {
    const cloudTracks = Array.isArray(state.music?.tracks) ? state.music.tracks : [];
    const herName = state.boot?.profile?.her?.name || "娜娜";
    const builtInTrack = { id: "__felt_piano__", kind: "piano", title: `暖冬钢琴 · 致${herName}` };

    // Playlist combines instant studio Felt Piano + all real Cottage Cloud Vinyl tracks!
    const playlist = [
      builtInTrack,
      ...cloudTracks.map((t) => ({
        id: t.id,
        kind: "cloud",
        title: String(t.title || "客厅黑胶").replace(/\.(mp3|m4a|flac|wav)$/i, "")
      }))
    ];

    state.musicTracks = playlist;
    state.musicTrackIdx = 0;

    const piano = createFeltPianoComposer();
    const topBtn = $("m26-music-btn");
    const topLbl = $("m26-music-label");
    const dock = $("m26-atmos-dock");
    const dockPlayBtn = $("m26-dock-music-btn");
    const dockNextBtn = $("m26-dock-next-btn");
    const dockSong = $("m26-dock-song");

    if (dockNextBtn) dockNextBtn.hidden = playlist.length <= 1;

    const syncUi = () => {
      const tr = state.musicTracks[state.musicTrackIdx] || builtInTrack;
      const shortName = tr.title.slice(0, 14);
      if (topBtn) {
        topBtn.hidden = false;
        topBtn.classList.toggle("is-playing", state.musicPlaying);
      }
      if (topLbl) topLbl.textContent = state.musicPlaying ? shortName.slice(0, 10) : "浪漫配乐";
      if (dock) dock.classList.toggle("is-playing", state.musicPlaying);
      if (dockSong) dockSong.textContent = state.musicPlaying ? shortName : `${shortName}`;
    };
    syncUi();

    const stopAll = () => {
      piano.stop();
      if (state.audio) state.audio.pause();
      state.musicPlaying = false;
      syncUi();
    };

    const playCurrent = async (silentToast = false) => {
      const tr = state.musicTracks[state.musicTrackIdx] || builtInTrack;
      if (tr.kind === "piano") {
        if (state.audio) state.audio.pause();
        const ok = piano.start();
        state.musicPlaying = ok;
        syncUi();
        if (ok && !silentToast) showToast(`♪ 正在演奏 · ${tr.title}`);
        return ok;
      }

      piano.stop();
      if (!state.audio) {
        state.audio = new Audio();
        state.audio.volume = 0.34;
        state.audio.addEventListener("ended", () => {
          state.musicTrackIdx = (state.musicTrackIdx + 1) % state.musicTracks.length;
          playCurrent(true);
        });
      }
      const url = `${API_BASE}/music/${encodeURIComponent(tr.id)}/stream`;
      if (state.audio.src !== new URL(url, location.origin).href) state.audio.src = url;
      try {
        await state.audio.play();
        state.musicPlaying = true;
        syncUi();
        if (!silentToast) showToast(`♪ 客厅黑胶 · ${tr.title}`);
        return true;
      } catch {
        // Seamless fallback to instant warm Felt Piano if streaming fails
        state.musicTrackIdx = 0;
        const ok = piano.start();
        state.musicPlaying = ok;
        syncUi();
        return ok;
      }
    };

    const toggle = async () => {
      if (state.musicPlaying) stopAll();
      else await playCurrent(false);
    };

    const nextTrack = async () => {
      if (state.musicTracks.length <= 1) return;
      state.musicTrackIdx = (state.musicTrackIdx + 1) % state.musicTracks.length;
      await playCurrent(false);
    };

    topBtn?.addEventListener("click", toggle);
    dockPlayBtn?.addEventListener("click", toggle);
    dockNextBtn?.addEventListener("click", nextTrack);

    state.soundtrack = {
      isPlaying: () => state.musicPlaying,
      ensurePlayingForGala: () => {
        if (!state.musicPlaying) return playCurrent(true);
        return Promise.resolve(true);
      },
      stop: stopAll
    };
  }

  /* ==================== REAL 50MM OPTICAL LENS BOKEH & CANDLELIGHT DUST CANVAS ==================== */
  function createOpticalBokehCanvas(canvas) {
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let rafId = 0;
    let stopped = false;
    let inView = true;
    let galaPaused = false;
    const orbs = [];

    // Pre-render spherical 50mm lens bokeh sprites once per tone (zero per-frame createRadialGradient allocations!)
    const TONES = [
      [232, 152, 134],
      [246, 198, 122],
      [255, 236, 202]
    ];
    const bokehSprites = TONES.map(([r, g, b]) => {
      const sz = 64;
      const half = sz / 2;
      const off = document.createElement("canvas");
      off.width = sz;
      off.height = sz;
      const octx = off.getContext("2d");
      if (octx) {
        const grad = octx.createRadialGradient(half, half, half * 0.15, half, half, half);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.52)`);
        grad.addColorStop(0.76, `rgba(${r}, ${g}, ${b}, 0.76)`);
        grad.addColorStop(0.92, "rgba(255, 242, 218, 1)");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        octx.fillStyle = grad;
        octx.beginPath();
        octx.arc(half, half, half, 0, Math.PI * 2);
        octx.fill();
      }
      return off;
    });

    const shouldRun = () =>
      !stopped && !document.hidden && inView && !galaPaused && !document.body.classList.contains("is-gala-open");

    const syncLoop = () => {
      if (shouldRun()) {
        if (!rafId) rafId = requestAnimationFrame(draw);
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      orbs.length = 0;

      // 3 optical depth planes: large creamy background bokeh, midground warm orbs, foreground fine motes
      const total = Math.min(54, Math.max(24, Math.round((w * h) / 28000)));
      for (let i = 0; i < total; i++) {
        const layer = i < total * 0.24 ? "far" : i < total * 0.62 ? "mid" : "near";
        const r = layer === "far" ? 13 + Math.random() * 22 : layer === "mid" ? 4.5 + Math.random() * 7.5 : 1 + Math.random() * 2;
        const toneIdx = Math.random() > 0.72 ? 0 : Math.random() > 0.35 ? 1 : 2;
        orbs.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r,
          layer,
          toneIdx,
          tone: TONES[toneIdx],
          phase: Math.random() * Math.PI * 2,
          speed: 0.007 + Math.random() * 0.013,
          vy: layer === "far" ? -0.06 - Math.random() * 0.08 : -0.10 - Math.random() * 0.14,
          sway: Math.random() * Math.PI * 2
        });
      }
    };

    const draw = () => {
      if (!shouldRun()) {
        rafId = 0;
        return;
      }
      ctx.clearRect(0, 0, w, h);
      const amb = document.documentElement.dataset.ambience || "festive";
      const mult = amb === "quiet" ? 0.2 : amb === "candle" ? 0.78 : 1.0;

      for (const o of orbs) {
        o.phase += o.speed;
        o.sway += 0.006;
        o.y += o.vy;
        o.x += Math.sin(o.sway) * 0.08;
        if (o.y < -o.r * 2) {
          o.y = h + o.r * 2;
          o.x = Math.random() * w;
        }
        const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(o.phase));

        if (o.layer === "far" || o.layer === "mid") {
          const baseAlpha = Math.min(1, (o.layer === "far" ? 0.118 : 0.20) * pulse * mult);
          const sprite = bokehSprites[o.toneIdx];
          if (sprite) {
            ctx.globalAlpha = baseAlpha;
            ctx.drawImage(sprite, o.x - o.r, o.y - o.r, o.r * 2, o.r * 2);
          }
        } else {
          const [r, g, b] = o.tone;
          const alpha = 0.48 * pulse * mult;
          ctx.globalAlpha = 1;
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", syncLoop);

    let io = null;
    const coverEl = $("sec-cover");
    if (coverEl && "IntersectionObserver" in window) {
      io = new IntersectionObserver(
        (entries) => {
          inView = entries.some((e) => e.isIntersecting);
          syncLoop();
        },
        { rootMargin: "80px 0px" }
      );
      io.observe(coverEl);
    }

    syncLoop();
    return {
      pause: () => { galaPaused = true; syncLoop(); },
      resume: () => { galaPaused = false; syncLoop(); },
      stop: () => {
        stopped = true;
        if (io) { try { io.disconnect(); } catch {} io = null; }
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
  }

  /* ==================== REALISTIC PYROTECHNIC & BELL WEB AUDIO (SPEED-OF-SOUND DELAY) ==================== */
  function createHanabiAudio() {
    let ctx = null;
    let enabled = true;

    const ensureCtx = () => {
      if (!enabled) return null;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) {
        try {
          ctx = new AC();
        } catch {
          return null;
        }
      }
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    };

    // Silently unlock audio on first user interaction so automatic 23:59:50 midnight show always has full sound on iOS Safari!
    const onGestureUnlock = () => {
      ensureCtx();
      if (ctx && ctx.state === "running") {
        window.removeEventListener("pointerdown", onGestureUnlock);
        window.removeEventListener("touchstart", onGestureUnlock);
      }
    };
    window.addEventListener("pointerdown", onGestureUnlock, { passive: true });
    window.addEventListener("touchstart", onGestureUnlock, { passive: true });

    const playTick = (sec) => {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(sec <= 3 ? 659.25 : 523.25, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.06, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    };

    const playMidnightChime = () => {
      const c = ensureCtx();
      if (!c) return;
      const notes = [587.33, 739.99, 880.0, 1108.73, 1318.51, 1760.0]; // Dmaj9 chime!
      notes.forEach((freq, i) => {
        const t = c.currentTime + i * 0.14;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.055, t + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(t);
        osc.stop(t + 2.15);
      });
    };

    const playLaunchWhoosh = () => {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const len = Math.floor(c.sampleRate * 0.32);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const p = i / len;
        data[i] = (Math.random() * 2 - 1) * Math.sin(p * Math.PI) * 0.35;
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(620, now);
      bp.frequency.exponentialRampToValueAtTime(1650, now + 0.3);
      bp.Q.value = 2.6;
      const g = c.createGain();
      g.gain.setValueAtTime(0.024, now);
      g.gain.exponentialRampToValueAtTime(0.0006, now + 0.32);
      src.connect(bp);
      bp.connect(g);
      g.connect(c.destination);
      src.start(now);
    };

    const playBloom = (heavy = false, crackle = false) => {
      const c = ensureCtx();
      if (!c) return;
      // Authentic ~100ms speed-of-sound acoustic delay after visual flash
      const t = c.currentTime + 0.095;

      // 1. Resonant warm sub-bass chest thump (82Hz -> 34Hz)
      const sub = c.createOscillator();
      const subG = c.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(heavy ? 88 : 74, t);
      sub.frequency.exponentialRampToValueAtTime(32, t + (heavy ? 0.34 : 0.22));
      subG.gain.setValueAtTime(0.0001, t);
      subG.gain.exponentialRampToValueAtTime(heavy ? 0.14 : 0.075, t + 0.018);
      subG.gain.exponentialRampToValueAtTime(0.0008, t + (heavy ? 0.38 : 0.24));
      sub.connect(subG);
      subG.connect(c.destination);
      sub.start(t);
      sub.stop(t + 0.42);

      // 2. Distant rolling air-concussion bloom noise
      const dur = heavy ? 0.85 : 0.52;
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * (heavy ? 0.24 : 0.13)));
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(heavy ? 480 : 560, t);
      lp.frequency.exponentialRampToValueAtTime(85, t + dur);
      const ng = c.createGain();
      ng.gain.setValueAtTime(heavy ? 0.11 : 0.065, t);
      ng.gain.exponentialRampToValueAtTime(0.0006, t + dur);
      src.connect(lp);
      lp.connect(ng);
      ng.connect(c.destination);
      src.start(t);

      // 3. Delicate high-frequency titanium crackle shimmer tail
      if (crackle) {
        const ct = t + 0.42;
        const clen = Math.floor(c.sampleRate * 0.55);
        const cbuf = c.createBuffer(1, clen, c.sampleRate);
        const cdata = cbuf.getChannelData(0);
        for (let i = 0; i < clen; i++) {
          const spike = Math.random() > 0.986 ? (Math.random() * 2 - 1) : 0;
          cdata[i] = spike * Math.exp(-i / (c.sampleRate * 0.22));
        }
        const csrc = c.createBufferSource();
        csrc.buffer = cbuf;
        const hp = c.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 2600;
        const cg = c.createGain();
        cg.gain.value = 0.055;
        csrc.connect(hp);
        hp.connect(cg);
        cg.connect(c.destination);
        csrc.start(ct);
      }
    };

    return {
      isEnabled: () => enabled,
      setEnabled: (v) => { enabled = Boolean(v); },
      playTick,
      playMidnightChime,
      playLaunchWhoosh,
      playBloom
    };
  }

  /* ==================== PHOTOREALISTIC 3D REAL-PHYSICS HANABI PYROTECHNICS ENGINE ==================== */
  function createHanabiStage(canvas, containerEl, opts = {}) {
    if (!canvas || !containerEl) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const inlineMode = Boolean(opts.inlineMode);
    const enableLanterns = Boolean(opts.enableLanterns);
    const audio = opts.audio || null;
    const MAX_PARTICLES = inlineMode ? 520 : 1250;

    // Authentic Pyrotechnic Metallic Color Chemistry (Strontium, Gold-Charcoal, Titanium, Champagne, Pearl)
    const CHEM = {
      kamuro:    { core: [255, 250, 232], mid: [248, 198, 108], tail: [204, 102, 42] },
      champagne: { core: [255, 253, 244], mid: [245, 218, 162], tail: [198, 128, 64] },
      rose:      { core: [255, 246, 244], mid: [246, 138, 132], tail: [192, 68, 72]  },
      coral:     { core: [255, 248, 236], mid: [248, 164, 106], tail: [204, 82, 54]  },
      pearl:     { core: [255, 255, 255], mid: [224, 232, 252], tail: [164, 174, 212] },
      ruby:      { core: [255, 244, 238], mid: [242, 104, 88],  tail: [176, 48, 44]  }
    };
    const CHEM_KEYS = Object.keys(CHEM);

    let w = 0;
    let h = 0;
    let dpr = 0;
    let rafId = 0;
    let running = false;
    let pausedByHidden = false;
    let tapCounter = 0;
    let windX = 0.012;
    const salvoTimers = new Set();

    const scheduleSalvo = (fn, delayMs) => {
      const tid = setTimeout(() => {
        salvoTimers.delete(tid);
        fn();
      }, delayMs);
      salvoTimers.add(tid);
      return tid;
    };

    const rockets = [];
    const particles = [];
    const smokeClouds = [];
    const flashes = [];
    const stars = [];
    const lanterns = [];

    const rand = (min, max) => min + Math.random() * (max - min);
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const lerp = (a, b, t) => a + (b - a) * t;
    const lerpColor = (c1, c2, t) => [
      Math.round(lerp(c1[0], c2[0], t)),
      Math.round(lerp(c1[1], c2[1], t)),
      Math.round(lerp(c1[2], c2[2], t))
    ];

    // Blackbody thermal cooling color curve (white-hot -> vivid metal -> charcoal ember)
    const sampleThermalColor = (chem, lifeRatio) => {
      const age = 1 - lifeRatio; // 0 = fresh explosion, 1 = dying ember
      if (age < 0.16) return lerpColor([255, 254, 248], chem.core, age / 0.16);
      if (age < 0.68) return lerpColor(chem.core, chem.mid, (age - 0.16) / 0.52);
      return lerpColor(chem.mid, chem.tail, (age - 0.68) / 0.32);
    };

    const resize = () => {
      const rect = containerEl.getBoundingClientRect();
      const nextW = Math.max(1, Math.round(rect.width || window.innerWidth));
      const nextH = Math.max(1, Math.round(rect.height || window.innerHeight));
      const nextDpr = Math.min(2, window.devicePixelRatio || 1);
      if (nextW === w && nextH === h && nextDpr === dpr) return;
      w = nextW;
      h = nextH;
      dpr = nextDpr;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (!inlineMode) {
        stars.length = 0;
        const sc = Math.min(130, Math.max(54, Math.round((w * h) / 12000)));
        for (let i = 0; i < sc; i++) {
          stars.push({
            x: Math.random() * w,
            y: Math.random() * h * 0.76,
            r: rand(0.45, 1.4),
            phase: rand(0, Math.PI * 2),
            speed: rand(0.008, 0.024)
          });
        }
      }

      if (enableLanterns && lanterns.length === 0) {
        const lc = Math.min(14, Math.max(8, Math.round(w / 110)));
        for (let i = 0; i < lc; i++) {
          lanterns.push({
            x: rand(w * 0.06, w * 0.94),
            y: rand(h * 0.16, h * 0.86),
            size: rand(7, 13),
            vy: rand(0.14, 0.34),
            swayPhase: rand(0, Math.PI * 2),
            swaySpeed: rand(0.007, 0.015),
            alpha: rand(0.48, 0.86)
          });
        }
      }
    };

    const ensureLoop = () => {
      if (REDUCED_MOTION) return;
      if (document.hidden) {
        pausedByHidden = true;
        return;
      }
      if (!running) {
        running = true;
        pausedByHidden = false;
        rafId = requestAnimationFrame(step);
      }
    };

    const addSpark = (spark) => {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      particles.push(spark);
    };

    const spawnSmokePuffs = (x, y, chem, scale = 1) => {
      if (inlineMode) return;
      const count = 6;
      for (let i = 0; i < count; i++) {
        if (smokeClouds.length > 48) smokeClouds.shift();
        smokeClouds.push({
          x: x + rand(-24, 24) * scale,
          y: y + rand(-20, 20) * scale,
          vx: windX * rand(4, 10) + rand(-0.18, 0.18),
          vy: rand(-0.14, 0.06),
          r: rand(26, 52) * scale,
          grow: rand(0.28, 0.55),
          alpha: rand(0.075, 0.13),
          decay: rand(0.0008, 0.0014),
          color: chem.mid
        });
      }
    };

    const makeSparkObj = (x, y, vx, vy, chem, optsS = {}) => ({
      x,
      y,
      trail: [[x, y]],
      maxTrail: optsS.maxTrail || 6,
      vx,
      vy,
      drag: optsS.drag || 0.962,
      gravity: optsS.gravity || 0.042,
      life: 1,
      decay: optsS.decay || rand(0.0085, 0.0135),
      size: optsS.size || rand(1.4, 2.3),
      depth: optsS.depth || 1,
      chem,
      strobe: Boolean(optsS.strobe),
      crackle: Boolean(optsS.crackle),
      split: Boolean(optsS.split),
      phase: rand(0, Math.PI * 2)
    });

    // Uniform 3D sphere direction helper (gives true 3D spherical pyrotechnic volume!)
    const random3DSphereDir = (i, total) => {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / total) + rand(-0.08, 0.08);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i + rand(-0.12, 0.12);
      const sx = Math.sin(phi) * Math.cos(theta);
      const sy = Math.cos(phi);
      const sz = Math.sin(phi) * Math.sin(theta);
      return { sx, sy, sz };
    };

    const detonate = (x, y, shellType = "auto", chemKey = "") => {
      const type =
        shellType === "auto"
          ? pick(["kamuro", "double_peony", "willow", "palm", "saturn", "kamuro", "heart"])
          : shellType;

      const resolvedKey =
        chemKey ||
        (type === "heart" ? "rose" : type === "kamuro" || type === "palm" ? "kamuro" : type === "willow" ? "champagne" : pick(CHEM_KEYS));
      const chem = CHEM[resolvedKey] || CHEM.champagne;

      const heavy = type === "kamuro" || type === "double_peony" || type === "heart" || type === "palm";
      flashes.push({ x, y, r: heavy ? 260 : 180, color: chem.core, midColor: chem.mid, alpha: heavy ? 0.34 : 0.22 });
      spawnSmokePuffs(x, y, chem, heavy ? 1.15 : 0.85);
      audio?.playBloom(heavy, type === "kamuro" || type === "palm");

      if (type === "heart") {
        // Real 3D-tilted Rose-Gold Pyrotechnic Heart Shell with fiery incandescent flare
        const pts = inlineMode ? 64 : 92;
        const scale = Math.min(w, h) * (inlineMode ? 0.008 : 0.0118);
        const yaw = rand(-0.22, 0.22);
        for (let i = 0; i < pts; i++) {
          const t = (Math.PI * 2 * i) / pts;
          const hx = 16 * Math.pow(Math.sin(t), 3);
          const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
          const vx = ((hx / 16) * Math.cos(yaw)) * scale * rand(0.94, 1.07);
          const vy = (hy / 16) * scale * rand(0.94, 1.07);
          const depth = 0.85 + Math.abs(Math.cos(t)) * 0.25;
          addSpark(makeSparkObj(x, y, vx, vy, i % 4 === 0 ? CHEM.champagne : chem, {
            drag: 0.960,
            gravity: 0.025,
            decay: rand(0.0072, 0.0108),
            size: rand(1.7, 2.5),
            depth,
            maxTrail: 7,
            strobe: i % 3 === 0
          }));
        }
        // Sparkling inner champagne gold core dust
        for (let i = 0; i < 34; i++) {
          const { sx, sy, sz } = random3DSphereDir(i, 34);
          const sp = rand(1.0, 2.8);
          addSpark(makeSparkObj(x, y, sx * sp, sy * sp, CHEM.champagne, {
            drag: 0.955,
            gravity: 0.022,
            decay: rand(0.010, 0.016),
            size: rand(1.2, 1.8),
            depth: 0.72 + (sz + 1) * 0.24,
            maxTrail: 4,
            strobe: true
          }));
        }
        ensureLoop();
        return;
      }

      if (type === "palm") {
        // Real Coconut Palm / Crossette Shell: 9 thick fiery golden fronds splitting into secondary crackle clusters!
        const fronds = 9;
        const spBase = inlineMode ? 5.2 : 7.2;
        for (let i = 0; i < fronds; i++) {
          const a = (Math.PI * 2 * i) / fronds + rand(-0.18, 0.18);
          const sp = spBase * rand(0.84, 1.12);
          addSpark(makeSparkObj(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 0.6, CHEM.kamuro, {
            drag: 0.968,
            gravity: 0.064,
            decay: rand(0.014, 0.018),
            size: 3.1,
            depth: 1.15,
            maxTrail: 9,
            split: true
          }));
        }
        // Bright pearl center pistil
        for (let i = 0; i < 30; i++) {
          const { sx, sy, sz } = random3DSphereDir(i, 30);
          const sp = rand(1.6, 3.2);
          addSpark(makeSparkObj(x, y, sx * sp, sy * sp, CHEM.pearl, {
            drag: 0.958, gravity: 0.032, decay: rand(0.011, 0.017), size: 1.6, depth: 0.75 + (sz + 1) * 0.25, maxTrail: 5
          }));
        }
        ensureLoop();
        return;
      }

      if (type === "saturn") {
        // True 3D Tilted Saturn Ring + Core Pistil
        const tilt = rand(-0.42, 0.42);
        const squash = rand(0.32, 0.52);
        const ringN = inlineMode ? 54 : 78;
        const ringSp = inlineMode ? rand(3.6, 4.8) : rand(5.2, 6.8);
        for (let i = 0; i < ringN; i++) {
          const a = (Math.PI * 2 * i) / ringN;
          const rx = Math.cos(a) * ringSp;
          const ry = Math.sin(a) * ringSp * squash;
          const vx = rx * Math.cos(tilt) - ry * Math.sin(tilt);
          const vy = rx * Math.sin(tilt) + ry * Math.cos(tilt);
          const depth = 0.72 + (Math.sin(a) + 1) * 0.28;
          addSpark(makeSparkObj(x, y, vx, vy, chem, {
            drag: 0.966, gravity: 0.032, decay: rand(0.0088, 0.013), size: rand(1.5, 2.2), depth, maxTrail: 6, strobe: i % 4 === 0
          }));
        }
        const coreChem = resolvedKey === "rose" ? CHEM.champagne : CHEM.rose;
        for (let i = 0; i < 42; i++) {
          const { sx, sy, sz } = random3DSphereDir(i, 42);
          const sp = rand(1.8, 3.3);
          addSpark(makeSparkObj(x, y, sx * sp, sy * sp, coreChem, {
            drag: 0.96, gravity: 0.03, decay: rand(0.010, 0.015), size: 1.7, depth: 0.7 + (sz + 1) * 0.28, maxTrail: 5
          }));
        }
        ensureLoop();
        return;
      }

      if (type === "double_peony") {
        // Real 3D Double-Pistil Chrysanthemum Peony (inner golden core + outer rose/coral sphere)
        const outerN = inlineMode ? 68 : 112;
        const innerN = inlineMode ? 32 : 52;
        const maxSp = inlineMode ? 4.8 : 7.0;
        const innerChem = resolvedKey === "rose" ? CHEM.champagne : CHEM.rose;
        for (let i = 0; i < outerN; i++) {
          const { sx, sy, sz } = random3DSphereDir(i, outerN);
          const sp = maxSp * rand(0.88, 1.06);
          addSpark(makeSparkObj(x, y, sx * sp, sy * sp, chem, {
            drag: 0.962, gravity: 0.038, decay: rand(0.0085, 0.013), size: rand(1.6, 2.3),
            depth: 0.68 + (sz + 1) * 0.30, maxTrail: 6, strobe: i % 5 === 0
          }));
        }
        for (let i = 0; i < innerN; i++) {
          const { sx, sy, sz } = random3DSphereDir(i, innerN);
          const sp = maxSp * rand(0.42, 0.56);
          addSpark(makeSparkObj(x, y, sx * sp, sy * sp, innerChem, {
            drag: 0.958, gravity: 0.034, decay: rand(0.010, 0.015), size: rand(1.4, 2.0),
            depth: 0.72 + (sz + 1) * 0.26, maxTrail: 5, strobe: true
          }));
        }
        ensureLoop();
        return;
      }

      if (type === "willow") {
        // Real Gossamer Champagne Willow (delicate cascading filaments)
        const count = inlineMode ? 60 : 96;
        const maxSp = inlineMode ? 4.6 : 6.8;
        for (let i = 0; i < count; i++) {
          const { sx, sy, sz } = random3DSphereDir(i, count);
          const sp = maxSp * rand(0.62, 1.05);
          addSpark(makeSparkObj(x, y, sx * sp, sy * sp, CHEM.champagne, {
            drag: 0.962, gravity: 0.062, decay: rand(0.0056, 0.0088), size: rand(1.4, 2.1),
            depth: 0.68 + (sz + 1) * 0.30, maxTrail: 9, strobe: i % 4 === 0
          }));
        }
        ensureLoop();
        return;
      }

      // Default: Real Japanese Kamuro Golden Brocade Crown (massive 3D drooping gold rain + micro-crackle tips!)
      const count = inlineMode ? 76 : 132;
      const maxSp = inlineMode ? 5.2 : 7.8;
      for (let i = 0; i < count; i++) {
        const { sx, sy, sz } = random3DSphereDir(i, count);
        const sp = maxSp * rand(0.70, 1.08);
        addSpark(makeSparkObj(x, y, sx * sp, sy * sp, chem, {
          drag: 0.964,
          gravity: 0.056,
          decay: rand(0.0062, 0.0098),
          size: rand(1.6, 2.4),
          depth: 0.68 + (sz + 1) * 0.32,
          maxTrail: 9,
          strobe: true,
          crackle: !inlineMode && i % 6 === 0
        }));
      }
      ensureLoop();
    };

    const launchRocket = (targetX, targetY, shellType = "auto", chemKey = "") => {
      if (REDUCED_MOTION) return;
      if (w <= 1 || h <= 1) resize();
      const tx = targetX ?? rand(w * 0.14, w * 0.86);
      const ty = targetY ?? rand(h * 0.14, h * 0.42);
      const sx = tx + rand(-w * 0.08, w * 0.08);
      const sy = inlineMode ? h + 8 : h * 0.89;
      const frames = Math.round(rand(26, 38));
      audio?.playLaunchWhoosh();
      rockets.push({
        x: sx,
        y: sy,
        trail: [[sx, sy]],
        vx: (tx - sx) / frames,
        vy: (ty - sy) / frames,
        framesLeft: frames,
        shellType,
        chemKey
      });
      ensureLoop();
    };

    const drawNightHorizonAndWater = (waterY) => {
      // Subtle atmospheric night-sky horizon haze (distant river city glow)
      const horizGrad = ctx.createLinearGradient(0, waterY - 68, 0, h);
      horizGrad.addColorStop(0, "rgba(26, 18, 22, 0)");
      horizGrad.addColorStop(0.58, "rgba(28, 20, 24, 0.55)");
      horizGrad.addColorStop(0.60, "rgba(10, 8, 12, 0.92)");
      horizGrad.addColorStop(1, "rgba(6, 5, 9, 0.98)");
      ctx.fillStyle = horizGrad;
      ctx.fillRect(0, waterY - 68, w, h - (waterY - 68));

      // Whisper-subtle distant horizon shoreline
      ctx.strokeStyle = "rgba(232, 198, 146, 0.12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, waterY);
      ctx.lineTo(w, waterY);
      ctx.stroke();

      // Mirror-rippled reflections of bursting flashes & lanterns on midnight water!
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, waterY, w, h - waterY);
      ctx.clip();
      ctx.globalCompositeOperation = "lighter";

      for (const f of flashes) {
        const reflY = waterY + (waterY - f.y) * 0.18;
        const [r, g, b] = f.midColor || f.color;
        for (let row = 0; row < 5; row++) {
          const ry = reflY + row * 7;
          const rw = f.r * (0.55 + row * 0.16);
          const ra = f.alpha * (0.38 - row * 0.06);
          if (ra <= 0.005) continue;
          const rg = ctx.createRadialGradient(f.x, ry, 2, f.x, ry, rw);
          rg.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${ra.toFixed(3)})`);
          rg.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = rg;
          ctx.fillRect(f.x - rw, ry - 3, rw * 2, 6);
        }
      }

      // Shimmering reflected sparks in the river
      const stepStride = Math.max(1, Math.floor(particles.length / 80));
      for (let i = 0; i < particles.length; i += stepStride) {
        const p = particles[i];
        if (p.y >= waterY || p.life < 0.25) continue;
        const ry = waterY + (waterY - p.y) * 0.17 + Math.sin(p.x * 0.09 + p.phase) * 2.5;
        if (ry > h) continue;
        const col = sampleThermalColor(p.chem, p.life);
        ctx.fillStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${(p.life * 0.22).toFixed(3)})`;
        ctx.fillRect(p.x - 5, ry, 10, 1.6);
      }

      ctx.restore();
    };

    const step = () => {
      if (!running) {
        rafId = 0;
        return;
      }
      if (document.hidden) {
        pausedByHidden = true;
        running = false;
        rafId = 0;
        return;
      }

      const waterY = h * 0.87;
      // Gentle shifting high-altitude night breeze
      windX = Math.sin(performance.now() * 0.00035) * 0.018;

      if (inlineMode) {
        ctx.clearRect(0, 0, w, h);
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "rgba(7, 5, 10, 0.24)";
        ctx.fillRect(0, 0, w, h);

        // Starlight
        for (const s of stars) {
          s.phase += s.speed;
          const a = 0.18 + (Math.sin(s.phase) + 1) * 0.28;
          ctx.fillStyle = `rgba(248, 238, 218, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Real Illuminated Pyrotechnic Smoke Clouds drifting in night breeze
        for (let i = smokeClouds.length - 1; i >= 0; i--) {
          const sm = smokeClouds[i];
          sm.x += sm.vx;
          sm.y += sm.vy;
          sm.r += sm.grow;
          sm.alpha -= sm.decay;
          if (sm.alpha <= 0.003) {
            smokeClouds.splice(i, 1);
            continue;
          }
          const [r, g, b] = sm.color;
          const sg = ctx.createRadialGradient(sm.x, sm.y, 2, sm.x, sm.y, sm.r);
          sg.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${sm.alpha.toFixed(3)})`);
          sg.addColorStop(0.55, `rgba(${Math.round(r * 0.55)}, ${Math.round(g * 0.5)}, ${Math.round(b * 0.5)}, ${(sm.alpha * 0.45).toFixed(3)})`);
          sg.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Floating warm glowing Kongming Wish Lanterns
        if (enableLanterns) {
          for (const l of lanterns) {
            l.y -= l.vy;
            l.swayPhase += l.swaySpeed;
            l.x += Math.sin(l.swayPhase) * 0.22;
            if (l.y < -30) {
              l.y = waterY - 8;
              l.x = rand(w * 0.08, w * 0.92);
            }
            const glow = ctx.createRadialGradient(l.x, l.y, 1, l.x, l.y, l.size * 3.1);
            glow.addColorStop(0, `rgba(255, 212, 142, ${(l.alpha * 0.52).toFixed(3)})`);
            glow.addColorStop(0.48, `rgba(224, 128, 68, ${(l.alpha * 0.16).toFixed(3)})`);
            glow.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(l.x, l.y, l.size * 3.1, 0, Math.PI * 2);
            ctx.fill();

            // Subtle realistic paper lantern trapezoid glow
            ctx.fillStyle = `rgba(255, 224, 166, ${(l.alpha * 0.88).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(l.x - l.size * 0.38, l.y - l.size * 0.48);
            ctx.lineTo(l.x + l.size * 0.38, l.y - l.size * 0.48);
            ctx.lineTo(l.x + l.size * 0.26, l.y + l.size * 0.44);
            ctx.lineTo(l.x - l.size * 0.26, l.y + l.size * 0.44);
            ctx.closePath();
            ctx.fill();
          }
        }
      }

      ctx.globalCompositeOperation = "lighter";

      // Atmospheric Detonation Sky Flashes
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.alpha *= 0.86;
        if (f.alpha <= 0.008) {
          flashes.splice(i, 1);
          continue;
        }
        const [r, g, b] = f.color;
        const [mr, mg, mb] = f.midColor || f.color;
        const grad = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, f.r);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${f.alpha.toFixed(3)})`);
        grad.addColorStop(0.38, `rgba(${mr}, ${mg}, ${mb}, ${(f.alpha * 0.48).toFixed(3)})`);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ascending Golden Launch Comets with tapered spark trails
      for (let i = rockets.length - 1; i >= 0; i--) {
        const rk = rockets[i];
        rk.x += rk.vx + windX * 4;
        rk.y += rk.vy;
        rk.vy *= 0.992;
        rk.framesLeft--;
        rk.trail.push([rk.x, rk.y]);
        if (rk.trail.length > 7) rk.trail.shift();

        for (let k = 1; k < rk.trail.length; k++) {
          const frac = k / rk.trail.length;
          ctx.strokeStyle = `rgba(255, 224, 166, ${(frac * 0.85).toFixed(3)})`;
          ctx.lineWidth = frac * 2.4;
          ctx.beginPath();
          ctx.moveTo(rk.trail[k - 1][0], rk.trail[k - 1][1]);
          ctx.lineTo(rk.trail[k][0], rk.trail[k][1]);
          ctx.stroke();
        }

        // Trailing ember flakes shed from ascending shell fuse
        if (Math.random() > 0.35) {
          addSpark(makeSparkObj(rk.x, rk.y, rand(-0.45, 0.45), rand(0.3, 1.1), CHEM.kamuro, {
            drag: 0.92, gravity: 0.045, decay: 0.055, size: 1.1, maxTrail: 3
          }));
        }

        if (rk.framesLeft <= 0) {
          detonate(rk.x, rk.y, rk.shellType, rk.chemKey);
          rockets.splice(i, 1);
        }
      }

      // Photorealistic 3D Tapered Sparks with Thermal Cooling + Starburst Specular Head!
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx = p.vx * p.drag + windX;
        p.vy = p.vy * p.drag + p.gravity;
        p.life -= p.decay;

        p.trail.push([p.x, p.y]);
        if (p.trail.length > p.maxTrail) p.trail.shift();

        if (p.life <= 0.025) {
          if (p.split) {
            // Palm frond tip crossette mini-burst!
            for (let k = 0; k < 10; k++) {
              const ca = (Math.PI * 2 * k) / 10 + rand(-0.2, 0.2);
              const csp = rand(1.1, 2.5);
              addSpark(makeSparkObj(p.x, p.y, Math.cos(ca) * csp, Math.sin(ca) * csp, CHEM.champagne, {
                drag: 0.945, gravity: 0.036, decay: rand(0.022, 0.034), size: 1.4, maxTrail: 5, strobe: true
              }));
            }
          } else if (p.crackle) {
            for (let k = 0; k < 4; k++) {
              const ca = rand(0, Math.PI * 2);
              const csp = rand(0.5, 1.4);
              addSpark(makeSparkObj(p.x, p.y, Math.cos(ca) * csp, Math.sin(ca) * csp, CHEM.pearl, {
                drag: 0.93, gravity: 0.028, decay: 0.048, size: 1.2, maxTrail: 3, strobe: true
              }));
            }
          }
          particles.splice(i, 1);
          continue;
        }

        let drawAlpha = Math.min(1, p.life * 1.15) * p.depth;
        if (p.strobe) {
          p.phase += 0.44;
          drawAlpha *= 0.56 + 0.44 * Math.sin(p.phase);
        }
        const [r, g, b] = sampleThermalColor(p.chem, p.life);
        const tLen = p.trail.length;

        // 1. Multi-segment tapered incandescent filament trail
        if (tLen >= 2) {
          for (let k = 1; k < tLen; k++) {
            const frac = k / (tLen - 1);
            const segAlpha = drawAlpha * frac * 0.85;
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${Math.max(0, segAlpha).toFixed(3)})`;
            ctx.lineWidth = Math.max(0.45, p.size * p.depth * frac);
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(p.trail[k - 1][0], p.trail[k - 1][1]);
            ctx.lineTo(p.trail[k][0], p.trail[k][1]);
            ctx.stroke();
          }
        }

        // 2. White-hot optical head glow on bright foreground stars
        if (p.life > 0.28 && p.depth > 0.82) {
          const headR = p.size * 2.1;
          ctx.fillStyle = `rgba(255, 252, 240, ${(drawAlpha * 0.58).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, headR * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalCompositeOperation = "source-over";

      // Draw shimmering midnight river horizon & live reflections at bottom of full-screen Gala!
      if (!inlineMode) {
        drawNightHorizonAndWater(waterY);
      }

      const hasWork = rockets.length > 0 || particles.length > 0 || flashes.length > 0 || smokeClouds.length > 0 || !inlineMode;
      if (hasWork) {
        rafId = requestAnimationFrame(step);
      } else {
        running = false;
        rafId = 0;
        ctx.clearRect(0, 0, w, h);
      }
    };

    const launchHeartAndWillow = () => {
      if (w <= 1 || h <= 1) resize();
      launchRocket(w * 0.5, h * 0.25, "heart", "rose");
      scheduleSalvo(() => launchRocket(w * 0.24, h * 0.28, "kamuro", "kamuro"), 280);
      scheduleSalvo(() => launchRocket(w * 0.76, h * 0.26, "willow", "champagne"), 500);
    };

    const launchSymphony = () => {
      if (w <= 1 || h <= 1) resize();
      const cues = [
        { t: 0, x: 0.5, y: 0.25, type: "kamuro", pal: "kamuro" },
        { t: 240, x: 0.24, y: 0.29, type: "palm", pal: "kamuro" },
        { t: 440, x: 0.76, y: 0.27, type: "double_peony", pal: "rose" },
        { t: 980, x: 0.5, y: 0.24, type: "heart", pal: "rose" },
        { t: 1450, x: 0.30, y: 0.23, type: "willow", pal: "champagne" },
        { t: 1680, x: 0.70, y: 0.23, type: "saturn", pal: "pearl" },
        { t: 2350, x: 0.18, y: 0.30, type: "kamuro", pal: "kamuro" },
        { t: 2550, x: 0.50, y: 0.20, type: "kamuro", pal: "coral" },
        { t: 2750, x: 0.82, y: 0.29, type: "kamuro", pal: "champagne" }
      ];
      cues.forEach((c) => {
        scheduleSalvo(() => {
          if (inlineMode && document.hidden) return;
          launchRocket(w * c.x, h * c.y, c.type, c.pal);
        }, c.t);
      });
    };

    const clearAndStop = () => {
      running = false;
      pausedByHidden = false;
      cancelAnimationFrame(rafId);
      rafId = 0;
      salvoTimers.forEach((tid) => clearTimeout(tid));
      salvoTimers.clear();
      rockets.length = 0;
      particles.length = 0;
      smokeClouds.length = 0;
      flashes.length = 0;
      ctx.clearRect(0, 0, w, h);
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && (pausedByHidden || running)) {
        pausedByHidden = false;
        ensureLoop();
      }
    });

    const clickTarget = inlineMode ? containerEl : canvas;
    clickTarget.addEventListener("click", (e) => {
      if (inlineMode && e.target.closest("button, a, form, textarea, input")) return;
      const rect = clickTarget.getBoundingClientRect();
      const tx = e.clientX - rect.left;
      const ty = Math.min(rect.height * 0.64, Math.max(rect.height * 0.1, e.clientY - rect.top));
      tapCounter++;
      const shell = tapCounter % 3 === 0 ? "heart" : "auto";
      launchRocket(tx, ty, shell);
    });

    if (inlineMode && "IntersectionObserver" in window && !REDUCED_MOTION) {
      let greeted = false;
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && !greeted) {
              greeted = true;
              launchHeartAndWillow();
              io.disconnect();
            }
          });
        },
        { threshold: 0.28 }
      );
      io.observe(containerEl);
    }

    return {
      startAmbient: () => {
        resize();
        ensureLoop();
      },
      stop: clearAndStop,
      launchRocket,
      detonate,
      launchHeartAndWillow,
      launchSymphony
    };
  }

  /* ==================== FULL-SCREEN CINEMATIC MIDNIGHT NEW YEAR GALA CONTROLLER ==================== */
  function createMidnightGalaController() {
    const overlay = $("m26-gala");
    const canvas = $("m26-gala-canvas");
    const cdBox = $("m26-gala-countdown");
    const cdRing = cdBox?.querySelector(".m26-gc-ring");
    const cdNum = $("m26-gc-num");
    const cdWhisper = $("m26-gc-whisper");
    const celBox = $("m26-gala-celebrate");
    const daysPill = $("m26-gala-days-pill");
    const vowEl = $("m26-gala-vow");
    const soundBtn = $("m26-gala-sound-btn");
    const tagEl = $("m26-gala-tag");
    if (!overlay || !canvas) return null;

    const audio = createHanabiAudio();
    const stage = createHanabiStage(canvas, overlay, {
      inlineMode: false,
      enableLanterns: true,
      audio
    });

    let openState = false;
    let cdInterval = null;
    let showTimer = null;
    let showWaveTimers = [];

    const clearGalaTimers = () => {
      clearInterval(cdInterval);
      clearInterval(showTimer);
      cdInterval = null;
      showTimer = null;
      showWaveTimers.forEach((t) => clearTimeout(t));
      showWaveTimers = [];
    };

    const hydrateGalaCopy = () => {
      const profile = state.boot?.profile || {};
      const herName = profile.her?.name || "娜娜";
      const isPast = Date.now() >= NEW_YEAR_2027_UTC_MS;
      const celebrateDay = isPast ? state.daysTogether : state.daysTogether + 1;
      if (daysPill) {
        daysPill.innerHTML = `和${esc(herName)}在一起的第 <strong>${esc(celebrateDay.toLocaleString())}</strong> 天`;
      }
      if (vowEl) {
        vowEl.textContent = `${herName}，新年快乐！谢谢你陪我度过 2026，新的一年希望你天天开心、健健康康。2027 我们继续一起去想去的地方，一直好好的。`;
      }
    };

    const enterStage = () => {
      const lb = $("m26-lightbox");
      if (lb?.open) lb.close();
      const ld = $("m26-letter-dialog");
      if (ld?.open) ld.close();
      hydrateGalaCopy();
      openState = true;
      overlay.hidden = false;
      document.body.classList.add("is-gala-open");
      state.starfield?.pause?.();
      requestAnimationFrame(() => overlay.classList.add("is-visible"));
      stage?.startAmbient();
      if (audio.isEnabled()) {
        state.soundtrack?.ensurePlayingForGala();
      }
    };

    const triggerZeroHourSymphony = () => {
      clearGalaTimers();
      if (cdBox) cdBox.hidden = true;
      if (celBox) celBox.hidden = false;
      if (tagEl) tagEl.textContent = "HAPPY NEW YEAR · 2027.01.01 00:00";

      audio.playMidnightChime();

      // 3-Act Choreographed Realistic 3D Midnight Hanabi Symphony!
      const w = window.innerWidth;
      const h = window.innerHeight;
      const choreography = [
        // Act I: Grand Kamuro & Golden Palm Opening Salvo
        { t: 0,    x: 0.50, y: 0.23, type: "kamuro",       pal: "kamuro" },
        { t: 220,  x: 0.22, y: 0.28, type: "palm",         pal: "kamuro" },
        { t: 380,  x: 0.78, y: 0.26, type: "palm",         pal: "kamuro" },
        { t: 780,  x: 0.36, y: 0.21, type: "double_peony", pal: "rose" },
        { t: 960,  x: 0.64, y: 0.21, type: "double_peony", pal: "champagne" },
        // Act II: Romantic Rose-Gold Heart Constellations & 3D Saturn Rings
        { t: 1750, x: 0.50, y: 0.25, type: "heart",        pal: "rose" },
        { t: 2400, x: 0.24, y: 0.30, type: "saturn",       pal: "pearl" },
        { t: 2620, x: 0.76, y: 0.30, type: "saturn",       pal: "champagne" },
        { t: 3350, x: 0.35, y: 0.24, type: "heart",        pal: "rose" },
        { t: 3650, x: 0.65, y: 0.24, type: "heart",        pal: "coral" },
        // Act III: Cascading Golden Willow & Grand Brocade Sky Curtain Finale
        { t: 4650, x: 0.16, y: 0.28, type: "willow",       pal: "champagne" },
        { t: 4920, x: 0.38, y: 0.21, type: "kamuro",       pal: "kamuro" },
        { t: 5180, x: 0.62, y: 0.21, type: "double_peony", pal: "ruby" },
        { t: 5440, x: 0.84, y: 0.28, type: "willow",       pal: "champagne" },
        { t: 6250, x: 0.50, y: 0.19, type: "kamuro",       pal: "kamuro" },
        { t: 6550, x: 0.28, y: 0.25, type: "kamuro",       pal: "coral" },
        { t: 6800, x: 0.72, y: 0.25, type: "kamuro",       pal: "pearl" }
      ];

      choreography.forEach((c) => {
        const tid = setTimeout(() => {
          if (!openState) return;
          stage?.launchRocket(w * c.x, h * c.y, c.type, c.pal);
        }, c.t);
        showWaveTimers.push(tid);
      });

      showTimer = setInterval(() => {
        if (!openState || document.hidden) return;
        const rx = window.innerWidth * (0.14 + Math.random() * 0.72);
        const ry = window.innerHeight * (0.14 + Math.random() * 0.32);
        stage?.launchRocket(rx, ry, Math.random() > 0.78 ? "heart" : "auto");
      }, 1900);
    };

    const paintCountdownBeat = (n) => {
      if (cdNum) cdNum.textContent = String(n);
      if (cdWhisper) cdWhisper.textContent = COUNTDOWN_WHISPERS[n] || "准备迎接崭新的 2027…";
      if (cdRing) {
        cdRing.classList.remove("is-tick");
        void cdRing.offsetWidth;
        cdRing.classList.add("is-tick");
      }
      audio.playTick(n);
      if (n <= 3 && openState) {
        const rx = window.innerWidth * (n === 3 ? 0.24 : n === 2 ? 0.76 : 0.5);
        const ry = window.innerHeight * 0.30;
        stage?.launchRocket(rx, ry, "willow", "champagne");
      }
    };

    const openPreview = (seconds = 5) => {
      clearGalaTimers();
      enterStage();
      if (tagEl) tagEl.textContent = "PREVIEW · 2026 → 2027 零点跨年盛典预演";
      if (celBox) celBox.hidden = true;
      if (cdBox) cdBox.hidden = false;

      let rem = Math.max(1, Math.min(10, seconds));
      paintCountdownBeat(rem);
      cdInterval = setInterval(() => {
        rem--;
        if (rem <= 0) triggerZeroHourSymphony();
        else paintCountdownBeat(rem);
      }, 1000);
    };

    const openLiveCountdown = () => {
      clearGalaTimers();
      enterStage();
      if (tagEl) tagEl.textContent = "LIVE · BEIJING TIME 23:59 → 00:00";
      if (celBox) celBox.hidden = true;
      if (cdBox) cdBox.hidden = false;

      let lastSec = -1;
      const syncLive = () => {
        const diff = NEW_YEAR_2027_UTC_MS - Date.now();
        if (diff <= 0) {
          triggerZeroHourSymphony();
          return;
        }
        const sec = Math.max(1, Math.min(10, Math.ceil(diff / 1000)));
        if (sec !== lastSec) {
          lastSec = sec;
          paintCountdownBeat(sec);
        }
      };
      syncLive();
      cdInterval = setInterval(syncLive, 120);
    };

    const openCelebrationDirect = () => {
      clearGalaTimers();
      enterStage();
      triggerZeroHourSymphony();
    };

    const close = () => {
      clearGalaTimers();
      openState = false;
      overlay.classList.remove("is-visible");
      document.body.classList.remove("is-gala-open");
      state.starfield?.resume?.();
      setTimeout(() => {
        if (!openState) {
          overlay.hidden = true;
          stage?.stop();
        }
      }, 480);
    };

    $("m26-gala-close-btn")?.addEventListener("click", close);
    soundBtn?.addEventListener("click", () => {
      const next = !audio.isEnabled();
      audio.setEnabled(next);
      if (!next) state.soundtrack?.stop();
      else state.soundtrack?.ensurePlayingForGala();
      soundBtn.setAttribute("aria-pressed", String(next));
      soundBtn.textContent = next ? "♪ 烟花配乐：开" : "♪ 烟花配乐：静音";
    });
    $("m26-gala-salvo-btn")?.addEventListener("click", () => stage?.launchSymphony());
    $("m26-gala-heart-btn")?.addEventListener("click", () => stage?.launchHeartAndWillow());
    $("m26-gala-replay-btn")?.addEventListener("click", () => openPreview(10));
    $("m26-gala-vow-btn")?.addEventListener("click", () => {
      close();
      setTimeout(() => {
        $("m26-vow-form")?.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth", block: "center" });
        $("m26-vow-input")?.focus();
      }, 500);
    });

    return {
      isOpen: () => openState,
      openPreview,
      openLiveCountdown,
      openCelebrationDirect,
      close
    };
  }

  /* ==================== INIT ==================== */
  setupEditionAndChrome();
  bootAll();
})();
