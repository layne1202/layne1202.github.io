/**
 * Zero-dependency Oceanographer Dot-Matrix World Visitor Map (SVG)
 * Shared by the public academic homepage (/) and private telemetry dashboard (/stats/).
 * Renders crisp land-dot matrix using a single SVG path + 30° ocean graticules +
 * interactive glowing city beacons + Shanghai home anchor.
 */
(function (global) {
  "use strict";

  const VIEW_W = 900;
  const VIEW_H = 420;
  const LON_MIN = -175;
  const LON_MAX = 180;
  const LAT_MIN = -56;
  const LAT_MAX = 78;

  // Accurate simplified Natural Earth coastline polygons [lon, lat]
  const LAND_POLYGONS = [
    // North America & Central America
    [
      [-168, 66], [-162, 70], [-156, 71], [-141, 70], [-130, 70], [-122, 69], [-110, 68],
      [-95, 68], [-82, 65], [-78, 62], [-80, 56], [-92, 57], [-95, 60], [-88, 63], [-78, 62],
      [-65, 60], [-56, 52], [-60, 46], [-66, 44], [-70, 42], [-75, 38], [-80, 32], [-81, 25],
      [-83, 29], [-90, 29], [-97, 26], [-97, 20], [-90, 21], [-87, 21], [-88, 16], [-83, 15],
      [-83, 10], [-78, 8], [-80, 7], [-85, 10], [-92, 14], [-104, 19], [-110, 24], [-114, 31],
      [-117, 33], [-122, 37], [-124, 42], [-124, 48], [-130, 54], [-138, 59], [-150, 60],
      [-160, 56], [-165, 60], [-168, 66]
    ],
    // Baffin & Canadian Arctic Islands
    [[-82, 73], [-70, 72], [-64, 66], [-72, 63], [-80, 68], [-82, 73]],
    [[-120, 74], [-104, 73], [-102, 69], [-116, 69], [-120, 74]],
    // Greenland
    [[-52, 60], [-42, 60], [-36, 66], [-22, 70], [-18, 77], [-32, 82], [-56, 81], [-68, 76], [-56, 70], [-52, 60]],
    // Cuba / Caribbean
    [[-84, 22], [-75, 20], [-76, 22], [-84, 23], [-84, 22]],
    // South America
    [
      [-79, 9], [-75, 11], [-69, 12], [-62, 10], [-52, 4], [-48, 0], [-40, -3], [-35, -6],
      [-35, -10], [-39, -15], [-41, -22], [-48, -26], [-53, -34], [-58, -38], [-65, -42],
      [-67, -50], [-68, -55], [-74, -52], [-74, -44], [-72, -35], [-71, -24], [-71, -18],
      [-77, -12], [-81, -5], [-80, 1], [-78, 5], [-79, 9]
    ],
    // Iceland
    [[-24, 65], [-14, 66], [-14, 63.5], [-23, 63.5], [-24, 65]],
    // UK & Ireland
    [[-6, 50], [1.8, 51.3], [1.5, 53], [-1.5, 55.5], [-3, 58.6], [-6.5, 58], [-5.5, 54], [-6, 50]],
    [[-10.2, 51.8], [-6.2, 52.3], [-6.5, 55.2], [-9.8, 54.5], [-10.2, 51.8]],
    // Continental Europe + Eurasia + India + SE Asia + Korea + Kamchatka
    [
      [-9.5, 37], [-9, 43], [-2, 43.5], [-4.5, 48], [2, 51], [6, 53.5], [8.5, 54], [8.5, 57],
      [10.8, 57.5], [10.5, 54.5], [14, 54], [19, 55], [22, 57], [24, 60], [21, 63], [24, 66],
      [20, 65], [18, 60], [16, 56], [12.5, 56], [10.5, 59.5], [5.2, 59], [5.5, 62.5], [12, 66],
      [18, 70], [28, 71], [32, 69], [41, 67], [44, 66], [54, 68], [66, 70], [72, 73], [86, 74],
      [104, 77], [118, 74], [136, 72], [156, 70], [174, 68], [179, 65], [170, 61], [162, 60],
      [162, 54], [157, 51], [156, 57], [148, 59], [140, 55], [141, 48], [136, 44], [131, 42],
      [129, 35.2], [126, 35], [126.5, 38], [124, 40], [121, 39], [118, 39], [122, 37], [120, 34],
      [122, 31], [121, 28], [118, 24], [114, 22], [108, 21.5], [109, 13], [105, 9], [101, 13.5],
      [100, 8], [103.8, 1.3], [100.5, 5], [98, 12], [96, 16], [92, 22], [88, 22], [85, 19],
      [80, 14], [77.5, 8], [73, 18], [68, 23], [62, 25], [56, 26], [50, 30], [51, 25], [59, 22],
      [54, 17], [44, 13], [40, 20], [35, 29], [34, 31.5], [36, 36.5], [27, 37], [26, 40.5],
      [23, 37.5], [20, 40], [14, 45.5], [16, 41], [18, 40], [15.5, 38], [12, 42], [9, 44.5],
      [5, 43.3], [3, 42], [-1, 37.5], [-5.5, 36], [-9.5, 37]
    ],
    // Africa
    [
      [-17, 15], [-16, 21], [-10, 31], [-5.5, 35.8], [3, 37], [11, 37], [11, 33], [19, 32],
      [25, 32], [32.5, 31.2], [35, 24], [38, 18], [43, 12], [51, 11.5], [46, 3], [41, -2],
      [40, -10], [40, -16], [35, -24], [31, -30], [25, -34], [18.4, -34.3], [15, -26],
      [12, -16], [12, -6], [9, 1], [9, 4], [2, 6.3], [-4, 5], [-11, 6.5], [-16, 11], [-17, 15]
    ],
    // Madagascar
    [[44, -25], [47, -25], [50, -15], [49, -12], [44, -18], [44, -25]],
    // Japan
    [[130.5, 31.5], [134, 33.5], [139.8, 35.5], [141.5, 38.5], [145, 43.5], [141.5, 45], [139.5, 40], [136.5, 37], [131, 34.5], [130.5, 31.5]],
    // Taiwan & Philippines
    [[120.2, 22], [121.9, 25.2], [121.2, 25.2], [120, 22.8], [120.2, 22]],
    [[120, 14], [122.5, 18.5], [123.5, 14], [126, 7], [122, 6.8], [120, 14]],
    // Borneo, Sumatra, Java, New Guinea
    [[109, 1], [116, 6], [119, 1], [116, -3.5], [111, -3], [109, 1]],
    [[95.5, 5.5], [99, 3], [105.5, -5.8], [103.5, -5.8], [97, 2], [95.5, 5.5]],
    [[106, -6.2], [114.5, -8.2], [114, -7], [106, -6.2]],
    [[131, -1.5], [141, -2.5], [150, -10], [145, -8], [135, -5], [131, -1.5]],
    // Australia & Tasmania
    [
      [114, -22], [122, -17], [130, -12], [136, -12], [136, -16], [142, -16], [142.5, -11],
      [146, -18], [153.5, -26], [153, -32], [150, -37.5], [144, -38.5], [138, -35.5],
      [131, -31.8], [124, -33.8], [115, -34.2], [113.5, -26], [114, -22]
    ],
    [[144.8, -41], [148.3, -41], [147, -43.5], [145, -42.5], [144.8, -41]],
    // New Zealand
    [[172.5, -35], [178, -37.5], [175, -41.5], [171, -42.5], [167, -46], [169, -46.5], [174, -41], [174.5, -37], [172.5, -35]]
  ];

  const COUNTRY_NAMES_ZH = {
    CN: "中国", US: "美国", DE: "德国", GB: "英国", FR: "法国", JP: "日本",
    AU: "澳大利亚", CH: "瑞士", NO: "挪威", SG: "新加坡", CA: "加拿大", NL: "荷兰",
    KR: "韩国", HK: "中国香港", TW: "中国台湾", SE: "瑞典", DK: "丹麦", IT: "意大利",
    ES: "西班牙", IN: "印度", BR: "巴西", NZ: "新西兰", FI: "芬兰", BE: "比利时",
    AT: "奥地利", RU: "俄罗斯", IE: "爱尔兰", PT: "葡萄牙", XX: "未知地区"
  };

  function getCountryName(code, lang) {
    const clean = String(code || "XX").toUpperCase();
    if (clean === "XX") return lang === "zh" ? "未知地区" : "Unknown";
    if (lang === "zh" && COUNTRY_NAMES_ZH[clean]) return COUNTRY_NAMES_ZH[clean];
    try {
      if (typeof Intl !== "undefined" && Intl.DisplayNames) {
        const dn = new Intl.DisplayNames([lang === "zh" ? "zh-Hans" : "en"], { type: "region" });
        const name = dn.of(clean);
        if (name) return name;
      }
    } catch (_) {}
    return COUNTRY_NAMES_ZH[clean] || clean;
  }

  function pointInPolygon(lon, lat, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      const intersect = ((yi > lat) !== (yj > lat)) &&
        (lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function isLand(lon, lat) {
    for (let i = 0; i < LAND_POLYGONS.length; i++) {
      if (pointInPolygon(lon, lat, LAND_POLYGONS[i])) return true;
    }
    return false;
  }

  function project(lon, lat) {
    const x = ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * VIEW_W;
    const y = ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * VIEW_H;
    return [x, y];
  }

  let cachedDotPath = null;
  let cachedGraticulePath = null;

  function getDotMatrixPath() {
    if (cachedDotPath) return cachedDotPath;
    const cols = 104;
    const rows = 44;
    const stepLon = (LON_MAX - LON_MIN) / cols;
    const stepLat = (LAT_MAX - LAT_MIN) / rows;
    const parts = [];
    for (let r = 0; r <= rows; r++) {
      const lat = LAT_MAX - r * stepLat;
      for (let c = 0; c <= cols; c++) {
        const lon = LON_MIN + c * stepLon;
        if (isLand(lon, lat)) {
          const [x, y] = project(lon, lat);
          parts.push(`M${x.toFixed(1)},${y.toFixed(1)}h0.01`);
        }
      }
    }
    cachedDotPath = parts.join("");
    return cachedDotPath;
  }

  function getGraticulePath() {
    if (cachedGraticulePath) return cachedGraticulePath;
    const parts = [];
    for (let lon = -150; lon <= 150; lon += 30) {
      const [x1, y1] = project(lon, LAT_MAX);
      const [x2, y2] = project(lon, LAT_MIN);
      parts.push(`M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}`);
    }
    for (let lat = -30; lat <= 60; lat += 30) {
      if (lat === 0) continue;
      const [x1, y1] = project(LON_MIN, lat);
      const [x2, y2] = project(LON_MAX, lat);
      parts.push(`M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}`);
    }
    cachedGraticulePath = parts.join("");
    return cachedGraticulePath;
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * Render interactive dot-matrix world visitor map inside `container`.
   * @param {HTMLElement} container
   * @param {Object} options
   *   - points: Array<{ country, city, lat, lon, visits, uv?, topOrgs? }>
   *   - lang: "en" | "zh"
   *   - mode: "public" | "dashboard"
   *   - showHome: boolean (default true, marks Shanghai / Fudan)
   *   - onSelectCountry: function(countryCode)
   */
  function renderVisitorMap(container, options) {
    if (!container) return;
    const opts = options || {};
    const points = Array.isArray(opts.points) ? opts.points : [];
    const lang = opts.lang === "zh" ? "zh" : "en";
    const mode = opts.mode === "dashboard" ? "dashboard" : "public";
    const showHome = opts.showHome !== false;

    const eqY = project(0, 0)[1].toFixed(1);
    const [homeX, homeY] = project(121.47, 31.23);

    const maxVisits = Math.max(1, ...points.map((p) => Number(p.visits) || 1));

    const markersSvg = points
      .filter((p) => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon)))
      .map((p, idx) => {
        const [x, y] = project(Number(p.lon), Number(p.lat));
        const visits = Number(p.visits) || 1;
        const norm = Math.log2(visits + 1) / Math.log2(maxVisits + 1);
        const rCore = (mode === "dashboard" ? 3.2 : 2.9) + norm * (mode === "dashboard" ? 4.4 : 3.4);
        const rHalo = rCore * 2.25;
        const isTop = idx < 5;
        return `
          <g class="vmap-beacon${isTop ? " is-top" : ""}" data-point-idx="${idx}" tabindex="0" role="button" aria-label="${escapeHtml(p.city || p.country)}">
            <circle class="vmap-halo" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rHalo.toFixed(1)}"></circle>
            <circle class="vmap-core" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rCore.toFixed(1)}"></circle>
          </g>`;
      })
      .join("");

    const homeMarkerSvg = showHome
      ? `<g class="vmap-home" aria-label="Home: Shanghai, Fudan University">
           <circle cx="${homeX.toFixed(1)}" cy="${homeY.toFixed(1)}" r="7.5" class="vmap-home-ring"></circle>
           <circle cx="${homeX.toFixed(1)}" cy="${homeY.toFixed(1)}" r="2.6" class="vmap-home-dot"></circle>
         </g>`
      : "";

    container.innerHTML = `
      <div class="vmap-stage">
        <svg class="vmap-svg" viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${lang === "zh" ? "全球访客分布点阵地图" : "Global visitor dot-matrix map"}">
          <path class="vmap-graticule" d="${getGraticulePath()}"></path>
          <line class="vmap-equator" x1="0" y1="${eqY}" x2="${VIEW_W}" y2="${eqY}"></line>
          <path class="vmap-land-dots" d="${getDotMatrixPath()}"></path>
          ${homeMarkerSvg}
          <g class="vmap-markers">${markersSvg}</g>
        </svg>
        <div class="vmap-tooltip" hidden></div>
      </div>
    `;

    const stage = container.querySelector(".vmap-stage");
    const tooltip = container.querySelector(".vmap-tooltip");
    if (!stage || !tooltip) return;

    function showTip(idx, anchorEl) {
      const p = points[idx];
      if (!p) return;
      const countryName = getCountryName(p.country, lang);
      const cityLine = p.city && p.city !== p.country ? `${p.city}, ${countryName}` : countryName;
      const visitsLabel = lang === "zh"
        ? `${p.visits} 次访问${p.uv ? ` · ${p.uv} 位访客` : ""}`
        : `${p.visits} ${p.visits === 1 ? "visit" : "visits"}${p.uv ? ` · ${p.uv} UV` : ""}`;
      const orgLine = mode === "dashboard" && Array.isArray(p.topOrgs) && p.topOrgs.length
        ? `<div class="vmap-tip-org">${escapeHtml(p.topOrgs[0])}</div>`
        : "";
      tooltip.innerHTML = `<div class="vmap-tip-title">${escapeHtml(cityLine)}</div><div class="vmap-tip-meta">${escapeHtml(visitsLabel)}</div>${orgLine}`;
      tooltip.hidden = false;

      const stageRect = stage.getBoundingClientRect();
      const elRect = anchorEl.getBoundingClientRect();
      const relX = elRect.left - stageRect.left + elRect.width / 2;
      const relY = elRect.top - stageRect.top;
      const clampedX = Math.max(84, Math.min(stageRect.width - 84, relX));
      tooltip.style.left = `${clampedX}px`;
      tooltip.style.top = `${Math.max(12, relY - 10)}px`;
    }

    function hideTip() {
      tooltip.hidden = true;
    }

    stage.querySelectorAll(".vmap-beacon").forEach((node) => {
      const idx = Number(node.getAttribute("data-point-idx"));
      node.addEventListener("mouseenter", () => showTip(idx, node));
      node.addEventListener("focus", () => showTip(idx, node));
      node.addEventListener("mouseleave", hideTip);
      node.addEventListener("blur", hideTip);
      node.addEventListener("click", (ev) => {
        ev.stopPropagation();
        showTip(idx, node);
        if (typeof opts.onSelectCountry === "function" && points[idx]) {
          opts.onSelectCountry(points[idx].country);
        }
      });
    });

    stage.addEventListener("click", hideTip);
  }

  global.VisitorMap = {
    render: renderVisitorMap,
    getCountryName: getCountryName
  };
})(window);
