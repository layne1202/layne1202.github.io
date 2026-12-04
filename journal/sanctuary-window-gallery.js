/**
 * Sanctuary Window Gallery — Part 1: Shared Photorealistic Gouache Toolkit + 5 East-Asian & Silk-Road Vistas
 * Matching the photographic elevation, 3D lit/shadow planes, atmospheric perspective,
 * painterly foliage tapestries, and 00:00 Beijing-time lights-out craft of `campus_jiangwan`.
 *
 * Registers:
 *  1. kyoto_pagoda      — 京都东山 · 五重塔 (Japan, Heritage)
 *  2. westlake_leifeng  — 杭州西湖 · 雷峰残照 (China, Heritage)
 *  3. guilin_lijiang    — 桂林漓江 · 烟雨峰林 (China, Nature)
 *  4. fuji_kawaguchi    — 富士河口 · 逆富士影 (Japan, Nature)
 *  5. dunhuang_desert   — 大漠敦煌 · 月牙鸣沙 (China, Heritage)
 */
(function () {
  "use strict";

  const api = window.StudyWindowScenes;
  if (!api || !api.register || !api.helpers) return;

  const {
    seededRand,
    drawSoftMistBand,
    createWindowSchedule,
    getOutdoorLightsFactor,
    evalWindowGlow,
    drawGlowingPane,
    drawSnowCap
  } = api.helpers;

  /* ============================================================================
     SHARED PHOTOREALISTIC GOUACHE, ARCHITECTURE & OPTICS TOOLKIT
     ============================================================================ */
  const washStates = new Map();

  // Smooth outdoor lighting factor honoring 00:00 Beijing-time midnight curfew!
  function smoothNightLights(key, phase, nightHr, dt, reducedMotion) {
    const target = getOutdoorLightsFactor
      ? getOutdoorLightsFactor(phase, nightHr)
      : phase === "night"
        ? Number(nightHr) >= 24
          ? 0
          : 1
        : phase === "dusk"
          ? 0.54
          : 0;
    const nowMs = Date.now();
    const isPostMidnight = phase === "night" && Number(nightHr) >= 24.0;
    let st = washStates.get(key);
    if (!st) {
      st = { val: target, lastMs: nowMs };
      washStates.set(key, st);
      return st.val;
    }
    const wallDt = st.lastMs ? (nowMs - st.lastMs) * 0.001 : Number(dt) || 0.016;
    st.lastMs = nowMs;
    if (reducedMotion) {
      st.val = target;
      return st.val;
    }
    const safeDt = Math.max(0.008, Math.min(0.4, wallDt > 0 ? wallDt : Number(dt) || 0.016));
    const rate = isPostMidnight && target === 0 ? 5.8 : target === 0 ? 3.2 : 1.8;
    st.val += (target - st.val) * (1 - Math.exp(-safeDt * rate));
    if (Math.abs(target - st.val) < 0.008) st.val = target;
    return st.val;
  }

  // Cozy village/machiya/chalet window schedule — staggered curfews that ALL extinguish cleanly by 00:00!
  function createCozyWindowSchedule(seedOffset, count, litRatio = 0.78) {
    const base = createWindowSchedule(seedOffset, count);
    base.forEach((sc, idx) => {
      const r = seededRand(idx * 23.17 + seedOffset * 9.7 + 1.3);
      if (r < litRatio || idx === 0) {
        sc.isEveningLit = true;
        sc.isNightOwl = r < litRatio * 0.78 || idx === 0;
        sc.isEarlyLit = r < litRatio * 0.65 || idx === 0;
        // Stagger curfews smoothly across 22:30 -> 23:55 so rooms go dark before midnight 00:00
        sc.curfew = 22.5 + seededRand(idx * 17.3 + seedOffset) * 1.35;
        sc.maxIntensity = Math.max(0.72, Math.min(0.94, 0.72 + seededRand(idx * 7.1 + seedOffset) * 0.22));
        sc.onsetDelay = 0.05 + seededRand(idx * 13.7 + seedOffset) * 0.55;
      }
    });
    return base;
  }

  function makeRealisticSky(phase, weather, dayTop, dayMid, dayLow, dayHor, duskPal, nightPal) {
    const gloomy = weather === "rain" || weather === "cloudy";
    if (phase === "night") {
      return gloomy ? ["#0A1019", "#131C29", "#1F2937", "#2B3645"] : nightPal;
    }
    if (phase === "dusk") {
      return gloomy ? ["#363F4F", "#5B5B69", "#857676", "#A7948A"] : duskPal;
    }
    if (weather === "snow") {
      return ["#7D8FA0", "#A6B5C2", "#CCD5DD", "#E4E9EE"];
    }
    if (weather === "rain") {
      return ["#516372", "#728593", "#98A7B1", "#BCC6CA"];
    }
    if (weather === "cloudy") {
      return ["#6C8090", "#93A4B0", "#B9C5CC", "#D7DFE2"];
    }
    if (phase === "morning") {
      return [dayTop, dayMid, "#DFD9CC", "#F3E8D7"];
    }
    return [dayTop, dayMid, dayLow, dayHor];
  }

  // Precompute rich impressionist foliage dab bank (just like campus_jiangwan's 135-dab camphor tapestry!)
  function precomputeFoliageDabs(count, xMin, xMax, yMin, yMax, seedBase, accentZoneFn) {
    const dabs = [];
    for (let i = 0; i < count; i++) {
      const s = seedBase + i * 7.31;
      const depth = seededRand(s + 1.1); // 0 = upper lit crest, 1 = lower deep woodland
      const x = xMin + seededRand(s + 2.3) * (xMax - xMin);
      const y = yMin + Math.pow(depth, 0.85) * (yMax - yMin);
      dabs.push({
        x,
        y,
        depth,
        size: 0.55 + seededRand(s + 3.7) * 0.85,
        rot: (seededRand(s + 4.9) - 0.5) * 0.9,
        tone: seededRand(s + 6.1),
        accent: accentZoneFn ? accentZoneFn(x, y, seededRand(s + 8.3)) : false,
        snowCrest: depth < 0.42 && seededRand(s + 9.7) > 0.34
      });
    }
    dabs.sort((a, b) => a.y - b.y);
    return dabs;
  }

  function drawPainterlyFoliageDabs(ctx, dabs, w, h, cols, sway, snowy, phase) {
    ctx.save();
    for (let i = 0; i < dabs.length; i++) {
      const d = dabs[i];
      const cx = d.x * w + sway * (0.2 + (1 - d.depth) * 0.55);
      const cy = d.y * h;
      const rx = (0.02 + d.size * 0.022) * w;
      const ry = (0.01 + d.size * 0.011) * h;

      let fill = cols.mid;
      let alpha = 0.72;
      if (d.accent && cols.accent) {
        fill = d.tone > 0.5 ? cols.accentHi || cols.accent : cols.accent;
        alpha = phase === "night" ? 0.52 : 0.86;
      } else if (d.tone < 0.34) {
        fill = cols.deep;
        alpha = 0.62 + d.depth * 0.24;
      } else if (d.tone > 0.72 && d.depth < 0.68) {
        fill = cols.hi;
        alpha = phase === "night" ? 0.36 : 0.66 - d.depth * 0.22;
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(d.rot);
      ctx.globalAlpha = Math.max(0.2, Math.min(0.94, alpha));
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (snowy && d.snowCrest) {
        ctx.save();
        ctx.translate(cx, cy - ry * 0.36);
        ctx.rotate(d.rot * 0.45);
        ctx.globalAlpha = 0.45 + (1 - d.depth) * 0.34;
        ctx.fillStyle = "#F0F5FA";
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 0.72, ry * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // Physically grounded Fresnel water surface with perspective-foreshortened shimmer & rain ripples
  function drawRealisticWater(ctx, w, h, yTopFrac, yBotFrac, pal, t, phase, weather, reducedMotion) {
    const y0 = h * yTopFrac;
    const y1 = h * yBotFrac;
    const wh = Math.max(4, y1 - y0);

    ctx.save();
    const wg = ctx.createLinearGradient(0, y0, 0, y1);
    wg.addColorStop(0, pal.horizon);
    wg.addColorStop(0.26, pal.mid);
    wg.addColorStop(0.72, pal.deep);
    wg.addColorStop(1, pal.near || pal.deep);
    ctx.fillStyle = wg;
    ctx.fillRect(0, y0, w, wh + 2);

    // Horizon shoreline soft darkening edge
    const edgeG = ctx.createLinearGradient(0, y0, 0, y0 + Math.min(18, wh * 0.16));
    edgeG.addColorStop(0, phase === "night" ? "rgba(6, 10, 16, 0.38)" : "rgba(38, 48, 54, 0.22)");
    edgeG.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = edgeG;
    ctx.fillRect(0, y0, w, Math.min(18, wh * 0.16));

    // Perspective-foreshortened horizontal water micro-glints (thin near horizon, wider in foreground)
    const rippleCol = pal.glintRgb || (phase === "night" ? "178, 206, 232" : phase === "dusk" ? "252, 208, 166" : "248, 250, 252");
    const lines = 26;
    for (let i = 0; i < lines; i++) {
      const f = Math.pow((i + 0.5) / lines, 1.45);
      const ry = y0 + f * wh;
      const drift = reducedMotion ? 0 : Math.sin(t * (0.9 + f * 0.8) + i * 2.1) * (2.5 + f * 6.5);
      const rx = (0.06 + seededRand(i * 19.3 + 5.1) * 0.88) * w + drift;
      const rw = (4 + seededRand(i * 11.7 + 2.2) * 14) * (0.45 + f * 1.25);
      const a = (weather === "clear" ? 0.22 : 0.12) * (1 - f * 0.42) * (0.55 + 0.45 * Math.sin(t * 1.8 + i * 3.1));
      ctx.fillStyle = `rgba(${rippleCol}, ${a.toFixed(3)})`;
      ctx.fillRect(rx - rw * 0.5, ry, rw, 0.65 + f * 0.65);
    }

    if (weather === "rain") {
      drawRainWaterRipples(ctx, w, h, yTopFrac, yBotFrac, t, phase, reducedMotion);
    }
    ctx.restore();
  }

  function drawWaterShimmer(ctx, cx, yStart, length, baseWidth, rgbStr, alpha, t, seed = 1) {
    if (alpha <= 0.01 || length <= 2) return;
    ctx.save();
    const bands = Math.max(6, Math.min(20, Math.round(length / 4.8)));
    for (let i = 0; i < bands; i++) {
      const f = i / bands;
      const y = yStart + f * length;
      const sway = Math.sin(t * 2.0 + i * 1.15 + seed) * (1.0 + f * 3.2);
      const bw = Math.max(1.1, baseWidth * (1 - f * 0.46) * (0.72 + 0.36 * Math.sin(t * 2.8 + i * 1.9 + seed)));
      const a = alpha * Math.pow(1 - f, 1.2) * (0.76 + 0.24 * Math.cos(t * 1.6 + i));
      ctx.fillStyle = `rgba(${rgbStr}, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(cx + sway, y, bw, Math.max(0.75, 1.15 + f * 0.8), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRainWaterRipples(ctx, w, h, waterTopFrac, waterBotFrac, t, phase, reducedMotion) {
    if (reducedMotion) return;
    ctx.save();
    const col = phase === "night" ? "188, 212, 236" : "242, 248, 252";
    for (let i = 0; i < 8; i++) {
      const cycle = ((t * 0.72 + seededRand(i * 19.7 + 4.1) * 5) % 1.45) / 1.45;
      const rx = (0.08 + seededRand(i * 31.3 + Math.floor(t * 0.5 + i)) * 0.84) * w;
      const ry = (waterTopFrac + 0.03 + seededRand(i * 47.1 + 2.2) * Math.max(0.04, waterBotFrac - waterTopFrac - 0.05)) * h;
      const rad = 2.4 + cycle * 11;
      const alpha = (1 - cycle) * (phase === "night" ? 0.26 : 0.34);
      ctx.strokeStyle = `rgba(${col}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.ellipse(rx, ry, rad, rad * 0.26, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWarmLantern(ctx, x, y, r, glow, tint = "255, 194, 110", core = "255, 244, 212", weather = "clear") {
    if (glow <= 0.015) return;
    ctx.save();
    const haloMul = weather === "rain" ? 5.2 : weather === "cloudy" ? 4.4 : 3.7;
    const haloR = r * haloMul;
    const rg = ctx.createRadialGradient(x, y, r * 0.18, x, y, haloR);
    rg.addColorStop(0, `rgba(${tint}, ${(glow * 0.44).toFixed(3)})`);
    rg.addColorStop(0.45, `rgba(${tint}, ${(glow * 0.14).toFixed(3)})`);
    rg.addColorStop(1, `rgba(${tint}, 0)`);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, haloR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(${core}, ${Math.min(0.95, glow * 0.95).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 1.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Authentic East-Asian curved ceramic-tile roof with individual vertical tile ribs (`瓦垄`) & deep under-eave shadow
  function drawCurvedTileRoof(ctx, cx, yTop, topW, botW, rh, tipLift, litCol, shadeCol, ribCol, snowy) {
    ctx.save();
    const g = ctx.createLinearGradient(cx - botW * 0.5, yTop, cx + botW * 0.5, yTop + rh);
    g.addColorStop(0, litCol);
    g.addColorStop(0.55, shadeCol);
    g.addColorStop(1, shadeCol);
    ctx.fillStyle = g;

    ctx.beginPath();
    ctx.moveTo(cx - topW * 0.5, yTop);
    ctx.lineTo(cx + topW * 0.5, yTop);
    ctx.quadraticCurveTo(cx + botW * 0.34, yTop + rh * 0.84, cx + botW * 0.54, yTop + rh - tipLift);
    ctx.lineTo(cx + botW * 0.46, yTop + rh + 1.2);
    ctx.lineTo(cx - botW * 0.46, yTop + rh + 1.2);
    ctx.lineTo(cx - botW * 0.54, yTop + rh - tipLift);
    ctx.quadraticCurveTo(cx - botW * 0.34, yTop + rh * 0.84, cx - topW * 0.5, yTop);
    ctx.closePath();
    ctx.fill();

    // Subtle vertical tile-rib courses (瓦垄)
    const ribs = Math.max(5, Math.min(13, Math.round(botW / 5.2)));
    ctx.strokeStyle = ribCol;
    ctx.lineWidth = 0.6;
    for (let i = 1; i < ribs; i++) {
      const f = i / ribs - 0.5;
      ctx.beginPath();
      ctx.moveTo(cx + f * topW * 0.94, yTop + 0.8);
      ctx.lineTo(cx + f * botW * 0.9, yTop + rh + 0.5);
      ctx.stroke();
    }

    // Crisp horizontal ridge cap + dark bracket soffit line underneath eaves
    ctx.fillStyle = litCol;
    ctx.fillRect(cx - topW * 0.52, yTop - 1.1, topW * 1.04, 1.6);
    ctx.fillStyle = "rgba(10, 8, 6, 0.42)";
    ctx.fillRect(cx - botW * 0.43, yTop + rh + 0.8, botW * 0.86, 1.8);

    if (snowy) {
      ctx.fillStyle = "rgba(244, 248, 252, 0.84)";
      ctx.beginPath();
      ctx.moveTo(cx - topW * 0.5, yTop - 0.6);
      ctx.lineTo(cx + topW * 0.5, yTop - 0.6);
      ctx.quadraticCurveTo(cx + botW * 0.34, yTop + rh * 0.52, cx + botW * 0.48, yTop + rh * 0.62);
      ctx.lineTo(cx - botW * 0.48, yTop + rh * 0.62);
      ctx.quadraticCurveTo(cx - botW * 0.34, yTop + rh * 0.52, cx - topW * 0.5, yTop - 0.6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Painterly tiered spruce/cedar tree (reusable across Kyoto, Alps, Norway, Fuji)
  function drawSpruce(ctx, tx, by, th, tw, colTop, colBot, snowAmt = 0, sway = 0) {
    const g = ctx.createLinearGradient(tx - tw * 0.4, by - th, tx + tw * 0.4, by);
    g.addColorStop(0, colTop);
    g.addColorStop(1, colBot);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(tx + sway, by - th);
    ctx.lineTo(tx - tw * 0.24 + sway * 0.74, by - th * 0.72);
    ctx.lineTo(tx - tw * 0.14 + sway * 0.64, by - th * 0.68);
    ctx.lineTo(tx - tw * 0.42 + sway * 0.42, by - th * 0.42);
    ctx.lineTo(tx - tw * 0.26 + sway * 0.32, by - th * 0.37);
    ctx.lineTo(tx - tw * 0.56 + sway * 0.1, by - th * 0.1);
    ctx.lineTo(tx - tw * 0.52, by);
    ctx.lineTo(tx + tw * 0.52, by);
    ctx.lineTo(tx + tw * 0.56 + sway * 0.1, by - th * 0.1);
    ctx.lineTo(tx + tw * 0.26 + sway * 0.32, by - th * 0.37);
    ctx.lineTo(tx + tw * 0.42 + sway * 0.42, by - th * 0.42);
    ctx.lineTo(tx + tw * 0.14 + sway * 0.64, by - th * 0.68);
    ctx.lineTo(tx + tw * 0.24 + sway * 0.74, by - th * 0.72);
    ctx.closePath();
    ctx.fill();

    if (snowAmt > 0.1) {
      ctx.fillStyle = `rgba(244, 249, 255, ${(0.72 * snowAmt).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(tx + sway, by - th);
      ctx.lineTo(tx - tw * 0.25 + sway * 0.7, by - th * 0.71);
      ctx.lineTo(tx + tw * 0.25 + sway * 0.7, by - th * 0.71);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(240, 246, 252, ${(0.45 * snowAmt).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(tx + sway * 0.38, by - th * 0.42, tw * 0.34, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft gliding distant birds
  function drawGlidingBirds(ctx, w, h, t, count, yBase, spread, col, speed, seed = 1, reducedMotion = false) {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 0.95;
    ctx.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const progress = reducedMotion
        ? (0.28 + i * 0.14) % 1
        : ((t * speed + seededRand(i * 11.3 + seed) * 1.4) % 1.35) - 0.16;
      if (progress < -0.1 || progress > 1.1) continue;
      const bx = progress * w;
      const by = (yBase + Math.sin(t * 0.9 + i * 2.1 + seed) * spread + (i % 3 - 1) * 0.024) * h;
      const wing = reducedMotion ? 2.1 : Math.sin(t * 5.6 + i * 1.9 + seed) * 2.8;
      const span = 3.4 + (i % 2) * 1.3;
      ctx.beginPath();
      ctx.moveTo(bx - span, by - wing);
      ctx.quadraticCurveTo(bx - span * 0.45, by - Math.abs(wing) * 0.65 - 1.0, bx, by);
      ctx.quadraticCurveTo(bx + span * 0.45, by - Math.abs(wing) * 0.65 - 1.0, bx + span, by - wing);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Export shared toolkit for Part 2 (sanctuary-window-gallery-world.js)
  api.galleryKit = {
    smoothNightLights,
    createCozyWindowSchedule,
    makeRealisticSky,
    precomputeFoliageDabs,
    drawPainterlyFoliageDabs,
    drawRealisticWater,
    drawWaterShimmer,
    drawRainWaterRipples,
    drawWarmLantern,
    drawCurvedTileRoof,
    drawSpruce,
    drawGlidingBirds
  };

  /* ============================================================================
     SCENE 1: KYOTO HIGASHIYAMA — YASAKA FIVE-STORY PAGODA (京都东山 · 五重塔)
     Real Ninenzaka cobblestone lane looking west toward Yasaka Pagoda & dark cedar machiya!
     ============================================================================ */
  const KYOTO_WINS = createCozyWindowSchedule(101, 20, 0.76);
  const KYOTO_DABS = precomputeFoliageDabs(92, -0.02, 1.02, 0.65, 0.85, 31.4, (x) => x < 0.34 || x > 0.72);
  const KYOTO_CEDARS = Array.from({ length: 14 }, (_, i) => ({
    x: 0.04 + i * 0.072 + (seededRand(i * 13.7 + 4) - 0.5) * 0.03,
    base: 0.67 + seededRand(i * 19.1 + 2) * 0.04,
    h: 0.055 + seededRand(i * 29.3 + 5) * 0.045,
    w: 0.032 + seededRand(i * 7.7 + 1) * 0.02,
    seed: i * 1.9
  }));

  api.register({
    id: "kyoto_pagoda",
    name: "京都东山 · 五重塔（朝西 · 樱枫灯火）",
    shortName: "京都五重塔",
    cardTitle: "京都 · 五重塔",
    cardSub: "朝西 · 樱枫灯火",
    category: "heritage",
    geo: { lat: 35.0037, lon: 135.7786, city: "京都" },
    swatchColors: ["#D6927E", "#44342D", "#DFB8C0"],
    facingAzDeg: 270,
    facingLabel: "朝西",
    subtitle: "朝西窗 · 二年坂八坂五重塔 · 町家格子灯影与摇曳灯笼",
    showFramingBranches: "subtle",
    windowOptics: {
      facingAzDeg: 270,
      halfFovXDeg: 70,
      minAltDeg: 3,
      moonMinAltDeg: 4,
      maxAltDeg: 82,
      skyBottomY: 0.62,
      skyTopY: 0.1,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather) {
      return makeRealisticSky(
        phase,
        weather,
        "#6888A8",
        "#94AFC4",
        "#C9D4DA",
        "#EAE1D3",
        ["#2E3A54", "#6B5668", "#BC7F68", "#E6B88D"],
        ["#080E18", "#121D30", "#1E2B42", "#2C3950"]
      );
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, nightHr, reducedMotion } = env;
      const snowy = weather === "snow";
      const misty = weather === "rain" || weather === "cloudy" || snowy;
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const lightsOn = smoothNightLights("kyoto", phase, nightHr, dt, reducedMotion);
      const breeze = reducedMotion ? 0 : Math.sin(t * 1.05) * (weather === "rain" ? 2.0 : 0.7);

      // 1. Far Misty Higashiyama Ridge (Atmospheric perspective)
      ctx.save();
      const hillG = ctx.createLinearGradient(0, h * 0.56, 0, h * 0.76);
      if (isNight) {
        hillG.addColorStop(0, "#192232");
        hillG.addColorStop(1, "#101622");
      } else if (isDusk) {
        hillG.addColorStop(0, "#6E5A68");
        hillG.addColorStop(1, "#443742");
      } else {
        hillG.addColorStop(0, misty ? "#8E9DA6" : "#8FA2AC");
        hillG.addColorStop(1, misty ? "#6D7C84" : "#6B7E82");
      }
      ctx.fillStyle = hillG;
      ctx.beginPath();
      ctx.moveTo(-2, h * 0.76);
      for (let i = 0; i <= 48; i++) {
        const nx = i / 48;
        const ry =
          0.615 +
          Math.sin(nx * 4.2 + 0.5) * 0.024 +
          Math.sin(nx * 10.6 + 1.9) * 0.01 +
          Math.cos(nx * 22 + 0.4) * 0.004;
        ctx.lineTo(nx * w, ry * h);
      }
      ctx.lineTo(w + 2, h * 0.76);
      ctx.closePath();
      ctx.fill();

      // Distant cedar line on Higashiyama flank
      const cedarTop = isNight ? "#121A26" : isDusk ? "#4A3C44" : "#4F6258";
      const cedarBot = isNight ? "#0B1018" : isDusk ? "#2E242B" : "#37463E";
      for (const tr of KYOTO_CEDARS) {
        drawSpruce(ctx, tr.x * w, tr.base * h, tr.h * h, tr.w * w, cedarTop, cedarBot, snowy ? 0.75 : 0, breeze * 0.45);
      }
      ctx.restore();

      // Atmospheric mist band separating mountain ridge & pagoda
      const mistRgb = isNight ? "132, 152, 184" : isDusk ? "236, 182, 146" : "240, 238, 232";
      drawSoftMistBand(ctx, w, h, 0.62, 0.16, mistRgb, misty ? 0.28 : 0.14, Math.sin(t * 0.22) * 5);

      // 2. Midground Painterly Seasonal Hillside Canopy (Cherry blossoms / Deep green / Crimson Maple / Snow)
      const folCols = isNight
        ? { hi: "#243038", mid: "#192228", deep: "#0E1418", accent: season === "autumn" ? "#3A2220" : season === "spring" ? "#362C38" : "#1C2A24", accentHi: "#483846" }
        : isDusk
          ? { hi: "#6A544C", mid: "#4D3E3C", deep: "#2E2528", accent: season === "autumn" ? "#9B4834" : season === "spring" ? "#C89598" : "#554B3E", accentHi: "#D8A6A4" }
          : season === "spring"
            ? { hi: "#788C68", mid: "#566C4C", deep: "#384A34", accent: "#DFB8C2", accentHi: "#F1D8DE" }
            : season === "autumn"
              ? { hi: "#82784C", mid: "#5C5B3E", deep: "#3A3C2C", accent: "#AD4D34", accentHi: "#CF7348" }
              : season === "winter"
                ? { hi: "#68746C", mid: "#4C5852", deep: "#323C38", accent: "#7B6E60", accentHi: "#94887A" }
                : { hi: "#667E56", mid: "#49613E", deep: "#2E422A", accent: "#748C5E", accentHi: "#8DA474" };
      drawPainterlyFoliageDabs(ctx, KYOTO_DABS, w, h, folCols, breeze, snowy, phase);

      // 3. HERO LANDMARK — Yasaka Five-Story Pagoda (八坂五重塔, x: 52%, realistic proportion & 瓦垄 tiled eaves!)
      ctx.save();
      const px = w * 0.51;
      const baseBottom = h * 0.765;
      const roofLit = isNight ? "#2B323E" : isDusk ? "#5C4746" : "#545A62";
      const roofShade = isNight ? "#191E28" : isDusk ? "#36292C" : "#383D45";
      const ribCol = isNight ? "rgba(130, 148, 178, 0.14)" : "rgba(255, 250, 242, 0.14)";
      const timberCol = isNight ? "#1E1918" : isDusk ? "#4A3128" : "#4E392E";
      const plasterCol = isNight ? "#2E2C2C" : isDusk ? "#C29C84" : "#DBD3C4";

      // Subtle warm architectural pagoda uplight before 00:00 midnight!
      if (lightsOn > 0.02) {
        const upG = ctx.createRadialGradient(px, baseBottom - h * 0.14, 6, px, baseBottom - h * 0.18, w * 0.34);
        upG.addColorStop(0, `rgba(255, 198, 124, ${(0.24 * lightsOn).toFixed(3)})`);
        upG.addColorStop(0.55, `rgba(244, 174, 96, ${(0.08 * lightsOn).toFixed(3)})`);
        upG.addColorStop(1, "rgba(244, 174, 96, 0)");
        ctx.fillStyle = upG;
        ctx.beginPath();
        ctx.arc(px, baseBottom - h * 0.15, w * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5 gracefully tapering stories (bottom -> top)
      let curY = baseBottom;
      const tiers = [
        { coreW: 0.18, roofTop: 0.19, roofBot: 0.31, storyH: 0.038, roofH: 0.025 },
        { coreW: 0.155, roofTop: 0.165, roofBot: 0.275, storyH: 0.034, roofH: 0.023 },
        { coreW: 0.132, roofTop: 0.142, roofBot: 0.242, storyH: 0.031, roofH: 0.022 },
        { coreW: 0.112, roofTop: 0.12, roofBot: 0.212, storyH: 0.028, roofH: 0.021 },
        { coreW: 0.092, roofTop: 0.098, roofBot: 0.186, storyH: 0.026, roofH: 0.025 }
      ];

      tiers.forEach((tr, idx) => {
        const cw = w * tr.coreW;
        const sh = h * tr.storyH;
        const rh = h * tr.roofH;
        const storyTop = curY - sh;

        // White shikkui plaster wall + shadowed right face + cedar pillars
        ctx.fillStyle = plasterCol;
        ctx.fillRect(px - cw * 0.5, storyTop, cw, sh);
        ctx.fillStyle = "rgba(22, 16, 14, 0.24)";
        ctx.fillRect(px + cw * 0.14, storyTop, cw * 0.36, sh);

        // Timber corner & bay columns
        ctx.fillStyle = timberCol;
        for (const frac of [-0.5, -0.2, 0.2, 0.48]) {
          ctx.fillRect(px + cw * frac, storyTop, Math.max(1.2, cw * 0.07), sh);
        }

        // Subtle warm recessed gallery glow inside pagoda stories (off at 00:00!)
        if (lightsOn > 0.02) {
          ctx.fillStyle = `rgba(255, 206, 134, ${(0.34 * lightsOn * (1 - idx * 0.08)).toFixed(3)})`;
          ctx.fillRect(px - cw * 0.16, storyTop + sh * 0.26, cw * 0.32, sh * 0.44);
        }

        // Curved ceramic tiled pagoda roof with tile-ribs & upturned corner eaves
        drawCurvedTileRoof(
          ctx,
          px,
          storyTop - rh + 1.5,
          w * tr.roofTop,
          w * tr.roofBot,
          rh,
          3.2 - idx * 0.25,
          roofLit,
          roofShade,
          ribCol,
          snowy
        );
        curY = storyTop - rh + 2.5;
      });

      // Authentic Bronze Sorin Spire (相轮 & 九轮 rings!)
      const spireBaseY = curY + 1;
      const spireH = h * 0.092;
      ctx.strokeStyle = isNight ? "#3A4252" : isDusk ? "#584440" : "#44484E";
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(px, spireBaseY);
      ctx.lineTo(px, spireBaseY - spireH);
      ctx.stroke();
      // Decorative 九轮 rings
      ctx.lineWidth = 0.85;
      for (let r = 0; r < 6; r++) {
        const ry = spireBaseY - spireH * (0.24 + r * 0.095);
        const rw = 2.6 - r * 0.2;
        ctx.beginPath();
        ctx.moveTo(px - rw, ry);
        ctx.lineTo(px + rw, ry);
        ctx.stroke();
      }
      ctx.fillStyle = isNight ? "#4B5466" : "#645C52";
      ctx.beginPath();
      ctx.arc(px, spireBaseY - spireH, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 4. Foreground Perspective Cobblestone Slope (二年坂) + Left & Right 3D Cedar Machiya Townhouses
      ctx.save();
      const laneG = ctx.createLinearGradient(0, h * 0.78, 0, h);
      if (isNight) {
        laneG.addColorStop(0, "#171B24");
        laneG.addColorStop(1, "#0E1117");
      } else if (isDusk) {
        laneG.addColorStop(0, "#504242");
        laneG.addColorStop(1, "#2A2122");
      } else {
        laneG.addColorStop(0, snowy ? "#CFD6DC" : "#8B847A");
        laneG.addColorStop(1, snowy ? "#AEB7C0" : "#67615A");
      }
      ctx.fillStyle = laneG;
      ctx.fillRect(0, h * 0.78, w, h * 0.24);

      // Wet rain-slick cobblestone reflection sheen or warm lantern bounce down the lane
      if (lightsOn > 0.02) {
        const laneGlow = ctx.createRadialGradient(w * 0.5, h * 0.87, 4, w * 0.5, h * 0.9, w * 0.36);
        laneGlow.addColorStop(0, `rgba(255, 194, 118, ${((weather === "rain" ? 0.22 : 0.13) * lightsOn).toFixed(3)})`);
        laneGlow.addColorStop(1, "rgba(255, 194, 118, 0)");
        ctx.fillStyle = laneGlow;
        ctx.fillRect(w * 0.16, h * 0.78, w * 0.68, h * 0.24);
      }

      // Delicate cobblestone flagstone perspective lines
      ctx.strokeStyle = isNight ? "rgba(180, 196, 218, 0.08)" : "rgba(42, 34, 28, 0.14)";
      ctx.lineWidth = 0.7;
      for (let i = 0; i < 7; i++) {
        const fy = h * (0.81 + i * 0.028);
        ctx.beginPath();
        ctx.moveTo(w * (0.34 - i * 0.024), fy);
        ctx.lineTo(w * (0.68 + i * 0.024), fy);
        ctx.stroke();
      }

      const wallCedar = isNight ? "#191719" : isDusk ? "#3E2C26" : "#44362E";
      const wallPlaster = isNight ? "#262529" : isDusk ? "#A88874" : "#CFC6B8";
      const glassDay = isNight ? "#11151D" : "#3E3834";

      // Helper to paint an authentic 2-story Kyoto Machiya townhouse (町家) with tiled awning & shoji windows
      const drawMachiya = (mx, my, mw, mh, sideDir, winStartIdx) => {
        // Upper plaster wall & dark timber frame
        ctx.fillStyle = wallPlaster;
        ctx.fillRect(mx, my, mw, mh);
        ctx.fillStyle = wallCedar;
        ctx.fillRect(mx, my + mh * 0.48, mw, mh * 0.52);

        // Shadow flank for 3D depth
        ctx.fillStyle = "rgba(10, 8, 6, 0.26)";
        if (sideDir > 0) ctx.fillRect(mx + mw * 0.74, my, mw * 0.26, mh);
        else ctx.fillRect(mx, my, mw * 0.26, mh);

        // Main tiled gable roof + lower tiled awning (庇)
        drawCurvedTileRoof(ctx, mx + mw * 0.5, my - h * 0.028, mw * 0.96, mw * 1.16, h * 0.032, 1.8, roofLit, roofShade, ribCol, snowy);
        drawCurvedTileRoof(ctx, mx + mw * 0.5, my + mh * 0.44, mw * 0.98, mw * 1.12, h * 0.02, 1.2, roofLit, roofShade, ribCol, snowy);

        // Upper & lower glowing shoji lattice windows (extinguishing at 00:00!)
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 2; c++) {
            const sc = KYOTO_WINS[(winStartIdx + r * 2 + c) % KYOTO_WINS.length];
            const glow = evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion);
            const wx = mx + mw * (0.16 + c * 0.42);
            const wy = my + mh * (r === 0 ? 0.14 : 0.62);
            drawGlowingPane(ctx, wx, wy, mw * 0.26, mh * 0.22, false, glow, sc, glassDay, weather, phase);
          }
        }

        // Swaying red/warm Kyoto paper lantern tucked under lower eave (off at 00:00!)
        if (lightsOn > 0.03) {
          const lx = sideDir > 0 ? mx + mw * 0.86 : mx + mw * 0.14;
          const ly = my + mh * 0.56;
          const swing = reducedMotion ? 0 : Math.sin(t * 1.7 + winStartIdx) * 1.2;
          drawWarmLantern(ctx, lx + swing, ly, 2.5, lightsOn * 0.92, "255, 134, 86", "255, 224, 184", weather);
        }
      };

      // Staggered Machiya rows framing left & right of the cobbled approach
      drawMachiya(w * 0.18, h * 0.72, w * 0.2, h * 0.13, 1, 0);
      drawMachiya(w * 0.64, h * 0.73, w * 0.2, h * 0.13, -1, 4);
      drawMachiya(-w * 0.03, h * 0.78, w * 0.34, h * 0.24, 1, 8);
      drawMachiya(w * 0.69, h * 0.77, w * 0.34, h * 0.25, -1, 12);
      ctx.restore();

      // Spring delicate drifting sakura petals / Autumn maple leaves
      if (!reducedMotion && (season === "spring" || season === "autumn") && weather !== "snow") {
        ctx.save();
        const col = season === "spring" ? (isNight ? "rgba(220,185,198,0.45)" : "rgba(246,214,224,0.82)") : "rgba(202,94,56,0.78)";
        ctx.fillStyle = col;
        for (let i = 0; i < 10; i++) {
          const u = ((t * 0.09 + seededRand(i * 19.3) * 3) % 1);
          const x = ((seededRand(i * 31.1) + u * 0.35 + Math.sin(t * 1.2 + i) * 0.04) % 1.1 - 0.05) * w;
          const y = (0.14 + u * 0.76) * h;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(t * 1.4 + i);
          ctx.beginPath();
          ctx.ellipse(0, 0, 2.2, 1.15, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }
  });

  /* ============================================================================
     SCENE 2: HANGZHOU WEST LAKE — LEIFENG PAGODA (杭州西湖 · 雷峰残照)
     Layered ink-celadon Nanping Hill, octagonal 5-story Leifeng Pagoda, Fresnel lake,
     Three Pools stone lantern, wooden canopy boat & delicate foreground weeping willow!
     ============================================================================ */
  const WESTLAKE_WINS = createCozyWindowSchedule(203, 14, 0.8);
  const WESTLAKE_DABS = precomputeFoliageDabs(90, 0.04, 1.0, 0.56, 0.68, 52.8, (x) => x > 0.42 && x < 0.86);

  api.register({
    id: "westlake_leifeng",
    name: "杭州西湖 · 雷峰残照（朝西南 · 泛舟映月）",
    shortName: "西湖雷峰",
    cardTitle: "西湖 · 雷峰塔",
    cardSub: "朝西南 · 泛舟映月",
    category: "heritage",
    geo: { lat: 30.2313, lon: 120.1489, city: "杭州" },
    swatchColors: ["#DFA778", "#5E7B7A", "#2E4348"],
    facingAzDeg: 220,
    facingLabel: "朝西南",
    subtitle: "朝西南窗 · 南屏雷峰塔 · 三潭石塔与泛舟摇橹",
    showFramingBranches: "subtle",
    windowOptics: {
      facingAzDeg: 220,
      halfFovXDeg: 74,
      minAltDeg: 3,
      moonMinAltDeg: 4,
      maxAltDeg: 84,
      skyBottomY: 0.62,
      skyTopY: 0.1,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather) {
      return makeRealisticSky(
        phase,
        weather,
        "#6D92A8",
        "#98B4C0",
        "#C8D5D6",
        "#E8E0D1",
        ["#33415C", "#785D68", "#C88760", "#EDBC86"],
        ["#080E1A", "#132034", "#1E3048", "#2B3F58"]
      );
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, nightHr, reducedMotion } = env;
      const snowy = weather === "snow";
      const misty = weather === "rain" || weather === "cloudy" || snowy;
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const lightsOn = smoothNightLights("westlake", phase, nightHr, dt, reducedMotion);
      const breeze = reducedMotion ? 0 : Math.sin(t * 0.95) * (weather === "rain" ? 2.2 : 0.8);

      // 1. Far Misty Qiantang Mountain Range (Atmospheric celadon-ink wash)
      ctx.save();
      const farG = ctx.createLinearGradient(0, h * 0.5, 0, h * 0.66);
      farG.addColorStop(0, isNight ? "#182334" : isDusk ? "#7C6470" : misty ? "#9BA9B0" : "#96ACB4");
      farG.addColorStop(1, isNight ? "#111A28" : isDusk ? "#52424E" : misty ? "#7E8E96" : "#7B939A");
      ctx.fillStyle = farG;
      ctx.beginPath();
      ctx.moveTo(-2, h * 0.66);
      for (let i = 0; i <= 48; i++) {
        const nx = i / 48;
        const ry = 0.565 - Math.sin(nx * Math.PI) * 0.03 + Math.sin(nx * 7.2 + 1.2) * 0.012 + Math.cos(nx * 16) * 0.005;
        ctx.lineTo(nx * w, ry * h);
      }
      ctx.lineTo(w + 2, h * 0.66);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const mistRgb = isNight ? "142, 166, 198" : isDusk ? "242, 194, 154" : "240, 240, 236";
      drawSoftMistBand(ctx, w, h, 0.55, 0.14, mistRgb, misty ? 0.3 : 0.16, Math.sin(t * 0.2) * 6);

      // 2. Nanping Wooded Peninsula (南屏夕照山, right-center wooded hill descending gracefully into West Lake)
      ctx.save();
      const hillG = ctx.createLinearGradient(0, h * 0.56, 0, h * 0.67);
      hillG.addColorStop(0, isNight ? "#141D24" : isDusk ? "#4A3A3A" : season === "autumn" ? "#6C6046" : "#4E6654");
      hillG.addColorStop(1, isNight ? "#0B1117" : isDusk ? "#2D2326" : "#304438");
      ctx.fillStyle = hillG;
      ctx.beginPath();
      ctx.moveTo(w * 0.08, h * 0.665);
      for (let i = 0; i <= 40; i++) {
        const nx = 0.08 + (i / 40) * 0.94;
        const bump = Math.exp(-Math.pow((nx - 0.64) / 0.24, 2)) * 0.075;
        const ry = 0.655 - bump + Math.sin(nx * 24) * 0.004;
        ctx.lineTo(nx * w, ry * h);
      }
      ctx.lineTo(w + 2, h * 0.665);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const folCols = isNight
        ? { hi: "#1D2B2C", mid: "#141E22", deep: "#0B1115", accent: "#243030", accentHi: "#2E3B3A" }
        : isDusk
          ? { hi: "#6A564C", mid: "#4B3E3B", deep: "#2E2528", accent: "#92553E", accentHi: "#B46D4E" }
          : season === "autumn"
            ? { hi: "#78784E", mid: "#545C3E", deep: "#353E2C", accent: "#B05D38", accentHi: "#CE7E4A" }
            : season === "spring"
              ? { hi: "#7A9468", mid: "#56724C", deep: "#364C34", accent: "#D8B4BE", accentHi: "#ECCFD6" }
              : { hi: "#5F7E58", mid: "#446242", deep: "#2A402C", accent: "#6C8A62", accentHi: "#84A076" };
      drawPainterlyFoliageDabs(ctx, WESTLAKE_DABS, w, h, folCols, breeze * 0.5, snowy, phase);

      // 3. HERO LANDMARK — 5-Story Octagonal Bronze-Eaved Leifeng Pagoda (雷峰塔, x: 64%)
      ctx.save();
      const px = w * 0.64;
      const baseY = h * 0.585;
      const bronzeLit = isNight ? "#333A46" : isDusk ? "#8A6048" : "#6B6156";
      const bronzeShade = isNight ? "#1E242E" : isDusk ? "#52382E" : "#474038";
      const wallCol = isNight ? "#262832" : isDusk ? "#9C6D52" : "#9E846C";
      const ribCol = isNight ? "rgba(180, 198, 224, 0.14)" : "rgba(255, 240, 214, 0.16)";

      // Terraced stone pedestal base
      ctx.fillStyle = isNight ? "#202732" : isDusk ? "#7C6458" : "#9E9488";
      ctx.fillRect(px - w * 0.088, baseY - 3, w * 0.176, 8);
      ctx.fillStyle = "rgba(18, 14, 12, 0.28)";
      ctx.fillRect(px + w * 0.02, baseY - 3, w * 0.068, 8);

      if (lightsOn > 0.02) {
        const halo = ctx.createRadialGradient(px, baseY - h * 0.08, 4, px, baseY - h * 0.09, w * 0.24);
        halo.addColorStop(0, `rgba(255, 196, 114, ${(0.28 * lightsOn).toFixed(3)})`);
        halo.addColorStop(0.55, `rgba(244, 168, 86, ${(0.09 * lightsOn).toFixed(3)})`);
        halo.addColorStop(1, "rgba(244, 168, 86, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(px, baseY - h * 0.085, w * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }

      let cy = baseY - 2;
      const lTiers = [
        { cw: 0.125, rt: 0.132, rb: 0.21, sh: 0.028, rh: 0.017 },
        { cw: 0.108, rt: 0.115, rb: 0.186, sh: 0.025, rh: 0.016 },
        { cw: 0.094, rt: 0.1, rb: 0.165, sh: 0.023, rh: 0.015 },
        { cw: 0.08, rt: 0.086, rb: 0.144, sh: 0.021, rh: 0.014 },
        { cw: 0.066, rt: 0.072, rb: 0.126, sh: 0.02, rh: 0.019 }
      ];
      lTiers.forEach((tr, idx) => {
        const cw = w * tr.cw;
        const sh = h * tr.sh;
        const rh = h * tr.rh;
        const top = cy - sh;

        ctx.fillStyle = wallCol;
        ctx.fillRect(px - cw * 0.5, top, cw, sh);
        ctx.fillStyle = "rgba(18, 12, 10, 0.26)";
        ctx.fillRect(px + cw * 0.12, top, cw * 0.38, sh);

        // Warm illuminated octagonal gallery arches (turn off cleanly at 00:00!)
        const sc = WESTLAKE_WINS[idx % WESTLAKE_WINS.length];
        const g = evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion);
        if (g > 0.02) {
          for (const ox of [-0.28, 0, 0.28]) {
            drawGlowingPane(ctx, px + cw * ox - cw * 0.09, top + sh * 0.24, cw * 0.18, sh * 0.54, true, g, sc, "#282220", weather, phase);
          }
        }
        drawCurvedTileRoof(ctx, px, top - rh + 1.2, w * tr.rt, w * tr.rb, rh, 2.4 - idx * 0.18, bronzeLit, bronzeShade, ribCol, snowy);
        cy = top - rh + 2;
      });

      // Gilded Pagoda Finial Spire
      ctx.strokeStyle = isNight ? "#5C5446" : "#B69156";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px, cy + 1);
      ctx.lineTo(px, cy - h * 0.044);
      ctx.stroke();
      ctx.restore();

      // 4. Physically Realistic Mirror-Calm West Lake Water (y: 66%..100%)
      const waterPal = isNight
        ? { horizon: "#24344A", mid: "#172334", deep: "#0E1622", near: "#090E16", glintRgb: "184, 210, 236" }
        : isDusk
          ? { horizon: "#D89D72", mid: "#8E6B6B", deep: "#4E4654", near: "#2E2B38", glintRgb: "255, 212, 164" }
          : { horizon: misty ? "#B2C0C4" : "#C6D3D2", mid: misty ? "#84989E" : "#8AA2A4", deep: "#5C7478", near: "#445A5E", glintRgb: "248, 250, 248" };
      drawRealisticWater(ctx, w, h, 0.66, 1.0, waterPal, t, phase, weather, reducedMotion);

      // Soft reflected silhouette of Nanping hill & Leifeng Pagoda shimmering in West Lake!
      ctx.save();
      ctx.globalAlpha = isNight ? 0.34 : 0.26;
      const refG = ctx.createLinearGradient(px, h * 0.66, px, h * 0.88);
      refG.addColorStop(0, isNight ? "#0B111A" : isDusk ? "#4A3434" : "#3E524E");
      refG.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = refG;
      ctx.beginPath();
      ctx.moveTo(px - w * 0.09, h * 0.66);
      ctx.lineTo(px + w * 0.09, h * 0.66);
      ctx.lineTo(px + w * 0.03, h * 0.84);
      ctx.lineTo(px - w * 0.03, h * 0.84);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (lightsOn > 0.02) {
        drawWaterShimmer(ctx, px, h * 0.67, h * 0.24, w * 0.06, "255, 198, 122", 0.44 * lightsOn, t, 2.3);
      }

      // 5. Iconic Three Pools Mirroring the Moon Stone Pagoda-Lantern (三潭印月石塔, x: 26%, y: 74%)
      ctx.save();
      const sx = w * 0.25;
      const sy = h * 0.745;
      const stoneCol = isNight ? "#2B323C" : isDusk ? "#5C4D4A" : "#74736E";
      ctx.fillStyle = stoneCol;
      // Stone pedestal emerging from lake
      ctx.fillRect(sx - 4.5, sy - 3, 9, 4.5);
      // Hollow spherical lantern chamber
      ctx.beginPath();
      ctx.arc(sx, sy - 8.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      // Stone umbrella cap + gourd finial
      ctx.beginPath();
      ctx.moveTo(sx - 6.5, sy - 11.5);
      ctx.quadraticCurveTo(sx, sy - 16.5, sx + 6.5, sy - 11.5);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx, sy - 16.2, 1.4, 0, Math.PI * 2);
      ctx.fill();
      // Warm candlelight glowing inside the circular hole (off at 00:00!)
      if (lightsOn > 0.02) {
        drawWarmLantern(ctx, sx, sy - 8.5, 1.5, lightsOn * 0.9, "255, 196, 112", "255, 246, 214", weather);
        drawWaterShimmer(ctx, sx, sy + 2, h * 0.1, 4.2, "255, 204, 128", 0.38 * lightsOn, t, 5.1);
      }
      ctx.restore();

      // 6. Gliding Hand-Rowed West Lake Canopy Boat (手划摇橹船)
      ctx.save();
      const boatCycle = reducedMotion ? 0.56 : ((t * 0.014 + 0.35) % 1.24) - 0.12;
      const bx = boatCycle * w;
      const by = h * 0.835 + Math.sin(t * 1.4) * 1.2;
      const hullCol = isNight ? "#12161E" : isDusk ? "#2C2020" : "#38312B";
      // Subtle rippling boat wake
      ctx.strokeStyle = isNight ? "rgba(182, 208, 234, 0.16)" : "rgba(255, 250, 242, 0.28)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(bx - 16, by + 2.2);
      ctx.quadraticCurveTo(bx - 30, by + 3.5, bx - 44, by + 2.4);
      ctx.stroke();
      // Slender curved wooden hull + woven awning
      ctx.fillStyle = hullCol;
      ctx.beginPath();
      ctx.moveTo(bx - 18, by - 1);
      ctx.quadraticCurveTo(bx, by + 4.8, bx + 18, by - 1.5);
      ctx.lineTo(bx + 14, by + 2.5);
      ctx.quadraticCurveTo(bx, by + 5.2, bx - 14, by + 2.4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx - 1, by - 1, 7.2, Math.PI, 0, false);
      ctx.fill();
      if (lightsOn > 0.02) {
        drawWarmLantern(ctx, bx + 11, by - 3.5, 1.55, lightsOn * 0.9, "255, 186, 102", "255, 242, 206", weather);
        drawWaterShimmer(ctx, bx + 11, by + 3.5, h * 0.08, 3.6, "255, 196, 118", 0.34 * lightsOn, t, 8.7);
      }
      ctx.restore();

      // 7. Delicate Upper-Left Swaying Weeping Willow Fronds (柳浪闻莺)
      if (season !== "winter") {
        ctx.save();
        const wCol = isNight ? "rgba(22, 34, 30, 0.72)" : isDusk ? "rgba(56, 52, 42, 0.72)" : season === "autumn" ? "rgba(136, 128, 72, 0.72)" : "rgba(74, 104, 68, 0.72)";
        ctx.strokeStyle = wCol;
        ctx.lineWidth = 0.95;
        for (let i = 0; i < 6; i++) {
          const sx0 = w * (0.02 + i * 0.044);
          const len = h * (0.14 + (i % 3) * 0.045);
          const sw = breeze * (1.8 + i * 0.35);
          ctx.beginPath();
          ctx.moveTo(sx0, h * 0.06);
          ctx.quadraticCurveTo(sx0 + sw * 0.6, h * 0.06 + len * 0.55, sx0 + sw, h * 0.06 + len);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (!isNight && weather !== "rain") {
        drawGlidingBirds(ctx, w, h, t, 3, 0.34, 0.025, isDusk ? "rgba(62,44,44,0.62)" : "rgba(70,82,88,0.52)", 0.026, 2.2, reducedMotion);
      }
    }
  });

  /* ============================================================================
     SCENE 3: GUILIN LI RIVER — KARST PEAKS IN MIST (桂林漓江 · 烟雨峰林)
     4 depth-separated weathered karst limestone peaks with vertical cliff striations,
     layered mist ribbons, bamboo grove shore, glassy emerald water & fisherman raft!
     ============================================================================ */
  api.register({
    id: "guilin_lijiang",
    name: "桂林漓江 · 烟雨峰林（朝南 · 渔火白鹭）",
    shortName: "桂林漓江",
    cardTitle: "桂林 · 漓江峰林",
    cardSub: "朝南 · 渔火白鹭",
    category: "nature",
    geo: { lat: 25.274, lon: 110.299, city: "桂林" },
    swatchColors: ["#A6BCC2", "#4B6866", "#2C4240"],
    facingAzDeg: 180,
    facingLabel: "朝南",
    subtitle: "朝南窗 · 喀斯特水墨峰林 · 翠竹渔舟与白鹭掠水",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 180,
      halfFovXDeg: 74,
      minAltDeg: 4,
      moonMinAltDeg: 4.5,
      maxAltDeg: 84,
      skyBottomY: 0.6,
      skyTopY: 0.1,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather) {
      return makeRealisticSky(
        phase,
        weather,
        "#7699AC",
        "#A3BAC4",
        "#CDD8D8",
        "#EAE4D8",
        ["#33445B", "#716670", "#BD8E74", "#E6BC94"],
        ["#08101A", "#122032", "#1D3146", "#284056"]
      );
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, nightHr, reducedMotion } = env;
      const snowy = weather === "snow";
      const misty = weather === "rain" || weather === "cloudy" || snowy;
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const lightsOn = smoothNightLights("guilin", phase, nightHr, dt, reducedMotion);
      const mistRgb = isNight ? "144, 170, 198" : isDusk ? "238, 196, 166" : "240, 244, 242";

      // Helper to paint authentic asymmetrical Guilin karst limestone ranges (broad irregular humps,
      // stepped saddles, sheer grey-limestone cliff walls & mossy dark-jade vegetation caps!)
      const drawKarstRange = (pts, baseYFrac, litCol, shadeCol, rockCol, capCol) => {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pts[0][0] * w, baseYFrac * h);
        ctx.lineTo(pts[0][0] * w, pts[0][1] * h);
        for (let i = 1; i < pts.length; i++) {
          const [px, py] = pts[i - 1];
          const [cx, cy] = pts[i];
          const mx = ((px + cx) * 0.5) * w;
          const my = ((py + cy) * 0.5) * h;
          ctx.quadraticCurveTo(px * w, py * h, mx, my);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last[0] * w, last[1] * h);
        ctx.lineTo(last[0] * w, baseYFrac * h);
        ctx.closePath();

        const rg = ctx.createLinearGradient(0, h * 0.44, 0, baseYFrac * h);
        rg.addColorStop(0, litCol);
        rg.addColorStop(0.55, shadeCol);
        rg.addColorStop(1, shadeCol);
        ctx.fillStyle = rg;
        ctx.fill();

        // Clip inside ridge silhouette to sculpt sheer exposed limestone faces & cool shadow facets!
        ctx.clip();
        for (let i = 1; i < pts.length - 1; i++) {
          const [px, py] = pts[i];
          const isLocalPeak = py < pts[i - 1][1] && py <= pts[i + 1][1];
          if (!isLocalPeak) continue;
          const pkX = px * w;
          const pkY = py * h;
          const spanH = baseYFrac * h - pkY;
          // Right-hand cool shadow flank descending naturally from summit saddle
          ctx.fillStyle = "rgba(12, 22, 26, 0.28)";
          ctx.beginPath();
          ctx.moveTo(pkX, pkY);
          ctx.quadraticCurveTo(pkX + w * 0.04, pkY + spanH * 0.45, pkX + w * 0.02, baseYFrac * h);
          ctx.lineTo(pkX + w * 0.16, baseYFrac * h);
          ctx.lineTo(pkX + w * 0.13, pkY + spanH * 0.25);
          ctx.closePath();
          ctx.fill();

          // Exposed pale limestone cliff strata patches on sunlit face (authentic Xingping karst!)
          if (rockCol) {
            ctx.fillStyle = rockCol;
            ctx.beginPath();
            ctx.moveTo(pkX - w * 0.045, pkY + spanH * 0.16);
            ctx.lineTo(pkX - w * 0.008, pkY + spanH * 0.12);
            ctx.lineTo(pkX - w * 0.002, pkY + spanH * 0.62);
            ctx.lineTo(pkX - w * 0.055, pkY + spanH * 0.56);
            ctx.closePath();
            ctx.fill();
          }

          // Vertical limestone fissure striations
          ctx.strokeStyle = isNight ? "rgba(148, 176, 200, 0.08)" : "rgba(246, 248, 244, 0.16)";
          ctx.lineWidth = 0.7;
          for (const dx of [-0.032, -0.015, 0.018]) {
            ctx.beginPath();
            ctx.moveTo(pkX + dx * w, pkY + spanH * 0.12);
            ctx.lineTo(pkX + (dx + 0.004) * w, pkY + spanH * 0.72);
            ctx.stroke();
          }
        }
        // Subtle darker woodland scrub clinging along base of karst cliffs
        if (capCol) {
          const cg = ctx.createLinearGradient(0, baseYFrac * h - h * 0.08, 0, baseYFrac * h);
          cg.addColorStop(0, "rgba(0,0,0,0)");
          cg.addColorStop(1, capCol);
          ctx.fillStyle = cg;
          ctx.fillRect(0, baseYFrac * h - h * 0.08, w, h * 0.09);
        }
        ctx.restore();
      };

      // Layer 1: Far pale celadon-blue misty karst horizon range (authentic Xingping continuous skyline)
      drawKarstRange(
        [[-0.04, 0.61], [0.08, 0.51], [0.19, 0.56], [0.31, 0.455], [0.43, 0.535], [0.55, 0.47], [0.68, 0.54], [0.82, 0.46], [0.94, 0.53], [1.05, 0.58]],
        0.69,
        isNight ? "#1E2F3E" : isDusk ? "#8B757E" : "#9EB3BA",
        isNight ? "#142230" : isDusk ? "#6B5A68" : "#839BA3",
        null,
        "rgba(24, 42, 46, 0.14)"
      );
      drawSoftMistBand(ctx, w, h, 0.54, 0.16, mistRgb, misty ? 0.42 : 0.28, Math.sin(t * 0.18) * 7);

      // Layer 2: Mid-distance sculpted karst limestone hills (twin rounded humps & steep bluff!)
      drawKarstRange(
        [[-0.04, 0.65], [0.12, 0.525], [0.24, 0.59], [0.37, 0.505], [0.48, 0.625], [0.64, 0.49], [0.74, 0.565], [0.87, 0.525], [1.04, 0.62]],
        0.705,
        isNight ? "#162632" : isDusk ? "#695A63" : "#67827F",
        isNight ? "#0E1A24" : isDusk ? "#4A3E48" : "#496564",
        isNight ? "rgba(76, 98, 114, 0.18)" : isDusk ? "rgba(182, 146, 134, 0.22)" : "rgba(192, 198, 190, 0.28)",
        isNight ? "rgba(8, 16, 18, 0.48)" : "rgba(34, 56, 48, 0.38)"
      );
      drawSoftMistBand(ctx, w, h, 0.615, 0.13, mistRgb, misty ? 0.40 : 0.26, -Math.sin(t * 0.24) * 6);

      // Layer 3: Near dramatic left & right karst shoulders cradling the emerald river bend
      drawKarstRange(
        [[-0.06, 0.54], [0.06, 0.52], [0.18, 0.58], [0.29, 0.69], [0.35, 0.72]],
        0.72,
        isNight ? "#111E25" : isDusk ? "#4E4246" : season === "autumn" ? "#5C6852" : "#446256",
        isNight ? "#091117" : isDusk ? "#2F282E" : "#2C453E",
        isNight ? "rgba(68, 86, 96, 0.22)" : isDusk ? "rgba(156, 124, 112, 0.26)" : "rgba(176, 180, 168, 0.34)",
        isNight ? "rgba(6, 12, 12, 0.62)" : "rgba(22, 40, 32, 0.52)"
      );
      drawKarstRange(
        [[0.66, 0.72], [0.75, 0.61], [0.86, 0.555], [0.96, 0.57], [1.06, 0.60]],
        0.72,
        isNight ? "#111E25" : isDusk ? "#4E4246" : season === "autumn" ? "#5A6550" : "#405D52",
        isNight ? "#091117" : isDusk ? "#2E272D" : "#29413A",
        isNight ? "rgba(68, 86, 96, 0.2)" : isDusk ? "rgba(152, 120, 110, 0.24)" : "rgba(170, 174, 162, 0.32)",
        isNight ? "rgba(6, 12, 12, 0.62)" : "rgba(22, 40, 32, 0.52)"
      );

      // Soft reed-lined gravelly riverbank strip separating hills from mirror river
      ctx.save();
      ctx.fillStyle = isNight ? "#121C1E" : isDusk ? "#48423F" : "#566B5E";
      ctx.beginPath();
      ctx.moveTo(0, h * 0.714);
      ctx.quadraticCurveTo(w * 0.24, h * 0.706, w * 0.48, h * 0.713);
      ctx.quadraticCurveTo(w * 0.76, h * 0.720, w, h * 0.710);
      ctx.lineTo(w, h * 0.724);
      ctx.lineTo(0, h * 0.724);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 4. Glassy Jade-Emerald Li River Surface (y: 71.5%..100%)
      const waterPal = isNight
        ? { horizon: "#1E3042", mid: "#13212E", deep: "#0B141D", near: "#070D14", glintRgb: "176, 208, 228" }
        : isDusk
          ? { horizon: "#C89B7C", mid: "#7B6B6E", deep: "#42464E", near: "#2A2F38", glintRgb: "248, 210, 170" }
          : { horizon: "#C2D3D0", mid: "#7F9D98", deep: "#4F716C", near: "#385654", glintRgb: "246, 250, 248" };
      drawRealisticWater(ctx, w, h, 0.715, 1.0, waterPal, t, phase, weather, reducedMotion);

      // Softly rippled ink-wash inverted mountain reflections in the Li River
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, h * 0.715, w, h * 0.285);
      ctx.clip();
      const refG = ctx.createLinearGradient(0, h * 0.715, 0, h * 0.90);
      refG.addColorStop(0, isNight ? "rgba(12, 22, 30, 0.42)" : isDusk ? "rgba(62, 50, 58, 0.36)" : "rgba(48, 76, 70, 0.34)");
      refG.addColorStop(1, "rgba(48, 76, 70, 0)");
      ctx.fillStyle = refG;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.715);
      ctx.lineTo(w, h * 0.715);
      ctx.lineTo(w, h * 0.84);
      ctx.quadraticCurveTo(w * 0.86, h * 0.875, w * 0.74, h * 0.805);
      ctx.quadraticCurveTo(w * 0.64, h * 0.88, w * 0.50, h * 0.78);
      ctx.quadraticCurveTo(w * 0.36, h * 0.865, w * 0.22, h * 0.80);
      ctx.quadraticCurveTo(w * 0.10, h * 0.87, 0, h * 0.83);
      ctx.closePath();
      ctx.fill();
      // Delicate horizontal river-ripple wash lines cutting across reflection
      for (let i = 0; i < 10; i++) {
        const ry = h * (0.728 + i * 0.015);
        const shift = reducedMotion ? 0 : Math.sin(t * 1.1 + i * 2.1) * 3.5;
        ctx.fillStyle = isNight ? "rgba(28, 44, 58, 0.28)" : "rgba(218, 232, 228, 0.22)";
        ctx.fillRect(w * 0.04 + shift, ry, w * 0.92, 0.85);
      }
      ctx.restore();

      // 5. Slender Li River Bamboo Raft & Cormorant Fisherman + Warm Lantern (off at 00:00!)
      ctx.save();
      const raftX = (reducedMotion ? 0.44 : ((t * 0.011 + 0.28) % 1.18) - 0.09) * w;
      const raftY = h * 0.845 + Math.sin(t * 1.2) * 1.0;
      const sil = isNight ? "#0C1218" : "#222E2C";
      ctx.strokeStyle = sil;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(raftX - 16, raftY);
      ctx.lineTo(raftX + 14, raftY);
      ctx.quadraticCurveTo(raftX + 19, raftY - 1.5, raftX + 21, raftY - 4.2);
      ctx.stroke();
      // Conical bamboo hat & fisherman silhouette + bamboo pole
      ctx.fillStyle = sil;
      ctx.beginPath();
      ctx.moveTo(raftX - 5, raftY - 1);
      ctx.lineTo(raftX - 2, raftY - 10);
      ctx.lineTo(raftX + 1, raftY - 1);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(raftX - 7.5, raftY - 10.5);
      ctx.lineTo(raftX - 2, raftY - 14.2);
      ctx.lineTo(raftX + 3.5, raftY - 10.5);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(raftX - 4, raftY - 8);
      ctx.lineTo(raftX - 15, raftY + 4);
      ctx.stroke();

      if (lightsOn > 0.02) {
        drawWarmLantern(ctx, raftX + 16, raftY - 5.5, 1.85, lightsOn * 0.94, "255, 184, 96", "255, 244, 206", weather);
        drawWaterShimmer(ctx, raftX + 16, raftY + 2, h * 0.1, 4.5, "255, 194, 114", 0.42 * lightsOn, t, 3.8);
      }
      ctx.restore();

      // 6. Foreground Pebbled Bank & Swaying Feathered Bamboo Grove (Right Shore)
      ctx.save();
      const bankG = ctx.createLinearGradient(w * 0.65, h * 0.91, w, h);
      bankG.addColorStop(0, isNight ? "#121A1C" : "#4A564C");
      bankG.addColorStop(1, isNight ? "#090E10" : "#2D3830");
      ctx.fillStyle = bankG;
      ctx.beginPath();
      ctx.moveTo(w * 0.62, h + 2);
      ctx.quadraticCurveTo(w * 0.78, h * 0.91, w + 2, h * 0.9);
      ctx.lineTo(w + 2, h + 2);
      ctx.closePath();
      ctx.fill();

      const sway = reducedMotion ? 0 : Math.sin(t * 1.15) * (weather === "rain" ? 3.2 : 1.1);
      const bCol = isNight ? "#0E1C1A" : isDusk ? "#2C332C" : "#2E4C3A";
      const leafCol = isNight ? "#162A26" : isDusk ? "#3E4A3C" : "#40664B";
      const stalks = [
        { x: 0.86, len: 0.24, bend: -12 },
        { x: 0.91, len: 0.3, bend: -18 },
        { x: 0.96, len: 0.26, bend: -10 }
      ];
      for (const st of stalks) {
        const bx = st.x * w;
        const by = h * 0.96;
        const tipX = bx + st.bend + sway;
        const tipY = by - st.len * h;
        ctx.strokeStyle = bCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + st.bend * 0.4, by - st.len * h * 0.5, tipX, tipY);
        ctx.stroke();

        // Delicate lanceolate bamboo leaf clusters
        ctx.fillStyle = leafCol;
        for (let lf = 0; lf < 5; lf++) {
          const u = 0.38 + lf * 0.14;
          const lx = bx + (tipX - bx) * u;
          const ly = by + (tipY - by) * u;
          for (const ang of [-0.65, -0.25, 0.3, 0.75]) {
            ctx.save();
            ctx.translate(lx, ly);
            ctx.rotate(ang + sway * 0.025);
            ctx.beginPath();
            ctx.ellipse(-6, 0, 6.2, 1.35, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }
      ctx.restore();

      if (!isNight && weather !== "rain") {
        drawGlidingBirds(ctx, w, h, t, 3, 0.42, 0.03, isDusk ? "rgba(236,216,196,0.75)" : "rgba(250,252,252,0.82)", 0.024, 9.1, reducedMotion);
      }
    }
  });

  /* ============================================================================
     SCENE 4: MOUNT FUJI — LAKE KAWAGUCHI REFLECTION (富士河口 · 逆富士影)
     Authentic concave catenary volcanic slopes, sunlit vs shadow facets, jagged snow
     gullies (雪渓), Aokigahara misty foothills, mirror-calm 逆富士 & lakeside Torii!
     ============================================================================ */
  const FUJI_DABS = precomputeFoliageDabs(76, -0.02, 1.02, 0.59, 0.66, 74.2, (x) => x > 0.65 || x < 0.25);

  api.register({
    id: "fuji_kawaguchi",
    name: "富士河口 · 逆富士影（朝南 · 雪顶湖映）",
    shortName: "富士山影",
    cardTitle: "日本 · 富士河口",
    cardSub: "朝南 · 逆富士影",
    category: "nature",
    geo: { lat: 35.516, lon: 138.751, city: "河口湖" },
    swatchColors: ["#7CA2C4", "#506484", "#C8D8E4"],
    facingAzDeg: 180,
    facingLabel: "朝南",
    subtitle: "朝南窗 · 富士山雪溪 · 镜面逆富士与湖畔红鸟居",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 180,
      halfFovXDeg: 74,
      minAltDeg: 4,
      moonMinAltDeg: 4.5,
      maxAltDeg: 84,
      skyBottomY: 0.56,
      skyTopY: 0.1,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather) {
      return makeRealisticSky(
        phase,
        weather,
        "#5E88B4",
        "#8EB2D2",
        "#C8D8E4",
        "#ECE4D8",
        ["#2D3C5C", "#785D72", "#CE8A72", "#F0C49C"],
        ["#070D19", "#111E34", "#1B2E4B", "#283E5D"]
      );
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, nightHr, reducedMotion } = env;
      const snowy = weather === "snow";
      const misty = weather === "rain" || weather === "cloudy" || snowy;
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const lightsOn = smoothNightLights("fuji", phase, nightHr, dt, reducedMotion);
      const breeze = reducedMotion ? 0 : Math.sin(t * 1.0) * 0.65;

      // Helper to trace authentic wide sweeping concave catenary Mount Fuji contour (with subtle Hoei shoulder!)
      const traceFuji = (cx, baseY, peakY, halfW, dir = 1) => {
        const crownW = halfW * 0.095;
        const span = baseY - peakY;
        ctx.beginPath();
        ctx.moveTo(cx - halfW, baseY);
        ctx.bezierCurveTo(
          cx - halfW * 0.54,
          baseY - dir * span * 0.19,
          cx - halfW * 0.23,
          peakY + dir * span * 0.30,
          cx - crownW,
          peakY
        );
        // Authentic flattened volcanic crater rim (Kengamine peak subtly higher on left)
        ctx.lineTo(cx - crownW * 0.35, peakY - dir * 1.1);
        ctx.lineTo(cx + crownW * 0.2, peakY + dir * 0.8);
        ctx.lineTo(cx + crownW, peakY + dir * 0.5);
        ctx.bezierCurveTo(
          cx + halfW * 0.21,
          peakY + dir * span * 0.27,
          cx + halfW * 0.36,
          baseY - dir * span * 0.34,
          cx + halfW * 0.44,
          baseY - dir * span * 0.30
        );
        // Subtle Hoei-zan (宝永山) right flank contour sweeping gracefully down to Aokigahara
        ctx.quadraticCurveTo(
          cx + halfW * 0.64,
          baseY - dir * span * 0.14,
          cx + halfW,
          baseY
        );
        ctx.closePath();
      };

      const fx = w * 0.49;
      const fBaseY = h * 0.63;
      const fPeakY = h * 0.385;
      const fHalfW = w * 0.68;
      const snowReach = season === "winter" || snowy ? 0.52 : season === "spring" ? 0.44 : season === "autumn" ? 0.36 : 0.22;

      // 1. HERO LANDMARK — Broad Majestic Mount Fuji with 3D Directional Snowcap & Atmospheric Base Haze
      ctx.save();
      traceFuji(fx, fBaseY, fPeakY, fHalfW, 1);
      const fujiG = ctx.createLinearGradient(fx - fHalfW * 0.4, fPeakY, fx + fHalfW * 0.4, fBaseY);
      if (isNight) {
        fujiG.addColorStop(0, "#24344B");
        fujiG.addColorStop(0.55, "#1A263A");
        fujiG.addColorStop(1, "#121C2C");
      } else if (isDusk) {
        fujiG.addColorStop(0, "#9E6D75");
        fujiG.addColorStop(0.52, "#6B566C");
        fujiG.addColorStop(1, "#3F3D54");
      } else {
        fujiG.addColorStop(0, misty ? "#7E90A4" : "#5F7CA0");
        fujiG.addColorStop(0.55, misty ? "#6D8094" : "#526D90");
        fujiG.addColorStop(1, misty ? "#8496A6" : "#6D85A2");
      }
      ctx.fillStyle = fujiG;
      ctx.fill();

      // Clip inside Fuji to paint cool directional right-flank shadow + organic snow gullies (雪渓)!
      ctx.clip();
      ctx.fillStyle = isNight ? "rgba(8, 12, 22, 0.42)" : isDusk ? "rgba(30, 24, 48, 0.38)" : "rgba(30, 48, 76, 0.26)";
      ctx.beginPath();
      ctx.moveTo(fx + fHalfW * 0.01, fPeakY);
      ctx.quadraticCurveTo(fx + fHalfW * 0.13, fPeakY + (fBaseY - fPeakY) * 0.52, fx + fHalfW * 0.28, fBaseY);
      ctx.lineTo(fx + fHalfW, fBaseY);
      ctx.lineTo(fx + fHalfW, fPeakY);
      ctx.closePath();
      ctx.fill();

      // Authentic irregular volcanic snow gullies (雪渓) with warm sunlit left & cool ice-blue right!
      const snowBotY = fPeakY + (fBaseY - fPeakY) * snowReach;
      const snowG = ctx.createLinearGradient(fx - fHalfW * 0.22, fPeakY, fx + fHalfW * 0.22, snowBotY);
      if (isNight) {
        snowG.addColorStop(0, "#9DB2CC");
        snowG.addColorStop(0.55, "#748BA8");
        snowG.addColorStop(1, "#526886");
      } else if (isDusk) {
        snowG.addColorStop(0, "#FAE1C8");
        snowG.addColorStop(0.52, "#DFB6A8");
        snowG.addColorStop(1, "#A68494");
      } else {
        snowG.addColorStop(0, "#FBF9F4");
        snowG.addColorStop(0.52, "#E8EFF6");
        snowG.addColorStop(1, "#B8CCE0");
      }
      ctx.fillStyle = snowG;
      ctx.beginPath();
      ctx.moveTo(fx - fHalfW * 0.46, fPeakY - 2);
      ctx.lineTo(fx + fHalfW * 0.46, fPeakY - 2);
      ctx.lineTo(fx + fHalfW * 0.44, snowBotY - 2);
      const fingers = [0.34, 0.25, 0.18, 0.11, 0.04, -0.03, -0.10, -0.18, -0.26, -0.35];
      const drops = [6, -5, 10, -6, 8, -4, 12, -5, 7, -4];
      fingers.forEach((ff, idx) => {
        ctx.lineTo(fx + fHalfW * ff, snowBotY + drops[idx]);
      });
      ctx.closePath();
      ctx.fill();

      // Cool alpine shadow plane across right side of snowcap (gives unmistakable 3D volume!)
      ctx.fillStyle = isNight ? "rgba(18, 30, 50, 0.42)" : isDusk ? "rgba(68, 52, 86, 0.34)" : "rgba(104, 134, 174, 0.34)";
      ctx.beginPath();
      ctx.moveTo(fx + fHalfW * 0.01, fPeakY);
      ctx.quadraticCurveTo(fx + fHalfW * 0.08, snowBotY - 12, fx + fHalfW * 0.12, snowBotY + 14);
      ctx.lineTo(fx + fHalfW * 0.46, snowBotY + 14);
      ctx.lineTo(fx + fHalfW * 0.46, fPeakY);
      ctx.closePath();
      ctx.fill();

      // Atmospheric blue haze softly softening Fuji's base into the foothills
      const baseHaze = ctx.createLinearGradient(0, fBaseY - h * 0.09, 0, fBaseY);
      baseHaze.addColorStop(0, "rgba(210, 224, 236, 0)");
      baseHaze.addColorStop(1, isNight ? "rgba(22, 34, 52, 0.45)" : isDusk ? "rgba(218, 162, 142, 0.38)" : "rgba(214, 226, 236, 0.46)");
      ctx.fillStyle = baseHaze;
      ctx.fillRect(0, fBaseY - h * 0.09, w, h * 0.095);
      ctx.restore();

      // 2. Forested Aokigahara Foothills & Atmospheric Mist Belt at Fuji's Foot
      const mistRgb = isNight ? "136, 162, 196" : isDusk ? "238, 194, 164" : "238, 242, 246";
      drawSoftMistBand(ctx, w, h, 0.56, 0.12, mistRgb, misty ? 0.34 : 0.2, Math.sin(t * 0.18) * 5);

      ctx.save();
      const footG = ctx.createLinearGradient(0, h * 0.59, 0, h * 0.665);
      footG.addColorStop(0, isNight ? "#151F2A" : isDusk ? "#4A3E44" : "#44584C");
      footG.addColorStop(1, isNight ? "#0B1118" : isDusk ? "#2C252B" : "#2D3D34");
      ctx.fillStyle = footG;
      ctx.beginPath();
      ctx.moveTo(-2, h * 0.665);
      for (let i = 0; i <= 44; i++) {
        const nx = i / 44;
        const ry = 0.618 + Math.sin(nx * 6.4 + 0.3) * 0.014 + Math.sin(nx * 19) * 0.005;
        ctx.lineTo(nx * w, ry * h);
      }
      ctx.lineTo(w + 2, h * 0.665);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const folCols = isNight
        ? { hi: "#1E2B32", mid: "#131D24", deep: "#0A1016", accent: "#2A242C", accentHi: "#382E3A" }
        : isDusk
          ? { hi: "#68524C", mid: "#493C3E", deep: "#2B2429", accent: "#A24E3B", accentHi: "#C86E4E" }
          : season === "autumn"
            ? { hi: "#78744B", mid: "#50543B", deep: "#323829", accent: "#B84934", accentHi: "#DA6D46" }
            : season === "spring"
              ? { hi: "#6E845C", mid: "#4C6444", deep: "#30442E", accent: "#E2BAC4", accentHi: "#F4DAE0" }
              : { hi: "#5B7454", mid: "#40583E", deep: "#283A28", accent: "#68825E", accentHi: "#809A74" };
      drawPainterlyFoliageDabs(ctx, FUJI_DABS, w, h, folCols, breeze, snowy, phase);

      // Tiny lakeshore village pinpoint lights along Kawaguchi shore (turn off at 00:00!)
      if (lightsOn > 0.02) {
        for (let i = 0; i < 9; i++) {
          const lx = (0.08 + i * 0.095 + seededRand(i * 11.3) * 0.04) * w;
          const ly = h * 0.654;
          const tw = 0.72 + 0.28 * Math.sin(t * 1.4 + i * 2.1);
          drawWarmLantern(ctx, lx, ly, 1.05, lightsOn * tw * 0.85, "255, 198, 126", "255, 246, 218", weather);
        }
      }

      // 3. Mirror-Calm Lake Kawaguchi & Softly Rippled "Upside-Down Fuji" (逆富士影, y: 66%..100%)
      const waterPal = isNight
        ? { horizon: "#1E2E46", mid: "#142034", deep: "#0C1524", near: "#080E18", glintRgb: "182, 206, 236" }
        : isDusk
          ? { horizon: "#DC9F7C", mid: "#8C6974", deep: "#4E465E", near: "#2D2B40", glintRgb: "252, 212, 174" }
          : { horizon: misty ? "#BCCAD4" : "#BDD2E0", mid: misty ? "#8DA0AE" : "#7EA0BC", deep: "#587898", near: "#425E7C", glintRgb: "248, 250, 252" };
      drawRealisticWater(ctx, w, h, 0.66, 1.0, waterPal, t, phase, weather, reducedMotion);

      // Reflected Upside-Down Fuji with soft organic fading snowcap + horizontal water ripple slicing!
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, h * 0.66, w, h * 0.34);
      ctx.clip();
      const refPeakY = h * 0.905;
      const refSpan = refPeakY - h * 0.662;
      ctx.globalAlpha = weather === "rain" ? 0.14 : isNight ? 0.30 : 0.36;
      traceFuji(fx, h * 0.662, refPeakY, fHalfW * 0.94, -1);
      const refBodyG = ctx.createLinearGradient(0, h * 0.662, 0, refPeakY);
      refBodyG.addColorStop(0, isNight ? "#152034" : isDusk ? "#58485C" : "#4E6A8C");
      refBodyG.addColorStop(1, "rgba(78, 106, 140, 0.12)");
      ctx.fillStyle = refBodyG;
      ctx.fill();
      ctx.clip();

      // Softly feathered reflected snowcap matching jagged ridges (never a hard white triangle!)
      const refSnowTop = h * 0.662 + refSpan * (1 - snowReach);
      const refSnowG = ctx.createLinearGradient(0, refSnowTop, 0, refPeakY);
      refSnowG.addColorStop(0, "rgba(220, 232, 244, 0)");
      refSnowG.addColorStop(0.28, isNight ? "rgba(122, 148, 180, 0.55)" : isDusk ? "rgba(226, 182, 166, 0.65)" : "rgba(232, 240, 248, 0.72)");
      refSnowG.addColorStop(1, isNight ? "rgba(122, 148, 180, 0.2)" : "rgba(232, 240, 248, 0.25)");
      ctx.fillStyle = refSnowG;
      ctx.fillRect(fx - fHalfW * 0.38, refSnowTop - 6, fHalfW * 0.76, refSpan * snowReach + 12);
      ctx.restore();

      // Soft water ripple bands slicing gently across Lake Kawaguchi reflection
      ctx.save();
      for (let i = 0; i < 16; i++) {
        const ry = h * (0.672 + i * 0.017);
        const shift = reducedMotion ? 0 : Math.sin(t * 1.2 + i * 1.9) * 3.8;
        ctx.fillStyle = isNight ? "rgba(16, 26, 42, 0.32)" : isDusk ? "rgba(120, 92, 102, 0.22)" : "rgba(116, 148, 174, 0.26)";
        ctx.fillRect(fx - w * 0.36 + shift, ry, w * 0.72, 1.15);
      }
      ctx.restore();

      // 4. Grounded Volcanic-Rock Shoreline Spit + Vermilion Lakeside Torii Gate + Stone Lantern
      ctx.save();
      // Solid layered lava-rock shore jutting out from lower right so BOTH Torii pillars & lantern stand firmly!
      const rockG = ctx.createLinearGradient(w * 0.58, h * 0.87, w, h);
      rockG.addColorStop(0, isNight ? "#1A222C" : isDusk ? "#4A3D40" : "#5B6062");
      rockG.addColorStop(1, isNight ? "#0B1016" : isDusk ? "#262024" : "#34393E");
      ctx.fillStyle = rockG;
      ctx.beginPath();
      ctx.moveTo(w * 0.56, h + 2);
      ctx.quadraticCurveTo(w * 0.64, h * 0.905, w * 0.74, h * 0.888);
      ctx.quadraticCurveTo(w * 0.86, h * 0.872, w + 2, h * 0.862);
      ctx.lineTo(w + 2, h + 2);
      ctx.closePath();
      ctx.fill();

      // Mossy shoreline tuft & small stone water-edge highlights
      ctx.fillStyle = isNight ? "#142022" : isDusk ? "#4A423A" : snowy ? "#D4DFE8" : "#50644B";
      ctx.beginPath();
      ctx.moveTo(w * 0.64, h * 0.912);
      ctx.quadraticCurveTo(w * 0.78, h * 0.875, w + 2, h * 0.868);
      ctx.lineTo(w + 2, h * 0.895);
      ctx.quadraticCurveTo(w * 0.82, h * 0.898, w * 0.66, h * 0.925);
      ctx.closePath();
      ctx.fill();

      // Subtle dark Japanese black-pine bough beside right edge behind Torii
      drawSpruce(
        ctx,
        w * 0.96,
        h * 0.885,
        h * 0.085,
        w * 0.085,
        isNight ? "#121C22" : isDusk ? "#2F2B2E" : "#2E4638",
        isNight ? "#091015" : "#1D2E26",
        snowy ? 0.75 : 0,
        breeze * 0.5
      );

      const tx = w * 0.825;
      const ty = h * 0.892;
      const toriiLit = isNight ? "#4A2220" : isDusk ? "#8A362C" : "#9E3B31";
      const toriiSh = isNight ? "#2C1416" : isDusk ? "#5C2422" : "#702824";
      // Grounded stone column plinth bases (柱脚)
      ctx.fillStyle = isNight ? "#1E242E" : "#6D6E6B";
      ctx.fillRect(tx - 12.2, ty - 2.5, 5.2, 4);
      ctx.fillRect(tx + 7.0, ty - 2.5, 5.2, 4);

      // Twin tapered vermilion pillars with subtle sunlit/shadow depth
      ctx.fillStyle = toriiLit;
      ctx.fillRect(tx - 11, ty - 27, 3.0, 26);
      ctx.fillRect(tx + 8.0, ty - 27, 3.0, 26);
      ctx.fillStyle = toriiSh;
      ctx.fillRect(tx - 8.8, ty - 27, 0.9, 26);
      ctx.fillRect(tx + 10.1, ty - 27, 0.9, 26);
      // Lower nuki tie-beam + central gakuzuka plaque + upper curved kasagi lintel
      ctx.fillStyle = toriiLit;
      ctx.fillRect(tx - 14.5, ty - 22.2, 29, 2.2);
      ctx.fillStyle = "#241E1D";
      ctx.fillRect(tx - 1.6, ty - 25.5, 3.2, 4.2);
      ctx.fillStyle = toriiLit;
      ctx.beginPath();
      ctx.moveTo(tx - 17.5, ty - 28.8);
      ctx.quadraticCurveTo(tx, ty - 26.2, tx + 17.5, ty - 28.8);
      ctx.lineTo(tx + 16.0, ty - 25.8);
      ctx.quadraticCurveTo(tx, ty - 24.0, tx - 16.0, ty - 25.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#221E1E";
      ctx.fillRect(tx - 17, ty - 29.4, 34, 1.3);

      // Tiny stone Toro lantern standing firmly on rock ledge left of Torii (glows softly until 00:00!)
      const lnx = tx - 22;
      const lny = ty + 3;
      ctx.fillStyle = isNight ? "#262C34" : "#787570";
      ctx.fillRect(lnx - 1.5, lny - 9, 3, 9);
      ctx.fillRect(lnx - 3.4, lny - 12.2, 6.8, 3.5);
      ctx.beginPath();
      ctx.moveTo(lnx - 4.8, lny - 12.2);
      ctx.lineTo(lnx, lny - 15.6);
      ctx.lineTo(lnx + 4.8, lny - 12.2);
      ctx.closePath();
      ctx.fill();
      if (lightsOn > 0.02) {
        drawWarmLantern(ctx, lnx, lny - 10.5, 1.5, lightsOn * 0.9, "255, 194, 112", "255, 244, 212", weather);
        drawWaterShimmer(ctx, lnx - 14, lny + 8, h * 0.055, 4.2, "255, 196, 118", 0.34 * lightsOn, t, 6.2);
      }
      ctx.restore();
    }
  });

  /* ============================================================================
     SCENE 5: DUNHUANG DESERT — CRESCENT SPRING & MINGSHA DUNES (大漠敦煌 · 月牙鸣沙)
     Sculpted S-curve wind-carved sand ridges (warm sunlit face vs deep leeward shadow),
     wind-ripple texture, authentic curved emerald Crescent Spring, Tang-style Yueyaquan
     Pavilion, painterly Euphrates poplars & distant camel caravan!
     ============================================================================ */
  const DUNHUANG_WINS = createCozyWindowSchedule(509, 10, 0.8);
  // Keep poplars framing the oasis rim & pavilion backdrop — NEVER covering the curved Crescent Spring!
  const DUNHUANG_POPLAR_DABS = precomputeFoliageDabs(42, 0.04, 0.94, 0.72, 0.805, 91.5, (x) => x > 0.54 || x < 0.22).filter(
    (d) => !(d.x > 0.20 && d.x < 0.58 && d.y > 0.755)
  );

  api.register({
    id: "dunhuang_desert",
    name: "大漠敦煌 · 月牙鸣沙（朝西 · 鸣沙流星）",
    shortName: "敦煌月牙",
    cardTitle: "敦煌 · 月牙泉",
    cardSub: "朝西 · 鸣沙流星",
    category: "heritage",
    geo: { lat: 40.088, lon: 94.67, city: "敦煌" },
    swatchColors: ["#D8A468", "#7E563A", "#3D7072"],
    facingAzDeg: 260,
    facingLabel: "朝西",
    subtitle: "朝西窗 · 鸣沙山脊光影 · 月牙碧泉与唐风月泉阁",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 260,
      halfFovXDeg: 74,
      minAltDeg: 3,
      moonMinAltDeg: 4,
      maxAltDeg: 84,
      skyBottomY: 0.56,
      skyTopY: 0.1,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather) {
      return makeRealisticSky(
        phase,
        weather,
        "#6D93B4",
        "#9FB8CA",
        "#D8D2C2",
        "#F0DEC0",
        ["#2B324E", "#7B4F5A", "#CE7E4F", "#F2BE80"],
        ["#060914", "#0E162B", "#182442", "#263352"]
      );
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, nightHr, reducedMotion } = env;
      const snowy = weather === "snow";
      const misty = weather === "rain" || weather === "cloudy" || snowy;
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const lightsOn = smoothNightLights("dunhuang", phase, nightHr, dt, reducedMotion);

      // Helper to sculpt a real wind-carved S-curve sand dune with smooth continuous slip-face shadow!
      const drawSculptedDune = (crestPts, ridgeSplitPts, baseYFrac, litTop, litBot, shadeTop, shadeBot, rippleA, shadeToRight = true) => {
        ctx.save();
        // Full dune body (lit windward slope)
        ctx.beginPath();
        ctx.moveTo(crestPts[0][0] * w, h * baseYFrac);
        ctx.lineTo(crestPts[0][0] * w, crestPts[0][1] * h);
        for (let i = 1; i < crestPts.length; i++) {
          const prev = crestPts[i - 1];
          const cur = crestPts[i];
          const mx = ((prev[0] + cur[0]) * 0.5) * w;
          const my = ((prev[1] + cur[1]) * 0.5) * h;
          ctx.quadraticCurveTo(prev[0] * w, prev[1] * h, mx, my);
        }
        const last = crestPts[crestPts.length - 1];
        ctx.lineTo(last[0] * w, last[1] * h);
        ctx.lineTo(last[0] * w, h * baseYFrac);
        ctx.closePath();
        const lg = ctx.createLinearGradient(0, h * 0.54, 0, h * baseYFrac);
        lg.addColorStop(0, litTop);
        lg.addColorStop(1, litBot);
        ctx.fillStyle = lg;
        ctx.fill();

        // Clip inside dune to paint smooth curved leeward shadow face & subtle sand wind-ripples!
        ctx.clip();
        if (ridgeSplitPts && ridgeSplitPts.length >= 2) {
          const sg = ctx.createLinearGradient(0, ridgeSplitPts[0][1] * h, 0, h * baseYFrac);
          sg.addColorStop(0, shadeTop);
          sg.addColorStop(1, shadeBot);
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.moveTo(ridgeSplitPts[0][0] * w, ridgeSplitPts[0][1] * h);
          for (let i = 1; i < ridgeSplitPts.length; i++) {
            const p0 = ridgeSplitPts[i - 1];
            const p1 = ridgeSplitPts[i];
            ctx.quadraticCurveTo(p0[0] * w, p0[1] * h, ((p0[0] + p1[0]) * 0.5) * w, ((p0[1] + p1[1]) * 0.5) * h);
          }
          const rLast = ridgeSplitPts[ridgeSplitPts.length - 1];
          ctx.lineTo(rLast[0] * w, rLast[1] * h);
          const edgeX = shadeToRight ? w + 6 : -6;
          ctx.lineTo(edgeX, h * baseYFrac);
          ctx.lineTo(edgeX, ridgeSplitPts[0][1] * h - 18);
          ctx.closePath();
          ctx.fill();
        }

        // Delicate sunlit crest rim & wind-blown sand ripple lines on sunlit face
        if (rippleA > 0.01) {
          ctx.strokeStyle = isNight ? `rgba(176, 194, 218, ${rippleA})` : `rgba(255, 244, 218, ${rippleA})`;
          ctx.lineWidth = 0.7;
          for (let r = 0; r < 7; r++) {
            const ry = (crestPts[1][1] + 0.035 + r * 0.022) * h;
            ctx.beginPath();
            ctx.moveTo(0, ry);
            ctx.bezierCurveTo(w * 0.3, ry - 4, w * 0.65, ry + 4, w, ry - 2);
            ctx.stroke();
          }
        }
        ctx.restore();
      };

      // 1. Rare delicate desert meteor streak on clear starlit nights
      if (isNight && weather === "clear" && !reducedMotion) {
        const mCycle = (t * 0.16) % 1;
        if (mCycle < 0.11) {
          const u = mCycle / 0.11;
          const mx = (0.76 - u * 0.32) * w;
          const my = (0.14 + u * 0.16) * h;
          const mg = ctx.createLinearGradient(mx, my, mx + 26, my - 13);
          mg.addColorStop(0, `rgba(255, 250, 232, ${(Math.sin(u * Math.PI) * 0.85).toFixed(3)})`);
          mg.addColorStop(1, "rgba(255, 250, 232, 0)");
          ctx.strokeStyle = mg;
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.moveTo(mx, my);
          ctx.lineTo(mx + 26, my - 13);
          ctx.stroke();
        }
      }

      // 2. Far Distant Mingsha Dune Horizon Range (Sweeping golden-apricot windward ridge!)
      drawSculptedDune(
        [[-0.04, 0.625], [0.24, 0.568], [0.54, 0.605], [0.82, 0.552], [1.04, 0.608]],
        [[0.24, 0.568], [0.34, 0.618], [0.48, 0.68]],
        0.76,
        isNight ? "#2D3346" : isDusk ? "#C48A62" : snowy ? "#DDD4C6" : "#DFBE92",
        isNight ? "#1E2434" : isDusk ? "#8E5E48" : "#C6A074",
        isNight ? "#191E2D" : isDusk ? "#7C5246" : "#B8936C",
        isNight ? "#131724" : isDusk ? "#5C3D3B" : "#9E7C5B",
        0.07,
        true
      );

      // Subtle atmospheric golden-dust horizon haze
      const hazeRgb = isNight ? "128, 144, 178" : isDusk ? "238, 176, 126" : "244, 226, 198";
      drawSoftMistBand(ctx, w, h, 0.58, 0.10, hazeRgb, misty ? 0.28 : 0.16, Math.sin(t * 0.2) * 5);

      // Tiny distant Silk Road camel caravan silhouettes along the far-left ridge crest!
      if (!isNight && weather !== "rain") {
        ctx.save();
        ctx.fillStyle = isDusk ? "rgba(64, 38, 32, 0.68)" : "rgba(104, 78, 56, 0.52)";
        const baseProg = reducedMotion ? 0.22 : ((t * 0.0045 + 0.14) % 0.36) + 0.08;
        for (let c = 0; c < 4; c++) {
          const cx = (baseProg + c * 0.032) * w;
          const cy = (0.584 - Math.exp(-Math.pow((baseProg + c * 0.032 - 0.24) / 0.16, 2)) * 0.015) * h;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 2.2, 1.15, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(cx - 1.6, cy + 0.6, 0.6, 2.2);
          ctx.fillRect(cx + 1.1, cy + 0.6, 0.6, 2.2);
          ctx.beginPath();
          ctx.arc(cx + 2.3, cy - 1.1, 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Sweeping Mid-Left & Mid-Right Mingsha Amphitheater Dunes (Seamless S-curve slip faces!)
      drawSculptedDune(
        [[-0.04, 0.66], [0.16, 0.602], [0.36, 0.665], [0.56, 0.74]],
        [[0.16, 0.602], [0.24, 0.67], [0.36, 0.745], [0.50, 0.785]],
        0.82,
        isNight ? "#252B3C" : isDusk ? "#CF8B54" : snowy ? "#E2D9C8" : "#DDB178",
        isNight ? "#181C2A" : isDusk ? "#9C603E" : "#C29460",
        isNight ? "#161B29" : isDusk ? "#845040" : "#B08558",
        isNight ? "#10141F" : isDusk ? "#5C3832" : "#8E6846",
        0.12,
        true
      );
      drawSculptedDune(
        [[0.44, 0.74], [0.68, 0.648], [0.88, 0.592], [1.04, 0.64]],
        [[0.88, 0.592], [0.94, 0.665], [1.02, 0.74]],
        0.82,
        isNight ? "#282E40" : isDusk ? "#D8965C" : snowy ? "#E4DCCB" : "#E4BD86",
        isNight ? "#1A1E2C" : isDusk ? "#A26642" : "#C69864",
        isNight ? "#171C2A" : isDusk ? "#845040" : "#B2875A",
        isNight ? "#10141F" : isDusk ? "#5E3A34" : "#8F6A48",
        0.13,
        true
      );

      // 4. Oasis Basin Floor + Backdrop Euphrates Poplars (drawn BEHIND the Crescent Spring!)
      ctx.save();
      const basinG = ctx.createLinearGradient(0, h * 0.74, 0, h);
      basinG.addColorStop(0, isNight ? "#1A1D28" : isDusk ? "#8E6044" : "#C8A376");
      basinG.addColorStop(1, isNight ? "#10131C" : isDusk ? "#5A3B2F" : "#9E7C56");
      ctx.fillStyle = basinG;
      ctx.fillRect(0, h * 0.74, w, h * 0.28);
      ctx.restore();

      const popCols = isNight
        ? { hi: "#262824", mid: "#1B1E1C", deep: "#101314", accent: "#2C261E", accentHi: "#3A3126" }
        : isDusk
          ? { hi: "#9E6E3E", mid: "#6B4E34", deep: "#3F2F26", accent: "#C4823E", accentHi: "#DE9C4E" }
          : season === "autumn"
            ? { hi: "#C9963A", mid: "#9A702B", deep: "#634922", accent: "#DFB048", accentHi: "#EEC862" }
            : { hi: "#788B56", mid: "#586B40", deep: "#3B4A2D", accent: "#9CA25A", accentHi: "#B6B86C" };
      drawPainterlyFoliageDabs(ctx, DUNHUANG_POPLAR_DABS, w, h, popCols, reducedMotion ? 0 : Math.sin(t) * 0.5, snowy, phase);

      // 5. Iconic Unobstructed Curved Emerald-Jade Crescent Spring (月牙泉 — hero center-left!)
      ctx.save();
      // Pale golden oasis sandbank cradling the curved spring water
      const rimG = ctx.createRadialGradient(w * 0.38, h * 0.838, 8, w * 0.38, h * 0.838, w * 0.34);
      rimG.addColorStop(0, isNight ? "rgba(10, 22, 26, 0.55)" : "rgba(118, 92, 62, 0.38)");
      rimG.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rimG;
      ctx.beginPath();
      ctx.ellipse(w * 0.38, h * 0.838, w * 0.35, h * 0.068, -0.04, 0, Math.PI * 2);
      ctx.fill();

      // True iconic curved moon-crescent silhouette (wide sweeping arc, 100% visible!)
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(w * 0.11, h * 0.818);
      ctx.bezierCurveTo(w * 0.24, h * 0.892, w * 0.52, h * 0.894, w * 0.64, h * 0.812);
      ctx.bezierCurveTo(w * 0.51, h * 0.842, w * 0.29, h * 0.842, w * 0.11, h * 0.818);
      ctx.closePath();

      const springG = ctx.createLinearGradient(w * 0.14, h * 0.81, w * 0.62, h * 0.88);
      if (isNight) {
        springG.addColorStop(0, "#1E4250");
        springG.addColorStop(0.5, "#153240");
        springG.addColorStop(1, "#0E202C");
      } else if (isDusk) {
        springG.addColorStop(0, "#B48D7A");
        springG.addColorStop(0.45, "#527478");
        springG.addColorStop(1, "#324E56");
      } else {
        springG.addColorStop(0, "#75A6A6");
        springG.addColorStop(0.52, "#4A8486");
        springG.addColorStop(1, "#32646A");
      }
      ctx.fillStyle = springG;
      ctx.fill();
      ctx.strokeStyle = isNight ? "rgba(74, 108, 120, 0.35)" : "rgba(232, 212, 174, 0.58)";
      ctx.lineWidth = 1.0;
      ctx.stroke();

      ctx.clip();
      // Delicate shimmer strokes across the crescent water
      for (let i = 0; i < 11; i++) {
        const sy = h * (0.822 + i * 0.0055);
        const sx = w * (0.18 + seededRand(i * 17.3) * 0.38) + (reducedMotion ? 0 : Math.sin(t * 1.4 + i) * 3);
        ctx.fillStyle = isNight ? "rgba(182, 214, 232, 0.24)" : "rgba(255, 250, 236, 0.34)";
        ctx.fillRect(sx, sy, 8 + (i % 3) * 6, 0.85);
      }
      ctx.restore();

      // Delicate oasis reed blades tucking gently along inner crescent shore
      ctx.strokeStyle = isNight ? "#16241E" : isDusk ? "#5A4E36" : "#627344";
      ctx.lineWidth = 0.9;
      for (const [rx, ry] of [[0.14, 0.822], [0.19, 0.830], [0.56, 0.834], [0.60, 0.822]]) {
        for (let b = -1; b <= 1; b++) {
          ctx.beginPath();
          ctx.moveTo(w * rx + b * 2, h * ry);
          ctx.quadraticCurveTo(w * rx + b * 4, h * ry - 5, w * rx + b * 5.5, h * ry - 9);
          ctx.stroke();
        }
      }
      ctx.restore();

      // 6. Detailed Tang-Dynasty Yueyaquan Pavilion (月泉阁, x: 70%, y: 79.5%)
      ctx.save();
      const gx = w * 0.71;
      const gy = h * 0.805;
      const tileLit = isNight ? "#2B323E" : isDusk ? "#5C4742" : "#565B62";
      const tileSh = isNight ? "#1A1F29" : isDusk ? "#3A2B2A" : "#3B4048";
      const ribCol = "rgba(255, 244, 224, 0.14)";
      const redCol = isNight ? "#3A2020" : isDusk ? "#78342A" : "#8A3E32";
      const wallSt = isNight ? "#28282E" : isDusk ? "#B8957A" : "#D6CAB8";

      // Stone terrace plinth
      ctx.fillStyle = isNight ? "#20242E" : "#9E8D78";
      ctx.fillRect(gx - w * 0.11, gy - 2, w * 0.22, 6);
      // Lower pavilion hall + columns
      ctx.fillStyle = wallSt;
      ctx.fillRect(gx - w * 0.088, gy - h * 0.036, w * 0.176, h * 0.034);
      ctx.fillStyle = redCol;
      for (const fx of [-0.082, -0.042, 0.042, 0.082]) {
        ctx.fillRect(gx + fx * w - 1, gy - h * 0.036, 2, h * 0.034);
      }
      // Lower glowing Tang lattice windows (extinguishing at 00:00!)
      const g1 = evalWindowGlow(DUNHUANG_WINS[0], phase, nightHr, t, dt, reducedMotion);
      drawGlowingPane(ctx, gx - w * 0.032, gy - h * 0.028, w * 0.064, h * 0.022, false, g1, DUNHUANG_WINS[0], "#26201E", weather, phase);
      drawCurvedTileRoof(ctx, gx, gy - h * 0.056, w * 0.16, w * 0.25, h * 0.023, 3.0, tileLit, tileSh, ribCol, snowy);

      // Upper Tang pavilion tier
      ctx.fillStyle = wallSt;
      ctx.fillRect(gx - w * 0.054, gy - h * 0.078, w * 0.108, h * 0.024);
      const g2 = evalWindowGlow(DUNHUANG_WINS[1], phase, nightHr, t, dt, reducedMotion);
      drawGlowingPane(ctx, gx - w * 0.024, gy - h * 0.072, w * 0.048, h * 0.016, false, g2, DUNHUANG_WINS[1], "#26201E", weather, phase);
      drawCurvedTileRoof(ctx, gx, gy - h * 0.098, w * 0.08, w * 0.18, h * 0.022, 3.4, tileLit, tileSh, ribCol, snowy);

      // Delicate eaves lanterns on Yueyaquan Pavilion (turn off at 00:00!)
      if (lightsOn > 0.02) {
        drawWarmLantern(ctx, gx - w * 0.092, gy - h * 0.034, 1.8, lightsOn * 0.9, "255, 178, 92", "255, 240, 202", weather);
        drawWarmLantern(ctx, gx + w * 0.092, gy - h * 0.034, 1.8, lightsOn * 0.9, "255, 178, 92", "255, 240, 202", weather);
        drawWaterShimmer(ctx, w * 0.56, h * 0.822, h * 0.034, 8, "255, 190, 108", 0.34 * lightsOn, t, 4.1);
      }
      ctx.restore();

      // 7. Sculpted Foreground Sand Drift Sweeping Across Lower Rim (adds photographic depth!)
      drawSculptedDune(
        [[-0.04, 0.91], [0.22, 0.875], [0.56, 0.945], [0.84, 0.89], [1.04, 0.92]],
        [[0.22, 0.875], [0.32, 0.94], [0.46, 1.02]],
        1.02,
        isNight ? "#1E2230" : isDusk ? "#B87544" : "#CFA26C",
        isNight ? "#11141E" : isDusk ? "#7C4B32" : "#A87F52",
        isNight ? "#121520" : isDusk ? "#5C3628" : "#8A6542",
        isNight ? "#0B0D14" : isDusk ? "#3E231D" : "#6D4F34",
        0.1
      );
    }
  });
})();
