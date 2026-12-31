/**
 * 2026 — 2027 Archival Monograph (With Nana / 千里暖居 · 栖光)
 * Editorial scrollytelling engine hydrated dynamically from authenticated Cottage APIs.
 * Zero private data or PII is embedded in static source.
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

  const MONTH_LABELS = [
    "01", "02", "03", "04", "05", "06",
    "07", "08", "09", "10", "11", "12"
  ];
  const MONTH_CN = [
    "一月", "二月", "三月", "四月", "五月", "六月",
    "七月", "八月", "九月", "十月", "十一月", "十二月"
  ];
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

  const TRANSPORT_LABELS = {
    train: "高铁",
    flight: "航班",
    car: "自驾",
    ship: "航船"
  };

  const LETTER_KIND_LABELS = {
    open_when: "情绪锦囊",
    capsule: "时间胶囊",
    love_note: "私密情书"
  };

  const state = {
    boot: null,
    music: null,
    gym: null,
    photosScope: [],
    photosIsFallback: false,
    reunionsScope: [],
    reunionsIsFallback: false,
    lettersScope: [],
    promptsScope: [],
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
    midnightCelebrated: false,
    toastTimer: null,
    fireworks: null,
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
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#211B17"/>
          <stop offset="100%" stop-color="#130F0D"/>
        </linearGradient>
      </defs>
      <rect width="800" height="1000" fill="url(#g)"/>
      <rect x="44" y="44" width="712" height="912" fill="none" stroke="#CFA363" stroke-opacity="0.38" stroke-width="1.5"/>
      <rect x="60" y="60" width="680" height="880" fill="none" stroke="#CFA363" stroke-opacity="0.18" stroke-width="1"/>
      <circle cx="400" cy="430" r="140" fill="none" stroke="#CFA363" stroke-opacity="0.28" stroke-width="1"/>
      <text x="400" y="416" text-anchor="middle" fill="#CFA363" font-family="Georgia,serif" font-size="24" letter-spacing="8">ARCHIVE</text>
      <text x="400" y="470" text-anchor="middle" fill="#FAF4EA" font-family="Georgia,serif" font-size="68" font-style="italic">2026</text>
      <text x="400" y="640" text-anchor="middle" fill="#EDE4D6" font-family="serif" font-size="26" letter-spacing="6">${safeCity}</text>
      <text x="400" y="690" text-anchor="middle" fill="#A99B8A" font-family="monospace" font-size="18" letter-spacing="4">${safeDate}</text>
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

  /* ==================== EDITION TOGGLE & MODERN WEB GUIDANCE FALLBACKS ==================== */
  function applyEdition(ed) {
    const next = ed === "linen" ? "linen" : "candle";
    document.documentElement.dataset.edition = next;
    try {
      localStorage.setItem("m26-edition", next);
    } catch {}
    const meta = $("m26-theme-color");
    if (meta) meta.setAttribute("content", next === "linen" ? "#F7F2E8" : "#110E0C");
    const lbl = $("m26-edition-label");
    if (lbl) lbl.textContent = next === "linen" ? "烛夜金箔" : "暖宣纸版";
  }

  function setupEditionAndChrome() {
    applyEdition(document.documentElement.dataset.edition || "candle");

    const edBtn = $("m26-edition-btn");
    if (edBtn) {
      edBtn.addEventListener("click", () => {
        const cur = document.documentElement.dataset.edition === "linen" ? "linen" : "candle";
        const next = cur === "linen" ? "candle" : "linen";
        applyEdition(next);
        showToast(next === "linen" ? "已切换为暖宣纸印刷版" : "已切换为深夜烛光金箔版");
      });
    }

    const masthead = $("m26-masthead");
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

    // Fetch supplementary Cloud Vinyl playlist & Gym 2026 logs in parallel (non-blocking fault-tolerant)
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
    if (gate) gate.hidden = true;
    if (book) book.hidden = false;
    hideLoader();

    // Start subtle atmospheric canvases after paint
    if (!REDUCED_MOTION) {
      state.starfield = createStarfield($("m26-star-canvas"));
      state.fireworks = createFireworksController($("m26-fw-canvas"), $("sec-2027"));
    }
    startCountdowns();
  }

  /* ==================== DATA SCOPING (2026 PRIMARY + GRACEFUL FALLBACK) ==================== */
  function deriveScopes() {
    const boot = state.boot || {};
    const viewerRole = boot.viewer?.role || "him";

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

    // Strict spoiler safety: never leak locked future capsules or unopened letters written by partner
    const readableLetters = (boot.letters || []).filter(
      (l) => l && !l.isLocked && String(l.body || "").trim() && (l.isOpened || l.author === viewerRole)
    );
    const letters2026 = readableLetters.filter((l) => getYear(l.createdAt || l.openedAt) === TARGET_YEAR);
    state.lettersScope = letters2026.length > 0 ? letters2026 : readableLetters;

    // Strict blind Q&A safety: only display prompts answered by BOTH partners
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

    // Fallback to compact gymSummary embedded in Cottage bootstrap
    const gs = state.boot?.gymSummary;
    const himW = Number(gs?.him?.weekSessions || gs?.him?.totalSessions || 0);
    const herW = Number(gs?.her?.weekSessions || gs?.her?.totalSessions || 0);
    const mins = Number(gs?.him?.weekMins || 0) + Number(gs?.her?.weekMins || 0);
    return {
      sessions: himW + herW,
      totalMins: Math.round(mins),
      totalKcal: 0,
      himCount: himW,
      herCount: herW,
      isYearScoped: true
    };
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
    renderChapterMeasure();
    renderChapterAtlas();
    renderChapterPhotos();
    renderChapterWords();
    renderChapterCottage();
    renderChapter2027();
    bindDialogsAndForms();
  }

  /* ==================== PROLOGUE · THE COVER ==================== */
  function renderCover() {
    const profile = state.boot?.profile || {};
    const himName = profile.him?.name || "振国";
    const herName = profile.her?.name || "娜娜";
    const himCity = normalizeCityName(profile.him?.city || "上海");
    const herCity = normalizeCityName(profile.her?.city || "太原");

    const routeEl = $("m26-cover-route");
    if (routeEl) routeEl.textContent = `${himCity} ⇄ ${herCity} · ${Number(profile.distanceKm || 1089).toLocaleString()} KM`;

    const namesEl = $("m26-cover-names");
    if (namesEl) namesEl.textContent = `${himName} 与 ${herName} 的岁末典藏`;

    const daysTogether = calcDaysTogether(profile.startDate);
    const leadEl = $("m26-cover-lead");
    if (leadEl) {
      const photoCount = state.photosScope.length;
      const reuCount = state.reunionsScope.length;
      if (daysTogether > 0 && photoCount > 0) {
        leadEl.textContent = `相伴第 ${daysTogether.toLocaleString()} 天，跨越${himCity}与${herCity}，把 ${photoCount} 帧定格与 ${reuCount} 次山海相聚，悉数收进同一盏暖灯下。`;
      } else {
        leadEl.textContent = `跨越${himCity}与${herCity}的这一年，每一张车票、每一帧底片与每一句晚安，都在替时间证明我们从未走远。`;
      }
    }

    // Select hero cover print: starred 2026 photo first, else newest 2026 photo
    const coverPhoto =
      state.photosScope.find((p) => p.isStarred) ||
      state.photosScope[0] ||
      null;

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
        frameEl.onclick = () => openPhotoLightbox([coverPhoto, ...state.photosScope.filter((x) => x.id !== coverPhoto.id)], 0);
      }
      // Silently upgrade cover print to full resolution after first paint
      fetchFullPhoto(coverPhoto.id).then((full) => {
        if (full?.imageData && imgEl.isConnected) {
          imgEl.src = full.imageData;
        }
      });
    } else if (imgEl) {
      imgEl.src = makeFallbackPrintDataUrl(`${himCity} ⇄ ${herCity}`, "DEC 31, 2026");
      if (capDate) capDate.textContent = "DEC 31, 2026";
      if (capText) capText.textContent = "ARCHIVE PLATE · 2026 — 2027";
    }
  }

  /* ==================== CHAPTER I · THE MEASURE OF 2026 ==================== */
  function renderChapterMeasure() {
    const boot = state.boot || {};
    const profile = boot.profile || {};
    const himName = profile.him?.name || "振国";
    const herName = profile.her?.name || "娜娜";

    const daysTogether = calcDaysTogether(profile.startDate);
    const totalKm = state.reunionsScope.reduce((sum, r) => sum + (Number(r.distanceKm) || 0), 0);
    const { cities } = collectVisitedCities();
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
        num: daysTogether > 0 ? daysTogether.toLocaleString() : "365",
        unit: "天",
        label: "并肩走过的日子",
        sub: profile.startDate ? `始于 ${formatArchivalDate(profile.startDate)}，岁岁常安` : "这一年的每个日夜，皆有回响"
      },
      {
        num: state.photosScope.length.toLocaleString(),
        unit: "帧",
        label: state.photosIsFallback ? "影壁珍藏底片" : "2026 光影底片",
        sub: backNoteCount > 0 ? `其中 ${backNoteCount} 张背面留有双人手记` : "把日常光线都仔细妥帖保存"
      },
      {
        num: totalKm > 0 ? totalKm.toLocaleString() : Number(profile.distanceKm || 1089).toLocaleString(),
        unit: "km",
        label: state.reunionsIsFallback ? "累计奔赴里程" : "2026 奔赴里程",
        sub: `${state.reunionsScope.length} 次山海相聚 · ${cities.length} 座点亮城市`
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

    // 12-Month Rhythm Barcode (clickable to jump & filter contact sheet)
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

    const totalKm = state.reunionsScope.reduce((sum, r) => sum + (Number(r.distanceKm) || 0), 0);
    const kmEl = $("m26-reunion-total-km");
    if (kmEl) {
      kmEl.textContent = `${state.reunionsScope.length} JOURNEYS · ${totalKm.toLocaleString()} KM`;
    }

    // City Index Pills (click to jump & filter contact sheet by city)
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
            showToast(`${cityName} 尚未上传 2026 底片，待下次补拍一帧`);
            return;
          }
          applyContactFilter({ type: "city", value: cityName, label: `${cityName}底片` });
          $("sec-contact")?.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth" });
        });
      });
    }

    // Reunion Boarding-Pass List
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

    // Render SVG China Cartography from ../vendor/china-provinces.json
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

    const litProvinces = new Set(
      cities.map((c) => normalizeProvinceKey(c.province)).filter(Boolean)
    );

    const parts = [];

    // Subtle cartographic graticule
    parts.push('<g opacity="0.22" stroke="currentColor" stroke-width="0.5">');
    for (let x = 80; x < W; x += 80) {
      parts.push(`<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke-dasharray="2 6"/>`);
    }
    for (let y = 78; y < H; y += 78) {
      parts.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke-dasharray="2 6"/>`);
    }
    parts.push("</g>");

    // China province polygons (base layer + softly tinted visited layer)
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
        if (g.type === "Polygon") {
          d = (g.coordinates || []).map(ringToPath).join("");
        } else if (g.type === "MultiPolygon") {
          d = (g.coordinates || []).map((poly) => (poly || []).map(ringToPath).join("")).join("");
        }
        if (!d) return;
        const pk = normalizeProvinceKey(feat?.properties?.name || "");
        if (pk && litProvinces.has(pk)) {
          litPaths.push(`<path class="m26-map-prov is-lit" d="${d}"/>`);
        } else {
          basePaths.push(`<path class="m26-map-prov" d="${d}"/>`);
        }
      });
      parts.push(`<g>${basePaths.join("")}${litPaths.join("")}</g>`);
    }

    // Geodesic Bézier travel arcs (main twin-city arc + secondary city arcs)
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
      if (anchor) {
        arcSvg.push(`<path class="m26-map-arc" d="${arcPath(anchor, c, 0.18)}"/>`);
      }
    });
    parts.push(`<g>${arcSvg.join("")}</g>`);

    // City beacons with simple collision-avoidance label nudging
    const placedLabels = [];
    const nodeSvg = [];
    cnCities.slice(0, 18).forEach((c) => {
      const [x, y] = project(c.lat, c.lon);
      const r = c.isHome ? 5.2 : 3.6;
      const ringR = c.isHome ? 11.5 : 7.5;
      nodeSvg.push(`<circle class="m26-map-dot-ring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${ringR}"/>`);
      nodeSvg.push(`<circle class="m26-map-dot${c.isHome ? " is-home" : ""}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}"/>`);

      // Check label placement around beacon
      const offsets = [
        [10, 4],
        [-34, 4],
        [8, -11],
        [8, 16],
        [-36, -11]
      ];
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
    // Rank photos by emotional richness (starred + back notes + caption) while preserving chronological spread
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
      if (top[i + 1]) {
        pairs.push([top[i], top[i + 1]]);
      } else if (pairs.length === 0) {
        pairs.push([top[i], null]);
      }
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
    if (noteCount > 0) {
      buttons.push({ type: "noted", value: "noted", label: `背面有手记 (${noteCount})` });
    }

    if (state.contactFilter.type === "month" || state.contactFilter.type === "city") {
      buttons.push({ ...state.contactFilter });
    }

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
          <figure class="m26-frame-item" data-idx="${idx}">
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
      item.addEventListener("click", () => {
        openPhotoLightbox(filtered, Number(item.dataset.idx) || 0);
      });
    });

    if (moreWrap) {
      const remain = filtered.length - slice.length;
      moreWrap.hidden = remain <= 0;
      const moreBtn = $("m26-contact-more-btn");
      if (moreBtn && remain > 0) {
        moreBtn.textContent = `展开其余 ${remain} 张底片`;
      }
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

    // Panel 1: Nuomi & Doubao
    const petRows = pets.length
      ? pets
          .map((p) => {
            const breed = BREED_LABELS[p.breed] || (p.species === "dog" ? "小狗" : "小猫");
            return `<li><span>${esc(p.name)}（${esc(breed)} · ${esc(p.stage || "守屋搭档")}）</span><em>Lv.${Number(p.level || 1)} · 亲密 ${Number(p.affection || 80)}%</em></li>`;
          })
          .join("")
      : `<li><span>糯米 & 豆包</span><em>正在暖灯下打盹</em></li>`;
    const recentLog = (boot.petLogs || [])[0]?.message || "两只小毛孩这一年一直守着客厅壁炉，等你们推门回家。";

    // Panel 2: Cottage Rituals & Vinyl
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
    if (rugFund > 0) {
      ritualRows.push(`<li><span>地毯小金库归公</span><em>¥${rugFund.toFixed(0)}</em></li>`);
    }

    // Panel 3: Kinetic Room 2026 Duo Workouts
    const gymRows = [
      `<li><span>${gymStats.isYearScoped ? "2026 累计训练" : "累计训练打卡"}</span><em>${gymStats.sessions} 次</em></li>`,
      `<li><span>总计挥汗时长</span><em>${gymStats.totalMins.toLocaleString()} min</em></li>`,
      `<li><span>${esc(himName)} / ${esc(herName)} 打卡</span><em>${gymStats.himCount} · ${gymStats.herCount}</em></li>`
    ];
    if (gymStats.totalKcal > 0) {
      gymRows.push(`<li><span>共同燃烧热量</span><em>${gymStats.totalKcal.toLocaleString()} kcal</em></li>`);
    }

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

    const authorEl = $("m26-vow-author");
    if (authorEl) authorEl.textContent = `落款 · ${myName}`;

    const inputEl = $("m26-vow-input");
    if (inputEl) {
      inputEl.placeholder = `写下想和${partnerName}在 ${NEXT_YEAR} 年一起完成的第一件事，或一句跨年悄悄话…`;
    }

    const colMeta = $("m26-colophon-meta");
    if (colMeta) {
      colMeta.textContent = `EDITION 2026 → 2027 · ${himName} & ${herName} · PRIVATE ARCHIVE`;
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
    // Prioritize 2027 vows & newest unfinished wishes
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

  /* ==================== LIVE BEIJING-TIME COUNTDOWN TO 2027 ==================== */
  function startCountdowns() {
    const tick = () => {
      const diffMs = NEW_YEAR_2027_UTC_MS - Date.now();
      const coverLbl = $("m26-cd-label");
      const coverClk = $("m26-cd-clock");
      const finKicker = $("m26-ft-kicker");
      const hEl = $("m26-cd-h");
      const mEl = $("m26-cd-m");
      const sEl = $("m26-cd-s");

      if (diffMs <= 0) {
        if (coverLbl) coverLbl.textContent = "2027 新岁已至 · HAPPY NEW YEAR";
        if (coverClk) coverClk.textContent = "2027 · 01 · 01";
        if (finKicker) finKicker.textContent = "HAPPY NEW YEAR 2027 · 新岁共启";
        if (hEl) hEl.textContent = "20";
        if (mEl) mEl.textContent = "27";
        if (sEl) sEl.textContent = "✦";
        if (!state.midnightCelebrated) {
          state.midnightCelebrated = true;
          state.fireworks?.launchVolley(5);
        }
        return;
      }

      const totalSec = Math.floor(diffMs / 1000);
      const hrs = Math.floor(totalSec / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      const secs = totalSec % 60;
      const pad = (n) => String(n).padStart(2, "0");

      if (coverClk) coverClk.textContent = `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
      if (hEl) hEl.textContent = pad(hrs);
      if (mEl) mEl.textContent = pad(mins);
      if (sEl) sEl.textContent = pad(secs);
    };

    tick();
    clearInterval(state.countdownTimer);
    state.countdownTimer = setInterval(tick, 1000);
  }

  /* ==================== PHOTO LIGHTBOX & LETTER DIALOG ==================== */
  async function fetchFullPhoto(id) {
    if (!id) return null;
    if (state.fullImageCache.has(id)) return state.fullImageCache.get(id);
    const res = await fetchJsonSafe(`${API_BASE}/photos/${encodeURIComponent(id)}`);
    if (res.ok && res.data?.photo) {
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
      if (hasHim) {
        blocks.push(`<div class="m26-back-note-entry"><strong>${esc(himName)}的手记</strong><p>${esc(photo.backNoteHim)}</p></div>`);
      }
      if (hasHer) {
        blocks.push(`<div class="m26-back-note-entry"><strong>${esc(herName)}的手记</strong><p>${esc(photo.backNoteHer)}</p></div>`);
      }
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
          if (full?.imageData && active && active.id === currentId) {
            img.src = full.imageData;
          }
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
    if (meta) {
      meta.textContent = `${LETTER_KIND_LABELS[letter.kind] || "火漆信笺"} · ${fromName} → ${toName} · ${formatArchivalDate(letter.createdAt)}`;
    }
    if (title) title.textContent = letter.title || "致最爱的人";
    if (body) body.textContent = letter.body || "";
    if (!dialog.open) dialog.showModal();
  }

  function bindDialogsAndForms() {
    const lb = $("m26-lightbox");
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

    document.addEventListener("keydown", (e) => {
      if (!lb || !lb.open) return;
      if (e.key === "ArrowLeft") $("m26-lb-prev")?.click();
      else if (e.key === "ArrowRight") $("m26-lb-next")?.click();
    });

    const ld = $("m26-letter-dialog");
    $("m26-ld-close")?.addEventListener("click", () => ld?.close());

    $("m26-launch-fw-btn")?.addEventListener("click", () => {
      state.fireworks?.launchVolley(3);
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
        state.fireworks?.launchVolley(4);
        showToast("✦ 已盖上火漆，封入 2027 并同步至小屋愿望口袋");
      });
    }
  }

  /* ==================== COTTAGE CLOUD VINYL SOUNDTRACK ==================== */
  function initSoundtrack() {
    const tracks = Array.isArray(state.music?.tracks) ? state.music.tracks : [];
    const btn = $("m26-music-btn");
    if (!btn || !tracks.length) return;

    state.musicTracks = tracks;
    const savedId = state.music?.prefs?.trackId || "";
    const favs = Array.isArray(state.music?.prefs?.favorites) ? state.music.prefs.favorites : [];
    let startIdx = tracks.findIndex((t) => t.id === savedId);
    if (startIdx < 0 && favs.length) {
      startIdx = tracks.findIndex((t) => favs.includes(t.id));
    }
    state.musicTrackIdx = startIdx >= 0 ? startIdx : 0;

    btn.hidden = false;
    const labelEl = $("m26-music-label");
    const updateLabel = () => {
      const tr = state.musicTracks[state.musicTrackIdx];
      const shortName = String(tr?.title || "黑胶配乐").replace(/\.(mp3|m4a|flac|wav)$/i, "").slice(0, 12);
      if (labelEl) labelEl.textContent = state.musicPlaying ? shortName : "黑胶配乐";
      btn.classList.toggle("is-playing", state.musicPlaying);
    };
    updateLabel();

    btn.addEventListener("click", async () => {
      if (!state.audio) {
        state.audio = new Audio();
        state.audio.volume = 0.32;
        state.audio.addEventListener("ended", () => {
          state.musicTrackIdx = (state.musicTrackIdx + 1) % state.musicTracks.length;
          playCurrentTrack();
        });
      }
      if (state.musicPlaying) {
        state.audio.pause();
        state.musicPlaying = false;
        updateLabel();
        return;
      }
      await playCurrentTrack();
    });

    async function playCurrentTrack() {
      const tr = state.musicTracks[state.musicTrackIdx];
      if (!tr || !state.audio) return;
      const url = `${API_BASE}/music/${encodeURIComponent(tr.id)}/stream`;
      if (state.audio.src !== new URL(url, location.origin).href) {
        state.audio.src = url;
      }
      try {
        await state.audio.play();
        state.musicPlaying = true;
        updateLabel();
        showToast(`♪ 正在播放客厅黑胶 · ${tr.title || "配乐"}`);
      } catch {
        state.musicPlaying = false;
        updateLabel();
        showToast("音频加载受限，请轻触重试");
      }
    }
  }

  /* ==================== SUBTLE CHAMPAGNE STARFIELD (COVER) ==================== */
  function createStarfield(canvas) {
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let rafId = 0;
    let active = true;
    const stars = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars.length = 0;
      const count = Math.min(72, Math.max(28, Math.round((w * h) / 22000)));
      for (let i = 0; i < count; i++) {
        stars.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 0.6 + Math.random() * 1.35,
          phase: Math.random() * Math.PI * 2,
          speed: 0.008 + Math.random() * 0.014,
          warm: Math.random() > 0.35
        });
      }
    };

    const draw = () => {
      if (!active) {
        rafId = 0;
        return;
      }
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        s.phase += s.speed;
        const alpha = 0.14 + (Math.sin(s.phase) + 1) * 0.24;
        ctx.fillStyle = s.warm ? `rgba(218, 178, 114, ${alpha.toFixed(3)})` : `rgba(250, 240, 224, ${(alpha * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      rafId = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", () => {
      active = !document.hidden;
      if (active && !rafId) rafId = requestAnimationFrame(draw);
    });
    rafId = requestAnimationFrame(draw);
    return { stop: () => { active = false; cancelAnimationFrame(rafId); } };
  }

  /* ==================== REFINED HANABI CHAMPAGNE FIREWORKS (FINALE) ==================== */
  function createFireworksController(canvas, sectionEl) {
    if (!canvas || !sectionEl) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const PALETTE = [
      [226, 188, 122], // Champagne gold
      [246, 224, 182], // Ivory spark
      [204, 108, 86],  // Vermilion wax
      [212, 166, 102]  // Warm brass
    ];

    let w = 0;
    let h = 0;
    let dpr = 1;
    let rafId = 0;
    const particles = [];

    const resize = () => {
      const rect = sectionEl.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const spawnBurst = (x, y) => {
      const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
      const count = 42;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speed = 1.2 + Math.random() * 3.4;
        particles.push({
          x,
          y,
          px: x,
          py: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.01,
          color
        });
      }
      if (!rafId) rafId = requestAnimationFrame(step);
    };

    const step = () => {
      ctx.clearRect(0, 0, w, h);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.px = p.x;
        p.py = p.y;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 0.036;
        p.alpha -= p.decay;
        if (p.alpha <= 0.02) {
          particles.splice(i, 1);
          continue;
        }
        const [r, g, b] = p.color;
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(p.alpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      if (particles.length > 0 && !document.hidden) {
        rafId = requestAnimationFrame(step);
      } else {
        rafId = 0;
        if (particles.length === 0) ctx.clearRect(0, 0, w, h);
      }
    };

    const launchVolley = (count = 3) => {
      resize();
      for (let i = 0; i < count; i++) {
        setTimeout(() => {
          const rx = w * (0.2 + Math.random() * 0.6);
          const ry = h * (0.12 + Math.random() * 0.32);
          spawnBurst(rx, ry);
        }, i * 260);
      }
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });

    // Click anywhere on finale backdrop to bloom hanabi sparks
    sectionEl.addEventListener("click", (e) => {
      if (e.target.closest("button, a, form, textarea, input")) return;
      const rect = sectionEl.getBoundingClientRect();
      spawnBurst(e.clientX - rect.left, e.clientY - rect.top);
    });

    // Gentle celebratory welcome burst when user first scrolls into Chapter VI
    if ("IntersectionObserver" in window) {
      let greeted = false;
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && !greeted) {
              greeted = true;
              launchVolley(2);
              io.disconnect();
            }
          });
        },
        { threshold: 0.25 }
      );
      io.observe(sectionEl);
    }

    return { launchVolley, spawnBurst };
  }

  /* ==================== INIT ==================== */
  setupEditionAndChrome();
  bootAll();
})();
