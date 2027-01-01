/* ==========================================================================
   With Nana (/withnana/) — Delight & Smart Linkage Engine (Zero Dependencies)
   1. Pure Client-Side JPEG EXIF Parser (DateTimeOriginal + GPS Lat/Lon in <1ms)
   2. Automatic "Together Now · 0 km" Mode Detector (Active Reunion / GPS <= 50km)
   3. Upcoming Anniversary / Birthday / 520-1000-Day Milestone & Petal Engine
   4. 15-Second iPhone Voice Whisper Recorder & Dynamic Island Audio Player
   5. iOS Safari Add-to-Home-Screen (PWA) 2-Step Native App Guide
   ========================================================================== */

(function () {
  "use strict";

  /* ==================== 1. PURE CLIENT-SIDE JPEG EXIF PARSER ==================== */
  function readExifString(view, offset, len) {
    let out = "";
    for (let i = 0; i < len && offset + i < view.byteLength; i++) {
      const ch = view.getUint8(offset + i);
      if (ch === 0) break;
      out += String.fromCharCode(ch);
    }
    return out.trim();
  }

  function readRational(view, offset, littleEndian) {
    if (offset + 8 > view.byteLength) return 0;
    const num = view.getUint32(offset, littleEndian);
    const den = view.getUint32(offset + 4, littleEndian);
    return den ? num / den : 0;
  }

  function readDms(view, offset, littleEndian) {
    const deg = readRational(view, offset, littleEndian);
    const min = readRational(view, offset + 8, littleEndian);
    const sec = readRational(view, offset + 16, littleEndian);
    return deg + min / 60 + sec / 3600;
  }

  async function parsePhotoExif(file) {
    const empty = { takenDate: "", lat: null, lon: null };
    if (!file || typeof file.slice !== "function") return empty;
    try {
      // Only read first 128 KB (EXIF APP1 always sits in the first few KB!)
      const buf = await file.slice(0, 131072).arrayBuffer();
      const view = new DataView(buf);
      if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
        // Non-JPEG fallback: use file.lastModified if reasonable
        if (file.lastModified && Number.isFinite(file.lastModified)) {
          const d = new Date(file.lastModified + 8 * 3600 * 1000).toISOString().slice(0, 10);
          return { takenDate: d, lat: null, lon: null };
        }
        return empty;
      }

      let offset = 2;
      let tiffStart = -1;
      while (offset + 4 < view.byteLength) {
        const marker = view.getUint16(offset, false);
        offset += 2;
        if (marker === 0xffe1) {
          if (readExifString(view, offset + 2, 4) === "Exif") {
            tiffStart = offset + 8;
            break;
          }
        }
        if ((marker & 0xff00) !== 0xff00) break;
        const size = view.getUint16(offset, false);
        if (size < 2) break;
        offset += size;
      }
      if (tiffStart < 0 || tiffStart + 8 > view.byteLength) return empty;

      const le = view.getUint16(tiffStart, false) === 0x4949;
      const firstIfd = tiffStart + view.getUint32(tiffStart + 4, le);
      let exifIfdOffset = -1;
      let gpsIfdOffset = -1;
      let rawDate = "";

      const scanIfd = (ifdPos, onTag) => {
        if (ifdPos < 0 || ifdPos + 2 > view.byteLength) return;
        const count = view.getUint16(ifdPos, le);
        for (let i = 0; i < count; i++) {
          const entry = ifdPos + 2 + i * 12;
          if (entry + 12 > view.byteLength) break;
          const tag = view.getUint16(entry, le);
          const type = view.getUint16(entry + 2, le);
          const num = view.getUint32(entry + 4, le);
          const valOff = entry + 8;
          onTag(tag, type, num, valOff);
        }
      };

      scanIfd(firstIfd, (tag, _t, num, valOff) => {
        if (tag === 0x8769) exifIfdOffset = tiffStart + view.getUint32(valOff, le);
        else if (tag === 0x8825) gpsIfdOffset = tiffStart + view.getUint32(valOff, le);
        else if (tag === 0x0132 && !rawDate) {
          const ptr = tiffStart + view.getUint32(valOff, le);
          rawDate = readExifString(view, ptr, Math.min(20, num));
        }
      });

      if (exifIfdOffset > 0) {
        scanIfd(exifIfdOffset, (tag, _t, num, valOff) => {
          if (tag === 0x9003 || (tag === 0x9004 && !rawDate)) {
            const ptr = tiffStart + view.getUint32(valOff, le);
            const str = readExifString(view, ptr, Math.min(20, num));
            if (/^\d{4}:\d{2}:\d{2}/.test(str)) rawDate = str;
          }
        });
      }

      let latRef = "N", lonRef = "E", lat = null, lon = null;
      if (gpsIfdOffset > 0) {
        scanIfd(gpsIfdOffset, (tag, _t, _n, valOff) => {
          if (tag === 0x0001) latRef = readExifString(view, valOff, 2) || "N";
          else if (tag === 0x0003) lonRef = readExifString(view, valOff, 2) || "E";
          else if (tag === 0x0002) {
            const ptr = tiffStart + view.getUint32(valOff, le);
            const v = readDms(view, ptr, le);
            if (Number.isFinite(v) && v > 0 && v <= 90) lat = v;
          } else if (tag === 0x0004) {
            const ptr = tiffStart + view.getUint32(valOff, le);
            const v = readDms(view, ptr, le);
            if (Number.isFinite(v) && v > 0 && v <= 180) lon = v;
          }
        });
      }

      if (lat !== null && latRef === "S") lat = -lat;
      if (lon !== null && lonRef === "W") lon = -lon;

      let takenDate = "";
      const dm = rawDate.match(/^(\d{4}):(\d{2}):(\d{2})/);
      if (dm) takenDate = `${dm[1]}-${dm[2]}-${dm[3]}`;
      return {
        takenDate,
        lat: lat !== null ? Math.round(lat * 10000) / 10000 : null,
        lon: lon !== null ? Math.round(lon * 10000) / 10000 : null
      };
    } catch {
      return empty;
    }
  }

  /* ==================== 2. TOGETHER-NOW (0 KM) DETECTOR ==================== */
  const TOGETHER_MANUAL_KEY = "withnana-together-manual-v1";

  function getManualTogetherRecord() {
    try {
      const v = localStorage.getItem(TOGETHER_MANUAL_KEY);
      if (!v) return null;
      const obj = JSON.parse(v);
      if (obj?.active && Date.now() - (obj.ts || 0) < 72 * 3600 * 1000) return obj;
      return null;
    } catch {
      return null;
    }
  }

  function isManualTogetherOn() {
    return Boolean(getManualTogetherRecord());
  }

  function setManualTogether(active, city = "") {
    try {
      if (!active) localStorage.removeItem(TOGETHER_MANUAL_KEY);
      else localStorage.setItem(TOGETHER_MANUAL_KEY, JSON.stringify({ active: true, city, ts: Date.now() }));
    } catch {}
  }

  function detectTogetherMode(state, today) {
    const dist = Number(state?.profile?.distanceKm);
    const hasRealDist = Number.isFinite(dist) && dist >= 0;
    const viewerCity =
      state?.viewer?.role === "her"
        ? (state?.profile?.her?.city || state?.profile?.him?.city || "同一座城")
        : (state?.profile?.him?.city || state?.profile?.her?.city || "同一座城");

    // 1. Real GPS proximity (< 10 km) automatically sets Together Mode!
    if (hasRealDist && dist < 10) {
      return {
        active: true,
        source: "gps",
        city: viewerCity,
        reunion: null
      };
    }

    // 2. Honor manual "Together Now" toggle unless a newer GPS check superseded it
    if (isManualTogetherOn()) {
      const rec = getManualTogetherRecord();
      let lastGeoCheckMs = 0;
      try {
        lastGeoCheckMs = Number(localStorage.getItem("withnana-geo-auto-prompted-v1")) || 0;
      } catch {}
      const profileGeoMs = Math.max(
        Date.parse(state?.profile?.him?.geoUpdatedAt || state?.profile?.him?.locationAt || "") || 0,
        Date.parse(state?.profile?.her?.geoUpdatedAt || state?.profile?.her?.locationAt || "") || 0
      );
      const latestGeoMs = Math.max(lastGeoCheckMs, profileGeoMs);
      const toggledAfterGeo = !latestGeoMs || (rec?.ts || 0) >= latestGeoMs - 1500;
      if (toggledAfterGeo || !hasRealDist || dist < 10) {
        return {
          active: true,
          source: "manual",
          city: rec?.city || viewerCity,
          reunion: null
        };
      }
      // Fresh GPS check strictly after manual toggle proved >= 10 km apart -> clear stale manual flag
      try { localStorage.removeItem(TOGETHER_MANUAL_KEY); } catch {}
      return { active: false, source: "", city: "", reunion: null };
    }

    // 3. When real GPS proves >= 10 km apart (and no active manual override)
    if (hasRealDist && dist >= 10) {
      return { active: false, source: "", city: "", reunion: null };
    }

    // 4. Fallback only when GPS is unavailable: explicitly active reunion
    const reunions = Array.isArray(state?.reunions) ? state.reunions : [];
    const activeReu = reunions.find(
      (r) =>
        r &&
        r.status === "active" &&
        r.startDate &&
        r.startDate <= today &&
        (r.endDate || r.startDate) >= today
    );
    if (activeReu) {
      return {
        active: true,
        source: "reunion",
        city: activeReu.city || activeReu.toCity || viewerCity,
        reunion: activeReu
      };
    }

    return { active: false, source: "", city: "", reunion: null };
  }

  /* ==================== 3. CHINESE LUNAR ENGINE, MILESTONE CALENDAR & PETALS ==================== */
  const LUNAR_MONTH_NAMES = ["", "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "腊月"];
  const LUNAR_DAY_NAMES = [
    "", "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
    "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
    "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十"
  ];
  const ZH_MONTH_MAP = {
    "正": 1, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6,
    "七": 7, "八": 8, "九": 9, "十": 10, "冬": 11, "十一": 11, "腊": 12, "十二": 12
  };

  const BUILTIN_ROMANTIC_FESTIVALS = [
    { id: "fest_valentine", title: "情人节", calendar: "solar", mmdd: "02-14", icon: "🌹", category: "festival", note: "每年二月十四 · 浪漫约会日" },
    { id: "fest_white_day", title: "白色情人节", calendar: "solar", mmdd: "03-14", icon: "🤍", category: "festival", note: "每年三月十四 · 温柔回礼日" },
    { id: "fest_520", title: "520 告白日", calendar: "solar", mmdd: "05-20", icon: "💘", category: "festival", note: "每年五月二十 · 认真说我爱你" },
    { id: "fest_qixi", title: "七夕情人节", calendar: "lunar", lunarMonth: 7, lunarDay: 7, icon: "🎋", category: "festival", note: "鹊桥相会 · 中式浪漫日" },
    { id: "fest_midautumn", title: "中秋团圆夜", calendar: "lunar", lunarMonth: 8, lunarDay: 15, icon: "🥮", category: "festival", note: "千里共婵娟 · 望同一轮明月" },
    { id: "fest_christmas", title: "平安夜 · 圣诞", calendar: "solar", mmdd: "12-24", icon: "🎄", category: "festival", note: "冬日暖灯 · 互换小礼物" },
    { id: "fest_newyear_eve", title: "跨年夜", calendar: "solar", mmdd: "12-31", icon: "🎆", category: "festival", note: "一起倒数迎接新的一年" },
    { id: "fest_spring", title: "新春佳节", calendar: "lunar", lunarMonth: 1, lunarDay: 1, icon: "🏮", category: "festival", note: "岁岁年年 · 烟火常相伴" }
  ];

  let chineseLunarFmt = null;
  function getChineseLunarFormatter() {
    if (chineseLunarFmt !== null) return chineseLunarFmt;
    try {
      chineseLunarFmt = new Intl.DateTimeFormat("en-u-ca-chinese", {
        timeZone: "Asia/Shanghai",
        year: "numeric",
        month: "numeric",
        day: "numeric"
      });
    } catch {
      chineseLunarFmt = false;
    }
    return chineseLunarFmt;
  }

  function parseLunarParts(parts) {
    let rawMonth = "";
    let rawDay = "";
    for (const p of parts) {
      if (p.type === "month") rawMonth = String(p.value || "");
      else if (p.type === "day") rawDay = String(p.value || "");
    }
    const isLeap = /bis|闰|leap/i.test(rawMonth);
    let month = parseInt(rawMonth.replace(/[^\d]/g, ""), 10);
    if (!Number.isFinite(month)) {
      const cleaned = rawMonth.replace(/闰|月/g, "").trim();
      month = ZH_MONTH_MAP[cleaned] || 0;
    }
    const day = parseInt(rawDay.replace(/[^\d]/g, ""), 10) || 0;
    return { month, day, isLeap };
  }

  function formatLunarZh(month, day, isLeap = false) {
    const m = LUNAR_MONTH_NAMES[Number(month)] || `${month}月`;
    const d = LUNAR_DAY_NAMES[Number(day)] || `${day}日`;
    return `农历${isLeap ? "闰" : ""}${m}${d}`;
  }

  function addDaysIso(isoDate, deltaDays) {
    const ms = Date.parse(`${isoDate}T04:00:00Z`);
    if (!Number.isFinite(ms)) return "";
    const dt = new Date(ms + deltaDays * 86400000);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  let lunarIndexCache = { today: "", map: null, todayLunar: null };
  function getLunarIndex(today) {
    if (!today || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return { map: new Map(), todayLunar: null };
    if (lunarIndexCache.today === today && lunarIndexCache.map) return lunarIndexCache;
    const fmt = getChineseLunarFormatter();
    const map = new Map();
    let todayLunar = null;
    if (fmt) {
      const baseMs = Date.parse(`${today}T04:00:00Z`);
      for (let i = 0; i <= 386; i++) {
        const dt = new Date(baseMs + i * 86400000);
        const info = parseLunarParts(fmt.formatToParts(dt));
        if (i === 0 && info.month >= 1 && info.day >= 1) todayLunar = info;
        if (!info.isLeap && info.month >= 1 && info.day >= 1) {
          const key = `${info.month}-${info.day}`;
          if (!map.has(key)) {
            const y = dt.getUTCFullYear();
            const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
            const d = String(dt.getUTCDate()).padStart(2, "0");
            map.set(key, { solarDate: `${y}-${m}-${d}`, daysLeft: i });
          }
        }
      }
    }
    lunarIndexCache = { today, map, todayLunar };
    return lunarIndexCache;
  }

  function nextLunarSolarDate(lunarMonth, lunarDay, today) {
    const idx = getLunarIndex(today);
    const hit = idx.map.get(`${lunarMonth}-${lunarDay}`);
    if (hit) return hit;
    if (lunarDay === 30) {
      const fb = idx.map.get(`${lunarMonth}-29`);
      if (fb) return fb;
    }
    return null;
  }

  function daysBetween(a, b) {
    if (!a || !b) return null;
    const t1 = Date.parse(`${a}T00:00:00Z`);
    const t2 = Date.parse(`${b}T00:00:00Z`);
    if (!Number.isFinite(t1) || !Number.isFinite(t2)) return null;
    return Math.round((t2 - t1) / 86400000);
  }

  function nextSolarOccurrence(mmdd, today) {
    if (!/^\d{2}-\d{2}$/.test(mmdd) || !today) return null;
    const curYear = Number(today.slice(0, 4));
    let target = `${curYear}-${mmdd}`;
    let left = daysBetween(today, target);
    if (left !== null && left < 0) {
      target = `${curYear + 1}-${mmdd}`;
      left = daysBetween(today, target);
    }
    if (left === null) return null;
    return { solarDate: target, daysLeft: left };
  }

  function buildAllMilestones(profile, today) {
    if (!profile || !today) return [];
    const items = [];
    const startDate = profile.startDate && /^\d{4}-\d{2}-\d{2}$/.test(profile.startDate) ? profile.startDate : "";
    const startMmdd = startDate ? startDate.slice(5) : "";
    const mergesValentine = startMmdd === "02-14";

    // 1. Love Anniversary & Next Special Day Milestone (100, 520, 1000, 1095, 1314...)
    if (startDate) {
      const annivOcc = nextSolarOccurrence(startMmdd, today);
      if (annivOcc) {
        const startYear = Number(startDate.slice(0, 4));
        const targetYear = Number(annivOcc.solarDate.slice(0, 4));
        const years = Math.max(1, targetYear - startYear);
        items.push({
          id: "builtin_love_anniversary",
          title: mergesValentine ? `相爱 ${years} 周年 · 情人节` : `相爱 ${years} 周年纪念日`,
          subtitle: mergesValentine
            ? `始于 ${startDate} · 双重浪漫日`
            : `始于 ${startDate} · 携手第 ${years} 年`,
          icon: mergesValentine ? "💍" : "💍",
          category: "love",
          calendar: "solar",
          targetDate: annivOcc.solarDate,
          daysLeft: annivOcc.daysLeft,
          isToday: annivOcc.daysLeft === 0,
          lunarLabel: "",
          isCustom: false
        });
      }

      const togetherDays = (daysBetween(startDate, today) || 0) + 1;
      const specialDays = [100, 200, 300, 365, 500, 520, 600, 730, 888, 999, 1000, 1095, 1200, 1314, 1500, 1666, 1800, 2000, 2500, 3000, 3650];
      const nextSpecial = specialDays.find((sd) => sd >= togetherDays);
      if (nextSpecial) {
        const left = nextSpecial - togetherDays;
        const targetDate = addDaysIso(today, left);
        items.push({
          id: `builtin_day_${nextSpecial}`,
          title: `在一起第 ${nextSpecial} 天`,
          subtitle: `目前第 ${togetherDays} 天 · 专属数字里程碑`,
          icon: "✦",
          category: "love",
          calendar: "solar",
          targetDate,
          daysLeft: left,
          isToday: left === 0,
          lunarLabel: "",
          isCustom: false
        });
      }
    }

    // 2. Cloud Custom Milestones (Private Lunar Birthdays, Engagements, Custom Dates)
    const list = Array.isArray(profile.milestones) ? profile.milestones : [];
    for (const m of list) {
      if (!m?.title) continue;
      const isLunar = m.calendar === "lunar" && Number(m.lunarMonth) >= 1 && Number(m.lunarDay) >= 1;
      const isBday = m.category === "birthday" || /生|诞/.test(m.title);
      const icon = m.icon || (isBday ? "🎂" : "✦");
      const category = m.category || (isBday ? "birthday" : "custom");

      if (isLunar) {
        const occ = nextLunarSolarDate(Number(m.lunarMonth), Number(m.lunarDay), today);
        if (!occ) continue;
        const lunarStr = formatLunarZh(m.lunarMonth, m.lunarDay);
        const birthYear = Number(m.birthYear) || (m.date && /^\d{4}-/.test(m.date) ? Number(m.date.slice(0, 4)) : 0);
        const targetYear = Number(occ.solarDate.slice(0, 4));
        const ageText = isBday && birthYear >= 1900 && targetYear > birthYear ? ` · ${targetYear - birthYear} 岁生日` : "";
        items.push({
          id: m.id || `ms_${m.title}`,
          title: m.title,
          subtitle: `${lunarStr}${ageText}`,
          icon,
          category,
          calendar: "lunar",
          targetDate: occ.solarDate,
          daysLeft: occ.daysLeft,
          isToday: occ.daysLeft === 0,
          lunarLabel: lunarStr,
          isCustom: true,
          raw: m
        });
      } else if (m.date && /^\d{4}-\d{2}-\d{2}$/.test(m.date)) {
        if (m.repeatYearly !== false) {
          const occ = nextSolarOccurrence(m.date.slice(5), today);
          if (!occ) continue;
          const birthYear = Number(m.birthYear) || Number(m.date.slice(0, 4));
          const targetYear = Number(occ.solarDate.slice(0, 4));
          const ageText = isBday && birthYear >= 1900 && targetYear > birthYear ? ` · ${targetYear - birthYear} 岁` : "";
          items.push({
            id: m.id || `ms_${m.title}`,
            title: m.title,
            subtitle: `公历 ${m.date.slice(5)}${ageText}`,
            icon,
            category,
            calendar: "solar",
            targetDate: occ.solarDate,
            daysLeft: occ.daysLeft,
            isToday: occ.daysLeft === 0,
            lunarLabel: "",
            isCustom: true,
            raw: m
          });
        } else {
          const left = daysBetween(today, m.date);
          if (left !== null && left >= 0) {
            items.push({
              id: m.id || `ms_${m.title}`,
              title: m.title,
              subtitle: `限定日 · ${m.date}`,
              icon,
              category,
              calendar: "solar",
              targetDate: m.date,
              daysLeft: left,
              isToday: left === 0,
              lunarLabel: "",
              isCustom: true,
              raw: m
            });
          }
        }
      }
    }

    // 3. Built-in Romantic & Traditional Festivals (Valentine, White Day, 520, Qixi, Mid-Autumn, Christmas, NYE, Spring)
    for (const f of BUILTIN_ROMANTIC_FESTIVALS) {
      if (f.id === "fest_valentine" && mergesValentine) continue;
      if (f.calendar === "lunar") {
        const occ = nextLunarSolarDate(f.lunarMonth, f.lunarDay, today);
        if (!occ) continue;
        const lunarStr = formatLunarZh(f.lunarMonth, f.lunarDay);
        items.push({
          id: f.id,
          title: f.title,
          subtitle: `${lunarStr} · ${f.note}`,
          icon: f.icon,
          category: f.category,
          calendar: "lunar",
          targetDate: occ.solarDate,
          daysLeft: occ.daysLeft,
          isToday: occ.daysLeft === 0,
          lunarLabel: lunarStr,
          isCustom: false
        });
      } else {
        const occ = nextSolarOccurrence(f.mmdd, today);
        if (!occ) continue;
        items.push({
          id: f.id,
          title: f.title,
          subtitle: f.note,
          icon: f.icon,
          category: f.category,
          calendar: "solar",
          targetDate: occ.solarDate,
          daysLeft: occ.daysLeft,
          isToday: occ.daysLeft === 0,
          lunarLabel: "",
          isCustom: false
        });
      }
    }

    return items.sort((a, b) => a.daysLeft - b.daysLeft || (a.category === "birthday" ? -1 : 1));
  }

  function computeUpcomingMilestones(profile, today, windowDays = 14) {
    const all = buildAllMilestones(profile, today);
    return all
      .filter((m) => m.daysLeft >= 0 && m.daysLeft <= windowDays)
      .slice(0, 2)
      .map((m) => ({
        title: m.lunarLabel ? `${m.title}（${m.lunarLabel}）` : m.title,
        shortTitle: m.title,
        daysLeft: m.daysLeft,
        isToday: m.isToday,
        icon: m.icon,
        target: m.targetDate || m.id
      }));
  }

  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function openMilestonesModal({ profile, today, onSaveMilestones, onOpenSettings, openModal, showToast }) {
    const titleEl = document.getElementById("wn-simple-title");
    const bodyEl = document.getElementById("wn-simple-body");
    if (!titleEl || !bodyEl || !profile) return;

    titleEl.textContent = "双城纪念日历 · 重要日子";
    let activeFilter = "all";
    let currentProfile = profile;
    let savingMilestone = false;

    const render = () => {
      const all = buildAllMilestones(currentProfile, today);
      const nextOne = all[0] || null;
      const idx = getLunarIndex(today);
      const todayLunarStr = idx.todayLunar ? formatLunarZh(idx.todayLunar.month, idx.todayLunar.day, idx.todayLunar.isLeap) : "";
      const togetherDays = currentProfile.startDate && /^\d{4}-\d{2}-\d{2}$/.test(currentProfile.startDate)
        ? (daysBetween(currentProfile.startDate, today) || 0) + 1
        : null;

      const filtered = all.filter((item) => {
        if (activeFilter === "all") return true;
        if (activeFilter === "core") return item.category === "birthday" || item.category === "love";
        if (activeFilter === "festival") return item.category === "festival";
        if (activeFilter === "custom") return item.isCustom;
        return true;
      });

      const monthOpts = LUNAR_MONTH_NAMES.slice(1).map((name, i) => `<option value="${i + 1}">${name}</option>`).join("");
      const dayOpts = LUNAR_DAY_NAMES.slice(1).map((name, i) => `<option value="${i + 1}">${name}</option>`).join("");

      bodyEl.innerHTML = `
        <div class="wn-ms-wrap">
          <div class="wn-ms-hero">
            <div class="wn-ms-hero-top">
              <div>
                <span class="wn-kicker">${todayLunarStr ? `今日 ${today} · ${todayLunarStr}` : `今日 ${today}`}</span>
                <div class="wn-ms-love-days">${togetherDays !== null ? `已相爱 <strong>${togetherDays.toLocaleString()}</strong> 天` : "尚未设置相爱纪念日"}</div>
                <small>${currentProfile.startDate ? `始于 ${currentProfile.startDate}` : "点击设置起始日"}</small>
              </div>
              <button type="button" class="wn-ghost-btn wn-btn-sm" id="wn-ms-edit-start">改日期</button>
            </div>
            ${nextOne ? `
              <div class="wn-ms-next-banner ${nextOne.isToday ? "is-today" : ""}">
                <span class="wn-ms-next-icon">${escHtml(nextOne.icon)}</span>
                <div class="wn-ms-next-copy">
                  <strong>${nextOne.isToday ? `今天是「${escHtml(nextOne.title)}」` : `最近：${escHtml(nextOne.title)}`}</strong>
                  <small>${escHtml(nextOne.targetDate)}${nextOne.lunarLabel ? ` · ${escHtml(nextOne.lunarLabel)}` : ""}</small>
                </div>
                <span class="wn-ms-next-days">${nextOne.isToday ? "就是今天 ✦" : `还有 ${nextOne.daysLeft} 天`}</span>
              </div>
            ` : ""}
          </div>

          <div class="wn-ms-filters" role="tablist">
            <button type="button" class="wn-qp-chip ${activeFilter === "all" ? "is-active" : ""}" data-ms-filter="all">全部 (${all.length})</button>
            <button type="button" class="wn-qp-chip ${activeFilter === "core" ? "is-active" : ""}" data-ms-filter="core">🎂 生日与周年</button>
            <button type="button" class="wn-qp-chip ${activeFilter === "festival" ? "is-active" : ""}" data-ms-filter="festival">🌹 浪漫节日</button>
            <button type="button" class="wn-qp-chip ${activeFilter === "custom" ? "is-active" : ""}" data-ms-filter="custom">✦ 自定义</button>
          </div>

          <div class="wn-ms-list">
            ${filtered.length ? filtered.map((m) => `
              <div class="wn-ms-card ${m.isToday ? "is-today" : ""} ${m.category === "birthday" || m.category === "love" ? "is-core" : ""}">
                <span class="wn-ms-ico">${escHtml(m.icon)}</span>
                <div class="wn-ms-info">
                  <div class="wn-ms-title-row">
                    <strong>${escHtml(m.title)}</strong>
                    ${m.calendar === "lunar" ? `<span class="wn-ms-badge is-lunar">农历</span>` : ""}
                  </div>
                  <small>${escHtml(m.subtitle)} · 公历 ${escHtml(m.targetDate)}</small>
                </div>
                <div class="wn-ms-right">
                  <span class="wn-ms-cnt ${m.isToday ? "is-today" : ""}">${m.isToday ? "今天 ✦" : `${m.daysLeft} 天`}</span>
                  ${m.isCustom ? `<button type="button" class="wn-ms-del" data-ms-del="${escHtml(m.id)}" title="删除此纪念日" aria-label="删除">×</button>` : ""}
                </div>
              </div>
            `).join("") : `<div class="wn-empty"><p>这个分类还没有记录，下面可以随时添一条 ✦</p></div>`}
          </div>

          <details class="wn-ms-add-fold">
            <summary>+ 添加新的纪念日 / 生日（支持农历自动换算）</summary>
            <form id="wn-ms-add-form" class="wn-form-stack" style="margin-top:10px;">
              <div class="wn-field-row-2">
                <label class="wn-field">
                  <span>纪念日名称</span>
                  <input id="wn-ms-title" type="text" maxlength="36" placeholder="如：求婚纪念日 / 领证日" required>
                </label>
                <label class="wn-field">
                  <span>历法与图标</span>
                  <div style="display:flex;gap:6px;">
                    <select id="wn-ms-cal" style="flex:1;">
                      <option value="solar">公历</option>
                      <option value="lunar">农历（自动换算）</option>
                    </select>
                    <select id="wn-ms-icon" style="width:64px;">
                      <option value="💍">💍</option>
                      <option value="🎂">🎂</option>
                      <option value="🌹">🌹</option>
                      <option value="✈️">✈️</option>
                      <option value="✦">✦</option>
                    </select>
                  </div>
                </label>
              </div>
              <div id="wn-ms-solar-row" class="wn-field">
                <span>公历日期</span>
                <input id="wn-ms-date" type="date" value="${today}">
              </div>
              <div id="wn-ms-lunar-row" class="wn-field-row-2" hidden>
                <label class="wn-field">
                  <span>农历月份</span>
                  <select id="wn-ms-lmonth">${monthOpts}</select>
                </label>
                <label class="wn-field">
                  <span>农历日期</span>
                  <select id="wn-ms-lday">${dayOpts}</select>
                </label>
              </div>
              <div class="wn-field-row-2">
                <label class="wn-field">
                  <span>起始/出生年份（可选，算岁数）</span>
                  <input id="wn-ms-byear" type="number" min="1950" max="2099" placeholder="如：1998">
                </label>
                <label class="wn-field" style="justify-content:flex-end;">
                  <span style="display:flex;align-items:center;gap:6px;margin-top:16px;">
                    <input id="wn-ms-repeat" type="checkbox" checked style="width:auto;">
                    每年循环提醒
                  </span>
                </label>
              </div>
              <button type="submit" class="wn-btn-primary">保存到云端纪念日历 ✦</button>
            </form>
          </details>
        </div>
      `;

      bodyEl.querySelector("#wn-ms-edit-start")?.addEventListener("click", () => {
        onOpenSettings?.();
      });

      bodyEl.querySelectorAll("[data-ms-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeFilter = btn.dataset.msFilter;
          render();
        });
      });

      const calSel = bodyEl.querySelector("#wn-ms-cal");
      const solarRow = bodyEl.querySelector("#wn-ms-solar-row");
      const lunarRow = bodyEl.querySelector("#wn-ms-lunar-row");
      calSel?.addEventListener("change", () => {
        const isL = calSel.value === "lunar";
        if (solarRow) solarRow.hidden = isL;
        if (lunarRow) lunarRow.hidden = !isL;
      });

      bodyEl.querySelectorAll("[data-ms-del]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (savingMilestone) return;
          savingMilestone = true;
          btn.disabled = true;
          try {
            const delId = btn.dataset.msDel;
            const nextList = (currentProfile.milestones || []).filter((x) => x.id !== delId);
            const updated = await onSaveMilestones?.(nextList);
            if (updated) {
              currentProfile = updated;
              showToast?.("已移出纪念日历");
              render();
            }
          } finally {
            savingMilestone = false;
            if (btn.isConnected) btn.disabled = false;
          }
        });
      });

      bodyEl.querySelector("#wn-ms-add-form")?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        if (savingMilestone) return;
        const title = bodyEl.querySelector("#wn-ms-title").value.trim();
        if (!title) return;
        const submitBtn = ev.currentTarget.querySelector('button[type="submit"]');
        savingMilestone = true;
        if (submitBtn) submitBtn.disabled = true;
        try {
          const calendar = bodyEl.querySelector("#wn-ms-cal").value === "lunar" ? "lunar" : "solar";
          const icon = bodyEl.querySelector("#wn-ms-icon").value || "✦";
          const repeatYearly = Boolean(bodyEl.querySelector("#wn-ms-repeat").checked);
          const byearRaw = parseInt(bodyEl.querySelector("#wn-ms-byear").value, 10);
          const birthYear = byearRaw >= 1900 && byearRaw <= 2100 ? byearRaw : undefined;
          const isBday = icon === "🎂" || /生|诞/.test(title);
          const entry = {
            id: `ms_${Date.now().toString(36)}`,
            title,
            calendar,
            icon,
            category: isBday ? "birthday" : "custom",
            repeatYearly
          };
          if (calendar === "lunar") {
            entry.lunarMonth = Number(bodyEl.querySelector("#wn-ms-lmonth").value) || 1;
            entry.lunarDay = Number(bodyEl.querySelector("#wn-ms-lday").value) || 1;
          } else {
            entry.date = bodyEl.querySelector("#wn-ms-date").value || today;
          }
          if (birthYear) entry.birthYear = birthYear;
          const nextList = [...(currentProfile.milestones || []), entry];
          const updated = await onSaveMilestones?.(nextList);
          if (updated) {
            currentProfile = updated;
            showToast?.(`✦ 已将「${title}」写入双城纪念日历`);
            render();
          }
        } finally {
          savingMilestone = false;
          if (submitBtn && submitBtn.isConnected) submitBtn.disabled = false;
        }
      });
    };

    render();
    openModal("wn-simple-modal");
  }

  let petalsPlayedToday = "";
  function triggerCelebrationPetals(todayKey = "") {
    try {
      if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    } catch {}
    if (todayKey && petalsPlayedToday === todayKey) return;
    if (todayKey) petalsPlayedToday = todayKey;
    const layer = document.createElement("div");
    layer.className = "wn-petal-shower";
    layer.setAttribute("aria-hidden", "true");
    const icons = ["🌸", "✦", "✨", "💮", "🥂"];
    for (let i = 0; i < 20; i++) {
      const sp = document.createElement("span");
      sp.className = "wn-petal-item";
      sp.textContent = icons[i % icons.length];
      sp.style.left = `${(Math.random() * 94 + 3).toFixed(1)}%`;
      sp.style.animationDelay = `${(Math.random() * 1.4).toFixed(2)}s`;
      sp.style.animationDuration = `${(2.8 + Math.random() * 1.6).toFixed(2)}s`;
      sp.style.fontSize = `${(0.85 + Math.random() * 0.65).toFixed(2)}rem`;
      layer.appendChild(sp);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 4800);
  }

  /* ==================== 4. 15s VOICE WHISPER RECORDER & PLAYER ==================== */
  let activeAudioEl = null;
  let activeAudioBtn = null;
  let signalDuckedState = null;

  function duckCottageAudioForSignal() {
    if (signalDuckedState) return;
    try {
      const ca = window.WithNanaCottageData?.CottageAudio;
      if (!ca) return;
      const ms = ca.getMusicState?.();
      const wasMusicPlaying = Boolean(ms?.playing && ms?.track);
      const wasMixerPlaying = Boolean(ca.isPlaying && ca.mixerMasterGain && ca.ctx);
      if (!wasMusicPlaying && !wasMixerPlaying) return;
      signalDuckedState = {
        ca,
        resumeTrack: wasMusicPlaying ? ms.track : null,
        resumeTime: wasMusicPlaying ? Number(ms.currentTime || 0) : 0,
        duckedMixer: wasMixerPlaying
      };
      if (wasMusicPlaying) {
        ca.pauseCloudTrack?.();
      }
      if (wasMixerPlaying) {
        try {
          ca.mixerMasterGain.gain.cancelScheduledValues(ca.ctx.currentTime);
          ca.mixerMasterGain.gain.setTargetAtTime(0.0001, ca.ctx.currentTime, 0.04);
        } catch {
          ca.mixerMasterGain.gain.value = 0.0001;
        }
      }
    } catch {}
  }

  function restoreCottageAudioAfterSignal() {
    const snap = signalDuckedState;
    signalDuckedState = null;
    if (!snap || !snap.ca) return;
    try {
      if (snap.resumeTrack && !snap.ca.localMuted) {
        snap.ca.playCloudTrack?.(snap.resumeTrack, { fadeIn: true, startTime: snap.resumeTime }).catch(() => {});
      }
      if (snap.duckedMixer) {
        snap.ca.syncMixerDucking?.(true);
      }
    } catch {}
  }

  function playSignalAudio(audioData, btnEl) {
    if (!audioData) return;
    if (activeAudioEl && activeAudioBtn === btnEl && !activeAudioEl.paused) {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
      if (btnEl) btnEl.classList.remove("is-playing");
      activeAudioEl = null;
      activeAudioBtn = null;
      restoreCottageAudioAfterSignal();
      return;
    }
    if (activeAudioEl) {
      try { activeAudioEl.pause(); } catch {}
      activeAudioBtn?.classList.remove("is-playing");
    }
    duckCottageAudioForSignal();
    const audio = new Audio(audioData);
    activeAudioEl = audio;
    activeAudioBtn = btnEl;
    btnEl?.classList.add("is-playing");
    const reset = () => {
      btnEl?.classList.remove("is-playing");
      if (activeAudioEl === audio) {
        activeAudioEl = null;
        activeAudioBtn = null;
        restoreCottageAudioAfterSignal();
      }
    };
    audio.addEventListener("ended", reset);
    audio.addEventListener("error", reset);
    audio.play().catch(reset);
  }

  function openVoiceRecorderModal({ onSend, openModal, closeModal, showToast }) {
    const titleEl = document.getElementById("wn-simple-title");
    const bodyEl = document.getElementById("wn-simple-body");
    if (!titleEl || !bodyEl) return;

    const supported = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined";
    titleEl.textContent = "录一条语音悄悄话（≤ 15 秒）";
    if (!supported) {
      bodyEl.innerHTML = `<div class="wn-empty"><p>当前浏览器不支持麦克风录音，请在 iPhone Safari 打开使用。</p></div>`;
      openModal("wn-simple-modal");
      return;
    }

    let recorder = null;
    let stream = null;
    let chunks = [];
    let timer = 0;
    let sec = 0;
    let recordedDataUrl = "";
    let recordedSec = 0;

    bodyEl.innerHTML = `
      <div class="wn-voice-rec-box">
        <div class="wn-vr-timer" id="wn-vr-timer">00:00 / 00:15</div>
        <button type="button" class="wn-vr-circle" id="wn-vr-btn">🎙 开始录音</button>
        <p class="wn-vr-hint" id="wn-vr-hint">点一下开始，说句晚安或想你啦</p>
        <div id="wn-vr-preview" class="wn-vr-preview" hidden>
          <audio id="wn-vr-audio" controls playsinline style="width:100%;height:38px;"></audio>
          <div class="wn-modal-foot" style="width:100%;">
            <button type="button" class="wn-ghost-btn" id="wn-vr-retry">重录</button>
            <button type="button" class="wn-btn-primary" id="wn-vr-send">发送给 TA ✦</button>
          </div>
        </div>
      </div>
    `;

    const timerEl = bodyEl.querySelector("#wn-vr-timer");
    const recBtn = bodyEl.querySelector("#wn-vr-btn");
    const hintEl = bodyEl.querySelector("#wn-vr-hint");
    const previewEl = bodyEl.querySelector("#wn-vr-preview");
    const audioEl = bodyEl.querySelector("#wn-vr-audio");
    const retryBtn = bodyEl.querySelector("#wn-vr-retry");
    const sendBtn = bodyEl.querySelector("#wn-vr-send");

    const stopStream = () => {
      if (timer) { clearInterval(timer); timer = 0; }
      if (stream) {
        stream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
        stream = null;
      }
    };

    const stopRec = () => {
      if (recorder && recorder.state === "recording") {
        try { recorder.stop(); } catch {}
      }
      stopStream();
    };

    recBtn.addEventListener("click", async () => {
      if (recorder && recorder.state === "recording") {
        stopRec();
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        showToast?.("请允许浏览器访问麦克风权限后再试");
        return;
      }
      chunks = [];
      sec = 0;
      recordedDataUrl = "";
      previewEl.hidden = true;

      // Pick iOS Safari friendly MP4/AAC or Chrome WebM/Opus at compact voice bitrate (24kbps)
      const candidates = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
      const mimeType = candidates.find((m) => {
        try { return MediaRecorder.isTypeSupported(m); } catch { return false; }
      }) || "";
      try {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 })
          : new MediaRecorder(stream);
      } catch {
        recorder = new MediaRecorder(stream);
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stopStream();
        recBtn.classList.remove("is-recording");
        recBtn.textContent = "🎙 开始录音";
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/mp4" });
        if (blob.size < 400) {
          hintEl.textContent = "录音时间太短啦，再试一次吧";
          return;
        }
        recordedSec = Math.max(1, Math.min(15, sec || 1));
        const reader = new FileReader();
        reader.onload = () => {
          recordedDataUrl = String(reader.result || "");
          audioEl.src = recordedDataUrl;
          previewEl.hidden = false;
          hintEl.textContent = `已录好 ${recordedSec} 秒，试听满意后点发送`;
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      recBtn.classList.add("is-recording");
      recBtn.textContent = "⏹ 点此停止";
      hintEl.textContent = "正在录音… 最多 15 秒";
      timerEl.textContent = "00:00 / 00:15";
      timer = setInterval(() => {
        sec++;
        timerEl.textContent = `00:${String(sec).padStart(2, "0")} / 00:15`;
        if (sec >= 15) stopRec();
      }, 1000);
    });

    retryBtn.addEventListener("click", () => {
      recordedDataUrl = "";
      previewEl.hidden = true;
      timerEl.textContent = "00:00 / 00:15";
      hintEl.textContent = "点一下重新录制";
    });

    sendBtn.addEventListener("click", async () => {
      if (!recordedDataUrl) return;
      sendBtn.disabled = true;
      sendBtn.textContent = "发送中…";
      await onSend?.(recordedDataUrl, recordedSec);
      closeModal("wn-simple-modal");
    });

    // Ensure mic releases if user closes modal OR another feature replaces #wn-simple-body mid-recording
    const modal = document.getElementById("wn-simple-modal");
    const recBox = bodyEl.querySelector(".wn-voice-rec-box");
    const cleanupObs = new MutationObserver(() => {
      if (modal?.hidden || (recBox && !bodyEl.contains(recBox))) {
        stopRec();
        cleanupObs.disconnect();
      }
    });
    if (modal) cleanupObs.observe(modal, { attributes: true, attributeFilter: ["hidden"] });
    cleanupObs.observe(bodyEl, { childList: true });

    openModal("wn-simple-modal");
  }

  /* ==================== 5. iOS PWA ADD-TO-HOME-SCREEN GUIDE ==================== */
  function openPwaInstallGuideModal({ openModal, closeModal }) {
    const titleEl = document.getElementById("wn-simple-title");
    const bodyEl = document.getElementById("wn-simple-body");
    if (!titleEl || !bodyEl) return;
    titleEl.textContent = "添加到 iPhone 桌面 · 像原生 App 一样使用";
    bodyEl.innerHTML = `
      <div class="wn-pwa-guide">
        <div class="wn-pwa-step">
          <span class="wn-pwa-num">1</span>
          <div>
            <strong>点 Safari 底部中央「分享」按钮 ⬆</strong>
            <small>如果当前在微信打开，先点右上角「···」选择在 Safari 中打开</small>
          </div>
        </div>
        <div class="wn-pwa-step">
          <span class="wn-pwa-num">2</span>
          <div>
            <strong>向上滑找到「添加到主屏幕」并点「添加」</strong>
            <small>以后从桌面图标点开，全屏无地址栏 + 面容 ID 秒进 + 30 天免登</small>
          </div>
        </div>
        <div class="wn-modal-foot">
          <button type="button" class="wn-btn-primary" id="wn-pwa-ok-btn">我知道啦 ✦</button>
        </div>
      </div>
    `;
    bodyEl.querySelector("#wn-pwa-ok-btn")?.addEventListener("click", () => closeModal("wn-simple-modal"));
    openModal("wn-simple-modal");
  }

  window.WithNanaDelight = Object.freeze({
    parsePhotoExif,
    detectTogetherMode,
    isManualTogetherOn,
    setManualTogether,
    formatLunarZh,
    nextLunarSolarDate,
    buildAllMilestones,
    computeUpcomingMilestones,
    openMilestonesModal,
    triggerCelebrationPetals,
    playSignalAudio,
    openVoiceRecorderModal,
    openPwaInstallGuideModal
  });
})();
