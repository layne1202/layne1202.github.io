/**
 * Sanctuary Scholar Seal Engine (个人朱砂印章 · 篆刻落款系统)
 * Renders petite, museum-grade Chinese cinnabar seals (SVG for DOM/PDF + HiDPI Canvas for PNG posters),
 * with 4 classical engraving styles (朱文方印 / 白文汉印 / 竖条斋印 / 椭圆闲章), 3 mineral ink shades,
 * custom stamp image upload (with smart white-background removal), and cross-device cloud sync.
 */
(function () {
  "use strict";

  const SEAL_STORAGE_KEY = "study-scholar-seal-v1";
  const $ = (id) => document.getElementById(id);
  const bridge = () => window.StudyDiaryBridge;

  const INK_PALETTES = {
    xiling: {
      id: "xiling",
      name: "西泠朱红",
      light: "#B83326",
      dark: "#E06352",
      paper: "#FCF5EC"
    },
    zhusha: {
      id: "zhusha",
      name: "宫廷朱砂",
      light: "#C93B2B",
      dark: "#EC705E",
      paper: "#FFF7F0"
    },
    chensha: {
      id: "chensha",
      name: "沉砂暗红",
      light: "#942A21",
      dark: "#CC5A4B",
      paper: "#F7EFE6"
    }
  };

  const STYLE_META = {
    zhuhong: { id: "zhuhong", name: "朱文方印", desc: "红框红字 · 清雅透纸" },
    baiwen: { id: "baiwen", name: "白文汉印", desc: "满红朱底 · 古朴醇厚" },
    vertical: { id: "vertical", name: "竖条斋印", desc: "纤细长方 · 藏书雅韵" },
    oval: { id: "oval", name: "椭圆闲章", desc: "引首灵秀 · 轻盈诗意" },
    custom: { id: "custom", name: "自定义印图", desc: "上传专属印章 PNG/JPG" }
  };

  const DEFAULT_SEAL = {
    text: "王振国",
    style: "zhuhong",
    ink: "xiling",
    autoSuffix: true,
    enabled: true,
    blendMultiply: true,
    customImage: ""
  };

  let currentSeal = { ...DEFAULT_SEAL };
  let sealDraft = { ...DEFAULT_SEAL };
  let isComposingSealText = false;
  let cachedCustomImg = null;
  let cachedCustomImgSrc = "";
  let studioInitialized = false;

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalizeSeal(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const text = String(src.text ?? DEFAULT_SEAL.text).replace(/\s+/g, "").slice(0, 6) || DEFAULT_SEAL.text;
    const style = STYLE_META[src.style] ? src.style : DEFAULT_SEAL.style;
    const ink = INK_PALETTES[src.ink] ? src.ink : DEFAULT_SEAL.ink;
    const autoSuffix = src.autoSuffix !== false;
    const enabled = src.enabled !== false;
    const blendMultiply = src.blendMultiply !== false;
    const customImage =
      typeof src.customImage === "string" &&
      /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(src.customImage)
        ? src.customImage
        : "";
    return { text, style, ink, autoSuffix, enabled, blendMultiply, customImage };
  }

  function loadLocalSeal() {
    try {
      const raw = localStorage.getItem(SEAL_STORAGE_KEY);
      if (raw) return normalizeSeal(JSON.parse(raw));
    } catch {}
    return { ...DEFAULT_SEAL };
  }

  function saveLocalSeal(seal) {
    try {
      localStorage.setItem(SEAL_STORAGE_KEY, JSON.stringify(seal));
    } catch {}
  }

  function preloadCustomImage(src) {
    if (!src) {
      cachedCustomImg = null;
      cachedCustomImgSrc = "";
      return;
    }
    if (src === cachedCustomImgSrc && cachedCustomImg) return;
    cachedCustomImgSrc = src;
    const img = new Image();
    img.onload = () => {
      if (cachedCustomImgSrc === src) cachedCustomImg = img;
    };
    img.src = src;
  }

  currentSeal = loadLocalSeal();
  sealDraft = { ...currentSeal };
  preloadCustomImage(currentSeal.customImage);

  /**
   * Computes classical seal inscription characters:
   * - Square styles (`zhuhong`, `baiwen`): 3 chars + `autoSuffix` -> 4 chars (`王振国印`) arranged in traditional 2x2 right-to-left columns!
   * - Vertical/Oval styles: stacked naturally top-to-bottom (`王 / 振 / 国`).
   */
  function resolveSealChars(seal) {
    const s = normalizeSeal(seal);
    const rawChars = Array.from(s.text);
    const isSquare = s.style === "zhuhong" || s.style === "baiwen";
    if (isSquare && rawChars.length === 3 && s.autoSuffix && !rawChars[2].match(/[印章]/)) {
      return [...rawChars, "印"];
    }
    return rawChars.slice(0, isSquare ? 4 : 4);
  }

  function getSealDisplayLabel(seal = currentSeal) {
    const s = normalizeSeal(seal);
    return resolveSealChars(s).join("");
  }

  /**
   * Builds authentic, hand-carved inline SVG markup (zero external filter IDs -> sharp on Retina & PDF print!).
   */
  function buildSealSvg(sealInput = currentSeal) {
    const seal = normalizeSeal(sealInput);
    const chars = resolveSealChars(seal);
    const count = chars.length;
    const fontStack = "'Noto Serif SC', 'Songti SC', 'STSong', 'Kaiti SC', Georgia, serif";

    // Style 4: Custom Uploaded Image
    if (seal.style === "custom" && seal.customImage) {
      const blendCls = seal.blendMultiply ? " is-multiply" : "";
      return `<img class="scholar-seal-img${blendCls}" src="${escapeHtml(seal.customImage)}" alt="${escapeHtml(seal.text)}印章" draggable="false">`;
    }

    // Style 3: Vertical Studio Seal (竖条斋印 — 36x68 aspect ratio, slender & poetic)
    if (seal.style === "vertical") {
      const n = Math.max(1, Math.min(4, count));
      const vbW = 36;
      const vbH = n <= 2 ? 56 : n === 3 ? 72 : 84;
      const fontSize = n <= 2 ? 18 : n === 3 ? 17.5 : 15.5;
      const topPad = 9;
      const step = (vbH - topPad * 2) / n;
      const glyphs = chars
        .slice(0, n)
        .map((ch, i) => {
          const cy = (topPad + step * (i + 0.52)).toFixed(1);
          return `<text x="18" y="${cy}" text-anchor="middle" dominant-baseline="central" font-family="${fontStack}" font-size="${fontSize}" font-weight="700" fill="currentColor" transform="translate(18 ${cy}) scale(0.92 1.04) translate(-18 -${cy})">${escapeHtml(ch)}</text>`;
        })
        .join("");

      return `
        <svg class="scholar-seal-svg is-tall" viewBox="0 0 ${vbW} ${vbH}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect x="2.2" y="2.2" width="${vbW - 4.4}" height="${vbH - 4.4}" rx="4.2" fill="none" stroke="currentColor" stroke-width="2.1"/>
          <rect x="4.8" y="4.8" width="${vbW - 9.6}" height="${vbH - 9.6}" rx="2.4" fill="none" stroke="currentColor" stroke-width="0.65" opacity="0.58"/>
          <circle cx="2.2" cy="${(vbH * 0.28).toFixed(1)}" r="0.9" fill="var(--seal-cut, #FAF5EC)" opacity="0.65"/>
          <circle cx="${vbW - 2.2}" cy="${(vbH * 0.72).toFixed(1)}" r="0.8" fill="var(--seal-cut, #FAF5EC)" opacity="0.6"/>
          ${glyphs}
        </svg>`;
    }

    // Style 4: Petite Oval Idle Seal (椭圆引首闲章 — 40x68 aspect ratio)
    if (seal.style === "oval") {
      const n = Math.max(1, Math.min(4, count));
      const vbW = 40;
      const vbH = n <= 2 ? 56 : n === 3 ? 70 : 80;
      const fontSize = n <= 2 ? 17.5 : n === 3 ? 16.2 : 14;
      const topPad = 11.5;
      const step = (vbH - topPad * 2) / n;
      const glyphs = chars
        .slice(0, n)
        .map((ch, i) => {
          const cy = (topPad + step * (i + 0.52)).toFixed(1);
          return `<text x="20" y="${cy}" text-anchor="middle" dominant-baseline="central" font-family="${fontStack}" font-size="${fontSize}" font-weight="700" fill="currentColor" transform="translate(20 ${cy}) scale(0.9 1.05) translate(-20 -${cy})">${escapeHtml(ch)}</text>`;
        })
        .join("");

      return `
        <svg class="scholar-seal-svg is-tall" viewBox="0 0 ${vbW} ${vbH}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect x="2.4" y="2.4" width="${vbW - 4.8}" height="${vbH - 4.8}" rx="${(vbW - 4.8) / 2}" fill="none" stroke="currentColor" stroke-width="2.1"/>
          <rect x="5" y="5" width="${vbW - 10}" height="${vbH - 10}" rx="${(vbW - 10) / 2}" fill="none" stroke="currentColor" stroke-width="0.6" opacity="0.5"/>
          <circle cx="3.2" cy="${(vbH * 0.42).toFixed(1)}" r="0.85" fill="var(--seal-cut, #FAF5EC)" opacity="0.6"/>
          ${glyphs}
        </svg>`;
    }

    // Square Classical Seals (64x64): Zhuwen (朱文方印) or Baiwen (白文汉印)
    const isBaiwen = seal.style === "baiwen";
    const textFill = isBaiwen ? "var(--seal-paper, #FCF5EC)" : "currentColor";

    // Traditional right-to-left vertical calligraphy coordinates inside 64x64 box
    let slots = [];
    if (count === 1) {
      slots = [{ ch: chars[0], x: 32, y: 32.5, size: 36, sx: 0.94, sy: 1.04 }];
    } else if (count === 2) {
      // Right-to-left horizontal pair (read R -> L)
      slots = [
        { ch: chars[0], x: 45, y: 32.5, size: 25.5, sx: 0.86, sy: 1.14 },
        { ch: chars[1], x: 19, y: 32.5, size: 25.5, sx: 0.86, sy: 1.14 }
      ];
    } else if (count === 3) {
      // 3-char layout without suffix: right column 2 chars (top-right, bottom-right), left column 1 elongated char
      slots = [
        { ch: chars[0], x: 45, y: 20.5, size: 21.5, sx: 0.92, sy: 1.04 },
        { ch: chars[1], x: 45, y: 44, size: 21.5, sx: 0.92, sy: 1.04 },
        { ch: chars[2], x: 19, y: 32.5, size: 24, sx: 0.86, sy: 1.18 }
      ];
    } else {
      // Canonical 4-character scholar seal (王振国印):
      // Right column: chars[0] top-right, chars[1] bottom-right
      // Left column:  chars[2] top-left,  chars[3] bottom-left
      slots = [
        { ch: chars[0], x: 44.8, y: 20.4, size: 21.6, sx: 0.92, sy: 1.06 },
        { ch: chars[1], x: 44.8, y: 44.1, size: 21.6, sx: 0.92, sy: 1.06 },
        { ch: chars[2], x: 19.2, y: 20.4, size: 21.6, sx: 0.92, sy: 1.06 },
        { ch: chars[3], x: 19.2, y: 44.1, size: 21.6, sx: 0.92, sy: 1.06 }
      ];
    }

    const glyphs = slots
      .map(
        (s) =>
          `<text x="${s.x}" y="${s.y}" text-anchor="middle" dominant-baseline="central" font-family="${fontStack}" font-size="${s.size}" font-weight="700" fill="${textFill}" transform="translate(${s.x} ${s.y}) scale(${s.sx} ${s.sy}) translate(-${s.x} -${s.y})">${escapeHtml(s.ch)}</text>`
      )
      .join("");

    if (isBaiwen) {
      // Solid cinnabar Han-dynasty intaglio seal with subtle mineral paper-fiber flecks
      return `
        <svg class="scholar-seal-svg is-square is-baiwen" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect x="2.5" y="2.5" width="59" height="59" rx="6.2" fill="currentColor"/>
          <rect x="5.4" y="5.4" width="53.2" height="53.2" rx="3.8" fill="none" stroke="var(--seal-paper, #FCF5EC)" stroke-width="0.65" opacity="0.24"/>
          ${glyphs}
          <!-- Subtle dry-ink stone-carved micro-flecks -->
          <circle cx="9.2" cy="7.4" r="0.85" fill="var(--seal-paper, #FCF5EC)" opacity="0.45"/>
          <circle cx="57.8" cy="18.6" r="1.0" fill="var(--seal-paper, #FCF5EC)" opacity="0.38"/>
          <circle cx="6.8" cy="49.2" r="0.9" fill="var(--seal-paper, #FCF5EC)" opacity="0.4"/>
          <circle cx="52.4" cy="58.6" r="1.05" fill="var(--seal-paper, #FCF5EC)" opacity="0.46"/>
          <circle cx="32.2" cy="32.4" r="0.7" fill="var(--seal-paper, #FCF5EC)" opacity="0.3"/>
        </svg>`;
    }

    // Default: Zhuwen (朱文方印) — airy, petite, luminous vermilion carved frame with delicate chisel micro-breaks
    return `
      <svg class="scholar-seal-svg is-square is-zhuhong" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="3.2" y="3.2" width="57.6" height="57.6" rx="5.8" fill="none" stroke="currentColor" stroke-width="2.9"/>
        <rect x="6.5" y="6.5" width="51" height="51" rx="3.2" fill="none" stroke="currentColor" stroke-width="0.65" opacity="0.34"/>
        <!-- Whisper-fine antique chisel micro-notches along frame -->
        <circle cx="16.5" cy="3.2" r="1.15" fill="var(--seal-cut, #FAF5EC)" opacity="0.72"/>
        <circle cx="60.8" cy="43.5" r="1.05" fill="var(--seal-cut, #FAF5EC)" opacity="0.68"/>
        <circle cx="3.2" cy="24.0" r="0.95" fill="var(--seal-cut, #FAF5EC)" opacity="0.64"/>
        <circle cx="46.0" cy="60.8" r="1.1" fill="var(--seal-cut, #FAF5EC)" opacity="0.7"/>
        ${glyphs}
      </svg>`;
  }

  /**
   * Generates a complete HTML snippet for stamping the scholar seal anywhere in the Study.
   * sizes: "xs" (22px), "sm" (26px, margin notes), "md" (34px, colophons/book), "lg" (48px, goodnight/studio preview)
   */
  function renderSealHtml(opts = {}) {
    const seal = normalizeSeal(opts.seal || currentSeal);
    if (opts.respectEnabled !== false && !seal.enabled) return "";
    const size = opts.size || "sm";
    const inkPal = INK_PALETTES[seal.ink] || INK_PALETTES.xiling;
    const isFresh = opts.fresh ? " is-fresh-stamp" : "";
    const extraCls = opts.className ? ` ${opts.className}` : "";
    const clickable = opts.clickable ? " is-clickable" : "";
    const label = getSealDisplayLabel(seal);
    const titleText = opts.title || `${label} · 个人朱砂印章`;

    return `
      <span
        class="scholar-seal-stamp is-size-${escapeHtml(size)} is-style-${escapeHtml(seal.style)}${isFresh}${clickable}${extraCls}"
        style="--seal-ink-light:${inkPal.light};--seal-ink-dark:${inkPal.dark};--seal-paper-light:${inkPal.paper};"
        title="${escapeHtml(titleText)}"
        aria-label="${escapeHtml(label)}"
        ${opts.liveSlot ? `data-scholar-seal="${escapeHtml(size)}"` : ""}
      >${buildSealSvg(seal)}</span>
    `.trim();
  }

  /**
   * Draws the exact personalized scholar seal onto any HTML5 Canvas (used in 1080x1350 Poster PNG Studio).
   */
  function drawSealOnCanvas(ctx, centerX, centerY, sizePx = 68, opts = {}) {
    const seal = normalizeSeal(opts.seal || currentSeal);
    if (!seal.enabled) return;
    const inkPal = INK_PALETTES[seal.ink] || INK_PALETTES.xiling;
    const isDarkBg = Boolean(opts.darkBg);
    const inkColor = isDarkBg ? inkPal.dark : inkPal.light;
    const paperColor = opts.paperColor || (isDarkBg ? "#1E1915" : inkPal.paper);
    const tiltRad = ((opts.tiltDeg ?? -3.2) * Math.PI) / 180;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(tiltRad);
    ctx.globalAlpha = opts.alpha ?? 0.88;

    // Custom uploaded image stamp
    if (seal.style === "custom" && seal.customImage) {
      if (cachedCustomImg && cachedCustomImgSrc === seal.customImage) {
        if (seal.blendMultiply && !isDarkBg) ctx.globalCompositeOperation = "multiply";
        const ratio = cachedCustomImg.width / Math.max(1, cachedCustomImg.height);
        const w = ratio >= 1 ? sizePx : sizePx * ratio;
        const h = ratio >= 1 ? sizePx / ratio : sizePx;
        ctx.drawImage(cachedCustomImg, -w / 2, -h / 2, w, h);
        ctx.restore();
        return;
      }
    }

    const chars = resolveSealChars(seal);
    const count = chars.length;
    const fontFamily = '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif';

    if (seal.style === "vertical" || seal.style === "oval") {
      const n = Math.max(1, Math.min(4, count));
      const w = sizePx * 0.56;
      const h = sizePx * (n <= 2 ? 0.88 : n === 3 ? 1.1 : 1.24);
      const r = seal.style === "oval" ? w / 2 : w * 0.14;

      ctx.strokeStyle = inkColor;
      ctx.lineWidth = Math.max(2, sizePx * 0.045);
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, r);
      ctx.stroke();

      ctx.globalAlpha = (opts.alpha ?? 0.88) * 0.55;
      ctx.lineWidth = Math.max(0.8, sizePx * 0.015);
      ctx.beginPath();
      ctx.roundRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, Math.max(2, r - 3));
      ctx.stroke();

      ctx.globalAlpha = opts.alpha ?? 0.88;
      ctx.fillStyle = inkColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const fs = Math.round(sizePx * (n <= 2 ? 0.3 : n === 3 ? 0.27 : 0.23));
      ctx.font = `700 ${fs}px ${fontFamily}`;
      const pad = h * 0.14;
      const step = (h - pad * 2) / n;
      chars.slice(0, n).forEach((ch, i) => {
        const y = -h / 2 + pad + step * (i + 0.52);
        ctx.fillText(ch, 0, y);
      });
      ctx.restore();
      return;
    }

    // Square Zhuwen / Baiwen
    const half = sizePx / 2;
    const r = sizePx * 0.1;
    const isBaiwen = seal.style === "baiwen";

    if (isBaiwen) {
      ctx.fillStyle = inkColor;
      ctx.beginPath();
      ctx.roundRect(-half, -half, sizePx, sizePx, r);
      ctx.fill();
    } else {
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = Math.max(2.2, sizePx * 0.05);
      ctx.beginPath();
      ctx.roundRect(-half, -half, sizePx, sizePx, r);
      ctx.stroke();

      ctx.save();
      ctx.globalAlpha = (opts.alpha ?? 0.88) * 0.34;
      ctx.lineWidth = Math.max(0.8, sizePx * 0.014);
      ctx.beginPath();
      ctx.roundRect(-half + sizePx * 0.06, -half + sizePx * 0.06, sizePx * 0.88, sizePx * 0.88, Math.max(2, r * 0.6));
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = isBaiwen ? paperColor : inkColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const drawGlyph = (ch, nx, ny, fsRatio) => {
      ctx.save();
      ctx.translate(nx * sizePx, ny * sizePx);
      ctx.scale(0.92, 1.05);
      ctx.font = `700 ${Math.round(sizePx * fsRatio)}px ${fontFamily}`;
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    };

    if (count === 1) {
      drawGlyph(chars[0], 0, 0.01, 0.56);
    } else if (count === 2) {
      drawGlyph(chars[0], 0.2, 0.01, 0.4);
      drawGlyph(chars[1], -0.2, 0.01, 0.4);
    } else if (count === 3) {
      drawGlyph(chars[0], 0.2, -0.18, 0.34);
      drawGlyph(chars[1], 0.2, 0.19, 0.34);
      drawGlyph(chars[2], -0.2, 0.01, 0.38);
    } else {
      drawGlyph(chars[0], 0.2, -0.18, 0.34);
      drawGlyph(chars[1], 0.2, 0.19, 0.34);
      drawGlyph(chars[2], -0.2, -0.18, 0.34);
      drawGlyph(chars[3], -0.2, 0.19, 0.34);
    }

    ctx.restore();
  }

  /**
   * Compresses an uploaded seal image onto a crisp 240x240 transparent PNG
   * and gently removes near-white backgrounds when requested so real physical seal scans melt into paper!
   */
  function processCustomSealFile(file, stripWhiteBg = true) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error("未选择印章图片"));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("读取图片失败"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("不支持该图片格式"));
        img.onload = () => {
          const maxDim = 220;
          const ratio = img.width / Math.max(1, img.height);
          const w = ratio >= 1 ? maxDim : Math.max(48, Math.round(maxDim * ratio));
          const h = ratio >= 1 ? Math.max(48, Math.round(maxDim / ratio)) : maxDim;
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          if (stripWhiteBg) {
            try {
              const imgData = ctx.getImageData(0, 0, w, h);
              const d = imgData.data;
              for (let i = 0; i < d.length; i += 4) {
                const r = d[i];
                const g = d[i + 1];
                const b = d[i + 2];
                const a = d[i + 3];
                if (a === 0) continue;
                const minC = Math.min(r, g, b);
                const maxC = Math.max(r, g, b);
                // Knock out neutral bright paper background smoothly while preserving red cinnabar strokes!
                if (minC > 224 && maxC - minC < 26) {
                  d[i + 3] = 0;
                } else if (minC > 198 && maxC - minC < 24) {
                  d[i + 3] = Math.round(a * ((224 - minC) / 26));
                }
              }
              ctx.putImageData(imgData, 0, 0);
            } catch {}
          }

          let out = canvas.toDataURL("image/png");
          if (out.length > 145000) {
            out = canvas.toDataURL("image/webp", 0.86);
          }
          resolve(out);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function refreshAllLiveSeals() {
    document.querySelectorAll("[data-scholar-seal]").forEach((host) => {
      const size = host.dataset.scholarSeal || "sm";
      const respectEnabled = host.dataset.sealForce !== "1";
      const html = renderSealHtml({ size, respectEnabled, liveSlot: false });
      host.innerHTML = html;
      host.hidden = !html;
    });
    renderStudioPreview();
    window.dispatchEvent(new CustomEvent("study:seal-updated", { detail: { ...currentSeal } }));
  }

  async function updateSeal(patch, { persistCloud = true, toastMsg = "" } = {}) {
    currentSeal = normalizeSeal({ ...currentSeal, ...patch });
    preloadCustomImage(currentSeal.customImage);
    saveLocalSeal(currentSeal);
    if (bridge()?.state?.preferences) {
      bridge().state.preferences.scholarSeal = { ...currentSeal };
    }
    refreshAllLiveSeals();

    if (persistCloud && bridge()?.state?.authenticated && bridge()?.apiFetch) {
      const res = await bridge().apiFetch("/preferences", {
        method: "PUT",
        body: JSON.stringify({ scholarSeal: currentSeal })
      });
      if (res?.ok && toastMsg) {
        bridge().showToast?.(toastMsg, 1800);
      } else if (!res?.ok && toastMsg) {
        bridge().showToast?.("已保存至本机（云端稍后同步）", 1800);
      }
    } else if (toastMsg) {
      bridge()?.showToast?.(toastMsg, 1600);
    }
    return { ...currentSeal };
  }

  function syncFromPreferences(prefs) {
    if (prefs && prefs.scholarSeal && typeof prefs.scholarSeal === "object") {
      currentSeal = normalizeSeal(prefs.scholarSeal);
      preloadCustomImage(currentSeal.customImage);
      saveLocalSeal(currentSeal);
    }
    sealDraft = { ...currentSeal };
    syncStudioInputs({ syncTextValue: true });
    refreshAllLiveSeals();
  }

  /* ======================== SETTINGS SEAL STUDIO UI ======================== */
  function renderStudioPreview(previewSeal = sealDraft) {
    const stage = $("seal-studio-preview");
    const miniNote = $("seal-studio-margin-demo");
    if (stage) {
      stage.innerHTML = renderSealHtml({ seal: previewSeal, size: "lg", respectEnabled: false, title: "当前印章预览" });
    }
    if (miniNote) {
      miniNote.innerHTML = `
        <span class="seal-demo-text">「今日眉批」岁寒温茶，万事可期。</span>
        ${renderSealHtml({ seal: previewSeal, size: "sm", respectEnabled: false })}
      `;
    }
  }

  function syncStudioInputs({ syncTextValue = false } = {}) {
    const textInp = $("seal-text-input");
    if (textInp && syncTextValue && !isComposingSealText) {
      if (textInp.value !== sealDraft.text) textInp.value = sealDraft.text;
    }
    const suffixChk = $("seal-auto-suffix");
    if (suffixChk) suffixChk.checked = Boolean(sealDraft.autoSuffix);
    const enabledChk = $("seal-enabled-toggle");
    if (enabledChk) enabledChk.checked = Boolean(sealDraft.enabled);

    document.querySelectorAll("[data-seal-style]").forEach((btn) => {
      const active = btn.dataset.sealStyle === sealDraft.style;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll("[data-seal-ink]").forEach((btn) => {
      const active = btn.dataset.sealInk === sealDraft.ink;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    const clearCustomBtn = $("seal-clear-custom-btn");
    if (clearCustomBtn) clearCustomBtn.hidden = !sealDraft.customImage;
    const customRow = $("seal-custom-status");
    if (customRow) {
      customRow.textContent = sealDraft.customImage
        ? sealDraft.style === "custom"
          ? "当前正使用自定义印章图片"
          : "已上传自定义印章（点击「自定义印图」即可启用）"
        : "支持上传透明 PNG / 印章扫描图（自动去白底融纸）";
    }
    renderStudioPreview(sealDraft);
  }

  function initSealStudio() {
    if (studioInitialized) return;
    studioInitialized = true;
    sealDraft = { ...currentSeal };

    const textInp = $("seal-text-input");
    const suffixChk = $("seal-auto-suffix");
    const enabledChk = $("seal-enabled-toggle");
    const saveBtn = $("seal-save-btn");
    const resetBtn = $("seal-reset-btn");
    const uploadInp = $("seal-upload-input");
    const clearCustomBtn = $("seal-clear-custom-btn");

    const applyDraftTextFromInput = () => {
      if (!textInp) return;
      const clean = textInp.value.replace(/\s+/g, "").slice(0, 6);
      sealDraft = normalizeSeal({
        ...sealDraft,
        text: clean || DEFAULT_SEAL.text,
        style: sealDraft.style === "custom" ? "zhuhong" : sealDraft.style
      });
      syncStudioInputs({ syncTextValue: false });
    };

    textInp?.addEventListener("compositionstart", () => {
      isComposingSealText = true;
    });
    textInp?.addEventListener("compositionend", () => {
      isComposingSealText = false;
      applyDraftTextFromInput();
    });
    // Live instant preview in draft state without overwriting textInp.value or mutating currentSeal mid-typing
    textInp?.addEventListener("input", (ev) => {
      if (ev.isComposing || isComposingSealText) return;
      applyDraftTextFromInput();
    });

    suffixChk?.addEventListener("change", () => {
      sealDraft = normalizeSeal({ ...sealDraft, autoSuffix: suffixChk.checked });
      syncStudioInputs({ syncTextValue: false });
    });

    enabledChk?.addEventListener("change", () => {
      sealDraft = normalizeSeal({ ...sealDraft, enabled: enabledChk.checked });
      updateSeal(
        { enabled: enabledChk.checked },
        { persistCloud: true, toastMsg: enabledChk.checked ? "已开启书房朱砂落印 ✦" : "已暂隐朱砂落印" }
      );
      syncStudioInputs({ syncTextValue: false });
    });

    document.querySelectorAll("[data-seal-style]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextStyle = btn.dataset.sealStyle;
        if (nextStyle === "custom" && !sealDraft.customImage) {
          uploadInp?.click();
          return;
        }
        sealDraft = normalizeSeal({ ...sealDraft, style: nextStyle });
        syncStudioInputs({ syncTextValue: false });
      });
    });

    document.querySelectorAll("[data-seal-ink]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sealDraft = normalizeSeal({ ...sealDraft, ink: btn.dataset.sealInk });
        syncStudioInputs({ syncTextValue: false });
      });
    });

    uploadInp?.addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      ev.target.value = "";
      if (!file) return;
      try {
        const dataUrl = await processCustomSealFile(file, true);
        sealDraft = normalizeSeal({ ...sealDraft, customImage: dataUrl, style: "custom", enabled: true });
        await updateSeal(
          { customImage: dataUrl, style: "custom", enabled: true },
          { persistCloud: true, toastMsg: "已替换为你的专属印章图片并同步云端 ✦" }
        );
        syncStudioInputs({ syncTextValue: false });
      } catch (err) {
        bridge()?.showToast?.(err?.message || "印章图片处理失败", 2200);
      }
    });

    clearCustomBtn?.addEventListener("click", async () => {
      sealDraft = normalizeSeal({ ...sealDraft, customImage: "", style: "zhuhong" });
      await updateSeal(
        { customImage: "", style: "zhuhong" },
        { persistCloud: true, toastMsg: "已移除自定义印图，切回朱文方印" }
      );
      syncStudioInputs({ syncTextValue: false });
    });

    saveBtn?.addEventListener("click", async () => {
      const clean = (textInp?.value || "").replace(/\s+/g, "").slice(0, 6) || DEFAULT_SEAL.text;
      sealDraft = normalizeSeal({ ...sealDraft, text: clean });
      await updateSeal(
        { ...sealDraft },
        { persistCloud: true, toastMsg: `印章「${getSealDisplayLabel(sealDraft)}」已刻印并同步云端 ✦` }
      );
      sealDraft = { ...currentSeal };
      syncStudioInputs({ syncTextValue: true });
    });

    resetBtn?.addEventListener("click", async () => {
      await updateSeal(
        { ...DEFAULT_SEAL },
        { persistCloud: true, toastMsg: "已恢复默认「王振国印」朱文方印 ✦" }
      );
      sealDraft = { ...currentSeal };
      syncStudioInputs({ syncTextValue: true });
    });

    window.addEventListener("study:modal-closed", (ev) => {
      if (ev?.detail?.id === "settings-modal") {
        isComposingSealText = false;
        sealDraft = { ...currentSeal };
        syncStudioInputs({ syncTextValue: true });
      }
    });

    syncStudioInputs({ syncTextValue: true });
    refreshAllLiveSeals();
  }

  window.StudySeal = {
    DEFAULT_SEAL,
    INK_PALETTES,
    STYLE_META,
    getSeal: () => ({ ...currentSeal }),
    getSealDisplayLabel,
    renderSealHtml,
    buildSealSvg,
    drawSealOnCanvas,
    updateSeal,
    syncFromPreferences,
    refreshAllLiveSeals,
    init: initSealStudio
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSealStudio);
  } else {
    initSealStudio();
  }
})();
