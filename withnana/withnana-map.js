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

  const PROVINCE_ADCODE = {
    "北京": "110000", "天津": "120000", "河北": "130000", "山西": "140000", "内蒙古": "150000",
    "辽宁": "210000", "吉林": "220000", "黑龙江": "230000", "上海": "310000", "江苏": "320000",
    "浙江": "330000", "安徽": "340000", "福建": "350000", "江西": "360000", "山东": "370000",
    "河南": "410000", "湖北": "420000", "湖南": "430000", "广东": "440000", "广西": "450000",
    "海南": "460000", "重庆": "500000", "四川": "510000", "贵州": "520000", "云南": "530000",
    "西藏": "540000", "陕西": "610000", "甘肃": "620000", "青海": "630000", "宁夏": "640000",
    "新疆": "650000", "台湾": "710000", "香港": "810000", "澳门": "820000"
  };
  const DIRECT_CITY_PROVINCES = new Set(["北京", "天津", "上海", "重庆", "香港", "澳门", "台湾"]);

  function normAdminCity(name) {
    return String(name || "")
      .trim()
      .replace(/(特别行政区|自治区|自治州|地区|省|盟|市|县|区)$/g, "")
      .replace(/(壮族|回族|维吾尔|藏族|彝族|白族|傣族|景颇族|哈尼族|苗族|侗族|布依族|土家族|朝鲜族|蒙古族|哈萨克|柯尔克孜|傈僳族|羌族|水族|瑶族|黎族)+$/g, "");
  }

  function pointInRing(pt, ring) {
    const x = pt[0], y = pt[1];
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function pointInGeoFeature(pt, feature) {
    const geom = feature?.geometry;
    if (!geom || !geom.coordinates) return false;
    const inPoly = (poly) => {
      if (!Array.isArray(poly) || !poly.length) return false;
      if (!pointInRing(pt, poly[0])) return false;
      for (let h = 1; h < poly.length; h++) {
        if (pointInRing(pt, poly[h])) return false;
      }
      return true;
    };
    if (geom.type === "Polygon") return inPoly(geom.coordinates);
    if (geom.type === "MultiPolygon") return geom.coordinates.some((p) => inPoly(p));
    return false;
  }

  class RealFootprintsMapController {
    constructor(host) {
      this.host = host;
      this.map = null;
      this.container = null;
      this.layerMode = "editorial"; // editorial | satellite
      this.tileGroup = null;
      this.provinceLayer = null;
      this.provinceLayerCoordKey = "";
      this.provinceGeoRaw = null;
      this.transformedGeoCache = {};
      this.provinceLoading = false;
      this.cityBoundaryLayer = null;
      this.cityGeoCache = {};
      this.cityGeoPromises = {};
      this.cityRenderToken = 0;
      this.arcsLayer = null;
      this.markersLayer = null;
      this.gliderTimer = 0;
      this.gliderMarker = null;
      this.gliderArc = null;
      this.gliderIdx = 0;
      this.gliderDir = 1;
      this.upcomingVehicles = [];
      this.isActive = false;
      this.overlayPaused = false;
      this.pickMode = false;
      this.selectedCityKey = "";
      this.albumFilter = "all"; // all | visited | want
      this.viewCycleIdx = 0; // 0=twin, 1=cn, 2=world
      this.cityRecords = new Map();
      this.tourActive = false;
      this.tourTimer = 0;
      this.tourIndex = 0;
      this.tourStops = [];
      this._onVisibilityChange = () => {
        if (document.hidden) {
          if (this.gliderTimer) {
            window.clearInterval(this.gliderTimer);
            this.gliderTimer = 0;
          }
        } else if (this.isActive && !this.overlayPaused && !this.hasBlockingModalOpen()) {
          this.startGliderLoop();
        }
      };
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", this._onVisibilityChange);
      }
    }

    hasBlockingModalOpen() {
      if (typeof document === "undefined") return false;
      if (document.documentElement.classList.contains("wn-portal-open")) return true;
      return Boolean(
        document.querySelector(".wn-modal:not([hidden]), .kr-modal:not([hidden]), #wn-cinema-overlay:not([hidden]), #wn-story-cinema:not([hidden]), #wn-nye-gala:not([hidden])")
      );
    }

    setOverlayPaused(paused) {
      const next = Boolean(paused);
      if (this.overlayPaused === next) return;
      this.overlayPaused = next;
      if (next) {
        if (this.gliderTimer) {
          window.clearInterval(this.gliderTimer);
          this.gliderTimer = 0;
        }
      } else if (this.isActive && !document.hidden && !this.hasBlockingModalOpen()) {
        this.startGliderLoop();
      }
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

      // Native pinch-zoom & scroll-wheel zoom (no corner +/- buttons cluttering mobile!)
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
      if (this._onVisibilityChange && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", this._onVisibilityChange);
      }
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
      this.cityBoundaryLayer = null;
      this.arcsLayer = null;
      this.markersLayer = null;
      this.gliderMarker = null;
      this.gliderArc = null;
      this.upcomingVehicles = [];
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
      if (this.gliderTimer) {
        window.clearInterval(this.gliderTimer);
        this.gliderTimer = 0;
      }
      const hasStar = Boolean(this.gliderMarker && this.gliderArc && this.gliderArc.length >= 2);
      const hasVehicles = Array.isArray(this.upcomingVehicles) && this.upcomingVehicles.length > 0;
      if (!this.isActive || this.overlayPaused || document.hidden || this.hasBlockingModalOpen() || (!hasStar && !hasVehicles)) return;
      this.gliderTimer = window.setInterval(() => {
        if (!this.isActive || this.overlayPaused || document.hidden || this.hasBlockingModalOpen()) return;
        if (this.gliderMarker && this.gliderArc && this.gliderArc.length >= 2) {
          this.gliderIdx += this.gliderDir;
          if (this.gliderIdx >= this.gliderArc.length - 1) this.gliderDir = -1;
          else if (this.gliderIdx <= 0) this.gliderDir = 1;
          this.gliderMarker.setLatLng(this.gliderArc[this.gliderIdx]);
        }
        if (this.upcomingVehicles && this.upcomingVehicles.length) {
          for (const v of this.upcomingVehicles) {
            if (!v.marker || !v.arc || v.arc.length < 2) continue;
            if (v.pause > 0) {
              v.pause -= 1;
              if (v.pause === 0) v.idx = 0;
              continue;
            }
            v.idx += 1;
            if (v.idx >= v.arc.length - 1) {
              v.idx = v.arc.length - 1;
              v.pause = 8; // brief warm arrival pause at destination before next glide
            }
            v.marker.setLatLng(v.arc[v.idx]);
          }
        }
      }, 95);
    }

    resolveCityCoverPhoto(rec) {
      if (!rec || !Array.isArray(rec.photos) || !rec.photos.length) return null;
      const covers = this.host.getState?.()?.cottageV2?.prefs?.cityCovers || {};
      const chosenId = covers[rec.key] || covers[rec.name] || "";
      if (chosenId) {
        const found = rec.photos.find((p) => p.id === chosenId);
        if (found) return found;
      }
      return rec.photos[0];
    }

    invalidate() {
      if (!this.map) return;
      window.setTimeout(() => this.map?.invalidateSize(), 40);
      window.setTimeout(() => this.map?.invalidateSize(), 260);
    }

    applyTileLayer(mode) {
      this.layerMode = ["editorial", "satellite"].includes(mode) ? mode : "editorial";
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
      } else {
        // AutoNavi Standard Chinese Vector Roadmap styled via bespoke warm paper / candlelight CSS filter
        window.L.tileLayer("https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}", {
          subdomains: ["1", "2", "3", "4"],
          maxZoom: 18,
          minZoom: 3
        }).addTo(this.tileGroup);
      }

      const lblMap = { editorial: "暖纸", satellite: "卫星" };
      const lbl = document.getElementById("wn-map-layer-lbl");
      if (lbl) lbl.textContent = lblMap[this.layerMode] || "暖纸";
      this.renderData();
    }

    cycleTileLayer() {
      const order = ["editorial", "satellite"];
      const next = order[(order.indexOf(this.layerMode) + 1) % order.length];
      this.applyTileLayer(next);
    }

    cycleCameraView() {
      this.viewCycleIdx = (this.viewCycleIdx + 1) % 2;
      const btn = document.getElementById("wn-map-view-cycle-btn");
      if (this.viewCycleIdx === 0) {
        this.fitTwinCities();
        if (btn) btn.textContent = "双城";
      } else {
        this.fitChina();
        if (btn) btn.textContent = "全国";
      }
    }

    setAlbumFilter(filter) {
      this.albumFilter = ["all", "visited", "want"].includes(filter) ? filter : "all";
      document.querySelectorAll("[data-album-filter]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.albumFilter === this.albumFilter);
      });
      this.renderCityAlbumsGrid();
    }

    setPickMode(active) {
      this.pickMode = Boolean(active);
      const mapEl = this.map?.getContainer();
      if (mapEl) mapEl.classList.toggle("is-pick-mode", this.pickMode);
      const btn = document.getElementById("wn-map-pick-btn");
      if (btn) {
        btn.classList.toggle("is-active", this.pickMode);
        btn.textContent = this.pickMode ? "点地图落点…" : "📍";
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

      const ensure = (rawName, lat, lon, provinceHint = "", defaultStatus = "visited") => {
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
            status: defaultStatus, // home | visited | want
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
        const isPlanned = r.status === "planned";
        const rec = ensure(r.city || r.toCity, r.cityLat, r.cityLon, "", isPlanned ? "want" : "visited");
        if (!rec) continue;
        if (isPlanned) continue;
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

      // Always sort every city album strictly newest -> oldest by capture date (从晚到早)
      for (const rec of map.values()) {
        if (rec.photos.length > 1) {
          if (typeof DATA.sortPhotosNewestFirst === "function") {
            DATA.sortPhotosNewestFirst(rec.photos);
          } else {
            rec.photos.sort((a, b) => String(b.takenDate || "").localeCompare(String(a.takenDate || "")) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
          }
        }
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

    transformGcjFeatureCoords(coords, toWgs84) {
      if (!Array.isArray(coords)) return coords;
      if (typeof coords[0] === "number" && typeof coords[1] === "number") {
        if (!toWgs84) return coords;
        const [lat, lon] = DATA.gcj02ToWgs84(coords[1], coords[0]);
        return [lon, lat];
      }
      return coords.map((c) => this.transformGcjFeatureCoords(c, toWgs84));
    }

    async fetchProvinceCitiesGeo(adcode) {
      if (!adcode) return null;
      if (this.cityGeoCache[adcode]) return this.cityGeoCache[adcode];
      if (this.cityGeoPromises[adcode]) return this.cityGeoPromises[adcode];
      this.cityGeoPromises[adcode] = (async () => {
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const tid = ctrl ? window.setTimeout(() => ctrl.abort(), 5500) : 0;
        try {
          const resp = await fetch(`https://geo.datav.aliyun.com/areas_v3/bound/${adcode}_full.json`, {
            referrerPolicy: "no-referrer",
            mode: "cors",
            signal: ctrl?.signal
          });
          if (resp.ok) {
            const json = await resp.json();
            if (json && Array.isArray(json.features)) {
              this.cityGeoCache[adcode] = json;
              return json;
            }
          }
        } catch {
          // Non-fatal fallback
        } finally {
          if (tid) window.clearTimeout(tid);
          delete this.cityGeoPromises[adcode];
        }
        return null;
      })();
      return this.cityGeoPromises[adcode];
    }

    renderProvinceOverlay() {
      if (!this.map) return;

      const coordKey = this.usesGcj02() ? "gcj02" : "wgs84";
      const isDark = document.body.classList.contains("is-candlelight");
      const isSat = this.layerMode === "satellite";

      // 1) Base 34-province outline ONLY (ultra-subtle hairline, ZERO full-province fill!)
      if (this.provinceGeoRaw) {
        const outlineStyle = () => ({
          color: isDark || isSat ? "rgba(255,235,205,0.16)" : "rgba(130,104,76,0.18)",
          weight: 0.7,
          opacity: 0.42,
          fillColor: "transparent",
          fillOpacity: 0
        });
        if (this.provinceLayer && this.provinceLayerCoordKey === coordKey) {
          this.provinceLayer.setStyle(outlineStyle);
        } else {
          if (this.provinceLayer) {
            this.map.removeLayer(this.provinceLayer);
            this.provinceLayer = null;
          }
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
            style: outlineStyle,
            interactive: false
          }).addTo(this.map);
          if (this.provinceLayer.bringToBack) this.provinceLayer.bringToBack();
        }
      }

      // 2) City-Level Administrative Boundary Highlighting (ONLY visited / home / want cities!)
      this.renderCityBoundariesOverlay();
    }

    async renderCityBoundariesOverlay() {
      if (!this.map) return;
      const token = ++this.cityRenderToken;
      const coordKey = this.usesGcj02() ? "gcj02" : "wgs84";
      const toWgs84 = coordKey === "wgs84";
      const isDark = document.body.classList.contains("is-candlelight");
      const isSat = this.layerMode === "satellite";

      const targetRecords = [...this.cityRecords.values()].filter(
        (rec) => rec && (rec.status === "home" || rec.status === "visited" || rec.status === "want")
      );
      if (!targetRecords.length) {
        if (this.cityBoundaryLayer) {
          this.map.removeLayer(this.cityBoundaryLayer);
          this.cityBoundaryLayer = null;
        }
        return;
      }

      const inferProvinceName = (rec) => {
        const direct = normAdminCity(rec.province || "");
        if (direct && (DIRECT_CITY_PROVINCES.has(direct) || PROVINCE_ADCODE[direct])) return direct;
        const fromName = normAdminCity(rec.name || "");
        if (fromName && DIRECT_CITY_PROVINCES.has(fromName)) return fromName;
        if (this.provinceGeoRaw?.features?.length && Number.isFinite(rec.lat) && Number.isFinite(rec.lon)) {
          const hit = this.provinceGeoRaw.features.find((f) => pointInGeoFeature([rec.lon, rec.lat], f));
          if (hit) return normAdminCity(hit.properties?.name || "");
        }
        return direct;
      };

      // Collect needed province adcodes for non-direct-municipality cities
      const neededAdcodes = new Set();
      for (const rec of targetRecords) {
        const prov = inferProvinceName(rec);
        if (prov && !DIRECT_CITY_PROVINCES.has(prov) && PROVINCE_ADCODE[prov]) {
          neededAdcodes.add(PROVINCE_ADCODE[prov]);
        }
      }
      if (neededAdcodes.size) {
        await Promise.allSettled([...neededAdcodes].map((code) => this.fetchProvinceCitiesGeo(code)));
      }
      if (token !== this.cityRenderToken || !this.map) return;

      const matchedFeatures = [];
      const seenKeys = new Set();

      const addMatch = (feature, rec, isFromDirectProv = false) => {
        const fname = feature.properties?.name || rec.name;
        const key = `${fname}|${rec.status === "want" ? "want" : "lit"}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        const coords = isFromDirectProv
          ? this.transformGeoJsonCoords(feature.geometry.coordinates)
          : this.transformGcjFeatureCoords(feature.geometry.coordinates, toWgs84);
        matchedFeatures.push({
          type: "Feature",
          properties: {
            adminName: fname,
            cityName: rec.name,
            cityKey: rec.key,
            status: rec.status
          },
          geometry: {
            type: feature.geometry.type,
            coordinates: coords
          }
        });
      };

      for (const rec of targetRecords) {
        const prov = inferProvinceName(rec);
        const recNorm = normAdminCity(rec.name);

        // Direct municipalities (北京/上海/天津/重庆/香港/澳门/台湾) -> exact city polygon from local provinceGeoRaw
        if (DIRECT_CITY_PROVINCES.has(prov) || DIRECT_CITY_PROVINCES.has(recNorm)) {
          const targetProv = DIRECT_CITY_PROVINCES.has(recNorm) ? recNorm : prov;
          const pf = (this.provinceGeoRaw?.features || []).find(
            (f) => normAdminCity(f.properties?.name || "") === targetProv
          );
          if (pf) addMatch(pf, rec, true);
          continue;
        }

        const adcode = PROVINCE_ADCODE[prov];
        const provCitiesGeo = adcode ? this.cityGeoCache[adcode] : null;
        if (!provCitiesGeo?.features?.length) continue;

        // 1st priority: normalized administrative name match (e.g., 太原 -> 太原市, 苏州 -> 苏州市)
        let matched = provCitiesGeo.features.find((f) => {
          const fn = normAdminCity(f.properties?.name || "");
          return fn && recNorm && (fn === recNorm || fn.includes(recNorm) || recNorm.includes(fn));
        });

        // 2nd priority: exact GCJ-02 point-in-polygon fallback (handles counties/scenic spots like 平遥 -> 晋中市!)
        if (!matched && Number.isFinite(rec.lat) && Number.isFinite(rec.lon)) {
          const [gLat, gLon] = DATA.wgs84ToGcj02(rec.lat, rec.lon);
          matched = provCitiesGeo.features.find((f) => pointInGeoFeature([gLon, gLat], f));
        }

        if (matched) addMatch(matched, rec, false);
      }

      if (this.cityBoundaryLayer) {
        this.map.removeLayer(this.cityBoundaryLayer);
        this.cityBoundaryLayer = null;
      }
      if (!matchedFeatures.length) return;

      const cityStyle = (feature) => {
        const isWant = feature.properties?.status === "want";
        if (isWant) {
          return {
            color: isDark || isSat ? "#D99286" : "#B85D4B",
            weight: 1.5,
            dashArray: "4 4",
            opacity: 0.72,
            fillColor: "#C87A6D",
            fillOpacity: 0.14
          };
        }
        return {
          color: isDark || isSat ? "#F0BE73" : "#B86545",
          weight: 1.9,
          opacity: 0.9,
          fillColor: isDark || isSat ? "#E8AC5B" : "#D6825C",
          fillOpacity: isSat ? 0.22 : isDark ? 0.28 : 0.27
        };
      };

      this.cityBoundaryLayer = window.L.geoJSON(
        { type: "FeatureCollection", features: matchedFeatures },
        {
          style: cityStyle,
          onEachFeature: (feature, layer) => {
            const p = feature.properties || {};
            const label = p.status === "want"
              ? `♡ ${p.adminName || p.cityName} · 想去清单`
              : `✦ ${p.adminName || p.cityName} · 已点亮`;
            layer.bindTooltip(label, { sticky: true, className: "wn-leaflet-tip" });
            layer.on("click", () => {
              if (p.cityKey && typeof this.selectCity === "function") {
                this.selectCity(p.cityKey, true, true);
              }
            });
          }
        }
      ).addTo(this.map);

      if (this.provinceLayer?.bringToBack) this.provinceLayer.bringToBack();
    }

    renderData() {
      const records = this.buildCityRecords();
      const st = this.host.getState();
      const profile = st.profile;
      const himC = profile?.him || { city: "上海", lat: 31.2304, lon: 121.4737, name: "振国" };
      const herC = profile?.her || { city: "太原", lat: 37.8706, lon: 112.5489, name: "娜娜" };

      // Update Compact Floating Stat Pill
      const litCities = [...records.values()].filter((c) => c.status === "home" || c.status === "visited");
      const litCnProvinces = new Set(litCities.filter((c) => c.region === "cn" && c.province).map((c) => c.province));
      const totalReunionKm = (st.reunions || []).reduce((acc, r) => acc + (Number(r.distanceKm) || 0), 0);
      const displayKm = Math.max(totalReunionKm, profile?.distanceKm || 1089);

      const statPill = document.getElementById("wn-map-stat-pill");
      if (statPill) {
        statPill.textContent = `${litCities.length} 城 · ${litCnProvinces.size}/34 省 · ${displayKm.toLocaleString()}km`;
      }

      // Render Dedicated Per-City Photo Albums Cover Grid
      this.renderCityAlbumsGrid();

      if (!this.map) return;

      this.renderProvinceOverlay();
      this.arcsLayer.clearLayers();
      this.markersLayer.clearLayers();
      if (this.gliderTimer) {
        window.clearInterval(this.gliderTimer);
        this.gliderTimer = 0;
      }
      this.gliderMarker = null;

      // 1. Primary Twin-City Heartline Arc (Shanghai <-> Taiyuan)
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

      // 2. Weighted Reunion Arcs + Animated Upcoming Reunion Train/Flight/Car Journeys!
      this.upcomingVehicles = [];
      const routeBuckets = new Map();
      const upcomingList = [];
      const todayStr = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
      const calcDaysLeft = (ymd) => {
        if (!ymd) return 0;
        const t0 = Date.parse(`${todayStr}T00:00:00Z`);
        const t1 = Date.parse(`${String(ymd).slice(0, 10)}T00:00:00Z`);
        return Number.isFinite(t0) && Number.isFinite(t1) ? Math.round((t1 - t0) / 86400000) : 0;
      };
      for (const r of st.reunions || []) {
        const fromGeo = DATA.lookupCityCoords(r.fromCity) || (r.traveler === "her"
          ? { name: herC.city, lat: herC.lat, lon: herC.lon }
          : { name: himC.city, lat: himC.lat, lon: himC.lon });
        const toGeo =
          r.cityLat !== null && r.cityLat !== undefined && Number.isFinite(Number(r.cityLat))
            ? { name: DATA.normalizeCityName(r.toCity || r.city), lat: Number(r.cityLat), lon: Number(r.cityLon) }
            : DATA.lookupCityCoords(r.toCity || r.city);
        if (r.status === "planned" || r.status === "active") {
          upcomingList.push({ r, fromGeo, toGeo });
        }
        if (r.status === "planned") continue;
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

      // Render glowing animated HSR / Flight / Car journeys for all Planned & Active reunions!
      upcomingList.sort((a, b) => String(a.r.startDate || "9999").localeCompare(String(b.r.startDate || "9999")));
      const transportMeta = (mode) => {
        if (mode === "flight") return { emoji: "✈️", label: "航班" };
        if (mode === "car") return { emoji: "🚗", label: "自驾" };
        if (mode === "ship") return { emoji: "🚢", label: "邮轮" };
        return { emoji: "🚄", label: "高铁" };
      };
      let primaryUpcoming = null;
      let upcomingCoversPrimary = false;

      upcomingList.slice(0, 3).forEach((item, uIdx) => {
        const { r, fromGeo, toGeo } = item;
        if (!toGeo) return;
        const tm = transportMeta(r.transport);
        const destName = DATA.normalizeCityName(toGeo.name || r.toCity || r.city || "目的地");
        const daysLeft = calcDaysLeft(r.startDate);
        const isActiveNow = r.status === "active" || daysLeft <= 0;
        const shortBadge = isActiveNow ? `正在相聚 · ${destName}` : `${daysLeft}天后奔赴${destName}`;

        const legs = [];
        if (r.traveler === "both") {
          if (DATA.normalizeCityName(himC.city) !== destName) {
            legs.push({ from: { name: himC.city, lat: himC.lat, lon: himC.lon }, to: toGeo, curve: 1 });
          }
          if (DATA.normalizeCityName(herC.city) !== destName) {
            legs.push({ from: { name: herC.city, lat: herC.lat, lon: herC.lon }, to: toGeo, curve: -1 });
          }
        } else if (fromGeo && DATA.normalizeCityName(fromGeo.name || r.fromCity) !== destName) {
          legs.push({ from: fromGeo, to: toGeo, curve: 1 });
        }

        if (!primaryUpcoming) {
          primaryUpcoming = { r, tm, destName, daysLeft, isActiveNow, toGeo, fromGeo };
        }

        legs.forEach((leg, lIdx) => {
          const legKey = [DATA.normalizeCityName(leg.from.name), destName].sort().join("⇄");
          if (legKey === primaryKey) upcomingCoversPrimary = true;
          const arc = this.computeGeodesicArc([leg.from.lat, leg.from.lon], [leg.to.lat, leg.to.lon], 54, leg.curve);
          // Warm glowing rose-gold upcoming track
          window.L.polyline(arc, {
            color: "#E8825A",
            weight: 7,
            opacity: 0.24,
            lineCap: "round"
          }).addTo(this.arcsLayer);
          window.L.polyline(arc, {
            color: "#D96643",
            weight: 3,
            opacity: 0.96,
            dashArray: "9 7",
            className: "wn-upcoming-arc-line",
            lineCap: "round"
          })
            .bindTooltip(`${tm.emoji} ${leg.from.name} → ${destName} · ${shortBadge}（点击查看车票）`, {
              sticky: true,
              className: "wn-leaflet-tip"
            })
            .on("click", () => this.host.openReunionDossier?.(r.id))
            .addTo(this.arcsLayer);

          const startIdx = Math.min(arc.length - 2, (uIdx * 11 + lIdx * 15) % Math.max(2, arc.length - 4));
          const showLabel = lIdx === 0;
          const vehIcon = window.L.divIcon({
            className: "wn-map-vehicle-wrap",
            html: `<div class="wn-map-vehicle-pin${isActiveNow ? " is-active" : ""}">
              <span class="wn-map-vehicle-ico">${tm.emoji}</span>
              ${showLabel ? `<span class="wn-map-vehicle-badge">${esc(isActiveNow ? `正在相聚·${destName}` : `${daysLeft}天→${destName}`)}</span>` : ""}
            </div>`,
            iconSize: showLabel ? [126, 28] : [30, 30],
            iconAnchor: showLabel ? [18, 14] : [15, 15]
          });
          const vMarker = window.L.marker(arc[startIdx], { icon: vehIcon, zIndexOffset: 420 }).addTo(this.arcsLayer);
          vMarker.on("click", () => this.host.openReunionDossier?.(r.id));
          this.upcomingVehicles.push({ marker: vMarker, arc, idx: startIdx, pause: 0 });
        });
      });

      // Update floating Quick-Fly Upcoming Reunion pill on the Atlas stage
      const upPill = document.getElementById("wn-map-upcoming-pill");
      if (upPill) {
        if (primaryUpcoming) {
          const { r, tm, destName, daysLeft, isActiveNow, toGeo, fromGeo } = primaryUpcoming;
          upPill.hidden = false;
          upPill.innerHTML = `<span class="wn-up-ico">${tm.emoji}</span><strong>${esc(
            isActiveNow ? `正在相聚 · ${destName}` : `还有 ${daysLeft} 天奔赴${destName}`
          )}</strong><em>查看 ›</em>`;
          upPill.onclick = () => {
            if (this.map && toGeo) {
              const pts = [this.toMapLatLng(toGeo.lat, toGeo.lon)];
              if (fromGeo) pts.push(this.toMapLatLng(fromGeo.lat, fromGeo.lon));
              if (pts.length > 1) {
                this.map.flyToBounds(window.L.latLngBounds(pts).pad(0.32), { duration: 0.75, maxZoom: 7 });
              } else {
                this.map.flyTo(pts[0], 7, { duration: 0.75 });
              }
            }
            this.host.openReunionDossier?.(r.id);
          };
        } else {
          upPill.hidden = true;
          upPill.onclick = null;
        }
      }

      // Animate subtle twin-city star only when an upcoming train/flight isn't already gliding on that exact route
      if (!upcomingCoversPrimary) {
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
      } else {
        this.gliderMarker = null;
        this.gliderArc = null;
      }
      this.startGliderLoop();

      // 3. Render Custom Polaroid-Stack / Home Beacon / Star / Wishlist Markers (honoring custom cityCovers!)
      const tw = st.twinWeather;
      const coverIdsToWarm = [];
      for (const rec of records.values()) {
        const pos = this.toMapLatLng(rec.lat, rec.lon);
        const coverPh = this.resolveCityCoverPhoto(rec);
        if (coverPh?.id) coverIdsToWarm.push(coverPh.id);
        const coverThumb = coverPh ? (this.host.getPhotoThumbSrc?.(coverPh) || coverPh.thumbData || "") : "";
        const coverPidAttr = coverPh?.id ? ` data-thumb-pid="${esc(coverPh.id)}"` : "";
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
              <span class="wn-mpin-core">${coverThumb ? `<img${coverPidAttr} src="${coverThumb}" alt="">` : isHer ? "🌷" : "☕"}</span>
              <span class="wn-mpin-tag"><strong>${esc(rec.name)}</strong><em>${esc(roleTag)}${esc(tempStr)}</em></span>
            </div>`;
          size = [46, 46];
          anchor = [23, 23];
          zOffset = 350;
        } else if (coverThumb) {
          html = `
            <div class="wn-mpin wn-mpin-polaroid${isSelected ? " is-selected" : ""}">
              <div class="wn-mpin-frame">
                <img${coverPidAttr} src="${coverThumb}" alt="${esc(rec.name)}">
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
      if (coverIdsToWarm.length) this.host.warmPhotoThumbnails?.(coverIdsToWarm, true);

      // Refresh open City Album Sheet if currently viewing a city
      const modal = document.getElementById("wn-city-album-modal");
      if (modal && !modal.hidden && this.selectedCityKey && records.has(this.selectedCityKey)) {
        this.renderCityAlbumSheet(records.get(this.selectedCityKey));
      }
    }

    renderCityAlbumsGrid() {
      const grid = document.getElementById("wn-city-albums-grid");
      if (!grid) return;
      const all = [...this.cityRecords.values()].sort((a, b) => {
        const rank = (c) => (c.status === "home" ? 0 : c.status === "visited" ? 1 : 2);
        return rank(a) - rank(b) || b.photos.length - a.photos.length;
      });
      const list = all.filter((c) => {
        if (this.albumFilter === "visited") return c.status === "home" || c.status === "visited";
        if (this.albumFilter === "want") return c.status === "want";
        return true;
      });
      const cntEl = document.getElementById("wn-albums-count");
      if (cntEl) cntEl.textContent = String(list.length);

      const coverIds = [];
      const cardsHtml = list
        .map((c) => {
          const coverPh = this.resolveCityCoverPhoto(c);
          if (coverPh?.id) coverIds.push(coverPh.id);
          const cover = coverPh ? (this.host.getPhotoThumbSrc?.(coverPh) || coverPh.thumbData || "") : "";
          const badge = c.status === "want" ? "♡ 想去" : `${c.photos.length} 张`;
          return `
            <button type="button" class="wn-album-card${cover ? " has-cover" : ""}${c.status === "want" ? " is-want" : ""}" data-open-album="${esc(c.key)}">
              ${
                cover
                  ? `<img class="wn-album-cover" data-thumb-pid="${esc(coverPh.id)}" src="${cover}" alt="${esc(c.name)}" loading="lazy" decoding="async">`
                  : `<div class="wn-album-empty-art">${c.status === "want" ? "♡" : "📍"}</div>`
              }
              <span class="wn-album-badge">${esc(badge)}</span>
              <div class="wn-album-info">
                <strong>${esc(c.name)}</strong>
                ${c.province && c.province !== c.name ? `<small>${esc(c.province)}</small>` : ""}
              </div>
            </button>
          `;
        })
        .join("");
      if (coverIds.length) this.host.warmPhotoThumbnails?.(coverIds, true);

      grid.innerHTML =
        cardsHtml +
        `<button type="button" class="wn-album-card is-add-card" id="wn-album-add-city-btn">
          <span class="wn-album-add-plus">＋</span>
          <strong>点亮新城市</strong>
        </button>`;

      grid.querySelectorAll("[data-open-album]").forEach((btn) => {
        btn.addEventListener("click", () => this.selectCity(btn.dataset.openAlbum, true, true));
      });
      grid.querySelector("#wn-album-add-city-btn")?.addEventListener("click", () => {
        this.host.openAddFootprintModal?.();
      });
    }

    selectCity(cityKey, fly = true, openSheet = true) {
      const rec = this.cityRecords.get(cityKey);
      if (!rec) return;
      if (this.selectedCityKey !== cityKey) {
        this.selectMode = false;
        this.coverPickMode = false;
        this.selectedPhotoIds = new Set();
      }
      this.selectedCityKey = cityKey;
      if (fly && this.map) {
        const target = this.toMapLatLng(rec.lat, rec.lon);
        const curZoom = this.map.getZoom();
        this.map.flyTo(target, Math.max(curZoom, rec.region === "intl" ? 6 : 8), { duration: 0.85, easeLinearity: 0.25 });
      }
      if (openSheet) {
        this.renderCityAlbumSheet(rec);
        this.host.openModal?.("wn-city-album-modal");
      }
    }

    closeCityDossier() {
      this.selectedCityKey = "";
      this.selectMode = false;
      this.selectedPhotoIds = new Set();
      this.coverPickMode = false;
      this.host.closeModal?.("wn-city-album-modal");
    }

    refreshOpenCityAlbum() {
      const modal = document.getElementById("wn-city-album-modal");
      if (!modal || modal.hidden || !this.selectedCityKey) return;
      const rec = this.cityRecords.get(this.selectedCityKey);
      if (rec) this.renderCityAlbumSheet(rec);
    }

    renderCityAlbumSheet(rec) {
      if (!rec) return;
      const titleEl = document.getElementById("wn-ca-title");
      const metaEl = document.getElementById("wn-ca-meta");
      const gridEl = document.getElementById("wn-ca-grid");
      const footEl = document.getElementById("wn-ca-footer");
      const batchBtn = document.getElementById("wn-ca-batch-btn");
      const batchInp = document.getElementById("wn-ca-batch-input");
      const coverPickBtn = document.getElementById("wn-ca-cover-btn");
      const coverBanner = document.getElementById("wn-ca-cover-banner");
      const coverBannerTxt = document.getElementById("wn-ca-cover-banner-txt");
      const coverCancelBtn = document.getElementById("wn-ca-cover-cancel");
      const selectBtn = document.getElementById("wn-ca-select-btn");
      const batchBar = document.getElementById("wn-ca-batch-bar");
      const selectAllBtn = document.getElementById("wn-ca-select-all-btn");
      const countEl = document.getElementById("wn-ca-batch-count");
      const coverBtn = document.getElementById("wn-ca-batch-cover-btn");
      const bindBtn = document.getElementById("wn-ca-batch-bind-btn");
      const delBtn = document.getElementById("wn-ca-batch-del-btn");
      if (!gridEl || !footEl) return;

      const st = this.host.getState?.() || {};
      const reunions = Array.isArray(st.reunions) ? st.reunions : [];
      const reunionMap = new Map(reunions.map((r) => [r.id, r]));
      const activeCoverPh = this.resolveCityCoverPhoto(rec);
      const activeCoverId = activeCoverPh?.id || "";

      if (!this.selectedPhotoIds) this.selectedPhotoIds = new Set();
      // Prune stale IDs if photos were deleted
      const validIds = new Set(rec.photos.map((p) => p.id));
      for (const sid of [...this.selectedPhotoIds]) {
        if (!validIds.has(sid)) this.selectedPhotoIds.delete(sid);
      }
      if (!rec.photos.length) {
        this.selectMode = false;
        this.coverPickMode = false;
        this.selectedPhotoIds.clear();
      }
      if (this.selectMode) this.coverPickMode = false;

      if (titleEl) titleEl.textContent = rec.name;
      if (metaEl) {
        const prov = rec.province && rec.province !== rec.name ? `${rec.province} · ` : "";
        metaEl.textContent = `${prov}${rec.photos.length} 张`;
      }

      const monthNavEl = document.getElementById("wn-ca-month-nav");
      const bodyEl = gridEl.closest(".wn-ca-body");
      const syncGroupSelectBtns = () => {
        gridEl.querySelectorAll("[data-ca-sel-group]").forEach((btn) => {
          const gKey = btn.dataset.caSelGroup;
          const groupPhotos = gridEl.querySelectorAll(`.wn-ca-group[data-ca-group="${gKey}"] [data-ca-photo]`);
          const allOn = groupPhotos.length > 0 && [...groupPhotos].every((p) => this.selectedPhotoIds.has(p.dataset.caPhoto));
          btn.textContent = allOn ? "取消本月" : "选本月";
          btn.classList.toggle("is-all", allOn);
        });
      };

      const syncBatchBarUi = () => {
        const selCount = this.selectedPhotoIds.size;
        const allSelected = rec.photos.length > 0 && selCount === rec.photos.length;
        if (coverPickBtn) {
          coverPickBtn.hidden = rec.photos.length < 2 || Boolean(this.selectMode);
          coverPickBtn.textContent = this.coverPickMode ? "退出选封面" : "换封面";
          coverPickBtn.classList.toggle("is-active", Boolean(this.coverPickMode));
        }
        if (coverBanner) {
          coverBanner.hidden = !this.coverPickMode;
          if (coverBannerTxt) {
            coverBannerTxt.textContent = `★ 轻点下方任意一张照片，立即设为「${rec.name}」相册与地图封面`;
          }
        }
        if (selectBtn) {
          selectBtn.hidden = rec.photos.length === 0 || Boolean(this.coverPickMode);
          selectBtn.textContent = this.selectMode ? "完成" : "管理";
          selectBtn.classList.toggle("is-active", Boolean(this.selectMode));
        }
        if (batchBtn) batchBtn.hidden = Boolean(this.selectMode) || Boolean(this.coverPickMode);
        if (batchBar) batchBar.hidden = !this.selectMode;
        if (selectAllBtn) selectAllBtn.textContent = allSelected ? "取消全选" : "全选";
        if (countEl) countEl.textContent = `已选 ${selCount} 张`;
        if (coverBtn) {
          coverBtn.disabled = selCount !== 1 || Boolean(this.batchDeleting) || Boolean(this.batchBinding);
          coverBtn.title = selCount > 1 ? "请选择 1 张照片作为城市相册封面" : "将选中照片设为该城市相册与地图封面";
        }
        if (bindBtn) {
          bindBtn.disabled = selCount === 0 || Boolean(this.batchDeleting) || Boolean(this.batchBinding);
          bindBtn.textContent = this.batchBinding ? "绑定中…" : selCount > 0 ? `🎫 关联相聚 (${selCount})` : "🎫 关联相聚";
        }
        if (delBtn) {
          delBtn.disabled = selCount === 0 || Boolean(this.batchDeleting) || Boolean(this.batchBinding);
          delBtn.textContent = this.batchDeleting ? "删除中…" : selCount > 0 ? `删除 (${selCount})` : "删除所选";
        }
        syncGroupSelectBtns();
      };

      if (coverBtn) {
        coverBtn.onclick = async () => {
          const ids = [...this.selectedPhotoIds];
          if (ids.length !== 1 || this.batchDeleting || this.batchBinding) return;
          coverBtn.disabled = true;
          try {
            const ok = await this.host.setCityAlbumCover?.(rec.key, ids[0], rec.name);
            if (ok) {
              this.selectedPhotoIds.clear();
              this.selectMode = false;
              const refreshed = this.cityRecords.get(rec.key) || rec;
              this.renderCityAlbumSheet(refreshed);
            }
          } finally {
            syncBatchBarUi();
          }
        };
      }

      if (coverPickBtn) {
        coverPickBtn.onclick = () => {
          this.coverPickMode = !this.coverPickMode;
          if (this.coverPickMode) {
            this.selectMode = false;
            this.selectedPhotoIds.clear();
          }
          this.renderCityAlbumSheet(rec);
        };
      }
      if (coverCancelBtn) {
        coverCancelBtn.onclick = () => {
          this.coverPickMode = false;
          this.renderCityAlbumSheet(rec);
        };
      }

      if (selectBtn) {
        selectBtn.onclick = () => {
          this.selectMode = !this.selectMode;
          if (this.selectMode) this.coverPickMode = false;
          if (!this.selectMode) this.selectedPhotoIds.clear();
          this.renderCityAlbumSheet(rec);
        };
      }

      if (selectAllBtn) {
        selectAllBtn.onclick = () => {
          if (this.selectedPhotoIds.size === rec.photos.length) {
            this.selectedPhotoIds.clear();
          } else {
            rec.photos.forEach((p) => this.selectedPhotoIds.add(p.id));
          }
          gridEl.querySelectorAll("[data-ca-photo]").forEach((btn) => {
            const on = this.selectedPhotoIds.has(btn.dataset.caPhoto);
            btn.classList.toggle("is-selected", on);
            btn.setAttribute("aria-pressed", String(on));
            const badge = btn.querySelector(".wn-ca-check-badge");
            if (badge) badge.textContent = on ? "✓" : "";
          });
          syncBatchBarUi();
        };
      }

      if (bindBtn) {
        bindBtn.onclick = () => {
          const ids = [...this.selectedPhotoIds];
          if (!ids.length || this.batchDeleting || this.batchBinding) return;
          this.host.openBatchBindReunionPicker?.({
            photoIds: ids,
            cityName: rec.name,
            onDone: () => {
              this.selectedPhotoIds.clear();
              this.selectMode = false;
              const refreshed = this.cityRecords.get(rec.key);
              if (refreshed) this.renderCityAlbumSheet(refreshed);
            }
          });
        };
      }

      if (delBtn) {
        delBtn.onclick = async () => {
          const ids = [...this.selectedPhotoIds];
          if (!ids.length || this.batchDeleting) return;
          if (!window.confirm(`确定批量删除选中的 ${ids.length} 张照片吗？删除后也会同步移出云盘备份。`)) return;
          this.batchDeleting = true;
          syncBatchBarUi();
          const statusEl = document.getElementById("wn-ca-upload-status");
          try {
            await this.host.batchDeletePhotos?.(ids, (done, total) => {
              if (statusEl) {
                statusEl.hidden = false;
                statusEl.textContent = `正在批量删除 ${done} / ${total} 张…`;
              }
            });
            this.selectedPhotoIds.clear();
            this.selectMode = false;
          } finally {
            this.batchDeleting = false;
            if (statusEl) {
              statusEl.hidden = true;
              statusEl.textContent = "";
            }
            const refreshed = this.cityRecords.get(rec.key);
            if (refreshed) this.renderCityAlbumSheet(refreshed);
            else this.renderCityAlbumSheet({ ...rec, photos: [] });
          }
        };
      }

      if (batchBtn && batchInp) {
        batchBtn.onclick = () => batchInp.click();
        batchInp.onchange = async (ev) => {
          const files = ev.target.files;
          if (!files || !files.length) return;
          await this.host.batchUploadCityPhotos?.(rec.name, files);
          batchInp.value = "";
        };
      }

      // Render linked Reunions bar inside this City Album (direct jump to Reunion Dossier!)
      const linkedReuCounts = new Map();
      rec.photos.forEach((ph) => {
        if (ph.reunionId && reunionMap.has(ph.reunionId)) {
          linkedReuCounts.set(ph.reunionId, (linkedReuCounts.get(ph.reunionId) || 0) + 1);
        }
      });
      const cityReunions = [...linkedReuCounts.entries()]
        .map(([rid, cnt]) => ({ r: reunionMap.get(rid), cnt }))
        .filter((x) => x.r)
        .sort((a, b) => String(b.r.startDate || "").localeCompare(String(a.r.startDate || "")));
      const linkedStripHtml = cityReunions.length
        ? `<div class="wn-ca-reunion-strip" style="grid-column:1/-1;">
             ${cityReunions
               .map(
                 ({ r, cnt }) => {
                   const base = String(r.title || rec.name || "相聚").trim();
                   const ym = String(r.startDate || "").replace(/[^0-9]/g, "").slice(0, 6);
                   const label = ym.length === 6 && !base.includes(ym) ? `${base}${ym}` : base;
                   return `<button type="button" class="wn-ca-reu-pill" data-ca-open-reu="${esc(r.id)}" title="打开本次相聚卷宗">
                      <span>🎫 ${esc(label)}</span>
                      <b>${cnt}张 ›</b>
                    </button>`;
                 }
               )
               .join("")}
           </div>`
        : "";

      if (rec.photos.length) {
        const years = new Set(rec.photos.map((p) => String(p.takenDate || "").slice(0, 4)).filter(Boolean));
        const multiYear = years.size > 1;
        const resolveThumb = (ph) => this.host.getPhotoThumbSrc?.(ph) || ph.thumbData || "";

        // Group newest-first photos by YYYY-MM for Editorial Sticky Section Headers & Month Jump Scrubber!
        const groupMap = new Map();
        rec.photos.forEach((ph, flatIdx) => {
          const d = String(ph.takenDate || "").slice(0, 10);
          const key = /^\d{4}-\d{2}/.test(d) ? d.slice(0, 7) : "undated";
          if (!groupMap.has(key)) groupMap.set(key, { key, photos: [], minDay: "", maxDay: "", reuTitles: new Set() });
          const g = groupMap.get(key);
          g.photos.push({ ph, flatIdx });
          if (d.length >= 10) {
            if (!g.maxDay || d > g.maxDay) g.maxDay = d;
            if (!g.minDay || d < g.minDay) g.minDay = d;
          }
          const reu = ph.reunionId ? reunionMap.get(ph.reunionId) : null;
          if (reu?.title) g.reuTitles.add(reu.title);
        });
        const groups = [...groupMap.values()];
        const useStickyGroups = groups.length >= 2 || rec.photos.length >= 12;

        const renderPhotoTile = (ph, idx) => {
          const selected = this.selectMode && this.selectedPhotoIds.has(ph.id);
          const isCover = Boolean(activeCoverId && ph.id === activeCoverId);
          const rawDate = String(ph.takenDate || "");
          const dateLabel = useStickyGroups
            ? (rawDate.length >= 10 ? rawDate.slice(5).replace(/-/g, ".") : "")
            : (multiYear && rawDate.length >= 10 ? rawDate.slice(2).replace(/-/g, ".") : rawDate.slice(5));
          const src = resolveThumb(ph);
          const isLocalData = src.startsWith("data:");
          return `
            <button type="button" class="wn-ca-photo${this.selectMode ? " is-selecting" : ""}${this.coverPickMode ? " is-cover-picking" : ""}${selected ? " is-selected" : ""}${isCover ? " is-cover" : ""}" data-ca-photo="${esc(ph.id)}" aria-pressed="${selected ? "true" : "false"}" style="background:${esc(ph.dominantColor || "#E8DFD1")};">
              <img data-thumb-pid="${esc(ph.id)}" src="${src}" alt="${esc(ph.caption || rec.name)}" loading="${idx < 12 || isLocalData ? "eager" : "lazy"}" decoding="${isLocalData ? "sync" : "async"}">
              ${isCover ? `<em class="wn-ca-cover-badge" title="当前城市相册封面">★ 封面</em>` : ""}
              <em class="wn-ca-check-badge" aria-hidden="true">${selected ? "✓" : ""}</em>
              <span>${esc(dateLabel)}</span>
            </button>`;
        };

        const fmtMonthTitle = (key) => {
          if (key === "undated") return "往昔时光";
          const [y, m] = key.split("-");
          return `${y}年${Number(m)}月`;
        };
        const fmtShortPill = (key) => {
          if (key === "undated") return "往昔";
          const [y, m] = key.split("-");
          return multiYear ? `${y.slice(2)}年${Number(m)}月` : `${Number(m)}月`;
        };

        gridEl.classList.toggle("is-grouped", useStickyGroups);
        if (useStickyGroups) {
          gridEl.innerHTML =
            linkedStripHtml +
            groups
              .map((g) => {
                const spanTxt =
                  g.minDay && g.maxDay
                    ? g.minDay === g.maxDay
                      ? g.maxDay.slice(5).replace(/-/g, ".")
                      : `${g.minDay.slice(5).replace(/-/g, ".")} — ${g.maxDay.slice(5).replace(/-/g, ".")}`
                    : "";
                const reuTxt = [...g.reuTitles].slice(0, 1).join("");
                const subParts = [spanTxt, reuTxt].filter(Boolean).join(" · ");
                return `
                  <section class="wn-ca-group" data-ca-group="${esc(g.key)}">
                    <div class="wn-ca-sticky-head">
                      <div class="wn-ca-sticky-left">
                        <strong>${esc(fmtMonthTitle(g.key))}</strong>
                        ${subParts ? `<small>${esc(subParts)}</small>` : ""}
                      </div>
                      <div class="wn-ca-sticky-right">
                        <span class="wn-ca-sticky-cnt">${g.photos.length} 帧</span>
                        ${
                          this.selectMode
                            ? `<button type="button" class="wn-ca-group-sel-btn" data-ca-sel-group="${esc(g.key)}">选本月</button>`
                            : ""
                        }
                      </div>
                    </div>
                    <div class="wn-ca-group-grid">
                      ${g.photos.map(({ ph, flatIdx }) => renderPhotoTile(ph, flatIdx)).join("")}
                    </div>
                  </section>
                `;
              })
              .join("");
        } else {
          gridEl.innerHTML =
            linkedStripHtml +
            rec.photos.map((ph, idx) => renderPhotoTile(ph, idx)).join("");
        }

        // Render compact Month Quick-Jump Scrubber whenever >= 2 year-months exist!
        if (monthNavEl) {
          if (groups.length >= 2) {
            monthNavEl.hidden = false;
            monthNavEl.innerHTML = groups
              .map(
                (g, gi) =>
                  `<button type="button" class="wn-ca-month-pill${gi === 0 ? " is-active" : ""}" data-ca-jump-group="${esc(g.key)}">
                    <span>${esc(fmtShortPill(g.key))}</span><em>${g.photos.length}</em>
                  </button>`
              )
              .join("");

            const setActiveMonthPill = (key) => {
              let activeBtn = null;
              monthNavEl.querySelectorAll("[data-ca-jump-group]").forEach((b) => {
                const on = b.dataset.caJumpGroup === key;
                b.classList.toggle("is-active", on);
                if (on) activeBtn = b;
              });
              if (activeBtn && typeof activeBtn.scrollIntoView === "function") {
                activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
              }
            };

            monthNavEl.querySelectorAll("[data-ca-jump-group]").forEach((btn) => {
              btn.addEventListener("click", () => {
                const gKey = btn.dataset.caJumpGroup;
                const sec = gridEl.querySelector(`.wn-ca-group[data-ca-group="${gKey}"]`);
                if (sec && bodyEl) {
                  const targetTop = Math.max(0, sec.offsetTop - 6);
                  bodyEl.scrollTo({ top: targetTop, behavior: "smooth" });
                }
                setActiveMonthPill(gKey);
              });
            });

            if (bodyEl) {
              let scrollRaf = 0;
              bodyEl.onscroll = () => {
                if (scrollRaf) return;
                scrollRaf = requestAnimationFrame(() => {
                  scrollRaf = 0;
                  const secs = [...gridEl.querySelectorAll(".wn-ca-group")];
                  if (!secs.length) return;
                  const stTop = bodyEl.scrollTop + 26;
                  let curKey = secs[0].dataset.caGroup;
                  for (const s of secs) {
                    if (s.offsetTop <= stTop) curKey = s.dataset.caGroup;
                    else break;
                  }
                  const curActive = monthNavEl.querySelector(".wn-ca-month-pill.is-active")?.dataset?.caJumpGroup;
                  if (curKey && curKey !== curActive) setActiveMonthPill(curKey);
                });
              };
            }
          } else {
            monthNavEl.hidden = true;
            monthNavEl.innerHTML = "";
            if (bodyEl) bodyEl.onscroll = null;
          }
        }

        // Bind one-tap "选本月 / 取消本月" group selectors in manage mode!
        gridEl.querySelectorAll("[data-ca-sel-group]").forEach((btn) => {
          btn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            const gKey = btn.dataset.caSelGroup;
            const tiles = [...gridEl.querySelectorAll(`.wn-ca-group[data-ca-group="${gKey}"] [data-ca-photo]`)];
            const allOn = tiles.length > 0 && tiles.every((t) => this.selectedPhotoIds.has(t.dataset.caPhoto));
            tiles.forEach((t) => {
              const pid = t.dataset.caPhoto;
              if (allOn) this.selectedPhotoIds.delete(pid);
              else this.selectedPhotoIds.add(pid);
              const on = !allOn;
              t.classList.toggle("is-selected", on);
              t.setAttribute("aria-pressed", String(on));
              const badge = t.querySelector(".wn-ca-check-badge");
              if (badge) badge.textContent = on ? "✓" : "";
            });
            syncBatchBarUi();
          });
        });

        // Trigger fast batch pre-hydration for any uncached city album thumbnails!
        this.host.warmPhotoThumbnails?.(rec.photos.map((p) => p.id), true);
        gridEl.querySelectorAll("[data-ca-open-reu]").forEach((btn) => {
          btn.addEventListener("click", () => {
            this.host.openReunionDossier?.(btn.dataset.caOpenReu);
          });
        });
        const cityPhotoList = rec.photos;
        gridEl.querySelectorAll("[data-ca-photo]").forEach((b) => {
          b.addEventListener("click", async () => {
            const pid = b.dataset.caPhoto;
            if (this.coverPickMode) {
              if (this.settingCover) return;
              this.settingCover = true;
              b.style.opacity = "0.72";
              try {
                const ok = await this.host.setCityAlbumCover?.(rec.key, pid, rec.name);
                if (ok) {
                  this.coverPickMode = false;
                  const refreshed = this.cityRecords.get(rec.key) || rec;
                  this.renderCityAlbumSheet(refreshed);
                }
              } finally {
                this.settingCover = false;
                b.style.opacity = "";
              }
              return;
            }
            if (this.selectMode) {
              if (this.selectedPhotoIds.has(pid)) this.selectedPhotoIds.delete(pid);
              else this.selectedPhotoIds.add(pid);
              const on = this.selectedPhotoIds.has(pid);
              b.classList.toggle("is-selected", on);
              b.setAttribute("aria-pressed", String(on));
              const badge = b.querySelector(".wn-ca-check-badge");
              if (badge) badge.textContent = on ? "✓" : "";
              syncBatchBarUi();
              return;
            }
            this.host.openLightboxById?.(pid, cityPhotoList);
          });
        });
      } else {
        gridEl.classList.remove("is-grouped");
        if (monthNavEl) { monthNavEl.hidden = true; monthNavEl.innerHTML = ""; }
        if (bodyEl) bodyEl.onscroll = null;
        gridEl.innerHTML = `
          <div class="wn-ca-empty">
            <p>「${esc(rec.name)}」相册还没有照片</p>
            <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-ca-empty-upload">📷 从相册选照片</button>
          </div>
        `;
        gridEl.querySelector("#wn-ca-empty-upload")?.addEventListener("click", () => batchInp?.click());
      }

      syncBatchBarUi();

      footEl.innerHTML = `
        <div class="wn-md-note-box">
          <input id="wn-md-note-in" type="text" maxlength="200" value="${esc(rec.note || "")}" placeholder="${esc(rec.name)}短记（选填）">
          <button type="button" class="wn-ghost-btn wn-btn-xs" id="wn-md-save-note">保存</button>
        </div>
        <div class="wn-ca-foot-actions">
          ${
            rec.status === "want"
              ? `<button type="button" class="wn-btn-primary wn-btn-xs" id="wn-md-lightup-btn">✦ 标记已抵达</button>`
              : ""
          }
          ${
            rec.manualEntry && rec.status !== "home"
              ? `<button type="button" class="wn-ghost-btn wn-btn-xs is-danger" id="wn-md-remove-btn">移除城市</button>`
              : ""
          }
        </div>
      `;

      footEl.querySelector("#wn-md-save-note")?.addEventListener("click", async () => {
        const note = footEl.querySelector("#wn-md-note-in")?.value?.trim() || "";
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
      footEl.querySelector("#wn-md-lightup-btn")?.addEventListener("click", async () => {
        await this.host.saveFootprintCity?.({
          action: "upsert",
          city: rec.name,
          province: rec.province,
          lat: rec.lat,
          lon: rec.lon,
          status: "visited",
          note: footEl.querySelector("#wn-md-note-in")?.value?.trim() || rec.note
        });
      });
      footEl.querySelector("#wn-md-remove-btn")?.addEventListener("click", async () => {
        if (!window.confirm(`确定移除「${rec.name}」标记吗？`)) return;
        await this.host.saveFootprintCity?.({ action: "delete", city: rec.name });
        this.closeCityDossier();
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
        tourBtn.textContent = "❚❚";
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
      this.selectCity(stop.key, true, false);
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
        tourBtn.textContent = "▶";
      }
      const banner = document.getElementById("wn-map-tour-banner");
      if (banner) banner.hidden = true;
    }
  }

  window.WithNanaMapController = RealFootprintsMapController;
})();
