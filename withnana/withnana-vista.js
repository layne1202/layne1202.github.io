/* ==========================================================================
   With Nana (/withnana/) — Painterly Studio-Ghibli × Makoto Shinkai
   2x HiDPI Real-Time Twin-City Window Vista & Atmospheric Optics Engine
   - Left Pane: Atmospheric Shanghai Bund, Oriental Pearl & Wutong Canopies
   - Right Pane: Layered Taiyuan Fen River Hills & Yongzuo Twin Pagodas
   - True Astronomical Sky Gradients (Dawn / Day / Dusk / Night per city)
   - Volumetric Drifting Clouds, Tyndall Sunbeams, Glass Raindrops & 3-Depth Snow
   - Zero-Allocation Render Loop · Automatic Visibility Pause · 4K Wedding Sharp
   ========================================================================== */

(function () {
  "use strict";

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function classifyWeather(w) {
    const fx = String(w?.fx || w?.icon || "").toLowerCase();
    const lbl = String(w?.label || "");
    const code = Number(w?.weatherCode);
    const isRain =
      fx.includes("rain") ||
      fx.includes("storm") ||
      fx.includes("drizzle") ||
      lbl.includes("雨") ||
      (Number.isFinite(code) && ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95));
    const isSnow =
      fx.includes("snow") ||
      lbl.includes("雪") ||
      (Number.isFinite(code) && ((code >= 71 && code <= 77) || code === 85 || code === 86));
    const isFog = fx.includes("fog") || /[雾霾]/u.test(lbl) || code === 45 || code === 48;
    const isCloudy =
      isRain ||
      isSnow ||
      isFog ||
      fx.includes("cloud") ||
      fx.includes("overcast") ||
      /[云阴]/u.test(lbl) ||
      (Number.isFinite(Number(w?.cloudCover)) && Number(w.cloudCover) >= 55);
    return { isRain, isSnow, isFog, isCloudy };
  }

  function resolveSolarContext(weatherObj = null) {
    const nowMs = Date.now();
    const offsetSec = Number.isFinite(Number(weatherObj?.utcOffsetSeconds))
      ? Number(weatherObj.utcOffsetSeconds)
      : 28800;
    const localDate = new Date(nowMs + offsetSec * 1000);
    const localMinutes = localDate.getUTCHours() * 60 + localDate.getUTCMinutes();

    const parseMin = (iso) => {
      if (!iso || typeof iso !== "string") return null;
      const m = iso.match(/T(\d{2}):(\d{2})/);
      return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    };
    const sr = parseMin(weatherObj?.sunriseIso) ?? 390; // ~06:30 fallback
    const ss = parseMin(weatherObj?.sunsetIso) ?? 1070; // ~17:50 fallback

    let phase = "night";
    let sunProgress = 0.5; // 0 = sunrise, 0.5 = solar noon, 1 = sunset
    if (ss > sr) {
      if (localMinutes >= sr - 35 && localMinutes < sr + 55) phase = "dawn";
      else if (localMinutes >= sr + 55 && localMinutes < ss - 65) phase = "day";
      else if (localMinutes >= ss - 65 && localMinutes < ss + 35) phase = "dusk";
      else phase = "night";
      sunProgress = clamp((localMinutes - sr) / Math.max(60, ss - sr), 0, 1);
    } else if (weatherObj && (weatherObj.isDay === 0 || weatherObj.isDay === 1)) {
      phase = weatherObj.isDay === 1 ? "day" : "night";
    }

    return { phase, localMinutes, sunProgress, isNight: phase === "night" };
  }

  function getSkyStops(phase, wc) {
    if (phase === "night") {
      if (wc.isSnow) return ["#111C30", "#1E304E", "#374E70", "#556E8F"];
      if (wc.isRain) return ["#0C1320", "#172336", "#273850", "#3D4E66"];
      return ["#081020", "#12213F", "#1F365E", "#364F77"];
    }
    if (phase === "dawn") {
      if (wc.isRain) return ["#536781", "#858F9E", "#C6B6B0", "#DFCFC6"];
      return ["#3F699D", "#7C97BC", "#DFA092", "#FCE2BC"];
    }
    if (phase === "dusk") {
      if (wc.isRain) return ["#384664", "#6B6878", "#A5837A", "#CCAE9B"];
      return ["#27386B", "#6D547C", "#CE7A6B", "#F9C589"];
    }
    // Daytime
    if (wc.isSnow) return ["#7F99B3", "#A7BDCE", "#CFDBE5", "#ECF2F7"];
    if (wc.isRain) return ["#536A82", "#7C91A6", "#A9B9C8", "#D0DAE2"];
    if (wc.isFog) return ["#8FA4B8", "#B7C6D4", "#D8E1E9", "#EEF3F7"];
    if (wc.isCloudy) return ["#5D8EC0", "#8BB4DA", "#BCD5EB", "#E8F1F8"];
    // Clear radiant Ghibli midday
    return ["#2F77C4", "#5EA3DF", "#9CCBF1", "#E6F4FE"];
  }

  // Deterministic pseudo-random for crisp stars & city windows (no flickering!)
  function seeded(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  /* Explicit Performance & VRAM Boundaries */
  const VISTA_BOUNDS = Object.freeze({
    MAX_CACHED_ART_SLOTS: 2, // Up to 2 active phases (supports cross-timezone couples: e.g. US night + China day!)
    ART_VERSION: "20261207s",
    NIGHT_STAR_COUNT: 20
  });

  class TwinCityVistaPainter {
    constructor(onArtReady = null) {
      this.onArtReady = typeof onArtReady === "function" ? onArtReady : null;
      const rand = seeded(20261207);
      this.stars = Array.from({ length: 32 }, () => ({
        x: rand(),
        y: 0.04 + rand() * 0.52,
        r: 0.55 + rand() * 1.15,
        phase: rand() * Math.PI * 2,
        speed: 0.0012 + rand() * 0.0022
      }));
      this.clouds = Array.from({ length: 6 }, (_, i) => ({
        x: (i / 6) * 1.3 - 0.15,
        y: 0.16 + (i % 3) * 0.11 + rand() * 0.05,
        w: 0.24 + rand() * 0.22,
        h: 0.07 + rand() * 0.045,
        speed: 0.000008 + rand() * 0.000012,
        seed: i * 13 + 5
      }));
      this.cityLights = Array.from({ length: 42 }, () => ({
        x: rand(),
        y: 0.72 + rand() * 0.18,
        w: 1.2 + rand() * 1.8,
        h: 1.2 + rand() * 2.0,
        warm: rand() > 0.25,
        phase: rand() * Math.PI * 2
      }));
      this.precipSeeds = Array.from({ length: 40 }, (_, i) => ({
        x: rand(),
        y: rand(),
        speed: 0.55 + rand() * 0.9,
        depth: i % 3,
        r: 1.0 + rand() * 1.8,
        phase: rand() * Math.PI * 2
      }));
      // Strict single-slot demand cache (evicts stale phase bitmap immediately when phase transitions!)
      this.art = { day: null, night: null, dusk: null };
      this.artLoading = { day: false, night: false, dusk: false };
      this.artFailed = { day: false, night: false, dusk: false };
      this.lastDrawSig = "";
    }

    _ensurePhaseArt(phase) {
      const targetKey = phase === "night" ? "night" : phase === "dusk" ? "dusk" : "day";
      if (this.art[targetKey] || this.artLoading[targetKey] || this.artFailed[targetKey]) return targetKey;
      this.artLoading[targetKey] = true;
      try {
        const img = new Image();
        img.decoding = "async";
        img.fetchPriority = "low";
        const src = `art/vista-${targetKey}.webp?v=${VISTA_BOUNDS.ART_VERSION}`;
        const commit = () => {
          this.artLoading[targetKey] = false;
          this.art[targetKey] = img;
          // Evict only if >2 phases are cached simultaneously (protects cross-timezone left+right panes)
          const loadedKeys = Object.keys(this.art).filter((k) => Boolean(this.art[k]));
          if (loadedKeys.length > VISTA_BOUNDS.MAX_CACHED_ART_SLOTS) {
            const evictKey = loadedKeys.find((k) => k !== targetKey && k !== this.prevActiveKey);
            if (evictKey && this.art[evictKey]) {
              this.art[evictKey].src = "";
              this.art[evictKey] = null;
            }
          }
          this.prevActiveKey = targetKey;
          this.lastDrawSig = "";
          this.onArtReady?.();
        };
        img.onload = () => {
          if (typeof img.decode === "function") img.decode().then(commit, commit);
          else commit();
        };
        img.onerror = () => {
          this.artLoading[targetKey] = false;
          this.artFailed[targetKey] = true;
        };
        img.src = src;
      } catch {
        this.artLoading[targetKey] = false;
      }
      return targetKey;
    }

    _drawPaintedCrop(ctx, img, { x, y, w, h, cityKind, alpha = 1, panX = 0 }) {
      if (!img || !img.naturalWidth) return false;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const srcW = iw * 0.5;
      const maxPan = iw * 0.018;
      const baseSx = cityKind === "shanghai" ? 0 : iw * 0.5;
      const sx = clamp(baseSx + panX * maxPan, 0, iw - srcW);
      const dstAspect = w / Math.max(1, h);
      const srcAspect = srcW / Math.max(1, ih);
      let cw = srcW, ch = ih, cx = sx, cy = 0;
      if (srcAspect > dstAspect) {
        cw = ih * dstAspect;
        cx = sx + (srcW - cw) * (cityKind === "shanghai" ? 0.52 : 0.48);
      } else {
        ch = srcW / dstAspect;
        cy = (ih - ch) * 0.46;
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, cx, cy, cw, ch, x, y, w, h);
      ctx.restore();
      return true;
    }

    _drawPanePrecipitation(ctx, { x, y, w, h, wc, ts, isNight }) {
      if (!wc || (!wc.isRain && !wc.isSnow)) return;
      const t = ts * 0.001;
      ctx.save();
      if (wc.isRain) {
        const count = Math.min(34, this.precipSeeds.length);
        for (let i = 0; i < count; i++) {
          const p = this.precipSeeds[i];
          const fall = (p.y + t * (0.95 + p.speed * 0.65)) % 1.16 - 0.08;
          const drift = ((p.x - t * 0.16 * p.speed + 10) % 1);
          const px = x + drift * w;
          const py = y + fall * h;
          const len = (0.045 + p.depth * 0.018) * h;
          const dx = -len * 0.22;
          const alpha = (isNight ? 0.42 : 0.52) * (0.55 + p.depth * 0.22);
          const grad = ctx.createLinearGradient(px, py, px + dx, py + len);
          grad.addColorStop(0, "rgba(218, 236, 252, 0)");
          grad.addColorStop(1, `rgba(226, 242, 255, ${alpha.toFixed(2)})`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = p.depth === 2 ? 1.35 : 0.95;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + dx, py + len);
          ctx.stroke();
        }
      } else if (wc.isSnow) {
        const count = Math.min(36, this.precipSeeds.length);
        for (let i = 0; i < count; i++) {
          const p = this.precipSeeds[i];
          const speedMul = p.depth === 0 ? 0.14 : p.depth === 1 ? 0.22 : 0.30;
          const fall = (p.y + t * speedMul * p.speed) % 1.12 - 0.06;
          const sway = Math.sin(t * (0.85 + p.depth * 0.25) + p.phase) * (0.032 + p.depth * 0.015);
          const px = x + ((p.x + sway + 1) % 1) * w;
          const py = y + fall * h;
          const radius = (p.depth === 0 ? 1.1 : p.depth === 1 ? 1.85 : 2.75) * (w / 240);
          const alpha = (isNight ? 0.72 : 0.85) * (0.55 + p.depth * 0.18);
          if (p.depth === 2) {
            const rg = ctx.createRadialGradient(px, py, 0, px, py, radius * 1.45);
            rg.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(2)})`);
            rg.addColorStop(0.6, `rgba(235, 245, 255, ${(alpha * 0.42).toFixed(2)})`);
            rg.addColorStop(1, "rgba(235, 245, 255, 0)");
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.arc(px, py, radius * 1.45, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(246, 251, 255, ${alpha.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(px, py, Math.max(0.85, radius), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    drawPane(ctx, { x, y, w, h, cityKind, weather, ts, curtainsOpen }) {
      const wc = classifyWeather(weather);
      const solar = resolveSolarContext(weather);
      const stops = getSkyStops(solar.phase, wc);

      // Demand-load ONLY the needed solar phase painting (zero unused downloads!)
      const activeKey = this._ensurePhaseArt(solar.phase);
      const activeImg = this.art[activeKey] || this.art.day || this.art.dusk || this.art.night;

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();

      const panX = Math.sin(ts * 0.00018) * 0.42;

      if (activeImg) {
        this._drawPaintedCrop(ctx, activeImg, { x, y, w, h, cityKind, alpha: 1, panX });
        if (solar.phase === "dawn") {
          const dg = ctx.createLinearGradient(x, y, x, y + h);
          dg.addColorStop(0, "rgba(110, 134, 186, 0.20)");
          dg.addColorStop(0.6, "rgba(246, 178, 158, 0.26)");
          dg.addColorStop(1, "rgba(255, 232, 198, 0.30)");
          ctx.fillStyle = dg;
          ctx.fillRect(x, y, w, h);
        }

        // Optical Weather Atmosphere Veil on top of the fine-art painting
        if (wc.isRain) {
          const rg = ctx.createLinearGradient(x, y, x, y + h);
          rg.addColorStop(0, solar.isNight ? "rgba(14, 22, 36, 0.42)" : "rgba(84, 106, 128, 0.46)");
          rg.addColorStop(1, solar.isNight ? "rgba(22, 34, 52, 0.32)" : "rgba(148, 166, 184, 0.36)");
          ctx.fillStyle = rg;
          ctx.fillRect(x, y, w, h);
        } else if (wc.isSnow) {
          const sg = ctx.createLinearGradient(x, y, x, y + h);
          sg.addColorStop(0, solar.isNight ? "rgba(32, 48, 76, 0.26)" : "rgba(218, 232, 244, 0.42)");
          sg.addColorStop(1, solar.isNight ? "rgba(74, 96, 126, 0.28)" : "rgba(242, 248, 255, 0.48)");
          ctx.fillStyle = sg;
          ctx.fillRect(x, y, w, h);
        } else if (wc.isFog) {
          ctx.fillStyle = solar.isNight ? "rgba(34, 46, 66, 0.34)" : "rgba(226, 234, 240, 0.44)";
          ctx.fillRect(x, y, w, h);
        } else if (wc.isCloudy && !solar.isNight) {
          ctx.fillStyle = "rgba(174, 194, 212, 0.22)";
          ctx.fillRect(x, y, w, h);
        }

        if (solar.isNight && !wc.isRain && !wc.isSnow) {
          const starN = Math.min(VISTA_BOUNDS.NIGHT_STAR_COUNT, this.stars.length);
          for (let i = 0; i < starN; i++) {
            const st = this.stars[i];
            if (!st) continue;
            const tw = 0.25 + 0.75 * Math.sin(ts * st.speed * 1.4 + st.phase);
            ctx.fillStyle = `rgba(255, 250, 232, ${(tw * 0.72).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(x + st.x * w, y + st.y * h * 0.85, st.r * 0.9, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Draw outdoor rain & snow strictly on Layer 0 so wooden window muntin bars, walls & weather text naturally occlude them!
        this._drawPanePrecipitation(ctx, { x, y, w, h, wc, ts, isNight: solar.isNight });

        if (curtainsOpen) {
          const sheen = ctx.createLinearGradient(x, y, x + w * 0.72, y + h * 0.65);
          sheen.addColorStop(0, "rgba(255, 255, 255, 0.11)");
          sheen.addColorStop(0.32, "rgba(255, 255, 255, 0.025)");
          sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
          ctx.fillStyle = sheen;
          ctx.fillRect(x, y, w, h);
        }

        ctx.restore();
        return { solar, wc };
      }

      // Procedural Painterly Fallback (instant 0ms first paint while WebP decodes off-thread)
      const skyGrad = ctx.createLinearGradient(x, y, x, y + h);
      skyGrad.addColorStop(0, stops[0]);
      skyGrad.addColorStop(0.42, stops[1]);
      skyGrad.addColorStop(0.76, stops[2]);
      skyGrad.addColorStop(1, stops[3]);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(x, y, w, h);

      // 2. Celestial Body (True Solar Arc during Day/Dawn/Dusk, Luminous Moon & Stars at Night)
      if (solar.isNight) {
        if (!wc.isRain && !wc.isSnow) {
          // Delicate twinkling starfield
          for (const st of this.stars) {
            const tw = 0.45 + 0.55 * Math.sin(ts * st.speed + st.phase);
            ctx.fillStyle = `rgba(255, 250, 234, ${(tw * (wc.isCloudy ? 0.32 : 0.88)).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(x + st.x * w, y + st.y * h, st.r, 0, Math.PI * 2);
            ctx.fill();
          }
          // Luminous Crescent Moon with multi-ring atmospheric halo
          const mx = x + w * (cityKind === "shanghai" ? 0.72 : 0.68);
          const my = y + h * 0.24;
          const halo = ctx.createRadialGradient(mx, my, 2, mx, my, w * 0.22);
          halo.addColorStop(0, "rgba(255, 245, 210, 0.34)");
          halo.addColorStop(0.45, "rgba(218, 228, 255, 0.10)");
          halo.addColorStop(1, "rgba(218, 228, 255, 0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(mx, my, w * 0.22, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#FFF5D4";
          ctx.beginPath();
          ctx.arc(mx, my, Math.max(7, w * 0.048), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = stops[1];
          ctx.beginPath();
          ctx.arc(mx - Math.max(3.5, w * 0.024), my - Math.max(2, w * 0.012), Math.max(6.2, w * 0.043), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (!wc.isRain && !wc.isSnow) {
        // Real solar elevation arc across the pane
        const sx = x + w * (0.22 + solar.sunProgress * 0.56);
        const arcHeight = Math.sin(solar.sunProgress * Math.PI); // 0 at horizon, 1 at noon
        const sy = y + h * (0.64 - arcHeight * 0.42);
        const sunAlpha = wc.isCloudy ? 0.42 : 0.94;
        const glowColor =
          solar.phase === "day"
            ? `rgba(255, 252, 232, ${(0.38 * sunAlpha).toFixed(2)})`
            : `rgba(255, 206, 138, ${(0.48 * sunAlpha).toFixed(2)})`;
        const outerR = w * 0.38;
        const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, outerR);
        sg.addColorStop(0, `rgba(255, 253, 240, ${(0.95 * sunAlpha).toFixed(2)})`);
        sg.addColorStop(0.18, glowColor);
        sg.addColorStop(0.55, `rgba(255, 224, 172, ${(0.12 * sunAlpha).toFixed(2)})`);
        sg.addColorStop(1, "rgba(255, 224, 172, 0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sx, sy, outerR, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Painterly Volumetric Drifting Cumulus Clouds (Ghibli-style lit tops + soft shaded undersides)
      const cloudCount = Math.min(this.clouds.length, wc.isCloudy || wc.isRain || wc.isSnow ? 6 : 4);
      for (let i = 0; i < cloudCount; i++) {
        const c = this.clouds[i];
        if (!c) continue;
        const driftX = ((c.x + ts * c.speed) % 1.45) - 0.22;
        const cx = x + driftX * w;
        const cy = y + c.y * h;
        const cw = c.w * w;
        const ch = c.h * h;
        this.drawPainterlyCloud(ctx, cx, cy, cw, ch, solar.phase, wc);
      }

      // 4. Horizon Atmospheric Haze Glow (makes mountains & buildings sit naturally in distance!)
      const haze = ctx.createLinearGradient(x, y + h * 0.52, x, y + h);
      const hazeCol = solar.isNight
        ? "rgba(38, 56, 88, 0.38)"
        : solar.phase === "dusk"
          ? "rgba(255, 198, 138, 0.42)"
          : solar.phase === "dawn"
            ? "rgba(255, 224, 194, 0.45)"
            : wc.isRain
              ? "rgba(186, 200, 214, 0.42)"
              : "rgba(235, 245, 255, 0.38)";
      haze.addColorStop(0, "rgba(255,255,255,0)");
      haze.addColorStop(0.6, hazeCol);
      haze.addColorStop(1, hazeCol);
      ctx.fillStyle = haze;
      ctx.fillRect(x, y + h * 0.52, w, h * 0.48);

      // 5. Realistic Multi-Layer City Landscape (Shanghai Bund & Wutong vs Taiyuan Hills & Twin Pagodas)
      if (cityKind === "shanghai") {
        this.drawShanghaiVista(ctx, x, y, w, h, solar, wc, ts);
      } else {
        this.drawTaiyuanVista(ctx, x, y, w, h, solar, wc, ts);
      }

      // 5.5 Outdoor Rain & Snow strictly behind wooden window muntins
      this._drawPanePrecipitation(ctx, { x, y, w, h, wc, ts, isNight: solar.isNight });

      // 6. Soft Diagonal Window Glass Sheen & Subtle Mist
      if (curtainsOpen) {
        const sheen = ctx.createLinearGradient(x, y, x + w * 0.7, y + h * 0.65);
        sheen.addColorStop(0, "rgba(255, 255, 255, 0.09)");
        sheen.addColorStop(0.35, "rgba(255, 255, 255, 0.02)");
        sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = sheen;
        ctx.fillRect(x, y, w, h);
      }

      ctx.restore();
      return { solar, wc };
    }

    drawPainterlyCloud(ctx, cx, cy, cw, ch, phase, wc) {
      let topCol = "rgba(255, 255, 255, 0.86)";
      let botCol = "rgba(196, 216, 236, 0.58)";
      if (phase === "night") {
        topCol = "rgba(130, 152, 188, 0.22)";
        botCol = "rgba(32, 46, 72, 0.24)";
      } else if (phase === "dusk") {
        topCol = "rgba(255, 216, 178, 0.78)";
        botCol = "rgba(162, 108, 128, 0.52)";
      } else if (phase === "dawn") {
        topCol = "rgba(255, 240, 224, 0.82)";
        botCol = "rgba(186, 158, 172, 0.45)";
      } else if (wc.isRain) {
        topCol = "rgba(205, 216, 228, 0.68)";
        botCol = "rgba(128, 144, 162, 0.56)";
      } else if (wc.isSnow) {
        topCol = "rgba(246, 250, 255, 0.84)";
        botCol = "rgba(182, 198, 214, 0.52)";
      }

      const cg = ctx.createLinearGradient(cx, cy - ch, cx, cy + ch * 0.7);
      cg.addColorStop(0, topCol);
      cg.addColorStop(1, botCol);
      ctx.fillStyle = cg;

      const lobes = [
        { ox: -0.32, oy: 0.14, rx: 0.3, ry: 0.56 },
        { ox: -0.1, oy: -0.14, rx: 0.36, ry: 0.78 },
        { ox: 0.16, oy: -0.05, rx: 0.32, ry: 0.68 },
        { ox: 0.36, oy: 0.16, rx: 0.24, ry: 0.48 }
      ];
      ctx.beginPath();
      for (const l of lobes) {
        ctx.moveTo(cx + l.ox * cw + l.rx * cw, cy + l.oy * ch);
        ctx.ellipse(cx + l.ox * cw, cy + l.oy * ch, l.rx * cw, l.ry * ch, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    drawShanghaiVista(ctx, x, y, w, h, solar, wc, ts) {
      const isNight = solar.isNight;
      const isTwilight = solar.phase === "dusk" || solar.phase === "dawn";

      // Layer A: Far hazy Pudong skyline silhouettes (atmospheric perspective)
      const farFill = isNight
        ? "#182640"
        : isTwilight
          ? "#6B6076"
          : wc.isRain
            ? "#6D7F92"
            : "#8AA5BD";
      ctx.fillStyle = farFill;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      const bld = [
        [0.0, 0.76], [0.09, 0.76], [0.09, 0.68], [0.16, 0.68], [0.16, 0.74],
        [0.24, 0.74], [0.24, 0.62], [0.30, 0.62], [0.30, 0.73],
        [0.44, 0.73], [0.44, 0.58], [0.51, 0.58], [0.51, 0.72],
        [0.64, 0.72], [0.64, 0.52], [0.70, 0.55], [0.70, 0.72],
        [0.77, 0.72], [0.77, 0.64], [0.85, 0.64], [0.85, 0.75],
        [1.0, 0.75], [1.0, 1.0]
      ];
      for (const [bx, by] of bld) ctx.lineTo(x + bx * w, y + by * h);
      ctx.closePath();
      ctx.fill();

      // Delicate Oriental Pearl Tower silhouette (graceful needle + twin spheres)
      const px = x + w * 0.37;
      const basePy = y + h * 0.78;
      ctx.strokeStyle = farFill;
      ctx.lineWidth = Math.max(1.2, w * 0.008);
      ctx.beginPath();
      ctx.moveTo(px, y + h * 0.42);
      ctx.lineTo(px, basePy);
      ctx.moveTo(px - w * 0.032, basePy);
      ctx.lineTo(px, y + h * 0.62);
      ctx.lineTo(px + w * 0.032, basePy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px, y + h * 0.56, Math.max(3.6, w * 0.022), 0, Math.PI * 2);
      ctx.arc(px, y + h * 0.67, Math.max(4.8, w * 0.028), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Layer B: Huangpu River shimmering band
      const riverY = y + h * 0.77;
      const riverGrad = ctx.createLinearGradient(x, riverY, x, y + h * 0.9);
      riverGrad.addColorStop(
        0,
        isNight ? "rgba(20, 34, 58, 0.85)" : isTwilight ? "rgba(196, 134, 114, 0.52)" : "rgba(126, 168, 202, 0.52)"
      );
      riverGrad.addColorStop(1, isNight ? "rgba(12, 20, 36, 0.92)" : "rgba(92, 132, 162, 0.48)");
      ctx.fillStyle = riverGrad;
      ctx.fillRect(x, riverY, w, h * 0.14);

      // Warm twinkling skyline window lights & water reflections at dusk/night
      if (isNight || solar.phase === "dusk") {
        const aMul = isNight ? 0.92 : 0.45;
        for (const l of this.cityLights) {
          if (l.x > 0.92) continue;
          const flick = 0.65 + 0.35 * Math.sin(ts * 0.002 + l.phase);
          ctx.fillStyle = l.warm
            ? `rgba(255, 222, 148, ${(flick * aMul).toFixed(2)})`
            : `rgba(218, 236, 255, ${(flick * aMul * 0.7).toFixed(2)})`;
          ctx.fillRect(x + l.x * w, y + (l.y - 0.08) * h, l.w, l.h);
          // River reflection streak
          ctx.fillStyle = `rgba(255, 212, 136, ${(flick * aMul * 0.28).toFixed(2)})`;
          ctx.fillRect(x + l.x * w - 1, riverY + ((l.y - 0.72) * 0.55) * h, l.w * 2.4, 1.1);
        }
        // Pearl spheres warm glow at night
        ctx.fillStyle = "rgba(255, 214, 146, 0.88)";
        ctx.beginPath();
        ctx.arc(px, y + h * 0.56, Math.max(2.6, w * 0.015), 0, Math.PI * 2);
        ctx.arc(px, y + h * 0.67, Math.max(3.4, w * 0.019), 0, Math.PI * 2);
        ctx.fill();
      }

      // Layer C: Foreground Painterly French-Concession Wutong Tree Canopies (soft sway!)
      const sway = Math.sin(ts * 0.00075) * (w * 0.007);
      const canopyGrad = ctx.createLinearGradient(x, y + h * 0.78, x, y + h);
      if (wc.isSnow) {
        canopyGrad.addColorStop(0, "#E9F1F7");
        canopyGrad.addColorStop(1, "#7B8E9C");
      } else if (isNight) {
        canopyGrad.addColorStop(0, "#1C302B");
        canopyGrad.addColorStop(1, "#0E1A18");
      } else if (solar.phase === "dusk") {
        canopyGrad.addColorStop(0, "#5C684C");
        canopyGrad.addColorStop(1, "#2F392A");
      } else {
        canopyGrad.addColorStop(0, "#7AA072");
        canopyGrad.addColorStop(1, "#3E6245");
      }
      ctx.fillStyle = canopyGrad;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + h * 0.86);
      ctx.quadraticCurveTo(x + w * 0.14 + sway, y + h * 0.76, x + w * 0.28 + sway * 0.6, y + h * 0.85);
      ctx.quadraticCurveTo(x + w * 0.48 - sway * 0.5, y + h * 0.79, x + w * 0.68 + sway * 0.4, y + h * 0.86);
      ctx.quadraticCurveTo(x + w * 0.85 + sway, y + h * 0.77, x + w, y + h * 0.85);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fill();
    }

    drawTaiyuanVista(ctx, x, y, w, h, solar, wc, ts) {
      const isNight = solar.isNight;
      const isTwilight = solar.phase === "dusk" || solar.phase === "dawn";

      // Layer 1: Distant misty Lvliang mountain ridge
      ctx.fillStyle = isNight
        ? "rgba(24, 34, 56, 0.78)"
        : isTwilight
          ? "rgba(118, 92, 114, 0.62)"
          : wc.isRain
            ? "rgba(110, 126, 142, 0.68)"
            : "rgba(128, 156, 182, 0.62)";
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + h * 0.72);
      ctx.bezierCurveTo(x + w * 0.24, y + h * 0.56, x + w * 0.46, y + h * 0.68, x + w * 0.68, y + h * 0.58);
      ctx.bezierCurveTo(x + w * 0.82, y + h * 0.52, x + w * 0.92, y + h * 0.64, x + w, y + h * 0.66);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fill();

      // Layer 2: Mid-ground hills carrying the iconic Yongzuo Twin Pagodas (永祚寺双塔)
      const midGrad = ctx.createLinearGradient(x, y + h * 0.64, x, y + h * 0.92);
      if (wc.isSnow) {
        midGrad.addColorStop(0, "#DCE6EF");
        midGrad.addColorStop(1, "#8A9CAA");
      } else if (isNight) {
        midGrad.addColorStop(0, "#1B253A");
        midGrad.addColorStop(1, "#111826");
      } else if (isTwilight) {
        midGrad.addColorStop(0, "#6E5A68");
        midGrad.addColorStop(1, "#3B313B");
      } else {
        midGrad.addColorStop(0, "#6E8E88");
        midGrad.addColorStop(1, "#496861");
      }
      ctx.fillStyle = midGrad;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + h * 0.78);
      ctx.bezierCurveTo(x + w * 0.28, y + h * 0.68, x + w * 0.54, y + h * 0.73, x + w * 0.78, y + h * 0.68);
      ctx.quadraticCurveTo(x + w * 0.92, y + h * 0.66, x + w, y + h * 0.74);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fill();

      // Authentic Tiered Twin Pagodas silhouettes on the hill ridge
      const drawPagoda = (cx, baseY, ph) => {
        const pw = ph * 0.24;
        ctx.fillStyle = isNight ? "#2B364E" : isTwilight ? "#4A3A48" : "#4E5B66";
        ctx.beginPath();
        ctx.moveTo(cx - pw * 0.65, baseY);
        ctx.lineTo(cx - pw * 0.34, baseY - ph * 0.88);
        ctx.lineTo(cx, baseY - ph);
        ctx.lineTo(cx + pw * 0.34, baseY - ph * 0.88);
        ctx.lineTo(cx + pw * 0.65, baseY);
        ctx.closePath();
        ctx.fill();
        // Delicate octagonal upturned eaves (5 tiers)
        ctx.strokeStyle = isNight ? "#3E4C6A" : "#3E4A54";
        ctx.lineWidth = 1.1;
        for (let t = 1; t <= 5; t++) {
          const ty = baseY - ph * (t * 0.16);
          const ew = pw * (0.78 - t * 0.08);
          ctx.beginPath();
          ctx.moveTo(cx - ew, ty);
          ctx.lineTo(cx + ew, ty);
          ctx.stroke();
        }
        // Warm illuminated pagoda lantern glow at dusk/night
        if (isNight || solar.phase === "dusk") {
          const glow = ctx.createRadialGradient(cx, baseY - ph * 0.55, 1, cx, baseY - ph * 0.55, ph * 0.45);
          glow.addColorStop(0, "rgba(255, 212, 128, 0.58)");
          glow.addColorStop(1, "rgba(255, 212, 128, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(cx, baseY - ph * 0.55, ph * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      };
      drawPagoda(x + w * 0.54, y + h * 0.74, h * 0.22);
      drawPagoda(x + w * 0.65, y + h * 0.75, h * 0.205);

      // Layer 3: Serene Fen River ribbon & gentle foreground pines/meadow
      const fgGrad = ctx.createLinearGradient(x, y + h * 0.82, x, y + h);
      if (wc.isSnow) {
        fgGrad.addColorStop(0, "#EEF4F9");
        fgGrad.addColorStop(1, "#BACAD6");
      } else if (isNight) {
        fgGrad.addColorStop(0, "#1A2925");
        fgGrad.addColorStop(1, "#0E1715");
      } else if (solar.phase === "dusk") {
        fgGrad.addColorStop(0, "#5B644A");
        fgGrad.addColorStop(1, "#2F3626");
      } else {
        fgGrad.addColorStop(0, "#839C77");
        fgGrad.addColorStop(1, "#4E6A49");
      }
      ctx.fillStyle = fgGrad;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + h * 0.86);
      ctx.quadraticCurveTo(x + w * 0.34, y + h * 0.81, x + w * 0.66, y + h * 0.86);
      ctx.quadraticCurveTo(x + w * 0.85, y + h * 0.83, x + w, y + h * 0.87);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fill();

      // Subtle warm village/city hillside lights at night
      if (isNight || solar.phase === "dusk") {
        const aMul = isNight ? 0.78 : 0.38;
        for (let i = 0; i < 20; i++) {
          const l = this.cityLights[i];
          const flick = 0.6 + 0.4 * Math.sin(ts * 0.0018 + l.phase);
          ctx.fillStyle = `rgba(255, 224, 152, ${(flick * aMul).toFixed(2)})`;
          ctx.fillRect(x + (0.12 + l.x * 0.76) * w, y + (0.76 + (l.y - 0.72) * 0.42) * h, 1.5, 1.5);
        }
      }
    }
  }

  window.WithNanaVistaPainter = TwinCityVistaPainter;
  window.WithNanaResolveSolar = resolveSolarContext;
  window.WithNanaClassifyWeather = classifyWeather;
})();
