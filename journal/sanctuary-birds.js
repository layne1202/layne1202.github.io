/* ============================================================================
   SANCTUARY BIRDS v3 — 书房生态观鸟系统 · 56 种风物飞羽 · 双鸟嬉戏 · 飞鸽传书
   - 56 ecologically & geographically curated watercolor species across all 12 window scenes
   - Strict daily 2-species Beijing-date visitor cap (unlimited visits per species)
   - Organic arrival cadence (6s–5min random, plus quiet-breeze option unless millet scattered)
   - Zero-flash-cut C1-continuous Hermite flight physics & zero window-afterimage rendering
   - Up to 2 simultaneous indoor birds with 4 social interactions (chase / snuggle / share millet / duet)
   - Varied window-close departures (4 exit directions + optional brief lingering stay)
   - Page-scroll startle for birds perched on scrollable main-page cards (fixed sill/desk safe)
   - Physics-scattered organic millet clusters with gravity bounce & 5 grain hues
   - Carrier Pigeon Letters (飞鸽传书): 108 handcrafted letters, max 1 opened per Beijing day
   ============================================================================ */
(function () {
  "use strict";

  const JOURNAL_STORAGE_KEY = "study-bird-journal-v1";
  const MAX_INDOOR_BIRDS = 2;
  const MAX_DAILY_SPECIES = 2;
  const REDUCED_MOTION = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || false;

  const dataApi = window.StudyBirdsData || { SCENE_REGIONS: {}, SPECIES_CATALOG: [], SPECIES_MAP: {} };
  const SPECIES_CATALOG = dataApi.SPECIES_CATALOG || [];
  const SPECIES_MAP = dataApi.SPECIES_MAP || {};
  const SCENE_REGIONS = dataApi.SCENE_REGIONS || {};

  // Backward-compatible ID alias map so existing v2 journal discoveries carry forward cleanly!
  const LEGACY_SPECIES_ALIAS = {
    whiteeye: "japanese_whiteeye",
    dove: "white_dove",
    finch: "greenfinch",
    bluebird: "red_flanked_bluetail"
  };

  function getBeijingDateStr() {
    const bj = new Date(Date.now() + 8 * 3600 * 1000);
    return (
      bj.getUTCFullYear() +
      "-" +
      String(bj.getUTCMonth() + 1).padStart(2, "0") +
      "-" +
      String(bj.getUTCDate()).padStart(2, "0")
    );
  }

  /* -------------------- 1. PERSISTENT BIRDING JOURNAL + DAILY ROSTER + PIGEON MAILBOX -------------------- */
  function loadJournal() {
    const today = getBeijingDateStr();
    const fallback = {
      totalVisits: 0,
      totalFeathers: 0,
      totalFed: 0,
      unseenDiscovery: false,
      species: {},
      dailyRoster: { date: today, ids: [] },
      pigeonMail: { lastOpenedDate: "", openedIds: [], inbox: [] }
    };
    try {
      const raw = JSON.parse(localStorage.getItem(JOURNAL_STORAGE_KEY) || "null");
      if (raw && typeof raw === "object") {
        const migratedSpecies = {};
        if (raw.species && typeof raw.species === "object") {
          for (const [k, v] of Object.entries(raw.species)) {
            const targetId = SPECIES_MAP[k] ? k : LEGACY_SPECIES_ALIAS[k];
            if (!targetId || !SPECIES_MAP[targetId]) continue;
            if (!migratedSpecies[targetId]) {
              migratedSpecies[targetId] = { ...v };
            } else {
              migratedSpecies[targetId].visits = (migratedSpecies[targetId].visits || 0) + (v.visits || 0);
              migratedSpecies[targetId].feathers = (migratedSpecies[targetId].feathers || 0) + (v.feathers || 0);
            }
          }
        }
        const dr = raw.dailyRoster && raw.dailyRoster.date === today && Array.isArray(raw.dailyRoster.ids)
          ? { date: today, ids: raw.dailyRoster.ids.filter((id) => Boolean(SPECIES_MAP[id])).slice(0, MAX_DAILY_SPECIES) }
          : { date: today, ids: [] };
        const pm = raw.pigeonMail && typeof raw.pigeonMail === "object"
          ? {
              lastOpenedDate: String(raw.pigeonMail.lastOpenedDate || ""),
              openedIds: Array.isArray(raw.pigeonMail.openedIds) ? raw.pigeonMail.openedIds : [],
              inbox: Array.isArray(raw.pigeonMail.inbox) ? raw.pigeonMail.inbox : []
            }
          : { lastOpenedDate: "", openedIds: [], inbox: [] };
        return {
          totalVisits: Number(raw.totalVisits) || 0,
          totalFeathers: Number(raw.totalFeathers) || 0,
          totalFed: Number(raw.totalFed) || 0,
          unseenDiscovery: Boolean(raw.unseenDiscovery),
          species: migratedSpecies,
          dailyRoster: dr,
          pigeonMail: pm
        };
      }
    } catch {}
    return fallback;
  }

  function saveJournal(j) {
    try {
      localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(j));
    } catch {}
  }

  /* -------------------- 2. ENHANCED WATERCOLOR ART RENDERER (9 MORPHOLOGICAL ARCHETYPES) -------------------- */
  function drawWingShape(ctx, sp, lift, tipLag, isFar, isDark) {
    const span = 21.5 * (sp.wingSpan || 1.0);
    const baseLift = lift * 16.0;
    const tipY = baseLift + tipLag * 6.0 - 2.4;
    const midY = baseLift * 0.62 - 3.6;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(4.2, -1.5);
    ctx.bezierCurveTo(-span * 0.14, midY - 3.8, -span * 0.56, tipY - 3.2, -span * 0.98, tipY);
    // Feathered primary wingtip notches for lifelike watercolor silhouette
    ctx.quadraticCurveTo(-span * 0.78, tipY + 4.0, -span * 0.62, midY + 4.8);
    ctx.quadraticCurveTo(-span * 0.36, midY + 6.6, -span * 0.18, 2.3);
    ctx.quadraticCurveTo(0.8, 3.4, 4.2, -1.5);
    ctx.closePath();

    const wg = ctx.createLinearGradient(4, -2, -span * 0.92, tipY);
    if (isFar) {
      wg.addColorStop(0, sp.wingFar);
      wg.addColorStop(1, sp.backDark);
      ctx.globalAlpha = 0.84;
    } else {
      wg.addColorStop(0, sp.back);
      wg.addColorStop(0.55, sp.wing);
      wg.addColorStop(1, sp.backDark);
      ctx.globalAlpha = 0.97;
    }
    ctx.fillStyle = wg;
    ctx.fill();

    if (!isFar && sp.stripedWing) {
      ctx.strokeStyle = "#F7F1E6";
      ctx.lineWidth = 2.0;
      ctx.lineCap = "round";
      ctx.globalAlpha = 0.9;
      for (const frac of [0.28, 0.5, 0.72]) {
        ctx.beginPath();
        ctx.moveTo(-span * frac + 2, midY * frac + 0.5);
        ctx.lineTo(-span * frac - 1.5, midY * frac + 4.4);
        ctx.stroke();
      }
    } else if (!isFar && sp.owlStyle) {
      ctx.fillStyle = "rgba(86, 78, 70, 0.48)";
      for (const [fx, fy] of [
        [-span * 0.26, midY * 0.4 + 1.2],
        [-span * 0.48, tipY * 0.55 + 1.6],
        [-span * 0.68, tipY * 0.75 + 1.2]
      ]) {
        ctx.beginPath();
        ctx.ellipse(fx, fy, 1.9, 0.85, -0.25, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (!isFar && sp.wingBar) {
      ctx.beginPath();
      ctx.moveTo(1.2, -0.4);
      ctx.quadraticCurveTo(-span * 0.34, midY + 1.2, -span * 0.56, midY + 2.5);
      ctx.strokeStyle = sp.wingBar;
      ctx.lineWidth = 2.15;
      ctx.lineCap = "round";
      ctx.globalAlpha = 0.9;
      ctx.stroke();
    }

    // Crimson wax lacquer tips on Waxwings (太平鸟 / 小太平鸟)
    if (!isFar && sp.waxTips) {
      ctx.fillStyle = sp.waxTips;
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(-span * 0.48, midY + 3.2, 1.45, 0, Math.PI * 2);
      ctx.arc(-span * 0.62, tipY * 0.68 + 2.6, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.moveTo(3.8, -1.6);
    ctx.bezierCurveTo(-span * 0.14, midY - 3.4, -span * 0.56, tipY - 3.0, -span * 0.94, tipY);
    ctx.strokeStyle = isDark ? "rgba(226, 240, 255, 0.42)" : "rgba(255, 250, 238, 0.48)";
    ctx.lineWidth = 0.82;
    ctx.stroke();
    ctx.restore();
  }

  function drawSpeciesCrest(ctx, sp, fanOpen = 0.75) {
    if (!sp.crest) return;
    ctx.save();
    if (sp.crestStyle === "fan") {
      // Hoopoe foldable fan crown with dark tips
      ctx.translate(6.8, -5.2);
      for (let i = 0; i < 5; i++) {
        const ang = -0.25 - i * (0.22 + fanOpen * 0.14);
        const len = 7.4 - Math.abs(i - 2) * 0.9;
        ctx.save();
        ctx.rotate(ang);
        ctx.strokeStyle = sp.crestColor || "#D49056";
        ctx.lineWidth = 1.65;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -len);
        ctx.stroke();
        ctx.fillStyle = "#221E1C";
        ctx.beginPath();
        ctx.arc(0, -len, 1.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (sp.crestStyle === "plume") {
      // Graceful trailing nape plumes (Egret / Mandarin)
      ctx.translate(4.8, -4.6);
      ctx.strokeStyle = sp.crestColor || sp.back;
      ctx.lineWidth = 1.25;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-5.5, -2.4, -10.8, 0.4);
      ctx.moveTo(0.8, 0.6);
      ctx.quadraticCurveTo(-4.6, -1.2, -9.2, 2.2);
      ctx.stroke();
    } else if (sp.crestStyle === "crown") {
      // Bright gold crown stripe (Goldcrest)
      ctx.fillStyle = sp.crestColor || "#F3BE2E";
      ctx.beginPath();
      ctx.ellipse(6.5, -5.2, 3.6, 1.35, -0.14, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Sleek swept tuft (Waxwing / Bulbul / Paradise Flycatcher)
      ctx.fillStyle = sp.crestColor || sp.back;
      ctx.beginPath();
      ctx.moveTo(7.4, -4.4);
      ctx.quadraticCurveTo(4.2, -9.2, 1.2, -7.8);
      ctx.quadraticCurveTo(3.6, -5.2, 4.4, -3.6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBirdHeadAndBeak(ctx, sp, blinkClosed) {
    const isOwl = sp.owlStyle;

    // Optional cheek patch & crown cap accents
    if (sp.crownCap) {
      ctx.fillStyle = sp.crownCap;
      ctx.beginPath();
      ctx.arc(6.8, -2.3, isOwl ? 4.8 : 4.2, -Math.PI * 0.95, -Math.PI * 0.05);
      ctx.fill();
    }
    if (sp.cheekPatch) {
      ctx.fillStyle = sp.cheekPatch;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.ellipse(8.2, -0.6, 2.5, 1.7, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Beak styles
    ctx.fillStyle = sp.beak;
    ctx.beginPath();
    if (sp.beakStyle === "long") {
      ctx.moveTo(10.6, -2.0);
      ctx.quadraticCurveTo(15.6, -1.5, 20.2, -0.2);
      ctx.lineTo(10.5, 0.6);
    } else if (sp.beakStyle === "puffin") {
      // Iconic vivid banded Puffin bill!
      ctx.moveTo(10.2, -3.2);
      ctx.quadraticCurveTo(15.2, -3.6, 16.8, -0.4);
      ctx.quadraticCurveTo(15.2, 2.2, 10.2, 1.4);
    } else if (sp.beakStyle === "hooked" || isOwl) {
      ctx.moveTo(10.2, -1.8);
      ctx.quadraticCurveTo(14.0, -1.4, 13.0, 1.2);
      ctx.lineTo(9.8, 0.2);
    } else if (sp.beakStyle === "gull") {
      ctx.moveTo(10.6, -2.0);
      ctx.lineTo(17.2, -0.8);
      ctx.quadraticCurveTo(16.2, 0.8, 10.6, 0.7);
    } else if (sp.beakStyle === "duck") {
      ctx.moveTo(10.5, -1.6);
      ctx.quadraticCurveTo(15.6, -1.8, 16.0, 0.2);
      ctx.quadraticCurveTo(15.2, 1.2, 10.4, 0.9);
    } else if (sp.beakStyle === "slender") {
      ctx.moveTo(10.7, -1.8);
      ctx.lineTo(16.6, -0.6);
      ctx.lineTo(10.6, 0.4);
    } else {
      ctx.moveTo(10.8, -2.0);
      ctx.lineTo(15.3, -0.6);
      ctx.lineTo(10.7, 0.7);
    }
    ctx.closePath();
    ctx.fill();

    if (sp.beakStyle === "puffin") {
      // Golden stripe across puffin bill
      ctx.strokeStyle = "#F5CA3E";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(12.8, -2.8);
      ctx.lineTo(12.6, 1.4);
      ctx.stroke();
    }

    // Eye
    const ex = isOwl ? 8.2 : 8.6;
    const ey = isOwl ? -2.4 : -1.9;
    if (blinkClosed) {
      ctx.strokeStyle = "#2A2420";
      ctx.lineWidth = 1.05;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(ex, ey + 0.3, 1.35, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      return;
    }
    if (sp.eyeRing) {
      ctx.fillStyle = sp.eyeRingColor || "#FCFBF6";
      ctx.beginPath();
      ctx.arc(ex, ey, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    if (isOwl) {
      ctx.fillStyle = sp.id === "barn_owl_midnight" || sp.id === "tawny_owl" ? "#261E18" : "#F3B63D";
      ctx.beginPath();
      ctx.arc(ex, ey, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#141110";
      ctx.beginPath();
      ctx.arc(ex, ey, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.beginPath();
      ctx.arc(ex + 0.45, ey - 0.45, 0.42, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#161412";
      ctx.beginPath();
      ctx.arc(ex, ey, 1.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.beginPath();
      ctx.arc(ex + 0.35, ey - 0.35, 0.38, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTailShape(ctx, sp, fanSpread, isPerched) {
    ctx.fillStyle = sp.backDark;
    if (sp.ribbonTail) {
      // Flowing twin calligraphic ribbons for Paradise Flycatcher (寿带鸟)
      ctx.strokeStyle = sp.back;
      ctx.lineWidth = 1.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(isPerched ? 0 : -7.2, 0);
      ctx.bezierCurveTo(-11, -3.5, -19, 3.5, -28, -1.5);
      ctx.moveTo(isPerched ? 0 : -7.2, 1.2);
      ctx.bezierCurveTo(-12, 4.2, -20, -2.5, -27, 3.6);
      ctx.stroke();
      return;
    }
    if (sp.forkedTail) {
      const ox = isPerched ? 0 : -7.4;
      ctx.beginPath();
      ctx.moveTo(ox, -1.0);
      ctx.quadraticCurveTo(ox - 8, -2.8, ox - 15.2, -4.8);
      ctx.quadraticCurveTo(ox - 8.2, -0.3, ox - 5.2, 0.6);
      ctx.quadraticCurveTo(ox - 8.6, 2.2, ox - 14.5, 5.0);
      ctx.quadraticCurveTo(ox - 7.4, 2.4, ox, 1.9);
      ctx.closePath();
      ctx.fill();
      return;
    }
    if (sp.longTail) {
      const ox = isPerched ? 0 : -7.2;
      ctx.beginPath();
      ctx.moveTo(ox, -1.2);
      ctx.lineTo(ox - 19.5, -2.1 * fanSpread);
      ctx.quadraticCurveTo(ox - 21.0, 0.4, ox - 19.0, 2.4 * fanSpread);
      ctx.lineTo(ox, 1.8);
      ctx.closePath();
      ctx.fill();
      return;
    }
    const ox = isPerched ? 0 : -7.2;
    const len = isPerched ? 12.2 : 11.4;
    ctx.beginPath();
    ctx.moveTo(ox, -1.2);
    ctx.lineTo(ox - len, -2.8 * fanSpread);
    ctx.quadraticCurveTo(ox - len - 1.4, 0.6, ox - len + 0.6, 3.4 * fanSpread);
    ctx.lineTo(ox, 2.2);
    ctx.closePath();
    ctx.fill();
    // Waxwing tail tip crimson band
    if (sp.waxTips) {
      ctx.strokeStyle = sp.waxTips;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ox - len + 0.5, -2.2 * fanSpread);
      ctx.lineTo(ox - len + 0.9, 2.8 * fanSpread);
      ctx.stroke();
    }
  }

  // Miniature crimson-sealed bamboo mail scroll tied to Carrier Pigeon's ankle!
  function drawPigeonMailTube(ctx, x, y, hasUnreadDailyLetter, nowSec) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.32);
    if (hasUnreadDailyLetter) {
      const pulse = 0.48 + 0.34 * Math.sin(nowSec * 4.4);
      const gl = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 6.2);
      gl.addColorStop(0, `rgba(246, 206, 118, ${pulse.toFixed(3)})`);
      gl.addColorStop(1, "rgba(246, 206, 118, 0)");
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Warm cream parchment scroll cylinder
    ctx.fillStyle = "#F7EBD2";
    ctx.strokeStyle = "#8C6840";
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.roundRect(-2.8, -1.3, 5.6, 2.6, 1.0);
    ctx.fill();
    ctx.stroke();
    // Crimson wax ribbon knot in center
    ctx.fillStyle = "#C63C32";
    ctx.fillRect(-0.65, -1.45, 1.3, 2.9);
    ctx.restore();
  }

  function drawFlyingBird(ctx, b, isDark, isInsideRoom, hasUnreadDailyLetter, nowSec) {
    const sp = b.species;
    const sc = b.scale * (sp.sizeMul || 1.0) * 1.36;
    const alpha = b.alpha !== undefined ? b.alpha : 1;
    if (alpha <= 0.01) return;

    let flapAmp;
    let wingOffset;
    if (b.phase === "landing") {
      flapAmp = 0.66;
      wingOffset = -0.58;
    } else if (b.urgentFlap) {
      flapAmp = 1.18;
      wingOffset = -0.05;
    } else {
      const cycle = (Math.sin(b.glideClock * 1.62) + 1) * 0.5;
      flapAmp = 0.24 + 0.76 * Math.pow(cycle, 0.65);
      wingOffset = (1 - flapAmp) * -0.44;
    }
    const lift = Math.sin(b.flapPhase) * flapAmp + wingOffset;
    const tipLag = Math.sin(b.flapPhase - 0.55) * flapAmp;

    const facingLeft = b.facingLeft;
    const pitch = b.smoothPitch || 0;

    // 1. Soft Aerial Cast Shadow over the Study room
    if (isInsideRoom && sc > 0.48) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(b.x + 15 * sc, b.y + 25 * sc);
      if (facingLeft) ctx.scale(-1, 1);
      ctx.rotate(pitch * 0.6);
      ctx.scale(sc * 0.9, sc * 0.4);
      const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
      sg.addColorStop(0, isDark ? "rgba(0, 0, 0, 0.30)" : "rgba(48, 34, 20, 0.15)");
      sg.addColorStop(1, "rgba(48, 34, 20, 0)");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(-2, 0, 22 + Math.abs(lift) * 4, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Articulated Watercolor Bird
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(b.x, b.y);
    if (facingLeft) ctx.scale(-1, 1);
    ctx.rotate(pitch);
    ctx.scale(sc, sc);

    // Far wing
    ctx.save();
    ctx.translate(1.5, -1.2);
    drawWingShape(ctx, sp, lift * 0.88 - 0.12, tipLag * 0.82, true, isDark);
    ctx.restore();

    // Extended landing feet (plus Carrier Pigeon mail tube!)
    if (b.phase === "landing" || sp.isPigeon) {
      ctx.strokeStyle = sp.isPigeon ? "#B46458" : "#5B4A3C";
      ctx.lineWidth = 1.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      if (b.phase === "landing") {
        ctx.moveTo(1.2, 4.2);
        ctx.lineTo(3.4, 9.2);
        ctx.moveTo(-1.2, 4.4);
        ctx.lineTo(0.8, 9.4);
      } else {
        ctx.moveTo(-1.2, 3.8);
        ctx.lineTo(-4.8, 6.2);
      }
      ctx.stroke();
      if (sp.isPigeon) {
        drawPigeonMailTube(ctx, b.phase === "landing" ? 2.4 : -4.4, b.phase === "landing" ? 7.4 : 6.4, hasUnreadDailyLetter, nowSec);
      }
    }

    // Tail
    ctx.save();
    drawTailShape(ctx, sp, b.phase === "landing" ? 1.42 : 1.0, false);
    ctx.restore();

    // Body silhouette by archetype
    const bodyGrad = ctx.createLinearGradient(0, -6.5, 0, 6.2);
    bodyGrad.addColorStop(0, sp.back);
    bodyGrad.addColorStop(0.54, sp.back);
    bodyGrad.addColorStop(0.68, sp.belly);
    bodyGrad.addColorStop(1, sp.belly);
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    if (sp.owlStyle) {
      ctx.moveTo(11.4, -1.8);
      ctx.bezierCurveTo(10.6, -7.2, 3.2, -7.0, -2.2, -4.4);
      ctx.bezierCurveTo(-6.8, -2.4, -9.6, -0.8, -10.2, 1.2);
      ctx.bezierCurveTo(-7.2, 5.8, -0.6, 6.6, 5.4, 5.2);
      ctx.bezierCurveTo(9.4, 4.0, 11.6, 1.4, 11.4, -1.8);
    } else if (sp.archetype === "pigeon" || sp.archetype === "puffin") {
      // Plump rounded chest for Pigeons & Puffins
      ctx.moveTo(11.4, -1.8);
      ctx.bezierCurveTo(9.6, -6.0, 3.0, -5.8, -2.2, -3.6);
      ctx.bezierCurveTo(-6.4, -1.8, -9.2, -0.8, -9.8, 0.8);
      ctx.bezierCurveTo(-6.8, 5.4, -0.4, 6.4, 5.6, 5.0);
      ctx.bezierCurveTo(9.4, 3.8, 11.6, 1.2, 11.4, -1.8);
    } else if (sp.archetype === "egret") {
      // Slender graceful egret neck & body
      ctx.moveTo(12.2, -2.6);
      ctx.bezierCurveTo(9.8, -5.6, 4.0, -4.4, -1.6, -3.2);
      ctx.bezierCurveTo(-6.4, -2.0, -9.4, -0.8, -10.0, 0.6);
      ctx.bezierCurveTo(-7.0, 4.2, -1.2, 5.0, 4.6, 3.6);
      ctx.bezierCurveTo(8.8, 2.4, 11.4, 0.6, 12.2, -2.6);
    } else {
      ctx.moveTo(11.6, -1.4);
      ctx.bezierCurveTo(9.8, -5.8, 3.4, -5.8, -1.6, -3.6);
      ctx.bezierCurveTo(-5.8, -2.0, -8.8, -1.2, -9.8, 0.5);
      ctx.bezierCurveTo(-7.2, 4.4, -1.4, 5.6, 4.4, 4.4);
      ctx.bezierCurveTo(8.4, 3.5, 11.2, 1.4, 11.6, -1.4);
    }
    ctx.closePath();
    ctx.fill();

    if (sp.throat) {
      ctx.save();
      ctx.fillStyle = sp.throat;
      ctx.globalAlpha = 0.86;
      ctx.beginPath();
      ctx.ellipse(6.8, 1.4, 4.6, 2.6, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (sp.neckRing) {
      ctx.save();
      ctx.strokeStyle = sp.neckRing;
      ctx.lineWidth = 1.65;
      ctx.setLineDash([1.6, 1.3]);
      ctx.beginPath();
      ctx.arc(5.4, -0.5, 3.6, -0.9, 1.1);
      ctx.stroke();
      ctx.restore();
    }

    drawSpeciesCrest(ctx, sp, b.phase === "landing" ? 1.0 : 0.45);

    ctx.strokeStyle = isDark ? "rgba(226, 240, 255, 0.44)" : "rgba(255, 252, 244, 0.38)";
    ctx.lineWidth = 0.78;
    ctx.beginPath();
    ctx.moveTo(10.8, -2.0);
    ctx.bezierCurveTo(8.5, -5.4, 2.4, -5.4, -3.2, -3.0);
    ctx.stroke();

    drawBirdHeadAndBeak(ctx, sp, false);

    // Near wing
    ctx.save();
    ctx.translate(0.4, -0.4);
    drawWingShape(ctx, sp, lift, tipLag, false, isDark);
    ctx.restore();

    ctx.restore();
  }

  // Expressive Standing/Perched Watercolor Bird (With Folded Wing, Dainty Claws, Preening, Tail-Wag & Mail Tube!)
  function drawPerchedBird(ctx, b, isDark, nowSec, hasUnreadDailyLetter) {
    const sp = b.species;
    const sc = b.scale * (sp.sizeMul || 1.0) * 1.44;
    const breathe = Math.sin(nowSec * 3.0 + b.id) * 0.45;
    const shakeX = b.shakeTimer > 0 ? Math.sin(nowSec * 52) * 2.2 : 0;
    const happyLift = b.happyTimer > 0 ? Math.abs(Math.sin(b.happyTimer * 18)) * 5.2 : 0;
    const peckPitch = b.peckPitch || 0;
    const preenTilt = b.preenTimer > 0 ? Math.sin(nowSec * 9) * 0.34 - 0.55 : 0;
    const headTilt = (b.headTilt || 0) + peckPitch + preenTilt;
    const wagAmp = sp.wagTail ? 0.22 : 0.06;
    const wagFreq = sp.wagTail ? 5.8 : 2.1;
    const tailBob = Math.sin(nowSec * wagFreq + b.id * 1.7) * wagAmp + (b.happyTimer > 0 ? Math.sin(nowSec * 24) * 0.14 : 0);
    const blinkClosed = b.blinkTimer > 0;

    // Grounded contact shadow beneath perched feet
    ctx.save();
    const shGrad = ctx.createRadialGradient(b.x, b.y + 1, 1, b.x, b.y + 1, 13.5 * sc);
    shGrad.addColorStop(0, isDark ? "rgba(0, 0, 0, 0.46)" : "rgba(42, 28, 16, 0.24)");
    shGrad.addColorStop(1, "rgba(42, 28, 16, 0)");
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 1, 12.8 * sc, 3.2 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(b.x + shakeX, b.y - happyLift);
    if (b.facingLeft) ctx.scale(-1, 1);
    ctx.scale(sc, sc);

    // Dainty perched legs & toes
    const legH = sp.archetype === "egret" ? 9.6 : 6.2;
    ctx.strokeStyle = sp.owlStyle ? "#C8BFA8" : sp.isPigeon || sp.archetype === "puffin" ? "#C46552" : "#5D4B3D";
    ctx.lineWidth = 1.15;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-1.2, -legH);
    ctx.lineTo(-2.4, -0.8);
    ctx.lineTo(0.4, -0.3);
    ctx.moveTo(2.2, -legH);
    ctx.lineTo(1.6, -0.5);
    ctx.lineTo(4.6, -0.2);
    ctx.moveTo(1.6, -0.5);
    ctx.lineTo(-0.4, -0.2);
    ctx.stroke();

    // Carrier Pigeon miniature wax-sealed letter scroll tied to front ankle!
    if (sp.isPigeon) {
      drawPigeonMailTube(ctx, 2.6, -2.9, hasUnreadDailyLetter, nowSec);
    }

    // Pivot whole upper body gently when pecking seeds!
    ctx.translate(0, -(legH + 4.0) + breathe * 0.45);
    ctx.rotate(peckPitch * 0.62);

    // Perched Tail
    ctx.save();
    ctx.translate(-6.2, 2.2);
    ctx.rotate(0.42 + tailBob);
    drawTailShape(ctx, sp, 1.0, true);
    ctx.restore();

    // Plump Standing Watercolor Torso
    const torsoGrad = ctx.createLinearGradient(-4, -8, 6, 7);
    torsoGrad.addColorStop(0, sp.back);
    torsoGrad.addColorStop(0.52, sp.back);
    torsoGrad.addColorStop(0.68, sp.belly);
    torsoGrad.addColorStop(1, sp.belly);
    ctx.fillStyle = torsoGrad;
    ctx.beginPath();
    if (sp.owlStyle || sp.archetype === "puffin") {
      ctx.ellipse(0.5, -1.2, 7.6, 8.8, -0.15, 0, Math.PI * 2);
    } else if (sp.id === "long_tailed_tit" || sp.id === "bearded_reedling" || sp.id === "european_robin") {
      // Extra adorable fluffy round dumpling torso!
      ctx.ellipse(0.8, -1.0, 7.4, 7.4, -0.1, 0, Math.PI * 2);
    } else if (sp.archetype === "pigeon") {
      ctx.moveTo(5.8, -7.2);
      ctx.bezierCurveTo(1.0, -6.6, -5.8, -3.2, -8.2, 2.8);
      ctx.bezierCurveTo(-6.0, 6.8, 1.8, 7.4, 6.4, 4.4);
      ctx.bezierCurveTo(9.4, 2.2, 9.2, -2.8, 5.8, -7.2);
    } else {
      ctx.moveTo(5.6, -6.4);
      ctx.bezierCurveTo(1.2, -6.2, -5.2, -3.2, -7.8, 2.4);
      ctx.bezierCurveTo(-6.2, 6.2, 0.8, 7.0, 5.4, 4.4);
      ctx.bezierCurveTo(8.6, 2.4, 8.8, -2.4, 5.6, -6.4);
    }
    ctx.closePath();
    ctx.fill();

    // Soft Breast/Throat Pigment Wash
    if (sp.throat) {
      ctx.save();
      ctx.fillStyle = sp.throat;
      ctx.globalAlpha = 0.86;
      ctx.beginPath();
      ctx.ellipse(4.4, -0.8, 3.9, 4.5, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle speckled breast dots (Owls / Thrushes / Partridges / Pipits)
    if (sp.spottedBreast) {
      ctx.fillStyle = "rgba(58, 44, 32, 0.34)";
      for (const [sx, sy] of [[2.8, 1.4], [5.2, 0.4], [3.6, 3.6], [1.2, 3.2], [5.4, 2.6]]) {
        ctx.beginPath();
        ctx.ellipse(sx, sy, 0.95, 0.55, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (sp.neckRing) {
      ctx.save();
      ctx.strokeStyle = sp.neckRing;
      ctx.lineWidth = 1.7;
      ctx.setLineDash([1.6, 1.3]);
      ctx.beginPath();
      ctx.arc(3.8, -3.8, 3.6, 0.2, 2.2);
      ctx.stroke();
      ctx.restore();
    }

    // Folded Near Wing (flutters joyfully when greeted, preening, or rain-shaking!)
    ctx.save();
    if (b.happyTimer > 0 || b.shakeTimer > 0) {
      const flut = Math.sin(nowSec * 36) * 0.52 - 0.35;
      ctx.translate(-0.5, -2.2);
      drawWingShape(ctx, sp, flut, flut * 0.6, false, isDark);
    } else {
      ctx.fillStyle = sp.wing;
      ctx.beginPath();
      ctx.moveTo(2.4, -3.6);
      ctx.bezierCurveTo(-3.4, -3.4, -8.8, 0.6, -10.8, 5.4);
      ctx.quadraticCurveTo(-5.8, 5.6, -1.2, 3.4);
      ctx.bezierCurveTo(2.2, 1.8, 3.8, -1.2, 2.4, -3.6);
      ctx.closePath();
      ctx.fill();

      if (sp.stripedWing) {
        ctx.strokeStyle = "#F6EFE4";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-2.2, -1.0);
        ctx.lineTo(-4.8, 2.6);
        ctx.moveTo(-5.4, 0.6);
        ctx.lineTo(-7.6, 3.8);
        ctx.stroke();
      } else if (sp.wingBar) {
        ctx.strokeStyle = sp.wingBar;
        ctx.lineWidth = 1.85;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0.8, -1.4);
        ctx.quadraticCurveTo(-3.2, 0.4, -6.4, 2.6);
        ctx.stroke();
      } else if (sp.owlStyle) {
        ctx.fillStyle = "rgba(86, 78, 70, 0.46)";
        ctx.beginPath();
        ctx.ellipse(-2.5, 0.2, 1.4, 0.6, 0.2, 0, Math.PI * 2);
        ctx.ellipse(-5.2, 2.0, 1.5, 0.6, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (sp.waxTips) {
        ctx.fillStyle = sp.waxTips;
        ctx.beginPath();
        ctx.arc(-5.6, 2.8, 1.25, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Expressive Articulated Head
    ctx.save();
    const headY = sp.archetype === "egret" ? -8.4 : -6.4;
    ctx.translate(4.6, headY);
    ctx.rotate(headTilt * 0.48);

    ctx.fillStyle = sp.back;
    ctx.beginPath();
    ctx.arc(0, 0, sp.owlStyle ? 5.6 : 4.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isDark ? "rgba(226, 240, 255, 0.44)" : "rgba(255, 252, 244, 0.42)";
    ctx.lineWidth = 0.72;
    ctx.beginPath();
    ctx.arc(0, 0, sp.owlStyle ? 5.4 : 4.4, -Math.PI * 0.92, -Math.PI * 0.1);
    ctx.stroke();

    if (sp.crest) {
      ctx.save();
      ctx.translate(-6.8, 3.6);
      drawSpeciesCrest(ctx, sp, b.happyTimer > 0 ? 1.0 : 0.72 + Math.sin(nowSec * 1.4) * 0.14);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(-6.8, 1.5);
    drawBirdHeadAndBeak(ctx, sp, blinkClosed);
    ctx.restore();

    ctx.restore(); // end head
    ctx.restore(); // end bird
  }

  // Render crisp miniature watercolor portrait onto Birding Journal card canvas
  function renderSpeciesPortrait(canvasEl, sp, discovered, isDark) {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext("2d");
    if (!ctx) return;
    const cw = 84;
    const ch = 66;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvasEl.width = Math.round(cw * dpr);
    canvasEl.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const bg = ctx.createRadialGradient(cw * 0.5, ch * 0.5, 4, cw * 0.5, ch * 0.5, 34);
    if (discovered) {
      bg.addColorStop(0, isDark ? "rgba(226, 200, 152, 0.14)" : "rgba(176, 146, 108, 0.14)");
      bg.addColorStop(1, "rgba(176, 146, 108, 0)");
    } else {
      bg.addColorStop(0, isDark ? "rgba(180, 190, 200, 0.07)" : "rgba(86, 76, 66, 0.08)");
      bg.addColorStop(1, "rgba(86, 76, 66, 0)");
    }
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cw * 0.5, ch * 0.5, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isDark ? "rgba(188, 162, 130, 0.32)" : "rgba(124, 96, 68, 0.34)";
    ctx.lineWidth = 1.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(14, 52);
    ctx.quadraticCurveTo(42, 48, 70, 51);
    ctx.stroke();

    const mockBird = {
      id: 0,
      species: sp,
      x: 42,
      y: 49,
      scale: 1.0,
      facingLeft: false,
      shakeTimer: 0,
      happyTimer: 0,
      preenTimer: 0,
      peckPitch: 0,
      headTilt: -0.08,
      blinkTimer: 0
    };

    if (!discovered) {
      const off = document.createElement("canvas");
      off.width = canvasEl.width;
      off.height = canvasEl.height;
      const octx = off.getContext("2d");
      if (octx) {
        octx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawPerchedBird(octx, mockBird, isDark, 1.2, false);
        octx.globalCompositeOperation = "source-in";
        octx.fillStyle = isDark ? "rgba(26, 22, 18, 0.72)" : "rgba(56, 46, 38, 0.36)";
        octx.fillRect(0, 0, cw, ch);
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(off, 0, 0);
        ctx.restore();
        off.width = 0;
        off.height = 0;
      }
    } else {
      drawPerchedBird(ctx, mockBird, isDark, 1.2, false);
    }
  }

  /* -------------------- 3. MAIN INTERACTIVE AVIAN ECOSYSTEM CONTROLLER v3 -------------------- */
  function init(opts = {}) {
    const canvas = document.getElementById("study-bird-canvas");
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const getBridge = () => (typeof opts.getBridge === "function" ? opts.getBridge() : null);
    const getWeather = () => (typeof opts.getWeather === "function" ? opts.getWeather() : "clear");
    const isWindowOpenFn = () => (typeof opts.isWindowOpen === "function" ? opts.isWindowOpen() : false);

    const hoverPill = document.getElementById("bird-hover-pill");
    const hoverNameEl = document.getElementById("bird-hover-name");
    const hoverHintEl = document.getElementById("bird-hover-hint");
    const journalBtn = document.getElementById("bird-journal-btn");
    const journalCountEl = document.getElementById("bird-journal-count");
    const scatterBtn = document.getElementById("bird-scatter-seed-btn");
    const journalGrid = document.getElementById("bird-journal-grid");
    const journalSummary = document.getElementById("bird-journal-summary");
    const journalToolbar = document.getElementById("bird-journal-toolbar");
    const pigeonMailboxWrap = document.getElementById("bird-pigeon-mailbox");

    let journal = loadJournal();
    let vw = window.innerWidth || 1440;
    let vh = window.innerHeight || 900;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = null;
    let lastTs = 0;
    let spawnTimer = null;
    let nextBirdId = 1;
    let cursorX = -999;
    let cursorY = -999;
    let prevCursorX = -999;
    let prevCursorY = -999;
    let prevCursorTs = 0;
    let cursorSpeed = 0;
    let hoveredBirdId = null;
    let hoveredFeatherId = null;
    let activeJournalTab = "species"; // "species" | "mailbox"
    let activeSpeciesFilter = "all";  // "all" | "discovered" | "scene" | "pigeon"
    let pairInteractionCooldown = 8;
    let quietOpenSession = false;

    const birds = [];
    const motes = [];
    const notes = [];
    const droplets = [];
    const seeds = [];
    const feathers = [];

    function escapeHtml(s) {
      return String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    let cachedArchRect = null;
    let archRectDirty = true;

    function hasActiveVisuals() {
      return Boolean(birds.length || motes.length || notes.length || droplets.length || seeds.length || feathers.length);
    }

    function ensureCanvasBacked() {
      const nextVw = window.innerWidth || 1440;
      const nextVh = window.innerHeight || 900;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(nextVw * nextDpr);
      const targetH = Math.round(nextVh * nextDpr);
      vw = nextVw;
      vh = nextVh;
      dpr = nextDpr;
      if (canvas.width === targetW && canvas.height === targetH) return;
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function releaseCanvasMemory() {
      if (canvas.width !== 0 || canvas.height !== 0) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }

    function resize() {
      archRectDirty = true;
      vw = window.innerWidth || 1440;
      vh = window.innerHeight || 900;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (seeds.length) {
        const sill = getSillRect();
        for (const s of seeds) {
          if (typeof s.sillFracX === "number" && sill.width > 0) {
            const nextTargetX = Math.max(sill.left + 16, Math.min(sill.right - 16, sill.left + sill.width * s.sillFracX));
            const nextTargetY = sill.top + (typeof s.sillOffsetY === "number" ? s.sillOffsetY : 2.5);
            const dx = nextTargetX - s.targetX;
            const dy = nextTargetY - s.targetY;
            s.targetX = nextTargetX;
            s.targetY = nextTargetY;
            if (s.settled) {
              s.x = nextTargetX;
              s.y = nextTargetY;
            } else {
              s.x += dx;
              s.y += dy;
            }
          }
        }
      }
      if (hasActiveVisuals() && !isCanvasSuppressed()) {
        ensureCanvasBacked();
      } else {
        releaseCanvasMemory();
      }
    }
    let birdResizeTimer = 0;
    // Zero-VRAM idle invariant: keep canvas 0x0 until a bird, seed, or feather actually appears
    releaseCanvasMemory();
    window.addEventListener(
      "resize",
      () => {
        if (birdResizeTimer) window.clearTimeout(birdResizeTimer);
        birdResizeTimer = window.setTimeout(() => {
          birdResizeTimer = 0;
          resize();
          if (seeds.length && !rafId) ensureLoop();
        }, 120);
      },
      { passive: true }
    );

    function ensureDailyRosterFresh() {
      const today = getBeijingDateStr();
      if (!journal.dailyRoster || journal.dailyRoster.date !== today) {
        journal.dailyRoster = { date: today, ids: [] };
        saveJournal(journal);
      }
      return journal.dailyRoster;
    }

    function isDailyPigeonLetterAvailable() {
      const today = getBeijingDateStr();
      return (journal.pigeonMail?.lastOpenedDate || "") !== today;
    }

    function syncJournalBadgeUi() {
      const discoveredCount = Object.keys(journal.species || {}).length;
      if (journalCountEl) {
        journalCountEl.textContent = `${discoveredCount}/${SPECIES_CATALOG.length}`;
      }
      if (journalBtn) {
        journalBtn.classList.toggle("has-new-discovery", Boolean(journal.unseenDiscovery));
      }
      if (scatterBtn) {
        scatterBtn.classList.toggle("is-seeded", seeds.length > 0);
        const lbl = scatterBtn.querySelector("span");
        if (lbl) lbl.textContent = seeds.length > 0 ? `窗台余米 (${seeds.length})` : "撒米招鸟";
      }
      const roster = ensureDailyRosterFresh();
      canvas.dataset.discoveredSpecies = String(discoveredCount);
      canvas.dataset.totalSpecies = String(SPECIES_CATALOG.length);
      canvas.dataset.dailySpecies = roster.ids.join(",");
      canvas.dataset.dailyMailAvailable = String(isDailyPigeonLetterAvailable());
      canvas.dataset.seedsCount = String(seeds.length);
      canvas.dataset.feathersCount = String(feathers.length);
    }

    function recordSpeciesEncounter(sp) {
      const isNew = !journal.species[sp.id];
      const activeScene = window.StudyWindowScenes?.getActiveScene?.();
      const sceneName = activeScene?.cardTitle || activeScene?.name || "书房窗外";
      const nowDate = getBeijingDateStr();

      journal.totalVisits = (journal.totalVisits || 0) + 1;
      if (isNew) {
        journal.species[sp.id] = {
          visits: 1,
          feathers: 0,
          firstDate: nowDate,
          firstScene: sceneName
        };
        journal.unseenDiscovery = true;
      } else {
        journal.species[sp.id].visits = (journal.species[sp.id].visits || 0) + 1;
      }
      saveJournal(journal);
      syncJournalBadgeUi();

      if (isNew) {
        getBridge()?.showToast?.(
          `✦ 新客入室：「${sp.name}」（${sp.regionLabel} · ${sp.rarityLabel}）已记入《书房观鸟志》`,
          2800
        );
      }
    }

    function recordCollectedFeather(sp) {
      if (!journal.species[sp.id]) recordSpeciesEncounter(sp);
      journal.species[sp.id].feathers = (journal.species[sp.id].feathers || 0) + 1;
      journal.totalFeathers = (journal.totalFeathers || 0) + 1;
      saveJournal(journal);
      syncJournalBadgeUi();
    }

    /* -------------------- 4. CARRIER PIGEON LETTER SYSTEM (飞鸽传书 · 108 LETTERS · MAX 1/DAY) -------------------- */
    function openPigeonLetterModal(letter, meta = {}) {
      const modal = document.getElementById("pigeon-letter-modal");
      if (!modal || !letter) return;
      const kickerEl = document.getElementById("pigeon-letter-kicker");
      const titleEl = document.getElementById("pigeon-letter-title");
      const metaEl = document.getElementById("pigeon-letter-meta");
      const bodyEl = document.getElementById("pigeon-letter-body");
      const closingEl = document.getElementById("pigeon-letter-closing");
      const fromEl = document.getElementById("pigeon-letter-from");
      const sealEl = document.getElementById("pigeon-letter-seal");

      if (kickerEl) kickerEl.textContent = `飞鸽传书 · ${letter.categoryLabel} · 第 ${letter.id.replace("L", "")} 笺`;
      if (titleEl) titleEl.textContent = letter.title;
      if (metaEl) {
        const carrier = meta.speciesName ? `由「${meta.speciesName}」衔至` : "飞鸽传书馆藏";
        const dtStr = meta.date || getBeijingDateStr();
        metaEl.textContent = `${letter.postmark} · ${dtStr} · ${carrier}`;
      }
      if (bodyEl) {
        bodyEl.innerHTML = String(letter.body || "")
          .split(/\n\n+/)
          .map((p) => `<p>${p.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>`)
          .join("");
      }
      if (closingEl) closingEl.textContent = letter.closing || "";
      if (fromEl) fromEl.textContent = `—— ${letter.from}`;
      if (sealEl) sealEl.textContent = letter.category === "friend" ? "鸿" : letter.category === "scholar" ? "研" : letter.category === "seasonal" ? "时" : "安";

      getBridge()?.openModal?.("pigeon-letter-modal");
    }

    function claimDailyPigeonLetter(sp) {
      const api = window.StudyPigeonLetters;
      const allLetters = api?.LETTERS || [];
      if (!allLetters.length) return null;

      const today = getBeijingDateStr();
      if (!isDailyPigeonLetterAvailable()) return null;

      const openedSet = new Set(journal.pigeonMail?.openedIds || []);
      let pool = allLetters.filter((l) => !openedSet.has(l.id));
      if (!pool.length) {
        // User has gloriously read all 108 letters -> allow gentle cycling anew!
        pool = allLetters;
      }

      const activeSceneId = window.StudyWindowScenes?.getActiveSceneId?.() || "campus_jiangwan";
      const sceneMatched = pool.filter((l) => Array.isArray(l.scenes) && l.scenes.includes(activeSceneId));
      const chosenPool = sceneMatched.length > 0 && Math.random() < 0.55 ? sceneMatched : pool;
      const chosen = chosenPool[Math.floor(Math.random() * chosenPool.length)];

      if (!journal.pigeonMail) journal.pigeonMail = { lastOpenedDate: "", openedIds: [], inbox: [] };
      journal.pigeonMail.lastOpenedDate = today;
      if (!openedSet.has(chosen.id)) {
        journal.pigeonMail.openedIds.push(chosen.id);
      }
      journal.pigeonMail.inbox.unshift({
        id: chosen.id,
        date: today,
        speciesName: sp.name
      });
      if (journal.pigeonMail.inbox.length > 150) {
        journal.pigeonMail.inbox.length = 150;
      }
      saveJournal(journal);
      syncJournalBadgeUi();

      getBridge()?.studySoundscape?.playPigeonLetterOpen?.();
      openPigeonLetterModal(chosen, { date: today, speciesName: sp.name });
      return chosen;
    }

    /* -------------------- 5. 《书房观鸟志》 MODAL (56-SPECIES GUIDE + 108-LETTER MAILBOX) -------------------- */
    function renderBirdJournalModal() {
      if (!journalGrid) return;
      journal.unseenDiscovery = false;
      saveJournal(journal);
      syncJournalBadgeUi();

      const isDark =
        document.body.classList.contains("dark-mode") ||
        document.body.getAttribute("data-time-phase") === "night";
      const discoveredCount = Object.keys(journal.species || {}).length;
      const roster = ensureDailyRosterFresh();
      const todayNames = roster.ids.map((id) => SPECIES_MAP[id]?.name).filter(Boolean);
      const inboxCount = (journal.pigeonMail?.openedIds || []).length;
      const totalLetters = (window.StudyPigeonLetters?.LETTERS || []).length || 108;

      if (journalSummary) {
        const rosterText = todayNames.length
          ? `${todayNames.join(" · ")} (${todayNames.length}/${MAX_DAILY_SPECIES})`
          : `静候初访 (0/${MAX_DAILY_SPECIES})`;
        const mailText = isDailyPigeonLetterAvailable() ? "今日未启 (0/1)" : "今日已收信 (1/1)";
        journalSummary.innerHTML =
          `<span>已邂逅 <strong>${discoveredCount} / ${SPECIES_CATALOG.length}</strong> 种</span>` +
          `<span>今日来客 <strong>${escapeHtml(rosterText)}</strong></span>` +
          `<span>飞鸽传书 <strong>${escapeHtml(mailText)}</strong></span>` +
          `<span>收信 <strong>${inboxCount}/${totalLetters}</strong> 封</span>` +
          `<span>拾羽 <strong>${journal.totalFeathers || 0}</strong> 枚</span>`;
      }

      if (journalToolbar) {
        const activeScene = window.StudyWindowScenes?.getActiveScene?.();
        const activeSceneTitle = activeScene?.cardTitle || "当前窗景";
        journalToolbar.innerHTML = `
          <div class="bird-journal-tabs" role="tablist">
            <button type="button" class="bird-tab-btn${activeJournalTab === "species" ? " is-active" : ""}" data-bird-tab="species">飞羽图鉴 (${discoveredCount}/${SPECIES_CATALOG.length})</button>
            <button type="button" class="bird-tab-btn${activeJournalTab === "mailbox" ? " is-active" : ""}" data-bird-tab="mailbox">飞鸽信箱 (${inboxCount}/${totalLetters})</button>
          </div>
          ${
            activeJournalTab === "species"
              ? `<div class="bird-filter-pills">
                   <button type="button" class="bird-filter-pill${activeSpeciesFilter === "all" ? " is-active" : ""}" data-bird-filter="all">全部 ${SPECIES_CATALOG.length}</button>
                   <button type="button" class="bird-filter-pill${activeSpeciesFilter === "scene" ? " is-active" : ""}" data-bird-filter="scene">${escapeHtml(activeSceneTitle)}</button>
                   <button type="button" class="bird-filter-pill${activeSpeciesFilter === "discovered" ? " is-active" : ""}" data-bird-filter="discovered">已邂逅 ${discoveredCount}</button>
                   <button type="button" class="bird-filter-pill${activeSpeciesFilter === "pigeon" ? " is-active" : ""}" data-bird-filter="pigeon">传书信鸽</button>
                 </div>`
              : ""
          }
        `;
        journalToolbar.querySelectorAll("[data-bird-tab]").forEach((btn) => {
          btn.addEventListener("click", () => {
            activeJournalTab = btn.dataset.birdTab;
            renderBirdJournalModal();
          });
        });
        journalToolbar.querySelectorAll("[data-bird-filter]").forEach((btn) => {
          btn.addEventListener("click", () => {
            activeSpeciesFilter = btn.dataset.birdFilter;
            renderBirdJournalModal();
          });
        });
      }

      if (activeJournalTab === "mailbox") {
        journalGrid.hidden = true;
        if (pigeonMailboxWrap) {
          pigeonMailboxWrap.hidden = false;
          const inbox = journal.pigeonMail?.inbox || [];
          const lMap = window.StudyPigeonLetters?.LETTER_MAP || {};
          if (!inbox.length) {
            pigeonMailboxWrap.innerHTML = `
              <div class="pigeon-mailbox-empty">
                <span class="pigeon-empty-seal">鸿</span>
                <h4>信箱尚空，静候飞鸽传书</h4>
                <p>推开书房拱窗（或在窗台撒一撮谷米），当脚系朱蜡竹筒的信鸽来访时轻触它，每日可拆阅一封来自远方故友或四时风物的手写信笺（共 ${totalLetters} 封不重复）。</p>
              </div>
            `;
          } else {
            pigeonMailboxWrap.innerHTML = `
              <div class="pigeon-mailbox-list">
                ${inbox
                  .map((entry, idx) => {
                    const lt = lMap[entry.id];
                    if (!lt) return "";
                    return `
                      <button type="button" class="pigeon-mail-card" data-open-letter-idx="${idx}">
                        <div class="pigeon-mail-head">
                          <span class="pigeon-mail-cat">${escapeHtml(lt.categoryLabel || "")}</span>
                          <small>${escapeHtml(entry.date || "")} · ${escapeHtml(lt.postmark || "")}</small>
                        </div>
                        <strong>${escapeHtml(lt.title || "")}</strong>
                        <p>${String(lt.body || "").replace(/\n+/g, " ").slice(0, 62)}……</p>
                        <div class="pigeon-mail-foot">
                          <span>${escapeHtml(lt.from)}</span>
                          <span>由「${escapeHtml(entry.speciesName || "信鸽")}」衔至 →</span>
                        </div>
                      </button>
                    `;
                  })
                  .join("")}
              </div>
            `;
            pigeonMailboxWrap.querySelectorAll("[data-open-letter-idx]").forEach((btn) => {
              btn.addEventListener("click", () => {
                const rec = inbox[Number(btn.dataset.openLetterIdx)];
                const lt = rec ? lMap[rec.id] : null;
                if (lt) openPigeonLetterModal(lt, rec);
              });
            });
          }
        }
        return;
      }

      // Species Field Guide Tab
      if (pigeonMailboxWrap) pigeonMailboxWrap.hidden = true;
      journalGrid.hidden = false;

      const activeSceneId = window.StudyWindowScenes?.getActiveSceneId?.() || "campus_jiangwan";
      let list = SPECIES_CATALOG.slice();
      if (activeSpeciesFilter === "discovered") {
        list = list.filter((s) => Boolean(journal.species[s.id]));
      } else if (activeSpeciesFilter === "scene") {
        list = list.filter((s) => s.region === activeSceneId || (s.scenes || []).includes(activeSceneId));
      } else if (activeSpeciesFilter === "pigeon") {
        list = list.filter((s) => s.isPigeon);
      }

      journalGrid.innerHTML = "";
      if (!list.length) {
        journalGrid.innerHTML = `<p class="bird-guide-empty">暂未在此分类邂逅飞羽，推窗听风或在窗台撒米静候吧 ✦</p>`;
        return;
      }

      const renderToken = (journalGrid._renderToken = (journalGrid._renderToken || 0) + 1);
      const frag = document.createDocumentFragment();
      const pendingPortraits = [];
      for (let i = 0; i < list.length; i++) {
        const sp = list[i];
        const rec = journal.species[sp.id] || null;
        const discovered = Boolean(rec);
        const card = document.createElement("article");
        card.className = `bird-guide-card${discovered ? " is-discovered" : " is-locked"} is-rarity-${sp.rarity}`;
        card.innerHTML = `
          <div class="bird-guide-portrait-wrap">
            <canvas class="bird-guide-portrait" width="84" height="66" aria-hidden="true"></canvas>
            <span class="bird-rarity-pill is-${sp.rarity}">${sp.isPigeon ? "传书信鸽" : sp.rarityLabel}</span>
          </div>
          <div class="bird-guide-body">
            <div class="bird-guide-head">
              <h4>${discovered ? sp.name : `未识之羽 · ${sp.regionLabel}`}</h4>
              ${discovered ? `<button type="button" class="bird-chirp-btn" data-bird-voice="${sp.voice}" title="聆听${sp.name}啼声">♪</button>` : ""}
            </div>
            ${
              discovered
                ? `<small class="bird-guide-latin">${sp.latin} · ${sp.regionLabel}</small>
                   <p class="bird-guide-desc">${sp.fieldNote}</p>
                   <div class="bird-guide-meta">
                     <span>来访 ${rec.visits || 1} 次</span>
                     <span>拾羽 ${rec.feathers || 0} 枚</span>
                     <span>初遇 · ${escapeHtml(rec.firstScene || sp.regionLabel)}</span>
                   </div>`
                : `<p class="bird-guide-clue">寻踪线索：${sp.clue}</p>`
            }
          </div>
        `;
        frag.appendChild(card);
        const cvs = card.querySelector("canvas");
        if (i < 10) {
          renderSpeciesPortrait(cvs, sp, discovered, isDark);
        } else {
          pendingPortraits.push({ cvs, sp, discovered });
        }
      }
      journalGrid.appendChild(frag);
      if (pendingPortraits.length) {
        let cursor = 0;
        const paintBatch = () => {
          if (journalGrid._renderToken !== renderToken) return;
          const end = Math.min(cursor + 8, pendingPortraits.length);
          for (; cursor < end; cursor++) {
            const item = pendingPortraits[cursor];
            renderSpeciesPortrait(item.cvs, item.sp, item.discovered, isDark);
          }
          if (cursor < pendingPortraits.length) requestAnimationFrame(paintBatch);
        };
        requestAnimationFrame(paintBatch);
      }

      journalGrid.querySelectorAll("[data-bird-voice]").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          getBridge()?.studySoundscape?.playBirdSong?.(btn.dataset.birdVoice);
        });
      });
    }

    function openBirdJournal() {
      renderBirdJournalModal();
      getBridge()?.openModal?.("bird-journal-modal");
    }

    /* -------------------- 6. PHYSICAL PERCHES (FIXED SILL/DESK vs SCROLLABLE MAIN PAGE!) -------------------- */
    function getArchRect(forceFresh = false) {
      if (!forceFresh && !archRectDirty && cachedArchRect) return cachedArchRect;
      const frame = document.querySelector(".study-arch-window .arch-window-frame");
      if (frame) {
        const r = frame.getBoundingClientRect();
        if (r.width > 40 && r.height > 40) {
          cachedArchRect = { x: r.left + 4.5, y: r.top + 4.5, w: r.width - 9, h: r.height - 9 };
          archRectDirty = false;
          return cachedArchRect;
        }
      }
      return { x: vw - 270, y: 88, w: 224, h: 360 };
    }

    function getSillRect() {
      const sill = document.querySelector(".study-arch-window .arch-window-sill");
      if (sill) {
        const r = sill.getBoundingClientRect();
        if (r.width > 40) return r;
      }
      const a = getArchRect();
      return { left: a.x - 6, top: a.y + a.h + 2, width: a.w + 12, height: 12, right: a.x + a.w + 6, bottom: a.y + a.h + 14 };
    }

    function getAvailablePerches() {
      const perches = [];
      const sill = getSillRect();
      perches.push({
        kind: "sill",
        zone: "sill", // Fixed viewport sill -> NEVER startled by main-page scrolling!
        label: "胡桃木窗台",
        x: sill.left + sill.width * (0.24 + Math.random() * 0.52),
        y: sill.top + 2,
        minX: sill.left + 26,
        maxX: sill.right - 26,
        facingLeft: true,
        el: null,
        lastTop: sill.top,
        weight: seeds.length > 0 ? 7.2 : 2.8
      });

      // Scrollable Main-Page Cards (zone: "page" -> STARTLED into flight when user scrolls the page!)
      const activeView = document.querySelector(".workspace-view:not([hidden])");
      const pageCandidates = activeView
        ? Array.from(activeView.querySelectorAll(".grid-card, .diary-editor-card, .bookshelf-stage, .vault-card, .review-card, .walnut-shelf-tier"))
        : [];
      let addedPagePerches = 0;
      for (const el of pageCandidates) {
        if (addedPagePerches >= 2) break;
        const cr = el.getBoundingClientRect();
        if (cr.width > 220 && cr.top > 110 && cr.top < vh - 140 && cr.right < vw - 180) {
          const ratio = addedPagePerches === 0 ? 0.52 + Math.random() * 0.24 : 0.34 + Math.random() * 0.28;
          perches.push({
            kind: addedPagePerches === 0 ? "page_card_center" : "page_card_lower",
            zone: "page",
            label: "案头宣纸笺边",
            x: cr.left + cr.width * ratio,
            y: cr.top + 1,
            minX: cr.left + 44,
            maxX: cr.right - 44,
            facingLeft: Math.random() < 0.6,
            el,
            lastTop: cr.top,
            weight: addedPagePerches === 0 ? 2.5 : 1.7
          });
          addedPagePerches++;
        }
      }

      // Standing Vintage Brass Desk Lamp shade top (fixed desk -> NOT startled by scroll)
      if (document.body.dataset.lampFit === "full") {
        const lampEl = document.getElementById("desk-lamp-fixture-dock");
        if (lampEl) {
          const lr = lampEl.getBoundingClientRect();
          if (lr.width > 60 && lr.top > 180 && lr.bottom <= vh + 20) {
            const isCozy =
              document.body.classList.contains("dark-mode") ||
              getWeather() === "rain" ||
              getWeather() === "snow";
            perches.push({
              kind: "lamp",
              zone: "desk",
              label: "黄铜复古台灯",
              x: lr.left + lr.width * 0.48,
              y: lr.top + lr.height * 0.25,
              minX: lr.left + lr.width * 0.42,
              maxX: lr.left + lr.width * 0.54,
              facingLeft: true,
              el: null,
              lastTop: lr.top,
              weight: isCozy ? 3.0 : 1.3
            });
          }
        }
      }

      // Beside Song-Dynasty Celadon Teacup (fixed desk -> NOT startled by scroll)
      if (document.body.dataset.teaFit === "full") {
        const teaEl = document.getElementById("desk-tea-dock");
        if (teaEl) {
          const tr = teaEl.getBoundingClientRect();
          if (tr.width > 40 && tr.bottom <= vh) {
            perches.push({
              kind: "tea_side",
              zone: "desk",
              label: "青瓷温茶之畔",
              x: tr.right + 16,
              y: tr.bottom - 10,
              minX: tr.right + 10,
              maxX: tr.right + 34,
              facingLeft: true,
              el: null,
              lastTop: tr.bottom,
              weight: 1.5
            });
          }
        }
      }

      return perches;
    }

    function pickPerch(preferKind = null, excludeZone = null) {
      const list = getAvailablePerches().filter((p) => !excludeZone || p.zone !== excludeZone);
      if (!list.length) return null;
      if (preferKind) {
        const found = list.find((p) => p.kind === preferKind || p.zone === preferKind);
        if (found) return found;
      }
      const free = list.filter((p) => !birds.some((b) => b.perch?.kind === p.kind && (b.phase === "perched" || b.phase === "landing")));
      const pool = free.length ? free : list;
      const totalW = pool.reduce((sum, p) => sum + p.weight, 0);
      let r = Math.random() * totalW;
      for (const p of pool) {
        r -= p.weight;
        if (r <= 0) return p;
      }
      return pool[0];
    }

    /* -------------------- 7. ECOLOGICAL SPECIES SELECTION (REGIONAL + DAILY 2-SPECIES CAP!) -------------------- */
    function pickEcologicalSpecies(explicitId = null, forIndoorVisit = true) {
      if (explicitId && SPECIES_MAP[explicitId]) {
        const chosen = SPECIES_MAP[explicitId];
        if (forIndoorVisit) {
          const roster = ensureDailyRosterFresh();
          if (!roster.ids.includes(chosen.id) && roster.ids.length < MAX_DAILY_SPECIES) {
            roster.ids.push(chosen.id);
            saveJournal(journal);
          }
        }
        return chosen;
      }
      if (!SPECIES_CATALOG.length) return null;

      const roster = ensureDailyRosterFresh();
      // STRICT DAILY CAP: Max 2 distinct bird species may fly indoors per Beijing day (unlimited visits per species!)
      if (forIndoorVisit && roster.ids.length >= MAX_DAILY_SPECIES) {
        const todayPool = roster.ids.map((id) => SPECIES_MAP[id]).filter(Boolean);
        if (todayPool.length) {
          // If one of today's 2 species is a pigeon and daily letter is unclaimed, slightly favor it
          const unclaimedPigeon = isDailyPigeonLetterAvailable() ? todayPool.find((s) => s.isPigeon) : null;
          if (unclaimedPigeon && Math.random() < 0.62) return unclaimedPigeon;
          return todayPool[Math.floor(Math.random() * todayPool.length)];
        }
      }

      const activeScene = window.StudyWindowScenes?.getActiveScene?.();
      const sceneId = activeScene?.id || "campus_jiangwan";
      const phase = document.body.getAttribute("data-time-phase") || "afternoon";
      const weather = getWeather();
      const clk = getBridge()?.getStudyClockNow?.();
      const month = clk?.month || new Date().getMonth() + 1;
      const season =
        window.StudyWindowScenes?.resolveEffectiveSeason?.(month) ||
        (month >= 3 && month <= 5 ? "spring" : month >= 6 && month <= 8 ? "summer" : month >= 9 && month <= 11 ? "autumn" : "winter");
      const hasSeeds = seeds.length > 0;
      const mailWaiting = isDailyPigeonLetterAvailable();
      const alreadyHasPigeonToday = roster.ids.some((id) => SPECIES_MAP[id]?.isPigeon);

      // If 1 species already visited today, 28% chance a same-species buddy joins; 72% chance discover 2nd daily species!
      if (forIndoorVisit && roster.ids.length === 1 && Math.random() < 0.28) {
        const firstSp = SPECIES_MAP[roster.ids[0]];
        if (firstSp) return firstSp;
      }

      // Strict regional ecology: draw ONLY from birds native/authentic to the active window scene!
      const regionalPool = SPECIES_CATALOG.filter(
        (sp) => sp.region === sceneId || (sp.scenes || []).includes(sceneId)
      );
      const candidates = regionalPool.length ? regionalPool : SPECIES_CATALOG;

      const weighted = candidates.map((sp) => {
        const isNativePrimary = sp.region === sceneId;
        let w = sp.rarity === "common" ? 3.0 : sp.rarity === "uncommon" ? 2.0 : 1.25;

        // Primary signature species of this exact landmark strongly lead over secondary regional neighbors
        w *= isNativePrimary ? 4.8 : 1.0;

        if ((sp.seasons || []).includes(season)) w *= 1.45;
        if ((sp.weathers || []).includes(weather)) w *= 1.35;
        if ((sp.phases || []).includes(phase)) w *= 1.5;

        // Nocturnal owls strongly prefer night/dusk
        if (sp.owlStyle) {
          if (phase === "night") w *= 3.4;
          else if (phase !== "dusk" && weather !== "snow") w *= 0.14;
        }

        // Unclaimed daily Carrier Pigeon Letter gently boosts this region's messenger pigeon
        if (sp.isPigeon && mailWaiting && !alreadyHasPigeonToday) {
          w *= 2.2;
        }

        // Millet boosts uncommon & rare regional visitors!
        if (hasSeeds && sp.rarity !== "common") w *= 2.1;

        // Slight nudge toward undiscovered regional species
        if (!journal.species[sp.id]) w *= 1.35;

        // If 1 species is already in today's roster, gently prefer a distinct 2nd species
        if (forIndoorVisit && roster.ids.length === 1 && roster.ids[0] === sp.id) {
          w *= 0.15;
        }
        return { sp, w };
      });

      const sum = weighted.reduce((a, b) => a + b.w, 0);
      let r = Math.random() * sum;
      let picked = SPECIES_CATALOG[0];
      for (const item of weighted) {
        r -= item.w;
        if (r <= 0) {
          picked = item.sp;
          break;
        }
      }

      if (forIndoorVisit && !roster.ids.includes(picked.id) && roster.ids.length < MAX_DAILY_SPECIES) {
        roster.ids.push(picked.id);
        saveJournal(journal);
      }
      return picked;
    }

    /* -------------------- 8. SMOOTH C1-CONTINUOUS HERMITE FLIGHT ENGINE (ZERO FLASH-CUT!) -------------------- */
    function clipToArch(rect) {
      const r = Math.min(rect.w / 2, rect.h / 2);
      const x1 = rect.x;
      const x2 = rect.x + rect.w;
      const yArch = rect.y + r;
      const yBot = rect.y + rect.h;
      ctx.beginPath();
      ctx.moveTo(x1, yArch);
      ctx.arc(x1 + r, yArch, r, Math.PI, 0, false);
      ctx.lineTo(x2, yBot);
      ctx.lineTo(x1, yBot);
      ctx.closePath();
      ctx.clip();
    }

    function isInsideArch(x, y, arch, pad = 0) {
      return x >= arch.x - pad && x <= arch.x + arch.w + pad && y >= arch.y - pad && y <= arch.y + arch.h + pad;
    }

    function isCanvasSuppressed() {
      const bCls = document.body.classList;
      return (
        document.hidden ||
        bCls.contains("is-auth-visible") ||
        bCls.contains("is-printing-diary-book") ||
        bCls.contains("is-book-launching") ||
        bCls.contains("is-reader-open") ||
        bCls.contains("is-privacy-veil-open") ||
        document.body.dataset.windowFit !== "full"
      );
    }

    function ensureLoop() {
      if (rafId) return;
      if (isCanvasSuppressed()) {
        releaseCanvasMemory();
        return;
      }
      if (!hasActiveVisuals()) {
        releaseCanvasMemory();
        return;
      }
      archRectDirty = true;
      ensureCanvasBacked();
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }

    const moBirdSuppress = new MutationObserver(() => {
      archRectDirty = true;
      if (isCanvasSuppressed()) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        hideHoverPill();
        releaseCanvasMemory();
      } else if (!rafId && hasActiveVisuals()) {
        ensureLoop();
      }
    });
    moBirdSuppress.observe(document.body, { attributes: true, attributeFilter: ["class", "data-window-fit"] });

    function evalCubicBezier(p0, p1, p2, p3, t) {
      const omt = 1 - t;
      const omt2 = omt * omt;
      const t2 = t * t;
      const x = omt2 * omt * p0.x + 3 * omt2 * t * p1.x + 3 * omt * t2 * p2.x + t2 * t * p3.x;
      const y = omt2 * omt * p0.y + 3 * omt2 * t * p1.y + 3 * omt * t2 * p2.y + t2 * t * p3.y;
      const dx = 3 * omt2 * (p1.x - p0.x) + 6 * omt * t * (p2.x - p1.x) + 3 * t2 * (p3.x - p2.x);
      const dy = 3 * omt2 * (p1.y - p0.y) + 6 * omt * t * (p2.y - p1.y) + 3 * t2 * (p3.y - p2.y);
      return { x, y, dx, dy };
    }

    function assignFlightSegment(b, targetX, targetY, targetScale, dur, nextPhase, optsSeg = {}) {
      const wasPerched =
        b.phase === "perched" || b.phase === "pecking" || b.phase === "hopping" || b.phase === "lingering_closed";
      const p0 = { x: b.x, y: b.y };
      const p3 = { x: targetX, y: targetY };
      const dx = p3.x - p0.x;
      const dy = p3.y - p0.y;
      const safeDur = Math.max(0.45, dur);
      const arcLift = optsSeg.arcLift !== undefined ? optsSeg.arcLift : Math.min(115, Math.max(36, Math.abs(dx) * 0.22));

      // True C1-continuous tangent matching: if already airborne, carry outgoing velocity smoothly into p1!
      let p1;
      if (optsSeg.p1) {
        p1 = optsSeg.p1;
      } else if (!wasPerched && Math.hypot(b.vx, b.vy) > 25) {
        const vScale = safeDur * 0.28;
        const maxTang = Math.max(70, Math.hypot(dx, dy) * 0.45);
        const tx = Math.max(-maxTang, Math.min(maxTang, b.vx * vScale));
        const ty = Math.max(-maxTang, Math.min(maxTang, b.vy * vScale));
        p1 = { x: p0.x + tx, y: p0.y + ty - arcLift * 0.22 };
      } else {
        // Gentle upward takeoff launch off perch (zero sudden Y teleport!)
        p1 = { x: p0.x + dx * 0.3, y: p0.y - Math.max(34, arcLift * 0.85) };
      }

      const p2 = optsSeg.p2 || {
        x: p0.x + dx * 0.72,
        y: p0.y + dy * 0.68 - arcLift * 0.55
      };

      // Pre-seed initial velocity & heading so Frame 0 of flight NEVER draws stale vx=0!
      const initTanX = 3 * (p1.x - p0.x) / safeDur;
      const initTanY = 3 * (p1.y - p0.y) / safeDur;
      if (wasPerched || Math.hypot(b.vx, b.vy) < 18) {
        b.vx = initTanX;
        b.vy = initTanY;
        if (Math.abs(initTanX) > 10) b.facingLeft = initTanX < 0;
        b.smoothPitch = Math.max(-0.42, Math.min(0.42, Math.atan2(initTanY, Math.max(40, Math.abs(initTanX)))));
      }

      b.flight = {
        p0,
        p1,
        p2,
        p3,
        startScale: b.scale, // NEVER jump scale mid-flight!
        endScale: targetScale,
        startAlpha: b.alpha !== undefined ? b.alpha : 1,
        fadeOutEnd: Boolean(optsSeg.fadeOutEnd),
        elapsed: optsSeg.delay ? -optsSeg.delay : 0,
        dur: safeDur,
        easeMode: optsSeg.easeMode || "smooth",
        nextPhase
      };
    }

    function spawnMotes(x, y, sp, count = 2, burst = false) {
      for (let i = 0; i < count; i++) {
        motes.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * (burst ? 62 : 20) - (burst ? 16 : 0),
          vy: (Math.random() - 0.35) * (burst ? 40 : 12) + 12,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 3.6,
          len: 3.2 + Math.random() * 2.8,
          age: 0,
          maxAge: 1.0 + Math.random() * 0.65,
          color: i % 2 === 0 ? sp.belly : sp.featherAccent || sp.back
        });
      }
      if (motes.length > 42) motes.splice(0, motes.length - 42);
    }

    function spawnFloatingNote(x, y, text, isWhisper = false) {
      notes.push({
        x: Math.max(120, Math.min(vw - 120, x)),
        y,
        text,
        isWhisper,
        age: 0,
        maxAge: isWhisper ? 3.4 : 1.7
      });
      ensureLoop();
    }

    function spawnRainDroplets(x, y) {
      for (let i = 0; i < 7; i++) {
        const ang = -Math.PI * (0.15 + Math.random() * 0.7);
        const spd = 48 + Math.random() * 58;
        droplets.push({
          x,
          y: y - 10,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 12,
          r: 1.3 + Math.random() * 1.1,
          age: 0,
          maxAge: 0.62 + Math.random() * 0.25
        });
      }
    }

    function dropCollectibleFeather(x, y, sp, fromSill = false) {
      if (feathers.length >= 3) feathers.shift();
      const arch = getArchRect();
      const dropX = fromSill
        ? Math.max(120, arch.x - (34 + Math.random() * 38))
        : Math.max(96, Math.min(vw - 64, x + (Math.random() - 0.5) * 26));
      const targetY = Math.min(vh - 46, y + (fromSill ? 24 + Math.random() * 32 : 48 + Math.random() * 44));
      feathers.push({
        id: nextBirdId++,
        species: sp,
        x: dropX,
        y: y - 4,
        startY: y - 4,
        targetY,
        swayPhase: Math.random() * Math.PI * 2,
        rot: -0.4 + Math.random() * 0.8,
        age: 0,
        maxAge: 18,
        settled: false
      });
      syncJournalBadgeUi();
      ensureLoop();
    }

    /* -------------------- 9. BIRD FACTORIES & VARIED EXIT ROUTES -------------------- */
    function buildFlybyBird(sp, delaySec = 0, scaleMul = 1) {
      const arch = getArchRect();
      const leftToRight = Math.random() < 0.52;
      const yBase = arch.y + arch.h * (0.16 + Math.random() * 0.36);
      const xStart = leftToRight ? arch.x - 36 : arch.x + arch.w + 36;
      const xEnd = leftToRight ? arch.x + arch.w + 38 : arch.x - 38;
      const sc = (0.5 + Math.random() * 0.14) * scaleMul;
      const b = {
        id: nextBirdId++,
        species: sp,
        mode: "flyby",
        phase: "flyby",
        x: xStart,
        y: yBase,
        vx: leftToRight ? 95 : -95,
        vy: 0,
        smoothPitch: 0,
        scale: sc,
        alpha: 1,
        facingLeft: !leftToRight,
        flapPhase: Math.random() * Math.PI * 2,
        glideClock: Math.random() * 6,
        urgentFlap: false,
        perch: null,
        perchTimer: 0,
        lingerTimer: 0,
        hopsDone: 0,
        visitsDone: 0,
        giftedFeather: false,
        greeted: false,
        isWet: false,
        shakeTimer: 0,
        happyTimer: 0,
        preenTimer: 0,
        blinkTimer: 0,
        nextBlinkAt: 2.2,
        headTilt: 0,
        peckPitch: 0,
        peckState: null,
        flight: null,
        moteCooldown: 0.9
      };
      assignFlightSegment(b, xEnd, yBase + (Math.random() - 0.5) * 32, sc, 3.1 + Math.random() * 1.2, "done", {
        delay: delaySec,
        arcLift: 24 + Math.random() * 24,
        easeMode: "linear"
      });
      return b;
    }

    function buildIndoorVisitor(sp, preferPerchKind = null) {
      const arch = getArchRect();
      const startX = arch.x + arch.w * (0.35 + Math.random() * 0.3);
      const startY = arch.y + arch.h * (0.22 + Math.random() * 0.22);
      const isRainy = getWeather() === "rain";
      const targetPerch = pickPerch(preferPerchKind || (seeds.length > 0 ? "sill" : null));

      const b = {
        id: nextBirdId++,
        species: sp,
        mode: "visit",
        phase: "entering",
        x: startX,
        y: startY,
        vx: -145,
        vy: 26,
        smoothPitch: 0.14,
        scale: 0.38,
        alpha: 0.05,
        facingLeft: true,
        flapPhase: Math.random() * Math.PI * 2,
        glideClock: Math.random() * 6,
        urgentFlap: false,
        perch: targetPerch,
        perchTimer: 0,
        lingerTimer: 0,
        hopsDone: 0,
        visitsDone: 0,
        giftedFeather: false,
        greeted: false,
        isWet: isRainy,
        shakeTimer: 0,
        happyTimer: 0,
        preenTimer: 0,
        blinkTimer: 0,
        nextBlinkAt: 1.8 + Math.random() * 2.2,
        headTilt: 0,
        peckPitch: 0,
        peckState: null,
        flight: null,
        moteCooldown: 0.65
      };

      const entryMidX =
        targetPerch?.kind === "sill" && seeds.length > 0
          ? Math.max(vw * 0.64, arch.x - 86)
          : vw * (0.42 + Math.random() * 0.2);
      const entryMidY =
        targetPerch?.kind === "sill" && seeds.length > 0
          ? arch.y + arch.h * 0.62
          : vh * (0.24 + Math.random() * 0.22);

      assignFlightSegment(b, entryMidX, entryMidY, 1.0, 1.48, "cruising", {
        arcLift: 34,
        easeMode: "smooth"
      });
      recordSpeciesEncounter(sp);
      getBridge()?.studySoundscape?.playBirdSong?.(sp.voice);
      return b;
    }

    function sendBirdToLandOnPerch(b, perch) {
      b.perch = perch;
      b.peckState = null;
      b.hopData = null;
      const dist = Math.hypot(perch.x - b.x, perch.y - b.y);
      const dur = Math.max(0.75, Math.min(1.5, dist / 330));
      assignFlightSegment(b, perch.x, perch.y, 1.02, dur, "perched", {
        p2: { x: perch.x + (b.x > perch.x ? 26 : -26), y: perch.y - 32 },
        arcLift: 46,
        easeMode: "decel"
      });
      b.phase = "landing";
    }

    function sendBirdOutOpenWindow(b) {
      const arch = getArchRect();
      b.perch = null;
      b.peckState = null;
      b.hopData = null;
      // Fly cleanly through the open window arch into the upper outdoor horizon while fading softly out!
      const exitX = arch.x + arch.w * (0.34 + Math.random() * 0.32);
      const exitY = arch.y + arch.h * (0.18 + Math.random() * 0.2);
      const dist = Math.hypot(exitX - b.x, exitY - b.y);
      const dur = Math.max(1.15, Math.min(1.85, dist / 390));
      assignFlightSegment(b, exitX, exitY, 0.34, dur, "done", {
        arcLift: 68,
        easeMode: "accel",
        fadeOutEnd: true
      });
      b.phase = "exiting_window";
    }

    // Varied natural off-screen exit paths (used when window is closed OR startled away!)
    function sendBirdOffscreenVaried(b, routeHint = null) {
      const routes = ["bottom_left", "top_left", "top_center", "left_mid"];
      const route = routeHint || routes[Math.floor(Math.random() * routes.length)];
      let targetX;
      let targetY;
      let arcLift = 58;
      if (route === "bottom_left") {
        targetX = -110;
        targetY = vh + 80;
        arcLift = 48;
      } else if (route === "top_left") {
        targetX = -100;
        targetY = -70;
        arcLift = 65;
      } else if (route === "top_center") {
        targetX = vw * (0.28 + Math.random() * 0.34);
        targetY = -85;
        arcLift = 42;
      } else {
        targetX = -115;
        targetY = vh * (0.28 + Math.random() * 0.36);
        arcLift = 54;
      }

      const dist = Math.hypot(targetX - b.x, targetY - b.y);
      const dur = Math.max(1.1, Math.min(2.0, dist / 460));
      b.mode = "escape";
      b.perch = null;
      b.peckState = null;
      b.hopData = null;
      b.urgentFlap = true;
      assignFlightSegment(b, targetX, targetY, Math.max(0.88, b.scale), dur, "done", {
        arcLift,
        easeMode: "accel"
      });
      b.phase = `escape_${route}`;
      b.exitRoute = route;
      spawnMotes(b.x, b.y, b.species, 4, true);
    }

    /* -------------------- 10. TWO-BIRD SOCIAL PLAY DIRECTOR (4 ADORABLE INTERACTIONS!) -------------------- */
    function maybeTriggerPairPlay(dt) {
      const visitors = birds.filter((b) => b.mode === "visit");
      if (visitors.length < 2) return;
      pairInteractionCooldown -= dt;
      if (pairInteractionCooldown > 0) return;

      const [b1, b2] = visitors;
      if (!b1 || !b2) return;
      if (b1.phase !== "perched" || b2.phase !== "perched") return;

      pairInteractionCooldown = 11 + Math.random() * 10;
      const roll = Math.random();

      // 1. Cozy Side-by-Side Snuggle & Head-Tilt Preening on the same perch!
      if (roll < 0.36 && b1.perch && (b1.perch.maxX - b1.perch.minX) >= 54) {
        const partnerX = Math.max(
          b1.perch.minX + 8,
          Math.min(b1.perch.maxX - 8, b1.x + (b1.x > (b1.perch.minX + b1.perch.maxX) * 0.5 ? -30 : 30))
        );
        const snugglePerch = { ...b1.perch, x: partnerX, facingLeft: partnerX > b1.x };
        if (b2.perch?.kind === b1.perch.kind) {
          b2.phase = "hopping";
          b2.hopData = { x0: b2.x, y0: b2.y, x1: partnerX, dur: 0.3, elapsed: 0 };
        } else {
          sendBirdToLandOnPerch(b2, snugglePerch);
        }
        b1.facingLeft = b1.x > partnerX;
        b1.happyTimer = 1.0;
        b1.perchTimer = Math.max(b1.perchTimer, 12);
        b2.perchTimer = Math.max(b2.perchTimer, 12);
        spawnFloatingNote((b1.x + partnerX) * 0.5, b1.y - 34, "♪", false);
        getBridge()?.studySoundscape?.playBirdChirp?.(false);
        return;
      }

      // 2. Tandem Playful Air Chase across the Study!
      if (roll < 0.72) {
        const cx = vw * (0.3 + Math.random() * 0.28);
        const cy = vh * (0.24 + Math.random() * 0.24);
        b1.perch = null;
        b2.perch = null;
        assignFlightSegment(b1, cx, cy, 1.06, 1.5, "after_cruise", { arcLift: 64, easeMode: "smooth" });
        b1.phase = "tandem_play";
        assignFlightSegment(b2, cx + 38, cy + 16, 1.02, 1.68, "after_cruise", {
          delay: 0.18,
          arcLift: 74,
          easeMode: "smooth"
        });
        b2.phase = "tandem_play";
        spawnFloatingNote(b1.x, b1.y - 26, "♫", false);
        getBridge()?.studySoundscape?.playBirdSong?.(b1.species.voice);
        return;
      }

      // 3. Call-and-Response Duet Singing!
      b1.happyTimer = 0.9;
      b1.facingLeft = b2.x < b1.x;
      b2.facingLeft = b1.x < b2.x;
      spawnFloatingNote(b1.x, b1.y - 28, "♪", false);
      getBridge()?.studySoundscape?.playBirdSong?.(b1.species.voice);
      window.setTimeout(() => {
        if (birds.includes(b2) && b2.phase === "perched") {
          b2.happyTimer = 0.9;
          spawnFloatingNote(b2.x, b2.y - 28, "♫", false);
          getBridge()?.studySoundscape?.playBirdSong?.(b2.species.voice);
        }
      }, 480);
    }

    /* -------------------- 11. ORGANIC PHYSICS-SCATTERED MILLET (IRREGULAR CLUSTERS + GRAVITY BOUNCE) -------------------- */
    const MILLET_PALETTE_DAY = ["#F2DFA8", "#E6C166", "#D9A448", "#CFA04E", "#EBD082"];
    const MILLET_PALETTE_DARK = ["#F4E2B0", "#E8C36E", "#DCAA52", "#CCA054", "#EAD18A"];

    function gaussianRand() {
      let u = 0;
      let v = 0;
      while (u === 0) u = Math.random();
      while (v === 0) v = Math.random();
      return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    }

    function scatterSeedsOnSill() {
      if (!isWindowOpenFn()) {
        getBridge()?.showToast?.("请先左键推开书房拱窗，再往窗台撒米招鸟 ✦", 1800);
        return false;
      }
      const sill = getSillRect();
      // Keep natural accumulation up to 24 irregular grains (instead of resetting into a soldier line!)
      if (seeds.length > 14) seeds.splice(0, seeds.length - 10);

      // 1 main casual pinch cluster + 1 lighter satellite cluster + 2–3 rolled stray grains
      const mainCenter = sill.left + sill.width * (0.28 + Math.random() * 0.44);
      const subCenter = sill.left + sill.width * (mainCenter > sill.left + sill.width * 0.5 ? 0.24 + Math.random() * 0.18 : 0.58 + Math.random() * 0.18);
      const addCount = 13 + Math.floor(Math.random() * 5);

      for (let i = 0; i < addCount; i++) {
        let targetX;
        if (i < addCount * 0.6) {
          targetX = mainCenter + gaussianRand() * (sill.width * 0.085);
        } else if (i < addCount * 0.84) {
          targetX = subCenter + gaussianRand() * (sill.width * 0.065);
        } else {
          // Stray rolled grains scattered casually across the walnut ledge
          targetX = sill.left + sill.width * (0.12 + Math.random() * 0.76);
        }
        targetX = Math.max(sill.left + 16, Math.min(sill.right - 16, targetX));
        const targetY = sill.top + 1.0 + Math.random() * 4.2;
        const dropHeight = 18 + Math.random() * 24;
        const hueIdx = Math.floor(Math.random() * MILLET_PALETTE_DAY.length);
        const startX = targetX + (Math.random() - 0.5) * 14;
        const sillFracX = sill.width > 0 ? (targetX - sill.left) / sill.width : 0.5;
        const sillOffsetY = targetY - sill.top;

        seeds.push({
          id: nextBirdId++,
          x: startX,
          targetX,
          sillFracX,
          sillOffsetY,
          y: targetY - dropHeight,
          targetY,
          vx: (targetX - startX) * 2.2,
          vy: 15 + Math.random() * 35,
          bounces: 0,
          settled: false,
          rx: 1.4 + Math.random() * 1.05,
          ry: 0.75 + Math.random() * 0.52,
          rot: Math.random() * Math.PI,
          hueIdx
        });
      }

      getBridge()?.studySoundscape?.playSeedScatter?.();
      syncJournalBadgeUi();
      ensureLoop();

      // Call perched indoor bird over to windowsill, or gently invite a wild bird within 5–14s!
      const indoorBirds = birds.filter((b) => b.mode === "visit");
      const awayBird = indoorBirds.find((b) => b.phase === "perched" && b.perch?.kind !== "sill");
      if (awayBird) {
        const sillPerch = pickPerch("sill");
        if (sillPerch) sendBirdToLandOnPerch(awayBird, sillPerch);
      }
      if (indoorBirds.length < MAX_INDOOR_BIRDS) {
        quietOpenSession = false;
        clearSpawnTimer();
        const inviteMs = 4800 + Math.random() * 9500; // Natural 5–14s response to scattered millet!
        spawnTimer = window.setTimeout(() => {
          spawnTimer = null;
          if (isWindowOpenFn() && !isCanvasSuppressed() && getIndoorCount() < MAX_INDOOR_BIRDS) {
            spawn("visit", null, "sill");
          }
          scheduleNextSpawn(false);
        }, inviteMs);
      }

      getBridge()?.showToast?.("已向胡桃木窗台轻撒一撮小米 · 静候飞羽循香而来 ✦", 2100);
      return true;
    }

    function getIndoorCount() {
      return birds.filter((b) => b.mode === "visit").length;
    }

    /* -------------------- 12. ORGANIC ARRIVAL SCHEDULER (6s–300s RANDOM + QUIET OPTION!) -------------------- */
    function spawn(forcedMode = null, forcedSpeciesId = null, preferPerchKind = null) {
      if (REDUCED_MOTION && !forcedMode) return null;
      if (isCanvasSuppressed() && !forcedMode) return null;
      if (!forcedMode && getIndoorCount() >= MAX_INDOOR_BIRDS) return null;

      const mode =
        forcedMode === "flyby" || forcedMode === "visit"
          ? forcedMode
          : seeds.length > 0
            ? "visit"
            : Math.random() < 0.76
              ? "visit"
              : "flyby";

      const sp = pickEcologicalSpecies(forcedSpeciesId, mode === "visit");
      if (!sp) return null;

      if (mode === "flyby") {
        const b1 = buildFlybyBird(sp, 0, 1);
        birds.push(b1);
        if (!forcedMode && Math.random() < 0.32 && birds.length < 3) {
          birds.push(buildFlybyBird(sp, 0.34, 0.85));
        }
        ensureLoop();
        return b1;
      }

      const visitor = buildIndoorVisitor(sp, preferPerchKind);
      birds.push(visitor);
      ensureLoop();
      return visitor;
    }

    function clearSpawnTimer() {
      if (spawnTimer) {
        window.clearTimeout(spawnTimer);
        spawnTimer = null;
      }
    }

    function rollOrganicDelayMs(isInitialOpen) {
      if (seeds.length > 0) {
        return 6000 + Math.random() * 14000; // 6s–20s when millet is waiting on the sill
      }
      // Natural weighted random spanning 6 seconds to 300 seconds (5 minutes)!
      const tier = Math.random();
      if (isInitialOpen) {
        if (tier < 0.32) return 6000 + Math.random() * 20000;      // 6s – 26s
        if (tier < 0.68) return 26000 + Math.random() * 84000;     // 26s – 110s (~1.8 min)
        return 110000 + Math.random() * 190000;                    // 1.8 min – 5.0 min
      }
      if (tier < 0.28) return 14000 + Math.random() * 28000;       // 14s – 42s (2nd buddy joins!)
      if (tier < 0.66) return 42000 + Math.random() * 98000;       // 42s – 2.3 min
      return 140000 + Math.random() * 160000;                      // 2.3 min – 5.0 min
    }

    function scheduleNextSpawn(isInitialOpen = false) {
      clearSpawnTimer();
      if (!isWindowOpenFn() || REDUCED_MOTION) return;

      // ~22% quiet open-window chance: enjoy pure wind & view unless millet is scattered!
      if (isInitialOpen && seeds.length === 0 && Math.random() < 0.22) {
        quietOpenSession = true;
        return;
      }
      if (quietOpenSession && seeds.length === 0) return;

      const delayMs = rollOrganicDelayMs(isInitialOpen);
      spawnTimer = window.setTimeout(() => {
        spawnTimer = null;
        if (!isWindowOpenFn()) return;
        if (!isCanvasSuppressed() && getIndoorCount() < MAX_INDOOR_BIRDS) {
          spawn();
        }
        scheduleNextSpawn(false);
      }, delayMs);
    }

    /* -------------------- 13. INTERACTION: GREETING, PIGEON LETTERS & PAGE-SCROLL STARTLE -------------------- */
    function greetBird(b) {
      if (!b || b.mode !== "visit") return;
      const sp = b.species;
      b.happyTimer = 1.3;
      b.greeted = true;
      if (b.phase === "perched") {
        b.perchTimer = Math.max(b.perchTimer, 7.5);
      }

      // CARRIER PIGEON LETTER (飞鸽传书): Max 1 letter opened per Beijing day!
      if (sp.isPigeon && isDailyPigeonLetterAvailable()) {
        hideHoverPill();
        spawnMotes(b.x, b.y - 10, sp, 7, true);
        spawnFloatingNote(b.x, b.y - 46, `✉ ${sp.name} 衔来今日飞鸽传书`, true);
        if (!b.giftedFeather) {
          b.giftedFeather = true;
          dropCollectibleFeather(b.x, b.y, sp, b.perch?.kind === "sill");
        }
        claimDailyPigeonLetter(sp);
        ensureLoop();
        return;
      }

      getBridge()?.studySoundscape?.playBirdSong?.(sp.voice);
      spawnMotes(b.x, b.y - 10, sp, 4, true);
      spawnFloatingNote(b.x + 12, b.y - 24, "♪", false);

      const whisper =
        sp.isPigeon && !isDailyPigeonLetterAvailable()
          ? "「今日传书已启封，鸽儿只是来陪你歇歇脚」"
          : sp.whispers[Math.floor(Math.random() * sp.whispers.length)];
      hideHoverPill();
      spawnFloatingNote(b.x, b.y - 54, `${sp.name} ${whisper}`, true);

      if (!b.giftedFeather) {
        b.giftedFeather = true;
        dropCollectibleFeather(b.x, b.y, sp, b.perch?.kind === "sill");
        getBridge()?.showToast?.(`「${sp.name}」欣然回啼，落下一枚水彩飞羽（点羽可收）✦`, 2400);
      }
      ensureLoop();
    }

    // Window-Close Handler: varied directions + optional brief lingering stay!
    function handleWindowClosedForIndoorBirds() {
      let immediate = 0;
      let lingering = 0;

      for (const b of birds) {
        if (b.mode !== "visit") continue;
        const isPerched = b.phase === "perched" || b.phase === "pecking" || b.phase === "hopping";
        // ~45% of perched birds linger curiously for 2.5–6.5s before smoothly flying off!
        if (isPerched && Math.random() < 0.45) {
          b.phase = "lingering_closed";
          b.peckState = null;
          b.hopData = null;
          b.lingerTimer = 2.5 + Math.random() * 4.0;
          b.facingLeft = false; // looks curiously back toward the shut window!
          spawnFloatingNote(b.x, b.y - 28, "♪", false);
          lingering++;
        } else {
          sendBirdOffscreenVaried(b);
          immediate++;
        }
      }

      if (immediate > 0) {
        getBridge()?.studySoundscape?.playBirdChirp?.(true);
      }
      if (immediate > 0 || lingering > 0) {
        hideHoverPill();
        ensureLoop();
      }
      return { immediate, lingering, total: immediate + lingering };
    }

    // Page-Scroll Startle: ONLY startles birds perched on scrollable main-page cards (NOT windowsill or desk!)
    function startlePagePerchedBirds(scrollDeltaPx = 30) {
      let startled = 0;
      for (const b of birds) {
        if (b.mode !== "visit") continue;
        if (b.perch?.zone !== "page") continue;
        if (b.phase !== "perched" && b.phase !== "hopping") continue;

        if (b.perch.el) {
          const curTop = b.perch.el.getBoundingClientRect().top;
          const shift = Math.abs(curTop - (b.perch.lastTop ?? curTop));
          if (shift < 14 && Math.abs(scrollDeltaPx) < 22) {
            b.y = curTop + 1;
            b.perch.lastTop = curTop;
            continue;
          }
        }

        // Startled flutter off the moving page card!
        spawnMotes(b.x, b.y - 8, b.species, 5, true);
        spawnFloatingNote(b.x, b.y - 34, "「！」", false);
        b.urgentFlap = true;
        if (isWindowOpenFn()) {
          if (Math.random() < 0.58) {
            // Flutter to safety on fixed windowsill or lamp!
            const safePerch = pickPerch("sill", "page") || pickPerch(null, "page");
            if (safePerch) {
              sendBirdToLandOnPerch(b, safePerch);
            } else {
              sendBirdOutOpenWindow(b);
            }
          } else {
            sendBirdOutOpenWindow(b);
          }
        } else {
          sendBirdOffscreenVaried(b);
        }
        startled++;
      }
      if (startled > 0) {
        getBridge()?.studySoundscape?.playBirdChirp?.(true);
        hideHoverPill();
        ensureLoop();
      }
      return startled;
    }

    let lastScrollY = window.scrollY || 0;
    const onAnyScroll = (ev) => {
      if (!birds.length) {
        if (ev.target === document || ev.target === window || ev.target === document.documentElement) {
          lastScrollY = window.scrollY || 0;
        }
        return;
      }
      // Only startle page-perched birds on genuine main-page scroll (never inner textarea or modal scrolling!)
      if (ev.target !== document && ev.target !== window && ev.target !== document.documentElement && ev.target !== document.body) {
        return;
      }
      const curY = window.scrollY || 0;
      const delta = curY - lastScrollY;
      lastScrollY = curY;
      startlePagePerchedBirds(delta);
    };
    window.addEventListener("scroll", onAnyScroll, { passive: true });

    /* -------------------- 14. HOVER PILL & CLICK HIT-TESTING -------------------- */
    let hoverPillShown = false;
    function hideHoverPill() {
      if (!hoverPillShown) return;
      hoverPillShown = false;
      if (hoverPill) {
        hoverPill.hidden = true;
        hoverPill.classList.remove("is-visible");
      }
      document.body.classList.remove("is-bird-hover");
    }

    function syncHoverPill(target, isFeather = false) {
      if (!hoverPill) return;
      if (!target) {
        hideHoverPill();
        return;
      }
      hoverPillShown = true;
      const sp = target.species;
      const x = Math.max(108, Math.min(vw - 108, target.x));
      const y = Math.max(54, target.y - (isFeather ? 26 : 44));
      hoverPill.style.left = `${Math.round(x)}px`;
      hoverPill.style.top = `${Math.round(y)}px`;
      if (hoverNameEl) {
        hoverNameEl.textContent = isFeather
          ? `${sp.name} · 飞羽`
          : `${sp.name} · ${sp.regionLabel}`;
      }
      if (hoverHintEl) {
        hoverHintEl.textContent = isFeather
          ? "点击拾取收入观鸟志"
          : sp.isPigeon && isDailyPigeonLetterAvailable()
            ? "点击拆阅今日飞鸽传书 ✉"
            : "轻触问候";
      }
      hoverPill.hidden = false;
      hoverPill.classList.add("is-visible");
      document.body.classList.add("is-bird-hover");
    }

    function findHitFeather(cx, cy) {
      for (let i = feathers.length - 1; i >= 0; i--) {
        const f = feathers[i];
        if (Math.hypot(cx - f.x, cy - f.y) <= 24) return f;
      }
      return null;
    }

    function findHitBird(cx, cy) {
      for (let i = birds.length - 1; i >= 0; i--) {
        const b = birds[i];
        if (b.mode !== "visit") continue;
        const perched = b.phase === "perched" || b.phase === "pecking" || b.phase === "hopping" || b.phase === "lingering_closed";
        const centerY = perched ? b.y - 12 : b.y;
        if (Math.hypot(cx - b.x, cy - centerY) <= 34) return b;
      }
      return null;
    }

    function handleInteractiveHit(cx, cy) {
      const hitF = findHitFeather(cx, cy);
      if (hitF) {
        const idx = feathers.indexOf(hitF);
        if (idx >= 0) feathers.splice(idx, 1);
        recordCollectedFeather(hitF.species);
        getBridge()?.studySoundscape?.playFeatherChime?.();
        spawnMotes(hitF.x, hitF.y, hitF.species, 6, true);
        spawnFloatingNote(hitF.x, hitF.y - 14, `✦ 拾得「${hitF.species.name}」飞羽`, true);
        getBridge()?.showToast?.(`已拾取「${hitF.species.name}」飞羽并收藏至《书房观鸟志》✦`, 2200);
        hideHoverPill();
        return true;
      }

      const hitB = findHitBird(cx, cy);
      if (hitB) {
        greetBird(hitB);
        return true;
      }
      return false;
    }

    document.addEventListener(
      "mousemove",
      (ev) => {
        const now = performance.now();
        const dtMs = Math.max(12, now - prevCursorTs);
        cursorSpeed = (Math.hypot(ev.clientX - prevCursorX, ev.clientY - prevCursorY) / dtMs) * 1000;
        prevCursorX = cursorX;
        prevCursorY = cursorY;
        prevCursorTs = now;
        cursorX = ev.clientX;
        cursorY = ev.clientY;

        if (!birds.length && !feathers.length) {
          hideHoverPill();
          return;
        }

        const hitF = findHitFeather(cursorX, cursorY);
        if (hitF) {
          hoveredFeatherId = hitF.id;
          hoveredBirdId = null;
          syncHoverPill(hitF, true);
          return;
        }
        hoveredFeatherId = null;

        const hitB = findHitBird(cursorX, cursorY);
        if (hitB) {
          hoveredBirdId = hitB.id;
          syncHoverPill(hitB, false);
          if (cursorSpeed > 1550 && hitB.phase === "perched" && !hitB.happyTimer) {
            const altPerch = pickPerch();
            if (altPerch && altPerch.kind !== hitB.perch?.kind) {
              spawnMotes(hitB.x, hitB.y - 10, hitB.species, 2, false);
              sendBirdToLandOnPerch(hitB, altPerch);
            }
          }
        } else {
          hoveredBirdId = null;
          hideHoverPill();
        }
      },
      { passive: true }
    );

    document.addEventListener("click", (ev) => {
      if (!birds.length && !feathers.length) return;
      const targetEl = ev.target;
      if (
        targetEl instanceof Element &&
        targetEl.closest(
          "button, a, input, textarea, select, [role='button'], .modal-dialog, .window-scene-popover, .vinyl-mixer-popover, #ambient-light-popover, #study-desk-popover, #study-space-menu, #dock-more-menu, #brass-clip-popover, #spine-color-popover, #tea-hover-hud, #lamp-hover-hud"
        )
      ) {
        return;
      }
      handleInteractiveHit(ev.clientX, ev.clientY);
    });

    window.addEventListener("study:entry-saved", () => {
      const companion = birds.find((b) => b.mode === "visit" && b.phase === "perched");
      if (companion) {
        companion.happyTimer = 0.9;
        spawnFloatingNote(companion.x + 8, companion.y - 26, "♪", false);
        getBridge()?.studySoundscape?.playBirdChirp?.(false);
      }
    });

    function drawCollectibleFeather(f, isDark, nowSec) {
      const sp = f.species;
      const alpha = f.age < 0.35 ? f.age / 0.35 : f.age > f.maxAge - 1.5 ? Math.max(0, (f.maxAge - f.age) / 1.5) : 1;
      const glow = 0.38 + 0.25 * Math.sin(nowSec * 3.8 + f.swayPhase);
      const isHover = hoveredFeatherId === f.id;

      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot + (f.settled ? 0 : Math.sin(nowSec * 2.4 + f.swayPhase) * 0.28));
      ctx.scale(isHover ? 1.24 : 1.05, isHover ? 1.24 : 1.05);
      ctx.globalAlpha = alpha;

      const ag = ctx.createRadialGradient(0, 0, 1, 0, 0, 16);
      ag.addColorStop(0, isDark ? `rgba(244, 212, 148, ${glow})` : `rgba(218, 168, 92, ${glow * 0.85})`);
      ag.addColorStop(1, "rgba(218, 168, 92, 0)");
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();

      const fg = ctx.createLinearGradient(-11, -3, 11, 3);
      fg.addColorStop(0, sp.featherColor);
      fg.addColorStop(0.62, sp.featherAccent || sp.belly);
      fg.addColorStop(1, sp.belly);
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.bezierCurveTo(-5, -5.2, 4, -4.6, 11, -0.4);
      ctx.bezierCurveTo(4, 4.4, -4, 4.2, -11, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 250, 238, 0.86)";
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-13.5, 0.4);
      ctx.quadraticCurveTo(0, -0.6, 10.5, -0.4);
      ctx.stroke();
      ctx.restore();
    }

    /* -------------------- 15. STRICT UPDATE-FIRST STEP (GUARANTEES ZERO GHOSTING & ZERO FLASH-CUT!) -------------------- */
    function updateBirdStep(b, dt, nowSec, arch, isDark, hasUnreadMail) {
      b.glideClock += dt;
      b.flapPhase += dt * (b.urgentFlap ? 18.2 : b.phase === "landing" ? 14.2 : 11.2);
      if (b.happyTimer > 0) b.happyTimer = Math.max(0, b.happyTimer - dt);
      if (b.shakeTimer > 0) b.shakeTimer = Math.max(0, b.shakeTimer - dt);
      if (b.preenTimer > 0) b.preenTimer = Math.max(0, b.preenTimer - dt);

      if (b.blinkTimer > 0) {
        b.blinkTimer = Math.max(0, b.blinkTimer - dt);
      } else {
        b.nextBlinkAt -= dt;
        if (b.nextBlinkAt <= 0) {
          b.blinkTimer = 0.13;
          b.nextBlinkAt = 2.4 + Math.random() * 3.8;
        }
      }

      // 1. Brief curious linger after window closes -> then smoothly fly off in a varied direction!
      if (b.phase === "lingering_closed") {
        b.lingerTimer -= dt;
        const idleTilt = Math.sin(nowSec * 2.1 + b.id) * 0.2;
        b.headTilt += (idleTilt - b.headTilt) * Math.min(1, dt * 5);
        if (b.lingerTimer <= 0) {
          sendBirdOffscreenVaried(b);
          // Fall through smoothly to flight branch below so we don't draw a stale perched frame!
        } else {
          drawPerchedBird(ctx, b, isDark, nowSec, hasUnreadMail);
          return false;
        }
      }

      // 2. Perched / Pecking / Hopping state (Unhurried 18–34s stays + micro-life!)
      if (b.phase === "perched" || b.phase === "pecking" || b.phase === "hopping") {
        // Keep page-perched birds softly aligned (throttled to ~8Hz instead of 60Hz layout reads)
        if (b.perch?.zone === "page" && b.perch.el && b.phase === "perched") {
          if (!b.perch._lastCheckSec || nowSec - b.perch._lastCheckSec >= 0.12) {
            b.perch._lastCheckSec = nowSec;
            const curTop = b.perch.el.getBoundingClientRect().top;
            if (Math.abs(curTop - b.perch.lastTop) > 14) {
              startlePagePerchedBirds(curTop - b.perch.lastTop);
              if (b.flight) {
                drawFlyingBird(ctx, b, isDark, true, hasUnreadMail, nowSec);
                return false;
              }
            } else {
              b.y = curTop + 1;
              b.perch.lastTop = curTop;
            }
          }
        }

        const distCursor = Math.hypot(cursorX - b.x, cursorY - (b.y - 12));
        if (distCursor < 185 && b.phase === "perched" && b.preenTimer <= 0) {
          b.facingLeft = cursorX < b.x;
          const targetTilt = Math.max(-0.34, Math.min(0.34, (cursorY - (b.y - 12)) / 180));
          b.headTilt += (targetTilt - b.headTilt) * Math.min(1, dt * 8);
        } else {
          const idleTilt = Math.sin(nowSec * 1.4 + b.id * 2.1) * 0.14;
          b.headTilt += (idleTilt - b.headTilt) * Math.min(1, dt * 4);
        }

        if (b.isWet && b.phase === "perched" && b.perchTimer < 22) {
          b.isWet = false;
          b.shakeTimer = 0.42;
          spawnRainDroplets(b.x, b.y);
        }

        // Hopping along perch edge
        if (b.phase === "hopping" && b.hopData) {
          b.hopData.elapsed += dt;
          const u = Math.min(1, b.hopData.elapsed / b.hopData.dur);
          b.x = b.hopData.x0 + (b.hopData.x1 - b.hopData.x0) * u;
          b.y = b.hopData.y0 - Math.sin(u * Math.PI) * 14;
          b.facingLeft = b.hopData.x1 < b.hopData.x0;
          if (u >= 1) {
            b.x = b.hopData.x1;
            b.y = b.hopData.y0;
            b.hopData = null;
            b.phase = "perched";
          }
          drawPerchedBird(ctx, b, isDark, nowSec, hasUnreadMail);
          return false;
        }

        // Windowsill millet pecking (supports 2 birds sharing grains cooperatively!)
        const settledSeeds = seeds.filter((s) => s.settled);
        if (b.perch?.kind === "sill" && b.phase !== "hopping" && (b.peckState || settledSeeds.length > 0)) {
          if (!b.peckState) {
            // Pick closest grain not directly under another pecking bird
            const otherSillBird = birds.find((o) => o !== b && o.perch?.kind === "sill");
            let nearest = settledSeeds[0];
            let bestScore = Infinity;
            for (const s of settledSeeds) {
              const dSelf = Math.abs(s.x - b.x);
              const dOther = otherSillBird ? Math.abs(s.x - otherSillBird.x) : 999;
              const score = dSelf + (dOther < 18 ? 48 : 0);
              if (score < bestScore) {
                bestScore = score;
                nearest = s;
              }
            }
            const minD = Math.abs(nearest.x - b.x);
            if (minD > 16) {
              b.phase = "hopping";
              b.peckPitch = 0;
              b.hopData = { x0: b.x, y0: b.y, x1: nearest.x + (nearest.x > b.x ? -9 : 9), dur: 0.27, elapsed: 0 };
              drawPerchedBird(ctx, b, isDark, nowSec, hasUnreadMail);
              return false;
            }
            b.facingLeft = nearest.x < b.x;
            b.peckState = { elapsed: 0, dur: 0.44, pecked: false, targetId: nearest.id };
          }
          b.phase = "pecking";
          b.peckState.elapsed += dt;
          const pu = Math.min(1, b.peckState.elapsed / b.peckState.dur);
          b.peckPitch = Math.sin(pu * Math.PI) * 0.85;
          if (pu >= 0.48 && !b.peckState.pecked) {
            b.peckState.pecked = true;
            const target =
              (b.peckState.targetId ? settledSeeds.find((s) => s.id === b.peckState.targetId) : null) ||
              settledSeeds[0] ||
              null;
            if (target) {
              const sIdx = seeds.indexOf(target);
              if (sIdx >= 0) seeds.splice(sIdx, 1);
              journal.totalFed = (journal.totalFed || 0) + 1;
              saveJournal(journal);
              syncJournalBadgeUi();
              getBridge()?.studySoundscape?.playBirdPeck?.();
              spawnMotes(target.x, target.y - 2, b.species, 2, false);
            }
          }
          if (pu >= 1) {
            b.peckState = null;
            b.peckPitch = 0;
            if (seeds.length === 0) {
              b.phase = "perched";
              b.happyTimer = 1.1;
              b.perchTimer = Math.max(b.perchTimer, 8.0);
              getBridge()?.studySoundscape?.playBirdSong?.(b.species.voice);
              spawnFloatingNote(b.x, b.y - 28, "♪", false);
              if (!b.giftedFeather) {
                b.giftedFeather = true;
                dropCollectibleFeather(b.x - 16, b.y + 8, b.species, true);
              }
            }
          }
          drawPerchedBird(ctx, b, isDark, nowSec, hasUnreadMail);
          return false;
        }

        // Unhurried peaceful perched micro-life (hops, preening, soft chirps)
        b.phase = "perched";
        b.peckPitch = 0;
        b.perchTimer -= dt;

        if (b.perch && b.hopsDone < 3 && b.perchTimer > 4.0 && Math.random() < dt * 0.14) {
          const span = b.perch.maxX - b.perch.minX;
          if (span > 28) {
            const hopTargetX = Math.max(b.perch.minX, Math.min(b.perch.maxX, b.x + (Math.random() < 0.5 ? -24 : 24)));
            b.hopsDone++;
            b.phase = "hopping";
            b.hopData = { x0: b.x, y0: b.y, x1: hopTargetX, dur: 0.25, elapsed: 0 };
          }
        } else if (b.preenTimer <= 0 && b.perchTimer > 3.5 && Math.random() < dt * 0.09) {
          b.preenTimer = 1.15; // Cute feather-preening tuck!
        } else if (Math.random() < dt * 0.085 && b.perchTimer > 2.5) {
          spawnFloatingNote(b.x + (b.facingLeft ? -10 : 10), b.y - 24, "♪", false);
          getBridge()?.studySoundscape?.playBirdChirp?.(false);
        }

        if (b.perchTimer <= 0) {
          b.visitsDone++;
          if (b.visitsDone < 2 && Math.random() < 0.54) {
            const nextP = pickPerch();
            if (nextP && nextP.kind !== b.perch?.kind) {
              sendBirdToLandOnPerch(b, nextP);
              drawFlyingBird(ctx, b, isDark, true, hasUnreadMail, nowSec);
              return false;
            }
          }
          if (isWindowOpenFn()) {
            sendBirdOutOpenWindow(b);
          } else {
            sendBirdOffscreenVaried(b);
          }
          drawFlyingBird(ctx, b, isDark, true, hasUnreadMail, nowSec);
          return false;
        }

        drawPerchedBird(ctx, b, isDark, nowSec, hasUnreadMail);
        return false;
      }

      // 3. C1-Continuous Airborne Bézier Flight (`flyby`, `entering`, `cruising`, `tandem_play`, `landing`, `exiting_window`, `escape_*`)
      if (b.flight) {
        const fl = b.flight;
        fl.elapsed += dt;
        if (fl.elapsed < 0) return false;
        const rawU = Math.min(1, fl.elapsed / fl.dur);

        // CHECK COMPLETION FIRST BEFORE DRAWING (Eliminates frozen final-frame window ghosting!)
        if (rawU >= 1 && fl.nextPhase === "done") {
          return true;
        }

        let u = rawU;
        let du = 1 / fl.dur;
        if (fl.easeMode === "smooth") {
          u = rawU * rawU * (3 - 2 * rawU);
          du = (6 * rawU - 6 * rawU * rawU) / fl.dur;
        } else if (fl.easeMode === "decel") {
          u = 1 - Math.pow(1 - rawU, 2.2);
          du = (2.2 * Math.pow(1 - rawU, 1.2)) / fl.dur;
        } else if (fl.easeMode === "accel") {
          u = 0.25 * rawU + 0.75 * rawU * rawU;
          du = (0.25 + 1.5 * rawU) / fl.dur;
        }

        const pos = evalCubicBezier(fl.p0, fl.p1, fl.p2, fl.p3, u);
        b.x = pos.x;
        b.y = pos.y;
        b.vx = pos.dx * Math.max(0.18, du);
        b.vy = pos.dy * Math.max(0.18, du);

        // Smooth heading deadband + low-pass pitch damping -> ZERO 1-frame flip jitter!
        if (Math.abs(b.vx) > 22) {
          b.facingLeft = b.vx < 0;
        }
        const targetPitch =
          b.phase === "landing"
            ? -0.26
            : Math.max(-0.52, Math.min(0.52, Math.atan2(b.vy, Math.max(36, Math.abs(b.vx)))));
        b.smoothPitch = (b.smoothPitch || 0) + (targetPitch - (b.smoothPitch || 0)) * Math.min(1, dt * 11);

        b.scale = fl.startScale + (fl.endScale - fl.startScale) * rawU;
        if (b.phase === "entering") {
          b.alpha = Math.min(1, rawU * 4.5);
        } else if (fl.fadeOutEnd) {
          b.alpha = rawU > 0.68 ? Math.max(0, 1 - (rawU - 0.68) / 0.32) : 1;
        } else {
          b.alpha = 1;
        }

        // Off-screen early termination for varied escapes
        if (b.mode === "escape" && (b.x < -85 || b.x > vw + 85 || b.y < -65 || b.y > vh + 65)) {
          return true;
        }

        if (b.mode === "visit" && b.phase !== "exiting_window") {
          b.moteCooldown -= dt;
          if (b.moteCooldown <= 0) {
            b.moteCooldown = 1.2 + Math.random() * 0.9;
            spawnMotes(b.x, b.y, b.species, 1, false);
          }
        }

        // Only clip to arch when bird center is genuinely inside the arch bounds (NO mid-wing hard cut!)
        const insideArchBounds = isInsideArch(b.x, b.y, arch, 4);
        const needsArchClip =
          b.mode === "flyby" ||
          (b.phase === "entering" && rawU < 0.28 && insideArchBounds) ||
          (b.phase === "exiting_window" && rawU > 0.62 && insideArchBounds);

        if (needsArchClip) {
          ctx.save();
          clipToArch(arch);
          drawFlyingBird(ctx, b, isDark, false, hasUnreadMail, nowSec);
          ctx.restore();
        } else {
          drawFlyingBird(ctx, b, isDark, b.mode !== "flyby", hasUnreadMail, nowSec);
        }

        if (rawU >= 1) {
          const next = fl.nextPhase;
          b.flight = null;
          b.urgentFlap = false;
          if (next === "done") return true;
          if (next === "cruising") {
            const targetP = b.perch || pickPerch();
            if (targetP && (seeds.length > 0 || Math.random() < 0.74)) {
              sendBirdToLandOnPerch(b, targetP);
            } else {
              b.phase = "cruising";
              const cx = vw * (0.26 + Math.random() * 0.26);
              const cy = vh * (0.3 + Math.random() * 0.24);
              assignFlightSegment(b, cx, cy, 1.06, 1.65, "after_cruise", { arcLift: 58, easeMode: "smooth" });
            }
          } else if (next === "after_cruise") {
            const p = pickPerch();
            if (p) sendBirdToLandOnPerch(b, p);
            else if (isWindowOpenFn()) sendBirdOutOpenWindow(b);
            else sendBirdOffscreenVaried(b);
          } else if (next === "perched") {
            b.phase = "perched";
            b.vx = 0;
            b.vy = 0;
            b.smoothPitch = 0;
            if (b.perch) {
              b.x = b.perch.x;
              b.y = b.perch.y;
              b.facingLeft = b.perch.facingLeft;
            }
            // Generous unhurried stay: 18–34 seconds per perch!
            b.perchTimer = 18.0 + Math.random() * 16.0;
          }
        }
      }
      return false;
    }

    let lastTelemetryKey = "";
    let lastTelemetryWriteAt = 0;

    function tick(now) {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const nowSec = now * 0.001;

      if (isCanvasSuppressed()) {
        hideHoverPill();
        releaseCanvasMemory();
        rafId = null;
        return;
      }

      if (canvas.width === 0 || canvas.height === 0) ensureCanvasBacked();
      ctx.clearRect(0, 0, vw, vh);

      const arch = getArchRect();
      const isDark =
        document.body.classList.contains("dark-mode") ||
        document.body.getAttribute("data-time-phase") === "night";
      const hasUnreadMail = isDailyPigeonLetterAvailable();
      const milletColors = isDark ? MILLET_PALETTE_DARK : MILLET_PALETTE_DAY;

      // 1. Update & draw naturally scattered millet grains (with drop-in gravity bounce!)
      for (const s of seeds) {
        if (!s.settled) {
          s.vy += 420 * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.vx *= 0.92;
          if (s.y >= s.targetY) {
            s.y = s.targetY;
            if (s.bounces < 1 && Math.abs(s.vy) > 55) {
              s.vy = -s.vy * 0.28;
              s.bounces++;
            } else {
              s.vy = 0;
              s.vx = 0;
              s.settled = true;
            }
          }
        }
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = isDark ? "rgba(0,0,0,0.44)" : "rgba(42, 26, 12, 0.26)";
        ctx.beginPath();
        ctx.ellipse(0.5, 0.95, s.rx * 1.12, s.ry * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = milletColors[s.hueIdx % milletColors.length];
        ctx.beginPath();
        ctx.ellipse(0, 0, s.rx, s.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255, 250, 224, 0.65)";
        ctx.beginPath();
        ctx.arc(-s.rx * 0.24, -s.ry * 0.22, Math.max(0.35, s.ry * 0.34), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 2. Collectible drifting watercolor feathers
      for (let i = feathers.length - 1; i >= 0; i--) {
        const f = feathers[i];
        f.age += dt;
        if (f.age >= f.maxAge) {
          feathers.splice(i, 1);
          syncJournalBadgeUi();
          continue;
        }
        if (!f.settled) {
          f.y += 28 * dt;
          f.x += Math.sin(nowSec * 2.2 + f.swayPhase) * 22 * dt;
          if (f.y >= f.targetY) {
            f.y = f.targetY;
            f.settled = true;
          }
        }
        drawCollectibleFeather(f, isDark, nowSec);
      }

      // 3. Feather down-motes
      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i];
        m.age += dt;
        if (m.age >= m.maxAge) {
          motes.splice(i, 1);
          continue;
        }
        m.x += (m.vx + Math.sin(m.age * 4.2 + m.rot) * 14) * dt;
        m.y += m.vy * dt;
        m.vx *= 0.96;
        m.rot += m.vr * dt;
        const alpha = Math.sin((m.age / m.maxAge) * Math.PI) * (isDark ? 0.6 : 0.66);
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(m.rot);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, m.len, m.len * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. Raindrop shake splashes
      for (let i = droplets.length - 1; i >= 0; i--) {
        const d = droplets[i];
        d.age += dt;
        if (d.age >= d.maxAge) {
          droplets.splice(i, 1);
          continue;
        }
        d.vy += 240 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        const a = (1 - d.age / d.maxAge) * 0.78;
        ctx.fillStyle = isDark ? `rgba(202, 228, 255, ${a.toFixed(3)})` : `rgba(176, 212, 236, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Coordinate playful 2-bird interactions & step all active birds
      maybeTriggerPairPlay(dt);

      for (let i = birds.length - 1; i >= 0; i--) {
        const b = birds[i];
        const done = updateBirdStep(b, dt, nowSec, arch, isDark, hasUnreadMail);
        if (done) {
          if (hoveredBirdId === b.id) {
            hoveredBirdId = null;
            hideHoverPill();
          }
          birds.splice(i, 1);
        } else if (hoveredBirdId === b.id) {
          syncHoverPill(b, false);
        }
      }

      // 6. Floating musical notes ♪ & poetic whispers
      for (let i = notes.length - 1; i >= 0; i--) {
        const n = notes[i];
        n.age += dt;
        if (n.age >= n.maxAge) {
          notes.splice(i, 1);
          continue;
        }
        const u = n.age / n.maxAge;
        const alpha = u < 0.16 ? u / 0.16 : u > 0.72 ? Math.max(0, (1 - u) / 0.28) : 1;
        const ny = n.y - u * (n.isWhisper ? 34 : 26);
        const nx = n.x + Math.sin(u * 4.5) * (n.isWhisper ? 3 : 6);
        ctx.save();
        ctx.globalAlpha = alpha * 0.94;
        ctx.textAlign = "center";
        if (n.isWhisper) {
          ctx.font = '500 12px "Noto Serif SC", "Songti SC", Georgia, serif';
          const tw = ctx.measureText(n.text).width;
          const padX = 11;
          const bw = tw + padX * 2;
          const bh = 24;
          const clampedX = Math.max(bw / 2 + 16, Math.min(vw - bw / 2 - 16, nx));
          ctx.fillStyle = isDark ? "rgba(28, 23, 18, 0.86)" : "rgba(252, 247, 238, 0.9)";
          ctx.strokeStyle = isDark ? "rgba(224, 188, 132, 0.34)" : "rgba(160, 126, 86, 0.32)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(clampedX - bw / 2, ny - bh / 2 - 2, bw, bh, 999);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isDark ? "#F0D8AE" : "#5D442C";
          ctx.fillText(n.text, clampedX, ny + 2);
        } else {
          ctx.font = '600 14px Georgia, serif';
          ctx.fillStyle = isDark ? "#ECC684" : "#9E6D3B";
          ctx.fillText(n.text, nx, ny);
        }
        ctx.restore();
      }

      // Sync lightweight DOM telemetry attributes ONLY when state changes or every 250ms (cuts 360 DOM writes/sec -> ~2/sec!)
      if (birds.length > 0) {
        const tKey = `${birds.length}|${birds.map((b) => `${b.species.id}:${b.phase}:${b.perch?.kind || ""}`).join(",")}`;
        if (tKey !== lastTelemetryKey || now - lastTelemetryWriteAt > 260) {
          lastTelemetryKey = tKey;
          lastTelemetryWriteAt = now;
          canvas.dataset.activeBirds = String(birds.length);
          canvas.dataset.birdPhases = birds.map((b) => b.phase).join(",");
          canvas.dataset.birdSpecies = birds.map((b) => b.species.id).join(",");
          canvas.dataset.birdPerches = birds.map((b) => b.perch?.kind || "").join(",");
          canvas.dataset.birdZones = birds.map((b) => b.perch?.zone || "").join(",");
          canvas.dataset.birdCoords = birds.map((b) => `${Math.round(b.x)},${Math.round(b.y)}`).join(";");
        }
      } else if (lastTelemetryKey !== "0") {
        lastTelemetryKey = "0";
        canvas.dataset.activeBirds = "0";
        canvas.dataset.birdPhases = "";
        canvas.dataset.birdSpecies = "";
        canvas.dataset.birdPerches = "";
        canvas.dataset.birdZones = "";
        canvas.dataset.birdCoords = "";
      }

      const hasMovingSeeds = seeds.some((s) => !s.settled);
      if (birds.length || motes.length || notes.length || droplets.length || feathers.length || hasMovingSeeds) {
        rafId = requestAnimationFrame(tick);
      } else if (seeds.length) {
        // Static settled millet grains remain visibly painted on the sill at 0% idle CPU!
        rafId = null;
      } else {
        // GUARANTEED CLEAN CLEAR & ZERO-VRAM RELEASE ON LOOP TERMINATION
        releaseCanvasMemory();
        rafId = null;
      }
    }

    function clearBirdJournalModalMemory() {
      if (!journalGrid) return;
      journalGrid._renderToken = (journalGrid._renderToken || 0) + 1;
      journalGrid.querySelectorAll("canvas").forEach((c) => {
        c.width = 0;
        c.height = 0;
      });
      journalGrid.innerHTML = "";
    }

    window.addEventListener("study:modal-closed", (ev) => {
      if (ev?.detail?.id === "bird-journal-modal") {
        clearBirdJournalModalMemory();
      }
    });

    // Bind windowsill Bird Bar buttons & Modal controls
    scatterBtn?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      scatterSeedsOnSill();
    });
    journalBtn?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openBirdJournal();
    });
    document.getElementById("bird-journal-close-btn")?.addEventListener("click", () => {
      getBridge()?.closeModal?.("bird-journal-modal");
      clearBirdJournalModalMemory();
    });
    document.getElementById("pigeon-letter-close-btn")?.addEventListener("click", () => {
      getBridge()?.closeModal?.("pigeon-letter-modal");
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        clearSpawnTimer();
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        if (hasActiveVisuals()) ensureLoop();
        if (isWindowOpenFn()) scheduleNextSpawn(false);
      }
    });

    syncJournalBadgeUi();

    return {
      onWindowOpened() {
        quietOpenSession = false;
        archRectDirty = true;
        syncJournalBadgeUi();
        scheduleNextSpawn(true);
      },
      onWindowClosed() {
        clearSpawnTimer();
        return handleWindowClosedForIndoorBirds();
      },
      pauseForLogout() {
        clearSpawnTimer();
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        birds.length = 0;
        motes.length = 0;
        notes.length = 0;
        droplets.length = 0;
        seeds.length = 0;
        feathers.length = 0;
        hideHoverPill();
        clearBirdJournalModalMemory();
        releaseCanvasMemory();
      },
      spawn,
      scatterSeeds: scatterSeedsOnSill,
      openJournal: openBirdJournal,
      tryClickAt: handleInteractiveHit,
      startlePageBirds: startlePagePerchedBirds,
      greetActiveBird() {
        const b = birds.find((x) => x.mode === "visit");
        if (b) {
          greetBird(b);
          return true;
        }
        return false;
      },
      getSnapshot() {
        return birds.map((b) => ({
          id: b.id,
          species: b.species.id,
          name: b.species.name,
          region: b.species.region,
          isPigeon: b.species.isPigeon,
          rarity: b.species.rarity,
          mode: b.mode,
          phase: b.phase,
          perch: b.perch?.kind || null,
          zone: b.perch?.zone || null,
          exitRoute: b.exitRoute || null,
          x: Math.round(b.x),
          y: Math.round(b.y),
          vx: Math.round(b.vx),
          vy: Math.round(b.vy),
          scale: Number(b.scale.toFixed(2))
        }));
      },
      getJournalStats() {
        const roster = ensureDailyRosterFresh();
        return {
          discovered: Object.keys(journal.species || {}).length,
          totalSpecies: SPECIES_CATALOG.length,
          dailySpecies: roster.ids.slice(),
          dailyMailAvailable: isDailyPigeonLetterAvailable(),
          inboxCount: (journal.pigeonMail?.openedIds || []).length,
          totalLetters: (window.StudyPigeonLetters?.LETTERS || []).length,
          totalVisits: journal.totalVisits || 0,
          totalFeathers: journal.totalFeathers || 0,
          totalFed: journal.totalFed || 0
        };
      }
    };
  }

  window.StudyBirds = {
    SPECIES_CATALOG,
    SCENE_REGIONS,
    init,
    renderSpeciesPortrait
  };
})();
