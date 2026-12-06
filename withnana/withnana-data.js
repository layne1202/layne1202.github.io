/**
 * With Nana — Shared Atlas, Blind Q&A Prompt Bank, Image Processor,
 * Canvas Postcard / 4-Strip Film Printer & Web Audio Candlelight Ambience
 */
(function () {
  "use strict";

  /* ==================== 1. CITY COORDINATE ATLAS (70+ CITIES) ==================== */
  const CITY_ATLAS = [
    { name: "上海", lat: 31.2304, lon: 121.4737 },
    { name: "太原", lat: 37.8706, lon: 112.5489 },
    { name: "北京", lat: 39.9042, lon: 116.4074 },
    { name: "杭州", lat: 30.2741, lon: 120.1551 },
    { name: "苏州", lat: 31.2989, lon: 120.5853 },
    { name: "南京", lat: 32.0603, lon: 118.7969 },
    { name: "大同", lat: 40.0768, lon: 113.3001 },
    { name: "平遥", lat: 37.1895, lon: 112.1759 },
    { name: "晋中", lat: 37.687, lon: 112.7527 },
    { name: "运城", lat: 35.0263, lon: 111.007 },
    { name: "临汾", lat: 36.088, lon: 111.519 },
    { name: "西安", lat: 34.3416, lon: 108.9398 },
    { name: "天津", lat: 39.0842, lon: 117.2009 },
    { name: "石家庄", lat: 38.0428, lon: 114.5149 },
    { name: "郑州", lat: 34.7466, lon: 113.6253 },
    { name: "洛阳", lat: 34.6197, lon: 112.454 },
    { name: "济南", lat: 36.6512, lon: 117.1201 },
    { name: "青岛", lat: 36.0671, lon: 120.3826 },
    { name: "威海", lat: 37.5131, lon: 122.1204 },
    { name: "烟台", lat: 37.4638, lon: 121.4479 },
    { name: "无锡", lat: 31.4912, lon: 120.3119 },
    { name: "扬州", lat: 32.3942, lon: 119.4129 },
    { name: "宁波", lat: 29.8683, lon: 121.544 },
    { name: "舟山", lat: 30.016, lon: 122.1068 },
    { name: "绍兴", lat: 30.0303, lon: 120.5802 },
    { name: "嘉兴", lat: 30.7468, lon: 120.7555 },
    { name: "合肥", lat: 31.8206, lon: 117.2272 },
    { name: "黄山", lat: 29.7147, lon: 118.3375 },
    { name: "武汉", lat: 30.5928, lon: 114.3055 },
    { name: "长沙", lat: 28.2282, lon: 112.9388 },
    { name: "南昌", lat: 28.682, lon: 115.8579 },
    { name: "景德镇", lat: 29.2688, lon: 117.1784 },
    { name: "福州", lat: 26.0745, lon: 119.2965 },
    { name: "厦门", lat: 24.4798, lon: 118.0894 },
    { name: "泉州", lat: 24.8741, lon: 118.6757 },
    { name: "广州", lat: 23.1291, lon: 113.2644 },
    { name: "深圳", lat: 22.5431, lon: 114.0579 },
    { name: "珠海", lat: 22.271, lon: 113.5767 },
    { name: "香港", lat: 22.3193, lon: 114.1694 },
    { name: "澳门", lat: 22.1987, lon: 113.5439 },
    { name: "台北", lat: 25.033, lon: 121.5654 },
    { name: "三亚", lat: 18.2528, lon: 109.512 },
    { name: "海口", lat: 20.044, lon: 110.1999 },
    { name: "桂林", lat: 25.274, lon: 110.299 },
    { name: "南宁", lat: 22.817, lon: 108.3665 },
    { name: "成都", lat: 30.5728, lon: 104.0668 },
    { name: "重庆", lat: 29.563, lon: 106.5516 },
    { name: "昆明", lat: 24.8801, lon: 102.8329 },
    { name: "大理", lat: 25.6065, lon: 100.2676 },
    { name: "丽江", lat: 26.8721, lon: 100.233 },
    { name: "贵阳", lat: 26.647, lon: 106.6302 },
    { name: "兰州", lat: 36.0611, lon: 103.8343 },
    { name: "敦煌", lat: 40.1421, lon: 94.662 },
    { name: "西宁", lat: 36.6171, lon: 101.7782 },
    { name: "银川", lat: 38.4872, lon: 106.2309 },
    { name: "呼和浩特", lat: 40.8426, lon: 111.7492 },
    { name: "乌鲁木齐", lat: 43.8256, lon: 87.6168 },
    { name: "拉萨", lat: 29.65, lon: 91.1 },
    { name: "大连", lat: 38.914, lon: 121.6147 },
    { name: "沈阳", lat: 41.8057, lon: 123.4315 },
    { name: "长春", lat: 43.8171, lon: 125.3235 },
    { name: "哈尔滨", lat: 45.8038, lon: 126.5349 },
    { name: "长白山", lat: 42.0056, lon: 128.055 },
    { name: "东京", lat: 35.6762, lon: 139.6503 },
    { name: "京都", lat: 35.0116, lon: 135.7681 },
    { name: "大阪", lat: 34.6937, lon: 135.5023 },
    { name: "首尔", lat: 37.5665, lon: 126.978 },
    { name: "新加坡", lat: 1.3521, lon: 103.8198 },
    { name: "巴黎", lat: 48.8566, lon: 2.3522 },
    { name: "伦敦", lat: 51.5074, lon: -0.1278 },
    { name: "苏黎世", lat: 47.3769, lon: 8.5417 }
  ];

  function lookupCityCoords(name) {
    const clean = String(name || "").trim().replace(/[市省]$/, "");
    if (!clean) return null;
    const exact = CITY_ATLAS.find((c) => c.name === clean);
    if (exact) return exact;
    const partial = CITY_ATLAS.find((c) => clean.includes(c.name) || c.name.includes(clean));
    return partial || null;
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const nums = [lat1, lon1, lat2, lon2].map(Number);
    if (nums.some((n) => !Number.isFinite(n))) return 0;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(nums[2] - nums[0]);
    const dLon = toRad(nums[3] - nums[1]);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(nums[0])) * Math.cos(toRad(nums[2])) * Math.sin(dLon / 2) ** 2;
    return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  /* ==================== 2. BLIND Q&A PROMPT LIBRARY ==================== */
  const PROMPT_LIBRARY = [
    { category: "memory", question: "哪一个瞬间，让你突然觉得「幸好身边是这个人」？" },
    { category: "memory", question: "我们一起吃过最难忘的一顿饭是在哪里、吃了什么？" },
    { category: "memory", question: "每次相聚分别在车站/机场时，你心里最想说却没说出口的话是什么？" },
    { category: "memory", question: "你手机里舍不得删的一张我的抓拍是什么样子的？" },
    { category: "memory", question: "刚认识那会儿，我对你的第一印象和现在反差最大的地方是什么？" },
    { category: "daily", question: "如果现在能瞬间传送到我身边 30 分钟，你最想拉我干嘛？" },
    { category: "daily", question: "今天发生的一件很小但让你嘴角上扬的事是什么？" },
    { category: "daily", question: "异地时收到我的哪一种消息或举动，会最让你有安全感？" },
    { category: "daily", question: "你觉得我最近哪个小习惯特别可爱，或者有点笨笨的？" },
    { category: "daily", question: "下雨的傍晚，你最想和我一起在窗边听哪首歌？" },
    { category: "deep", question: "你理想中我们结束异地后，最普通的周六一天会怎么度过？" },
    { category: "deep", question: "当你感到很累或委屈的时候，你更希望我直接抱抱倾听，还是帮你一起想办法？" },
    { category: "deep", question: "在一起之后，你觉得自己身上哪一点因为对方变得更柔软或更勇敢了？" },
    { category: "deep", question: "有没有一件你一直想感谢我、却觉得太肉麻没正式说过的事？" },
    { category: "future", question: "以后我们布置自己的小家，你最想留出一个怎样的角落？" },
    { category: "future", question: "最想在哪个季节、拉着我去哪一座还没一起去过的城市？" },
    { category: "future", question: "如果 5 年后的今天我们翻开这个网站，你最想对那时候的我们说什么？" },
    { category: "future", question: "今年剩下的日子里，你最期待我们一起完成哪一件小事？" },
    { category: "playful", question: "如果把我们俩的恋爱拍成一部电影，你会给它起什么片名？" },
    { category: "playful", question: "如果只能用一种食物和一种天气来形容我，你会选什么？" },
    { category: "playful", question: "下一次见面，你想先去吃一顿大餐、逛夜景，还是先安安静静牵手压马路？" },
    { category: "playful", question: "你觉得我们俩谁更嘴硬、谁更容易先笑场？" }
  ];

  /* ==================== 3. CLIENT WEBP IMAGE PROCESSOR & COLOR EXTRACTOR ==================== */
  function extractDominantColor(ctx, w, h) {
    try {
      const sampleW = Math.min(48, w);
      const sampleH = Math.min(48, h);
      const tmp = document.createElement("canvas");
      tmp.width = sampleW;
      tmp.height = sampleH;
      const tctx = tmp.getContext("2d");
      tctx.drawImage(ctx.canvas, 0, 0, sampleW, sampleH);
      const data = tctx.getImageData(0, 0, sampleW, sampleH).data;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let wSum = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const sat = max ? (max - min) / max : 0;
        const lum = (r + g + b) / 3;
        // Favor warm/saturated midtones over flat blown-out highlights or pure black shadows
        const weight = 0.25 + sat * 1.8 + (lum > 35 && lum < 235 ? 0.5 : 0.05);
        rSum += r * weight;
        gSum += g * weight;
        bSum += b * weight;
        wSum += weight;
      }
      if (!wSum) return "#C59A5B";
      const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
      return `#${toHex(rSum / wSum)}${toHex(gSum / wSum)}${toHex(bSum / wSum)}`.toUpperCase();
    } catch {
      return "#C59A5B";
    }
  }

  function processUploadedPhoto(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type?.startsWith("image/")) {
        reject(new Error("请选择图片文件"));
        return;
      }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          URL.revokeObjectURL(url);
          const origW = img.naturalWidth || img.width || 800;
          const origH = img.naturalHeight || img.height || 600;

          const makeCanvas = (maxSide) => {
            const scale = Math.min(1, maxSide / Math.max(origW, origH));
            const w = Math.max(1, Math.round(origW * scale));
            const h = Math.max(1, Math.round(origH * scale));
            const cv = document.createElement("canvas");
            cv.width = w;
            cv.height = h;
            const c = cv.getContext("2d");
            c.imageSmoothingEnabled = true;
            c.imageSmoothingQuality = "high";
            c.drawImage(img, 0, 0, w, h);
            return { cv, c, w, h };
          };

          const full = makeCanvas(1360);
          let imageData = full.cv.toDataURL("image/webp", 0.84);
          if (imageData.length > 740_000) {
            imageData = full.cv.toDataURL("image/webp", 0.70);
          }
          if (!imageData.startsWith("data:image/webp")) {
            imageData = full.cv.toDataURL("image/jpeg", 0.82);
          }

          const thumb = makeCanvas(520);
          let thumbData = thumb.cv.toDataURL("image/webp", 0.78);
          if (!thumbData.startsWith("data:image/webp")) {
            thumbData = thumb.cv.toDataURL("image/jpeg", 0.76);
          }

          const dominantColor = extractDominantColor(thumb.c, thumb.w, thumb.h);
          let takenDate = "";
          if (file.lastModified && Number.isFinite(file.lastModified)) {
            const d = new Date(file.lastModified + 8 * 3600 * 1000);
            if (d.getUTCFullYear() >= 2015 && d.getUTCFullYear() <= 2099) {
              takenDate = d.toISOString().slice(0, 10);
            }
          }

          resolve({
            imageData,
            thumbData,
            width: full.w,
            height: full.h,
            dominantColor,
            takenDate
          });
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("无法读取该图片，请换一张重试"));
      };
      img.src = url;
    });
  }

  /* ==================== 4. CANVAS POSTCARD & 4-STRIP FILM PRINTER ==================== */
  function loadImageEl(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function drawCoverImage(ctx, img, x, y, w, h, filterCss) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    if (filterCss && filterCss !== "none") ctx.filter = filterCss;
    const ir = img.width / Math.max(1, img.height);
    const br = w / Math.max(1, h);
    let dw = w;
    let dh = h;
    let dx = x;
    let dy = y;
    if (ir > br) {
      dw = h * ir;
      dx = x - (dw - w) / 2;
    } else {
      dh = w / ir;
      dy = y - (dh - h) / 2;
    }
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  }

  const LUT_CANVAS_MAP = {
    original: "none",
    fuji: "contrast(1.04) saturate(1.12) sepia(0.08) hue-rotate(-5deg)",
    kodak: "contrast(1.06) saturate(1.15) sepia(0.18) brightness(1.02)",
    hk: "contrast(1.08) saturate(0.92) sepia(0.14) hue-rotate(-10deg) brightness(0.97)",
    cream: "contrast(0.94) saturate(0.92) sepia(0.12) brightness(1.06)",
    mono: "grayscale(1) contrast(1.12) brightness(1.02)"
  };

  async function renderPostcardCanvas(canvas, { mode = "single", theme = "ivory", photos = [], quote = "", profile = null, togetherDays = null }) {
    if (!canvas) return;
    const isDark = theme === "walnut";
    const bgCol = isDark ? "#191512" : "#FAF5EB";
    const frameCol = isDark ? "#241E19" : "#FFFDF8";
    const inkCol = isDark ? "#F5EBD9" : "#2D231B";
    const mutedCol = isDark ? "#B4A28E" : "#827263";
    const goldCol = isDark ? "#DFAC69" : "#B68243";
    const lineCol = isDark ? "rgba(255,232,198,0.16)" : "rgba(164,132,96,0.28)";

    if (mode === "strip4") {
      canvas.width = 760;
      canvas.height = 1780;
    } else {
      canvas.width = 960;
      canvas.height = 1240;
    }
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = bgCol;
    ctx.fillRect(0, 0, W, H);

    // Subtle museum outer hairline
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 26, W - 52, H - 52);

    const himName = profile?.him?.name || "振国";
    const herName = profile?.her?.name || "娜娜";
    const routeText = `${profile?.him?.city || "上海"} ⇄ ${profile?.her?.city || "太原"}`;

    if (mode === "strip4") {
      // Sprocket holes along both vertical edges (35mm cinema strip!)
      ctx.fillStyle = isDark ? "#0D0A08" : "#E8DFCF";
      for (let sy = 70; sy < H - 180; sy += 58) {
        ctx.beginPath();
        ctx.roundRect(42, sy, 24, 34, 6);
        ctx.roundRect(W - 66, sy, 24, 34, 6);
        ctx.fill();
      }
      ctx.fillStyle = goldCol;
      ctx.font = '600 18px "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.fillText(`WITH NANA · 35MM ARCHIVE · ${routeText}`, W / 2, 68);

      const picks = photos.slice(0, 4);
      const slotW = W - 184;
      const slotH = 354;
      for (let i = 0; i < 4; i++) {
        const y = 96 + i * (slotH + 28);
        ctx.fillStyle = frameCol;
        ctx.fillRect(92, y, slotW, slotH);
        const p = picks[i];
        if (p && (p.imageData || p.thumbData)) {
          try {
            const img = await loadImageEl(p.imageData || p.thumbData);
            drawCoverImage(ctx, img, 92, y, slotW, slotH, LUT_CANVAS_MAP[p.filterStyle] || "none");
          } catch {}
          ctx.fillStyle = goldCol;
          ctx.font = '600 14px "Courier New", monospace';
          ctx.textAlign = "left";
          ctx.fillText(`0${i + 1}A  ${p.takenDate || ""}  ${p.city || ""}`, 96, y + slotH + 19);
        } else {
          ctx.fillStyle = mutedCol;
          ctx.font = '500 20px "Noto Serif SC", serif';
          ctx.textAlign = "center";
          ctx.fillText(`待选第 ${i + 1} 帧`, W / 2, y + slotH / 2);
        }
      }
      ctx.fillStyle = inkCol;
      ctx.font = '600 28px "Noto Serif SC", Georgia, serif';
      ctx.textAlign = "center";
      ctx.fillText(quote || "山海虽远，每次奔赴都值得", W / 2, H - 102);
      ctx.fillStyle = mutedCol;
      ctx.font = '500 18px "Noto Serif SC", Georgia, serif';
      ctx.fillText(
        `${himName} & ${herName}${togetherDays ? ` · 在一起第 ${togetherDays} 天` : ""}`,
        W / 2,
        H - 58
      );
      return;
    }

    // Single Museum Postcard Layout
    const p = photos[0] || null;
    const padX = 76;
    const padY = 82;
    const imgW = W - padX * 2;
    const imgH = 760;

    ctx.fillStyle = frameCol;
    ctx.fillRect(padX - 16, padY - 16, imgW + 32, imgH + 32);
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(padX - 16, padY - 16, imgW + 32, imgH + 32);

    if (p && (p.imageData || p.thumbData)) {
      try {
        const img = await loadImageEl(p.imageData || p.thumbData);
        drawCoverImage(ctx, img, padX, padY, imgW, imgH, LUT_CANVAS_MAP[p.filterStyle] || "none");
      } catch {}
    } else {
      ctx.fillStyle = mutedCol;
      ctx.font = '500 26px "Noto Serif SC", serif';
      ctx.textAlign = "center";
      ctx.fillText("请先在右侧选择一张照片", W / 2, padY + imgH / 2);
    }

    // Museum Typography Foot
    ctx.textAlign = "left";
    ctx.fillStyle = goldCol;
    ctx.font = '600 18px "Courier New", monospace';
    const metaLine = `${p?.takenDate || ""}  ·  ${p?.city || routeText}${togetherDays ? `  ·  DAY ${togetherDays}` : ""}`;
    ctx.fillText(metaLine.trim(), padX, padY + imgH + 68);

    ctx.fillStyle = inkCol;
    ctx.font = '600 34px "Noto Serif SC", Georgia, serif';
    const displayQuote = quote || p?.caption || p?.title || "山海虽远，每次奔赴都值得";
    ctx.fillText(displayQuote.slice(0, 26), padX, padY + imgH + 124);

    const subNote = p?.backNoteHim || p?.backNoteHer || "";
    if (subNote) {
      ctx.fillStyle = mutedCol;
      ctx.font = '400 21px "Noto Serif SC", Georgia, serif';
      ctx.fillText(`“${subNote.slice(0, 38)}${subNote.length > 38 ? "…" : ""}”`, padX, padY + imgH + 170);
    }

    // Bottom Postmark Seal
    ctx.strokeStyle = lineCol;
    ctx.beginPath();
    ctx.moveTo(padX, H - 104);
    ctx.lineTo(W - padX, H - 104);
    ctx.stroke();

    ctx.fillStyle = mutedCol;
    ctx.font = '500 18px "Noto Serif SC", Georgia, serif';
    ctx.fillText(`WITH NANA · ${himName} & ${herName}`, padX, H - 64);
    ctx.textAlign = "right";
    ctx.fillStyle = goldCol;
    ctx.fillText(routeText, W - padX, H - 64);
  }

  /* ==================== 5. INTERACTIVE CHINA + WORLD ROUTE MAP RENDERER ==================== */
  // Stylized minimalist mainland China silhouette path (lon 73..136, lat 18..54 projected into 820x440)
  function projectChinaLonLat(lat, lon) {
    const minLon = 73;
    const maxLon = 136;
    const minLat = 17.5;
    const maxLat = 53.8;
    const x = 60 + ((Math.max(minLon, Math.min(maxLon, lon)) - minLon) / (maxLon - minLon)) * 700;
    const y = 404 - ((Math.max(minLat, Math.min(maxLat, lat)) - minLat) / (maxLat - minLat)) * 364;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  }

  const CHINA_OUTLINE_PTS = [
    [49.2, 87.6], [47.5, 90.8], [44.2, 95.8], [42.5, 101.2], [43.8, 108.5], [45.0, 114.2],
    [49.5, 117.5], [53.2, 123.5], [48.2, 134.8], [42.8, 130.5], [40.0, 124.2], [38.9, 121.5],
    [40.2, 119.8], [38.5, 117.8], [37.5, 122.4], [35.5, 119.6], [31.2, 121.9], [28.0, 121.2],
    [24.5, 118.4], [22.2, 114.2], [20.3, 110.2], [21.5, 108.2], [22.4, 103.5], [21.6, 100.2],
    [25.2, 97.6], [28.2, 96.5], [27.8, 88.8], [30.2, 81.2], [35.4, 77.6], [39.6, 74.2],
    [44.5, 79.8], [47.2, 83.2]
  ];

  function renderFootprintSvg(svgEl, { profile, reunions = [], photos = [], onCityClick }) {
    if (!svgEl) return;
    const outlineD =
      CHINA_OUTLINE_PTS.map(([lat, lon], idx) => {
        const pt = projectChinaLonLat(lat, lon);
        return `${idx === 0 ? "M" : "L"}${pt.x} ${pt.y}`;
      }).join(" ") + " Z";

    const cityMap = new Map();
    const touchCity = (name, lat, lon, kind) => {
      const clean = String(name || "").trim();
      if (!clean) return;
      const fallback = lookupCityCoords(clean);
      const rLat = Number.isFinite(Number(lat)) ? Number(lat) : fallback?.lat;
      const rLon = Number.isFinite(Number(lon)) ? Number(lon) : fallback?.lon;
      if (!Number.isFinite(rLat) || !Number.isFinite(rLon)) return;
      if (!cityMap.has(clean)) {
        cityMap.set(clean, { name: clean, lat: rLat, lon: rLon, photos: 0, reunions: 0, isHome: false });
      }
      const rec = cityMap.get(clean);
      if (kind === "home") rec.isHome = true;
      if (kind === "photo") rec.photos += 1;
      if (kind === "reunion") rec.reunions += 1;
    };

    const himC = profile?.him || { city: "上海", lat: 31.2304, lon: 121.4737 };
    const herC = profile?.her || { city: "太原", lat: 37.8706, lon: 112.5489 };
    touchCity(himC.city, himC.lat, himC.lon, "home");
    touchCity(herC.city, herC.lat, herC.lon, "home");

    const routes = [];
    routes.push({
      from: projectChinaLonLat(himC.lat, himC.lon),
      to: projectChinaLonLat(herC.lat, herC.lon),
      isPrimary: true
    });

    for (const r of reunions) {
      touchCity(r.city, r.cityLat, r.cityLon, "reunion");
      const fromGeo = lookupCityCoords(r.fromCity) || { lat: himC.lat, lon: himC.lon };
      const toGeo = (Number.isFinite(Number(r.cityLat)) && Number.isFinite(Number(r.cityLon)))
        ? { lat: r.cityLat, lon: r.cityLon }
        : lookupCityCoords(r.toCity || r.city);
      if (fromGeo && toGeo) {
        routes.push({
          from: projectChinaLonLat(fromGeo.lat, fromGeo.lon),
          to: projectChinaLonLat(toGeo.lat, toGeo.lon),
          isPrimary: false
        });
      }
    }
    for (const p of photos) {
      if (p.city) touchCity(p.city, p.cityLat, p.cityLon, "photo");
    }

    const gridLines = [];
    for (let gx = 120; gx <= 720; gx += 120) {
      gridLines.push(`<line x1="${gx}" y1="24" x2="${gx}" y2="416" stroke="currentColor" stroke-opacity="0.06" stroke-dasharray="3 6"/>`);
    }
    for (let gy = 80; gy <= 380; gy += 75) {
      gridLines.push(`<line x1="40" y1="${gy}" x2="780" y2="${gy}" stroke="currentColor" stroke-opacity="0.06" stroke-dasharray="3 6"/>`);
    }

    const routePaths = routes
      .map((rt) => {
        const mx = (rt.from.x + rt.to.x) / 2;
        const my = Math.min(rt.from.y, rt.to.y) - (rt.isPrimary ? 46 : 32);
        return `<path d="M ${rt.from.x} ${rt.from.y} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${rt.to.x} ${rt.to.y}" fill="none" stroke="${rt.isPrimary ? "#C06558" : "#C59A5B"}" stroke-width="${rt.isPrimary ? 2.4 : 1.5}" stroke-dasharray="${rt.isPrimary ? "6 5" : "3 5"}" stroke-opacity="${rt.isPrimary ? 0.85 : 0.52}" stroke-linecap="round"/>`;
      })
      .join("");

    const nodes = [...cityMap.values()];
    const nodeEls = nodes
      .map((c) => {
        const pt = projectChinaLonLat(c.lat, c.lon);
        const r = c.isHome ? 6.5 : Math.min(9, 4.5 + (c.photos + c.reunions) * 0.45);
        const col = c.name === herC.city ? "#C06558" : c.name === himC.city ? "#567B8C" : "#C59A5B";
        return `
          <g class="wn-map-node" data-map-city="${c.name.replace(/"/g, "&quot;")}" style="cursor:pointer">
            <circle cx="${pt.x}" cy="${pt.y}" r="${(r * 2.2).toFixed(1)}" fill="${col}" fill-opacity="0.16"/>
            <circle cx="${pt.x}" cy="${pt.y}" r="${r.toFixed(1)}" fill="${col}" stroke="#FFFDF9" stroke-width="1.6"/>
            <text x="${pt.x}" y="${pt.y - r - 6}" text-anchor="middle" font-family="'Noto Serif SC', serif" font-size="12" font-weight="600" fill="currentColor">${c.name}</text>
          </g>
        `;
      })
      .join("");

    svgEl.innerHTML = `
      ${gridLines.join("")}
      <path d="${outlineD}" fill="rgba(182, 130, 67, 0.08)" stroke="rgba(182, 130, 67, 0.34)" stroke-width="1.4" stroke-linejoin="round"/>
      ${routePaths}
      ${nodeEls}
    `;

    svgEl.querySelectorAll("[data-map-city]").forEach((g) => {
      g.addEventListener("click", () => {
        if (typeof onCityClick === "function") onCityClick(g.getAttribute("data-map-city"));
      });
    });

    return nodes;
  }

  /* ==================== 6. ZERO-DEPENDENCY CANDLELIGHT AMBIENT AUDIO ==================== */
  const CinemaAudio = {
    ctx: null,
    gain: null,
    node: null,
    playing: false,
    toggle() {
      if (this.playing) {
        this.stop();
        return false;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        if (!this.ctx) this.ctx = new AC();
        if (this.ctx.state === "suspended") this.ctx.resume();
        const sr = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, sr * 3, sr);
        const ch = buf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < ch.length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.950 * b2 + white * 0.048;
          ch[i] = (b0 + b1 + b2) * 0.16;
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 620;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.24, this.ctx.currentTime + 1.2);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        src.start();
        this.node = src;
        this.gain = gain;
        this.playing = true;
        return true;
      } catch {
        return false;
      }
    },
    stop() {
      try {
        if (this.gain && this.ctx) {
          this.gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.35);
        }
        const n = this.node;
        window.setTimeout(() => { try { n?.stop?.(); } catch {} }, 380);
      } catch {}
      this.node = null;
      this.playing = false;
    }
  };

  window.WithNanaData = {
    CITY_ATLAS,
    PROMPT_LIBRARY,
    lookupCityCoords,
    haversineKm,
    processUploadedPhoto,
    renderPostcardCanvas,
    renderFootprintSvg,
    CinemaAudio
  };
})();
