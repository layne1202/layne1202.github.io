/**
 * Sanctuary Window Gallery — Part 2: 5 Photorealistic World & Coastal Vistas
 * Shares the gouache/watercolor architecture & optics toolkit from `sanctuary-window-gallery.js`
 * (`window.StudyWindowScenes.galleryKit`) and strictly honors the 00:00 Beijing-time outdoor
 * lights-out curfew across every building, bridge, cabin, dome, and lighthouse.
 *
 * Registers:
 *  6. paris_seine      — 巴黎塞纳 · 铁塔夜色 (France, Heritage)
 *  7. swiss_alps       — 瑞士雪峰 · 阿尔卑斯 (Switzerland, Nature)
 *  8. norway_aurora    — 挪威峡湾 · 极光木屋 (Norway, Nature)
 *  9. santorini_aegean — 爱琴海崖 · 圣托里尼 (Greece, Heritage)
 * 10. ocean_lighthouse — 北海孤屿 · 守望灯塔 (North Sea, Nature)
 */
(function () {
  "use strict";

  const api = window.StudyWindowScenes;
  if (!api || !api.register || !api.helpers || !api.galleryKit) return;

  const {
    seededRand,
    drawSoftMistBand,
    evalWindowGlow,
    drawGlowingPane
  } = api.helpers;

  const {
    smoothNightLights,
    createCozyWindowSchedule,
    makeRealisticSky,
    precomputeFoliageDabs,
    drawPainterlyFoliageDabs,
    drawRealisticWater,
    drawWaterShimmer,
    drawWarmLantern,
    drawSpruce,
    drawGlidingBirds
  } = api.galleryKit;

  /* ============================================================================
     SCENE 6: PARIS SEINE & TOUR EIFFEL (巴黎塞纳 · 铁塔夜色)
     View along the curving Seine River with 3D Haussmann mansard quarters,
     lattice-trussed Eiffel Tower, plane trees, cut-stone arch bridge & riverboat.
     ============================================================================ */
  const PARIS_WINS = createCozyWindowSchedule(601, 28, 0.78);
  const PARIS_TREE_DABS = precomputeFoliageDabs(86, -0.04, 1.04, 0.60, 0.695, 61.3, (x, _y, r) => (x < 0.38 || x > 0.72) && r > 0.45);
  const EIFFEL_SPARKLES = Array.from({ length: 34 }, (_, i) => ({
    t: 0.08 + seededRand(i * 17.3 + 2.1) * 0.86, // vertical fraction along tower
    side: (seededRand(i * 23.9 + 5.7) - 0.5) * 1.6,
    phase: seededRand(i * 31.1 + 8.3) * Math.PI * 2,
    speed: 2.2 + seededRand(i * 11.7 + 4.4) * 3.1
  }));

  api.register({
    id: "paris_seine",
    name: "巴黎塞纳 · 铁塔夜色（朝西南 · 左岸暮色）",
    shortName: "巴黎塞纳",
    cardTitle: "巴黎 · 铁塔",
    cardSub: "朝西南 · 塞纳暮色",
    category: "heritage",
    geo: { lat: 48.8584, lon: 2.2945, city: "巴黎" },
    swatchColors: ["#6E87A4", "#C9B99F", "#3D5266"],
    facingAzDeg: 215,
    facingLabel: "朝西南",
    subtitle: "朝西南窗 · 豪斯曼石屋、塞纳拱桥与埃菲尔铁塔的法式暮色",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 215,
      halfFovXDeg: 70,
      minAltDeg: 3,
      moonMinAltDeg: 4,
      maxAltDeg: 82,
      skyBottomY: 0.65,
      skyTopY: 0.1,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather) {
      return makeRealisticSky(
        phase,
        weather,
        "#6D86A3",
        "#94AAC0",
        "#C3D0DA",
        "#E5E7E4",
        ["#2D344C", "#664E63", "#B5786E", "#E0AA87"],
        ["#0A101C", "#131C2E", "#1D2A40", "#2A3952"]
      );
    },
    drawLandscape(ctx, state) {
      const { w, h, phase, weather, season, t, dt, nightHr, reducedMotion } = state;
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow";
      const lightsOn = smoothNightLights("paris_seine", phase, nightHr, dt, reducedMotion);
      const sway = reducedMotion ? 0 : Math.sin(t * 0.9) * 1.1;

      // 1. Distant Parisian Horizon Skyline & Dome of Les Invalides (Atmospheric Haze)
      ctx.save();
      ctx.fillStyle = isNight ? "#192232" : isDusk ? "#695561" : "#9BA8B5";
      ctx.beginPath();
      ctx.moveTo(0, h * 0.66);
      ctx.lineTo(0, h * 0.605);
      ctx.lineTo(w * 0.18, h * 0.602);
      ctx.lineTo(w * 0.22, h * 0.614);
      ctx.lineTo(w * 0.36, h * 0.612);
      ctx.lineTo(w * 0.44, h * 0.625);
      ctx.lineTo(w * 0.72, h * 0.622);
      ctx.lineTo(w * 0.80, h * 0.605);
      ctx.lineTo(w, h * 0.608);
      ctx.lineTo(w, h * 0.66);
      ctx.closePath();
      ctx.fill();

      // Subtle gilded dome silhouette far left-mid
      ctx.fillStyle = isNight ? "#1E283A" : isDusk ? "#8A6D68" : "#A9B2B8";
      ctx.beginPath();
      ctx.arc(w * 0.345, h * 0.612, w * 0.032, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(w * 0.344, h * 0.562, 1.3, h * 0.025);

      drawSoftMistBand(ctx, w, h, 0.635, 0.06, isNight ? "24, 34, 52" : isDusk ? "214, 152, 126" : "228, 232, 236", isNight ? 0.24 : 0.34);
      ctx.restore();

      // 2. Architectural Tour Eiffel (Exponential Taper, Semicircular Arch, Decks & Fine X-Bracing)
      ctx.save();
      const tx = w * 0.565;
      const baseY = h * 0.655;
      const topY = h * 0.145;
      const towerH = baseY - topY;
      // Smooth hyperbolic half-width function matching real Eiffel geometry
      const halfW = (u) => {
        // u = 0 at base, u = 1 at top platform (before antenna)
        if (u > 0.91) return w * (0.011 * (1 - (u - 0.91) / 0.09) + 0.0025);
        return w * (0.010 + 0.128 * Math.pow(1 - u / 0.93, 2.35));
      };
      const innerPierW = (u) => {
        if (u >= 0.44) return 0;
        return w * (0.072 * Math.pow(1 - u / 0.44, 1.55));
      };

      const mixRgb = (a, b, f) =>
        `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)}, ${Math.round(a[1] + (b[1] - a[1]) * f)}, ${Math.round(a[2] + (b[2] - a[2]) * f)})`;
      const litF = isNight ? Math.max(0, Math.min(1, lightsOn)) : 0;
      const ironLit = isNight
        ? mixRgb([35, 43, 58], [142, 108, 74], litF)
        : isDusk
          ? "#6B524F"
          : "#6D6760";
      const ironShade = isNight
        ? mixRgb([20, 26, 38], [76, 58, 42], litF)
        : isDusk
          ? "#3F3138"
          : "#484543";
      const ironHighlight = isNight
        ? litF > 0.05
          ? `rgba(255, 206, 128, ${(0.18 + litF * 0.54).toFixed(3)})`
          : "rgba(96, 118, 150, 0.24)"
        : isDusk
          ? "rgba(232, 162, 124, 0.52)"
          : "rgba(222, 212, 196, 0.36)";

      // Pre-midnight champagne-gold architectural halo behind ironwork (OFF at 00:00!)
      if (lightsOn > 0.02) {
        const tg = ctx.createRadialGradient(tx, baseY - towerH * 0.48, 3, tx, baseY - towerH * 0.48, towerH * 0.56);
        tg.addColorStop(0, `rgba(255, 192, 102, ${(0.22 * lightsOn).toFixed(3)})`);
        tg.addColorStop(0.55, `rgba(238, 158, 76, ${(0.08 * lightsOn).toFixed(3)})`);
        tg.addColorStop(1, "rgba(238, 158, 76, 0)");
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.ellipse(tx, baseY - towerH * 0.45, w * 0.22, towerH * 0.54, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw structural steel legs & upper shaft (left sunlit face + right shaded face)
      const steps = 22;
      const drawShaftHalf = (side, fillCol) => {
        ctx.fillStyle = fillCol;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = (i / steps) * 0.91;
          const py = baseY - u * towerH;
          const ox = tx + side * halfW(u);
          if (i === 0) ctx.moveTo(ox, py);
          else ctx.lineTo(ox, py);
        }
        for (let i = steps; i >= 0; i--) {
          const u = (i / steps) * 0.91;
          const py = baseY - u * towerH;
          const ix = tx + side * innerPierW(u);
          ctx.lineTo(ix, py);
        }
        ctx.closePath();
        ctx.fill();
      };

      // Left sunlit side & right shaded side
      drawShaftHalf(-1, ironLit);
      drawShaftHalf(1, ironShade);

      // Cut-out / sky-reveal center bays between decks so the tower reads as true open iron lattice!
      ctx.save();
      const skyBayCol = isNight ? "#1B283D" : isDusk ? "#9C6E69" : "#BCC9D4";
      // Lower semicircular ground arch (below 1st deck)
      ctx.fillStyle = skyBayCol;
      ctx.beginPath();
      ctx.arc(tx, baseY + 1, w * 0.068, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      // Open diamond bay between 1st & 2nd decks
      const yD1 = baseY - towerH * 0.225;
      const yD2 = baseY - towerH * 0.425;
      ctx.beginPath();
      ctx.moveTo(tx - w * 0.036, yD1 - 2);
      ctx.lineTo(tx - w * 0.016, yD2 + 3);
      ctx.lineTo(tx + w * 0.016, yD2 + 3);
      ctx.lineTo(tx + w * 0.036, yD1 - 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Delicate semicircular wrought-iron decorative arch ring under 1st deck
      ctx.strokeStyle = ironLit;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(tx, baseY + 1, w * 0.070, Math.PI * 1.04, -Math.PI * 0.04);
      ctx.stroke();

      // Crisp Diagonal Iron Truss X-Bracing along piers & upper shaft
      ctx.strokeStyle = ironHighlight;
      ctx.lineWidth = 0.65;
      // Upper shaft trusses (2nd deck -> top cupola)
      const trussN = 11;
      for (let i = 0; i < trussN; i++) {
        const u0 = 0.43 + (i / trussN) * 0.47;
        const u1 = 0.43 + ((i + 1) / trussN) * 0.47;
        const y0 = baseY - u0 * towerH;
        const y1 = baseY - u1 * towerH;
        const hw0 = halfW(u0);
        const hw1 = halfW(u1);
        ctx.beginPath();
        ctx.moveTo(tx - hw0, y0);
        ctx.lineTo(tx + hw1, y1);
        ctx.moveTo(tx + hw0, y0);
        ctx.lineTo(tx - hw1, y1);
        ctx.moveTo(tx - hw0, y0);
        ctx.lineTo(tx + hw0, y0);
        ctx.stroke();
      }
      // Left & right lower leg cross-bracing
      for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const u0 = 0.02 + (i / 6) * 0.40;
          const u1 = 0.02 + ((i + 1) / 6) * 0.40;
          const y0 = baseY - u0 * towerH;
          const y1 = baseY - u1 * towerH;
          const o0 = tx + side * halfW(u0);
          const o1 = tx + side * halfW(u1);
          const in0 = tx + side * Math.max(w * 0.008, innerPierW(u0));
          const in1 = tx + side * Math.max(w * 0.006, innerPierW(u1));
          ctx.beginPath();
          ctx.moveTo(o0, y0);
          ctx.lineTo(in1, y1);
          ctx.moveTo(in0, y0);
          ctx.lineTo(o1, y1);
          ctx.stroke();
        }
      }

      // 1st, 2nd & 3rd Viewing Platforms + Summit Cupola & Spire Antenna
      const drawDeck = (uFrac, padExtra, thick) => {
        const dy = baseY - towerH * uFrac;
        const dw = halfW(uFrac) * 2 + padExtra;
        ctx.fillStyle = ironShade;
        ctx.fillRect(tx - dw * 0.5, dy - thick * 0.5, dw, thick);
        ctx.fillStyle = ironLit;
        ctx.fillRect(tx - dw * 0.52, dy - thick * 0.5 - 1.0, dw * 1.04, 1.5);
        // Subtle gallery rail highlight
        ctx.fillStyle = ironHighlight;
        ctx.fillRect(tx - dw * 0.48, dy - thick * 0.5 - 2.3, dw * 0.96, 0.7);
      };
      drawDeck(0.225, w * 0.036, 4.6);
      drawDeck(0.425, w * 0.028, 3.8);
      drawDeck(0.895, w * 0.018, 3.2);

      // Summit cupola & needle radio spire
      const cupolaY = baseY - towerH * 0.90;
      ctx.fillStyle = ironLit;
      ctx.beginPath();
      ctx.arc(tx, cupolaY - 1.5, w * 0.013, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = ironLit;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(tx, cupolaY - 4);
      ctx.lineTo(tx, topY);
      ctx.stroke();

      // Delicate Paris Eiffel Tower night illumination & sparkles (100% OFF at 00:00!)
      if (lightsOn > 0.02) {
        // Warm deck accent bands
        for (const uF of [0.225, 0.425, 0.895]) {
          const dy = baseY - towerH * uF;
          const dw = halfW(uF) * 1.85;
          ctx.fillStyle = `rgba(255, 214, 134, ${(0.58 * lightsOn).toFixed(3)})`;
          ctx.fillRect(tx - dw * 0.5, dy - 1.0, dw, 1.6);
        }
        // Subtle twinkling golden sparkles across lattice
        for (let i = 0; i < EIFFEL_SPARKLES.length; i++) {
          const sp = EIFFEL_SPARKLES[i];
          const tw = reducedMotion ? 0.65 : Math.pow(0.5 + 0.5 * Math.sin(t * sp.speed + sp.phase), 3.2);
          if (tw < 0.25) continue;
          const sy = baseY - sp.t * towerH * 0.88;
          const sx = tx + sp.side * halfW(sp.t * 0.88) * 0.78;
          ctx.fillStyle = `rgba(255, 240, 198, ${(tw * lightsOn * 0.88).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 0.75 + tw * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
        // Summit warm beacon star
        drawWarmLantern(ctx, tx, cupolaY - 3, 1.6, lightsOn * 0.85, "255, 226, 152", "255, 250, 232", weather);
      }
      ctx.restore();

      // 3. 3D Haussmann Cream-Limestone Mansard Blocks (Left & Right Banks)
      const drawHaussmannBlock = (bx, by, bw, bh, sideW, rows, cols, winOffset, isLeft) => {
        ctx.save();
        const stoneLit = isNight ? "#2B3240" : isDusk ? "#B89582" : "#DDD3C2";
        const stoneMid = isNight ? "#212835" : isDusk ? "#9A7A6D" : "#C9BEAC";
        const stoneShade = isNight ? "#161C27" : isDusk ? "#715A59" : "#9E9487";
        const roofCol = isNight ? "#1A2230" : isDusk ? "#4A4754" : "#5B6978";
        const roofShade = isNight ? "#111722" : isDusk ? "#353340" : "#44505D";
        const glassDay = isNight ? "#141B26" : isDusk ? "#413E4C" : "#4B5966";

        // Main facade
        const fg = ctx.createLinearGradient(bx, by, bx + bw, by);
        fg.addColorStop(0, stoneLit);
        fg.addColorStop(1, stoneMid);
        ctx.fillStyle = fg;
        ctx.fillRect(bx, by, bw, bh);

        // 3D shaded return side wall
        ctx.fillStyle = stoneShade;
        if (isLeft) {
          ctx.fillRect(bx + bw, by + 2, sideW, bh - 2);
        } else {
          ctx.fillRect(bx - sideW, by + 2, sideW, bh - 2);
        }

        // Classic zinc-blue mansard roof trapezoid
        const roofH = Math.max(8, bh * 0.20);
        ctx.fillStyle = roofCol;
        ctx.beginPath();
        ctx.moveTo(bx - 1.5, by);
        ctx.lineTo(bx + bw + 1.5, by);
        ctx.lineTo(bx + bw - 4, by - roofH);
        ctx.lineTo(bx + 4, by - roofH);
        ctx.closePath();
        ctx.fill();

        if (snowy) {
          ctx.fillStyle = "rgba(242, 247, 252, 0.82)";
          ctx.beginPath();
          ctx.moveTo(bx + 3, by - roofH + 0.5);
          ctx.lineTo(bx + bw - 3, by - roofH + 0.5);
          ctx.lineTo(bx + bw - 1, by - roofH * 0.35);
          ctx.lineTo(bx + 1, by - roofH * 0.35);
          ctx.closePath();
          ctx.fill();
        }

        // Mansard zinc ribs & tiny terracotta chimney pots
        ctx.strokeStyle = roofShade;
        ctx.lineWidth = 0.6;
        for (let c = 1; c < cols; c++) {
          const rx = bx + (bw / cols) * c;
          ctx.beginPath();
          ctx.moveTo(rx, by - roofH);
          ctx.lineTo(rx, by);
          ctx.stroke();
        }
        ctx.fillStyle = isNight ? "#1E222C" : "#8A6D5C";
        ctx.fillRect(bx + bw * 0.22, by - roofH - 4.5, 4.5, 5);
        ctx.fillRect(bx + bw * 0.72, by - roofH - 3.8, 3.8, 4.2);

        // Cornice stone moldings & wrought-iron Haussmann balcony line
        ctx.fillStyle = isNight ? "#333B4B" : "#EFE8DA";
        ctx.fillRect(bx - 1.5, by - 1, bw + 3, 2);
        ctx.fillStyle = isNight ? "#1B212C" : "rgba(62, 58, 56, 0.42)";
        ctx.fillRect(bx, by + bh * 0.34, bw, 1.4);
        ctx.fillRect(bx, by + bh * 0.66, bw, 1.1);

        // Tall French casement windows (individually glowing until 00:00!)
        const padX = bw * 0.11;
        const padY = bh * 0.11;
        const cellW = (bw - padX * 2) / cols;
        const cellH = (bh - padY * 1.8) / rows;
        let idx = winOffset;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const sc = PARIS_WINS[idx % PARIS_WINS.length];
            idx++;
            const wx = bx + padX + c * cellW + cellW * 0.18;
            const wy = by + padY + r * cellH + cellH * 0.12;
            const ww = Math.max(3.2, cellW * 0.60);
            const wh = Math.max(4.6, cellH * 0.68);
            const glow = evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion);
            drawGlowingPane(ctx, wx, wy, ww, wh, r === 0, glow, sc, glassDay, weather, phase);
          }
        }
        ctx.restore();
      };

      // Left Bank Haussmann quarters & Right Quay block
      drawHaussmannBlock(-w * 0.02, h * 0.535, w * 0.22, h * 0.135, w * 0.032, 3, 3, 0, true);
      drawHaussmannBlock(w * 0.21, h * 0.568, w * 0.155, h * 0.102, w * 0.024, 2, 2, 9, true);
      drawHaussmannBlock(w * 0.775, h * 0.548, w * 0.245, h * 0.122, w * 0.028, 3, 3, 15, false);

      // 4. Painterly Seine Embankment Plane Trees (Seasonal Parisian Chestnut & Plane Crowns)
      const treeCols = isNight
        ? { hi: "#1E2A2A", mid: "#141D20", deep: "#0B1115", accent: "#222926", accentHi: "#2B3430" }
        : isDusk
          ? { hi: "#6A5B4B", mid: "#4A433D", deep: "#2E2B2D", accent: "#8C684C", accentHi: "#A87B56" }
          : season === "autumn"
            ? { hi: "#B58D4A", mid: "#85673A", deep: "#51422C", accent: "#C98D3E", accentHi: "#DDA64E" }
            : season === "spring"
              ? { hi: "#789262", mid: "#567048", deep: "#384C34", accent: "#9EB074", accentHi: "#DCE0D4" }
              : season === "winter"
                ? { hi: "#767A7C", mid: "#585D62", deep: "#3D4249", accent: "#8B8E90", accentHi: "#A5A8AA" }
                : { hi: "#647E56", mid: "#466040", deep: "#2E422E", accent: "#7E9464", accentHi: "#95A876" };
      drawPainterlyFoliageDabs(ctx, PARIS_TREE_DABS, w, h, treeCols, sway, snowy, phase);

      // Dressed Limestone Quayside Wall along y = 0.67
      ctx.save();
      ctx.fillStyle = isNight ? "#1E2532" : isDusk ? "#78645B" : "#A69E92";
      ctx.fillRect(0, h * 0.668, w, h * 0.024);
      ctx.fillStyle = isNight ? "#121721" : "#6E6760";
      ctx.fillRect(0, h * 0.688, w, h * 0.008);
      ctx.restore();

      // 5. Seine River Fresnel Surface + Eiffel Reflection + Gliding Bateau-Mouche Cruiser
      drawRealisticWater(
        ctx,
        w,
        h,
        0.692,
        1.02,
        isNight
          ? { horizon: "#1A263A", mid: "#131D2E", deep: "#0D1522", near: "#080E18", glintRgb: "168, 198, 228" }
          : isDusk
            ? { horizon: "#B58778", mid: "#6B5B66", deep: "#424354", near: "#2D3244", glintRgb: "248, 196, 152" }
            : { horizon: "#9DB0BE", mid: "#6D8698", deep: "#4E687B", near: "#3D5466", glintRgb: "242, 248, 252" },
        t,
        phase,
        weather,
        reducedMotion
      );

      // Soft rippled Eiffel reflection column on the Seine
      drawWaterShimmer(
        ctx,
        tx,
        h * 0.70,
        h * 0.24,
        w * 0.075,
        isNight
          ? lightsOn > 0.02
            ? "248, 190, 108"
            : "76, 98, 128"
          : isDusk
            ? "226, 158, 118"
            : "130, 134, 138",
        isNight ? (lightsOn > 0.02 ? 0.36 * lightsOn : 0.14) : 0.20,
        t,
        6.2
      );

      // Slowly gliding glass-canopy Bateau-Mouche sightseeing boat
      ctx.save();
      const boatProgress = reducedMotion ? 0.36 : ((t * 0.016 + 0.28) % 1.32) - 0.16;
      if (boatProgress > -0.15 && boatProgress < 1.15) {
        const bx = boatProgress * w;
        const by = h * 0.742;
        const bw = w * 0.16;
        // Faint white V-wake behind cruiser
        ctx.strokeStyle = isNight ? "rgba(176, 204, 232, 0.22)" : "rgba(248, 250, 252, 0.34)";
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(bx - bw * 0.45, by + 2.5);
        ctx.lineTo(bx - bw * 0.95, by + 5.2);
        ctx.moveTo(bx - bw * 0.45, by + 2.5);
        ctx.lineTo(bx - bw * 0.92, by + 0.5);
        ctx.stroke();

        // Dark hull + white glass promenade deck
        ctx.fillStyle = isNight ? "#151C28" : "#2D3846";
        ctx.beginPath();
        ctx.moveTo(bx - bw * 0.5, by);
        ctx.lineTo(bx + bw * 0.5, by);
        ctx.lineTo(bx + bw * 0.42, by + 4.2);
        ctx.lineTo(bx - bw * 0.46, by + 4.2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = isNight ? "#2B3444" : "#E4E0D8";
        ctx.fillRect(bx - bw * 0.38, by - 3.6, bw * 0.72, 3.6);
        // Cabin window glow (OFF cleanly at 00:00!)
        if (lightsOn > 0.02) {
          ctx.fillStyle = `rgba(255, 212, 134, ${(0.82 * lightsOn).toFixed(3)})`;
          for (let i = 0; i < 6; i++) {
            ctx.fillRect(bx - bw * 0.34 + i * (bw * 0.115), by - 2.6, bw * 0.075, 1.8);
          }
          drawWaterShimmer(ctx, bx, by + 5, h * 0.042, bw * 0.32, "255, 198, 114", 0.26 * lightsOn, t, 6.7);
        }
      }
      ctx.restore();

      // 6. Foreground Multi-Arch Cut-Stone Parisian Bridge (Pont d'Iéna / Pont Alexandre III)
      ctx.save();
      const brTop = h * 0.805;
      const brBot = h * 0.878;
      const brStoneLit = isNight ? "#262D3B" : isDusk ? "#8A7268" : "#B8AEA0";
      const brStoneShade = isNight ? "#141A25" : isDusk ? "#4A3C42" : "#776F66";

      // Bridge masonry body with 3 elegant elliptical arches cut out cleanly
      ctx.fillStyle = brStoneLit;
      ctx.beginPath();
      ctx.moveTo(0, brTop);
      ctx.lineTo(w, brTop);
      ctx.lineTo(w, brBot);
      const archCenters = [0.85, 0.50, 0.15];
      const archRx = w * 0.145;
      const archRy = h * 0.048;
      for (const ac of archCenters) {
        const cx = w * ac;
        ctx.lineTo(cx + archRx, brBot);
        ctx.ellipse(cx, brBot, archRx, archRy, 0, 0, Math.PI, true);
        ctx.lineTo(cx - archRx, brBot);
      }
      ctx.lineTo(0, brBot);
      ctx.closePath();
      ctx.fill();

      // Shadowed arch soffits & cut-stone piers
      ctx.strokeStyle = brStoneShade;
      ctx.lineWidth = 2.2;
      for (const ac of archCenters) {
        const cx = w * ac;
        ctx.beginPath();
        ctx.ellipse(cx, brBot, archRx, archRy, 0, Math.PI, 0, false);
        ctx.stroke();
      }
      // Bridge stone cornice & parapet balustrade
      ctx.fillStyle = isNight ? "#323A4A" : isDusk ? "#B49582" : "#D9D0C2";
      ctx.fillRect(0, brTop - 2, w, 2.6);
      ctx.fillStyle = brStoneShade;
      ctx.fillRect(0, brTop + 2, w, 1.4);
      if (snowy) {
        ctx.fillStyle = "rgba(244, 248, 252, 0.84)";
        ctx.fillRect(0, brTop - 3.2, w, 1.8);
      }

      // 4 Belle Époque Parisian iron bridge lampposts (OFF cleanly at 00:00!)
      const lampXs = [0.07, 0.325, 0.675, 0.93];
      for (let i = 0; i < lampXs.length; i++) {
        const lx = w * lampXs[i];
        ctx.strokeStyle = isNight ? "#121722" : "#2D3238";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(lx, brTop - 1);
        ctx.lineTo(lx, brTop - 16);
        ctx.stroke();
        // Ornate globe housing
        ctx.fillStyle = isNight ? "#2B3240" : "#E6E4DC";
        ctx.beginPath();
        ctx.arc(lx, brTop - 17.5, 2.1, 0, Math.PI * 2);
        ctx.fill();

        if (lightsOn > 0.02) {
          drawWarmLantern(ctx, lx, brTop - 17.5, 2.3, lightsOn * 0.94, "255, 198, 114", "255, 246, 218", weather);
          drawWaterShimmer(ctx, lx, brBot + 4, h * 0.115, 7.5, "255, 196, 112", 0.42 * lightsOn, t, 7.1 + i * 1.4);
        }
      }
      ctx.restore();

      // Distant Parisian swifts/pigeons gliding softly in clear daytime
      if (!isNight && weather !== "rain") {
        drawGlidingBirds(ctx, w, h, t, 3, 0.28, 0.022, isDusk ? "rgba(74, 52, 60, 0.5)" : "rgba(78, 88, 98, 0.48)", 0.028, 6.4, reducedMotion);
      }
    }
  });

  /* ============================================================================
     SCENE 7: SWISS ALPS — MATTERHORN & BERNESE CHALETS (瑞士雪峰 · 阿尔卑斯)
     Photorealistic faceted pyramidal alpine peak with sharp sunlit/shadow ridge,
     granite rock ribs, layered pine slopes & 3 warm wooden alpine chalets.
     ============================================================================ */
  const ALPS_WINS = createCozyWindowSchedule(701, 18, 0.84);
  const ALPS_FAR_TREES = Array.from({ length: 24 }, (_, i) => ({
    x: -0.02 + i * 0.044 + (seededRand(i * 13.7 + 7.1) - 0.5) * 0.024,
    base: 0.625 + (i < 11 ? (11 - i) * 0.003 : (i - 11) * 0.0028) + seededRand(i * 19.3) * 0.025,
    h: 0.042 + seededRand(i * 29.1 + 3) * 0.032,
    w: 0.022 + seededRand(i * 11.9 + 2) * 0.015,
    larch: seededRand(i * 41.3) > 0.64,
    seed: i * 1.4
  }));
  const ALPS_MID_TREES = Array.from({ length: 20 }, (_, i) => ({
    x: -0.03 + i * 0.056 + (seededRand(i * 17.1 + 2.3) - 0.5) * 0.03,
    base: 0.72 + (Math.abs(i - 9.5) * 0.004) + seededRand(i * 23.7) * 0.042,
    h: 0.068 + seededRand(i * 31.3 + 1) * 0.048,
    w: 0.034 + seededRand(i * 13.1 + 4) * 0.022,
    larch: seededRand(i * 53.7) > 0.62,
    seed: i * 2.1 + 3.0
  })).filter((tr) => !(tr.x > 0.54 && tr.x < 0.78)); // Keep hero chalet clearing open!
  const ALPS_WILDFLOWERS = Array.from({ length: 28 }, (_, i) => ({
    x: 0.04 + seededRand(i * 17.3 + 5.1) * 0.92,
    y: 0.78 + seededRand(i * 29.7 + 3.4) * 0.20,
    col: i % 3 === 0 ? "#F4E594" : i % 3 === 1 ? "#F4F1E8" : "#B8C4E6",
    r: 0.8 + seededRand(i * 7.9) * 0.7
  }));

  api.register({
    id: "swiss_alps",
    name: "瑞士雪峰 · 阿尔卑斯（朝南 · 雪峰木屋）",
    shortName: "阿尔卑斯",
    cardTitle: "瑞士 · 阿尔卑斯",
    cardSub: "朝南 · 雪峰木屋",
    category: "nature",
    geo: { lat: 46.0207, lon: 7.7491, city: "采尔马特" },
    swatchColors: ["#5580AF", "#EAE8E1", "#4F6C4C"],
    facingAzDeg: 180,
    facingLabel: "朝南",
    subtitle: "朝南窗 · 马特洪式棱脊雪峰、冷杉林坡与烟囱木屋",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 180,
      halfFovXDeg: 70,
      minAltDeg: 3,
      moonMinAltDeg: 4,
      maxAltDeg: 82,
      skyBottomY: 0.56,
      skyTopY: 0.1,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather) {
      return makeRealisticSky(
        phase,
        weather,
        "#5580AF",
        "#7CA3C9",
        "#B0CBE0",
        "#DCE7EE",
        ["#2A3450", "#654F6B", "#C07C72", "#E6AF90"],
        ["#070D1A", "#101B2E", "#192942", "#253956"]
      );
    },
    drawLandscape(ctx, state) {
      const { w, h, phase, weather, season, t, dt, nightHr, reducedMotion } = state;
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow" || season === "winter";
      const lightsOn = smoothNightLights("swiss_alps", phase, nightHr, dt, reducedMotion);
      const sway = reducedMotion ? 0 : Math.sin(t * 0.85) * 1.1;

      // 1. Far Misty Background Alpine Mountain Chain (Left & Right Framing Massifs)
      ctx.save();
      const farLit = isNight ? "#1E2D45" : isDusk ? "#9C7E8C" : "#C4D3E0";
      const farShade = isNight ? "#121C2E" : isDusk ? "#5C546E" : "#8FA5BC";
      // Left far shoulder massif
      ctx.fillStyle = farShade;
      ctx.beginPath();
      ctx.moveTo(-w * 0.04, h * 0.58);
      ctx.lineTo(w * 0.08, h * 0.37);
      ctx.lineTo(w * 0.22, h * 0.43);
      ctx.lineTo(w * 0.38, h * 0.49);
      ctx.lineTo(w * 0.48, h * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = farLit;
      ctx.beginPath();
      ctx.moveTo(-w * 0.04, h * 0.58);
      ctx.lineTo(w * 0.08, h * 0.37);
      ctx.lineTo(w * 0.14, h * 0.47);
      ctx.lineTo(w * 0.04, h * 0.58);
      ctx.closePath();
      ctx.fill();

      // Right far alpine ridge
      ctx.fillStyle = farShade;
      ctx.beginPath();
      ctx.moveTo(w * 0.62, h * 0.58);
      ctx.lineTo(w * 0.78, h * 0.39);
      ctx.lineTo(w * 0.90, h * 0.35);
      ctx.lineTo(w * 1.04, h * 0.44);
      ctx.lineTo(w * 1.04, h * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = farLit;
      ctx.beginPath();
      ctx.moveTo(w * 0.62, h * 0.58);
      ctx.lineTo(w * 0.78, h * 0.39);
      ctx.lineTo(w * 0.85, h * 0.45);
      ctx.lineTo(w * 0.74, h * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 2. Hero Faceted Matterhorn / Eiger Pyramidal Massif (cx: 0.51, summit: 0.165)
      ctx.save();
      const px = w * 0.51;
      const py = h * 0.165;

      // Wind-blown high-altitude summit snow banner streaming eastwards
      ctx.save();
      const plumeShift = reducedMotion ? 0 : Math.sin(t * 0.55) * 4;
      const pg = ctx.createLinearGradient(px, py, px + w * 0.24, py + h * 0.03);
      pg.addColorStop(0, isNight ? "rgba(182, 206, 232, 0.28)" : isDusk ? "rgba(255, 204, 174, 0.52)" : "rgba(250, 252, 255, 0.55)");
      pg.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(px - 2, py + 1);
      ctx.quadraticCurveTo(px + w * 0.11, py - 4 + plumeShift * 0.35, px + w * 0.24 + plumeShift, py + h * 0.025);
      ctx.quadraticCurveTo(px + w * 0.12, py + h * 0.032, px + 3, py + 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Left sunlit snow & alpenglow face
      const snowLitTop = isNight ? "#425672" : isDusk ? "#F2BEAA" : "#F6F4EE";
      const snowLitBot = isNight ? "#2B3C56" : isDusk ? "#B88586" : "#CFDCE6";
      const litG = ctx.createLinearGradient(px - w * 0.24, py, px, h * 0.58);
      litG.addColorStop(0, snowLitTop);
      litG.addColorStop(1, snowLitBot);
      ctx.fillStyle = litG;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(w * 0.42, h * 0.275);
      ctx.lineTo(w * 0.28, h * 0.405);
      ctx.lineTo(w * 0.14, h * 0.56);
      ctx.lineTo(w * 0.04, h * 0.62);
      ctx.lineTo(w * 0.46, h * 0.62);
      ctx.lineTo(w * 0.47, h * 0.44);
      ctx.lineTo(w * 0.49, h * 0.295);
      ctx.closePath();
      ctx.fill();

      // Right deep cobalt-slate glacial shadow wall (separated by sharp central arête!)
      const shTop = isNight ? "#19263C" : isDusk ? "#4A4362" : "#5B7494";
      const shBot = isNight ? "#0E1728" : isDusk ? "#2D2E46" : "#3E5472";
      const shG = ctx.createLinearGradient(px, py, px + w * 0.32, h * 0.60);
      shG.addColorStop(0, shTop);
      shG.addColorStop(1, shBot);
      ctx.fillStyle = shG;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(w * 0.585, h * 0.26);
      ctx.lineTo(w * 0.72, h * 0.395);
      ctx.lineTo(w * 0.88, h * 0.54);
      ctx.lineTo(w * 0.98, h * 0.62);
      ctx.lineTo(w * 0.45, h * 0.62);
      ctx.lineTo(w * 0.47, h * 0.44);
      ctx.lineTo(w * 0.49, h * 0.295);
      ctx.closePath();
      ctx.fill();

      // Organic jagged alpine granite crags & wind-sculpted glacier shelves (clipped inside massif!)
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(w * 0.585, h * 0.26);
      ctx.lineTo(w * 0.72, h * 0.395);
      ctx.lineTo(w * 0.88, h * 0.54);
      ctx.lineTo(w * 0.98, h * 0.62);
      ctx.lineTo(w * 0.04, h * 0.62);
      ctx.lineTo(w * 0.14, h * 0.56);
      ctx.lineTo(w * 0.28, h * 0.405);
      ctx.lineTo(w * 0.42, h * 0.275);
      ctx.closePath();
      ctx.clip();

      // Subtle weathered granite outcrops peeking through sunlit western snowfield
      ctx.fillStyle = isNight ? "rgba(18, 28, 44, 0.44)" : isDusk ? "rgba(82, 64, 78, 0.34)" : "rgba(96, 112, 134, 0.34)";
      ctx.beginPath();
      ctx.moveTo(w * 0.46, h * 0.27);
      ctx.lineTo(w * 0.40, h * 0.34);
      ctx.lineTo(w * 0.43, h * 0.365);
      ctx.lineTo(w * 0.33, h * 0.47);
      ctx.lineTo(w * 0.39, h * 0.48);
      ctx.lineTo(w * 0.47, h * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w * 0.32, h * 0.44);
      ctx.lineTo(w * 0.19, h * 0.57);
      ctx.lineTo(w * 0.26, h * 0.58);
      ctx.lineTo(w * 0.36, h * 0.48);
      ctx.closePath();
      ctx.fill();

      // Delicate wind-drifted pale glacial snow veins across the shaded eastern face
      ctx.fillStyle = isNight ? "rgba(84, 110, 146, 0.28)" : isDusk ? "rgba(182, 152, 170, 0.34)" : "rgba(196, 216, 236, 0.44)";
      ctx.beginPath();
      ctx.moveTo(w * 0.505, h * 0.23);
      ctx.lineTo(w * 0.59, h * 0.32);
      ctx.lineTo(w * 0.54, h * 0.33);
      ctx.lineTo(w * 0.65, h * 0.43);
      ctx.lineTo(w * 0.57, h * 0.445);
      ctx.lineTo(w * 0.485, h * 0.35);
      ctx.lineTo(w * 0.52, h * 0.31);
      ctx.lineTo(w * 0.495, h * 0.26);
      ctx.closePath();
      ctx.fill();

      // Soft misty blue-white alpine haze melting the lower glacial apron into the valley
      const alpineHaze = ctx.createLinearGradient(0, h * 0.50, 0, h * 0.62);
      alpineHaze.addColorStop(0, "rgba(218, 232, 244, 0)");
      alpineHaze.addColorStop(1, isNight ? "rgba(20, 32, 52, 0.5)" : isDusk ? "rgba(186, 142, 142, 0.42)" : "rgba(214, 228, 240, 0.52)");
      ctx.fillStyle = alpineHaze;
      ctx.fillRect(0, h * 0.50, w, h * 0.13);
      ctx.restore();

      // Crisp sunlit snow arête highlight line down the central ridge
      ctx.strokeStyle = isNight ? "rgba(148, 178, 212, 0.38)" : isDusk ? "rgba(255, 220, 194, 0.72)" : "rgba(255, 255, 255, 0.78)";
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(w * 0.49, h * 0.295);
      ctx.lineTo(w * 0.47, h * 0.44);
      ctx.lineTo(w * 0.455, h * 0.57);
      ctx.stroke();
      ctx.restore();

      // 3. Glacial Valley Mist + Midground Layered Alpine Forest Ridges
      drawSoftMistBand(ctx, w, h, 0.585, 0.07, isNight ? "24, 38, 60" : isDusk ? "214, 158, 142" : "228, 238, 246", isNight ? 0.26 : 0.44);

      // Left & right plunging valley shoulders
      ctx.save();
      const ridgeColL = isNight ? "#131F2B" : isDusk ? "#3E434E" : snowy ? "#92A2B4" : "#445E52";
      const ridgeColR = isNight ? "#101A25" : isDusk ? "#343946" : snowy ? "#7F91A4" : "#385047";
      ctx.fillStyle = ridgeColL;
      ctx.beginPath();
      ctx.moveTo(-4, h * 0.575);
      ctx.quadraticCurveTo(w * 0.26, h * 0.605, w * 0.58, h * 0.675);
      ctx.lineTo(w * 0.58, h * 0.76);
      ctx.lineTo(-4, h * 0.76);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = ridgeColR;
      ctx.beginPath();
      ctx.moveTo(w + 4, h * 0.56);
      ctx.quadraticCurveTo(w * 0.72, h * 0.61, w * 0.38, h * 0.685);
      ctx.lineTo(w * 0.38, h * 0.76);
      ctx.lineTo(w + 4, h * 0.76);
      ctx.closePath();
      ctx.fill();

      // Far dense spruce/larch ridge line
      for (const tr of ALPS_FAR_TREES) {
        const isAutumnLarch = season === "autumn" && tr.larch && !snowy;
        const cTop = isNight
          ? "#13202B"
          : isDusk
            ? isAutumnLarch ? "#6B4E3C" : "#2D3840"
            : isAutumnLarch ? "#B6883E" : "#3A5448";
        const cBot = isNight
          ? "#0B131B"
          : isDusk
            ? "#1E252D"
            : isAutumnLarch ? "#785729" : "#263A32";
        drawSpruce(ctx, tr.x * w, tr.base * h, tr.h * h, tr.w * w, cTop, cBot, snowy ? 0.75 : 0, sway * 0.35);
      }

      // Soft mist ribbon drifting across lower valley floor
      drawSoftMistBand(ctx, w, h, 0.675, 0.055, isNight ? "22, 36, 56" : isDusk ? "196, 148, 138" : "230, 238, 244", isNight ? 0.2 : 0.34);

      // Midground tall spruces & autumn golden larches
      for (const tr of ALPS_MID_TREES) {
        const isAutumnLarch = season === "autumn" && tr.larch && !snowy;
        const cTop = isNight
          ? "#121E26"
          : isDusk
            ? isAutumnLarch ? "#785336" : "#283638"
            : isAutumnLarch ? "#C7963E" : "#355342";
        const cBot = isNight
          ? "#091016"
          : isDusk
            ? "#192226"
            : isAutumnLarch ? "#805C26" : "#1F352A";
        drawSpruce(ctx, tr.x * w, tr.base * h, tr.h * h, tr.w * w, cTop, cBot, snowy ? 0.85 : 0, sway * 0.65);
      }
      ctx.restore();

      // 4. Rolling Foreground Alpine Meadow / Snowfield Slope (y: 0.72 -> 1.02)
      ctx.save();
      const mG = ctx.createLinearGradient(0, h * 0.72, 0, h);
      if (snowy) {
        mG.addColorStop(0, isNight ? "#243448" : isDusk ? "#C4A8A4" : "#DFE8F0");
        mG.addColorStop(0.55, isNight ? "#1A2738" : isDusk ? "#8A7D8B" : "#C5D4E2");
        mG.addColorStop(1, isNight ? "#111A28" : isDusk ? "#57556B" : "#A6BAD0");
      } else if (season === "autumn") {
        mG.addColorStop(0, isNight ? "#1A201E" : isDusk ? "#7C6444" : "#968550");
        mG.addColorStop(0.55, isNight ? "#121818" : isDusk ? "#584836" : "#786B3E");
        mG.addColorStop(1, isNight ? "#0B1012" : isDusk ? "#3A312A" : "#554D30");
      } else {
        mG.addColorStop(0, isNight ? "#14201E" : isDusk ? "#5C6446" : "#6F8A56");
        mG.addColorStop(0.55, isNight ? "#0E1718" : isDusk ? "#424B38" : "#547044");
        mG.addColorStop(1, isNight ? "#091012" : isDusk ? "#2B342B" : "#3C5434");
      }
      ctx.fillStyle = mG;
      ctx.beginPath();
      ctx.moveTo(-4, h * 0.755);
      ctx.quadraticCurveTo(w * 0.28, h * 0.715, w * 0.56, h * 0.742);
      ctx.quadraticCurveTo(w * 0.82, h * 0.768, w + 4, h * 0.722);
      ctx.lineTo(w + 4, h + 4);
      ctx.lineTo(-4, h + 4);
      ctx.closePath();
      ctx.fill();

      // Secondary rolling foreground snowdrift / sunlit grassy hillock
      ctx.fillStyle = snowy
        ? isNight ? "#172334" : isDusk ? "#7A7082" : "#CFDCE8"
        : isNight ? "#0D1516" : isDusk ? "#394233" : season === "autumn" ? "#685C37" : "#4A663D";
      ctx.beginPath();
      ctx.moveTo(-4, h * 0.875);
      ctx.quadraticCurveTo(w * 0.36, h * 0.825, w * 0.72, h * 0.895);
      ctx.quadraticCurveTo(w * 0.88, h * 0.925, w + 4, h * 0.86);
      ctx.lineTo(w + 4, h + 4);
      ctx.lineTo(-4, h + 4);
      ctx.closePath();
      ctx.fill();

      // Winding alpine dirt footpath / ski track curving past chalets
      ctx.strokeStyle = snowy
        ? isNight ? "rgba(18, 28, 42, 0.38)" : "rgba(148, 170, 194, 0.45)"
        : isNight ? "rgba(28, 30, 32, 0.36)" : "rgba(176, 158, 128, 0.42)";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.24, h * 1.01);
      ctx.quadraticCurveTo(w * 0.44, h * 0.89, w * 0.62, h * 0.815);
      ctx.quadraticCurveTo(w * 0.72, h * 0.77, w * 0.78, h * 0.745);
      ctx.stroke();

      // Subtle spring/summer alpine wildflowers in meadow
      if (!snowy && !isNight && (season === "spring" || season === "summer")) {
        for (const fl of ALPS_WILDFLOWERS) {
          ctx.fillStyle = fl.col;
          ctx.globalAlpha = isDusk ? 0.32 : 0.62;
          ctx.beginPath();
          ctx.arc(fl.x * w, fl.y * h, fl.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      // 5. Three Authentic 3D Bernese Timber Chalets (Sunlit Gable + Shaded Side + Overhanging Roof + Chimney Smoke)
      const drawAlpineChalet = (cx, cy, cw, ch, sideW, winIdx, hasSmoke) => {
        ctx.save();
        const woodLit = isNight ? "#2B2626" : isDusk ? "#7C5A46" : "#8A6648";
        const woodShade = isNight ? "#1A181B" : isDusk ? "#4E3A34" : "#594231";
        const stoneBase = isNight ? "#22262E" : isDusk ? "#6B605C" : "#9E978B";
        const roofCol = isNight ? "#181D26" : isDusk ? "#3E363A" : "#4A4645";
        const glassDay = isNight ? "#121822" : "#37424A";

        // Soft cast shadow on meadow/snow
        ctx.fillStyle = isNight ? "rgba(6, 10, 18, 0.45)" : "rgba(38, 48, 56, 0.22)";
        ctx.beginPath();
        ctx.ellipse(cx + cw * 0.56, cy + ch + 1, cw * 0.62, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Whitewashed stone basement
        ctx.fillStyle = stoneBase;
        ctx.fillRect(cx, cy + ch * 0.64, cw, ch * 0.36);

        // Weathered larch timber upper wall + gable triangle
        ctx.fillStyle = woodLit;
        ctx.fillRect(cx, cy + ch * 0.04, cw, ch * 0.62);
        ctx.beginPath();
        ctx.moveTo(cx, cy + ch * 0.05);
        ctx.lineTo(cx + cw * 0.5, cy - ch * 0.34);
        ctx.lineTo(cx + cw, cy + ch * 0.05);
        ctx.closePath();
        ctx.fill();

        // Shaded 3D right side wall
        ctx.fillStyle = woodShade;
        ctx.beginPath();
        ctx.moveTo(cx + cw, cy + ch * 0.05);
        ctx.lineTo(cx + cw + sideW, cy - ch * 0.04);
        ctx.lineTo(cx + cw + sideW, cy + ch * 0.90);
        ctx.lineTo(cx + cw, cy + ch);
        ctx.closePath();
        ctx.fill();

        // Carved timber balcony rail across front facade
        ctx.fillStyle = woodShade;
        ctx.fillRect(cx - 1.5, cy + ch * 0.52, cw + 3, 2.2);
        ctx.fillStyle = isNight ? "#3A312D" : "#A6805E";
        ctx.fillRect(cx - 1.5, cy + ch * 0.44, cw + 3, 1.2);

        // Wide overhanging pitched alpine roof
        ctx.fillStyle = roofCol;
        ctx.beginPath();
        ctx.moveTo(cx - 4.5, cy + ch * 0.14);
        ctx.lineTo(cx + cw * 0.5, cy - ch * 0.42);
        ctx.lineTo(cx + cw * 0.5 + sideW, cy - ch * 0.48);
        ctx.lineTo(cx + cw + sideW + 3.5, cy + ch * 0.05);
        ctx.lineTo(cx + cw + 4.5, cy + ch * 0.14);
        ctx.lineTo(cx + cw * 0.5, cy - ch * 0.30);
        ctx.closePath();
        ctx.fill();

        if (snowy) {
          ctx.fillStyle = isNight ? "rgba(182, 204, 228, 0.78)" : "rgba(246, 250, 255, 0.92)";
          ctx.beginPath();
          ctx.moveTo(cx - 4, cy + ch * 0.10);
          ctx.lineTo(cx + cw * 0.5, cy - ch * 0.43);
          ctx.lineTo(cx + cw * 0.5 + sideW, cy - ch * 0.49);
          ctx.lineTo(cx + cw + sideW + 3, cy + ch * 0.01);
          ctx.lineTo(cx + cw + 3.5, cy + ch * 0.09);
          ctx.lineTo(cx + cw * 0.5, cy - ch * 0.34);
          ctx.closePath();
          ctx.fill();
        }

        // Stone chimney & gently curling woodsmoke (only during active cozy hours or cold weather)
        const chimX = cx + cw * 0.74;
        const chimY = cy - ch * 0.44;
        ctx.fillStyle = stoneBase;
        ctx.fillRect(chimX, chimY, 3.6, ch * 0.24);
        if (hasSmoke && (snowy || isDusk || lightsOn > 0.05)) {
          for (let s = 0; s < 5; s++) {
            const p = reducedMotion ? s / 5 : ((t * 0.24 + s * 0.2) % 1);
            const sx = chimX + 2 + Math.sin(p * 4 + t * 0.8) * 3.5 + p * 8;
            const sy = chimY - 2 - p * 18;
            ctx.fillStyle = isNight
              ? `rgba(176, 198, 224, ${((1 - p) * 0.16).toFixed(3)})`
              : `rgba(246, 244, 238, ${((1 - p) * 0.32).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, 1.8 + p * 4.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Warm alpine windows (individually scheduled, ALL OFF cleanly at 00:00!)
        const panes = [
          { x: cx + cw * 0.18, y: cy + ch * 0.16, pw: cw * 0.22, ph: ch * 0.22 },
          { x: cx + cw * 0.60, y: cy + ch * 0.16, pw: cw * 0.22, ph: ch * 0.22 },
          { x: cx + cw * 0.38, y: cy - ch * 0.12, pw: cw * 0.22, ph: ch * 0.18 },
          { x: cx + cw * 0.24, y: cy + ch * 0.66, pw: cw * 0.20, ph: ch * 0.20 }
        ];
        for (let i = 0; i < panes.length; i++) {
          const p = panes[i];
          const sc = ALPS_WINS[(winIdx + i) % ALPS_WINS.length];
          const glow = evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion);
          drawGlowingPane(ctx, p.x, p.y, Math.max(2.6, p.pw), Math.max(2.6, p.ph), false, glow, sc, glassDay, weather, phase);
        }
        ctx.restore();
      };

      // Far valley chalet + left hillside chalet + hero foreground-right Bernese chalet
      drawAlpineChalet(w * 0.36, h * 0.728, w * 0.088, h * 0.038, w * 0.032, 0, false);
      drawAlpineChalet(w * 0.12, h * 0.798, w * 0.125, h * 0.052, w * 0.045, 5, true);
      drawAlpineChalet(w * 0.60, h * 0.780, w * 0.185, h * 0.074, w * 0.068, 10, true);
    }
  });

  /* ============================================================================
     SCENE 8: NORWAY LOFOTEN FJORD & AURORA RORBUER (挪威峡湾 · 极光木屋)
     Jagged faceted Lofoten granite fjord peaks, vertical-ray Aurora Borealis
     shimmering on mirror Arctic water, and Falun-red Rorbu cabins on pilings.
     ============================================================================ */
  const NORWAY_WINS = createCozyWindowSchedule(801, 16, 0.85);
  const NORWAY_FIRS = Array.from({ length: 14 }, (_, i) => ({
    x: i < 7 ? 0.01 + i * 0.034 : 0.76 + (i - 7) * 0.038,
    base: 0.67 + seededRand(i * 17.3 + 4) * 0.06,
    h: 0.045 + seededRand(i * 23.1 + 1) * 0.032,
    w: 0.022 + seededRand(i * 11.7 + 2) * 0.014
  }));

  api.register({
    id: "norway_aurora",
    name: "挪威峡湾 · 极光木屋（朝北 · 极光木屋）",
    shortName: "挪威峡湾",
    cardTitle: "挪威 · 极光峡湾",
    cardSub: "朝北 · 极光木屋",
    category: "nature",
    geo: { lat: 68.2086, lon: 13.882, city: "罗弗敦" },
    swatchColors: ["#172A3E", "#44AD88", "#8F3D33"],
    facingAzDeg: 0,
    facingLabel: "朝北",
    subtitle: "朝北窗 · 罗弗敦冷峻花岗岩峰、极光水影与临水木屋",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 0,
      halfFovXDeg: 70,
      minAltDeg: 3,
      moonMinAltDeg: 4,
      maxAltDeg: 82,
      skyBottomY: 0.60,
      skyTopY: 0.1,
      allowDirectSun: "auto"
    },
    getSkyPalette(phase, weather) {
      return makeRealisticSky(
        phase,
        weather,
        "#617D98",
        "#88A3BA",
        "#B4C7D5",
        "#DBE4EA",
        ["#1C263F", "#3A3E5D", "#78586B", "#B8857A"],
        ["#050A14", "#091322", "#0F1E32", "#182D44"]
      );
    },
    drawLandscape(ctx, state) {
      const { w, h, phase, weather, season, t, dt, nightHr, reducedMotion } = state;
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow" || season === "winter";
      const lightsOn = smoothNightLights("norway_aurora", phase, nightHr, dt, reducedMotion);
      const sway = reducedMotion ? 0 : Math.sin(t * 0.75) * 0.9;

      // 1. Volumetric Vertical-Ray Aurora Borealis (Natural nocturnal phenomenon: stays softly visible after 00:00!)
      const auroraStrength =
        isNight
          ? weather === "rain"
            ? 0.24
            : weather === "cloudy"
              ? 0.45
              : 0.94
          : isDusk && weather === "clear"
            ? 0.22
            : 0;

      if (auroraStrength > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const curtains = [
          { yBase: 0.34, amp: 0.045, freq: 4.2, speed: 0.42, hScale: 0.22, alpha: 0.56, shift: 0.2 },
          { yBase: 0.25, amp: 0.036, freq: 5.4, speed: 0.32, hScale: 0.19, alpha: 0.40, shift: 2.1 },
          { yBase: 0.41, amp: 0.028, freq: 3.6, speed: 0.50, hScale: 0.15, alpha: 0.34, shift: 4.3 }
        ];
        const rayCols = 34;
        for (const c of curtains) {
          for (let i = 0; i < rayCols; i++) {
            const u = i / (rayCols - 1);
            const rx = u * w;
            const wave = Math.sin(u * c.freq + (reducedMotion ? 0 : t * c.speed) + c.shift);
            const fold = 0.55 + 0.45 * Math.sin(u * 9.5 - (reducedMotion ? 0 : t * 0.7) + c.shift);
            const yBot = (c.yBase + wave * c.amp + Math.cos(u * 2.2) * 0.02) * h;
            const rayH = (c.hScale * (0.72 + 0.45 * fold)) * h;
            const edgeFade = Math.sin(u * Math.PI);
            const a = c.alpha * auroraStrength * edgeFade * (0.55 + 0.45 * fold);
            if (a < 0.015) continue;

            const rg = ctx.createLinearGradient(rx, yBot, rx + 5, yBot - rayH);
            rg.addColorStop(0, "rgba(74, 232, 162, 0)");
            rg.addColorStop(0.14, `rgba(76, 234, 164, ${(a * 0.62).toFixed(3)})`);
            rg.addColorStop(0.42, `rgba(54, 198, 186, ${(a * 0.36).toFixed(3)})`);
            rg.addColorStop(0.76, `rgba(126, 98, 198, ${(a * 0.18).toFixed(3)})`);
            rg.addColorStop(1, "rgba(126, 98, 198, 0)");

            ctx.fillStyle = rg;
            ctx.fillRect(rx - w / rayCols * 0.9, yBot - rayH, (w / rayCols) * 1.9, rayH);
          }
        }
        ctx.restore();
      }

      // 2. Jagged Faceted Lofoten Granite Fjord Peaks (Reinebringen Left & Olstinden Right)
      const drawGranitePeak = (pts, ridgePts, litCol, shadeCol, snowCol, mistCol) => {
        ctx.save();
        // Full peak shadow silhouette with rich vertical granite gradient
        const pGrad = ctx.createLinearGradient(0, h * 0.25, 0, h * 0.62);
        pGrad.addColorStop(0, shadeCol);
        pGrad.addColorStop(1, mistCol);
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px * w, py * h) : ctx.lineTo(px * w, py * h)));
        ctx.closePath();
        ctx.fill();

        // Clip inside peak for realistic craggy sunlit granite facets & snowfield gullies!
        ctx.clip();
        ctx.fillStyle = litCol;
        ctx.beginPath();
        ridgePts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px * w, py * h) : ctx.lineTo(px * w, py * h)));
        ctx.closePath();
        ctx.fill();

        // Crisp jagged Arctic snow couloirs & drifting snow pockets carved into steep granite
        const snowAlpha = snowy ? 0.78 : season === "summer" ? 0.30 : 0.56;
        ctx.fillStyle = snowCol;
        ctx.globalAlpha = snowAlpha;
        for (let i = 1; i < ridgePts.length - 1; i++) {
          const [rx, ry] = ridgePts[i];
          ctx.beginPath();
          ctx.moveTo(rx * w, ry * h);
          ctx.lineTo((rx - 0.055) * w, (ry + 0.088) * h);
          ctx.lineTo((rx - 0.022) * w, (ry + 0.095) * h);
          ctx.lineTo((rx + 0.008) * w, (ry + 0.028) * h);
          ctx.closePath();
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo((rx + 0.01) * w, (ry + 0.015) * h);
          ctx.lineTo((rx + 0.058) * w, (ry + 0.082) * h);
          ctx.lineTo((rx + 0.036) * w, (ry + 0.090) * h);
          ctx.closePath();
          ctx.fill();
        }
        // Subtle fjord shoreline haze melting mountain foot softly into cold sea water
        ctx.globalAlpha = 1;
        const baseM = ctx.createLinearGradient(0, h * 0.53, 0, h * 0.62);
        baseM.addColorStop(0, "rgba(0,0,0,0)");
        baseM.addColorStop(1, isNight ? "rgba(14, 28, 42, 0.55)" : isDusk ? "rgba(122, 96, 110, 0.38)" : "rgba(176, 198, 214, 0.42)");
        ctx.fillStyle = baseM;
        ctx.fillRect(0, h * 0.53, w, h * 0.10);
        ctx.restore();
      };

      // Far central sea-horizon fjord wall with misty atmospheric layering
      ctx.save();
      ctx.fillStyle = isNight ? "#121E2E" : isDusk ? "#464961" : "#849BAE";
      ctx.beginPath();
      ctx.moveTo(w * 0.22, h * 0.61);
      ctx.lineTo(w * 0.35, h * 0.525);
      ctx.lineTo(w * 0.44, h * 0.505);
      ctx.lineTo(w * 0.53, h * 0.542);
      ctx.lineTo(w * 0.63, h * 0.488);
      ctx.lineTo(w * 0.78, h * 0.61);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Left jagged multi-ridge Lofoten massif (Reinebringen)
      drawGranitePeak(
        [[-0.04, 0.62], [0.02, 0.40], [0.09, 0.35], [0.155, 0.285], [0.22, 0.365], [0.28, 0.39], [0.35, 0.48], [0.45, 0.62]],
        [[-0.04, 0.62], [0.02, 0.40], [0.09, 0.35], [0.155, 0.285], [0.18, 0.40], [0.22, 0.49], [0.26, 0.62]],
        isNight ? "#1E3040" : isDusk ? "#68596A" : "#6D8090",
        isNight ? "#0E1824" : isDusk ? "#36364A" : "#3E5062",
        isNight ? "#7CA4BA" : isDusk ? "#D6B8B8" : "#E8EFF4",
        isNight ? "#0B131E" : isDusk ? "#2C2E42" : "#516476"
      );

      // Right razor-edged Olstinden horn & coastal shoulder
      drawGranitePeak(
        [[0.52, 0.62], [0.60, 0.485], [0.68, 0.39], [0.755, 0.26], [0.83, 0.34], [0.91, 0.31], [1.04, 0.285], [1.04, 0.62]],
        [[0.52, 0.62], [0.60, 0.485], [0.68, 0.39], [0.755, 0.26], [0.78, 0.41], [0.75, 0.51], [0.72, 0.62]],
        isNight ? "#1C2E3E" : isDusk ? "#635568" : "#667A8A",
        isNight ? "#0D1622" : isDusk ? "#323347" : "#384A5C",
        isNight ? "#7AA2B8" : isDusk ? "#D2B4B6" : "#E5EDF2",
        isNight ? "#0A121C" : isDusk ? "#292B3F" : "#4A5E70"
      );

      drawSoftMistBand(ctx, w, h, 0.60, 0.045, isNight ? "18, 36, 48" : isDusk ? "158, 124, 134" : "212, 224, 232", isNight ? 0.28 : 0.36);

      // 3. Mirror Arctic Fjord Water + Emerald Aurora Reflection Ripples
      drawRealisticWater(
        ctx,
        w,
        h,
        0.605,
        1.02,
        isNight
          ? { horizon: "#112232", mid: "#0C1826", deep: "#08111D", near: "#050B14", glintRgb: "124, 214, 188" }
          : isDusk
            ? { horizon: "#7D6270", mid: "#4A485D", deep: "#2E3448", near: "#1F2638", glintRgb: "228, 178, 158" }
            : { horizon: "#89A3B5", mid: "#58768C", deep: "#3C576D", near: "#2B4357", glintRgb: "236, 245, 250" },
        t,
        phase,
        weather,
        reducedMotion
      );

      // Subtle emerald aurora shimmer reflected across the fjord inlet
      if (auroraStrength > 0.05) {
        drawWaterShimmer(ctx, w * 0.48, h * 0.615, h * 0.28, w * 0.20, "74, 214, 162", 0.24 * auroraStrength, t, 8.1);
        drawWaterShimmer(ctx, w * 0.34, h * 0.635, h * 0.18, w * 0.12, "84, 186, 198", 0.16 * auroraStrength, t, 8.7);
      }

      // 4. Rocky Coastal Islets & Nordic Firs (Left & Right Foreground Framing)
      ctx.save();
      const rockCol = isNight ? "#121A24" : isDusk ? "#3E3B46" : "#4E555E";
      const rockLit = isNight ? "#1E2A36" : isDusk ? "#5C515A" : "#6F767E";
      // Left islet
      ctx.fillStyle = rockCol;
      ctx.beginPath();
      ctx.moveTo(-4, h * 0.66);
      ctx.lineTo(w * 0.18, h * 0.695);
      ctx.lineTo(w * 0.31, h * 0.755);
      ctx.lineTo(w * 0.25, h * 0.79);
      ctx.lineTo(-4, h * 0.81);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = rockLit;
      ctx.beginPath();
      ctx.moveTo(-4, h * 0.66);
      ctx.lineTo(w * 0.18, h * 0.695);
      ctx.lineTo(w * 0.14, h * 0.74);
      ctx.lineTo(-4, h * 0.73);
      ctx.closePath();
      ctx.fill();

      // Right islet promontory
      ctx.fillStyle = rockCol;
      ctx.beginPath();
      ctx.moveTo(w + 4, h * 0.65);
      ctx.lineTo(w * 0.78, h * 0.69);
      ctx.lineTo(w * 0.62, h * 0.775);
      ctx.lineTo(w * 0.69, h * 0.835);
      ctx.lineTo(w + 4, h * 0.86);
      ctx.closePath();
      ctx.fill();

      if (snowy) {
        ctx.fillStyle = isNight ? "rgba(168, 196, 222, 0.62)" : "rgba(242, 248, 252, 0.86)";
        ctx.beginPath();
        ctx.moveTo(-4, h * 0.66);
        ctx.lineTo(w * 0.18, h * 0.695);
        ctx.lineTo(w * 0.12, h * 0.718);
        ctx.lineTo(-4, h * 0.70);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(w + 4, h * 0.65);
        ctx.lineTo(w * 0.78, h * 0.69);
        ctx.lineTo(w * 0.82, h * 0.715);
        ctx.lineTo(w + 4, h * 0.695);
        ctx.closePath();
        ctx.fill();
      }

      for (const f of NORWAY_FIRS) {
        drawSpruce(
          ctx,
          f.x * w,
          f.base * h,
          f.h * h,
          f.w * w,
          isNight ? "#111E24" : isDusk ? "#2A343B" : "#30483E",
          isNight ? "#081016" : "#1C2B27",
          snowy ? 0.78 : 0,
          sway * 0.5
        );
      }
      ctx.restore();

      // 5. Authentic Norwegian Rorbu Fishermen's Stilt Cabins (Falun Red & Mustard Ochre + Pilings)
      const drawRorbu = (rx, ry, rw, rh, sideW, wallLit, wallShade, winIdx, flipSide) => {
        ctx.save();
        const roofCol = isNight ? "#131922" : isDusk ? "#31333F" : "#3A4048";
        const trimCol = isNight ? "#4E5C6E" : isDusk ? "#CCB9AE" : "#EAE6DC";
        const glassDay = isNight ? "#101722" : "#2D3944";

        // Wooden pilings standing in the fjord water
        ctx.strokeStyle = isNight ? "#131820" : "#3A332E";
        ctx.lineWidth = 1.4;
        for (let p = 0; p <= 4; p++) {
          const px = rx + (rw * p) / 4;
          ctx.beginPath();
          ctx.moveTo(px, ry + rh);
          ctx.lineTo(px, ry + rh + h * 0.036);
          ctx.stroke();
        }
        // Timber deck boardwalk beam
        ctx.fillStyle = isNight ? "#1B222C" : "#56493E";
        ctx.fillRect(rx - 3, ry + rh - 1, rw + sideW + 4, 3);

        // Main painted wooden gable facade
        ctx.fillStyle = wallLit;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.beginPath();
        ctx.moveTo(rx, ry + 0.5);
        ctx.lineTo(rx + rw * 0.5, ry - rh * 0.52);
        ctx.lineTo(rx + rw, ry + 0.5);
        ctx.closePath();
        ctx.fill();

        // Shaded 3D timber return wall
        ctx.fillStyle = wallShade;
        const sx = flipSide ? rx - sideW : rx + rw;
        ctx.fillRect(sx, ry, sideW, rh);

        // Classic Nordic crisp white corner boards & eaves fascia
        ctx.fillStyle = trimCol;
        ctx.fillRect(rx, ry, 1.3, rh);
        ctx.fillRect(rx + rw - 1.3, ry, 1.3, rh);

        // Steep Nordic pitched slate roof
        ctx.fillStyle = roofCol;
        ctx.beginPath();
        if (!flipSide) {
          ctx.moveTo(rx - 3, ry + 2);
          ctx.lineTo(rx + rw * 0.5, ry - rh * 0.58);
          ctx.lineTo(rx + rw * 0.5 + sideW, ry - rh * 0.58);
          ctx.lineTo(rx + rw + sideW + 2, ry + 2);
          ctx.lineTo(rx + rw + 3, ry + 2);
          ctx.lineTo(rx + rw * 0.5, ry - rh * 0.46);
        } else {
          ctx.moveTo(rx - sideW - 2, ry + 2);
          ctx.lineTo(rx + rw * 0.5 - sideW, ry - rh * 0.58);
          ctx.lineTo(rx + rw * 0.5, ry - rh * 0.58);
          ctx.lineTo(rx + rw + 3, ry + 2);
          ctx.lineTo(rx - 3, ry + 2);
          ctx.lineTo(rx + rw * 0.5, ry - rh * 0.46);
        }
        ctx.closePath();
        ctx.fill();

        if (snowy) {
          ctx.fillStyle = isNight ? "rgba(182, 206, 232, 0.78)" : "rgba(246, 250, 255, 0.92)";
          ctx.beginPath();
          ctx.moveTo(rx - 2, ry);
          ctx.lineTo(rx + rw * 0.5, ry - rh * 0.59);
          ctx.lineTo(rx + rw + 2, ry);
          ctx.lineTo(rx + rw, ry + 1);
          ctx.lineTo(rx + rw * 0.5, ry - rh * 0.48);
          ctx.lineTo(rx, ry + 1);
          ctx.closePath();
          ctx.fill();
        }

        // White-framed Nordic windows (glowing warmly pre-midnight, 100% OFF at 00:00!)
        const wins = [
          { x: rx + rw * 0.18, y: ry + rh * 0.24, pw: rw * 0.24, ph: rh * 0.34 },
          { x: rx + rw * 0.58, y: ry + rh * 0.24, pw: rw * 0.24, ph: rh * 0.34 },
          { x: rx + rw * 0.39, y: ry - rh * 0.22, pw: rw * 0.22, ph: rh * 0.20 }
        ];
        let maxGlow = 0;
        for (let i = 0; i < wins.length; i++) {
          const wp = wins[i];
          const sc = NORWAY_WINS[(winIdx + i) % NORWAY_WINS.length];
          const glow = evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion);
          maxGlow = Math.max(maxGlow, glow);
          ctx.fillStyle = trimCol;
          ctx.fillRect(wp.x - 1, wp.y - 1, wp.pw + 2, wp.ph + 2);
          drawGlowingPane(ctx, wp.x, wp.y, wp.pw, wp.ph, false, glow, sc, glassDay, weather, phase);
        }

        // Warm amber cabin window reflection shimmering in the fjord right under the stilts!
        if (maxGlow > 0.03) {
          drawWaterShimmer(ctx, rx + rw * 0.5, ry + rh + h * 0.035, h * 0.085, rw * 0.42, "255, 190, 102", 0.38 * maxGlow, t, 8.2 + winIdx);
        }
        ctx.restore();
      };

      const falunLit = isNight ? "#3A1E20" : isDusk ? "#7C3B34" : "#903D33";
      const falunSh = isNight ? "#221216" : isDusk ? "#522826" : "#642A24";
      const ochreLit = isNight ? "#3A3122" : isDusk ? "#8A6842" : "#AD8248";
      const ochreSh = isNight ? "#241E17" : isDusk ? "#5E4630" : "#7B5B32";

      // Left ochre Rorbu + Right main twin Falun-red Rorbu fishermen's cabins
      drawRorbu(w * 0.04, h * 0.725, w * 0.14, h * 0.056, w * 0.045, ochreLit, ochreSh, 0, false);
      drawRorbu(w * 0.79, h * 0.735, w * 0.145, h * 0.058, w * 0.048, falunLit, falunSh, 4, true);
      drawRorbu(w * 0.625, h * 0.772, w * 0.165, h * 0.068, w * 0.054, falunLit, falunSh, 8, true);

      // Wooden pier jutting out from left + moored wooden Nordic skiff bobbing gently
      ctx.save();
      const pierY = h * 0.818;
      ctx.fillStyle = isNight ? "#1A202A" : "#56493E";
      ctx.fillRect(0, pierY, w * 0.32, 3.2);
      for (const px of [0.06, 0.15, 0.24, 0.31]) {
        ctx.fillRect(w * px, pierY + 2, 2.2, h * 0.032);
      }
      // Pier lantern post (OFF at 00:00!)
      ctx.strokeStyle = isNight ? "#141A22" : "#2D3036";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(w * 0.305, pierY);
      ctx.lineTo(w * 0.305, pierY - 14);
      ctx.stroke();
      if (lightsOn > 0.02) {
        drawWarmLantern(ctx, w * 0.305, pierY - 15, 2.0, lightsOn * 0.92, "255, 192, 106", "255, 244, 214", weather);
        drawWaterShimmer(ctx, w * 0.305, pierY + h * 0.028, h * 0.08, 6.5, "255, 192, 108", 0.42 * lightsOn, t, 8.9);
      }

      // Gently bobbing moored wooden boat next to pier
      const bob = reducedMotion ? 0 : Math.sin(t * 1.6) * 1.4;
      const boatX = w * 0.39;
      const boatY = h * 0.858 + bob;
      ctx.fillStyle = isNight ? "#1E242D" : "#6E523C";
      ctx.beginPath();
      ctx.moveTo(boatX - 18, boatY - 2);
      ctx.quadraticCurveTo(boatX, boatY + 5, boatX + 18, boatY - 3);
      ctx.quadraticCurveTo(boatX, boatY + 1, boatX - 18, boatY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = isNight ? "#2B3442" : "#D6CEC2";
      ctx.fillRect(boatX - 14, boatY - 2.2, 28, 1.4);
      ctx.restore();
    }
  });

  /* ============================================================================
     SCENE 9: SANTORINI AEGEAN CALDERA — OIA CLIFF VILLAGE (爱琴海崖 · 圣托里尼)
     Deep Aegean sea, volcanic basalt strata cliff, cascading 3D whitewashed
     Cycladic houses (lit cream vs cool periwinkle shadow), two 3D cobalt domes,
     slowly turning Oia windmill, and cascading bougainvillea blossoms!
     ============================================================================ */
  const SANTORINI_WINS = createCozyWindowSchedule(901, 24, 0.82);
  const SANTORINI_BOUG_DABS = precomputeFoliageDabs(46, 0.24, 0.96, 0.67, 0.89, 91.7, (_x, _y, r) => r > 0.32);

  api.register({
    id: "santorini_aegean",
    name: "爱琴海崖 · 圣托里尼（朝西 · 蓝顶落日）",
    shortName: "圣托里尼",
    cardTitle: "爱琴海 · 圣托里尼",
    cardSub: "朝西 · 蓝顶落日",
    category: "heritage",
    geo: { lat: 36.4618, lon: 25.3753, city: "圣托里尼" },
    swatchColors: ["#4B7CB2", "#F1ECE3", "#2A64B2"],
    facingAzDeg: 265,
    facingLabel: "朝西",
    subtitle: "朝西窗 · 火山玄武岩崖、白墙蓝顶教堂与爱琴海落日",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 265,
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
        "#4B7CB2",
        "#76A2CE",
        "#A9CBE4",
        "#DCEAF2",
        ["#2B3658", "#744D6B", "#CE7763", "#F2AE7E"],
        ["#081020", "#111D35", "#1B2C4B", "#263D60"]
      );
    },
    drawLandscape(ctx, state) {
      const { w, h, phase, weather, season, t, dt, nightHr, reducedMotion } = state;
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow";
      const lightsOn = smoothNightLights("santorini_aegean", phase, nightHr, dt, reducedMotion);

      // 1. Vast Luminous Aegean Sea & Distant Caldera Island Silhouette (y: 0.54 -> 0.84)
      drawRealisticWater(
        ctx,
        w,
        h,
        0.545,
        0.86,
        isNight
          ? { horizon: "#172945", mid: "#112039", deep: "#0B1629", near: "#08101E", glintRgb: "162, 198, 236" }
          : isDusk
            ? { horizon: "#C4847A", mid: "#6E607E", deep: "#3E476A", near: "#2A3454", glintRgb: "255, 206, 152" }
            : { horizon: "#5C91C4", mid: "#336CA8", deep: "#21538F", near: "#1A4278", glintRgb: "242, 250, 255" },
        t,
        phase,
        weather,
        reducedMotion
      );

      // Distant hazy Thirassia / Nea Kameni volcanic caldera islands along horizon
      ctx.save();
      ctx.fillStyle = isNight ? "#121E32" : isDusk ? "#685870" : "#7B9DBB";
      ctx.beginPath();
      ctx.moveTo(-4, h * 0.55);
      ctx.quadraticCurveTo(w * 0.14, h * 0.515, w * 0.34, h * 0.532);
      ctx.quadraticCurveTo(w * 0.44, h * 0.542, w * 0.50, h * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w * 0.64, h * 0.55);
      ctx.quadraticCurveTo(w * 0.78, h * 0.526, w * 0.94, h * 0.538);
      ctx.lineTo(w + 4, h * 0.55);
      ctx.closePath();
      ctx.fill();

      // Sun/sunset glitter shimmer column on Aegean caldera water
      if (!isNight && weather === "clear") {
        drawWaterShimmer(
          ctx,
          w * 0.36,
          h * 0.558,
          h * 0.16,
          w * 0.14,
          isDusk ? "255, 196, 128" : "238, 248, 255",
          isDusk ? 0.46 : 0.24,
          t,
          9.1
        );
      }

      // Tiny white-sailed catamaran gliding slowly across the caldera
      const sailX = reducedMotion ? w * 0.36 : (((t * 0.008 + 0.32) % 0.72) + 0.08) * w;
      const sailY = h * 0.625;
      ctx.fillStyle = isNight ? "rgba(182, 204, 228, 0.45)" : "#F7F5F0";
      ctx.beginPath();
      ctx.moveTo(sailX, sailY);
      ctx.lineTo(sailX + 2.2, sailY - 8.5);
      ctx.lineTo(sailX + 5.8, sailY - 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = isNight ? "rgba(164, 194, 224, 0.24)" : "rgba(255, 255, 255, 0.52)";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(sailX - 1, sailY + 1);
      ctx.lineTo(sailX - 12, sailY + 2.5);
      ctx.stroke();
      ctx.restore();

      // 2. Sculpted Multi-Faceted Volcanic Basalt & Rust-Pumice Caldera Cliff Face (y: 0.64 -> 1.02)
      ctx.save();
      const cliffG = ctx.createLinearGradient(0, h * 0.65, w, h);
      if (isNight) {
        cliffG.addColorStop(0, "#1D1E2C");
        cliffG.addColorStop(0.5, "#141522");
        cliffG.addColorStop(1, "#0B0C15");
      } else if (isDusk) {
        cliffG.addColorStop(0, "#754E4C");
        cliffG.addColorStop(0.5, "#50363C");
        cliffG.addColorStop(1, "#2F202A");
      } else {
        cliffG.addColorStop(0, "#856252");
        cliffG.addColorStop(0.45, "#654940");
        cliffG.addColorStop(1, "#433432");
      }
      ctx.fillStyle = cliffG;
      ctx.beginPath();
      ctx.moveTo(-4, h * 0.68);
      ctx.lineTo(w * 0.16, h * 0.665);
      ctx.lineTo(w * 0.34, h * 0.725);
      ctx.lineTo(w * 0.54, h * 0.685);
      ctx.lineTo(w * 0.74, h * 0.635);
      ctx.lineTo(w + 4, h * 0.615);
      ctx.lineTo(w + 4, h + 4);
      ctx.lineTo(-4, h + 4);
      ctx.closePath();
      ctx.fill();

      // Organic sunlit volcanic terracotta-ochre rock outcrops & deep basalt shadow clefts
      ctx.fillStyle = isNight ? "rgba(38, 40, 58, 0.55)" : isDusk ? "rgba(156, 98, 84, 0.36)" : "rgba(164, 122, 98, 0.42)";
      ctx.beginPath();
      ctx.moveTo(-4, h * 0.72);
      ctx.lineTo(w * 0.14, h * 0.695);
      ctx.lineTo(w * 0.25, h * 0.79);
      ctx.lineTo(w * 0.12, h * 0.88);
      ctx.lineTo(-4, h * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w * 0.08, h * 0.90);
      ctx.lineTo(w * 0.32, h * 0.865);
      ctx.lineTo(w * 0.44, h * 0.96);
      ctx.lineTo(w * 0.22, h + 4);
      ctx.lineTo(-4, h + 4);
      ctx.closePath();
      ctx.fill();

      // Deep volcanic basalt shadow crevices anchoring the terraced cliff
      ctx.fillStyle = isNight ? "rgba(8, 10, 18, 0.6)" : isDusk ? "rgba(36, 22, 32, 0.45)" : "rgba(48, 34, 34, 0.42)";
      ctx.beginPath();
      ctx.moveTo(-4, h * 0.83);
      ctx.lineTo(w * 0.16, h * 0.78);
      ctx.lineTo(w * 0.24, h * 0.87);
      ctx.lineTo(w * 0.04, h * 0.94);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w * 0.24, h * 0.89);
      ctx.lineTo(w * 0.48, h * 0.87);
      ctx.lineTo(w * 0.46, h + 4);
      ctx.lineTo(w * 0.18, h + 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 3. Helper: 3D Whitewashed Cycladic House (Warm Cream Lit vs Cool Periwinkle Shadow!)
      const wallLit = isNight ? "#364258" : isDusk ? "#F2CBB0" : "#F3EFE7";
      const wallShade = isNight ? "#1E273A" : isDusk ? "#8C7894" : "#B8C5DA";
      const wallDeep = isNight ? "#151D2C" : isDusk ? "#685876" : "#96A8C4";
      const blueTrim = isNight ? "#1B3358" : isDusk ? "#3E5D8E" : "#3872B5";
      const glassDay = isNight ? "#121A2A" : "#3A5476";

      const drawCycladicCube = (x, y, bw, bh, sideW, winIdx, archedDoor = false, terrace = true) => {
        ctx.save();
        // Lit front facade
        ctx.fillStyle = wallLit;
        ctx.fillRect(x, y, bw, bh);
        // Cool shaded 3D return flank
        ctx.fillStyle = wallShade;
        ctx.fillRect(x + bw, y + 1.5, sideW, bh - 1.5);
        // Subtle terrace parapet top rim
        if (terrace) {
          ctx.fillStyle = isNight ? "#43516A" : isDusk ? "#FCE0C6" : "#FAF7F2";
          ctx.fillRect(x - 1, y - 1.5, bw + 2, 2.2);
          ctx.fillStyle = wallDeep;
          ctx.fillRect(x + bw, y - 0.5, sideW + 0.5, 2);
        }
        // Windows / Arched Loggia (extinguishing cleanly at 00:00!)
        const sc = SANTORINI_WINS[winIdx % SANTORINI_WINS.length];
        const glow = evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion);
        if (archedDoor) {
          drawGlowingPane(ctx, x + bw * 0.28, y + bh * 0.34, Math.max(4, bw * 0.42), Math.max(6, bh * 0.58), true, glow, sc, glassDay, weather, phase);
        } else {
          drawGlowingPane(ctx, x + bw * 0.16, y + bh * 0.28, Math.max(3, bw * 0.26), Math.max(3.5, bh * 0.36), false, glow, sc, glassDay, weather, phase);
          const sc2 = SANTORINI_WINS[(winIdx + 1) % SANTORINI_WINS.length];
          const glow2 = evalWindowGlow(sc2, phase, nightHr, t, dt, reducedMotion);
          drawGlowingPane(ctx, x + bw * 0.56, y + bh * 0.28, Math.max(3, bw * 0.26), Math.max(3.5, bh * 0.36), false, glow2, sc2, glassDay, weather, phase);
        }
        // Delicate Cycladic blue painted window shutter trim
        ctx.strokeStyle = blueTrim;
        ctx.lineWidth = 0.7;
        ctx.strokeRect(x + bw * 0.16, y + bh * 0.28, Math.max(3, bw * 0.26), Math.max(3.5, bh * 0.36));
        ctx.restore();
      };

      // Helper: Sculpted 3D Cobalt-Blue Dome with Specular Highlight Crescent & Drum Base
      const drawCobaltDome = (cx, cy, rx, ry, drumH) => {
        ctx.save();
        // White cylindrical drum beneath dome (lit left -> shaded right)
        const dg = ctx.createLinearGradient(cx - rx, cy, cx + rx, cy);
        dg.addColorStop(0, wallLit);
        dg.addColorStop(0.58, wallLit);
        dg.addColorStop(1, wallShade);
        ctx.fillStyle = dg;
        ctx.fillRect(cx - rx * 0.94, cy, rx * 1.88, drumH);

        // Tiny arched clerestory windows around drum
        ctx.fillStyle = wallDeep;
        for (const ox of [-0.52, 0, 0.52]) {
          ctx.beginPath();
          ctx.arc(cx + ox * rx, cy + drumH * 0.48, Math.max(1.3, rx * 0.12), Math.PI, 0);
          ctx.lineTo(cx + ox * rx + Math.max(1.3, rx * 0.12), cy + drumH * 0.85);
          ctx.lineTo(cx + ox * rx - Math.max(1.3, rx * 0.12), cy + drumH * 0.85);
          ctx.closePath();
          ctx.fill();
        }

        // 3D Spherical Cobalt Dome with directional radial lighting!
        const sg = ctx.createRadialGradient(cx - rx * 0.34, cy - ry * 0.54, rx * 0.08, cx, cy, rx * 1.15);
        if (isNight) {
          sg.addColorStop(0, "#3A649E");
          sg.addColorStop(0.55, "#1E3B6A");
          sg.addColorStop(1, "#112242");
        } else if (isDusk) {
          sg.addColorStop(0, "#6E90C8");
          sg.addColorStop(0.45, "#365B9A");
          sg.addColorStop(1, "#1D3464");
        } else {
          sg.addColorStop(0, "#5C98DC");
          sg.addColorStop(0.42, "#2A64B2");
          sg.addColorStop(0.82, "#1C498C");
          sg.addColorStop(1, "#14356B");
        }
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 1, rx, ry, 0, Math.PI, 0);
        ctx.closePath();
        ctx.fill();

        // Crisp white plaster cornice ring separating dome & drum
        ctx.fillStyle = wallLit;
        ctx.fillRect(cx - rx * 1.02, cy - 0.8, rx * 2.04, 2.0);

        // Subtle curved sky-specular crescent along upper-left dome curve
        ctx.strokeStyle = isNight ? "rgba(148, 192, 238, 0.35)" : "rgba(232, 246, 255, 0.56)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(cx - rx * 0.1, cy + 1, rx * 0.78, ry * 0.78, 0, Math.PI * 1.14, Math.PI * 1.48);
        ctx.stroke();

        // Delicate white pedestal & cross finial
        const topY = cy - ry;
        ctx.strokeStyle = wallLit;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(cx, topY);
        ctx.lineTo(cx, topY - 7);
        ctx.moveTo(cx - 2.6, topY - 4.8);
        ctx.lineTo(cx + 2.6, topY - 4.8);
        ctx.stroke();
        ctx.restore();
      };

      // 4. Iconic Oia Cylindrical Windmill on Upper-Left Cliff Spur (x: 0.14, y: 0.65)
      ctx.save();
      const wx = w * 0.14;
      const wy = h * 0.665;
      const wg = ctx.createLinearGradient(wx - 11, wy, wx + 11, wy);
      wg.addColorStop(0, wallLit);
      wg.addColorStop(0.56, wallLit);
      wg.addColorStop(1, wallShade);
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.moveTo(wx - 10, wy + 22);
      ctx.lineTo(wx - 8.5, wy - 4);
      ctx.lineTo(wx + 8.5, wy - 4);
      ctx.lineTo(wx + 10.5, wy + 22);
      ctx.closePath();
      ctx.fill();
      // Conical thatched timber cap
      ctx.fillStyle = isNight ? "#242228" : isDusk ? "#725244" : "#8B6C52";
      ctx.beginPath();
      ctx.moveTo(wx - 10.5, wy - 3.5);
      ctx.lineTo(wx, wy - 14.5);
      ctx.lineTo(wx + 10.5, wy - 3.5);
      ctx.closePath();
      ctx.fill();
      // Slowly turning 8-spoke Cycladic windmill sails
      const rot = reducedMotion ? 0.35 : t * 0.22;
      ctx.translate(wx - 2, wy - 5);
      ctx.rotate(rot);
      ctx.strokeStyle = isNight ? "#4E5668" : "#6E5846";
      ctx.lineWidth = 0.85;
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const ex = Math.cos(ang) * 16;
        const ey = Math.sin(ang) * 16;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        // Triangular white canvas jib sail
        ctx.fillStyle = isNight ? "rgba(140, 158, 184, 0.32)" : "rgba(248, 245, 236, 0.72)";
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 4, Math.sin(ang) * 4);
        ctx.lineTo(ex, ey);
        ctx.lineTo(Math.cos(ang + 0.22) * 14, Math.sin(ang + 0.22) * 14);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 5. Cascading Staggered 3D Whitewashed Village Tiers + Two Iconic Blue Domes + Bell Tower
      // Upper-right cliff tier
      drawCycladicCube(w * 0.72, h * 0.625, w * 0.14, h * 0.068, w * 0.04, 0, false);
      drawCycladicCube(w * 0.86, h * 0.605, w * 0.14, h * 0.074, w * 0.03, 2, true);
      // Mid-left Cycladic cluster + mid-left cobalt dome
      drawCycladicCube(w * 0.24, h * 0.688, w * 0.14, h * 0.065, w * 0.038, 4, true);
      drawCobaltDome(w * 0.43, h * 0.676, w * 0.072, h * 0.044, h * 0.026);
      drawCycladicCube(w * 0.36, h * 0.70, w * 0.15, h * 0.068, w * 0.042, 6, false);

      // Iconic White Triple-Arch Santorini Bell Tower (Belfry) right beside the hero dome!
      ctx.save();
      const btx = w * 0.565;
      const bty = h * 0.635;
      ctx.fillStyle = wallLit;
      ctx.fillRect(btx, bty, w * 0.135, h * 0.056);
      ctx.fillStyle = wallShade;
      ctx.fillRect(btx + w * 0.135, bty + 1.5, w * 0.022, h * 0.054);
      // Curved belfry gable pediment
      ctx.fillStyle = wallLit;
      ctx.beginPath();
      ctx.moveTo(btx - 1, bty + 1);
      ctx.quadraticCurveTo(btx + w * 0.0675, bty - h * 0.03, btx + w * 0.136, bty + 1);
      ctx.closePath();
      ctx.fill();
      // 3 arched openings revealing sky + tiny bronze bells inside!
      const archSky = isNight ? "#16243E" : isDusk ? "#BA7C74" : "#89B3D6";
      for (let i = 0; i < 3; i++) {
        const ax = btx + w * (0.022 + i * 0.044);
        const aw = w * 0.028;
        const ah = h * 0.028;
        ctx.fillStyle = archSky;
        ctx.beginPath();
        ctx.arc(ax + aw * 0.5, bty + h * 0.018, aw * 0.5, Math.PI, 0);
        ctx.lineTo(ax + aw, bty + h * 0.018 + ah);
        ctx.lineTo(ax, bty + h * 0.018 + ah);
        ctx.closePath();
        ctx.fill();
        // Tiny bronze bell silhouette
        ctx.fillStyle = isNight ? "#2B2D36" : "#5D4C3E";
        ctx.beginPath();
        ctx.arc(ax + aw * 0.5, bty + h * 0.026, aw * 0.24, Math.PI, 0);
        ctx.fill();
      }
      ctx.restore();

      // Hero Right-Center Large Cobalt Dome + Foreground Stepped Whitewashed Terraces
      drawCobaltDome(w * 0.74, h * 0.715, w * 0.115, h * 0.068, h * 0.034);
      drawCycladicCube(w * 0.62, h * 0.745, w * 0.23, h * 0.088, w * 0.052, 8, true);
      drawCycladicCube(w * 0.45, h * 0.768, w * 0.18, h * 0.084, w * 0.044, 10, false);
      drawCycladicCube(w * 0.26, h * 0.798, w * 0.19, h * 0.082, w * 0.046, 12, true);
      drawCycladicCube(w * 0.74, h * 0.822, w * 0.24, h * 0.095, w * 0.04, 14, false);
      drawCycladicCube(w * 0.50, h * 0.858, w * 0.22, h * 0.096, w * 0.045, 16, true);

      // Stepped whitewashed Cycladic cliff staircase & blue handrails
      ctx.save();
      ctx.fillStyle = wallLit;
      for (let s = 0; s < 6; s++) {
        ctx.fillRect(w * (0.42 + s * 0.032), h * (0.835 + s * 0.024), w * 0.08, 4.5);
      }
      ctx.restore();

      // 6. Delicate Miniature Cascading Bougainvillea Terrace Sprays + Slender Mediterranean Cypress!
      ctx.save();
      const leafCol = isNight ? "#16201C" : isDusk ? "#364434" : "#3E5B3A";
      const bloomMain = isNight ? "#4B2239" : isDusk ? "#A8446C" : season === "winter" ? "#7C5466" : "#BA3A6E";
      const bloomHi = isNight ? "#602B48" : isDusk ? "#C8628A" : season === "winter" ? "#94687B" : "#DA5C8F";
      // Three compact, realistic cascading bougainvillea vine corners (NEVER smothering white walls!)
      const bougSprays = [
        { x: 0.445, y: 0.774, dx: 0.045, dy: 0.022, n: 12 },
        { x: 0.855, y: 0.822, dx: -0.055, dy: 0.026, n: 14 },
        { x: 0.255, y: 0.802, dx: 0.036, dy: 0.024, n: 10 }
      ];
      for (let s = 0; s < bougSprays.length; s++) {
        const sp = bougSprays[s];
        for (let i = 0; i < sp.n; i++) {
          const u = i / sp.n;
          const jx = (seededRand(s * 37 + i * 11.3) - 0.5) * 6.5;
          const jy = (seededRand(s * 53 + i * 17.1) - 0.5) * 4.5;
          const bx = (sp.x + sp.dx * u) * w + jx;
          const by = (sp.y + sp.dy * u * u) * h + jy;
          // Tiny olive leaf tucked behind petal
          ctx.fillStyle = leafCol;
          ctx.beginPath();
          ctx.ellipse(bx - 1.2, by + 0.8, 2.2, 1.3, 0.4, 0, Math.PI * 2);
          ctx.fill();
          // Tiny delicate magenta blossom cluster (1.4-2.6px radius)
          ctx.fillStyle = i % 3 === 0 ? bloomHi : bloomMain;
          ctx.beginPath();
          ctx.arc(bx, by, 1.4 + seededRand(s * 19 + i * 7.3) * 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Two slender Mediterranean dark-olive cypress silhouettes framing the far-right & mid-left terraces
      for (const [cx, cy, ch] of [[0.955, 0.815, 0.075], [0.225, 0.775, 0.052]]) {
        ctx.fillStyle = isNight ? "#101818" : isDusk ? "#2D3830" : "#2D4735";
        ctx.beginPath();
        ctx.moveTo(w * cx, h * (cy - ch));
        ctx.quadraticCurveTo(w * cx - 4.2, h * (cy - ch * 0.35), w * cx - 2.6, h * cy);
        ctx.lineTo(w * cx + 2.6, h * cy);
        ctx.quadraticCurveTo(w * cx + 4.2, h * (cy - ch * 0.35), w * cx, h * (cy - ch));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Cozy Oia footpath & dome-terrace lanterns (OFF cleanly at 00:00!)
      if (lightsOn > 0.02) {
        const lanPts = [[0.34, 0.785], [0.53, 0.76], [0.68, 0.818], [0.85, 0.81], [0.58, 0.85]];
        for (const [lx, ly] of lanPts) {
          drawWarmLantern(ctx, w * lx, h * ly, 1.7, lightsOn * 0.88, "255, 188, 104", "255, 242, 212", weather);
        }
      }
    }
  });

  /* ============================================================================
     SCENE 10: NORTH SEA HEADLAND LIGHTHOUSE (北海孤屿 · 守望灯塔)
     Rolling layered North Sea ocean swells, breaking white surf spray on faceted
     basalt crags, weathered cylindrical stone lighthouse with curved red-oxide
     bands, stone keeper's cottage, and rotating volumetric beam (OFF at 00:00!).
     ============================================================================ */
  const LIGHTHOUSE_WINS = createCozyWindowSchedule(1001, 10, 0.88);

  api.register({
    id: "ocean_lighthouse",
    name: "北海孤屿 · 守望灯塔（朝东南 · 涌浪孤塔）",
    shortName: "孤屿灯塔",
    cardTitle: "北海 · 守望灯塔",
    cardSub: "朝东南 · 涌浪孤塔",
    category: "nature",
    geo: { lat: 30.8617, lon: 122.6714, city: "舟山" },
    swatchColors: ["#5D7FA0", "#ECE5D9", "#9A3E36"],
    facingAzDeg: 150,
    facingLabel: "朝东南",
    subtitle: "朝东南窗 · 涌浪拍岸、玄武岩礁与圆柱石砌海角灯塔",
    showFramingBranches: "none",
    windowOptics: {
      facingAzDeg: 150,
      halfFovXDeg: 70,
      minAltDeg: 3,
      moonMinAltDeg: 4,
      maxAltDeg: 82,
      skyBottomY: 0.64,
      skyTopY: 0.1,
      allowDirectSun: true
    },
    getSkyPalette(phase, weather) {
      return makeRealisticSky(
        phase,
        weather,
        "#5D7FA0",
        "#86A3BB",
        "#B7CBD7",
        "#DCE6EA",
        ["#253149", "#584C60", "#A86E66", "#DA9E7E"],
        ["#070D19", "#0E192B", "#17273E", "#223650"]
      );
    },
    drawLandscape(ctx, state) {
      const { w, h, phase, weather, season, t, dt, nightHr, reducedMotion } = state;
      const isNight = phase === "night";
      const isDusk = phase === "dusk";
      const snowy = weather === "snow" || season === "winter";
      const lightsOn = smoothNightLights("ocean_lighthouse", phase, nightHr, dt, reducedMotion);

      const lx = w * 0.725;
      const baseY = h * 0.705;
      const deckY = h * 0.39;
      const lanternY = h * 0.352;

      // 1. Volumetric Rotating Lighthouse Fresnel Beam (Drawn behind rain/foreground; turns 100% OFF at 00:00!)
      if (lightsOn > 0.02) {
        ctx.save();
        const yaw = reducedMotion ? -0.78 : Math.sin(t * 0.48); // Sweeps smoothly left-to-right across sea sky
        const beamLen = w * (0.95 - Math.abs(yaw) * 0.12);
        const dir = yaw <= 0 ? -1 : 1;
        const spread = h * (0.075 + (1 - Math.abs(yaw)) * 0.035);
        const beamAlpha = lightsOn * (0.28 + 0.16 * (1 - Math.abs(yaw) * 0.5));

        ctx.globalCompositeOperation = "screen";
        const bg = ctx.createLinearGradient(lx, lanternY, lx + dir * beamLen, lanternY - h * 0.05);
        bg.addColorStop(0, `rgba(255, 244, 198, ${(beamAlpha * 1.15).toFixed(3)})`);
        bg.addColorStop(0.28, `rgba(255, 224, 146, ${(beamAlpha * 0.56).toFixed(3)})`);
        bg.addColorStop(0.7, `rgba(255, 206, 124, ${(beamAlpha * 0.18).toFixed(3)})`);
        bg.addColorStop(1, "rgba(255, 206, 124, 0)");

        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(lx, lanternY - 3);
        ctx.lineTo(lx + dir * beamLen, lanternY - spread * 1.25 - h * 0.04);
        ctx.lineTo(lx + dir * beamLen, lanternY + spread * 0.95 - h * 0.04);
        ctx.lineTo(lx, lanternY + 3);
        ctx.closePath();
        ctx.fill();

        // Faint opposite back-lens secondary shaft
        const bg2 = ctx.createLinearGradient(lx, lanternY, lx - dir * w * 0.45, lanternY + h * 0.02);
        bg2.addColorStop(0, `rgba(255, 232, 168, ${(beamAlpha * 0.52).toFixed(3)})`);
        bg2.addColorStop(1, "rgba(255, 220, 148, 0)");
        ctx.fillStyle = bg2;
        ctx.beginPath();
        ctx.moveTo(lx, lanternY - 2);
        ctx.lineTo(lx - dir * w * 0.45, lanternY - spread * 0.55);
        ctx.lineTo(lx - dir * w * 0.45, lanternY + spread * 0.45);
        ctx.lineTo(lx, lanternY + 2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 2. Vast Open North Sea with Distant Horizon Ship & 5 Rolling Ocean Swell Ridges
      drawRealisticWater(
        ctx,
        w,
        h,
        0.635,
        1.02,
        isNight
          ? { horizon: "#17273C", mid: "#101E30", deep: "#0A1524", near: "#060E1A", glintRgb: "162, 198, 228" }
          : isDusk
            ? { horizon: "#9E7878", mid: "#56556B", deep: "#343B50", near: "#222A3C", glintRgb: "242, 186, 148" }
            : { horizon: "#7D9AB0", mid: "#4D708A", deep: "#32536C", near: "#233E54", glintRgb: "238, 248, 252" },
        t,
        phase,
        weather,
        reducedMotion
      );

      // Distant misty coastal freighter / schooner silhouette on far left horizon
      ctx.save();
      const shipX = w * 0.16;
      const shipY = h * 0.635;
      ctx.fillStyle = isNight ? "rgba(28, 42, 62, 0.72)" : isDusk ? "rgba(74, 58, 68, 0.58)" : "rgba(74, 94, 112, 0.48)";
      ctx.fillRect(shipX - 10, shipY - 2.4, 20, 2.4);
      ctx.fillRect(shipX - 3, shipY - 5.2, 6, 3);
      ctx.restore();

      // 5 Perspective-Scaled Rolling North Sea Swell Waves with Sunlit/Moonlit Crests & Whitecaps
      ctx.save();
      const waveYFracs = [0.68, 0.735, 0.798, 0.87, 0.945];
      for (let i = 0; i < waveYFracs.length; i++) {
        const f = i / (waveYFracs.length - 1);
        const wy = h * waveYFracs[i];
        const amp = 2.2 + f * 4.8;
        const speed = (0.75 + f * 0.65) * (reducedMotion ? 0 : 1);

        // Dark wave trough gradient body
        const wg = ctx.createLinearGradient(0, wy - amp, 0, wy + 18 + f * 14);
        wg.addColorStop(
          0,
          isNight
            ? "rgba(24, 42, 64, 0.75)"
            : isDusk
              ? "rgba(74, 62, 78, 0.55)"
              : "rgba(44, 76, 98, 0.54)"
        );
        wg.addColorStop(1, "rgba(10, 20, 32, 0)");
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(-6, wy + 22 + f * 14);
        for (let sx = -6; sx <= w + 6; sx += 12) {
          const sy = wy + Math.sin(sx * (0.024 - f * 0.008) + t * speed + i * 1.9) * amp;
          ctx.lineTo(sx, sy);
        }
        ctx.lineTo(w + 6, wy + 22 + f * 14);
        ctx.closePath();
        ctx.fill();

        // Crisp seafoam highlight glint along crest
        ctx.strokeStyle = isNight
          ? `rgba(170, 206, 236, ${(0.18 + f * 0.14).toFixed(3)})`
          : isDusk
            ? `rgba(246, 198, 168, ${(0.28 + f * 0.16).toFixed(3)})`
            : `rgba(244, 250, 255, ${(0.34 + f * 0.22).toFixed(3)})`;
        ctx.lineWidth = 0.8 + f * 0.8;
        ctx.beginPath();
        for (let sx = 0; sx <= w; sx += 12) {
          const sy = wy + Math.sin(sx * (0.024 - f * 0.008) + t * speed + i * 1.9) * amp;
          if (sx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
      ctx.restore();

      // 3. Sculpted Faceted Basalt Headland Rock Promontory + Breaking Surf Spray
      ctx.save();
      const basaltLit = isNight ? "#1E2634" : isDusk ? "#5C4E54" : "#64696E";
      const basaltMid = isNight ? "#151C28" : isDusk ? "#3E3740" : "#4A4F56";
      const basaltDeep = isNight ? "#0B1018" : isDusk ? "#24212B" : "#2E333B";
      const lichenCol = isNight ? "#172226" : isDusk ? "#4A4C44" : snowy ? "#CFDCE8" : "#5D6E52";

      // Main dark headland mass
      ctx.fillStyle = basaltMid;
      ctx.beginPath();
      ctx.moveTo(w * 0.36, h * 0.845);
      ctx.lineTo(w * 0.45, h * 0.745);
      ctx.lineTo(w * 0.56, h * 0.705);
      ctx.lineTo(w * 0.74, h * 0.69);
      ctx.lineTo(w * 0.90, h * 0.705);
      ctx.lineTo(w + 4, h * 0.73);
      ctx.lineTo(w + 4, h + 4);
      ctx.lineTo(w * 0.26, h + 4);
      ctx.lineTo(w * 0.30, h * 0.91);
      ctx.closePath();
      ctx.fill();

      // Sunlit upper basalt facets & sea-grass/snow cap
      ctx.fillStyle = basaltLit;
      ctx.beginPath();
      ctx.moveTo(w * 0.45, h * 0.745);
      ctx.lineTo(w * 0.56, h * 0.705);
      ctx.lineTo(w * 0.74, h * 0.69);
      ctx.lineTo(w * 0.68, h * 0.78);
      ctx.lineTo(w * 0.48, h * 0.82);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = lichenCol;
      ctx.beginPath();
      ctx.moveTo(w * 0.47, h * 0.735);
      ctx.quadraticCurveTo(w * 0.64, h * 0.682, w * 0.94, h * 0.71);
      ctx.lineTo(w * 0.88, h * 0.738);
      ctx.quadraticCurveTo(w * 0.65, h * 0.718, w * 0.50, h * 0.752);
      ctx.closePath();
      ctx.fill();

      // Deep shadowed angular rock clefts facing lower-right
      ctx.fillStyle = basaltDeep;
      ctx.beginPath();
      ctx.moveTo(w * 0.52, h * 0.79);
      ctx.lineTo(w * 0.68, h * 0.76);
      ctx.lineTo(w * 0.78, h * 0.92);
      ctx.lineTo(w * 0.44, h * 0.96);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w * 0.78, h * 0.74);
      ctx.lineTo(w + 4, h * 0.76);
      ctx.lineTo(w + 4, h * 0.95);
      ctx.lineTo(w * 0.72, h * 0.90);
      ctx.closePath();
      ctx.fill();

      // Animated Lacy Breaking Surf Foam & Translucent Sea Spray Hugging Basalt Waterline
      const surge = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.45);
      const foamCol = isNight ? "184, 212, 236" : isDusk ? "244, 212, 196" : "246, 250, 254";
      // Soft underwater surf froth halo along jagged waterline
      const frothG = ctx.createRadialGradient(w * 0.34, h * 0.875, 2, w * 0.34, h * 0.875, 26 + surge * 8);
      frothG.addColorStop(0, `rgba(${foamCol}, ${(0.34 + surge * 0.16).toFixed(3)})`);
      frothG.addColorStop(0.55, `rgba(${foamCol}, ${(0.12 + surge * 0.08).toFixed(3)})`);
      frothG.addColorStop(1, `rgba(${foamCol}, 0)`);
      ctx.fillStyle = frothG;
      ctx.beginPath();
      ctx.ellipse(w * 0.34, h * 0.875, 26 + surge * 8, 12, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Organic jagged lacy surf edge & scattered splash mist puffs
      ctx.strokeStyle = `rgba(${foamCol}, ${(0.45 + surge * 0.25).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(w * 0.26, h * 0.935);
      ctx.quadraticCurveTo(w * 0.31, h * (0.91 - surge * 0.012), w * 0.35, h * 0.875);
      ctx.quadraticCurveTo(w * 0.38, h * (0.848 - surge * 0.014), w * 0.43, h * 0.835);
      ctx.stroke();

      for (let i = 0; i < 11; i++) {
        const u = i / 10;
        const jx = (seededRand(i * 19.3 + 4.1) - 0.5) * 9;
        const jy = (seededRand(i * 31.7 + 2.2) - 0.5) * 7;
        const sx = w * (0.27 + u * 0.16) + jx + (reducedMotion ? 0 : Math.sin(t * 1.9 + i) * 1.6);
        const sy = h * (0.92 - u * 0.095 - surge * 0.018) + jy;
        const r = 1.4 + seededRand(i * 11.1) * 2.4;
        ctx.fillStyle = `rgba(${foamCol}, ${(0.22 + surge * 0.24 * (1 - u * 0.3)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 4. Attached Stone Lighthouse Keeper's Cottage (Left of Tower; Windows OFF at 00:00!)
      ctx.save();
      const kx = w * 0.51;
      const ky = h * 0.652;
      const kw = w * 0.165;
      const kh = h * 0.056;
      const cotLit = isNight ? "#28303E" : isDusk ? "#B89A8A" : "#DCD5C8";
      const cotShade = isNight ? "#171E2A" : isDusk ? "#766262" : "#9E978C";
      const slateCol = isNight ? "#151C28" : isDusk ? "#3E3B4A" : "#4A5460";
      const glassDay = isNight ? "#101722" : "#303D4A";

      // Stone walls + gable
      ctx.fillStyle = cotLit;
      ctx.fillRect(kx, ky, kw, kh);
      ctx.fillStyle = cotShade;
      ctx.fillRect(kx + kw * 0.72, ky, kw * 0.28, kh);
      // Slate pitched roof
      ctx.fillStyle = slateCol;
      ctx.beginPath();
      ctx.moveTo(kx - 3, ky + 1.5);
      ctx.lineTo(kx + kw * 0.14, ky - kh * 0.42);
      ctx.lineTo(kx + kw + 2, ky - kh * 0.42);
      ctx.lineTo(kx + kw + 3, ky + 1.5);
      ctx.closePath();
      ctx.fill();
      if (snowy) {
        ctx.fillStyle = "rgba(244, 249, 255, 0.85)";
        ctx.fillRect(kx + kw * 0.12, ky - kh * 0.43, kw * 0.88, 2.4);
      }
      // Stone chimney + gentle wind-tilted sea breeze smoke
      ctx.fillStyle = cotShade;
      ctx.fillRect(kx + kw * 0.22, ky - kh * 0.72, 3.6, kh * 0.36);
      if (lightsOn > 0.05 || snowy || isDusk) {
        for (let s = 0; s < 4; s++) {
          const p = reducedMotion ? s / 4 : ((t * 0.28 + s * 0.25) % 1);
          ctx.fillStyle = isNight
            ? `rgba(172, 196, 224, ${((1 - p) * 0.14).toFixed(3)})`
            : `rgba(242, 244, 248, ${((1 - p) * 0.28).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(kx + kw * 0.22 - p * 12, ky - kh * 0.76 - p * 11, 1.6 + p * 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Two cozy keeper's cottage windows (100% OFF at 00:00!)
      for (let i = 0; i < 2; i++) {
        const sc = LIGHTHOUSE_WINS[i];
        const glow = evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion);
        drawGlowingPane(ctx, kx + kw * (0.14 + i * 0.30), ky + kh * 0.30, kw * 0.18, kh * 0.38, false, glow, sc, glassDay, weather, phase);
      }
      ctx.restore();

      // 5. Weathered Tapered Cylindrical Stone Lighthouse (True 3D Cylinder Shading + Curved Red Bands)
      ctx.save();
      const botR = w * 0.072;
      const topR = w * 0.044;
      const towerH = baseY - deckY;

      // Cylindrical masonry gradient (left sunlit salt-washed limestone -> cool right shadow)
      const cylG = ctx.createLinearGradient(lx - botR, baseY, lx + botR, baseY);
      if (isNight) {
        cylG.addColorStop(0, "#333E52");
        cylG.addColorStop(0.45, "#242E40");
        cylG.addColorStop(1, "#121926");
      } else if (isDusk) {
        cylG.addColorStop(0, "#E6BE9E");
        cylG.addColorStop(0.48, "#B49288");
        cylG.addColorStop(1, "#62535E");
      } else {
        cylG.addColorStop(0, "#ECE6DA");
        cylG.addColorStop(0.46, "#D3CCB8");
        cylG.addColorStop(0.80, "#9CA2A8");
        cylG.addColorStop(1, "#727A84");
      }

      // Clip interior of tapered tower cylinder so red maritime bands & stone courses curve seamlessly!
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(lx - botR, baseY);
      ctx.lineTo(lx - topR, deckY);
      ctx.lineTo(lx + topR, deckY);
      ctx.lineTo(lx + botR, baseY);
      ctx.closePath();
      ctx.fillStyle = cylG;
      ctx.fill();
      ctx.clip();

      // Two perspective-curved coastal red-oxide warning bands with cylindrical 3D shading!
      const redG = ctx.createLinearGradient(lx - botR, baseY, lx + botR, baseY);
      if (isNight) {
        redG.addColorStop(0, "#4B2226");
        redG.addColorStop(0.55, "#32181E");
        redG.addColorStop(1, "#1A0E14");
      } else if (isDusk) {
        redG.addColorStop(0, "#A8493C");
        redG.addColorStop(0.55, "#783534");
        redG.addColorStop(1, "#44222A");
      } else {
        redG.addColorStop(0, "#A6443A");
        redG.addColorStop(0.48, "#8A3630");
        redG.addColorStop(1, "#552324");
      }
      ctx.fillStyle = redG;
      for (const [f0, f1] of [[0.18, 0.36], [0.58, 0.74]]) {
        const yA = deckY + towerH * f0;
        const yB = deckY + towerH * f1;
        ctx.beginPath();
        ctx.moveTo(lx - botR * 1.1, yA);
        ctx.quadraticCurveTo(lx, yA + 3.6, lx + botR * 1.1, yA);
        ctx.lineTo(lx + botR * 1.1, yB);
        ctx.quadraticCurveTo(lx, yB + 4.2, lx - botR * 1.1, yB);
        ctx.closePath();
        ctx.fill();
      }

      // Subtle weathered masonry mortar rings
      ctx.strokeStyle = isNight ? "rgba(10, 14, 22, 0.24)" : "rgba(74, 70, 66, 0.14)";
      ctx.lineWidth = 0.6;
      for (let i = 1; i < 8; i++) {
        const my = deckY + (towerH * i) / 8;
        ctx.beginPath();
        ctx.moveTo(lx - botR, my);
        ctx.quadraticCurveTo(lx, my + 2.4, lx + botR, my);
        ctx.stroke();
      }
      ctx.restore();

      // Tiny recessed spiral-staircase slit windows along shaft (OFF at 00:00!)
      for (let i = 0; i < 3; i++) {
        const sy = deckY + towerH * (0.27 + i * 0.24);
        const sc = LIGHTHOUSE_WINS[2 + i];
        const glow = evalWindowGlow(sc, phase, nightHr, t, dt, reducedMotion);
        drawGlowingPane(ctx, lx - 1.8, sy, 3.6, 5.2, true, glow, sc, glassDay, weather, phase);
      }

      // Corbeled Stone Gallery Deck + Iron Handrail Balusters
      const galW = topR * 2.55;
      ctx.fillStyle = isNight ? "#1E2634" : isDusk ? "#5A4D56" : "#6A7078";
      ctx.fillRect(lx - galW * 0.5, deckY - 3, galW, 5);
      ctx.strokeStyle = isNight ? "#121822" : "#2D343E";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(lx - galW * 0.52, deckY - 9.5);
      ctx.lineTo(lx + galW * 0.52, deckY - 9.5);
      for (let b = -3; b <= 3; b++) {
        const bx = lx + (b / 3) * galW * 0.48;
        ctx.moveTo(bx, deckY - 3);
        ctx.lineTo(bx, deckY - 9.5);
      }
      ctx.stroke();

      // Multi-Pane Glass Lantern Room
      const lanR = topR * 0.78;
      const lanH = h * 0.044;
      ctx.fillStyle =
        lightsOn > 0.02
          ? `rgba(255, 232, 166, ${(0.35 + lightsOn * 0.58).toFixed(3)})`
          : isNight
            ? "#1B293C"
            : "#8BA6BC";
      ctx.fillRect(lx - lanR, deckY - 3 - lanH, lanR * 2, lanH);

      // Lantern glazing frame bars
      ctx.strokeStyle = isNight ? "#141B26" : "#343B44";
      ctx.lineWidth = 0.85;
      ctx.strokeRect(lx - lanR, deckY - 3 - lanH, lanR * 2, lanH);
      ctx.beginPath();
      ctx.moveTo(lx - lanR * 0.35, deckY - 3 - lanH);
      ctx.lineTo(lx - lanR * 0.35, deckY - 3);
      ctx.moveTo(lx + lanR * 0.35, deckY - 3 - lanH);
      ctx.lineTo(lx + lanR * 0.35, deckY - 3);
      ctx.stroke();

      // Glowing Fresnel lens core inside lantern room (OFF cleanly at 00:00!)
      if (lightsOn > 0.02) {
        drawWarmLantern(ctx, lx, lanternY, 3.2, lightsOn * 0.98, "255, 212, 120", "255, 250, 230", weather);
      }

      // Weathered Copper-Patina Domed Cupola & Lightning Rod Finial
      const cupY = deckY - 3 - lanH;
      const cupG = ctx.createLinearGradient(lx - lanR, cupY, lx + lanR, cupY);
      cupG.addColorStop(0, isNight ? "#263840" : isDusk ? "#6B5A58" : "#587670");
      cupG.addColorStop(1, isNight ? "#121C24" : isDusk ? "#363038" : "#364A48");
      ctx.fillStyle = cupG;
      ctx.beginPath();
      ctx.ellipse(lx, cupY, lanR * 1.15, lanR * 0.85, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = isNight ? "#2C3848" : "#3E464E";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(lx, cupY - lanR * 0.85);
      ctx.lineTo(lx, cupY - lanR * 0.85 - 8);
      ctx.stroke();
      ctx.restore();

      // 6. Wheeling Coastal Seagulls Soaring Over the North Sea
      if (!isNight && weather !== "rain") {
        drawGlidingBirds(ctx, w, h, t, 4, 0.25, 0.032, isDusk ? "rgba(232, 206, 192, 0.62)" : "rgba(246, 250, 254, 0.82)", 0.032, 10.3, reducedMotion);
      }
    }
  });
})();
