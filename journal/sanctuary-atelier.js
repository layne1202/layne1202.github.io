/**
 * Sanctuary Atelier — Cinematic Warm Study Interactive Engine
 * Zero-breakage visual, tactile, audio-resonance, and cross-module upgrade layer.
 * Built cleanly on top of window.StudyDiaryBridge and window.StudyDiary.
 */
(function () {
  "use strict";

  const REDUCED_MOTION = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const BRASS_INBOX_KEY = "study-brass-inbox-v1";
  const ASSET_VER = (() => {
    try {
      const src = document.currentScript?.src || "";
      const m = src.match(/[?&]v=([^&]+)/);
      if (m && m[1]) return decodeURIComponent(m[1]);
    } catch {}
    return "20270101d";
  })();
  const BUILTIN_WINDOW_SCENES = new Set(["campus_jiangwan", "courtyard_hills"]);
  const $ = (id) => document.getElementById(id);

  const scriptLoadCache = new Map();
  let windowGalleryLoaded = false;
  let windowGalleryPromise = null;
  let studyBirdsPromise = null;
  let bokehWakeFn = null;
  let dustSyncFn = null;
  let stopTeaSteamFn = null;

  function loadScriptOnce(src) {
    if (scriptLoadCache.has(src)) return scriptLoadCache.get(src);
    const p = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = false;
      s.onload = () => resolve(true);
      s.onerror = () => {
        scriptLoadCache.delete(src);
        reject(new Error(`Failed to load ${src}`));
      };
      document.head.appendChild(s);
    });
    scriptLoadCache.set(src, p);
    return p;
  }

  function ensureWindowGalleryLoaded() {
    if (windowGalleryLoaded || (window.StudyWindowScenes?.list?.().length || 0) > 2) {
      windowGalleryLoaded = true;
      return Promise.resolve(true);
    }
    if (windowGalleryPromise) return windowGalleryPromise;
    windowGalleryPromise = loadScriptOnce(`sanctuary-window-gallery.js?v=${ASSET_VER}`)
      .then(() => loadScriptOnce(`sanctuary-window-gallery-world.js?v=${ASSET_VER}`))
      .then(() => {
        windowGalleryLoaded = true;
        syncWindowSceneAndSeasonUi();
        syncWindowCelestialTelemetry();
        bokehWakeFn?.(true);
        return true;
      })
      .catch(() => {
        windowGalleryPromise = null;
        return false;
      });
    return windowGalleryPromise;
  }

  function ensureStudyBirdsLoaded() {
    if (studyBirdsCtrl) return Promise.resolve(studyBirdsCtrl);
    if (window.StudyBirds && typeof window.StudyBirds.init === "function") {
      studyBirdsCtrl = initStudyBirdSystem();
      return Promise.resolve(studyBirdsCtrl);
    }
    if (studyBirdsPromise) return studyBirdsPromise;
    studyBirdsPromise = loadScriptOnce(`sanctuary-birds-data.js?v=${ASSET_VER}`)
      .then(() => loadScriptOnce(`sanctuary-pigeon-letters.js?v=${ASSET_VER}`))
      .then(() => loadScriptOnce(`sanctuary-birds.js?v=${ASSET_VER}`))
      .then(() => {
        if (!studyBirdsCtrl) studyBirdsCtrl = initStudyBirdSystem();
        return studyBirdsCtrl;
      })
      .catch(() => {
        studyBirdsPromise = null;
        return null;
      });
    return studyBirdsPromise;
  }

  function syncBootBirdJournalBadge() {
    const cntEl = $("bird-journal-count");
    if (!cntEl || studyBirdsCtrl) return;
    try {
      const raw = JSON.parse(localStorage.getItem("study-bird-journal-v1") || "null");
      const discovered = raw && raw.species && typeof raw.species === "object" ? Object.keys(raw.species).length : 0;
      cntEl.textContent = `${discovered}/56`;
    } catch {}
  }

  function bridge() {
    return window.StudyDiaryBridge;
  }

  function diaryApi() {
    return window.StudyDiary;
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* ============================================================================
     UNIFIED PHYSICAL ROOM ILLUMINATION: DIEGETIC HOVER LAMP × WEATHER × INCENSE
     - Daytime (morning/afternoon/dusk): lamp defaults OFF (physically seated, unlit),
       weather modulates whole-page daylight & sunbeams; user hovers lamp or clicks
       pull-chain to switch ON anytime for warm reading fill.
     - Nighttime (night): lamp defaults ON; dimmer modulates entire room luminance;
       lighting incense adds a subtle physical +10% candlelight warm lift (night-only).
     ============================================================================ */
  const LAMP_BRIGHTNESS_KEY = "study-lamp-brightness";
  const INCENSE_NIGHT_BOOST_PCT = 10;
  let lampBrightnessPct = 65;
  let dayLampOn = false;   // Daytime strictly defaults OFF
  let nightLampOn = true;  // Nighttime strictly defaults ON
  let lampSwitchAudioCtx = null;
  let latestAstroSnapshot = null;

  function isNightPhaseActive() {
    return (
      document.body.classList.contains("dark-mode") ||
      document.body.getAttribute("data-time-phase") === "night"
    );
  }

  function isLampCurrentlyOn() {
    return isNightPhaseActive() ? nightLampOn : dayLampOn;
  }

  function setLampPower(nextOn) {
    if (isNightPhaseActive()) {
      nightLampOn = Boolean(nextOn);
    } else {
      dayLampOn = Boolean(nextOn);
    }
  }

  let lampSwitchSuspendTimer = 0;

  function playBrassSwitchClick(turningOn) {
    try {
      const soundscape = bridge()?.studySoundscape;
      const sharedCtx = soundscape?.isActive?.() ? soundscape.ensureCtx?.() : null;
      let ctx = sharedCtx;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!lampSwitchAudioCtx) lampSwitchAudioCtx = new AC();
        ctx = lampSwitchAudioCtx;
      }
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(turningOn ? 1480 : 1080, now);
      osc.frequency.exponentialRampToValueAtTime(turningOn ? 520 : 380, now + 0.022);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.028, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.032);
      if (!sharedCtx && lampSwitchAudioCtx) {
        if (lampSwitchSuspendTimer) window.clearTimeout(lampSwitchSuspendTimer);
        lampSwitchSuspendTimer = window.setTimeout(() => {
          lampSwitchSuspendTimer = 0;
          if (lampSwitchAudioCtx && lampSwitchAudioCtx.state === "running") {
            lampSwitchAudioCtx.suspend().catch(() => {});
          }
        }, 250);
      }
    } catch {}
  }

  function triggerPullChainAnimation() {
    const chain = $("lamp-pull-chain");
    if (!chain || REDUCED_MOTION) return;
    chain.classList.remove("is-pulling");
    void chain.getBoundingClientRect();
    chain.classList.add("is-pulling");
    window.setTimeout(() => chain.classList.remove("is-pulling"), 230);
  }

  /* True Astronomical Lunar Phase Calculator (Synodic Month 29.53059d from J2000 Epoch) */
  function computeLunarPhase(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    const SYNODIC = 29.53058867;
    const EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
    const days = (d.getTime() - EPOCH_MS) / 86400000;
    const age = ((days % SYNODIC) + SYNODIC) % SYNODIC;
    const phaseFrac = age / SYNODIC; // 0 = New, 0.25 = First Quarter, 0.5 = Full, 0.75 = Last Quarter
    const illumination = 0.5 * (1 - Math.cos(phaseFrac * Math.PI * 2));
    let name = "新月";
    if (phaseFrac < 0.03 || phaseFrac >= 0.97) name = "新月";
    else if (phaseFrac < 0.22) name = "峨眉月";
    else if (phaseFrac < 0.28) name = "上弦月";
    else if (phaseFrac < 0.47) name = "盈凸月";
    else if (phaseFrac < 0.53) name = "满月";
    else if (phaseFrac < 0.72) name = "亏凸月";
    else if (phaseFrac < 0.78) name = "下弦月";
    else name = "残月";
    return { age, phaseFrac, illumination, name };
  }

  function applyRoomIllumination() {
    const isNight = isNightPhaseActive();
    const lampOn = isLampCurrentlyOn();
    const weather = getCurrentWindowWeather();
    const isIncenseLit = Boolean(incenseState.burning);
    const incenseBoostActive = isNight && isIncenseLit;
    const root = document.documentElement;

    document.body.classList.toggle("is-lamp-lit", lampOn);
    document.body.classList.toggle("is-lamp-off", !lampOn);
    document.body.classList.toggle("is-night-incense-boost", incenseBoostActive);
    document.body.setAttribute("data-weather-light", isNight ? "night" : weather);

    const statusText = isNight
      ? lampOn
        ? "深夜默认亮灯"
        : "静夜关灯 · 仅留月色"
      : lampOn
        ? "日间手动补光中"
        : "日间默认关闭";

    document.querySelectorAll("[data-lamp-power-toggle]").forEach((btn) => {
      btn.classList.toggle("is-on", lampOn);
      btn.setAttribute("aria-pressed", String(lampOn));
      btn.textContent = lampOn ? "已点亮" : "已熄灯";
    });
    document.querySelectorAll("[data-lamp-status]").forEach((el) => {
      el.textContent = statusText;
    });
    document.querySelectorAll("[data-lamp-controls]").forEach((el) => {
      el.hidden = !lampOn;
    });
    document.querySelectorAll("[data-lamp-slider]").forEach((sl) => {
      if (Number(sl.value) !== lampBrightnessPct) sl.value = String(lampBrightnessPct);
    });
    document.querySelectorAll("[data-lamp-preset]").forEach((btn) => {
      btn.classList.toggle("is-active", lampOn && Number(btn.dataset.lampPreset) === lampBrightnessPct);
    });

    const boostPct = incenseBoostActive ? INCENSE_NIGHT_BOOST_PCT : 0;
    const effectivePct = lampOn
      ? Math.min(112, lampBrightnessPct + boostPct)
      : incenseBoostActive
        ? 18
        : 0;
    const norm = effectivePct / 100; // 0 .. 1.12

    const valLabel = !lampOn
      ? "关"
      : incenseBoostActive
        ? `${lampBrightnessPct}%+${boostPct}%`
        : `${lampBrightnessPct}%`;

    document.querySelectorAll("[data-lamp-val]").forEach((el) => {
      el.textContent = valLabel;
    });
    document.querySelectorAll("[data-lamp-boost-badge]").forEach((el) => {
      el.hidden = !incenseBoostActive;
    });

    const showRainTip = !isNight && !lampOn && (weather === "rain" || weather === "cloudy");
    const rainTipText =
      weather === "rain"
        ? "窗外阴雨光线偏暗 · 可点亮台灯补光"
        : "窗外薄雾天光柔和 · 可按需点亮台灯";
    document.querySelectorAll("[data-lamp-weather-hint]").forEach((el) => {
      el.hidden = !showRainTip;
      if (showRainTip) el.textContent = rainTipText;
    });

    if (isNight) {
      // === NIGHTTIME: Pure Additive Desk Lamp on Top of Clean Baseline Night Brightness (Wide Perceptual 3-Tier Range!) ===
      root.style.setProperty("--room-shade-color", "rgba(7, 5, 4, 1)");
      root.style.setProperty("--room-shade-opacity", "0");
      root.style.setProperty("--room-glow-opacity", "0");

      if (!lampOn) {
        const incGlow = incenseBoostActive ? 0.045 : 0;
        root.style.setProperty("--lamp-brighten-opacity", "0");
        root.style.setProperty("--lamp-room-glow-opacity", incGlow.toFixed(3));
        root.style.setProperty("--lamp-beam-opacity", "0");
        root.style.setProperty("--lamp-bulb-opacity", "0");
        root.style.setProperty("--lamp-cone-opacity", "0");
        root.style.setProperty("--lamp-pool-opacity", "0");
        root.style.setProperty("--night-vignette-opacity", "0.76");
        root.style.setProperty("--lamp-dust-opacity", "0.28");
        root.style.setProperty("--lamp-paper-sheen", "0.02");
      } else {
        // Perceptual gamma curve so 微芒 (25%) / 温润 (65%) / 明朗 (100%) have dramatic, unmistakable visual separation!
        const p = Math.pow(Math.max(0, Math.min(1.12, norm)), 1.58); // 25% -> 0.112, 65% -> 0.506, 100% -> 1.00, 110% -> 1.16
        const brightenOp = Math.min(1.0, p * 0.96);                   // 25% -> 0.108, 65% -> 0.486, 100% -> 0.96, 110% -> 1.00
        const roomLampGlowOp = Math.min(0.96, 0.03 + p * 0.85);       // 25% -> 0.125, 65% -> 0.460, 100% -> 0.88, 110% -> 0.96
        root.style.setProperty("--lamp-brighten-opacity", brightenOp.toFixed(3));
        root.style.setProperty("--lamp-room-glow-opacity", roomLampGlowOp.toFixed(3));
        root.style.setProperty("--lamp-beam-opacity", Math.min(1.0, 0.12 + p * 0.88).toFixed(3));
        root.style.setProperty("--lamp-bulb-opacity", Math.min(1.0, 0.24 + Math.pow(norm, 1.1) * 0.76).toFixed(3));
        root.style.setProperty("--lamp-cone-opacity", Math.min(1.0, 0.10 + p * 0.90).toFixed(3));
        root.style.setProperty("--lamp-pool-opacity", Math.min(1.0, 0.09 + p * 0.91).toFixed(3));
        // Wide-open perimeter at 100% 明朗 (0.76 -> 0.68 at 微芒 -> 0.42 at 温润 -> 0.08 at 明朗!)
        root.style.setProperty("--night-vignette-opacity", Math.max(0.06, 0.76 - p * 0.68).toFixed(3));
        root.style.setProperty("--lamp-dust-opacity", Math.min(0.96, 0.30 + p * 0.64).toFixed(3));
        root.style.setProperty("--lamp-paper-sheen", Math.min(0.24, 0.025 + p * 0.205).toFixed(3));
      }
      return;
    }

    // === DAYTIME (Morning / Afternoon / Dusk): Ambient Weather Layer + Independent Additive Desk Lamp Layer ===
    const phase = document.body.getAttribute("data-time-phase") || "afternoon";
    let baseShadeColor = "rgba(22, 32, 44, 1)";
    let baseShadeOp = 0;
    let baseGlowBg = "radial-gradient(ellipse 88% 78% at 78% 18%, rgba(255, 248, 232, 0.26), transparent 76%)";
    let baseGlowOp = 0;

    const wDetailRoom = liveWeatherMeta.detail || (weather === "cloudy" ? "fog-moderate" : weather);
    const wIntenRoom = Number.isFinite(Number(liveWeatherMeta.intensity)) ? Math.max(0.12, Math.min(1, Number(liveWeatherMeta.intensity))) : 0.72;
    if (weather === "rain") {
      baseShadeColor = phase === "dusk" ? "rgba(28, 24, 34, 1)" : "rgba(20, 32, 44, 1)";
      const rainDimScale = 0.38 + wIntenRoom * 0.72; // 毛毛雨 subtle dim -> 大雨/雷阵雨 rich mood!
      baseShadeOp = (phase === "dusk" ? 0.155 : 0.142) * rainDimScale;
    } else if (weather === "cloudy") {
      baseShadeColor = "rgba(30, 36, 42, 1)";
      const cloudDimScale = wDetailRoom === "partly-cloudy" ? 0.45 : wDetailRoom === "fog-light" ? 0.58 : wDetailRoom === "fog-dense" ? 1.25 : 0.92;
      baseShadeOp = 0.072 * cloudDimScale;
    } else if (weather === "snow") {
      baseShadeOp = 0;
      const snowBounce = 0.48 + wIntenRoom * 0.64; // 零星小雪 subtle -> 大雪/暴雪 crisp bright snow albedo!
      baseGlowBg = "radial-gradient(ellipse 95% 88% at 68% 24%, rgba(226, 238, 252, 0.36), rgba(212, 228, 246, 0.14) 68%, transparent 100%)";
      baseGlowOp = 0.27 * snowBounce;
    } else {
      baseShadeOp = 0;
      baseGlowOp = phase === "dusk" ? 0.06 : 0.1;
    }

    // Keep ambient weather layer completely untouched when toggling lamp -> zero gradient swap flash!
    root.style.setProperty("--room-shade-color", baseShadeColor);
    root.style.setProperty("--room-shade-opacity", baseShadeOp.toFixed(3));
    root.style.setProperty("--room-glow-bg", baseGlowBg);
    root.style.setProperty("--room-glow-opacity", baseGlowOp.toFixed(3));

    // Pure additive warm tungsten + multiplicative brightness lift on dedicated layers
    if (lampOn) {
      const p = Math.pow(Math.max(0, Math.min(1.0, norm)), 1.55); // 25% -> 0.117, 65% -> 0.513, 100% -> 1.00
      root.style.setProperty("--lamp-brighten-opacity", Math.min(1.0, p * 0.96).toFixed(3));
      root.style.setProperty("--lamp-room-glow-opacity", Math.min(0.76, 0.04 + p * 0.72).toFixed(3));
      root.style.setProperty("--lamp-beam-opacity", Math.min(0.95, 0.12 + p * 0.83).toFixed(3));
      root.style.setProperty("--lamp-bulb-opacity", Math.min(1.0, 0.26 + Math.pow(norm, 1.1) * 0.74).toFixed(3));
      root.style.setProperty("--lamp-cone-opacity", Math.min(0.9, 0.10 + p * 0.80).toFixed(3));
      root.style.setProperty("--lamp-pool-opacity", Math.min(0.85, 0.08 + p * 0.77).toFixed(3));
    } else {
      root.style.setProperty("--lamp-brighten-opacity", "0");
      root.style.setProperty("--lamp-room-glow-opacity", "0");
      root.style.setProperty("--lamp-beam-opacity", "0");
      root.style.setProperty("--lamp-bulb-opacity", "0");
      root.style.setProperty("--lamp-cone-opacity", "0");
      root.style.setProperty("--lamp-pool-opacity", "0");
    }

    root.style.removeProperty("--night-vignette-opacity");
    root.style.removeProperty("--lamp-dust-opacity");
    root.style.removeProperty("--lamp-paper-sheen");
  }

  // Alias preserved for any internal caller
  function applyNightLampLuminance() {
    applyRoomIllumination();
  }

  function initNightLampDimmer() {
    try {
      const saved = Number(localStorage.getItem(LAMP_BRIGHTNESS_KEY));
      if (Number.isFinite(saved) && saved >= 15 && saved <= 100) {
        lampBrightnessPct = Math.round(saved);
      }
    } catch {}

    const toggleLampPower = (withPullAnim = true) => {
      const nextOn = !isLampCurrentlyOn();
      setLampPower(nextOn);
      if (withPullAnim) triggerPullChainAnimation();
      playBrassSwitchClick(nextOn);
      applyRoomIllumination();
      bridge()?.showToast?.(
        nextOn
          ? isNightPhaseActive()
            ? "已点亮深夜复古台灯"
            : "已点亮案头台灯 · 暖光补光中"
          : isNightPhaseActive()
            ? "已熄灭台灯 · 进入月色静夜"
            : "已关闭案头台灯",
        1500
      );
    };

    // Synced Power Switches (both on-lamp hover HUD & narrow/mobile popover)
    document.querySelectorAll("[data-lamp-power-toggle]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        toggleLampPower(true);
      });
    });

    // Zero-Lag Analog Slider Scrubbing + Explicit Right-Click HUD (Left-Click Directly Toggles Lamp)
    let isScrubbing = false;
    const dock = $("desk-lamp-fixture-dock");
    const clickTarget = $("lamp-click-target");

    const openHud = () => {
      if (!dock) return;
      bridge()?.closeAllPopovers?.("lamp-hover-hud");
      dock.classList.add("is-hud-open");
    };

    const closeHud = () => {
      if (!dock) return;
      const ae = document.activeElement;
      if (ae && dock.contains(ae) && typeof ae.blur === "function") {
        ae.blur();
      }
      dock.classList.remove("is-hud-open");
    };

    const toggleHud = () => {
      if (!dock) return;
      if (dock.classList.contains("is-hud-open")) closeHud();
      else openHud();
    };

    const startScrub = () => {
      isScrubbing = true;
      document.body.classList.add("is-lamp-scrubbing");
      openHud();
    };

    const endScrub = () => {
      if (!isScrubbing) return;
      isScrubbing = false;
      document.body.classList.remove("is-lamp-scrubbing");
    };

    window.addEventListener("pointerup", endScrub, { passive: true });
    window.addEventListener("pointercancel", endScrub, { passive: true });
    window.addEventListener("mouseup", endScrub, { passive: true });

    let lampIllumRaf = 0;
    const scheduleLampIllum = () => {
      if (lampIllumRaf) return;
      lampIllumRaf = requestAnimationFrame(() => {
        lampIllumRaf = 0;
        applyRoomIllumination();
      });
    };

    document.querySelectorAll("[data-lamp-slider]").forEach((slider) => {
      slider.value = String(lampBrightnessPct);
      slider.addEventListener("pointerdown", startScrub, { passive: true });
      slider.addEventListener("input", () => {
        const nextPct = Math.max(15, Math.min(100, Math.round(Number(slider.value) || 65)));
        if (nextPct === lampBrightnessPct && isLampCurrentlyOn()) return;
        lampBrightnessPct = nextPct;
        // Smart Auto-On: dragging the dimmer while lamp is off immediately ignites the lamp!
        if (!isLampCurrentlyOn()) {
          setLampPower(true);
          triggerPullChainAnimation();
          playBrassSwitchClick(true);
        }
        scheduleLampIllum();
      });
      slider.addEventListener("change", () => {
        try {
          localStorage.setItem(LAMP_BRIGHTNESS_KEY, String(lampBrightnessPct));
        } catch {}
      });
    });

    // Presets (微芒 25% / 温润 65% / 明朗 100%) — also Smart Auto-On if currently OFF!
    document.querySelectorAll("[data-lamp-preset]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const pct = Math.max(15, Math.min(100, Number(btn.dataset.lampPreset) || 65));
        lampBrightnessPct = pct;
        if (!isLampCurrentlyOn()) {
          setLampPower(true);
          triggerPullChainAnimation();
          playBrassSwitchClick(true);
        }
        try {
          localStorage.setItem(LAMP_BRIGHTNESS_KEY, String(pct));
        } catch {}
        applyRoomIllumination();
      });
    });

    // Left-Click Directly Toggles Lamp Power; Right-Click Opens/Toggles Dimmer HUD (Zero Hover Auto-Popup!)
    if (dock && clickTarget) {
      let touchHoldTimer = null;
      let touchHoldTriggered = false;

      clickTarget.addEventListener("click", (ev) => {
        if (touchHoldTriggered) {
          touchHoldTriggered = false;
          ev.preventDefault();
          ev.stopPropagation();
          return;
        }
        ev.stopPropagation();
        toggleLampPower(true);
      });

      clickTarget.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        toggleHud();
      });

      // Touch convenience: long-press (~460ms) opens dimmer HUD on touch devices
      clickTarget.addEventListener("touchstart", () => {
        touchHoldTriggered = false;
        if (touchHoldTimer) window.clearTimeout(touchHoldTimer);
        touchHoldTimer = window.setTimeout(() => {
          touchHoldTimer = null;
          touchHoldTriggered = true;
          openHud();
        }, 460);
      }, { passive: true });

      const cancelTouchHold = () => {
        if (touchHoldTimer) {
          window.clearTimeout(touchHoldTimer);
          touchHoldTimer = null;
        }
      };
      clickTarget.addEventListener("touchend", cancelTouchHold, { passive: true });
      clickTarget.addEventListener("touchmove", cancelTouchHold, { passive: true });
      clickTarget.addEventListener("touchcancel", cancelTouchHold, { passive: true });

      clickTarget.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          toggleLampPower(true);
        } else if (ev.key === "ContextMenu" || (ev.shiftKey && ev.key === "F10")) {
          ev.preventDefault();
          toggleHud();
        }
      });

      document.addEventListener("click", (ev) => {
        if (dock.classList.contains("is-hud-open") && !dock.contains(ev.target)) {
          closeHud();
        }
      });

      document.addEventListener("contextmenu", (ev) => {
        if (dock.classList.contains("is-hud-open") && !dock.contains(ev.target)) {
          closeHud();
        }
      });

      document.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape" && dock.classList.contains("is-hud-open")) {
          closeHud();
        }
      });
    }

    // React automatically ONLY when light phase (Day <-> Night / data-time-phase) actually changes!
    let prevIsNight = isNightPhaseActive();
    let prevPhaseAttr = document.body.getAttribute("data-time-phase") || "";
    let prevDarkCls = document.body.classList.contains("dark-mode");
    const moBody = new MutationObserver(() => {
      const nextPhaseAttr = document.body.getAttribute("data-time-phase") || "";
      const nextDarkCls = document.body.classList.contains("dark-mode");
      if (nextPhaseAttr === prevPhaseAttr && nextDarkCls === prevDarkCls) return;
      prevPhaseAttr = nextPhaseAttr;
      prevDarkCls = nextDarkCls;
      const nowNight = isNightPhaseActive();
      if (nowNight !== prevIsNight) {
        // Respect natural daily habit on phase transitions: Day defaults OFF, Night defaults ON
        if (!nowNight) dayLampOn = false;
        else nightLampOn = true;
        prevIsNight = nowNight;
      }
      applyRoomIllumination();
      syncLampWindowMask();
    });
    moBody.observe(document.body, { attributes: true, attributeFilter: ["class", "data-time-phase"] });

    const fxEl = $("arch-weather-fx");
    if (fxEl) {
      const moWeather = new MutationObserver(() => applyRoomIllumination());
      moWeather.observe(fxEl, { attributes: true, attributeFilter: ["data-weather"] });
    }

    applyRoomIllumination();
  }

  /* ============================================================================
     STAGE 1: PHOTOREALISTIC PAINTERLY ATMOSPHERIC WINDOW & WIPEABLE GLASS OPTICS
     ============================================================================ */
  const WINDOW_WEATHER_KEY = "study-window-weather";
  const WEATHER_LABELS = {
    clear: { name: "晴朗微风", sound: "轻风" },
    cloudy: { name: "微阴薄雾", sound: "微雾" },
    rain: { name: "细雨轻落", sound: "轻雨" },
    snow: { name: "岁寒飞雪", sound: "静雪" }
  };

  // Manual click-cycle fine weather tiers (clicking an already-active weather pill smoothly previews every grade!)
  const MANUAL_WEATHER_CYCLES = {
    clear: [
      { detail: "clear", label: "晴空微风", intensity: 0, windKmh: 8 },
      { detail: "few-clouds", label: "晴间少云", intensity: 0.18, windKmh: 10 }
    ],
    cloudy: [
      { detail: "fog-light", label: "淡雾轻岚", intensity: 0.36, windKmh: 6, visibilityM: 2600 },
      { detail: "fog-moderate", label: "薄雾朦胧", intensity: 0.68, windKmh: 7, visibilityM: 900 },
      { detail: "fog-dense", label: "浓雾漫卷", intensity: 0.98, windKmh: 5, visibilityM: 260 },
      { detail: "rime-fog", label: "冻雾霜凇", intensity: 0.92, windKmh: 9, visibilityM: 420 },
      { detail: "overcast", label: "阴云低垂", intensity: 0.68, windKmh: 13, visibilityM: 7500 },
      { detail: "partly-cloudy", label: "多云舒卷", intensity: 0.42, windKmh: 11, visibilityM: 12000 }
    ],
    rain: [
      { detail: "drizzle-light", label: "毛毛雨", intensity: 0.18, windKmh: 7, precipitation: 0.1 },
      { detail: "drizzle-moderate", label: "微雨丝丝", intensity: 0.34, windKmh: 10, precipitation: 0.4 },
      { detail: "light-rain", label: "小雨沙沙", intensity: 0.52, windKmh: 13, precipitation: 1.4 },
      { detail: "rain", label: "中雨淅沥", intensity: 0.74, windKmh: 18, precipitation: 4.8 },
      { detail: "heavy-rain", label: "大雨滂沱", intensity: 0.92, windKmh: 28, precipitation: 12.0 },
      { detail: "thunder", label: "雷阵雨", intensity: 1.0, windKmh: 34, precipitation: 18.0 },
      { detail: "sleet", label: "雨夹雪", intensity: 0.70, windKmh: 19, precipitation: 2.2 }
    ],
    snow: [
      { detail: "snow-flurry", label: "零星小雪", intensity: 0.22, windKmh: 7, snowfallCm: 0.1 },
      { detail: "light-snow", label: "小雪纷飞", intensity: 0.46, windKmh: 10, snowfallCm: 0.5 },
      { detail: "snow", label: "中雪漫舞", intensity: 0.74, windKmh: 15, snowfallCm: 1.6 },
      { detail: "heavy-snow", label: "大雪纷扬", intensity: 0.92, windKmh: 24, snowfallCm: 3.4 },
      { detail: "blizzard", label: "暴雪呼啸", intensity: 1.0, windKmh: 36, snowfallCm: 5.8 }
    ]
  };
  const manualCycleIndex = { clear: 0, cloudy: 1, rain: 2, snow: 1 };

  let hasLiveWeatherResolved = false;
  let liveWeatherMeta = {
    fx: "clear",
    detail: "clear",
    intensity: 0,
    windKmh: 9,
    windGustKmh: null,
    cloudCover: null,
    precipitation: null,
    snowfallCm: null,
    visibilityM: null,
    tempC: null,
    city: "",
    label: "",
    mode: "auto",
    source: "",
    vpnSuspected: false,
    manualOverride: false,
    manualDisabled: false
  };

  function getCurrentWindowWeather() {
    return $("arch-weather-fx")?.getAttribute("data-weather") || "clear";
  }

  function syncSillLiveWeatherPill() {
    const pill = $("window-sill-live-pill");
    const txt = $("window-sill-live-text");
    if (!pill || !txt) return;
    const syncEnabled = Boolean($("weather-sync-toggle")?.checked ?? bridge()?.state?.preferences?.weatherEnabled ?? true);
    pill.classList.toggle("is-manual-override", Boolean(syncEnabled && liveWeatherMeta.manualOverride));
    pill.classList.toggle("is-vpn-warn", Boolean(syncEnabled && !liveWeatherMeta.manualOverride && liveWeatherMeta.vpnSuspected));

    if (!syncEnabled) {
      const w = getCurrentWindowWeather();
      txt.textContent = `手动心境 · ${WEATHER_LABELS[w]?.name || "晴朗微风"}`;
      pill.title = "点击开启按地理位置自动同步天气";
      return;
    }
    if (liveWeatherMeta.manualOverride) {
      const city = liveWeatherMeta.city || "当地";
      txt.textContent = `↻ 恢复${city}实景天气`;
      pill.title = `当前为手动赏景 · 点击一键恢复${city}实时天气`;
      return;
    }
    if (liveWeatherMeta.label) {
      const prefix = liveWeatherMeta.mode === "scene" ? "窗景 " : liveWeatherMeta.vpnSuspected ? "代理·" : "";
      txt.textContent = `${prefix}${liveWeatherMeta.label}`;
      pill.title = liveWeatherMeta.vpnSuspected
        ? `当前网络出口位于 ${liveWeatherMeta.city}（与本机时区不符）· 点击切「精准定位」校正`
        : "已随地理位置自动同步 · 点击展开窗景与定位面板";
      return;
    }
    txt.textContent = "正在感知所在位置天气…";
    pill.title = "点击调节窗景与地理位置天气同步";
  }

  function syncWindowWeatherUi(weather) {
    const w = weather || getCurrentWindowWeather();
    document.querySelectorAll("[data-window-weather]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.windowWeather === w);
    });
    syncWindowAudioUi();
    syncSillLiveWeatherPill();
  }

  function syncWindowAudioUi() {
    const soundscape = bridge()?.studySoundscape;
    const playing = Boolean(soundscape?.windowAudio?.enabled);
    const w = getCurrentWindowWeather();
    const soundLabel = WEATHER_LABELS[w]?.sound || "轻声";

    const sillBtn = $("window-sound-toggle");
    const sillLabel = $("window-sound-label");
    if (sillBtn) {
      sillBtn.classList.toggle("is-playing", playing);
      sillBtn.setAttribute("aria-pressed", String(playing));
    }
    if (sillLabel) sillLabel.textContent = playing ? soundLabel : "窗声";

    const deskBtn = $("desk-window-sound-btn");
    const deskLabel = $("desk-window-sound-label");
    if (deskBtn) {
      deskBtn.classList.toggle("is-playing", playing);
      deskBtn.setAttribute("aria-pressed", String(playing));
    }
    if (deskLabel) deskLabel.textContent = playing ? `正在${soundLabel}` : "窗外轻声";

    const vinylWinBtn = $("vinyl-window-sound-btn");
    const vinylWinLabel = $("vinyl-window-sound-label");
    if (vinylWinBtn) {
      vinylWinBtn.classList.toggle("is-playing", playing);
      vinylWinBtn.setAttribute("aria-pressed", String(playing));
    }
    if (vinylWinLabel) vinylWinLabel.textContent = playing ? `正在${soundLabel}` : "随窗启声";
  }

  function setWindowWeatherScene(weather, fromUserGesture = false) {
    const valid = ["clear", "cloudy", "rain", "snow"].includes(weather) ? weather : "clear";
    const prevWeather = getCurrentWindowWeather();
    const fxEl = $("arch-weather-fx");
    if (fxEl) fxEl.setAttribute("data-weather", valid);
    try {
      localStorage.setItem(WINDOW_WEATHER_KEY, valid);
    } catch {}

    let manualTierName = WEATHER_LABELS[valid]?.name || "晴朗微风";
    if (fromUserGesture) {
      const tiers = MANUAL_WEATHER_CYCLES[valid] || MANUAL_WEATHER_CYCLES.clear;
      if (prevWeather === valid && liveWeatherMeta.manualOverride) {
        manualCycleIndex[valid] = ((manualCycleIndex[valid] || 0) + 1) % tiers.length;
      }
      const picked = tiers[manualCycleIndex[valid] % tiers.length] || tiers[0];
      manualTierName = picked.label || manualTierName;
      liveWeatherMeta = {
        ...liveWeatherMeta,
        fx: valid,
        detail: picked.detail,
        intensity: picked.intensity,
        windKmh: picked.windKmh ?? 10,
        windGustKmh: picked.windKmh ? Math.round(picked.windKmh * 1.35) : null,
        precipitation: picked.precipitation ?? null,
        snowfallCm: picked.snowfallCm ?? null,
        visibilityM: picked.visibilityM ?? null,
        manualOverride: Boolean($("weather-sync-toggle")?.checked)
      };
      bridge()?.markManualWeatherOverride?.(valid);
    }

    const badge = $("weather-live-badge");
    if (badge && (fromUserGesture || !$("weather-sync-toggle")?.checked)) {
      badge.textContent = fromUserGesture && $("weather-sync-toggle")?.checked
        ? `手动赏景 · ${manualTierName}`
        : manualTierName;
    }

    const soundscape = bridge()?.studySoundscape;
    const intenNow = Number.isFinite(Number(liveWeatherMeta.intensity)) ? Number(liveWeatherMeta.intensity) : 0.65;
    if (soundscape && typeof soundscape.setWindowAtmosphere === "function") {
      if (fromUserGesture) {
        const shouldAutoSound = soundscape.windowAudio.enabled || (!soundscape.windowAudio.mutedByUser && (valid === "rain" || valid === "snow"));
        const cycleHint = (MANUAL_WEATHER_CYCLES[valid]?.length || 1) > 1 ? "（再点可切换强弱档位）" : "";
        if (shouldAutoSound) {
          soundscape.setWindowAtmosphere(true, valid, intenNow, liveWeatherMeta.detail);
          bridge()?.showToast?.(`窗外已转「${manualTierName}」· 已同步隔窗${WEATHER_LABELS[valid].sound}声${cycleHint}`, 2200);
        } else {
          soundscape.windowAudio.weather = valid;
          soundscape.windowAudio.intensity = intenNow;
          soundscape.windowAudio.detail = liveWeatherMeta.detail;
          bridge()?.showToast?.(`窗外已切换为「${manualTierName}」${cycleHint}`, 1800);
        }
      } else if (soundscape.windowAudio.enabled) {
        soundscape.setWindowAtmosphere(true, valid, intenNow, liveWeatherMeta.detail);
      } else {
        soundscape.windowAudio.weather = valid;
        soundscape.windowAudio.intensity = intenNow;
        soundscape.windowAudio.detail = liveWeatherMeta.detail;
      }
    }
    syncWindowWeatherUi(valid);
    applyRoomIllumination();
    bokehWakeFn?.(true);
  }

  function syncWindowCelestialTelemetry() {
    const astro = window.StudyAstronomy;
    const scApi = window.StudyWindowScenes;
    const activeScene = scApi?.getActiveScene?.() || null;
    const opt = activeScene?.windowOptics || {};
    const facingAz = Number.isFinite(Number(opt.facingAzDeg)) ? Number(opt.facingAzDeg) : 0;
    const dirLabel = astro?.getCompassLabel ? astro.getCompassLabel(facingAz) : facingAz === 180 ? "南" : "北";

    const facingEl = $("window-astro-facing");
    if (facingEl) {
      facingEl.textContent = `朝${dirLabel} ${Math.round(facingAz)}°`;
    }

    const noteEl = $("window-scene-orientation-note");
    if (noteEl) {
      if (opt.allowDirectSun === false) {
        noteEl.textContent = "北窗无直射日光 · 极光星月映景";
      } else if (dirLabel.includes("西")) {
        noteEl.textContent = `${dirLabel}窗揽落日余晖 · 暮色实景月相`;
      } else if (dirLabel.includes("东")) {
        noteEl.textContent = `${dirLabel}窗迎晨曦日出 · 实景月相倾角`;
      } else {
        noteEl.textContent = `${dirLabel}窗观日影游移 · 实景月相倾角`;
      }
    }

    const now = new Date();
    const geo = astro?.getGeo?.() || { lat: 31.2304, lon: 121.4737, city: "上海" };

    const sunEl = $("window-astro-sun");
    if (sunEl && astro?.getSunTimes) {
      const times = astro.getSunTimes(now, geo.lat, geo.lon);
      const fmtBj = typeof astro.formatBeijingHHMM === "function" ? astro.formatBeijingHHMM : (dt) => astro.formatLocalHHMM?.(dt, geo) || "--:--";
      const rise = times?.sunrise ? fmtBj(times.sunrise) : "--:--";
      const set = times?.sunset ? fmtBj(times.sunset) : "--:--";
      sunEl.textContent = `日出 ${rise} · 日落 ${set}`;
    }

    const moonEl = $("window-astro-moon");
    if (moonEl) {
      const lunar = astro?.getLunarPositionAndPhase
        ? astro.getLunarPositionAndPhase(now, geo.lat, geo.lon)
        : computeLunarPhase(now);
      moonEl.textContent = `${lunar.name} ${Math.round((lunar.illumination || 0) * 100)}%`;
    }

    // Keep compact narrow/mobile fallback inside #study-desk-popover synced
    const liveBadge = $("weather-live-badge");
    const compactBadge = $("desk-window-compact-badge");
    if (compactBadge && liveBadge) {
      compactBadge.textContent = liveBadge.textContent || "实景同步";
    }
    const compactMeta = $("desk-window-compact-meta");
    const seasonMeta = $("window-season-meta");
    if (compactMeta) {
      const sceneLabel = activeScene?.cardTitle || activeScene?.name || "校园窗景";
      const seasonTxt = seasonMeta?.textContent || "";
      compactMeta.textContent = seasonTxt ? `${sceneLabel} · ${seasonTxt}` : sceneLabel;
    }
  }

  let activeWindowSceneFilter = "all";

  function syncWindowSceneAndSeasonUi() {
    const scApi = window.StudyWindowScenes;
    if (!scApi) return;

    const scenes = scApi.list();
    const activeId = scApi.getActiveSceneId();

    // Update filter counts and active tab state
    const allBtn = document.querySelector('[data-window-scene-filter="all"]');
    if (allBtn) {
      allBtn.textContent = `全部 ${scenes.length}`;
    }
    document.querySelectorAll("[data-window-scene-filter]").forEach((btn) => {
      const isActive = btn.dataset.windowSceneFilter === activeWindowSceneFilter;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });

    const select = $("window-scene-select");
    if (select) {
      if (select.options.length !== scenes.length) {
        select.innerHTML = scenes
          .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`)
          .join("");
      }
      select.value = activeId;
    }

    const filteredScenes =
      activeWindowSceneFilter === "all"
        ? scenes
        : scenes.filter((s) => (s.category || "heritage") === activeWindowSceneFilter);

    const cardsWrap = $("window-scene-cards");
    if (cardsWrap) {
      const renderKey = `${activeWindowSceneFilter}:${filteredScenes.map((s) => s.id).join(",")}`;
      if (cardsWrap.dataset.renderKey !== renderKey) {
        cardsWrap.dataset.renderKey = renderKey;
        cardsWrap.innerHTML = filteredScenes
          .map((s) => {
            const isCourtyard = s.id === "courtyard_hills";
            const isCampus = s.id === "campus_jiangwan";
            const shortTitle =
              s.cardTitle ||
              (isCourtyard
                ? "江南庭院远山"
                : isCampus
                  ? "我的校园窗景"
                  : String(s.name || s.id).slice(0, 10));
            const subLabel =
              s.cardSub ||
              (isCourtyard
                ? "朝南 · 水墨飞檐"
                : isCampus
                  ? "朝北 · 复旦江湾"
                  : `${s.facingLabel || "朝南"} · 窗外风物`);

            let swatchHtml = "";
            if (isCourtyard) {
              swatchHtml = `<span class="scene-card-swatch is-courtyard" aria-hidden="true"><span class="swatch-sun"></span><span class="swatch-hills"></span></span>`;
            } else if (isCampus) {
              swatchHtml = `<span class="scene-card-swatch is-campus" aria-hidden="true"><span class="swatch-roof"></span><span class="swatch-trees"></span></span>`;
            } else {
              const sw = Array.isArray(s.swatchColors) && s.swatchColors.length >= 3
                ? s.swatchColors
                : ["#7AA4C4", "#D8C6B0", "#3D554B"];
              const catClass = s.category === "nature" ? "is-nature" : "is-heritage";
              swatchHtml = `<span class="scene-card-swatch is-gallery ${catClass}" style="--sw-sky:${escapeHtml(sw[0])};--sw-mid:${escapeHtml(sw[1])};--sw-fg:${escapeHtml(sw[2])};" aria-hidden="true"><span class="swatch-glow"></span><span class="swatch-mid"></span><span class="swatch-fg"></span></span>`;
            }
            return `
              <button type="button" class="window-scene-card" data-window-scene-card="${escapeHtml(s.id)}" role="radio" aria-checked="false" title="${escapeHtml(s.name || shortTitle)}">
                ${swatchHtml}
                <span class="scene-card-text">
                  <strong>${escapeHtml(shortTitle)}</strong>
                  <small>${escapeHtml(subLabel)}</small>
                </span>
              </button>
            `;
          })
          .join("");
      }
      cardsWrap.querySelectorAll("[data-window-scene-card]").forEach((btn) => {
        const active = btn.dataset.windowSceneCard === activeId;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-checked", String(active));
      });
    }

    const mode = scApi.getSeasonMode();
    document.querySelectorAll("[data-window-season]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.windowSeason === mode);
    });

    const meta = $("window-season-meta");
    if (meta) {
      const m = bridge()?.getStudyClockNow?.().month || new Date().getMonth() + 1;
      meta.textContent = scApi.getSeasonStatusText(m);
    }

    syncWindowCelestialTelemetry();
  }

  let windowCasementOpen = false;
  let windowCasementSettleTimer = null;
  let casementAnimUntil = 0;
  let windowAutoSoundTrack = null;
  let studyBirdsCtrl = null;

  function syncWindowArchRadius() {
    const winEl = document.querySelector(".study-arch-window");
    const frameEl = winEl?.querySelector(".arch-window-frame");
    if (!winEl || !frameEl) return;
    const innerW = frameEl.clientWidth;
    if (innerW > 40) {
      winEl.style.setProperty("--win-arch-r", `${(innerW / 2).toFixed(1)}px`);
    }
  }

  function syncWindowCasementCueUi() {
    const trigger = $("window-click-trigger");
    const cueText = $("window-click-cue-text");
    if (trigger) {
      trigger.classList.toggle("is-window-open", windowCasementOpen);
      trigger.setAttribute("aria-pressed", String(windowCasementOpen));
      trigger.setAttribute(
        "aria-label",
        windowCasementOpen
          ? "左键合上窗扉，右键调节窗外景致、四季与天气"
          : "左键推窗听风并轻启案头声景匣，右键调节窗外景致、四季与天气"
      );
    }
    if (cueText) {
      cueText.textContent = windowCasementOpen ? "左键合窗静室 · 右键调窗景" : "左键推窗听风 · 右键调窗景";
    }
  }

  function markWindowSoundOverridden() {
    if (windowAutoSoundTrack) {
      windowAutoSoundTrack.userOverrode = true;
    }
  }

  function setWindowOpen(nextOpen, options = {}) {
    const open = Boolean(nextOpen);
    if (open === windowCasementOpen && !options.force) return windowCasementOpen;
    windowCasementOpen = open;
    casementAnimUntil = performance.now() + 1450;

    const winEl = document.querySelector(".study-arch-window");
    const soundscape = bridge()?.studySoundscape;
    const weather = getCurrentWindowWeather();

    if (windowCasementSettleTimer) {
      window.clearTimeout(windowCasementSettleTimer);
      windowCasementSettleTimer = null;
    }

    if (winEl) {
      winEl.classList.toggle("is-window-open", open);
      if (!open) winEl.classList.remove("is-window-settled-open");
    }
    document.body.classList.toggle("is-window-open", open);
    syncWindowArchRadius();

    if (open) {
      closeWindowPopover();
      windowCasementSettleTimer = window.setTimeout(() => {
        if (windowCasementOpen) {
          document.querySelector(".study-arch-window")?.classList.add("is-window-settled-open");
        }
      }, 1260);

      if (soundscape) {
        if (!options.silent && typeof soundscape.playWindowCasementSound === "function") {
          soundscape.playWindowCasementSound(true);
        }
        if (typeof soundscape.setWindowOpenAcoustics === "function") {
          soundscape.setWindowOpenAcoustics(true);
        }

        const wasWinAudio = Boolean(soundscape.windowAudio?.enabled);
        const sliders = [...document.querySelectorAll("#vinyl-mixer-popover [data-sound-track]")];
        const anyMixerOn =
          sliders.some((sl) => Number(sl.value) > 0) ||
          Number(soundscape.clockAudio?.volume || 0) > 0;

        if (typeof soundscape.setWindowAtmosphere === "function") {
          soundscape.windowAudio.mutedByUser = false;
          soundscape.setWindowAtmosphere(true, weather);
        }

        const autoTracks = {};
        if (!anyMixerOn && typeof soundscape.setVolume === "function") {
          const defaultMix =
            weather === "rain"
              ? { rain: 26, breeze: 16 }
              : weather === "snow"
                ? { breeze: 24, hearth: 18 }
                : weather === "cloudy"
                  ? { breeze: 30 }
                  : { breeze: 26 };
          for (const [tk, val] of Object.entries(defaultMix)) {
            soundscape.setVolume(tk, val);
            autoTracks[tk] = val;
          }
          windowAutoSoundTrack = {
            startedWindowAudio: !wasWinAudio,
            autoTracks,
            userOverrode: false
          };
        } else {
          windowAutoSoundTrack = {
            startedWindowAudio: !wasWinAudio,
            autoTracks: {},
            userOverrode: true
          };
        }

        syncWindowAudioUi();
        syncVinylMixerUi();
      }

      if (!options.silent) {
        const openMsg =
          weather === "rain"
            ? "已推窗听雨 · 案头声景匣轻启 ✦"
            : weather === "snow"
              ? "已推窗赏雪 · 案头声景匣轻启 ✦"
              : weather === "cloudy"
                ? "已推窗揽雾 · 案头声景匣轻启 ✦"
                : "已推窗听风 · 案头声景匣轻启 ✦";
        bridge()?.showToast?.(openMsg, 2000);
      }

      if (studyBirdsCtrl) {
        studyBirdsCtrl.onWindowOpened?.();
      } else {
        ensureStudyBirdsLoaded()
          .then((ctrl) => {
            if (windowCasementOpen) ctrl?.onWindowOpened?.();
          })
          .catch(() => {});
      }
      bokehWakeFn?.(true);
    } else {
      const birdCloseInfo = studyBirdsCtrl?.onWindowClosed?.() || { immediate: 0, lingering: 0, total: 0 };
      bokehWakeFn?.(true);

      if (soundscape) {
        if (!options.silent && typeof soundscape.playWindowCasementSound === "function") {
          soundscape.playWindowCasementSound(false);
        }
        if (typeof soundscape.setWindowOpenAcoustics === "function") {
          soundscape.setWindowOpenAcoustics(false);
        }

        if (windowAutoSoundTrack && !windowAutoSoundTrack.userOverrode) {
          if (typeof soundscape.setVolume === "function") {
            for (const tk of Object.keys(windowAutoSoundTrack.autoTracks || {})) {
              soundscape.setVolume(tk, 0);
            }
          }
          if (windowAutoSoundTrack.startedWindowAudio && typeof soundscape.setWindowAtmosphere === "function") {
            soundscape.setWindowAtmosphere(false);
          }
        }
        windowAutoSoundTrack = null;
        syncWindowAudioUi();
        syncVinylMixerUi();
      }

      if (!options.silent) {
        const totalOut = typeof birdCloseInfo === "number" ? birdCloseInfo : Number(birdCloseInfo?.total || 0);
        const lingeringCount = typeof birdCloseInfo === "object" ? Number(birdCloseInfo?.lingering || 0) : 0;
        const msg =
          lingeringCount > 0
            ? "已轻合窗扉 · 飞鸟稍作留恋后将择路离去"
            : totalOut > 0
              ? "已轻合窗扉 · 室内飞鸟择路翩然离去"
              : "已轻合窗扉 · 书房复归静谧";
        bridge()?.showToast?.(msg, 1900);
      }
    }

    syncWindowCasementCueUi();
    return windowCasementOpen;
  }

  function toggleWindowCasement() {
    return setWindowOpen(!windowCasementOpen);
  }

  function syncWindowTriggerGeometry() {
    // Geometry is driven cleanly by deterministic CSS media queries matching .study-arch-window
    // (immune to CSS translate3d transition mid-flight drift!). Clear any legacy inline bounds.
    const trigger = $("window-click-trigger");
    if (trigger) {
      trigger.style.removeProperty("top");
      trigger.style.removeProperty("left");
      trigger.style.removeProperty("right");
      trigger.style.removeProperty("width");
      trigger.style.removeProperty("height");
    }
    syncWindowArchRadius();
  }

  // Punch a pixel-exact arch cutout out of ALL desk-lamp lighting/glow layers so lamp brightness
  // NEVER brightens, washes out, or tints the outdoor scenery outside the arched window.
  function syncLampWindowMask() {
    const root = document.documentElement;
    const isFull = document.body.dataset.windowFit === "full";
    const isSuppressed =
      document.body.classList.contains("is-zen-typing") ||
      document.body.classList.contains("is-printing-diary-book");

    if (!isFull || isSuppressed) {
      root.style.setProperty("--lamp-window-clip", "none");
      return;
    }

    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;
    const winEl = document.querySelector(".study-arch-window");
    const frameEl = winEl ? winEl.querySelector(".arch-window-frame") : null;
    const triggerEl = $("window-click-trigger");

    let x = 0;
    let y = 0;
    let w = 0;
    let h = 0;

    if (winEl && frameEl) {
      const tf = window.getComputedStyle(winEl).transform;
      const isSettled = !tf || tf === "none" || tf === "matrix(1, 0, 0, 1, 0, 0)";
      if (isSettled) {
        const fr = frameEl.getBoundingClientRect();
        if (fr.width > 40 && fr.height > 40) {
          // Cut along the centerline of the 4.5px dark walnut frame: zero seam artifact, 100% pure outdoor glass!
          x = fr.left + 2.5;
          y = fr.top + 2.5;
          w = fr.width - 5;
          h = fr.height - 5;
        }
      }
    }

    if ((w <= 40 || h <= 40) && triggerEl) {
      const tr = triggerEl.getBoundingClientRect();
      if (tr.width > 40 && tr.height > 40) {
        // Fallback matching .study-arch-window (padding: 7px 7px 0) + 2.5px into the 4.5px walnut frame
        x = tr.left + 9.5;
        y = tr.top + 9.5;
        w = tr.width - 19;
        h = tr.height - 12;
      }
    }

    if (w <= 40 || h <= 40) {
      root.style.setProperty("--lamp-window-clip", "none");
      return;
    }

    const r = Math.min(w / 2, h / 2);
    const rb = 4;
    const x1 = x.toFixed(1);
    const x2 = (x + w).toFixed(1);
    const x1b = (x + rb).toFixed(1);
    const x2b = (x + w - rb).toFixed(1);
    const yArch = (y + r).toFixed(1);
    const yBot = (y + h).toFixed(1);
    const yBotB = (y + h - rb).toFixed(1);
    const rad = r.toFixed(1);

    const d = `M 0 0 H ${vw} V ${vh} H 0 Z M ${x1} ${yArch} A ${rad} ${rad} 0 0 1 ${x2} ${yArch} L ${x2} ${yBotB} Q ${x2} ${yBot} ${x2b} ${yBot} L ${x1b} ${yBot} Q ${x1} ${yBot} ${x1} ${yBotB} Z`;
    root.style.setProperty("--lamp-window-clip", `path(evenodd, "${d}")`);
  }

  function positionWindowPopover() {
    const pop = $("window-scene-popover");
    if (!pop || pop.hidden) return;
    const isFullWindow = document.body.dataset.windowFit === "full";
    const anchorEl = $("window-click-trigger") || document.querySelector(".study-arch-window");
    if (isFullWindow && anchorEl) {
      const wr = anchorEl.getBoundingClientRect();
      const vw = window.innerWidth || 1440;
      const vh = window.innerHeight || 900;
      if (wr.width > 40 && wr.left > 350) {
        pop.classList.add("is-anchored-window");
        pop.classList.remove("is-floating-sheet");
        const rightPx = Math.max(18, Math.round(vw - wr.left + 16));
        const popH = pop.offsetHeight || 420;
        const desiredTop = Math.round(wr.top + 6);
        const clampedTop = Math.max(64, Math.min(desiredTop, vh - popH - 18));
        const caretY = Math.max(28, Math.min(popH - 36, Math.round(wr.top + wr.height * 0.28 - clampedTop)));
        pop.style.top = `${clampedTop}px`;
        pop.style.right = `${rightPx}px`;
        pop.style.left = "auto";
        pop.style.setProperty("--window-pop-caret-y", `${caretY}px`);
        return;
      }
    }
    pop.classList.remove("is-anchored-window");
    pop.classList.add("is-floating-sheet");
    pop.style.removeProperty("top");
    pop.style.removeProperty("right");
    pop.style.removeProperty("left");
    pop.style.removeProperty("--window-pop-caret-y");
  }

  function closeWindowPopover() {
    const pop = $("window-scene-popover");
    const trigger = $("window-click-trigger");
    if (pop && !pop.hidden) {
      if (window.StudyMotion?.hideWithExit) window.StudyMotion.hideWithExit(pop);
      else pop.hidden = true;
    }
    if (trigger) {
      trigger.setAttribute("aria-expanded", "false");
    }
  }

  function openWindowPopover() {
    const pop = $("window-scene-popover");
    const trigger = $("window-click-trigger");
    if (!pop) return;
    // Complete mutual exclusion with ALL study popovers & HUDs (animated exit via StudyMotion!)
    bridge()?.closeAllPopovers?.("window-scene-popover");

    if (window.StudyMotion?.showWithEnter) window.StudyMotion.showWithEnter(pop);
    else pop.hidden = false;
    if (trigger) trigger.setAttribute("aria-expanded", "true");
    syncWindowSceneAndSeasonUi();
    syncWindowWeatherUi();
    syncWindowAudioUi();
    syncWindowCelestialTelemetry();
    positionWindowPopover();
    window.requestAnimationFrame(positionWindowPopover);
    // Lazy-load the 10-scene world gallery (181 KB) on demand when user opens window settings
    ensureWindowGalleryLoaded()
      .then((ok) => {
        if (ok && !pop.hidden) {
          positionWindowPopover();
        }
      })
      .catch(() => {});
  }

  function toggleWindowPopover() {
    const pop = $("window-scene-popover");
    if (!pop) return;
    const isOpen = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(pop) : !pop.hidden;
    if (!isOpen) openWindowPopover();
    else closeWindowPopover();
  }

  function initWindowControls() {
    // Restore saved manual weather if live city sync is off
    try {
      const saved = localStorage.getItem(WINDOW_WEATHER_KEY);
      if (saved && ["clear", "cloudy", "rain", "snow"].includes(saved) && !$("weather-sync-toggle")?.checked) {
        $("arch-weather-fx")?.setAttribute("data-weather", saved);
      }
    } catch {}

    // Left-click opens/closes the 3D casement window & auto-plays 案头声景匣 (preserving fog-wipe drag when closed);
    // Right-click opens/toggles the dedicated Window Atelier Settings Popover!
    const winTrigger = $("window-click-trigger");
    if (winTrigger) {
      let downPt = null;
      let draggedDuringPress = false;
      winTrigger.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0) {
          downPt = null;
          draggedDuringPress = false;
          return;
        }
        downPt = { x: ev.clientX, y: ev.clientY };
        draggedDuringPress = false;
      });
      let lastCasementToggleAt = 0;
      winTrigger.addEventListener("pointermove", (ev) => {
        if (!downPt) return;
        const dist = Math.hypot(ev.clientX - downPt.x, ev.clientY - downPt.y);
        if (dist >= 10) draggedDuringPress = true;
      }, { passive: true });
      winTrigger.addEventListener("pointerup", () => {
        downPt = null;
      }, { passive: true });
      winTrigger.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (ev.detail > 0 && draggedDuringPress && !windowCasementOpen) {
          draggedDuringPress = false;
          return;
        }
        draggedDuringPress = false;
        // If user clicked directly on a bird perched near the window (or a fallen feather), greet/collect instead of toggling the window!
        if (studyBirdsCtrl?.tryClickAt?.(ev.clientX, ev.clientY)) {
          return;
        }
        const nowToggle = performance.now();
        if (nowToggle - lastCasementToggleAt < 360) return;
        lastCasementToggleAt = nowToggle;
        toggleWindowCasement();
      });
      winTrigger.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        downPt = null;
        draggedDuringPress = false;
        toggleWindowPopover();
      });
    }

    const archFrameEl = document.querySelector(".study-arch-window .arch-window-frame");
    if (archFrameEl && typeof ResizeObserver === "function") {
      const archRo = new ResizeObserver(() => syncWindowArchRadius());
      archRo.observe(archFrameEl);
    }
    syncWindowCasementCueUi();

    $("window-popover-close-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      closeWindowPopover();
    });

    document.querySelectorAll("[data-open-window-popover]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openWindowPopover();
      });
    });

    // Close window popover on outside click or Escape key
    document.addEventListener("click", (ev) => {
      const pop = $("window-scene-popover");
      if (!pop || pop.hidden) return;
      if (
        ev.target.closest?.("#window-scene-popover") ||
        ev.target.closest?.("#window-click-trigger") ||
        ev.target.closest?.("#window-sill-live-pill") ||
        ev.target.closest?.("[data-open-window-popover]")
      ) {
        return;
      }
      closeWindowPopover();
    });

    document.addEventListener("keydown", (ev) => {
      const pop = $("window-scene-popover");
      if (ev.key === "Escape" && pop && !pop.hidden) {
        ev.stopImmediatePropagation();
        closeWindowPopover();
        $("window-click-trigger")?.focus?.();
      }
    });

    document.querySelectorAll("[data-window-weather]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setWindowWeatherScene(btn.dataset.windowWeather, true);
        syncWindowCelestialTelemetry();
      });
    });

    const applySceneChoice = (sceneId) => {
      const scApi = window.StudyWindowScenes;
      if (!scApi || !sceneId) return;
      if (scApi.setScene(sceneId)) {
        syncWindowSceneAndSeasonUi();
        const active = scApi.getActiveScene();
        bridge()?.onWindowSceneChanged?.();
        bridge()?.showToast?.(`窗外已切至「${active?.name || "新窗景"}」✦`, 1700);
      }
    };

    // Visual scene cards click delegation (auto-supports dynamically registered scenes)
    $("window-scene-cards")?.addEventListener("click", (ev) => {
      const card = ev.target.closest?.("[data-window-scene-card]");
      if (!card) return;
      applySceneChoice(card.dataset.windowSceneCard);
    });

    // Category filter tabs for 12-scene gallery
    document.querySelectorAll("[data-window-scene-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextFilter = btn.dataset.windowSceneFilter || "all";
        if (activeWindowSceneFilter === nextFilter) return;
        activeWindowSceneFilter = nextFilter;
        syncWindowSceneAndSeasonUi();
        positionWindowPopover();
      });
    });

    // Serendipity random vista button ("随缘换景")
    $("window-scene-random-btn")?.addEventListener("click", async () => {
      await ensureWindowGalleryLoaded();
      const scApi = window.StudyWindowScenes;
      if (!scApi) return;
      const all = scApi.list();
      if (all.length < 2) return;
      const cur = scApi.getActiveSceneId();
      const pool = all.filter((s) => s.id !== cur);
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (!pick) return;
      if (activeWindowSceneFilter !== "all" && (pick.category || "heritage") !== activeWindowSceneFilter) {
        activeWindowSceneFilter = "all";
      }
      applySceneChoice(pick.id);
      const cardEl = $("window-scene-cards")?.querySelector(`[data-window-scene-card="${CSS.escape(pick.id)}"]`);
      cardEl?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    });

    // Synced <select> fallback
    $("window-scene-select")?.addEventListener("change", (ev) => {
      applySceneChoice(ev.target.value);
    });

    // 4-segment geolocation mode pills -> drive synced #weather-mode-select
    document.querySelectorAll("[data-weather-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.weatherMode;
        const modeSel = $("weather-mode-select");
        if (!modeSel || !["auto", "gps", "scene", "city"].includes(mode)) return;
        document.querySelectorAll("[data-weather-mode]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.weatherMode === mode);
        });
        if (modeSel.value !== mode) {
          modeSel.value = mode;
          modeSel.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
    });

    // Windowsill Live Location Weather Pill: 1-click restore when manually overridden, else open window settings
    $("window-sill-live-pill")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (liveWeatherMeta.manualOverride && $("weather-sync-toggle")?.checked) {
        liveWeatherMeta.manualOverride = false;
        syncSillLiveWeatherPill();
        bridge()?.refreshLiveWeatherNow?.();
        return;
      }
      toggleWindowPopover();
    });

    // Subtle spin animation on refresh button
    $("weather-refresh-btn")?.addEventListener("click", () => {
      const rBtn = $("weather-refresh-btn");
      if (!rBtn) return;
      rBtn.classList.add("is-refreshing");
      window.setTimeout(() => rBtn.classList.remove("is-refreshing"), 1200);
    });

    // Geolocation-aware 4-season pills (auto / spring / summer / autumn / winter)
    document.querySelectorAll("[data-window-season]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const scApi = window.StudyWindowScenes;
        if (!scApi) return;
        const nextMode = scApi.setSeasonMode(btn.dataset.windowSeason);
        syncWindowSceneAndSeasonUi();
        const m = bridge()?.getStudyClockNow?.().month || new Date().getMonth() + 1;
        bridge()?.showToast?.(
          nextMode === "auto"
            ? `已恢复随地理位置自动演进四季（${scApi.getSeasonStatusText(m)}）✦`
            : `窗外物候已切换为「${scApi.SEASON_FULL_LABELS[nextMode] || nextMode}」✦`,
          1800
        );
      });
    });

    const toggleWindowAudio = () => {
      const soundscape = bridge()?.studySoundscape;
      if (!soundscape || typeof soundscape.setWindowAtmosphere !== "function") return;
      const next = !soundscape.windowAudio.enabled;
      soundscape.windowAudio.mutedByUser = !next;
      const w = getCurrentWindowWeather();
      soundscape.setWindowAtmosphere(next, w);
      syncWindowAudioUi();
      bridge()?.showToast?.(
        next ? `已轻启窗外${WEATHER_LABELS[w]?.sound || "氛围"}声（可随时静音）` : "窗外声境已静默",
        1600
      );
    };

    $("window-sound-toggle")?.addEventListener("click", toggleWindowAudio);
    $("desk-window-sound-btn")?.addEventListener("click", toggleWindowAudio);

    // Lazy-load Study Birds (224 KB) on first explicit bird-bar interaction before idle prefetch
    $("bird-scatter-seed-btn")?.addEventListener("click", (ev) => {
      if (studyBirdsCtrl) return;
      ev.stopPropagation();
      ensureStudyBirdsLoaded().then((ctrl) => ctrl?.scatterSeeds?.()).catch(() => {});
    });
    $("bird-journal-btn")?.addEventListener("click", (ev) => {
      if (studyBirdsCtrl) return;
      ev.stopPropagation();
      ensureStudyBirdsLoaded().then((ctrl) => ctrl?.openJournal?.()).catch(() => {});
    });
    syncBootBirdJournalBadge();

    // If user previously chose a gallery scene outside the 2 built-in ones, load gallery non-blockingly
    try {
      const savedScene = localStorage.getItem("study-window-scene-v1");
      if (savedScene && !BUILTIN_WINDOW_SCENES.has(savedScene)) {
        ensureWindowGalleryLoaded();
      }
    } catch {}

    syncWindowWeatherUi();
    syncWindowSceneAndSeasonUi();
    syncWindowTriggerGeometry();
  }

  function initBokehWindow() {
    const canvas = $("bokeh-window-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let rafId = null;
    let lastNow = performance.now();

    // Offscreen condensation mist buffer for interactive rainy/snowy finger-wipe defogging (拭窗观景)
    const fogCanvas = document.createElement("canvas");
    const fogCtx = fogCanvas.getContext("2d");
    let fogAmount = 0;

    // Seeded natural stars for night sky
    const stars = Array.from({ length: 38 }, (_, i) => ({
      x: ((i * 73 + 17) % 97) / 97,
      y: 0.04 + (((i * 41 + 11) % 89) / 89) * 0.44,
      r: 0.55 + (i % 4) * 0.32,
      phase: i * 1.13,
      speed: 0.0012 + (i % 5) * 0.00045
    }));

    // Distant warm amber night city/campus window lights with natural late-night curfew hours (深夜远灯渐息)
    const nightLights = [
      { x: 0.14, y: 0.775, r: 2.3, phase: 0.4, hue: "255, 206, 126", curfew: 22.3 },
      { x: 0.22, y: 0.79, r: 1.7, phase: 1.9, hue: "255, 186, 104", curfew: 22.9 },
      { x: 0.34, y: 0.768, r: 2.6, phase: 3.1, hue: "255, 214, 146", curfew: 23.45 },
      { x: 0.62, y: 0.782, r: 1.9, phase: 4.5, hue: "255, 196, 114", curfew: 24.2 },
      { x: 0.71, y: 0.77, r: 2.5, phase: 2.2, hue: "255, 212, 142", curfew: 24.85 },
      { x: 0.83, y: 0.788, r: 1.8, phase: 5.4, hue: "248, 184, 98", curfew: 25.5 },
      { x: 0.48, y: 0.786, r: 1.6, phase: 0.9, hue: "255, 222, 162", curfew: 27.2 } // Lone far streetlamp stays softly lit
    ];

    // Seasonal Phenology Micro-Life Particles (Spring petals, Summer night fireflies, Autumn leaves)
    const springPetals = Array.from({ length: 11 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: -0.00055 - Math.random() * 0.00055,
      vy: 0.0005 + Math.random() * 0.0006,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.035,
      size: 2.4 + (i % 3) * 0.85,
      phase: Math.random() * Math.PI * 2
    }));
    const summerFireflies = Array.from({ length: 5 }, (_, i) => ({
      x: 0.14 + (i / 5) * 0.72 + Math.random() * 0.08,
      y: 0.42 + Math.random() * 0.34,
      phase: i * 1.47,
      speed: 0.55 + Math.random() * 0.45,
      r: 1.6 + (i % 2) * 0.55
    }));
    const autumnLeaves = Array.from({ length: 9 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: -0.0006 - Math.random() * 0.00055,
      vy: 0.00065 + Math.random() * 0.00065,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.04,
      size: 3.6 + (i % 3) * 1.15,
      col: i % 2 === 0 ? "214, 152, 68" : "186, 94, 52",
      phase: Math.random() * Math.PI * 2
    }));

    // Volumetric multi-lobe cloud formations (richer stratus bank for cloudy/rain)
    const clouds = Array.from({ length: 7 }, (_, i) => ({
      x: -0.18 + i * 0.24,
      y: 0.11 + (i % 3) * 0.105,
      scale: 0.78 + (i % 3) * 0.28,
      vx: 0.000042 + i * 0.000012,
      heavyOnly: i >= 5,
      lobes: Array.from({ length: 6 }, (_, k) => ({
        ox: (k - 2.5) * 0.056 + Math.sin(i + k) * 0.015,
        oy: Math.sin(k * 1.2 + i) * 0.016,
        rx: 0.078 + (k % 3) * 0.034,
        ry: 0.03 + ((k + 1) % 2) * 0.015
      }))
    }));

    // 5 Multi-altitude rolling mist/fog banks (淡雾 uses lower 2 -> 薄雾 uses 3 -> 浓雾 blankets all 5!)
    const fogBands = [
      { y: 0.78, thickness: 0.22, speed: 0.009, phase: 4.0, baseAlpha: 0.24, tier: 1 },
      { y: 0.62, thickness: 0.20, speed: -0.011, phase: 2.1, baseAlpha: 0.22, tier: 1 },
      { y: 0.44, thickness: 0.20, speed: 0.014, phase: 0.4, baseAlpha: 0.24, tier: 2 },
      { y: 0.28, thickness: 0.22, speed: -0.008, phase: 3.1, baseAlpha: 0.26, tier: 3 },
      { y: 0.88, thickness: 0.26, speed: 0.007, phase: 1.5, baseAlpha: 0.30, tier: 3 }
    ];

    // 156 Multi-depth rain & drizzle particles (0..35 micro-drizzle / distant mist -> 36..155 crisp & heavy wind-driven sheets)
    const rainStreaks = Array.from({ length: 156 }, (_, i) => {
      const near = i >= 68;
      const micro = i < 36;
      return {
        near,
        micro,
        x: Math.random() * 1.36,
        y: Math.random(),
        len: micro ? 0.018 + Math.random() * 0.018 : near ? 0.074 + Math.random() * 0.064 : 0.044 + Math.random() * 0.040,
        vy: micro ? 0.0085 + Math.random() * 0.0055 : near ? 0.028 + Math.random() * 0.018 : 0.019 + Math.random() * 0.012,
        alpha: micro ? 0.16 + Math.random() * 0.14 : near ? 0.34 + Math.random() * 0.28 : 0.18 + Math.random() * 0.16,
        lw: micro ? 0.55 + Math.random() * 0.25 : near ? 1.05 + Math.random() * 0.55 : 0.72 + Math.random() * 0.25
      };
    });

    // Bottom-sill rain micro-splashes
    const rainSplashes = Array.from({ length: 14 }, (_, i) => ({
      x: 0.06 + (i / 14) * 0.88 + Math.random() * 0.04,
      phase: Math.random() * Math.PI * 2,
      rate: 3.4 + Math.random() * 2.6,
      r: 1.6 + Math.random() * 2.2
    }));

    // Occasional soft distant cloud-lightning state (night/dusk rain & thunderstorm ambiance)
    let nextLightningAt = performance.now() + 9000 + Math.random() * 10000;
    let lightningFlash = 0;

    // 34 Optically refractive glass raindrops (14 heavy stick-slip hero drops + 20 fine clinging droplets)
    const glassDrops = Array.from({ length: 34 }, (_, i) => {
      const hero = i < 14;
      return {
        hero,
        x: 0.06 + Math.random() * 0.88,
        y: 0.05 + Math.random() * 0.88,
        r: hero ? 2.8 + Math.random() * 2.3 : 1.05 + Math.random() * 1.25,
        vy: 0,
        stuckTimer: hero ? 0.8 + Math.random() * 4.4 : 999,
        wobble: Math.random() * Math.PI * 2,
        trail: []
      };
    });

    // 144 Multi-depth bokeh snowflakes (scaled cleanly from 16 sparse flurries -> 144 dense blizzard!)
    const snowFlakes = Array.from({ length: 144 }, (_, i) => {
      const depth = i % 9 === 0 ? 2 : i % 3 === 0 ? 1 : 0; // Balanced interleaving so every slice preserves 3-depth parallax!
      return {
        depth,
        x: Math.random(),
        y: Math.random(),
        r: depth === 2 ? 4.3 + Math.random() * 2.7 : depth === 1 ? 2.0 + Math.random() * 1.45 : 0.95 + Math.random() * 0.75,
        vy: depth === 2 ? 0.00175 + Math.random() * 0.0005 : depth === 1 ? 0.0011 + Math.random() * 0.0004 : 0.00062 + Math.random() * 0.00025,
        drift: Math.random() * Math.PI * 2,
        swayFreq: 0.7 + Math.random() * 0.8
      };
    });

    // Sunlit clear-day floating pollen/dust motes
    const sunMotes = Array.from({ length: 18 }, () => ({
      x: Math.random(),
      y: 0.14 + Math.random() * 0.68,
      r: 0.95 + Math.random() * 1.5,
      phase: Math.random() * Math.PI * 2
    }));

    let birdPair = { x: -0.15, y: 0.24, active: false, nextAt: 5500, phase: 0 };

    function ridgeY(normX, baseY, amp, seed) {
      return (
        baseY +
        Math.sin(normX * 4.2 + seed) * amp * 0.48 +
        Math.sin(normX * 9.7 + seed * 2.1) * amp * 0.28 +
        Math.sin(normX * 21.3 + seed * 0.7) * amp * 0.14 +
        Math.cos(normX * 43.0 + seed * 3.4) * amp * 0.08
      );
    }

    function drawRidge(baseY, amp, seed, topColor, botColor, treelineRoughness = 0) {
      const grad = ctx.createLinearGradient(0, (baseY - amp) * h, 0, h);
      grad.addColorStop(0, topColor);
      grad.addColorStop(1, botColor);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, h);
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const nx = i / steps;
        const treeBump = treelineRoughness ? Math.abs(Math.sin(nx * 68 + seed * 5)) * treelineRoughness : 0;
        const py = (ridgeY(nx, baseY, amp, seed) - treeBump) * h;
        ctx.lineTo(nx * w, py);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }

    function drawPointedLeaf(lx, ly, len, wid, angle) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.46, -wid, len, 0);
      ctx.quadraticCurveTo(len * 0.46, wid, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawBotanicalBranch(originX, originY, tipX, tipY, ctrlX, ctrlY, leaves, color, swayRad, winterBlossoms = false, phase = "afternoon") {
      ctx.save();
      ctx.translate(originX, originY);
      ctx.rotate(swayRad);
      ctx.translate(-originX, -originY);

      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
      ctx.stroke();

      for (let idx = 0; idx < leaves.length; idx++) {
        const lf = leaves[idx];
        const t = lf.t;
        const omt = 1 - t;
        const px = omt * omt * originX + 2 * omt * t * ctrlX + t * t * tipX;
        const py = omt * omt * originY + 2 * omt * t * ctrlY + t * t * tipY;
        ctx.fillStyle = color;
        drawPointedLeaf(px, py, lf.len, lf.wid, lf.ang);
        // Subtle Winter Plum-Blossom Buds (冬日腊梅点绛) on alternating twig nodes
        if (winterBlossoms && idx % 2 === 1) {
          const budX = px + Math.cos(lf.ang) * 4.5;
          const budY = py + Math.sin(lf.ang) * 4.5;
          ctx.fillStyle = phase === "night" ? "rgba(196, 118, 128, 0.44)" : "rgba(194, 78, 86, 0.54)";
          ctx.beginPath();
          ctx.arc(budX, budY, 2.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = phase === "night" ? "rgba(246, 212, 198, 0.45)" : "rgba(252, 228, 216, 0.65)";
          ctx.beginPath();
          ctx.arc(budX - 0.5, budY - 0.5, 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    const leftBranchLeaves = [
      { t: 0.22, len: 22, wid: 3.4, ang: -0.62 },
      { t: 0.34, len: 25, wid: 3.7, ang: 0.48 },
      { t: 0.48, len: 24, wid: 3.5, ang: -0.45 },
      { t: 0.61, len: 26, wid: 3.6, ang: 0.56 },
      { t: 0.74, len: 21, wid: 3.1, ang: -0.32 },
      { t: 0.87, len: 19, wid: 2.9, ang: 0.38 },
      { t: 0.96, len: 17, wid: 2.6, ang: 0.08 }
    ];
    const rightBranchLeaves = [
      { t: 0.18, len: 25, wid: 3.8, ang: Math.PI + 0.55 },
      { t: 0.31, len: 28, wid: 4.0, ang: Math.PI - 0.52 },
      { t: 0.45, len: 26, wid: 3.6, ang: Math.PI + 0.42 },
      { t: 0.58, len: 24, wid: 3.4, ang: Math.PI - 0.62 },
      { t: 0.72, len: 22, wid: 3.1, ang: Math.PI + 0.34 },
      { t: 0.85, len: 20, wid: 2.8, ang: Math.PI - 0.44 },
      { t: 0.96, len: 18, wid: 2.5, ang: Math.PI - 0.18 }
    ];

    function resetFogBuffer() {
      if (!fogCtx || !w || !h) return;
      fogCanvas.width = Math.max(120, Math.round(w * 0.6));
      fogCanvas.height = Math.max(180, Math.round(h * 0.6));
      fillFogMist(1);
    }

    function fillFogMist(strength) {
      if (!fogCtx) return;
      const fw = fogCanvas.width;
      const fh = fogCanvas.height;
      // Keep condensation authentically perimeter-hugging so the outdoor landscape stays richly readable through glass center!
      fogCtx.globalCompositeOperation = "source-over";
      const g = fogCtx.createRadialGradient(fw * 0.5, fh * 0.48, fw * 0.24, fw * 0.5, fh * 0.5, fh * 0.58);
      g.addColorStop(0, `rgba(226, 234, 240, ${(0.006 * strength).toFixed(4)})`);
      g.addColorStop(0.58, `rgba(218, 228, 236, ${(0.042 * strength).toFixed(4)})`);
      g.addColorStop(0.84, `rgba(210, 222, 232, ${(0.125 * strength).toFixed(4)})`);
      g.addColorStop(1, `rgba(202, 216, 228, ${(0.22 * strength).toFixed(4)})`);
      fogCtx.fillStyle = g;
      fogCtx.fillRect(0, 0, fw, fh);
    }

    function wipeFogAt(normX, normY, radiusPx) {
      if (!fogCtx || fogAmount < 0.08) return;
      const fw = fogCanvas.width;
      const fh = fogCanvas.height;
      const fx = normX * fw;
      const fy = normY * fh;
      const r = radiusPx * (fw / Math.max(1, w));
      fogCtx.save();
      fogCtx.globalCompositeOperation = "destination-out";
      const g = fogCtx.createRadialGradient(fx, fy, r * 0.12, fx, fy, r);
      g.addColorStop(0, "rgba(0,0,0,0.82)");
      g.addColorStop(0.6, "rgba(0,0,0,0.34)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      fogCtx.fillStyle = g;
      fogCtx.beginPath();
      fogCtx.arc(fx, fy, r, 0, Math.PI * 2);
      fogCtx.fill();
      fogCtx.restore();
    }

    // Interactive finger-wipe defogging on rainy/snowy panes using cached rect (zero layout reads per pixel!)
    let cachedWinRect = null;
    let winRectDirty = true;
    function getCachedWinRect() {
      if (!winRectDirty && cachedWinRect && cachedWinRect.width > 0) return cachedWinRect;
      cachedWinRect = canvas.getBoundingClientRect();
      winRectDirty = false;
      return cachedWinRect;
    }

    document.addEventListener("mousemove", (ev) => {
      if (windowCasementOpen || document.body.dataset.windowFit !== "full" || fogAmount < 0.12) return;
      const rect = getCachedWinRect();
      if (!rect || !rect.width || !rect.height) return;
      if (ev.clientX >= rect.left && ev.clientX <= rect.right && ev.clientY >= rect.top && ev.clientY <= rect.bottom) {
        const nx = (ev.clientX - rect.left) / rect.width;
        const ny = (ev.clientY - rect.top) / rect.height;
        wipeFogAt(nx, ny, 24);
      }
    }, { passive: true });

    let needsWindowPaint = true;

    function isWindowHiddenOrAuth() {
      return document.body.dataset.windowFit === "hidden" || document.body.classList.contains("is-auth-visible");
    }

    function isBokehOverlayPaused() {
      const bCls = document.body.classList;
      return (
        bCls.contains("is-book-launching") ||
        bCls.contains("is-reader-open") ||
        bCls.contains("is-privacy-veil-open") ||
        bCls.contains("is-modal-open")
      );
    }

    function shouldAnimateBokeh() {
      return !document.hidden && !isWindowHiddenOrAuth() && !isBokehOverlayPaused();
    }

    function releaseBokehVram() {
      if (canvas.width !== 0 || canvas.height !== 0) {
        canvas.width = 0;
        canvas.height = 0;
      }
      if (fogCanvas.width !== 0 || fogCanvas.height !== 0) {
        fogCanvas.width = 0;
        fogCanvas.height = 0;
      }
      w = 0;
      h = 0;
      cachedWinRect = null;
      winRectDirty = true;
    }

    function resize() {
      winRectDirty = true;
      if (isWindowHiddenOrAuth()) {
        releaseBokehVram();
        return;
      }
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      cachedWinRect = rect;
      winRectDirty = false;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.round(rect.width);
      const nextH = Math.round(rect.height);
      const targetCw = Math.round(nextW * dpr);
      const targetCh = Math.round(nextH * dpr);
      // Never redundantly reassign canvas.width/height when unchanged (prevents wiping painted window scenery!)
      if (nextW === w && nextH === h && canvas.width === targetCw && canvas.height === targetCh) return;
      w = nextW;
      h = nextH;
      canvas.width = targetCw;
      canvas.height = targetCh;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      resetFogBuffer();
      needsWindowPaint = true;
    }

    function getSkyPalette(phase, weather) {
      const isRain = weather === "rain";
      const isCloudy = weather === "cloudy";
      if (phase === "night") {
        if (isRain) return ["#090E16", "#121A26", "#1D2634", "#27303C"];
        if (isCloudy) return ["#0E1520", "#1A2432", "#283442", "#35404C"];
        return ["#080D17", "#111C2D", "#1E2A3C", "#293545"];
      }
      if (phase === "dusk") {
        if (isRain) return ["#262E3E", "#464958", "#686269", "#867B7B"];
        if (isCloudy) return ["#394252", "#646470", "#8D8382", "#ADA098"];
        return ["#34405C", "#785763", "#CB855D", "#EFC088"];
      }
      if (phase === "morning") {
        if (isRain) return ["#556775", "#768792", "#9AA7AE", "#B6C0C3"];
        if (isCloudy) return ["#798A96", "#9DAAB2", "#C0C9CC", "#D8DFDF"];
        return ["#7FA4BC", "#B0C8D4", "#DDD6C8", "#EFE4D3"];
      }
      // Afternoon
      if (weather === "snow") {
        return ["#7D90A0", "#A6B5C2", "#CCD5DC", "#E3E8EC"];
      }
      if (isRain) {
        return ["#4F616F", "#70818C", "#93A0A8", "#B2BCC0"];
      }
      if (isCloudy) {
        return ["#748591", "#98A6AE", "#BCC4C7", "#D5DBDB"];
      }
      return ["#82A2B9", "#B2C5CE", "#DCD4C4", "#EDE2CE"];
    }

    function getSeasonFoliageColor(phase, season, weather) {
      if (phase === "night") return "rgba(12, 18, 22, 0.84)";
      if (phase === "dusk") return "rgba(42, 29, 24, 0.74)";
      if (weather === "rain") return "rgba(38, 50, 44, 0.68)";
      if (season === "spring") return "rgba(62, 86, 60, 0.64)"; // Spring tender olive-willow
      if (season === "summer") return "rgba(42, 68, 48, 0.68)"; // Summer lush garden green
      if (season === "autumn") return "rgba(116, 76, 42, 0.66)"; // Autumn ginkgo-bronze
      return "rgba(52, 62, 54, 0.64)"; // Winter ink-pine
    }

    let lastPaintAt = 0;
    let lastAstroComputeAt = 0;
    let lastAstroCacheKey = "";
    let cachedAstroData = null;
    let lastStateSig = "";
    let transitionBoostUntil = 0;
    let scrollYieldUntil = 0;
    window.addEventListener(
      "scroll",
      () => {
        scrollYieldUntil = performance.now() + 100;
        winRectDirty = true;
      },
      { passive: true }
    );

    function scheduleNextBokehFrame() {
      if (rafId || REDUCED_MOTION) return;
      if (shouldAnimateBokeh()) {
        rafId = requestAnimationFrame(draw);
      }
    }

    function wakeBokehWindow(forcePaint = false) {
      if (forcePaint) needsWindowPaint = true;
      if (isWindowHiddenOrAuth()) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        releaseBokehVram();
        return;
      }
      if (!w || !h || canvas.width === 0) {
        resize();
      }
      if (document.hidden || (isBokehOverlayPaused() && !needsWindowPaint)) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        return;
      }
      if (!rafId && w && h) {
        lastNow = performance.now();
        rafId = requestAnimationFrame(draw);
      }
    }
    bokehWakeFn = wakeBokehWindow;

    function draw(now) {
      rafId = null;
      if (isWindowHiddenOrAuth()) {
        releaseBokehVram();
        return;
      }
      if (document.hidden || !w || !h || (isBokehOverlayPaused() && !needsWindowPaint)) {
        lastNow = now;
        return;
      }

      const phase = document.body.getAttribute("data-time-phase") || "afternoon";
      const weather = getCurrentWindowWeather();
      const scApi = window.StudyWindowScenes;
      const activeScene = scApi?.getActiveScene?.() || null;
      const sceneId = activeScene?.id || "campus_jiangwan";
      const stateSig = `${phase}|${weather}|${liveWeatherMeta.detail || ""}|${sceneId}|${w}x${h}`;
      const stateChanged = stateSig !== lastStateSig;
      if (stateChanged) {
        lastStateSig = stateSig;
        transitionBoostUntil = now + 2600;
      }

      // Skip redundant frames under reduced-motion or fast scrolling, and adapt FPS by weather/transition
      if (!needsWindowPaint && !stateChanged) {
        if (REDUCED_MOTION) return;
        if (now < scrollYieldUntil) {
          scheduleNextBokehFrame();
          return;
        }
        const isWindy = Number(liveWeatherMeta.windKmh || 0) >= 18;
        const needHighFps =
          weather === "rain" ||
          weather === "snow" ||
          now < transitionBoostUntil ||
          now < casementAnimUntil ||
          (windowCasementOpen && isWindy);
        const minIntervalMs = needHighFps ? 16 : 42; // 60fps only during active precipitation/wind/transitions; 24fps on calm vistas
        if (now - lastPaintAt < minIntervalMs) {
          scheduleNextBokehFrame();
          return;
        }
      }
      needsWindowPaint = false;
      lastPaintAt = now;

      const dt = Math.min(0.08, Math.max(0.008, (now - lastNow) / 1000));
      lastNow = now;
      const t = now * 0.001;

      const clk = bridge()?.getStudyClockNow?.();
      const bjMonth = clk?.month || new Date().getMonth() + 1;
      const season =
        scApi?.resolveEffectiveSeason?.(bjMonth) ||
        (bjMonth >= 3 && bjMonth <= 5
          ? "spring"
          : bjMonth >= 6 && bjMonth <= 8
            ? "summer"
            : bjMonth >= 9 && bjMonth <= 11
              ? "autumn"
              : "winter");

      ctx.clearRect(0, 0, w, h);

      // 1. Physical Atmospheric Sky Gradient (scene-aware!)
      const pal =
        (activeScene && typeof activeScene.getSkyPalette === "function"
          ? activeScene.getSkyPalette(phase, weather, season)
          : null) || getSkyPalette(phase, weather);
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.85);
      skyGrad.addColorStop(0, pal[0]);
      skyGrad.addColorStop(0.36, pal[1]);
      skyGrad.addColorStop(0.7, pal[2]);
      skyGrad.addColorStop(1, pal[3]);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. True Astronomical Celestial Optics (Cached 15s / Invalidated on Phase, Scene, Mode or Geo Change!)
      const astro = window.StudyAstronomy;
      const geo = astro?.getGeo?.() || { lat: 31.336, lon: 121.503, city: "上海" };
      const lightMode = bridge()?.getLightMode?.() || "auto";
      const astroCacheKey = `${lightMode}|${phase}|${sceneId}|${geo.lat}|${geo.lon}`;
      if (!cachedAstroData || astroCacheKey !== lastAstroCacheKey || now - lastAstroComputeAt > 15000) {
        const nowDate = new Date();
        const astroDate = astro
          ? astro.getEffectiveAstroDate(lightMode, phase, nowDate, geo)
          : nowDate;
        const winOpts = activeScene?.windowOptics || {
          facingAzDeg: 180,
          halfFovXDeg: 76,
          minAltDeg: 4,
          moonMinAltDeg: 4.5,
          maxAltDeg: 84,
          skyBottomY: 0.68,
          skyTopY: 0.11,
          allowDirectSun: true
        };
        const sun = astro ? astro.getSolarPosition(astroDate, geo.lat, geo.lon) : null;
        const moon = astro ? astro.getLunarPositionAndPhase(astroDate, geo.lat, geo.lon) : null;
        const sunProj =
          astro && sun ? astro.projectToWindow(sun.altDeg, sun.azDeg, winOpts) : null;
        const moonProj =
          astro && moon
            ? astro.projectToWindow(moon.altDeg, moon.azDeg, {
                ...winOpts,
                minAltDeg: winOpts.moonMinAltDeg ?? winOpts.minAltDeg
              })
            : null;
        cachedAstroData = { astroDate, winOpts, sun, moon, sunProj, moonProj };
        lastAstroCacheKey = astroCacheKey;
        lastAstroComputeAt = now;
        latestAstroSnapshot = {
          geo,
          astroDate: astroDate.toISOString(),
          lightMode,
          phase,
          sceneId,
          facingLabel: activeScene?.facingLabel || "朝南",
          sun,
          sunProj,
          moon,
          moonProj
        };
      }
      const { astroDate, winOpts, sun, moon, sunProj, moonProj } = cachedAstroData;

      const weatherClearMul =
        weather === "rain" ? 0.18 : weather === "cloudy" ? 0.44 : weather === "snow" ? 0.34 : 1.0;

      // 2a. Stars (appear smoothly as solar altitude drops past civil twilight; dimmer in moonlight/clouds)
      const starAltitudeFade =
        phase === "night"
          ? 1
          : sun && sun.altDeg < -1.5
            ? Math.max(0, Math.min(0.65, (-1.5 - sun.altDeg) / 5.5))
            : 0;
      if (starAltitudeFade > 0.02) {
        const moonGlareAtten = moon && moon.altDeg > 6 ? 1 - moon.illumination * 0.24 : 1;
        const starVis =
          (weather === "rain" ? 0.14 : weather === "cloudy" ? 0.34 : weather === "snow" ? 0.28 : 0.88) *
          starAltitudeFade *
          moonGlareAtten;
        for (const s of stars) {
          const tw = 0.45 + 0.55 * Math.sin(now * s.speed + s.phase);
          ctx.fillStyle = `rgba(238, 244, 255, ${(tw * starVis).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2b. Solar Optics (Strictly honors North-facing vs South-facing window orientation!)
      const canShowDirectSun =
        winOpts.allowDirectSun === "auto" ? geo.lat < 0 : Boolean(winOpts.allowDirectSun);
      if (phase !== "night" && sun && sunProj) {
        const isGolden = sun.altDeg <= 13 || phase === "dusk";
        if (canShowDirectSun && sun.altDeg > 0 && sunProj.inView) {
          // Direct Sun inside the window frame at its true seasonal altitude & compass azimuth!
          const sx = sunProj.nx * w;
          const sy = sunProj.ny * h;
          const vis = weatherClearMul * sunProj.edgeVisibility;
          const lowFactor = Math.max(0, Math.min(1, (16 - sun.altDeg) / 14));
          const orbR = w * (0.44 + lowFactor * 0.18);
          const orb = ctx.createRadialGradient(sx, sy, 3, sx, sy, orbR);
          if (isGolden || lowFactor > 0.35) {
            orb.addColorStop(0, `rgba(255, 236, 188, ${(0.82 * vis).toFixed(3)})`);
            orb.addColorStop(0.24, `rgba(252, 192, 118, ${(0.42 * vis).toFixed(3)})`);
            orb.addColorStop(0.58, `rgba(242, 146, 86, ${(0.14 * vis).toFixed(3)})`);
            orb.addColorStop(1, "rgba(242, 146, 86, 0)");
          } else {
            orb.addColorStop(0, `rgba(255, 252, 238, ${(0.78 * vis).toFixed(3)})`);
            orb.addColorStop(0.26, `rgba(252, 240, 206, ${(0.34 * vis).toFixed(3)})`);
            orb.addColorStop(0.62, `rgba(246, 228, 192, ${(0.1 * vis).toFixed(3)})`);
            orb.addColorStop(1, "rgba(246, 228, 192, 0)");
          }
          ctx.fillStyle = orb;
          ctx.beginPath();
          ctx.arc(sx, sy, orbR, 0, Math.PI * 2);
          ctx.fill();

          // Soft solar disc core (crisper in clear sky, softly veiled in mist/clouds)
          if (weather !== "rain") {
            const discR = (weather === "clear" ? 11.5 : 13.5) + lowFactor * 2.5;
            const discAlpha = (weather === "clear" ? 0.92 : 0.42) * sunProj.edgeVisibility;
            const dg = ctx.createRadialGradient(sx, sy, discR * 0.15, sx, sy, discR * 1.45);
            if (isGolden || lowFactor > 0.45) {
              dg.addColorStop(0, `rgba(255, 246, 218, ${discAlpha.toFixed(3)})`);
              dg.addColorStop(0.62, `rgba(255, 214, 146, ${(discAlpha * 0.82).toFixed(3)})`);
              dg.addColorStop(1, "rgba(255, 196, 118, 0)");
            } else {
              dg.addColorStop(0, `rgba(255, 254, 246, ${discAlpha.toFixed(3)})`);
              dg.addColorStop(0.65, `rgba(255, 248, 224, ${(discAlpha * 0.72).toFixed(3)})`);
              dg.addColorStop(1, "rgba(255, 244, 210, 0)");
            }
            ctx.fillStyle = dg;
            ctx.beginPath();
            ctx.arc(sx, sy, discR * 1.45, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (sun.altDeg > -6.5) {
          // Sun is outside window frame (e.g. North-facing campus window, or summer high zenith / off-edge):
          // Render ONLY authentic indirect atmospheric sky scatter leaning toward the true compass side!
          const gx = sunProj.glowX * w;
          const gy = isGolden ? h * 0.56 : h * 0.24;
          const indirectR = w * 0.68;
          const indirect = ctx.createRadialGradient(gx, gy, 8, gx, gy, indirectR);
          if (isGolden) {
            // Subtle opposite-sky Belt-of-Venus & warm lateral dusk/dawn blush (West=LEFT at dusk in North window!)
            indirect.addColorStop(0, `rgba(252, 206, 158, ${(0.30 * weatherClearMul).toFixed(3)})`);
            indirect.addColorStop(0.45, `rgba(232, 156, 118, ${(0.13 * weatherClearMul).toFixed(3)})`);
            indirect.addColorStop(1, "rgba(232, 156, 118, 0)");
          } else {
            indirect.addColorStop(0, `rgba(252, 249, 240, ${(0.20 * weatherClearMul).toFixed(3)})`);
            indirect.addColorStop(0.55, `rgba(236, 240, 244, ${(0.08 * weatherClearMul).toFixed(3)})`);
            indirect.addColorStop(1, "rgba(236, 240, 244, 0)");
          }
          ctx.fillStyle = indirect;
          ctx.beginPath();
          ctx.arc(gx, gy, indirectR, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2c. True Astronomical Moon (Exact Altitude, Azimuth, Phase Fraction, Parallactic Tilt & Horizon Reddening!)
      if (moon && moonProj && moon.altDeg > 2 && moonProj.inView) {
        const isDayMoon = phase !== "night";
        const dayVisGate = isDayMoon
          ? weather === "clear" && moon.illumination >= 0.22
            ? (phase === "dusk" ? 0.56 : 0.34) * Math.min(1, moon.illumination * 1.35)
            : 0
          : weather === "rain"
            ? 0.26
            : weather === "cloudy"
              ? 0.50
              : weather === "snow"
                ? 0.38
                : 0.94;
        const moonVis = dayVisGate * moonProj.edgeVisibility;

        if (moonVis > 0.04) {
          const mx = moonProj.nx * w;
          const my = moonProj.ny * h;
          // Subtle horizon optical enlargement + Rayleigh warm amber tint when low (< 16 deg)
          const lowHorizon = Math.max(0, Math.min(1, (16 - moon.altDeg) / 13));
          const R = 12.2 + lowHorizon * 2.0;

          if (!isDayMoon || phase === "dusk") {
            const coronaScale = 0.30 + moon.illumination * 0.70;
            const coronaR = (38 + moon.illumination * 38) * (1 + lowHorizon * 0.16);
            const coronaRgb = lowHorizon > 0.35 ? "248, 218, 174" : "228, 238, 255";
            const coronaOuterRgb = lowHorizon > 0.35 ? "220, 176, 128" : "172, 196, 232";
            const corona = ctx.createRadialGradient(mx, my, R * 0.55, mx, my, coronaR);
            corona.addColorStop(0, `rgba(${coronaRgb}, ${(0.34 * moonVis * coronaScale).toFixed(3)})`);
            corona.addColorStop(0.46, `rgba(${coronaOuterRgb}, ${(0.11 * moonVis * coronaScale).toFixed(3)})`);
            corona.addColorStop(1, `rgba(${coronaOuterRgb}, 0)`);
            ctx.fillStyle = corona;
            ctx.beginPath();
            ctx.arc(mx, my, coronaR, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.save();
          ctx.translate(mx, my);
          // Rotate canvas so +X points directly toward the true Sun -> authentic real-sky crescent tilt!
          ctx.rotate(moon.screenSunAngle);

          // Photographic Earthshine (灰光) on the shadowed lunar hemisphere at night (strongest on slender crescents)
          if (!isDayMoon) {
            const earthshineAlpha = (0.10 + (1 - moon.illumination) * 0.09) * moonVis;
            ctx.beginPath();
            ctx.arc(0, 0, R, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(128, 148, 176, ${earthshineAlpha.toFixed(3)})`;
            ctx.fill();
          }

          // Universal exact phase terminator clip (outer bright semicircle on +X facing the Sun!)
          const illum = Math.max(0.015, Math.min(0.999, moon.illumination));
          const termRx = Math.max(0.18, Math.abs(2 * illum - 1) * R);
          ctx.beginPath();
          ctx.arc(0, 0, R, -Math.PI / 2, Math.PI / 2, false);
          ctx.ellipse(0, 0, termRx, R, 0, Math.PI / 2, -Math.PI / 2, illum < 0.5);
          ctx.closePath();
          ctx.clip();

          // Interpolate crisp lunar ivory-silver -> warm golden-amber near horizon
          const cTopR = Math.round(250 + lowHorizon * 4);
          const cTopG = Math.round(248 - lowHorizon * 18);
          const cTopB = Math.round(238 - lowHorizon * 52);
          const cMidR = Math.round(220 + lowHorizon * 22);
          const cMidG = Math.round(226 - lowHorizon * 26);
          const cMidB = Math.round(234 - lowHorizon * 72);
          const disk = ctx.createRadialGradient(R * 0.18, -R * 0.12, R * 0.12, 0, 0, R + 2);
          disk.addColorStop(0, `rgba(${cTopR}, ${cTopG}, ${cTopB}, ${(0.96 * moonVis).toFixed(3)})`);
          disk.addColorStop(0.72, `rgba(${cMidR}, ${cMidG}, ${cMidB}, ${(0.88 * moonVis).toFixed(3)})`);
          disk.addColorStop(1, `rgba(${Math.round(cMidR * 0.78)}, ${Math.round(cMidG * 0.80)}, ${Math.round(cMidB * 0.86)}, ${(0.72 * moonVis).toFixed(3)})`);
          ctx.fillStyle = disk;
          ctx.fillRect(-R - 2, -R - 2, (R + 2) * 2, (R + 2) * 2);

          // Subtle natural lunar maria shading
          ctx.fillStyle = `rgba(136, 148, 168, ${(0.22 * moonVis).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(-R * 0.24, -R * 0.12, R * 0.36, R * 0.24, 0.3, 0, Math.PI * 2);
          ctx.ellipse(R * 0.28, R * 0.20, R * 0.28, R * 0.22, -0.4, 0, Math.PI * 2);
          ctx.ellipse(R * 0.08, -R * 0.36, R * 0.22, R * 0.16, 0.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else if (phase === "night" && moon && moonProj && moon.altDeg > 6 && moon.illumination > 0.25) {
        // Moon is up in the sky OUTSIDE this window's compass view -> whisper-soft indirect silver moonlight wash on sky edge
        const gx = moonProj.glowX * w;
        const gy = moonProj.glowY * h;
        const washR = w * 0.58;
        const washA = 0.09 * moon.illumination * weatherClearMul;
        const mg = ctx.createRadialGradient(gx, gy, 4, gx, gy, washR);
        mg.addColorStop(0, `rgba(196, 216, 246, ${washA.toFixed(3)})`);
        mg.addColorStop(1, "rgba(196, 216, 246, 0)");
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(gx, gy, washR, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Volumetric Painterly Multi-Lobe Clouds (Nuanced by 21-State Real WMO Detail, Visibility, Cloud Cover & Wind Gusts!)
      const wDetail = liveWeatherMeta.detail || (weather === "cloudy" ? "fog-moderate" : weather);
      const wIntensity = Number.isFinite(Number(liveWeatherMeta.intensity))
        ? Math.max(0.12, Math.min(1, Number(liveWeatherMeta.intensity)))
        : 0.72;
      const liveWindKmh = Number.isFinite(Number(liveWeatherMeta.windKmh)) ? Math.max(0, Math.min(72, Number(liveWeatherMeta.windKmh))) : 10;
      const windGustBoost = Number.isFinite(Number(liveWeatherMeta.windGustKmh))
        ? Math.max(0, (Number(liveWeatherMeta.windGustKmh) - liveWindKmh) * (0.45 + 0.55 * Math.sin(t * 0.65)))
        : 0;
      const effWindKmh = Math.min(78, liveWindKmh + windGustBoost * 0.4);
      const windMul = 0.72 + Math.min(1.85, effWindKmh / 18);
      const isPartlyCloudyOnly = weather === "cloudy" && wDetail === "partly-cloudy";
      const isOvercastCloudy = weather === "cloudy" && wDetail === "overcast";
      const isFogLight = weather === "cloudy" && wDetail === "fog-light";
      const isFogDense = weather === "cloudy" && (wDetail === "fog-dense" || wDetail === "rime-fog");
      const isRimeFog = weather === "cloudy" && wDetail === "rime-fog";
      const isFoggyCloudy = weather === "cloudy" && !isPartlyCloudyOnly && !isOvercastCloudy;
      const isDrizzleLight = weather === "rain" && wDetail === "drizzle-light";
      const isDrizzleMod = weather === "rain" && (wDetail === "drizzle-moderate" || wDetail === "drizzle");
      const isLightRain = weather === "rain" && wDetail === "light-rain";
      const isHeavyRain = weather === "rain" && (wDetail === "heavy-rain" || wDetail === "downpour" || wDetail === "thunder");
      const isDownpour = weather === "rain" && (wDetail === "downpour" || wDetail === "thunder");
      const isThunderstorm = weather === "rain" && wDetail === "thunder";
      const isSleetWeather = weather === "rain" && wDetail === "sleet";
      const isSnowFlurry = weather === "snow" && wDetail === "snow-flurry";
      const isLightSnow = weather === "snow" && wDetail === "light-snow";
      const isHeavySnow = weather === "snow" && (wDetail === "heavy-snow" || wDetail === "blizzard");
      const isBlizzard = weather === "snow" && wDetail === "blizzard";
      const isFewClouds = weather === "clear" && wDetail === "few-clouds";

      const isOvercast = weather === "cloudy" || weather === "rain" || weather === "snow";
      const cloudCoverBoost =
        typeof liveWeatherMeta.cloudCover === "number"
          ? 0.72 + (Math.max(0, Math.min(100, liveWeatherMeta.cloudCover)) / 100) * 0.48
          : 1;
      const cloudVis = Math.min(
        0.92,
        (weather === "rain"
          ? phase === "night" ? 0.42 : 0.78
          : weather === "cloudy"
            ? phase === "night"
              ? isPartlyCloudyOnly ? 0.28 : 0.36
              : isPartlyCloudyOnly ? 0.62 : 0.74
            : weather === "snow"
              ? phase === "night" ? 0.30 : 0.62
              : isFewClouds
                ? phase === "night" ? 0.18 : 0.42
                : phase === "night" ? 0.10 : 0.26) * cloudCoverBoost
      );
      const cloudRgb =
        phase === "dusk"
          ? weather === "rain" ? "118, 114, 128" : weather === "cloudy" ? "174, 162, 162" : "248, 192, 148"
          : phase === "night"
            ? weather === "rain" ? "76, 90, 112" : "138, 156, 182"
            : weather === "rain"
              ? "138, 150, 162"
              : weather === "cloudy"
                ? isPartlyCloudyOnly ? "238, 240, 242" : "218, 224, 228"
                : "252, 248, 240";
      const cloudBaseRgb =
        phase === "night"
          ? "36, 46, 62"
          : weather === "rain"
            ? isThunderstorm ? "64, 74, 90" : "86, 98, 112"
            : isPartlyCloudyOnly
              ? "168, 178, 188"
              : "148, 158, 168";

      // Distant cloud-sheet lightning (frequent & vivid in true thunderstorm; subtle & occasional in night/dusk rain)
      if ((isThunderstorm || (weather === "rain" && (phase === "night" || phase === "dusk"))) && !REDUCED_MOTION) {
        if (now > nextLightningAt) {
          lightningFlash = isThunderstorm ? 1.15 : 0.92;
          nextLightningAt = now + (isThunderstorm ? 6500 + Math.random() * 8500 : 15000 + Math.random() * 13000);
        }
        if (lightningFlash > 0.01) {
          lightningFlash = Math.max(0, lightningFlash - dt * 2.6);
          const doublePulse = lightningFlash > 0.55 ? lightningFlash : lightningFlash * (0.45 + 0.55 * Math.abs(Math.sin(lightningFlash * 16)));
          const lg = ctx.createRadialGradient(w * 0.62, h * 0.18, 4, w * 0.54, h * 0.22, w * 0.85);
          lg.addColorStop(0, `rgba(218, 232, 255, ${(Math.min(0.48, 0.34 * doublePulse)).toFixed(3)})`);
          lg.addColorStop(0.55, `rgba(176, 198, 232, ${(0.14 * doublePulse).toFixed(3)})`);
          lg.addColorStop(1, "rgba(176, 198, 232, 0)");
          ctx.fillStyle = lg;
          ctx.fillRect(0, 0, w, h * 0.55);
        }
      } else {
        lightningFlash = 0;
      }

      for (const c of clouds) {
        if (c.heavyOnly && !isOvercast) continue;
        if (!REDUCED_MOTION) c.x += c.vx * (weather === "rain" ? 1.8 : weather === "cloudy" ? 1.25 : 0.9) * windMul * (dt * 60);
        if (c.x > 1.42) c.x = -0.42;
        for (const l of c.lobes) {
          const lx = (c.x + l.ox * c.scale) * w;
          const ly = (c.y + l.oy * c.scale) * h;
          const rx = l.rx * c.scale * w * (isOvercast ? 1.18 : 1);
          const ry = l.ry * c.scale * h * (isOvercast ? 1.15 : 1);
          const g = ctx.createRadialGradient(lx, ly - ry * 0.28, rx * 0.08, lx, ly, rx);
          g.addColorStop(0, `rgba(${cloudRgb}, ${cloudVis.toFixed(3)})`);
          g.addColorStop(0.62, `rgba(${cloudRgb}, ${(cloudVis * 0.42).toFixed(3)})`);
          g.addColorStop(1, `rgba(${cloudRgb}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(lx, ly, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();

          if (weather === "rain" || weather === "cloudy") {
            const bg = ctx.createRadialGradient(lx, ly + ry * 0.32, rx * 0.05, lx, ly + ry * 0.25, rx * 0.85);
            const baseA = weather === "rain" ? (phase === "night" ? 0.34 : 0.38) : (phase === "night" ? 0.20 : 0.22);
            bg.addColorStop(0, `rgba(${cloudBaseRgb}, ${baseA})`);
            bg.addColorStop(1, `rgba(${cloudBaseRgb}, 0)`);
            ctx.fillStyle = bg;
            ctx.beginPath();
            ctx.ellipse(lx, ly + ry * 0.26, rx * 0.88, ry * 0.52, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 4 & 5. Modular Registered Window Landscape (Default: Jiangwan Campus Watercolor | Extensible Registry)
      const astroClk = astro ? astro.getLocalClock(astroDate, geo) : clk;
      const bjFallback = bridge()?.getStudyClockNow?.();
      const rawHr = astroClk
        ? astroClk.hour + astroClk.minute / 60
        : bjFallback
          ? bjFallback.hour + bjFallback.minute / 60
          : new Date(Date.now() + 8 * 3600 * 1000).getUTCHours() + new Date(Date.now() + 8 * 3600 * 1000).getUTCMinutes() / 60;
      const nightHr = rawHr < 7 ? rawHr + 24 : rawHr;

      if (activeScene && typeof activeScene.drawLandscape === "function") {
        activeScene.drawLandscape(ctx, {
          w,
          h,
          t,
          dt,
          now,
          phase,
          weather,
          season,
          nightHr,
          sun,
          moon,
          sunProj,
          moonProj,
          astroDate,
          reducedMotion: REDUCED_MOTION,
          drawRidge,
          nightLights
        });
      } else {
        // Fallback: classic three-plane ink-wash mountain ridges
        if (phase === "night") {
          drawRidge(0.66, 0.045, 1.2, "#1C2735", "#141D28", 0);
          drawRidge(0.75, 0.04, 3.7, "#131C26", "#0D131B", 0.008);
          drawRidge(0.86, 0.03, 6.1, "#0C1117", "#080B10", 0.012);
        } else {
          drawRidge(0.66, 0.045, 1.2, "rgba(148, 162, 166, 0.62)", "rgba(128, 144, 142, 0.76)", 0);
          drawRidge(0.75, 0.04, 3.7, "rgba(104, 118, 108, 0.78)", "rgba(82, 96, 86, 0.88)", 0.008);
          drawRidge(0.86, 0.03, 6.1, "rgba(66, 78, 66, 0.84)", "rgba(48, 56, 46, 0.95)", 0.012);
        }
      }

      // 6. Out-of-Focus Swaying Window-Side Foliage + Winter Plum-Blossom Buds (Wind-Speed Responsive!)
      const windAmp = (weather === "rain" ? 0.056 : weather === "cloudy" ? 0.036 : 0.022) * Math.min(1.65, 0.72 + liveWindKmh / 24);
      const swayL = REDUCED_MOTION ? 0 : (Math.sin(t * 1.15) * 0.65 + Math.sin(t * 2.4 + 0.7) * 0.35) * windAmp;
      const swayR = REDUCED_MOTION ? 0 : (Math.cos(t * 0.95 + 1.2) * 0.65 + Math.sin(t * 2.1) * 0.35) * windAmp;
      const foliageCol = getSeasonFoliageColor(phase, season, weather);
      const isWinter = season === "winter";
      const branchMode = activeScene?.showFramingBranches || "full";

      if (branchMode !== "none") {
        ctx.save();
        if (branchMode === "subtle") {
          // For architectural campus vista, frame only the upper-right sky gently (zero ctx.filter GPU blur pass!)
          ctx.globalAlpha = 0.52;
          drawBotanicalBranch(w + 8, h * 0.14, w * 0.64, h * 0.30, w * 0.84, h * 0.19, rightBranchLeaves.slice(0, 6), foliageCol, -swayR, isWinter, phase);
        } else {
          ctx.globalAlpha = 0.84;
          drawBotanicalBranch(-6, h * 0.34, w * 0.38, h * 0.44, w * 0.16, h * 0.35, leftBranchLeaves, foliageCol, swayL, isWinter, phase);
          drawBotanicalBranch(w + 6, h * 0.18, w * 0.56, h * 0.38, w * 0.8, h * 0.24, rightBranchLeaves, foliageCol, -swayR, isWinter, phase);
          drawBotanicalBranch(w + 4, h * 0.36, w * 0.74, h * 0.52, w * 0.88, h * 0.42, rightBranchLeaves.slice(0, 5), foliageCol, swayR * 0.85, isWinter, phase);
        }
        ctx.restore();
      }

      // 6.5 Four-Season Geolocation Phenology Micro-Life (Spring Petals / Summer Fireflies / Autumn Leaves)
      if (!REDUCED_MOTION) {
        if (season === "spring" && weather !== "snow") {
          for (const p of springPetals) {
            p.x += (p.vx + Math.sin(t * 1.1 + p.phase) * 0.00035) * (dt * 60);
            p.y += p.vy * (dt * 60);
            p.rot += p.vr * (dt * 60);
            if (p.y > 1.04 || p.x < -0.06) {
              p.y = -0.04;
              p.x = 0.25 + Math.random() * 0.85;
            }
            ctx.save();
            ctx.translate(p.x * w, p.y * h);
            ctx.rotate(p.rot);
            ctx.fillStyle = phase === "night" ? "rgba(236, 206, 214, 0.34)" : "rgba(250, 224, 230, 0.68)";
            ctx.beginPath();
            ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        } else if (season === "summer" && phase === "night" && weather !== "rain") {
          for (const f of summerFireflies) {
            const fx = (f.x + Math.sin(t * f.speed + f.phase) * 0.065) * w;
            const fy = (f.y + Math.cos(t * f.speed * 0.8 + f.phase) * 0.045) * h;
            const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 1.7 + f.phase * 2.1), 2.2);
            if (pulse > 0.06) {
              const fg = ctx.createRadialGradient(fx, fy, 0.2, fx, fy, f.r * 5.2);
              fg.addColorStop(0, `rgba(228, 252, 162, ${(0.88 * pulse).toFixed(3)})`);
              fg.addColorStop(0.42, `rgba(182, 232, 108, ${(0.32 * pulse).toFixed(3)})`);
              fg.addColorStop(1, "rgba(182, 232, 108, 0)");
              ctx.fillStyle = fg;
              ctx.beginPath();
              ctx.arc(fx, fy, f.r * 5.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else if (season === "autumn" && weather !== "snow") {
          for (const lf of autumnLeaves) {
            lf.x += (lf.vx + Math.sin(t * 0.9 + lf.phase) * 0.00045) * (dt * 60);
            lf.y += lf.vy * (dt * 60);
            lf.rot += lf.vr * (dt * 60);
            if (lf.y > 1.05 || lf.x < -0.06) {
              lf.y = -0.05;
              lf.x = 0.2 + Math.random() * 0.88;
            }
            ctx.save();
            ctx.translate(lf.x * w, lf.y * h);
            ctx.rotate(lf.rot);
            const la = phase === "night" ? 0.34 : 0.66;
            ctx.fillStyle = `rgba(${lf.col}, ${la})`;
            ctx.beginPath();
            ctx.moveTo(0, -lf.size * 0.6);
            ctx.quadraticCurveTo(lf.size * 0.8, 0, 0, lf.size * 0.7);
            ctx.quadraticCurveTo(-lf.size * 0.8, 0, 0, -lf.size * 0.6);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // 7. Fine-Grained Weather Optics: 4 Fog Levels + 7 Rain/Drizzle/Thunder Levels + 5 Snow/Blizzard Levels!
      const targetFog = windowCasementOpen
        ? 0
        : weather === "rain"
          ? isDrizzleLight
            ? 0.14
            : isDrizzleMod
              ? 0.24
              : isLightRain
                ? 0.36
                : 0.44 + wIntensity * 0.36
          : weather === "snow"
            ? isSnowFlurry
              ? 0.08
              : isLightSnow
                ? 0.24
                : 0.38 + wIntensity * 0.36
            : isFogLight
              ? 0.11
              : isFogDense
                ? 0.42
                : isFoggyCloudy
                  ? 0.24
                  : isOvercastCloudy
                    ? 0.08
                    : 0;
      fogAmount += (targetFog - fogAmount) * Math.min(1, dt * (windowCasementOpen ? 4.4 : 1.9));

      // 7a. Differentiated Fog & Cloud Veil: 淡雾 (soft translucent horizon haze) -> 薄雾 (rolling mist) -> 浓雾 (thick white-out) -> 冻雾 (icy mist + rim frost!)
      if (weather === "cloudy" && !isPartlyCloudyOnly) {
        const fogStrength = isOvercastCloudy
          ? 0.22
          : isFogLight
            ? 0.38
            : isFogDense
              ? 1.18
              : 0.72;
        ctx.save();
        const mistRgb = isRimeFog
          ? phase === "night"
            ? "166, 192, 224"
            : "228, 240, 250"
          : phase === "night"
            ? "142, 164, 192"
            : phase === "dusk"
              ? "224, 204, 198"
              : "238, 244, 248";
        const veil = ctx.createLinearGradient(0, isFogDense ? 0 : h * 0.14, 0, h);
        const topVeilA = isFogDense ? (phase === "night" ? 0.26 : 0.44) : isFogLight ? (phase === "night" ? 0.02 : 0.04) : (phase === "night" ? 0.06 : 0.12);
        const midVeilA = isFogDense ? (phase === "night" ? 0.44 : 0.66) : isFogLight ? (phase === "night" ? 0.06 : 0.11) : (phase === "night" ? 0.16 : 0.28);
        const botVeilA = isFogDense ? (phase === "night" ? 0.56 : 0.80) : isFogLight ? (phase === "night" ? 0.11 : 0.20) : (phase === "night" ? 0.24 : 0.38);
        veil.addColorStop(0, `rgba(${mistRgb}, ${(topVeilA * Math.min(1.1, fogStrength)).toFixed(3)})`);
        veil.addColorStop(0.50, `rgba(${mistRgb}, ${(midVeilA * Math.min(1.1, fogStrength)).toFixed(3)})`);
        veil.addColorStop(1, `rgba(${mistRgb}, ${(botVeilA * Math.min(1.1, fogStrength)).toFixed(3)})`);
        ctx.fillStyle = veil;
        ctx.fillRect(0, 0, w, h);

        if (isFoggyCloudy) {
          const maxTier = isFogLight ? 1 : isFogDense ? 3 : 2;
          for (const fb of fogBands) {
            if ((fb.tier || 1) > maxTier) continue;
            const drift = REDUCED_MOTION ? 0 : Math.sin(t * fb.speed * 18 * windMul + fb.phase) * w * (isFogDense ? 0.22 : 0.16);
            const by = fb.y * h;
            const bh = fb.thickness * h * (isFogDense ? 1.28 : isFogLight ? 0.82 : 1.0);
            const a = fb.baseAlpha * fogStrength * (phase === "night" ? 0.72 : 1.28);
            for (let k = -1; k <= 1; k++) {
              const cx = w * (0.5 + k * 0.52) + drift;
              const fg = ctx.createRadialGradient(cx, by, w * 0.05, cx, by, w * 0.68);
              fg.addColorStop(0, `rgba(${mistRgb}, ${Math.min(0.62, a).toFixed(3)})`);
              fg.addColorStop(0.55, `rgba(${mistRgb}, ${(Math.min(0.62, a) * 0.54).toFixed(3)})`);
              fg.addColorStop(1, `rgba(${mistRgb}, 0)`);
              ctx.fillStyle = fg;
              ctx.beginPath();
              ctx.ellipse(cx, by, w * 0.72, bh * 0.58, 0, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        // Rime-fog (冻雾/雾凇) icy crystalline corner bloom on closed glass
        if (isRimeFog && !windowCasementOpen) {
          const rimRgb = phase === "night" ? "184, 210, 240" : "242, 250, 255";
          const rL = ctx.createRadialGradient(0, h, 4, 0, h, w * 0.48);
          rL.addColorStop(0, `rgba(${rimRgb}, ${phase === "night" ? 0.34 : 0.46})`);
          rL.addColorStop(1, `rgba(${rimRgb}, 0)`);
          ctx.fillStyle = rL;
          ctx.fillRect(0, h * 0.55, w * 0.55, h * 0.45);
          const rR = ctx.createRadialGradient(w, h, 4, w, h, w * 0.48);
          rR.addColorStop(0, `rgba(${rimRgb}, ${phase === "night" ? 0.32 : 0.44})`);
          rR.addColorStop(1, `rgba(${rimRgb}, 0)`);
          ctx.fillStyle = rR;
          ctx.fillRect(w * 0.45, h * 0.55, w * 0.55, h * 0.45);
        }
        ctx.restore();
      }

      if (weather === "rain") {
        // 7-Tier Physically Calibrated Rain & Drizzle Renderer:
        // 毛毛雨 (micro slow mist) -> 微雨 (delicate fine threads) -> 小雨 -> 中雨 -> 大雨/暴雨 (dense slanted sheets) -> 雷阵雨!
        const rainCount = isDrizzleLight
          ? 38
          : isDrizzleMod
            ? 52
            : isLightRain
              ? 74
              : isDownpour
                ? 156
                : isHeavyRain
                  ? 136
                  : 102;
        const rainSpeedMul = isDrizzleLight ? 0.48 : isDrizzleMod ? 0.64 : isLightRain ? 0.80 : isHeavyRain ? 1.24 : 0.98;
        const lenScale = isDrizzleLight ? 0.46 : isDrizzleMod ? 0.60 : isLightRain ? 0.78 : isHeavyRain ? 1.22 : 1.0;
        const lwScale = isDrizzleLight ? 0.56 : isDrizzleMod ? 0.70 : isLightRain ? 0.86 : isHeavyRain ? 1.18 : 1.0;
        const alphaScale = isDrizzleLight ? 0.86 : isDrizzleMod ? 0.90 : isLightRain ? 0.94 : isHeavyRain ? 1.14 : 1.0;

        ctx.save();
        const rainWash = ctx.createLinearGradient(0, 0, 0, h);
        const washScale = isDrizzleLight ? 0.28 : isDrizzleMod ? 0.48 : 0.62 + wIntensity * 0.52;
        rainWash.addColorStop(0, phase === "night" ? `rgba(12, 20, 32, ${(0.16 * washScale).toFixed(3)})` : `rgba(68, 84, 100, ${(0.12 * washScale).toFixed(3)})`);
        rainWash.addColorStop(0.6, phase === "night" ? `rgba(16, 26, 40, ${(0.10 * washScale).toFixed(3)})` : `rgba(92, 110, 126, ${(0.07 * washScale).toFixed(3)})`);
        rainWash.addColorStop(1, phase === "night" ? `rgba(12, 20, 32, ${(0.18 * washScale).toFixed(3)})` : `rgba(80, 98, 116, ${(0.12 * washScale).toFixed(3)})`);
        ctx.fillStyle = rainWash;
        ctx.fillRect(0, 0, w, h);

        // Soft misty air shimmer unique to 毛毛雨 / 微雨 & heavy bounce spray unique to 大雨/暴雨!
        if (isDrizzleLight || isDrizzleMod) {
          const dMist = ctx.createLinearGradient(0, h * 0.35, 0, h);
          const dRgb = phase === "night" ? "150, 174, 202" : "232, 240, 246";
          dMist.addColorStop(0, `rgba(${dRgb}, 0)`);
          dMist.addColorStop(1, `rgba(${dRgb}, ${isDrizzleLight ? 0.16 : 0.12})`);
          ctx.fillStyle = dMist;
          ctx.fillRect(0, h * 0.35, w, h * 0.65);
        } else if (isHeavyRain) {
          const spray = ctx.createLinearGradient(0, h * 0.78, 0, h);
          const spRgb = phase === "night" ? "166, 192, 224" : "228, 238, 246";
          spray.addColorStop(0, `rgba(${spRgb}, 0)`);
          spray.addColorStop(1, `rgba(${spRgb}, ${isDownpour ? 0.28 : 0.19})`);
          ctx.fillStyle = spray;
          ctx.fillRect(0, h * 0.78, w, h * 0.22);
        }

        // Two-depth falling drizzle/rain streaks driven by real wind speed & gusts
        ctx.lineCap = "round";
        const baseSlope = isDrizzleLight ? 0.05 : isDrizzleMod ? 0.09 : 0.13;
        const windSlope = Math.min(0.48, baseSlope + effWindKmh * (isDrizzleLight ? 0.0028 : 0.0058)) + Math.sin(t * 0.65) * 0.022;
        const streakRgb = phase === "night" ? "204, 224, 248" : phase === "dusk" ? "244, 232, 226" : "248, 252, 255";
        const shadowRgb = phase === "dusk" ? "66, 52, 58" : "58, 78, 98";
        for (let rIdx = 0; rIdx < Math.min(rainCount, rainStreaks.length); rIdx++) {
          const r = rainStreaks[rIdx];
          if (!REDUCED_MOTION) {
            const stepY = r.vy * rainSpeedMul * (dt * 60);
            r.y += stepY;
            r.x -= stepY * windSlope + (isDrizzleLight ? Math.sin(t * 2.2 + rIdx) * 0.00028 : 0);
          }
          if (r.y > 1.09) {
            r.y = -0.10;
            r.x = Math.random() * 1.38;
          }
          const segLen = r.len * lenScale;
          const x0 = r.x * w;
          const y0 = r.y * h;
          const x1 = (r.x - segLen * windSlope) * w;
          const y1 = (r.y + segLen) * h;
          const effAlpha = Math.min(0.92, r.alpha * alphaScale);
          const effLw = Math.max(0.42, r.lw * lwScale);

          if (phase !== "night" && !isDrizzleLight) {
            const dg = ctx.createLinearGradient(x0 + 0.7, y0, x1 + 0.7, y1);
            dg.addColorStop(0, `rgba(${shadowRgb}, 0)`);
            dg.addColorStop(0.5, `rgba(${shadowRgb}, ${(effAlpha * (r.near ? 0.54 : 0.32)).toFixed(3)})`);
            dg.addColorStop(1, `rgba(${shadowRgb}, ${(effAlpha * (r.near ? 0.72 : 0.42)).toFixed(3)})`);
            ctx.strokeStyle = dg;
            ctx.lineWidth = effLw * 1.05;
            ctx.beginPath();
            ctx.moveTo(x0 + 0.7, y0);
            ctx.lineTo(x1 + 0.7, y1);
            ctx.stroke();
          }
          const sg = ctx.createLinearGradient(x0, y0, x1, y1);
          const aBoost = phase === "night" ? 0.92 : 1.0;
          sg.addColorStop(0, `rgba(${streakRgb}, 0)`);
          sg.addColorStop(0.45, `rgba(${streakRgb}, ${(effAlpha * 0.72 * aBoost).toFixed(3)})`);
          sg.addColorStop(1, `rgba(${streakRgb}, ${(Math.min(0.90, effAlpha * 1.18 * aBoost)).toFixed(3)})`);
          ctx.strokeStyle = sg;
          ctx.lineWidth = effLw;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }

        // Sill rain splashes: 0 for 毛毛雨, 3 tiny ripples for 微雨, 7 for 小雨, all 14 vigorous splashes for 中雨/大雨/暴雨!
        const activeSplashes = isDrizzleLight ? 0 : isDrizzleMod ? 3 : isLightRain ? 7 : isHeavyRain ? 14 : 10;
        if (!REDUCED_MOTION && activeSplashes > 0) {
          const splashAmp = isDrizzleMod ? 0.55 : isLightRain ? 0.78 : isHeavyRain ? 1.32 : 1.0;
          for (let spIdx = 0; spIdx < Math.min(activeSplashes, rainSplashes.length); spIdx++) {
            const sp = rainSplashes[spIdx];
            const cyc = (t * sp.rate * (0.8 + wIntensity * 0.35) + sp.phase) % (Math.PI * 2);
            const prog = cyc / (Math.PI * 2);
            if (prog < 0.36) {
              const p = prog / 0.36;
              const sx = sp.x * w;
              const sy = h * (0.985 - Math.sin(p * Math.PI) * 0.018 * splashAmp);
              const sa = (1 - p) * (phase === "night" ? 0.42 : 0.56) * Math.min(1.15, splashAmp);
              ctx.strokeStyle = `rgba(${streakRgb}, ${sa.toFixed(3)})`;
              ctx.lineWidth = 0.85 * Math.min(1.2, splashAmp);
              ctx.beginPath();
              ctx.arc(sx, h * 0.985, sp.r * splashAmp * (0.4 + p * 1.4), Math.PI * 1.1, Math.PI * 1.9);
              ctx.stroke();
              ctx.fillStyle = `rgba(${streakRgb}, ${(sa * 0.9).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(sx + (p - 0.5) * 4 * splashAmp, sy, 0.9 * Math.min(1.25, splashAmp), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        ctx.restore();
      }

      // Draw Wipeable Edge-Hugging Glass Condensation Film (never grays out center view!)
      if (fogAmount > 0.03 && fogCtx) {
        if (!REDUCED_MOTION && Math.random() < 0.10) {
          fillFogMist(0.016 * fogAmount);
        }
        ctx.save();
        ctx.globalAlpha = fogAmount * (phase === "night" ? 0.52 : 0.58);
        ctx.drawImage(fogCanvas, 0, 0, w, h);
        ctx.restore();
      }

      if (weather === "rain" && !windowCasementOpen) {
        // Intensity-scaled glass raindrops: 7 tiny static mist beads for 毛毛雨 -> 12 for 微雨 -> 18 小雨 -> 25 中雨 -> all 34 streaming hero drops for 大雨/暴雨!
        const activeHeroDrops = isDrizzleLight ? 0 : isDrizzleMod ? 2 : isLightRain ? 5 : isHeavyRain ? 14 : 9;
        const activeFineDrops = isDrizzleLight ? 7 : isDrizzleMod ? 10 : isLightRain ? 13 : isHeavyRain ? 20 : 16;
        const dropRadiusMul = isDrizzleLight ? 0.58 : isDrizzleMod ? 0.72 : isLightRain ? 0.86 : isHeavyRain ? 1.12 : 1.0;
        const dropSpeedMul = isDrizzleMod ? 0.48 : isLightRain ? 0.75 : isHeavyRain ? 1.38 : 1.0;
        let fineShown = 0;
        let heroShown = 0;
        for (const d of glassDrops) {
          if (d.hero) {
            if (heroShown >= activeHeroDrops) continue;
            heroShown++;
          } else {
            if (fineShown >= activeFineDrops) continue;
            fineShown++;
          }
          if (d.hero && !REDUCED_MOTION) {
            if (d.stuckTimer > 0) {
              d.stuckTimer -= dt * dropSpeedMul;
              d.vy *= 0.82;
              if (d.stuckTimer <= 0) {
                d.vy = (0.002 + Math.random() * 0.0024) * dropSpeedMul;
                if (Math.random() < (isHeavyRain ? 0.55 : 0.35)) {
                  bridge()?.studySoundscape?.playGlassDrop?.(0.35 + wIntensity * 0.55);
                }
              }
            } else {
              d.vy = Math.min(0.0068 * dropSpeedMul, d.vy + 0.0026 * dropSpeedMul * dt);
              d.y += d.vy * (dt * 60);
              d.x += Math.sin(d.y * 28 + d.wobble) * 0.00045;
              wipeFogAt(d.x, d.y, d.r * 1.6);
              d.trail.push({ x: d.x, y: d.y });
              if (d.trail.length > 18) d.trail.shift();

              if (Math.random() < (isHeavyRain ? 0.008 : 0.018)) {
                d.stuckTimer = (1.2 + Math.random() * 3.8) / dropSpeedMul;
              }
              if (d.y > 1.04) {
                d.y = 0.03 + Math.random() * 0.18;
                d.x = 0.06 + Math.random() * 0.88;
                d.vy = 0;
                d.stuckTimer = (0.8 + Math.random() * 3.2) / dropSpeedMul;
                d.trail = [];
              }
            }
          }

          const px = d.x * w;
          const py = d.y * h;
          const rx = d.r * 0.88 * dropRadiusMul;
          const ry = d.r * (d.hero && d.vy > 0.001 ? 1.44 : 1.14) * dropRadiusMul;

          // Clear wet refraction trail behind sliding drop
          if (d.trail.length > 2) {
            ctx.beginPath();
            ctx.moveTo(d.trail[0].x * w, d.trail[0].y * h);
            for (let k = 1; k < d.trail.length; k++) {
              ctx.lineTo(d.trail[k].x * w, d.trail[k].y * h);
            }
            ctx.strokeStyle = phase === "night" ? "rgba(216, 232, 250, 0.20)" : "rgba(255, 255, 255, 0.30)";
            ctx.lineWidth = Math.max(0.95, rx * 0.72);
            ctx.lineCap = "round";
            ctx.stroke();
          }

          // Contact shadow beneath drop
          ctx.fillStyle = phase === "night" ? "rgba(0, 0, 0, 0.54)" : "rgba(22, 34, 46, 0.34)";
          ctx.beginPath();
          ctx.ellipse(px + 0.7, py + 1.3, rx * 1.08, ry * 1.04, 0, 0, Math.PI * 2);
          ctx.fill();

          // Optical lens body (darker top refraction, bright inverted sky caustic at bottom rim)
          const lens = ctx.createLinearGradient(px, py - ry, px, py + ry);
          if (phase === "night") {
            lens.addColorStop(0, "rgba(12, 20, 34, 0.72)");
            lens.addColorStop(0.52, "rgba(116, 144, 178, 0.28)");
            lens.addColorStop(1, "rgba(224, 240, 255, 0.84)");
          } else {
            lens.addColorStop(0, "rgba(32, 46, 58, 0.48)");
            lens.addColorStop(0.52, "rgba(192, 210, 224, 0.22)");
            lens.addColorStop(1, "rgba(255, 254, 250, 0.90)");
          }
          ctx.fillStyle = lens;
          ctx.beginPath();
          ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();

          // Subtle glass meniscus rim stroke
          ctx.strokeStyle = phase === "night" ? "rgba(210, 230, 252, 0.34)" : "rgba(255, 255, 255, 0.48)";
          ctx.lineWidth = 0.55;
          ctx.stroke();

          // Crisp upper-left specular pinpoint
          ctx.fillStyle = phase === "night" ? "rgba(242, 250, 255, 0.86)" : "rgba(255, 255, 255, 0.96)";
          ctx.beginPath();
          ctx.arc(px - rx * 0.28, py - ry * 0.32, Math.max(0.65, rx * 0.28), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 8. 5-Tier Snow & Sleet: 零星小雪 -> 小雪 -> 中雪 -> 大雪 -> 暴雪 (Flake Density, Wind Swirl, Haze, Frost & Sill Drift!)
      if (weather === "snow" || isSleetWeather) {
        const frostStrength = isSnowFlurry ? 0 : isLightSnow ? 0.32 : isBlizzard ? 1.18 : isHeavySnow ? 0.96 : 0.65;
        // Blowing-snow cold haze veil for 大雪 / 暴雪
        if (isHeavySnow) {
          const hazeA = isBlizzard ? (phase === "night" ? 0.24 : 0.36) : (phase === "night" ? 0.14 : 0.22);
          const hazeRgb = phase === "night" ? "164, 188, 222" : "234, 242, 250";
          ctx.fillStyle = `rgba(${hazeRgb}, ${hazeA.toFixed(3)})`;
          ctx.fillRect(0, 0, w, h);
        }

        // Crystalline ice-frost bloom at lower corners & arch top rim (scales cleanly from 0 on 零星小雪 -> rich frost on 大雪/暴雪!)
        if (weather === "snow" && !windowCasementOpen && frostStrength > 0.05) {
          const frostRgb = phase === "night" ? "188, 210, 238" : "244, 250, 255";
          const frostL = ctx.createRadialGradient(0, h, 4, 0, h, w * (0.42 + frostStrength * 0.16));
          frostL.addColorStop(0, `rgba(${frostRgb}, ${Math.min(0.68, (phase === "night" ? 0.34 : 0.48) * frostStrength).toFixed(3)})`);
          frostL.addColorStop(0.55, `rgba(${frostRgb}, ${((phase === "night" ? 0.12 : 0.18) * frostStrength).toFixed(3)})`);
          frostL.addColorStop(1, `rgba(${frostRgb}, 0)`);
          ctx.fillStyle = frostL;
          ctx.fillRect(0, h * 0.48, w * 0.62, h * 0.52);

          const frostR = ctx.createRadialGradient(w, h, 4, w, h, w * (0.42 + frostStrength * 0.16));
          frostR.addColorStop(0, `rgba(${frostRgb}, ${Math.min(0.64, (phase === "night" ? 0.32 : 0.44) * frostStrength).toFixed(3)})`);
          frostR.addColorStop(0.55, `rgba(${frostRgb}, ${((phase === "night" ? 0.11 : 0.16) * frostStrength).toFixed(3)})`);
          frostR.addColorStop(1, `rgba(${frostRgb}, 0)`);
          ctx.fillStyle = frostR;
          ctx.fillRect(w * 0.38, h * 0.48, w * 0.62, h * 0.52);

          if (frostStrength >= 0.45) {
            const frostTop = ctx.createRadialGradient(w * 0.5, 0, w * 0.1, w * 0.5, 0, w * 0.56);
            frostTop.addColorStop(0, `rgba(${frostRgb}, ${((phase === "night" ? 0.16 : 0.24) * frostStrength).toFixed(3)})`);
            frostTop.addColorStop(1, `rgba(${frostRgb}, 0)`);
            ctx.fillStyle = frostTop;
            ctx.fillRect(0, 0, w, h * 0.34);
          }
        }

        // Falling 3-depth snowflakes scaled precisely across 零星小雪 (16) -> 小雪 (38) -> 中雪 (76) -> 大雪 (116) -> 暴雪 (144)
        const activeSnowCount = isSleetWeather
          ? 28
          : isSnowFlurry
            ? 16
            : isLightSnow
              ? 38
              : isBlizzard
                ? 144
                : isHeavySnow
                  ? 116
                  : 76;
        const flakeSizeMul = isSnowFlurry ? 0.68 : isLightSnow ? 0.84 : isBlizzard ? 1.18 : isHeavySnow ? 1.10 : 1.0;
        const snowSpeedMul = isSleetWeather ? 1.65 : isSnowFlurry ? 0.68 : isLightSnow ? 0.82 : isBlizzard ? 1.48 : isHeavySnow ? 1.24 : 1.0;
        const snowWind = (Math.sin(t * 0.42) * 0.00055 - effWindKmh * (isBlizzard ? 0.000052 : isHeavySnow ? 0.000032 : 0.000018));
        for (let sIdx = 0; sIdx < Math.min(activeSnowCount, snowFlakes.length); sIdx++) {
          const s = snowFlakes[sIdx];
          if (!REDUCED_MOTION) {
            s.y += s.vy * snowSpeedMul * (dt * 60);
            s.x += (snowWind + Math.sin(t * s.swayFreq + s.drift) * (s.depth === 2 ? 0.0011 : s.depth === 1 ? 0.00065 : 0.00035) * (isBlizzard ? 1.45 : 1)) * (dt * 60);
          }
          if (s.y > 1.05) {
            s.y = -0.04;
            s.x = Math.random();
          }
          if (s.x < -0.04) s.x = 1.04;
          if (s.x > 1.04) s.x = -0.04;
          const px = s.x * w;
          const py = s.y * h;
          const rad = (s.depth === 2 ? s.r * 1.7 : s.r * 1.45) * flakeSizeMul;
          const g = ctx.createRadialGradient(px, py, s.depth === 0 ? s.r * 0.3 * flakeSizeMul : 0.2, px, py, rad);
          const peakA = (s.depth === 2 ? 0.46 : s.depth === 1 ? 0.80 : 0.92) * (isSleetWeather ? 0.72 : isSnowFlurry ? 0.82 : 1);
          g.addColorStop(0, `rgba(255, 255, 255, ${peakA.toFixed(3)})`);
          g.addColorStop(0.52, `rgba(244, 250, 255, ${(peakA * 0.48).toFixed(3)})`);
          g.addColorStop(1, "rgba(244, 250, 255, 0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.fill();
        }

        // Accumulated fresh snow drift along bottom outer sill edge (0 on 零星小雪, thin dusting on 小雪, thick pillow on 大雪/暴雪!)
        if (weather === "snow" && !isSnowFlurry) {
          const bankLift = isLightSnow ? 0.016 : isBlizzard ? 0.056 : isHeavySnow ? 0.046 : 0.034;
          const bankTopY = 1 - bankLift;
          ctx.save();
          const sillGrad = ctx.createLinearGradient(0, h * (bankTopY - 0.015), 0, h);
          if (phase === "night") {
            sillGrad.addColorStop(0, `rgba(196, 216, 240, ${(isLightSnow ? 0.36 : 0.58).toFixed(2)})`);
            sillGrad.addColorStop(1, `rgba(154, 178, 206, ${(isLightSnow ? 0.54 : 0.82).toFixed(2)})`);
          } else {
            sillGrad.addColorStop(0, `rgba(252, 254, 255, ${(isLightSnow ? 0.62 : 0.88).toFixed(2)})`);
            sillGrad.addColorStop(1, `rgba(226, 236, 246, ${(isLightSnow ? 0.78 : 0.96).toFixed(2)})`);
          }
          ctx.fillStyle = sillGrad;
          ctx.beginPath();
          ctx.moveTo(0, h);
          ctx.lineTo(0, h * bankTopY);
          ctx.bezierCurveTo(w * 0.18, h * (bankTopY - 0.01), w * 0.34, h * (bankTopY + 0.011), w * 0.52, h * (bankTopY + 0.002));
          ctx.bezierCurveTo(w * 0.72, h * (bankTopY - 0.009), w * 0.88, h * (bankTopY + 0.008), w, h * (bankTopY - 0.003));
          ctx.lineTo(w, h);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // 9. Clear Sunlit Day: Delicate Volumetric Sunbeams + Floating Motes & Occasional Distant Bird Pair
      if (weather === "clear" && phase !== "night") {
        // Subtle slanted sunlight god-rays through upper arch pane
        ctx.save();
        const rayRgb = phase === "dusk" ? "255, 204, 146" : phase === "morning" ? "255, 246, 216" : "255, 248, 224";
        const rayBaseA = phase === "dusk" ? 0.11 : 0.085;
        const rayPulse = REDUCED_MOTION ? 1 : 0.88 + 0.12 * Math.sin(t * 0.45);
        const rays = [
          { x0: w * 0.18, x1: w * 0.54, width: w * 0.15, a: rayBaseA },
          { x0: w * 0.46, x1: w * 0.82, width: w * 0.18, a: rayBaseA * 1.15 },
          { x0: w * 0.72, x1: w * 1.04, width: w * 0.13, a: rayBaseA * 0.8 }
        ];
        for (const ry of rays) {
          const rg = ctx.createLinearGradient(ry.x0, 0, ry.x1, h * 0.72);
          rg.addColorStop(0, `rgba(${rayRgb}, ${(ry.a * rayPulse).toFixed(3)})`);
          rg.addColorStop(0.55, `rgba(${rayRgb}, ${(ry.a * 0.42 * rayPulse).toFixed(3)})`);
          rg.addColorStop(1, `rgba(${rayRgb}, 0)`);
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.moveTo(ry.x0 - ry.width * 0.35, 0);
          ctx.lineTo(ry.x0 + ry.width * 0.55, 0);
          ctx.lineTo(ry.x1 + ry.width * 0.95, h * 0.76);
          ctx.lineTo(ry.x1 - ry.width * 0.65, h * 0.76);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        if (!REDUCED_MOTION) {
          for (const m of sunMotes) {
            const mx = (m.x + Math.sin(t * 0.35 + m.phase) * 0.04) * w;
            const my = (m.y + Math.cos(t * 0.28 + m.phase) * 0.03) * h;
            const ma = 0.18 + 0.18 * Math.sin(t * 1.3 + m.phase);
            ctx.fillStyle = `rgba(255, 248, 224, ${ma.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(mx, my, m.r, 0, Math.PI * 2);
            ctx.fill();
          }

          if (!windowCasementOpen && !birdPair.active && now > birdPair.nextAt) {
            birdPair = { x: -0.14, y: 0.22 + Math.random() * 0.18, active: true, nextAt: now + 22000 + Math.random() * 14000, phase: 0 };
          }
          if (birdPair.active) {
            birdPair.x += 0.00095 * (dt * 60);
            birdPair.phase += 0.068 * (dt * 60);
            const drawBird = (ox, oy, sc, phShift) => {
              const bx = (birdPair.x + ox) * w;
              const by = (birdPair.y + oy) * h + Math.sin(birdPair.phase * 0.45 + phShift) * 3;
              const wing = Math.sin(birdPair.phase + phShift) * 3.6 * sc;
              ctx.strokeStyle = phase === "dusk" ? "rgba(56, 32, 22, 0.46)" : "rgba(58, 52, 46, 0.34)";
              ctx.lineWidth = 1.2 * sc;
              ctx.lineCap = "round";
              ctx.beginPath();
              ctx.moveTo(bx - 7.5 * sc, by + wing);
              ctx.quadraticCurveTo(bx - 3.2 * sc, by - 3.2 * sc, bx, by);
              ctx.quadraticCurveTo(bx + 3.2 * sc, by - 3.2 * sc, bx + 7.5 * sc, by + wing);
              ctx.stroke();
            };
            drawBird(0, 0, 1.0, 0);
            drawBird(-0.075, 0.032, 0.72, 1.1);
            if (birdPair.x > 1.22) birdPair.active = false;
          }
        }
      }
      scheduleNextBokehFrame();
    }

    let winResizeTimer = 0;
    window.addEventListener(
      "resize",
      () => {
        if (winResizeTimer) window.clearTimeout(winResizeTimer);
        winResizeTimer = window.setTimeout(() => {
          winResizeTimer = 0;
          resize();
          wakeBokehWindow(true);
        }, 120);
      },
      { passive: true }
    );
    document.addEventListener("visibilitychange", () => wakeBokehWindow(false));
    const moBokeh = new MutationObserver(() => wakeBokehWindow(true));
    moBokeh.observe(document.body, { attributes: true, attributeFilter: ["class", "data-window-fit", "data-time-phase"] });
    wakeBokehWindow(true);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
      moBokeh.disconnect();
      releaseBokehVram();
    };
  }

  function initNightDustMotes() {
    const canvas = $("study-dust-canvas");
    if (!canvas || REDUCED_MOTION) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let dustRaf = 0;
    let lastDustAt = 0;
    const motes = Array.from({ length: 24 }, () => ({
      x: 0.24 + Math.random() * 0.56,
      y: 0.14 + Math.random() * 0.72,
      r: 0.7 + Math.random() * 1.4,
      vx: (Math.random() - 0.5) * 0.00018,
      vy: -(0.00008 + Math.random() * 0.00022),
      phase: Math.random() * Math.PI * 2
    }));

    function shouldAnimateDust() {
      const bCls = document.body.classList;
      return (
        !document.hidden &&
        bCls.contains("dark-mode") &&
        !bCls.contains("is-auth-visible") &&
        !bCls.contains("is-book-launching") &&
        !bCls.contains("is-reader-open") &&
        !bCls.contains("is-privacy-veil-open") &&
        !bCls.contains("is-modal-open")
      );
    }

    function releaseDustVram() {
      if (canvas.width !== 0 || canvas.height !== 0) {
        canvas.width = 0;
        canvas.height = 0;
      }
      w = 0;
      h = 0;
    }

    function resize() {
      if (!document.body.classList.contains("dark-mode") || document.body.classList.contains("is-auth-visible")) {
        releaseDustVram();
        return;
      }
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cw = Math.round(nextW * dpr);
      const ch = Math.round(nextH * dpr);
      if (nextW === w && nextH === h && canvas.width === cw && canvas.height === ch) return;
      w = nextW;
      h = nextH;
      canvas.width = cw;
      canvas.height = ch;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(now) {
      if (!shouldAnimateDust()) {
        dustRaf = 0;
        return;
      }
      dustRaf = requestAnimationFrame(draw);
      if (now - lastDustAt < 33) return; // Smooth 30fps dust drift
      lastDustAt = now;
      ctx.clearRect(0, 0, w, h);
      for (const m of motes) {
        m.x += m.vx * 1.9 + Math.sin(now * 0.0004 + m.phase) * 0.00016;
        m.y += m.vy * 1.9;
        if (m.y < 0.08) {
          m.y = 0.88;
          m.x = 0.24 + Math.random() * 0.56;
        }
        const twinkle = 0.22 + 0.34 * (0.5 + 0.5 * Math.sin(now * 0.0014 + m.phase));
        ctx.fillStyle = `rgba(255, 224, 168, ${twinkle.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const syncDustLoop = () => {
      if (shouldAnimateDust()) {
        resize();
        if (!dustRaf && w && h) dustRaf = requestAnimationFrame(draw);
      } else {
        if (dustRaf) {
          cancelAnimationFrame(dustRaf);
          dustRaf = 0;
        }
        if (!document.body.classList.contains("dark-mode") || document.body.classList.contains("is-auth-visible")) {
          releaseDustVram();
        }
      }
    };
    dustSyncFn = syncDustLoop;

    let dustResizeTimer = 0;
    window.addEventListener(
      "resize",
      () => {
        if (dustResizeTimer) window.clearTimeout(dustResizeTimer);
        dustResizeTimer = window.setTimeout(() => {
          dustResizeTimer = 0;
          if (shouldAnimateDust()) resize();
        }, 150);
      },
      { passive: true }
    );
    document.addEventListener("visibilitychange", syncDustLoop);
    const moDust = new MutationObserver(syncDustLoop);
    moDust.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    syncDustLoop();
  }

  /* ============================================================================
     STAGE 2: INVISIBLE UI (ZEN TYPING), STATIONERY TRAY, INK DOCK & BRASS CLIP
     ============================================================================ */
  function initZenTypingMode() {
    let typingStartAt = 0;
    let lastKeyAt = 0;
    let activeEditorEl = null;
    let cachedEditorRect = null;

    const exitZenTyping = () => {
      document.body.classList.remove("is-zen-typing");
      typingStartAt = 0;
      cachedEditorRect = null;
    };

    document.addEventListener("input", (ev) => {
      const target = ev.target;
      if (!(target instanceof Element)) return;
      const isWritingField = target.matches(".grid-textarea, #diary-content-input, #diary-title-input, #entry-title-input");
      if (!isWritingField) return;

      const nextHost = target.closest(".grid-card, .diary-paper-sheet, .editor-meta-card") || target;
      if (nextHost !== activeEditorEl) {
        activeEditorEl = nextHost;
        cachedEditorRect = null;
      }
      const now = Date.now();
      if (!typingStartAt || now - lastKeyAt > 2400) {
        typingStartAt = now;
      }
      lastKeyAt = now;

      if (now - typingStartAt >= 2500 && !document.body.classList.contains("is-zen-typing")) {
        document.body.classList.add("is-zen-typing");
        cachedEditorRect = activeEditorEl.getBoundingClientRect();
      }
    });

    window.addEventListener("scroll", () => { cachedEditorRect = null; }, { passive: true });
    window.addEventListener("resize", () => { cachedEditorRect = null; }, { passive: true });

    document.addEventListener("mousemove", (ev) => {
      if (!document.body.classList.contains("is-zen-typing") || !activeEditorEl) return;
      const rect = cachedEditorRect || (cachedEditorRect = activeEditorEl.getBoundingClientRect());
      const pad = 24;
      const outside =
        ev.clientX < rect.left - pad ||
        ev.clientX > rect.right + pad ||
        ev.clientY < rect.top - pad ||
        ev.clientY > rect.bottom + pad;
      if (outside) exitZenTyping();
    }, { passive: true });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && document.body.classList.contains("is-zen-typing")) {
        exitZenTyping();
      }
    });

    document.addEventListener("focusout", () => {
      window.setTimeout(() => {
        const ae = document.activeElement;
        if (!ae || !ae.matches?.(".grid-textarea, #diary-content-input, #diary-title-input, #entry-title-input")) {
          exitZenTyping();
        }
      }, 150);
    });
  }

  function syncInkDockAutoVisibility(viewName) {
    const view = viewName || bridge()?.state?.activeView || "today";
    const inkDock = $("floating-ink-dock");
    if (!inkDock) return;

    const authScreen = $("auth-gate");
    const isAuthOpen = Boolean(authScreen && !authScreen.hidden);
    const isWritingView = !isAuthOpen && (view === "today" || view === "diary");
    if (!isWritingView || window.innerWidth <= 960) {
      inkDock.classList.add("is-dock-hidden");
      return;
    }

    // Hide floating ink dock whenever native save/footer bar is already visible on screen (prevents overlap & duplicate save buttons)
    const nativeAnchor =
      view === "diary"
        ? document.querySelector("#view-diary .diary-sheet-footer")
        : $("save-entry-top-btn");
    let nativeVisible = false;
    if (nativeAnchor && nativeAnchor.offsetParent !== null) {
      const r = nativeAnchor.getBoundingClientRect();
      nativeVisible = r.height > 0 && r.bottom > 44 && r.top < window.innerHeight - 18;
    }
    inkDock.classList.toggle("is-dock-hidden", nativeVisible);
  }

  function updateAdaptiveLayout() {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const authScreen = $("auth-gate");
    const isAuthOpen = Boolean(authScreen && !authScreen.hidden);
    document.body.classList.toggle("is-auth-visible", isAuthOpen);

    // Measure actual primary content box so the arched window NEVER overlaps content at any viewport aspect ratio
    const primaryEl = isAuthOpen
      ? authScreen.querySelector(".auth-card")
      : document.querySelector(".workspace-view:not([hidden])") || $("atelier-desk-bar");

    let fit = "hidden";
    let lampFit = "ambient";
    let teaFit = "compact";
    if (primaryEl) {
      const rect = primaryEl.getBoundingClientRect();
      if (rect.width > 0) {
        const rightGutter = vw - rect.right;
        const sidebarEl = document.querySelector(".study-sidebar, .sidebar-nav, aside.sidebar");
        const sidebarRight = sidebarEl ? Math.max(76, sidebarEl.getBoundingClientRect().right) : 80;
        const leftGutter = rect.left - sidebarRight;
        if (isAuthOpen) {
          if (vw >= 960 && vh >= 520 && rightGutter >= 230) fit = "full";
          else if (vw >= 768 && vh >= 480 && rightGutter >= 150) fit = "soft";
        } else {
          if (vw >= 1360 && vh >= 540 && rightGutter >= 240) fit = "full";
          else if (vw >= 1140 && vh >= 520 && rightGutter >= 175) fit = "soft";
        }

        // Standing Vintage Desk Lamp occupies lower-right desk corner strictly BELOW the window sill
        // Show full lamp fixture ONLY when both horizontal right gutter and vertical space below sill guarantee >= 48px air gap!
        const winBottom = (() => {
          if (fit === "hidden") return 0;
          const sillDock = $("window-sill-dock");
          if (!isAuthOpen && fit === "full" && sillDock) {
            const sr = sillDock.getBoundingClientRect();
            if (sr.height > 0) return sr.bottom;
          }
          const winEl = document.querySelector(".study-arch-window");
          if (winEl) {
            const wr = winEl.getBoundingClientRect();
            if (wr.height > 0) return wr.bottom;
          }
          return 0;
        })();
        const lampHeightEst = Math.min(244, Math.max(190, vw * 0.145));
        const vertClearance = vh - winBottom;
        if (rightGutter >= 235 && vertClearance >= lampHeightEst + 44) {
          lampFit = "full";
        }

        // Song-Dynasty Celadon Teacup occupies lower-left open desk gutter ONLY when >= 94px clear space exists!
        if (!isAuthOpen && vw >= 1400 && vh >= 640 && leftGutter >= 94) {
          teaFit = "full";
        }

        // Center Floating Ink Dock precisely beneath the writing column rather than raw 50vw
        if (!isAuthOpen) {
          const cx = Math.round(rect.left + rect.width / 2);
          document.documentElement.style.setProperty("--ink-dock-cx", `${cx}px`);
        }
      }
    }

    document.body.dataset.windowFit = fit;
    document.body.dataset.lampFit = lampFit;
    document.body.dataset.teaFit = teaFit;
    syncWindowTriggerGeometry();
    syncLampWindowMask();
    positionWindowPopover();
    syncInkDockAutoVisibility();
  }

  function initAdaptiveLayoutEngine() {
    let rafPending = false;
    const schedule = () => {
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(() => {
        rafPending = false;
        updateAdaptiveLayout();
      });
    };

    let scrollRaf = 0;
    const scheduleScrollDock = () => {
      if (scrollRaf) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = 0;
        syncInkDockAutoVisibility();
      });
    };

    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("scroll", scheduleScrollDock, { passive: true });

    const winEl = document.querySelector(".study-arch-window");
    if (winEl) {
      winEl.addEventListener("transitionend", (ev) => {
        if (ev.target === winEl && (ev.propertyName === "transform" || ev.propertyName === "opacity")) {
          syncLampWindowMask();
        }
      });
    }

    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(schedule);
      const main = $("workspace-main");
      if (main) ro.observe(main);
    }

    const authScreen = $("auth-gate");
    if (authScreen) {
      const mo = new MutationObserver(schedule);
      mo.observe(authScreen, { attributes: true, attributeFilter: ["hidden"] });
    }

    updateAdaptiveLayout();
    window.setTimeout(updateAdaptiveLayout, 180);
    window.setTimeout(syncLampWindowMask, 480);
  }

  function syncAtelierVisibility(viewName) {
    const view = viewName || bridge()?.state?.activeView || "today";
    const isWritingView = view === "today" || view === "diary";
    const deskBar = $("atelier-desk-bar");
    const inkDock = $("floating-ink-dock");
    const pocketStrip = $("pocket-leather-strip");

    if (deskBar) deskBar.classList.toggle("is-hidden-view", !isWritingView);
    if (inkDock) {
      inkDock.querySelectorAll("[data-ink-action]").forEach((btn) => {
        const act = btn.dataset.inkAction;
        if (act === "photo" || act === "lock") btn.hidden = view !== "diary";
        if (act === "meta") btn.hidden = view !== "today";
      });
    }
    if (pocketStrip) pocketStrip.hidden = !isWritingView;

    document.querySelectorAll("[data-tray-sheet]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.traySheet === view);
    });

    window.requestAnimationFrame(() => updateAdaptiveLayout());
  }

  function initStationeryTray() {
    document.querySelectorAll("[data-tray-sheet]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sheet = btn.dataset.traySheet;
        if (sheet === "burn") {
          diaryApi()?.openBurnModal?.();
          return;
        }
        if (sheet === "today" || sheet === "diary") {
          bridge()?.switchView?.(sheet);
        }
      });
    });
  }

  function initFloatingInkDock() {
    const dock = $("floating-ink-dock");
    if (!dock) return;

    dock.querySelectorAll("[data-ink-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.inkAction;
        const view = bridge()?.state?.activeView || "today";

        if (act === "save") {
          if (view === "diary") $("diary-save-btn")?.click();
          else $("save-entry-top-btn")?.click();
          return;
        }
        if (act === "slash") {
          if (view === "diary") {
            diaryApi()?.insertTimestampFragment?.(false);
          } else {
            const firstTa = document.querySelector("#view-today .grid-textarea");
            if (firstTa) {
              firstTa.focus();
              const pos = firstTa.selectionStart ?? firstTa.value.length;
              firstTa.value = `${firstTa.value.slice(0, pos)}/${firstTa.value.slice(pos)}`;
              firstTa.setSelectionRange(pos + 1, pos + 1);
              firstTa.dispatchEvent(new Event("input", { bubbles: true }));
            }
          }
          return;
        }
        if (act === "mood") {
          if (view === "diary") {
            $("diary-mood-swatches")?.scrollIntoView({ behavior: "smooth", block: "center" });
          } else {
            $("meta-drawer-toggle")?.click();
            $("meta-details-drawer")?.scrollIntoView({ behavior: "smooth", block: "center" });
          }
          return;
        }
        if (act === "meta") {
          const readTab = document.querySelector('[data-template="reading"]');
          if (readTab) readTab.click();
          window.setTimeout(() => {
            $("metadata-lookup-input")?.scrollIntoView({ behavior: "smooth", block: "center" });
            $("metadata-lookup-input")?.focus();
          }, 80);
          return;
        }
        if (act === "photo") {
          $("diary-photo-input")?.click();
          return;
        }
        if (act === "lock") {
          $("diary-lock-btn")?.click();
        }
      });
    });
  }

  /* Brass Inbox Clip (待归档黄铜夹 — aggregates Quick Captures & Mobile Snippets) */
  function loadBrassSnippets() {
    let local = [];
    try {
      const raw = localStorage.getItem(BRASS_INBOX_KEY);
      if (raw) local = JSON.parse(raw);
    } catch {}
    if (!Array.isArray(local)) local = [];

    // Also pull recent quick-capture snippets (`[HH:MM] ...`) from recent entries cleanly
    const entries = bridge()?.state?.entries || [];
    const auto = [];
    for (const e of entries.slice(0, 8)) {
      for (const g of e.grids || []) {
        const lines = String(g.content || "").split("\n");
        for (const line of lines) {
          const m = line.match(/^\[(\d{2}:\d{2})\]\s+(.{4,})/);
          if (m) {
            auto.push({
              id: `qc_${e.id}_${m[1]}`,
              text: m[2].trim(),
              source: `${e.entryDate} ${m[1]} · 闪念`,
              isLocal: false
            });
          }
        }
      }
    }
    return [...local, ...auto.slice(0, 6)];
  }

  function saveLocalBrassSnippets(arr) {
    try {
      localStorage.setItem(BRASS_INBOX_KEY, JSON.stringify(arr.slice(0, 30)));
    } catch {}
  }

  function insertTextIntoActivePaper(text) {
    const clean = String(text || "").trim();
    if (!clean) return false;
    const view = bridge()?.state?.activeView || "today";
    if (view === "diary") {
      const dApi = diaryApi();
      const dSt = dApi?.dState;
      const currentDiary = dSt?.activeDiaryId
        ? (dApi?.getDiaries?.() || []).find((d) => d.id === dSt.activeDiaryId)
        : null;
      const isSealedLocked = Boolean(
        currentDiary?.isLocked && !dSt?.unlockedCache?.has?.(currentDiary.id)
      );
      const curtain = $("diary-lock-curtain");
      if (isSealedLocked || (curtain && !curtain.hidden)) {
        bridge()?.showToast?.("当前日记处于火漆加密封缄状态，请先启封后再并入碎片", 2200);
        return false;
      }

      if (dSt?.isThreeLine) {
        const tlInputs = ["diary-tl-1", "diary-tl-2", "diary-tl-3"].map((id) => $(id)).filter(Boolean);
        if (!tlInputs.length) return false;
        const activeEl = document.activeElement;
        const targetInput =
          (activeEl && tlInputs.includes(activeEl) ? activeEl : null) ||
          tlInputs.find((inp) => !inp.value.trim()) ||
          tlInputs[tlInputs.length - 1];
        const prev = targetInput.value.trim();
        targetInput.value = prev ? `${prev} ${clean}` : clean;
        targetInput.dispatchEvent(new Event("input", { bubbles: true }));
        targetInput.focus();
        bridge()?.showToast?.("碎片已从黄铜夹并入三行速写 ✦", 1600);
        return true;
      }

      const ta = $("diary-content-input");
      if (!ta) return false;
      const prev = ta.value.trim();
      ta.value = prev ? `${prev}\n\n${clean}` : clean;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      bridge()?.showToast?.("碎片已从黄铜夹并入案头日记 ✦", 1600);
      return true;
    }

    if (typeof bridge()?.appendToTodayGlimmer === "function") {
      bridge().appendToTodayGlimmer(clean);
      return true;
    }
    return false;
  }

  function renderBrassInboxClip() {
    const items = loadBrassSnippets();
    const countEl = $("brass-clip-count");
    const listEl = $("brass-clip-list");
    if (countEl) countEl.textContent = String(items.length);
    if (!listEl) return;

    if (!items.length) {
      listEl.innerHTML = `<p style="margin:0.6rem 0;font-size:0.78rem;color:var(--muted);text-align:center;">铜夹暂空 · 手机速记或「+ 夹入便签」会暂存于此</p>`;
      return;
    }

    listEl.innerHTML = items
      .map(
        (it) => `
        <div class="brass-clip-item" draggable="true" data-clip-id="${escapeHtml(it.id)}">
          <p>${escapeHtml(it.text)}</p>
          <div class="brass-clip-item-foot">
            <span>${escapeHtml(it.source || "案头便签")}</span>
            <div class="brass-clip-actions">
              <button type="button" class="text-btn" data-clip-insert="${escapeHtml(it.id)}">并入正文</button>
              ${it.isLocal ? `<button type="button" class="text-btn" data-clip-del="${escapeHtml(it.id)}">移除</button>` : ""}
            </div>
          </div>
        </div>`
      )
      .join("");

    listEl.querySelectorAll(".brass-clip-item").forEach((node) => {
      const item = items.find((x) => x.id === node.dataset.clipId);
      if (!item) return;
      node.addEventListener("dragstart", (ev) => {
        ev.dataTransfer?.setData("text/plain", item.text);
      });
    });

    listEl.querySelectorAll("[data-clip-insert]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = items.find((x) => x.id === btn.dataset.clipInsert);
        if (!item) return;
        const inserted = insertTextIntoActivePaper(item.text);
        if (!inserted) return;
        if (item.isLocal) {
          const rest = items.filter((x) => x.isLocal && x.id !== item.id);
          saveLocalBrassSnippets(rest);
          renderBrassInboxClip();
        }
        const clipPop = $("brass-clip-popover");
        if (window.StudyMotion?.hideWithExit) window.StudyMotion.hideWithExit(clipPop);
        else if (clipPop) clipPop.hidden = true;
      });
    });

    listEl.querySelectorAll("[data-clip-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rest = items.filter((x) => x.isLocal && x.id !== btn.dataset.clipDel);
        saveLocalBrassSnippets(rest);
        renderBrassInboxClip();
      });
    });
  }

  function initBrassInboxClip() {
    const btn = $("brass-clip-btn");
    const pop = $("brass-clip-popover");
    if (!btn || !pop) return;

    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const currentlyOpen = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(pop) : !pop.hidden;
      const nextOpen = !currentlyOpen;
      if (nextOpen) {
        if (window.StudyMotion?.showWithEnter) window.StudyMotion.showWithEnter(pop);
        else pop.hidden = false;
      } else {
        if (window.StudyMotion?.hideWithExit) window.StudyMotion.hideWithExit(pop);
        else pop.hidden = true;
      }
      btn.setAttribute("aria-expanded", String(nextOpen));
      if (nextOpen) renderBrassInboxClip();
    });

    $("brass-clip-add-btn")?.addEventListener("click", () => {
      const txt = window.prompt("夹入一条待归档的灵感或碎片便签：");
      if (!txt || !txt.trim()) return;
      const now = bridge()?.getStudyClockNow?.();
      let local = [];
      try { local = JSON.parse(localStorage.getItem(BRASS_INBOX_KEY) || "[]"); } catch {}
      if (!Array.isArray(local)) local = [];
      local.unshift({
        id: `loc_${Date.now().toString(36)}`,
        text: txt.trim().slice(0, 400),
        source: `${now ? `${now.dateStr} ${now.hhmm}` : "刚刚"} · 铜夹便签`,
        isLocal: true
      });
      saveLocalBrassSnippets(local);
      renderBrassInboxClip();
      bridge()?.showToast?.("已夹入案头黄铜夹 ✦", 1400);
    });

    document.addEventListener("click", (ev) => {
      if (!pop.hidden && !ev.target.closest?.("#brass-clip-wrap")) {
        pop.hidden = true;
        btn.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && !pop.hidden) {
        pop.hidden = true;
        btn.setAttribute("aria-expanded", "false");
      }
    });

    // Enable drag-drop directly onto Diary & Grid textareas
    document.addEventListener("dragover", (ev) => {
      const ta = ev.target.closest?.(".grid-textarea, #diary-content-input");
      if (ta) {
        ev.preventDefault();
        ta.classList.add("is-drop-ready");
      }
    });
    document.addEventListener("dragleave", (ev) => {
      const ta = ev.target.closest?.(".grid-textarea, #diary-content-input");
      if (ta) ta.classList.remove("is-drop-ready");
    });
    document.addEventListener("drop", (ev) => {
      const ta = ev.target.closest?.(".grid-textarea, #diary-content-input");
      if (!ta) return;
      ta.classList.remove("is-drop-ready");
      const text = ev.dataTransfer?.getData("text/plain");
      if (text) {
        ev.preventDefault();
        const pos = ta.selectionStart ?? ta.value.length;
        const prefix = ta.value.length && !ta.value.endsWith("\n") ? "\n" : "";
        ta.value = `${ta.value.slice(0, pos)}${prefix}${text}${ta.value.slice(pos)}`;
        ta.dispatchEvent(new Event("input", { bubbles: true }));
        bridge()?.showToast?.("铜夹碎片已落入纸面 ✦", 1400);
      }
    });
  }

  function initPocketLeatherStrip() {
    $("pocket-threeline-btn")?.addEventListener("click", () => {
      bridge()?.switchView?.("diary");
      window.setTimeout(() => {
        diaryApi()?.switchSubTab?.("write");
        if (!diaryApi()?.dState?.isThreeLine) $("diary-threeline-toggle")?.click();
        $("diary-tl-1")?.focus();
      }, 90);
    });
    $("pocket-voice-btn")?.addEventListener("click", () => {
      bridge()?.openQuickModal?.();
      window.setTimeout(() => $("voice-capture-btn")?.click(), 180);
    });
    $("pocket-flashcard-btn")?.addEventListener("click", () => {
      bridge()?.openFlashcardModal?.();
    });
  }

  /* ============================================================================
     STAGE 3: DOOR TRANSITION, VIEW TRANSITIONS, SVG INCENSE, STAMPS, WAX & BURN
     ============================================================================ */
  async function playDoorTransition(onReveal) {
    const veil = $("study-door-veil");
    if (!veil || REDUCED_MOTION) {
      if (typeof onReveal === "function") await onReveal();
      return;
    }
    veil.hidden = false;
    veil.classList.remove("is-opening");
    bridge()?.studySoundscape?.playDoorSoftSound?.();
    const workPromise = typeof onReveal === "function" ? onReveal() : Promise.resolve();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    veil.classList.add("is-opening");
    await Promise.all([workPromise, new Promise((r) => setTimeout(r, 860))]);
    veil.hidden = true;
    veil.classList.remove("is-opening");
  }

  function withViewTransition(fn) {
    if (REDUCED_MOTION || typeof document.startViewTransition !== "function") {
      fn();
      return;
    }
    try {
      document.startViewTransition(() => fn());
    } catch {
      fn();
    }
  }

  /* Song-Dynasty Celadon Incense Burner & HiDPI Fluid Volumetric Smoke Engine */
  const INCENSE_GEOM = {
    vw: 264,
    vh: 164,
    x0: 51.4,
    y0: 129.1,
    xMax: 214.0,
    yMax: 103.5
  };

  const incenseState = {
    pct: 100,
    burning: false,
    emberHeat: 0,
    igniteFlash: 0,
    ashLength: 0,
    lastAshCalveAt: 0,
    mouseX: -999,
    mouseY: -999,
    prevMouseX: -999,
    prevMouseY: -999,
    windVx: 0,
    windVy: 0,
    hoverActive: false,
    smokeChain: [],
    wisps: [],
    fallingAsh: [],
    ashBed: []
  };

  function getIncenseTip(pct) {
    const frac = Math.max(0.03, Math.min(1, pct / 100));
    return {
      frac,
      x: INCENSE_GEOM.x0 + (INCENSE_GEOM.xMax - INCENSE_GEOM.x0) * frac,
      y: INCENSE_GEOM.y0 + (INCENSE_GEOM.yMax - INCENSE_GEOM.y0) * frac
    };
  }

  function rebuildStaticAshBed(frac) {
    const burned = Math.max(0, 1 - frac);
    const count = Math.floor(burned * 18);
    const bed = [];
    for (let i = 0; i < count; i++) {
      const t = i / 18;
      const ax = INCENSE_GEOM.xMax - t * (INCENSE_GEOM.xMax - INCENSE_GEOM.x0 - 24) - ((i * 7) % 5);
      const ay = 131.8 + Math.sin(i * 2.1) * 1.6;
      bed.push({
        x: Math.max(72, Math.min(226, ax)),
        y: ay,
        len: 3.4 + (i % 4) * 1.4,
        rot: ((i * 19) % 28 - 14) * (Math.PI / 180),
        alpha: 0.42 + (i % 3) * 0.13
      });
    }
    incenseState.ashBed = bed;
  }

  function updateIncenseStickGeometry(remaining, total, burning) {
    const wasBurning = incenseState.burning;
    incenseState.pct = Math.max(0, Math.min(100, (remaining / Math.max(1, total)) * 100));
    incenseState.burning = Boolean(burning);

    if (!wasBurning && incenseState.burning) {
      incenseState.igniteFlash = 1.0;
      incenseState.lastAshCalveAt = performance.now();
    }
    if (incenseState.pct > 99.6 && !incenseState.burning) {
      incenseState.ashLength = 0;
    }

    const stage = $("incense-atelier-stage");
    const mark = $("incense-stage-mark");
    if (stage) stage.classList.toggle("is-burning", incenseState.burning);
    if (mark) {
      mark.textContent = incenseState.burning
        ? "AGARWOOD · 香篆缓燃"
        : incenseState.pct < 99.5
          ? "AGARWOOD · 暂歇余韵"
          : "AGARWOOD · 静候点香";
    }

    const tip = getIncenseTip(incenseState.pct);
    const trayGlow = $("incense-tray-glow");
    if (trayGlow) {
      trayGlow.setAttribute("cx", tip.x.toFixed(1));
    }

    rebuildStaticAshBed(tip.frac);
    if (wasBurning !== incenseState.burning) {
      applyNightLampLuminance();
    }
    if (typeof incenseState.wakeLoop === "function") {
      incenseState.wakeLoop();
    }
  }

  function initIncenseAtelier() {
    const stage = $("incense-atelier-stage");
    const canvas = $("incense-smoke-canvas");
    if (!stage || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let cw = INCENSE_GEOM.vw;
    let ch = INCENSE_GEOM.vh;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let lastFrame = performance.now();

    function syncCanvasSize() {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.round(rect.width * dpr);
      const nextH = Math.round(rect.height * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      cw = rect.width;
      ch = rect.height;
      return true;
    }

    let cachedStageRect = null;
    function mapCoord(clientX, clientY) {
      const rect = cachedStageRect || (cachedStageRect = stage.getBoundingClientRect());
      return {
        x: ((clientX - rect.left) / Math.max(1, rect.width)) * INCENSE_GEOM.vw,
        y: ((clientY - rect.top) / Math.max(1, rect.height)) * INCENSE_GEOM.vh
      };
    }

    stage.addEventListener("mouseenter", () => {
      cachedStageRect = stage.getBoundingClientRect();
    }, { passive: true });
    window.addEventListener("scroll", () => { cachedStageRect = null; }, { passive: true });
    window.addEventListener("resize", () => { cachedStageRect = null; }, { passive: true });

    stage.addEventListener("mousemove", (ev) => {
      const pt = mapCoord(ev.clientX, ev.clientY);
      if (incenseState.hoverActive) {
        incenseState.windVx = Math.max(-6, Math.min(6, (pt.x - incenseState.mouseX) * 0.42));
        incenseState.windVy = Math.max(-4, Math.min(4, (pt.y - incenseState.mouseY) * 0.35));
      }
      incenseState.prevMouseX = incenseState.mouseX;
      incenseState.prevMouseY = incenseState.mouseY;
      incenseState.mouseX = pt.x;
      incenseState.mouseY = pt.y;
      incenseState.hoverActive = true;
    }, { passive: true });

    stage.addEventListener("mouseleave", () => {
      incenseState.hoverActive = false;
      incenseState.windVx *= 0.4;
      incenseState.windVy *= 0.4;
    });

    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(() => syncCanvasSize());
      ro.observe(stage);
    }

    function spawnSmokeNode(tipX, tipY, heat) {
      incenseState.smokeChain.unshift({
        x: tipX + (Math.random() - 0.5) * 0.45,
        y: tipY - 0.9,
        vx: (Math.random() - 0.5) * 0.08,
        vy: -(0.54 + Math.random() * 0.14),
        age: 0,
        maxAge: 2.85 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        heat
      });
      if (incenseState.smokeChain.length > 96) {
        incenseState.smokeChain.length = 96;
      }

      // Occasional gossamer curl wisp puff that rides the vortex crest
      if (Math.random() < 0.24) {
        incenseState.wisps.push({
          x: tipX,
          y: tipY - 12,
          vx: 0.04 + (Math.random() - 0.5) * 0.16,
          vy: -(0.42 + Math.random() * 0.18),
          r: 2.5 + Math.random() * 2.5,
          age: 0,
          maxAge: 2.5 + Math.random() * 1.1,
          phase: Math.random() * Math.PI * 2,
          heat
        });
        if (incenseState.wisps.length > 36) incenseState.wisps.shift();
      }
    }

    function drawAgarwoodStick(tip, isDark, heat, now) {
      const { x0, y0, xMax, yMax } = INCENSE_GEOM;
      const dx = xMax - x0;
      const dy = yMax - y0;
      const len = Math.hypot(dx, dy);
      const ux = dx / len;
      const uy = dy / len;
      // Normal pointing visually downward
      const nx = -uy;
      const ny = ux;

      // 1. Soft cast shadow of stick onto celadon trough
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x0 + 3, 133.6);
      ctx.lineTo(tip.x + 2, 132.2);
      ctx.strokeStyle = isDark ? "rgba(0, 0, 0, 0.38)" : "rgba(18, 12, 8, 0.24)";
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();

      // 2. Accumulated pale mineral ash curls resting inside celadon trough
      for (const a of incenseState.ashBed) {
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.rot);
        ctx.beginPath();
        ctx.moveTo(-a.len * 0.5, 0);
        ctx.quadraticCurveTo(0, -0.9, a.len * 0.5, 0.3);
        ctx.strokeStyle = isDark
          ? `rgba(190, 184, 176, ${a.alpha * 0.62})`
          : `rgba(218, 214, 206, ${a.alpha * 0.72})`;
        ctx.lineWidth = 1.65;
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.restore();
      }

      // 3. Falling ash flakes drifting softly into the trough
      for (const f of incenseState.fallingAsh) {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.strokeStyle = isDark ? "rgba(210, 204, 196, 0.78)" : "rgba(224, 218, 210, 0.85)";
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-f.len * 0.5, 0);
        ctx.lineTo(f.len * 0.5, 0);
        ctx.stroke();
        ctx.restore();
      }

      // 4. Tapered 3D Unburned Agarwood Body
      const bodyEndX = tip.x - ux * (heat > 0.05 ? 2.4 : 0);
      const bodyEndY = tip.y - uy * (heat > 0.05 ? 2.4 : 0);

      // Underside dark edge for cylindrical volume
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x0 + nx * 0.55, y0 + ny * 0.55);
      ctx.lineTo(bodyEndX + nx * 0.45, bodyEndY + ny * 0.45);
      ctx.strokeStyle = "#1E120B";
      ctx.lineWidth = 2.65;
      ctx.lineCap = "round";
      ctx.stroke();

      // Main warm agarwood core gradient
      const stickGrad = ctx.createLinearGradient(x0, y0, tip.x, tip.y);
      if (isDark) {
        stickGrad.addColorStop(0, "#5B3B25");
        stickGrad.addColorStop(0.76, "#71492F");
        stickGrad.addColorStop(1, "#442B1B");
      } else {
        stickGrad.addColorStop(0, "#8B5E3F");
        stickGrad.addColorStop(0.78, "#9E6E4B");
        stickGrad.addColorStop(1, "#66432B");
      }
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(bodyEndX, bodyEndY);
      ctx.strokeStyle = stickGrad;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.stroke();

      // Delicate upper cylindrical sunlit rim highlight
      ctx.beginPath();
      ctx.moveTo(x0 - nx * 0.55, y0 - ny * 0.55);
      ctx.lineTo(bodyEndX - nx * 0.45, bodyEndY - ny * 0.45);
      ctx.strokeStyle = isDark ? "rgba(232, 194, 146, 0.24)" : "rgba(248, 218, 178, 0.46)";
      ctx.lineWidth = 0.68;
      ctx.lineCap = "round";
      ctx.stroke();

      // 5. Charred Carbon Pyrolysis Band right behind the ember
      if (heat > 0.04 || incenseState.pct < 99.6) {
        ctx.beginPath();
        ctx.moveTo(tip.x - ux * 3.1, tip.y - uy * 3.1);
        ctx.lineTo(tip.x + ux * 0.4, tip.y + uy * 0.4);
        ctx.strokeStyle = "#1E1612";
        ctx.lineWidth = 2.25;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      // 6. Delicate Drooping Pale Silver-Gray Ash Tip ahead of the coal
      if (incenseState.ashLength > 0.8) {
        const al = incenseState.ashLength;
        const midX = tip.x + ux * (al * 0.55);
        const midY = tip.y + uy * (al * 0.55) + al * 0.08;
        const endX = tip.x + ux * al;
        const endY = tip.y + uy * al + al * 0.24;

        ctx.beginPath();
        ctx.moveTo(tip.x + ux * 0.8, tip.y + uy * 0.8);
        ctx.quadraticCurveTo(midX, midY, endX, endY);
        ctx.strokeStyle = isDark ? "rgba(182, 176, 168, 0.84)" : "rgba(174, 168, 160, 0.92)";
        ctx.lineWidth = 1.9;
        ctx.lineCap = "round";
        ctx.stroke();

        // Pale mineral top edge on ash tip
        ctx.beginPath();
        ctx.moveTo(tip.x + ux * 0.8, tip.y + uy * 0.8 - 0.5);
        ctx.quadraticCurveTo(midX, midY - 0.5, endX, endY - 0.4);
        ctx.strokeStyle = isDark ? "rgba(226, 222, 214, 0.45)" : "rgba(232, 228, 220, 0.72)";
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }

      // 7. Pinpoint Living Coal Ember (Multi-Frequency Natural Oxygen Breathing + Ignition Flare)
      if (heat > 0.02) {
        const flicker =
          0.84 +
          0.1 * Math.sin(now * 0.0052) +
          0.06 * Math.sin(now * 0.0137 + 1.4);
        const intensity = Math.min(1.25, heat * flicker + incenseState.igniteFlash * 0.45);

        // Tight, realistic warm glow halo (never a giant neon ball)
        const haloR = (8.5 + incenseState.igniteFlash * 10) * Math.min(1.15, intensity);
        const glow = ctx.createRadialGradient(tip.x, tip.y, 0.5, tip.x, tip.y, haloR);
        glow.addColorStop(0, `rgba(255, 222, 164, ${(0.52 * heat).toFixed(3)})`);
        glow.addColorStop(0.35, `rgba(236, 98, 38, ${(0.28 * heat).toFixed(3)})`);
        glow.addColorStop(1, "rgba(220, 68, 24, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, haloR, 0, Math.PI * 2);
        ctx.fill();

        // Warm match-ignition micro flare when first lit
        if (incenseState.igniteFlash > 0.04) {
          const fl = incenseState.igniteFlash;
          const fg = ctx.createRadialGradient(tip.x, tip.y - 2, 0.5, tip.x, tip.y - 2, 11 * fl);
          fg.addColorStop(0, `rgba(255, 246, 212, ${(0.85 * fl).toFixed(3)})`);
          fg.addColorStop(0.55, `rgba(255, 162, 68, ${(0.45 * fl).toFixed(3)})`);
          fg.addColorStop(1, "rgba(240, 102, 32, 0)");
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.ellipse(tip.x, tip.y - 3 * fl, 4.5 * fl, 8.5 * fl, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Pinpoint crimson-amber coal collar
        ctx.fillStyle = `rgba(218, 56, 24, ${(0.95 * heat).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(tip.x, tip.y, 2.0, 1.45, -0.16, 0, Math.PI * 2);
        ctx.fill();

        // Incandescent pinpoint core
        ctx.fillStyle = `rgba(255, 232, 182, ${(0.94 * Math.min(1, intensity)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(tip.x + 0.2, tip.y - 0.15, 0.95, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawFluidSmokePlume(tip, isDark, now) {
      const chain = incenseState.smokeChain;
      if (chain.length < 3 && !incenseState.wisps.length) return;

      const t = now * 0.001;

      // 1. Soft Gossamer Curl Puffs (luminous backlit pearl-silver mist in both sunlit walnut alcove & obsidian tea-room)
      for (const w of incenseState.wisps) {
        const life = w.age / w.maxAge;
        if (life >= 1) continue;
        const fadeTop = Math.max(0, Math.min(1, (w.y - 6) / 28));
        const env = Math.sin(life * Math.PI) * (1 - life * 0.42) * fadeTop;
        const rad = w.r + life * 16.5;
        const alpha = env * (isDark ? 0.115 : 0.13);
        if (alpha < 0.003) continue;

        const rg = ctx.createRadialGradient(w.x, w.y, 0.5, w.x, w.y, rad);
        if (isDark) {
          rg.addColorStop(0, `rgba(226, 230, 238, ${alpha.toFixed(4)})`);
          rg.addColorStop(0.52, `rgba(182, 194, 212, ${(alpha * 0.45).toFixed(4)})`);
          rg.addColorStop(1, "rgba(182, 194, 212, 0)");
        } else {
          rg.addColorStop(0, `rgba(250, 244, 234, ${alpha.toFixed(4)})`);
          rg.addColorStop(0.52, `rgba(226, 218, 206, ${(alpha * 0.45).toFixed(4)})`);
          rg.addColorStop(1, "rgba(226, 218, 206, 0)");
        }
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(w.x, w.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Three Smooth Quadratic-Spline Silk-Ribbon Smoke Filaments (Laminar Thread -> Poetic Song-Dynasty S-Scroll)
      if (chain.length >= 4) {
        const layers = [
          { offsetMul: 0, widthMul: 1.0, alphaMul: 1.0, phaseShift: 0 },
          { offsetMul: 1.05, widthMul: 2.55, alphaMul: 0.34, phaseShift: 0.75 },
          { offsetMul: -0.9, widthMul: 1.85, alphaMul: 0.28, phaseShift: -0.95 }
        ];

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        for (const layer of layers) {
          // Precompute offset points for silky midpoint quadratic curves
          const pts = [];
          for (let i = 0; i < chain.length; i++) {
            const p = chain[i];
            const life = p.age / p.maxAge;
            const turb = Math.max(0, (life - 0.18) / 0.82);
            const spread = layer.offsetMul * turb * turb * 12.5 * Math.sin(life * 5.6 - t * 1.35 + layer.phaseShift);
            pts.push({ x: p.x + spread, y: p.y, life, turb, heat: p.heat });
          }

          for (let i = 1; i < pts.length - 1; i++) {
            const prev = pts[i - 1];
            const cur = pts[i];
            const next = pts[i + 1];
            if (cur.life >= 0.99) continue;

            const mx0 = (prev.x + cur.x) * 0.5;
            const my0 = (prev.y + cur.y) * 0.5;
            const mx1 = (cur.x + next.x) * 0.5;
            const my1 = (cur.y + next.y) * 0.5;

            const fadeIn = Math.min(1, cur.life / 0.045);
            const fadeOut = Math.pow(Math.max(0, 1 - cur.life), 1.38);
            const fadeTop = Math.max(0, Math.min(1, (cur.y - 6) / 30));
            const baseAlpha = fadeIn * fadeOut * fadeTop * layer.alphaMul * (isDark ? 0.56 : 0.62);
            if (baseAlpha < 0.004) continue;

            const width = (0.88 + cur.turb * 6.4) * layer.widthMul;

            // Physical ember uplighting tint on lowest 16px above glowing coal + warm sunbeam catch in day alcove
            const nearEmber = Math.max(0, 1 - Math.hypot(cur.x - tip.x, cur.y - tip.y) / 17) * cur.heat;
            let strokeStyle;
            if (isDark) {
              const r = Math.round(224 + nearEmber * 31);
              const g = Math.round(226 - nearEmber * 46);
              const b = Math.round(234 - nearEmber * 116);
              strokeStyle = `rgba(${r}, ${g}, ${b}, ${baseAlpha.toFixed(4)})`;
            } else {
              const r = Math.round(244 + nearEmber * 11);
              const g = Math.round(238 - nearEmber * 44);
              const b = Math.round(228 - nearEmber * 102);
              strokeStyle = `rgba(${r}, ${g}, ${b}, ${baseAlpha.toFixed(4)})`;
            }

            ctx.beginPath();
            ctx.moveTo(mx0, my0);
            ctx.quadraticCurveTo(cur.x, cur.y, mx1, my1);
            ctx.strokeStyle = strokeStyle;
            ctx.lineWidth = width;
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    function drawReducedMotionPlume(tip, isDark) {
      if (!incenseState.burning) return;
      ctx.save();
      const grad = ctx.createLinearGradient(tip.x, tip.y, tip.x + 8, tip.y - 82);
      grad.addColorStop(0, "rgba(255, 206, 152, 0.52)");
      grad.addColorStop(0.32, isDark ? "rgba(222, 228, 236, 0.38)" : "rgba(246, 240, 230, 0.44)");
      grad.addColorStop(1, "rgba(230, 224, 214, 0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.65;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y - 1);
      ctx.bezierCurveTo(tip.x - 1, tip.y - 26, tip.x + 15, tip.y - 48, tip.x - 4, tip.y - 82);
      ctx.stroke();
      ctx.restore();
    }

    let incenseRafId = 0;
    let canvasSized = false;
    let lastTrayAlpha = -1;

    function shouldStepIncense() {
      const bCls = document.body.classList;
      if (
        document.hidden ||
        bCls.contains("is-auth-visible") ||
        bCls.contains("is-book-launching") ||
        bCls.contains("is-reader-open") ||
        bCls.contains("is-privacy-veil-open")
      ) {
        return false;
      }
      const pop = $("study-desk-popover");
      return Boolean(pop && !pop.hidden);
    }

    function stepSimulation(now) {
      if (!shouldStepIncense()) {
        incenseRafId = 0;
        lastFrame = now;
        return;
      }
      const stillAnimating =
        incenseState.burning ||
        incenseState.emberHeat > 0.008 ||
        incenseState.igniteFlash > 0.008 ||
        incenseState.smokeChain.length > 0 ||
        incenseState.wisps.length > 0 ||
        incenseState.fallingAsh.length > 0;
      if (stillAnimating && !REDUCED_MOTION) {
        incenseRafId = requestAnimationFrame(stepSimulation);
      } else {
        incenseRafId = 0;
      }

      if (!canvasSized && !syncCanvasSize()) return;
      canvasSized = true;
      const dt = Math.min(0.05, Math.max(0.008, (now - lastFrame) / 1000));
      lastFrame = now;

      const isDark = document.body.classList.contains("dark-mode");
      const tip = getIncenseTip(incenseState.pct);

      // Smooth ember heating & extinguishing cool-down
      const targetHeat = incenseState.burning ? 1 : 0;
      incenseState.emberHeat += (targetHeat - incenseState.emberHeat) * Math.min(1, dt * (incenseState.burning ? 6.5 : 2.6));
      if (incenseState.emberHeat < 0.004 && !incenseState.burning) incenseState.emberHeat = 0;
      if (incenseState.igniteFlash > 0) {
        incenseState.igniteFlash = Math.max(0, incenseState.igniteFlash - dt * 1.9);
      }

      // Live warm reflection pool on celadon trough below ember (only mutate DOM when visibly changed!)
      const trayGlow = $("incense-tray-glow");
      if (trayGlow) {
        const reflAlpha = incenseState.emberHeat * (isDark ? 0.74 : 0.46);
        if (Math.abs(reflAlpha - lastTrayAlpha) > 0.005) {
          lastTrayAlpha = reflAlpha;
          trayGlow.setAttribute("opacity", reflAlpha.toFixed(3));
        }
      }

      // Grow curved ash tip slowly & periodically calve delicate ash flakes into trough
      if (incenseState.burning && !REDUCED_MOTION) {
        incenseState.ashLength = Math.min(11.5, incenseState.ashLength + dt * 0.42);
        if (incenseState.ashLength >= 9.5 && now - incenseState.lastAshCalveAt > 16000) {
          incenseState.lastAshCalveAt = now;
          const calveLen = 5.4;
          incenseState.ashLength = Math.max(2.0, incenseState.ashLength - calveLen);
          incenseState.fallingAsh.push({
            x: tip.x + 7,
            y: tip.y + 1.2,
            vx: 0.14 + (Math.random() - 0.5) * 0.18,
            vy: 0.2,
            rot: -0.15,
            vrot: (Math.random() - 0.5) * 0.08,
            len: calveLen
          });
        }
      }

      // Step falling ash flakes
      for (let i = incenseState.fallingAsh.length - 1; i >= 0; i--) {
        const f = incenseState.fallingAsh[i];
        f.vy += 2.2 * dt;
        f.x += f.vx + Math.sin(now * 0.008 + i) * 0.16;
        f.y += f.vy;
        f.rot += f.vrot;
        if (f.y >= 132.2) {
          incenseState.ashBed.push({
            x: Math.max(72, Math.min(228, f.x)),
            y: 132.2 + (Math.random() - 0.5) * 2.2,
            len: f.len,
            rot: (Math.random() - 0.5) * 0.5,
            alpha: 0.62
          });
          if (incenseState.ashBed.length > 26) incenseState.ashBed.shift();
          incenseState.fallingAsh.splice(i, 1);
        }
      }

      // Step smoke fluid nodes (continues smoothly while burning OR while residual wisp clears after extinguish)
      if (!REDUCED_MOTION) {
        if (incenseState.burning && incenseState.emberHeat > 0.25) {
          spawnSmokeNode(tip.x, tip.y, incenseState.emberHeat);
        }

        const t = now * 0.001;
        incenseState.windVx *= 0.92;
        incenseState.windVy *= 0.92;

        const stepParticle = (p, isWisp) => {
          p.age += dt;
          const life = p.age / p.maxAge;
          const turb = Math.max(0, (life - 0.18) / 0.82);

          // Multi-harmonic curl drift (laminar 20px vertical start -> graceful Song-dynasty S-scroll)
          const curlX =
            (Math.sin(p.y * 0.068 - t * 1.45 + p.phase * 0.22) * 0.82 +
              Math.cos(p.y * 0.12 + t * 0.88) * 0.46) *
              turb -
            0.16 * turb;

          // Interactive cursor airflow impulse field
          if (incenseState.hoverActive) {
            const dx = p.x - incenseState.mouseX;
            const dy = p.y - incenseState.mouseY;
            const distSq = dx * dx + dy * dy;
            if (distSq < 1850) {
              const falloff = 1 - Math.sqrt(distSq) / 43;
              p.vx += (incenseState.windVx * 0.24 + (dx >= 0 ? 0.18 : -0.18)) * falloff * falloff;
              p.vy += incenseState.windVy * 0.12 * falloff * falloff;
            }
          }

          p.vx = p.vx * 0.94 + curlX * (isWisp ? 0.14 : 0.16);
          p.vy = p.vy * 0.97 + (isWisp ? -0.015 : -0.02);
          p.x += p.vx * (dt * 60);
          p.y += p.vy * (dt * 60);
        };

        for (let i = incenseState.smokeChain.length - 1; i >= 0; i--) {
          const p = incenseState.smokeChain[i];
          stepParticle(p, false);
          if (p.age >= p.maxAge || p.y < -12) {
            incenseState.smokeChain.splice(i, 1);
          }
        }
        for (let i = incenseState.wisps.length - 1; i >= 0; i--) {
          const w = incenseState.wisps[i];
          stepParticle(w, true);
          if (w.age >= w.maxAge || w.y < -16) {
            incenseState.wisps.splice(i, 1);
          }
        }
      }

      // Render crisp HiDPI scene mapped cleanly to the 264x146 SVG coordinate system
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const scaleX = (cw * dpr) / INCENSE_GEOM.vw;
      const scaleY = (ch * dpr) / INCENSE_GEOM.vh;
      ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

      drawAgarwoodStick(tip, isDark, incenseState.emberHeat, now);
      if (REDUCED_MOTION) {
        drawReducedMotionPlume(tip, isDark);
      } else {
        drawFluidSmokePlume(tip, isDark, now);
      }
      ctx.restore();
    }

    const wakeIncenseLoop = () => {
      if (!shouldStepIncense()) return;
      canvasSized = false;
      if (!incenseRafId) {
        lastFrame = performance.now();
        incenseRafId = requestAnimationFrame(stepSimulation);
      }
    };
    incenseState.wakeLoop = wakeIncenseLoop;

    const deskPop = $("study-desk-popover");
    if (deskPop) {
      const moDeskPop = new MutationObserver(() => {
        if (!deskPop.hidden) wakeIncenseLoop();
      });
      moDeskPop.observe(deskPop, { attributes: true, attributeFilter: ["hidden"] });
    }
    window.addEventListener("resize", () => { canvasSized = false; }, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) wakeIncenseLoop();
    });

    updateIncenseStickGeometry(25 * 60, 25 * 60, false);
  }

  /* Cinnabar Habit Stamp Tilt & Press Spring */
  function hashTilt(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Number((((Math.abs(h) % 80) / 10) - 4).toFixed(1)); // -4.0deg .. +4.0deg
  }

  let pendingStampId = "";
  let pendingStampAt = 0;

  function decorateHabitStamps() {
    const now = Date.now();
    document.querySelectorAll(".habit-seal-btn, .habit-pill").forEach((el, idx) => {
      const key = el.dataset.habitId || el.textContent || String(idx);
      el.style.setProperty("--seal-tilt", `${hashTilt(key)}deg`);
      if (pendingStampId && key === pendingStampId && now - pendingStampAt < 650) {
        el.classList.remove("is-stamping");
        void el.offsetWidth;
        el.classList.add("is-stamping");
        pendingStampId = "";
        window.setTimeout(() => el.classList.remove("is-stamping"), 380);
      }
    });
  }

  function initHabitStampPhysics() {
    decorateHabitStamps();
    const strip = $("habit-pills-container") || document.querySelector(".habit-strip");
    if (strip) {
      const obs = new MutationObserver(() => decorateHabitStamps());
      obs.observe(strip, { childList: true, subtree: true });
    }
    document.addEventListener("click", (ev) => {
      const stamp = ev.target.closest?.(".habit-seal-btn, .habit-pill");
      if (!stamp) return;
      pendingStampId = stamp.dataset.habitId || stamp.textContent || "";
      pendingStampAt = Date.now();
      stamp.classList.remove("is-stamping");
      void stamp.offsetWidth;
      stamp.classList.add("is-stamping");
      if (navigator.vibrate) {
        try { navigator.vibrate(12); } catch {}
      }
      window.setTimeout(() => stamp.classList.remove("is-stamping"), 380);
    }, true);
  }

  /* Wax Seal Press / Unseal Ritual */
  function playWaxSealAnimation(mode) {
    const stage = $("wax-seal-stage");
    const emblem = $("wax-ritual-emblem");
    const glyph = $("wax-ritual-glyph");
    const cap = $("wax-ritual-caption");
    if (!stage || !emblem || REDUCED_MOTION) return;

    const isSeal = mode !== "unseal";
    if (glyph) glyph.textContent = isSeal ? "密" : "启";
    if (cap) cap.textContent = isSeal ? "朱砂火漆 · 封缄落印" : "启封火漆 · 唯执钥者阅";
    emblem.classList.remove("is-sealing", "is-unsealing");
    stage.hidden = false;
    void emblem.offsetWidth;
    emblem.classList.add(isSeal ? "is-sealing" : "is-unsealing");
    if (navigator.vibrate) {
      try { navigator.vibrate(isSeal ? [15, 30, 22] : 16); } catch {}
    }
    window.setTimeout(() => {
      stage.hidden = true;
      emblem.classList.remove("is-sealing", "is-unsealing");
    }, 920);
  }

  /* Canvas 2D Multi-Octave Value/Perlin Noise Paper Burn */
  let burnSeq = 0;
  let activeBurnRaf = 0;
  let activeBurnOffCanvas = null;

  function cancelPerlinBurn() {
    burnSeq += 1;
    if (activeBurnRaf) {
      window.cancelAnimationFrame(activeBurnRaf);
      activeBurnRaf = 0;
    }
    if (activeBurnOffCanvas) {
      activeBurnOffCanvas.width = 0;
      activeBurnOffCanvas.height = 0;
      activeBurnOffCanvas = null;
    }
  }

  window.addEventListener("study:modal-closed", (ev) => {
    if (ev?.detail?.id === "diary-burn-modal") {
      cancelPerlinBurn();
    }
  });

  function runPerlinBurn({ textarea, canvas, afterglow, btn, countEl, afterglowTextEl, quotes }) {
    cancelPerlinBurn();
    const myBurnSeq = ++burnSeq;
    btn.disabled = true;
    const rect = textarea.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect.width));
    const h = Math.max(210, Math.round(rect.height));
    canvas.width = w;
    canvas.height = h;
    canvas.hidden = false;

    const ctx = canvas.getContext("2d");
    const gridW = 28;
    const gridH = 22;
    const randGrid = new Float32Array((gridW + 2) * (gridH + 2));
    for (let i = 0; i < randGrid.length; i++) randGrid[i] = Math.random();

    const sampleNoise = (nx, ny) => {
      const gx = nx * gridW;
      const gy = ny * gridH;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const tx = gx - x0;
      const ty = gy - y0;
      const sx = tx * tx * (3 - 2 * tx);
      const sy = ty * ty * (3 - 2 * ty);
      const idx = (x, y) => randGrid[y * (gridW + 2) + x];
      const a = idx(x0, y0) + (idx(x0 + 1, y0) - idx(x0, y0)) * sx;
      const b = idx(x0, y0 + 1) + (idx(x0 + 1, y0 + 1) - idx(x0, y0 + 1)) * sx;
      return a + (b - a) * sy;
    };

    const fbm = (nx, ny) =>
      sampleNoise(nx, ny) * 0.62 +
      sampleNoise((nx * 2) % 1, (ny * 2) % 1) * 0.28 +
      sampleNoise((nx * 4) % 1, (ny * 4) % 1) * 0.1;

    // Precompute smooth multi-octave noise map at finer resolution for organic velvety fire frontier
    const bw = Math.min(260, Math.max(140, Math.round(w / 1.8)));
    const bh = Math.min(180, Math.max(105, Math.round(h / 1.8)));
    const noiseField = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        noiseField[y * bw + x] = fbm(x / bw, y / bh);
      }
    }
    const off = document.createElement("canvas");
    off.width = bw;
    off.height = bh;
    activeBurnOffCanvas = off;
    const offCtx = off.getContext("2d");
    const imgData = offCtx.createImageData(bw, bh);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const embers = Array.from({ length: 85 }, () => ({
      x: Math.random() * w,
      y: h * (0.65 + Math.random() * 0.35),
      vx: (Math.random() - 0.5) * 1.1,
      vy: -(1.2 + Math.random() * 2.6),
      r: 1.1 + Math.random() * 2.6,
      hue: 18 + Math.random() * 28
    }));

    const start = performance.now();
    const duration = REDUCED_MOTION ? 400 : 1750;

    function frame(now) {
      if (myBurnSeq !== burnSeq) {
        activeBurnRaf = 0;
        return;
      }
      const progress = Math.min(1, (now - start) / duration);
      textarea.style.opacity = String(Math.max(0, 1 - progress * 1.35));

      const data = imgData.data;
      const threshold = progress * 1.48;
      for (let y = 0; y < bh; y++) {
        const bottomBias = 1 - y / bh; // 0 at bottom, 1 at top
        for (let x = 0; x < bw; x++) {
          const i = y * bw + x;
          const v = bottomBias * 0.88 + noiseField[i] * 0.42;
          const diff = threshold - v;
          const p = i * 4;
          if (diff <= 0) {
            data[p + 3] = 0;
          } else if (diff < 0.025) {
            // Soft amber-white incandescent edge feather
            const t = diff / 0.025;
            data[p] = 255;
            data[p + 1] = Math.round(188 + t * 50);
            data[p + 2] = Math.round(72 + t * 55);
            data[p + 3] = Math.round(t * 235);
          } else if (diff < 0.07) {
            // Luminous orange-gold burning ember ribbon
            const t = (diff - 0.025) / 0.045;
            data[p] = Math.round(255 - t * 65);
            data[p + 1] = Math.round(150 - t * 92);
            data[p + 2] = Math.round(44 - t * 24);
            data[p + 3] = 242;
          } else if (diff < 0.145) {
            // Charred carbon transition
            const t = (diff - 0.07) / 0.075;
            data[p] = Math.round(52 - t * 28);
            data[p + 1] = Math.round(30 - t * 14);
            data[p + 2] = Math.round(22 - t * 10);
            data[p + 3] = Math.round(234 - t * 16);
          } else {
            // Consumed ash void dissolving upward
            const fade = Math.max(0, 1 - (diff - 0.145) * 1.9);
            data[p] = 18;
            data[p + 1] = 14;
            data[p + 2] = 12;
            data[p + 3] = Math.round(fade * 198);
          }
        }
      }
      offCtx.putImageData(imgData, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(off, 0, 0, w, h);

      // Rising sparks & ash
      for (const e of embers) {
        e.x += e.vx + Math.sin(now * 0.009 + e.y * 0.05) * 0.55;
        e.y += e.vy;
        if (e.y < 0 && progress < 0.72) {
          e.y = h * (1 - progress * 0.8);
          e.x = Math.random() * w;
        }
        const alpha = Math.max(0, (1 - progress) * 0.92);
        ctx.fillStyle = `hsla(${e.hue}, 96%, 64%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r * (1 - progress * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }

      if (progress < 1) {
        activeBurnRaf = requestAnimationFrame(frame);
      } else {
        activeBurnRaf = 0;
        if (activeBurnOffCanvas === off) activeBurnOffCanvas = null;
        textarea.value = "";
        textarea.hidden = true;
        canvas.hidden = true;
        canvas.width = 0;
        canvas.height = 0;
        off.width = 0;
        off.height = 0;
        if (countEl) countEl.textContent = "已化青烟";
        if (afterglowTextEl && Array.isArray(quotes) && quotes.length) {
          afterglowTextEl.textContent = quotes[Math.floor(Math.random() * quotes.length)];
        }
        if (afterglow) afterglow.hidden = false;
      }
    }

    activeBurnRaf = requestAnimationFrame(frame);
  }

  /* ============================================================================
     STAGE 4: FLOW AUDIO FILTER, 24 SOLAR TERMS, LIBRARY INDEX CARD, CONSTELLATION,
              DUAL-STYLE BOOK & SANITIZED PUBLIC ESSAY EXPORTER
     ============================================================================ */

  /* 4.1 Typing Cadence × Web Audio Low-Pass Flow Filter */
  function initFlowAudioResonance() {
    const keyTimestamps = [];
    let lastPauseChimeAt = 0;

    document.addEventListener("keydown", (ev) => {
      const target = ev.target;
      if (!(target instanceof Element)) return;
      if (!target.matches(".grid-textarea, #diary-content-input")) return;
      if (ev.key.length > 1 && ev.key !== "Backspace" && ev.key !== "Enter") return;
      const now = Date.now();
      keyTimestamps.push(now);
      if (keyTimestamps.length > 80) keyTimestamps.splice(0, keyTimestamps.length - 60);
    });

    window.setInterval(() => {
      if (document.hidden || document.body.classList.contains("is-auth-visible")) return;
      const now = Date.now();
      while (keyTimestamps.length && now - keyTimestamps[0] > 10000) keyTimestamps.shift();
      const sound = bridge()?.studySoundscape;
      if (!sound || !sound.isActive?.()) return;
      const rate = keyTimestamps.length; // keys per 10 seconds

      if (rate >= 18) {
        // Deep typing flow: smoothly warm-envelop ambience via low-pass cutoff
        sound.setFlowCutoff(1150);
      } else if (rate >= 7) {
        sound.setFlowCutoff(3200);
      } else {
        // Contemplative pause: reopen crisp highs + occasional gentle wind chime
        sound.setFlowCutoff(14000);
        if (rate === 0 && now - lastPauseChimeAt > 48000 && Math.random() < 0.28) {
          lastPauseChimeAt = now;
          sound.playSoftChime?.();
        }
      }
    }, 1500);
  }

  /* 4.2 24 Solar Terms Micro-Prop & 23:30+ Late-Night Scholar Whisper */
  function getSeasonPropMeta(month) {
    if (month === 12 || month <= 2) {
      return {
        moodText: "岁寒温茶 · 围炉落墨",
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M5 11h11v4a5 5 0 01-5 5H10a5 5 0 01-5-5v-4z"/><path d="M16 12h2a2 2 0 010 4h-2"/><path d="M8.5 7.5c0-1.5 1-1.5 1-3M12 7.5c0-1.5 1-1.5 1-3" opacity="0.65"/></svg>'
      };
    }
    if (month >= 3 && month <= 5) {
      return {
        moodText: "春风新绿 · 展卷听雨",
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 20V10"/><path d="M12 12C8 12 6 8 7 5c3 0 6 2 5 7z"/><path d="M12 14c4 0 6-3 5-6-3 0-5 2-5 6z"/></svg>'
      };
    }
    if (month >= 6 && month <= 8) {
      return {
        moodText: "清夏荷风 · 静心深潜",
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2"/></svg>'
      };
    }
    return {
      moodText: "清秋桂香 · 案头沉思",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 20c0-5 5-7 7-13-6 1-10 4-11 10"/><path d="M12 20c-1-3-4-5-7-6"/></svg>'
    };
  }

  function updateSolarAndLateNight() {
    const now = bridge()?.getStudyClockNow?.();
    if (!now) return;

    const lunar = diaryApi()?.getLunarAndSolar?.(now.dateStr) || "";
    const season = getSeasonPropMeta(now.month);
    const ico = $("solar-prop-ico");
    const txt = $("solar-prop-text");
    if (ico) ico.innerHTML = season.svg;
    if (txt) txt.textContent = lunar ? `${lunar} · ${season.moodText.split(" · ")[0]}` : season.moodText;

    // After Beijing 23:30 (or before 04:30) gently display scholar whisper
    const whisper = $("late-night-whisper");
    const whisperText = $("late-night-whisper-text");
    if (whisper) {
      const isLateNight = now.mins >= 23 * 60 + 30 || now.mins < 4 * 60 + 30;
      const isWritingView = ["today", "diary"].includes(bridge()?.state?.activeView || "today");
      whisper.hidden = !(isLateNight && isWritingView);
      if (isLateNight && whisperText) {
        const isResearch = bridge()?.state?.editor?.templateType === "research";
        whisperText.textContent = isResearch
          ? "夜深露重，今日推演已足，留三分算力与明日晨光。"
          : "夜已渐深，记完此刻心绪便合卷安歇，明日的案头依然为你留白。";
      }
    }
  }

  /* 4.3 Resilient Public DOI / arXiv / ISBN Fallback & Vintage Library Index Card */
  async function fetchPublicMetadataFallback(query) {
    const q = String(query || "").trim();
    if (!q) return null;
    const fetchWithTimeout = async (url, ms = 6500) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), ms);
      try {
        return await fetch(url, { signal: ctrl.signal });
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      // DOI
      const doiMatch = q.match(/10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/);
      if (doiMatch) {
        const doi = doiMatch[0].replace(/[.,;)]+$/, "");
        const res = await fetchWithTimeout(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
        if (res.ok) {
          const j = await res.json();
          const m = j.message || {};
          const title = Array.isArray(m.title) ? m.title[0] : m.title || "";
          const authors = (m.author || []).slice(0, 4).map((a) => [a.given, a.family].filter(Boolean).join(" ")).join(", ");
          const year = m.issued?.["date-parts"]?.[0]?.[0] || "";
          const journal = Array.isArray(m["container-title"]) ? m["container-title"][0] : "";
          return {
            sourceType: "doi",
            meta: { bookTitle: title, author: authors, progress: [journal, year].filter(Boolean).join(" · "), quote: `DOI: ${doi}`, identifier: doi }
          };
        }
      }

      // arXiv
      const arxivMatch = q.match(/(?:arxiv\.org\/(?:abs|pdf)\/|arxiv:)?(\d{4}\.\d{4,5}(?:v\d+)?)/i);
      if (arxivMatch) {
        const id = arxivMatch[1];
        const res = await fetchWithTimeout(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}`);
        if (res.ok) {
          const xml = await res.text();
          const entry = xml.match(/<entry>([\s\S]*?)<\/entry>/)?.[1] || "";
          const title = (entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "").replace(/\s+/g, " ").trim();
          const authors = [...entry.matchAll(/<name>([\s\S]*?)<\/name>/g)].slice(0, 4).map((m) => m[1].trim()).join(", ");
          const year = (entry.match(/<published>(\d{4})/)?.[1] || "");
          if (title) {
            return {
              sourceType: "arxiv",
              meta: { bookTitle: title, author: authors, progress: `arXiv:${id}${year ? ` (${year})` : ""}`, quote: `https://arxiv.org/abs/${id}`, identifier: `arXiv:${id}` }
            };
          }
        }
      }

      // ISBN
      const isbn = q.replace(/[-\s]/g, "");
      if (/^(97[89])?\d{9}[\dXx]$/.test(isbn)) {
        const res = await fetchWithTimeout(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
        if (res.ok) {
          const j = await res.json();
          const b = j[`ISBN:${isbn}`];
          if (b) {
            return {
              sourceType: "isbn",
              meta: {
                bookTitle: b.title || "",
                author: (b.authors || []).map((a) => a.name).join(", "),
                progress: [b.publishers?.[0]?.name, b.publish_date].filter(Boolean).join(" · "),
                quote: `ISBN ${isbn}`,
                identifier: `ISBN ${isbn}`
              }
            };
          }
        }
      }
    } catch {}
    return null;
  }

  function renderLibraryIndexCard(targetEl, meta) {
    if (!targetEl) return;
    if (!meta || !meta.bookTitle) {
      targetEl.hidden = true;
      targetEl.innerHTML = "";
      return;
    }
    const callNo = meta.identifier || meta.query || `WSS-${String(meta.bookTitle).length.toString().padStart(3, "0")}`;
    targetEl.hidden = false;
    targetEl.innerHTML = `
      <div class="lib-card-top">
        <span>SANCTUARY LIBRARY INDEX CARD</span>
        <span>${escapeHtml(String(callNo).slice(0, 32))}</span>
      </div>
      <h4 class="lib-card-title">《${escapeHtml(meta.bookTitle)}》</h4>
      <p class="lib-card-meta">著者：${escapeHtml(meta.author || "未署")} · 出处/进度：${escapeHtml(meta.progress || "案头藏书")}</p>
      <span class="lib-card-punch" aria-hidden="true"></span>
    `;
  }

  function syncDossierLibraryCard() {
    const book = bridge()?.getCurrentDossierBook?.();
    renderLibraryIndexCard($("dossier-library-card"), book);
  }

  /* 4.4 Cognitive Constellation Graph (认知内化星轨图 — Interactive 60fps Canvas) */
  let constellationRaf = null;
  function initConstellationGraph() {
    const canvas = $("constellation-canvas");
    const tip = $("constellation-tooltip");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let nodes = [];
    let edges = [];
    let hoverNode = null;
    let activeConstCat = "all";

    function nodeMatchesFilter(n) {
      if (activeConstCat === "all") return true;
      const cat = n.kind === "star" ? n.cat : n.parent?.cat;
      return cat === activeConstCat;
    }

    function buildGraphData() {
      const st = bridge()?.state;
      if (!st) return;
      const insights = st.insights || [];
      const entries = st.entries || [];
      const diaries = st.diaries || [];
      nodes = [];
      edges = [];

      const count = Math.max(1, insights.length);
      const cx = w / 2;
      const cy = h / 2;
      const isCompact = w < 480;
      const rx = Math.min(w * (isCompact ? 0.32 : 0.31), 255);
      const ry = Math.min(h * (isCompact ? 0.33 : 0.31), 160);

      insights.forEach((ins, i) => {
        const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
        const ring = count <= 4 ? (i % 2 === 0 ? 1 : isCompact ? 0.84 : 0.78) : (i % 2 === 0 ? 1 : 0.68);
        const sx = count === 1 ? cx : cx + Math.cos(angle) * rx * ring;
        const sy = count === 1 ? cy : cy + Math.sin(angle) * ry * ring;
        const starR = ins.mastery === "mastered" ? 9.5 : ins.mastery === "practicing" ? 7.2 : 5.2;
        const starNode = {
          kind: "star",
          id: ins.id,
          cat: ins.category || "principle",
          label: ins.title,
          sub: `${ins.mastery === "mastered" ? "已内化" : ins.mastery === "practicing" ? "实践中" : "初识"} · 温故 ${ins.reviewCount || 0} 次`,
          mastery: ins.mastery,
          x: sx,
          y: sy,
          r: starR,
          item: ins
        };
        nodes.push(starNode);

        // Find orbiting entries/diaries sharing sourceEntryId, [[wikilink]], or tag
        const insTags = new Set((ins.tags || []).map((t) => t.toLowerCase()));
        const related = [];
        for (const e of entries) {
          const byId = ins.sourceEntryId && e.id === ins.sourceEntryId;
          const byDate = ins.sourceDate && e.entryDate === ins.sourceDate;
          const byTag = (e.tags || []).some((t) => insTags.has(t.toLowerCase()));
          const byLink = (e.grids || []).some((g) => String(g.content || "").includes(`[[${ins.title}]]`));
          if (byId || byDate || byTag || byLink) {
            related.push({ kind: "entry", id: e.id, label: e.title || `${e.entryDate} 手札`, sub: `${e.entryDate} · ${e.templateType}`, item: e });
          }
          if (related.length >= 4) break;
        }
        for (const d of diaries) {
          if (related.length >= 5) break;
          if (!d.isLocked && (d.tags || []).some((t) => insTags.has(t.toLowerCase()))) {
            related.push({ kind: "diary", id: d.id, label: d.title || `${d.diaryDate} 日记`, sub: `${d.diaryDate} · 案头日记`, item: d });
          }
        }

        related.forEach((rel, k) => {
          const orbitR = 34 + k * 14;
          const baseAng = angle + k * 1.45;
          const pNode = {
            kind: "planet",
            refKind: rel.kind,
            id: `${ins.id}_${rel.id}`,
            label: rel.label,
            sub: rel.sub,
            parent: starNode,
            orbitR,
            speed: 0.00022 + (k % 3) * 0.00012,
            baseAng,
            x: sx + Math.cos(baseAng) * orbitR,
            y: sy + Math.sin(baseAng) * orbitR,
            r: 4.2,
            item: rel.item
          };
          nodes.push(pNode);
          edges.push({ from: starNode, to: pNode });
        });
      });

      const badge = $("vault-stars-count");
      if (badge) badge.textContent = String(insights.length);
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.round(rect.width);
      h = Math.round(rect.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildGraphData();
    }

    const isConstellationVisible = () => {
      const vaultView = $("view-vault");
      const panel = $("vault-panel-constellation");
      const bCls = document.body.classList;
      return Boolean(
        vaultView &&
          !vaultView.hidden &&
          panel &&
          !panel.hidden &&
          !document.hidden &&
          !bCls.contains("is-auth-visible") &&
          !bCls.contains("is-reader-open") &&
          !bCls.contains("is-book-launching") &&
          !bCls.contains("is-privacy-veil-open")
      );
    };

    let lastConstDrawAt = 0;
    function draw(now) {
      if (!isConstellationVisible() || !w || !h) {
        constellationRaf = 0;
        return;
      }
      if (!REDUCED_MOTION) {
        constellationRaf = requestAnimationFrame(draw);
      } else {
        constellationRaf = 0;
      }
      if (now - lastConstDrawAt < 32) return; // Silky 30fps star orbits
      lastConstDrawAt = now;

      ctx.clearRect(0, 0, w, h);

      // Faint background celestial dust
      ctx.fillStyle = "rgba(246, 224, 186, 0.25)";
      for (let i = 0; i < 42; i++) {
        const bx = ((i * 197) % 1000) / 1000 * w;
        const by = ((i * 313) % 1000) / 1000 * h;
        ctx.fillRect(bx, by, 1.2, 1.2);
      }

      // Update orbiting planet positions
      for (const n of nodes) {
        if (n.kind === "planet") {
          const ang = n.baseAng + (REDUCED_MOTION ? 0 : now * n.speed);
          n.x = n.parent.x + Math.cos(ang) * n.orbitR;
          n.y = n.parent.y + Math.sin(ang) * n.orbitR;
        }
      }

      // Draw orbit rings & connecting filaments
      for (const e of edges) {
        const match = nodeMatchesFilter(e.from);
        const lit = match && hoverNode && (hoverNode === e.from || hoverNode === e.to || hoverNode.parent === e.from);
        ctx.save();
        ctx.globalAlpha = match ? 1 : 0.14;
        ctx.beginPath();
        ctx.arc(e.from.x, e.from.y, e.to.orbitR, 0, Math.PI * 2);
        ctx.strokeStyle = lit ? "rgba(244, 185, 94, 0.34)" : "rgba(244, 214, 168, 0.09)";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(e.from.x, e.from.y);
        ctx.lineTo(e.to.x, e.to.y);
        ctx.strokeStyle = lit ? "rgba(246, 200, 120, 0.72)" : "rgba(180, 210, 224, 0.17)";
        ctx.lineWidth = lit ? 1.4 : 0.8;
        ctx.stroke();
        ctx.restore();
      }

      // Pass 1: Draw planets & glowing star orbs
      for (const n of nodes) {
        const match = nodeMatchesFilter(n);
        const isHover = hoverNode === n;
        ctx.save();
        ctx.globalAlpha = match ? 1 : 0.15;
        if (n.kind === "star") {
          const haloR = n.r * (isHover ? 3.8 : 2.8);
          const g = ctx.createRadialGradient(n.x, n.y, 1, n.x, n.y, haloR);
          g.addColorStop(0, "rgba(255, 224, 152, 0.95)");
          g.addColorStop(0.45, "rgba(244, 178, 84, 0.35)");
          g.addColorStop(1, "rgba(244, 178, 84, 0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(n.x, n.y, haloR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#FFE5A8";
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r * (isHover ? 1.2 : 1), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = isHover ? "#BAE6FD" : "#7FB9CE";
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r * (isHover ? 1.35 : 1), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Pass 2: Draw star titles ABOVE orbits with subtle obsidian pill so planets never obscure text
      const compactLabel = w < 460;
      const maxChars = compactLabel ? 8 : 13;
      ctx.font = `${compactLabel ? "10.5px" : "11.5px"} "Noto Serif SC", serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const n of nodes) {
        if (n.kind !== "star") continue;
        const match = nodeMatchesFilter(n);
        const isHover = hoverNode === n;
        ctx.save();
        ctx.globalAlpha = match ? 1 : 0.18;
        const text = n.label.length > maxChars ? `${n.label.slice(0, maxChars - 1)}…` : n.label;
        const tw = ctx.measureText(text).width;
        const padX = compactLabel ? 6 : 7;
        const pillH = compactLabel ? 18 : 19;
        const lx = Math.max(tw / 2 + padX + 6, Math.min(w - tw / 2 - padX - 6, n.x));
        const ly = Math.min(h - 14, n.y + n.r + (compactLabel ? 16 : 17));
        const rx = lx - tw / 2 - padX;
        const ry = ly - pillH / 2;
        const rw = tw + padX * 2;
        ctx.fillStyle = isHover ? "rgba(32, 24, 18, 0.92)" : "rgba(16, 12, 10, 0.78)";
        ctx.beginPath();
        if (typeof ctx.roundRect === "function") ctx.roundRect(rx, ry, rw, pillH, 9);
        else ctx.rect(rx, ry, rw, pillH);
        ctx.fill();
        ctx.fillStyle = isHover ? "#FFF5DE" : "rgba(246, 232, 208, 0.9)";
        ctx.fillText(text, lx, ly + 0.5);
        ctx.restore();
      }
      ctx.textBaseline = "alphabetic";

      if (!nodes.length) {
        ctx.fillStyle = "rgba(235, 218, 194, 0.72)";
        ctx.font = '14px "Noto Serif SC", serif';
        ctx.textAlign = "center";
        ctx.fillText("提炼你的第一张「个人原则卡」后，认知星轨将在此点亮 ✦", w / 2, h / 2);
      }
    }

    function findNodeAt(mx, my) {
      let best = null;
      let bestDist = 18;
      for (const n of nodes) {
        const d = Math.hypot(mx - n.x, my - n.y);
        if (d < Math.max(bestDist, n.r + 8)) {
          best = n;
          bestDist = d;
        }
      }
      return best;
    }

    let lastTipNode = null;
    let cachedConstellationRect = null;
    canvas.addEventListener("mouseenter", () => {
      cachedConstellationRect = canvas.getBoundingClientRect();
    }, { passive: true });
    window.addEventListener("scroll", () => { cachedConstellationRect = null; }, { passive: true });
    window.addEventListener("resize", () => { cachedConstellationRect = null; }, { passive: true });
    canvas.addEventListener("mousemove", (ev) => {
      const rect = cachedConstellationRect || (cachedConstellationRect = canvas.getBoundingClientRect());
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      hoverNode = findNodeAt(mx, my);
      if (hoverNode && tip) {
        if (lastTipNode !== hoverNode) {
          lastTipNode = hoverNode;
          tip.innerHTML = `<strong>${escapeHtml(hoverNode.label)}</strong><small>${escapeHtml(hoverNode.sub)}</small>`;
        }
        tip.style.left = `${Math.max(90, Math.min(w - 90, hoverNode.x))}px`;
        tip.style.top = `${Math.max(40, hoverNode.y - 12)}px`;
        tip.hidden = false;
      } else if (tip) {
        lastTipNode = null;
        tip.hidden = true;
      }
    }, { passive: true });

    canvas.addEventListener("mouseleave", () => {
      hoverNode = null;
      lastTipNode = null;
      if (tip) tip.hidden = true;
    });

    canvas.addEventListener("click", (ev) => {
      const rect = canvas.getBoundingClientRect();
      const hit = findNodeAt(ev.clientX - rect.left, ev.clientY - rect.top) || hoverNode;
      if (!hit) return;
      hoverNode = hit;
      if (hit.kind === "star") {
        bridge()?.openInsightModal?.(hit.item);
      } else if (hit.refKind === "entry") {
        const list = bridge()?.state?.entries || [];
        const idx = list.findIndex((e) => e.id === hit.item.id);
        if (idx >= 0) bridge()?.openEntryModal?.(list, idx);
      } else if (hit.refKind === "diary") {
        bridge()?.switchView?.("diary");
        diaryApi()?.loadDiaryIntoEditor?.(hit.item);
      }
    });

    let constResizeTimer = 0;
    const scheduleConstResize = () => {
      if (constResizeTimer) window.clearTimeout(constResizeTimer);
      constResizeTimer = window.setTimeout(() => {
        constResizeTimer = 0;
        if (isConstellationVisible()) {
          resize();
          if (!constellationRaf && w && h) constellationRaf = requestAnimationFrame(draw);
        }
      }, 120);
    };
    if (typeof ResizeObserver === "function" && canvas.parentElement) {
      const ro = new ResizeObserver(scheduleConstResize);
      ro.observe(canvas.parentElement);
    } else {
      window.addEventListener("resize", scheduleConstResize, { passive: true });
    }

    const resumeConstellationIfVisible = () => {
      if (!isConstellationVisible()) return;
      if (!w || !h || canvas.width === 0) resize();
      if (!constellationRaf && w && h) {
        constellationRaf = requestAnimationFrame(draw);
      }
    };
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) resumeConstellationIfVisible();
    });
    if (typeof MutationObserver === "function") {
      const bodyObs = new MutationObserver(resumeConstellationIfVisible);
      bodyObs.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    }

    return {
      refresh() {
        resize();
        lastConstDrawAt = 0;
        if (!constellationRaf && isConstellationVisible() && w && h) {
          constellationRaf = requestAnimationFrame(draw);
        }
        window.StudyCraft?.renderConstellationIslands?.();
      },
      setCategoryFilter(cat) {
        activeConstCat = cat || "all";
        lastConstDrawAt = 0;
        if (!constellationRaf && isConstellationVisible() && w && h) {
          constellationRaf = requestAnimationFrame(draw);
        }
      },
      clear() {
        if (constellationRaf) {
          cancelAnimationFrame(constellationRaf);
          constellationRaf = 0;
        }
        nodes = [];
        edges = [];
        hoverNode = null;
        lastTipNode = null;
        if (tip) tip.hidden = true;
        canvas.width = 0;
        canvas.height = 0;
        w = 0;
        h = 0;
      }
    };
  }

  /* 4.5 Dual-Style Bound Diary Book Enrichment (Cover Mood Tapestry Ribbon + Top 3 Keywords + Style Switch) */
  function extractTopKeywords(diaries) {
    const freq = new Map();
    const stop = new Set(["今天", "自己", "一个", "没有", "可以", "还是", "觉得", "开始", "因为", "所以", "就是", "真的", "时候", "我们", "什么", "一些", "这样", "那么", "一下", "一点", "如果", "但是", "现在", "已经", "希望", "以及"]);
    for (const d of diaries) {
      for (const t of d.tags || []) {
        const clean = String(t || "").trim();
        if (clean.length >= 2) freq.set(clean, (freq.get(clean) || 0) + 4);
      }
      const chunks = String(`${d.title || ""} ${d.content || ""}`).match(/[\u4e00-\u9fa5]{2,4}/g) || [];
      for (const c of chunks) {
        if (!stop.has(c)) freq.set(c, (freq.get(c) || 0) + 1);
      }
    }
    return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w);
  }

  function enhanceDiaryBookPreview() {
    const body = $("diary-book-preview");
    if (!body) return;
    const cover = body.querySelector(".book-cover");
    if (!cover || cover.querySelector(".book-tapestry-ribbon")) return;

    const api = diaryApi();
    if (!api) return;
    const period = $("diary-book-period")?.value || "all";
    const items = (api.getDiaries?.() || [])
      .filter((d) => {
        if (period.startsWith("y:")) return (d.diaryDate || "").startsWith(period.slice(2));
        if (period.startsWith("m:")) return (d.diaryDate || "").startsWith(period.slice(2));
        return true;
      })
      .map(api.resolveDiaryForDisplay)
      .filter((d) => !d.isLocked || d.isTemporarilyUnlocked);
    if (!items.length) return;

    const ribbon = document.createElement("div");
    ribbon.className = "book-tapestry-ribbon";
    ribbon.setAttribute("aria-label", "当期心情气候色带");
    ribbon.innerHTML = items.slice(0, 24).map((d) => {
      const m = api.MOOD_MAP?.[d.moodColor] || api.MOOD_PALETTE?.[0];
      return `<span style="background:${m ? m.hex : "#5F8FA0"}" title="${escapeHtml(d.diaryDate)} · ${escapeHtml(m?.mood || "")}"></span>`;
    }).join("");
    cover.appendChild(ribbon);

    const kws = extractTopKeywords(items);
    if (kws.length) {
      const kwBox = document.createElement("div");
      kwBox.className = "book-flyleaf-keywords";
      kwBox.innerHTML = kws.map((k) => `<span>关键词 · ${escapeHtml(k)}</span>`).join("");
      cover.appendChild(kwBox);
    }
  }

  function initDualStyleBook() {
    const switchEl = $("diary-book-style-switch");
    const preview = $("diary-book-preview");
    if (!switchEl || !preview) return;

    switchEl.querySelectorAll("[data-book-style]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const style = btn.dataset.bookStyle || "kinfolk";
        switchEl.querySelectorAll("[data-book-style]").forEach((b) => b.classList.toggle("is-active", b === btn));
        preview.setAttribute("data-book-style", style);
        bridge()?.syncAllSliders?.();
      });
    });

    const obs = new MutationObserver(() => enhanceDiaryBookPreview());
    obs.observe(preview, { childList: true });
  }

  /* 4.6 Sanitized Public Essay Exporter (脱敏推入公开随笔) */
  function buildSanitizedFrontmatter({ title, date, category, tags, summary, body }) {
    const cleanTitle = String(title || "案头随笔").replace(/"/g, "'");
    const cleanDate = date || bridge()?.getTodayStr?.() || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    const cleanSummary = String(summary || body || "").replace(/[#>*`\n]+/g, " ").trim().slice(0, 110);
    const cleanTags = (tags || []).filter((t) => !/私密|情绪|熬夜|焦虑/.test(t));
    return [
      "---",
      `title: "${cleanTitle}"`,
      `date: ${cleanDate}`,
      `category: "${category || "思考沉淀"}"`,
      `tags: [${cleanTags.map((t) => `"${t}"`).join(", ")}]`,
      `summary: "${cleanSummary}"`,
      "visibility: public",
      "---",
      "",
      `# ${cleanTitle}`,
      "",
      body.trim(),
      ""
    ].join("\n");
  }

  function openPublicEssayModal(payload) {
    const md = buildSanitizedFrontmatter(payload);
    const ta = $("public-essay-md");
    if (ta) {
      ta.value = md;
      ta.dataset.filename = `${payload.date || "essay"}-${String(payload.title || "note").replace(/[^\w\u4e00-\u9fa5-]+/g, "-").slice(0, 32)}.md`;
    }
    bridge()?.openModal?.("public-essay-modal");
  }

  function initPublicEssayExporter() {
    $("modal-public-essay-entry")?.addEventListener("click", () => {
      const e = bridge()?.getCurrentModalEntry?.();
      if (!e) return;
      // Strip private emotion / energy grids automatically
      const safeGrids = (e.grids || []).filter((g) => !/情绪|精力|卡点/.test(g.prompt || "") && (g.content || "").trim());
      const body = safeGrids.map((g) => `## ${g.prompt}\n\n${g.content.trim()}`).join("\n\n") || "（请补充可公开分享的方法论要点）";
      openPublicEssayModal({
        title: e.title || `${e.entryDate} 思考笔记`,
        date: e.entryDate,
        category: e.templateType === "research" ? "科研随笔" : e.templateType === "reading" ? "读书笔记" : "方法沉淀",
        tags: e.tags || [],
        body
      });
    });

    $("insight-public-essay-btn")?.addEventListener("click", () => {
      const title = ($("insight-title-input")?.value || "").trim() || "个人方法原则";
      const content = ($("insight-content-input")?.value || "").trim();
      const date = $("insight-source-date-input")?.value || bridge()?.getTodayStr?.();
      const cat = $("insight-category-select")?.selectedOptions?.[0]?.textContent || "方法原则";
      const tags = ($("insight-tags-input")?.value || "").split(/[,，\s]+/).filter(Boolean);
      openPublicEssayModal({ title, date, category: cat, tags, body: content });
    });

    $("dossier-public-essay-btn")?.addEventListener("click", () => {
      const book = bridge()?.getCurrentDossierBook?.();
      if (!book) return;
      const bodyParts = [];
      if (book.author) bodyParts.push(`> 著者：${book.author}`);
      if (book.quote) bodyParts.push(`> 「${book.quote}」`);
      for (const n of book.notes || []) {
        const text = (n.grids || []).map((g) => g.content).filter(Boolean).join("\n\n").trim();
        if (text) bodyParts.push(`## ${n.title || n.entryDate}\n\n${text}`);
      }
      openPublicEssayModal({
        title: `《${book.bookTitle}》阅读笔记`,
        date: bridge()?.getTodayStr?.(),
        category: "读书随笔",
        tags: ["读书笔记", book.bookTitle],
        body: bodyParts.join("\n\n")
      });
    });

    $("public-essay-copy-btn")?.addEventListener("click", async () => {
      const text = $("public-essay-md")?.value || "";
      try {
        await navigator.clipboard.writeText(text);
        bridge()?.showToast?.("已复制脱敏公开随笔 Markdown ✦", 1800);
      } catch {
        bridge()?.showToast?.("复制失败，请手动全选复制", 1800);
      }
    });

    $("public-essay-download-btn")?.addEventListener("click", () => {
      const ta = $("public-essay-md");
      if (!ta) return;
      const blob = new Blob([ta.value], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = ta.dataset.filename || "public-essay.md";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
      bridge()?.showToast?.("已导出脱敏 Markdown 随笔文件 ✦", 1800);
    });
  }

  /* ============================================================================
     STAGE 5: SONG-DYNASTY CELADON TEACUP & REAL-WORLD TEA COOLING COMPANION
     - Real open-porcelain Newton cooling physics (T_amb = 22°C, tau = 16.5 min):
       Green tea 85°C -> 65°C (~6 min); Oolong/White tea 90–92°C -> 65°C (~7.5–8 min)
     - Drinkable at ALL temperatures <= 65°C (including cool tea < 40°C!); ONLY > 65°C is too hot
     - Exactly 3 sips per cup with unmistakable liquid level drop (3/3 -> 2/3 -> 1/3 -> 0/3 empty)
     - Gentle real-life reminder chime & floating cue the moment freshly brewed tea cools to 65°C
     ============================================================================ */
  const TEA_STATE_KEY = "study-celadon-tea-v1";
  const TEA_MAX_SIPS = 3;
  const TEA_DRINK_MAX_C = 65;
  const TEA_AMBIENT_C = 22;
  const TEA_TAU_MIN = 16.5;
  const TEA_CATALOG = [
    { key: "morning", name: "明前龙井", initialTemp: 85, liquor: "#B8CC7A", note: "85°C 冲泡 · 约 6 分适饮", whisper: "清鲜甘爽 · 神思微明", coolWhisper: "冷泡清润 · 静心解渴" },
    { key: "afternoon", name: "武夷岩茶", initialTemp: 92, liquor: "#C67B33", note: "92°C 冲泡 · 约 8 分适饮", whisper: "焙火生津 · 暖意入怀", coolWhisper: "冷韵回甘 · 案前清润" },
    { key: "dusk", name: "陈年白毫", initialTemp: 90, liquor: "#D29B4D", note: "90°C 冲泡 · 约 8 分适饮", whisper: "蜜韵温润 · 倦意轻消", coolWhisper: "微凉蜜甜 · 悠然润喉" },
    { key: "night", name: "陈皮白茶", initialTemp: 92, liquor: "#B07136", note: "92°C 冲泡 · 约 8 分适饮", whisper: "陈香暖胃 · 心绪安宁", coolWhisper: "微凉陈香 · 润口安神" }
  ];

  function getTeaByKey(key) {
    return TEA_CATALOG.find((t) => t.key === key) || TEA_CATALOG[1];
  }

  function initCeladonTeaCup() {
    const dock = $("desk-tea-dock");
    const hoverHud = $("tea-hover-hud");
    const clickTarget = $("tea-click-target");
    const steamCanvas = $("tea-steam-canvas");
    const readyCue = $("tea-ready-cue");
    const readyCueText = $("tea-ready-cue-text");
    const sipWhisperEl = $("tea-sip-whisper");
    const liquorGroup = $("tea-liquor-group");
    const sipsDotsEl = $("tea-sips-dots");
    const coolBtn = $("tea-cool-btn");

    // Fresh arrival welcomes user with a rested ~62°C cup ready to drink (while clicking 新沏热茶 starts real-world hot brew countdown!)
    const makeWelcomeBrewTs = () => Date.now() - Math.round(9.4 * 60 * 1000);
    let teaState = {
      brewedAt: makeWelcomeBrewTs(),
      teaKey: null,
      manualTea: false,
      sipsLeft: TEA_MAX_SIPS,
      readyToastShown: true
    };
    try {
      const saved = JSON.parse(localStorage.getItem(TEA_STATE_KEY) || "null");
      if (saved && typeof saved.brewedAt === "number") {
        // If returning after > 4 hours away, greet user with a freshly rested warm cup (~62°C)!
        if (Date.now() - saved.brewedAt > 4 * 3600 * 1000) {
          teaState = {
            brewedAt: makeWelcomeBrewTs(),
            teaKey: null,
            manualTea: false,
            sipsLeft: TEA_MAX_SIPS,
            readyToastShown: true
          };
        } else {
          const savedSips = Number.isFinite(Number(saved.sipsLeft))
            ? Math.max(0, Math.min(TEA_MAX_SIPS, Math.round(Number(saved.sipsLeft))))
            : TEA_MAX_SIPS;
          teaState = {
            brewedAt: saved.brewedAt,
            teaKey: saved.teaKey || null,
            manualTea: Boolean(saved.manualTea),
            sipsLeft: savedSips,
            readyToastShown: Boolean(saved.readyToastShown)
          };
        }
      }
    } catch {}

    const saveTeaState = () => {
      try {
        localStorage.setItem(TEA_STATE_KEY, JSON.stringify(teaState));
      } catch {}
    };

    const getCurrentTeaProfile = () => {
      if (teaState.manualTea && teaState.teaKey) return getTeaByKey(teaState.teaKey);
      const phase = document.body.getAttribute("data-time-phase") || "afternoon";
      return getTeaByKey(phase);
    };

    const getTeaTempExact = () => {
      const profile = getCurrentTeaProfile();
      const t0 = Number(profile.initialTemp) || 90;
      const elapsedMin = Math.max(0, (Date.now() - teaState.brewedAt) / 60000);
      // Real open porcelain cup Newton cooling curve: T(t) = 22 + (T0 - 22) * exp(-t / 16.5)
      return TEA_AMBIENT_C + (t0 - TEA_AMBIENT_C) * Math.exp(-elapsedMin / TEA_TAU_MIN);
    };

    const getTeaTempC = () => Math.round(getTeaTempExact());

    const getMinutesUntilDrinkable = () => {
      const curExact = getTeaTempExact();
      if (curExact <= TEA_DRINK_MAX_C) return 0;
      const ratio = (TEA_DRINK_MAX_C - TEA_AMBIENT_C) / Math.max(0.5, curExact - TEA_AMBIENT_C);
      const remMin = -TEA_TAU_MIN * Math.log(Math.max(0.01, Math.min(1, ratio)));
      return Math.max(1, Math.ceil(remMin));
    };

    let currentWarmth = 1; // 0 .. 1 drives fluid steam intensity
    let isSipping = false;
    let feedbackTimer = null;
    let rippleTimer = null;
    let whisperTimer = null;
    let steamBoostUntil = 0;
    let steamBlowUntil = 0;

    const triggerTeaRipples = () => {
      if (!dock) return;
      dock.classList.remove("is-rippling");
      void dock.offsetWidth;
      dock.classList.add("is-rippling");
      if (rippleTimer) window.clearTimeout(rippleTimer);
      rippleTimer = window.setTimeout(() => {
        dock.classList.remove("is-rippling");
      }, 1150);
    };

    const triggerTeaFeedbackClass = (cls, animTag, durationMs = 580) => {
      if (!dock) return;
      dock.classList.remove("is-tea-too-hot", "is-tea-too-cool", "is-tea-empty-clink");
      void dock.offsetWidth;
      dock.classList.add(cls);
      dock.dataset.teaAnim = animTag;
      if (feedbackTimer) window.clearTimeout(feedbackTimer);
      feedbackTimer = window.setTimeout(() => {
        dock.classList.remove(cls);
        if (!isSipping) dock.dataset.teaAnim = "idle";
      }, durationMs);
    };

    const showSipWhisper = (text) => {
      if (!sipWhisperEl) return;
      sipWhisperEl.textContent = text;
      sipWhisperEl.classList.remove("is-rising");
      void sipWhisperEl.offsetWidth;
      sipWhisperEl.classList.add("is-rising");
      if (whisperTimer) window.clearTimeout(whisperTimer);
      whisperTimer = window.setTimeout(() => {
        sipWhisperEl.classList.remove("is-rising");
      }, 2350);
    };

    // Unmistakable 4-stage physical liquid level inside the porcelain cup (3/3 full -> 2/3 -> 1/3 -> 0/3 empty bowl!)
    const syncTeaLiquorLevel = () => {
      if (!liquorGroup) return;
      const levels = [
        { y: 7.4, sx: 0.42, sy: 0.34, op: 0 },     // 0/3 空杯（露出天青瓷内底）
        { y: 5.5, sx: 0.62, sy: 0.56, op: 0.78 },  // 1/3 浅底余一口
        { y: 2.9, sx: 0.84, sy: 0.78, op: 0.88 },  // 2/3 浅半余两口
        { y: 0.0, sx: 1.0, sy: 1.0, op: 0.94 }     // 3/3 满盏初沏
      ];
      const lv = levels[Math.max(0, Math.min(TEA_MAX_SIPS, teaState.sipsLeft))] || levels[3];
      liquorGroup.style.transform = `translateY(${lv.y}px) scale(${lv.sx}, ${lv.sy})`;
      liquorGroup.style.opacity = String(lv.op);
    };

    const syncTeaUi = (allowReadyToast = false) => {
      const profile = getCurrentTeaProfile();
      const tempC = getTeaTempC();
      const sips = teaState.sipsLeft;
      const isEmpty = sips <= 0;
      const isTooHot = !isEmpty && tempC > TEA_DRINK_MAX_C;
      const isCoolTea = !isEmpty && tempC < 40;
      // ALL temperatures <= 65°C (including cool tea < 40°C!) are drinkable as long as sips remain!
      const isDrinkable = !isEmpty && !isTooHot;
      const waitMin = isTooHot ? getMinutesUntilDrinkable() : 0;

      const sipScale = isEmpty ? 0 : 0.36 + 0.64 * (sips / TEA_MAX_SIPS);
      currentWarmth = Math.max(0, Math.min(1, (tempC - 34) / 56)) * sipScale;

      let stateLabel = "适口正好";
      let noteText = profile.note;
      if (isEmpty) {
        stateLabel = "杯已饮尽";
        noteText = "盏净余香 · 点击新沏同步现实泡茶";
      } else if (isTooHot) {
        stateLabel = `尚烫 · 约${waitMin}分`;
        noteText = `约 ${waitMin} 分钟后凉至 65°C，届时轻音提醒品茗`;
      } else if (tempC >= 50) {
        stateLabel = "适口正好";
        noteText = `余 ${sips}/${TEA_MAX_SIPS} 口 · 轻触杯体品茗`;
      } else if (tempC >= 40) {
        stateLabel = "温润余温";
        noteText = `余 ${sips}/${TEA_MAX_SIPS} 口 · 尚有余温宜慢饮`;
      } else {
        stateLabel = "茶已微凉";
        noteText = `余 ${sips}/${TEA_MAX_SIPS} 口 · 凉茶亦可饮，或重沏热茶`;
      }

      // Real-life tea-drinking notification the exact moment hot brewed tea cools down to <= 65°C!
      if (allowReadyToast && isDrinkable && !teaState.readyToastShown) {
        teaState.readyToastShown = true;
        saveTeaState();
        bridge()?.studySoundscape?.playTeaReadyBell?.();
        bridge()?.showToast?.(
          isCoolTea
            ? `✦ 案头「${profile.name}」已渐凉至 ${tempC}°C，仍可饮用或重沏热茶`
            : `✦ 案头与现实「${profile.name}」已凉至 ${tempC}°C 适口正好，快喝口热茶吧`,
          3400
        );
      }

      if (dock) {
        dock.dataset.teaDrinkable = String(isDrinkable);
        dock.dataset.teaTempC = String(tempC);
        dock.dataset.teaSips = String(sips);
        dock.dataset.teaWaitMin = String(waitMin);
        dock.dataset.teaStatus = isEmpty ? "empty" : isTooHot ? "too-hot" : isCoolTea ? "cool-ready" : "ready";
      }
      if (clickTarget) {
        clickTarget.setAttribute(
          "aria-label",
          isDrinkable
            ? `当前${profile.name} ${tempC}°C，余 ${sips} 口，点击杯体品一口茶`
            : isTooHot
              ? `当前${profile.name} ${tempC}°C，约 ${waitMin} 分钟后凉至 65°C 可饮`
              : `茶盏已饮尽，悬停可新沏一杯热茶`
        );
      }

      if (readyCue) {
        if (isDrinkable) {
          readyCue.hidden = false;
          readyCue.classList.remove("is-cooling");
          readyCue.setAttribute("aria-label", `当前 ${tempC}°C，轻触品茗`);
          if (readyCueText) {
            readyCueText.textContent = isCoolTea
              ? `${tempC}°C · 微凉可饮`
              : tempC >= 50
                ? `${tempC}°C · 轻触品茗`
                : `${tempC}°C · 趁温品茗`;
          }
          window.requestAnimationFrame(() => readyCue.classList.add("is-visible"));
        } else if (isTooHot) {
          // Subtle real-world cooling countdown pill so user can sync with their physical mug!
          readyCue.hidden = false;
          readyCue.classList.remove("is-visible");
          readyCue.classList.add("is-cooling");
          readyCue.setAttribute("aria-label", `当前 ${tempC}°C 尚烫，约 ${waitMin} 分钟后降至 65°C 适饮`);
          if (readyCueText) {
            readyCueText.textContent = `${tempC}°C · 约${waitMin}分适饮`;
          }
        } else {
          readyCue.classList.remove("is-visible", "is-cooling");
          readyCue.hidden = true;
        }
      }

      if (coolBtn) {
        coolBtn.hidden = !isTooHot;
      }
      const hudRefillBtn = hoverHud?.querySelector("[data-tea-refill]");
      if (hudRefillBtn) {
        hudRefillBtn.hidden = isTooHot;
        hudRefillBtn.textContent = isEmpty ? "续一杯热茶" : "新沏热茶";
      }

      if (sipsDotsEl) {
        const dots = sipsDotsEl.querySelectorAll("i");
        dots.forEach((dot, idx) => dot.classList.toggle("is-full", idx < sips));
        sipsDotsEl.setAttribute("aria-label", `余茶 ${sips} / ${TEA_MAX_SIPS} 口`);
      }

      document.querySelectorAll("[data-tea-name]").forEach((el) => {
        el.textContent = profile.name;
      });
      document.querySelectorAll("[data-tea-temp]").forEach((el) => {
        el.textContent = isEmpty ? "空杯" : `${tempC}°C`;
      });
      document.querySelectorAll("[data-tea-state]").forEach((el) => {
        el.textContent = stateLabel;
      });
      document.querySelectorAll("[data-tea-note]").forEach((el) => {
        el.textContent = noteText;
      });
      const pct = isEmpty ? 0 : Math.max(5, Math.min(100, Math.round(((tempC - TEA_AMBIENT_C) / (92 - TEA_AMBIENT_C)) * 100)));
      document.querySelectorAll("[data-tea-bar]").forEach((el) => {
        el.style.transform = `scaleX(${(pct / 100).toFixed(3)})`;
        el.style.background = isTooHot
          ? "linear-gradient(90deg, #DF9D52, #D96B43)"
          : isCoolTea
            ? "linear-gradient(90deg, #7A95A2, #9BB0A5)"
            : "linear-gradient(90deg, #82A898, #DF9D52)";
      });
      const liquorEl = $("tea-liquor-fill");
      if (liquorEl) liquorEl.setAttribute("fill", profile.liquor);
      syncTeaLiquorLevel();
    };

    let sipTimers = [];
    let wakeTeaSteam = () => {};
    const cancelInFlightSip = () => {
      for (const tid of sipTimers) window.clearTimeout(tid);
      sipTimers = [];
      isSipping = false;
      if (dock) {
        dock.classList.remove("is-sipping");
        dock.dataset.teaAnim = "idle";
      }
    };

    const refillTea = (showNotice = true) => {
      cancelInFlightSip();
      teaState.brewedAt = Date.now();
      teaState.sipsLeft = TEA_MAX_SIPS;
      teaState.readyToastShown = false;
      saveTeaState();
      syncTeaUi(false);
      triggerTeaRipples();
      steamBoostUntil = performance.now() + 1400;
      wakeTeaSteam();
      bridge()?.studySoundscape?.playTeaPour?.();
      if (showNotice) {
        const p = getCurrentTeaProfile();
        const waitMin = getMinutesUntilDrinkable();
        bridge()?.showToast?.(`已新沏「${p.name}」（${p.initialTemp}°C）· 约 ${waitMin} 分钟后适饮提醒 ✦`, 2600);
      }
    };

    const coolTeaWithBreath = () => {
      const tempC = getTeaTempC();
      if (teaState.sipsLeft <= 0 || tempC <= TEA_DRINK_MAX_C) return;
      // Blowing gently across the rim cools ~12°C–14°C (~4 min equivalent)
      teaState.brewedAt -= Math.round(4.6 * 60 * 1000);
      const nextTemp = getTeaTempC();
      const nowReady = nextTemp <= TEA_DRINK_MAX_C;
      if (nowReady) teaState.readyToastShown = true;
      saveTeaState();
      steamBlowUntil = performance.now() + 920;
      wakeTeaSteam();
      triggerTeaRipples();
      bridge()?.studySoundscape?.playTeaBlow?.();
      if (nowReady) {
        window.setTimeout(() => bridge()?.studySoundscape?.playTeaReadyBell?.(), 340);
      }
      syncTeaUi(false);
      const p = getCurrentTeaProfile();
      const remWait = getMinutesUntilDrinkable();
      bridge()?.showToast?.(
        nowReady
          ? `轻吹拂热，「${p.name}」已降至 ${nextTemp}°C 适口正好 · 点击杯身品茗 ✦`
          : `轻吹微凉至 ${nextTemp}°C · 约 ${remWait} 分钟后降至 65°C 可饮`,
        2200
      );
    };

    const cycleTea = () => {
      cancelInFlightSip();
      const cur = getCurrentTeaProfile();
      const idx = TEA_CATALOG.findIndex((t) => t.key === cur.key);
      const next = TEA_CATALOG[(idx + 1) % TEA_CATALOG.length];
      teaState.teaKey = next.key;
      teaState.manualTea = true;
      teaState.brewedAt = Date.now();
      teaState.sipsLeft = TEA_MAX_SIPS;
      teaState.readyToastShown = false;
      saveTeaState();
      syncTeaUi(false);
      triggerTeaRipples();
      steamBoostUntil = performance.now() + 1200;
      wakeTeaSteam();
      bridge()?.studySoundscape?.playTeaPour?.();
      const waitMin = getMinutesUntilDrinkable();
      bridge()?.showToast?.(`已换茶「${next.name}」（${next.initialTemp}°C）· 约 ${waitMin} 分钟后适饮`, 2200);
    };

    let openTeaHudFn = null;

    const attemptDrinkTea = () => {
      if (isSipping) return false;
      const profile = getCurrentTeaProfile();
      const tempC = getTeaTempC();

      // 1. Empty cup -> cannot drink, gently invite refill
      if (teaState.sipsLeft <= 0) {
        triggerTeaFeedbackClass("is-tea-empty-clink", "empty", 540);
        bridge()?.studySoundscape?.playTeaTap?.("empty");
        openTeaHudFn?.();
        bridge()?.showToast?.("茶盏已空 · 点击「续一杯热茶」同步现实泡茶", 2100);
        return false;
      }

      // 2. Too hot (> 65°C) -> cannot drink yet, shows exact real-world countdown!
      if (tempC > TEA_DRINK_MAX_C) {
        const waitMin = getMinutesUntilDrinkable();
        triggerTeaFeedbackClass("is-tea-too-hot", "too-hot", 580);
        steamBoostUntil = performance.now() + 1150;
        bridge()?.studySoundscape?.playTeaTap?.("hot");
        bridge()?.showToast?.(`茶汤尚烫（${tempC}°C），约 ${waitMin} 分钟后降至 65°C 适饮 · 悬停可轻吹`, 2500);
        return false;
      }

      // 3. Drinkable (<= 65°C, including warm AND cool tea!) -> Trigger 4-Beat Zen Sipping Ritual!
      const isCoolTea = tempC < 40;
      const sipWhisperText = isCoolTea ? profile.coolWhisper || "微凉清润 · 静心解渴" : profile.whisper;
      isSipping = true;
      if (dock) {
        dock.classList.remove("is-hud-open", "is-tea-too-hot", "is-tea-too-cool", "is-tea-empty-clink");
        dock.dataset.teaAnim = "sipping";
        dock.classList.add("is-sipping");
      }
      bridge()?.studySoundscape?.playTeaSip?.();

      // Beat 2 (~820ms, peak tilt): visibly drop cup water level (3->2->1->0 empty) + float whisper
      sipTimers = [
        window.setTimeout(() => {
          teaState.sipsLeft = Math.max(0, teaState.sipsLeft - 1);
          saveTeaState();
          syncTeaLiquorLevel();
          if (dock) dock.dataset.teaSips = String(teaState.sipsLeft);
          showSipWhisper(`「${sipWhisperText}」`);
        }, 820),

        // Beat 4 (~1980ms, cup settles back onto walnut coaster): concentric surface ripples if tea remains
        window.setTimeout(() => {
          if (teaState.sipsLeft > 0) triggerTeaRipples();
        }, 1980),

        // Ritual complete (~2320ms): unlock and refresh state
        window.setTimeout(() => {
          sipTimers = [];
          isSipping = false;
          if (dock) {
            dock.classList.remove("is-sipping");
            dock.dataset.teaAnim = "idle";
          }
          syncTeaUi(false);
          const rem = teaState.sipsLeft;
          bridge()?.showToast?.(
            rem > 0
              ? `轻啜一口${isCoolTea ? "微凉" : ""}「${profile.name}」（${tempC}°C）· ${sipWhisperText} · 余 ${rem} 口`
              : `三口饮尽「${profile.name}」· 空盏余香，可随时新沏热茶 ✦`,
            2300
          );
        }, 2320)
      ];

      return true;
    };

    document.querySelectorAll("[data-tea-refill]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        refillTea(true);
      });
    });
    document.querySelectorAll("[data-tea-cool]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        coolTeaWithBreath();
      });
    });
    document.querySelectorAll("[data-tea-cycle]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        cycleTea();
      });
    });

    readyCue?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      attemptDrinkTea();
    });

    // Zero-Flicker Hover Reveal & Auto-Hide Controller (Matches Brass Desk Lamp Discipline!)
    if (dock && clickTarget) {
      let pointerInsideTea = false;
      let keyboardTeaNav = false;
      let hideTeaTimer = null;

      window.addEventListener("keydown", (ev) => {
        if (ev.key === "Tab") keyboardTeaNav = true;
      }, { passive: true });
      window.addEventListener("pointerdown", () => {
        keyboardTeaNav = false;
      }, { passive: true });

      const openTeaHud = () => {
        if (isSipping) return;
        if (hideTeaTimer) {
          window.clearTimeout(hideTeaTimer);
          hideTeaTimer = null;
        }
        syncTeaUi(false);
        dock.classList.add("is-hud-open");
      };
      openTeaHudFn = openTeaHud;

      const scheduleHideTeaHud = (delayMs = 280) => {
        if (pointerInsideTea) return;
        if (hideTeaTimer) window.clearTimeout(hideTeaTimer);
        hideTeaTimer = window.setTimeout(() => {
          hideTeaTimer = null;
          if (!pointerInsideTea) {
            const ae = document.activeElement;
            if (keyboardTeaNav && ae && dock.contains(ae)) return;
            if (ae && dock.contains(ae) && typeof ae.blur === "function") ae.blur();
            dock.classList.remove("is-hud-open");
          }
        }, delayMs);
      };

      const onEnter = () => {
        pointerInsideTea = true;
        openTeaHud();
      };
      const onLeave = () => {
        pointerInsideTea = false;
        scheduleHideTeaHud(280);
      };

      clickTarget.addEventListener("mouseenter", onEnter);
      clickTarget.addEventListener("mouseleave", onLeave);
      hoverHud?.addEventListener("mouseenter", onEnter);
      hoverHud?.addEventListener("mouseleave", onLeave);

      dock.addEventListener("focusin", (ev) => {
        if (ev.target === readyCue) return;
        openTeaHud();
      });
      dock.addEventListener("focusout", () => {
        window.setTimeout(() => {
          if (!dock.contains(document.activeElement) && !pointerInsideTea) scheduleHideTeaHud(180);
        }, 40);
      });

      // Direct click on celadon cup body triggers drinking (temperature-gated!)
      clickTarget.addEventListener("click", (ev) => {
        ev.stopPropagation();
        attemptDrinkTea();
      });
      clickTarget.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          attemptDrinkTea();
        }
      });

      document.addEventListener("click", (ev) => {
        if (dock.classList.contains("is-hud-open") && !dock.contains(ev.target)) {
          pointerInsideTea = false;
          dock.classList.remove("is-hud-open");
        }
      });
      document.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape" && dock.classList.contains("is-hud-open")) {
          pointerInsideTea = false;
          dock.classList.remove("is-hud-open");
        }
      });
    }

    // HiDPI Gentle Rising Billowing Tea Steam Engine (Reacts to warmth, hot-shudder burst & blow-cool gust!)
    if (steamCanvas && !REDUCED_MOTION) {
      const ctx = steamCanvas.getContext("2d");
      if (ctx) {
        const cw = 104;
        const ch = 90;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        steamCanvas.width = Math.round(cw * dpr);
        steamCanvas.height = Math.round(ch * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const puffs = Array.from({ length: 12 }, (_, i) => ({
          age: (i / 12) * 3.4,
          life: 2.9 + (i % 4) * 0.45,
          ox: (Math.random() - 0.5) * 18,
          phase: Math.random() * Math.PI * 2,
          drift: 5 + Math.random() * 6,
          r0: 5.5 + (i % 3) * 1.8
        }));

        let lastT = performance.now();
        let lastSteamPaint = 0;
        let steamRafId = 0;

        function shouldDrawSteam(now) {
          const bCls = document.body.classList;
          if (
            document.hidden ||
            document.body.dataset.teaFit !== "full" ||
            bCls.contains("is-auth-visible") ||
            bCls.contains("is-book-launching") ||
            bCls.contains("is-reader-open") ||
            bCls.contains("is-privacy-veil-open") ||
            bCls.contains("is-modal-open")
          ) {
            return false;
          }
          return currentWarmth > 0.03 || now < steamBlowUntil;
        }

        function drawSteam(now) {
          if (!shouldDrawSteam(now)) {
            ctx.clearRect(0, 0, cw, ch);
            steamRafId = 0;
            lastT = now;
            return;
          }
          steamRafId = requestAnimationFrame(drawSteam);
          if (now - lastSteamPaint < 33) return; // Smooth 30fps rising tea steam
          lastSteamPaint = now;

          const dt = Math.min(0.08, Math.max(0.008, (now - lastT) / 1000));
          lastT = now;

          ctx.clearRect(0, 0, cw, ch);
          const hotBurst = now < steamBoostUntil ? 1.55 : 1.0;
          const blowWind = now < steamBlowUntil ? (steamBlowUntil - now) / 920 : 0;

          const isNight = isNightPhaseActive();
          const weather = getCurrentWindowWeather();
          const coolAirBoost = weather === "rain" || weather === "snow" ? 1.24 : 1.0;
          const intensity = Math.min(1.25, Math.max(0.18 * blowWind, currentWarmth * coolAirBoost * hotBurst));
          const rgb = isNight ? "244, 232, 214" : "255, 253, 248";

          for (const p of puffs) {
            p.age += dt * (blowWind > 0 ? 1.85 : hotBurst > 1 ? 1.35 : 1);
            if (p.age >= p.life) {
              p.age = 0;
              p.ox = (Math.random() - 0.5) * 18;
              p.phase = Math.random() * Math.PI * 2;
            }
            const u = p.age / p.life; // 0 .. 1
            const blowShiftX = blowWind * u * 34;
            const x = cw * 0.5 + p.ox * (1 - u * 0.25) + Math.sin(u * 4.4 + p.phase) * p.drift * u + blowShiftX;
            const y = ch - 6 - u * (ch - 20) + blowWind * u * 8;
            const rad = p.r0 + u * (13.5 + blowWind * 7);
            const env = Math.sin(Math.min(1, u * 3.4) * (Math.PI / 2)) * Math.pow(1 - u, 1.35);
            const alpha = env * intensity * (isNight ? 0.16 : 0.24);
            if (alpha <= 0.003) continue;

            const g = ctx.createRadialGradient(x, y, 0.5, x, y, rad);
            g.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(4)})`);
            g.addColorStop(0.55, `rgba(${rgb}, ${(alpha * 0.42).toFixed(4)})`);
            g.addColorStop(1, `rgba(${rgb}, 0)`);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x, y, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        wakeTeaSteam = () => {
          if (!steamRafId && shouldDrawSteam(performance.now())) {
            lastT = performance.now();
            steamRafId = requestAnimationFrame(drawSteam);
          }
        };
        stopTeaSteamFn = () => {
          if (steamRafId) {
            cancelAnimationFrame(steamRafId);
            steamRafId = 0;
          }
          ctx.clearRect(0, 0, cw, ch);
        };
        wakeTeaSteam();
      }
    }

    // Automatically re-pair tea ONLY when Day/Night phase or teaFit changes (zero cascade on unrelated classes!)
    let prevTeaPhase = document.body.getAttribute("data-time-phase") || "";
    let prevTeaDark = document.body.classList.contains("dark-mode");
    let prevTeaFit = document.body.dataset.teaFit || "";
    const moTea = new MutationObserver(() => {
      const nextPhase = document.body.getAttribute("data-time-phase") || "";
      const nextDark = document.body.classList.contains("dark-mode");
      const nextFit = document.body.dataset.teaFit || "";
      if (nextPhase !== prevTeaPhase || nextDark !== prevTeaDark) {
        prevTeaPhase = nextPhase;
        prevTeaDark = nextDark;
        syncTeaUi(false);
      }
      if (nextFit !== prevTeaFit) {
        prevTeaFit = nextFit;
      }
      wakeTeaSteam();
    });
    moTea.observe(document.body, { attributes: true, attributeFilter: ["data-time-phase", "class", "data-tea-fit"] });

    syncTeaUi(false);
    wakeTeaSteam();
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        syncTeaUi(true);
        wakeTeaSteam();
      }
    });
    window.setInterval(() => {
      if (document.hidden || document.body.classList.contains("is-auth-visible")) return;
      syncTeaUi(true);
    }, 10 * 1000);
  }

  let activeVinylPreset = "";
  let vinylCloudCtrl = null;

  function syncVinylMixerUi() {
    const soundscape = bridge()?.studySoundscape;
    const ambientActive = Boolean(soundscape?.isActive?.());
    const musicActive = Boolean(vinylCloudCtrl?.isPlaying?.());
    const active = ambientActive || musicActive;
    const currentTrack = vinylCloudCtrl?.getCurrentTrack?.() || null;
    const platter = $("vinyl-mini-platter");
    const caption = $("vinyl-status-caption");
    const triggers = [$("vinyl-mixer-btn"), $("vinyl-mixer-btn-mob")].filter(Boolean);
    if (platter) platter.classList.toggle("is-spinning", active);
    triggers.forEach((btn) => {
      btn.classList.toggle("is-spinning", active);
      btn.classList.toggle("is-active", active);
      if (musicActive && currentTrack) {
        btn.title = `正在播放 · ${currentTrack.title}${currentTrack.artist ? ` — ${currentTrack.artist}` : ""}`;
      } else {
        btn.title = "案头黑胶：Google 云盘唱片 · 窗声围炉声景";
      }
    });
    if (caption) {
      if (musicActive && currentTrack) {
        caption.textContent = ambientActive
          ? `黑胶轻播 · ${currentTrack.title}（配声景）`
          : `正在播放 · ${currentTrack.title}`;
      } else if (!ambientActive) {
        caption.textContent = soundscape?.penSoundEnabled ? "静默候听 · 落笔沙沙已开" : "静默候听 · 云盘黑胶与自然声景";
      } else {
        const names = [];
        if (soundscape?.windowAudio?.enabled) {
          names.push(WEATHER_LABELS[getCurrentWindowWeather()]?.sound || "窗声");
        }
        const trackLabels = { rain: "细雨", hearth: "围炉", breeze: "微风", clock: "老钟" };
        for (const [k, label] of Object.entries(trackLabels)) {
          const sl = document.querySelector(`#vinyl-mixer-popover [data-sound-track="${k}"]`);
          if (sl && Number(sl.value) > 0) names.push(label);
        }
        caption.textContent = names.length ? `自然声景 · ${names.slice(0, 3).join(" / ")}` : "氛围轻声播放中";
      }
    }
    if (!ambientActive) activeVinylPreset = "";
    document.querySelectorAll("[data-vinyl-preset]").forEach((btn) => {
      btn.classList.toggle("is-active", ambientActive && btn.dataset.vinylPreset === activeVinylPreset);
    });
  }

  function initVinylSoundscapeMixer() {
    const deskBtn = $("vinyl-mixer-btn");
    const mobBtn = $("vinyl-mixer-btn-mob");
    const pop = $("vinyl-mixer-popover");
    if ((!deskBtn && !mobBtn) || !pop) return;

    const triggerBtns = [deskBtn, mobBtn].filter(Boolean);
    const VINYL_PREFS_KEY = "study-vinyl-prefs-v1";
    const MAX_VINYL_GAIN = 0.85;
    const MODE_ORDER = ["shuffle", "list", "single"];
    const MODE_META = {
      shuffle: {
        label: "随机播放",
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>'
      },
      list: {
        label: "列表循环",
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>'
      },
      single: {
        label: "单曲循环",
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><path d="M11.6 10.2l1.1-.7v5"/></svg>'
      }
    };

    const escapeVinylHtml = (s) =>
      String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

    const fmtSec = (sec) => {
      if (!Number.isFinite(sec) || sec <= 0) return "0:00";
      const total = Math.floor(sec);
      const m = Math.floor(total / 60);
      const s = total % 60;
      return `${m}:${String(s).padStart(2, "0")}`;
    };

    const readPrefs = () => {
      try {
        const raw = localStorage.getItem(VINYL_PREFS_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" ? parsed : {};
      } catch {
        return {};
      }
    };

    const saved = readPrefs();
    const vState = {
      activeTab: saved.activeTab === "ambient" ? "ambient" : "cloud",
      connected: null,
      loaded: false,
      loading: false,
      uploading: false,
      loadSeq: 0,
      tracks: [],
      filterQuery: "",
      currentId: typeof saved.trackId === "string" ? saved.trackId : "",
      mode: MODE_ORDER.includes(saved.mode) ? saved.mode : "shuffle",
      volumePct: Number.isFinite(Number(saved.volumePct)) ? Math.max(0, Math.min(100, Math.round(Number(saved.volumePct)))) : 42,
      muted: false,
      playing: false,
      buffering: false,
      seeking: false,
      consecutiveErrors: 0
    };

    const savePrefs = () => {
      try {
        localStorage.setItem(
          VINYL_PREFS_KEY,
          JSON.stringify({
            activeTab: vState.activeTab,
            trackId: vState.currentId,
            mode: vState.mode,
            volumePct: vState.volumePct
          })
        );
      } catch {}
    };

    const HANDOFF_KEY = "wn-vinyl-handoff-v1";
    const tabId = `study_${Math.random().toString(36).slice(2, 9)}`;
    let liveSyncHeartbeatTimer = 0;
    let lastHandoffWriteMs = 0;
    let portalUnsub = null;
    let vinylBc = null;

    const getPortalBridge = () => {
      try {
        if (window.parent && window.parent !== window && window.parent.location?.origin === window.location.origin) {
          const pAudio = window.parent.WithNanaCottageData?.CottageAudio;
          const pCottage = window.parent.__wnCottageCtrl;
          if (pAudio && typeof pAudio.playCloudTrack === "function") {
            return { audio: pAudio, cottage: pCottage || null };
          }
        }
      } catch {}
      return null;
    };

    const audio = new Audio();
    audio.preload = "none";
    audio.setAttribute("playsinline", "");

    const getPlaybackMetrics = () => {
      const portal = getPortalBridge();
      if (portal) {
        const ms = portal.audio.getMusicState?.() || {};
        return {
          dur: Number.isFinite(ms.duration) && ms.duration > 0 ? ms.duration : 0,
          cur: Number.isFinite(ms.currentTime) && ms.currentTime > 0 ? ms.currentTime : 0
        };
      }
      return {
        dur: Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0,
        cur: Number.isFinite(audio.currentTime) && audio.currentTime > 0 ? audio.currentTime : 0
      };
    };

    const persistLocalHandoff = (force = false) => {
      if (getPortalBridge()) return; // Portal shares parent audio directly (0ms zero-cut)
      const now = Date.now();
      if (!force && now - lastHandoffWriteMs < 1800) return;
      lastHandoffWriteMs = now;
      try {
        const tr = getCurrentTrack();
        if (vState.playing && tr?.id && !vState.muted && vState.volumePct > 0) {
          localStorage.setItem(
            HANDOFF_KEY,
            JSON.stringify({
              trackId: tr.id,
              title: tr.title || "",
              artist: tr.artist || "",
              streamUrl: tr.streamUrl || `/api/journal/withnana/music/${encodeURIComponent(tr.id)}/stream`,
              positionSec: Math.max(0, Number(audio.currentTime) || 0),
              savedAtMs: now,
              playing: true,
              loopMode: vState.mode,
              volumePct: vState.volumePct,
              from: "study"
            })
          );
        } else {
          const cur = JSON.parse(localStorage.getItem(HANDOFF_KEY) || "null");
          if (cur?.from === "study") localStorage.removeItem(HANDOFF_KEY);
        }
      } catch {}
    };

    const broadcastStudyLiveSync = (playingOverride = null, posOverride = null) => {
      if (getPortalBridge()) return; // Portal delegates cloud sync to parent Cottage
      const apiBase = bridge()?.getApiBase?.() || "/api/journal";
      const tr = getCurrentTrack();
      const isPlaying = typeof playingOverride === "boolean" ? playingOverride : vState.playing;
      if (isPlaying && !tr?.id) return;
      const pos = Number.isFinite(posOverride) ? Math.max(0, posOverride) : Math.max(0, Number(audio.currentTime) || 0);
      const payload = {
        trackId: tr?.id || vState.currentId || "",
        trackTitle: tr?.title || "",
        loopMode: vState.mode,
        volume: Math.round(Math.max(0.05, Math.min(MAX_VINYL_GAIN, (vState.volumePct / 100) * MAX_VINYL_GAIN)) * 100) / 100,
        liveSync: {
          playing: isPlaying,
          trackId: tr?.id || "",
          trackTitle: tr?.title || "",
          trackArtist: tr?.artist || "",
          positionSec: Math.round(pos * 10) / 10,
          by: "him",
          source: "study",
          updatedAtMs: Date.now()
        }
      };
      if (isPlaying) {
        try { vinylBc?.postMessage({ type: "playing", from: "study", tabId }); } catch {}
      }
      persistLocalHandoff(true);
      fetch(`${apiBase}/withnana/home/prefs`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ music: payload }),
        keepalive: !isPlaying
      }).catch(() => {});
    };

    const stopLiveSyncHeartbeat = () => {
      if (liveSyncHeartbeatTimer) {
        window.clearInterval(liveSyncHeartbeatTimer);
        liveSyncHeartbeatTimer = 0;
      }
    };

    const ensureLiveSyncHeartbeat = () => {
      if (liveSyncHeartbeatTimer || getPortalBridge()) return;
      liveSyncHeartbeatTimer = window.setInterval(() => {
        if (!vState.playing || getPortalBridge()) {
          stopLiveSyncHeartbeat();
          return;
        }
        broadcastStudyLiveSync(true);
      }, 90 * 1000);
    };

    const applyAudioVolume = () => {
      const target = vState.muted ? 0 : Math.max(0, Math.min(MAX_VINYL_GAIN, (vState.volumePct / 100) * MAX_VINYL_GAIN));
      const portal = getPortalBridge();
      if (portal) {
        try {
          if (portal.audio.localMuted !== vState.muted) portal.audio.setLocalMute?.(vState.muted);
          if (!vState.muted) portal.audio.setMusicVolume?.(target);
        } catch {}
      } else {
        audio.volume = target;
      }
      const volSlider = $("vinyl-vol-range");
      if (volSlider && Number(volSlider.value) !== vState.volumePct) volSlider.value = String(vState.volumePct);
      const muteBtn = $("vinyl-mute-btn");
      if (muteBtn) muteBtn.classList.toggle("is-muted", vState.muted || vState.volumePct === 0);
    };

    const getCurrentTrack = () => {
      const localFound = vState.tracks.find((t) => t.id === vState.currentId);
      if (localFound) return localFound;
      const portal = getPortalBridge();
      const pTrack = portal?.audio?.getMusicState?.()?.track;
      if (pTrack?.id) return pTrack;
      return vState.fallbackTrack && vState.fallbackTrack.id === vState.currentId ? vState.fallbackTrack : null;
    };

    const getFilteredTracks = () => {
      const q = vState.filterQuery.trim().toLowerCase();
      if (!q) return vState.tracks;
      return vState.tracks.filter(
        (t) => (t.title || "").toLowerCase().includes(q) || (t.artist || "").toLowerCase().includes(q)
      );
    };

    const syncMediaSession = () => {
      if (!("mediaSession" in navigator)) return;
      const tr = getCurrentTrack();
      try {
        if (tr) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: tr.title || "未命名曲目",
            artist: tr.artist || "午后书房 · 黑胶唱片",
            album: "Google Drive · 暖居唱片库"
          });
        }
        navigator.mediaSession.playbackState = vState.playing ? "playing" : "paused";
      } catch {}
    };

    const syncDuckingAndIndicator = () => {
      bridge()?.studySoundscape?.setDucking?.(vState.playing && !vState.muted && vState.volumePct > 0);
      bridge()?.studySoundscape?.updateIndicator?.();
      syncVinylMixerUi();
      syncMediaSession();
    };

    const syncProgressUi = () => {
      if (vState.seeking) return;
      const { dur, cur } = getPlaybackMetrics();
      const seekEl = $("vinyl-seek-range");
      if (seekEl) {
        seekEl.disabled = !dur;
        seekEl.value = dur ? String(Math.min(1000, Math.round((cur / dur) * 1000))) : "0";
        seekEl.style.setProperty("--seek-pct", dur ? `${Math.min(100, (cur / dur) * 100).toFixed(2)}%` : "0%");
      }
      const curEl = $("vinyl-time-cur");
      const durEl = $("vinyl-time-dur");
      if (curEl) curEl.textContent = fmtSec(cur);
      if (durEl) durEl.textContent = fmtSec(dur);
    };

    const syncCloudStageUi = () => {
      const tr = getCurrentTrack();
      const stageCard = $("vinyl-stage-card");
      const disc = $("vinyl-stage-disc");
      const titleEl = $("vinyl-track-title");
      const artistEl = $("vinyl-track-artist");
      const playBtn = $("vinyl-play-btn");
      const modeBtn = $("vinyl-mode-btn");
      const prevBtn = $("vinyl-prev-btn");
      const nextBtn = $("vinyl-next-btn");
      const refreshBtn = $("vinyl-refresh-btn");
      const uploadBtn = $("vinyl-upload-btn");

      if (stageCard) stageCard.classList.toggle("is-playing", vState.playing);
      if (disc) disc.classList.toggle("is-playing", vState.playing);
      if (titleEl) {
        if (tr) titleEl.textContent = tr.title || "未命名曲目";
        else if (vState.loading) titleEl.textContent = "正在读取云盘黑胶…";
        else if (vState.connected === false) titleEl.textContent = "未连接 Google 云盘";
        else titleEl.textContent = vState.tracks.length ? "轻点曲目或播放键启唱" : "云盘唱片库暂空";
      }
      if (artistEl) {
        if (tr) artistEl.textContent = tr.artist || "Google Drive · 暖居唱片库";
        else if (vState.connected === false) artistEl.textContent = "绑定后与小屋共用 WithNanaMusic";
        else artistEl.textContent = vState.tracks.length ? `共 ${vState.tracks.length} 首 · 与小屋共用曲库` : "支持 MP3 / M4A / FLAC / WAV";
      }
      if (playBtn) {
        playBtn.classList.toggle("is-playing", vState.playing);
        playBtn.classList.toggle("is-loading", vState.buffering);
        playBtn.setAttribute("aria-label", vState.playing ? "暂停" : "播放");
      }
      if (modeBtn) {
        const meta = MODE_META[vState.mode] || MODE_META.shuffle;
        modeBtn.innerHTML = meta.svg;
        modeBtn.title = `播放模式：${meta.label}`;
      }
      const noTracks = vState.tracks.length === 0;
      if (prevBtn) prevBtn.disabled = noTracks;
      if (nextBtn) nextBtn.disabled = noTracks;
      if (refreshBtn) refreshBtn.classList.toggle("is-busy", vState.loading);
      if (uploadBtn) {
        uploadBtn.disabled = vState.uploading || vState.connected === false;
        uploadBtn.classList.toggle("is-busy", vState.uploading);
      }
      const searchWrap = $("vinyl-search-wrap");
      if (searchWrap) searchWrap.hidden = vState.tracks.length <= 6;
      applyAudioVolume();
    };

    const renderTrackList = () => {
      const listEl = $("vinyl-cloud-list");
      if (!listEl) return;
      if (vState.loading && !vState.loaded) {
        listEl.innerHTML =
          '<div class="vinyl-skeleton-list" aria-hidden="true"><span></span><span></span><span></span></div>';
        return;
      }
      if (vState.connected === false) {
        listEl.innerHTML = `
          <div class="vinyl-empty-state">
            <p>尚未绑定 Google 云盘，暂无法读取暖居黑胶曲库。</p>
            <button type="button" class="vinyl-empty-cta" id="vinyl-go-bind-drive">前往绑定 Google 云盘</button>
          </div>`;
        $("vinyl-go-bind-drive")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          closeVinylPopover();
          document.querySelector("[data-open-settings]")?.click();
        });
        return;
      }
      if (!vState.tracks.length) {
        listEl.innerHTML = `
          <div class="vinyl-empty-state">
            <p>WithNanaMusic 云盘文件夹还没有音乐。</p>
            <button type="button" class="vinyl-empty-cta" id="vinyl-empty-upload">上传第一首黑胶曲目</button>
          </div>`;
        $("vinyl-empty-upload")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          $("vinyl-upload-input")?.click();
        });
        return;
      }
      const visible = getFilteredTracks();
      if (!visible.length) {
        listEl.innerHTML = '<div class="vinyl-empty-state">未找到匹配的曲目</div>';
        return;
      }
      listEl.innerHTML = visible
        .map((t, i) => {
          const isCur = t.id === vState.currentId;
          const isPlayingRow = isCur && vState.playing;
          const idxCell = isPlayingRow
            ? '<span class="vinyl-eq-bars" aria-hidden="true"><i></i><i></i><i></i></span>'
            : `<span class="vinyl-row-idx">${String(i + 1).padStart(2, "0")}</span>`;
          return `
            <button type="button" class="vinyl-track-row${isCur ? " is-current" : ""}${isPlayingRow ? " is-playing" : ""}" role="option" aria-selected="${isCur}" data-vinyl-track-id="${escapeVinylHtml(t.id)}">
              ${idxCell}
              <span class="vinyl-row-info">
                <strong>${escapeVinylHtml(t.title || "未命名曲目")}</strong>
                ${t.artist ? `<small>${escapeVinylHtml(t.artist)}</small>` : ""}
              </span>
            </button>`;
        })
        .join("");
    };

    const pickNextTrack = (step = 1) => {
      if (!vState.tracks.length) return null;
      if (vState.tracks.length === 1) return vState.tracks[0];
      const curIdx = vState.tracks.findIndex((t) => t.id === vState.currentId);
      if (vState.mode === "shuffle") {
        let nextIdx = Math.floor(Math.random() * vState.tracks.length);
        if (nextIdx === curIdx) nextIdx = (curIdx + 1) % vState.tracks.length;
        return vState.tracks[nextIdx];
      }
      const base = curIdx >= 0 ? curIdx : 0;
      const nextIdx = (base + step + vState.tracks.length) % vState.tracks.length;
      return vState.tracks[nextIdx];
    };

    const playTrackById = async (trackId, opts = {}) => {
      const target =
        vState.tracks.find((t) => t.id === trackId) ||
        (opts.fallbackTrack && opts.fallbackTrack.id === trackId ? opts.fallbackTrack : null) ||
        vState.tracks[0];
      if (!target || !target.streamUrl) return false;
      vState.currentId = target.id;
      vState.fallbackTrack = target;
      vState.consecutiveErrors = 0;
      savePrefs();

      const portal = getPortalBridge();
      if (portal) {
        vState.muted = false;
        vState.buffering = true;
        syncCloudStageUi();
        renderTrackList();
        try {
          if (portal.audio.localMuted) portal.audio.setLocalMute?.(false);
          portal.audio.setMusicLoopMode?.(vState.mode);
          const ok = await portal.audio.playCloudTrack(target, {
            fadeIn: false,
            startTime: Number.isFinite(opts.startTime) && opts.startTime > 0 ? opts.startTime : 0
          });
          vState.buffering = false;
          vState.playing = Boolean(ok);
          if (ok) {
            portal.cottage?.broadcastLiveSync?.({ playing: true, track: target, positionSec: opts.startTime || 0 });
            portal.cottage?.syncTurntableVisual?.();
          }
          syncCloudStageUi();
          renderTrackList();
          syncDuckingAndIndicator();
          syncProgressUi();
          return Boolean(ok);
        } catch {
          vState.buffering = false;
          syncCloudStageUi();
          return false;
        }
      }

      const isSame = audio.src && audio.src.includes(target.streamUrl);
      if (!isSame || opts.forceReload) {
        audio.src = target.streamUrl;
        audio.load();
      }
      const desiredStart = Number.isFinite(opts.startTime) && opts.startTime > 0 ? opts.startTime : 0;
      if (desiredStart > 0) {
        const applyStart = () => {
          try {
            if (Number.isFinite(audio.duration) && audio.duration > 1) {
              audio.currentTime = Math.min(desiredStart, Math.max(0, audio.duration - 1.5));
            } else {
              audio.currentTime = desiredStart;
            }
          } catch {}
        };
        if (audio.readyState >= 1) applyStart();
        else audio.addEventListener("loadedmetadata", applyStart, { once: true });
      }
      applyAudioVolume();
      vState.buffering = true;
      syncCloudStageUi();
      renderTrackList();
      try {
        await audio.play();
        return true;
      } catch (err) {
        vState.buffering = false;
        vState.playing = false;
        syncCloudStageUi();
        renderTrackList();
        syncDuckingAndIndicator();
        if (err && err.name !== "AbortError" && !opts.silentAuto) {
          bridge()?.showToast?.("浏览器拦截了自动播放，请再轻点播放键", 1800);
        }
        return false;
      }
    };

    const pausePlayback = () => {
      const portal = getPortalBridge();
      if (portal) {
        const ms = portal.audio.getMusicState?.() || {};
        portal.audio.pauseCloudTrack?.();
        portal.cottage?.broadcastLiveSync?.({ playing: false, track: ms.track || getCurrentTrack(), positionSec: ms.currentTime || 0 });
        portal.cottage?.syncTurntableVisual?.();
        vState.playing = false;
        vState.buffering = false;
        syncCloudStageUi();
        renderTrackList();
        syncDuckingAndIndicator();
        return;
      }
      audio.pause();
    };

    const togglePlayPause = async () => {
      if (vState.playing) {
        pausePlayback();
        return;
      }
      if (!vState.loaded) {
        await loadCloudMusic(false);
      }
      if (!vState.tracks.length) {
        bridge()?.showToast?.(vState.connected === false ? "请先在设置中绑定 Google 云盘" : "云盘曲库为空，可点 + 上传曲目", 2000);
        return;
      }
      const target = getCurrentTrack() || vState.tracks[0];
      if (target) await playTrackById(target.id);
    };

    const loadCloudMusic = async (force = false) => {
      const apiBase = bridge()?.getApiBase?.() || "/api/journal";
      const seq = ++vState.loadSeq;
      vState.loading = true;
      syncCloudStageUi();
      if (!vState.loaded) renderTrackList();
      try {
        const res = await fetch(`${apiBase}/withnana/music${force ? "?refresh=1" : ""}`, {
          method: "GET",
          credentials: "include",
          cache: "no-store"
        });
        if (seq !== vState.loadSeq) return;
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || `HTTP ${res.status}`);
        }
        vState.connected = data.connected !== false;
        vState.tracks = Array.isArray(data.tracks)
          ? data.tracks.filter((t) => t && t.id && t.streamUrl)
          : [];
        vState.loaded = true;
        if (!vState.currentId || !vState.tracks.some((t) => t.id === vState.currentId)) {
          const prefId = data.prefs?.trackId || "";
          if (prefId && vState.tracks.some((t) => t.id === prefId)) {
            vState.currentId = prefId;
          } else if (vState.tracks.length) {
            vState.currentId = vState.tracks[0].id;
          } else {
            vState.currentId = "";
          }
        }
        if (force) {
          bridge()?.showToast?.(`已同步云盘黑胶 · 共 ${vState.tracks.length} 首`, 1500);
        }
      } catch (err) {
        if (seq !== vState.loadSeq) return;
        if (!vState.loaded) vState.connected = true;
        bridge()?.showToast?.(err?.message ? `曲库读取失败：${err.message}` : "云盘曲库读取失败，请稍后重试", 2200);
      } finally {
        if (seq === vState.loadSeq) {
          vState.loading = false;
          syncCloudStageUi();
          renderTrackList();
          syncDuckingAndIndicator();
        }
      }
    };

    const switchVinylTab = (tabName, { lazy = false } = {}) => {
      const next = tabName === "ambient" ? "ambient" : "cloud";
      vState.activeTab = next;
      if (!lazy) savePrefs();
      pop.querySelectorAll("[data-vinyl-tab]").forEach((tBtn) => {
        const isOn = tBtn.dataset.vinylTab === next;
        tBtn.classList.toggle("is-active", isOn);
        tBtn.setAttribute("aria-selected", String(isOn));
      });
      const cloudPanel = $("vinyl-panel-cloud");
      const ambientPanel = $("vinyl-panel-ambient");
      if (cloudPanel) cloudPanel.hidden = next !== "cloud";
      if (ambientPanel) ambientPanel.hidden = next !== "ambient";
      if (!lazy && next === "cloud" && !vState.loaded && !vState.loading) {
        loadCloudMusic(false);
      }
    };

    // Audio lifecycle events (standalone mode)
    audio.addEventListener("playing", () => {
      vState.playing = true;
      vState.buffering = false;
      vState.consecutiveErrors = 0;
      ensureLiveSyncHeartbeat();
      broadcastStudyLiveSync(true);
      syncCloudStageUi();
      renderTrackList();
      syncDuckingAndIndicator();
      syncProgressUi();
    });
    audio.addEventListener("pause", () => {
      const wasPlaying = vState.playing;
      vState.playing = false;
      vState.buffering = false;
      stopLiveSyncHeartbeat();
      if (wasPlaying && !vState.suppressNextPauseBroadcast) {
        broadcastStudyLiveSync(false);
      }
      vState.suppressNextPauseBroadcast = false;
      syncCloudStageUi();
      renderTrackList();
      syncDuckingAndIndicator();
    });
    audio.addEventListener("waiting", () => {
      if (vState.playing) {
        vState.buffering = true;
        syncCloudStageUi();
      }
    });
    audio.addEventListener("loadedmetadata", syncProgressUi);
    audio.addEventListener("timeupdate", () => {
      syncProgressUi();
      if (vState.playing) persistLocalHandoff(false);
    });
    audio.addEventListener("ended", () => {
      if (vState.mode === "single") {
        audio.currentTime = 0;
        audio.play().catch(() => {});
        return;
      }
      const next = pickNextTrack(1);
      if (next) playTrackById(next.id, { forceReload: next.id === vState.currentId });
    });
    audio.addEventListener("error", () => {
      if (!audio.src) return;
      vState.playing = false;
      vState.buffering = false;
      syncCloudStageUi();
      renderTrackList();
      syncDuckingAndIndicator();
      if (vState.tracks.length > 1 && vState.consecutiveErrors < 1) {
        vState.consecutiveErrors += 1;
        const next = pickNextTrack(1);
        if (next && next.id !== vState.currentId) {
          bridge()?.showToast?.("当前曲目缓冲失败，已为你切到下一首", 1800);
          playTrackById(next.id);
          return;
        }
      }
      bridge()?.showToast?.("云盘音频加载失败，请检查网络或刷新歌单", 2200);
    });

    if ("mediaSession" in navigator && !getPortalBridge()) {
      try {
        navigator.mediaSession.setActionHandler("play", () => togglePlayPause());
        navigator.mediaSession.setActionHandler("pause", () => pausePlayback());
        navigator.mediaSession.setActionHandler("previoustrack", () => {
          const prev = pickNextTrack(-1);
          if (prev) playTrackById(prev.id);
        });
        navigator.mediaSession.setActionHandler("nexttrack", () => {
          const next = pickNextTrack(1);
          if (next) playTrackById(next.id);
        });
        navigator.mediaSession.setActionHandler("seekto", (details) => {
          if (details && Number.isFinite(details.seekTime) && Number.isFinite(audio.duration)) {
            audio.currentTime = Math.max(0, Math.min(audio.duration, details.seekTime));
            syncProgressUi();
            if (vState.playing) broadcastStudyLiveSync(true, audio.currentTime);
          }
        });
      } catch {}
    }

    const setExpandedAll = (isOpen) => {
      triggerBtns.forEach((b) => b.setAttribute("aria-expanded", String(isOpen)));
    };

    const closeVinylPopover = () => {
      const isOpen = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(pop) : !pop.hidden;
      if (isOpen) {
        if (window.StudyMotion?.hideWithExit) {
          window.StudyMotion.hideWithExit(pop, () => bridge()?.syncAmbientDockPopoverClass?.());
        } else {
          pop.hidden = true;
        }
        setExpandedAll(false);
        bridge()?.syncAmbientDockPopoverClass?.();
      }
    };

    const toggleVinylPopover = (ev) => {
      ev.stopPropagation();
      const currentlyOpen = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(pop) : !pop.hidden;
      const nextOpen = !currentlyOpen;
      if (nextOpen) {
        bridge()?.closeAllPopovers?.("vinyl-mixer-popover");
        if (window.StudyMotion?.showWithEnter) window.StudyMotion.showWithEnter(pop);
        else pop.hidden = false;
        setExpandedAll(true);
        bridge()?.syncAmbientDockPopoverClass?.();
        syncWindowAudioUi();
        syncCloudStageUi();
        syncVinylMixerUi();
        if (vState.activeTab === "cloud" && !vState.loaded && !vState.loading) {
          loadCloudMusic(false);
        }
      } else {
        closeVinylPopover();
      }
    };

    triggerBtns.forEach((b) => b.addEventListener("click", toggleVinylPopover));

    // Segmented tab clicks
    pop.querySelectorAll("[data-vinyl-tab]").forEach((tBtn) => {
      tBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        switchVinylTab(tBtn.dataset.vinylTab);
      });
    });

    // Cloud vinyl transport & list handlers
    $("vinyl-play-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      togglePlayPause();
    });
    $("vinyl-prev-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const prev = pickNextTrack(-1);
      if (prev) playTrackById(prev.id);
    });
    $("vinyl-next-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const next = pickNextTrack(1);
      if (next) playTrackById(next.id);
    });
    $("vinyl-mode-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const nextIdx = (MODE_ORDER.indexOf(vState.mode) + 1) % MODE_ORDER.length;
      vState.mode = MODE_ORDER[nextIdx];
      savePrefs();
      const portal = getPortalBridge();
      if (portal) portal.audio.setMusicLoopMode?.(vState.mode);
      syncCloudStageUi();
      bridge()?.showToast?.(`播放模式：${MODE_META[vState.mode].label}`, 1300);
    });
    $("vinyl-mute-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      vState.muted = !vState.muted;
      applyAudioVolume();
      syncDuckingAndIndicator();
    });
    $("vinyl-vol-range")?.addEventListener("input", (ev) => {
      vState.volumePct = Math.max(0, Math.min(100, Math.round(Number(ev.target.value) || 0)));
      if (vState.volumePct > 0 && vState.muted) vState.muted = false;
      savePrefs();
      applyAudioVolume();
      syncDuckingAndIndicator();
    });
    const seekRange = $("vinyl-seek-range");
    if (seekRange) {
      seekRange.addEventListener("pointerdown", () => { vState.seeking = true; });
      seekRange.addEventListener("input", () => {
        const { dur } = getPlaybackMetrics();
        const pct = Math.max(0, Math.min(1000, Number(seekRange.value) || 0)) / 1000;
        seekRange.style.setProperty("--seek-pct", `${(pct * 100).toFixed(2)}%`);
        const curEl = $("vinyl-time-cur");
        if (curEl && dur) curEl.textContent = fmtSec(dur * pct);
      });
      const commitSeek = () => {
        const { dur } = getPlaybackMetrics();
        if (dur) {
          const pct = Math.max(0, Math.min(1000, Number(seekRange.value) || 0)) / 1000;
          const nextSec = dur * pct;
          const portal = getPortalBridge();
          if (portal) {
            portal.audio.seekCloudTrack?.(nextSec);
            if (vState.playing) portal.cottage?.broadcastLiveSync?.({ playing: true, positionSec: nextSec });
          } else {
            audio.currentTime = nextSec;
            if (vState.playing) broadcastStudyLiveSync(true, nextSec);
          }
        }
        vState.seeking = false;
        syncProgressUi();
      };
      seekRange.addEventListener("change", commitSeek);
      seekRange.addEventListener("pointerup", commitSeek);
    }

    $("vinyl-refresh-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (!vState.loading) loadCloudMusic(true);
    });

    const uploadInput = $("vinyl-upload-input");
    $("vinyl-upload-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (!vState.uploading) uploadInput?.click();
    });
    uploadInput?.addEventListener("change", async () => {
      const file = uploadInput.files?.[0];
      uploadInput.value = "";
      if (!file) return;
      if (file.size > 25 * 1024 * 1024) {
        bridge()?.showToast?.("单个音频文件请控制在 25 MB 以内", 2200);
        return;
      }
      const apiBase = bridge()?.getApiBase?.() || "/api/journal";
      vState.uploading = true;
      syncCloudStageUi();
      bridge()?.showToast?.(`正在上传「${file.name}」至云盘…`, 2400);
      try {
        const res = await fetch(`${apiBase}/withnana/music/upload?fileName=${encodeURIComponent(file.name)}`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": file.type || "application/octet-stream",
            "x-track-filename": encodeURIComponent(file.name)
          },
          body: file
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || `上传失败 (${res.status})`);
        await loadCloudMusic(true);
        const portal = getPortalBridge();
        if (portal?.cottage?.ensureCloudTracksLoaded) {
          portal.cottage.ensureCloudTracksLoaded(true).catch(() => {});
        }
        if (data?.track?.id) {
          await playTrackById(data.track.id);
        }
        bridge()?.showToast?.("新黑胶曲目已入库并同步至小屋 ✦", 2000);
      } catch (err) {
        bridge()?.showToast?.(err?.message || "上传失败，请稍后重试", 2400);
      } finally {
        vState.uploading = false;
        syncCloudStageUi();
      }
    });

    $("vinyl-search-input")?.addEventListener("input", (ev) => {
      vState.filterQuery = String(ev.target.value || "");
      renderTrackList();
    });

    $("vinyl-cloud-list")?.addEventListener("click", (ev) => {
      const row = ev.target?.closest?.("[data-vinyl-track-id]");
      if (!row) return;
      ev.stopPropagation();
      const tid = row.getAttribute("data-vinyl-track-id");
      if (!tid) return;
      if (tid === vState.currentId && vState.playing) {
        pausePlayback();
      } else {
        playTrackById(tid);
      }
    });

    // Window atmosphere toggle inside vinyl mixer (1:1 synced with windowsill & desk popover)
    $("vinyl-window-sound-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      markWindowSoundOverridden();
      const soundscape = bridge()?.studySoundscape;
      if (!soundscape || typeof soundscape.setWindowAtmosphere !== "function") return;
      const next = !soundscape.windowAudio.enabled;
      soundscape.windowAudio.mutedByUser = !next;
      const w = getCurrentWindowWeather();
      soundscape.setWindowAtmosphere(next, w);
      syncWindowAudioUi();
      syncVinylMixerUi();
    });

    // Mute All inside vinyl mixer (pauses both Google Drive vinyl & procedural soundscape)
    $("vinyl-mute-all-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      markWindowSoundOverridden();
      activeVinylPreset = "";
      if (vState.playing) pausePlayback();
      bridge()?.studySoundscape?.setDucking?.(false);
      bridge()?.studySoundscape?.muteAll?.();
      syncVinylMixerUi();
      bridge()?.showToast?.("黑胶与案头声景已全部静默", 1400);
    });

    // Curated One-Click Atmosphere Presets (雨夜听雨 / 雪窗围炉 / 静夜独坐)
    const VINYL_PRESETS = {
      "rain-night": {
        label: "雨夜听雨",
        weather: "rain",
        windowAudio: true,
        tracks: { rain: 20, hearth: 16, breeze: 12, clock: 0 },
        pen: false
      },
      "snow-hearth": {
        label: "雪窗围炉",
        weather: "snow",
        windowAudio: true,
        tracks: { rain: 0, hearth: 52, breeze: 22, clock: 18 },
        pen: false
      },
      "quiet-study": {
        label: "静夜独坐",
        weather: null,
        windowAudio: false,
        tracks: { rain: 0, hearth: 0, breeze: 20, clock: 28 },
        pen: true
      }
    };

    pop.querySelectorAll("[data-vinyl-preset]").forEach((chip) => {
      chip.addEventListener("click", (ev) => {
        ev.stopPropagation();
        markWindowSoundOverridden();
        const key = chip.dataset.vinylPreset;
        const cfg = VINYL_PRESETS[key];
        const soundscape = bridge()?.studySoundscape;
        if (!cfg || !soundscape) return;

        activeVinylPreset = key;
        if (cfg.weather) {
          setWindowWeatherScene(cfg.weather, false);
        }
        soundscape.windowAudio.mutedByUser = !cfg.windowAudio;
        soundscape.setWindowAtmosphere(cfg.windowAudio, cfg.weather || getCurrentWindowWeather());
        for (const [tk, val] of Object.entries(cfg.tracks)) {
          soundscape.setVolume(tk, val);
        }
        soundscape.penSoundEnabled = Boolean(cfg.pen);
        const penCb = $("vinyl-pen-sound-toggle");
        if (penCb) penCb.checked = soundscape.penSoundEnabled;

        syncWindowAudioUi();
        syncVinylMixerUi();
        bridge()?.showToast?.(`已切换声景「${cfg.label}」✦`, 1700);
      });
    });

    // Clear active preset badge when user manually fine-tunes individual sliders
    pop.querySelectorAll("[data-sound-track]").forEach((sl) => {
      sl.addEventListener("input", () => {
        markWindowSoundOverridden();
        activeVinylPreset = "";
        syncVinylMixerUi();
      });
    });

    // Optional Tactile Pen-on-Xuan-Paper Writing Sound Toggle
    const penToggle = $("vinyl-pen-sound-toggle");
    if (penToggle) {
      penToggle.addEventListener("change", () => {
        const soundscape = bridge()?.studySoundscape;
        if (!soundscape) return;
        soundscape.penSoundEnabled = Boolean(penToggle.checked);
        syncVinylMixerUi();
        bridge()?.showToast?.(
          soundscape.penSoundEnabled ? "已开启「落笔沙沙」纸笔触感声" : "已关闭落笔触感声",
          1500
        );
      });
    }

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && !pop.hidden) {
        closeVinylPopover();
        return;
      }
      const soundscape = bridge()?.studySoundscape;
      if (!soundscape?.penSoundEnabled) return;
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (ev.key.length !== 1 && ev.key !== "Enter" && ev.key !== "Backspace") return;
      const t = ev.target;
      if (t instanceof Element && t.matches(".grid-textarea, #diary-content-input, #diary-title-input, #entry-title-input")) {
        soundscape.playPenStroke();
      }
    });

    document.addEventListener("click", (ev) => {
      if (
        !pop.hidden &&
        !ev.target.closest?.("#vinyl-mixer-popover") &&
        !ev.target.closest?.("[data-vinyl-popover-trigger]")
      ) {
        closeVinylPopover();
      }
    });

    // 1) Portal 0ms Zero-Cut Direct Bridge (when Study was opened from Cottage)
    const initPortalAudioLink = () => {
      const portal = getPortalBridge();
      if (!portal || typeof portal.audio.subscribeMusic !== "function") return;
      const syncFromParent = (ms) => {
        if (!ms) return;
        const prevId = vState.currentId;
        const prevPlaying = vState.playing;
        if (ms.track?.id) {
          vState.currentId = ms.track.id;
          vState.fallbackTrack = ms.track;
        }
        vState.playing = Boolean(ms.playing);
        vState.muted = Boolean(ms.localMuted);
        if (MODE_ORDER.includes(ms.loopMode)) vState.mode = ms.loopMode;
        if (Number.isFinite(Number(ms.volume))) {
          vState.volumePct = Math.max(0, Math.min(100, Math.round((Number(ms.volume) / MAX_VINYL_GAIN) * 100)));
        }
        syncProgressUi();
        if (prevId !== vState.currentId || prevPlaying !== vState.playing) {
          syncCloudStageUi();
          renderTrackList();
          syncDuckingAndIndicator();
        }
      };
      syncFromParent(portal.audio.getMusicState?.());
      portalUnsub = portal.audio.subscribeMusic((_ev, ms) => syncFromParent(ms));
    };

    // 2) Cross-Tab Echo Prevention & Standalone Handoff (Study <-> Cottage)
    try {
      if ("BroadcastChannel" in window && !getPortalBridge()) {
        vinylBc = new BroadcastChannel("wn-vinyl-sync-v1");
        vinylBc.onmessage = (ev) => {
          const msg = ev?.data;
          if (!msg || msg.tabId === tabId) return;
          if (msg.type === "playing" && msg.from === "cottage" && vState.playing) {
            vState.suppressNextPauseBroadcast = true;
            audio.pause();
          }
        };
      }
    } catch {}

    const saveBeforeLeave = () => {
      if (portalUnsub) {
        try { portalUnsub(); } catch {}
        portalUnsub = null;
      }
      if (vState.playing && !getPortalBridge()) {
        vState.suppressNextPauseBroadcast = true;
        persistLocalHandoff(true);
        broadcastStudyLiveSync(true);
      }
    };
    window.addEventListener("pagehide", saveBeforeLeave);
    document.addEventListener(
      "click",
      (ev) => {
        const a = ev.target?.closest?.("a[href]");
        if (!a || !vState.playing || getPortalBridge()) return;
        const href = a.getAttribute("href") || "";
        if (/\/withnana(\/|$)|\.\.\/withnana(\/|$)/.test(href)) {
          vState.suppressNextPauseBroadcast = true;
          persistLocalHandoff(true);
          broadcastStudyLiveSync(true);
        }
      },
      true
    );

    // 3) Auto-Resume if user just navigated directly from Cottage -> Study while Cottage was playing
    const maybeResumeFromCottageHandoff = () => {
      if (getPortalBridge() || vState.playing) return;
      try {
        const raw = localStorage.getItem(HANDOFF_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        const ageMs = Date.now() - Number(parsed?.savedAtMs || 0);
        if (parsed?.from === "cottage" || ageMs > 45000) {
          localStorage.removeItem(HANDOFF_KEY);
        }
        if (parsed?.playing && parsed?.trackId && parsed?.from === "cottage" && ageMs >= 0 && ageMs <= 45000) {
          const resumeSec = Math.max(0, (Number(parsed.positionSec) || 0) + ageMs / 1000);
          const tr = {
            id: parsed.trackId,
            title: parsed.title || "暖居黑胶",
            artist: parsed.artist || "",
            streamUrl: parsed.streamUrl || `/api/journal/withnana/music/${encodeURIComponent(parsed.trackId)}/stream`
          };
          playTrackById(tr.id, { startTime: resumeSec, fallbackTrack: tr, silentAuto: true }).then((ok) => {
            if (ok) bridge()?.showToast?.(`♫ 已无缝续播小屋《${tr.title}》`, 2000);
          });
        }
      } catch {}
    };

    vinylCloudCtrl = {
      isPlaying: () => vState.playing,
      getCurrentTrack,
      onLogout: () => {
        vState.loadSeq += 1;
        stopLiveSyncHeartbeat();
        if (portalUnsub) { try { portalUnsub(); } catch {} portalUnsub = null; }
        if (!getPortalBridge()) {
          vState.suppressNextPauseBroadcast = true;
          try {
            audio.pause();
            audio.removeAttribute("src");
            audio.load();
          } catch {}
          try {
            const cur = JSON.parse(localStorage.getItem(HANDOFF_KEY) || "null");
            if (cur?.from === "study") localStorage.removeItem(HANDOFF_KEY);
          } catch {}
        }
        vState.playing = false;
        vState.buffering = false;
        vState.loaded = false;
        vState.loading = false;
        vState.connected = null;
        vState.tracks = [];
        vState.fallbackTrack = null;
        vState.filterQuery = "";
        const searchIn = $("vinyl-search-input");
        if (searchIn) searchIn.value = "";
        bridge()?.studySoundscape?.setDucking?.(false);
        setExpandedAll(false);
        if ("mediaSession" in navigator && !getPortalBridge()) {
          try {
            navigator.mediaSession.metadata = null;
            navigator.mediaSession.playbackState = "none";
          } catch {}
        }
        syncCloudStageUi();
        renderTrackList();
        syncVinylMixerUi();
      }
    };

    initPortalAudioLink();
    switchVinylTab(vState.activeTab, { lazy: true });
    applyAudioVolume();
    syncCloudStageUi();
    syncVinylMixerUi();
    window.setTimeout(maybeResumeFromCottageHandoff, 350);
  }

  /* ============================================================================
     STAGE 6: STUDY AVIAN ECOSYSTEM v2 DELEGATE (sanctuary-birds.js)
     ============================================================================ */
  function initStudyBirdSystem() {
    if (window.StudyBirds && typeof window.StudyBirds.init === "function") {
      return window.StudyBirds.init({
        getBridge: bridge,
        getWeather: getCurrentWindowWeather,
        isWindowOpen: () => windowCasementOpen
      });
    }
    return null;
  }

  /* ============================================================================
     ORCHESTRATOR & LIFECYCLE
     ============================================================================ */
  let constellationCtrl = null;

  function initAll() {
    initBokehWindow();
    initNightDustMotes();
    initZenTypingMode();
    initStationeryTray();
    initFloatingInkDock();
    initBrassInboxClip();
    initPocketLeatherStrip();
    initIncenseAtelier();
    initHabitStampPhysics();
    initFlowAudioResonance();
    initDualStyleBook();
    initPublicEssayExporter();
    constellationCtrl = initConstellationGraph();
    studyBirdsCtrl = initStudyBirdSystem();

    document.addEventListener("click", (ev) => {
      const wrap = ev.target.closest?.(".security-emblem-wrap");
      document.querySelectorAll(".security-emblem-wrap.is-tip-open").forEach((el) => {
        if (el !== wrap) el.classList.remove("is-tip-open");
      });
      if (wrap) wrap.classList.toggle("is-tip-open");
    });

    // Update Library Index Card on metadata resolve or book dossier open
    window.addEventListener("study:metadata-resolved", (ev) => {
      renderLibraryIndexCard($("editor-library-card"), ev.detail);
    });
    const dossierModal = $("book-dossier-modal");
    if (dossierModal) {
      const obs = new MutationObserver(() => {
        if (!dossierModal.hidden) syncDossierLibraryCard();
      });
      obs.observe(dossierModal, { attributes: true, attributeFilter: ["hidden"] });
    }

    initWindowControls();
    initNightLampDimmer();
    initCeladonTeaCup();
    initVinylSoundscapeMixer();
    initAdaptiveLayoutEngine();
    syncAtelierVisibility(bridge()?.state?.activeView || "today");
    updateSolarAndLateNight();
    const solarBadge = $("solar-prop-badge");
    if (solarBadge) {
      const lunar = computeLunarPhase(new Date());
      solarBadge.title = `今夜月相：${lunar.name}（光照 ${Math.round(lunar.illumination * 100)}%）`;
    }
    window.setInterval(() => {
      if (document.hidden || document.body.classList.contains("is-auth-visible")) return;
      updateSolarAndLateNight();
    }, 60 * 1000);
  }

  function pauseForLogout() {
    closeWindowPopover();
    if (windowCasementOpen) setWindowOpen(false, { silent: true });
    vinylCloudCtrl?.onLogout?.();
    studyBirdsCtrl?.pauseForLogout?.();
    stopTeaSteamFn?.();
    bokehWakeFn?.(false);
    dustSyncFn?.();
  }

  function resetSession() {
    pauseForLogout();
    document.body.classList.remove("is-zen-typing");
    $("desk-lamp-fixture-dock")?.classList.remove("is-hud-open");
    $("desk-tea-dock")?.classList.remove("is-hud-open");
    const clipPop = $("brass-clip-popover");
    if (clipPop) clipPop.hidden = true;
    const clipBtn = $("brass-clip-btn");
    if (clipBtn) clipBtn.setAttribute("aria-expanded", "false");
    const clipList = $("brass-clip-list");
    if (clipList) clipList.innerHTML = "";
    const clipCount = $("brass-clip-count");
    if (clipCount) clipCount.textContent = "0";
    const vinylPop = $("vinyl-mixer-popover");
    if (vinylPop) vinylPop.hidden = true;
    const vinylBtn = $("vinyl-mixer-btn");
    if (vinylBtn) vinylBtn.setAttribute("aria-expanded", "false");
    const vinylMobBtn = $("vinyl-mixer-btn-mob");
    if (vinylMobBtn) vinylMobBtn.setAttribute("aria-expanded", "false");
    vinylCloudCtrl?.onLogout?.();
    const preview = $("diary-book-preview");
    if (preview) preview.innerHTML = "";
    constellationCtrl?.clear?.();
    try {
      localStorage.removeItem(BRASS_INBOX_KEY);
    } catch {}
  }

  window.StudyAtelier = {
    playDoorTransition,
    withViewTransition,
    onIncenseUpdate: updateIncenseStickGeometry,
    playWaxSealAnimation,
    runPerlinBurn,
    cancelPerlinBurn,
    fetchPublicMetadataFallback,
    updateAdaptiveLayout,
    syncWindowAudioUi,
    syncVinylMixerUi,
    isVinylMusicPlaying: () => Boolean(vinylCloudCtrl?.isPlaying?.()),
    openWindowPopover,
    closeWindowPopover,
    toggleWindowCasement,
    setWindowOpen,
    isWindowOpen: () => windowCasementOpen,
    ensureWindowGalleryLoaded,
    ensureStudyBirdsLoaded,
    pauseForLogout,
    resetSession,
    spawnStudyBird: (mode, species, perch) => {
      if (studyBirdsCtrl) return studyBirdsCtrl.spawn?.(mode || null, species || null, perch || null) || null;
      return ensureStudyBirdsLoaded().then((c) => c?.spawn?.(mode || null, species || null, perch || null) || null);
    },
    scatterBirdSeeds: () => {
      if (studyBirdsCtrl) return studyBirdsCtrl.scatterSeeds?.() || false;
      ensureStudyBirdsLoaded().then((c) => c?.scatterSeeds?.()).catch(() => {});
      return true;
    },
    openBirdJournal: () => {
      if (studyBirdsCtrl) return studyBirdsCtrl.openJournal?.();
      ensureStudyBirdsLoaded().then((c) => c?.openJournal?.()).catch(() => {});
    },
    greetActiveBird: () => studyBirdsCtrl?.greetActiveBird?.() || false,
    getBirdJournalStats: () => studyBirdsCtrl?.getJournalStats?.() || null,
    getStudyBirdSnapshot: () => studyBirdsCtrl?.getSnapshot?.() || [],
    syncWindowCelestialTelemetry,
    computeLunarPhase,
    getAstroSnapshot: () => latestAstroSnapshot,
    setLampPowerExternal(nextOn) {
      setLampPower(Boolean(nextOn));
      applyRoomIllumination();
    },
    setConstellationCategoryFilter(cat) {
      constellationCtrl?.setCategoryFilter?.(cat || "all");
    },
    onWeatherChanged(weather, meta) {
      if (meta && typeof meta === "object") {
        if (meta.manualDisabled) {
          const fallbackDetail = { clear: "clear", cloudy: "fog", rain: "rain", snow: "snow" };
          liveWeatherMeta = {
            ...liveWeatherMeta,
            fx: weather,
            detail: fallbackDetail[weather] || "clear",
            intensity: weather === "clear" ? 0 : 0.78,
            windKmh: 10,
            manualOverride: false,
            manualDisabled: true
          };
        } else {
          hasLiveWeatherResolved = true;
          liveWeatherMeta = {
            ...liveWeatherMeta,
            fx: weather,
            detail: meta.detail || (weather === "cloudy" ? "partly-cloudy" : weather),
            intensity: Number.isFinite(Number(meta.intensity)) ? Number(meta.intensity) : 0.7,
            windKmh: Number.isFinite(Number(meta.windKmh)) ? Number(meta.windKmh) : 10,
            windGustKmh: Number.isFinite(Number(meta.windGustKmh)) ? Number(meta.windGustKmh) : null,
            cloudCover: Number.isFinite(Number(meta.cloudCover)) ? Number(meta.cloudCover) : null,
            precipitation: Number.isFinite(Number(meta.precipitation)) ? Number(meta.precipitation) : null,
            snowfallCm: Number.isFinite(Number(meta.snowfallCm)) ? Number(meta.snowfallCm) : null,
            visibilityM: Number.isFinite(Number(meta.visibilityM)) ? Number(meta.visibilityM) : null,
            tempC: typeof meta.tempC === "number" ? meta.tempC : null,
            city: meta.city || liveWeatherMeta.city,
            label: meta.label || liveWeatherMeta.label,
            mode: meta.mode || liveWeatherMeta.mode,
            source: meta.source || liveWeatherMeta.source,
            vpnSuspected: Boolean(meta.vpnSuspected),
            manualOverride: false,
            manualDisabled: false
          };
        }
      }
      syncWindowWeatherUi(weather);
      applyRoomIllumination();
      bokehWakeFn?.(true);
      $("weather-refresh-btn")?.classList.remove("is-refreshing");
      if (meta && typeof meta === "object" && !meta.manualDisabled && window.StudyWindowScenes?.updateGeoLocation) {
        window.StudyWindowScenes.updateGeoLocation(meta);
        syncWindowSceneAndSeasonUi();
      } else {
        syncWindowCelestialTelemetry();
      }
      const soundscape = bridge()?.studySoundscape;
      const inten = Number.isFinite(Number(liveWeatherMeta.intensity)) ? Number(liveWeatherMeta.intensity) : 0.65;
      if (soundscape?.windowAudio?.enabled) {
        soundscape.setWindowAtmosphere(true, weather, inten, liveWeatherMeta.detail);
      } else if (soundscape?.windowAudio) {
        soundscape.windowAudio.weather = weather;
        soundscape.windowAudio.intensity = inten;
        soundscape.windowAudio.detail = liveWeatherMeta.detail;
      }
    },
    onBootstrap() {
      renderBrassInboxClip();
      decorateHabitStamps();
      updateSolarAndLateNight();
      syncAtelierVisibility(bridge()?.state?.activeView || "today");
      updateAdaptiveLayout();
      syncWindowWeatherUi();
      bokehWakeFn?.(true);
      dustSyncFn?.();
      const prefs = bridge()?.state?.preferences;
      if (!hasLiveWeatherResolved && prefs && prefs.weatherMode === "city") {
        if (window.StudyWindowScenes?.updateGeoLocation) {
          window.StudyWindowScenes.updateGeoLocation({
            lat: prefs.weatherLat,
            lon: prefs.weatherLon,
            city: prefs.weatherCity
          });
        }
        if (window.StudyAstronomy?.updateGeo) {
          window.StudyAstronomy.updateGeo({
            lat: prefs.weatherLat,
            lon: prefs.weatherLon,
            city: prefs.weatherCity
          });
        }
      }
      syncWindowSceneAndSeasonUi();
      const badge = $("vault-stars-count");
      if (badge) badge.textContent = String((bridge()?.state?.insights || []).length);
      // Gentle post-boot idle prefetch for desktop Birds (never downloaded on mobile!)
      if (!studyBirdsCtrl && window.innerWidth > 1024) {
        window.setTimeout(() => {
          if (!document.body.classList.contains("is-auth-visible") && !studyBirdsCtrl) {
            ensureStudyBirdsLoaded().catch(() => {});
          }
        }, 4500);
      }
    },
    onViewChange(viewName) {
      syncAtelierVisibility(viewName);
      updateSolarAndLateNight();
      updateAdaptiveLayout();
      if (viewName === "vault" && bridge()?.state?.vaultTab === "constellation") {
        constellationCtrl?.refresh?.();
      }
    },
    onVaultTabChange(tab) {
      if (tab === "constellation") {
        window.requestAnimationFrame(() => constellationCtrl?.refresh?.());
      }
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
