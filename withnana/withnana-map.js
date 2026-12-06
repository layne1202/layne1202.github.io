/**
 * 千里暖居 · 栖光 — Real Interactive Geographic Footprints Map Engine (Leaflet 1.9.4)
 * Features:
 * - Mainland-China-fast AutoNavi (高德) Editorial Warm-Paper & Satellite+Hybrid layers + Global CartoDB Voyager
 * - Accurate WGS-84 <-> GCJ-02 coordinate transformation so pins & province polygons align with 0 drift
 * - Official 34 China Provincial Polygons (vendor/china-provinces.json) softly glowing when lit!
 * - Geodesic curved flight/HSR arcs with weighted trip counts & animated gliding twin-city star
 * - Polaroid Photo-Stack City Pins, Pulsing Twin-City Home Beacons & Dashed Wishlist Pins
 * - Smooth flyTo() City Memory Dossier Drawer + Direct Map Click Pinning + Polarsteps Flyover Tour!
 */
(function () {
  "use strict";

  const DATA = window.WithNanaData;
  const esc = (s) => DATA.escapeHtml(s);

  class RealFootprintsMapController {
    constructor(host) {
      this.host = host;
      this.map = null;
      this.container = null;
      this.layerMode = "editorial"; // editorial | satellite | global
      this.tileGroup = null;
      this.provinceLayer = null;
      this.provinceLayerCoordKey = "";
      this.provinceGeoRaw = null;
      this.transformedGeoCache = {};
      this.provinceLoading = false;
      this.arcsLayer = null;
      this.markersLayer = null;
      this.gliderTimer = 0;
      this.gliderMarker = null;
      this.gliderArc = null;
      this.gliderIdx = 0;
      this.gliderDir = 1;
      this.isActive = false;
      this.pickMode = false;
      this.selectedCityKey = "";
      this.cityRecords = new Map();
      this.tourActive = false;
      this.tourTimer = 0;
      this.tourIndex = 0;
      this.tourStops = [];
    }

    usesGcj02() {
      return this.layerMode === "editorial" || this.layerMode === "satellite";
    }

    toMapLatLng(lat, lon) {
      if (this.usesGcj02()) return DATA.wgs84ToGcj02(lat, lon);
      return [lat, lon];
    }

    fromMapLatLng(lat, lon) {
      if (this.usesGcj02()) return DATA.gcj02ToWgs84(lat, lon);
      return [lat, lon];
    }

    mount(containerEl) {
      if (!containerEl || typeof window.L === "undefined") return;
      if (this.map && this.container === containerEl) {
        window.setTimeout(() => this.map?.invalidateSize(), 60);
        return;
      }
      this.destroy();
      this.container = containerEl;
      this.map = window.L.map(containerEl, {
        center: this.toMapLatLng(34.55, 114.2),
        zoom: 5,
        minZoom: 2,
        maxZoom: 18,
        zoomControl: false,
        attributionControl: false,
        worldCopyJump: true
      });

      window.L.control.zoom({ position: "bottomright" }).addTo(this.map);
      this.tileGroup = window.L.layerGroup().addTo(this.map);
      this.arcsLayer = window.L.layerGroup().addTo(this.map);
      this.markersLayer = window.L.layerGroup().addTo(this.map);

      this.applyTileLayer(this.layerMode);
      this.loadChinaProvinces();

      this.map.on("click", (ev) => {
        if (!this.pickMode) return;
        const [wgsLat, wgsLon] = this.fromMapLatLng(ev.latlng.lat, ev.latlng.lng);
        const nearest = DATA.findNearestAtlasCity(wgsLat, wgsLon);
        const suggested = nearest && nearest.distanceKm < 140 ? nearest : null;
        this.setPickMode(false);
        this.host.openAddFootprintModal?.({
          city: suggested?.name || "",
          province: suggested?.province || "",
          lat: Number(wgsLat.toFixed(4)),
          lon: Number(wgsLon.toFixed(4)),
          status: "visited"
        });
      });

      window.setTimeout(() => this.map?.invalidateSize(), 80);
    }

    destroy() {
      this.stopTour();
      if (this.gliderTimer) {
        window.clearInterval(this.gliderTimer);
        this.gliderTimer = 0;
      }
      if (this.map) {
        try { this.map.remove(); } catch {}
        this.map = null;
      }
      this.tileGroup = null;
      this.provinceLayer = null;
      this.provinceLayerCoordKey = "";
      this.arcsLayer = null;
      this.markersLayer = null;
      this.gliderMarker = null;
      this.gliderArc = null;
      this.isActive = false;
      this.container = null;
    }

    setActive(active) {
      const next = Boolean(active);
      this.isActive = next;
      if (!next) {
        this.stopTour();
        this.setPickMode(false);
        if (this.gliderTimer) {
          window.clearInterval(this.gliderTimer);
          this.gliderTimer = 0;
        }
      } else if (this.map) {
        this.startGliderLoop();
        this.invalidate();
      }
    }

    startGliderLoop() {
      if (this.gliderTimer) window.clearInterval(this.gliderTimer);
      if (!this.isActive || !this.gliderMarker || !this.gliderArc || this.gliderArc.length < 2) return;
      this.gliderTimer = window.setInterval(() => {
        if (!this.isActive || !this.gliderMarker || document.hidden) return;
        this.gliderIdx += this.gliderDir;
        if (this.gliderIdx >= this.gliderArc.length - 1) this.gliderDir = -1;
        else if (this.gliderIdx <= 0) this.gliderDir = 1;
        this.gliderMarker.setLatLng(this.gliderArc[this.gliderIdx]);
      }, 95);
    }

    invalidate() {
      if (!this.map) return;
      window.setTimeout(() => this.map?.invalidateSize(), 40);
      window.setTimeout(() => this.map?.invalidateSize(), 260);
    }

    applyTileLayer(mode) {
      this.layerMode = ["editorial", "satellite", "global"].includes(mode) ? mode : "editorial";
      if (!this.map || !this.tileGroup) return;
      this.tileGroup.clearLayers();
      const mapEl = this.map.getContainer();
      mapEl.dataset.mapLayer = this.layerMode;

      if (this.layerMode === "satellite") {
        window.L.tileLayer("https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}", {
          subdomains: ["1", "2", "3", "4"],
          maxZoom: 18,
          minZoom: 3
        }).addTo(this.tileGroup);
        window.L.tileLayer("https://webst0{s}.is.autonavi.com/appmaptile?style=8&x={x}&y={y}&z={z}", {
          subdomains: ["1", "2", "3", "4"],
          maxZoom: 18,
          minZoom: 3,
          opacity: 0.88
        }).addTo(this.tileGroup);
      } else if (this.layerMode === "global") {
        window.L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
          subdomains: "abcd",
          maxZoom: 19,
          minZoom: 2
        }).addTo(this.tileGroup);
      } else {
        // AutoNavi Standard Chinese Vector Roadmap styled via bespoke warm paper / candlelight CSS filter
        window.L.tileLayer("https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}", {
          subdomains: ["1", "2", "3", "4"],
          maxZoom: 18,
          minZoom: 3
        }).addTo(this.tileGroup);
      }

      document.querySelectorAll("[data-map-layer-btn]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.mapLayerBtn === this.layerMode);
      });
      this.renderData();
    }

    setPickMode(active) {
      this.pickMode = Boolean(active);
      const mapEl = this.map?.getContainer();
      if (mapEl) mapEl.classList.toggle("is-pick-mode", this.pickMode);
      const btn = document.getElementById("wn-map-pick-btn");
      if (btn) {
        btn.classList.toggle("is-active", this.pickMode);
        btn.textContent = this.pickMode ? "✦ 点击地图任意位置落点（再点取消）" : "📍 地图点选落点";
      }
    }

    async loadChinaProvinces() {
      if (this.provinceGeoRaw || this.provinceLoading) return;
      this.provinceLoading = true;
      try {
        const resp = await fetch("vendor/china-provinces.json");
        if (resp.ok) {
          this.provinceGeoRaw = await resp.json();
          this.renderProvinceOverlay();
        }
      } catch {
        // Non-fatal: real map tiles & markers work cleanly even without province polygons
      } finally {
        this.provinceLoading = false;
      }
    }

    transformGeoJsonCoords(coords) {
      if (!Array.isArray(coords)) return coords;
      if (typeof coords[0] === "number" && typeof coords[1] === "number") {
        const [lat, lon] = this.toMapLatLng(coords[1], coords[0]);
        return [lon, lat];
      }
      return coords.map((c) => this.transformGeoJsonCoords(c));
    }

    buildCityRecords() {
      const st = this.host.getState();
      const profile = st.profile;
      const reunions = st.reunions || [];
      const photos = (st.photos || []).filter((p) => !p.isSealed);
      const manual = st.cottageV2?.footprints || [];
      const map = new Map();

      const ensure = (rawName, lat, lon, provinceHint = "") => {
        const norm = DATA.normalizeCityName(rawName);
        if (!norm) return null;
        const atlas = DATA.lookupCityCoords(norm);
        const rLat = lat !== null && lat !== undefined && Number.isFinite(Number(lat)) ? Number(lat) : atlas?.lat;
        const rLon = lon !== null && lon !== undefined && Number.isFinite(Number(lon)) ? Number(lon) : atlas?.lon;
        if (!Number.isFinite(rLat) || !Number.isFinite(rLon)) return null;
        if (!map.has(norm)) {
          map.set(norm, {
            key: norm,
            name: atlas?.name || norm,
            province: provinceHint || atlas?.province || "",
            region: atlas?.region || (rLon >= 72 && rLon <= 138 && rLat >= 3 && rLat <= 55 ? "cn" : "intl"),
            lat: rLat,
            lon: rLon,
            isHomeHim: false,
            isHomeHer: false,
            status: "visited", // home | visited | want
            photos: [],
            reunions: [],
            manualEntry: null,
            firstDate: "",
            note: ""
          });
        }
        const rec = map.get(norm);
        if (!rec.province && (provinceHint || atlas?.province)) {
          rec.province = provinceHint || atlas?.province || "";
        }
        return rec;
      };

      const himC = profile?.him || { city: "上海", lat: 31.2304, lon: 121.4737, name: "振国" };
      const herC = profile?.her || { city: "太原", lat: 37.8706, lon: 112.5489, name: "娜娜" };

      const recHim = ensure(himC.city, himC.lat, himC.lon);
      if (recHim) {
        recHim.isHomeHim = true;
        recHim.status = "home";
      }
      const recHer = ensure(herC.city, herC.lat, herC.lon);
      if (recHer) {
        recHer.isHomeHer = true;
        recHer.status = "home";
      }

      for (const fp of manual) {
        const rec = ensure(fp.city, fp.lat, fp.lon, fp.province);
        if (!rec) continue;
        rec.manualEntry = fp;
        if (fp.note) rec.note = fp.note;
        if (fp.date && (!rec.firstDate || fp.date < rec.firstDate)) rec.firstDate = fp.date;
        if (rec.status !== "home") {
          rec.status = fp.status === "want" ? "want" : "visited";
        }
      }

      for (const r of reunions) {
        const rec = ensure(r.city || r.toCity, r.cityLat, r.cityLon);
        if (!rec) continue;
        rec.reunions.push(r);
        if (r.startDate && (!rec.firstDate || r.startDate < rec.firstDate)) rec.firstDate = r.startDate;
        if (rec.status !== "home") rec.status = "visited";
      }

      for (const p of photos) {
        if (!p.city) continue;
        const rec = ensure(p.city, p.cityLat, p.cityLon);
        if (!rec) continue;
        rec.photos.push(p);
        if (p.takenDate && (!rec.firstDate || p.takenDate < rec.firstDate)) rec.firstDate = p.takenDate;
        if (rec.status !== "home") rec.status = "visited";
      }

      this.cityRecords = map;
      return map;
    }

    computeGeodesicArc(fromWgs, toWgs, steps = 40, bendDir = 1) {
      const [lat1, lon1] = fromWgs;
      const [lat2, lon2] = toWgs;
      const dist = Math.hypot(lat2 - lat1, lon2 - lon1);
      const lift = Math.min(7.5, Math.max(1.2, dist * 0.22)) * bendDir;
      const midLat = (lat1 + lat2) / 2 + lift;
      const midLon = (lon1 + lon2) / 2;
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        const lat = u * u * lat1 + 2 * u * t * midLat + t * t * lat2;
        const lon = u * u * lon1 + 2 * u * t * midLon + t * t * lon2;
        pts.push(this.toMapLatLng(lat, lon));
      }
      return pts;
    }

    renderProvinceOverlay() {
      if (!this.map || !this.provinceGeoRaw) return;

      const litProvinces = new Map();
      const wantProvinces = new Map();
      for (const rec of this.cityRecords.values()) {
        if (!rec.province) continue;
        if (rec.status === "home" || rec.status === "visited") {
          if (!litProvinces.has(rec.province)) litProvinces.set(rec.province, []);
          litProvinces.get(rec.province).push(rec.name);
        } else if (rec.status === "want") {
          if (!wantProvinces.has(rec.province)) wantProvinces.set(rec.province, []);
          wantProvinces.get(rec.province).push(rec.name);
        }
      }

      const coordKey = this.usesGcj02() ? "gcj02" : "wgs84";
      const isDark = document.body.classList.contains("is-candlelight");
      const isSat = this.layerMode === "satellite";

      const styleFor = (feature) => {
        const pname = feature.properties?.name || "";
        const isLit = litProvinces.has(pname);
        const isWant = !isLit && wantProvinces.has(pname);
        if (isLit) {
          return {
            color: isDark || isSat ? "#E8B772" : "#B96C4E",
            weight: 1.5,
            opacity: 0.78,
            fillColor: isDark || isSat ? "#E3A75C" : "#D48866",
            fillOpacity: isSat ? 0.16 : isDark ? 0.20 : 0.21
          };
        }
        if (isWant) {
          return {
            color: isDark || isSat ? "#D99286" : "#B85D4B",
            weight: 1.2,
            dashArray: "4 4",
            opacity: 0.58,
            fillColor: "#C87A6D",
            fillOpacity: 0.10
          };
        }
        return {
          color: isDark || isSat ? "rgba(255,235,205,0.18)" : "rgba(130,104,76,0.20)",
          weight: 0.75,
          opacity: 0.45,
          fillColor: "transparent",
          fillOpacity: 0
        };
      };

      const bindTip = (feature, layer) => {
        const pname = feature.properties?.name || "";
        const litCities = litProvinces.get(pname);
        const wantCities = wantProvinces.get(pname);
        if (layer.getTooltip?.()) layer.unbindTooltip();
        if (litCities?.length) {
          layer.bindTooltip(`✦ ${pname} · 已点亮（${litCities.join("、")}）`, {
            sticky: true,
            className: "wn-leaflet-tip"
          });
        } else if (wantCities?.length) {
          layer.bindTooltip(`♡ ${pname} · 想去清单（${wantCities.join("、")}）`, {
            sticky: true,
            className: "wn-leaflet-tip"
          });
        }
      };

      // Fast path: reuse existing 34-province SVG layers when coordinate projection hasn't changed (~40x faster!)
      if (this.provinceLayer && this.provinceLayerCoordKey === coordKey) {
        this.provinceLayer.setStyle(styleFor);
        this.provinceLayer.eachLayer((layer) => {
          if (layer.feature) bindTip(layer.feature, layer);
        });
        return;
      }

      if (this.provinceLayer) {
        this.map.removeLayer(this.provinceLayer);
        this.provinceLayer = null;
      }

      // Memoize transformed 34-province polygons by projection system (never re-project 4,000+ vertices twice!)
      if (!this.transformedGeoCache[coordKey]) {
        this.transformedGeoCache[coordKey] = {
          type: "FeatureCollection",
          features: (this.provinceGeoRaw.features || []).map((f) => ({
            ...f,
            geometry: {
              type: f.geometry.type,
              coordinates: this.transformGeoJsonCoords(f.geometry.coordinates)
            }
          }))
        };
      }

      this.provinceLayerCoordKey = coordKey;
      this.provinceLayer = window.L.geoJSON(this.transformedGeoCache[coordKey], {
        style: styleFor,
        onEachFeature: bindTip
      }).addTo(this.map);

      if (this.provinceLayer.bringToBack) this.provinceLayer.bringToBack();
    }

    renderData() {
      const records = this.buildCityRecords();
      const st = this.host.getState();
      const profile = st.profile;
      const himC = profile?.him || { city: "上海", lat: 31.2304, lon: 121.4737, name: "振国" };
      const herC = profile?.her || { city: "太原", lat: 37.8706, lon: 112.5489, name: "娜娜" };

      // Update Top KPI Stats Ribbon
      const litCities = [...records.values()].filter((c) => c.status === "home" || c.status === "visited");
      const wantCities = [...records.values()].filter((c) => c.status === "want");
      const litCnProvinces = new Set(litCities.filter((c) => c.region === "cn" && c.province).map((c) => c.province));
      const totalReunionKm = (st.reunions || []).reduce((acc, r) => acc + (Number(r.distanceKm) || 0), 0);
      const displayKm = Math.max(totalReunionKm, profile?.distanceKm || 1089);

      const titleEl = document.getElementById("wn-map-title");
      if (titleEl) {
        titleEl.textContent = `${himC.city} ⇄ ${herC.city} · 已点亮 ${litCities.length} 座城`;
      }
      const statCities = document.getElementById("wn-map-stat-cities");
      const statProv = document.getElementById("wn-map-stat-provinces");
      const statKm = document.getElementById("wn-map-stat-km");
      const statWant = document.getElementById("wn-map-stat-want");
      if (statCities) statCities.textContent = String(litCities.length);
      if (statProv) statProv.textContent = `${litCnProvinces.size} / 34`;
      if (statKm) statKm.textContent = `${displayKm.toLocaleString()} km`;
      if (statWant) statWant.textContent = String(wantCities.length);

      // Render City Quick Chips Bar
      const bar = document.getElementById("wn-map-cities-bar");
      if (bar) {
        const sorted = [...records.values()].sort((a, b) => {
          const rank = (c) => (c.status === "home" ? 0 : c.status === "visited" ? 1 : 2);
          return rank(a) - rank(b) || (b.photos.length + b.reunions.length) - (a.photos.length + a.reunions.length);
        });
        bar.innerHTML = sorted
          .map((c) => {
            const cls = c.status === "want" ? "is-want" : c.status === "home" ? "is-home" : "";
            const badge =
              c.status === "home"
                ? c.isHomeHim && c.isHomeHer
                  ? "同城"
                  : c.isHomeHim
                    ? esc(himC.name)
                    : esc(herC.name)
                : c.status === "want"
                  ? "想去"
                  : `${c.photos.length}图`;
            const activeCls = this.selectedCityKey === c.key ? " is-selected" : "";
            return `<button type="button" class="wn-city-pill ${cls}${activeCls}" data-focus-city="${esc(c.key)}">
              <span>${c.status === "want" ? "♡" : c.status === "home" ? "✦" : "📍"} ${esc(c.name)}</span>
              <small>${badge}</small>
            </button>`;
          })
          .join("");
        bar.querySelectorAll("[data-focus-city]").forEach((btn) => {
          btn.addEventListener("click", () => this.selectCity(btn.dataset.focusCity, true));
        });
      }

      if (!this.map) return;

      this.renderProvinceOverlay();
      this.arcsLayer.clearLayers();
      this.markersLayer.clearLayers();
      if (this.gliderTimer) {
        window.clearInterval(this.gliderTimer);
        this.gliderTimer = 0;
      }
      this.gliderMarker = null;

      // 1. Primary Twin-City Heartline Arc (Shanghai <-> Taiyuan) with Animated Star Glider!
      const primaryArc = this.computeGeodesicArc([himC.lat, himC.lon], [herC.lat, herC.lon], 48, 1);
      window.L.polyline(primaryArc, {
        color: "#C46252",
        weight: 5,
        opacity: 0.18,
        lineCap: "round"
      }).addTo(this.arcsLayer);
      const primaryLine = window.L.polyline(primaryArc, {
        color: "#C46252",
        weight: 2.4,
        opacity: 0.9,
        dashArray: "7 6",
        lineCap: "round"
      }).addTo(this.arcsLayer);
      primaryLine.bindTooltip(`✦ ${himC.city} ⇄ ${herC.city} · 直线 ${profile?.distanceKm?.toLocaleString() || 1089} km`, {
        sticky: true,
        className: "wn-leaflet-tip"
      });

      // Animate a subtle glowing star traveling along the twin-city heartline (auto-pauses when tab is inactive!)
      const gliderIcon = window.L.divIcon({
        className: "wn-map-glider-wrap",
        html: `<div class="wn-map-glider">✦</div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9]
      });
      this.gliderArc = primaryArc;
      this.gliderIdx = 0;
      this.gliderDir = 1;
      this.gliderMarker = window.L.marker(primaryArc[0], { icon: gliderIcon, interactive: false, zIndexOffset: 220 }).addTo(this.arcsLayer);
      this.startGliderLoop();

      // 2. Weighted Reunion Arcs (De-duplicated so repeated routes show clean weight + count!)
      const routeBuckets = new Map();
      for (const r of st.reunions || []) {
        const fromGeo = DATA.lookupCityCoords(r.fromCity) || { name: himC.city, lat: himC.lat, lon: himC.lon };
        const toGeo =
          r.cityLat !== null && r.cityLat !== undefined && Number.isFinite(Number(r.cityLat))
            ? { name: DATA.normalizeCityName(r.toCity || r.city), lat: Number(r.cityLat), lon: Number(r.cityLon) }
            : DATA.lookupCityCoords(r.toCity || r.city);
        if (!fromGeo || !toGeo) continue;
        const a = DATA.normalizeCityName(fromGeo.name || r.fromCity);
        const b = DATA.normalizeCityName(toGeo.name || r.toCity || r.city);
        if (!a || !b || a === b) continue;
        const key = [a, b].sort().join("⇄");
        if (!routeBuckets.has(key)) {
          routeBuckets.set(key, { from: fromGeo, to: toGeo, label: `${a} ⇄ ${b}`, count: 0 });
        }
        routeBuckets.get(key).count += 1;
      }

      const primaryKey = [DATA.normalizeCityName(himC.city), DATA.normalizeCityName(herC.city)].sort().join("⇄");
      for (const [key, rt] of routeBuckets.entries()) {
        if (key === primaryKey) {
          primaryLine.setTooltipContent(`✦ ${rt.label} · 直线 ${profile?.distanceKm?.toLocaleString() || 1089} km · 已奔赴 ${rt.count} 次`);
          continue;
        }
        const arc = this.computeGeodesicArc([rt.from.lat, rt.from.lon], [rt.to.lat, rt.to.lon], 32, 1);
        window.L.polyline(arc, {
          color: "#C4914B",
          weight: Math.min(3.4, 1.8 + rt.count * 0.35),
          opacity: 0.78,
          dashArray: "4 6",
          lineCap: "round"
        })
          .bindTooltip(`${rt.label} · 共 ${rt.count} 次旅程`, { sticky: true, className: "wn-leaflet-tip" })
          .addTo(this.arcsLayer);
      }

      // 3. Render Custom Polaroid-Stack / Home Beacon / Star / Wishlist Markers
      const tw = st.twinWeather;
      for (const rec of records.values()) {
        const pos = this.toMapLatLng(rec.lat, rec.lon);
        const coverThumb = rec.photos[0]?.thumbData || "";
        const isSelected = this.selectedCityKey === rec.key;
        let html = "";
        let size = [44, 44];
        let anchor = [22, 22];
        let zOffset = 100;

        if (rec.status === "home") {
          const isHer = rec.isHomeHer && !rec.isHomeHim;
          const temp = isHer ? tw?.her?.tempC : tw?.him?.tempC;
          const tempStr = typeof temp === "number" ? ` ${temp}°` : "";
          const roleTag = rec.isHomeHim && rec.isHomeHer ? "双城同在" : isHer ? herC.name : himC.name;
          html = `
            <div class="wn-mpin wn-mpin-home ${isHer ? "is-her" : "is-him"}${isSelected ? " is-selected" : ""}">
              <span class="wn-mpin-pulse"></span>
              <span class="wn-mpin-core">${coverThumb ? `<img src="${coverThumb}" alt="">` : isHer ? "🌷" : "☕"}</span>
              <span class="wn-mpin-tag"><strong>${esc(rec.name)}</strong><em>${esc(roleTag)}${esc(tempStr)}</em></span>
            </div>`;
          size = [46, 46];
          anchor = [23, 23];
          zOffset = 350;
        } else if (coverThumb) {
          html = `
            <div class="wn-mpin wn-mpin-polaroid${isSelected ? " is-selected" : ""}">
              <div class="wn-mpin-frame">
                <img src="${coverThumb}" alt="${esc(rec.name)}">
                ${rec.photos.length > 1 ? `<span class="wn-mpin-cnt">${rec.photos.length}</span>` : ""}
              </div>
              <span class="wn-mpin-label">${esc(rec.name)}</span>
            </div>`;
          size = [54, 62];
          anchor = [27, 46];
          zOffset = 260;
        } else if (rec.status === "want") {
          html = `
            <div class="wn-mpin wn-mpin-want${isSelected ? " is-selected" : ""}">
              <span class="wn-mpin-want-dot">♡</span>
              <span class="wn-mpin-label">想去 · ${esc(rec.name)}</span>
            </div>`;
          size = [32, 32];
          anchor = [16, 16];
          zOffset = 140;
        } else {
          html = `
            <div class="wn-mpin wn-mpin-visited${isSelected ? " is-selected" : ""}">
              <span class="wn-mpin-star-dot">✦</span>
              <span class="wn-mpin-label">${esc(rec.name)}</span>
            </div>`;
          size = [34, 34];
          anchor = [17, 17];
          zOffset = 200;
        }

        const icon = window.L.divIcon({
          className: "wn-mpin-wrapper",
          html,
          iconSize: size,
          iconAnchor: anchor
        });
        const marker = window.L.marker(pos, { icon, zIndexOffset: isSelected ? zOffset + 200 : zOffset }).addTo(this.markersLayer);
        marker.on("click", () => this.selectCity(rec.key, true));
      }

      if (this.selectedCityKey && records.has(this.selectedCityKey)) {
        this.renderCityDossier(records.get(this.selectedCityKey));
      } else {
        this.closeCityDossier();
      }
    }

    selectCity(cityKey, fly = true) {
      const rec = this.cityRecords.get(cityKey);
      if (!rec) return;
      this.selectedCityKey = cityKey;
      if (fly && this.map) {
        const target = this.toMapLatLng(rec.lat, rec.lon);
        const curZoom = this.map.getZoom();
        this.map.flyTo(target, Math.max(curZoom, rec.region === "intl" ? 6 : 8), { duration: 0.95, easeLinearity: 0.25 });
      }
      this.renderCityDossier(rec);
      document.querySelectorAll("[data-focus-city]").forEach((b) => {
        b.classList.toggle("is-selected", b.dataset.focusCity === cityKey);
      });
    }

    closeCityDossier() {
      this.selectedCityKey = "";
      const panel = document.getElementById("wn-map-dossier");
      if (panel) panel.hidden = true;
      document.querySelectorAll("[data-focus-city]").forEach((b) => b.classList.remove("is-selected"));
    }

    renderCityDossier(rec) {
      const panel = document.getElementById("wn-map-dossier");
      if (!panel || !rec) return;
      const st = this.host.getState();
      const profile = st.profile;
      const distHim = DATA.haversineKm(profile?.him?.lat || 31.2304, profile?.him?.lon || 121.4737, rec.lat, rec.lon);
      const distHer = DATA.haversineKm(profile?.her?.lat || 37.8706, profile?.her?.lon || 112.5489, rec.lat, rec.lon);

      const statusBadge =
        rec.status === "home"
          ? "✦ 双城守望坐标"
          : rec.status === "want"
            ? "♡ 想一起去的城市"
            : `✦ 已共同点亮${rec.firstDate ? ` · ${rec.firstDate}` : ""}`;

      panel.hidden = false;
      panel.innerHTML = `
        <div class="wn-md-head">
          <div>
            <span class="wn-md-badge ${rec.status === "want" ? "is-want" : ""}">${esc(statusBadge)}</span>
            <h4>${esc(rec.name)}${rec.province && rec.province !== rec.name ? ` <small>${esc(rec.province)}</small>` : ""}</h4>
            <p class="wn-md-dist">距${esc(profile?.him?.city || "上海")} ${distHim.toLocaleString()} km · 距${esc(profile?.her?.city || "太原")} ${distHer.toLocaleString()} km</p>
          </div>
          <button type="button" class="wn-modal-close" id="wn-md-close-btn" aria-label="关闭城市档案">×</button>
        </div>

        <div class="wn-md-note-box">
          <input id="wn-md-note-in" type="text" maxlength="200" value="${esc(rec.note || "")}" placeholder="写一句属于「${esc(rec.name)}」的专属记忆或约定…">
          <button type="button" class="wn-ghost-btn wn-btn-xs" id="wn-md-save-note">保存</button>
        </div>

        ${
          rec.photos.length
            ? `<div class="wn-md-photos">
                ${rec.photos
                  .slice(0, 8)
                  .map(
                    (ph) => `
                  <button type="button" class="wn-md-thumb" data-md-photo="${esc(ph.id)}" title="${esc(ph.caption || ph.takenDate)}">
                    <img src="${ph.thumbData}" alt="${esc(ph.caption || rec.name)}">
                    <span>${esc((ph.takenDate || "").slice(5))}</span>
                  </button>`
                  )
                  .join("")}
              </div>`
            : `<p class="wn-md-empty">这座城市还没有冲印照片，上传第一张合影就能把拍立得钉在真实地图上 ✦</p>`
        }

        ${
          rec.reunions.length
            ? `<div class="wn-md-reunions">
                ${rec.reunions
                  .map(
                    (r) => `<button type="button" class="wn-md-reunion-pill" data-md-reunion="${esc(r.id)}">
                      <span>EP.${String(r.episodeNum).padStart(2, "0")} ${esc(r.title)}</span>
                      <small>${esc(r.startDate)}</small>
                    </button>`
                  )
                  .join("")}
              </div>`
            : ""
        }

        <div class="wn-md-actions">
          <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-md-upload-btn">+ 在此城冲印</button>
          <button type="button" class="wn-ghost-btn wn-btn-sm" id="wn-md-reunion-btn">+ 记下相聚</button>
          ${rec.photos.length ? `<button type="button" class="wn-ghost-btn wn-btn-sm" id="wn-md-gallery-btn">去影壁看全部</button>` : ""}
          ${
            rec.status === "want"
              ? `<button type="button" class="wn-ghost-btn wn-btn-sm" id="wn-md-lightup-btn">✦ 标记已抵达</button>`
              : ""
          }
          ${
            rec.manualEntry && rec.status !== "home"
              ? `<button type="button" class="wn-ghost-btn wn-btn-sm is-danger" id="wn-md-remove-btn">移除标记</button>`
              : ""
          }
        </div>
      `;

      panel.querySelector("#wn-md-close-btn")?.addEventListener("click", () => this.closeCityDossier());
      panel.querySelectorAll("[data-md-photo]").forEach((b) => {
        b.addEventListener("click", () => this.host.openLightboxById?.(b.dataset.mdPhoto));
      });
      panel.querySelectorAll("[data-md-reunion]").forEach((b) => {
        b.addEventListener("click", () => this.host.openReunionDossier?.(b.dataset.mdReunion));
      });
      panel.querySelector("#wn-md-upload-btn")?.addEventListener("click", () => {
        this.host.openUploadModal?.({ city: rec.name });
      });
      panel.querySelector("#wn-md-reunion-btn")?.addEventListener("click", () => {
        this.host.openReunionModal?.(null, { city: rec.name });
      });
      panel.querySelector("#wn-md-gallery-btn")?.addEventListener("click", () => {
        this.host.jumpGalleryToCity?.(rec.name);
      });
      panel.querySelector("#wn-md-save-note")?.addEventListener("click", async () => {
        const note = panel.querySelector("#wn-md-note-in")?.value?.trim() || "";
        await this.host.saveFootprintCity?.({
          action: "upsert",
          city: rec.name,
          province: rec.province,
          lat: rec.lat,
          lon: rec.lon,
          status: rec.status === "want" ? "want" : "visited",
          note
        });
      });
      panel.querySelector("#wn-md-lightup-btn")?.addEventListener("click", async () => {
        await this.host.saveFootprintCity?.({
          action: "upsert",
          city: rec.name,
          province: rec.province,
          lat: rec.lat,
          lon: rec.lon,
          status: "visited",
          note: panel.querySelector("#wn-md-note-in")?.value?.trim() || rec.note
        });
      });
      panel.querySelector("#wn-md-remove-btn")?.addEventListener("click", async () => {
        if (!window.confirm(`确定从足迹地图移除手动标记「${rec.name}」吗？`)) return;
        await this.host.saveFootprintCity?.({ action: "delete", city: rec.name });
      });
    }

    /* ==================== VIEW PRESETS & CINEMATIC FLYOVER TOUR ==================== */
    fitTwinCities() {
      if (!this.map) return;
      this.stopTour();
      const st = this.host.getState();
      const himC = st.profile?.him || { lat: 31.2304, lon: 121.4737 };
      const herC = st.profile?.her || { lat: 37.8706, lon: 112.5489 };
      const p1 = this.toMapLatLng(himC.lat, himC.lon);
      const p2 = this.toMapLatLng(herC.lat, herC.lon);
      this.map.flyToBounds([p1, p2], { padding: [70, 70], maxZoom: 7, duration: 1.0 });
    }

    fitChina() {
      if (!this.map) return;
      this.stopTour();
      this.map.flyTo(this.toMapLatLng(35.2, 105.0), 4, { duration: 0.9 });
    }

    fitWorld() {
      if (!this.map) return;
      this.stopTour();
      if (this.layerMode !== "global") this.applyTileLayer("global");
      this.map.flyTo([28, 88], 2, { duration: 1.0 });
    }

    toggleTour() {
      if (this.tourActive) {
        this.stopTour();
        return;
      }
      const stops = [...this.cityRecords.values()]
        .filter((c) => c.status === "home" || c.status === "visited")
        .sort((a, b) => (a.firstDate || "9999").localeCompare(b.firstDate || "9999"));
      if (!stops.length) {
        this.host.showToast?.("先点亮至少一座城市再开启漫游回忆吧 ✦");
        return;
      }
      this.tourStops = stops;
      this.tourIndex = 0;
      this.tourActive = true;
      const tourBtn = document.getElementById("wn-map-tour-btn");
      if (tourBtn) {
        tourBtn.classList.add("is-active");
        tourBtn.textContent = "❚❚ 停止漫游";
      }
      this.advanceTourStep();
    }

    advanceTourStep() {
      if (!this.tourActive || !this.tourStops.length) return;
      const stop = this.tourStops[this.tourIndex % this.tourStops.length];
      const banner = document.getElementById("wn-map-tour-banner");
      if (banner) {
        banner.hidden = false;
        banner.innerHTML = `
          <span>✦ 回忆漫游 · 第 ${this.tourIndex + 1}/${this.tourStops.length} 站：<strong>${esc(stop.name)}</strong>${stop.note ? ` — ${esc(stop.note)}` : stop.reunions[0] ? ` — ${esc(stop.reunions[0].title)}` : ""}</span>
          <button type="button" class="wn-ghost-btn wn-btn-xs" id="wn-tour-stop-inline">退出</button>
        `;
        banner.querySelector("#wn-tour-stop-inline")?.addEventListener("click", () => this.stopTour());
      }
      this.selectCity(stop.key, true);
      this.tourIndex += 1;
      if (this.tourIndex >= this.tourStops.length) {
        this.tourTimer = window.setTimeout(() => this.stopTour(), 3600);
      } else {
        this.tourTimer = window.setTimeout(() => this.advanceTourStep(), 3600);
      }
    }

    stopTour() {
      this.tourActive = false;
      if (this.tourTimer) {
        window.clearTimeout(this.tourTimer);
        this.tourTimer = 0;
      }
      const tourBtn = document.getElementById("wn-map-tour-btn");
      if (tourBtn) {
        tourBtn.classList.remove("is-active");
        tourBtn.textContent = "▶ 漫游回忆";
      }
      const banner = document.getElementById("wn-map-tour-banner");
      if (banner) banner.hidden = true;
    }
  }

  window.WithNanaMapController = RealFootprintsMapController;
})();
