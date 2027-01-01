/**
 * Warm Study Freeform Literary Diary Engine (案头日记)
 * Implements all 10 tactile features cleanly on top of window.StudyDiaryBridge:
 *  1. 3 paper textures (素宣 / 信笺 / 方格) + Typewriter Center-Focus Mode
 *  2. Multi-entry per day + /now live timestamp fragment stream
 *  3. 3-line anti-streak-break quick mode (三行速写)
 *  4. Auto Chinese lunar / 24 solar terms + weather / location / BGM letterhead
 *  5. Canvas WebP Polaroid tape stickers (auto EXIF strip, max 4) + Photo Wall
 *  6. 6 Traditional Chinese Mood Pigments + Watercolor Wash + Mood Climate Tapestry
 *  7. Zero-trace Burn-After-Writing (树洞焚毁纸) with Canvas ember particle animation
 *  8. Zero-knowledge Browser AES-256-GCM Wax-Seal Lock (火漆加锁)
 *  9. On-This-Day Vintage Postcard (那年今日)
 * 10. Cross-Study Bridges (→ 知识卡 / → 今日微光) + Printable Bound Diary Book (PDF)
 */
(function () {
  "use strict";

  const MOOD_PALETTE = [
    { id: "tianqing", name: "天青", mood: "澄明", hex: "#5F8FA0", wash: "rgba(95, 143, 160, 0.16)" },
    { id: "ehuang", name: "鹅黄", mood: "明朗", hex: "#D4AA4C", wash: "rgba(212, 170, 76, 0.17)" },
    { id: "nuanzhe", name: "暖赭", mood: "踏实", hex: "#C2774B", wash: "rgba(194, 119, 75, 0.16)" },
    { id: "songyan", name: "松烟", mood: "沉静", hex: "#647B6F", wash: "rgba(100, 123, 111, 0.16)" },
    { id: "muhui", name: "暮灰", mood: "微倦", hex: "#8B817C", wash: "rgba(139, 129, 124, 0.15)" },
    { id: "jianghong", name: "绛红", mood: "炽热", hex: "#B8524B", wash: "rgba(184, 82, 75, 0.16)" }
  ];

  const MOOD_MAP = Object.fromEntries(MOOD_PALETTE.map((m) => [m.id, m]));

  const LUNAR_DAYS = [
    "", "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
    "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
    "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十"
  ];

  // Approximate 24 Solar Terms [month, day, name]
  const SOLAR_TERMS = [
    [1, 5, "小寒"], [1, 20, "大寒"], [2, 4, "立春"], [2, 19, "雨水"],
    [3, 5, "惊蛰"], [3, 20, "春分"], [4, 5, "清明"], [4, 20, "谷雨"],
    [5, 5, "立夏"], [5, 21, "小满"], [6, 5, "芒种"], [6, 21, "夏至"],
    [7, 7, "小暑"], [7, 23, "大暑"], [8, 7, "立秋"], [8, 23, "处暑"],
    [9, 7, "白露"], [9, 23, "秋分"], [10, 8, "寒露"], [10, 23, "霜降"],
    [11, 7, "立冬"], [11, 22, "小雪"], [12, 7, "大雪"], [12, 22, "冬至"]
  ];

  const AFTERGLOW_QUOTES = [
    "情绪已随火星青烟散去，此刻的案头重新变得轻盈安静。",
    "所有说出口的疲惫都已化作微尘，今夜只留晚风与好梦。",
    "不必强迫自己永远稳重，倒空之后，明天又是清澈的一页。",
    "炭火熄灭，心事归零。泡一杯温水，轻轻抱一抱此刻的自己。"
  ];

  const DRAFT_KEY_PREFIX = "study-diary-draft-v1:";

  const DIARY_CONSTRAINTS = Object.freeze({
    MAX_PHOTOS: 4,
    MAX_PHOTO_SIDE_PX: 1200,
    MAX_BACKNOTE_CHARS: 260,
    DRAFT_DEBOUNCE_MS: 400,
    AUTOSAVE_DEBOUNCE_MS: 2400,
    BACKNOTE_DEBOUNCE_MS: 320,
    E2EE_IDLE_RELOCK_MS: 15 * 60 * 1000
  });

  const dState = {
    subTab: "write", // write | archive
    archiveMode: "list", // list | photos
    archiveFilter: "all",
    archiveSearch: "",
    selectedDate: "",
    activeDiaryId: null, // null = creating a brand new page for selectedDate
    typewriterMode: false,
    // Working editor model
    paperStyle: "xuan",
    moodColor: "tianqing",
    moodLabel: "澄明",
    isThreeLine: false,
    isStarred: false,
    isLocked: false,
    photos: [],
    // In-memory unlocked plaintexts keyed by diaryId (cleared on page reload / veil / idle / logout)
    unlockedCache: new Map(),
    // Cached PIN per unlocked diaryId so user can re-lock smoothly if desired
    unlockedPins: new Map(),
    lockModalMode: "lock", // lock | unlock
    lockTargetId: null,
    isDirty: false,
    isSaving: false,
    inFlightSavePromise: null,
    autoSaveTimer: null,
    draftSaveTimer: null,
    e2eeRelockTimer: null,
    dirtySeq: 0,
    postcardExpanded: false
  };

  const $ = (id) => document.getElementById(id);

  function bridge() {
    return window.StudyDiaryBridge;
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function sanitizeImageDataUrl(url) {
    const raw = String(url || "").trim();
    if (!/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(raw)) return "";
    return raw;
  }

  function isCurrentDiaryEncrypted() {
    const current = dState.activeDiaryId ? getDiaries().find((d) => d.id === dState.activeDiaryId) : null;
    return Boolean(dState.isLocked || current?.isLocked);
  }

  function getTodayStr() {
    return bridge()?.getStudyClockNow?.().dateStr || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function shiftDate(dateStr, deltaDays) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    return dt.toISOString().slice(0, 10);
  }

  function formatCnDate(dateStr) {
    const [y, m, d] = (dateStr || getTodayStr()).split("-").map(Number);
    const wd = ["日", "一", "二", "三", "四", "五", "六"][new Date(y, m - 1, d).getDay()];
    return `${y} 年 ${m} 月 ${d} 日 · 星期${wd}`;
  }

  const CHINESE_LUNAR_FMT = (() => {
    try {
      return new Intl.DateTimeFormat("zh-CN-u-ca-chinese", {
        timeZone: "Asia/Shanghai",
        year: "numeric",
        month: "long",
        day: "numeric"
      });
    } catch {
      return null;
    }
  })();
  const lunarSolarCache = new Map();

  function getLunarAndSolar(dateStr) {
    const key = dateStr || getTodayStr();
    if (lunarSolarCache.has(key)) return lunarSolarCache.get(key);
    try {
      if (!CHINESE_LUNAR_FMT) return "";
      const [y, m, d] = key.split("-").map(Number);
      // 04:00 UTC === 12:00 Asia/Shanghai noon, immune to local browser timezone/DST shifts
      const dt = new Date(Date.UTC(y, m - 1, d, 4, 0, 0));
      const raw = CHINESE_LUNAR_FMT.format(dt);
      // Format like "2026丙午年十月23" or "2026丙午年闰六月4"
      const match = raw.match(/([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]年)(闰?[^0-9]+)(\d+)/);
      let lunar = raw;
      if (match) {
        const dayNum = Number(match[3]);
        lunar = `${match[1]}${match[2]}${LUNAR_DAYS[dayNum] || match[3]}`;
      }
      // Find nearest solar term using UTC midnight day-of-year (zero DST drift)
      let termText = "";
      const jan1 = Date.UTC(y, 0, 1);
      const dayOfYear = Math.floor((Date.UTC(y, m - 1, d) - jan1) / 86400000);
      for (const [tm, td, tname] of SOLAR_TERMS) {
        const termDoy = Math.floor((Date.UTC(y, tm - 1, td) - jan1) / 86400000);
        const diff = dayOfYear - termDoy;
        if (diff === 0) {
          termText = `今日${tname}`;
          break;
        }
        if (diff > 0 && diff <= 3) {
          termText = `${tname}后`;
          break;
        }
        if (diff < 0 && diff >= -2) {
          termText = `${tname}前夕`;
          break;
        }
      }
      const res = termText ? `${lunar} · ${termText}` : lunar;
      if (lunarSolarCache.size > 400) lunarSolarCache.clear();
      lunarSolarCache.set(key, res);
      return res;
    } catch {
      return "";
    }
  }

  /* ======================== WEB CRYPTO AES-256-GCM ZERO-KNOWLEDGE LOCK ======================== */
  function bytesToBase64(bytes) {
    const CHUNK = 0x8000;
    const parts = [];
    for (let i = 0; i < bytes.length; i += CHUNK) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + CHUNK, bytes.length))));
    }
    return btoa(parts.join(""));
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveAesKey(pin, saltBytes) {
    const enc = new TextEncoder();
    const keyMat = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: saltBytes, iterations: 120000, hash: "SHA-256" },
      keyMat,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptDiaryPayload(pin, payloadObj) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(pin, salt);
    const plaintext = new TextEncoder().encode(JSON.stringify(payloadObj));
    const cipherBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
    return {
      v: 1,
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ct: bytesToBase64(new Uint8Array(cipherBuf))
    };
  }

  async function decryptDiaryPayload(pin, blob) {
    if (!blob || !blob.salt || !blob.iv || !blob.ct) throw new Error("密文格式无效");
    const salt = base64ToBytes(blob.salt);
    const iv = base64ToBytes(blob.iv);
    const ct = base64ToBytes(blob.ct);
    const key = await deriveAesKey(pin, salt);
    const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }

  /* ======================== POLAROID CANVAS WEBP COMPRESSOR ======================== */
  function compressImageToPolaroid(file) {
    return new Promise((resolve, reject) => {
      const objUrl = URL.createObjectURL(file);
      const img = new Image();
      const cleanup = () => {
        try { URL.revokeObjectURL(objUrl); } catch {}
      };
      img.onerror = () => {
        cleanup();
        reject(new Error("图片解码失败"));
      };
      img.onload = () => {
        try {
          const maxSide = DIARY_CONSTRAINTS.MAX_PHOTO_SIDE_PX;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxSide || h > maxSide) {
            if (w >= h) {
              h = Math.round((h * maxSide) / w);
              w = maxSide;
            } else {
              w = Math.round((w * maxSide) / h);
              h = maxSide;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h); // Canvas redraw automatically strips all EXIF GPS/device metadata

          let dataUrl = canvas.toDataURL("image/webp", 0.78);
          if (!dataUrl.startsWith("data:image/webp")) {
            dataUrl = canvas.toDataURL("image/jpeg", 0.8);
          }
          if (dataUrl.length > 360000) {
            dataUrl = canvas.toDataURL("image/jpeg", 0.62);
          }
          // Release offscreen canvas backing store immediately
          canvas.width = 0;
          canvas.height = 0;
          const tilt = Number((((Math.random() * 5.6) - 2.8)).toFixed(1));
          resolve({
            id: `ph_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            dataUrl,
            caption: "",
            angle: Math.abs(tilt) < 0.7 ? (tilt >= 0 ? 1.4 : -1.4) : tilt,
            justAdded: true
          });
        } catch (err) {
          reject(err);
        } finally {
          cleanup();
        }
      };
      img.src = objUrl;
    });
  }

  /* ======================== DATA HELPERS ======================== */
  function getDiaries() {
    return bridge()?.state?.diaries || [];
  }

  function resolveDiaryForDisplay(diary) {
    if (!diary) return null;
    if (!diary.isLocked) return diary;
    const cached = dState.unlockedCache.get(diary.id);
    if (cached) {
      return { ...diary, ...cached, isTemporarilyUnlocked: true };
    }
    return diary;
  }

  function updateDockDiaryBadge() {
    const badge = $("nav-badge-diary");
    if (badge) badge.textContent = String(getDiaries().length);
  }

  /* ======================== RENDERERS ======================== */
  function renderMoodSwatches() {
    const wrap = $("diary-mood-swatches");
    if (!wrap) return;
    wrap.innerHTML = MOOD_PALETTE.map((m) => {
      const active = dState.moodColor === m.id;
      return `
        <button
          type="button"
          class="diary-swatch-btn${active ? " is-active" : ""}"
          data-mood-color="${m.id}"
          role="radio"
          aria-checked="${active}"
          title="${m.name} · ${m.mood}"
          style="--swatch-hex:${m.hex};--swatch-wash:${m.wash}"
        >
          <span class="swatch-dot"></span>
          <span class="swatch-label">${m.mood}</span>
        </button>`;
    }).join("");

    wrap.querySelectorAll("[data-mood-color]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const m = MOOD_MAP[btn.dataset.moodColor];
        if (!m) return;
        dState.moodColor = m.id;
        dState.moodLabel = m.mood;
        applySheetAppearance();
        renderMoodSwatches();
        markDirty();
      });
    });
  }

  function applySheetAppearance() {
    const sheet = $("diary-paper-sheet");
    if (!sheet) return;
    const m = MOOD_MAP[dState.moodColor] || MOOD_PALETTE[0];
    sheet.dataset.paper = dState.paperStyle;
    sheet.dataset.mood = m.id;
    sheet.style.setProperty("--diary-mood-hex", m.hex);
    sheet.style.setProperty("--diary-mood-wash", m.wash);
    sheet.classList.toggle("is-typewriter", dState.typewriterMode);

    document.querySelectorAll("[data-paper-style]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.paperStyle === dState.paperStyle);
    });

    const tlBtn = $("diary-threeline-toggle");
    if (tlBtn) {
      tlBtn.classList.toggle("is-active", dState.isThreeLine);
      tlBtn.setAttribute("aria-pressed", String(dState.isThreeLine));
    }
    const twBtn = $("diary-typewriter-toggle");
    if (twBtn) {
      twBtn.classList.toggle("is-active", dState.typewriterMode);
      twBtn.setAttribute("aria-pressed", String(dState.typewriterMode));
    }

    const tlBox = $("diary-threeline-box");
    const ffWrap = $("diary-freeform-wrap");
    if (tlBox && ffWrap) {
      tlBox.hidden = !dState.isThreeLine;
      ffWrap.hidden = dState.isThreeLine;
    }

    const starBtn = $("diary-star-btn");
    if (starBtn) {
      starBtn.textContent = dState.isStarred ? "★ 已珍藏" : "☆ 珍藏";
      starBtn.classList.toggle("is-active", dState.isStarred);
      starBtn.setAttribute("aria-pressed", String(dState.isStarred));
    }

    const lockBtn = $("diary-lock-btn");
    const lockLabel = $("diary-lock-label");
    if (lockBtn && lockLabel) {
      const current = dState.activeDiaryId ? getDiaries().find((d) => d.id === dState.activeDiaryId) : null;
      const isCurrentlySealed = Boolean(current?.isLocked && !dState.unlockedCache.has(current.id));
      const isUnlockedPrivate = Boolean(current?.isLocked && dState.unlockedCache.has(current.id));
      lockBtn.classList.toggle("is-active", Boolean(dState.isLocked || isUnlockedPrivate));
      lockBtn.setAttribute("aria-pressed", String(Boolean(dState.isLocked || isUnlockedPrivate)));
      lockLabel.textContent = isCurrentlySealed ? "启封阅读" : isUnlockedPrivate ? "重新封缄" : "火漆加锁";
    }
  }

  const POLAROID_BACKNOTES_KEY = "study-polaroid-backnotes-v1";

  function loadBackNotesMap() {
    try {
      const m = JSON.parse(localStorage.getItem(POLAROID_BACKNOTES_KEY) || "{}");
      return m && typeof m === "object" ? m : {};
    } catch {
      return {};
    }
  }

  function getPhotoBackKey(p) {
    if (!p) return "";
    if (p.id) return String(p.id);
    return `fp_${String(p.dataUrl || "").slice(-32)}`;
  }

  function getPhotoBackNote(p, preloadedMap) {
    if (!p) return "";
    if (typeof p.backNote === "string" && p.backNote.trim()) return p.backNote;
    const map = preloadedMap || loadBackNotesMap();
    return map[getPhotoBackKey(p)] || "";
  }

  function savePhotoBackNote(p, text, isEncrypted = false, markEditorDirty = true) {
    if (!p) return;
    const clean = String(text || "").slice(0, DIARY_CONSTRAINTS.MAX_BACKNOTE_CHARS);
    p.backNote = clean;
    if (isEncrypted) {
      // Zero-knowledge invariant: NEVER persist E2EE-locked polaroid backnotes into plaintext localStorage!
      try {
        const map = loadBackNotesMap();
        const key = getPhotoBackKey(p);
        if (key in map) {
          delete map[key];
          localStorage.setItem(POLAROID_BACKNOTES_KEY, JSON.stringify(map));
        }
      } catch {}
      if (markEditorDirty) markDirty();
      return;
    }
    try {
      const map = loadBackNotesMap();
      const key = getPhotoBackKey(p);
      if (clean.trim()) map[key] = clean;
      else delete map[key];
      localStorage.setItem(POLAROID_BACKNOTES_KEY, JSON.stringify(map));
    } catch {}
    if (markEditorDirty) markDirty();
  }

  function renderPolaroidStrip() {
    const strip = $("diary-polaroid-strip");
    const cnt = $("diary-photo-count");
    if (cnt) cnt.textContent = `${dState.photos.length}/${DIARY_CONSTRAINTS.MAX_PHOTOS}`;
    if (!strip) return;
    if (!dState.photos.length) {
      strip.hidden = true;
      strip.innerHTML = "";
      return;
    }
    strip.hidden = false;
    const stampDate = (dState.selectedDate || getTodayStr()).replace(/-/g, " · ");
    const backNotesMap = loadBackNotesMap();
    strip.innerHTML = dState.photos
      .map((p, idx) => {
        const backNote = getPhotoBackNote(p, backNotesMap);
        const hasBack = Boolean(backNote.trim());
        return `
        <figure class="polaroid-card polaroid-3d-host${p.justAdded ? " is-developing" : ""}${p._flipped ? " is-flipped" : ""}" style="--tilt:${p.angle || 0}deg" data-photo-idx="${idx}">
          <span class="polaroid-tape" aria-hidden="true"></span>
          <div class="polaroid-3d-inner">
            <div class="polaroid-face polaroid-face-front">
              <button type="button" class="polaroid-remove" data-remove-photo="${idx}" title="移除这张照片" aria-label="移除照片">×</button>
              <button type="button" class="polaroid-img-btn" data-zoom-photo="${idx}" title="点击查看大图">
                <img src="${escapeHtml(sanitizeImageDataUrl(p.dataUrl))}" alt="${escapeHtml(p.caption || "日记照片")}" decoding="async">
                <span class="polaroid-dev-sheen" aria-hidden="true"></span>
              </button>
              <div class="polaroid-caption-row">
                <input class="polaroid-caption-input" type="text" maxlength="100" data-caption-idx="${idx}" value="${escapeHtml(p.caption || "")}" placeholder="写一句照片手记……">
                <button type="button" class="polaroid-flip-btn${hasBack ? " has-note" : ""}" data-flip-photo="${idx}" title="翻转写背面题记" aria-label="翻转写背面题记">↺</button>
                <button type="button" class="polaroid-tilt-btn" data-tilt-photo="${idx}" title="微调摆角" aria-label="微调相纸摆角">↻</button>
              </div>
            </div>
            <div class="polaroid-face polaroid-face-back">
              <div class="polaroid-back-head">
                <span class="polaroid-back-stamp">${escapeHtml(stampDate)}</span>
                <button type="button" class="polaroid-flip-btn is-back-return" data-flip-photo="${idx}" title="翻回照片正面">↩ 正面</button>
              </div>
              <textarea class="polaroid-back-textarea" maxlength="260" data-backnote-idx="${idx}" placeholder="在相纸背面留两行手写题记：同行之人、镜头外的声音或心事……">${escapeHtml(backNote)}</textarea>
              <span class="polaroid-back-mark" aria-hidden="true">SANCTUARY INSTAX · 背面题记</span>
            </div>
          </div>
        </figure>`;
      })
      .join("");

    // Clear developing flag after 4.2s so subsequent edits don't replay chemical development
    dState.photos.forEach((p) => {
      if (p.justAdded) {
        window.setTimeout(() => { p.justAdded = false; }, 4300);
      }
    });

    strip.querySelectorAll("[data-flip-photo]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const idx = Number(btn.dataset.flipPhoto);
        if (!dState.photos[idx]) return;
        dState.photos[idx]._flipped = !dState.photos[idx]._flipped;
        const fig = btn.closest(".polaroid-card");
        if (fig) {
          fig.classList.toggle("is-flipped", dState.photos[idx]._flipped);
          if (dState.photos[idx]._flipped) {
            window.setTimeout(() => fig.querySelector(".polaroid-back-textarea")?.focus(), 260);
          }
        }
      });
    });

    const backNoteSaveTimers = new Map();
    strip.querySelectorAll("[data-backnote-idx]").forEach((ta) => {
      ta.addEventListener("input", () => {
        const idx = Number(ta.dataset.backnoteIdx);
        const photoRef = dState.photos[idx];
        if (!photoRef) return;
        const val = ta.value;
        const frontFlip = ta.closest(".polaroid-card")?.querySelector(".polaroid-face-front .polaroid-flip-btn");
        if (frontFlip) frontFlip.classList.toggle("has-note", Boolean(val.trim()));
        const prev = backNoteSaveTimers.get(idx);
        if (prev) window.clearTimeout(prev);
        backNoteSaveTimers.set(idx, window.setTimeout(() => {
          backNoteSaveTimers.delete(idx);
          savePhotoBackNote(photoRef, val, isCurrentDiaryEncrypted());
        }, DIARY_CONSTRAINTS.BACKNOTE_DEBOUNCE_MS));
      });
    });

    strip.querySelectorAll("[data-tilt-photo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.tiltPhoto);
        if (!dState.photos[idx]) return;
        const angles = [-2.6, -1.3, 0, 1.4, 2.6];
        const cur = Number(dState.photos[idx].angle || 0);
        const next = angles.find((a) => a > cur + 0.4) ?? angles[0];
        dState.photos[idx].angle = next;
        const card = btn.closest(".polaroid-card");
        if (card) {
          card.style.setProperty("--tilt", `${next}deg`);
        } else {
          renderPolaroidStrip();
        }
        markDirty();
      });
    });

    strip.querySelectorAll("[data-remove-photo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.removePhoto);
        dState.photos.splice(idx, 1);
        renderPolaroidStrip();
        markDirty();
      });
    });

    strip.querySelectorAll("[data-zoom-photo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = dState.photos[Number(btn.dataset.zoomPhoto)];
        if (p) openPhotoLightbox(p.dataUrl, p.caption || formatCnDate(dState.selectedDate));
      });
    });

    strip.querySelectorAll("[data-caption-idx]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const idx = Number(inp.dataset.captionIdx);
        if (dState.photos[idx]) {
          dState.photos[idx].caption = inp.value;
          markDirty();
        }
      });
    });
  }

  function openPhotoLightbox(src, caption) {
    const img = $("diary-photo-img");
    const cap = $("diary-photo-caption");
    const safeSrc = sanitizeImageDataUrl(src);
    if (img) {
      if (safeSrc) img.src = safeSrc;
      else img.removeAttribute("src");
    }
    if (cap) cap.textContent = caption || "";
    bridge()?.openModal("diary-photo-modal");
  }

  function renderOnThisDayPostcard() {
    const el = $("diary-onthisday-card");
    if (!el) return;
    const targetDate = dState.selectedDate || getTodayStr();
    const mmdd = targetDate.slice(5); // MM-DD
    const dd = targetDate.slice(8);
    const diaries = getDiaries();

    const sameYearPast = diaries.filter((d) => d.diaryDate !== targetDate && d.diaryDate.slice(5) === mmdd);
    const lastMonthPast = !sameYearPast.length
      ? diaries.filter((d) => d.diaryDate !== targetDate && d.diaryDate.slice(8) === dd && d.diaryDate < targetDate).slice(0, 1)
      : [];
    const hit = sameYearPast[0] || lastMonthPast[0];

    if (!hit) {
      el.hidden = true;
      el.innerHTML = "";
      return;
    }

    const isYearAgo = hit.diaryDate.slice(5) === mmdd;
    const yearDiff = Number(targetDate.slice(0, 4)) - Number(hit.diaryDate.slice(0, 4));
    const stampLabel = isYearAgo
      ? (yearDiff === 1 ? "去年今日" : `${yearDiff} 年前今日`)
      : "往月今日";
    const resolved = resolveDiaryForDisplay(hit);
    const previewText = hit.isLocked && !resolved.isTemporarilyUnlocked
      ? "此篇旧日记忆已火漆加密封缄，点击可前往启封重读。"
      : (resolved.content || "").replace(/\s+/g, " ").trim().slice(0, 140);

    el.hidden = false;
    el.innerHTML = `
      <div class="postcard-head">
        <div class="postcard-stamp-wrap">
          <span class="postcard-stamp">${escapeHtml(stampLabel)}</span>
          <strong>${escapeHtml(hit.diaryDate)} · ${escapeHtml(hit.isLocked && !resolved.isTemporarilyUnlocked ? "私密火漆日记" : (resolved.title || "无题随笔"))}</strong>
        </div>
        <div class="postcard-actions">
          <button type="button" class="text-btn" id="postcard-toggle-btn">${dState.postcardExpanded ? "折起明信片" : "展开重读"}</button>
          <button type="button" class="text-btn" id="postcard-jump-btn">前往那页 →</button>
        </div>
      </div>
      <div class="postcard-body" ${dState.postcardExpanded ? "" : "hidden"}>
        <p>${escapeHtml(previewText)}${previewText.length >= 140 ? "……" : ""}</p>
      </div>
    `;

    $("postcard-toggle-btn")?.addEventListener("click", () => {
      dState.postcardExpanded = !dState.postcardExpanded;
      renderOnThisDayPostcard();
    });
    $("postcard-jump-btn")?.addEventListener("click", () => {
      loadDiaryIntoEditor(hit);
    });
  }

  function renderDayEntriesStrip() {
    const strip = $("diary-day-entries");
    const dateInput = $("diary-date-input");
    const dateStr = dState.selectedDate || getTodayStr();
    if (dateInput) dateInput.value = dateStr;

    const lunar = getLunarAndSolar(dateStr);
    const hLunar = $("diary-header-lunar");
    if (hLunar) hLunar.textContent = lunar;
    const lDate = $("diary-letter-date");
    if (lDate) lDate.textContent = `${formatCnDate(dateStr)}${lunar ? ` · ${lunar}` : ""}`;

    if (!strip) return;
    const dayItems = getDiaries().filter((d) => d.diaryDate === dateStr);
    const chips = dayItems.map((d, idx) => {
      const active = dState.activeDiaryId === d.id;
      const m = MOOD_MAP[d.moodColor] || MOOD_PALETTE[0];
      const hm = d.createdAt ? new Date(new Date(d.createdAt).getTime() + 8 * 3600 * 1000).toISOString().slice(11, 16) : "";
      const label = d.isLocked ? `密 · 篇 ${idx + 1}` : `篇 ${idx + 1}${hm ? ` · ${hm}` : ""}`;
      return `
        <button type="button" class="diary-page-chip${active ? " is-active" : ""}" data-load-diary="${d.id}">
          <i class="chip-pigment" style="background:${m.hex}"></i>
          <span>${escapeHtml(label)}</span>
        </button>`;
    });

    chips.push(
      `<button type="button" class="diary-page-chip is-new${dState.activeDiaryId === null ? " is-active" : ""}" id="diary-new-page-btn">+ 另启新页</button>`
    );

    strip.innerHTML = chips.join("");
    strip.querySelectorAll("[data-load-diary]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const hit = getDiaries().find((d) => d.id === btn.dataset.loadDiary);
        if (hit) loadDiaryIntoEditor(hit);
      });
    });
    $("diary-new-page-btn")?.addEventListener("click", () => {
      loadBlankDiaryForDate(dateStr);
    });
  }

  function autoGrowTextarea(el) {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(290, el.scrollHeight + 8)}px`;
  }

  function parseThreeLineContent(text) {
    const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const strip = (s) => s.replace(/^[①②③123][.、．:：\s]*(画面|好事|真心话)?[:：\s]*/u, "").trim();
    return [strip(lines[0] || ""), strip(lines[1] || ""), strip(lines[2] || "")];
  }

  function composeThreeLineContent() {
    const l1 = ($("diary-tl-1")?.value || "").trim();
    const l2 = ($("diary-tl-2")?.value || "").trim();
    const l3 = ($("diary-tl-3")?.value || "").trim();
    if (!l1 && !l2 && !l3) return "";
    return [
      l1 ? `① 画面：${l1}` : "",
      l2 ? `② 好事：${l2}` : "",
      l3 ? `③ 真心话：${l3}` : ""
    ].filter(Boolean).join("\n");
  }

  function getActiveContentText() {
    if (dState.isThreeLine) return composeThreeLineContent();
    return $("diary-content-input")?.value || "";
  }

  function updateWordCount() {
    const title = $("diary-title-input")?.value || "";
    const content = getActiveContentText();
    const wc = `${title} ${content}`.replace(/\s+/g, "").length;
    const el = $("diary-word-count");
    if (el) el.textContent = `${wc} 字`;
    return wc;
  }

  function canAutoSyncCurrentDiary() {
    if (!bridge()?.state?.authenticated) return false;
    const current = dState.activeDiaryId ? getDiaries().find((d) => d.id === dState.activeDiaryId) : null;
    if (current?.isLocked && !dState.unlockedPins.has(current.id)) return false;
    const plain = collectCurrentPlainPayload();
    return Boolean(plain.title || plain.content.trim() || plain.photos.length);
  }

  function scheduleE2eeAutoRelock() {
    if (dState.e2eeRelockTimer) {
      window.clearTimeout(dState.e2eeRelockTimer);
      dState.e2eeRelockTimer = null;
    }
    if (!dState.unlockedCache.size && !dState.unlockedPins.size) return;
    dState.e2eeRelockTimer = window.setTimeout(() => {
      dState.e2eeRelockTimer = null;
      if (dState.unlockedCache.size || dState.unlockedPins.size) {
        wipeSessionSecrets({ clearDrafts: false, reason: "timeout" });
        bridge()?.showToast?.("超过 15 分钟无操作，已自动重新火漆封缄私密日记", 2600);
      }
    }, DIARY_CONSTRAINTS.E2EE_IDLE_RELOCK_MS);
  }

  function scheduleDiaryAutoSave() {
    if (dState.autoSaveTimer) window.clearTimeout(dState.autoSaveTimer);
    dState.autoSaveTimer = window.setTimeout(() => {
      if (!dState.isDirty || dState.isSaving) return;
      if (canAutoSyncCurrentDiary()) {
        saveCurrentDiary({ silent: true });
      }
    }, DIARY_CONSTRAINTS.AUTOSAVE_DEBOUNCE_MS);
  }

  function flushDirtyDiary() {
    if (!dState.isDirty) return null;
    if (dState.isSaving) return dState.inFlightSavePromise;
    if (dState.autoSaveTimer) {
      window.clearTimeout(dState.autoSaveTimer);
      dState.autoSaveTimer = null;
    }
    if (dState.draftSaveTimer) {
      window.clearTimeout(dState.draftSaveTimer);
      dState.draftSaveTimer = null;
    }
    if (!canAutoSyncCurrentDiary()) return null;
    const current = dState.activeDiaryId ? getDiaries().find((d) => d.id === dState.activeDiaryId) : null;
    const plain = collectCurrentPlainPayload();
    const targetId = dState.activeDiaryId;
    const targetDate = dState.selectedDate || getTodayStr();
    const isEncryptedUpdate = Boolean(current?.isLocked);
    const pin = isEncryptedUpdate ? dState.unlockedPins.get(current.id) : null;
    if (isEncryptedUpdate && !pin) return null;

    const baseBody = {
      diaryDate: targetDate,
      paperStyle: dState.paperStyle,
      moodColor: dState.moodColor,
      moodLabel: dState.moodLabel,
      isThreeLine: dState.isThreeLine,
      isStarred: dState.isStarred,
      isLocked: isEncryptedUpdate
    };
    const isUpdate = Boolean(targetId);
    const endpoint = isUpdate ? `/diaries/${encodeURIComponent(targetId)}` : "/diaries";
    const flushSeq = dState.dirtySeq;

    dState.isSaving = true;
    const sendPayload = async () => {
      let shouldReschedule = false;
      try {
        let reqBody;
        if (isEncryptedUpdate) {
          const wordCount = `${plain.title} ${plain.content}`.replace(/\s+/g, "").length;
          const encryptedBlob = await encryptDiaryPayload(pin, plain);
          reqBody = { ...baseBody, encryptedBlob, wordCount };
        } else {
          reqBody = { ...baseBody, ...plain, isLocked: false };
        }
        const res = await bridge()?.apiFetch?.(endpoint, {
          method: isUpdate ? "PUT" : "POST",
          body: JSON.stringify(reqBody)
        });
        if (!res?.ok || !res.data?.diary) {
          if (dState.activeDiaryId === targetId && dState.selectedDate === targetDate) {
            dState.isDirty = true;
            const st = $("diary-draft-status");
            if (st) st.textContent = isEncryptedUpdate ? "加密同步失败，请点击保存" : "同步失败，草稿已留存";
          }
          bridge()?.showToast?.(res?.data?.error || "后台保存日记失败，请检查网络后重试", 2200);
          return false;
        }
        const saved = res.data.diary;
        const list = bridge().state.diaries;
        const idx = list.findIndex((x) => x.id === saved.id);
        if (idx >= 0) list[idx] = saved;
        else list.unshift(saved);
        list.sort((a, b) => b.diaryDate.localeCompare(a.diaryDate) || (b.createdAt || "").localeCompare(a.createdAt || ""));
        if (isEncryptedUpdate && dState.unlockedPins.has(saved.id)) {
          dState.unlockedCache.set(saved.id, plain);
        }
        // Attach newly assigned server ID even if user kept typing on the same brand-new page (prevents duplicate POSTs!)
        const transitionedFromNew = !targetId && Boolean(saved.id);
        const onSameUnsavedPage = dState.activeDiaryId === null && dState.selectedDate === saved.diaryDate;
        const onSamePage = onSameUnsavedPage || (dState.activeDiaryId === targetId && dState.selectedDate === targetDate);
        if (onSameUnsavedPage) {
          dState.activeDiaryId = saved.id;
          const delBtn = $("diary-delete-btn");
          if (delBtn) delBtn.hidden = false;
        }
        if (transitionedFromNew) {
          window.dispatchEvent(
            new CustomEvent("study:diary-saved", {
              detail: { id: saved.id, diaryDate: saved.diaryDate, isLocked: Boolean(saved.isLocked), wasNew: true }
            })
          );
        }
        if (dState.dirtySeq === flushSeq && onSamePage) {
          dState.isDirty = false;
          clearDraft(targetId || targetDate);
          const st = $("diary-draft-status");
          if (st) st.textContent = saved.isLocked ? "已加密同步" : "已同步";
        } else if (!onSamePage) {
          clearDraft(targetId || targetDate);
        } else {
          shouldReschedule = true;
        }
        updateDockDiaryBadge();
        if (dState.selectedDate === saved.diaryDate) renderDayEntriesStrip();
        return true;
      } catch {
        if (dState.activeDiaryId === targetId && dState.selectedDate === targetDate) {
          dState.isDirty = true;
          const st = $("diary-draft-status");
          if (st) st.textContent = "网络波动，待重试保存";
        }
        return false;
      } finally {
        dState.isSaving = false;
        dState.inFlightSavePromise = null;
        if (shouldReschedule && dState.isDirty) {
          scheduleDiaryAutoSave();
        }
      }
    };

    const p = sendPayload();
    dState.inFlightSavePromise = p;
    return p;
  }

  function markDirty() {
    dState.isDirty = true;
    dState.dirtySeq += 1;
    updateWordCount();
    const status = $("diary-draft-status");
    if (status) status.textContent = "编辑中…";

    const current = dState.activeDiaryId ? getDiaries().find((d) => d.id === dState.activeDiaryId) : null;
    const isEncrypted = Boolean(dState.isLocked || current?.isLocked);
    if (isEncrypted) {
      // Zero-knowledge invariant: NEVER write decrypted E2EE plaintext into localStorage
      if (dState.draftSaveTimer) {
        window.clearTimeout(dState.draftSaveTimer);
        dState.draftSaveTimer = null;
      }
      clearDraft(dState.activeDiaryId || dState.selectedDate);
      scheduleE2eeAutoRelock();
    } else {
      if (dState.draftSaveTimer) window.clearTimeout(dState.draftSaveTimer);
      const draftKey = `${DRAFT_KEY_PREFIX}${dState.activeDiaryId || dState.selectedDate}`;
      dState.draftSaveTimer = window.setTimeout(() => {
        dState.draftSaveTimer = null;
        try {
          localStorage.setItem(
            draftKey,
            JSON.stringify({
              title: $("diary-title-input")?.value || "",
              content: getActiveContentText(),
              weather: $("diary-weather-input")?.value || "",
              location: $("diary-location-input")?.value || "",
              bgm: $("diary-bgm-input")?.value || "",
              tags: $("diary-tags-input")?.value || "",
              paperStyle: dState.paperStyle,
              moodColor: dState.moodColor,
              isThreeLine: dState.isThreeLine,
              savedAt: Date.now()
            })
          );
        } catch {}
      }, DIARY_CONSTRAINTS.DRAFT_DEBOUNCE_MS);
    }
    scheduleDiaryAutoSave();
  }

  function clearDraft(idOrDate) {
    if (!idOrDate) return;
    try {
      localStorage.removeItem(`${DRAFT_KEY_PREFIX}${idOrDate}`);
    } catch {}
  }

  function wipeSessionSecrets({ clearDrafts = true, reason = "logout" } = {}) {
    if (dState.autoSaveTimer) {
      window.clearTimeout(dState.autoSaveTimer);
      dState.autoSaveTimer = null;
    }
    if (dState.draftSaveTimer) {
      window.clearTimeout(dState.draftSaveTimer);
      dState.draftSaveTimer = null;
    }
    if (dState.e2eeRelockTimer) {
      window.clearTimeout(dState.e2eeRelockTimer);
      dState.e2eeRelockTimer = null;
    }
    const hadUnlocked = dState.unlockedCache.size > 0 || dState.unlockedPins.size > 0;
    dState.unlockedCache.clear();
    dState.unlockedPins.clear();

    const photoImg = $("diary-photo-img");
    if (photoImg) photoImg.removeAttribute("src");
    const bookPreview = $("diary-book-preview");
    if (bookPreview) bookPreview.innerHTML = "";
    const wall = $("diary-polaroid-wall");
    if (wall && clearDrafts) wall.innerHTML = "";

    if (clearDrafts) {
      dState.activeDiaryId = null;
      dState.selectedDate = "";
      dState.photos = [];
      dState.isDirty = false;
      dState.isLocked = false;
      ["diary-title-input", "diary-content-input", "diary-tl-1", "diary-tl-2", "diary-tl-3",
        "diary-weather-input", "diary-location-input", "diary-bgm-input", "diary-tags-input"].forEach((id) => {
        const el = $(id);
        if (el) el.value = "";
      });
      const strip = $("diary-polaroid-strip");
      if (strip) { strip.hidden = true; strip.innerHTML = ""; }
      try {
        const toDelete = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(DRAFT_KEY_PREFIX)) toDelete.push(k);
        }
        toDelete.forEach((k) => localStorage.removeItem(k));
        localStorage.removeItem(POLAROID_BACKNOTES_KEY);
      } catch {}
      dState.dirtySeq += 1;
      return;
    }

    // Privacy Veil or 15-min idle auto-relock: immediately re-seal any open E2EE diary in DOM
    if (hadUnlocked) {
      const current = dState.activeDiaryId ? getDiaries().find((d) => d.id === dState.activeDiaryId) : null;
      if (current?.isLocked) {
        dState.isDirty = false;
        dState.photos = [];
        loadDiaryIntoEditor(current);
      } else if (dState.subTab === "archive") {
        renderArchiveSubView();
      }
    }
    void reason;
  }

  function loadBlankDiaryForDate(dateStr) {
    if (dState.isDirty) flushDirtyDiary();
    dState.dirtySeq += 1;
    dState.selectedDate = dateStr || getTodayStr();
    dState.activeDiaryId = null;
    dState.paperStyle = "xuan";
    dState.moodColor = "tianqing";
    dState.moodLabel = "澄明";
    dState.isThreeLine = false;
    dState.isStarred = false;
    dState.isLocked = false;
    dState.photos = [];
    dState.isDirty = false;

    const curtain = $("diary-locked-curtain");
    const body = $("diary-editor-body");
    if (curtain) curtain.hidden = true;
    if (body) body.hidden = false;

    $("diary-title-input").value = "";
    $("diary-content-input").value = "";
    $("diary-tl-1").value = "";
    $("diary-tl-2").value = "";
    $("diary-tl-3").value = "";
    $("diary-weather-input").value = bridge()?.getCurrentWeatherText?.() || "";
    $("diary-location-input").value = bridge()?.state?.preferences?.weatherCity
      ? `${bridge().state.preferences.weatherCity} · 书房`
      : "复旦江湾 · 书房";
    $("diary-bgm-input").value = "";
    $("diary-tags-input").value = "";
    $("diary-delete-btn").hidden = true;
    $("diary-draft-status").textContent = "新纸已铺开";

    // Restore local unsaved draft for this date if any
    try {
      const raw = localStorage.getItem(`${DRAFT_KEY_PREFIX}${dState.selectedDate}`);
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft && (draft.title || draft.content)) {
          $("diary-title-input").value = draft.title || "";
          $("diary-content-input").value = draft.content || "";
          if (draft.weather) $("diary-weather-input").value = draft.weather;
          if (draft.location) $("diary-location-input").value = draft.location;
          if (draft.bgm) $("diary-bgm-input").value = draft.bgm;
          if (draft.tags) $("diary-tags-input").value = draft.tags;
          if (draft.paperStyle) dState.paperStyle = draft.paperStyle;
          if (draft.moodColor && MOOD_MAP[draft.moodColor]) {
            dState.moodColor = draft.moodColor;
            dState.moodLabel = MOOD_MAP[draft.moodColor].mood;
          }
          dState.isThreeLine = Boolean(draft.isThreeLine);
          if (dState.isThreeLine) {
            const [l1, l2, l3] = parseThreeLineContent(draft.content);
            $("diary-tl-1").value = l1;
            $("diary-tl-2").value = l2;
            $("diary-tl-3").value = l3;
          }
          $("diary-draft-status").textContent = "已恢复未保存草稿";
        }
      }
    } catch {}

    renderDayEntriesStrip();
    renderOnThisDayPostcard();
    renderMoodSwatches();
    applySheetAppearance();
    renderPolaroidStrip();
    updateWordCount();
    autoGrowTextarea($("diary-content-input"));
    window.dispatchEvent(new CustomEvent("study:diary-loaded", { detail: { id: null, date: dState.selectedDate, isSaved: false } }));
  }

  function loadDiaryIntoEditor(diary) {
    if (!diary) return;
    if (dState.isDirty && diary.id !== dState.activeDiaryId) flushDirtyDiary();
    dState.dirtySeq += 1;
    dState.selectedDate = diary.diaryDate;
    dState.activeDiaryId = diary.id;
    dState.paperStyle = diary.paperStyle || "xuan";
    dState.moodColor = MOOD_MAP[diary.moodColor] ? diary.moodColor : "tianqing";
    dState.moodLabel = diary.moodLabel || MOOD_MAP[dState.moodColor].mood;
    dState.isThreeLine = Boolean(diary.isThreeLine);
    dState.isStarred = Boolean(diary.isStarred);
    dState.isLocked = Boolean(diary.isLocked);
    dState.isDirty = false;

    const resolved = resolveDiaryForDisplay(diary);
    const needsUnlock = Boolean(diary.isLocked && !resolved.isTemporarilyUnlocked);

    const curtain = $("diary-locked-curtain");
    const body = $("diary-editor-body");
    if (curtain) curtain.hidden = !needsUnlock;
    if (body) body.hidden = needsUnlock;

    if (needsUnlock) {
      dState.photos = [];
      $("diary-weather-input").value = "";
      $("diary-location-input").value = "";
      $("diary-bgm-input").value = "";
      $("diary-draft-status").textContent = "火漆封缄状态";
    } else {
      $("diary-title-input").value = resolved.title || "";
      $("diary-content-input").value = resolved.content || "";
      const [l1, l2, l3] = parseThreeLineContent(resolved.content || "");
      $("diary-tl-1").value = l1;
      $("diary-tl-2").value = l2;
      $("diary-tl-3").value = l3;
      $("diary-weather-input").value = resolved.weather || "";
      $("diary-location-input").value = resolved.location || "";
      $("diary-bgm-input").value = resolved.bgm || "";
      $("diary-tags-input").value = (resolved.tags || []).join(", ");
      dState.photos = Array.isArray(resolved.photos) ? resolved.photos.map((p) => ({ ...p })) : [];
      $("diary-draft-status").textContent = diary.isLocked ? "本机已临时启封" : "已归档于云端";
    }

    $("diary-delete-btn").hidden = false;
    switchSubTab("write");
    renderDayEntriesStrip();
    renderOnThisDayPostcard();
    renderMoodSwatches();
    applySheetAppearance();
    renderPolaroidStrip();
    updateWordCount();
    autoGrowTextarea($("diary-content-input"));
    window.dispatchEvent(new CustomEvent("study:diary-loaded", { detail: { id: diary.id, date: diary.diaryDate, isSaved: true } }));
  }

  function loadDateForWriting(dateStr) {
    const items = getDiaries().filter((d) => d.diaryDate === dateStr);
    if (items.length) {
      loadDiaryIntoEditor(items[0]);
    } else {
      loadBlankDiaryForDate(dateStr);
    }
  }

  /* ======================== SAVE / DELETE / LOCK ======================== */
  function collectCurrentPlainPayload() {
    const tags = ($("diary-tags-input")?.value || "")
      .split(/[,，\s#]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
    return {
      title: ($("diary-title-input")?.value || "").trim(),
      content: getActiveContentText(),
      weather: ($("diary-weather-input")?.value || "").trim(),
      location: ($("diary-location-input")?.value || "").trim(),
      bgm: ($("diary-bgm-input")?.value || "").trim(),
      tags,
      photos: dState.photos
    };
  }

  async function saveCurrentDiary(options = {}) {
    const silent = Boolean(options && options.silent);
    const forceLock = options && options.forceLock !== undefined;
    if (dState.isSaving) {
      if (forceLock || !silent) {
        try {
          await dState.inFlightSavePromise;
        } catch {}
      } else {
        return dState.inFlightSavePromise;
      }
    }
    if (dState.autoSaveTimer) {
      window.clearTimeout(dState.autoSaveTimer);
      dState.autoSaveTimer = null;
    }
    if (dState.draftSaveTimer) {
      window.clearTimeout(dState.draftSaveTimer);
      dState.draftSaveTimer = null;
    }
    const current = dState.activeDiaryId ? getDiaries().find((d) => d.id === dState.activeDiaryId) : null;
    if (current?.isLocked && !dState.unlockedCache.has(current.id) && !options.pinForLock) {
      if (!silent) openLockModal("unlock", current.id);
      return false;
    }

    const plain = collectCurrentPlainPayload();
    if (!plain.title && !plain.content.trim() && !plain.photos.length) {
      if (!silent) bridge().showToast("请先写下几行文字或贴上一张拍立得照片", 1800);
      return false;
    }

    const shouldLock = forceLock
      ? Boolean(options.forceLock)
      : Boolean(current?.isLocked && dState.unlockedPins.has(current.id));
    const pin = options.pinForLock || (current ? dState.unlockedPins.get(current.id) : null);

    const saveSeq = dState.dirtySeq;
    const targetDate = dState.selectedDate || getTodayStr();
    const targetIdAtStart = dState.activeDiaryId;

    dState.isSaving = true;
    const runSave = async () => {
      const btn = $("diary-save-btn");
      const draftStatus = $("diary-draft-status");
      if (draftStatus) draftStatus.textContent = "同步中…";
      if (btn && !silent) {
        btn.disabled = true;
        btn.textContent = shouldLock ? "火漆封缄中…" : "落墨保存中…";
      }
      let shouldReschedule = false;
      try {
        let reqBody = {
          diaryDate: targetDate,
          paperStyle: dState.paperStyle,
          moodColor: dState.moodColor,
          moodLabel: dState.moodLabel,
          isThreeLine: dState.isThreeLine,
          isStarred: dState.isStarred,
          isLocked: shouldLock
        };

        const wordCount = `${plain.title} ${plain.content}`.replace(/\s+/g, "").length;
        if (shouldLock && pin) {
          const encBlob = await encryptDiaryPayload(pin, plain);
          reqBody.encryptedBlob = encBlob;
          reqBody.wordCount = wordCount;
          // Ensure any plaintext draft & polaroid backnotes for this diary are purged before locking
          clearDraft(targetIdAtStart || targetDate);
          try {
            const bm = loadBackNotesMap();
            let touched = false;
            for (const ph of plain.photos || []) {
              const pk = getPhotoBackKey(ph);
              if (pk in bm) {
                delete bm[pk];
                touched = true;
              }
            }
            if (touched) localStorage.setItem(POLAROID_BACKNOTES_KEY, JSON.stringify(bm));
          } catch {}
        } else {
          reqBody = { ...reqBody, ...plain, isLocked: false };
        }

        const isUpdate = Boolean(targetIdAtStart);
        const endpoint = isUpdate ? `/diaries/${encodeURIComponent(targetIdAtStart)}` : "/diaries";
        const res = await bridge().apiFetch(endpoint, {
          method: isUpdate ? "PUT" : "POST",
          body: JSON.stringify(reqBody)
        });
        if (!res.ok || !res.data?.diary) {
          if (draftStatus) draftStatus.textContent = "草稿已暂存本地";
          if (!silent) bridge().showToast(res.data?.error || "保存失败，请重试", 2200);
          return false;
        }

        const saved = res.data.diary;
        const list = bridge().state.diaries;
        const idx = list.findIndex((x) => x.id === saved.id);
        if (idx >= 0) list[idx] = saved;
        else list.unshift(saved);
        list.sort((a, b) => (b.diaryDate.localeCompare(a.diaryDate)) || (b.createdAt || "").localeCompare(a.createdAt || ""));

        const transitionedFromNew = !targetIdAtStart && Boolean(saved.id);
        const stillSamePage =
          dState.selectedDate === saved.diaryDate &&
          (dState.activeDiaryId === targetIdAtStart || dState.activeDiaryId === saved.id);
        if (stillSamePage) {
          dState.activeDiaryId = saved.id;
          dState.isLocked = Boolean(saved.isLocked);
        }
        if (transitionedFromNew) {
          window.dispatchEvent(
            new CustomEvent("study:diary-saved", {
              detail: { id: saved.id, diaryDate: saved.diaryDate, isLocked: Boolean(saved.isLocked), wasNew: true }
            })
          );
        }

        const unchangedDuringSave = dState.dirtySeq === saveSeq && stillSamePage;
        if (unchangedDuringSave || options.sealImmediately) {
          clearDraft(targetIdAtStart || targetDate);
          clearDraft(saved.id);
          if (stillSamePage) dState.isDirty = false;
        } else if (!stillSamePage) {
          clearDraft(targetIdAtStart || targetDate);
        } else {
          shouldReschedule = true;
        }

        const hm = bridge()?.getStudyClockNow?.().hhmm || "";
        if (saved.isLocked && options.sealImmediately) {
          dState.unlockedCache.delete(saved.id);
          dState.unlockedPins.delete(saved.id);
          if (stillSamePage) loadDiaryIntoEditor(saved);
          bridge().showToast("已采用 AES-256-GCM 端到端火漆封缄", 2200);
        } else {
          if (saved.isLocked && pin) {
            dState.unlockedCache.set(saved.id, plain);
            dState.unlockedPins.set(saved.id, pin);
          } else {
            dState.unlockedCache.delete(saved.id);
            dState.unlockedPins.delete(saved.id);
          }
          if (stillSamePage) {
            $("diary-delete-btn").hidden = false;
            if (draftStatus && unchangedDuringSave) {
              draftStatus.textContent = saved.isLocked
                ? `已加密同步${hm ? ` · ${hm}` : ""}`
                : `已同步${hm ? ` · ${hm}` : ""}`;
            }
            renderDayEntriesStrip();
            renderOnThisDayPostcard();
            applySheetAppearance();
          }
          if (!silent) {
            bridge().showToast(saved.isLocked ? "加密日记已同步更新" : "日记已妥帖归档", 1600);
          }
        }
        updateDockDiaryBadge();
        return true;
      } catch {
        if (!silent) bridge().showToast("网络波动，未能完成保存，请重试", 2200);
        return false;
      } finally {
        dState.isSaving = false;
        dState.inFlightSavePromise = null;
        if (btn) {
          btn.disabled = false;
          btn.textContent = "落墨封存";
        }
        if (shouldReschedule && dState.isDirty) {
          scheduleDiaryAutoSave();
        }
      }
    };

    const p = runSave();
    dState.inFlightSavePromise = p;
    return p;
  }

  async function deleteCurrentDiary() {
    const delBtn = $("diary-delete-btn");
    if (!dState.activeDiaryId || delBtn?.disabled) return;
    if (!window.confirm("确定要永久删除这篇日记吗？删除后无法恢复。")) return;
    const id = dState.activeDiaryId;
    if (delBtn) delBtn.disabled = true;
    try {
      const res = await bridge().apiFetch(`/diaries/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) {
        bridge().showToast(res.data?.error || "删除失败", 1800);
        return;
      }
      if (dState.autoSaveTimer) {
        window.clearTimeout(dState.autoSaveTimer);
        dState.autoSaveTimer = null;
      }
      if (dState.draftSaveTimer) {
        window.clearTimeout(dState.draftSaveTimer);
        dState.draftSaveTimer = null;
      }
      bridge().state.diaries = bridge().state.diaries.filter((d) => d.id !== id);
      dState.unlockedCache.delete(id);
      dState.unlockedPins.delete(id);
      dState.isDirty = false;
      dState.activeDiaryId = null;
      dState.dirtySeq += 1;
      clearDraft(id);
      updateDockDiaryBadge();
      bridge().showToast("已移除该篇日记", 1400);
      loadDateForWriting(dState.selectedDate);
    } finally {
      if (delBtn) delBtn.disabled = false;
    }
  }

  /* ======================== LOCK MODAL (E2EE) ======================== */
  function openLockModal(mode, targetId) {
    dState.lockModalMode = mode;
    dState.lockTargetId = targetId || dState.activeDiaryId;
    const titleEl = $("diary-lock-title");
    const descEl = $("diary-lock-desc");
    const confirmWrap = $("diary-pin-confirm-wrap");
    const submitBtn = $("diary-lock-submit");
    const errEl = $("diary-lock-error");
    $("diary-pin-input").value = "";
    $("diary-pin-confirm").value = "";
    if (errEl) errEl.hidden = true;

    if (mode === "unlock") {
      titleEl.textContent = "启封私密火漆日记";
      descEl.textContent = "输入你为此篇日记设定的二级口令，密文仅在当前浏览器内存中本地解密，绝不回传明文。";
      confirmWrap.hidden = true;
      submitBtn.textContent = "解密启封";
    } else {
      titleEl.textContent = "火漆加密封缄";
      descEl.textContent = "设置二级私密口令（至少 4 位），正文与照片将在本机经 AES-256-GCM 加密后再存入云端。请牢记口令，服务端无法找回。";
      confirmWrap.hidden = false;
      submitBtn.textContent = "加密并封缄";
    }
    bridge().openModal("diary-lock-modal");
    window.setTimeout(() => $("diary-pin-input")?.focus(), 60);
  }

  async function handleLockFormSubmit(ev) {
    ev.preventDefault();
    const submitBtn = $("diary-lock-submit");
    if (submitBtn?.disabled) return;
    const pin = ($("diary-pin-input")?.value || "").trim();
    const confirmPin = ($("diary-pin-confirm")?.value || "").trim();
    const errEl = $("diary-lock-error");
    errEl.hidden = true;

    if (pin.length < 4) {
      errEl.textContent = "私密口令至少需要 4 位字符。";
      errEl.hidden = false;
      return;
    }

    const origText = submitBtn ? submitBtn.textContent : "";
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = dState.lockModalMode === "lock" ? "正在加密封缄…" : "正在解密启封…";
    }
    try {
      if (dState.lockModalMode === "lock") {
        if (pin !== confirmPin) {
          errEl.textContent = "两次输入的口令不一致，请核对后再封缄。";
          errEl.hidden = false;
          return;
        }
        const savedOk = await saveCurrentDiary({ forceLock: true, pinForLock: pin, sealImmediately: true });
        if (!savedOk) {
          errEl.textContent = "加密封缄未能同步至云端，请检查内容或网络后重试。";
          errEl.hidden = false;
          return;
        }
        bridge().closeModal("diary-lock-modal");
        if (window.StudyAtelier && typeof window.StudyAtelier.playWaxSealAnimation === "function") {
          window.StudyAtelier.playWaxSealAnimation("seal");
        }
        return;
      }

      // Unlock mode
      const target = getDiaries().find((d) => d.id === dState.lockTargetId);
      if (!target || !target.encryptedBlob) {
        errEl.textContent = "未找到对应的密文记录。";
        errEl.hidden = false;
        return;
      }
      try {
        const plain = await decryptDiaryPayload(pin, target.encryptedBlob);
        dState.unlockedCache.set(target.id, plain);
        dState.unlockedPins.set(target.id, pin);
        scheduleE2eeAutoRelock();
        bridge().closeModal("diary-lock-modal");
        if (window.StudyAtelier && typeof window.StudyAtelier.playWaxSealAnimation === "function") {
          window.StudyAtelier.playWaxSealAnimation("unseal");
        }
        loadDiaryIntoEditor(target);
        bridge().showToast("火漆已启封（仅在当前会话内存中明文展示）", 2000);
      } catch {
        errEl.textContent = "口令不正确，解密校验未通过。";
        errEl.hidden = false;
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = origText;
      }
    }
  }

  /* ======================== /now TIMESTAMP FRAGMENT STREAM ======================== */
  function formatTimestampFragment() {
    const now = bridge()?.getStudyClockNow?.() || { hhmm: "" };
    const loc = ($("diary-location-input")?.value || "").trim();
    const wea = ($("diary-weather-input")?.value || "").trim().split(/[·\s]+/)[0] || "";
    const metaParts = [now.hhmm, loc, wea].filter(Boolean).join(" · ");
    return `〔${metaParts}〕\n`;
  }

  function insertTimestampFragment(viaSlashCommand = false) {
    if (dState.isThreeLine) {
      bridge().showToast("当前处于三行速写模式，切换回长卷即可插入时间碎片", 1800);
      return;
    }
    const ta = $("diary-content-input");
    if (!ta) return;
    const stamp = formatTimestampFragment();

    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    let before = ta.value.slice(0, start);
    if (viaSlashCommand) {
      before = before.replace(/\/now\s*$/i, "");
    }
    const needsLeadBreak = before.length > 0 && !before.endsWith("\n\n");
    const prefix = needsLeadBreak ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
    const after = ta.value.slice(end);
    ta.value = `${before}${prefix}${stamp}${after}`;
    const caret = before.length + prefix.length + stamp.length;
    ta.focus();
    ta.setSelectionRange(caret, caret);
    autoGrowTextarea(ta);
    markDirty();
    if (dState.typewriterMode) centerTypewriterCaret();
  }

  function centerTypewriterCaret() {
    if (!dState.typewriterMode) return;
    const ta = $("diary-content-input");
    if (!ta) return;
    const rect = ta.getBoundingClientRect();
    const before = ta.value.slice(0, ta.selectionStart || 0);
    const lineCount = before.split("\n").length;
    const lineH = parseFloat(window.getComputedStyle(ta).lineHeight) || 32;
    const isFixedBody = window.getComputedStyle(document.body).position === "fixed";
    const curScroll = isFixedBody ? document.body.scrollTop : window.scrollY;
    const caretDocY = curScroll + rect.top + lineCount * lineH;
    const targetScroll = Math.max(0, caretDocY - window.innerHeight * 0.44);
    if (isFixedBody) {
      document.body.scrollTo({ top: targetScroll, behavior: "smooth" });
    } else {
      window.scrollTo({ top: targetScroll, behavior: "smooth" });
    }
  }

  /* ======================== ARCHIVE + MOOD TAPESTRY + POLAROID WALL ======================== */
  function renderArchiveSubView() {
    renderMoodTapestry();
    renderArchiveFilters();
    if (dState.archiveMode === "photos") {
      $("diary-archive-list").hidden = true;
      $("diary-polaroid-wall").hidden = false;
      renderPolaroidWall();
    } else {
      $("diary-archive-list").hidden = false;
      $("diary-polaroid-wall").hidden = true;
      renderArchiveList();
    }
  }

  function renderMoodTapestry() {
    const grid = $("diary-tapestry-grid");
    const legend = $("diary-tapestry-legend");
    const summary = $("diary-tapestry-summary");
    if (!grid) return;

    const diaries = getDiaries();
    const byDate = new Map();
    const moodCounts = {};
    for (const d of diaries) {
      if (!byDate.has(d.diaryDate)) byDate.set(d.diaryDate, d);
      moodCounts[d.moodColor] = (moodCounts[d.moodColor] || 0) + 1;
    }

    const totalDays = 224; // 32 weeks crisp square tapestry
    const todayStr = getTodayStr();
    const cells = [];
    let writtenInWindow = 0;

    for (let offset = totalDays - 1; offset >= 0; offset--) {
      const ds = shiftDate(todayStr, -offset);
      const hit = byDate.get(ds);
      if (hit) {
        writtenInWindow++;
        const m = MOOD_MAP[hit.moodColor] || MOOD_PALETTE[0];
        cells.push(
          `<button type="button" class="tapestry-cell is-filled" data-tap-id="${hit.id}" style="--cell-hex:${m.hex}" title="${ds} · ${m.mood}${hit.isLocked ? "（火漆加密）" : ` · ${hit.wordCount} 字`}" aria-label="${ds} ${m.mood}"></button>`
        );
      } else {
        cells.push(`<span class="tapestry-cell" title="${ds} · 留白"></span>`);
      }
    }

    grid.innerHTML = cells.join("");
    grid.querySelectorAll("[data-tap-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const hit = diaries.find((d) => d.id === btn.dataset.tapId);
        if (hit) loadDiaryIntoEditor(hit);
      });
    });

    if (summary) {
      summary.textContent = `累计 ${diaries.length} 篇日记 · 近 32 周点亮 ${writtenInWindow} 枚心绪色块`;
    }
    if (legend) {
      legend.innerHTML = MOOD_PALETTE.map(
        (m) => `<span class="tap-leg-item"><i style="background:${m.hex}"></i>${m.mood}${moodCounts[m.id] ? ` ${moodCounts[m.id]}` : ""}</span>`
      ).join("");
    }
  }

  function renderArchiveFilters() {
    const wrap = $("diary-archive-filters");
    if (!wrap) return;
    const filters = [
      { id: "all", label: "全部" },
      ...MOOD_PALETTE.map((m) => ({ id: m.id, label: m.mood, hex: m.hex })),
      { id: "photos", label: "有图" },
      { id: "locked", label: "火漆" },
      { id: "starred", label: "珍藏" }
    ];
    wrap.innerHTML = filters
      .map(
        (f) => `
        <button type="button" class="diary-filter-pill${dState.archiveFilter === f.id ? " is-active" : ""}" data-df="${f.id}">
          ${f.hex ? `<i class="chip-pigment" style="background:${f.hex}"></i>` : ""}
          <span>${f.label}</span>
        </button>`
      )
      .join("");
    wrap.querySelectorAll("[data-df]").forEach((btn) => {
      btn.addEventListener("click", () => {
        dState.archiveFilter = btn.dataset.df;
        renderArchiveFilters();
        renderArchiveList();
      });
    });
  }

  function getFilteredDiaries() {
    const q = dState.archiveSearch.trim().toLowerCase();
    return getDiaries().filter((d) => {
      const r = resolveDiaryForDisplay(d);
      if (dState.archiveFilter === "photos" && !(r.photos && r.photos.length)) return false;
      else if (dState.archiveFilter === "locked" && !d.isLocked) return false;
      else if (dState.archiveFilter === "starred" && !d.isStarred) return false;
      else if (MOOD_MAP[dState.archiveFilter] && d.moodColor !== dState.archiveFilter) return false;

      if (!q) return true;
      if (d.isLocked && !r.isTemporarilyUnlocked) {
        return d.diaryDate.includes(q) || (d.moodLabel || "").toLowerCase().includes(q);
      }
      const hay = [d.diaryDate, r.title, r.content, r.location, r.bgm, r.weather, ...(r.tags || [])].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  function renderArchiveList() {
    const listEl = $("diary-archive-list");
    if (!listEl) return;
    const rows = getFilteredDiaries();
    if (!rows.length) {
      listEl.innerHTML = `<div class="diary-empty-state"><p>这一方宣纸暂未落墨</p><button type="button" class="btn-primary btn-sm" id="diary-empty-write-btn">去写下今日一页</button></div>`;
      $("diary-empty-write-btn")?.addEventListener("click", () => {
        switchSubTab("write");
        loadBlankDiaryForDate(getTodayStr());
      });
      return;
    }

    listEl.innerHTML = rows
      .map((d) => {
        const m = MOOD_MAP[d.moodColor] || MOOD_PALETTE[0];
        const r = resolveDiaryForDisplay(d);
        const sealed = Boolean(d.isLocked && !r.isTemporarilyUnlocked);
        const lunar = getLunarAndSolar(d.diaryDate);

        if (sealed) {
          return `
            <article class="diary-archive-card is-sealed" style="--card-hex:${m.hex}" data-open-diary="${d.id}">
              <div class="dac-spine"></div>
              <div class="dac-main">
                <div class="dac-top">
                  <span class="dac-date">${escapeHtml(d.diaryDate)} · ${escapeHtml(lunar)}</span>
                  <span class="dac-mood-pill"><i style="background:${m.hex}"></i>${escapeHtml(m.mood)}</span>
                </div>
                <div class="dac-sealed-row">
                  <span class="dac-mini-seal">密</span>
                  <div>
                    <h4>火漆封缄私密日记</h4>
                    <p>浏览器端 AES-256-GCM 零知识加密 · 约 ${d.wordCount} 字 · 点击输入 PIN 启封</p>
                  </div>
                </div>
              </div>
            </article>`;
        }

        const snippet = (r.content || "").replace(/\s+/g, " ").trim().slice(0, 130);
        const safeThumb = r.photos && r.photos.length ? sanitizeImageDataUrl(r.photos[0].dataUrl) : "";
        const thumb = safeThumb
          ? `<div class="dac-thumb"><img src="${escapeHtml(safeThumb)}" alt="日记照片缩略图" loading="lazy" decoding="async">${r.photos.length > 1 ? `<span>+${r.photos.length - 1}</span>` : ""}</div>`
          : "";
        const sensory = [r.weather, r.location, r.bgm ? `♪ ${r.bgm}` : ""].filter(Boolean).join(" · ");

        return `
          <article class="diary-archive-card" style="--card-hex:${m.hex}" data-open-diary="${d.id}">
            <div class="dac-spine"></div>
            <div class="dac-main">
              <div class="dac-top">
                <span class="dac-date">${escapeHtml(d.diaryDate)} · ${escapeHtml(lunar)}</span>
                <div class="dac-badges">
                  ${d.isThreeLine ? `<span class="dac-tag">三行</span>` : ""}
                  ${d.isStarred ? `<span class="dac-star">★</span>` : ""}
                  <span class="dac-mood-pill"><i style="background:${m.hex}"></i>${escapeHtml(m.mood)}</span>
                </div>
              </div>
              <h4 class="dac-title">${escapeHtml(r.title || "无题随笔")}</h4>
              ${sensory ? `<p class="dac-sensory">${escapeHtml(sensory)}</p>` : ""}
              <p class="dac-snippet">${escapeHtml(snippet)}${snippet.length >= 130 ? "……" : ""}</p>
              <div class="dac-foot">
                <span>${d.wordCount} 字</span>
                ${(r.tags || []).map((t) => `<span class="dac-hash">#${escapeHtml(t)}</span>`).join("")}
              </div>
            </div>
            ${thumb}
          </article>`;
      })
      .join("");

    listEl.querySelectorAll("[data-open-diary]").forEach((card) => {
      card.addEventListener("click", () => {
        const hit = getDiaries().find((d) => d.id === card.dataset.openDiary);
        if (hit) loadDiaryIntoEditor(hit);
      });
    });
  }

  async function persistWallDiaryPhotoBackNote(it, val) {
    if (!it || !it.diary || !it.photo) return;
    const latestDiary = getDiaries().find((x) => x.id === it.diary.id) || it.diary;
    const clean = String(val || "").slice(0, DIARY_CONSTRAINTS.MAX_BACKNOTE_CHARS);
    savePhotoBackNote(it.photo, clean, Boolean(latestDiary.isLocked), false);

    const pKey = getPhotoBackKey(it.photo);
    if (dState.activeDiaryId === latestDiary.id) {
      const activePhoto = dState.photos.find((ph) => getPhotoBackKey(ph) === pKey);
      if (activePhoto) activePhoto.backNote = clean;
    }

    const reqBase = {
      diaryDate: latestDiary.diaryDate,
      paperStyle: latestDiary.paperStyle || "xuan",
      moodColor: latestDiary.moodColor || "tianqing",
      moodLabel: latestDiary.moodLabel || "澄明",
      isThreeLine: Boolean(latestDiary.isThreeLine),
      isStarred: Boolean(latestDiary.isStarred),
      isLocked: Boolean(latestDiary.isLocked)
    };

    let reqBody;
    if (latestDiary.isLocked) {
      const pin = dState.unlockedPins.get(latestDiary.id);
      const cachedPlain = dState.unlockedCache.get(latestDiary.id);
      if (!pin || !cachedPlain) return;
      const nextPhotos = (cachedPlain.photos || []).map((ph) =>
        getPhotoBackKey(ph) === pKey ? { ...ph, backNote: clean } : ph
      );
      const nextPlain = { ...cachedPlain, photos: nextPhotos };
      dState.unlockedCache.set(latestDiary.id, nextPlain);
      if (it.resolved) it.resolved.photos = nextPhotos;
      const wordCount = `${nextPlain.title || ""} ${nextPlain.content || ""}`.replace(/\s+/g, "").length;
      const encryptedBlob = await encryptDiaryPayload(pin, nextPlain);
      reqBody = { ...reqBase, encryptedBlob, wordCount };
    } else {
      const nextPhotos = (latestDiary.photos || []).map((ph) =>
        getPhotoBackKey(ph) === pKey ? { ...ph, backNote: clean } : ph
      );
      latestDiary.photos = nextPhotos;
      if (it.resolved) it.resolved.photos = nextPhotos;
      reqBody = {
        ...reqBase,
        title: latestDiary.title || "",
        content: latestDiary.content || "",
        weather: latestDiary.weather || "",
        location: latestDiary.location || "",
        bgm: latestDiary.bgm || "",
        tags: latestDiary.tags || [],
        photos: nextPhotos,
        isLocked: false
      };
    }

    try {
      const res = await bridge()?.apiFetch?.(`/diaries/${encodeURIComponent(latestDiary.id)}`, {
        method: "PUT",
        body: JSON.stringify(reqBody)
      });
      if (res?.ok && res.data?.diary) {
        const list = bridge().state.diaries;
        const idx = list.findIndex((x) => x.id === res.data.diary.id);
        if (idx >= 0) list[idx] = res.data.diary;
        it.diary = res.data.diary;
      } else {
        bridge()?.showToast?.(res?.data?.error || "背面题记云端同步失败，请稍后重试", 2000);
      }
    } catch {
      bridge()?.showToast?.("网络波动，背面题记未能同步至云端", 2000);
    }
  }

  function renderPolaroidWall() {
    const wall = $("diary-polaroid-wall");
    if (!wall) return;
    const items = [];
    for (const d of getDiaries()) {
      const r = resolveDiaryForDisplay(d);
      if (d.isLocked && !r.isTemporarilyUnlocked) continue;
      for (const p of r.photos || []) {
        items.push({ diary: d, resolved: r, photo: p });
      }
    }
    if (!items.length) {
      wall.innerHTML = `<div class="diary-empty-state"><p>尚未在日记中贴入拍立得照片</p></div>`;
      return;
    }
    const wallBackNotesMap = loadBackNotesMap();
    wall.innerHTML = items
      .map((it, idx) => {
        const backNote = getPhotoBackNote(it.photo, wallBackNotesMap);
        const hasBack = Boolean(backNote.trim());
        const stamp = (it.diary.diaryDate || "").replace(/-/g, " · ");
        return `
        <figure class="polaroid-wall-card polaroid-3d-host" style="--tilt:${it.photo.angle || 0}deg" data-wall-idx="${idx}">
          <span class="polaroid-tape" aria-hidden="true"></span>
          <div class="polaroid-3d-inner">
            <div class="polaroid-face polaroid-face-front">
              <img src="${escapeHtml(sanitizeImageDataUrl(it.photo.dataUrl))}" alt="${escapeHtml(it.photo.caption || it.diary.diaryDate)}" data-wall-zoom="${idx}" loading="lazy" decoding="async">
              <figcaption>
                <div>
                  <strong>${escapeHtml(it.photo.caption || it.resolved.title || "日常切片")}</strong>
                  <span>${escapeHtml(it.diary.diaryDate)}</span>
                </div>
                <button type="button" class="polaroid-flip-btn${hasBack ? " has-note" : ""}" data-wall-flip="${idx}" title="翻转查看/书写背面题记" aria-label="翻转背面题记">↺</button>
              </figcaption>
            </div>
            <div class="polaroid-face polaroid-face-back">
              <div class="polaroid-back-head">
                <span class="polaroid-back-stamp">${escapeHtml(stamp)}</span>
                <button type="button" class="polaroid-flip-btn is-back-return" data-wall-flip="${idx}" title="翻回正面">↩ 正面</button>
              </div>
              <textarea class="polaroid-back-textarea" maxlength="260" data-wall-backnote="${idx}" placeholder="轻写两行此刻背后的注脚与回忆……">${escapeHtml(backNote)}</textarea>
              <span class="polaroid-back-mark" aria-hidden="true">SANCTUARY INSTAX · 背面题记</span>
            </div>
          </div>
        </figure>`;
      })
      .join("");

    wall.querySelectorAll("[data-wall-zoom]").forEach((img) => {
      img.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const it = items[Number(img.dataset.wallZoom)];
        if (it) openPhotoLightbox(it.photo.dataUrl, `${it.diary.diaryDate} · ${it.photo.caption || it.resolved.title || ""}`);
      });
    });

    wall.querySelectorAll("[data-wall-flip]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const card = btn.closest(".polaroid-wall-card");
        if (card) card.classList.toggle("is-flipped");
      });
    });

    const wallBackNoteTimers = new Map();
    wall.querySelectorAll("[data-wall-backnote]").forEach((ta) => {
      ta.addEventListener("click", (ev) => ev.stopPropagation());
      ta.addEventListener("input", () => {
        const idx = Number(ta.dataset.wallBacknote);
        const it = items[idx];
        if (!it) return;
        const val = ta.value;
        const frontFlip = ta.closest(".polaroid-wall-card")?.querySelector(".polaroid-face-front .polaroid-flip-btn");
        if (frontFlip) frontFlip.classList.toggle("has-note", Boolean(val.trim()));
        const prev = wallBackNoteTimers.get(idx);
        if (prev) window.clearTimeout(prev);
        wallBackNoteTimers.set(idx, window.setTimeout(() => {
          wallBackNoteTimers.delete(idx);
          persistWallDiaryPhotoBackNote(it, val);
        }, DIARY_CONSTRAINTS.BACKNOTE_DEBOUNCE_MS));
      });
    });
  }

  /* ======================== ZERO-TRACE BURN-AFTER-WRITING (树洞焚毁纸) ======================== */
  let fallbackBurnSeq = 0;
  let fallbackBurnRaf = 0;

  function cancelActiveBurn() {
    fallbackBurnSeq += 1;
    if (fallbackBurnRaf) {
      window.cancelAnimationFrame(fallbackBurnRaf);
      fallbackBurnRaf = 0;
    }
    window.StudyAtelier?.cancelPerlinBurn?.();
  }

  function openBurnModal() {
    cancelActiveBurn();
    $("burn-textarea").value = "";
    $("burn-textarea").hidden = false;
    $("burn-textarea").style.opacity = "1";
    $("burn-canvas").hidden = true;
    $("burn-afterglow").hidden = true;
    $("burn-count").textContent = "0 字";
    $("burn-ignite-btn").disabled = false;
    bridge().openModal("diary-burn-modal");
    window.setTimeout(() => $("burn-textarea")?.focus(), 80);
  }

  function igniteBurnPaper() {
    const ta = $("burn-textarea");
    const canvas = $("burn-canvas");
    const afterglow = $("burn-afterglow");
    const btn = $("burn-ignite-btn");
    if (!ta || !canvas) return;
    if (!ta.value.trim()) {
      bridge().showToast("先写下你想倾倒给火焰的心事吧", 1600);
      return;
    }
    cancelActiveBurn();
    if (window.StudyAtelier && typeof window.StudyAtelier.runPerlinBurn === "function") {
      window.StudyAtelier.runPerlinBurn({
        textarea: ta,
        canvas,
        afterglow,
        btn,
        countEl: $("burn-count"),
        afterglowTextEl: $("burn-afterglow-text"),
        quotes: AFTERGLOW_QUOTES
      });
      return;
    }

    const myBurnSeq = ++fallbackBurnSeq;
    btn.disabled = true;
    const rect = ta.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect.width));
    const h = Math.max(200, Math.round(rect.height));
    canvas.width = w;
    canvas.height = h;
    canvas.hidden = false;

    const ctx = canvas.getContext("2d");
    const sparks = Array.from({ length: 110 }, () => ({
      x: Math.random() * w,
      y: h * (0.35 + Math.random() * 0.65),
      vx: (Math.random() - 0.5) * 1.4,
      vy: -(1.1 + Math.random() * 2.8),
      size: 1.2 + Math.random() * 3.2,
      alpha: 0.7 + Math.random() * 0.3,
      hue: 16 + Math.random() * 30
    }));

    const startTime = performance.now();
    const duration = 1550;

    function frame(now) {
      if (myBurnSeq !== fallbackBurnSeq) {
        fallbackBurnRaf = 0;
        return;
      }
      const t = Math.min(1, (now - startTime) / duration);
      ta.style.opacity = String(Math.max(0, 1 - t * 1.4));
      ctx.clearRect(0, 0, w, h);

      // Subtle warm glow sweep rising bottom-to-top
      const glowY = h * (1 - t * 1.1);
      const grad = ctx.createLinearGradient(0, glowY - 40, 0, glowY + 50);
      grad.addColorStop(0, "rgba(255, 130, 50, 0)");
      grad.addColorStop(0.5, `rgba(245, 120, 48, ${(1 - t) * 0.36})`);
      grad.addColorStop(1, "rgba(40, 20, 12, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      for (const s of sparks) {
        s.x += s.vx + Math.sin(now * 0.008 + s.y * 0.04) * 0.45;
        s.y += s.vy;
        s.alpha = Math.max(0, (1 - t) * (0.65 + Math.random() * 0.35));
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${s.hue}, 96%, 62%, ${s.alpha})`;
        ctx.fill();
      }

      if (t < 1) {
        fallbackBurnRaf = requestAnimationFrame(frame);
      } else {
        fallbackBurnRaf = 0;
        // Completely zero out text from memory and release canvas backing store
        ta.value = "";
        ta.hidden = true;
        canvas.hidden = true;
        canvas.width = 0;
        canvas.height = 0;
        $("burn-count").textContent = "已化青烟";
        $("burn-afterglow-text").textContent = AFTERGLOW_QUOTES[Math.floor(Math.random() * AFTERGLOW_QUOTES.length)];
        afterglow.hidden = false;
      }
    }
    fallbackBurnRaf = requestAnimationFrame(frame);
  }

  /* ======================== BOUND LITERARY DIARY BOOK (PRINT PDF) ======================== */
  function openDiaryBookModal() {
    const sel = $("diary-book-period");
    const diaries = getDiaries();
    const months = Array.from(new Set(diaries.map((d) => d.diaryDate.slice(0, 7)))).sort().reverse();
    const years = Array.from(new Set(diaries.map((d) => d.diaryDate.slice(0, 4)))).sort().reverse();
    const printableCount = diaries.filter((d) => !d.isLocked || dState.unlockedCache.has(d.id)).length;
    const opts = [`<option value="all">全部可印日记 (${printableCount} 篇)</option>`];
    years.forEach((y) => opts.push(`<option value="y:${y}">${y} 年度手卷</option>`));
    months.forEach((m) => opts.push(`<option value="m:${m}">${m} 月刊手卷</option>`));
    sel.innerHTML = opts.join("");
    renderDiaryBookPreview();
    bridge().openModal("diary-book-modal");
  }

  function renderDiaryBookPreview() {
    const body = $("diary-book-preview");
    const period = $("diary-book-period")?.value || "all";
    const items = getDiaries()
      .filter((d) => {
        if (period.startsWith("y:")) return d.diaryDate.startsWith(period.slice(2));
        if (period.startsWith("m:")) return d.diaryDate.startsWith(period.slice(2));
        return true;
      })
      .map(resolveDiaryForDisplay)
      .filter((d) => !d.isLocked || d.isTemporarilyUnlocked)
      .sort((a, b) => a.diaryDate.localeCompare(b.diaryDate));

    if (!items.length) {
      body.innerHTML = `<div class="diary-empty-state"><p>该时间段暂无可排版的明文日记（火漆加密日记需在书房内启封后才会收录入册）。</p></div>`;
      return;
    }

    const totalWords = items.reduce((sum, d) => sum + (Number(d.wordCount) || 0), 0);
    const periodTitle = period === "all" ? "岁时手卷全集" : period.startsWith("y:") ? `${period.slice(2)} 年度日记书` : `${period.slice(2)} 月度手卷`;

    const tocHtml = items
      .map((d, i) => `<li><span>${String(i + 1).padStart(2, "0")}. ${escapeHtml(d.diaryDate)}</span><em>${escapeHtml(d.title || "无题随笔")}</em></li>`)
      .join("");

    const coverSealHtml = window.StudySeal?.renderSealHtml?.({ size: "md", className: "book-cover-seal" }) || "";
    const entrySealHtml = window.StudySeal?.renderSealHtml?.({ size: "sm", className: "book-entry-seal" }) || "";

    const chaptersHtml = items
      .map((d) => {
        const m = MOOD_MAP[d.moodColor] || MOOD_PALETTE[0];
        const lunar = getLunarAndSolar(d.diaryDate);
        const sensory = [d.weather, d.location, d.bgm ? `♪ ${d.bgm}` : ""].filter(Boolean).join(" · ");
        const paragraphs = (d.content || "")
          .split(/\n{2,}/)
          .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
          .join("");
        const photosHtml = (d.photos || []).length
          ? `<div class="book-photos">${d.photos
              .map(
                (p) => {
                  const safeUrl = sanitizeImageDataUrl(p.dataUrl);
                  return safeUrl
                    ? `<figure class="book-photo"><img src="${escapeHtml(safeUrl)}" alt="${escapeHtml(p.caption || "")}" decoding="async">${p.caption ? `<figcaption>${escapeHtml(p.caption)}</figcaption>` : ""}</figure>`
                    : "";
                }
              )
              .join("")}</div>`
          : "";
        return `
          <article class="book-entry">
            <header class="book-entry-head">
              <span class="book-entry-date">${escapeHtml(formatCnDate(d.diaryDate))} · ${escapeHtml(lunar)}</span>
              <span class="book-entry-mood"><i style="background:${m.hex}"></i>${escapeHtml(m.name)} · ${escapeHtml(m.mood)}</span>
            </header>
            <h3 class="book-entry-title">${escapeHtml(d.title || "无题随笔")}</h3>
            ${sensory ? `<p class="book-entry-sensory">${escapeHtml(sensory)}</p>` : ""}
            <div class="book-entry-body">${paragraphs}</div>
            ${photosHtml}
            ${entrySealHtml ? `<footer class="book-entry-colophon">${entrySealHtml}</footer>` : ""}
          </article>`;
      })
      .join("");

    body.innerHTML = `
      <div class="book-cover">
        <p class="book-cover-kicker">WARM STUDY PERSONAL EDITION</p>
        <h2>案头日记 · ${escapeHtml(periodTitle)}</h2>
        <div class="book-cover-colophon">
          <p class="book-cover-meta">收录 ${items.length} 篇 · 共 ${totalWords.toLocaleString("en-US")} 字 · 私人珍藏印本</p>
          ${coverSealHtml}
        </div>
      </div>
      <section class="book-toc">
        <h4>目录 · CONTENTS</h4>
        <ul>${tocHtml}</ul>
      </section>
      <div class="book-chapters">${chaptersHtml}</div>
    `;
  }

  /* ======================== SUB-TAB & CROSS-STUDY BRIDGES ======================== */
  function switchSubTab(tab) {
    dState.subTab = tab === "archive" ? "archive" : "write";
    document.querySelectorAll("[data-diary-subtab]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.diarySubtab === dState.subTab);
    });
    $("diary-sub-write").hidden = dState.subTab !== "write";
    $("diary-sub-archive").hidden = dState.subTab !== "archive";
    if (dState.subTab === "archive") renderArchiveSubView();
    window.requestAnimationFrame(() => bridge()?.syncAllSliders?.());
  }

  function getSelectedOrSummaryText() {
    const ta = $("diary-content-input");
    if (ta && !dState.isThreeLine && ta.selectionEnd > ta.selectionStart) {
      const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd).trim();
      if (sel) return sel;
    }
    const content = getActiveContentText().trim();
    const title = ($("diary-title-input")?.value || "").trim();
    return content.slice(0, 260) || title;
  }

  /* ======================== EVENT BINDING ======================== */
  let bound = false;
  function bindDiaryEvents() {
    if (bound) return;
    bound = true;

    // Sub-tab switch
    document.querySelectorAll("[data-diary-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => switchSubTab(btn.dataset.diarySubtab));
    });

    // Archive mode switch (list vs polaroid wall)
    document.querySelectorAll("[data-diary-archive-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        dState.archiveMode = btn.dataset.diaryArchiveMode;
        document.querySelectorAll("[data-diary-archive-mode]").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderArchiveSubView();
      });
    });

    let diarySearchTimer = 0;
    $("diary-archive-search")?.addEventListener("input", (ev) => {
      dState.archiveSearch = ev.target.value || "";
      if (diarySearchTimer) window.clearTimeout(diarySearchTimer);
      diarySearchTimer = window.setTimeout(() => {
        diarySearchTimer = 0;
        renderArchiveList();
      }, 150);
    });

    // Date navigation
    $("diary-prev-day")?.addEventListener("click", () => loadDateForWriting(shiftDate(dState.selectedDate || getTodayStr(), -1)));
    $("diary-next-day")?.addEventListener("click", () => loadDateForWriting(shiftDate(dState.selectedDate || getTodayStr(), 1)));
    $("diary-today-btn")?.addEventListener("click", () => loadDateForWriting(getTodayStr()));
    $("diary-date-input")?.addEventListener("change", (ev) => {
      if (ev.target.value) loadDateForWriting(ev.target.value);
    });

    // Paper textures
    document.querySelectorAll("[data-paper-style]").forEach((btn) => {
      btn.addEventListener("click", () => {
        dState.paperStyle = btn.dataset.paperStyle;
        applySheetAppearance();
        markDirty();
      });
    });

    // 3-Line mode toggle
    $("diary-threeline-toggle")?.addEventListener("click", () => {
      if (!dState.isThreeLine) {
        const [l1, l2, l3] = parseThreeLineContent($("diary-content-input")?.value || "");
        $("diary-tl-1").value = l1;
        $("diary-tl-2").value = l2;
        $("diary-tl-3").value = l3;
        dState.isThreeLine = true;
      } else {
        const merged = composeThreeLineContent();
        if (merged) $("diary-content-input").value = merged;
        dState.isThreeLine = false;
      }
      applySheetAppearance();
      autoGrowTextarea($("diary-content-input"));
      markDirty();
    });

    // Typewriter center-focus toggle
    $("diary-typewriter-toggle")?.addEventListener("click", () => {
      dState.typewriterMode = !dState.typewriterMode;
      applySheetAppearance();
      if (dState.typewriterMode) {
        $("diary-content-input")?.focus();
        centerTypewriterCaret();
        bridge().showToast("已开启打字机居中聚焦模式（再点一次即可退出）", 1800);
      }
    });

    // Insert /now timestamp button
    $("diary-insert-now-btn")?.addEventListener("click", () => insertTimestampFragment(false));

    // Mobile sensory letterhead toggle (keeps weather/location/BGM tucked neatly on phones)
    $("diary-sensory-toggle")?.addEventListener("click", () => {
      const row = $("diary-sensory-row");
      const btn = $("diary-sensory-toggle");
      if (!row || !btn) return;
      const nextOpen = !row.classList.contains("is-mobile-open");
      row.classList.toggle("is-mobile-open", nextOpen);
      btn.setAttribute("aria-expanded", String(nextOpen));
      btn.textContent = nextOpen ? "收起 ▴" : "天气/地点 ▾";
    });

    // Unified Caret-Tracked Slash Commands inside Free Diary + Smart List Continuation
    const DIARY_SLASH_COMMANDS = [
      { key: "/now", label: "落此时刻地标", insert: () => formatTimestampFragment() },
      { key: "/time", label: "当前时间", insert: () => `[${bridge()?.getStudyClockNow?.().hhmm || ""}] ` },
      { key: "/todo", label: "清单事项", insert: () => "- [ ] " },
      { key: "/quote", label: "摘录引用", insert: () => "> " },
      { key: "/book", label: "书名标记", insert: () => "《》" },
      { key: "/idea", label: "灵感火花", insert: () => "**灵感**：" },
      { key: "/hr", label: "雅致分隔线", insert: () => "\n\n---\n\n" }
    ];

    // Auto-detect /now + unified slash menu + smart list Enter + auto-grow + typewriter centering
    const contentTa = $("diary-content-input");
    const syncDiaryTaChanged = () => {
      autoGrowTextarea(contentTa);
      markDirty();
      if (dState.typewriterMode) centerTypewriterCaret();
    };
    contentTa?.addEventListener("input", () => {
      syncDiaryTaChanged();
      bridge()?.handleSlashCheck?.(contentTa, null, DIARY_SLASH_COMMANDS, () => syncDiaryTaChanged());
    });
    contentTa?.addEventListener("keydown", (ev) => {
      if (bridge()?.handleSlashKeydown?.(ev, contentTa, null)) return;
      if ((ev.key === " " || ev.key === "Enter") && contentTa.selectionStart === contentTa.selectionEnd) {
        const before = contentTa.value.slice(0, contentTa.selectionStart);
        if (/(^|\s)\/now$/i.test(before)) {
          ev.preventDefault();
          bridge()?.hideSlashMenu?.();
          insertTimestampFragment(true);
          return;
        }
      }
      bridge()?.handleSmartListEnter?.(ev, contentTa, syncDiaryTaChanged);
    });

    // Other field change listeners
    ["diary-title-input", "diary-weather-input", "diary-location-input", "diary-bgm-input", "diary-tags-input", "diary-tl-1", "diary-tl-2", "diary-tl-3"].forEach((id) => {
      $(id)?.addEventListener("input", markDirty);
    });

    // Polaroid photo upload
    $("diary-photo-input")?.addEventListener("change", async (ev) => {
      const files = Array.from(ev.target.files || []);
      ev.target.value = "";
      if (!files.length) return;
      const room = 4 - dState.photos.length;
      if (room <= 0) {
        bridge().showToast("每篇日记最多贴 4 张拍立得照片", 1800);
        return;
      }
      for (const file of files.slice(0, room)) {
        try {
          const item = await compressImageToPolaroid(file);
          dState.photos.push(item);
        } catch (err) {
          bridge().showToast(err.message || "图片处理失败", 1800);
        }
      }
      renderPolaroidStrip();
      markDirty();
      bridge().showToast("已压缩为轻盈拍立得贴纸并清除定位信息", 1800);
    });

    // Star / Save / Delete
    $("diary-star-btn")?.addEventListener("click", () => {
      dState.isStarred = !dState.isStarred;
      applySheetAppearance();
      markDirty();
    });
    $("diary-save-btn")?.addEventListener("click", () => saveCurrentDiary());
    $("diary-delete-btn")?.addEventListener("click", deleteCurrentDiary);

    // Wax-seal E2EE lock/unlock
    $("diary-lock-btn")?.addEventListener("click", () => {
      const current = dState.activeDiaryId ? getDiaries().find((d) => d.id === dState.activeDiaryId) : null;
      if (current?.isLocked && !dState.unlockedCache.has(current.id)) {
        openLockModal("unlock", current.id);
      } else {
        openLockModal("lock", dState.activeDiaryId);
      }
    });
    $("diary-curtain-unlock-btn")?.addEventListener("click", () => {
      if (dState.activeDiaryId) openLockModal("unlock", dState.activeDiaryId);
    });
    $("diary-lock-form")?.addEventListener("submit", handleLockFormSubmit);

    // Burn-After-Writing modal
    $("diary-open-burn-btn")?.addEventListener("click", openBurnModal);
    $("burn-textarea")?.addEventListener("input", (ev) => {
      const len = (ev.target.value || "").replace(/\s+/g, "").length;
      $("burn-count").textContent = `${len} 字`;
    });
    $("burn-ignite-btn")?.addEventListener("click", igniteBurnPaper);
    $("burn-again-btn")?.addEventListener("click", openBurnModal);

    // Diary Book Print modal
    $("diary-open-book-btn")?.addEventListener("click", openDiaryBookModal);
    $("diary-book-period")?.addEventListener("change", renderDiaryBookPreview);
    $("diary-book-print-btn")?.addEventListener("click", async () => {
      const printBtn = $("diary-book-print-btn");
      if (printBtn?.disabled) return;
      if (printBtn) printBtn.disabled = true;
      try {
        const preview = $("diary-book-preview");
        const imgs = preview ? Array.from(preview.querySelectorAll("img")) : [];
        if (imgs.length) {
          await Promise.allSettled(
            imgs.map((img) => {
              if (img.complete && img.naturalWidth > 0) {
                return typeof img.decode === "function" ? img.decode() : Promise.resolve();
              }
              return new Promise((resolve) => {
                img.addEventListener("load", () => {
                  if (typeof img.decode === "function") img.decode().then(resolve, resolve);
                  else resolve();
                }, { once: true });
                img.addEventListener("error", resolve, { once: true });
              });
            })
          );
        }
        document.body.classList.add("is-printing-diary-book");
        let cleaned = false;
        let fallbackTimer = null;
        const cleanup = () => {
          if (cleaned) return;
          cleaned = true;
          if (fallbackTimer) {
            window.clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
          document.body.classList.remove("is-printing-diary-book");
        };
        window.addEventListener("afterprint", cleanup, { once: true });
        fallbackTimer = window.setTimeout(cleanup, 15000);
        window.print();
      } finally {
        if (printBtn) printBtn.disabled = false;
      }
    });

    // Cross-Study Bridges
    $("diary-to-insight-btn")?.addEventListener("click", () => {
      const snippet = getSelectedOrSummaryText();
      if (!snippet) {
        bridge().showToast("请先写下或划选一段值得沉淀的感悟", 1600);
        return;
      }
      bridge().openInsightModal({
        title: ($("diary-title-input")?.value || "").trim().slice(0, 60) || `日记灵感 · ${dState.selectedDate}`,
        content: snippet,
        sourceDate: dState.selectedDate || getTodayStr(),
        sourceLabel: `案头日记 · ${dState.selectedDate || getTodayStr()}`
      });
    });

    $("diary-to-glimmer-btn")?.addEventListener("click", () => {
      const snippet = getSelectedOrSummaryText();
      if (!snippet) {
        bridge().showToast("请先写下或划选一段微光记录", 1600);
        return;
      }
      bridge().appendToTodayGlimmer(snippet);
    });

    // Release heavy modal DOM/Image memory on close
    window.addEventListener("study:modal-closed", (ev) => {
      const modalId = ev?.detail?.id;
      if (modalId === "diary-photo-modal") {
        const img = $("diary-photo-img");
        if (img) img.removeAttribute("src");
      } else if (modalId === "diary-book-modal") {
        const preview = $("diary-book-preview");
        if (preview) preview.innerHTML = "";
      } else if (modalId === "diary-burn-modal") {
        cancelActiveBurn();
        const canvas = $("burn-canvas");
        if (canvas) { canvas.width = 0; canvas.height = 0; }
      }
    });

    // Ctrl+S / Cmd+S shortcut while inside Diary view
    document.addEventListener("keydown", (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") {
        const anyModalOpen =
          document.body.classList.contains("is-modal-open") ||
          Array.from(document.querySelectorAll(".modal-overlay")).some((m) =>
            window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(m) : !m.hidden
          );
        if (bridge()?.state?.activeView === "diary" && dState.subTab === "write" && !anyModalOpen) {
          ev.preventDefault();
          saveCurrentDiary();
        }
      }
    });
  }

  function onBootstrap() {
    bindDiaryEvents();
    updateDockDiaryBadge();
    if (!dState.selectedDate) dState.selectedDate = getTodayStr();
    if (bridge()?.state?.activeView === "diary") {
      loadDateForWriting(dState.selectedDate);
    }
  }

  function onEnterView() {
    bindDiaryEvents();
    updateDockDiaryBadge();
    const targetDate = dState.selectedDate || getTodayStr();
    if (!dState.activeDiaryId && !$("diary-content-input")?.value) {
      loadDateForWriting(targetDate);
    } else {
      renderDayEntriesStrip();
      renderOnThisDayPostcard();
      if (dState.subTab === "archive") renderArchiveSubView();
    }
  }

  window.StudyDiary = {
    init: bindDiaryEvents,
    onBootstrap,
    onEnterView,
    loadDiaryIntoEditor,
    loadBlankDiaryForDate,
    openBurnModal,
    openLockModal,
    openDiaryBookModal,
    renderDiaryBookPreview,
    switchSubTab,
    insertTimestampFragment,
    flushDirtyDiary,
    wipeSessionSecrets,
    getDiaries,
    resolveDiaryForDisplay,
    getLunarAndSolar,
    dState,
    DIARY_CONSTRAINTS,
    MOOD_PALETTE,
    MOOD_MAP,
    AFTERGLOW_QUOTES
  };

  bindDiaryEvents();
})();
