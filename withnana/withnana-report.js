/**
 * 千里暖居 · 栖光 — Editorial Annual Twin-City Footprint Report Poster Engine
 * Art Direction: Kinfolk × Monocle × National Geographic Collector's Edition
 * - 100% client-side HiDPI Canvas (1080px × dynamic tall @ 2x DPR = 2160px wide, zero CORS taint!)
 * - Real 34-Province Vector China Cartography from vendor/china-provinces.json
 * - Glowing Geodesic Travel Arcs + Smart Non-Overlapping City Beacons
 * - 3 Museum-Grade Themes: 暖宣纸 (linen) / 烛夜金箔 (candle) / 青瓷海风 (celadon)
 * - Custom City Cover Polaroid Collage (honoring cottageV2.prefs.cityCovers & ThumbVault)
 * - Vintage Railway Boarding Pass Highlights + Handcrafted Vector Wax Seal Colophon
 */
(function () {
  "use strict";

  const THEMES = {
    linen: {
      id: "linen",
      name: "暖宣纸",
      swatch: "#F6EFE4",
      swatchBorder: "#C46252",
      bgTop: "#FBF7F0",
      bgBottom: "#F2E9DB",
      frameLine: "rgba(164, 134, 96, 0.42)",
      frameInner: "rgba(164, 134, 96, 0.22)",
      ink: "#261E19",
      inkSoft: "#6E5D50",
      inkMuted: "#9A8877",
      accent: "#C46252",
      accentSoft: "rgba(196, 98, 82, 0.14)",
      gold: "#B28142",
      goldSoft: "rgba(178, 129, 66, 0.15)",
      cardBg: "rgba(255, 253, 249, 0.88)",
      cardBorder: "rgba(168, 139, 102, 0.28)",
      mapBgTop: "#F6F0E6",
      mapBgBottom: "#EDE4D5",
      mapGrid: "rgba(162, 136, 104, 0.13)",
      provFill: "#EFE7D9",
      provStroke: "rgba(165, 140, 108, 0.46)",
      provLitFill: "rgba(206, 122, 92, 0.30)",
      provLitStroke: "rgba(196, 98, 82, 0.82)",
      arcGlow: "rgba(210, 104, 78, 0.22)",
      arcMain: "#C46252",
      arcSub: "#B88846",
      polaroidMat: "#FFFDF9",
      polaroidShadow: "rgba(74, 52, 34, 0.12)",
      sealBg: "#B94A3E",
      sealInk: "#FFF9F0",
      labelBg: "rgba(255, 252, 246, 0.92)",
      labelBorder: "rgba(196, 98, 82, 0.42)"
    },
    candle: {
      id: "candle",
      name: "烛夜金箔",
      swatch: "#1D1714",
      swatchBorder: "#E0B976",
      bgTop: "#1C1613",
      bgBottom: "#120E0C",
      frameLine: "rgba(224, 185, 118, 0.36)",
      frameInner: "rgba(224, 185, 118, 0.16)",
      ink: "#FAF2E5",
      inkSoft: "#CEBEAA",
      inkMuted: "#958370",
      accent: "#E88762",
      accentSoft: "rgba(232, 135, 98, 0.18)",
      gold: "#E0B976",
      goldSoft: "rgba(224, 185, 118, 0.16)",
      cardBg: "rgba(38, 30, 26, 0.84)",
      cardBorder: "rgba(224, 185, 118, 0.24)",
      mapBgTop: "#221B17",
      mapBgBottom: "#17120F",
      mapGrid: "rgba(224, 185, 118, 0.08)",
      provFill: "#2A221D",
      provStroke: "rgba(218, 182, 124, 0.24)",
      provLitFill: "rgba(232, 135, 98, 0.34)",
      provLitStroke: "rgba(232, 135, 98, 0.88)",
      arcGlow: "rgba(232, 135, 98, 0.30)",
      arcMain: "#F09B72",
      arcSub: "#E0B976",
      polaroidMat: "#28201B",
      polaroidShadow: "rgba(0, 0, 0, 0.38)",
      sealBg: "#C65A46",
      sealInk: "#FFF5E8",
      labelBg: "rgba(28, 22, 19, 0.90)",
      labelBorder: "rgba(224, 185, 118, 0.45)"
    },
    celadon: {
      id: "celadon",
      name: "青瓷海风",
      swatch: "#E7F0EC",
      swatchBorder: "#4B7A72",
      bgTop: "#F2F7F5",
      bgBottom: "#E5EFEA",
      frameLine: "rgba(86, 128, 120, 0.36)",
      frameInner: "rgba(86, 128, 120, 0.18)",
      ink: "#1A2B2A",
      inkSoft: "#4D6664",
      inkMuted: "#7A9491",
      accent: "#C55B48",
      accentSoft: "rgba(197, 91, 72, 0.13)",
      gold: "#4B7A72",
      goldSoft: "rgba(75, 122, 114, 0.14)",
      cardBg: "rgba(252, 255, 254, 0.86)",
      cardBorder: "rgba(86, 128, 120, 0.24)",
      mapBgTop: "#EAF2EF",
      mapBgBottom: "#DFEAE5",
      mapGrid: "rgba(75, 122, 114, 0.10)",
      provFill: "#E2ECE8",
      provStroke: "rgba(75, 122, 114, 0.36)",
      provLitFill: "rgba(75, 122, 114, 0.28)",
      provLitStroke: "rgba(56, 102, 95, 0.85)",
      arcGlow: "rgba(197, 91, 72, 0.22)",
      arcMain: "#C55B48",
      arcSub: "#4B7A72",
      polaroidMat: "#FDFFFE",
      polaroidShadow: "rgba(26, 52, 48, 0.11)",
      sealBg: "#C0503E",
      sealInk: "#FFFBF7",
      labelBg: "rgba(252, 255, 254, 0.92)",
      labelBorder: "rgba(75, 122, 114, 0.42)"
    }
  };

  const SERIF = '"Noto Serif SC", "Songti SC", "STSong", "PingFang SC", Georgia, serif';
  const SANS = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, sans-serif';
  const MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function loadImageSafe(src) {
    return new Promise((resolve) => {
      if (!src || typeof src !== "string") return resolve(null);
      const img = new Image();
      if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
      const timer = setTimeout(() => resolve(null), 5000);
      img.onload = () => { clearTimeout(timer); resolve(img); };
      img.onerror = () => { clearTimeout(timer); resolve(null); };
      img.src = src;
    });
  }

  function drawCoverImage(ctx, img, x, y, w, h, radius = 0) {
    ctx.save();
    if (radius > 0) {
      roundRect(ctx, x, y, w, h, radius);
      ctx.clip();
    } else {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
    }
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const scale = Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
  }

  function truncateText(ctx, text, maxW) {
    const s = String(text || "");
    if (ctx.measureText(s).width <= maxW) return s;
    let out = s;
    while (out.length > 1 && ctx.measureText(out + "…").width > maxW) {
      out = out.slice(0, -1);
    }
    return out + "…";
  }

  function normalizeProvinceKey(name) {
    return String(name || "")
      .replace(/省|市|回族自治区|维吾尔自治区|壮族自治区|自治区|特别行政区/g, "")
      .trim();
  }

  function calcDaysTogether(startDateStr) {
    if (!startDateStr) return 1;
    const bjNow = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    const t0 = Date.parse(`${String(startDateStr).slice(0, 10)}T00:00:00Z`);
    const t1 = Date.parse(`${bjNow}T00:00:00Z`);
    if (!Number.isFinite(t0) || !Number.isFinite(t1)) return 1;
    return Math.max(1, Math.floor((t1 - t0) / 86400000) + 1);
  }

  function calcReunionDays(r) {
    const t0 = Date.parse(`${String(r.startDate || "").slice(0, 10)}T00:00:00Z`);
    const t1 = Date.parse(`${String(r.endDate || r.startDate || "").slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(t0) || !Number.isFinite(t1)) return 1;
    return Math.max(1, Math.round((t1 - t0) / 86400000) + 1);
  }

  function transportEmoji(mode) {
    if (mode === "flight") return "✈";
    if (mode === "car") return "🚗";
    if (mode === "ship") return "🚢";
    return "🚄";
  }

  class FootprintReportController {
    constructor(host) {
      this.host = host;
      this.selectedYear = "all";
      this.selectedTheme = "linen";
      this.provinceGeo = null;
      this.lastDataUrl = "";
      this.lastCanvas = null;
      this.rendering = false;
      this.pendingRerender = false;
      this.boundOnce = false;
    }

    releaseBuffer() {
      this.pendingRerender = false;
      if (this.lastCanvas) {
        this.lastCanvas.width = 0;
        this.lastCanvas.height = 0;
        this.lastCanvas = null;
      }
      this.lastDataUrl = "";
      const previewImg = document.getElementById("wn-rep-preview-img");
      if (previewImg) {
        previewImg.removeAttribute("src");
        previewImg.hidden = true;
      }
    }

    async ensureProvinceGeo() {
      if (this.provinceGeo) return this.provinceGeo;
      const fromMap = this.host.getProvinceGeo?.();
      if (fromMap) {
        this.provinceGeo = fromMap;
        return this.provinceGeo;
      }
      try {
        const res = await fetch("vendor/china-provinces.json");
        if (res.ok) this.provinceGeo = await res.json();
      } catch {}
      return this.provinceGeo;
    }

    extractAvailableYears(st) {
      const years = new Set();
      (st.reunions || []).forEach((r) => {
        if (!r || r.status === "planned") return;
        const y = String(r.startDate || "").slice(0, 4);
        if (/^\d{4}$/.test(y)) years.add(y);
      });
      (st.photos || []).forEach((p) => {
        if (p.isSealed) return;
        const y = String(p.takenDate || p.createdAt || "").slice(0, 4);
        if (/^\d{4}$/.test(y)) years.add(y);
      });
      return [...years].sort((a, b) => b.localeCompare(a));
    }

    buildReportDataset(st, yearKey) {
      const DATA = window.WithNanaData;
      const profile = st.profile || {};
      const himCity = DATA.normalizeCityName(profile?.him?.city || "上海");
      const herCity = DATA.normalizeCityName(profile?.her?.city || "太原");
      const himGeo = DATA.lookupCityCoords(himCity) || { name: himCity, province: "上海市", lat: Number(profile?.him?.lat) || 31.23, lon: Number(profile?.him?.lon) || 121.47 };
      const herGeo = DATA.lookupCityCoords(herCity) || { name: herCity, province: "山西省", lat: Number(profile?.her?.lat) || 37.87, lon: Number(profile?.her?.lon) || 112.55 };

      const matchYear = (dateStr) => yearKey === "all" || String(dateStr || "").startsWith(yearKey);
      const reunions = (st.reunions || [])
        .filter((r) => r && r.status !== "planned" && matchYear(r.startDate || r.endDate))
        .sort((a, b) => String(b.startDate || "").localeCompare(String(a.startDate || "")));
      const photos = (st.photos || [])
        .filter((p) => !p.isSealed && matchYear(p.takenDate || p.createdAt));

      const cityCovers = st.cottageV2?.prefs?.cityCovers || {};
      const cityMap = new Map();
      const upsertCity = (rawName, info = {}) => {
        const name = DATA.normalizeCityName(rawName);
        if (!name) return null;
        const geo = DATA.lookupCityCoords(name);
        const lat = Number.isFinite(Number(info.lat)) ? Number(info.lat) : geo?.lat;
        const lon = Number.isFinite(Number(info.lon)) ? Number(info.lon) : geo?.lon;
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
        if (!cityMap.has(name)) {
          cityMap.set(name, {
            key: name,
            name,
            province: info.province || geo?.province || "",
            lat,
            lon,
            isHome: name === himCity || name === herCity,
            isHomeHim: name === himCity,
            isHomeHer: name === herCity,
            photos: [],
            reunionCount: 0
          });
        }
        const rec = cityMap.get(name);
        if (!rec.province && (info.province || geo?.province)) rec.province = info.province || geo?.province || "";
        return rec;
      };

      // Always anchor the twin home cities
      upsertCity(himCity, { lat: himGeo.lat, lon: himGeo.lon, province: himGeo.province });
      upsertCity(herCity, { lat: herGeo.lat, lon: herGeo.lon, province: herGeo.province });

      // Manual footprints (for "all" or matching year)
      (st.cottageV2?.footprints || []).forEach((fp) => {
        if (fp.status === "want") return;
        if (yearKey !== "all" && fp.date && !String(fp.date).startsWith(yearKey)) return;
        upsertCity(fp.city, { lat: fp.lat, lon: fp.lon, province: fp.province });
      });

      // Reunions & travel arcs
      const arcs = [];
      const arcSeen = new Map();
      let totalKm = 0;
      let totalDaysTogether = 0;
      reunions.forEach((r) => {
        const toName = DATA.normalizeCityName(r.toCity || r.city);
        const fromName = DATA.normalizeCityName(r.fromCity || (r.traveler === "her" ? herCity : himCity));
        const toRec = upsertCity(toName, { lat: r.cityLat, lon: r.cityLon });
        const fromRec = upsertCity(fromName);
        if (toRec) toRec.reunionCount += 1;
        totalDaysTogether += calcReunionDays(r);
        let km = Number(r.distanceKm) || 0;
        if (!km && fromRec && toRec && typeof DATA.haversineKm === "function") {
          km = Math.round(DATA.haversineKm(fromRec.lat, fromRec.lon, toRec.lat, toRec.lon));
        }
        totalKm += km > 0 ? km : (Number(profile.distanceKm) || 1089);

        if (r.traveler === "both" && toRec) {
          [himGeo, herGeo].forEach((orig) => {
            const on = DATA.normalizeCityName(orig.name);
            if (on === toRec.name) return;
            const k = [on, toRec.name].sort().join("⇄");
            if (!arcSeen.has(k)) {
              const a = { from: { lat: orig.lat, lon: orig.lon, name: on }, to: { lat: toRec.lat, lon: toRec.lon, name: toRec.name }, count: 1, primary: false };
              arcSeen.set(k, a);
              arcs.push(a);
            } else arcSeen.get(k).count += 1;
          });
        } else if (fromRec && toRec && fromRec.name !== toRec.name) {
          const k = [fromRec.name, toRec.name].sort().join("⇄");
          if (!arcSeen.has(k)) {
            const a = { from: fromRec, to: toRec, count: 1, primary: [himCity, herCity].sort().join("⇄") === k };
            arcSeen.set(k, a);
            arcs.push(a);
          } else arcSeen.get(k).count += 1;
        }
      });

      // Ensure twin-city heartline arc always exists
      const primaryKey = [himCity, herCity].sort().join("⇄");
      if (!arcSeen.has(primaryKey)) {
        arcs.unshift({
          from: { lat: himGeo.lat, lon: himGeo.lon, name: himCity },
          to: { lat: herGeo.lat, lon: herGeo.lon, name: herCity },
          count: 1,
          primary: true
        });
      }

      // Attach photos to cities
      photos.forEach((ph) => {
        const rec = upsertCity(ph.city, { lat: ph.cityLat, lon: ph.cityLon });
        if (rec) rec.photos.push(ph);
      });

      // Resolve cover photo for each city (honoring custom cityCovers!)
      const cities = [...cityMap.values()].map((c) => {
        const customId = cityCovers[c.key] || cityCovers[c.name] || "";
        const coverPh = (customId && c.photos.find((p) => p.id === customId)) || c.photos[0] || null;
        return { ...c, coverPh, isCustomCover: Boolean(customId && coverPh && coverPh.id === customId) };
      });
      cities.sort((a, b) => (b.photos.length - a.photos.length) || (Number(b.isHome) - Number(a.isHome)) || (b.reunionCount - a.reunionCount));

      // Lit province keys
      const litProvinces = new Set();
      cities.forEach((c) => {
        const pk = normalizeProvinceKey(c.province);
        if (pk) litProvinces.add(pk);
      });

      if (!totalKm) totalKm = Number(profile.distanceKm) || 1089;

      return {
        yearKey,
        himName: profile?.him?.name || "振国",
        herName: profile?.her?.name || "娜娜",
        himCity,
        herCity,
        daysTogether: calcDaysTogether(profile?.startDate),
        totalKm,
        reunionCount: reunions.length,
        totalDaysReunited: totalDaysTogether,
        cityCount: cities.length,
        provinceCount: Math.min(34, litProvinces.size),
        photoCount: photos.length,
        litProvinces,
        cities,
        arcs,
        reunions: reunions.slice(0, 4),
        coverCities: cities.filter((c) => c.coverPh).slice(0, 6)
      };
    }

    async openModal() {
      const modal = document.getElementById("wn-footprint-report-modal");
      if (!modal) return;
      const st = this.host.getState?.() || {};
      const years = this.extractAvailableYears(st);
      const curYear = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 4);
      if (this.selectedYear !== "all" && !years.includes(this.selectedYear)) {
        this.selectedYear = years.includes(curYear) ? curYear : "all";
      }

      // Render year pills
      const yearBar = document.getElementById("wn-rep-year-tabs");
      if (yearBar) {
        const opts = [{ key: "all", label: "全部时光" }, ...years.map((y) => ({ key: y, label: `${y} 年` }))];
        yearBar.innerHTML = opts
          .map((o) => `<button type="button" class="wn-rep-pill${this.selectedYear === o.key ? " is-active" : ""}" data-rep-year="${o.key}">${o.label}</button>`)
          .join("");
        yearBar.querySelectorAll("[data-rep-year]").forEach((btn) => {
          btn.addEventListener("click", () => {
            this.selectedYear = btn.dataset.repYear || "all";
            yearBar.querySelectorAll("[data-rep-year]").forEach((b) => b.classList.toggle("is-active", b === btn));
            this.renderPoster();
          });
        });
      }

      // Render theme swatches
      const themeBar = document.getElementById("wn-rep-theme-tabs");
      if (themeBar) {
        themeBar.innerHTML = Object.values(THEMES)
          .map(
            (t) =>
              `<button type="button" class="wn-rep-theme-btn${this.selectedTheme === t.id ? " is-active" : ""}" data-rep-theme="${t.id}">
                <i style="background:${t.swatch};border-color:${t.swatchBorder};"></i><span>${t.name}</span>
              </button>`
          )
          .join("");
        themeBar.querySelectorAll("[data-rep-theme]").forEach((btn) => {
          btn.addEventListener("click", () => {
            this.selectedTheme = btn.dataset.repTheme || "linen";
            themeBar.querySelectorAll("[data-rep-theme]").forEach((b) => b.classList.toggle("is-active", b === btn));
            this.renderPoster();
          });
        });
      }

      if (!this.boundOnce) {
        this.boundOnce = true;
        document.getElementById("wn-rep-save-btn")?.addEventListener("click", () => this.downloadOrSharePoster());
      }

      this.host.openModal?.("wn-footprint-report-modal");
      await this.renderPoster();
    }

    async renderPoster() {
      if (this.rendering) {
        this.pendingRerender = true;
        return;
      }
      this.rendering = true;
      this.pendingRerender = false;
      const statusEl = document.getElementById("wn-rep-loading");
      const previewImg = document.getElementById("wn-rep-preview-img");
      const saveBtn = document.getElementById("wn-rep-save-btn");
      if (statusEl) statusEl.hidden = false;
      if (saveBtn) saveBtn.disabled = true;

      try {
        const st = this.host.getState?.() || {};
        const ds = this.buildReportDataset(st, this.selectedYear);
        const theme = THEMES[this.selectedTheme] || THEMES.linen;

        // Warm any missing cover thumbnails from ThumbVault / 1-RTT batch before painting!
        const coverIds = ds.coverCities.map((c) => c.coverPh?.id).filter(Boolean);
        if (coverIds.length && typeof this.host.warmPhotoThumbnails === "function") {
          await Promise.race([
            this.host.warmPhotoThumbnails(coverIds, true),
            new Promise((r) => setTimeout(r, 1800))
          ]);
        }

        const [geo, loadedCovers] = await Promise.all([
          this.ensureProvinceGeo(),
          Promise.all(
            ds.coverCities.map(async (c) => {
              const src = this.host.getPhotoThumbSrc?.(c.coverPh) || c.coverPh?.thumbData || "";
              const img = await loadImageSafe(src);
              return { city: c, img };
            })
          )
        ]);

        const canvas = this.paintEditorialPoster(ds, theme, geo, loadedCovers);
        this.lastCanvas = canvas;
        this.lastDataUrl = canvas.toDataURL("image/png");
        if (previewImg) {
          previewImg.src = this.lastDataUrl;
          previewImg.hidden = false;
        }
      } catch (err) {
        console.warn("Footprint report render error:", err);
        this.host.showToast?.("报告卡生成遇到小插曲，请重试");
      } finally {
        this.rendering = false;
        if (this.pendingRerender) {
          this.pendingRerender = false;
          this.renderPoster();
          return;
        }
        if (statusEl) statusEl.hidden = true;
        if (saveBtn) saveBtn.disabled = false;
      }
    }

    paintEditorialPoster(ds, T, geo, loadedCovers) {
      const W = 1080;
      const DPR = 1.6; // 1728px wide crisp retina export, fast & light (~650KB-1.2MB PNG)
      const validCovers = loadedCovers.filter((x) => x.img);
      const coverCols = validCovers.length === 1 ? 1 : (validCovers.length === 2 || validCovers.length === 4) ? 2 : 3;
      const coverRows = validCovers.length > 0 ? Math.ceil(validCovers.length / coverCols) : 0;
      const coverCardH = coverCols === 2 ? 326 : 304;
      const coverBlockH = coverRows > 0 ? 26 + coverRows * coverCardH + (coverRows - 1) * 22 + 44 : 0;
      const reuBlockH = ds.reunions.length > 0 ? 24 + ds.reunions.length * 74 + 26 : 0;
      // Exact golden-ratio height: masthead+map+KPI ends at y=1044, followed tightly by cover collage, journeys, and 138px colophon
      const H = 1044 + coverBlockH + reuBlockH + 166;

      const canvas = document.createElement("canvas");
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      const ctx = canvas.getContext("2d");
      ctx.scale(DPR, DPR);

      // 1. Archival Paper / Velvet Background + Soft Ambient Radial Glow
      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, T.bgTop);
      bgGrad.addColorStop(1, T.bgBottom);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      const topGlow = ctx.createRadialGradient(W * 0.5, 160, 20, W * 0.5, 220, 620);
      topGlow.addColorStop(0, T.accentSoft);
      topGlow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = topGlow;
      ctx.fillRect(0, 0, W, 820);

      // Subtle archival fine grain dots
      ctx.fillStyle = T.id === "candle" ? "rgba(255,244,226,0.025)" : "rgba(110,84,56,0.028)";
      for (let i = 0; i < 420; i++) {
        const gx = ((i * 263) % (W - 40)) + 20;
        const gy = ((i * 547) % (H - 40)) + 20;
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }

      // 2. Museum Double-Hairline Border & Corner Registration Marks
      ctx.strokeStyle = T.frameLine;
      ctx.lineWidth = 1.5;
      roundRect(ctx, 28, 28, W - 56, H - 56, 26);
      ctx.stroke();
      ctx.strokeStyle = T.frameInner;
      ctx.lineWidth = 1;
      roundRect(ctx, 38, 38, W - 76, H - 76, 20);
      ctx.stroke();

      // Corner ornaments
      const drawCorner = (cx, cy, dx, dy) => {
        ctx.strokeStyle = T.gold;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy + dy * 14);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dx * 14, cy);
        ctx.stroke();
      };
      drawCorner(52, 52, 1, 1);
      drawCorner(W - 52, 52, -1, 1);
      drawCorner(52, H - 52, 1, -1);
      drawCorner(W - 52, H - 52, -1, -1);

      // 3. Editorial Masthead
      const editionTag = ds.yearKey === "all" ? "COLLECTOR'S EDITION · ALL-TIME ARCHIVE" : `ANNUAL FOOTPRINTS CHRONICLE · NO.${ds.yearKey}`;
      ctx.fillStyle = T.gold;
      ctx.font = `600 18px ${MONO}`;
      ctx.textAlign = "center";
      ctx.fillText(editionTag, W / 2, 102);

      const mainTitle = ds.yearKey === "all" ? "我们的双城足迹志" : `${ds.yearKey} · 双城足迹报告`;
      ctx.fillStyle = T.ink;
      ctx.font = `700 56px ${SERIF}`;
      ctx.fillText(mainTitle, W / 2, 174);

      // Decorative hairline + diamond divider
      ctx.strokeStyle = T.frameLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(220, 202);
      ctx.lineTo(W / 2 - 22, 202);
      ctx.moveTo(W / 2 + 22, 202);
      ctx.lineTo(W - 220, 202);
      ctx.stroke();
      ctx.fillStyle = T.accent;
      ctx.font = `600 18px ${SANS}`;
      ctx.fillText("✦", W / 2, 208);

      ctx.fillStyle = T.inkSoft;
      ctx.font = `500 24px ${SANS}`;
      ctx.fillText(
        `${ds.himName}（${ds.himCity}）  ⇄  ${ds.herName}（${ds.herCity}）  ·  相爱第 ${ds.daysTogether.toLocaleString()} 天`,
        W / 2,
        244
      );

      // 4. Hero Vector Cartography Plate (Real 34 China Provinces + Geodesic Arcs!)
      const mapX = 68;
      const mapY = 278;
      const mapW = W - 136;
      const mapH = 540;
      ctx.save();
      roundRect(ctx, mapX, mapY, mapW, mapH, 24);
      const mapGrad = ctx.createLinearGradient(mapX, mapY, mapX, mapY + mapH);
      mapGrad.addColorStop(0, T.mapBgTop);
      mapGrad.addColorStop(1, T.mapBgBottom);
      ctx.fillStyle = mapGrad;
      ctx.fill();
      ctx.clip();

      // Fine cartographic graticule
      ctx.strokeStyle = T.mapGrid;
      ctx.lineWidth = 1;
      for (let gx = mapX + 64; gx < mapX + mapW; gx += 64) {
        ctx.beginPath(); ctx.moveTo(gx, mapY); ctx.lineTo(gx, mapY + mapH); ctx.stroke();
      }
      for (let gy = mapY + 64; gy < mapY + mapH; gy += 64) {
        ctx.beginPath(); ctx.moveTo(mapX, gy); ctx.lineTo(mapX + mapW, gy); ctx.stroke();
      }

      // Projection calibrated cleanly for China mainland + islands (aspect-corrected by cos(35°))
      const lonMin = 73.2, lonMax = 135.4;
      const latMin = 17.6, latMax = 53.8;
      const cosMid = Math.cos((35 * Math.PI) / 180);
      const spanX = (lonMax - lonMin) * cosMid;
      const spanY = latMax - latMin;
      const padX = 56, padY = 38;
      const scale = Math.min((mapW - padX * 2) / spanX, (mapH - padY * 2) / spanY);
      const projW = spanX * scale;
      const projH = spanY * scale;
      const offX = mapX + (mapW - projW) / 2;
      const offY = mapY + (mapH - projH) / 2 + 6;
      const project = (lat, lon) => [
        offX + (lon - lonMin) * cosMid * scale,
        offY + (latMax - lat) * scale
      ];

      // Draw all 34 China provinces!
      if (geo && Array.isArray(geo.features)) {
        const drawRing = (ring) => {
          if (!ring || ring.length < 2) return;
          const p0 = project(ring[0][1], ring[0][0]);
          ctx.moveTo(p0[0], p0[1]);
          for (let i = 1; i < ring.length; i++) {
            const p = project(ring[i][1], ring[i][0]);
            ctx.lineTo(p[0], p[1]);
          }
          ctx.closePath();
        };

        // Pass 1: unlit base provinces
        // Pass 2: lit provinces on top with warm rose-gold highlight
        [false, true].forEach((drawLit) => {
          geo.features.forEach((feat) => {
            const pk = normalizeProvinceKey(feat?.properties?.name || "");
            const isLit = Boolean(pk && ds.litProvinces.has(pk));
            if (isLit !== drawLit) return;
            const g = feat.geometry;
            if (!g) return;
            ctx.beginPath();
            if (g.type === "Polygon") {
              (g.coordinates || []).forEach(drawRing);
            } else if (g.type === "MultiPolygon") {
              (g.coordinates || []).forEach((poly) => (poly || []).forEach(drawRing));
            }
            ctx.fillStyle = isLit ? T.provLitFill : T.provFill;
            ctx.strokeStyle = isLit ? T.provLitStroke : T.provStroke;
            ctx.lineWidth = isLit ? 1.8 : 1.0;
            ctx.fill();
            ctx.stroke();
          });
        });
      }

      // Draw glowing geodesic travel arcs
      ds.arcs.forEach((arc) => {
        const [x1, y1] = project(arc.from.lat, arc.from.lon);
        const [x2, y2] = project(arc.to.lat, arc.to.lon);
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.hypot(dx, dy) || 1;
        const lift = Math.min(82, Math.max(22, dist * 0.24));
        const cx = mx - (dy / dist) * lift * (dx >= 0 ? 1 : -1);
        const cy = my + (dx / dist) * lift * (dx >= 0 ? -1 : 1);

        // Soft glow halo
        ctx.save();
        ctx.strokeStyle = T.arcGlow;
        ctx.lineWidth = arc.primary ? 10 : 7;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(cx, cy, x2, y2);
        ctx.stroke();

        // Main dashed curve
        ctx.strokeStyle = arc.primary ? T.arcMain : T.arcSub;
        ctx.lineWidth = arc.primary ? 3.2 : 2.3;
        ctx.setLineDash(arc.primary ? [9, 6] : [6, 6]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(cx, cy, x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Midpoint golden sparkle
        const midX = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
        const midY = 0.25 * y1 + 0.5 * cy + 0.25 * y2;
        ctx.fillStyle = arc.primary ? T.arcMain : T.gold;
        ctx.font = `700 16px ${SANS}`;
        ctx.textAlign = "center";
        ctx.fillText("✦", midX, midY + 5);
        ctx.restore();
      });

      // Draw City Pins & Smart Non-Overlapping Label Pills
      const placedBoxes = [];
      const chinaCities = ds.cities.filter((c) => c.lon >= 70 && c.lon <= 138 && c.lat >= 15 && c.lat <= 56);
      chinaCities.forEach((c) => {
        const [px, py] = project(c.lat, c.lon);
        // Concentric beacon for Home cities
        if (c.isHome) {
          ctx.fillStyle = T.accentSoft;
          ctx.beginPath(); ctx.arc(px, py, 16, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = T.accent;
          ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#FFFDF9";
          ctx.lineWidth = 2.5;
          ctx.stroke();
        } else {
          ctx.fillStyle = T.goldSoft;
          ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = T.gold;
          ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#FFFDF9";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      });

      // Labels pass (on top of pins, collision-avoided!)
      chinaCities.slice(0, 14).forEach((c) => {
        const [px, py] = project(c.lat, c.lon);
        const label = c.isHomeHim ? `${c.name} · ${ds.himName}` : c.isHomeHer ? `${c.name} · ${ds.herName}` : c.name;
        ctx.font = `${c.isHome ? 700 : 600} ${c.isHome ? 18 : 16}px ${SANS}`;
        const tw = ctx.measureText(label).width;
        const bw = tw + 18;
        const bh = 28;
        const candidates = [
          [px - bw / 2, py - 38],
          [px + 14, py - 14],
          [px - bw - 14, py - 14],
          [px - bw / 2, py + 16]
        ];
        let chosen = candidates[0];
        for (const [bx, by] of candidates) {
          const clampedX = Math.max(mapX + 12, Math.min(mapX + mapW - bw - 12, bx));
          const clampedY = Math.max(mapY + 52, Math.min(mapY + mapH - bh - 12, by));
          const hit = placedBoxes.some(
            (b) => !(clampedX + bw + 4 < b.x || clampedX > b.x + b.w + 4 || clampedY + bh + 4 < b.y || clampedY > b.y + b.h + 4)
          );
          if (!hit) {
            chosen = [clampedX, clampedY];
            break;
          }
        }
        const [lx, ly] = chosen;
        placedBoxes.push({ x: lx, y: ly, w: bw, h: bh });

        roundRect(ctx, lx, ly, bw, bh, 14);
        ctx.fillStyle = T.labelBg;
        ctx.fill();
        ctx.strokeStyle = c.isHome ? T.labelBorder : T.cardBorder;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = c.isHome ? T.accent : T.ink;
        ctx.textAlign = "center";
        ctx.fillText(label, lx + bw / 2, ly + 19.5);
      });

      // Top-left Cartographic Legend Pill inside Map
      const legText = `✦ 点亮 ${ds.cityCount} 城 · ${ds.provinceCount} / 34 省`;
      ctx.font = `600 18px ${SANS}`;
      const legW = ctx.measureText(legText).width + 32;
      roundRect(ctx, mapX + 20, mapY + 20, legW, 38, 19);
      ctx.fillStyle = T.labelBg;
      ctx.fill();
      ctx.strokeStyle = T.cardBorder;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = T.ink;
      ctx.textAlign = "left";
      ctx.fillText(legText, mapX + 36, mapY + 45);

      ctx.restore();

      // Map outer crisp border
      ctx.strokeStyle = T.cardBorder;
      ctx.lineWidth = 1.5;
      roundRect(ctx, mapX, mapY, mapW, mapH, 24);
      ctx.stroke();

      // 5. Four Architectural Telemetry KPI Cards
      const kpiY = mapY + mapH + 34;
      const kpiGap = 18;
      const kpiW = (mapW - kpiGap * 3) / 4;
      const kpiH = 148;
      const earthLoops = (ds.totalKm / 40075).toFixed(2);
      const kpis = [
        { kicker: "DISTANCE", label: "累计奔赴", val: `${ds.totalKm.toLocaleString()}`, unit: "km", sub: `绕地球 ${earthLoops} 圈` },
        { kicker: "REUNIONS", label: "双向奔赴", val: `${ds.reunionCount}`, unit: "次", sub: ds.totalDaysReunited > 0 ? `共度 ${ds.totalDaysReunited} 天` : "心意常在" },
        { kicker: "CITIES", label: "点亮足迹", val: `${ds.cityCount}`, unit: "城", sub: `覆盖 ${ds.provinceCount}/34 省` },
        { kicker: "FRAMES", label: "定格回忆", val: `${ds.photoCount}`, unit: "帧", sub: "光影珍藏" }
      ];
      kpis.forEach((k, i) => {
        const x = mapX + i * (kpiW + kpiGap);
        roundRect(ctx, x, kpiY, kpiW, kpiH, 18);
        ctx.fillStyle = T.cardBg;
        ctx.fill();
        ctx.strokeStyle = T.cardBorder;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = T.inkMuted;
        ctx.font = `600 12px ${MONO}`;
        ctx.textAlign = "left";
        ctx.fillText(k.kicker, x + 20, kpiY + 30);

        ctx.fillStyle = T.inkSoft;
        ctx.font = `500 17px ${SANS}`;
        ctx.fillText(k.label, x + 20, kpiY + 56);

        ctx.fillStyle = i === 0 ? T.accent : T.ink;
        ctx.font = `700 36px ${SERIF}`;
        ctx.fillText(k.val, x + 20, kpiY + 102);
        const valW = ctx.measureText(k.val).width;
        ctx.fillStyle = T.inkSoft;
        ctx.font = `500 17px ${SANS}`;
        ctx.fillText(k.unit, x + 24 + valW, kpiY + 100);

        ctx.fillStyle = T.inkMuted;
        ctx.font = `500 15px ${SANS}`;
        ctx.fillText(k.sub, x + 20, kpiY + 130);
      });

      let cursorY = kpiY + kpiH + 44;

      // 6. Curated City Cover Polaroid Collage (Honoring Custom cityCovers!)
      if (validCovers.length > 0) {
        ctx.fillStyle = T.gold;
        ctx.font = `600 15px ${MONO}`;
        ctx.textAlign = "left";
        ctx.fillText("CITY COVERS · 城市定格", mapX, cursorY);
        ctx.strokeStyle = T.frameInner;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(mapX + 236, cursorY - 5);
        ctx.lineTo(mapX + mapW, cursorY - 5);
        ctx.stroke();
        cursorY += 26;

        const cols = coverCols;
        const cGap = 22;
        const cardW = (mapW - cGap * (cols - 1)) / cols;
        const cardH = coverCardH;

        validCovers.forEach(({ city, img }, idx) => {
          const row = Math.floor(idx / cols);
          const col = idx % cols;
          const itemsInThisRow = Math.min(cols, validCovers.length - row * cols);
          const rowTotalW = itemsInThisRow * cardW + (itemsInThisRow - 1) * cGap;
          const rowStartX = mapX + (mapW - rowTotalW) / 2;
          const cx = rowStartX + col * (cardW + cGap);
          const cy = cursorY + row * (cardH + 22);

          // Polaroid mat card with soft elevation shadow
          ctx.save();
          ctx.shadowColor = T.polaroidShadow;
          ctx.shadowBlur = 18;
          ctx.shadowOffsetY = 8;
          roundRect(ctx, cx, cy, cardW, cardH, 16);
          ctx.fillStyle = T.polaroidMat;
          ctx.fill();
          ctx.restore();

          ctx.strokeStyle = T.cardBorder;
          ctx.lineWidth = 1;
          roundRect(ctx, cx, cy, cardW, cardH, 16);
          ctx.stroke();

          // Framed cover image
          const pad = 12;
          const imgH = cardH - 72;
          drawCoverImage(ctx, img, cx + pad, cy + pad, cardW - pad * 2, imgH, 10);

          // Custom cover gold star pill
          if (city.isCustomCover) {
            roundRect(ctx, cx + pad + 10, cy + pad + 10, 62, 24, 12);
            ctx.fillStyle = "rgba(196, 134, 54, 0.90)";
            ctx.fill();
            ctx.fillStyle = "#FFFDF9";
            ctx.font = `700 12px ${SANS}`;
            ctx.textAlign = "center";
            ctx.fillText("★ 封面", cx + pad + 41, cy + pad + 26.5);
          }

          // Editorial caption below image
          ctx.fillStyle = T.ink;
          ctx.font = `700 22px ${SERIF}`;
          ctx.textAlign = "left";
          ctx.fillText(truncateText(ctx, city.name, cardW - 110), cx + 18, cy + cardH - 22);

          ctx.fillStyle = T.inkMuted;
          ctx.font = `500 15px ${SANS}`;
          ctx.textAlign = "right";
          ctx.fillText(`${city.photos.length} 帧`, cx + cardW - 18, cy + cardH - 23);
        });

        cursorY += coverRows * cardH + (coverRows - 1) * 22 + 44;
      }

      // 7. Signature Reunion Boarding Pass Highlights Strip
      if (ds.reunions.length > 0) {
        ctx.fillStyle = T.gold;
        ctx.font = `600 15px ${MONO}`;
        ctx.textAlign = "left";
        ctx.fillText("SIGNATURE JOURNEYS · 奔赴纪事", mapX, cursorY);
        ctx.strokeStyle = T.frameInner;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(mapX + 296, cursorY - 5);
        ctx.lineTo(mapX + mapW, cursorY - 5);
        ctx.stroke();
        cursorY += 24;

        ds.reunions.forEach((r, idx) => {
          const ry = cursorY + idx * 74;
          roundRect(ctx, mapX, ry, mapW, 62, 14);
          ctx.fillStyle = T.cardBg;
          ctx.fill();
          ctx.strokeStyle = T.cardBorder;
          ctx.lineWidth = 1;
          ctx.stroke();

          // Left ticket badge
          roundRect(ctx, mapX + 14, ry + 13, 86, 36, 10);
          ctx.fillStyle = T.accentSoft;
          ctx.fill();
          ctx.fillStyle = T.accent;
          ctx.font = `700 16px ${MONO}`;
          ctx.textAlign = "center";
          const badgeDate = String(r.startDate || "").slice(5, 10).replace(/-/g, ".") || "✦";
          ctx.fillText(badgeDate, mapX + 57, ry + 36.5);

          // Route & Title
          const fromC = window.WithNanaData.normalizeCityName(r.fromCity || ds.himCity);
          const toC = window.WithNanaData.normalizeCityName(r.toCity || r.city || ds.herCity);
          const routeStr = r.traveler === "both" ? `双城 ${transportEmoji(r.transport)} ${toC}` : `${fromC} ${transportEmoji(r.transport)} ${toC}`;
          ctx.fillStyle = T.ink;
          ctx.font = `700 20px ${SANS}`;
          ctx.textAlign = "left";
          ctx.fillText(truncateText(ctx, `${r.title || "奔赴相聚"}`, 390), mapX + 118, ry + 38);

          ctx.fillStyle = T.inkSoft;
          ctx.font = `500 17px ${SANS}`;
          ctx.textAlign = "right";
          const dateTxt = String(r.startDate || "").replace(/-/g, ".");
          ctx.fillText(`${routeStr}  ·  ${dateTxt}`, mapX + mapW - 20, ry + 37);
        });
        cursorY += ds.reunions.length * 74 + 28;
      }

      // 8. Collector's Colophon & Handcrafted Wax Seal Footer
      const footY = H - 152;
      ctx.strokeStyle = T.frameLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mapX, footY);
      ctx.lineTo(mapX + mapW, footY);
      ctx.stroke();

      ctx.fillStyle = T.ink;
      ctx.font = `600 24px ${SERIF}`;
      ctx.textAlign = "left";
      ctx.fillText("山海虽远，奔赴皆成风景。", mapX, footY + 46);

      const stampDate = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, ".");
      ctx.fillStyle = T.inkMuted;
      ctx.font = `500 16px ${MONO}`;
      ctx.fillText(`WITH NANA · 千里暖居 栖光  |  ARCHIVED ${stampDate}`, mapX, footY + 78);

      // Handcrafted circular wax seal on bottom-right
      const sx = mapX + mapW - 44;
      const sy = footY + 52;
      ctx.save();
      ctx.fillStyle = T.sealBg;
      ctx.beginPath(); ctx.arc(sx, sy, 36, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(255, 245, 232, 0.55)";
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(sx, sy, 29, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = T.sealInk;
      ctx.font = `700 20px ${SERIF}`;
      ctx.textAlign = "center";
      ctx.fillText("栖光", sx, sy + 7);
      ctx.restore();

      return canvas;
    }

    async downloadOrSharePoster() {
      if (!this.lastCanvas) return;
      const suffix = this.selectedYear === "all" ? "all-time" : this.selectedYear;
      const filename = `withnana-footprints-${suffix}.png`;

      try {
        const blob = await new Promise((resolve) => this.lastCanvas.toBlob(resolve, "image/png"));
        if (blob && navigator.canShare && typeof File !== "undefined") {
          const file = new File([blob], filename, { type: "image/png" });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: `${this.selectedYear === "all" ? "我们的双城足迹志" : `${this.selectedYear} 双城足迹报告`}`
            });
            this.host.showToast?.("✦ 已唤起系统分享，可直接保存到相册或发朋友圈", 2600);
            return;
          }
        }
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }

      // Universal instant PNG download fallback (Desktop & browsers without Web Share Files)
      const a = document.createElement("a");
      a.href = this.lastDataUrl || this.lastCanvas.toDataURL("image/png");
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      this.host.showToast?.("✦ 高清足迹报告卡已开始下载（手机端也可长按预览图保存）", 2800);
    }
  }

  window.WithNanaFootprintReport = FootprintReportController;
})();
