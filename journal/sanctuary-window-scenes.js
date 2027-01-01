/**
 * Sanctuary Window Scenes — Extensible Procedural Watercolor Window Scenery Registry
 * Supports multiple switchable window views, 4-phase circadian lighting, 4 live weather optics,
 * and geolocation-aware 4-season phenology (Northern / Southern Hemisphere & Tropical belt).
 */
(function () {
  "use strict";

  const SCENE_STORAGE_KEY = "study-window-scene-v1";
  const SEASON_STORAGE_KEY = "study-window-season-v1";

  const VALID_SEASONS = ["spring", "summer", "autumn", "winter"];
  const SEASON_LABELS = {
    spring: "春",
    summer: "夏",
    autumn: "秋",
    winter: "冬"
  };
  const SEASON_FULL_LABELS = {
    spring: "春季",
    summer: "夏季",
    autumn: "秋季",
    winter: "冬季"
  };

  const registry = new Map();
  let activeSceneId = "campus_jiangwan";
  let seasonMode = "auto"; // "auto" | "spring" | "summer" | "autumn" | "winter"
  const geoState = {
    lat: 31.2304,
    lon: 121.4737,
    city: "上海",
    tempC: null
  };

  // Restore saved preferences safely
  try {
    const savedScene = localStorage.getItem(SCENE_STORAGE_KEY);
    if (savedScene) activeSceneId = savedScene;
    const savedSeason = localStorage.getItem(SEASON_STORAGE_KEY);
    if (savedSeason === "auto" || VALID_SEASONS.includes(savedSeason)) {
      seasonMode = savedSeason;
    }
  } catch {}

  const isValidNum = (v) => v !== null && v !== "" && typeof v !== "boolean" && Number.isFinite(Number(v));

  function computeGeoAutoSeason(month, lat) {
    const m = Math.max(1, Math.min(12, Math.floor(Number(month) || new Date().getMonth() + 1)));
    const latitude = isValidNum(lat) ? Number(lat) : 31.2304;

    // Tropical belt (|lat| < 18 deg): warm evergreen floral rhythm year-round
    if (Math.abs(latitude) < 18) {
      return m >= 3 && m <= 5 ? "spring" : "summer";
    }
    // Southern Hemisphere (lat <= -18 deg): meteorological seasons inverted
    if (latitude <= -18) {
      if (m >= 9 && m <= 11) return "spring";
      if (m === 12 || m <= 2) return "summer";
      if (m >= 3 && m <= 5) return "autumn";
      return "winter";
    }
    // Northern Hemisphere (lat >= 18 deg)
    if (m >= 3 && m <= 5) return "spring";
    if (m >= 6 && m <= 8) return "summer";
    if (m >= 9 && m <= 11) return "autumn";
    return "winter";
  }

  function resolveEffectiveSeason(month) {
    if (seasonMode !== "auto" && VALID_SEASONS.includes(seasonMode)) {
      return seasonMode;
    }
    return computeGeoAutoSeason(month, geoState.lat);
  }

  function getHemisphereLabel(lat) {
    const v = Number(lat);
    if (!Number.isFinite(v)) return "";
    if (Math.abs(v) < 18) return "热带常绿";
    return v < 0 ? "南半球" : "北半球";
  }

  function getSeasonStatusText(month) {
    const eff = resolveEffectiveSeason(month);
    const name = SEASON_FULL_LABELS[eff] || "冬季";
    if (seasonMode === "auto") {
      const hemi = getHemisphereLabel(geoState.lat);
      const place = geoState.city || "当前位置";
      return `${place}${hemi && geoState.lat < 18 ? `·${hemi}` : ""} · 自动${name}`;
    }
    return `手动赏景 · ${name}`;
  }

  function register(sceneDef) {
    if (!sceneDef || !sceneDef.id || typeof sceneDef.drawLandscape !== "function") return;
    registry.set(sceneDef.id, sceneDef);
  }

  function getActiveScene() {
    return registry.get(activeSceneId) || registry.get("campus_jiangwan") || [...registry.values()][0] || null;
  }

  function setScene(id) {
    if (!registry.has(id)) return false;
    activeSceneId = id;
    try {
      localStorage.setItem(SCENE_STORAGE_KEY, id);
    } catch {}
    return true;
  }

  function setSeasonMode(mode) {
    const next = mode === "auto" || VALID_SEASONS.includes(mode) ? mode : "auto";
    seasonMode = next;
    try {
      localStorage.setItem(SEASON_STORAGE_KEY, next);
    } catch {}
    return next;
  }

  function updateGeoLocation(info = {}) {
    if (isValidNum(info.lat)) geoState.lat = Number(info.lat);
    if (isValidNum(info.lon)) geoState.lon = Number(info.lon);
    if (typeof info.city === "string" && info.city.trim()) geoState.city = info.city.trim();
    if (isValidNum(info.tempC)) geoState.tempC = Number(info.tempC);
  }

  /* ============================================================================
     SHARED PAINTERLY DRAWING HELPERS
     ============================================================================ */
  function drawSoftMistBand(ctx, w, h, yStartFrac, heightFrac, rgbStr, opacity, driftPx) {
    if (opacity <= 0.005) return;
    const y0 = h * yStartFrac;
    const bh = h * heightFrac;
    const g = ctx.createLinearGradient(0, y0, 0, y0 + bh);
    g.addColorStop(0, `rgba(${rgbStr}, 0)`);
    g.addColorStop(0.5, `rgba(${rgbStr}, ${opacity.toFixed(3)})`);
    g.addColorStop(1, `rgba(${rgbStr}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(-20 + driftPx, y0, w + 40, bh);
  }

  /* ============================================================================
     SCENE 1 (DEFAULT): FUDAN JIANGWAN CAMPUS — REAL PHOTO WATERCOLOR REINTERPRETATION
     Iconic Neoclassical Ivory Limestone Twin-Wing Hall · Conical Metasequoia Row ·
     Terracotta Courtyard Pavilion · Lush Evergreen Camphor & Seasonal Canopy Sea
     ============================================================================ */

  // Deterministic poetic room schedule for 90+ academic windows:
  // Restrained, asymmetric clusters with gentle warm color temperatures (never glaring or uniform!)
  function createWindowSchedule(seedOffset, count) {
    return Array.from({ length: count }, (_, idx) => {
      const h1 = seededRand(idx * 17.31 + seedOffset * 41.17 + 3.1);
      const h2 = seededRand(idx * 29.73 + seedOffset * 13.53 + 7.9);
      const h3 = seededRand(idx * 53.11 + seedOffset * 7.19 + 1.4);

      const isNightOwl = h1 > 0.81;        // ~19% late-night companion study/research lamps stay softly lit
      const isEarlyLit = h1 < 0.27;        // ~27% gently glow first during blue-hour dusk
      const isEveningLit = h1 < 0.46 || isNightOwl; // ~46–55% poetic staggered glow in evening (never billboard-bright)
      const isLiveBreathe = !isNightOwl && isEveningLit && h2 > 0.72; // Occasional room slowly dims/brightens over ~35s
      const curfew = isNightOwl ? 29.0 : 22.3 + h2 * 2.8; // Natural gradual wind-down 22:18 .. 01:06

      // Curated Miyazaki / warm-incandescent architectural palette (soft honey, cream-amber, quiet study lamp)
      let warmTint = "248, 198, 126"; // Warm honey amber (primary)
      let coreTint = "255, 238, 202";
      if (h3 < 0.24) {
        warmTint = "242, 178, 108";   // Deep cozy tungsten desk lamp
        coreTint = "255, 224, 172";
      } else if (h3 < 0.48) {
        warmTint = "250, 214, 152";   // Soft champagne parchment glow
        coreTint = "255, 244, 218";
      } else if (h3 > 0.88) {
        warmTint = "224, 226, 206";   // Rare quiet neutral-warm studio/lab lamp (low saturation)
        coreTint = "246, 247, 236";
      }

      // Natural intensity variation so neighboring rooms never look pasted identically
      const maxIntensity = 0.56 + h2 * 0.32; // 0.56 .. 0.88
      const onsetDelay = 0.08 + h3 * 1.95;   // Silky staggered ripple over ~2 seconds when dusk/night arrives
      const offsetDelay = 0.05 + h2 * 0.85;  // Soft staggered fade-out when daylight returns

      return {
        isNightOwl,
        isEarlyLit,
        isEveningLit,
        isLiveBreathe,
        curfew,
        warmTint,
        coreTint,
        maxIntensity,
        onsetDelay,
        offsetDelay,
        phase: (idx + seedOffset) * 0.77,
        // Live per-window silky smoothing state
        currentGlow: 0,
        delayLeft: 0,
        lastPhase: ""
      };
    });
  }

  const FRONT_WIN_SCHED = createWindowSchedule(3, 36);
  const CORNER_WIN_SCHED = createWindowSchedule(7, 16);
  const BACK_WIN_SCHED = createWindowSchedule(13, 24);
  const FAR_WIN_SCHED = createWindowSchedule(21, 10);
  const PAVILION_WIN_SCHED = createWindowSchedule(31, 6);

  // Smoothly eased architectural night wash factor (0 = day, 0.45 = dusk, 1.0 = night)
  const sceneAtmosphereAnim = {
    nightWash: 0,
    lastPhase: ""
  };

  // Precomputed metasequoia spires along right-center horizon (matching real photo)
  const METASEQUOIA_TREES = [
    { x: 0.615, base: 0.79, h: 0.088, w: 0.030, seed: 1.1 },
    { x: 0.650, base: 0.79, h: 0.104, w: 0.032, seed: 2.3 },
    { x: 0.684, base: 0.79, h: 0.095, w: 0.029, seed: 3.7 },
    { x: 0.718, base: 0.788, h: 0.112, w: 0.034, seed: 4.5 },
    { x: 0.752, base: 0.788, h: 0.106, w: 0.033, seed: 5.9 },
    { x: 0.785, base: 0.788, h: 0.118, w: 0.035, seed: 6.4 },
    { x: 0.818, base: 0.786, h: 0.112, w: 0.033, seed: 7.8 },
    { x: 0.854, base: 0.786, h: 0.102, w: 0.032, seed: 8.6 },
    { x: 0.892, base: 0.785, h: 0.115, w: 0.036, seed: 9.2 },
    { x: 0.930, base: 0.786, h: 0.098, w: 0.031, seed: 10.4 },
    { x: 0.968, base: 0.788, h: 0.108, w: 0.034, seed: 11.7 }
  ];

  // Deterministic pseudo-random helper for painterly organic foliage clusters (zero frame jitter!)
  function seededRand(seed) {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // Precomputed organic dappled camphor/deciduous brushstroke clusters (replaces uniform spheres!)
  const CAMPHOR_DABS = Array.from({ length: 135 }, (_, i) => {
    const u = seededRand(i * 1.37 + 0.5);
    const v = seededRand(i * 2.91 + 1.7);
    const depth = v; // 0 = upper treetop ridge, 1 = deep lower foreground
    const x = -0.04 + u * 1.08;
    // Undulating natural skyline contour across the canopy sea
    const ridgeTop =
      0.798 +
      Math.sin(x * 7.8 + 0.6) * 0.014 +
      Math.sin(x * 16.4 + 2.1) * 0.008 +
      (x > 0.78 ? 0.022 : 0);
    const y = ridgeTop + Math.pow(depth, 0.92) * 0.215;
    const sizeScale = 0.72 + seededRand(i * 4.13) * 0.95 + depth * 0.35;
    const isAccentZone = x >= 0.44 && x <= 0.78 && depth < 0.42 && seededRand(i * 5.71) > 0.42;
    const tonePick = seededRand(i * 7.19);
    const rot = (seededRand(i * 9.31) - 0.5) * 0.85;
    const isSnowCrest = depth < 0.34 && seededRand(i * 11.43) > 0.32;
    return { x, y, depth, sizeScale, isAccentZone, tonePick, rot, isSnowCrest };
  }).sort((a, b) => a.y - b.y);

  // Subtle top-crest highlight speckles (sunlit leaves dancing on crown tops)
  const CANOPY_SUN_FLECKS = Array.from({ length: 68 }, (_, i) => {
    const x = seededRand(i * 3.17 + 19.4);
    const ridgeTop =
      0.802 +
      Math.sin(x * 7.8 + 0.6) * 0.014 +
      Math.sin(x * 16.4 + 2.1) * 0.008 +
      (x > 0.78 ? 0.022 : 0);
    const y = ridgeTop + seededRand(i * 6.41 + 2.3) * 0.145;
    const r = 0.010 + seededRand(i * 8.23) * 0.016;
    const accent = x >= 0.45 && x <= 0.78 && y < 0.865 && seededRand(i * 10.9) > 0.45;
    return { x, y, r, accent };
  });

  function getCampusPalette(phase, weather, season) {
    const gloomy = weather === "rain" || weather === "cloudy";
    const snowy = weather === "snow";

    // Building Stone & Roof Colors
    let stoneLit = "#EBE0CA";
    let stoneMid = "#DDD0B8";
    let stoneShade = "#B5A58E";
    let stoneBackLit = "#DCD3C2";
    let stoneBackShade = "#B2A898";
    let cornice = "#F6EFE1";
    let glassDay = "#495458";
    let brickLit = "#8C6854";
    let brickTop = "#A48470";
    let farHall = "#C9C5BD";
    let farRoof = "#5B646B";

    if (phase === "night") {
      stoneLit = "#2B3444";
      stoneMid = "#232B38";
      stoneShade = "#181E28";
      stoneBackLit = "#222A37";
      stoneBackShade = "#161B24";
      cornice = "#3A465A";
      glassDay = "#131922";
      brickLit = "#261F22";
      brickTop = "#322A2E";
      farHall = "#1D2430";
      farRoof = "#141922";
    } else if (phase === "dusk") {
      stoneLit = gloomy ? "#9E8B84" : "#DFAC81";
      stoneMid = gloomy ? "#8B7974" : "#CA936E";
      stoneShade = gloomy ? "#65585A" : "#7E5B58";
      stoneBackLit = gloomy ? "#897A78" : "#C49174";
      stoneBackShade = gloomy ? "#5E5459" : "#6D5154";
      cornice = gloomy ? "#B5A29B" : "#F4C89E";
      glassDay = "#3F3842";
      brickLit = gloomy ? "#5D4846" : "#7C4D3E";
      brickTop = gloomy ? "#715D5B" : "#966552";
      farHall = gloomy ? "#7C7074" : "#B0897A";
      farRoof = "#463D47";
    } else if (phase === "morning") {
      stoneLit = gloomy ? "#C9CDD0" : "#E8E2D4";
      stoneMid = gloomy ? "#BAC0C4" : "#DAD3C4";
      stoneShade = gloomy ? "#959CA2" : "#B2ACA2";
      stoneBackLit = gloomy ? "#BCC2C6" : "#D6D2C7";
      stoneBackShade = gloomy ? "#8E969C" : "#A6A39B";
      cornice = gloomy ? "#D8DCDE" : "#F5F1E7";
      glassDay = "#4E5C63";
      brickLit = gloomy ? "#756862" : "#8A6A5A";
      brickTop = gloomy ? "#8B7F79" : "#A28676";
      farHall = "#C4C9CC";
      farRoof = "#626E76";
    } else if (snowy) {
      stoneLit = "#D6D8DC";
      stoneMid = "#C6C9CE";
      stoneShade = "#9EA4AC";
      stoneBackLit = "#C8CCD2";
      stoneBackShade = "#98A0A8";
      cornice = "#EEF1F5";
      glassDay = "#4B5662";
      brickLit = "#7A635B";
      brickTop = "#948078";
      farHall = "#BDC4CC";
      farRoof = "#66717C";
    } else if (gloomy) {
      stoneLit = "#CCC8BE";
      stoneMid = "#BEB9AE";
      stoneShade = "#97938B";
      stoneBackLit = "#BFBCB4";
      stoneBackShade = "#92908A";
      cornice = "#DCD9D0";
      glassDay = "#4A5458";
      brickLit = "#786054";
      brickTop = "#8E786C";
      farHall = "#B7BABB";
      farRoof = "#5B6468";
    }

    // Seasonal Botanical Palettes (Camphor evergreen + Metasequoia deciduous + Accent trees)
    let camphorHi = "#7A8454";
    let camphorMid = "#5B663D";
    let camphorDeep = "#3D472A";
    let accentCol = "#B87A3C";
    let accentHi = "#D69E52";
    let metaCol = "#8A6548";
    let metaDark = "#684C38";

    if (season === "spring") {
      camphorHi = "#7F9B5A";
      camphorMid = "#597744";
      camphorDeep = "#3D5530";
      accentCol = "#96AE5D";
      accentHi = "#EBCFD6"; // Soft spring magnolia / cherry bloom canopy tips!
      metaCol = "#6C9160";
      metaDark = "#4E7047";
    } else if (season === "summer") {
      camphorHi = "#62864B";
      camphorMid = "#416336";
      camphorDeep = "#2A4525";
      accentCol = "#527B42";
      accentHi = "#789E56";
      metaCol = "#466E49";
      metaDark = "#2E4F33";
    } else if (season === "autumn") {
      camphorHi = "#7B8250";
      camphorMid = "#5B633B";
      camphorDeep = "#3E4528";
      accentCol = "#B86636";
      accentHi = "#D99A44";
      metaCol = "#9E5E38";
      metaDark = "#75442A";
    } else {
      // Winter
      camphorHi = "#5F6C4E";
      camphorMid = "#45523B";
      camphorDeep = "#2D3828";
      accentCol = "#7A644B";
      accentHi = "#967C5E";
      metaCol = "#6E5E4E";
      metaDark = "#51453A";
    }

    // Modulate foliage by time of day & rain/snow
    if (phase === "night") {
      camphorHi = "#1D2824";
      camphorMid = "#131B1A";
      camphorDeep = "#0C1112";
      accentCol = "#232524";
      accentHi = "#2E2E2B";
      metaCol = "#192026";
      metaDark = "#11161C";
    } else if (phase === "dusk") {
      camphorHi = season === "autumn" ? "#7E5138" : "#534B39";
      camphorMid = "#3A342B";
      camphorDeep = "#25201C";
      accentCol = season === "autumn" ? "#9C5134" : "#5D463A";
      accentHi = season === "autumn" ? "#C47546" : "#7D5F4E";
      metaCol = season === "autumn" ? "#7C4538" : "#493D3B";
      metaDark = "#332A2B";
    } else if (gloomy || snowy) {
      if (snowy) {
        camphorHi = "#667468";
        camphorMid = "#4A584E";
        camphorDeep = "#323D36";
        metaCol = "#6B6F70";
        metaDark = "#4F5456";
      } else {
        camphorHi = season === "autumn" ? "#727553" : "#5C7155";
        camphorMid = "#455642";
        camphorDeep = "#2F3D2E";
      }
    }

    return {
      stoneLit,
      stoneMid,
      stoneShade,
      stoneBackLit,
      stoneBackShade,
      cornice,
      glassDay,
      brickLit,
      brickTop,
      farHall,
      farRoof,
      camphorHi,
      camphorMid,
      camphorDeep,
      accentCol,
      accentHi,
      metaCol,
      metaDark
    };
  }

  // Unified Beijing-time midnight curfew (00:00): all outdoor building/lantern/village lights turn OFF at 24:00!
  function getOutdoorLightsFactor(phase, nightHr) {
    if (phase === "dusk") return 0.54;
    if (phase !== "night") return 0;
    const hr = Number(nightHr);
    if (Number.isFinite(hr)) {
      if (hr >= 24.0) return 0;
      if (hr >= 23.82) return Math.max(0, (24.0 - hr) / 0.18);
    }
    return 1;
  }

  function evalWindowGlow(sched, phase, nightHr, t, dt, reducedMotion) {
    let target = 0;
    const outdoorFactor = getOutdoorLightsFactor(phase, nightHr);
    if (phase === "dusk") {
      target = sched.isEarlyLit ? sched.maxIntensity * 0.62 : 0;
    } else if (phase === "night" && outdoorFactor > 0.002) {
      if (sched.isEveningLit || sched.isNightOwl) {
        let base = sched.maxIntensity;
        // Progressive poetic evening curfew (22:00 -> 24:00): rooms thin naturally and ALL turn off at 00:00 midnight!
        if (nightHr >= 22.0) {
          const cappedCurfew = Math.min(23.85, Number(sched.curfew) || 23.4);
          const diff = nightHr - cappedCurfew;
          if (diff > 0.4) {
            base = sched.isNightOwl ? sched.maxIntensity * 0.72 * outdoorFactor : 0;
          } else if (diff > 0) {
            const fade = Math.max(0, 1 - diff / 0.4);
            base = sched.isNightOwl
              ? Math.max(sched.maxIntensity * 0.72, fade * sched.maxIntensity) * outdoorFactor
              : fade * sched.maxIntensity * outdoorFactor;
          } else {
            base *= outdoorFactor;
          }
        }
        // Ultra-gentle living campus rhythm: occasional non-fixed room softly dims/brightens over ~38s
        if (sched.isLiveBreathe && base > 0.1) {
          const wave = Math.sin(t * 0.082 + sched.phase * 2.1);
          const norm = Math.max(0, Math.min(1, (wave + 0.5) / 0.85));
          const smooth = norm * norm * (3 - 2 * norm);
          base *= 0.22 + 0.78 * smooth;
        }
        const subtleBreath = 0.96 + 0.04 * Math.sin(t * 0.55 + sched.phase);
        target = base * subtleBreath;
      }
    }

    const isPostMidnight = phase === "night" && Number(nightHr) >= 24.0;
    const prevT = Number.isFinite(sched.lastT) ? sched.lastT : t;
    sched.lastT = t;
    const wallDt = t > prevT ? t - prevT : Number(dt) || 0.016;

    if (sched.lastPhase === "") {
      sched.lastPhase = phase;
      if (reducedMotion || isPostMidnight) {
        sched.currentGlow = target;
      } else {
        // Gentle warm-up bloom on initial load at dusk/night instead of hard pop
        sched.currentGlow = target * 0.42;
        sched.delayLeft = target > 0.02 ? sched.onsetDelay * 0.35 : 0;
      }
      return sched.currentGlow;
    }

    if (sched.lastPhase !== phase) {
      const turningOn = target > sched.currentGlow;
      sched.delayLeft = isPostMidnight ? 0 : turningOn ? sched.onsetDelay : sched.offsetDelay;
      sched.lastPhase = phase;
    }

    if (reducedMotion) {
      sched.currentGlow = target;
      return sched.currentGlow;
    }

    const safeDt = Math.max(0.008, Math.min(0.35, wallDt));
    if (isPostMidnight && target === 0) {
      sched.delayLeft = 0;
    }
    if (sched.delayLeft > 0) {
      sched.delayLeft = Math.max(0, sched.delayLeft - safeDt);
      return sched.currentGlow;
    }

    const easeRate = isPostMidnight && target === 0 ? 5.6 : target > sched.currentGlow ? 1.55 : 2.35;
    sched.currentGlow += (target - sched.currentGlow) * (1 - Math.exp(-safeDt * easeRate));
    if (Math.abs(target - sched.currentGlow) < 0.008) {
      sched.currentGlow = target;
    }
    return sched.currentGlow;
  }

  function traceWindowPanePath(ctx, x, y, pw, ph, arched) {
    ctx.beginPath();
    if (arched) {
      const r = pw / 2;
      ctx.moveTo(x, y + ph);
      ctx.lineTo(x, y + r);
      ctx.arc(x + r, y + r, r, Math.PI, 0, false);
      ctx.lineTo(x + pw, y + ph);
      ctx.closePath();
    } else {
      ctx.rect(x, y, pw, ph);
    }
  }

  function drawGlowingPane(ctx, x, y, pw, ph, arched, glow, sched, glassDay, weather, phase) {
    ctx.save();

    // 1. Whisper-soft feathered architectural bloom kissing the surrounding limestone reveal
    if (glow > 0.015) {
      const haloScale = weather === "rain" ? 2.85 : weather === "snow" ? 2.25 : 1.95;
      const haloR = Math.max(pw, ph) * haloScale;
      const cx = x + pw * 0.5;
      const cy = y + ph * 0.56;
      const rg = ctx.createRadialGradient(cx, cy, Math.min(pw, ph) * 0.15, cx, cy, haloR);
      const innerA = glow * (weather === "rain" ? 0.24 : 0.16);
      const midA = glow * (weather === "rain" ? 0.09 : 0.052);
      rg.addColorStop(0, `rgba(${sched.warmTint}, ${innerA.toFixed(3)})`);
      rg.addColorStop(0.42, `rgba(${sched.warmTint}, ${midA.toFixed(3)})`);
      rg.addColorStop(1, `rgba(${sched.warmTint}, 0)`);
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Dark recessed glass backdrop (always present so dim glow blends seamlessly from dark glass)
    traceWindowPanePath(ctx, x, y, pw, ph, arched);
    ctx.fillStyle = glassDay;
    ctx.fill();

    if (glow > 0.015) {
      // 3. Clipped interior depth gradient (warm cream ceiling -> soft honey amber -> deeper sill falloff)
      ctx.save();
      traceWindowPanePath(ctx, x, y, pw, ph, arched);
      ctx.clip();
      const ig = ctx.createLinearGradient(x, y, x, y + ph);
      ig.addColorStop(0, `rgba(${sched.coreTint}, ${Math.min(0.92, glow * 0.94).toFixed(3)})`);
      ig.addColorStop(0.55, `rgba(${sched.warmTint}, ${Math.min(0.86, glow * 0.86).toFixed(3)})`);
      ig.addColorStop(1, `rgba(${sched.warmTint}, ${Math.min(0.64, glow * 0.62).toFixed(3)})`);
      ctx.fillStyle = ig;
      ctx.fillRect(x, y, pw, ph);

      // Delicate window mullion silhouette inside larger hero panes so glow feels tucked behind glass
      if (pw >= 5.4 && ph >= 5.4) {
        ctx.strokeStyle = `rgba(34, 24, 18, ${(0.24 * glow).toFixed(3)})`;
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.moveTo(x + pw * 0.5, y);
        ctx.lineTo(x + pw * 0.5, y + ph);
        const crossY = arched ? y + ph * 0.54 : y + ph * 0.48;
        ctx.moveTo(x, crossY);
        ctx.lineTo(x + pw, crossY);
        ctx.stroke();
      }
      ctx.restore();

      // Subtle warm reflection rim along the limestone sill ledge
      ctx.fillStyle = `rgba(${sched.warmTint}, ${(glow * 0.28).toFixed(3)})`;
      ctx.fillRect(x - 0.3, y + ph, pw + 0.6, 1.0);
    } else {
      // Subtle daytime sky sheen OR whisper-soft moonlight reflection on unlit night glass
      ctx.save();
      traceWindowPanePath(ctx, x, y, pw, ph, arched);
      ctx.clip();
      if (phase === "night") {
        ctx.fillStyle = "rgba(154, 182, 218, 0.085)";
        ctx.fillRect(x, y, pw, Math.max(1, ph * 0.42));
      } else {
        ctx.fillStyle = "rgba(235, 244, 250, 0.16)";
        ctx.fillRect(x + 0.6, y + (arched ? pw * 0.35 : 0.6), pw - 1.2, Math.max(1, ph * 0.38));
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawGlowingOculus(ctx, cx, cy, r, glow, sched, glassDay, weather, phase) {
    ctx.save();
    if (glow > 0.015) {
      const haloR = r * (weather === "rain" ? 4.4 : 3.1);
      const rg = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, haloR);
      rg.addColorStop(0, `rgba(${sched.warmTint}, ${(glow * (weather === "rain" ? 0.26 : 0.18)).toFixed(3)})`);
      rg.addColorStop(0.48, `rgba(${sched.warmTint}, ${(glow * 0.06).toFixed(3)})`);
      rg.addColorStop(1, `rgba(${sched.warmTint}, 0)`);
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = glassDay;
    ctx.fill();

    if (glow > 0.015) {
      const ig = ctx.createRadialGradient(cx, cy - r * 0.18, r * 0.1, cx, cy, r);
      ig.addColorStop(0, `rgba(${sched.coreTint}, ${Math.min(0.92, glow * 0.94).toFixed(3)})`);
      ig.addColorStop(1, `rgba(${sched.warmTint}, ${Math.min(0.76, glow * 0.76).toFixed(3)})`);
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (phase === "night") {
      ctx.fillStyle = "rgba(154, 182, 218, 0.09)";
      ctx.beginPath();
      ctx.arc(cx - r * 0.15, cy - r * 0.2, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSnowCap(ctx, x, y, rw, thickness) {
    ctx.save();
    const g = ctx.createLinearGradient(0, y - thickness, 0, y + 1.5);
    g.addColorStop(0, "rgba(250, 252, 255, 0.94)");
    g.addColorStop(1, "rgba(222, 232, 242, 0.72)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 1, y + 0.5);
    ctx.quadraticCurveTo(x + rw * 0.25, y - thickness * 1.15, x + rw * 0.52, y - thickness * 0.85);
    ctx.quadraticCurveTo(x + rw * 0.78, y - thickness * 1.2, x + rw + 1, y + 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCampusJiangwanScene(ctx, env) {
    const { w, h, t, dt, phase, weather, season, nightHr, reducedMotion } = env;
    const p = getCampusPalette(phase, weather, season);
    const snowy = weather === "snow";
    const misty = weather === "cloudy" || weather === "rain" || weather === "snow";

    // Smoothly ease subtle architectural twilight/night ambiance (turns OFF cleanly at 00:00 midnight!)
    const targetNightWash = phase === "night" ? getOutdoorLightsFactor(phase, nightHr) : phase === "dusk" ? 0.42 : 0;
    if (sceneAtmosphereAnim.lastPhase === "" || reducedMotion) {
      sceneAtmosphereAnim.nightWash = targetNightWash;
      sceneAtmosphereAnim.lastPhase = phase;
    } else {
      const safeDt = Math.max(0.008, Math.min(0.2, Number(dt) || 0.016));
      sceneAtmosphereAnim.nightWash +=
        (targetNightWash - sceneAtmosphereAnim.nightWash) * (1 - Math.exp(-safeDt * 1.45));
      sceneAtmosphereAnim.lastPhase = phase;
    }
    const nightWash = sceneAtmosphereAnim.nightWash;
    const sampleGlow = (sched, scale = 1) => evalWindowGlow(sched, phase, nightHr, t, dt, reducedMotion) * scale;

    // 1. Subtle High-Altitude Jet Contrails in Clear Afternoon / Morning Sky (authentic echo of user's photo!)
    if (weather === "clear" && (phase === "afternoon" || phase === "morning")) {
      ctx.save();
      const contrailAlpha = phase === "afternoon" ? 0.22 : 0.14;
      const drawContrail = (yFrac, x0Frac, x1Frac) => {
        const y = h * yFrac;
        const g = ctx.createLinearGradient(w * x0Frac, y, w * x1Frac, y);
        g.addColorStop(0, `rgba(255, 252, 246, ${contrailAlpha})`);
        g.addColorStop(0.65, `rgba(255, 252, 246, ${(contrailAlpha * 0.48).toFixed(3)})`);
        g.addColorStop(1, "rgba(255, 252, 246, 0)");
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(w * x0Frac, y);
        ctx.lineTo(w * x1Frac, y + 1.5);
        ctx.stroke();
      };
      drawContrail(0.32, 0, 0.38);
      drawContrail(0.45, 0, 0.42);
      drawContrail(0.455, 0.76, 1.0);
      ctx.restore();
    }

    // 2. Far Distant Campus Buildings (Right Horizon, x: 58%..100%)
    ctx.save();
    // Distant dark-roof teaching wing behind metasequoia row
    ctx.fillStyle = p.farRoof;
    ctx.beginPath();
    ctx.moveTo(w * 0.58, h * 0.715);
    ctx.lineTo(w * 0.76, h * 0.708);
    ctx.lineTo(w * 0.78, h * 0.745);
    ctx.lineTo(w * 0.58, h * 0.745);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = p.farHall;
    ctx.fillRect(w * 0.58, h * 0.735, w * 0.21, h * 0.065);

    // Far-right pale modern lab block
    const farX = w * 0.855;
    const farY = h * 0.704;
    const farW = w * 0.15;
    const farH = h * 0.088;
    ctx.fillStyle = p.farHall;
    ctx.fillRect(farX, farY, farW, farH);
    // Tiny horizontal window ribbons on far block
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const sc = FAR_WIN_SCHED[(row * 3 + col) % FAR_WIN_SCHED.length];
        const glow = sampleGlow(sc, 0.72);
        const wx = farX + farW * (0.1 + col * 0.3);
        const wy = farY + farH * (0.18 + row * 0.24);
        drawGlowingPane(ctx, wx, wy, farW * 0.2, farH * 0.12, false, glow, sc, p.glassDay, weather, phase);
      }
    }
    if (snowy) drawSnowCap(ctx, farX, farY, farW, 2.2);
    ctx.restore();

    // 3. Conical Feathered Metasequoia (水杉) Row Along Mid-Right Horizon
    const windBreeze = reducedMotion ? 0 : Math.sin(t * 1.1) * (weather === "rain" ? 2.4 : 0.9);
    ctx.save();
    for (const tr of METASEQUOIA_TREES) {
      const tx = tr.x * w;
      const by = tr.base * h;
      const th = tr.h * h;
      const tw = tr.w * w;
      const sway = windBreeze * (0.6 + 0.4 * Math.sin(tr.seed));

      // Slender dark trunk core
      ctx.strokeStyle = p.metaDark;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(tx, by);
      ctx.lineTo(tx + sway, by - th);
      ctx.stroke();

      // Feathered tiered coniferous silhouette (4 organic overlapping whorls -> soft watercolor cedar look!)
      const grad = ctx.createLinearGradient(tx - tw * 0.6, by - th, tx + tw * 0.6, by);
      grad.addColorStop(0, p.metaCol);
      grad.addColorStop(1, p.metaDark);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(tx + sway, by - th);
      // Left stepped feathery boughs
      ctx.lineTo(tx - tw * 0.24 + sway * 0.75, by - th * 0.72);
      ctx.lineTo(tx - tw * 0.14 + sway * 0.65, by - th * 0.68);
      ctx.lineTo(tx - tw * 0.42 + sway * 0.45, by - th * 0.44);
      ctx.lineTo(tx - tw * 0.28 + sway * 0.35, by - th * 0.39);
      ctx.lineTo(tx - tw * 0.60 + sway * 0.12, by - th * 0.12);
      ctx.lineTo(tx - tw * 0.56, by);
      ctx.lineTo(tx + tw * 0.56, by);
      // Right stepped feathery boughs
      ctx.lineTo(tx + tw * 0.62 + sway * 0.12, by - th * 0.15);
      ctx.lineTo(tx + tw * 0.30 + sway * 0.35, by - th * 0.41);
      ctx.lineTo(tx + tw * 0.44 + sway * 0.45, by - th * 0.47);
      ctx.lineTo(tx + tw * 0.16 + sway * 0.65, by - th * 0.70);
      ctx.lineTo(tx + tw * 0.26 + sway * 0.75, by - th * 0.75);
      ctx.closePath();
      ctx.fill();

      // Winter snow dusting along upper feathered boughs
      if (snowy) {
        ctx.fillStyle = "rgba(244, 248, 252, 0.72)";
        ctx.beginPath();
        ctx.moveTo(tx + sway, by - th);
        ctx.lineTo(tx - tw * 0.26 + sway * 0.7, by - th * 0.72);
        ctx.lineTo(tx + tw * 0.24 + sway * 0.7, by - th * 0.74);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(240, 246, 252, 0.46)";
        ctx.beginPath();
        ctx.ellipse(tx + sway * 0.4, by - th * 0.47, tw * 0.36, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Gentle aerial mist separating distant metasequoia & back wing
    const farMistAlpha = misty ? 0.24 : phase === "morning" ? 0.18 : 0.08;
    const mistRgb = phase === "night" ? "150, 170, 200" : phase === "dusk" ? "238, 192, 160" : "242, 240, 236";
    drawSoftMistBand(ctx, w, h, 0.64, 0.16, mistRgb, farMistAlpha, Math.sin(t * 0.25) * 6);

    // 4. BACK WING — Neoclassical Ivory Limestone Twin Hall (x: 36%..62%, y: 63%..81%)
    ctx.save();
    const bX = w * 0.38;
    const bY = h * 0.635;
    const bW = w * 0.155;
    const bH = h * 0.185;
    // Back main face
    const bGrad = ctx.createLinearGradient(bX, bY, bX, bY + bH);
    bGrad.addColorStop(0, p.stoneBackLit);
    bGrad.addColorStop(1, p.stoneMid);
    ctx.fillStyle = bGrad;
    ctx.fillRect(bX, bY, bW, bH);

    // Back projecting right corner tower (lit front + shaded right flank)
    const bcX = bX + bW - 1;
    const bcY = bY + h * 0.022;
    const bcFrontW = w * 0.044;
    const bcSideW = w * 0.036;
    const bcH = h * 0.164;
    ctx.fillStyle = p.stoneBackLit;
    ctx.fillRect(bcX, bcY, bcFrontW, bcH);
    ctx.fillStyle = p.stoneBackShade;
    ctx.fillRect(bcX + bcFrontW - 0.5, bcY + 1, bcSideW, bcH);

    // Subtle back wing cornice + parapet
    ctx.fillStyle = p.cornice;
    ctx.fillRect(bX, bY - 1.5, bW + 1, 2.2);
    ctx.fillRect(bcX, bcY - 1.2, bcFrontW + bcSideW, 1.8);

    // Back wing windows (top arched row + 3 grid rows)
    const bCols = 3;
    for (let col = 0; col < bCols; col++) {
      const colX = bX + bW * (0.14 + col * 0.29);
      const wW = bW * 0.17;
      // Top arched window
      const scTop = BACK_WIN_SCHED[col % BACK_WIN_SCHED.length];
      drawGlowingPane(
        ctx,
        colX,
        bY + bH * 0.1,
        wW,
        bH * 0.14,
        true,
        sampleGlow(scTop, 0.8),
        scTop,
        p.glassDay,
        weather,
        phase
      );
      for (let r = 0; r < 3; r++) {
        const sc = BACK_WIN_SCHED[(3 + r * bCols + col) % BACK_WIN_SCHED.length];
        drawGlowingPane(
          ctx,
          colX,
          bY + bH * (0.31 + r * 0.2),
          wW,
          bH * 0.115,
          false,
          sampleGlow(sc, 0.8),
          sc,
          p.glassDay,
          weather,
          phase
        );
      }
    }
    // Back corner tower slit windows
    for (let r = 0; r < 3; r++) {
      const sc = BACK_WIN_SCHED[(15 + r) % BACK_WIN_SCHED.length];
      drawGlowingPane(
        ctx,
        bcX + bcFrontW * 0.28,
        bcY + bcH * (0.24 + r * 0.22),
        bcFrontW * 0.42,
        bcH * 0.125,
        false,
        sampleGlow(sc, 0.76),
        sc,
        p.glassDay,
        weather,
        phase
      );
    }
    if (snowy) {
      drawSnowCap(ctx, bX, bY - 1, bW, 2.8);
      drawSnowCap(ctx, bcX, bcY - 1, bcFrontW + bcSideW, 2.4);
    }
    ctx.restore();

    // 5. HERO FRONT WING — Iconic Fudan Jiangwan Ivory Limestone Neoclassical Hall (x: -2%..47%, y: 56%..82%)
    ctx.save();
    // 5a. Far-left slightly taller stepped turret crown (exact silhouette from photo!)
    const turX = -2;
    const turY = h * 0.562;
    const turW = w * 0.068;
    const turH = h * 0.255;
    ctx.fillStyle = p.stoneMid;
    ctx.fillRect(turX, turY, turW, turH);
    ctx.fillStyle = p.cornice;
    ctx.fillRect(turX, turY, turW, 2.4);
    if (snowy) drawSnowCap(ctx, turX, turY, turW, 3.0);

    // 5b. Main Hero Facade
    const mX = w * 0.036;
    const mY = h * 0.594;
    const mW = w * 0.345;
    const mH = h * 0.232;
    const facadeGrad = ctx.createLinearGradient(mX, mY, mX + mW * 0.15, mY + mH);
    facadeGrad.addColorStop(0, p.stoneLit);
    facadeGrad.addColorStop(0.62, p.stoneMid);
    facadeGrad.addColorStop(1, p.stoneShade);
    ctx.fillStyle = facadeGrad;
    ctx.fillRect(mX, mY, mW, mH);

    // Whisper-soft warm architectural cornice grazing wash at dusk & night (sculpts ivory neoclassical crown gently)
    if (nightWash > 0.02) {
      const washH = mH * 0.38;
      const wg = ctx.createLinearGradient(mX, mY, mX, mY + washH);
      wg.addColorStop(0, `rgba(246, 204, 146, ${(0.115 * nightWash).toFixed(3)})`);
      wg.addColorStop(0.55, `rgba(242, 190, 126, ${(0.045 * nightWash).toFixed(3)})`);
      wg.addColorStop(1, "rgba(242, 190, 126, 0)");
      ctx.fillStyle = wg;
      ctx.fillRect(mX, mY, mW, washH);
    }

    // Subtle limestone horizontal floor stringcourses & vertical pilasters
    ctx.strokeStyle = phase === "night" ? "rgba(120, 142, 176, 0.14)" : "rgba(120, 102, 82, 0.18)";
    ctx.lineWidth = 0.8;
    [0.06, 0.255, 0.45, 0.645, 0.835].forEach((f) => {
      const ly = mY + mH * f;
      ctx.beginPath();
      ctx.moveTo(mX, ly);
      ctx.lineTo(mX + mW, ly);
      ctx.stroke();
    });
    for (let b = 0; b <= 5; b++) {
      const lx = mX + (mW / 5) * b;
      ctx.beginPath();
      ctx.moveTo(lx, mY + 2);
      ctx.lineTo(lx, mY + mH);
      ctx.stroke();
    }

    // Classical Roof Cornice + Delicate White Parapet Crest Dentils (exact signature of photo!)
    ctx.fillStyle = p.cornice;
    ctx.fillRect(mX - 1, mY - 1.5, mW + 2, 3.0);
    const crestCount = 15;
    for (let i = 0; i < crestCount; i++) {
      const cx = mX + 3 + (i / (crestCount - 1)) * (mW - 6);
      ctx.beginPath();
      ctx.arc(cx, mY - 2.3, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hero Facade Windows: 4 Arched Top Bays + 1 Circular Oculus Bay + 3 Lower Grid Stories
    const bayW = mW / 5;
    let totalLitEnergy = 0;
    for (let bay = 0; bay < 5; bay++) {
      const bx = mX + bay * bayW;
      const topWinW = bayW * 0.64;
      const topWinH = mH * 0.135;
      const scTop = FRONT_WIN_SCHED[bay];
      const topGlow = sampleGlow(scTop, 1);
      totalLitEnergy += topGlow;

      if (bay === 4) {
        // Signature circular oculus (牛眼圆窗) on right bay top floor with silky radial bloom!
        const ox = bx + bayW * 0.5;
        const oy = mY + mH * 0.15;
        const or = Math.max(2.4, bayW * 0.2);
        drawGlowingOculus(ctx, ox, oy, or, topGlow, scTop, p.glassDay, weather, phase);
      } else {
        drawGlowingPane(
          ctx,
          bx + (bayW - topWinW) * 0.5,
          mY + mH * 0.088,
          topWinW,
          topWinH,
          true,
          topGlow,
          scTop,
          p.glassDay,
          weather,
          phase
        );
      }

      // 3 lower stories with paired classic rectangular panes
      for (let row = 0; row < 3; row++) {
        const sc = FRONT_WIN_SCHED[5 + row * 5 + bay];
        const glow = sampleGlow(sc, 1);
        totalLitEnergy += glow;
        const wy = mY + mH * (0.295 + row * 0.195);
        const wh = mH * 0.11;
        const subW = bayW * 0.28;
        drawGlowingPane(ctx, bx + bayW * 0.16, wy, subW, wh, false, glow, sc, p.glassDay, weather, phase);
        drawGlowingPane(ctx, bx + bayW * 0.55, wy, subW, wh, false, glow, sc, p.glassDay, weather, phase);
      }
    }

    // 5c. Projecting Corner Pavilion Tower (x: 37.5%..47.5%, y: 62.5%..82.5%) — Crisp 3D Shadow Side!
    const cpX = mX + mW - 1.5;
    const cpY = h * 0.625;
    const cpFrontW = w * 0.054;
    const cpSideW = w * 0.044;
    const cpH = h * 0.20;

    // Lit front face of corner pavilion
    const cpGrad = ctx.createLinearGradient(cpX, cpY, cpX, cpY + cpH);
    cpGrad.addColorStop(0, p.stoneLit);
    cpGrad.addColorStop(1, p.stoneMid);
    ctx.fillStyle = cpGrad;
    ctx.fillRect(cpX, cpY, cpFrontW, cpH);

    // Subtle warm crown grazing on corner pavilion too
    if (nightWash > 0.02) {
      const cwg = ctx.createLinearGradient(cpX, cpY, cpX, cpY + cpH * 0.36);
      cwg.addColorStop(0, `rgba(246, 204, 146, ${(0.095 * nightWash).toFixed(3)})`);
      cwg.addColorStop(1, "rgba(246, 204, 146, 0)");
      ctx.fillStyle = cwg;
      ctx.fillRect(cpX, cpY, cpFrontW, cpH * 0.36);
    }

    // Shaded angled side face of corner pavilion
    const cpSideGrad = ctx.createLinearGradient(cpX + cpFrontW, cpY, cpX + cpFrontW + cpSideW, cpY + cpH);
    cpSideGrad.addColorStop(0, p.stoneShade);
    cpSideGrad.addColorStop(1, phase === "night" ? "#11161F" : p.stoneBackShade);
    ctx.fillStyle = cpSideGrad;
    ctx.beginPath();
    ctx.moveTo(cpX + cpFrontW - 0.5, cpY);
    ctx.lineTo(cpX + cpFrontW + cpSideW, cpY + 3.5);
    ctx.lineTo(cpX + cpFrontW + cpSideW, cpY + cpH);
    ctx.lineTo(cpX + cpFrontW - 0.5, cpY + cpH);
    ctx.closePath();
    ctx.fill();

    // Corner pavilion cornice
    ctx.fillStyle = p.cornice;
    ctx.fillRect(cpX - 0.5, cpY - 1.5, cpFrontW + 1.5, 2.5);
    ctx.fillStyle = p.stoneShade;
    ctx.fillRect(cpX + cpFrontW, cpY + 0.5, cpSideW, 2.2);

    // Corner pavilion top oculus & slender vertical windows
    const ocGlow = sampleGlow(CORNER_WIN_SCHED[0], 1);
    totalLitEnergy += ocGlow;
    drawGlowingOculus(
      ctx,
      cpX + cpFrontW * 0.5,
      cpY + cpH * 0.13,
      Math.max(2, cpFrontW * 0.17),
      ocGlow,
      CORNER_WIN_SCHED[0],
      p.glassDay,
      weather,
      phase
    );

    for (let r = 0; r < 3; r++) {
      const scF = CORNER_WIN_SCHED[1 + r];
      const gF = sampleGlow(scF, 1);
      totalLitEnergy += gF;
      const wy = cpY + cpH * (0.26 + r * 0.21);
      const wh = cpH * 0.135;
      drawGlowingPane(ctx, cpX + cpFrontW * 0.18, wy, cpFrontW * 0.24, wh, false, gF, scF, p.glassDay, weather, phase);
      drawGlowingPane(ctx, cpX + cpFrontW * 0.56, wy, cpFrontW * 0.24, wh, false, gF, scF, p.glassDay, weather, phase);

      const scS = CORNER_WIN_SCHED[5 + r];
      const gS = sampleGlow(scS, 0.72);
      drawGlowingPane(ctx, cpX + cpFrontW + cpSideW * 0.34, wy + 2, cpSideW * 0.26, wh, false, gS, scS, p.glassDay, weather, phase);
    }

    if (snowy) {
      drawSnowCap(ctx, mX - 1, mY - 2, mW + 2, 3.4);
      drawSnowCap(ctx, cpX - 0.5, cpY - 1.5, cpFrontW + cpSideW + 0.5, 3.0);
    }
    ctx.restore();

    // 6. Lower-Right Terracotta Brick Courtyard Pavilion (exact signature of lower-right in photo!)
    ctx.save();
    const brX = w * 0.815;
    const brY = h * 0.768;
    const brW = w * 0.2;
    const brH = h * 0.095;
    // Tiny rooftop mechanical box silhouette
    ctx.fillStyle = p.stoneMid;
    ctx.fillRect(brX + brW * 0.26, brY - 4.5, brW * 0.26, 5);
    ctx.fillStyle = p.brickLit;
    ctx.fillRect(brX, brY, brW, brH);
    ctx.fillStyle = p.brickTop;
    ctx.fillRect(brX - 1, brY, brW + 2, 3);
    // Subtle recessed courtyard windows balancing the lower-right silhouette at dusk/night
    for (let col = 0; col < 3; col++) {
      const scP = PAVILION_WIN_SCHED[col];
      const gP = sampleGlow(scP, 0.78);
      drawGlowingPane(
        ctx,
        brX + brW * (0.14 + col * 0.28),
        brY + brH * 0.28,
        brW * 0.16,
        brH * 0.22,
        false,
        gP,
        scP,
        p.glassDay,
        weather,
        phase
      );
    }
    if (snowy) drawSnowCap(ctx, brX - 1, brY, brW + 2, 2.8);
    ctx.restore();

    // 7. Foreground Lush Camphor & Seasonal Mixed Canopy Sea (Continuous Organic Watercolor Tapestry)
    const canopyBreath = reducedMotion ? 0 : Math.sin(t * 0.85) * (weather === "rain" ? 2.0 : 0.65);

    ctx.save();
    // 7a. Continuous undulating organic woodland base silhouette (eliminates uniform ball gaps!)
    const baseGrad = ctx.createLinearGradient(0, h * 0.78, 0, h);
    baseGrad.addColorStop(0, p.camphorMid);
    baseGrad.addColorStop(0.55, p.camphorDeep);
    baseGrad.addColorStop(1, phase === "night" ? "#070B0D" : p.camphorDeep);
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.moveTo(-4, h + 4);
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const nx = i / steps;
      const organicContour =
        0.795 +
        Math.sin(nx * 7.8 + 0.6) * 0.014 +
        Math.sin(nx * 16.4 + 2.1) * 0.008 +
        Math.sin(nx * 37.0 + 0.9) * 0.0045 +
        Math.cos(nx * 63.0 + 1.4) * 0.0028 +
        (nx > 0.78 ? 0.022 : 0);
      ctx.lineTo(nx * w, organicContour * h);
    }
    ctx.lineTo(w + 4, h + 4);
    ctx.closePath();
    ctx.fill();

    // 7b. 135 Varied Mottled Painterly Foliage Brushstrokes (Shadow Crevices + Mid Crowns + Accent Trees)
    for (let i = 0; i < CAMPHOR_DABS.length; i++) {
      const d = CAMPHOR_DABS[i];
      const cx = d.x * w + canopyBreath * (0.25 + (1 - d.depth) * 0.55);
      const cy = d.y * h;
      const rx = (0.026 + d.sizeScale * 0.024) * w;
      const ry = (0.012 + d.sizeScale * 0.011) * h;

      let fillCol = p.camphorMid;
      let alpha = 0.72;
      if (d.isAccentZone) {
        fillCol = d.tonePick > 0.45 ? p.accentHi : p.accentCol;
        alpha = phase === "night" ? 0.48 : 0.84;
      } else if (d.tonePick < 0.34) {
        fillCol = p.camphorDeep;
        alpha = 0.56 + d.depth * 0.25;
      } else if (d.tonePick > 0.72 && d.depth < 0.72) {
        fillCol = p.camphorHi;
        alpha = phase === "night" ? 0.38 : 0.64 - d.depth * 0.24;
      } else {
        fillCol = p.camphorMid;
        alpha = 0.68;
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(d.rot);
      ctx.globalAlpha = Math.max(0.18, Math.min(0.92, alpha));
      ctx.fillStyle = fillCol;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Natural feathered snow drifts settling unevenly on upper winter treetop foliage
      if (snowy && d.isSnowCrest) {
        ctx.save();
        ctx.translate(cx, cy - ry * 0.36);
        ctx.rotate(d.rot * 0.5);
        ctx.globalAlpha = 0.42 + (1 - d.depth) * 0.36;
        ctx.fillStyle = "#F2F6FA";
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 0.72, ry * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 7c. Delicate Sunlit Leaf-Tip Highlight Flecks (soft impressionist watercolor sparkle)
    if (phase !== "night") {
      const fleckAlpha = weather === "clear" ? 0.46 : weather === "snow" ? 0.28 : 0.22;
      for (const fl of CANOPY_SUN_FLECKS) {
        ctx.fillStyle = fl.accent ? p.accentHi : p.camphorHi;
        ctx.globalAlpha = fleckAlpha;
        ctx.beginPath();
        ctx.ellipse(fl.x * w + canopyBreath * 0.4, fl.y * h, fl.r * w * 1.15, fl.r * h * 0.55, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 7d. Whisper-soft warm window bounce kissing the upper camphor tree crowns below the lit hall
    if (nightWash > 0.02 && totalLitEnergy > 0.25) {
      const spillAlpha = Math.min(0.135, totalLitEnergy * 0.011 * nightWash);
      const sg = ctx.createRadialGradient(w * 0.25, h * 0.805, 4, w * 0.25, h * 0.825, w * 0.34);
      sg.addColorStop(0, `rgba(255, 206, 134, ${spillAlpha.toFixed(3)})`);
      sg.addColorStop(0.55, `rgba(248, 188, 114, ${(spillAlpha * 0.42).toFixed(3)})`);
      sg.addColorStop(1, "rgba(248, 188, 114, 0)");
      ctx.globalAlpha = 1;
      ctx.fillStyle = sg;
      ctx.fillRect(0, h * 0.76, w * 0.68, h * 0.2);
    }
    ctx.restore();

    // Soft foreground mist veil when foggy/rainy
    if (misty) {
      drawSoftMistBand(ctx, w, h, 0.74, 0.16, mistRgb, weather === "cloudy" ? 0.24 : 0.18, -Math.sin(t * 0.2) * 5);
    }
  }

  register({
    id: "campus_jiangwan",
    name: "我的校园窗景（朝北 · 实拍重绘）",
    shortName: "校园北窗",
    cardTitle: "我的校园窗景",
    cardSub: "朝北 · 复旦江湾",
    category: "heritage",
    geo: { lat: 31.336, lon: 121.503, city: "上海" },
    swatchColors: ["#7CA2BE", "#D8CFC0", "#556A42"],
    facingAzDeg: 0,
    facingLabel: "朝北",
    subtitle: "朝北窗 · 象牙白双翼楼 · 无直射日光，偶见北天明月",
    showFramingBranches: "subtle",
    windowOptics: {
      facingAzDeg: 0,
      halfFovXDeg: 68,
      minAltDeg: 11,      // Sun never clears northern campus roofline in Northern mid-latitudes
      moonMinAltDeg: 8.5, // Occasional high-northern-declination Moon peeks above roofline!
      maxAltDeg: 66,
      skyBottomY: 0.62,
      skyTopY: 0.11,
      allowDirectSun: "auto" // Northern Hemisphere: no direct sun; Southern Hemisphere: north faces equator!
    },
    getSkyPalette(phase, weather, season) {
      const gloomy = weather === "rain" || weather === "cloudy";
      if (phase === "night") {
        return gloomy
          ? ["#0B1018", "#151E2A", "#222B35", "#2B343E"]
          : ["#09101E", "#132036", "#1F3047", "#2B3C52"];
      }
      if (phase === "dusk") {
        return gloomy
          ? ["#31394A", "#565462", "#7C6E6D", "#9B877E"]
          : ["#344564", "#7C5B6A", "#CF885F", "#F2C58E"];
      }
      if (weather === "snow") {
        return ["#8898A6", "#AEBBC5", "#D2D9DE", "#E4E8EA"];
      }
      if (gloomy) {
        return ["#677986", "#8A9AA4", "#AEB9BE", "#CBD1D2"];
      }
      if (phase === "morning") {
        return ["#7BA3C0", "#ACC7D8", "#D9D6CA", "#EEE5D5"];
      }
      // Clear afternoon: faithful airy Jiangwan cerulean sky with subtle seasonal warmth
      if (season === "summer") {
        return ["#5D8EB9", "#8AB4D4", "#BDD3DF", "#E0E4E2"];
      }
      if (season === "spring") {
        return ["#6E9BC0", "#9BC0D8", "#CEDAD9", "#EAE5DA"];
      }
      return ["#6D94B4", "#9AB6C9", "#C8D0D1", "#E4DED0"];
    },
    drawLandscape: drawCampusJiangwanScene
  });

  /* ============================================================================
     SCENE 2: CLASSIC JIANGNAN COURTYARD & INK-WASH MOUNTAINS (经典江南远山 · 朝南窗)
     ============================================================================ */
  register({
    id: "courtyard_hills",
    name: "江南庭院 · 水墨远山（朝南）",
    shortName: "江南南窗",
    cardTitle: "江南庭院远山",
    cardSub: "朝南 · 水墨飞檐",
    category: "nature",
    geo: { lat: 31.2989, lon: 120.5853, city: "苏州" },
    swatchColors: ["#B8CCD4", "#7C9288", "#4B604C"],
    facingAzDeg: 180,
    facingLabel: "朝南",
    subtitle: "朝南窗 · 三层青黛远山 · 观日月真实东升西落",
    showFramingBranches: "full",
    windowOptics: {
      facingAzDeg: 180,
      halfFovXDeg: 76,
      minAltDeg: 4,
      moonMinAltDeg: 4.5,
      maxAltDeg: 84,
      skyBottomY: 0.68,
      skyTopY: 0.11,
      allowDirectSun: true
    },
    getSkyPalette: null, // Uses Atelier's classic warm sky palette
    drawLandscape(ctx, env) {
      const { w, h, t, phase, weather, season, nightHr, drawRidge, nightLights } = env;
      const snowy = weather === "snow";
      const misty = weather === "rain" || weather === "cloudy" || snowy;

      if (phase === "night") {
        drawRidge(0.66, 0.045, 1.2, "#1C2735", "#141D28", 0);
        drawRidge(0.75, 0.04, 3.7, "#131C26", "#0D131B", 0.008);
        drawRidge(0.86, 0.03, 6.1, "#0C1117", "#080B10", 0.012);
      } else if (phase === "dusk") {
        drawRidge(0.66, 0.045, 1.2, "rgba(120, 92, 96, 0.72)", "rgba(88, 66, 70, 0.85)", 0);
        drawRidge(0.75, 0.04, 3.7, "rgba(74, 54, 54, 0.85)", "rgba(48, 36, 36, 0.94)", 0.008);
        drawRidge(0.86, 0.03, 6.1, "rgba(44, 32, 28, 0.92)", "rgba(28, 20, 18, 0.98)", 0.012);
      } else if (season === "autumn" && !misty) {
        drawRidge(0.66, 0.045, 1.2, "rgba(156, 146, 138, 0.64)", "rgba(132, 118, 108, 0.78)", 0);
        drawRidge(0.75, 0.04, 3.7, "rgba(124, 96, 72, 0.80)", "rgba(96, 72, 54, 0.88)", 0.008);
        drawRidge(0.86, 0.03, 6.1, "rgba(88, 64, 44, 0.88)", "rgba(58, 42, 30, 0.95)", 0.012);
      } else if (season === "spring" && !misty) {
        drawRidge(0.66, 0.045, 1.2, "rgba(142, 166, 158, 0.62)", "rgba(116, 144, 132, 0.76)", 0);
        drawRidge(0.75, 0.04, 3.7, "rgba(92, 122, 98, 0.78)", "rgba(68, 96, 74, 0.88)", 0.008);
        drawRidge(0.86, 0.03, 6.1, "rgba(58, 84, 58, 0.85)", "rgba(40, 62, 42, 0.95)", 0.012);
      } else {
        drawRidge(0.66, 0.045, 1.2, misty ? "rgba(130, 146, 152, 0.66)" : "rgba(148, 162, 166, 0.62)", misty ? "rgba(112, 128, 134, 0.78)" : "rgba(128, 144, 142, 0.76)", 0);
        drawRidge(0.75, 0.04, 3.7, misty ? "rgba(92, 108, 108, 0.78)" : "rgba(104, 118, 108, 0.78)", misty ? "rgba(72, 86, 86, 0.88)" : "rgba(82, 96, 86, 0.88)", 0.008);
        drawRidge(0.86, 0.03, 6.1, misty ? "rgba(56, 68, 66, 0.86)" : "rgba(66, 78, 66, 0.84)", misty ? "rgba(40, 48, 46, 0.95)" : "rgba(48, 56, 46, 0.95)", 0.012);
      }

      // Rolling valley mist
      const mistOpacity = weather === "cloudy" || weather === "rain" ? 0.34 : phase === "morning" ? 0.24 : snowy ? 0.28 : 0.11;
      const mistCol = phase === "night" ? "160, 178, 204" : phase === "dusk" ? "238, 198, 166" : "242, 240, 234";
      drawSoftMistBand(ctx, w, h, 0.58, 0.24, mistCol, mistOpacity, Math.sin(t * 0.22) * w * 0.024);

      // Distant warm village/campus night lights (all turn off cleanly at 00:00 midnight Beijing time!)
      const villageLightsFactor = getOutdoorLightsFactor(phase, nightHr);
      if (villageLightsFactor > 0.005) {
        const lampStrength = (phase === "night" ? 0.85 : 0.42) * villageLightsFactor;
        for (const nl of nightLights) {
          let curfewFade = 1;
          if (phase === "night" && nightHr >= 21.5) {
            const cappedCurfew = Math.min(23.85, Number(nl.curfew) || 23.3);
            const diff = nightHr - cappedCurfew;
            if (diff > 0.35) curfewFade = 0;
            else if (diff > 0) curfewFade = Math.max(0, 1 - diff / 0.35);
          }
          if (curfewFade <= 0.01) continue;
          const glow = (0.65 + 0.35 * Math.sin(t * 1.1 + nl.phase)) * curfewFade;
          const lx = nl.x * w;
          const ly = nl.y * h;
          const rg = ctx.createRadialGradient(lx, ly, 0.2, lx, ly, nl.r * 3.1);
          rg.addColorStop(0, `rgba(${nl.hue}, ${(0.88 * glow * lampStrength).toFixed(3)})`);
          rg.addColorStop(0.45, `rgba(${nl.hue}, ${(0.28 * glow * lampStrength).toFixed(3)})`);
          rg.addColorStop(1, `rgba(${nl.hue}, 0)`);
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(lx, ly, nl.r * 3.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  });

  window.StudyWindowScenes = {
    register,
    list: () => [...registry.values()],
    getActiveScene,
    getActiveSceneId: () => getActiveScene()?.id || "campus_jiangwan",
    setScene,
    getSeasonMode: () => seasonMode,
    setSeasonMode,
    resolveEffectiveSeason,
    getSeasonStatusText,
    updateGeoLocation,
    getGeoState: () => ({ ...geoState }),
    SEASON_LABELS,
    SEASON_FULL_LABELS,
    helpers: {
      seededRand,
      drawSoftMistBand,
      createWindowSchedule,
      getOutdoorLightsFactor,
      evalWindowGlow,
      drawGlowingPane,
      drawGlowingOculus,
      drawSnowCap
    }
  };
})();
