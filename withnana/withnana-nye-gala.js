/**
 * 千里暖居 · 栖光 (/withnana/) — New Year's Eve 24:00 Midnight Countdown & Realistic Sound Fireworks Gala
 * - Synced to real Asia/Shanghai (UTC+8) clock for Dec 31 -> Jan 1 crossing (2026 -> 2027 and future years)
 * - Auto-unlocks Web Audio on first user touch/click so iOS Safari & Desktop play real firework sound at 00:00:00
 * - Realistic multi-layered pyrotechnic Web Audio: rising rocket whoosh, speed-of-sound delayed sub-bass boom,
 *   festive high-frequency crackling sizzle, countdown resonant chimes, and warm New Year celebratory chord
 * - 3D real-physics festive + romantic Hanabi shells (Chinese Red & Gold Kamuro, Rose-Gold Heart, Double Peony,
 *   Splitting Golden Palm, Saturn Ring, Champagne Willow) + illuminated smoke + Kongming lanterns + water reflections
 */
(function () {
  "use strict";

  const BJ_OFFSET_MS = 8 * 3600 * 1000;
  const REDUCED_MOTION =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const COUNTDOWN_LINES = {
    10: "还有十秒就 {year} 啦…",
    9: "想一想今年最开心的一件事吧",
    8: "上海和太原，此刻看着同一片夜空",
    7: "谢谢你陪我走完这一年",
    6: "准备好许个新年愿望",
    5: "五秒啦，别眨眼",
    4: "新的一年马上就来",
    3: "三、二、一…",
    2: "娜娜，准备好了吗",
    1: "新年快乐！{year} 来啦！"
  };

  function getBeijingDateParts(nowMs = Date.now()) {
    const d = new Date(nowMs + BJ_OFFSET_MS);
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
      hour: d.getUTCHours(),
      min: d.getUTCMinutes(),
      sec: d.getUTCSeconds(),
      isoDate: d.toISOString().slice(0, 10)
    };
  }

  function resolveNewYearTarget(nowMs = Date.now()) {
    const p = getBeijingDateParts(nowMs);
    // Active on Dec 31, Jan 1, and Jan 2 only; archived cleanly off the home page from Jan 3 00:00 (UTC+8)!
    if (p.month === 12 && p.day === 31) {
      const nextYear = p.year + 1;
      return {
        active: true,
        isNewYearDay: false,
        prevYear: p.year,
        nextYear,
        targetUtcMs: Date.parse(`${nextYear}-01-01T00:00:00+08:00`),
        archiveUtcMs: Date.parse(`${nextYear}-01-03T00:00:00+08:00`)
      };
    }
    if (p.month === 1 && (p.day === 1 || p.day === 2)) {
      return {
        active: true,
        isNewYearDay: true,
        prevYear: p.year - 1,
        nextYear: p.year,
        targetUtcMs: Date.parse(`${p.year}-01-01T00:00:00+08:00`),
        archiveUtcMs: Date.parse(`${p.year}-01-03T00:00:00+08:00`)
      };
    }
    return { active: false, isNewYearDay: false, prevYear: p.year, nextYear: p.year + 1, targetUtcMs: 0, archiveUtcMs: 0 };
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function readCoupleContext() {
    let herName = "娜娜";
    let himName = "振国";
    let daysText = "";
    try {
      const herEl = document.getElementById("now-her-name");
      const himEl = document.getElementById("now-him-name");
      if (herEl && herEl.textContent.trim()) herName = herEl.textContent.trim();
      if (himEl && himEl.textContent.trim()) himName = himEl.textContent.trim();

      const daysEl = document.getElementById("now-together-days");
      const m = (daysEl?.textContent || "").replace(/,/g, "").match(/(\d+)/);
      const target = resolveNewYearTarget();
      const subText = (daysEl?.parentElement?.textContent || "").trim();
      const dm = subText.match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
      if (dm && target.targetUtcMs) {
        const y = dm[1];
        const mo = String(dm[2]).padStart(2, "0");
        const da = String(dm[3]).padStart(2, "0");
        const startMs = Date.parse(`${y}-${mo}-${da}T00:00:00+08:00`);
        if (Number.isFinite(startMs)) {
          const exactDays = Math.round((target.targetUtcMs - startMs) / 86400000) + 1;
          if (exactDays > 0) {
            daysText = `和${esc(herName)}在一起的第 <strong>${exactDays.toLocaleString()}</strong> 天`;
          }
        }
      }
      if (!daysText && m) {
        const curDays = Number(m[1]);
        const showDays = target.isNewYearDay ? curDays : curDays + 1;
        daysText = `和${esc(herName)}在一起的第 <strong>${showDays.toLocaleString()}</strong> 天`;
      }
    } catch {}
    return { herName, himName, daysText };
  }

  /* ==================== REALISTIC PYROTECHNIC SOUND ENGINE (WITH AUTO-UNLOCK) ==================== */
  function createNyeSoundEngine() {
    let ctx = null;
    let enabled = true;
    let unlocked = false;
    const listeners = [];

    const notify = () => listeners.forEach((fn) => { try { fn(unlocked, enabled); } catch {} });

    const unlock = () => {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (!ctx) {
        try {
          ctx = new AC();
        } catch {
          return false;
        }
      }
      if (ctx.state === "suspended") {
        ctx.resume().then(() => {
          if (ctx.state === "running" && !unlocked) {
            unlocked = true;
            notify();
          }
        }).catch(() => {});
      }
      if (ctx.state === "running" && !unlocked) {
        unlocked = true;
        notify();
      }
      return true;
    };

    // Silently unlock on ANY user gesture in the Cottage so midnight 00:00 plays sound effortlessly on iOS Safari!
    const onFirstGesture = () => {
      unlock();
      if (unlocked) {
        window.removeEventListener("pointerdown", onFirstGesture);
        window.removeEventListener("touchstart", onFirstGesture);
        window.removeEventListener("keydown", onFirstGesture);
      }
    };
    window.addEventListener("pointerdown", onFirstGesture, { passive: true });
    window.addEventListener("touchstart", onFirstGesture, { passive: true });
    window.addEventListener("keydown", onFirstGesture, { passive: true });

    const ensureCtx = () => {
      if (!enabled) return null;
      unlock();
      return ctx && ctx.state === "running" ? ctx : null;
    };

    const playUnlockPing = () => {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      [587.33, 880].forEach((freq, i) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + i * 0.09);
        g.gain.setValueAtTime(0.0001, now + i * 0.09);
        g.gain.exponentialRampToValueAtTime(0.07, now + i * 0.09 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.45);
        osc.connect(g);
        g.connect(c.destination);
        osc.start(now + i * 0.09);
        osc.stop(now + i * 0.09 + 0.48);
      });
    };

    const playCountdownBell = (sec) => {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const baseFreq = sec <= 3 ? 659.25 : 523.25;
      // Rich bell overtone pair (fundamental + bright harmonic)
      [1, 2.005].forEach((ratio, idx) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = idx === 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(baseFreq * ratio, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(idx === 0 ? 0.11 : 0.035, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + (idx === 0 ? 0.65 : 0.32));
        osc.connect(g);
        g.connect(c.destination);
        osc.start(now);
        osc.stop(now + 0.7);
      });
    };

    const playMidnightFanfare = () => {
      const c = ensureCtx();
      if (!c) return;
      // Joyful warm New Year major-9th bell arpeggio + warm pad resonance
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      notes.forEach((freq, i) => {
        const t = c.currentTime + i * 0.11;
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.085, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
        osc.connect(g);
        g.connect(c.destination);
        osc.start(t);
        osc.stop(t + 2.45);
      });
    };

    const playRocketWhoosh = () => {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const dur = 0.36;
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI) * 0.42;
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(580, now);
      bp.frequency.exponentialRampToValueAtTime(1850, now + dur);
      bp.Q.value = 2.8;
      const g = c.createGain();
      g.gain.setValueAtTime(0.036, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(c.destination);
      src.start(now);
    };

    const playFireworkBurst = (heavy = false, crackle = true) => {
      const c = ensureCtx();
      if (!c) return;
      // Realistic ~90ms speed-of-sound acoustic delay after burst flash!
      const t = c.currentTime + 0.085;

      // 1. Deep warm chest-thump low-end shell detonation
      const sub = c.createOscillator();
      const subG = c.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(heavy ? 96 : 82, t);
      sub.frequency.exponentialRampToValueAtTime(30, t + (heavy ? 0.38 : 0.25));
      subG.gain.setValueAtTime(0.0001, t);
      subG.gain.exponentialRampToValueAtTime(heavy ? 0.22 : 0.12, t + 0.014);
      subG.gain.exponentialRampToValueAtTime(0.0008, t + (heavy ? 0.42 : 0.28));
      sub.connect(subG);
      subG.connect(c.destination);
      sub.start(t);
      sub.stop(t + 0.45);

      // 2. Rolling outdoor night-sky explosion concussion roar
      const dur = heavy ? 1.05 : 0.65;
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * (heavy ? 0.26 : 0.14)));
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(heavy ? 640 : 540, t);
      lp.frequency.exponentialRampToValueAtTime(88, t + dur);
      const ng = c.createGain();
      ng.gain.setValueAtTime(heavy ? 0.18 : 0.105, t);
      ng.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      src.connect(lp);
      lp.connect(ng);
      ng.connect(c.destination);
      src.start(t);

      // 3. Festive crisp titanium crackle-pop cascade (喜庆噼啪星火声!)
      if (crackle) {
        const ct = t + 0.30;
        const cdur = heavy ? 0.85 : 0.52;
        const clen = Math.floor(c.sampleRate * cdur);
        const cbuf = c.createBuffer(1, clen, c.sampleRate);
        const cdata = cbuf.getChannelData(0);
        for (let i = 0; i < clen; i++) {
          const density = heavy ? 0.982 : 0.989;
          const pop = Math.random() > density ? (Math.random() * 2 - 1) : 0;
          cdata[i] = pop * Math.exp(-i / (c.sampleRate * 0.28));
        }
        const csrc = c.createBufferSource();
        csrc.buffer = cbuf;
        const bp = c.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 3400;
        bp.Q.value = 0.9;
        const cg = c.createGain();
        cg.gain.value = heavy ? 0.12 : 0.075;
        csrc.connect(bp);
        bp.connect(cg);
        cg.connect(c.destination);
        csrc.start(ct);
      }
    };

    return {
      unlock,
      isUnlocked: () => unlocked,
      isEnabled: () => enabled,
      setEnabled: (v) => {
        enabled = Boolean(v);
        if (enabled) unlock();
        notify();
      },
      onChange: (fn) => listeners.push(fn),
      playUnlockPing,
      playCountdownBell,
      playMidnightFanfare,
      playRocketWhoosh,
      playFireworkBurst
    };
  }

  /* ==================== 3D FESTIVE & ROMANTIC REAL-PHYSICS FIREWORKS ENGINE ==================== */
  function createNyeFireworksCanvas(canvas, sound) {
    const ctx = canvas.getContext("2d");
    const MAX_PARTICLES = 1280;

    // Joyful Chinese New Year Festive Crimson + Imperial Gold + Romantic Rose-Champagne Chemistry!
    const CHEM = {
      festiveRed: { core: [255, 244, 232], mid: [255, 86, 72],   tail: [188, 32, 32]  },
      imperial:   { core: [255, 252, 234], mid: [255, 206, 102], tail: [214, 112, 38] },
      rose:       { core: [255, 246, 246], mid: [255, 138, 148], tail: [198, 66, 86]  },
      champagne:  { core: [255, 254, 246], mid: [248, 220, 158], tail: [204, 128, 58] },
      coral:      { core: [255, 248, 236], mid: [255, 152, 92],  tail: [206, 76, 48]  },
      pearl:      { core: [255, 255, 255], mid: [226, 236, 255], tail: [158, 174, 218]}
    };
    const KEYS = Object.keys(CHEM);

    let w = 1;
    let h = 1;
    let dpr = 1;
    let rafId = 0;
    let running = false;
    let windX = 0.012;
    let tapCount = 0;

    const rockets = [];
    const particles = [];
    const smoke = [];
    const flashes = [];
    const stars = [];
    const lanterns = [];
    const cueTimers = new Set();

    const scheduleCue = (fn, delay) => {
      const id = window.setTimeout(() => {
        cueTimers.delete(id);
        if (!running) return;
        fn();
      }, delay);
      cueTimers.add(id);
    };

    const rand = (a, b) => a + Math.random() * (b - a);
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const lerp = (a, b, t) => a + (b - a) * t;
    const lerpRGB = (c1, c2, t) => [
      Math.round(lerp(c1[0], c2[0], t)),
      Math.round(lerp(c1[1], c2[1], t)),
      Math.round(lerp(c1[2], c2[2], t))
    ];
    const thermalRGB = (chem, life) => {
      const age = 1 - life;
      if (age < 0.15) return lerpRGB([255, 254, 248], chem.core, age / 0.15);
      if (age < 0.66) return lerpRGB(chem.core, chem.mid, (age - 0.15) / 0.51);
      return lerpRGB(chem.mid, chem.tail, (age - 0.66) / 0.34);
    };

    const sphereDir = (i, total) => {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / total) + rand(-0.08, 0.08);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i + rand(-0.12, 0.12);
      return {
        sx: Math.sin(phi) * Math.cos(theta),
        sy: Math.cos(phi),
        sz: Math.sin(phi) * Math.sin(theta)
      };
    };

    const resize = () => {
      w = Math.max(1, window.innerWidth);
      h = Math.max(1, window.innerHeight);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      stars.length = 0;
      const sc = Math.min(130, Math.max(55, Math.round((w * h) / 11500)));
      for (let i = 0; i < sc; i++) {
        stars.push({ x: Math.random() * w, y: Math.random() * h * 0.78, r: rand(0.45, 1.4), ph: rand(0, 6.28), sp: rand(0.01, 0.025) });
      }
      if (!lanterns.length) {
        const lc = Math.min(14, Math.max(8, Math.round(w / 105)));
        for (let i = 0; i < lc; i++) {
          lanterns.push({ x: rand(w * 0.06, w * 0.94), y: rand(h * 0.18, h * 0.86), size: rand(7.5, 13.5), vy: rand(0.15, 0.35), ph: rand(0, 6.28), sp: rand(0.008, 0.016), alpha: rand(0.5, 0.88) });
        }
      }
    };

    const addSpark = (sp) => {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      particles.push(sp);
    };

    const makeSpark = (x, y, vx, vy, chem, o = {}) => ({
      x, y,
      trail: [[x, y]],
      maxTrail: o.maxTrail || 6,
      vx, vy,
      drag: o.drag || 0.962,
      gravity: o.gravity || 0.044,
      life: 1,
      decay: o.decay || rand(0.0082, 0.013),
      size: o.size || rand(1.5, 2.4),
      depth: o.depth || 1,
      chem,
      strobe: Boolean(o.strobe),
      crackle: Boolean(o.crackle),
      split: Boolean(o.split),
      ph: rand(0, 6.28)
    });

    const detonate = (x, y, shellType = "auto", chemKey = "") => {
      const type = shellType === "auto"
        ? pick(["kamuro", "double_peony", "palm", "willow", "saturn", "kamuro", "heart"])
        : shellType;
      const key = chemKey || (type === "heart" ? "rose" : type === "kamuro" || type === "palm" ? "imperial" : type === "double_peony" ? "festiveRed" : pick(KEYS));
      const chem = CHEM[key] || CHEM.imperial;
      const heavy = type === "kamuro" || type === "double_peony" || type === "heart" || type === "palm";

      flashes.push({ x, y, r: heavy ? 270 : 190, color: chem.core, midColor: chem.mid, alpha: heavy ? 0.36 : 0.24 });
      for (let i = 0; i < 6; i++) {
        if (smoke.length > 48) smoke.shift();
        smoke.push({ x: x + rand(-24, 24), y: y + rand(-20, 20), vx: windX * rand(4, 10) + rand(-0.18, 0.18), vy: rand(-0.14, 0.05), r: rand(28, 56), grow: rand(0.28, 0.55), alpha: rand(0.08, 0.14), decay: rand(0.0008, 0.0014), color: chem.mid });
      }
      sound?.playFireworkBurst(heavy, heavy || type === "willow");

      if (type === "heart") {
        const pts = 96;
        const scale = Math.min(w, h) * 0.0122;
        const yaw = rand(-0.2, 0.2);
        for (let i = 0; i < pts; i++) {
          const t = (Math.PI * 2 * i) / pts;
          const hx = 16 * Math.pow(Math.sin(t), 3);
          const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
          const vx = (hx / 16) * Math.cos(yaw) * scale * rand(0.94, 1.07);
          const vy = (hy / 16) * scale * rand(0.94, 1.07);
          addSpark(makeSpark(x, y, vx, vy, i % 4 === 0 ? CHEM.imperial : chem, {
            drag: 0.96, gravity: 0.024, decay: rand(0.007, 0.0105), size: rand(1.8, 2.6), depth: 0.88 + Math.abs(Math.cos(t)) * 0.22, maxTrail: 7, strobe: i % 3 === 0
          }));
        }
        for (let i = 0; i < 36; i++) {
          const { sx, sy, sz } = sphereDir(i, 36);
          const sp = rand(1.0, 2.9);
          addSpark(makeSpark(x, y, sx * sp, sy * sp, CHEM.champagne, {
            drag: 0.955, gravity: 0.022, decay: rand(0.010, 0.016), size: rand(1.3, 1.9), depth: 0.72 + (sz + 1) * 0.25, maxTrail: 4, strobe: true
          }));
        }
        return;
      }

      if (type === "palm") {
        const fronds = 10;
        for (let i = 0; i < fronds; i++) {
          const a = (Math.PI * 2 * i) / fronds + rand(-0.18, 0.18);
          const sp = rand(6.2, 8.2);
          addSpark(makeSpark(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 0.65, CHEM.imperial, {
            drag: 0.968, gravity: 0.062, decay: rand(0.013, 0.017), size: 3.1, depth: 1.15, maxTrail: 9, split: true
          }));
        }
        for (let i = 0; i < 32; i++) {
          const { sx, sy, sz } = sphereDir(i, 32);
          const sp = rand(1.8, 3.5);
          addSpark(makeSpark(x, y, sx * sp, sy * sp, CHEM.festiveRed, { drag: 0.958, gravity: 0.032, decay: rand(0.011, 0.017), size: 1.7, depth: 0.75 + (sz + 1) * 0.25, maxTrail: 5 }));
        }
        return;
      }

      if (type === "saturn") {
        const tilt = rand(-0.42, 0.42);
        const squash = rand(0.32, 0.52);
        const ringSp = rand(5.4, 7.0);
        for (let i = 0; i < 80; i++) {
          const a = (Math.PI * 2 * i) / 80;
          const rx = Math.cos(a) * ringSp;
          const ry = Math.sin(a) * ringSp * squash;
          addSpark(makeSpark(x, y, rx * Math.cos(tilt) - ry * Math.sin(tilt), rx * Math.sin(tilt) + ry * Math.cos(tilt), chem, {
            drag: 0.966, gravity: 0.032, decay: rand(0.0086, 0.0128), size: rand(1.5, 2.3), depth: 0.72 + (Math.sin(a) + 1) * 0.28, maxTrail: 6, strobe: i % 4 === 0
          }));
        }
        const coreC = key === "festiveRed" ? CHEM.imperial : CHEM.festiveRed;
        for (let i = 0; i < 42; i++) {
          const { sx, sy, sz } = sphereDir(i, 42);
          const sp = rand(1.9, 3.5);
          addSpark(makeSpark(x, y, sx * sp, sy * sp, coreC, { drag: 0.96, gravity: 0.03, decay: rand(0.01, 0.015), size: 1.8, depth: 0.72 + (sz + 1) * 0.26, maxTrail: 5 }));
        }
        return;
      }

      if (type === "double_peony") {
        const innerC = key === "festiveRed" ? CHEM.imperial : CHEM.festiveRed;
        for (let i = 0; i < 112; i++) {
          const { sx, sy, sz } = sphereDir(i, 112);
          const sp = rand(6.2, 7.6);
          addSpark(makeSpark(x, y, sx * sp, sy * sp, chem, { drag: 0.962, gravity: 0.038, decay: rand(0.0082, 0.0128), size: rand(1.7, 2.4), depth: 0.68 + (sz + 1) * 0.30, maxTrail: 6, strobe: i % 5 === 0 }));
        }
        for (let i = 0; i < 52; i++) {
          const { sx, sy, sz } = sphereDir(i, 52);
          const sp = rand(3.0, 4.1);
          addSpark(makeSpark(x, y, sx * sp, sy * sp, innerC, { drag: 0.958, gravity: 0.034, decay: rand(0.010, 0.015), size: rand(1.5, 2.1), depth: 0.72 + (sz + 1) * 0.26, maxTrail: 5, strobe: true }));
        }
        return;
      }

      if (type === "willow") {
        for (let i = 0; i < 96; i++) {
          const { sx, sy, sz } = sphereDir(i, 96);
          const sp = rand(4.6, 7.2);
          addSpark(makeSpark(x, y, sx * sp, sy * sp, CHEM.champagne, { drag: 0.962, gravity: 0.062, decay: rand(0.0056, 0.0088), size: rand(1.4, 2.2), depth: 0.68 + (sz + 1) * 0.30, maxTrail: 9, strobe: i % 4 === 0 }));
        }
        return;
      }

      // Grand Kamuro Golden Brocade Rain with secondary crackle pops
      for (let i = 0; i < 136; i++) {
        const { sx, sy, sz } = sphereDir(i, 136);
        const sp = rand(5.4, 8.2);
        addSpark(makeSpark(x, y, sx * sp, sy * sp, chem, {
          drag: 0.964, gravity: 0.056, decay: rand(0.006, 0.0095), size: rand(1.6, 2.5), depth: 0.68 + (sz + 1) * 0.32, maxTrail: 9, strobe: true, crackle: i % 6 === 0
        }));
      }
    };

    const launchRocket = (tx, ty, shellType = "auto", chemKey = "") => {
      if (REDUCED_MOTION) return;
      const targetX = tx ?? rand(w * 0.14, w * 0.86);
      const targetY = ty ?? rand(h * 0.13, h * 0.40);
      const sx = targetX + rand(-w * 0.08, w * 0.08);
      const sy = h * 0.88;
      const frames = Math.round(rand(24, 36));
      sound?.playRocketWhoosh();
      rockets.push({ x: sx, y: sy, trail: [[sx, sy]], vx: (targetX - sx) / frames, vy: (targetY - sy) / frames, framesLeft: frames, shellType, chemKey });
    };

    const step = () => {
      if (!running || document.hidden) {
        running = false;
        rafId = 0;
        return;
      }

      const waterY = h * 0.87;
      windX = Math.sin(performance.now() * 0.00035) * 0.018;

      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(8, 5, 11, 0.24)";
      ctx.fillRect(0, 0, w, h);

      // Stars
      for (const s of stars) {
        s.ph += s.sp;
        const a = 0.2 + (Math.sin(s.ph) + 1) * 0.28;
        ctx.fillStyle = `rgba(250, 238, 218, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Illuminated pyrotechnic smoke clouds
      for (let i = smoke.length - 1; i >= 0; i--) {
        const sm = smoke[i];
        sm.x += sm.vx;
        sm.y += sm.vy;
        sm.r += sm.grow;
        sm.alpha -= sm.decay;
        if (sm.alpha <= 0.003) { smoke.splice(i, 1); continue; }
        const [r, g, b] = sm.color;
        const sg = ctx.createRadialGradient(sm.x, sm.y, 2, sm.x, sm.y, sm.r);
        sg.addColorStop(0, `rgba(${r},${g},${b},${sm.alpha.toFixed(3)})`);
        sg.addColorStop(0.55, `rgba(${Math.round(r * 0.55)},${Math.round(g * 0.45)},${Math.round(b * 0.45)},${(sm.alpha * 0.45).toFixed(3)})`);
        sg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Warm Kongming Wish Lanterns floating gently up
      for (const l of lanterns) {
        l.y -= l.vy;
        l.ph += l.sp;
        l.x += Math.sin(l.ph) * 0.22;
        if (l.y < -28) { l.y = waterY - 8; l.x = rand(w * 0.08, w * 0.92); }
        const glow = ctx.createRadialGradient(l.x, l.y, 1, l.x, l.y, l.size * 3.1);
        glow.addColorStop(0, `rgba(255, 206, 134, ${(l.alpha * 0.54).toFixed(3)})`);
        glow.addColorStop(0.5, `rgba(232, 114, 68, ${(l.alpha * 0.18).toFixed(3)})`);
        glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(l.x, l.y, l.size * 3.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 224, 166, ${(l.alpha * 0.88).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(l.x - l.size * 0.38, l.y - l.size * 0.48);
        ctx.lineTo(l.x + l.size * 0.38, l.y - l.size * 0.48);
        ctx.lineTo(l.x + l.size * 0.26, l.y + l.size * 0.44);
        ctx.lineTo(l.x - l.size * 0.26, l.y + l.size * 0.44);
        ctx.closePath();
        ctx.fill();
      }

      ctx.globalCompositeOperation = "lighter";

      // Sky flash illumination
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.alpha *= 0.86;
        if (f.alpha <= 0.008) { flashes.splice(i, 1); continue; }
        const [r, g, b] = f.color;
        const [mr, mg, mb] = f.midColor || f.color;
        const grad = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, f.r);
        grad.addColorStop(0, `rgba(${r},${g},${b},${f.alpha.toFixed(3)})`);
        grad.addColorStop(0.38, `rgba(${mr},${mg},${mb},${(f.alpha * 0.48).toFixed(3)})`);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ascending launch rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const rk = rockets[i];
        rk.x += rk.vx + windX * 4;
        rk.y += rk.vy;
        rk.vy *= 0.992;
        rk.framesLeft--;
        rk.trail.push([rk.x, rk.y]);
        if (rk.trail.length > 7) rk.trail.shift();
        for (let k = 1; k < rk.trail.length; k++) {
          const frac = k / rk.trail.length;
          ctx.strokeStyle = `rgba(255, 224, 166, ${(frac * 0.88).toFixed(3)})`;
          ctx.lineWidth = frac * 2.5;
          ctx.beginPath();
          ctx.moveTo(rk.trail[k - 1][0], rk.trail[k - 1][1]);
          ctx.lineTo(rk.trail[k][0], rk.trail[k][1]);
          ctx.stroke();
        }
        if (Math.random() > 0.35) {
          addSpark(makeSpark(rk.x, rk.y, rand(-0.45, 0.45), rand(0.3, 1.1), CHEM.imperial, { drag: 0.92, gravity: 0.045, decay: 0.055, size: 1.1, maxTrail: 3 }));
        }
        if (rk.framesLeft <= 0) {
          detonate(rk.x, rk.y, rk.shellType, rk.chemKey);
          rockets.splice(i, 1);
        }
      }

      // 3D Tapered Sparks
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx = p.vx * p.drag + windX;
        p.vy = p.vy * p.drag + p.gravity;
        p.life -= p.decay;
        p.trail.push([p.x, p.y]);
        if (p.trail.length > p.maxTrail) p.trail.shift();

        if (p.life <= 0.025) {
          if (p.split) {
            for (let k = 0; k < 10; k++) {
              const ca = (Math.PI * 2 * k) / 10 + rand(-0.2, 0.2);
              const csp = rand(1.2, 2.6);
              addSpark(makeSpark(p.x, p.y, Math.cos(ca) * csp, Math.sin(ca) * csp, CHEM.festiveRed, { drag: 0.945, gravity: 0.036, decay: rand(0.022, 0.032), size: 1.5, maxTrail: 5, strobe: true }));
            }
          } else if (p.crackle) {
            for (let k = 0; k < 4; k++) {
              const ca = rand(0, 6.28);
              const csp = rand(0.5, 1.5);
              addSpark(makeSpark(p.x, p.y, Math.cos(ca) * csp, Math.sin(ca) * csp, CHEM.pearl, { drag: 0.93, gravity: 0.028, decay: 0.048, size: 1.25, maxTrail: 3, strobe: true }));
            }
          }
          particles.splice(i, 1);
          continue;
        }

        let drawAlpha = Math.min(1, p.life * 1.15) * p.depth;
        if (p.strobe) { p.ph += 0.44; drawAlpha *= 0.56 + 0.44 * Math.sin(p.ph); }
        const [r, g, b] = thermalRGB(p.chem, p.life);
        const tLen = p.trail.length;
        if (tLen >= 2) {
          for (let k = 1; k < tLen; k++) {
            const frac = k / (tLen - 1);
            ctx.strokeStyle = `rgba(${r},${g},${b},${Math.max(0, drawAlpha * frac * 0.86).toFixed(3)})`;
            ctx.lineWidth = Math.max(0.45, p.size * p.depth * frac);
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(p.trail[k - 1][0], p.trail[k - 1][1]);
            ctx.lineTo(p.trail[k][0], p.trail[k][1]);
            ctx.stroke();
          }
        }
        if (p.life > 0.28 && p.depth > 0.82) {
          ctx.fillStyle = `rgba(255, 252, 240, ${(drawAlpha * 0.58).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.95, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Shimmering midnight water reflection at bottom 13%
      ctx.globalCompositeOperation = "source-over";
      const hg = ctx.createLinearGradient(0, waterY - 60, 0, h);
      hg.addColorStop(0, "rgba(28, 16, 22, 0)");
      hg.addColorStop(0.56, "rgba(32, 18, 22, 0.55)");
      hg.addColorStop(0.59, "rgba(10, 7, 12, 0.92)");
      hg.addColorStop(1, "rgba(6, 5, 9, 0.98)");
      ctx.fillStyle = hg;
      ctx.fillRect(0, waterY - 60, w, h - (waterY - 60));

      ctx.strokeStyle = "rgba(242, 206, 150, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, waterY);
      ctx.lineTo(w, waterY);
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, waterY, w, h - waterY);
      ctx.clip();
      ctx.globalCompositeOperation = "lighter";
      for (const f of flashes) {
        const reflY = waterY + (waterY - f.y) * 0.18;
        const [r, g, b] = f.midColor || f.color;
        for (let row = 0; row < 5; row++) {
          const ry = reflY + row * 7;
          const rw = f.r * (0.55 + row * 0.16);
          const ra = f.alpha * (0.40 - row * 0.06);
          if (ra <= 0.005) continue;
          const rg = ctx.createRadialGradient(f.x, ry, 2, f.x, ry, rw);
          rg.addColorStop(0, `rgba(${r},${g},${b},${ra.toFixed(3)})`);
          rg.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = rg;
          ctx.fillRect(f.x - rw, ry - 3, rw * 2, 6);
        }
      }
      const stride = Math.max(1, Math.floor(particles.length / 80));
      for (let i = 0; i < particles.length; i += stride) {
        const p = particles[i];
        if (p.y >= waterY || p.life < 0.25) continue;
        const ry = waterY + (waterY - p.y) * 0.17 + Math.sin(p.x * 0.09 + p.ph) * 2.5;
        if (ry > h) continue;
        const col = thermalRGB(p.chem, p.life);
        ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${(p.life * 0.24).toFixed(3)})`;
        ctx.fillRect(p.x - 5, ry, 10, 1.6);
      }
      ctx.restore();

      rafId = requestAnimationFrame(step);
    };

    const start = () => {
      resize();
      if (!running && !REDUCED_MOTION) {
        running = true;
        rafId = requestAnimationFrame(step);
      }
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(rafId);
      rafId = 0;
      cueTimers.forEach((id) => clearTimeout(id));
      cueTimers.clear();
      rockets.length = 0;
      particles.length = 0;
      smoke.length = 0;
      flashes.length = 0;
      ctx.clearRect(0, 0, w, h);
    };

    const launchFestiveSymphony = () => {
      resize();
      const cues = [
        // Act I: Joyful Chinese Red & Imperial Gold Opening
        { t: 0,    x: 0.50, y: 0.22, type: "kamuro",       chem: "imperial"   },
        { t: 220,  x: 0.22, y: 0.28, type: "double_peony", chem: "festiveRed" },
        { t: 380,  x: 0.78, y: 0.26, type: "double_peony", chem: "festiveRed" },
        { t: 820,  x: 0.36, y: 0.22, type: "palm",         chem: "imperial"   },
        { t: 1020, x: 0.64, y: 0.22, type: "palm",         chem: "imperial"   },
        // Act II: Romantic Rose-Gold Hearts & Saturn Rings
        { t: 1800, x: 0.50, y: 0.24, type: "heart",        chem: "rose"       },
        { t: 2450, x: 0.24, y: 0.30, type: "saturn",       chem: "champagne"  },
        { t: 2680, x: 0.76, y: 0.30, type: "saturn",       chem: "pearl"      },
        { t: 3400, x: 0.34, y: 0.24, type: "heart",        chem: "rose"       },
        { t: 3700, x: 0.66, y: 0.24, type: "heart",        chem: "coral"      },
        // Act III: Grand Festive Sky Curtain Finale
        { t: 4700, x: 0.16, y: 0.28, type: "willow",       chem: "champagne"  },
        { t: 4950, x: 0.38, y: 0.20, type: "kamuro",       chem: "festiveRed" },
        { t: 5200, x: 0.62, y: 0.20, type: "kamuro",       chem: "imperial"   },
        { t: 5450, x: 0.84, y: 0.28, type: "willow",       chem: "champagne"  },
        { t: 6250, x: 0.50, y: 0.19, type: "kamuro",       chem: "imperial"   },
        { t: 6550, x: 0.28, y: 0.24, type: "double_peony", chem: "festiveRed" },
        { t: 6820, x: 0.72, y: 0.24, type: "kamuro",       chem: "coral"      }
      ];
      cues.forEach((c) => {
        scheduleCue(() => {
          launchRocket(w * c.x, h * c.y, c.type, c.chem);
        }, c.t);
      });
    };

    const launchHeartTrio = () => {
      resize();
      launchRocket(w * 0.5, h * 0.24, "heart", "rose");
      scheduleCue(() => { launchRocket(w * 0.24, h * 0.28, "kamuro", "imperial"); }, 260);
      scheduleCue(() => { launchRocket(w * 0.76, h * 0.26, "double_peony", "festiveRed"); }, 480);
    };

    canvas.addEventListener("click", (e) => {
      sound?.unlock();
      const rect = canvas.getBoundingClientRect();
      const tx = e.clientX - rect.left;
      const ty = Math.min(rect.height * 0.66, Math.max(rect.height * 0.1, e.clientY - rect.top));
      tapCount++;
      launchRocket(tx, ty, tapCount % 3 === 0 ? "heart" : "auto");
    });

    window.addEventListener("resize", () => { if (running) resize(); }, { passive: true });

    return { start, stop, launchRocket, launchFestiveSymphony, launchHeartTrio };
  }

  /* ==================== COTTAGE RIBBON + FULL-SCREEN MIDNIGHT GALA ORCHESTRATOR ==================== */
  function initCottageNyeGala() {
    const target = resolveNewYearTarget();
    if (!target.active) return;

    const sound = createNyeSoundEngine();
    let mountedRibbon = false;
    let galaOpen = false;
    let liveAutoTriggered = false;
    let newYearGreeted = false;
    let cdInterval = null;
    let ongoingTimer = null;

    // 1. Create Full-Screen Gala Overlay (attached once to body, hidden until triggered!)
    const overlay = document.createElement("div");
    overlay.id = "wn-nye-gala";
    overlay.className = "wn-nye-gala";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", `${target.nextYear} 跨年倒计时与烟花盛典`);
    overlay.hidden = true;
    overlay.innerHTML = `
      <canvas class="wn-nye-canvas" id="wn-nye-canvas"></canvas>
      <div class="wn-nye-top">
        <span class="wn-nye-tag" id="wn-nye-tag">千里暖居 · ${target.prevYear} → ${target.nextYear}</span>
        <div class="wn-nye-top-acts">
          <button type="button" class="wn-nye-chip" id="wn-nye-sound-btn" aria-pressed="true">🔊 烟花音效：开</button>
          <button type="button" class="wn-nye-chip" id="wn-nye-close-btn">回到客厅 ×</button>
        </div>
      </div>

      <div class="wn-nye-countdown" id="wn-nye-countdown" hidden>
        <span class="wn-nye-kicker">跨年倒计时 · 北京时间</span>
        <div class="wn-nye-ring" id="wn-nye-ring">
          <strong id="wn-nye-num">10</strong>
        </div>
        <p class="wn-nye-whisper" id="wn-nye-whisper">还有十秒就 ${target.nextYear} 啦…</p>
      </div>

      <div class="wn-nye-celebrate" id="wn-nye-celebrate" hidden>
        <span class="wn-nye-kicker">HAPPY NEW YEAR · ${target.nextYear}.01.01 00:00</span>
        <h2 class="wn-nye-headline">${target.nextYear}，<em>新年快乐！</em></h2>
        <div class="wn-nye-days-pill" id="wn-nye-days-pill" hidden></div>
        <p class="wn-nye-vow" id="wn-nye-vow"></p>
      </div>

      <div class="wn-nye-bottom">
        <span class="wn-nye-hint">点一下夜空任意地方，就能再放一朵烟花</span>
        <div class="wn-nye-btn-bar">
          <button type="button" class="wn-nye-gold-btn" id="wn-nye-salvo-btn">🎆 盛大齐放</button>
          <button type="button" class="wn-nye-chip" id="wn-nye-heart-btn">♥ 心形烟花</button>
          <button type="button" class="wn-nye-chip" id="wn-nye-replay-btn">↻ 重温十秒倒计时</button>
          <a href="2026/" class="wn-nye-chip">翻阅 2026 回忆册 →</a>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const canvas = overlay.querySelector("#wn-nye-canvas");
    const fw = createNyeFireworksCanvas(canvas, sound);
    const cdBox = overlay.querySelector("#wn-nye-countdown");
    const cdRing = overlay.querySelector("#wn-nye-ring");
    const cdNum = overlay.querySelector("#wn-nye-num");
    const cdWhisper = overlay.querySelector("#wn-nye-whisper");
    const celBox = overlay.querySelector("#wn-nye-celebrate");
    const daysPill = overlay.querySelector("#wn-nye-days-pill");
    const vowEl = overlay.querySelector("#wn-nye-vow");
    const soundBtn = overlay.querySelector("#wn-nye-sound-btn");
    const tagEl = overlay.querySelector("#wn-nye-tag");

    const clearTimers = () => {
      clearInterval(cdInterval);
      clearInterval(ongoingTimer);
      cdInterval = null;
      ongoingTimer = null;
    };

    const hydrateCelebrationCopy = () => {
      const { herName, daysText } = readCoupleContext();
      if (daysPill) {
        if (daysText) {
          daysPill.innerHTML = daysText;
          daysPill.hidden = false;
        } else {
          daysPill.hidden = true;
        }
      }
      if (vowEl) {
        vowEl.textContent = `${herName}，新年快乐！谢谢你陪我走完 ${target.prevYear}，新的一年希望你天天开心、平平安安，我们继续好好在一起。`;
      }
    };

    const openOverlay = () => {
      hydrateCelebrationCopy();
      galaOpen = true;
      overlay.hidden = false;
      document.documentElement.classList.add("wn-nye-open");
      requestAnimationFrame(() => overlay.classList.add("is-visible"));
      fw.start();
    };

    const triggerMidnightShow = () => {
      clearTimers();
      if (cdBox) cdBox.hidden = true;
      if (celBox) celBox.hidden = false;
      if (tagEl) tagEl.textContent = `HAPPY NEW YEAR · ${target.nextYear}.01.01 00:00`;

      sound.playMidnightFanfare();
      fw.launchFestiveSymphony();

      // Also spark Cottage living-room window fireworks behind the gala!
      try {
        window.__wnCottageCtrl?.triggerSkyFireworks?.("newyear");
      } catch {}

      // Keep joyous fireworks blooming continuously while they enjoy midnight together
      ongoingTimer = setInterval(() => {
        if (!galaOpen || document.hidden) return;
        const rx = window.innerWidth * (0.14 + Math.random() * 0.72);
        const ry = window.innerHeight * (0.14 + Math.random() * 0.34);
        fw.launchRocket(rx, ry, Math.random() > 0.74 ? "heart" : "auto");
      }, 1750);
    };

    const tickBeat = (n) => {
      if (cdNum) cdNum.textContent = String(n);
      if (cdWhisper) {
        cdWhisper.textContent = (COUNTDOWN_LINES[n] || `准备迎接 ${target.nextYear}…`).replace(/\{year\}/g, String(target.nextYear));
      }
      if (cdRing) {
        cdRing.classList.remove("is-beat");
        void cdRing.offsetWidth;
        cdRing.classList.add("is-beat");
      }
      sound.playCountdownBell(n);
      if (n <= 3 && galaOpen) {
        const rx = window.innerWidth * (n === 3 ? 0.24 : n === 2 ? 0.76 : 0.5);
        fw.launchRocket(rx, window.innerHeight * 0.30, "willow", "champagne");
      }
    };

    const startPreview = (sec = 5) => {
      sound.unlock();
      clearTimers();
      openOverlay();
      if (tagEl) tagEl.textContent = `跨年烟花预演 · ${target.prevYear} → ${target.nextYear}`;
      if (celBox) celBox.hidden = true;
      if (cdBox) cdBox.hidden = false;

      let rem = Math.max(1, Math.min(10, sec));
      tickBeat(rem);
      cdInterval = setInterval(() => {
        rem--;
        if (rem <= 0) triggerMidnightShow();
        else tickBeat(rem);
      }, 1000);
    };

    const startLiveCountdown = () => {
      clearTimers();
      openOverlay();
      if (tagEl) tagEl.textContent = `北京时间实时跨年 · ${target.prevYear} → ${target.nextYear}`;
      if (celBox) celBox.hidden = true;
      if (cdBox) cdBox.hidden = false;

      let lastSec = -1;
      const sync = () => {
        const diff = target.targetUtcMs - Date.now();
        if (diff <= 0) {
          triggerMidnightShow();
          return;
        }
        const s = Math.max(1, Math.min(10, Math.ceil(diff / 1000)));
        if (s !== lastSec) {
          lastSec = s;
          tickBeat(s);
        }
      };
      sync();
      cdInterval = setInterval(sync, 120);
    };

    const closeOverlay = () => {
      clearTimers();
      galaOpen = false;
      overlay.classList.remove("is-visible");
      document.documentElement.classList.remove("wn-nye-open");
      setTimeout(() => {
        if (!galaOpen) {
          overlay.hidden = true;
          fw.stop();
        }
      }, 450);
    };

    const syncOverlaySoundUi = () => {
      if (!soundBtn) return;
      const on = sound.isEnabled();
      soundBtn.setAttribute("aria-pressed", String(on));
      soundBtn.textContent = on ? "🔊 烟花音效：开" : "🔇 烟花音效：静音";
    };
    sound.onChange(syncOverlaySoundUi);
    syncOverlaySoundUi();

    overlay.querySelector("#wn-nye-close-btn")?.addEventListener("click", closeOverlay);
    soundBtn?.addEventListener("click", () => {
      const next = !sound.isEnabled();
      sound.setEnabled(next);
      syncOverlaySoundUi();
    });
    overlay.querySelector("#wn-nye-salvo-btn")?.addEventListener("click", () => {
      sound.unlock();
      fw.launchFestiveSymphony();
    });
    overlay.querySelector("#wn-nye-heart-btn")?.addEventListener("click", () => {
      sound.unlock();
      fw.launchHeartTrio();
    });
    overlay.querySelector("#wn-nye-replay-btn")?.addEventListener("click", () => startPreview(10));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && galaOpen) closeOverlay();
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        if (galaOpen) fw.start();
        tickClock();
      }
    });

    // 2. Mount Festive Live Countdown Ribbon inside Cottage Home (#wn-home-spaces-grid parent) once logged in
    let ribbonEl = null;
    let ribClock = null;
    let ribSub = null;
    let ribAudioBtn = null;

    const syncRibbonAudioUi = () => {
      if (!ribAudioBtn) return;
      if (!sound.isEnabled()) {
        ribAudioBtn.textContent = "🔇 已静音";
        ribAudioBtn.classList.remove("is-ready");
      } else if (sound.isUnlocked()) {
        ribAudioBtn.textContent = "🔊 音效已就绪";
        ribAudioBtn.classList.add("is-ready");
      } else {
        ribAudioBtn.textContent = "🔔 点此解锁烟花声";
        ribAudioBtn.classList.remove("is-ready");
      }
    };
    sound.onChange(syncRibbonAudioUi);

    const mountRibbonIfReady = () => {
      if (mountedRibbon) return true;
      const appEl = document.getElementById("wn-app");
      const spacesGrid = document.getElementById("wn-home-spaces-grid");
      if (!appEl || appEl.hidden || !spacesGrid) return false;

      ribbonEl = document.createElement("section");
      ribbonEl.id = "wn-nye-ribbon";
      ribbonEl.className = "wn-nye-ribbon";
      ribbonEl.setAttribute("aria-label", `${target.nextYear} 跨年零点倒计时与烟花`);
      ribbonEl.innerHTML = `
        <div class="wn-nyer-left">
          <span class="wn-nyer-badge" aria-hidden="true">🎆</span>
          <div class="wn-nyer-copy">
            <div class="wn-nyer-title-row">
              <strong>${target.nextYear} 跨年零点烟花</strong>
              <span class="wn-nyer-clock" id="wn-nyer-clock">00:00:00</span>
            </div>
            <small id="wn-nyer-sub">今晚 23:59:50 自动倒计时并放烟花（带声音）</small>
          </div>
        </div>
        <div class="wn-nyer-acts">
          <button type="button" class="wn-nyer-btn is-audio" id="wn-nyer-audio-btn">🔔 点此解锁烟花声</button>
          <button type="button" class="wn-nyer-btn is-play" id="wn-nyer-preview-btn">✦ 看烟花秀</button>
        </div>
      `;
      spacesGrid.prepend(ribbonEl);
      ribClock = ribbonEl.querySelector("#wn-nyer-clock");
      ribSub = ribbonEl.querySelector("#wn-nyer-sub");
      ribAudioBtn = ribbonEl.querySelector("#wn-nyer-audio-btn");

      ribAudioBtn?.addEventListener("click", () => {
        if (!sound.isUnlocked()) {
          sound.setEnabled(true);
          sound.unlock();
          sound.playUnlockPing();
        } else {
          sound.setEnabled(!sound.isEnabled());
          if (sound.isEnabled()) sound.playUnlockPing();
        }
        syncRibbonAudioUi();
      });
      ribbonEl.querySelector("#wn-nyer-preview-btn")?.addEventListener("click", () => startPreview(5));
      syncRibbonAudioUi();
      mountedRibbon = true;

      // If user enters the Cottage for the first time during 00:00-01:00 on Jan 1, greet once with midnight fireworks!
      const diff = target.targetUtcMs - Date.now();
      const greetKey = `wn-nye-greeted-${target.nextYear}`;
      let alreadyGreeted = false;
      try { alreadyGreeted = localStorage.getItem(greetKey) === "1"; } catch {}
      if (diff <= 0 && diff >= -3600 * 1000 && !newYearGreeted && !alreadyGreeted) {
        newYearGreeted = true;
        try { localStorage.setItem(greetKey, "1"); } catch {}
        setTimeout(() => {
          openOverlay();
          triggerMidnightShow();
        }, 800);
      }
      return true;
    };

    // 3. Real-time Beijing Clock Watchdog (ticks every 250ms, auto-launches Gala at 23:59:50 & archives cleanly on Jan 3 00:00!)
    let clockTimer = 0;
    let lastClockText = "";
    let lastSubText = "";
    const tickClock = () => {
      if (document.hidden) return;
      const nowMs = Date.now();
      if (target.archiveUtcMs && nowMs >= target.archiveUtcMs) {
        if (clockTimer) { clearInterval(clockTimer); clockTimer = 0; }
        if (ribbonEl && ribbonEl.parentNode) ribbonEl.remove();
        if (galaOpen) closeOverlay();
        return;
      }

      const appReady = mountRibbonIfReady();
      if (!appReady) return;

      const diff = target.targetUtcMs - nowMs;

      // AUTO-TRIGGER FULL-SCREEN 10-SECOND COUNTDOWN & FIREWORKS AT EXACT 23:59:50 BEIJING TIME!
      if (diff > 0 && diff <= 10500 && !liveAutoTriggered) {
        liveAutoTriggered = true;
        startLiveCountdown();
      }

      if (diff <= 0) {
        const nextClock = `${target.nextYear} 新年快乐`;
        const nextSub = "新年快乐！1月3日将自动封存，随时可点右侧重看烟花";
        if (ribClock && nextClock !== lastClockText) {
          lastClockText = nextClock;
          ribClock.textContent = nextClock;
        }
        if (ribSub && nextSub !== lastSubText) {
          lastSubText = nextSub;
          ribSub.textContent = nextSub;
        }
        if (!liveAutoTriggered && diff >= -5000) {
          liveAutoTriggered = true;
          openOverlay();
          triggerMidnightShow();
        }
        return;
      }

      const totalSec = Math.ceil(diff / 1000);
      const hrs = Math.floor(totalSec / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      const secs = totalSec % 60;
      const pad = (n) => String(n).padStart(2, "0");
      const nextClock = `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
      const nextSub = totalSec <= 60
        ? `马上跨年啦！剩余 ${totalSec} 秒，23:59:50 自动开启盛典`
        : "今晚 23:59:50 自动倒计时并放烟花（带声音）";
      if (ribClock && nextClock !== lastClockText) {
        lastClockText = nextClock;
        ribClock.textContent = nextClock;
      }
      if (ribSub && nextSub !== lastSubText) {
        lastSubText = nextSub;
        ribSub.textContent = nextSub;
      }
    };

    clockTimer = setInterval(tickClock, 250);
    tickClock();

    // Expose controller for QA / direct invocation
    window.WithNanaNyeGala = {
      preview: (sec = 5) => startPreview(sec),
      celebrate: () => { openOverlay(); triggerMidnightShow(); },
      close: closeOverlay,
      isOpen: () => galaOpen
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCottageNyeGala, { once: true });
  } else {
    initCottageNyeGala();
  }
})();
