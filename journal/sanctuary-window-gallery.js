/**
 * Sanctuary Window Gallery — 10 Curated World & Natural-Wonder Watercolor Vistas
 * Registers 10 additional switchable window scenes into window.StudyWindowScenes:
 *  1. kyoto_pagoda      — 京都东山 · 五重塔 (Japan, Heritage)
 *  2. westlake_leifeng  — 杭州西湖 · 雷峰残照 (China, Heritage)
 *  3. guilin_lijiang    — 桂林漓江 · 烟雨峰林 (China, Nature)
 *  4. paris_seine       — 巴黎塞纳 · 铁塔夜色 (France, Heritage)
 *  5. swiss_alps        — 瑞士雪峰 · 阿尔卑斯 (Switzerland, Nature)
 *  6. norway_aurora     — 挪威峡湾 · 极光木屋 (Norway, Nature)
 *  7. santorini_aegean  — 爱琴海崖 · 圣托里尼 (Greece, Heritage)
 *  8. fuji_kawaguchi    — 富士河口 · 逆富士影 (Japan, Nature)
 *  9. dunhuang_desert   — 大漠敦煌 · 月牙鸣沙 (China, Heritage)
 * 10. ocean_lighthouse  — 北海孤屿 · 守望灯塔 (Ocean, Nature)
 *
 * Every scene dynamically adapts across 4 Seasons (春夏秋冬), 4 Circadian Phases
 * (晨/午/暮/夜), and 4 Live Weathers (晴/雾/雨/雪), with silky architectural night lights
 * and bespoke living micro-animations.
 */
(function () {
  "use strict";

  const api = window.StudyWindowScenes;
  if (!api || !api.register || !api.helpers) return;

  const {
    seededRand,
    drawSoftMistBand,
    createWindowSchedule,
    evalWindowGlow,
    drawGlowingPane,
    drawSnowCap
  } = api.helpers;

  /* ============================================================================
     SHARED ARTISTIC & OPTICAL HELPERS FOR ALL 10 SCENES
     ============================================================================ */
  const washStates = new Map();
  function smoothNightWash(key, phase, dt, reducedMotion) {
    const target = phase === "night" ? 1 : phase === "dusk" ? 0.45 : 0;
    let st = washStates.get(key);
    if (!st) {
      st = { val: target, lastPhase: phase };
      washStates.set(key, st);
      return st.val;
    }
    if (reducedMotion) {
      st.val = target;
      return st.val;
    }
    const safeDt = Math.max(0.008, Math.min(0.08, Number(dt) || 0.016));
    st.val += (target - st.val) * (1 - Math.exp(-safeDt * 1.55));
    if (Math.abs(target - st.val) < 0.003) st.val = target;
    return st.val;
  }

  // Animated shimmering reflection column on water (for lanterns, moons, towers, cabins)
  function drawWaterShimmer(ctx, cx, yStart, length, baseWidth, rgbStr, alpha, t, seed = 1) {
    if (alpha <= 0.01 || length <= 2) return;
    ctx.save();
    const bands = Math.max(5, Math.min(18, Math.round(length / 5.5)));
    for (let i = 0; i < bands; i++) {
      const f = i / bands;
      const y = yStart + f * length;
      const sway = Math.sin(t * 2.1 + i * 1.15 + seed) * (1.2 + f * 3.4);
      const bw = Math.max(1.2, baseWidth * (1 - f * 0.48) * (0.72 + 0.38 * Math.sin(t * 2.9 + i * 1.9 + seed)));
      const a = alpha * Math.pow(1 - f, 1.18) * (0.75 + 0.25 * Math.cos(t * 1.7 + i));
      ctx.fillStyle = `rgba(${rgbStr}, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(cx + sway, y, bw, Math.max(0.85, 1.35 + f * 0.9), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Expanding concentric rain rings on water surfaces when weather === "rain"
  function drawRainWaterRipples(ctx, w, h, waterTopFrac, waterBotFrac, t, phase, reducedMotion) {
    if (reducedMotion) return;
    ctx.save();
    const col = phase === "night" ? "188, 212, 236" : "242, 248, 252";
    for (let i = 0; i < 8; i++) {
      const cycle = ((t * 0.72 + seededRand(i * 19.7 + 4.1) * 5) % 1.45) / 1.45;
      const rx = (0.08 + seededRand(i * 31.3 + Math.floor(t * 0.5 + i)) * 0.84) * w;
      const ry = (waterTopFrac + 0.03 + seededRand(i * 47.1 + 2.2) * Math.max(0.04, waterBotFrac - waterTopFrac - 0.05)) * h;
      const rad = 2.5 + cycle * 11;
      const alpha = (1 - cycle) * (phase === "night" ? 0.28 : 0.36);
      ctx.strokeStyle = `rgba(${col}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(rx, ry, rad, rad * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Graceful gliding birds / egrets / gulls across daytime sky
  function drawGlidingBirds(ctx, w, h, t, count, yBase, spread, col, speed, seed = 1, reducedMotion = false) {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.05;
    ctx.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const progress = reducedMotion
        ? (0.28 + i * 0.14) % 1
        : ((t * speed + seededRand(i * 11.3 + seed) * 1.4) % 1.35) - 0.16;
      if (progress < -0.1 || progress > 1.1) continue;
      const bx = progress * w;
      const by = (yBase + Math.sin(t * 0.9 + i * 2.1 + seed) * spread + (i % 3 - 1) * 0.025) * h;
      const wing = reducedMotion ? 2.4 : Math.sin(t * 5.8 + i * 1.9 + seed) * 3.1;
      const span = 3.8 + (i % 2) * 1.5;
      ctx.beginPath();
      ctx.moveTo(bx - span, by - wing);
      ctx.quadraticCurveTo(bx - span * 0.45, by - Math.abs(wing) * 0.7 - 1.2, bx, by);
      ctx.quadraticCurveTo(bx + span * 0.45, by - Math.abs(wing) * 0.7 - 1.2, bx + span, by - wing);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Soft glowing warm lantern orb (for Kyoto eaves, West Lake boat, Guilin raft, Fuji Torii)
  function drawWarmLantern(ctx, x, y, r, glow, tint = "255, 194, 110", core = "255, 244, 212", weather = "clear") {
    if (glow <= 0.02) return;
    ctx.save();
    const haloMul = weather === "rain" ? 5.6 : weather === "cloudy" ? 4.8 : 4.0;
    const haloR = r * haloMul;
    const rg = ctx.createRadialGradient(x, y, r * 0.2, x, y, haloR);
    rg.addColorStop(0, `rgba(${tint}, ${(glow * 0.48).toFixed(3)})`);
    rg.addColorStop(0.45, `rgba(${tint}, ${(glow * 0.16).toFixed(3)})`);
    rg.addColorStop(1, `rgba(${tint}, 0)`);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, haloR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(${core}, ${Math.min(0.96, glow * 0.96).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 1.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Painterly alpine conifer / spruce tree
  function drawSpruce(ctx, tx, by, th, tw, colTop, colBot, snowAmt = 0, sway = 0) {
    const g = ctx.createLinearGradient(tx, by - th, tx, by);
    g.addColorStop(0, colTop);
    g.addColorStop(1, colBot);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(tx + sway, by - th);
    ctx.lineTo(tx - tw * 0.28 + sway * 0.7, by - th * 0.66);
    ctx.lineTo(tx - tw * 0.16 + sway * 0.6, by - th * 0.63);
    ctx.lineTo(tx - tw * 0.44 + sway * 0.35, by - th * 0.34);
    ctx.lineTo(tx - tw * 0.28 + sway * 0.25, by - th * 0.31);
    ctx.lineTo(tx - tw * 0.56, by);
    ctx.lineTo(tx + tw * 0.56, by);
    ctx.lineTo(tx + tw * 0.28 + sway * 0.25, by - th * 0.31);
    ctx.lineTo(tx + tw * 0.44 + sway * 0.35, by - th * 0.34);
    ctx.lineTo(tx + tw * 0.16 + sway * 0.6, by - th * 0.63);
    ctx.lineTo(tx + tw * 0.28 + sway * 0.7, by - th * 0.66);
    ctx.closePath();
    ctx.fill();

    if (snowAmt > 0.1) {
      ctx.fillStyle = `rgba(244, 249, 255, ${(0.72 * snowAmt).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(tx + sway, by - th);
      ctx.lineTo(tx - tw * 0.26 + sway * 0.68, by - th * 0.67);
      ctx.lineTo(tx + tw * 0.26 + sway * 0.68, by - th * 0.67);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Cozy village/chalet/machiya window schedule ensuring intimate architectural scenes always glow warmly at dusk/night
  function createCozyWindowSchedule(seedOffset, count, litRatio = 0.78) {
    const base = createWindowSchedule(seedOffset, count);
    base.forEach((sc, idx) => {
      const r = seededRand(idx * 23.17 + seedOffset * 9.7 + 1.3);
      if (r < litRatio || idx === 0) {
        sc.isEveningLit = true;
        sc.isNightOwl = r < litRatio * 0.82 || idx === 0;
        sc.isEarlyLit = r < litRatio * 0.68 || idx === 0;
        sc.curfew = 29.0;
        sc.maxIntensity = Math.max(0.74, Math.min(0.95, 0.74 + seededRand(idx * 7.1 + seedOffset) * 0.21));
        sc.onsetDelay = 0.04 + seededRand(idx * 13.7 + seedOffset) * 0.55;
      }
    });
    return base;
  }

  // Painterly organic watercolor blossom / maple / canopy cluster (layered puffs, never flat ovals)
  function drawCanopyCluster(ctx, cx, cy, rx, ry, colMain, colHi, seed, snowy = false) {
    ctx.save();
    // Soft deep underside shadow puff
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = "rgba(18, 22, 26, 0.34)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + ry * 0.34, rx * 0.92, ry * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    // 9 organic watercolor foliage puffs with varied scale & highlight placement
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2 + seededRand(seed + i * 2.1) * 0.5;
      const dist = i === 0 ? 0 : (0.34 + seededRand(seed + i * 4.3) * 0.58);
      const ox = Math.cos(ang) * rx * dist;
      const oy = Math.sin(ang) * ry * dist - (i >= 5 ? ry * 0.16 : 0);
      const r1 = rx * (0.30 + seededRand(seed + i * 7.1) * 0.28);
      const r2 = ry * (0.34 + seededRand(seed + i * 9.3) * 0.28);
      ctx.fillStyle = i >= 5 ? colHi : colMain;
      ctx.globalAlpha = i >= 5 ? 0.86 : 0.92;
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy + oy, r1, r2, (seededRand(seed + i * 11.7) - 0.5) * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    if (snowy) {
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = "#F2F6FA";
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.ellipse(cx + k * rx * 0.36, cy - ry * (0.38 - Math.abs(k) * 0.08), rx * 0.36, ry * 0.20, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function makeStandardSky(phase, weather, dayTop, dayMid, dayLow, dayHor, duskPal, nightPal) {
    const gloomy = weather === "rain" || weather === "cloudy";
    if (phase === "night") {
      return gloomy ? ["#0A0F18", "#141D2A", "#202A36", "#2A3440"] : nightPal;
    }
    if (phase === "dusk") {
      return gloomy ? ["#323A4A", "#575563", "#7E6F6F", "#9E8A81"] : duskPal;
    }
    if (weather === "snow") {
      return ["#7E8FA0", "#A6B5C2", "#CCD5DC", "#E2E7EB"];
    }
    if (weather === "rain") {
      return ["#526472", "#748692", "#9AA8B0", "#BCC5C8"];
    }
    if (weather === "cloudy") {
      return ["#6D808E", "#94A4AE", "#BAC5CA", "#D6DCDE"];
    }
    if (phase === "morning") {
      return [dayTop, dayMid, "#DFD8CA", "#F2E6D4"];
    }
    return [dayTop, dayMid, dayLow, dayHor];
  }

  /* ============================================================================
     SCENE 3: KYOTO HIGASHIYAMA — YASAKA FIVE-STORY PAGODA (京都东山 · 五重塔)
     ============================================================================ */
  const KYOTO_WINS = createCozyWindowSchedule(101, 22, 0.74);

  api.register({
    id: "kyoto_pagoda",
    name: "京都东山 · 五重塔（朝西 · 樱枫灯火）",
    shortName: "京都五重塔",
    cardTitle: "京都 · 五重塔",
    cardSub: "朝西 · 樱枫灯火",
    category: "heritage",
    swatchColors: ["#D68B78", "#4A362C", "#E8B6C0"],
    facingAzDeg: 270,
    facingLabel: "朝西",
    subtitle: "朝西窗 · 八坂五重塔 · 町家格子灯影与摇曳红灯笼",
    showFramingBranches: "subtle",
    windowOptics: {
      facingAzDeg: 270,
      halfFovXDeg: 74,
      minAltDeg: 6,
      moonMinAltDeg: 6,
      maxAltDeg: 72,
      skyBottomY: 0.64,
      skyTopY: 0.11,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather, season) {
      const dusk = season === "autumn"
        ? ["#2E3354", "#864D5D", "#DA7E56", "#F7C58A"]
        : ["#354162", "#8B5E6E", "#DF8E66", "#F6CCA0"];
      const night = ["#0A1020", "#162038", "#232C44", "#2F364B"];
      const day = season === "spring"
        ? ["#769EC2", "#A9C6DC", "#E4D7D2", "#F4E5DC"]
        : season === "autumn"
          ? ["#6488AC", "#9AB5C8", "#DFCEBA", "#F1DEC6"]
          : ["#6894B8", "#9BC0D6", "#D2D9D6", "#ECE5D6"];
      return makeStandardSky(phase, weather, day[0], day[1], day[2], day[3], dusk, night);
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, nightHr, reducedMotion } = env;
      const nw = smoothNightWash("kyoto", phase, dt, reducedMotion);
      const snowy = weather === "snow" || (season === "winter" && weather !== "clear");
      const misty = weather === "cloudy" || weather === "rain" || weather === "snow";
      const isNight = phase === "night";
      const isDusk = phase === "dusk";

      // 1. Distant Higashiyama wooded hill behind the pagoda
      ctx.save();
      const hillGrad = ctx.createLinearGradient(0, h * 0.54, 0, h * 0.84);
      if (isNight) {
        hillGrad.addColorStop(0, "#1A2232");
        hillGrad.addColorStop(1, "#0E131D");
      } else if (isDusk) {
        hillGrad.addColorStop(0, season === "autumn" ? "#7C4546" : "#5A4B5A");
        hillGrad.addColorStop(1, "#352932");
      } else if (season === "spring") {
        hillGrad.addColorStop(0, "#859F82");
        hillGrad.addColorStop(1, "#5C755E");
      } else if (season === "autumn") {
        hillGrad.addColorStop(0, "#9E6444");
        hillGrad.addColorStop(1, "#6C3E2D");
      } else if (season === "winter") {
        hillGrad.addColorStop(0, "#6E787C");
        hillGrad.addColorStop(1, "#4B5458");
      } else {
        hillGrad.addColorStop(0, "#5B7E62");
        hillGrad.addColorStop(1, "#3D5B45");
      }
      ctx.fillStyle = hillGrad;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.66);
      ctx.quadraticCurveTo(w * 0.28, h * 0.55, w * 0.56, h * 0.61);
      ctx.quadraticCurveTo(w * 0.82, h * 0.53, w, h * 0.63);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Atmospheric valley haze
      drawSoftMistBand(ctx, w, h, 0.56, 0.18, isNight ? "130, 152, 188" : isDusk ? "244, 188, 152" : "244, 238, 232", misty ? 0.28 : 0.12, Math.sin(t * 0.2) * 5);

      // 2. Hero Landmark: Yasaka Five-Story Pagoda (x = 0.675, framed cleanly in right panes free of center mullion!)
      const px = w * 0.675;
      const pBaseY = h * 0.77;
      const pTopY = h * 0.335;
      const pH = pBaseY - pTopY;

      // Warm temple architectural uplight on pagoda silhouette at dusk/night
      if (nw > 0.03) {
        const upG = ctx.createRadialGradient(px, pBaseY - pH * 0.38, 6, px, pBaseY - pH * 0.38, w * 0.38);
        upG.addColorStop(0, `rgba(255, 202, 124, ${(0.36 * nw).toFixed(3)})`);
        upG.addColorStop(0.55, `rgba(244, 166, 86, ${(0.13 * nw).toFixed(3)})`);
        upG.addColorStop(1, "rgba(240, 162, 86, 0)");
        ctx.fillStyle = upG;
        ctx.beginPath();
        ctx.arc(px, pBaseY - pH * 0.38, w * 0.38, 0, Math.PI * 2);
        ctx.fill();
      }

      const roofCol = isNight ? "#1B212E" : isDusk ? "#35282D" : "#3E434A";
      const woodCol = isNight ? "#332624" : isDusk ? "#583A32" : "#5D4234";
      const underEaveLit = isNight ? "rgba(255, 206, 126, 0.72)" : "rgba(255, 212, 146, 0.38)";

      // Sorin spire (相轮宝顶)
      ctx.save();
      ctx.strokeStyle = isNight ? "#6D6258" : isDusk ? "#9C7860" : "#5B544E";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, pTopY - h * 0.068);
      ctx.lineTo(px, pTopY + 3);
      ctx.stroke();
      for (let r = 0; r < 5; r++) {
        const ry = pTopY - h * 0.05 + r * 3.4;
        ctx.beginPath();
        ctx.moveTo(px - 2.4, ry);
        ctx.lineTo(px + 2.4, ry);
        ctx.stroke();
      }

      // 5 tiered curved eaves (top -> bottom)
      for (let tier = 0; tier < 5; tier++) {
        const tf = tier / 4; // 0 = top, 1 = bottom
        const ty = pTopY + tf * (pH * 0.82);
        const bodyW = w * (0.095 + tf * 0.075);
        const roofW = bodyW * 1.68;
        const tierH = pH * 0.165;

        // Core timber story
        ctx.fillStyle = woodCol;
        ctx.fillRect(px - bodyW * 0.5, ty + 4, bodyW, tierH);

        // Warm interior light glow filtering gently beneath eaves at night
        if (nw > 0.04) {
          ctx.fillStyle = underEaveLit;
          ctx.globalAlpha = nw * (0.65 + 0.2 * Math.sin(t * 0.5 + tier));
          ctx.fillRect(px - bodyW * 0.36, ty + 6, bodyW * 0.72, 2.2);
          ctx.globalAlpha = 1;
        }

        // Curved upturned Japanese tiled roof (反宇飞檐)
        ctx.fillStyle = roofCol;
        ctx.beginPath();
        ctx.moveTo(px - bodyW * 0.45, ty - 1);
        ctx.quadraticCurveTo(px - roofW * 0.36, ty + 4.5, px - roofW * 0.54, ty + 2.5);
        ctx.lineTo(px - roofW * 0.49, ty + 8.5);
        ctx.quadraticCurveTo(px, ty + 10.5, px + roofW * 0.49, ty + 8.5);
        ctx.lineTo(px + roofW * 0.54, ty + 2.5);
        ctx.quadraticCurveTo(px + roofW * 0.36, ty + 4.5, px + bodyW * 0.45, ty - 1);
        ctx.closePath();
        ctx.fill();

        if (snowy) {
          drawSnowCap(ctx, px - roofW * 0.48, ty + 3.2, roofW * 0.96, 2.2);
        }
      }
      ctx.restore();

      // 3. Seasonal Blossom / Crimson Maple Trees Framing Midground Around Pagoda
      const foliageColors = {
        spring: { main: isNight ? "#3A2C38" : isDusk ? "#D4969A" : "#F0C4CE", hi: isNight ? "#523B4B" : "#FBE4EA" },
        summer: { main: isNight ? "#15231E" : isDusk ? "#3E4A36" : "#446B46", hi: isNight ? "#22342C" : "#6A945D" },
        autumn: { main: isNight ? "#361D1C" : isDusk ? "#A8442C" : "#C44E32", hi: isNight ? "#4E2A24" : "#E48642" },
        winter: { main: isNight ? "#1E222A" : "#5A5652", hi: isNight ? "#2F3640" : "#7B746E" }
      }[season];

      drawCanopyCluster(ctx, w * 0.24, h * 0.72, w * 0.16, h * 0.052, foliageColors.main, foliageColors.hi, 12.4, snowy);
      drawCanopyCluster(ctx, w * 0.86, h * 0.71, w * 0.18, h * 0.056, foliageColors.main, foliageColors.hi, 23.1, snowy);
      drawCanopyCluster(ctx, w * 0.43, h * 0.75, w * 0.11, h * 0.038, foliageColors.main, foliageColors.hi, 34.7, snowy);

      // 4. Foreground Traditional Machiya Wooden Townhouses Along Ascending Sannenzaka Slope
      const houses = [
        { x: -0.02, y: 0.76, w: 0.26, h: 0.25, roofY: 0.735, cols: 3 },
        { x: 0.21, y: 0.79, w: 0.24, h: 0.22, roofY: 0.768, cols: 3 },
        { x: 0.43, y: 0.815, w: 0.20, h: 0.20, roofY: 0.794, cols: 2 },
        { x: 0.62, y: 0.795, w: 0.21, h: 0.22, roofY: 0.774, cols: 2 },
        { x: 0.80, y: 0.765, w: 0.23, h: 0.25, roofY: 0.742, cols: 3 }
      ];
      let wIdx = 0;
      const wallCol = isNight ? "#1C1718" : isDusk ? "#463532" : "#544238";
      const tileCol = isNight ? "#131720" : isDusk ? "#2D252B" : "#373C44";
      const glassDay = isNight ? "#10141C" : "#383534";

      houses.forEach((hs, idx) => {
        const hx = hs.x * w;
        const hy = hs.y * h;
        const hw = hs.w * w;
        const hh = hs.h * h;
        const ry = hs.roofY * h;

        // Timber wall
        ctx.fillStyle = wallCol;
        ctx.fillRect(hx, hy, hw, hh);

        // Sloped kawara tiled roof
        ctx.fillStyle = tileCol;
        ctx.beginPath();
        ctx.moveTo(hx - 4, hy + 2);
        ctx.lineTo(hx + hw * 0.1, ry);
        ctx.lineTo(hx + hw * 0.9, ry);
        ctx.lineTo(hx + hw + 4, hy + 2);
        ctx.closePath();
        ctx.fill();
        if (snowy) drawSnowCap(ctx, hx, ry, hw, 2.8);

        // Shoji paper-screen glowing windows (2 rows)
        for (let row = 0; row < 2; row++) {
          for (let col = 0; col < hs.cols; col++) {
            const sc = KYOTO_WINS[wIdx++ % KYOTO_WINS.length];
            const glow = evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion);
            const wx = hx + hw * (0.14 + (col / hs.cols) * 0.74);
            const wy = hy + hh * (0.14 + row * 0.34);
            const ww = (hw / hs.cols) * 0.48;
            const wh = hh * 0.2;
            drawGlowingPane(ctx, wx, wy, ww, wh, false, glow, sc, glassDay, weather, phase);
          }
        }

        // Swaying vermilion chochin lantern hanging under machiya eave (Signature Micro-Animation!)
        if (idx === 0 || idx === 1 || idx === 3) {
          const swing = reducedMotion ? 0 : Math.sin(t * 1.45 + idx * 2.1) * 1.8;
          const lx = hx + hw * (idx === 0 ? 0.72 : idx === 1 ? 0.78 : 0.26) + swing;
          const ly = hy + 9.5;
          ctx.strokeStyle = isNight ? "#58463E" : "#3A2C26";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(lx - swing * 0.8, hy + 1);
          ctx.lineTo(lx, ly - 3);
          ctx.stroke();
          const lanGlow = Math.max(0.32, nw * (0.94 + 0.08 * Math.sin(t * 2.2 + idx)));
          drawWarmLantern(ctx, lx, ly, 3.4, lanGlow, "252, 126, 78", "255, 232, 184", weather);
        }
      });

      // Cobblestone lane reflection shimmer in rain/night
      if (nw > 0.08 && weather === "rain") {
        drawWaterShimmer(ctx, w * 0.52, h * 0.89, h * 0.1, 14, "250, 176, 108", 0.32 * nw, t, 4.2);
      }

      if (misty) {
        drawSoftMistBand(ctx, w, h, 0.70, 0.18, isNight ? "128, 148, 184" : "240, 236, 232", 0.22, -Math.sin(t * 0.22) * 5);
      }
    }
  });

  /* ============================================================================
     SCENE 4: HANGZHOU WEST LAKE — LEIFENG PAGODA & THREE POOLS (杭州西湖 · 雷峰残照)
     ============================================================================ */
  const WESTLAKE_WINS = createCozyWindowSchedule(202, 14, 0.92);

  api.register({
    id: "westlake_leifeng",
    name: "杭州西湖 · 雷峰残照（朝西南 · 泛舟映月）",
    shortName: "西湖雷峰",
    cardTitle: "西湖 · 雷峰塔",
    cardSub: "朝西南 · 泛舟映月",
    category: "heritage",
    swatchColors: ["#E4A46E", "#4A6E72", "#2D4D4A"],
    facingAzDeg: 220,
    facingLabel: "朝西南",
    subtitle: "朝西南窗 · 雷峰夕照与三潭石塔 · 乌篷小舟慢摇水面",
    showFramingBranches: "subtle",
    windowOptics: {
      facingAzDeg: 220,
      halfFovXDeg: 76,
      minAltDeg: 5,
      moonMinAltDeg: 5,
      maxAltDeg: 76,
      skyBottomY: 0.62,
      skyTopY: 0.11,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather, season) {
      const dusk = ["#304264", "#8B5E68", "#DE8E5C", "#F8CE90"];
      const night = ["#08101E", "#122138", "#1E304A", "#2B3F56"];
      const day = season === "spring"
        ? ["#74A2C2", "#A4C6D6", "#D9DED6", "#EFE7D6"]
        : season === "autumn"
          ? ["#6B92B4", "#9FB9C8", "#DFD2BE", "#F2E2C8"]
          : ["#6896B8", "#9EC0D2", "#CFE0DA", "#EAE6D8"];
      return makeStandardSky(phase, weather, day[0], day[1], day[2], day[3], dusk, night);
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, nightHr, reducedMotion, moon } = env;
      const nw = smoothNightWash("westlake", phase, dt, reducedMotion);
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow";
      const misty = weather === "cloudy" || weather === "rain" || snowy;
      const horizonY = h * 0.67;

      // 1. Distant misty Qiantang / West Lake outer mountain range
      ctx.save();
      const farG = ctx.createLinearGradient(0, h * 0.54, 0, horizonY);
      farG.addColorStop(0, isNight ? "#1A2738" : isDusk ? "#7C6472" : misty ? "#98AAB2" : "#8FA9AE");
      farG.addColorStop(1, isNight ? "#121C2A" : isDusk ? "#584654" : "#6F898E");
      ctx.fillStyle = farG;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.quadraticCurveTo(w * 0.22, h * 0.56, w * 0.45, h * 0.61);
      ctx.quadraticCurveTo(w * 0.72, h * 0.54, w, h * 0.60);
      ctx.lineTo(w, horizonY);
      ctx.closePath();
      ctx.fill();

      // 2. Xizhao Hill (夕照山) on left-center + Leifeng Pagoda (雷峰塔)
      const hillG = ctx.createLinearGradient(0, h * 0.59, 0, horizonY + 4);
      const hillTop = isNight ? "#141E26" : isDusk ? "#4A3A3A" : season === "autumn" ? "#8E5E3E" : season === "spring" ? "#5E8458" : "#3E624A";
      const hillBot = isNight ? "#0B1117" : isDusk ? "#2D2224" : season === "autumn" ? "#5E3E2A" : "#294436";
      hillG.addColorStop(0, hillTop);
      hillG.addColorStop(1, hillBot);
      ctx.fillStyle = hillG;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 2);
      ctx.lineTo(0, h * 0.625);
      ctx.quadraticCurveTo(w * 0.28, h * 0.575, w * 0.56, horizonY + 2);
      ctx.closePath();
      ctx.fill();

      // Leifeng Octagonal Bronze-Gold Pagoda at x = 0.29
      const lx = w * 0.29;
      const lBase = h * 0.605;
      const lTop = h * 0.415;
      const lH = lBase - lTop;
      const pagBody = isNight ? "#2B221C" : isDusk ? "#5C3D2C" : "#6B503C";
      const pagRoof = isNight ? "#1E1A18" : isDusk ? "#442D22" : "#4E3E32";

      // Soft warm golden glow halo around pagoda at dusk/night
      if (nw > 0.03) {
        const pg = ctx.createRadialGradient(lx, lBase - lH * 0.45, 4, lx, lBase - lH * 0.45, w * 0.25);
        pg.addColorStop(0, `rgba(255, 204, 118, ${(0.34 * nw).toFixed(3)})`);
        pg.addColorStop(0.55, `rgba(244, 166, 76, ${(0.11 * nw).toFixed(3)})`);
        pg.addColorStop(1, "rgba(244, 166, 76, 0)");
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(lx, lBase - lH * 0.45, w * 0.25, 0, Math.PI * 2);
        ctx.fill();
      }

      // Spire
      ctx.strokeStyle = isNight ? "#D6A866" : "#8B6F4E";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(lx, lTop - h * 0.038);
      ctx.lineTo(lx, lTop + 2);
      ctx.stroke();

      for (let tier = 0; tier < 5; tier++) {
        const tf = tier / 4;
        const ty = lTop + tf * (lH * 0.82);
        const bw = w * (0.075 + tf * 0.055);
        const rw = bw * 1.56;
        const th = lH * 0.175;
        ctx.fillStyle = pagBody;
        ctx.fillRect(lx - bw * 0.5, ty + 3, bw, th);

        // Staggered golden illuminated pagoda stories
        const sc = WESTLAKE_WINS[tier];
        const gVal = evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion);
        if (gVal > 0.02) {
          ctx.fillStyle = `rgba(255, 214, 134, ${(0.88 * gVal).toFixed(3)})`;
          ctx.fillRect(lx - bw * 0.38, ty + 5, bw * 0.76, 2.8);
        }

        // Upturned Chinese flying eave
        ctx.fillStyle = pagRoof;
        ctx.beginPath();
        ctx.moveTo(lx - bw * 0.42, ty);
        ctx.quadraticCurveTo(lx - rw * 0.35, ty + 4, lx - rw * 0.54, ty + 1.8);
        ctx.lineTo(lx - rw * 0.47, ty + 6.5);
        ctx.lineTo(lx + rw * 0.47, ty + 6.5);
        ctx.lineTo(lx + rw * 0.54, ty + 1.8);
        ctx.quadraticCurveTo(lx + rw * 0.35, ty + 4, lx + bw * 0.42, ty);
        ctx.closePath();
        ctx.fill();
        if (snowy) drawSnowCap(ctx, lx - rw * 0.45, ty + 2, rw * 0.9, 1.8);
      }

      // 3. Su Causeway / Broken Bridge Arch on Far Right (断桥残雪)
      const brY = horizonY + 1;
      ctx.fillStyle = isNight ? "#18202B" : isDusk ? "#544242" : "#767978";
      ctx.beginPath();
      ctx.moveTo(w * 0.62, brY);
      ctx.quadraticCurveTo(w * 0.80, brY - 12, w * 0.98, brY);
      ctx.lineTo(w * 0.98, brY + 3);
      ctx.quadraticCurveTo(w * 0.80, brY - 5, w * 0.62, brY + 3);
      ctx.closePath();
      ctx.fill();
      if (snowy) drawSnowCap(ctx, w * 0.66, brY - 5.5, w * 0.28, 2.2);

      // 4. Mirror-Calm West Lake Water Surface (y: 0.67..1.00)
      const waterG = ctx.createLinearGradient(0, horizonY, 0, h);
      if (isNight) {
        waterG.addColorStop(0, "#192A3D");
        waterG.addColorStop(0.5, "#111F30");
        waterG.addColorStop(1, "#09121C");
      } else if (isDusk) {
        waterG.addColorStop(0, "#D99668");
        waterG.addColorStop(0.45, "#8E635E");
        waterG.addColorStop(1, "#3A333C");
      } else if (misty) {
        waterG.addColorStop(0, "#A9BAC0");
        waterG.addColorStop(1, "#72868D");
      } else {
        waterG.addColorStop(0, "#B8D0D0");
        waterG.addColorStop(0.5, "#7CA2A4");
        waterG.addColorStop(1, "#4E7478");
      }
      ctx.fillStyle = waterG;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      // Leifeng Pagoda golden reflection on lake water
      if (nw > 0.04) {
        drawWaterShimmer(ctx, lx, horizonY + 5, h * 0.22, 13, "255, 198, 114", 0.56 * nw, t, 2.1);
      } else if (!misty) {
        drawWaterShimmer(ctx, lx, horizonY + 5, h * 0.16, 10, "252, 232, 196", 0.24, t, 2.1);
      }
      if (isNight && moon && moon.altDeg > 4) {
        drawWaterShimmer(ctx, w * 0.66, horizonY + 4, h * 0.24, 9, "222, 236, 255", 0.34 * (0.4 + moon.illumination * 0.6), t, 7.5);
      }

      // 5. Three Pools Mirroring the Moon (三潭印月 · 3 Iconic Stone Lantern Stupas in Lake!)
      const stupas = [
        { x: 0.48, y: 0.76, s: 0.82 },
        { x: 0.68, y: 0.79, s: 1.0 },
        { x: 0.84, y: 0.75, s: 0.78 }
      ];
      stupas.forEach((st, idx) => {
        const sx = st.x * w;
        const sy = st.y * h;
        const sc = st.s;
        ctx.fillStyle = isNight ? "#222934" : "#5F6668";
        ctx.fillRect(sx - 4 * sc, sy, 8 * sc, 2.5 * sc);
        // Stone gourd orb
        ctx.beginPath();
        ctx.arc(sx, sy - 4.5 * sc, 3.8 * sc, 0, Math.PI * 2);
        ctx.fill();
        // Top mini roof cap
        ctx.beginPath();
        ctx.moveTo(sx - 5.5 * sc, sy - 7.5 * sc);
        ctx.lineTo(sx, sy - 11.5 * sc);
        ctx.lineTo(sx + 5.5 * sc, sy - 7.5 * sc);
        ctx.closePath();
        ctx.fill();
        // Warm candlelight inside stone lantern windows at dusk/night!
        const flicker = nw * (0.78 + 0.18 * Math.sin(t * 2.4 + idx * 1.8));
        if (flicker > 0.03) {
          drawWarmLantern(ctx, sx, sy - 4.5 * sc, 1.8 * sc, flicker, "255, 206, 124", "255, 246, 214", weather);
          drawWaterShimmer(ctx, sx, sy + 3, h * 0.09, 4.5 * sc, "255, 202, 118", 0.48 * flicker, t, idx + 3);
        }
      });

      // 6. Signature Living Micro-Animation: Hand-Rowed Covered Wooden Boat (乌篷小舟慢摇过湖)
      const boatCycle = reducedMotion ? 0.42 : ((t * 0.013 + 0.18) % 1.24) - 0.12;
      const bx = boatCycle * w;
      const by = h * 0.855 + Math.sin(t * 1.6) * 1.1;
      ctx.save();
      ctx.fillStyle = isNight ? "#14181F" : "#2D2A28";
      // Hull
      ctx.beginPath();
      ctx.moveTo(bx - 16, by);
      ctx.quadraticCurveTo(bx, by + 5.5, bx + 17, by - 1);
      ctx.lineTo(bx + 13, by + 4.5);
      ctx.quadraticCurveTo(bx, by + 7, bx - 13, by + 4);
      ctx.closePath();
      ctx.fill();
      // Arched bamboo canopy (乌篷)
      ctx.fillStyle = isNight ? "#1E222A" : "#443A32";
      ctx.beginPath();
      ctx.arc(bx - 1, by, 7.5, Math.PI, 0, false);
      ctx.fill();
      // Gently rowing oar
      const oarSwing = reducedMotion ? 0 : Math.sin(t * 1.9) * 3.2;
      ctx.strokeStyle = isNight ? "#323A44" : "#4E4238";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx - 10, by);
      ctx.lineTo(bx - 14 + oarSwing, by + 6);
      ctx.stroke();
      // Tiny warm bow lantern reflected in ripples!
      if (nw > 0.05) {
        drawWarmLantern(ctx, bx + 13, by - 2.5, 1.9, nw * 0.9, "255, 188, 102", "255, 240, 204", weather);
        drawWaterShimmer(ctx, bx + 13, by + 5, h * 0.07, 4.2, "255, 186, 100", 0.45 * nw, t, 8.8);
      }
      // Wake ripple behind boat
      ctx.strokeStyle = isNight ? "rgba(182, 206, 232, 0.22)" : "rgba(255, 250, 240, 0.34)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(bx - 16, by + 4);
      ctx.quadraticCurveTo(bx - 28, by + 5.2, bx - 38, by + 4.2);
      ctx.stroke();
      ctx.restore();

      // 7. Foreground Seasonal Shoreline: Summer Lotus Pads & Pink Blooms / Spring Weeping Willow / Autumn Reeds
      if (season === "summer") {
        for (let i = 0; i < 9; i++) {
          const px = (0.05 + i * 0.11 + seededRand(i * 5.2) * 0.04) * w;
          const py = h * (0.94 + seededRand(i * 8.1) * 0.05);
          ctx.fillStyle = isNight ? "#122620" : "#3E6E4A";
          ctx.beginPath();
          ctx.ellipse(px, py, 9 + (i % 3) * 3, 3.2, 0, 0, Math.PI * 2);
          ctx.fill();
          if (i % 3 === 1) {
            ctx.fillStyle = isNight ? "#6E4A56" : "#F0A4B8";
            ctx.beginPath();
            ctx.arc(px + 2, py - 2.6, 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (season === "spring") {
        // Delicate drooping weeping willow fronds on left corner
        const sway = reducedMotion ? 0 : Math.sin(t * 1.2) * 4;
        ctx.strokeStyle = isNight ? "rgba(38, 62, 48, 0.55)" : "rgba(116, 158, 96, 0.62)";
        ctx.lineWidth = 1.1;
        for (let i = 0; i < 6; i++) {
          const sx = w * (0.03 + i * 0.045);
          ctx.beginPath();
          ctx.moveTo(sx, h * 0.12);
          ctx.quadraticCurveTo(sx + sway * 0.5, h * 0.3, sx + sway, h * (0.42 + (i % 3) * 0.05));
          ctx.stroke();
        }
      }

      if (weather === "rain") {
        drawRainWaterRipples(ctx, w, h, 0.68, 0.96, t, phase, reducedMotion);
      }
      if (misty) {
        drawSoftMistBand(ctx, w, h, 0.60, 0.16, isNight ? "140, 162, 194" : "242, 240, 236", 0.28, Math.sin(t * 0.25) * 6);
      }
      ctx.restore();
    }
  });

  /* ============================================================================
     SCENE 5: GUILIN LI RIVER — MISTY KARST PEAKS & CORMORANT RAFT (桂林漓江 · 烟雨峰林)
     ============================================================================ */
  api.register({
    id: "guilin_lijiang",
    name: "桂林漓江 · 烟雨峰林（朝南 · 渔火孤舟）",
    shortName: "桂林漓江",
    cardTitle: "桂林 · 漓江峰林",
    cardSub: "朝南 · 渔火白鹭",
    category: "nature",
    swatchColors: ["#B6CECA", "#5B7E74", "#2E4F4C"],
    facingAzDeg: 180,
    facingLabel: "朝南",
    subtitle: "朝南窗 · 喀斯特水墨峰林 · 白鹭掠水与夜泊渔火竹筏",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 180,
      halfFovXDeg: 76,
      minAltDeg: 5,
      moonMinAltDeg: 5,
      maxAltDeg: 80,
      skyBottomY: 0.62,
      skyTopY: 0.11,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather, season) {
      const dusk = ["#364460", "#866872", "#D69874", "#F2CFA2"];
      const night = ["#0A121E", "#132234", "#1F3244", "#2A3E4E"];
      const day = season === "autumn"
        ? ["#7A9CB2", "#ADC4CC", "#DDD8C8", "#EFE8D8"]
        : ["#7BA6B8", "#B2CECE", "#DCE6E0", "#F0F0E8"];
      return makeStandardSky(phase, weather, day[0], day[1], day[2], day[3], dusk, night);
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, reducedMotion, moon } = env;
      const nw = smoothNightWash("guilin", phase, dt, reducedMotion);
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow";
      const misty = weather === "cloudy" || weather === "rain" || snowy;
      const waterY = h * 0.72;

      // Helper: iconic steep sugarloaf karst limestone mountain silhouettes
      const drawKarstLayer = (peaks, topCol, botCol, yBase, invert = false) => {
        const g = ctx.createLinearGradient(0, yBase - h * 0.28, 0, yBase);
        g.addColorStop(0, topCol);
        g.addColorStop(1, botCol);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-4, yBase);
        for (const pk of peaks) {
          const cx = pk.x * w;
          const pw = pk.w * w;
          const ph = pk.h * h * (invert ? -0.48 : 1);
          ctx.lineTo(cx - pw * 0.65, yBase);
          ctx.bezierCurveTo(
            cx - pw * 0.32, yBase - ph * 0.25,
            cx - pw * 0.22, yBase - ph * 0.96,
            cx, yBase - ph
          );
          ctx.bezierCurveTo(
            cx + pw * 0.22, yBase - ph * 0.96,
            cx + pw * 0.32, yBase - ph * 0.25,
            cx + pw * 0.65, yBase
          );
        }
        ctx.lineTo(w + 4, yBase);
        ctx.closePath();
        ctx.fill();
      };

      const farPeaks = [
        { x: 0.10, w: 0.24, h: 0.21 },
        { x: 0.30, w: 0.28, h: 0.29 },
        { x: 0.53, w: 0.19, h: 0.17 },
        { x: 0.74, w: 0.30, h: 0.31 },
        { x: 0.94, w: 0.22, h: 0.23 }
      ];
      const midPeaks = [
        { x: 0.05, w: 0.28, h: 0.26 },
        { x: 0.24, w: 0.20, h: 0.18 },
        { x: 0.70, w: 0.22, h: 0.21 },
        { x: 0.90, w: 0.30, h: 0.29 }
      ];

      // 1. Far misty karst peaks
      drawKarstLayer(
        farPeaks,
        isNight ? "#1D2E3F" : isDusk ? "#8A7680" : misty ? "#9AB0B2" : "#8EAFA8",
        isNight ? "#13202E" : isDusk ? "#645460" : "#70948E",
        waterY
      );
      drawSoftMistBand(ctx, w, h, 0.54, 0.18, isNight ? "148, 174, 200" : isDusk ? "240, 198, 172" : "242, 246, 242", misty ? 0.38 : 0.22, Math.sin(t * 0.22) * 8);

      // 2. Midground bold emerald/ink karst peaks
      const midTop = isNight ? "#13222E" : isDusk ? "#58484C" : season === "autumn" ? "#7C7E58" : season === "winter" ? "#5E7270" : "#4D7B68";
      const midBot = isNight ? "#0B151E" : isDusk ? "#362C32" : season === "autumn" ? "#54583D" : "#315448";
      drawKarstLayer(midPeaks, midTop, midBot, waterY);

      if (snowy) {
        // Subtle frost-snow dusting on karst ridges
        ctx.save();
        ctx.globalAlpha = 0.38;
        drawKarstLayer(midPeaks.map((p) => ({ ...p, h: p.h * 0.98 })), "#EEF4F8", "rgba(238,244,248,0)", waterY);
        ctx.restore();
      }

      // Daytime gliding white egrets (白鹭一行上青天)
      if (!isNight && weather !== "rain") {
        drawGlidingBirds(ctx, w, h, t, 3, 0.38, 0.025, isDusk ? "rgba(255, 232, 206, 0.78)" : "rgba(252, 254, 255, 0.85)", 0.032, 3.1, reducedMotion);
      }

      // 3. Glassy Jade Li River + Mirrored Karst Reflections
      const wg = ctx.createLinearGradient(0, waterY, 0, h);
      if (isNight) {
        wg.addColorStop(0, "#182A38");
        wg.addColorStop(1, "#09131B");
      } else if (isDusk) {
        wg.addColorStop(0, "#CE9A78");
        wg.addColorStop(0.55, "#745D62");
        wg.addColorStop(1, "#32303A");
      } else {
        wg.addColorStop(0, misty ? "#9EB5B4" : "#9EC0B8");
        wg.addColorStop(0.5, misty ? "#75908F" : "#6A968E");
        wg.addColorStop(1, "#3D625E");
      }
      ctx.fillStyle = wg;
      ctx.fillRect(0, waterY, w, h - waterY);

      // Soft mirrored karst shadows in the jade water
      ctx.save();
      ctx.globalAlpha = isNight ? 0.34 : 0.28;
      drawKarstLayer(midPeaks, midBot, "rgba(0,0,0,0)", waterY, true);
      ctx.restore();

      if (isNight && moon && moon.altDeg > 4) {
        drawWaterShimmer(ctx, w * 0.52, waterY + 6, h * 0.22, 10, "218, 236, 252", 0.36 * (0.4 + moon.illumination * 0.6), t, 1.5);
      }

      // 4. Signature Poetic Living Detail: Bamboo Raft with Fisherman's Glowing Cormorant Lantern (渔火孤舟)
      const raftX = (reducedMotion ? 0.44 : ((t * 0.011 + 0.32) % 1.18) - 0.09) * w;
      const raftY = h * 0.835 + Math.sin(t * 1.4) * 1.0;
      ctx.save();
      // Bamboo raft planks
      ctx.strokeStyle = isNight ? "#242C30" : "#564838";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(raftX - 18, raftY);
      ctx.lineTo(raftX + 19, raftY - 0.8);
      ctx.stroke();
      // Fisherman conical straw hat silhouette (蓑衣斗笠)
      ctx.fillStyle = isNight ? "#11171D" : "#2D2926";
      ctx.beginPath();
      ctx.moveTo(raftX - 4, raftY - 1);
      ctx.lineTo(raftX - 1, raftY - 12);
      ctx.lineTo(raftX + 3, raftY - 1);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(raftX - 7.5, raftY - 11);
      ctx.lineTo(raftX - 0.5, raftY - 15.5);
      ctx.lineTo(raftX + 6.5, raftY - 11);
      ctx.closePath();
      ctx.fill();
      // Bamboo lantern pole & warm glowing cormorant fire-basket!
      ctx.strokeStyle = isNight ? "#323A3E" : "#4E4236";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(raftX + 10, raftY);
      ctx.quadraticCurveTo(raftX + 15, raftY - 11, raftX + 18, raftY - 9);
      ctx.stroke();
      const lanternStrength = Math.max(0.24, nw * (0.98 + 0.08 * Math.sin(t * 2.8)));
      drawWarmLantern(ctx, raftX + 18, raftY - 6.5, 2.8, lanternStrength, "255, 186, 94", "255, 246, 212", weather);
      drawWaterShimmer(ctx, raftX + 18, raftY + 3, h * 0.12, 7.5, "255, 190, 102", 0.68 * lanternStrength, t, 6.2);
      ctx.restore();

      // 5. Foreground Riverside Feathered Bamboo Stalks (Right-Bottom & Left-Bottom Corner Framing)
      const sway = reducedMotion ? 0 : Math.sin(t * 1.15) * (weather === "rain" ? 5 : 2.2);
      const bambooCol = isNight ? "#12201E" : isDusk ? "#36382E" : season === "autumn" ? "#7C7444" : "#355C42";
      ctx.save();
      ctx.strokeStyle = bambooCol;
      ctx.fillStyle = bambooCol;
      const stalks = [
        { x: 0.88, top: 0.62, w: 1.8 },
        { x: 0.93, top: 0.54, w: 2.1 },
        { x: 0.97, top: 0.66, w: 1.5 },
        { x: 0.04, top: 0.72, w: 1.6 }
      ];
      for (const s of stalks) {
        const bx = s.x * w;
        ctx.lineWidth = s.w;
        ctx.beginPath();
        ctx.moveTo(bx, h + 4);
        ctx.quadraticCurveTo(bx - 5 + sway * 0.5, h * ((1 + s.top) * 0.5), bx - 10 + sway, h * s.top);
        ctx.stroke();
        // Delicate bamboo leaf tufts
        for (let k = 0; k < 4; k++) {
          const ly = h * (s.top + k * 0.065);
          const lx = bx - (4 - k) * 2.1 + sway * (1 - k * 0.2);
          ctx.beginPath();
          ctx.ellipse(lx - 6, ly, 7, 1.8, -0.35, 0, Math.PI * 2);
          ctx.ellipse(lx + 5, ly + 2, 6.5, 1.7, 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      if (weather === "rain") {
        drawRainWaterRipples(ctx, w, h, 0.73, 0.97, t, phase, reducedMotion);
      }
      drawSoftMistBand(ctx, w, h, 0.66, 0.14, isNight ? "138, 166, 192" : "242, 246, 244", misty ? 0.32 : 0.14, -Math.sin(t * 0.28) * 6);
    }
  });

  /* ============================================================================
     SCENE 6: PARIS SEINE — EIFFEL TOWER & HAUSSMANN TWILIGHT (巴黎塞纳 · 铁塔夜色)
     ============================================================================ */
  const PARIS_WINS = createCozyWindowSchedule(303, 30, 0.72);

  api.register({
    id: "paris_seine",
    name: "巴黎塞纳 · 铁塔夜色（朝西南 · 旋转探照灯）",
    shortName: "巴黎铁塔",
    cardTitle: "巴黎 · 塞纳铁塔",
    cardSub: "朝西南 · 星光灯塔",
    category: "heritage",
    swatchColors: ["#5E7094", "#D8A67A", "#2A3448"],
    facingAzDeg: 215,
    facingLabel: "朝西南",
    subtitle: "朝西南窗 · 埃菲尔铁塔与奥斯曼屋顶 · 塔顶旋转光束与塞纳倒影",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 215,
      halfFovXDeg: 74,
      minAltDeg: 6,
      moonMinAltDeg: 6,
      maxAltDeg: 72,
      skyBottomY: 0.65,
      skyTopY: 0.11,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather, season) {
      const dusk = ["#293458", "#6F5474", "#CB8372", "#F2BE94"];
      const night = ["#0A1022", "#141F3A", "#212E4D", "#2E3B58"];
      const day = season === "autumn"
        ? ["#6C8CB0", "#9CB4C8", "#D7CFC4", "#ECE2D2"]
        : ["#6D96BC", "#9EC0D8", "#D2DBE0", "#EAE7DF"];
      return makeStandardSky(phase, weather, day[0], day[1], day[2], day[3], dusk, night);
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, nightHr, reducedMotion } = env;
      const nw = smoothNightWash("paris", phase, dt, reducedMotion);
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow";
      const riverY = h * 0.80;

      // 1. Hero Landmark: Eiffel Tower Rising Cleanly at x = 0.36 (framed beautifully left of center mullion!)
      const ex = w * 0.36;
      const eBase = riverY - h * 0.04;
      const eTop = h * 0.255;
      const eH = eBase - eTop;

      // Signature Living Micro-Animation #1: Rotating Champagne Summit Beacon Sweep at Dusk/Night!
      if (nw > 0.06) {
        const sweep = reducedMotion ? 0.35 : Math.sin(t * 0.42);
        const angle = -Math.PI * 0.08 + sweep * 0.45;
        ctx.save();
        ctx.translate(ex, eTop + 6);
        for (const dir of [-1, 1]) {
          const beamLen = w * 0.65;
          const a0 = dir === 1 ? angle : angle + Math.PI;
          const grad = ctx.createLinearGradient(0, 0, Math.cos(a0) * beamLen, Math.sin(a0) * beamLen);
          grad.addColorStop(0, `rgba(255, 242, 206, ${(0.34 * nw).toFixed(3)})`);
          grad.addColorStop(0.45, `rgba(248, 224, 170, ${(0.12 * nw).toFixed(3)})`);
          grad.addColorStop(1, "rgba(248, 224, 170, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a0 - 0.055) * beamLen, Math.sin(a0 - 0.055) * beamLen);
          ctx.lineTo(Math.cos(a0 + 0.055) * beamLen, Math.sin(a0 + 0.055) * beamLen);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Warm champagne tower body halo
        const tg = ctx.createRadialGradient(ex, eTop + eH * 0.55, 4, ex, eTop + eH * 0.55, w * 0.26);
        tg.addColorStop(0, `rgba(252, 206, 130, ${(0.26 * nw).toFixed(3)})`);
        tg.addColorStop(1, "rgba(252, 206, 130, 0)");
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(ex, eTop + eH * 0.55, w * 0.26, 0, Math.PI * 2);
        ctx.fill();
      }

      // Eiffel Tower sculpted silhouette + cross-lattice
      ctx.save();
      const towerCol = isNight
        ? `rgba(${Math.round(52 + nw * 172)}, ${Math.round(50 + nw * 124)}, ${Math.round(54 + nw * 52)}, 0.94)`
        : isDusk
          ? "#5E4846"
          : "#565B64";
      ctx.fillStyle = towerCol;
      ctx.strokeStyle = towerCol;
      // Antenna needle
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ex, eTop - 10);
      ctx.lineTo(ex, eTop + 6);
      ctx.stroke();

      // Main curved silhouette
      ctx.beginPath();
      ctx.moveTo(ex - 2.2, eTop + 4);
      ctx.quadraticCurveTo(ex - 5, eTop + eH * 0.58, ex - w * 0.145, eBase);
      ctx.lineTo(ex - w * 0.075, eBase);
      ctx.quadraticCurveTo(ex, eBase - eH * 0.21, ex + w * 0.075, eBase);
      ctx.lineTo(ex + w * 0.145, eBase);
      ctx.quadraticCurveTo(ex + 5, eTop + eH * 0.58, ex + 2.2, eTop + 4);
      ctx.closePath();
      ctx.fill();

      // Viewing decks (1st & 2nd floor)
      ctx.fillRect(ex - w * 0.088, eTop + eH * 0.72, w * 0.176, 3.2);
      ctx.fillRect(ex - w * 0.052, eTop + eH * 0.48, w * 0.104, 2.6);
      ctx.fillRect(ex - 4.5, eTop + 5, 9, 3);

      // Subtle Eiffel Diamond Sparkle Twinkles at Night!
      if (nw > 0.35 && !reducedMotion) {
        for (let i = 0; i < 14; i++) {
          const spark = Math.pow(Math.max(0, Math.sin(t * 4.4 + i * 7.3)), 10);
          if (spark < 0.25) continue;
          const fy = 0.08 + seededRand(i * 9.1) * 0.84;
          const halfSpread = 2 + Math.pow(fy, 1.9) * w * 0.11;
          const sx = ex + (seededRand(i * 15.7) - 0.5) * 2 * halfSpread;
          const sy = eTop + fy * eH;
          ctx.fillStyle = `rgba(255, 250, 232, ${(spark * nw * 0.92).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // 2. Classic Parisian Haussmann Limestone Apartments & Zinc Mansard Roofs (Right & Far-Left)
      const blocks = [
        { x: -0.02, y: 0.67, w: 0.24, h: 0.14, cols: 3 },
        { x: 0.52, y: 0.64, w: 0.25, h: 0.17, cols: 4 },
        { x: 0.76, y: 0.62, w: 0.26, h: 0.19, cols: 4 }
      ];
      const stoneCol = isNight ? "#242C3C" : isDusk ? "#B88E78" : "#DBD3C4";
      const mansardCol = isNight ? "#161C28" : isDusk ? "#4A4654" : "#5D6976";
      const glassDay = isNight ? "#111722" : "#3E4A56";
      let winIdx = 0;

      for (const bl of blocks) {
        const bx = bl.x * w;
        const by = bl.y * h;
        const bw = bl.w * w;
        const bh = bl.h * h;
        // Zinc mansard roof
        ctx.fillStyle = mansardCol;
        ctx.beginPath();
        ctx.moveTo(bx + 3, by - 9);
        ctx.lineTo(bx + bw - 3, by - 9);
        ctx.lineTo(bx + bw + 1, by + 1);
        ctx.lineTo(bx - 1, by + 1);
        ctx.closePath();
        ctx.fill();
        if (snowy) drawSnowCap(ctx, bx + 2, by - 9, bw - 4, 2.6);

        // Cream limestone facade
        ctx.fillStyle = stoneCol;
        ctx.fillRect(bx, by, bw, bh);

        // Tall French windows with staggered warm amber apartment lights
        for (let row = 0; row < 3; row++) {
          for (let col = 0; col < bl.cols; col++) {
            const sc = PARIS_WINS[winIdx++ % PARIS_WINS.length];
            const glow = evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion);
            const wx = bx + bw * (0.1 + (col / bl.cols) * 0.82);
            const wy = by + bh * (0.1 + row * 0.28);
            drawGlowingPane(ctx, wx, wy, (bw / bl.cols) * 0.42, bh * 0.18, row === 0, glow, sc, glassDay, weather, phase);
          }
        }
      }

      // 3. Seasonal Quayside Plane Trees (法式悬铃木)
      const treePal = {
        spring: { m: isNight ? "#1B2922" : "#7A9C66", hi: isNight ? "#2B3C32" : "#EBCED6" },
        summer: { m: isNight ? "#15221D" : "#4D7248", hi: isNight ? "#20332B" : "#6E965E" },
        autumn: { m: isNight ? "#2D221B" : "#B67C3E", hi: isNight ? "#443224" : "#DCAA52" },
        winter: { m: isNight ? "#1C2028" : "#66625E", hi: isNight ? "#2C323E" : "#8A847E" }
      }[season];
      drawCanopyCluster(ctx, w * 0.12, riverY - 4, w * 0.13, h * 0.032, treePal.m, treePal.hi, 4.1, snowy);
      drawCanopyCluster(ctx, w * 0.62, riverY - 3, w * 0.14, h * 0.032, treePal.m, treePal.hi, 8.9, snowy);
      drawCanopyCluster(ctx, w * 0.88, riverY - 4, w * 0.14, h * 0.034, treePal.m, treePal.hi, 14.3, snowy);

      // 4. Stone Arch Bridge & Warm Parisian Boule Streetlamps Along Quai
      ctx.fillStyle = isNight ? "#1C222E" : isDusk ? "#685552" : "#9E9689";
      ctx.fillRect(0, riverY - 3, w, 6.5);
      // 3 arched bridge openings
      ctx.fillStyle = isNight ? "#0E1624" : isDusk ? "#463942" : "#5B6E7C";
      for (let a = 0; a < 3; a++) {
        ctx.beginPath();
        ctx.arc(w * (0.18 + a * 0.32), riverY + 6, w * 0.115, Math.PI, 0, false);
        ctx.fill();
      }

      // 5. Seine River With Shimmering Eiffel & Streetlamp Reflections
      const rg = ctx.createLinearGradient(0, riverY + 3, 0, h);
      rg.addColorStop(0, isNight ? "#152134" : isDusk ? "#9C6E68" : "#6D8798");
      rg.addColorStop(1, isNight ? "#09101C" : isDusk ? "#382E3A" : "#445D6E");
      ctx.fillStyle = rg;
      ctx.fillRect(0, riverY + 3, w, h - riverY);

      if (nw > 0.04) {
        drawWaterShimmer(ctx, ex, riverY + 6, h * 0.17, 15, "252, 206, 128", 0.56 * nw, t, 3.3);
        for (let s = 0; s < 5; s++) {
          const sx = w * (0.1 + s * 0.2);
          drawWarmLantern(ctx, sx, riverY - 5, 1.9, nw * 0.88, "255, 212, 138", "255, 246, 220", weather);
          drawWaterShimmer(ctx, sx, riverY + 6, h * 0.11, 4.2, "255, 208, 134", 0.44 * nw, t, s + 1.1);
        }
      }
      if (weather === "rain") {
        drawRainWaterRipples(ctx, w, h, 0.82, 0.98, t, phase, reducedMotion);
      }
    }
  });

  /* ============================================================================
     SCENE 7: SWISS ALPS — MATTERHORN PEAK, GLACIAL LAKE & CABLE CAR (瑞士雪峰 · 阿尔卑斯)
     ============================================================================ */
  const ALPS_WINS = createCozyWindowSchedule(404, 14, 0.88);

  api.register({
    id: "swiss_alps",
    name: "瑞士雪峰 · 阿尔卑斯（朝南 · 雪山木屋缆车）",
    shortName: "瑞士雪峰",
    cardTitle: "瑞士 · 阿尔卑斯",
    cardSub: "朝南 · 雪峰木屋",
    category: "nature",
    swatchColors: ["#7AA8CE", "#EDF2F7", "#2F5B58"],
    facingAzDeg: 180,
    facingLabel: "朝南",
    subtitle: "朝南窗 · 冰川尖峰与翡翠湖 · 袅袅炊烟木屋与缓行高山缆车",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 180,
      halfFovXDeg: 76,
      minAltDeg: 8,
      moonMinAltDeg: 7,
      maxAltDeg: 80,
      skyBottomY: 0.56,
      skyTopY: 0.10,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather, season) {
      const dusk = ["#283C64", "#7C6482", "#DC9474", "#F6CCA4"];
      const night = ["#070E1E", "#101E36", "#1C2E4A", "#283D58"];
      const day = season === "winter"
        ? ["#5685B4", "#8DB4D4", "#C8DCE8", "#E6EFF4"]
        : ["#4D82B8", "#84B2D8", "#C2DCE8", "#E4ECEC"];
      return makeStandardSky(phase, weather, day[0], day[1], day[2], day[3], dusk, night);
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, nightHr, reducedMotion } = env;
      const nw = smoothNightWash("alps", phase, dt, reducedMotion);
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow" || season === "winter";
      const lakeY = h * 0.74;

      // 1. Majestic Sculpted Matterhorn / Alpine Massif (Curved Arête Ridges & Faceted Snow Couloirs)
      const peakX = w * 0.42;
      const peakY = h * 0.30;
      const rockLit = isNight ? "#2B3A50" : isDusk ? "#B88078" : "#77889B";
      const rockMid = isNight ? "#1E2B3E" : isDusk ? "#84626E" : "#5B6D80";
      const rockShade = isNight ? "#131C2B" : isDusk ? "#4A3E52" : "#3E4F62";
      const snowLit = isNight ? "#98B2D0" : isDusk ? "#F8CBB0" : "#F6F9FD";
      const snowShade = isNight ? "#485E7A" : isDusk ? "#A4808E" : "#BCCEE2";

      // Distant flanking snowy alpine chain (soft painterly massif behind hero peak)
      ctx.fillStyle = rockMid;
      ctx.beginPath();
      ctx.moveTo(0, lakeY);
      ctx.lineTo(0, h * 0.56);
      ctx.quadraticCurveTo(w * 0.10, h * 0.49, w * 0.21, h * 0.47);
      ctx.quadraticCurveTo(w * 0.34, h * 0.52, w * 0.62, h * 0.50);
      ctx.quadraticCurveTo(w * 0.74, h * 0.41, w * 0.84, h * 0.43);
      ctx.quadraticCurveTo(w * 0.92, h * 0.48, w, h * 0.52);
      ctx.lineTo(w, lakeY);
      ctx.closePath();
      ctx.fill();

      // Snow shoulders on right alpine ridge
      ctx.fillStyle = snowShade;
      ctx.globalAlpha = snowy ? 0.84 : 0.52;
      ctx.beginPath();
      ctx.moveTo(w * 0.84, h * 0.43);
      ctx.quadraticCurveTo(w * 0.77, h * 0.47, w * 0.70, h * 0.55);
      ctx.lineTo(w * 0.80, h * 0.54);
      ctx.lineTo(w * 0.90, h * 0.58);
      ctx.quadraticCurveTo(w * 0.88, h * 0.49, w * 0.84, h * 0.43);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // Main Hero Matterhorn Peak: gracefully curved West Arête (sunlit) & East Face (dramatic shaded granite)
      ctx.fillStyle = rockLit;
      ctx.beginPath();
      ctx.moveTo(w * 0.04, lakeY);
      ctx.quadraticCurveTo(w * 0.18, h * 0.58, w * 0.28, h * 0.49);
      ctx.quadraticCurveTo(w * 0.36, h * 0.41, peakX - 2, peakY + 4);
      ctx.quadraticCurveTo(peakX + 2, peakY - 1, peakX + 5, peakY + 5);
      ctx.quadraticCurveTo(peakX + w * 0.04, h * 0.52, peakX + w * 0.08, lakeY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = rockShade;
      ctx.beginPath();
      ctx.moveTo(peakX + 2, peakY);
      ctx.quadraticCurveTo(peakX + w * 0.08, h * 0.44, w * 0.62, h * 0.58);
      ctx.quadraticCurveTo(w * 0.74, h * 0.65, w * 0.84, lakeY);
      ctx.lineTo(peakX + w * 0.05, lakeY);
      ctx.quadraticCurveTo(peakX + w * 0.03, h * 0.53, peakX + 2, peakY);
      ctx.closePath();
      ctx.fill();

      // Seasonal Glacial Snow Couloirs & Ridges (sculpted organic snow tongues, never flat triangles!)
      const snowDepth = snowy ? 0.84 : season === "spring" ? 0.62 : season === "autumn" ? 0.54 : 0.44;
      const snowBotY = peakY + (lakeY - peakY) * snowDepth;
      ctx.fillStyle = snowLit;
      ctx.beginPath();
      ctx.moveTo(peakX + 1, peakY);
      ctx.quadraticCurveTo(peakX - w * 0.06, peakY + (snowBotY - peakY) * 0.45, peakX - w * (0.12 + snowDepth * 0.18), snowBotY);
      ctx.lineTo(peakX - w * 0.09, snowBotY - 14);
      ctx.lineTo(peakX - w * 0.03, snowBotY - 3);
      ctx.lineTo(peakX + w * 0.01, snowBotY - 16);
      ctx.lineTo(peakX + w * 0.04, snowBotY - 6);
      ctx.quadraticCurveTo(peakX + w * 0.02, peakY + (snowBotY - peakY) * 0.46, peakX + 1, peakY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = snowShade;
      ctx.beginPath();
      ctx.moveTo(peakX + 2, peakY + 2);
      ctx.quadraticCurveTo(peakX + w * 0.07, peakY + (snowBotY - peakY) * 0.45, peakX + w * (0.10 + snowDepth * 0.16), snowBotY - 2);
      ctx.lineTo(peakX + w * 0.10, snowBotY - 15);
      ctx.lineTo(peakX + w * 0.04, snowBotY - 6);
      ctx.quadraticCurveTo(peakX + w * 0.02, peakY + (snowBotY - peakY) * 0.46, peakX + 2, peakY + 2);
      ctx.closePath();
      ctx.fill();

      // Whisper-soft alpine ridge cloud banner trailing behind peak shoulder
      drawSoftMistBand(ctx, w, h, 0.58, 0.12, isNight ? "128, 154, 188" : "244, 248, 252", snowy ? 0.24 : 0.14, Math.sin(t * 0.24) * 6);

      // 2. Signature Micro-Animation: Diagonal Mountain Cable-Car Gliding Up Alpine Slope!
      const cStartX = w * 0.12, cStartY = h * 0.67;
      const cEndX = w * 0.86, cEndY = h * 0.46;
      ctx.save();
      ctx.strokeStyle = isNight ? "rgba(148, 174, 206, 0.25)" : "rgba(70, 82, 94, 0.34)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(cStartX, cStartY);
      ctx.lineTo(cEndX, cEndY);
      ctx.stroke();

      const cablePos = reducedMotion ? 0.56 : 0.18 + 0.64 * (0.5 + 0.5 * Math.sin(t * 0.14));
      const cx = cStartX + (cEndX - cStartX) * cablePos;
      const cy = cStartY + (cEndY - cStartY) * cablePos;
      // Gondola hanger & Swiss red cabin
      ctx.strokeStyle = isNight ? "#6D7E94" : "#3E4A56";
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy + 4.5);
      ctx.stroke();
      ctx.fillStyle = isNight ? "#8E2E2B" : "#C43B34";
      ctx.fillRect(cx - 3.6, cy + 4.5, 7.2, 5.2);
      // Warm cabin interior window
      ctx.fillStyle = nw > 0.1 ? `rgba(255, 224, 152, ${(0.9 * nw).toFixed(3)})` : "rgba(235, 244, 250, 0.72)";
      ctx.fillRect(cx - 2.2, cy + 5.6, 4.4, 2.2);
      if (nw > 0.15) {
        drawWarmLantern(ctx, cx, cy + 7, 1.5, nw * 0.72, "255, 212, 134", "255, 246, 220", weather);
      }
      ctx.restore();

      // 3. Emerald Alpine Glacial Lake (y: 0.74..0.88)
      const lg = ctx.createLinearGradient(0, lakeY, 0, h * 0.90);
      if (isNight) {
        lg.addColorStop(0, "#15283C");
        lg.addColorStop(1, "#0B1622");
      } else if (isDusk) {
        lg.addColorStop(0, "#B88476");
        lg.addColorStop(1, "#4B485C");
      } else {
        lg.addColorStop(0, snowy ? "#7FA4B8" : "#4E98A2");
        lg.addColorStop(1, snowy ? "#4A6E82" : "#2B626E");
      }
      ctx.fillStyle = lg;
      ctx.fillRect(0, lakeY, w, h * 0.18);

      // Shimmering snow-peak reflection in lake
      drawWaterShimmer(ctx, peakX, lakeY + 4, h * 0.11, 16, isNight ? "160, 192, 228" : "245, 250, 255", isNight ? 0.24 : 0.34, t, 4.4);

      // 4. Foreground Alpine Meadow / Snowy Bank + Timber Chalets & Spruce Trees
      const bankCol = snowy
        ? isNight ? "#5B6D82" : "#E8EFF4"
        : isNight
          ? "#15211C"
          : season === "autumn"
            ? "#8E6F3A"
            : "#4B7448";
      ctx.fillStyle = bankCol;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.855);
      ctx.quadraticCurveTo(w * 0.38, h * 0.825, w * 0.74, h * 0.86);
      ctx.quadraticCurveTo(w * 0.90, h * 0.84, w, h * 0.85);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Spruce / Golden Larch Forest
      const spTop = isNight ? "#122022" : season === "autumn" ? "#C28C3C" : "#355E44";
      const spBot = isNight ? "#0B1418" : season === "autumn" ? "#845824" : "#1F3C2C";
      const spSnow = snowy ? 0.9 : 0;
      const sway = reducedMotion ? 0 : Math.sin(t * 1.1) * 1.1;
      [
        [0.06, 0.90, 0.11, 0.065],
        [0.14, 0.91, 0.13, 0.072],
        [0.21, 0.89, 0.095, 0.056],
        [0.74, 0.90, 0.12, 0.068],
        [0.83, 0.91, 0.14, 0.078],
        [0.93, 0.92, 0.11, 0.064]
      ].forEach(([tx, by, th, tw], i) => {
        drawSpruce(ctx, tx * w, by * h, th * h, tw * w, spTop, spBot, spSnow, sway * (i % 2 ? 1 : -0.7));
      });

      // 2 Cozy Swiss Timber Chalets With Glowing Windows & Gently Curling Woodsmoke!
      const chalets = [
        { x: 0.31, y: 0.825, w: 0.17, h: 0.095 },
        { x: 0.54, y: 0.845, w: 0.14, h: 0.082 }
      ];
      chalets.forEach((ch, idx) => {
        const cx = ch.x * w;
        const cy = ch.y * h;
        const cw = ch.w * w;
        const chH = ch.h * h;

        // Curling gentle chimney woodsmoke puffs
        const chimX = cx + cw * 0.72;
        const chimY = cy - chH * 0.42;
        ctx.fillStyle = isNight ? "#242A34" : "#5A463A";
        ctx.fillRect(chimX - 2, chimY, 4, chH * 0.3);
        if (!reducedMotion && (snowy || isNight || isDusk)) {
          for (let s = 0; s < 4; s++) {
            const p = ((t * 0.28 + s * 0.25 + idx * 0.4) % 1);
            const sx = chimX + Math.sin(t * 0.9 + s * 2) * 3 + p * 8;
            const sy = chimY - p * 22;
            ctx.fillStyle = `rgba(232, 236, 242, ${((1 - p) * 0.28).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, 2.2 + p * 4.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Timber body
        ctx.fillStyle = isNight ? "#241D1A" : "#6D4F3B";
        ctx.fillRect(cx, cy, cw, chH);
        // Gable roof
        ctx.fillStyle = isNight ? "#191E28" : "#443630";
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy + 2);
        ctx.lineTo(cx + cw * 0.5, cy - chH * 0.52);
        ctx.lineTo(cx + cw + 5, cy + 2);
        ctx.closePath();
        ctx.fill();
        if (snowy) {
          ctx.strokeStyle = "rgba(246, 250, 255, 0.92)";
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(cx - 4, cy + 1);
          ctx.lineTo(cx + cw * 0.5, cy - chH * 0.52);
          ctx.lineTo(cx + cw + 4, cy + 1);
          ctx.stroke();
        }
        // Warm glowing chalet windows
        for (let k = 0; k < 3; k++) {
          const sc = ALPS_WINS[idx * 4 + k];
          const glow = evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion);
          drawGlowingPane(ctx, cx + cw * (0.14 + k * 0.28), cy + chH * 0.28, cw * 0.18, chH * 0.34, false, glow, sc, isNight ? "#121720" : "#3A3634", weather, phase);
        }
      });

      if (weather === "rain") drawRainWaterRipples(ctx, w, h, 0.75, 0.85, t, phase, reducedMotion);
      if (weather === "cloudy") drawSoftMistBand(ctx, w, h, 0.48, 0.18, "236, 242, 248", 0.30, Math.sin(t * 0.2) * 7);
    }
  });

  /* ============================================================================
     SCENE 8: NORWAY LOFOTEN FJORD — AURORA BOREALIS & RED STILT CABINS (挪威峡湾 · 极光木屋)
     ============================================================================ */
  const NORWAY_WINS = createCozyWindowSchedule(505, 16, 0.88);

  api.register({
    id: "norway_aurora",
    name: "挪威峡湾 · 极光木屋（朝北 · 动态北极光）",
    shortName: "挪威极光",
    cardTitle: "挪威 · 极光峡湾",
    cardSub: "朝北 · 极光木屋",
    category: "nature",
    swatchColors: ["#122A3A", "#46D6A6", "#8F362C"],
    facingAzDeg: 0,
    facingLabel: "朝北",
    subtitle: "朝北窗 · 罗弗敦冰川峡湾 · 夜间动态翡翠北极光与红木屋暖灯",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 0,
      halfFovXDeg: 72,
      minAltDeg: 10,
      moonMinAltDeg: 8,
      maxAltDeg: 70,
      skyBottomY: 0.60,
      skyTopY: 0.10,
      allowDirectSun: "auto"
    },
    getSkyPalette(phase, weather, season) {
      const dusk = ["#1E2E4D", "#4A5272", "#9A747C", "#D4A48E"];
      const night = ["#040C18", "#08182A", "#0D2436", "#143044"];
      const day = season === "summer"
        ? ["#4B7EA4", "#7AA6C4", "#B6CFDC", "#DCE4E6"]
        : ["#597C98", "#88A4B8", "#BDCCD4", "#DCE2E4"];
      return makeStandardSky(phase, weather, day[0], day[1], day[2], day[3], dusk, night);
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, nightHr, reducedMotion } = env;
      const nw = smoothNightWash("norway", phase, dt, reducedMotion);
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow" || season === "winter";
      const fjordY = h * 0.72;

      // 1. SIGNATURE LIVING WONDER: Flowing Multi-Ribbon Aurora Borealis Curtains Across Northern Night Sky!
      if (nw > 0.08 && weather !== "rain") {
        const auroraVis = nw * (weather === "cloudy" ? 0.52 : weather === "snow" ? 0.72 : 1.0);
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const ribbons = [
          { yBase: 0.26, amp: 0.048, freq: 2.9, speed: 0.55, c1: "64, 248, 178", c2: "74, 190, 238", hFrac: 0.24 },
          { yBase: 0.36, amp: 0.040, freq: 2.3, speed: -0.42, c1: "92, 242, 168", c2: "168, 112, 242", hFrac: 0.21 }
        ];
        for (const rb of ribbons) {
          const cols = 42;
          for (let i = 0; i < cols; i++) {
            const nx = i / (cols - 1);
            const x = nx * w;
            const wave = Math.sin(nx * rb.freq * Math.PI + t * rb.speed) * rb.amp + Math.cos(nx * 5.2 - t * 0.35) * 0.018;
            const baseY = (rb.yBase + wave) * h;
            const colH = rb.hFrac * h * (0.65 + 0.35 * Math.sin(nx * 7.5 + t * 0.8));
            const edgeFade = Math.sin(nx * Math.PI);
            const a = auroraVis * edgeFade * (0.30 + 0.16 * Math.sin(t * 1.1 + i * 0.45));
            const cg = ctx.createLinearGradient(x, baseY - colH, x, baseY + colH * 0.22);
            cg.addColorStop(0, `rgba(${rb.c2}, 0)`);
            cg.addColorStop(0.30, `rgba(${rb.c2}, ${(a * 0.54).toFixed(3)})`);
            cg.addColorStop(0.76, `rgba(${rb.c1}, ${a.toFixed(3)})`);
            cg.addColorStop(1, `rgba(${rb.c1}, 0)`);
            ctx.fillStyle = cg;
            ctx.fillRect(x - w / cols * 0.85, baseY - colH, (w / cols) * 1.9, colH * 1.25);
          }
        }
        ctx.restore();
      }

      // 2. Sculpted Lofoten Granite Sea-Cliffs & Fjord Headlands (Asymmetrical Stepped Ridges, Not Identical Triangles)
      const farCragCol = isNight ? "#122133" : isDusk ? "#4A485E" : "#627484";
      const nearCragLit = isNight ? "#16263A" : isDusk ? "#464358" : season === "autumn" ? "#6D5B52" : "#4D5F6E";
      const nearCragCol = isNight ? "#0B1522" : isDusk ? "#2D2E40" : season === "autumn" ? "#50423C" : "#32404D";
      const cragSnow = isNight ? "#7A9CB8" : "#EDF3F8";

      // Distant fjord wall spanning the center channel
      ctx.fillStyle = farCragCol;
      ctx.beginPath();
      ctx.moveTo(0, fjordY);
      ctx.lineTo(0, h * 0.56);
      ctx.lineTo(w * 0.14, h * 0.48);
      ctx.lineTo(w * 0.26, h * 0.53);
      ctx.lineTo(w * 0.44, h * 0.62);
      ctx.lineTo(w * 0.56, h * 0.58);
      ctx.lineTo(w * 0.72, h * 0.46);
      ctx.lineTo(w * 0.88, h * 0.52);
      ctx.lineTo(w, h * 0.56);
      ctx.lineTo(w, fjordY);
      ctx.closePath();
      ctx.fill();

      // Left steep Lofoten granite promontory (Olstinden-inspired asymmetric cliff)
      ctx.fillStyle = nearCragCol;
      ctx.beginPath();
      ctx.moveTo(0, fjordY);
      ctx.lineTo(0, h * 0.46);
      ctx.lineTo(w * 0.10, h * 0.43);
      ctx.lineTo(w * 0.22, h * 0.52);
      ctx.lineTo(w * 0.34, h * 0.61);
      ctx.lineTo(w * 0.44, fjordY);
      ctx.closePath();
      ctx.fill();
      // Lit granite ridge facet + soft gradient snow drift on left cliff
      const leftSnowG = ctx.createLinearGradient(w * 0.10, h * 0.43, w * 0.28, h * 0.65);
      leftSnowG.addColorStop(0, snowy ? cragSnow : nearCragLit);
      leftSnowG.addColorStop(1, nearCragCol);
      ctx.fillStyle = leftSnowG;
      ctx.globalAlpha = snowy ? 0.72 : 0.78;
      ctx.beginPath();
      ctx.moveTo(w * 0.10, h * 0.43);
      ctx.quadraticCurveTo(w * 0.18, h * 0.51, w * 0.30, h * 0.61);
      ctx.lineTo(w * 0.20, h * 0.65);
      ctx.quadraticCurveTo(w * 0.11, h * 0.56, w * 0.04, h * 0.50);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // Right soaring Reinebringen cliff wall plunging sharply into the fjord
      ctx.fillStyle = nearCragCol;
      ctx.beginPath();
      ctx.moveTo(w * 0.57, fjordY);
      ctx.lineTo(w * 0.68, h * 0.57);
      ctx.lineTo(w * 0.79, h * 0.41);
      ctx.lineTo(w * 0.87, h * 0.45);
      ctx.lineTo(w, h * 0.50);
      ctx.lineTo(w, fjordY);
      ctx.closePath();
      ctx.fill();
      const rightSnowG = ctx.createLinearGradient(w * 0.79, h * 0.41, w * 0.66, h * 0.68);
      rightSnowG.addColorStop(0, snowy ? cragSnow : nearCragLit);
      rightSnowG.addColorStop(1, nearCragCol);
      ctx.fillStyle = rightSnowG;
      ctx.globalAlpha = snowy ? 0.74 : 0.80;
      ctx.beginPath();
      ctx.moveTo(w * 0.79, h * 0.41);
      ctx.quadraticCurveTo(w * 0.73, h * 0.53, w * 0.63, h * 0.66);
      ctx.lineTo(w * 0.77, h * 0.63);
      ctx.quadraticCurveTo(w * 0.84, h * 0.54, w * 0.88, h * 0.46);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // 3. Deep Calm Arctic Fjord Water With Aurora & Cabin Reflections
      const fg = ctx.createLinearGradient(0, fjordY, 0, h);
      fg.addColorStop(0, isNight ? "#0C1E2E" : isDusk ? "#525268" : "#446A80");
      fg.addColorStop(1, isNight ? "#050D16" : isDusk ? "#222534" : "#223E50");
      ctx.fillStyle = fg;
      ctx.fillRect(0, fjordY, w, h - fjordY);

      if (nw > 0.1 && weather !== "rain") {
        drawWaterShimmer(ctx, w * 0.46, fjordY + 6, h * 0.22, 34, "72, 224, 168", 0.28 * nw, t, 2.7);
      }

      // 4. Iconic Lofoten Red Wooden Stilt Fishermen's Cabins (Rorbuer) on Left & Right Piers
      const cabins = [
        { x: 0.08, y: 0.76, w: 0.18, h: 0.11 },
        { x: 0.26, y: 0.78, w: 0.15, h: 0.095 },
        { x: 0.68, y: 0.77, w: 0.19, h: 0.105 }
      ];
      const redWall = isNight ? "#4C1C1B" : isDusk ? "#7E322B" : "#9E382E";
      const roofDark = isNight ? "#141A24" : "#2F3640";

      cabins.forEach((cb, idx) => {
        const cx = cb.x * w;
        const cy = cb.y * h;
        const cw = cb.w * w;
        const ch = cb.h * h;

        // Timber stilts standing in fjord water
        ctx.strokeStyle = isNight ? "#192028" : "#3E342D";
        ctx.lineWidth = 1.4;
        for (let st = 0; st < 4; st++) {
          const sx = cx + cw * (0.1 + st * 0.26);
          ctx.beginPath();
          ctx.moveTo(sx, cy + ch);
          ctx.lineTo(sx, cy + ch + 14);
          ctx.stroke();
        }

        // Red timber cabin body & white corner trim
        ctx.fillStyle = redWall;
        ctx.fillRect(cx, cy, cw, ch);
        ctx.fillStyle = isNight ? "rgba(216, 224, 232, 0.35)" : "rgba(248, 248, 248, 0.72)";
        ctx.fillRect(cx, cy, 1.3, ch);
        ctx.fillRect(cx + cw - 1.3, cy, 1.3, ch);

        // Pitched Nordic roof
        ctx.fillStyle = roofDark;
        ctx.beginPath();
        ctx.moveTo(cx - 3, cy + 1);
        ctx.lineTo(cx + cw * 0.5, cy - ch * 0.48);
        ctx.lineTo(cx + cw + 3, cy + 1);
        ctx.closePath();
        ctx.fill();
        if (snowy) {
          ctx.strokeStyle = "rgba(244, 249, 255, 0.92)";
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(cx - 2, cy);
          ctx.lineTo(cx + cw * 0.5, cy - ch * 0.48);
          ctx.lineTo(cx + cw + 2, cy);
          ctx.stroke();
        }

        // Cozy amber windows + vertical water reflection shimmer!
        for (let k = 0; k < 2; k++) {
          const sc = NORWAY_WINS[idx * 3 + k];
          const glow = Math.max(nw * (k === 0 ? 0.84 : 0.55), evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion));
          const wx = cx + cw * (0.18 + k * 0.42);
          const wy = cy + ch * 0.28;
          drawGlowingPane(ctx, wx, wy, cw * 0.24, ch * 0.34, false, glow, sc, isNight ? "#121A24" : "#2D3842", weather, phase);
          if (glow > 0.05) {
            drawWaterShimmer(ctx, wx + cw * 0.12, cy + ch + 8, h * 0.12, 6.2, "255, 202, 118", 0.62 * glow, t, idx * 3 + k);
          }
        }
      });

      // Tiny glowing wooden pier beacon lamp
      if (nw > 0.05) {
        drawWarmLantern(ctx, w * 0.47, h * 0.855, 2.0, nw * 0.9, "255, 206, 126", "255, 246, 218", weather);
        drawWaterShimmer(ctx, w * 0.47, h * 0.87, h * 0.11, 4.5, "255, 204, 124", 0.48 * nw, t, 9.1);
      }
      if (weather === "rain") drawRainWaterRipples(ctx, w, h, 0.74, 0.97, t, phase, reducedMotion);
    }
  });

  /* ============================================================================
     SCENE 9: SANTORINI AEGEAN CLIFF — WHITEWASHED DOMES & SAILBOAT (爱琴海崖 · 圣托里尼)
     ============================================================================ */
  const SANTO_WINS = createCozyWindowSchedule(606, 20, 0.78);

  api.register({
    id: "santorini_aegean",
    name: "爱琴海崖 · 圣托里尼（朝西 · 蓝顶白墙帆影）",
    shortName: "圣托里尼",
    cardTitle: "希腊 · 圣托里尼",
    cardSub: "朝西 · 蓝顶白帆",
    category: "heritage",
    swatchColors: ["#5C9CD2", "#F7F3EC", "#1C5DA8"],
    facingAzDeg: 265,
    facingLabel: "朝西",
    subtitle: "朝西窗 · 爱琴海悬崖蓝顶教堂 · 晚霞灯火与微晃白帆",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 265,
      halfFovXDeg: 76,
      minAltDeg: 4,
      moonMinAltDeg: 5,
      maxAltDeg: 78,
      skyBottomY: 0.62,
      skyTopY: 0.10,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather, season) {
      const dusk = ["#2B4170", "#8A5E7A", "#E48D64", "#FAD09A"];
      const night = ["#081226", "#102242", "#1B345A", "#26446C"];
      const day = season === "summer"
        ? ["#2E78B8", "#5FA4D6", "#A6D2EA", "#DFEEF6"]
        : ["#4A88BE", "#7EB4DA", "#BDD9E8", "#E6EEF0"];
      return makeStandardSky(phase, weather, day[0], day[1], day[2], day[3], dusk, night);
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, nightHr, reducedMotion } = env;
      const nw = smoothNightWash("santorini", phase, dt, reducedMotion);
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow";
      const seaY = h * 0.63;

      // 1. Deep Sapphire Aegean Sea + Distant Caldera Island
      const sg = ctx.createLinearGradient(0, seaY, 0, h);
      if (isNight) {
        sg.addColorStop(0, "#102440");
        sg.addColorStop(1, "#071222");
      } else if (isDusk) {
        sg.addColorStop(0, "#D4886A");
        sg.addColorStop(0.45, "#685872");
        sg.addColorStop(1, "#2A344E");
      } else {
        sg.addColorStop(0, weather === "rain" ? "#4F6B7E" : "#286CA4");
        sg.addColorStop(0.55, weather === "rain" ? "#3A5466" : "#1C5286");
        sg.addColorStop(1, "#123860");
      }
      ctx.fillStyle = sg;
      ctx.fillRect(0, seaY, w, h - seaY);

      // Distant volcanic caldera island on left horizon
      ctx.fillStyle = isNight ? "#142236" : isDusk ? "#6B5666" : "#6E8598";
      ctx.beginPath();
      ctx.moveTo(0, seaY + 1);
      ctx.quadraticCurveTo(w * 0.16, seaY - 14, w * 0.36, seaY + 1);
      ctx.closePath();
      ctx.fill();

      // Shimmering Mediterranean sun/moon glints on Aegean water
      if (weather === "clear") {
        drawWaterShimmer(
          ctx,
          w * 0.28,
          seaY + 5,
          h * 0.18,
          22,
          isNight ? "206, 226, 252" : isDusk ? "255, 206, 146" : "255, 252, 240",
          isNight ? 0.28 : 0.42,
          t,
          5.1
        );
      }

      // 2. Signature Micro-Animation: Tiny White Aegean Sailboat Gently Bobbing on Sea!
      const sailX = (reducedMotion ? 0.22 : 0.12 + ((t * 0.008) % 0.34)) * w;
      const sailY = h * 0.72 + Math.sin(t * 1.9) * 1.1;
      ctx.save();
      ctx.fillStyle = isNight ? "#8AA0BA" : "#FFFDF8";
      ctx.beginPath();
      ctx.moveTo(sailX, sailY - 12);
      ctx.lineTo(sailX + 6.5, sailY - 1);
      ctx.lineTo(sailX, sailY - 1);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sailX - 1, sailY - 10);
      ctx.lineTo(sailX - 5.2, sailY - 1);
      ctx.lineTo(sailX - 1, sailY - 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = isNight ? "#22344A" : "#3E5468";
      ctx.fillRect(sailX - 6, sailY - 1, 13, 2.2);
      ctx.restore();

      // 3. Volcanic Cliff Terrace & Cascading Whitewashed Cycladic Homes (Right & Lower Foreground)
      ctx.fillStyle = isNight ? "#1E1F2A" : isDusk ? "#644D4D" : "#7D6B62";
      ctx.beginPath();
      ctx.moveTo(w * 0.34, h);
      ctx.lineTo(w * 0.42, h * 0.82);
      ctx.lineTo(w * 0.62, h * 0.68);
      ctx.lineTo(w, h * 0.59);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      const whiteLit = isNight ? "#485872" : isDusk ? "#F2CEB8" : "#F8F5EE";
      const whiteShade = isNight ? "#2E3B50" : isDusk ? "#B8938E" : "#D6D1C8";
      const domeCol = isNight ? "#1A3D6E" : isDusk ? "#245492" : "#1D64B2";
      const domeHi = isNight ? "#2E5E9E" : "#4490DB";
      const glassDay = isNight ? "#121C2C" : "#2D4B6A";

      // Tiered whitewashed cubes cascading down the cliff
      const cubes = [
        { x: 0.66, y: 0.60, w: 0.24, h: 0.13, dome: true },
        { x: 0.48, y: 0.69, w: 0.24, h: 0.13, dome: true },
        { x: 0.72, y: 0.73, w: 0.28, h: 0.14, dome: false },
        { x: 0.28, y: 0.82, w: 0.28, h: 0.18, dome: false },
        { x: 0.55, y: 0.84, w: 0.26, h: 0.16, dome: false },
        { x: 0.80, y: 0.85, w: 0.22, h: 0.15, dome: false }
      ];
      let wIdx = 0;

      cubes.forEach((cb) => {
        const cx = cb.x * w;
        const cy = cb.y * h;
        const cw = cb.w * w;
        const ch = cb.h * h;

        // Lit front & shaded side
        ctx.fillStyle = whiteLit;
        ctx.fillRect(cx, cy, cw * 0.74, ch);
        ctx.fillStyle = whiteShade;
        ctx.fillRect(cx + cw * 0.74, cy + 2, cw * 0.26, ch);

        // Iconic Cobalt-Blue Cycladic Church Dome!
        if (cb.dome) {
          const dx = cx + cw * 0.42;
          const dr = cw * 0.32;
          const dg = ctx.createRadialGradient(dx - dr * 0.3, cy - dr * 0.4, 2, dx, cy, dr);
          dg.addColorStop(0, domeHi);
          dg.addColorStop(1, domeCol);
          ctx.fillStyle = dg;
          ctx.beginPath();
          ctx.arc(dx, cy + 1, dr, Math.PI, 0, false);
          ctx.closePath();
          ctx.fill();
          // Tiny white cross atop dome
          ctx.strokeStyle = whiteLit;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(dx, cy - dr - 5);
          ctx.lineTo(dx, cy - dr + 1);
          ctx.moveTo(dx - 2.4, cy - dr - 3);
          ctx.lineTo(dx + 2.4, cy - dr - 3);
          ctx.stroke();
        }
        if (snowy) drawSnowCap(ctx, cx, cy, cw * 0.74, 2.2);

        // Arched Aegean windows glowing warmly at dusk/night
        for (let k = 0; k < 2; k++) {
          const sc = SANTO_WINS[wIdx++ % SANTO_WINS.length];
          const glow = evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion);
          drawGlowingPane(ctx, cx + cw * (0.14 + k * 0.32), cy + ch * 0.26, cw * 0.18, ch * 0.32, true, glow, sc, glassDay, weather, phase);
        }

        // Warm cliffside terrace fairy lantern
        if (nw > 0.05) {
          drawWarmLantern(ctx, cx + cw * 0.06, cy + ch * 0.16, 1.6, nw * 0.84, "255, 204, 126", "255, 246, 218", weather);
        }
      });

      // Seasonal Bougainvillea cascading over foreground cliff terrace (Spring/Summer vibrant magenta!)
      if (season === "spring" || season === "summer") {
        drawCanopyCluster(
          ctx,
          w * 0.36,
          h * 0.85,
          w * 0.11,
          h * 0.035,
          isNight ? "#581C3E" : "#C83B78",
          isNight ? "#7A2A56" : "#EC6CA4",
          61.2,
          snowy
        );
      }

      if (weather === "rain") drawRainWaterRipples(ctx, w, h, 0.64, 0.84, t, phase, reducedMotion);
    }
  });

  /* ============================================================================
     SCENE 10: MOUNT FUJI & LAKE KAWAGUCHI — MIRROR REFLECTION (富士河口 · 逆富士影)
     ============================================================================ */
  api.register({
    id: "fuji_kawaguchi",
    name: "富士河口 · 逆富士影（朝南 · 鸟居樱枫）",
    shortName: "富士山影",
    cardTitle: "日本 · 富士河口",
    cardSub: "朝南 · 逆富士影",
    category: "nature",
    swatchColors: ["#7CA2C8", "#F4F6FA", "#B84234"],
    facingAzDeg: 180,
    facingLabel: "朝南",
    subtitle: "朝南窗 · 富士山与河口湖镜面 · 山顶雪旗与岸畔赤鸟居石灯",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 180,
      halfFovXDeg: 76,
      minAltDeg: 6,
      moonMinAltDeg: 6,
      maxAltDeg: 78,
      skyBottomY: 0.56,
      skyTopY: 0.10,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather, season) {
      const dusk = ["#2A3A62", "#865A70", "#E08E6A", "#F7CCA0"];
      const night = ["#070F20", "#11203A", "#1E304C", "#2A3E58"];
      const day = season === "spring"
        ? ["#6C9AC4", "#A4C6DE", "#E6D8DA", "#F6E8E4"]
        : ["#5B8CBE", "#94B9D8", "#CFE0EA", "#ECEBE6"];
      return makeStandardSky(phase, weather, day[0], day[1], day[2], day[3], dusk, night);
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, reducedMotion } = env;
      const nw = smoothNightWash("fuji", phase, dt, reducedMotion);
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow" || season === "winter";
      const lakeY = h * 0.68;

      // 1. Iconic Symmetrical Mt. Fuji Cone (Shifted slightly right of center mullion at x = 0.57 so summit crater reads unobstructed!)
      const fx = w * 0.575;
      const fy = h * 0.375;
      const drawFuji = (invert = false) => {
        const yS = invert ? lakeY + (lakeY - fy) * 0.62 : fy;
        const bodyTop = isNight ? "#1E2E46" : isDusk ? "#7C5E74" : season === "summer" ? "#4E6A88" : "#5B7494";
        const bodyBot = isNight ? "#121D2E" : isDusk ? "#4A3C52" : "#3E5470";
        const g = ctx.createLinearGradient(0, yS, 0, lakeY);
        g.addColorStop(0, bodyTop);
        g.addColorStop(1, bodyBot);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(w * 0.04, lakeY);
        ctx.quadraticCurveTo(w * 0.38, invert ? lakeY + (lakeY - fy) * 0.16 : fy + (lakeY - fy) * 0.68, fx - w * 0.055, yS);
        ctx.lineTo(fx + w * 0.055, yS);
        ctx.quadraticCurveTo(w * 0.76, invert ? lakeY + (lakeY - fy) * 0.16 : fy + (lakeY - fy) * 0.68, w * 1.04, lakeY);
        ctx.closePath();
        ctx.fill();

        // Seasonal Iconic Snow Cap (Huge pure-white cap in winter/spring/autumn; slender ribbon in summer!)
        const capFrac = snowy ? 0.54 : season === "spring" ? 0.44 : season === "autumn" ? 0.36 : 0.18;
        const capY = invert ? lakeY + (yS - lakeY) * (1 - capFrac) : fy + (lakeY - fy) * capFrac;
        const spread = w * (0.06 + capFrac * 0.24);
        ctx.fillStyle = isNight ? "#9AB2CE" : isDusk ? "#FAD4BE" : "#F6F8FC";
        ctx.beginPath();
        ctx.moveTo(fx - w * 0.055, yS);
        ctx.lineTo(fx + w * 0.055, yS);
        ctx.lineTo(fx + spread, capY);
        // Sculpted snow-finger ridges descending Fuji's flanks
        ctx.lineTo(fx + spread * 0.55, capY - (invert ? -6 : 6));
        ctx.lineTo(fx + spread * 0.18, capY + (invert ? -5 : 5));
        ctx.lineTo(fx - spread * 0.22, capY - (invert ? -7 : 7));
        ctx.lineTo(fx - spread * 0.62, capY + (invert ? -4 : 4));
        ctx.lineTo(fx - spread, capY);
        ctx.closePath();
        ctx.fill();
      };

      drawFuji(false);

      // Signature Micro-Animation #1: Delicate Wind-Blown Summit Snow Plume (富士雪旗)
      if (!reducedMotion && (snowy || season === "spring" || season === "autumn")) {
        ctx.save();
        for (let i = 0; i < 4; i++) {
          const p = ((t * 0.18 + i * 0.25) % 1);
          const px = fx + w * 0.04 + p * w * 0.24;
          const py = fy + 2 + Math.sin(t * 0.8 + i) * 3 - p * 6;
          ctx.fillStyle = `rgba(246, 250, 255, ${((1 - p) * (isNight ? 0.16 : 0.32)).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(px, py, 10 + p * 16, 2.5 + p * 3.5, -0.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 2. Mirror Lake Kawaguchi With Inverted Mt. Fuji Reflection (逆富士)
      const lg = ctx.createLinearGradient(0, lakeY, 0, h);
      lg.addColorStop(0, isNight ? "#122136" : isDusk ? "#C48A78" : "#8BB0CC");
      lg.addColorStop(1, isNight ? "#07101C" : isDusk ? "#3E384E" : "#446886");
      ctx.fillStyle = lg;
      ctx.fillRect(0, lakeY, w, h - lakeY);

      ctx.save();
      ctx.globalAlpha = weather === "rain" ? 0.18 : 0.44;
      drawFuji(true);
      ctx.restore();

      // Tiny distant shoreline Kawaguchiko village lights shimmering horizontally at dusk/night!
      if (nw > 0.05) {
        for (let i = 0; i < 11; i++) {
          const vx = (0.06 + seededRand(i * 17.3) * 0.88) * w;
          const glow = nw * (0.55 + 0.35 * Math.sin(t * 1.3 + i * 2.1));
          ctx.fillStyle = `rgba(255, 206, 134, ${glow.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(vx, lakeY - 1.5, 1.1, 0, Math.PI * 2);
          ctx.fill();
          if (i % 3 === 0) drawWaterShimmer(ctx, vx, lakeY + 2, h * 0.06, 3, "255, 204, 132", 0.32 * glow, t, i);
        }
      }

      // 3. Foreground Lakeside Vermilion Torii Gate & Glowing Stone Toro Lantern (赤鸟居 · 石灯笼)
      const tx = w * 0.24;
      const ty = h * 0.88;
      const toriiRed = isNight ? "#581F1D" : isDusk ? "#9C342B" : "#C43E32";
      ctx.fillStyle = isNight ? "#11171F" : "#3E4A44";
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.855);
      ctx.quadraticCurveTo(w * 0.25, h * 0.84, w * 0.44, h);
      ctx.closePath();
      ctx.fill();

      // Torii pillars & curved kasagi lintel
      ctx.fillStyle = toriiRed;
      ctx.fillRect(tx - 15, ty - 34, 3.6, 36);
      ctx.fillRect(tx + 11.4, ty - 34, 3.6, 36);
      ctx.fillRect(tx - 19, ty - 27, 38, 3);
      ctx.beginPath();
      ctx.moveTo(tx - 24, ty - 36);
      ctx.quadraticCurveTo(tx, ty - 32.5, tx + 24, ty - 36);
      ctx.lineTo(tx + 22, ty - 32);
      ctx.quadraticCurveTo(tx, ty - 29.5, tx - 22, ty - 32);
      ctx.closePath();
      ctx.fill();
      if (snowy) drawSnowCap(ctx, tx - 22, ty - 35.5, 44, 2.2);

      // Stone Toro Lantern next to Torii glowing warmly at night
      const lx = tx + 26;
      const ly = ty - 2;
      ctx.fillStyle = isNight ? "#2B323C" : "#7B7A76";
      ctx.fillRect(lx - 2.2, ly - 10, 4.4, 10);
      ctx.fillRect(lx - 4.5, ly - 15, 9, 5);
      ctx.beginPath();
      ctx.moveTo(lx - 6.5, ly - 15);
      ctx.lineTo(lx, ly - 19.5);
      ctx.lineTo(lx + 6.5, ly - 15);
      ctx.closePath();
      ctx.fill();
      if (nw > 0.04) {
        drawWarmLantern(ctx, lx, ly - 12.5, 2.0, nw * 0.92, "255, 198, 114", "255, 244, 212", weather);
        drawWaterShimmer(ctx, lx, h * 0.91, h * 0.07, 4.5, "255, 196, 114", 0.42 * nw, t, 5.5);
      }

      // 4. Foreground Lower-Right Rocky Lakeside Promontory + Seasonal Branch Framing (No awkward floating oval!)
      ctx.fillStyle = isNight ? "#0E141C" : "#35403C";
      ctx.beginPath();
      ctx.moveTo(w * 0.66, h);
      ctx.quadraticCurveTo(w * 0.80, h * 0.89, w, h * 0.865);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      if (snowy) drawSnowCap(ctx, w * 0.74, h * 0.885, w * 0.26, 2.4);

      const framePal = {
        spring: { m: isNight ? "#4A3240" : "#EEAFC2", hi: isNight ? "#6A465C" : "#FDE4EC" },
        summer: { m: isNight ? "#14261E" : "#396644", hi: isNight ? "#223A2E" : "#5E8E62" },
        autumn: { m: isNight ? "#421D1A" : "#C4442C", hi: isNight ? "#622B24" : "#E8823E" },
        winter: { m: isNight ? "#1E2630" : "#4A5854", hi: isNight ? "#2E3A46" : "#6A7A76" }
      }[season];
      // Graceful gnarled branch arching from upper-right edge over the lake
      ctx.strokeStyle = isNight ? "#1E1918" : "#4A3A32";
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(w + 4, h * 0.20);
      ctx.quadraticCurveTo(w * 0.86, h * 0.24, w * 0.74, h * 0.28);
      ctx.stroke();
      drawCanopyCluster(ctx, w * 0.88, h * 0.23, w * 0.14, h * 0.044, framePal.m, framePal.hi, 77.2, snowy);
      drawCanopyCluster(ctx, w * 0.77, h * 0.27, w * 0.10, h * 0.032, framePal.m, framePal.hi, 83.5, snowy);

      if (weather === "rain") drawRainWaterRipples(ctx, w, h, 0.70, 0.95, t, phase, reducedMotion);
    }
  });

  /* ============================================================================
     SCENE 11: DUNHUANG CRESCENT SPRING — SINGING SAND DUNES & METEORS (大漠敦煌 · 月牙鸣沙)
     ============================================================================ */
  api.register({
    id: "dunhuang_desert",
    name: "大漠敦煌 · 月牙鸣沙（朝西 · 孤烟星河）",
    shortName: "敦煌月牙",
    cardTitle: "敦煌 · 月牙泉",
    cardSub: "朝西 · 鸣沙流星",
    category: "heritage",
    swatchColors: ["#E4AE74", "#C8884B", "#2C5E68"],
    facingAzDeg: 260,
    facingLabel: "朝西",
    subtitle: "朝西窗 · 鸣沙山月牙泉与汉唐楼阁 · 大漠清夜偶划流星",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 260,
      halfFovXDeg: 78,
      minAltDeg: 4,
      moonMinAltDeg: 4,
      maxAltDeg: 80,
      skyBottomY: 0.60,
      skyTopY: 0.10,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather, season) {
      const dusk = ["#2E345C", "#8C5862", "#E08852", "#F8C884"];
      const night = ["#050A18", "#0B162C", "#162640", "#22344E"];
      const day = season === "winter"
        ? ["#5A88B4", "#8FB6D4", "#D8D2C6", "#EDE0CC"]
        : ["#4C82B6", "#84B2D2", "#DFCCA8", "#F4DCB2"];
      return makeStandardSky(phase, weather, day[0], day[1], day[2], day[3], dusk, night);
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, reducedMotion } = env;
      const nw = smoothNightWash("dunhuang", phase, dt, reducedMotion);
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow";

      // 1. Signature Desert Night Wonder: Periodic Delicate Shooting Star (大漠流星划过夜空!)
      if (isNight && weather === "clear" && !reducedMotion) {
        const cycle = t % 11.5;
        if (cycle < 1.05) {
          const p = cycle / 1.05;
          const sx = w * (0.78 - p * 0.42);
          const sy = h * (0.16 + p * 0.20);
          const alpha = Math.sin(p * Math.PI) * 0.88;
          const grad = ctx.createLinearGradient(sx, sy, sx + 28, sy - 13);
          grad.addColorStop(0, `rgba(255, 250, 236, ${alpha.toFixed(3)})`);
          grad.addColorStop(1, "rgba(255, 240, 200, 0)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + 28, sy - 13);
          ctx.stroke();
        }
      }

      // 2. Sculpted Golden S-Curve Singing Sand Dunes (鸣沙山 — 3 overlapping sunlit & shaded dunes)
      const sandLit = snowy
        ? isNight ? "#6D7C90" : "#E6ECF0"
        : isNight
          ? "#3A3234"
          : isDusk
            ? "#D88A56"
            : "#E2B476";
      const sandMid = snowy
        ? isNight ? "#4E5C70" : "#C6D2DC"
        : isNight
          ? "#262026"
          : isDusk
            ? "#A45E42"
            : "#C49054";
      const sandDeep = snowy
        ? isNight ? "#2B3646" : "#9BA8B4"
        : isNight
          ? "#17141C"
          : isDusk
            ? "#643A34"
            : "#8E6238";

      // Far sweeping desert dune range (smooth undulating horizon)
      const d1 = ctx.createLinearGradient(0, h * 0.49, 0, h * 0.78);
      d1.addColorStop(0, sandLit);
      d1.addColorStop(1, sandMid);
      ctx.fillStyle = d1;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.63);
      ctx.bezierCurveTo(w * 0.18, h * 0.55, w * 0.32, h * 0.515, w * 0.50, h * 0.60);
      ctx.bezierCurveTo(w * 0.68, h * 0.67, w * 0.84, h * 0.54, w, h * 0.58);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Authentic Sahara/Mingsha-style sweeping S-curve leeward slip-face (runs continuously along right flank of left dune — ZERO pyramid shape!)
      const slipG = ctx.createLinearGradient(w * 0.26, h * 0.54, w * 0.56, h * 0.75);
      slipG.addColorStop(0, sandDeep);
      slipG.addColorStop(0.68, sandMid);
      slipG.addColorStop(1, sandDeep);
      ctx.fillStyle = slipG;
      ctx.globalAlpha = 0.76;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.74);
      ctx.bezierCurveTo(w * 0.12, h * 0.69, w * 0.22, h * 0.60, w * 0.31, h * 0.545);
      ctx.bezierCurveTo(w * 0.42, h * 0.57, w * 0.52, h * 0.65, w * 0.66, h * 0.74);
      ctx.lineTo(0, h * 0.76);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // Secondary golden sunlit dune sweeping gently from right across the lower valley
      const d1r = ctx.createLinearGradient(w * 0.45, h * 0.57, w, h * 0.76);
      d1r.addColorStop(0, sandLit);
      d1r.addColorStop(1, sandMid);
      ctx.fillStyle = d1r;
      ctx.beginPath();
      ctx.moveTo(w * 0.44, h * 0.75);
      ctx.bezierCurveTo(w * 0.64, h * 0.64, w * 0.82, h * 0.58, w, h * 0.61);
      ctx.lineTo(w, h * 0.76);
      ctx.closePath();
      ctx.fill();

      // Wind-blown golden sand shimmer off the dune crest
      if (!reducedMotion && weather === "clear" && !snowy) {
        ctx.save();
        for (let i = 0; i < 3; i++) {
          const p = (t * 0.24 + i * 0.33) % 1;
          ctx.fillStyle = `rgba(248, 214, 158, ${((1 - p) * (isNight ? 0.08 : 0.24)).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(w * (0.34 + p * 0.32), h * (0.54 + p * 0.03), 16, 2.2, 0.14, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Foreground sand bowl cradling Crescent Spring cleanly below the 72% window mullion
      const d2 = ctx.createLinearGradient(0, h * 0.70, 0, h);
      d2.addColorStop(0, sandMid);
      d2.addColorStop(1, sandDeep);
      ctx.fillStyle = d2;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.73);
      ctx.quadraticCurveTo(w * 0.40, h * 0.78, w * 0.78, h * 0.72);
      ctx.lineTo(w, h * 0.74);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // 3. Emerald-Turquoise Crescent Spring (月牙泉)
      const qx = w * 0.42;
      const qy = h * 0.855;
      ctx.save();
      const qg = ctx.createLinearGradient(qx - w * 0.3, qy - 8, qx + w * 0.3, qy + 18);
      if (isNight) {
        qg.addColorStop(0, "#103242");
        qg.addColorStop(0.5, "#1C5062");
        qg.addColorStop(1, "#0D2838");
      } else if (isDusk) {
        qg.addColorStop(0, "#4B6470");
        qg.addColorStop(0.5, "#7C8278");
        qg.addColorStop(1, "#3E5260");
      } else {
        qg.addColorStop(0, "#216A74");
        qg.addColorStop(0.5, "#3E9CA0");
        qg.addColorStop(1, "#256C74");
      }
      ctx.fillStyle = qg;
      ctx.beginPath();
      ctx.moveTo(qx - w * 0.30, qy - 6);
      ctx.quadraticCurveTo(qx, qy + 26, qx + w * 0.32, qy - 5);
      ctx.quadraticCurveTo(qx + w * 0.04, qy + 9, qx - w * 0.30, qy - 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Seasonal Oasis Populus Euphratica / Desert Willow Grove (秋日胡杨鎏金!)
      const oasisCol = {
        spring: { m: isNight ? "#1C2E24" : "#689458", hi: isNight ? "#2B4434" : "#8EB86E" },
        summer: { m: isNight ? "#152820" : "#447244", hi: isNight ? "#223B2F" : "#669458" },
        autumn: { m: isNight ? "#48341B" : "#CFA036", hi: isNight ? "#6C4E24" : "#F4CE52" },
        winter: { m: isNight ? "#222428" : "#7A6A56", hi: isNight ? "#32363C" : "#9E8E78" }
      }[season];
      drawCanopyCluster(ctx, qx + w * 0.22, qy - 10, w * 0.11, h * 0.028, oasisCol.m, oasisCol.hi, 81.2, snowy);
      drawCanopyCluster(ctx, qx - w * 0.18, qy - 6, w * 0.09, h * 0.024, oasisCol.m, oasisCol.hi, 91.4, snowy);

      // 4. Han-Tang Moon-Spring Pavilion (月泉阁) Beside Oasis With Warm Glowing Eaves!
      const px = w * 0.72;
      const py = h * 0.815;
      ctx.fillStyle = isNight ? "#382620" : "#744232";
      ctx.fillRect(px - 16, py - 15, 32, 16);
      // Warm glowing Tang veranda hall strip at night
      if (nw > 0.04) {
        ctx.fillStyle = `rgba(255, 206, 118, ${(0.82 * nw).toFixed(3)})`;
        ctx.fillRect(px - 11, py - 11, 22, 6);
      }
      // Double upturned Tang roof
      ctx.fillStyle = isNight ? "#1D1F2A" : "#424652";
      for (const [ry, rw] of [[py - 15, 42], [py - 25, 30]]) {
        ctx.beginPath();
        ctx.moveTo(px - rw * 0.54, ry + 2);
        ctx.quadraticCurveTo(px, ry - 7.5, px + rw * 0.54, ry + 2);
        ctx.lineTo(px + rw * 0.45, ry + 5.5);
        ctx.lineTo(px - rw * 0.45, ry + 5.5);
        ctx.closePath();
        ctx.fill();
        if (snowy) drawSnowCap(ctx, px - rw * 0.45, ry - 1, rw * 0.9, 1.8);
      }
      // Glowing warm pavilion eaves & reflection in Crescent Spring!
      if (nw > 0.04) {
        drawWarmLantern(ctx, px - 10, py - 11, 2.0, nw * 0.95, "255, 194, 102", "255, 246, 212", weather);
        drawWarmLantern(ctx, px + 10, py - 11, 2.0, nw * 0.95, "255, 194, 102", "255, 246, 212", weather);
        drawWarmLantern(ctx, px, py - 20, 1.8, nw * 0.90, "255, 204, 118", "255, 248, 222", weather);
        drawWaterShimmer(ctx, qx + w * 0.16, qy - 1, h * 0.065, 11, "255, 198, 108", 0.58 * nw, t, 4.9);
      }
    }
  });

  /* ============================================================================
     SCENE 12: NORTH SEA ISOLATED HEADLAND — OCEAN LIGHTHOUSE (北海孤屿 · 守望灯塔)
     ============================================================================ */
  const LIGHTHOUSE_WINS = createCozyWindowSchedule(707, 6, 1.0);

  api.register({
    id: "ocean_lighthouse",
    name: "北海孤屿 · 守望灯塔（朝东南 · 旋转光柱海浪）",
    shortName: "守望灯塔",
    cardTitle: "海洋 · 守望灯塔",
    cardSub: "朝东南 · 旋转灯束",
    category: "nature",
    swatchColors: ["#487C9E", "#D95244", "#1F445C"],
    facingAzDeg: 150,
    facingLabel: "朝东南",
    subtitle: "朝东南窗 · 海崖灯塔与潮汐海浪 · 夜间旋转光束与远航船灯",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 150,
      halfFovXDeg: 78,
      minAltDeg: 4,
      moonMinAltDeg: 4,
      maxAltDeg: 78,
      skyBottomY: 0.64,
      skyTopY: 0.10,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather, season) {
      const dusk = ["#263A5C", "#6E5A70", "#CF8866", "#F4C48E"];
      const night = ["#050E1C", "#0D1E34", "#172E48", "#223D58"];
      const day = season === "summer"
        ? ["#3E7EB2", "#72ABD2", "#B2D2E2", "#DCE8EC"]
        : ["#5482A6", "#86AAC4", "#BCCED8", "#DFE4E4"];
      return makeStandardSky(phase, weather, day[0], day[1], day[2], day[3], dusk, night);
    },
    drawLandscape(ctx, env) {
      const { w, h, t, dt, phase, weather, season, nightHr, reducedMotion, moon } = env;
      const nw = smoothNightWash("lighthouse", phase, dt, reducedMotion);
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow";
      const seaY = h * 0.69;

      // 1. Rolling Ocean Horizon + Distant Cargo Ship Navigation Light (远航船灯)
      const og = ctx.createLinearGradient(0, seaY, 0, h);
      if (isNight) {
        og.addColorStop(0, "#122840");
        og.addColorStop(0.55, "#0B1B2E");
        og.addColorStop(1, "#06101C");
      } else if (isDusk) {
        og.addColorStop(0, "#C48A6C");
        og.addColorStop(0.45, "#5B586E");
        og.addColorStop(1, "#253042");
      } else {
        og.addColorStop(0, weather === "rain" ? "#4F6B7C" : "#387298");
        og.addColorStop(0.55, weather === "rain" ? "#3A5464" : "#25587A");
        og.addColorStop(1, "#183C58");
      }
      ctx.fillStyle = og;
      ctx.fillRect(0, seaY, w, h - seaY);

      // Animated Rolling Ocean Swell Crests & Sea Foam
      ctx.save();
      const waveCol = isNight ? "154, 192, 224" : isDusk ? "246, 206, 174" : "238, 248, 252";
      for (let i = 0; i < 7; i++) {
        const wy = seaY + 8 + i * ((h - seaY - 12) / 7);
        const amp = 1.6 + i * 0.45;
        const speed = 1.2 + (i % 3) * 0.35;
        ctx.strokeStyle = `rgba(${waveCol}, ${(0.12 + (i / 7) * 0.16).toFixed(3)})`;
        ctx.lineWidth = 0.8 + i * 0.14;
        ctx.beginPath();
        for (let k = 0; k <= 24; k++) {
          const wx = (k / 24) * w;
          const dy = Math.sin(k * 0.7 + t * speed + i * 1.9) * amp;
          if (k === 0) ctx.moveTo(wx, wy + dy);
          else ctx.lineTo(wx, wy + dy);
        }
        ctx.stroke();
      }
      ctx.restore();

      // Distant Vessel Gliding Slowly Across Ocean Horizon
      const shipX = (reducedMotion ? 0.24 : ((t * 0.0055 + 0.15) % 0.65) + 0.05) * w;
      ctx.fillStyle = isNight ? "#162436" : "#3E5468";
      ctx.fillRect(shipX - 7, seaY - 2, 14, 2.5);
      ctx.fillRect(shipX - 3, seaY - 4.5, 5, 2.5);
      if (nw > 0.1) {
        drawWarmLantern(ctx, shipX + 4, seaY - 3, 1.1, nw * 0.85, "255, 214, 142", "255, 248, 224", weather);
        drawWaterShimmer(ctx, shipX + 4, seaY + 2, h * 0.06, 2.5, "255, 214, 142", 0.36 * nw, t, 7.2);
      }
      if (isNight && moon && moon.altDeg > 4) {
        drawWaterShimmer(ctx, w * 0.34, seaY + 5, h * 0.24, 12, "218, 236, 255", 0.36 * (0.4 + moon.illumination * 0.6), t, 2.2);
      }

      // Soaring Daytime Coastal Seagulls
      if (!isNight && weather !== "rain") {
        drawGlidingBirds(ctx, w, h, t, 3, 0.34, 0.03, "rgba(248, 250, 252, 0.84)", 0.038, 9.4, reducedMotion);
      }

      // 2. Rugged Basalt Sea-Cliff Headland on Right (x: 0.46..1.00)
      const cliffCol = isNight ? "#161E2A" : isDusk ? "#463B40" : "#4A525A";
      const grassCol = snowy
        ? isNight ? "#607082" : "#E8EEF4"
        : isNight
          ? "#172420"
          : season === "autumn"
            ? "#9E7840"
            : "#547A4C";

      ctx.fillStyle = cliffCol;
      ctx.beginPath();
      ctx.moveTo(w * 0.45, h);
      ctx.lineTo(w * 0.54, h * 0.77);
      ctx.lineTo(w * 0.68, h * 0.71);
      ctx.lineTo(w, h * 0.69);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Seasonal cliff-top meadow cap
      ctx.fillStyle = grassCol;
      ctx.beginPath();
      ctx.moveTo(w * 0.54, h * 0.77);
      ctx.quadraticCurveTo(w * 0.72, h * 0.695, w, h * 0.69);
      ctx.lineTo(w, h * 0.735);
      ctx.quadraticCurveTo(w * 0.74, h * 0.74, w * 0.54, h * 0.785);
      ctx.closePath();
      ctx.fill();

      // Animated crashing white wave foam along base of basalt cliff!
      const foamAlpha = 0.28 + 0.16 * Math.sin(t * 2.2);
      ctx.fillStyle = `rgba(236, 246, 252, ${foamAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(w * 0.52, h * 0.80 + Math.sin(t * 2.1) * 1.5, 16, 3.2, -0.25, 0, Math.PI * 2);
      ctx.ellipse(w * 0.47, h * 0.87 + Math.cos(t * 1.8) * 1.5, 14, 2.8, -0.2, 0, Math.PI * 2);
      ctx.fill();

      // 3. Tall Iconic Striped Coastal Stone Lighthouse (x = 0.72, base y = 0.71 -> lantern y = 0.46)
      const lx = w * 0.72;
      const lBase = h * 0.715;
      const lTop = h * 0.47;
      const lh = lBase - lTop;

      // SIGNATURE LIVING WONDER: Dual-Layer Volumetric Rotating Golden Lighthouse Beam Sweeping Across Sea & Mist!
      if (nw > 0.05 || weather === "cloudy" || weather === "rain") {
        const beamPower = Math.max(nw, weather === "rain" ? 0.62 : weather === "cloudy" ? 0.48 : 0);
        const sweepAngle = reducedMotion ? Math.PI * 0.92 : Math.PI * 0.95 + Math.sin(t * 0.62) * 0.34;
        const beamLen = w * 0.96;
        ctx.save();
        ctx.translate(lx, lTop - 4);
        // Wide misty outer scatter cone
        const bgOuter = ctx.createLinearGradient(0, 0, Math.cos(sweepAngle) * beamLen, Math.sin(sweepAngle) * beamLen);
        bgOuter.addColorStop(0, `rgba(255, 244, 196, ${(0.34 * beamPower).toFixed(3)})`);
        bgOuter.addColorStop(0.45, `rgba(252, 218, 142, ${(0.14 * beamPower).toFixed(3)})`);
        bgOuter.addColorStop(1, "rgba(252, 214, 136, 0)");
        ctx.fillStyle = bgOuter;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(sweepAngle - 0.14) * beamLen, Math.sin(sweepAngle - 0.14) * beamLen);
        ctx.lineTo(Math.cos(sweepAngle + 0.14) * beamLen, Math.sin(sweepAngle + 0.14) * beamLen);
        ctx.closePath();
        ctx.fill();
        // Crisp bright inner Fresnel light shaft
        const bg = ctx.createLinearGradient(0, 0, Math.cos(sweepAngle) * beamLen, Math.sin(sweepAngle) * beamLen);
        bg.addColorStop(0, `rgba(255, 250, 220, ${(0.72 * beamPower).toFixed(3)})`);
        bg.addColorStop(0.36, `rgba(255, 230, 162, ${(0.32 * beamPower).toFixed(3)})`);
        bg.addColorStop(1, "rgba(252, 218, 144, 0)");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(sweepAngle - 0.058) * beamLen, Math.sin(sweepAngle - 0.058) * beamLen);
        ctx.lineTo(Math.cos(sweepAngle + 0.058) * beamLen, Math.sin(sweepAngle + 0.058) * beamLen);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Tapered white stone tower + classic maritime red bands
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(lx - 11.5, lBase);
      ctx.lineTo(lx - 6.5, lTop);
      ctx.lineTo(lx + 6.5, lTop);
      ctx.lineTo(lx + 11.5, lBase);
      ctx.closePath();
      ctx.fillStyle = isNight ? "#58687C" : isDusk ? "#E8C8B2" : "#F4F1EA";
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = isNight ? "#5C2422" : isDusk ? "#9E3B32" : "#C44236";
      ctx.fillRect(lx - 14, lTop + lh * 0.22, 28, lh * 0.20);
      ctx.fillRect(lx - 14, lTop + lh * 0.60, 28, lh * 0.20);
      ctx.restore();

      // Gallery balcony & glass lantern cupola
      ctx.fillStyle = isNight ? "#1E2632" : "#343E4A";
      ctx.fillRect(lx - 8.5, lTop - 1, 17, 2.6);
      ctx.fillRect(lx - 5.5, lTop - 9, 11, 8);
      // Cupola dome cap
      ctx.beginPath();
      ctx.arc(lx, lTop - 9, 6, Math.PI, 0, false);
      ctx.fill();
      // Glowing Fresnel lens core!
      const lensGlow = Math.max(nw * 0.96, weather === "rain" ? 0.72 : weather === "cloudy" ? 0.55 : 0.12);
      drawWarmLantern(ctx, lx, lTop - 5, 3.2, lensGlow, "255, 224, 146", "255, 252, 232", weather);

      // Keeper's Stone Cottage Next to Lighthouse With Warm Window
      const kx = w * 0.81;
      const ky = h * 0.67;
      ctx.fillStyle = isNight ? "#2B3442" : isDusk ? "#A88A7E" : "#DED8CE";
      ctx.fillRect(kx, ky, w * 0.14, h * 0.055);
      ctx.fillStyle = isNight ? "#2E2022" : "#7E3C32";
      ctx.beginPath();
      ctx.moveTo(kx - 2, ky + 1);
      ctx.lineTo(kx + w * 0.07, ky - 8);
      ctx.lineTo(kx + w * 0.14 + 2, ky + 1);
      ctx.closePath();
      ctx.fill();
      if (snowy) drawSnowCap(ctx, kx, ky - 4, w * 0.14, 2.2);
      const kGlow = evalWindowGlow(LIGHTHOUSE_WINS[0], phase, nightHr, t, dt, reducedMotion);
      drawGlowingPane(ctx, kx + w * 0.045, ky + h * 0.016, w * 0.042, h * 0.024, false, kGlow, LIGHTHOUSE_WINS[0], isNight ? "#121822" : "#3A4652", weather, phase);

      if (weather === "rain") drawRainWaterRipples(ctx, w, h, 0.72, 0.96, t, phase, reducedMotion);
    }
  });
})();
