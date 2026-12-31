/* ==========================================================================
   With Nana (/withnana/) — Cottage 2.0 Zero-Flicker Persistent Living Engine
   - Persistent 4-layer DOM (never nukes animations or mobile scroll on updates)
   - Physical lighting cones, swaying linen curtains, split/single city window
   - Multi-pose pets + tactile drag-to-pet stroking + floating radial quick-menu
   - Shooting star cross-city heartbeat FX, Cloud Clink Cups, Corkboard Notes
   - 4-track ambient mixer + generative Lo-Fi piano + 30s live foreground pulse
   ========================================================================== */

(function () {
  "use strict";

  const CD = window.WithNanaCottageData;
  const DISCOVER_KEY = "withnana-cottage-tip-v2";
  const LAMP_STORAGE_KEY = "withnana-lamp-state-v2";
  const BOWL_STORAGE_KEY = "withnana-pet-bowls-v2";
  const PET_LIFE_STORAGE_KEY = "withnana-pet-life-v4";

  function randRange(min, max) {
    return Math.round(min + Math.random() * (max - min));
  }

  function computePoseHoldMs(pose, bjHr) {
    const isLateNight = bjHr >= 23 || bjHr < 6.5;
    // Deep rest & cozy loaf stay tranquil for ~4-6 min daytime, 30-60 min late night
    if (pose === "curled_sleep") {
      if (isLateNight) return randRange(30 * 60 * 1000, 60 * 60 * 1000);
      return randRange(240 * 1000, 360 * 1000);
    }
    if (pose === "loaf") {
      return randRange(240 * 1000, 360 * 1000);
    }
    // Calm awake / grooming / relaxing poses linger unhurriedly (10-18s)
    if (pose === "cozy" || pose === "groom" || pose === "knead") return randRange(11000, 18000);
    if (pose === "purring" || pose === "belly_roll" || pose === "belly_rub") return randRange(9500, 15500);
    if (pose === "curious_tilt" || pose === "head_tilt") return randRange(8500, 13500);
    // Playful instinct actions stay lively yet unhurried (5.5-9.5s)
    if (pose === "stretch" || pose === "pounce" || pose === "play_bow") return randRange(5500, 8800);
    if (pose === "sniff" || pose === "look_up" || pose === "bat_yarn" || pose === "dig_rug") return randRange(6500, 10500);
    if (pose === "playful" || pose === "excited" || pose === "fetch_hop" || pose === "tail_chase") return randRange(6000, 9500);
    return randRange(8000, 13000);
  }
  const LAMP_LEVEL_META = {
    0: { name: "已关灯", toast: "🌙 台灯已关闭", tip: "💡 台灯已关闭 · 轻点开启柔光" },
    1: { name: "柔光", toast: "💡 台灯 1 档 · 柔光微暖", tip: "💡 1 档柔光 · 轻点调至暖亮" },
    2: { name: "暖亮", toast: "💡 台灯 2 档 · 暖亮舒适", tip: "💡 2 档暖亮 · 轻点调至最亮" },
    3: { name: "通明", toast: "💡 台灯 3 档 · 满室通明", tip: "💡 3 档通明 · 轻点关闭台灯" }
  };

  /* ==================== WHOLE-HOUSE 12-SPOT HIDING REGISTRY ==================== */
  const HIDING_SPOTS = [
    {
      id: "rug",
      icon: "🧶",
      short: "地毯",
      label: "羊绒地毯下",
      actionLabel: "掀开地毯一角",
      emptyCopy: "轻轻掀开羊绒地毯一角，绒面下平平整整，暂时没发现TA藏的小秘密～",
      hideVerb: "压在地毯下面"
    },
    {
      id: "frame1",
      icon: "🖼️",
      short: "左相框",
      label: "右墙左相框背面",
      actionLabel: "翻转看相框背面",
      emptyCopy: "轻轻翻开右墙左相框背面，胡桃木背板干干净净，暂时没有夹着小纸条或私房钱～",
      hideVerb: "夹进左相框背面"
    },
    {
      id: "frame2",
      icon: "🖼️",
      short: "右相框",
      label: "右墙右相框背面",
      actionLabel: "翻转看相框背面",
      emptyCopy: "轻轻翻开右墙右相框背面，木背板卡扣扣得好好的，里面空空如也～",
      hideVerb: "夹进右相框背面"
    },
    {
      id: "left_art",
      icon: "🎨",
      short: "左壁画",
      label: "左侧壁画背面",
      actionLabel: "掀开左侧壁画背面",
      emptyCopy: "沿着墙面悄悄掀开左侧挂画一角，画框背面空荡荡的，还没被塞进小秘密～",
      hideVerb: "贴在左侧壁画背面"
    },
    {
      id: "tapestry",
      icon: "🧵",
      short: "挂毯",
      label: "编织挂毯背面",
      actionLabel: "掀开编织挂毯背面",
      emptyCopy: "拨开温暖的编织挂毯背面摸了摸，毛线背衬软乎乎的，暂时没藏东西～",
      hideVerb: "藏在编织挂毯后面"
    },
    {
      id: "sofa",
      icon: "🛋️",
      short: "沙发后",
      label: "沙发靠垫后面",
      actionLabel: "摸一摸沙发靠垫后",
      emptyCopy: "把手伸进羊羔绒沙发靠垫缝隙里掏了一圈，只摸到暖烘烘的绒毛～",
      hideVerb: "塞进沙发靠垫后面"
    },
    {
      id: "turntable",
      icon: "💿",
      short: "唱片机",
      label: "黑胶唱片机底座",
      actionLabel: "掀开唱片机底座 / 翻夹层",
      emptyCopy: "轻手轻脚抬起黑胶唱片机防尘垫和底座夹层，里面干干净净～",
      hideVerb: "藏在唱片机底座下"
    },
    {
      id: "lamp",
      icon: "💡",
      short: "台灯底",
      label: "晚安台灯底座下",
      actionLabel: "轻轻抬起台灯底座",
      emptyCopy: "微微抬起陶瓷晚安台灯的黄铜底座看了一眼，台面干干净净～",
      hideVerb: "压在台灯底座下面"
    },
    {
      id: "vase",
      icon: "🏺",
      short: "花瓶下",
      label: "壁炉花瓶底座下",
      actionLabel: "轻轻搬开陶瓷花瓶",
      emptyCopy: "小心翼翼挪开壁炉台上的陶瓷花瓶，花瓶底垫下什么也没有～",
      hideVerb: "藏在花瓶底座下面"
    },
    {
      id: "fireplace",
      icon: "🔥",
      short: "壁炉盒",
      label: "壁炉边小铁盒",
      actionLabel: "翻翻壁炉边小铁盒",
      emptyCopy: "打开壁炉旁存放火柴的小黄铜铁盒看了看，里面只有几根安静的木火柴～",
      hideVerb: "放进壁炉边小铁盒"
    },
    {
      id: "mailbox",
      icon: "✉️",
      short: "信盘底",
      label: "黄铜信盘底部暗格",
      actionLabel: "抬起黄铜信盘看底部",
      emptyCopy: "抬起黄铜信盘查看底部的小暗格，里面擦得锃亮，暂时空着～",
      hideVerb: "塞进黄铜信盘底部"
    },
    {
      id: "olive",
      icon: "🪴",
      short: "橄榄盆",
      label: "橄榄树花盆鹅卵石下",
      actionLabel: "拨开花盆鹅卵石",
      emptyCopy: "拨开橄榄树陶盆表面圆润的白鹅卵石瞧了瞧，只有淡淡的泥土清香～",
      hideVerb: "埋在花盆鹅卵石下"
    }
  ];
  const HIDING_SPOT_MAP = Object.fromEntries(HIDING_SPOTS.map((s) => [s.id, s]));

  function getEveningCycleKey() {
    // Shift Beijing time back 6h so 18:00..05:59 stays in the same night cycle and resets cleanly next sunrise
    const d = new Date(Date.now() + 2 * 3600 * 1000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  }

  /* ==================== NANA'S CRAMP-DAY-9 PERIOD CARE ENGINE ==================== */
  const PERIOD_SYMPTOMS = [
    { id: "cramp", label: "小腹坠痛" },
    { id: "backache", label: "腰酸背痛" },
    { id: "cold", label: "手脚冰凉" },
    { id: "sleepy", label: "容易犯困" },
    { id: "sensitive", label: "情绪委屈" },
    { id: "sweet", label: "想喝热的" }
  ];
  const PERIOD_PAIN_LABELS = ["无不适", "轻度闷胀", "有点疼", "很难受"];
  const HIM_QUICK_REPLIES = [
    "乖乖先敷暖宝宝，我马上给你打语音陪着你 ♡",
    "今天别硬撑啦，想吃什么热的告诉我，我来安排～",
    "隔空抱抱我们娜娜，这两天所有小情绪我都接住 ♡"
  ];
  const HIM_CARE_CHECKLIST = [
    { id: "warm_food", text: "问问她想喝/吃什么热的，顺手帮她安排好" },
    { id: "evening_call", text: "今晚早点空出时间，打语音或视频多陪陪她" },
    { id: "extra_gentle", text: "这两天把脾气收起来，不讲大道理，多夸多顺着她" }
  ];
  const CARE_CHK_STORAGE_KEY = "withnana-period-care-chk-v1";

  function getBeijingDateStr(offsetDays = 0) {
    const d = new Date(Date.now() + (8 * 3600 + offsetDays * 86400) * 1000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  }

  function addDaysIso(iso, delta) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return "";
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + Number(delta || 0)));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
  }

  function diffDaysIso(fromIso, toIso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fromIso || "")) || !/^\d{4}-\d{2}-\d{2}$/.test(String(toIso || ""))) return null;
    const [y1, m1, d1] = fromIso.split("-").map(Number);
    const [y2, m2, d2] = toIso.split("-").map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
  }

  function formatShortCnDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return "";
    const [, m, d] = iso.split("-").map(Number);
    return `${m}月${d}日`;
  }

  function expandCyclesToDaySet(cycles, todayIso, defaultLen = 5) {
    const set = new Set();
    const list = Array.isArray(cycles) ? cycles : [];
    for (const c of list) {
      if (!c || !/^\d{4}-\d{2}-\d{2}$/.test(c.startDate || "")) continue;
      let end = c.endDate && c.endDate >= c.startDate ? c.endDate : "";
      if (!end) {
        const diffToToday = diffDaysIso(c.startDate, todayIso);
        if (diffToToday !== null && diffToToday >= 0 && diffToToday <= 10) {
          end = todayIso;
        } else {
          end = addDaysIso(c.startDate, Math.max(1, defaultLen) - 1);
        }
      }
      const span = Math.min(14, Math.max(0, diffDaysIso(c.startDate, end) || 0));
      for (let i = 0; i <= span; i++) set.add(addDaysIso(c.startDate, i));
    }
    return set;
  }

  function collapseDaySetToCycles(daySet) {
    const sorted = [...daySet].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    if (!sorted.length) return [];
    const ranges = [];
    let curStart = sorted[0];
    let curEnd = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      const d = sorted[i];
      if (diffDaysIso(curEnd, d) === 1) {
        curEnd = d;
      } else {
        ranges.push({ startDate: curStart, endDate: curEnd });
        curStart = d;
        curEnd = d;
      }
    }
    ranges.push({ startDate: curStart, endDate: curEnd });
    return ranges.sort((a, b) => b.startDate.localeCompare(a.startDate));
  }

  function computePeriodCareState(rawPc, todayOverride = "") {
    const pc = rawPc && typeof rawPc === "object" ? rawPc : {};
    const today = todayOverride || getBeijingDateStr(0);
    const periodLen = Math.max(2, Math.min(10, Number(pc.periodLength) || 5));
    const cycles = (Array.isArray(pc.cycles) ? pc.cycles : [])
      .filter((c) => c && /^\d{4}-\d{2}-\d{2}$/.test(c.startDate || ""))
      .slice()
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
    const crampLogs = (Array.isArray(pc.crampLogs) ? pc.crampLogs : [])
      .filter((x) => x && /^\d{4}-\d{2}-\d{2}$/.test(x.date || ""))
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date));

    const latest = cycles[0] || null;
    let isOnPeriod = false;
    let periodDay = 0;
    let activeCycle = null;
    if (latest && latest.startDate <= today) {
      const diff = diffDaysIso(latest.startDate, today);
      if (diff !== null && diff >= 0) {
        if (!latest.endDate && diff <= 10) {
          isOnPeriod = true;
          periodDay = diff + 1;
          activeCycle = latest;
        } else if (latest.endDate && today <= latest.endDate) {
          isOnPeriod = true;
          periodDay = diff + 1;
          activeCycle = latest;
        }
      }
    }

    // Nana's real natural pattern: Belly cramp Day 1 -> 9th day (crampDate + 8 days) = expected period start!
    const latestCramp = crampLogs.find((x) => x.date <= today) || crampLogs[0] || null;
    const crampSuperseded = Boolean(latestCramp && latest && latest.startDate >= latestCramp.date);
    const crampDiff = latestCramp ? diffDaysIso(latestCramp.date, today) : null;
    const activeCramp =
      !isOnPeriod && latestCramp && !crampSuperseded && crampDiff !== null && crampDiff >= 0 && crampDiff <= 15
        ? latestCramp
        : null;
    const crampDayIndex = activeCramp ? crampDiff + 1 : 0; // 1..16 (9 = expected period day)

    let predictedStart = "";
    let predictedEnd = "";
    let daysUntilNext = null;
    if (activeCramp) {
      predictedStart = addDaysIso(activeCramp.date, 8); // Day 9 inclusive (Day 1 = cramp day)
      predictedEnd = addDaysIso(predictedStart, periodLen - 1);
      daysUntilNext = diffDaysIso(today, predictedStart); // 8 on Day 1, 2 on Day 7, 1 on Day 8, 0 on Day 9
    }

    // Silent 2-day gentle pre-period alert for him (Day 7, 8, 9, and up to 4 days past Day 9 if not marked yet)
    const prePeriodAlert = Boolean(!isOnPeriod && activeCramp && daysUntilNext !== null && daysUntilNext <= 2 && daysUntilNext >= -4);

    // Exact Day-26 gentle check-in for Nana (Day 1 = last period startDate -> Day 26 = startDate + 25 days!)
    const snoozeUntil = /^\d{4}-\d{2}-\d{2}$/.test(pc.crampCheckSnoozeUntil || "") ? pc.crampCheckSnoozeUntil : "";
    const isSnoozed = Boolean(snoozeUntil && today < snoozeUntil);
    const latestPastPeriod = cycles.find((c) => c.startDate <= today) || null;
    const anchorDate = latestPastPeriod?.startDate || (latestCramp && latestCramp.date <= today ? latestCramp.date : "");
    const anchorDiff = anchorDate ? diffDaysIso(anchorDate, today) : null;
    const dayFromLastPeriod = anchorDiff !== null ? anchorDiff + 1 : null; // Day 1 = anchorDate, Day 26 = anchorDate + 25
    const day26Date = anchorDate ? addDaysIso(anchorDate, 25) : "";
    const recentCramp = Boolean(latestCramp && crampDiff !== null && crampDiff >= 0 && crampDiff < 20);
    const monthlyCrampAsk = Boolean(
      !isOnPeriod &&
      !activeCramp &&
      !recentCramp &&
      !isSnoozed &&
      dayFromLastPeriod !== null &&
      dayFromLastPeriod >= 26
    );

    const sos = pc.sos && typeof pc.sos === "object" ? pc.sos : null;
    const nowMs = Date.now();
    const sosAgeMs = sos?.at ? Math.max(0, nowMs - Date.parse(sos.at)) : Infinity;
    const sosActive = Boolean(sos?.active && sosAgeMs < 18 * 3600 * 1000);
    const respAgeMs = sos?.respondedAt ? Math.max(0, nowMs - Date.parse(sos.respondedAt)) : Infinity;
    const sosRespondedFresh = Boolean(sos?.respondedAt && respAgeMs < 18 * 3600 * 1000);

    return {
      today,
      periodLength: periodLen,
      cycles,
      crampLogs,
      latest,
      latestCramp,
      activeCramp,
      crampDayIndex,
      isOnPeriod,
      periodDay,
      activeCycle,
      predictedStart,
      predictedEnd,
      daysUntilNext,
      prePeriodAlert,
      monthlyCrampAsk,
      lastAnchorDate: anchorDate,
      dayFromLastPeriod,
      day26Date,
      daysSinceAnchor: anchorDiff,
      sos,
      sosActive,
      sosRespondedFresh,
      dailyLogs: pc.dailyLogs && typeof pc.dailyLogs === "object" ? pc.dailyLogs : {},
      careHistory: Array.isArray(pc.careHistory) ? pc.careHistory : []
    };
  }

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  class LivingCottageController {
    constructor(host) {
      this.host = host;
      this.container = null;
      this.mounted = false;
      this.tabActive = true;
      this.inViewport = true;
      this.fxRaf = 0;
      this.parallaxRaf = 0;
      this.resizeRaf = 0;
      this.aiTimer = 0;
      this.pulseTimer = 0;
      this.lookUpTimer = 0;
      this.ioObserver = null;
      this.cachedSceneRect = null;
      this.cachedSceneSize = null;
      this.isScrolling = false;
      this.scrollTimer = 0;
      this.particles = [];
      this.shootingStars = [];
      this.windowFireworks = [];
      this.windowLanterns = [];
      this.nextAutoFireworkAt = 0;
      this.nextAutoLanternAt = 0;
      this.clinkSparks = [];
      this.decorActiveSlot = "wallpaper";
      this.openRadialPetId = "";
      this.lastSvgSig = "";
      this.lastPetSig = { pet_cat: "", pet_dog: "" };
      this.lastPulseSig = null;
      this.vistaPainter = typeof window.WithNanaVistaPainter === "function" ? new window.WithNanaVistaPainter() : null;

      // Damped 2.5D parallax state
      this.pCurX = 0; this.pCurY = 0;
      this.pTgtX = 0; this.pTgtY = 0;

      // Cat loves right side of sofa; Dog loves warming up beside the fireplace hearth
      this.petPositions = this.loadInitialPetPositions();
      this.petBrainTimers = { pet_cat: 0, pet_dog: 0 };
      this.petActionTimers = { pet_cat: 0, pet_dog: 0 };
      this.petBusyUntil = { pet_cat: 0, pet_dog: 0 };
      this.petJumpRafs = { pet_cat: 0, pet_dog: 0 };
      this.petMusicTimer = 0;
      this.petGrooveResetTimers = { pet_cat: 0, pet_dog: 0 };
      this.wasMusicPlayingForPets = false;
      this.lastMusicTrackId = "";
      this.confiscatedAlertTimer = 0;
      this.petBurstLeft = { pet_cat: 2, pet_dog: 2 };
      this.catSofaTurns = 0;
      this.bowls = this.loadBowlState();
      this.openBowlMenu = false;
      this.activeEaterPetId = "";
      this.activeEaterUntil = 0;
      this.lastEaterPetId = "";
      this.bowlQueue = null;
      this.cloudTracks = [];
      this.songNotes = [];
      this.musicLoaded = false;
      this.musicLoadingPromise = null;
      this.musicUnsub = null;
      this.turntableUnsub = null;
      this.pendingAutoPlayTrack = null;
      this.autoPlayTried = false;
      this.autoPlayGestureCleanup = null;
      this.pendingCoListen = null;
      this.coListenGestureCleanup = null;
      this.coListeningWith = "";
      this.remoteLiveSync = null;
      this.liveSyncHeartbeatTimer = 0;
      this.lastAppliedLiveSyncMs = 0;
      this.volSyncTimer = 0;
      this.spotPeekChipTimer = 0;
      this.spotPeekChipEl = null;
      this.bubbleTimers = {};
      this.userPannedMobile = false;
      this.mobileCenteredOnce = false;
      this.wasTogetherActive = false;
      this.isEveningLampWindow = false;
      this.currentLampLevel = 0;
      this.lampManualPref = this.loadLampPref();
      this.lampSyncTimer = 0;
      this.fireBoostUntil = 0;
      this.breezeBoostUntil = 0;
      this.hiddenAt = 0;
      this.showWindowWeather = false;
      this.presenceSessionId = `cp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      this.presenceBooted = false;
      this.partnerOnlineNow = false;
      this.partnerOnlineNow = false;
      this.partnerSpaceNow = "";
      this.partnerWasOnline = false;
      this.lastNotifiedPartnerKey = "";
      this.lastSeenPartnerWaveAtMs = 0;
      this.presenceBannerTimer = 0;
      this.presenceSweepTimer = 0;
      this.presenceWaveCooldownUntil = 0;
      this.lastPresenceArrivalHandledAt = 0;

      document.addEventListener("visibilitychange", () => {
        try { CD.CottageAudio.handleVisibilityChange?.(document.hidden); } catch {}
        if (document.hidden) {
          this.hiddenAt = Date.now();
          this.pauseVisualLoops();
          if (this.mounted) this.notifyPresenceLeave();
        } else if (this.mounted) {
          const awayMs = this.hiddenAt ? Date.now() - this.hiddenAt : 0;
          this.hiddenAt = 0;
          if (this.isVisuallyRunning()) this.resumeVisualLoops();
          this.notifyPresenceEnter();
          // Returning from background after >=60 minutes counts as a fresh visit to the Cottage!
          this.runLivePulse(awayMs >= 60 * 60 * 1000);
        }
      });
      window.addEventListener("pageshow", (ev) => {
        if (ev.persisted && this.mounted) {
          this.notifyPresenceEnter();
          this.runLivePulse(true);
        }
      });
      window.addEventListener("pagehide", () => {
        if (this.mounted) this.notifyPresenceLeave();
      });
    }

    isVisuallyRunning() {
      return this.mounted && this.tabActive && this.inViewport && !document.hidden;
    }

    pauseVisualLoops() {
      if (this.fxRaf) { cancelAnimationFrame(this.fxRaf); this.fxRaf = 0; }
      if (this.parallaxRaf) { cancelAnimationFrame(this.parallaxRaf); this.parallaxRaf = 0; }
      if (this.aiTimer) { clearInterval(this.aiTimer); this.aiTimer = 0; }
      Object.keys(this.petBrainTimers).forEach((k) => {
        if (this.petBrainTimers[k]) { clearTimeout(this.petBrainTimers[k]); this.petBrainTimers[k] = 0; }
      });
      Object.keys(this.petActionTimers).forEach((k) => {
        if (this.petActionTimers[k]) { clearTimeout(this.petActionTimers[k]); this.petActionTimers[k] = 0; }
      });
      Object.keys(this.petJumpRafs).forEach((k) => {
        if (this.petJumpRafs[k]) { cancelAnimationFrame(this.petJumpRafs[k]); this.petJumpRafs[k] = 0; }
      });
      if (this.petMusicTimer) { clearTimeout(this.petMusicTimer); this.petMusicTimer = 0; }
    }

    resumeVisualLoops() {
      if (!this.isVisuallyRunning()) return;
      if (!this.petBrainTimers.pet_cat && !this.petBrainTimers.pet_dog) this.startAiLoop();
      if (!this.fxRaf) this.startFxLoop();
      this.syncPetMusicLoop();
    }

    setActive(active) {
      const next = Boolean(active);
      if (this.tabActive === next) return;
      this.tabActive = next;
      if (!next) {
        this.pauseVisualLoops();
      } else if (this.mounted) {
        this.cachedSceneRect = null;
        this.cachedSceneSize = null;
        this.applyPetTransforms(true);
        requestAnimationFrame(() => {
          if (!this.mounted || !this.tabActive) return;
          this.resizeFxCanvas();
          this.applyPetTransforms(true);
          this.resumeVisualLoops();
        });
      }
    }

    mount(containerEl) {
      if (!containerEl) return;
      this.container = containerEl;
      this.mounted = true;
      this.tabActive = true;
      this.inViewport = true;
      this.lastSvgSig = "";
      this.lastPetSig = { pet_cat: "", pet_dog: "" };
      this.lastPulseSig = null;
      if (!this.vistaPainter && typeof window.WithNanaVistaPainter === "function") {
        this.vistaPainter = new window.WithNanaVistaPainter();
      }
      this.buildSkeletonOnce();
      this.syncState(true);
      this.setupViewportObserver();
      this.resumeVisualLoops();
      this.startPulseLoop();
      if (this.turntableUnsub) { try { this.turntableUnsub(); } catch {} }
      this.turntableUnsub = CD.CottageAudio.onMusicChange((snap, reason) => {
        if (reason === "state") {
          this.syncTurntableVisual();
          this.handleMusicStateForPets(snap);
        }
      });
      this.initMusicSystem();
      const bootPres = this.host.getState?.()?.presence;
      if (bootPres && typeof bootPres === "object") {
        this.applyPresenceSnapshot(bootPres, { isBoot: true, source: "boot" });
      }
      this.checkConfiscatedAlerts(this.host.getState?.(), { isBoot: true });
    }

    setupViewportObserver() {
      if (this.ioObserver) { try { this.ioObserver.disconnect(); } catch {} this.ioObserver = null; }
      const target = this.container?.querySelector("#wn-cottage-shell");
      if (!target || typeof IntersectionObserver === "undefined") return;
      this.ioObserver = new IntersectionObserver(
        (entries) => {
          const vis = entries.some((e) => e.isIntersecting);
          if (vis === this.inViewport) return;
          this.inViewport = vis;
          if (vis) this.resumeVisualLoops();
          else this.pauseVisualLoops();
        },
        { rootMargin: "120px 0px" }
      );
      this.ioObserver.observe(target);
    }

    destroy() {
      this.mounted = false;
      this.notifyPresenceLeave();
      this.pauseVisualLoops();
      if (this.pulseTimer) { clearInterval(this.pulseTimer); this.pulseTimer = 0; }
      if (this.presenceBannerTimer) { clearTimeout(this.presenceBannerTimer); this.presenceBannerTimer = 0; }
      if (this.presenceSweepTimer) { clearTimeout(this.presenceSweepTimer); this.presenceSweepTimer = 0; }
      this.presenceBooted = false;
      this.partnerOnlineNow = false;
      this.partnerWasOnline = false;
      this.lastNotifiedPartnerKey = "";
      if (this.lookUpTimer) { clearTimeout(this.lookUpTimer); this.lookUpTimer = 0; }
      if (this.resizeRaf) { cancelAnimationFrame(this.resizeRaf); this.resizeRaf = 0; }
      if (this.ioObserver) { try { this.ioObserver.disconnect(); } catch {} this.ioObserver = null; }
      if (this.musicUnsub) { try { this.musicUnsub(); } catch {} this.musicUnsub = null; }
      if (this.turntableUnsub) { try { this.turntableUnsub(); } catch {} this.turntableUnsub = null; }
      if (this.autoPlayGestureCleanup) { try { this.autoPlayGestureCleanup(); } catch {} this.autoPlayGestureCleanup = null; }
      if (this.coListenGestureCleanup) { try { this.coListenGestureCleanup(); } catch {} this.coListenGestureCleanup = null; }
      if (this.liveSyncHeartbeatTimer) { clearInterval(this.liveSyncHeartbeatTimer); this.liveSyncHeartbeatTimer = 0; }
      this.hideSpotPeekChip();
      this.pendingCoListen = null;
      this.remoteLiveSync = null;
      this.coListeningWith = "";
      if (this.volSyncTimer) { clearTimeout(this.volSyncTimer); this.volSyncTimer = 0; }
      Object.values(this.bubbleTimers).forEach((id) => clearTimeout(id));
      this.bubbleTimers = {};
      ["pet_cat", "pet_dog"].forEach((pid) => {
        if (this.petActionTimers[pid]) { clearTimeout(this.petActionTimers[pid]); this.petActionTimers[pid] = 0; }
        if (this.petBrainTimers[pid]) { clearTimeout(this.petBrainTimers[pid]); this.petBrainTimers[pid] = 0; }
        if (this.petJumpRafs[pid]) { cancelAnimationFrame(this.petJumpRafs[pid]); this.petJumpRafs[pid] = 0; }
      });
      this.cachedSceneRect = null;
      if (this.petMusicTimer) { clearTimeout(this.petMusicTimer); this.petMusicTimer = 0; }
      if (this.confiscatedAlertTimer) { clearTimeout(this.confiscatedAlertTimer); this.confiscatedAlertTimer = 0; }
      Object.keys(this.petGrooveResetTimers || {}).forEach((pid) => {
        if (this.petGrooveResetTimers[pid]) { clearTimeout(this.petGrooveResetTimers[pid]); this.petGrooveResetTimers[pid] = 0; }
      });
      try { CD.CottageAudio.stopAll(); } catch {}
      this.lastSvgSig = "";
      this.lastPetSig = { pet_cat: "", pet_dog: "" };
      this.lastPulseSig = null;
      this.vistaPainter = typeof window.WithNanaVistaPainter === "function" ? new window.WithNanaVistaPainter() : null;
      this.openRadialPetId = "";
      this.openBowlMenu = false;
      this.activeEaterPetId = "";
      this.activeEaterUntil = 0;
      this.bowlQueue = null;
      this.catSofaTurns = 0;
      this.petBusyUntil = { pet_cat: 0, pet_dog: 0 };
      if (this.container) this.container.innerHTML = "";
    }

    syncTurntableVisual(shellEl = null) {
      const shell = shellEl || this.container?.querySelector("#wn-cottage-shell");
      if (!shell) return;
      const vtBtn = shell.querySelector("#wn-table-turntable");
      const vtTip = shell.querySelector("#wn-tip-turntable");
      const noteDot = shell.querySelector("#wn-vt-note-dot");
      const miniBar = shell.querySelector("#wn-vinyl-mini-bar");
      const curMusic = CD.CottageAudio.getMusicState?.();
      const vinylPlaying = CD.CottageAudio.hasActiveSound();
      const st = this.host.getState?.() || {};
      const myRole = st.viewer?.role || "him";
      const notes = Array.isArray(st.cottageV2?.prefs?.songNotes) ? st.cottageV2.prefs.songNotes : this.songNotes;
      const partnerWish = notes.some((n) => n && n.status !== "played" && n.by !== myRole);

      shell.classList.toggle("is-vinyl-playing", vinylPlaying);
      if (noteDot) noteDot.hidden = !partnerWish;
      if (vtBtn) {
        vtBtn.classList.toggle("is-playing", vinylPlaying);
        vtBtn.title = curMusic?.playing && curMusic?.track
          ? `正在播放：${curMusic.track.title}`
          : partnerWish
            ? "对方留了新的点歌小纸条 · 点击打开黑胶唱片机"
            : vinylPlaying
              ? "黑胶暖音播放中 · 点击切歌或设置"
              : "客厅黑胶唱片机 · 点击播放或设置音乐";
      }
      if (vtTip) {
        vtTip.textContent = curMusic?.playing && curMusic?.track
          ? `♫ ${curMusic.track.title}`
          : partnerWish
            ? "💌 有新点歌小纸条"
            : "♫ 黑胶唱片 · 设置音乐";
      }
      if (miniBar) {
        const setMiniVisible = (vis) => {
          miniBar.hidden = !vis;
          shell.classList.toggle("has-vinyl-mini", Boolean(vis));
        };
        const pendingCo = this.pendingCoListen;
        const pendingTr = this.pendingAutoPlayTrack;
        const remoteCo = this.remoteLiveSync;
        const isLocalMuted = Boolean(curMusic?.localMuted);
        const SVG_PAUSE = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4.2" height="15" rx="1.4"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4"/></svg>`;
        const SVG_PLAY = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7.5 4.8 19.5 12 7.5 19.2 7.5 4.8"/></svg>`;
        const SVG_NEXT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="5.5 5 15 12 5.5 19 5.5 5" fill="currentColor" stroke="none"/><line x1="18.5" y1="5.5" x2="18.5" y2="18.5"/></svg>`;
        const SVG_HEART = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.4l-1.35-1.23C5.6 14.6 2.5 11.78 2.5 8.32 2.5 5.48 4.72 3.3 7.52 3.3c1.6 0 3.14.75 4.48 2.02 1.34-1.27 2.88-2.02 4.48-2.02 2.8 0 5.02 2.18 5.02 5.02 0 3.46-3.1 6.28-8.15 10.86L12 20.4z"/></svg>`;
        const SVG_HEART_FILL = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.4l-1.35-1.23C5.6 14.6 2.5 11.78 2.5 8.32 2.5 5.48 4.72 3.3 7.52 3.3c1.6 0 3.14.75 4.48 2.02 1.34-1.27 2.88-2.02 4.48-2.02 2.8 0 5.02 2.18 5.02 5.02 0 3.46-3.1 6.28-8.15 10.86L12 20.4z"/></svg>`;
        const SVG_VOL_ON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9.5 9.5 0 0 1 0 14"/></svg>`;
        const SVG_VOL_MUTE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`;
        const SVG_CLOSE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="17.5" y1="6.5" x2="6.5" y2="17.5"/><line x1="6.5" y1="6.5" x2="17.5" y2="17.5"/></svg>`;
        const renderMiniVinyl = (spinning, pulsing) => `
          <span class="wn-vmini-lp${spinning ? " is-spin" : ""}${pulsing ? " is-pulse" : ""}" aria-hidden="true">
            <span class="wn-vmini-lp-sheen"></span>
            <span class="wn-vmini-lp-label"><span class="wn-vmini-lp-hole"></span></span>
          </span>`;

        if (curMusic?.track && curMusic.playing) {
          const isFav = Boolean(CD.CottageAudio.isFavoriteTrack?.(curMusic.track.id));
          const subLine = isLocalMuted
            ? `<span>🔇 已仅本机静音 · ${this.coListeningWith ? `不打扰${esc(this.coListeningWith)}` : "点喇叭恢复"}</span>`
            : this.coListeningWith
              ? `<span class="wn-vmini-live-dot" aria-hidden="true"></span><span>与${esc(this.coListeningWith)}同频</span>`
              : curMusic.favoritesOnly
                ? `<span class="wn-vmini-fav-tag">喜欢</span><span>${esc(curMusic.track.artist || "云盘黑胶")}</span>`
                : `<span>${esc(curMusic.track.artist || "云盘黑胶")}</span>`;
          setMiniVisible(true);
          miniBar.classList.remove("is-armed", "is-colisten-armed");
          miniBar.classList.toggle("is-colisten", Boolean(this.coListeningWith));
          miniBar.classList.toggle("is-local-muted", isLocalMuted);
          miniBar.innerHTML = `
            <button type="button" class="wn-vmini-main" data-vmini-act="open" title="打开黑胶唱片机">
              ${renderMiniVinyl(!isLocalMuted, Boolean(this.coListeningWith) && !isLocalMuted)}
              <span class="wn-vmini-txt">
                <strong>${esc(curMusic.track.title)}</strong>
                <em>${subLine}</em>
              </span>
            </button>
            <span class="wn-vmini-sep" aria-hidden="true"></span>
            <div class="wn-vmini-acts">
              <button type="button" class="wn-vmini-btn is-mute${isLocalMuted ? " is-muted" : ""}" data-vmini-act="mute" aria-label="${isLocalMuted ? "恢复本机声音" : "仅本机静音（不打扰对方）"}" title="${isLocalMuted ? "已仅本机静音 · 点击恢复有声" : "仅本机静音（不打扰对方继续听）"}">${isLocalMuted ? SVG_VOL_MUTE : SVG_VOL_ON}</button>
              <button type="button" class="wn-vmini-btn is-fav${isFav ? " is-liked" : ""}" data-vmini-act="fav" aria-label="${isFav ? "取消喜欢" : "加入喜欢"}" title="${isFav ? "已喜欢 · 点击取消" : "加入喜欢"}">${isFav ? SVG_HEART_FILL : SVG_HEART}</button>
              <button type="button" class="wn-vmini-btn is-play" data-vmini-act="toggle" aria-label="${this.coListeningWith ? "仅本机暂停静音" : "暂停"}" title="${this.coListeningWith ? "仅本机静音暂停（不打扰对方）" : "暂停"}">${SVG_PAUSE}</button>
              <button type="button" class="wn-vmini-btn" data-vmini-act="next" aria-label="下一首" title="${curMusic.favoritesOnly ? "下一首喜欢" : "下一首"}">${SVG_NEXT}</button>
            </div>
          `;
        } else if (remoteCo?.track && isLocalMuted) {
          setMiniVisible(true);
          miniBar.classList.remove("is-armed", "is-colisten-armed");
          miniBar.classList.add("is-colisten", "is-local-muted");
          miniBar.innerHTML = `
            <button type="button" class="wn-vmini-main" data-vmini-act="open" title="打开黑胶唱片机">
              ${renderMiniVinyl(false, false)}
              <span class="wn-vmini-txt">
                <strong>${esc(remoteCo.partnerName)}在听《${esc(remoteCo.track.title)}》</strong>
                <em><span>🔇 已仅本机静音 · 不打扰对方</span></em>
              </span>
            </button>
            <span class="wn-vmini-sep" aria-hidden="true"></span>
            <div class="wn-vmini-acts">
              <button type="button" class="wn-vmini-btn is-mute is-muted" data-vmini-act="mute" aria-label="恢复本机同频收听" title="恢复本机声音，与对方同步收听">${SVG_VOL_MUTE}</button>
              <button type="button" class="wn-vmini-btn" data-vmini-act="co-hide-muted" aria-label="收起提示" title="收起提示">${SVG_CLOSE}</button>
            </div>
          `;
        } else if (pendingCo?.track) {
          setMiniVisible(true);
          miniBar.classList.remove("is-colisten", "is-local-muted");
          miniBar.classList.add("is-armed", "is-colisten-armed");
          miniBar.innerHTML = `
            <button type="button" class="wn-vmini-main" data-vmini-act="co-unlock" title="轻点立刻与${esc(pendingCo.partnerName)}同频收听">
              ${renderMiniVinyl(true, true)}
              <span class="wn-vmini-txt">
                <strong>${esc(pendingCo.partnerName)}在听《${esc(pendingCo.track.title)}》</strong>
                <em><span class="wn-vmini-live-dot" aria-hidden="true"></span><span>轻点同频 · 点🔇仅本机静音</span></em>
              </span>
            </button>
            <span class="wn-vmini-sep" aria-hidden="true"></span>
            <div class="wn-vmini-acts">
              <button type="button" class="wn-vmini-btn is-play" data-vmini-act="co-unlock" aria-label="立即同频收听" title="立即同频收听">${SVG_PLAY}</button>
              <button type="button" class="wn-vmini-btn is-mute" data-vmini-act="co-mute" aria-label="仅本机静音（不打扰对方）" title="仅本机静音（不打扰对方继续听）">${SVG_VOL_MUTE}</button>
              <button type="button" class="wn-vmini-btn" data-vmini-act="co-dismiss" aria-label="暂不同频">${SVG_CLOSE}</button>
            </div>
          `;
        } else if (pendingTr) {
          setMiniVisible(true);
          miniBar.classList.remove("is-colisten", "is-colisten-armed", "is-local-muted");
          miniBar.classList.add("is-armed");
          miniBar.innerHTML = `
            <button type="button" class="wn-vmini-main" data-vmini-act="unlock" title="轻点立刻播放今日随机唱片">
              ${renderMiniVinyl(false, false)}
              <span class="wn-vmini-txt">
                <strong>${esc(pendingTr.title)}</strong>
                <em><span>轻点开启今日黑胶</span></em>
              </span>
            </button>
            <span class="wn-vmini-sep" aria-hidden="true"></span>
            <div class="wn-vmini-acts">
              <button type="button" class="wn-vmini-btn is-play" data-vmini-act="unlock" aria-label="开启播放">${SVG_PLAY}</button>
              <button type="button" class="wn-vmini-btn" data-vmini-act="dismiss" aria-label="暂不播放">${SVG_CLOSE}</button>
            </div>
          `;
        } else {
          setMiniVisible(false);
          miniBar.classList.remove("is-armed", "is-colisten", "is-colisten-armed", "is-local-muted");
          miniBar.innerHTML = "";
        }
      }
    }

    startLiveSyncHeartbeat() {
      if (this.liveSyncHeartbeatTimer) {
        clearInterval(this.liveSyncHeartbeatTimer);
        this.liveSyncHeartbeatTimer = 0;
      }
      // Keep liveSync alive every 90s while actively DJ-ing so partner ALWAYS auto-plays upon entering even after >10 min!
      this.liveSyncHeartbeatTimer = window.setInterval(() => {
        if (!this.mounted || document.hidden || this.coListeningWith) return;
        const ms = CD.CottageAudio.getMusicState?.();
        if (ms?.playing && ms?.track?.id) {
          this.broadcastLiveSync({ playing: true, track: ms.track, positionSec: ms.currentTime });
        }
      }, 90_000);
    }

    async toggleLocalMuteAction() {
      const nextMuted = !CD.CottageAudio.localMuted;
      CD.CottageAudio.setLocalMute(nextMuted);
      if (nextMuted) {
        this.clearPendingCoListen();
        this.syncTurntableVisual();
        const partnerTxt = this.coListeningWith || this.remoteLiveSync?.partnerName || "对方";
        this.host.showToast(`🔇 已仅本机静音，不打扰${partnerTxt}继续听歌`, 2400);
        return true;
      }
      // Unmuting: if partner is live and we aren't playing yet, jump right into live synced position!
      const ms = CD.CottageAudio.getMusicState?.();
      if (!ms?.playing && this.remoteLiveSync?.track) {
        const snap = this.remoteLiveSync;
        const elapsed = Math.max(0, (Date.now() - snap.syncedAtLocalMs) / 1000);
        const targetPos = Math.max(0, (snap.basePosSec || 0) + elapsed);
        const ok = await CD.CottageAudio.playCloudTrack(snap.track, { fadeIn: true, startTime: targetPos });
        if (ok) {
          this.coListeningWith = snap.partnerName || this.coListeningWith;
          this.syncTurntableVisual();
          this.host.showToast(`🔊 已恢复本机声音，与${snap.partnerName}同频聆听《${snap.track.title}》✦`, 2600);
          return false;
        }
      }
      this.syncTurntableVisual();
      this.host.showToast("🔊 已恢复本机黑胶声音 ✦", 2000);
      return false;
    }

    initMusicSystem() {
      const st = this.host.getState?.() || {};
      if (st.cottageV2?.prefs?.music) {
        CD.CottageAudio.hydrateServerMusicPrefs?.(st.cottageV2.prefs.music);
      }
      try {
        const savedLocalMuted = sessionStorage.getItem("withnana-vinyl-local-muted") === "1";
        CD.CottageAudio.setLocalMute?.(savedLocalMuted);
      } catch {}
      if (Array.isArray(st.cottageV2?.prefs?.songNotes)) {
        this.songNotes = st.cottageV2.prefs.songNotes;
      }
      CD.CottageAudio.musicEndedHandler = () => {
        if (this.coListeningWith) {
          this.syncTurntableVisual();
          return;
        }
        this.playTrackByOffset(1);
      };
      CD.CottageAudio.musicNavHandler = (delta) => { this.playTrackByOffset(delta); };
      this.startLiveSyncHeartbeat();
      this.syncTurntableVisual();

      // Priority 1: Immediate Co-Listening Sync if partner is currently playing in the Cottage!
      if (!this.checkLiveSyncFromState() && !this.autoPlayTried) {
        this.autoPlayTried = true;
        window.setTimeout(() => {
          if (this.mounted && !this.pendingCoListen) this.maybeAutoPlayDailyMusic();
        }, 650);
      }
    }

    checkLiveSyncFromState() {
      const st = this.host.getState?.() || {};
      const bootLive = st.cottageV2?.prefs?.music?.liveSync;
      const hasPartnerLive = Boolean(
        bootLive?.playing &&
        bootLive?.trackId &&
        bootLive?.by &&
        bootLive.by !== (st.viewer?.role || "him")
      );
      if (hasPartnerLive) {
        this.handleRemoteLiveSync(bootLive, st.serverNowMs || Date.now());
        return true;
      }
      return false;
    }

    getActivePlayQueue() {
      const all = Array.isArray(this.cloudTracks) ? this.cloudTracks : [];
      if (!CD.CottageAudio.favoritesOnly) return all;
      const favList = all.filter((t) => CD.CottageAudio.isFavoriteTrack?.(t.id));
      return favList;
    }

    toggleTrackFavorite(trackId) {
      const tid = String(trackId || "").trim();
      if (!tid) return false;
      const liked = CD.CottageAudio.toggleFavoriteTrack?.(tid);
      const favIds = CD.CottageAudio.getFavoriteTrackIds?.() || [];
      const ms = CD.CottageAudio.getMusicState();
      const st = this.host.getState?.();
      const payload = {
        trackId: ms.track?.id || st?.cottageV2?.prefs?.music?.trackId || "",
        trackTitle: ms.track?.title || st?.cottageV2?.prefs?.music?.trackTitle || "",
        loopMode: ms.loopMode || "shuffle",
        volume: ms.volume ?? 0.28,
        backgroundPlay: ms.backgroundPlay !== false,
        autoPlayDaily: Boolean(ms.autoPlayDaily),
        favoritesOnly: Boolean(ms.favoritesOnly),
        favorites: favIds
      };
      if (st?.cottageV2?.prefs) {
        st.cottageV2.prefs.music = { ...(st.cottageV2.prefs.music || {}), ...payload };
      }
      this.host.apiFetch("/home/prefs", { method: "PUT", body: JSON.stringify({ music: payload }) }).catch(() => {});
      this.syncTurntableVisual();
      const tr = this.cloudTracks.find((x) => x.id === tid) || (ms.track?.id === tid ? ms.track : null);
      const nameTxt = tr?.title ? `《${tr.title}》` : "这首唱片";
      this.host.showToast(liked ? `♥ 已将${nameTxt}加入喜欢列表` : `已从喜欢列表移除${nameTxt}`, 1900);
      return liked;
    }

    broadcastLiveSync({ playing, track, positionSec } = {}) {
      const st = this.host.getState?.();
      if (!st?.authenticated) return;
      const ms = CD.CottageAudio.getMusicState();
      const tr = track || ms.track || null;
      const isPlaying = typeof playing === "boolean" ? playing : Boolean(ms.playing);
      if (!tr?.id && isPlaying) return;
      const pos = Number.isFinite(positionSec) ? Math.max(0, positionSec) : Math.max(0, Number(ms.currentTime) || 0);
      const nowMs = Date.now();
      if (!isPlaying) this.coListeningWith = "";
      this.clearPendingCoListen();

      const liveSync = {
        playing: isPlaying,
        trackId: tr?.id || "",
        trackTitle: tr?.title || "",
        trackArtist: tr?.artist || "",
        positionSec: Math.round(pos * 10) / 10,
        by: st.viewer?.role || "him",
        updatedAtMs: nowMs
      };
      const payload = {
        trackId: tr?.id || st.cottageV2?.prefs?.music?.trackId || "",
        trackTitle: tr?.title || st.cottageV2?.prefs?.music?.trackTitle || "",
        loopMode: ms.loopMode || "shuffle",
        volume: ms.volume ?? 0.28,
        backgroundPlay: ms.backgroundPlay !== false,
        autoPlayDaily: Boolean(ms.autoPlayDaily),
        favoritesOnly: Boolean(ms.favoritesOnly),
        favorites: CD.CottageAudio.getFavoriteTrackIds?.() || [],
        liveSync
      };
      if (st.cottageV2?.prefs) {
        st.cottageV2.prefs.music = { ...(st.cottageV2.prefs.music || {}), ...payload };
      }
      this.host.apiFetch("/home/prefs", { method: "PUT", body: JSON.stringify({ music: payload }) })
        .then((res) => {
          const srvTs = Number(res?.data?.cottageV2?.prefs?.music?.liveSync?.updatedAtMs || 0);
          if (srvTs > this.lastAppliedLiveSyncMs) this.lastAppliedLiveSyncMs = srvTs;
        })
        .catch(() => {});
    }

    clearPendingCoListen() {
      this.pendingCoListen = null;
      if (this.coListenGestureCleanup) {
        try { this.coListenGestureCleanup(); } catch {}
        this.coListenGestureCleanup = null;
      }
    }

    async joinPendingCoListen() {
      const pending = this.pendingCoListen;
      if (!pending?.track) return false;
      this.clearPendingCoListen();
      const elapsedSec = Math.max(0, (Date.now() - pending.syncedAtLocalMs) / 1000);
      const startTime = Math.max(0, (pending.basePosSec || 0) + elapsedSec);
      const ok = await CD.CottageAudio.playCloudTrack(pending.track, { fadeIn: true, startTime });
      if (ok) {
        this.coListeningWith = pending.partnerName || "";
        this.syncTurntableVisual();
        this.host.showToast(`♫ 已与${pending.partnerName}同频聆听《${pending.track.title}》✦`, 2600);
      } else {
        this.syncTurntableVisual();
      }
      return ok;
    }

    async handleRemoteLiveSync(liveSync, serverNowMs = Date.now()) {
      if (!liveSync || !liveSync.trackId || !liveSync.by) return false;
      const st = this.host.getState?.() || {};
      const myRole = st.viewer?.role || "him";
      if (liveSync.by === myRole) return false;
      const updatedMs = Number(liveSync.updatedAtMs) || 0;
      if (!updatedMs || updatedMs <= this.lastAppliedLiveSyncMs) return false;
      const nowRef = Number(serverNowMs) || Date.now();
      const ageSec = Math.max(0, (nowRef - updatedMs) / 1000);
      // Ignore stale playback state older than 15 minutes (partner sends 90s heartbeat while playing!)
      if (ageSec > 900) return false;

      this.lastAppliedLiveSyncMs = updatedMs;
      const partnerName = liveSync.by === "him"
        ? (st.profile?.him?.name || "振国")
        : (st.profile?.her?.name || "娜娜");
      const curMs = CD.CottageAudio.getMusicState();

      if (!liveSync.playing) {
        this.clearPendingCoListen();
        this.remoteLiveSync = null;
        if (this.coListeningWith || (curMs.playing && curMs.track?.id === liveSync.trackId)) {
          CD.CottageAudio.pauseCloudTrack();
          this.coListeningWith = "";
          this.syncTurntableVisual();
          if (!CD.CottageAudio.localMuted) {
            this.host.showToast(`${partnerName}暂停了客厅黑胶`, 2000);
          }
        } else {
          this.syncTurntableVisual();
        }
        return true;
      }

      // Partner is actively playing -> cancel any daily autoplay prompt
      this.pendingAutoPlayTrack = null;
      if (this.autoPlayGestureCleanup) { try { this.autoPlayGestureCleanup(); } catch {} }

      const track = this.cloudTracks.find((t) => t.id === liveSync.trackId) || {
        id: liveSync.trackId,
        title: liveSync.trackTitle || "客厅黑胶",
        artist: liveSync.trackArtist || "",
        streamUrl: `/api/journal/withnana/music/${encodeURIComponent(liveSync.trackId)}/stream`
      };
      const targetPosSec = Math.max(0, (Number(liveSync.positionSec) || 0) + ageSec);
      const prevRemoteId = this.remoteLiveSync?.track?.id || "";
      this.remoteLiveSync = {
        track,
        by: liveSync.by,
        partnerName,
        basePosSec: Number(liveSync.positionSec) || 0,
        syncedAtLocalMs: Date.now() - ageSec * 1000
      };

      // Respect independent local mute: NEVER force unmute if this device muted itself!
      if (CD.CottageAudio.localMuted) {
        this.clearPendingCoListen();
        this.coListeningWith = partnerName;
        this.syncTurntableVisual();
        if (prevRemoteId !== track.id) {
          this.host.showToast(`🔇 ${partnerName}正在听《${track.title}》（你当前仅本机静音，点 🔇 可恢复同频）`, 2800);
        }
        return true;
      }

      // Avoid micro-stutter if already playing the exact same track within 4.5 seconds
      if (curMs.playing && curMs.track?.id === track.id && Math.abs((curMs.currentTime || 0) - targetPosSec) <= 4.5) {
        this.coListeningWith = partnerName;
        this.syncTurntableVisual();
        return true;
      }

      const ok = await CD.CottageAudio.playCloudTrack(track, { fadeIn: true, startTime: targetPosSec });
      if (ok) {
        this.clearPendingCoListen();
        this.coListeningWith = partnerName;
        this.syncTurntableVisual();
        if (prevRemoteId !== track.id) {
          this.host.showToast(`♫ ${partnerName}正在听《${track.title}》，已自动同频播放（点 🔊 可仅本机静音）✦`, 3200);
        }
        return true;
      }

      // Mobile Safari blocked autoplay before user gesture -> show Dynamic Island 1-tap sync pill & arm instant join!
      this.clearPendingCoListen();
      this.pendingCoListen = {
        track,
        by: liveSync.by,
        partnerName,
        basePosSec: Number(liveSync.positionSec) || 0,
        syncedAtLocalMs: Date.now() - ageSec * 1000
      };
      this.syncTurntableVisual();
      const cleanup = () => {
        document.removeEventListener("pointerdown", unlockOnce, true);
        document.removeEventListener("keydown", unlockOnce, true);
        this.coListenGestureCleanup = null;
      };
      const unlockOnce = (ev) => {
        if (ev?.target?.closest?.('[data-vmini-act="co-dismiss"]') || ev?.target?.closest?.('[data-vmini-act="co-mute"]')) {
          cleanup();
          return;
        }
        if (ev?.target?.closest?.('[data-vmini-act="co-unlock"]')) {
          cleanup();
          return;
        }
        this.joinPendingCoListen();
      };
      document.addEventListener("pointerdown", unlockOnce, true);
      document.addEventListener("keydown", unlockOnce, true);
      this.coListenGestureCleanup = cleanup;
      return false;
    }

    async ensureCloudTracksLoaded(force = false) {
      if (this.musicLoaded && !force) return this.cloudTracks;
      if (this.musicLoadingPromise && !force) return this.musicLoadingPromise;
      this.musicLoadingPromise = (async () => {
        const res = await this.host.apiFetch(force ? "/music?refresh=1" : "/music");
        this.musicLoaded = true;
        if (res.ok) {
          if (Array.isArray(res.data?.tracks)) this.cloudTracks = res.data.tracks;
          if (Array.isArray(res.data?.songNotes)) {
            this.songNotes = res.data.songNotes;
            const st = this.host.getState?.();
            if (st?.cottageV2?.prefs) st.cottageV2.prefs.songNotes = res.data.songNotes;
          }
          if (res.data?.prefs) CD.CottageAudio.hydrateServerMusicPrefs?.(res.data.prefs);
        }
        return this.cloudTracks;
      })().finally(() => {
        this.musicLoadingPromise = null;
      });
      return this.musicLoadingPromise;
    }

    async playTrackByOffset(delta = 1) {
      if (!this.cloudTracks.length) await this.ensureCloudTracksLoaded(false);
      if (!this.cloudTracks.length) return false;
      let queue = this.getActivePlayQueue();
      if (!queue.length && CD.CottageAudio.favoritesOnly) {
        this.host.showToast("喜欢列表还是空的，已暂切回全部曲库（点 ♡ 可收藏）", 2400);
        queue = this.cloudTracks;
      }
      if (!queue.length) return false;
      const ms = CD.CottageAudio.getMusicState();
      const curIdx = queue.findIndex((t) => t.id === ms.track?.id);
      let nextIdx = 0;
      if ((ms.loopMode === "shuffle" || delta === 0) && queue.length > 1) {
        do { nextIdx = Math.floor(Math.random() * queue.length); } while (nextIdx === curIdx);
      } else {
        nextIdx = curIdx === -1 ? 0 : (curIdx + delta + queue.length) % queue.length;
      }
      const target = queue[nextIdx];
      if (!target) return false;
      this.pendingAutoPlayTrack = null;
      this.clearPendingCoListen();
      this.coListeningWith = "";
      const ok = await CD.CottageAudio.playCloudTrack(target, { fadeIn: false });
      this.broadcastLiveSync({ playing: ok, track: target, positionSec: 0 });
      this.syncState(false);
      this.syncTurntableVisual();
      return ok;
    }

    async maybeAutoPlayDailyMusic() {
      if (!this.mounted || !CD.CottageAudio.autoPlayDaily) return;
      if (CD.CottageAudio.hasActiveSound() || this.pendingCoListen) return;
      const bjToday = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
      const lsKey = "withnana-music-autoplay-day";
      try {
        if (localStorage.getItem(lsKey) === bjToday) return;
      } catch {}

      await this.ensureCloudTracksLoaded(false);
      if (!this.mounted || !this.cloudTracks.length || CD.CottageAudio.hasActiveSound() || this.pendingCoListen) return;

      const pool = this.getActivePlayQueue();
      const source = pool.length ? pool : this.cloudTracks;
      const pick = source[Math.floor(Math.random() * source.length)];
      if (!pick) return;
      CD.CottageAudio.setMusicLoopMode("shuffle");
      const ok = await CD.CottageAudio.playCloudTrack(pick, { fadeIn: true });
      if (ok) {
        try { localStorage.setItem(lsKey, bjToday); } catch {}
        this.pendingAutoPlayTrack = null;
        this.broadcastLiveSync({ playing: true, track: pick, positionSec: 0 });
        this.syncTurntableVisual();
        this.host.showToast(`♫ 今日随机黑胶《${pick.title}》已轻声响起 ✦`, 2600);
        return;
      }

      // Browser blocked unmuted autoplay before first user gesture -> arm instant 1-tap seamless unlock!
      this.pendingAutoPlayTrack = pick;
      this.syncTurntableVisual();
      const cleanup = () => {
        document.removeEventListener("pointerdown", unlockOnce, true);
        document.removeEventListener("keydown", unlockOnce, true);
        this.autoPlayGestureCleanup = null;
      };
      const unlockOnce = (ev) => {
        if (ev?.target?.closest?.('[data-vmini-act="dismiss"]')) {
          this.pendingAutoPlayTrack = null;
          try { localStorage.setItem(lsKey, bjToday); } catch {}
          cleanup();
          this.syncTurntableVisual();
          return;
        }
        const tr = this.pendingAutoPlayTrack;
        this.pendingAutoPlayTrack = null;
        cleanup();
        if (!tr || !this.mounted) return;
        try { localStorage.setItem(lsKey, bjToday); } catch {}
        CD.CottageAudio.playCloudTrack(tr, { fadeIn: true }).then((started) => {
          this.syncTurntableVisual();
          if (started) this.host.showToast(`♫ 今日随机黑胶《${tr.title}》已轻声响起 ✦`, 2200);
        });
      };
      if (this.autoPlayGestureCleanup) { try { this.autoPlayGestureCleanup(); } catch {} }
      document.addEventListener("pointerdown", unlockOnce, true);
      document.addEventListener("keydown", unlockOnce, true);
      this.autoPlayGestureCleanup = cleanup;
    }

    render() {
      if (!this.mounted || !this.container) return;
      if (!this.container.querySelector("#wn-cottage-shell")) {
        this.buildSkeletonOnce();
      }
      this.syncState(false);
    }

    /* ==================== 1. PERSISTENT SKELETON (BUILT ONCE!) ==================== */
    buildSkeletonOnce() {
      let showTip = true;
      try { showTip = !localStorage.getItem(DISCOVER_KEY); } catch {}

      this.container.innerHTML = `
        <div class="wn-cottage-shell" id="wn-cottage-shell">
          <div class="wn-cottage-stage-wrap">
            <!-- Top Minimal Pinned HUD -->
            <div class="wn-cottage-hud">
              <div class="wn-hud-left" id="wn-hud-left"></div>
              <div class="wn-hud-right" id="wn-hud-right"></div>
            </div>
            <!-- Floating Mini Vinyl Player Pill (Shown only while playing or armed for daily autoplay) -->
            <div class="wn-vinyl-mini-bar" id="wn-vinyl-mini-bar" hidden></div>
            <!-- Romantic Real-Time Co-Presence Arrival Ribbon Banner -->
            <div class="wn-presence-banner" id="wn-presence-banner" hidden role="status" aria-live="polite"></div>

            <!-- Panoramic Viewport (Persistent across all state updates!) -->
            <div class="wn-cottage-viewport" id="wn-cottage-viewport">
              <div class="wn-cottage-scene" id="wn-cottage-scene">
                <!-- Layer 0: 2x HiDPI Studio-Ghibli Painted Twin-City Real Window Vista -->
                <canvas class="wn-window-vista-canvas" id="wn-window-vista-canvas" aria-hidden="true"></canvas>

                <!-- Layer 1: Photorealistic 16:10 Architectural Digest Living Room Plates (Day + Evening Firelight + Lazy Photorealistic Festival Editions) -->
                <div class="wn-room-svg-layer" id="wn-room-svg-layer">
                  <img class="wn-room-photo is-day" src="art/living-day.webp?v=20261228b" alt="双城实景客厅" decoding="async" fetchpriority="high" draggable="false">
                  <img class="wn-room-photo is-night" src="art/living-night.webp?v=20261228b" alt="" aria-hidden="true" decoding="async" loading="lazy" draggable="false">
                  <img class="wn-room-photo is-lamp-off-patch" src="art/lamp-off-patch.webp?v=20261207zg" alt="" aria-hidden="true" decoding="async" loading="lazy" draggable="false">
                  <img class="wn-room-photo is-festival" id="wn-room-festival-photo" alt="" aria-hidden="true" decoding="async" draggable="false" hidden>
                  <div class="wn-curtain-veil" id="wn-curtain-veil" aria-hidden="true"></div>
                </div>

                <!-- Layer 1.5: Reserved Atmospheric Hook -->
                <div class="wn-festival-layer" id="wn-festival-layer" aria-hidden="true"></div>

                <!-- Layer 2: Mid-Depth Interactive Objects (Real Wall Frames + 14 Tactile Living Room Objects) -->
                <div class="wn-layer-mid">
                  <button type="button" class="wn-wall-frame wn-wf-1" id="wn-wf-1" data-frame-slot="frame1" aria-label="右墙左画框 · 点击选照片"></button>
                  <button type="button" class="wn-wall-frame wn-wf-2 is-visitbook" id="wn-wf-2" aria-label="左侧挂毯 · 小屋来访手札（记录振国与娜娜到访时间）">
                    <span class="wn-hotspot-tip">📖 双城来访手札</span>
                  </button>
                  <button type="button" class="wn-wall-frame wn-wf-3" id="wn-wf-3" data-frame-slot="frame2" aria-label="右墙右画框 · 点击选照片"></button>

                  <button type="button" class="wn-hotspot wn-hs-left-art" data-cottage-action="fortune" aria-label="左侧挂画 · 抽一支双城今日幸运签">
                    <span class="wn-hotspot-tip">🎋 抽今日幸运签</span>
                  </button>
                  <button type="button" class="wn-hotspot wn-hs-vase" data-cottage-action="vase" aria-label="壁炉花瓶 · 给橄榄枝洒水养护">
                    <span class="wn-hotspot-tip">💧 养护花瓶绿植</span>
                  </button>

                  <button type="button" class="wn-hotspot wn-hs-window" data-cottage-action="window-weather" aria-label="点击窗户显示或隐藏双城实时天气">
                    <span class="wn-hotspot-tip" id="wn-tip-window">🪟 点击查看双城天气</span>
                  </button>
                  <div class="wn-win-weather-bar" id="wn-win-weather-bar" hidden aria-hidden="true">
                    <span class="wn-win-badge is-left" id="wn-win-badge-him">上海 · 晴</span>
                    <span class="wn-win-badge is-right" id="wn-win-badge-her">太原 · 晴</span>
                  </div>
                  <button type="button" class="wn-hotspot wn-hs-fireplace" data-cottage-action="fireplace" aria-label="拨旺壁炉柴火与壁炉白噪音">
                    <span class="wn-hotspot-tip" id="wn-tip-fireplace">🔥 添柴拨旺炉火</span>
                  </button>
                  <button type="button" class="wn-hotspot wn-hs-sofa" data-cottage-action="sofa" aria-label="云朵沙发与抱枕">
                    <span class="wn-hotspot-tip">🛋 拍松云朵抱枕</span>
                  </button>
                  <button type="button" class="wn-hotspot wn-hs-cups" id="wn-hs-cups" data-cottage-action="clink" aria-label="茶几暖茶杯 · 经期日历与贴心护理">
                    <span class="wn-cups-glow" id="wn-cups-glow" hidden aria-hidden="true"></span>
                    <span class="wn-hotspot-tip" id="wn-tip-cups">🌸 暖茶经期日历</span>
                  </button>
                  <button type="button" class="wn-hotspot wn-hs-rug" id="wn-hs-rug" data-cottage-action="rug" aria-label="轻点客厅羊绒地毯 · 发现随机惊喜或掀地毯藏秘密">
                    <span class="wn-rug-glint" id="wn-rug-glint" hidden aria-hidden="true"></span>
                    <span class="wn-hotspot-tip" id="wn-tip-rug">✨ 轻点地毯 · 发现惊喜或藏秘密</span>
                  </button>
                  <button type="button" class="wn-table-turntable" id="wn-table-turntable" data-cottage-action="turntable" aria-label="客厅黑胶唱片机 · 点击播放或设置音乐">
                    <span class="wn-vt-art-slot" id="wn-vt-art-slot"></span>
                    <span class="wn-vt-note-dot" id="wn-vt-note-dot" hidden aria-hidden="true"></span>
                    <span class="wn-vt-notes" aria-hidden="true"><i>♪</i><i>♫</i></span>
                    <span class="wn-hotspot-tip" id="wn-tip-turntable">♫ 黑胶唱片 · 设置音乐</span>
                  </button>
                  <button type="button" class="wn-hotspot wn-hs-lamp" data-cottage-action="lamp" aria-label="点击调节客厅台灯亮度或关灯">
                    <span class="wn-hotspot-tip" id="wn-tip-lamp">💡 轻点调光或关灯</span>
                  </button>
                  <button type="button" class="wn-hotspot wn-hs-mailbox" data-cottage-action="mailbox" aria-label="点击黄铜信盘查看火漆信笺">
                    <span class="wn-hotspot-badge" id="wn-mail-badge" hidden>0</span>
                    <span class="wn-hotspot-tip" id="wn-tip-mailbox">✉ 火漆信笺</span>
                  </button>
                  <button type="button" class="wn-hotspot wn-hs-olive" data-cottage-action="olive" aria-label="切换客厅节日实景装扮">
                    <span class="wn-hotspot-tip">🌿 14 套节日实景装扮</span>
                  </button>
                </div>

                <!-- Layer 3: Physical Warm Multi-Source Lighting Cones & Together Radiance -->
                <div class="wn-lighting-layer">
                  <div class="wn-ambient-vignette"></div>
                  <div class="wn-lamp-off-veil" aria-hidden="true"></div>
                  <div class="wn-together-glow" aria-hidden="true"></div>
                  <div class="wn-presence-aura" aria-hidden="true"></div>
                  <div class="wn-presence-sweep" id="wn-presence-sweep" aria-hidden="true"></div>
                  <div class="wn-fire-bounce"></div>
                  <div class="wn-lamp-cone"></div>
                </div>

                <!-- Layer 4: Atmospheric Canvas (Dust, Rain, Snow, Embers, Shooting Stars) -->
                <canvas class="wn-cottage-fx" id="wn-cottage-fx"></canvas>

                <!-- Layer 5: Unified Left-Wall Ceramic Pet Feeding Station + Foreground Living Cat & Dog Actors -->
                <div class="wn-layer-fg" id="wn-layer-fg">
                  <div class="wn-pet-bowl-wrap is-shared" id="wn-bowl-wrap-shared">
                    <button type="button" class="wn-pet-bowl" id="wn-bowl-shared" data-bowl-station="shared" aria-label="猫狗共享粮食与清水盆 · 点击添粮换水">
                      <span class="wn-bowl-art-slot" id="wn-bowl-art-shared"></span>
                    </button>
                    <div class="wn-bowl-popover is-left" id="wn-bowl-pop-shared" hidden>
                      <button type="button" class="is-both" data-bowl-refill="both">🥣💧 一键添满</button>
                      <button type="button" data-bowl-refill="food">🥣 添粮食</button>
                      <button type="button" data-bowl-refill="water">💧 换清水</button>
                    </div>
                  </div>

                  <span class="wn-together-heart" id="wn-together-heart" hidden aria-hidden="true">♡</span>
                  <button type="button" class="wn-pet-actor" id="wn-pet-actor-cat" data-pet-id="pet_cat" aria-label="滑动抚摸、单击撒娇或双击让小猫换个地方玩">
                    <div class="wn-pet-art-slot"></div>
                    <span class="wn-pet-zzz-overlay" id="wn-pet-zzz-cat" hidden>zZz</span>
                    <span class="wn-pet-name-tag" id="wn-pet-tag-cat">糯米</span>
                  </button>
                  <button type="button" class="wn-pet-actor" id="wn-pet-actor-dog" data-pet-id="pet_dog" aria-label="滑动抚摸、单击撒娇或双击让小狗换个地方玩">
                    <div class="wn-pet-art-slot"></div>
                    <span class="wn-pet-zzz-overlay" id="wn-pet-zzz-dog" hidden>zZz</span>
                    <span class="wn-pet-name-tag" id="wn-pet-tag-dog">豆包</span>
                  </button>
                  <div class="wn-pet-radial" id="wn-pet-radial" hidden></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      this.bindPersistentEvents();
      this.resizeFxCanvas();
      this.centerMobileViewport(true);
    }

    /* ==================== 2. PAINTERLY STORYBOOK ROOM SVG BUILDER ==================== */
    classifyWeather(w) {
      const fx = String(w?.fx || w?.icon || "").toLowerCase();
      const lbl = String(w?.label || "");
      const code = Number(w?.weatherCode);
      const isRain = fx.includes("rain") || fx.includes("storm") || fx.includes("drizzle") || lbl.includes("雨") || (Number.isFinite(code) && ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95));
      const isSnow = fx.includes("snow") || lbl.includes("雪") || (Number.isFinite(code) && ((code >= 71 && code <= 77) || code === 85 || code === 86));
      const isFog = fx.includes("fog") || /[雾霾]/u.test(lbl) || code === 45 || code === 48;
      const isCloudy = isRain || isSnow || isFog || fx.includes("cloud") || fx.includes("overcast") || /[云阴]/u.test(lbl) || (Number.isFinite(Number(w?.cloudCover)) && Number(w.cloudCover) >= 55);
      return { isRain, isSnow, isFog, isCloudy };
    }

    resolveCitySkyPhase(weatherObj = null) {
      // Strictly follow REAL outdoor astronomical daylight (never overridden by indoor goodnight lamp!)
      const nowMs = Date.now();
      const offsetSec = Number.isFinite(Number(weatherObj?.utcOffsetSeconds)) ? Number(weatherObj.utcOffsetSeconds) : 28800;
      const localDate = new Date(nowMs + offsetSec * 1000);
      const localMinutes = localDate.getUTCHours() * 60 + localDate.getUTCMinutes();

      const parseLocalIsoMinutes = (iso) => {
        if (!iso || typeof iso !== "string") return null;
        const m = iso.match(/T(\d{2}):(\d{2})/);
        if (!m) return null;
        return Number(m[1]) * 60 + Number(m[2]);
      };

      const srMin = parseLocalIsoMinutes(weatherObj?.sunriseIso);
      const ssMin = parseLocalIsoMinutes(weatherObj?.sunsetIso);

      if (srMin !== null && ssMin !== null && ssMin > srMin) {
        if (localMinutes >= srMin - 35 && localMinutes < srMin + 55) return "dawn";
        if (localMinutes >= srMin + 55 && localMinutes < ssMin - 65) return "day";
        if (localMinutes >= ssMin - 65 && localMinutes < ssMin + 35) return "dusk";
        return "night";
      }

      if (weatherObj && (weatherObj.isDay === 0 || weatherObj.isDay === 1)) {
        if (weatherObj.isDay === 0) {
          if (localMinutes >= 315 && localMinutes < 420) return "dawn";
          if (localMinutes >= 1030 && localMinutes < 1140) return "dusk";
          return "night";
        }
        if (localMinutes < 480) return "dawn";
        if (localMinutes >= 1010) return "dusk";
        return "day";
      }

      // Accurate Beijing / local fallback
      if (localMinutes >= 350 && localMinutes < 480) return "dawn";
      if (localMinutes >= 480 && localMinutes < 1010) return "day";
      if (localMinutes >= 1010 && localMinutes < 1135) return "dusk";
      return "night";
    }

    getSkyPalette(phase, weatherObj = null) {
      const { isRain, isSnow, isFog, isCloudy } = this.classifyWeather(weatherObj);
      if (phase === "night") {
        if (isSnow) return { top: "#162238", mid: "#273A58", bot: "#485E7E", sunBeam: 0, isCloudy, isRain, isSnow, isFog };
        if (isRain) return { top: "#111927", mid: "#1E2B3E", bot: "#334257", sunBeam: 0, isCloudy, isRain, isSnow, isFog };
        return { top: "#0E1729", mid: "#1B2C4B", bot: "#344A6D", sunBeam: 0, isCloudy, isRain, isSnow, isFog };
      }
      if (phase === "dawn") return { top: "#5E86B6", mid: "#DF9F93", bot: "#FDE2BF", sunBeam: isCloudy ? 0.16 : 0.42, isCloudy, isRain, isSnow, isFog };
      if (phase === "dusk") return { top: "#425285", mid: "#C9756E", bot: "#F7BE84", sunBeam: isCloudy ? 0.14 : 0.44, isCloudy, isRain, isSnow, isFog };
      if (isSnow) return { top: "#8DA4BA", mid: "#BCCCD9", bot: "#E7EFF5", sunBeam: 0.08, isCloudy, isRain, isSnow, isFog };
      if (isRain) return { top: "#63788E", mid: "#8EA2B5", bot: "#C2CFD9", sunBeam: 0.05, isCloudy, isRain, isSnow, isFog };
      if (isFog) return { top: "#9AAABA", mid: "#C2CDD6", bot: "#E4EAEF", sunBeam: 0.08, isCloudy, isRain, isSnow, isFog };
      if (isCloudy) return { top: "#7EA2C5", mid: "#B0C8DE", bot: "#E1ECF5", sunBeam: 0.16, isCloudy, isRain, isSnow, isFog };
      return { top: "#4F93D4", mid: "#8DC0EB", bot: "#DEF0FD", sunBeam: 0.48, isCloudy, isRain, isSnow, isFog };
    }

    buildPaneSkyDetails(panePhase, sky, isLeft) {
      const cxSun = isLeft ? 484 : 716;
      const cxCloud1 = isLeft ? 476 : 696;
      const cxCloud2 = isLeft ? 544 : 644;
      if (panePhase === "night") {
        const stars = isLeft
          ? `<circle cx="446" cy="92" r="1.4" opacity="0.9"/><circle cx="478" cy="74" r="1.1" opacity="0.65"/><circle cx="512" cy="112" r="1.6" opacity="0.85"/><circle cx="556" cy="84" r="1.2" opacity="0.72"/><circle cx="574" cy="126" r="1.0" opacity="0.6"/>`
          : `<circle cx="634" cy="88" r="1.3" opacity="0.82"/><circle cx="672" cy="114" r="1.5" opacity="0.88"/><circle cx="718" cy="76" r="1.1" opacity="0.68"/><circle cx="752" cy="108" r="1.6" opacity="0.9"/><circle cx="648" cy="136" r="1.0" opacity="0.55"/>`;
        const moon = !sky.isRain && !sky.isSnow
          ? `<g>
               <circle cx="${isLeft ? 542 : 728}" cy="98" r="24" fill="rgba(255, 240, 198, 0.14)"/>
               <circle cx="${isLeft ? 542 : 728}" cy="98" r="15" fill="rgba(255, 242, 206, 0.22)"/>
               <path d="M ${isLeft ? 548 : 734} 98 A 11 11 0 1 1 ${isLeft ? 537 : 723} 87 A 8.8 8.8 0 1 0 ${isLeft ? 548 : 734} 98 Z" fill="#FFF3CA"/>
             </g>`
          : "";
        const nightClouds = sky.isCloudy
          ? `<g fill="rgba(166, 188, 218, 0.16)">
               <ellipse cx="${cxCloud1}" cy="132" rx="46" ry="12"/><ellipse cx="${cxCloud2}" cy="148" rx="38" ry="10"/>
             </g>`
          : "";
        return `<g fill="#FFF9E6">${sky.isRain || sky.isSnow ? "" : stars}</g>${moon}${nightClouds}`;
      }

      const sunY = panePhase === "day" ? 96 : panePhase === "dawn" ? 168 : 178;
      const sunCore = panePhase === "day" ? "#FFFDF0" : panePhase === "dawn" ? "#FFE7B8" : "#FFC88A";
      const sunHalo = panePhase === "day" ? "rgba(255, 249, 216, 0.34)" : "rgba(255, 196, 134, 0.34)";
      const sunArt = !sky.isRain && !sky.isSnow
        ? `<g opacity="${sky.isCloudy ? 0.52 : 0.96}">
             <circle cx="${cxSun}" cy="${sunY}" r="36" fill="${sunHalo}" opacity="0.55"/>
             <circle cx="${cxSun}" cy="${sunY}" r="22" fill="${sunHalo}"/>
             <circle cx="${cxSun}" cy="${sunY}" r="13" fill="${sunCore}"/>
           </g>`
        : "";

      const cloudFill = sky.isRain
        ? "rgba(218, 228, 238, 0.58)"
        : sky.isSnow
          ? "rgba(246, 250, 255, 0.72)"
          : panePhase === "dusk" || panePhase === "dawn"
            ? "rgba(255, 232, 212, 0.66)"
            : "rgba(255, 255, 255, 0.78)";
      const cloudLayers = `
        <g fill="${cloudFill}" class="wn-cloud-drift">
          <ellipse cx="${cxCloud1}" cy="118" rx="36" ry="11"/>
          <ellipse cx="${cxCloud1 + 16}" cy="112" rx="22" ry="10"/>
          <ellipse cx="${cxCloud1 - 18}" cy="120" rx="18" ry="8"/>
          ${sky.isCloudy ? `<ellipse cx="${cxCloud2}" cy="142" rx="42" ry="12"/><ellipse cx="${cxCloud2 - 14}" cy="136" rx="24" ry="10"/>` : `<ellipse cx="${cxCloud2}" cy="134" rx="26" ry="8" opacity="0.72"/>`}
        </g>`;
      return `${sunArt}${cloudLayers}`;
    }

    buildRoomSvg({ home, v2, profile, weather, souvenirs, festival, leftPhase, rightPhase, fireOn, lampOn }) {
      const wp = CD.getWallpaper(home?.decor?.wallpaper);
      const himW = weather?.him || { label: "晴朗", tempC: 18, fx: "clear", isDay: 1 };
      const herW = weather?.her || { label: "晴朗", tempC: 12, fx: "clear", isDay: 1 };
      const windowMode = v2?.prefs?.windowMode || "split";
      const curtainsOpen = v2?.prefs?.curtainsOpen !== false;

      const leftW = windowMode === "her" ? herW : himW;
      const rightW = windowMode === "him" ? himW : herW;
      const lPhase = windowMode === "her" ? rightPhase : leftPhase;
      const rPhase = windowMode === "him" ? leftPhase : rightPhase;
      const leftNight = lPhase === "night";
      const rightNight = rPhase === "night";
      const leftSky = this.getSkyPalette(lPhase, leftW);
      const rightSky = this.getSkyPalette(rPhase, rightW);
      const sunAlpha = curtainsOpen ? Math.max(leftSky.sunBeam, rightSky.sunBeam) : 0.05;
      // Strictly snow-covered hills ONLY when it is actually snowing (never fake snow on clear cold days!)
      const herSnow = rightSky.isSnow;
      const himSnow = leftSky.isSnow;

      // Garland
      const garlandId = home?.decor?.garland || "fairy_lights";
      let garlandSvg = "";
      if (garlandId === "fairy_lights") {
        const bulbs = [140, 210, 285, 360, 445, 530, 615, 700, 785, 870, 955, 1045].map((bx, i) => {
          const by = 22 + Math.sin((i / 11) * Math.PI) * 24 + (i % 2 === 0 ? 4 : -2);
          return `<g class="wn-fairy-bulb"><circle cx="${bx}" cy="${by}" r="8" fill="rgba(255, 218, 134, 0.34)"/><circle cx="${bx}" cy="${by}" r="3.2" fill="#FFEAB0"/></g>`;
        });
        garlandSvg = `<path d="M 90 12 Q 360 64 600 22 Q 840 64 1110 12" fill="none" stroke="rgba(130, 96, 62, 0.4)" stroke-width="1.3"/>${bulbs.join("")}`;
      } else if (garlandId === "ivy_vine") {
        const leaves = [150, 220, 300, 380, 470, 560, 650, 740, 830, 920, 1020].map((lx, i) => {
          const ly = 24 + Math.sin((i / 10) * Math.PI) * 20;
          return `<ellipse cx="${lx}" cy="${ly + 5}" rx="7" ry="4" transform="rotate(${i % 2 ? 25 : -25} ${lx} ${ly + 5})" fill="${i % 3 === 0 ? "#7EA07F" : "#5B8162"}"/>`;
        });
        garlandSvg = `<path d="M 90 12 Q 360 58 600 20 Q 840 58 1110 12" fill="none" stroke="#5D7D5C" stroke-width="2"/>${leaves.join("")}`;
      } else if (garlandId === "bunting_linen") {
        const flags = [160, 240, 320, 400, 790, 870, 950, 1030].map((fx, i) => {
          const fy = 22 + (i % 2) * 8;
          const fill = i % 2 === 0 ? "#D88E7B" : "#F3E4CE";
          return `<polygon points="${fx - 14},${fy} ${fx + 14},${fy} ${fx},${fy + 22}" fill="${fill}" stroke="rgba(120,76,46,0.28)" stroke-width="1"/>`;
        });
        garlandSvg = `<path d="M 110 14 Q 350 42 440 20 M 760 20 Q 880 42 1080 14" fill="none" stroke="rgba(130,96,62,0.5)" stroke-width="1.3"/>${flags.join("")}`;
      }

      // Seasonal / Milestone Micro-Festive Overlay
      let festivalSvg = "";
      if (festival?.id === "winter_holiday") {
        festivalSvg = `<g opacity="0.92"><path d="M 412 104 C 460 52 740 52 788 104" fill="none" stroke="#4D7455" stroke-width="8" stroke-linecap="round" stroke-dasharray="14 6"/><circle cx="470" cy="68" r="4.5" fill="#D4574A"/><circle cx="600" cy="52" r="5" fill="#E8BE62"/><circle cx="730" cy="68" r="4.5" fill="#D4574A"/></g>`;
      } else if (festival?.id === "spring_festival") {
        festivalSvg = `<g><ellipse cx="442" cy="86" rx="10" ry="13" fill="#C94238"/><line x1="442" y1="99" x2="442" y2="108" stroke="#E8B95E" stroke-width="2"/><ellipse cx="758" cy="86" rx="10" ry="13" fill="#C94238"/><line x1="758" y1="99" x2="758" y2="108" stroke="#E8B95E" stroke-width="2"/></g>`;
      } else if (festival?.id === "anniversary" || festival?.id === "reunion_day") {
        festivalSvg = `<g fill="#EBC26A" opacity="0.88"><circle cx="450" cy="82" r="3"/><circle cx="520" cy="62" r="2.5"/><circle cx="680" cy="64" r="3"/><circle cx="750" cy="84" r="2.5"/></g>`;
      }

      // Fireplace with Soft Contact Shadow & Layered Flames
      const fpStyle = home?.decor?.fireplace || "hearth_warm";
      const flames = fireOn
        ? `<g>
             <ellipse cx="182" cy="436" rx="48" ry="24" fill="rgba(255, 166, 70, 0.3)"/>
             <path class="wn-fire-flame" d="M 162 448 C 156 422 174 406 182 392 C 194 410 208 424 200 448 Z" fill="#E67332"/>
             <path class="wn-fire-flame is-inner" d="M 171 448 C 168 430 178 419 182 409 C 189 421 195 433 192 448 Z" fill="#FFD980"/>
           </g>`
        : `<path d="M 164 445 L 198 439 M 166 439 L 200 446" stroke="#5A3C28" stroke-width="5.5" stroke-linecap="round"/>`;

      const fireplaceSvg =
        fpStyle === "cast_iron"
          ? `<g>
               <ellipse cx="182" cy="462" rx="76" ry="11" fill="rgba(38, 22, 10, 0.22)"/>
               <rect x="171" y="210" width="22" height="110" fill="#3B3735"/>
               <rect x="122" y="316" width="120" height="142" rx="16" fill="url(#wnIronGrad)" stroke="#221F1E" stroke-width="1.8"/>
               <rect x="140" y="350" width="84" height="86" rx="10" fill="#1C1613" stroke="#6E5A49" stroke-width="2"/>
               ${flames}
               <rect x="112" y="308" width="140" height="14" rx="5" fill="#524842"/>
             </g>`
          : `<g>
               <ellipse cx="182" cy="462" rx="108" ry="12" fill="rgba(42, 24, 10, 0.18)"/>
               <rect x="88" y="294" width="188" height="164" rx="8" fill="url(#wnMantelGrad)" stroke="#C8B194" stroke-width="1.8"/>
               <rect x="76" y="280" width="212" height="20" rx="6" fill="#E6D4BC" stroke="#BEA484" stroke-width="1.6"/>
               <line x1="82" y1="286" x2="282" y2="286" stroke="rgba(255,250,240,0.65)" stroke-width="1.4"/>
               <rect x="108" y="314" width="148" height="144" rx="4" fill="#E3D1BA"/>
               <path d="M 136 458 L 136 376 C 136 344 228 344 228 376 L 228 458 Z" fill="#271E18" stroke="#B69978" stroke-width="2.4"/>
               ${flames}
               <path d="M 154 449 L 208 445 M 158 443 L 204 451" stroke="#4D3322" stroke-width="5" stroke-linecap="round"/>
             </g>`;

      const souvenirArt = (souvenirs || []).slice(0, 5).map((s, i) => CD.buildSouvenirSvg(s, i)).join("");

      // Lamp
      const lampId = home?.decor?.lamp || "pleated_warm";
      const lampArt =
        lampId === "paper_lantern"
          ? `<rect x="896" y="402" width="12" height="8" rx="2" fill="#8C6742"/><ellipse cx="902" cy="378" rx="22" ry="26" fill="${lampOn ? "#FFF7DC" : "#F3EBDC"}" stroke="#D4BF9E" stroke-width="1.3"/><path d="M 882 370 Q 902 375 922 370 M 881 384 Q 902 389 923 384" fill="none" stroke="#DEC9AA" stroke-width="1"/>`
          : lampId === "wax_warmer"
            ? `<rect x="886" y="403" width="32" height="7" rx="3" fill="#B58546"/><path d="M 912 403 L 912 356 Q 912 346 900 348 L 898 356" fill="none" stroke="#B58546" stroke-width="3"/><path d="M 888 356 L 908 356 L 904 368 L 892 368 Z" fill="#D5A664"/><rect x="891" y="384" width="14" height="19" rx="3" fill="#F8ECE0" stroke="#D9C3AE" stroke-width="1"/>`
            : lampId === "star_globe"
              ? `<rect x="890" y="401" width="24" height="9" rx="3" fill="#8F6540"/><circle cx="902" cy="380" r="21" fill="${lampOn ? "#F8D89E" : "#E6D2B8"}" stroke="#C5985A" stroke-width="1.3"/><circle cx="896" cy="374" r="1.8" fill="#FFFDF4"/><circle cx="909" cy="384" r="1.5" fill="#FFFDF4"/><circle cx="904" cy="370" r="1.4" fill="#FFFDF4"/>`
              : `<rect x="892" y="403" width="20" height="7" rx="3" fill="#B68447"/><line x1="902" y1="382" x2="902" y2="403" stroke="#B68447" stroke-width="3.2"/><path d="M 880 384 L 924 384 L 914 352 L 890 352 Z" fill="${lampOn ? "#FFF2CB" : "#F3E4CB"}" stroke="#C8A675" stroke-width="1.4"/><line x1="893" y1="353" x2="889" y2="384" stroke="#D8BA8E" stroke-width="1"/><line x1="902" y1="352" x2="902" y2="384" stroke="#D8BA8E" stroke-width="1"/><line x1="911" y1="353" x2="915" y2="384" stroke="#D8BA8E" stroke-width="1"/>`;

      // Two Ceramic Mugs on Coffee Table (Cloud Clink Cups!)
      const cups = v2?.cups || { him: {}, her: {} };
      const himSteaming = Boolean(cups.him?.steaming);
      const herSteaming = Boolean(cups.her?.steaming);
      const mugsSvg = `
        <g transform="translate(948, 386)">
          <!-- His Ceramic Mug (Slate Blue Glaze) -->
          <rect x="4" y="8" width="16" height="15" rx="4" fill="#6E8EA0" stroke="#4D6A7B" stroke-width="1.1"/>
          <path d="M 20 11 C 25 11 25 19 20 19" fill="none" stroke="#4D6A7B" stroke-width="1.5"/>
          ${himSteaming ? `<path class="wn-steam-wisp" d="M 10 5 Q 8 0 12 -5" fill="none" stroke="rgba(255,250,242,0.78)" stroke-width="1.4" stroke-linecap="round"/><path class="wn-steam-wisp is-delay" d="M 15 4 Q 17 -1 14 -6" fill="none" stroke="rgba(255,250,242,0.68)" stroke-width="1.2" stroke-linecap="round"/>` : ""}
          <!-- Her Ceramic Mug (Warm Rose Clay Glaze) -->
          <rect x="30" y="9" width="16" height="14" rx="4" fill="#D58678" stroke="#A65E52" stroke-width="1.1"/>
          <path d="M 46 12 C 51 12 51 19 46 19" fill="none" stroke="#A65E52" stroke-width="1.5"/>
          ${herSteaming ? `<path class="wn-steam-wisp" d="M 36 6 Q 34 1 38 -4" fill="none" stroke="rgba(255,250,242,0.78)" stroke-width="1.4" stroke-linecap="round"/><path class="wn-steam-wisp is-delay" d="M 41 5 Q 43 0 40 -5" fill="none" stroke="rgba(255,250,242,0.68)" stroke-width="1.2" stroke-linecap="round"/>` : ""}
          ${cups.bothSteaming ? `<text x="25" y="-4" text-anchor="middle" font-size="11" fill="#F0C066">✦</text>` : ""}
        </g>`;

      // Per-Pane Sky Details (Real Astronomical Daylight/Night & Volumetric Clouds)
      const leftSkyDetails = this.buildPaneSkyDetails(lPhase, leftSky, true);
      const rightSkyDetails = this.buildPaneSkyDetails(rPhase, rightSky, false);

      const leftCityName = windowMode === "her" ? profile?.her?.city || "太原" : profile?.him?.city || "上海";
      const rightCityName = windowMode === "him" ? profile?.him?.city || "上海" : profile?.her?.city || "太原";

      // Draped Sheer Linen Curtains (Open vs Closed!)
      const curtainsSvg = curtainsOpen
        ? `<g class="wn-curtain-sway" opacity="0.88">
             <path d="M 412 52 L 468 52 C 454 148 446 218 456 286 L 412 286 Z" fill="${wp.curtainFill}" stroke="${wp.curtainShade}" stroke-width="1.2"/>
             <path d="M 426 54 C 424 146 420 218 424 285 M 444 54 C 438 148 434 218 440 285" fill="none" stroke="${wp.curtainShade}" stroke-width="1.2" opacity="0.65"/>
             <path d="M 788 52 L 732 52 C 746 148 754 218 744 286 L 788 286 Z" fill="${wp.curtainFill}" stroke="${wp.curtainShade}" stroke-width="1.2"/>
             <path d="M 774 54 C 776 146 780 218 776 285 M 756 54 C 762 148 766 218 760 285" fill="none" stroke="${wp.curtainShade}" stroke-width="1.2" opacity="0.65"/>
           </g>`
        : `<g opacity="0.93">
             <path d="M 412 52 L 598 52 L 596 286 L 412 286 Z" fill="${wp.curtainFill}" stroke="${wp.curtainShade}" stroke-width="1.2"/>
             <path d="M 602 52 L 788 52 L 788 286 L 604 286 Z" fill="${wp.curtainFill}" stroke="${wp.curtainShade}" stroke-width="1.2"/>
             <path d="M 455 54 L 452 285 M 505 54 L 502 285 M 555 54 L 552 285 M 648 54 L 650 285 M 698 54 L 700 285 M 748 54 L 750 285" stroke="${wp.curtainShade}" stroke-width="1.3" opacity="0.65"/>
           </g>`;

      return `
        <svg class="wn-room-svg" viewBox="0 0 1200 610" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <defs>
            <linearGradient id="wnWallGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${wp.wallTop}"/>
              <stop offset="55%" stop-color="${wp.wallMid}"/>
              <stop offset="100%" stop-color="${wp.wallBot}"/>
            </linearGradient>
            <linearGradient id="wnFloorGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${wp.floorTop}"/>
              <stop offset="48%" stop-color="${wp.floorMid}"/>
              <stop offset="100%" stop-color="${wp.floorBot}"/>
            </linearGradient>
            <linearGradient id="wnMantelGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#F5ECE0"/>
              <stop offset="100%" stop-color="#E4D3BC"/>
            </linearGradient>
            <linearGradient id="wnIronGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#484340"/>
              <stop offset="100%" stop-color="#272422"/>
            </linearGradient>
            <linearGradient id="wnTrunkGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#A66B48"/>
              <stop offset="100%" stop-color="#76452B"/>
            </linearGradient>
            <linearGradient id="wnCloudNestGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#F8F0E3"/>
              <stop offset="100%" stop-color="#E5D5BE"/>
            </linearGradient>
            <linearGradient id="wnOakTable" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#C89867"/>
              <stop offset="100%" stop-color="#9A6B40"/>
            </linearGradient>
            <linearGradient id="wnSkyLeft" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${leftSky.top}"/>
              <stop offset="56%" stop-color="${leftSky.mid}"/>
              <stop offset="100%" stop-color="${leftSky.bot}"/>
            </linearGradient>
            <linearGradient id="wnSkyRight" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${rightSky.top}"/>
              <stop offset="56%" stop-color="${rightSky.mid}"/>
              <stop offset="100%" stop-color="${rightSky.bot}"/>
            </linearGradient>
            <linearGradient id="wnSunShaft" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="rgba(255, 241, 198, 0.48)"/>
              <stop offset="100%" stop-color="rgba(255, 241, 198, 0)"/>
            </linearGradient>
            <clipPath id="wnWinClipL"><path d="M 426 278 L 426 112 C 426 70 596 58 596 58 L 596 278 Z"/></clipPath>
            <clipPath id="wnWinClipR"><path d="M 604 278 L 604 58 C 604 58 774 70 774 112 L 774 278 Z"/></clipPath>
            <mask id="wnArchCutoutMask">
              <rect x="0" y="0" width="1200" height="610" fill="#FFFFFF"/>
              <path d="M 426 278 L 426 112 C 426 70 596 58 600 58 C 604 58 774 70 774 112 L 774 278 Z" fill="#000000"/>
            </mask>
          </defs>

          <!-- Architectural Wall, French Wainscoting & Soft Top Molding (Punched Transparent Arch for Real Vista!) -->
          <g mask="url(#wnArchCutoutMask)">
            <rect x="0" y="0" width="1200" height="424" fill="url(#wnWallGrad)"/>
            <rect x="0" y="298" width="1200" height="126" fill="${wp.wainscot}"/>
          </g>
          <line x1="0" y1="298" x2="1200" y2="298" stroke="${wp.trim}" stroke-width="3"/>
          <line x1="0" y1="301" x2="1200" y2="301" stroke="${wp.wainscotHi}" stroke-width="1.2" opacity="0.6"/>
          <g stroke="${wp.trim}" stroke-width="1.2" opacity="0.52" fill="none">
            <rect x="24" y="314" width="120" height="90" rx="3"/>
            <rect x="330" y="314" width="140" height="90" rx="3"/>
            <rect x="500" y="314" width="200" height="90" rx="3"/>
            <rect x="730" y="314" width="140" height="90" rx="3"/>
            <rect x="1030" y="314" width="140" height="90" rx="3"/>
          </g>
          <rect x="0" y="416" width="1200" height="12" fill="${wp.trim}"/>

          <!-- Warm Oak Floorboards with Contact Shading -->
          <rect x="0" y="428" width="1200" height="182" fill="url(#wnFloorGrad)"/>
          <rect x="0" y="428" width="1200" height="14" fill="rgba(48, 28, 12, 0.1)"/>
          <g stroke="${wp.floorLine}" stroke-width="1.2">
            <line x1="0" y1="454" x2="1200" y2="454"/><line x1="0" y1="486" x2="1200" y2="486"/>
            <line x1="0" y1="524" x2="1200" y2="524"/><line x1="0" y1="566" x2="1200" y2="566"/>
            <line x1="180" y1="428" x2="90" y2="610"/><line x1="420" y1="428" x2="360" y2="610"/>
            <line x1="600" y1="428" x2="600" y2="610"/><line x1="780" y1="428" x2="840" y2="610"/>
            <line x1="1020" y1="428" x2="1110" y2="610"/>
          </g>

          <!-- Deep-Recessed Arched Twin-City Panoramic Window (Transparent Glass Over Real Painted Ghibli Vista!) -->
          <g class="wn-window-group">
            <g mask="url(#wnArchCutoutMask)">
              <path d="M 408 290 L 408 109 C 408 44 600 36 600 36 C 600 36 792 44 792 109 L 792 290 Z" fill="#E6D5BE" stroke="#C2A786" stroke-width="3"/>
              <path d="M 418 282 L 418 111 C 418 54 600 47 600 47 C 600 47 782 54 782 111 L 782 282 Z" fill="#C9B294"/>
            </g>
            <!-- Subtle Inner Wood Arch Shadow Rim -->
            <path d="M 426 278 L 426 112 C 426 70 596 58 600 58 C 604 58 774 70 774 112 L 774 278" fill="none" stroke="rgba(72, 48, 28, 0.28)" stroke-width="3"/>
            <!-- Subtle Glass Diagonal Reflection -->
            <path d="M 442 104 L 478 70 L 494 70 L 442 122 Z" fill="rgba(255,255,255,0.09)"/>
            <path d="M 628 112 L 664 76 L 678 76 L 628 128 Z" fill="rgba(255,255,255,0.09)"/>
            <!-- Mullion Crossbars, Curtains & Sill -->
            <line x1="600" y1="54" x2="600" y2="282" stroke="#DEC9AC" stroke-width="6"/>
            <line x1="424" y1="184" x2="776" y2="184" stroke="#DEC9AC" stroke-width="3.5" opacity="0.88"/>
            ${curtainsSvg}
            <rect x="394" y="278" width="412" height="16" rx="6" fill="#E4CFB4" stroke="#BA9A74" stroke-width="1.6"/>
            <line x1="402" y1="282" x2="798" y2="282" stroke="rgba(255,250,242,0.55)" stroke-width="1.2"/>
            <!-- Subtle City Temperature Glass Pills -->
            <rect x="440" y="250" width="104" height="20" rx="10" fill="rgba(20, 14, 10, 0.52)"/>
            <text x="492" y="264" text-anchor="middle" font-size="10.5" fill="#FFF8EE" font-family="'Noto Serif SC', serif">${esc(leftCityName)} · ${typeof leftW.tempC === "number" ? `${leftW.tempC}°C` : esc(leftW.label)}</text>
            <rect x="656" y="250" width="104" height="20" rx="10" fill="rgba(20, 14, 10, 0.52)"/>
            <text x="708" y="264" text-anchor="middle" font-size="10.5" fill="#FFF8EE" font-family="'Noto Serif SC', serif">${esc(rightCityName)} · ${typeof rightW.tempC === "number" ? `${rightW.tempC}°C` : esc(rightW.label)}</text>
          </g>

          ${sunAlpha > 0.05 ? `<polygon points="434,278 766,278 886,580 314,580" fill="url(#wnSunShaft)" opacity="${sunAlpha}"/>` : ""}
          ${garlandSvg}
          ${festivalSvg}

          <!-- Left Wing: Fireplace + Souvenirs -->
          ${fireplaceSvg}
          <g transform="translate(86, 250)">${souvenirArt}</g>

          <!-- Left-Mid: Vintage Vinyl Turntable Stand with Spinning LP Platter -->
          <g>
            <ellipse cx="344" cy="476" rx="54" ry="8.5" fill="rgba(42, 24, 10, 0.2)"/>
            <rect x="296" y="388" width="96" height="68" rx="7" fill="url(#wnOakTable)" stroke="#7A502E" stroke-width="1.6"/>
            <line x1="302" y1="422" x2="386" y2="422" stroke="rgba(96,58,28,0.34)" stroke-width="1.2"/>
            <circle cx="344" cy="405" r="2.2" fill="#E6C38A"/><circle cx="344" cy="439" r="2.2" fill="#E6C38A"/>
            <line x1="308" y1="456" x2="304" y2="474" stroke="#7A502E" stroke-width="4" stroke-linecap="round"/>
            <line x1="380" y1="456" x2="384" y2="474" stroke="#7A502E" stroke-width="4" stroke-linecap="round"/>
            <rect x="304" y="362" width="80" height="26" rx="5" fill="#D5AB7D" stroke="#8C6038" stroke-width="1.4"/>
            <g class="wn-vinyl-platter" style="transform-origin: 338px 364px;">
              <ellipse cx="338" cy="364" rx="22" ry="7.4" fill="#1F1B18"/>
              <ellipse cx="338" cy="364" rx="15" ry="5" fill="none" stroke="rgba(255,235,205,0.24)" stroke-width="0.9"/>
              <path d="M 322 364 A 16 5.2 0 0 1 338 359" fill="none" stroke="rgba(255,245,220,0.38)" stroke-width="1.2" stroke-linecap="round"/>
              <ellipse cx="338" cy="364" rx="7.5" ry="2.7" fill="#C96D59"/>
              <circle cx="338" cy="364" r="1.4" fill="#F8E7CE"/>
            </g>
            <path d="M 372 362 L 351 366" stroke="#E8D4B7" stroke-width="2" stroke-linecap="round"/>
            <text class="wn-vinyl-note" x="348" y="346" font-size="15" fill="#E8AE60" font-family="Georgia, serif">♪</text>
          </g>

          <!-- Mid-Right: Slender Mid-Century Oak Plant Stand -->
          <g>
            <ellipse cx="832" cy="456" rx="34" ry="7" fill="rgba(42, 24, 10, 0.16)"/>
            <line x1="812" y1="396" x2="804" y2="454" stroke="#8C6038" stroke-width="4" stroke-linecap="round"/>
            <line x1="852" y1="396" x2="860" y2="454" stroke="#8C6038" stroke-width="4" stroke-linecap="round"/>
            <line x1="808" y1="430" x2="856" y2="430" stroke="#A6764A" stroke-width="2.6" stroke-linecap="round"/>
            <rect x="794" y="388" width="76" height="10" rx="4" fill="#C59667" stroke="#855B36" stroke-width="1.4"/>
          </g>

          <!-- Centerpiece: Woven Circular Rug + Twin-Pet Warm Nest + Ceramic Bowls -->
          <g>
            <ellipse cx="600" cy="530" rx="246" ry="60" fill="rgba(42, 24, 10, 0.12)"/>
            <ellipse cx="600" cy="526" rx="242" ry="58" fill="${wp.rugOuter}" stroke="${wp.rugAccent}" stroke-width="3"/>
            <ellipse cx="600" cy="526" rx="206" ry="47" fill="${wp.rugInner}" stroke="${wp.rugAccent}" stroke-width="1.6" stroke-dasharray="8 6"/>
            ${CD.buildNestSvg(home?.decor?.nest)}
            <g transform="translate(414, 524)">
              <ellipse cx="18" cy="14" rx="18" ry="6.5" fill="#E8D5BF" stroke="#B69777" stroke-width="1.3"/>
              <ellipse cx="18" cy="12" rx="12" ry="4" fill="#A66D42"/>
              <ellipse cx="52" cy="18" rx="15" ry="5.5" fill="#E8D5BF" stroke="#B69777" stroke-width="1.3"/>
              <ellipse cx="52" cy="16" rx="10" ry="3.4" fill="#9BC3D6"/>
            </g>
          </g>

          <!-- Right Wing: Oak Coffee Table (Night Lamp + Two Ceramic Clink Mugs + Fortune Canister) -->
          <g>
            <ellipse cx="964" cy="505" rx="102" ry="11" fill="rgba(42, 24, 10, 0.2)"/>
            <rect x="858" y="408" width="212" height="16" rx="6" fill="url(#wnOakTable)" stroke="#825732" stroke-width="1.6"/>
            <line x1="866" y1="412" x2="1062" y2="412" stroke="rgba(255,244,224,0.35)" stroke-width="1.2"/>
            <rect x="874" y="424" width="180" height="58" rx="4" fill="#A27146" stroke="#7A5230" stroke-width="1.4"/>
            <line x1="882" y1="482" x2="878" y2="504" stroke="#7A5230" stroke-width="4.5" stroke-linecap="round"/>
            <line x1="1046" y1="482" x2="1050" y2="504" stroke="#7A5230" stroke-width="4.5" stroke-linecap="round"/>
            ${lampArt}
            ${mugsSvg}
            <!-- Brass Fortune Slip Canister -->
            <g transform="translate(1030, 368)">
              <line x1="11" y1="6" x2="14" y2="20" stroke="#DFC092" stroke-width="2.4" stroke-linecap="round"/>
              <line x1="18" y1="3" x2="18" y2="20" stroke="#E8C99A" stroke-width="2.4" stroke-linecap="round"/>
              <line x1="25" y1="7" x2="22" y2="20" stroke="#C45D4E" stroke-width="2.4" stroke-linecap="round"/>
              <rect x="7" y="16" width="22" height="26" rx="5" fill="#B68243" stroke="#855A28" stroke-width="1.4"/>
              <text x="18" y="33" text-anchor="middle" font-size="9.5" fill="#FFF7E6" font-family="'Noto Serif SC', serif">签</text>
            </g>
          </g>

          <!-- Right Entry: Linen Corkboard (Above) + Vintage Walnut & Brass Wall Letter Rack (Below) -->
          <g transform="translate(1088, 144)">
            <rect x="0" y="0" width="96" height="122" rx="8" fill="#D9BE99" stroke="#9C754B" stroke-width="4"/>
            <rect x="6" y="6" width="84" height="110" rx="4" fill="#E6D2B5"/>
          </g>
          <g transform="translate(1092, 300)">
            <rect x="6" y="10" width="60" height="62" rx="8" fill="#7D5435" stroke="#53341E" stroke-width="1.5"/>
            <rect x="11" y="15" width="50" height="52" rx="5" fill="#936542" stroke="#B68B5A" stroke-width="0.9"/>
            <g transform="translate(14, 18) rotate(-5)">
              <rect x="0" y="0" width="38" height="24" rx="2.5" fill="#FAF2E1" stroke="#C5A67C" stroke-width="1"/>
              <path d="M 1 2 L 19 14 L 37 2" fill="none" stroke="#C5A67C" stroke-width="1"/>
              <circle cx="19" cy="13" r="3.2" fill="#C25243"/>
            </g>
            <g transform="translate(20, 26) rotate(4)">
              <rect x="0" y="0" width="36" height="22" rx="2.5" fill="#FFFBF2" stroke="#C5A67C" stroke-width="1"/>
              <path d="M 1 2 L 18 13 L 35 2" fill="none" stroke="#C5A67C" stroke-width="1"/>
              <circle cx="18" cy="12" r="2.8" fill="#CFA15A"/>
            </g>
            <path d="M 10 42 L 62 42 L 58 60 L 14 60 Z" fill="rgba(182, 134, 68, 0.88)" stroke="#6B4523" stroke-width="1.2"/>
            <line x1="16" y1="50" x2="56" y2="50" stroke="#F4DBA6" stroke-width="1.3" opacity="0.72"/>
            <circle cx="22" cy="67" r="2.2" fill="#E6C282"/><circle cx="36" cy="67" r="2.2" fill="#E6C282"/><circle cx="50" cy="67" r="2.2" fill="#E6C282"/>
          </g>
        </svg>`;
    }

    /* ==================== 3. SURGICAL ZERO-FLICKER STATE PATCHING ==================== */
    syncState(instantPets = false) {
      if (!this.container) return;
      const shell = this.container.querySelector("#wn-cottage-shell");
      if (!shell) return;

      const st = this.host.getState();
      const home = st.home;
      const v2 = st.cottageV2 || { cups: { him: {}, her: {} }, notes: [], prefs: { curtainsOpen: true, windowMode: "split", mixer: {} } };
      const profile = st.profile;
      const pets = st.pets || [];
      const cat = pets.find((p) => p.species === "cat") || { id: "pet_cat", species: "cat", name: "糯米", breed: "orange", accessory: "none", mood: "cozy", level: 1 };
      const dog = pets.find((p) => p.species === "dog") || { id: "pet_dog", species: "dog", name: "豆包", breed: "shiba", accessory: "none", mood: "cozy", level: 1 };
      const weather = st.twinWeather || null;
      const souvenirs = st.souvenirs || [];
      const festivalTheme = v2.prefs?.festivalTheme || "auto";
      const togetherActive = Boolean(st.togetherMode?.active);
      const festival = CD.detectCottageFestival(profile, st.reunions, festivalTheme, null, st.togetherMode);

      // Patch Pixel-Locked 1440x900 Photorealistic Festival Living Room Plate (Lazy-Loaded On Demand)
      const festImg = shell.querySelector("#wn-room-festival-photo");
      const festId = festival.id || "none";
      const festUrl = festival.plateUrl || (CD.getFestivalPlateUrl ? CD.getFestivalPlateUrl(festId) : "");
      if (festImg) {
        if (festId !== "none" && festUrl) {
          if (festImg.dataset.festId !== festId) {
            festImg.dataset.festId = festId;
            festImg.classList.remove("is-loaded");
            shell.classList.remove("has-festival-loaded");
            festImg.hidden = false;
            festImg.onload = () => {
              if (festImg.dataset.festId === festId) {
                festImg.classList.add("is-loaded");
                shell.classList.add("has-festival-loaded");
              }
            };
            festImg.onerror = () => {
              festImg.classList.remove("is-loaded");
              shell.classList.remove("has-festival-loaded");
              festImg.hidden = true;
            };
            festImg.src = festUrl;
            if (festImg.complete && festImg.naturalWidth > 0) {
              festImg.classList.add("is-loaded");
              shell.classList.add("has-festival-loaded");
            }
          } else if (festImg.complete && festImg.naturalWidth > 0) {
            festImg.classList.add("is-loaded");
            shell.classList.add("has-festival-loaded");
          }
        } else if (festImg.dataset.festId !== "none") {
          festImg.dataset.festId = "none";
          festImg.classList.remove("is-loaded");
          shell.classList.remove("has-festival-loaded");
          festImg.hidden = true;
          festImg.removeAttribute("src");
        }
      }
      const festLayer = shell.querySelector("#wn-festival-layer");
      if (festLayer && festLayer.innerHTML) festLayer.innerHTML = "";
      shell.dataset.festival = festId;
      if (["valentine", "christmas", "newyear", "birthday", "reunion", "spring", "lantern"].includes(festId) && this.petPositions.pet_cat?.zone === "sofa" && this.petPositions.pet_cat.x < 60.2) {
        this.petPositions.pet_cat.x = 61.2;
      }

      // Real outdoor astronomical sky phase per city
      const leftPhase = this.resolveCitySkyPhase(weather?.him);
      const rightPhase = this.resolveCitySkyPhase(weather?.her);
      const bothNight = leftPhase === "night" && rightPhase === "night";
      const isEveningOrNight = leftPhase === "night" || rightPhase === "night" || leftPhase === "dusk" || rightPhase === "dusk";
      const herTemp = Number(weather?.her?.tempC);
      const himTemp = Number(weather?.him?.tempC);
      // Fireplace lights when chilly (<=14°C), evening/night, or warmly welcoming a real-world reunion!
      const isCold = (Number.isFinite(herTemp) && herTemp <= 14) || (Number.isFinite(himTemp) && himTemp <= 14);
      const fireOn = isEveningOrNight || isCold || togetherActive;
      // Unrestricted 4-level table lamp (works both daytime & nighttime!):
      // - Default: Daytime starts OFF (0), Sunset/Night/Candlelight defaults ON (2)
      // - Anytime either partner taps the lamp, cycles 0(关灯) → 1(柔光) → 2(暖亮) → 3(通明) → 0 and syncs live!
      const isEveningLampWindow = isEveningOrNight || document.body.classList.contains("is-candlelight");
      this.isEveningLampWindow = isEveningLampWindow;
      const cycle = getEveningCycleKey();
      const cloudLamp = v2?.prefs?.lampState;
      const cloudValid = cloudLamp && cloudLamp.cycle === cycle && Number.isInteger(cloudLamp.level);
      const localValid = this.lampManualPref && this.lampManualPref.cycle === cycle && Number.isInteger(this.lampManualPref.level);
      let chosen = null;
      if (cloudValid && localValid) {
        const cTs = Date.parse(cloudLamp.updatedAt || "") || 0;
        const lTs = Date.parse(this.lampManualPref.updatedAt || "") || 0;
        chosen = cTs >= lTs ? cloudLamp : this.lampManualPref;
      } else if (cloudValid) {
        chosen = cloudLamp;
      } else if (localValid) {
        chosen = this.lampManualPref;
      }
      let lampLevel = isEveningLampWindow ? 2 : 0;
      if (chosen) {
        lampLevel = Math.max(0, Math.min(3, chosen.level));
        if (chosen === cloudLamp && (!localValid || chosen.updatedAt !== this.lampManualPref.updatedAt)) {
          this.lampManualPref = { cycle: cloudLamp.cycle, level: lampLevel, by: cloudLamp.by, updatedAt: cloudLamp.updatedAt };
          try { localStorage.setItem(LAMP_STORAGE_KEY, JSON.stringify(this.lampManualPref)); } catch {}
        }
      }
      this.currentLampLevel = lampLevel;
      const lampOn = lampLevel > 0;
      const lampOffNight = isEveningLampWindow && lampLevel === 0;
      const warmRim = fireOn || lampOn || togetherActive;

      const isDusk = !bothNight && (leftPhase === "dusk" || rightPhase === "dusk");
      shell.classList.toggle("is-dusk-glow", isDusk);
      shell.classList.toggle("is-night-glow", bothNight);
      shell.classList.remove("is-goodnight");
      shell.classList.toggle("is-together-bliss", togetherActive);
      shell.classList.toggle("is-fire-lit", fireOn);
      shell.classList.toggle("is-lamp-lit", lampOn);
      shell.classList.toggle("is-lamp-off-night", lampOffNight);
      shell.dataset.lampLevel = String(lampLevel);
      shell.classList.remove("is-curtains-closed");
      shell.classList.toggle("is-vinyl-playing", CD.CottageAudio.hasActiveSound());

      const tipLamp = shell.querySelector("#wn-tip-lamp");
      if (tipLamp) {
        tipLamp.textContent = LAMP_LEVEL_META[lampLevel]?.tip || "💡 轻点调节台灯亮度或开关";
      }

      // Patch Live Twin-City Window Weather & Temp Badges (Hidden by default; toggle on window click!)
      const winBar = shell.querySelector("#wn-win-weather-bar");
      const badgeHim = shell.querySelector("#wn-win-badge-him");
      const badgeHer = shell.querySelector("#wn-win-badge-her");
      if (winBar && badgeHim && badgeHer) {
        winBar.hidden = !this.showWindowWeather;
        winBar.classList.toggle("is-visible", Boolean(this.showWindowWeather));
        const tipWin = shell.querySelector("#wn-tip-window");
        if (tipWin) tipWin.textContent = this.showWindowWeather ? "🪟 再次点击隐藏天气" : "🪟 点击查看双城天气";
        const himCity = profile?.him?.city || "上海";
        const herCity = profile?.her?.city || "太原";
        const buildBadgeHtml = (city, w, suffix = "") => {
          const temp = typeof w?.tempC === "number" ? `${Math.round(w.tempC)}°C` : "";
          const lbl = w?.label ? String(w.label).slice(0, 3) : "";
          const meta = [temp, lbl].filter(Boolean).join(" ");
          return `<span class="wn-wb-city">${esc(city)}${suffix}</span>${meta ? `<span class="wn-wb-meta">${esc(meta)}</span>` : ""}`;
        };
        const wMode = togetherActive ? "together" : (v2.prefs?.windowMode || "split");
        winBar.classList.toggle("is-together", wMode !== "split");
        if (togetherActive) {
          const activeCity = st.togetherMode?.city || (st.viewer?.role === "her" ? herCity : himCity);
          const activeW = st.viewer?.role === "her" ? weather?.her : weather?.him;
          const html = buildBadgeHtml(activeCity, activeW, " ✦");
          if (badgeHim.dataset.html !== html) { badgeHim.dataset.html = html; badgeHim.innerHTML = html; }
          badgeHer.hidden = true;
        } else if (wMode === "him") {
          const html = buildBadgeHtml(himCity, weather?.him, " · 全景");
          if (badgeHim.dataset.html !== html) { badgeHim.dataset.html = html; badgeHim.innerHTML = html; }
          badgeHer.hidden = true;
        } else if (wMode === "her") {
          const html = buildBadgeHtml(herCity, weather?.her, " · 全景");
          if (badgeHim.dataset.html !== html) { badgeHim.dataset.html = html; badgeHim.innerHTML = html; }
          badgeHer.hidden = true;
        } else {
          const hHtml = buildBadgeHtml(himCity, weather?.him);
          const rHtml = buildBadgeHtml(herCity, weather?.her);
          if (badgeHim.dataset.html !== hHtml) { badgeHim.dataset.html = hHtml; badgeHim.innerHTML = hHtml; }
          if (badgeHer.dataset.html !== rHtml) { badgeHer.dataset.html = rHtml; badgeHer.innerHTML = rHtml; }
          badgeHer.hidden = false;
        }
      }

      // Photorealistic living room plates stay mounted permanently (zero DOM/SVG rebuilds, pure GPU opacity cross-fade!)

      // Patch Plant SVG & Tip
      const plantSlot = shell.querySelector("#wn-plant-slot");
      const plantHtml = CD.buildPlantSvg(home?.decor?.plant, home?.plantStage?.stage || 2);
      if (plantSlot && plantSlot.dataset.sig !== `${home?.decor?.plant}:${home?.plantStage?.stage}`) {
        plantSlot.dataset.sig = `${home?.decor?.plant}:${home?.plantStage?.stage}`;
        plantSlot.innerHTML = plantHtml;
      }
      const tipPlant = shell.querySelector("#wn-tip-plant");
      if (tipPlant) tipPlant.textContent = `🌱 ${home?.plantStage?.name || "舒展双叶"} · 羁绊成长 ${home?.plantExp || 0}`;

      // Patch Twin Custom-Selectable Borderless Walnut Wall Frames (#wn-wf-1 left + #wn-wf-3 right) with Auto-Crop Framing
      const visiblePhotos = (st.photos || []).filter((p) => !p.isSealed);
      const starredFirst = [...visiblePhotos.filter((p) => p.isStarred), ...visiblePhotos.filter((p) => !p.isStarred)];
      const customFrames = v2.prefs?.wallFrames || {};
      const byId = new Map(visiblePhotos.map((p) => [p.id, p]));
      const parseFramePref = (raw) => {
        if (!raw) return { id: "", x: 50, y: 26, zoom: 1 };
        if (typeof raw === "string") return { id: raw, x: 50, y: 26, zoom: 1 };
        return {
          id: String(raw.id || ""),
          x: Number.isFinite(Number(raw.x)) ? Math.max(0, Math.min(100, Number(raw.x))) : 50,
          y: Number.isFinite(Number(raw.y)) ? Math.max(0, Math.min(100, Number(raw.y))) : 26,
          zoom: Number.isFinite(Number(raw.zoom)) ? Math.max(1, Math.min(2.4, Number(raw.zoom))) : 1
        };
      };
      const resolveFrameSlot = (slotKey, fallbackIdx) => {
        const pref = parseFramePref(customFrames[slotKey]);
        if (pref.id === "__none__") return { ph: null, x: 50, y: 26, zoom: 1 };
        if (pref.id && byId.has(pref.id)) return { ph: byId.get(pref.id), x: pref.x, y: pref.y, zoom: pref.zoom };
        return { ph: starredFirst[fallbackIdx] || null, x: 50, y: 26, zoom: 1 };
      };
      const hasValidThumb = (p) =>
        Boolean(p && typeof p.thumbData === "string" && (p.thumbData.startsWith("data:image/") || p.thumbData.startsWith("/api/")));
      [
        { sel: "#wn-wf-1", slot: "frame1", fbIdx: 1, label: "右墙左画框" },
        { sel: "#wn-wf-3", slot: "frame2", fbIdx: 0, label: "右墙右画框" }
      ].forEach(({ sel, slot, fbIdx, label }) => {
        const frameEl = shell.querySelector(sel);
        if (!frameEl) return;
        const { ph, x, y, zoom } = resolveFrameSlot(slot, fbIdx);
        frameEl.hidden = false;
        if (!ph) {
          if (frameEl.dataset.sig === "empty") return;
          frameEl.dataset.sig = "empty";
          frameEl.classList.add("is-empty");
          frameEl.classList.remove("is-loading");
          frameEl.dataset.photoId = "";
          frameEl.title = `点击为${label}挑选照片与裁剪构图`;
          frameEl.innerHTML = `<span class="wn-wf-empty-ico" aria-hidden="true">+</span>`;
          return;
        }
        if (!hasValidThumb(ph)) {
          // Transient SWR shell before full /bootstrap arrives: show warm shimmer without locking real signature!
          const pendingSig = `pending:${ph.id}`;
          if (frameEl.dataset.sig === pendingSig) return;
          frameEl.dataset.sig = pendingSig;
          frameEl.classList.remove("is-empty");
          frameEl.classList.add("is-loading");
          frameEl.dataset.photoId = ph.id;
          frameEl.title = `${ph.caption || ph.city || label} · 正在加载相片…`;
          frameEl.innerHTML = `<span class="wn-wf-clip wn-wf-shimmer" aria-hidden="true"></span>`;
          return;
        }
        const thumbTail = ph.thumbData.slice(-16);
        const fSig = `${ph.id}:${ph.filterStyle || ""}:${x}:${y}:${zoom}:${ph.thumbData.length}:${thumbTail}`;
        const existingImg = frameEl.querySelector("img");
        if (frameEl.dataset.sig === fSig && existingImg && existingImg.complete && existingImg.naturalWidth > 0) return;
        frameEl.dataset.sig = fSig;
        frameEl.classList.remove("is-empty", "is-loading");
        frameEl.dataset.photoId = ph.id;
        frameEl.dataset.cropX = String(x);
        frameEl.dataset.cropY = String(y);
        frameEl.dataset.cropZoom = String(zoom);
        frameEl.title = `${ph.caption || ph.city || label} · 点击更换照片或微调裁剪`;
        const lutCls = ph.filterStyle && ph.filterStyle !== "original" ? `lut-${esc(ph.filterStyle)}` : "";
        const imgStyle = `object-position:${x}% ${y}%;transform:scale(${zoom});transform-origin:${x}% ${y}%;`;
        frameEl.innerHTML = `<span class="wn-wf-clip"><img data-thumb-pid="${esc(ph.id)}" class="${lutCls}" src="${ph.thumbData}" alt="${esc(ph.caption || label)}" style="${imgStyle}" loading="eager" decoding="sync" draggable="false"></span>`;
        const newImg = frameEl.querySelector("img");
        if (newImg) {
          newImg.onerror = () => {
            if (frameEl.dataset.sig === fSig) frameEl.dataset.sig = "";
          };
        }
      });

      // Left-of-Window Visit Chronicle (#wn-wf-2): sits cleanly over the woven wall tapestry!
      const visitFrameEl = shell.querySelector("#wn-wf-2");
      if (visitFrameEl) {
        visitFrameEl.hidden = false;
        visitFrameEl.classList.add("is-visitbook");
        visitFrameEl.classList.remove("is-empty", "is-loading");
        visitFrameEl.title = "点击查看振国与娜娜的来访时间记录";
        visitFrameEl.setAttribute("aria-label", "小屋来访手札 · 点击查看振国与娜娜到访时间与次数");
        if (visitFrameEl.dataset.sig !== "vb-clean-tip") {
          visitFrameEl.dataset.sig = "vb-clean-tip";
          visitFrameEl.innerHTML = `<span class="wn-hotspot-tip">📖 双城来访手札</span>`;
        }
      }
      // Check unseen confiscated hiding-spot alerts whenever live bootstrap refreshes state
      this.checkConfiscatedAlerts(st, { isBoot: true });

      // Patch Corkboard Mini Sticky Notes
      const corkEl = shell.querySelector("#wn-cork-sticky-layer");
      if (corkEl) {
        corkEl.innerHTML = (v2.notes || []).slice(0, 3).map((n) => {
          const nc = CD.NOTE_COLORS[n.color] || CD.NOTE_COLORS.butter;
          return `<div class="wn-mini-sticky" style="background:${nc.bg};border-color:${nc.border};transform:rotate(${n.tilt || 0}deg);">${esc(n.text)}</div>`;
        }).join("");
      }

      // Patch Mail Badge, Cups Tip & Fireplace Tip
      const myRole = st.viewer?.role || "him";
      const unreadLetters = (st.letters || []).filter((l) => !l.isOpened && !l.isLocked && l.author !== myRole);
      const waitingPrompts = (st.prompts || []).filter(
        (q) => !q.bothAnswered && ((myRole === "him" && q.herAnswered) || (myRole === "her" && q.himAnswered))
      );
      const mailCount = unreadLetters.length + waitingPrompts.length;
      const mailBadge = shell.querySelector("#wn-mail-badge");
      if (mailBadge) {
        mailBadge.hidden = mailCount === 0;
        mailBadge.textContent = String(mailCount);
      }
      const tipMail = shell.querySelector("#wn-tip-mailbox");
      if (tipMail) tipMail.textContent = mailCount > 0 ? `✉ 有 ${mailCount} 份新信件/盲盒待拆` : "✉ 火漆信箱与盲盒慢问答";
      const tipFp = shell.querySelector("#wn-tip-fireplace");
      if (tipFp) tipFp.textContent = `🔥 暖炉与城市纪念架（已藏 ${souvenirs.length} 件）`;
      const tipCups = shell.querySelector("#wn-tip-cups");
      if (tipCups) {
        tipCups.textContent = v2.cups?.bothSteaming
          ? `🥂 云干杯中 · ${v2.cups.him.drink} ⇄ ${v2.cups.her.drink}`
          : "☕ 倒一杯热饮 · 跨越千里云干杯";
      }

      // Keep Cottage scene pure & text-free: remove festival season/countdown HUD corner pill (show pill only when physically together)
      const hudLeft = shell.querySelector("#wn-hud-left");
      this.syncPresenceVisual(shell);
      if (hudLeft) {
        const pills = [];
        if (festival.isTogether) {
          const togetherText = festival.pill || festival.label;
          if (togetherText) {
            pills.push(`<button type="button" class="wn-hud-pill is-festival is-together" data-hud-act="festival" title="点击切换或预览 14 套全年节日实景装扮">${esc(togetherText)}</button>`);
          }
        }
        const hudSig = pills.join("");
        if (hudLeft.dataset.sig !== hudSig) {
          hudLeft.dataset.sig = hudSig;
          hudLeft.innerHTML = hudSig;
        }
      }

      // When both partners meet in person, Nuomi & Doubao snuggle side-by-side on the front rug!
      if (togetherActive && !this.wasTogetherActive) {
        this.petPositions.pet_cat = { x: 43.2, y: 93.6, facingLeft: false, pose: "purring", zone: "rug", scale: 1.0, moveMs: 1100 };
        this.petPositions.pet_dog = { x: 56.8, y: 93.6, facingLeft: true, pose: "purring", zone: "rug", scale: 1.0, moveMs: 1100 };
      } else if (!togetherActive && this.wasTogetherActive) {
        this.petPositions.pet_cat = { x: 28.5, y: 92.4, facingLeft: false, pose: "cozy", zone: "rug", scale: 0.98, moveMs: 1200 };
        this.petPositions.pet_dog = { x: 71.5, y: 92.4, facingLeft: true, pose: "cozy", zone: "rug", scale: 0.98, moveMs: 1200 };
      }
      this.wasTogetherActive = togetherActive;
      const heartEl = shell.querySelector("#wn-together-heart");
      if (heartEl) heartEl.hidden = !togetherActive;

      // Render unified left-wall ceramic food & water bowls (synced across both partners via D1!) + vinyl turntable
      if (v2?.prefs?.petBowls) {
        this.syncBowlsFromCloud(v2.prefs.petBowls, { fromPulse: false, st, shell });
      }
      this.renderPetBowls(shell);
      const vtSlot = shell.querySelector("#wn-vt-art-slot");
      if (vtSlot && !vtSlot.dataset.ready && typeof CD.buildVinylTurntableSvg === "function") {
        vtSlot.dataset.ready = "1";
        vtSlot.innerHTML = CD.buildVinylTurntableSvg();
      }
      this.syncTurntableVisual(shell);

      // Patch Anatomically Realistic Storybook SVG Pets (never force-locked to sleep at night!)
      const nowMs = Date.now();
      const catBusy = nowMs < (this.petBusyUntil.pet_cat || 0);
      const dogBusy = nowMs < (this.petBusyUntil.pet_dog || 0);
      const effCatPose = togetherActive && !catBusy ? "purring" : this.petPositions.pet_cat.pose || cat.mood || "cozy";
      const effDogPose = togetherActive && !dogBusy ? "purring" : this.petPositions.pet_dog.pose || dog.mood || "cozy";

      const catSig = `svg-cat:${cat.breed}:${cat.accessory}:${effCatPose}:${warmRim}`;
      if (this.lastPetSig.pet_cat !== catSig) {
        this.lastPetSig.pet_cat = catSig;
        const slot = shell.querySelector("#wn-pet-actor-cat .wn-pet-art-slot");
        if (slot) slot.innerHTML = CD.buildCatSvg(cat, { pose: effCatPose, warmRim, idPrefix: "rm" });
      }
      const dogSig = `svg-dog:${dog.breed}:${dog.accessory}:${effDogPose}:${mailCount > 0}:${warmRim}`;
      if (this.lastPetSig.pet_dog !== dogSig) {
        this.lastPetSig.pet_dog = dogSig;
        const slot = shell.querySelector("#wn-pet-actor-dog .wn-pet-art-slot");
        if (slot) slot.innerHTML = CD.buildDogSvg(dog, { pose: effDogPose, holdingMail: mailCount > 0, warmRim, idPrefix: "rm" });
      }
      const zzzCat = shell.querySelector("#wn-pet-zzz-cat");
      const zzzDog = shell.querySelector("#wn-pet-zzz-dog");
      if (zzzCat) zzzCat.hidden = effCatPose !== "curled_sleep";
      if (zzzDog) zzzDog.hidden = effDogPose !== "curled_sleep";
      const tagCat = shell.querySelector("#wn-pet-tag-cat");
      const tagDog = shell.querySelector("#wn-pet-tag-dog");
      if (tagCat) tagCat.textContent = cat.name;
      if (tagDog) tagDog.textContent = dog.name;

      this.applyPetTransforms(instantPets);
      if (instantPets) requestAnimationFrame(() => this.applyPetTransforms(true));
      this.syncRugVisual(shell);
      this.syncCupsVisual(shell);
      this.centerMobileViewport(false);
    }

    centerMobileViewport(force) {
      if (window.innerWidth > 720) return;
      if (this.userPannedMobile && !force) return;
      const vp = this.container?.querySelector("#wn-cottage-viewport");
      if (!vp) return;
      const doCenter = () => {
        if (this.userPannedMobile && !force) return;
        const maxScroll = Math.max(0, vp.scrollWidth - vp.clientWidth);
        if (maxScroll > 20) {
          vp.scrollLeft = Math.round(maxScroll / 2);
          this.mobileCenteredOnce = true;
          this.updateMobileDots();
        }
      };
      doCenter();
      if (!this.mobileCenteredOnce || force) {
        requestAnimationFrame(() => requestAnimationFrame(doCenter));
      }
    }

    updateMobileDots() {
      const vp = this.container?.querySelector("#wn-cottage-viewport");
      const dots = this.container?.querySelectorAll("[data-pan-stop]");
      if (!vp || !dots?.length) return;
      const maxS = Math.max(1, vp.scrollWidth - vp.clientWidth);
      const ratio = vp.scrollLeft / maxS;
      const active = ratio < 0.28 ? "left" : ratio > 0.72 ? "right" : "center";
      dots.forEach((d) => d.classList.toggle("is-active", d.dataset.panStop === active));
    }

    computeDepthScale(yPct, zone = "rug") {
      if (zone === "sofa") return 0.76;
      // Smooth linear perspective depth scale from wall-base bowls (y=80 -> 0.84) to foreground rug (y=96 -> 1.03)
      const t = Math.max(0, Math.min(1, (yPct - 80) / 16));
      return Number((0.84 + t * 0.19).toFixed(3));
    }

    applyPetTransforms(instant = false) {
      const scene = this.container?.querySelector("#wn-cottage-scene");
      if (!scene) return;
      ["pet_cat", "pet_dog"].forEach((pid) => {
        if (this.petJumpRafs[pid]) return; // Active curved walk or jump arc RAF drives left/top/transform directly
        const el = scene.querySelector(pid === "pet_cat" ? "#wn-pet-actor-cat" : "#wn-pet-actor-dog");
        const pos = this.petPositions[pid];
        if (!el || !pos) return;
        const isSofa = pos.zone === "sofa";
        const clampedX = isSofa ? Math.max(36.0, Math.min(62.8, pos.x)) : Math.max(15.6, Math.min(81.5, pos.x));
        const clampedY = isSofa ? Math.max(72.0, Math.min(74.2, pos.y)) : Math.max(82.0, Math.min(96.8, pos.y));
        const scale = Number.isFinite(Number(pos.scale)) ? Number(pos.scale) : this.computeDepthScale(clampedY, pos.zone);
        const moveMs = Math.max(450, Math.min(2400, Number(pos.moveMs) || 1200));
        // Pure CSS percentage positioning: immune to display:none tab switches, resizes & mobile rotation!
        if (instant) {
          el.style.transition = "none";
        } else {
          el.style.transition = `left ${moveMs}ms cubic-bezier(0.36, 0.08, 0.24, 1), top ${moveMs}ms cubic-bezier(0.36, 0.08, 0.24, 1), transform ${moveMs}ms cubic-bezier(0.36, 0.08, 0.24, 1)`;
        }
        el.style.zIndex = isSofa ? "14" : "15";
        el.style.left = `${clampedX.toFixed(2)}%`;
        el.style.top = `${clampedY.toFixed(2)}%`;
        el.style.transformOrigin = "50% 100%";
        el.style.transform = `translate3d(-50%, -100%, 0) scale(${scale.toFixed(3)})`;
        if (instant) {
          void el.offsetWidth;
          el.style.transition = "";
        }
        el.classList.toggle("is-facing-left", Boolean(pos.facingLeft));
        el.classList.toggle("is-on-sofa", isSofa);
      });
    }

    /* ==================== 4. PERSISTENT EVENTS, DRAG-TO-PET & 2.5D PARALLAX ==================== */
    bindPersistentEvents() {
      const shell = this.container.querySelector("#wn-cottage-shell");
      const scene = shell.querySelector("#wn-cottage-scene");
      const vp = shell.querySelector("#wn-cottage-viewport");

      // Dismiss discovery tip
      shell.querySelector("#wn-discover-tip")?.addEventListener("click", (ev) => {
        ev.currentTarget.hidden = true;
        try { localStorage.setItem(DISCOVER_KEY, "1"); } catch {}
      });

      // Delegated HUD clicks
      shell.querySelector(".wn-cottage-hud")?.addEventListener("click", (ev) => {
        const btn = ev.target.closest("[data-hud-act]");
        if (!btn) return;
        const act = btn.dataset.hudAct;
        if (act === "decor") this.openDecorModal("wallpaper");
        else if (act === "pets") this.openPetsModal("profile");
        else if (act === "visit") this.openPetsModal("visit");
        else if (act === "receive-visit") this.receivePetVisit(btn.dataset.petId);
        else if (act === "lamp") this.toggleLamp();
        else if (act === "festival") this.openFestivalDecorModal();
        else if (act === "cups") this.openCupsModal();
        else if (act === "presence-wave") this.sendPresenceWave();
      });

      // Delegated Co-Presence Arrival Ribbon Banner Controls
      shell.querySelector("#wn-presence-banner")?.addEventListener("click", (ev) => {
        const btn = ev.target?.closest?.("[data-pres-act]");
        if (!btn) return;
        ev.stopPropagation();
        const act = btn.dataset.presAct;
        if (act === "wave") {
          this.sendPresenceWave();
        } else if (act === "goto-gym") {
          this.dismissPresenceBanner();
          const gymLink = document.getElementById("wn-home-gym-bar");
          if (gymLink) gymLink.click();
          else window.location.href = "../gym/";
        } else if (act === "period-embrace") {
          this.dismissPresenceBanner();
          try { CD.CottageAudio.playFoley("chime"); } catch {}
          this.spawnSceneFloat(50, 56, ["🫖", "🧡", "♡", "✨"], 9);
          const careCard = document.getElementById("wn-period-care-card");
          if (careCard && !careCard.hidden) {
            try { careCard.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch {}
          }
        } else if (act === "dismiss") {
          this.dismissPresenceBanner();
        }
      });

      // Two right-wall walnut photo frames (#wn-wf-1 = frame1, #wn-wf-3 = frame2) + Left-of-Window Visit Chronicle (#wn-wf-2)
      [
        { id: "#wn-wf-1", slot: "frame1" },
        { id: "#wn-wf-3", slot: "frame2" }
      ].forEach(({ id, slot }) => {
        shell.querySelector(id)?.addEventListener("click", () => {
          this.openWallFramePicker(slot);
        });
      });
      shell.querySelector("#wn-wf-2")?.addEventListener("click", () => {
        this.openVisitChronicleModal();
      });

      // Real living room object interactions (direct tactile feedback across every corner!)
      shell.querySelectorAll("[data-cottage-action]").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          this.hidePetRadial();
          this.spawnTapRipple(ev);
          if (navigator.vibrate) try { navigator.vibrate(10); } catch {}
          const act = btn.dataset.cottageAction;
          if (act === "window-weather") this.refreshWindowWeather();
          else if (act === "fireplace") this.interactFireplace();
          else if (act === "sofa") this.interactSofa();
          else if (act === "rug") this.interactRug(ev);
          else if (act === "clink") this.interactCoffeeCups();
          else if (act === "turntable") this.openMixerModal();
          else if (act === "olive") this.interactOliveTree();
          else if (act === "lamp") this.toggleLamp();
          else if (act === "mailbox") {
            this.host.switchTab("letters");
            this.showSpotToast("mailbox", "✉️ 已打开火漆信笺");
          }
          else if (act === "fortune") this.interactLeftArt();
          else if (act === "vase") this.interactVase();
          else if (act === "notes") this.interactTapestry();
        });
      });

      // Mobile 3-Stop Dot Navigation + Scroll Sync
      vp?.addEventListener("touchstart", () => { this.userPannedMobile = true; }, { passive: true });
      vp?.addEventListener("scroll", () => this.updateMobileDots(), { passive: true });
      shell.querySelectorAll("[data-pan-stop]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.userPannedMobile = true;
          const maxS = Math.max(0, vp.scrollWidth - vp.clientWidth);
          const stop = btn.dataset.panStop;
          const target = stop === "left" ? 0 : stop === "right" ? maxS : Math.round(maxS / 2);
          vp.scrollTo({ left: target, behavior: "smooth" });
        });
      });

      // Floating Mini Vinyl Bar Controls (Mute / Fav / Pause / Next / Open Studio / Co-Listen Sync / Daily Unlock)
      shell.querySelector("#wn-vinyl-mini-bar")?.addEventListener("click", async (ev) => {
        const btn = ev.target?.closest?.("[data-vmini-act]");
        if (!btn) return;
        ev.stopPropagation();
        const act = btn.dataset.vminiAct;
        if (act === "open") {
          this.openMixerModal();
        } else if (act === "mute") {
          await this.toggleLocalMuteAction();
        } else if (act === "fav") {
          const ms = CD.CottageAudio.getMusicState();
          if (ms.track?.id) this.toggleTrackFavorite(ms.track.id);
        } else if (act === "toggle") {
          const ms = CD.CottageAudio.getMusicState();
          if (ms.playing) {
            if (this.coListeningWith) {
              // Zero-disturbance co-listen: NEVER broadcast playing:false to interrupt partner!
              CD.CottageAudio.setLocalMute(true);
              CD.CottageAudio.pauseCloudTrack();
              this.host.showToast(`🔇 已仅本机静音暂停，不打扰${this.coListeningWith}继续听歌`, 2400);
            } else {
              CD.CottageAudio.pauseCloudTrack();
              this.broadcastLiveSync({ playing: false, track: ms.track, positionSec: ms.currentTime });
            }
          } else if (ms.track) {
            if (CD.CottageAudio.localMuted) CD.CottageAudio.setLocalMute(false);
            const ok = await CD.CottageAudio.playCloudTrack(ms.track, { fadeIn: true });
            if (ok && !this.coListeningWith) {
              this.broadcastLiveSync({ playing: true, track: ms.track, positionSec: ms.currentTime });
            }
          }
          this.syncTurntableVisual();
        } else if (act === "next") {
          if (CD.CottageAudio.localMuted) CD.CottageAudio.setLocalMute(false);
          await this.playTrackByOffset(1);
        } else if (act === "co-unlock") {
          if (CD.CottageAudio.localMuted) CD.CottageAudio.setLocalMute(false);
          await this.joinPendingCoListen();
        } else if (act === "co-mute") {
          const pName = this.pendingCoListen?.partnerName || this.remoteLiveSync?.partnerName || "对方";
          this.clearPendingCoListen();
          CD.CottageAudio.setLocalMute(true);
          this.coListeningWith = pName;
          this.syncTurntableVisual();
          this.host.showToast(`🔇 已仅本机静音，不打扰${pName}继续听歌`, 2400);
        } else if (act === "co-hide-muted") {
          this.remoteLiveSync = null;
          this.syncTurntableVisual();
        } else if (act === "co-dismiss") {
          this.clearPendingCoListen();
          this.syncTurntableVisual();
        } else if (act === "unlock" && this.pendingAutoPlayTrack) {
          const tr = this.pendingAutoPlayTrack;
          this.pendingAutoPlayTrack = null;
          if (this.autoPlayGestureCleanup) { try { this.autoPlayGestureCleanup(); } catch {} }
          const bjToday = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
          try { localStorage.setItem("withnana-music-autoplay-day", bjToday); } catch {}
          const ok = await CD.CottageAudio.playCloudTrack(tr, { fadeIn: true });
          if (ok) this.broadcastLiveSync({ playing: true, track: tr, positionSec: 0 });
          this.syncTurntableVisual();
        } else if (act === "dismiss") {
          this.pendingAutoPlayTrack = null;
          if (this.autoPlayGestureCleanup) { try { this.autoPlayGestureCleanup(); } catch {} }
          const bjToday = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
          try { localStorage.setItem("withnana-music-autoplay-day", bjToday); } catch {}
          this.syncTurntableVisual();
        }
      });

      // Unified Left-Wall Shared Pet Feeding Station (Tap -> 3-button Refill Both / Food / Water popover)
      shell.querySelector("#wn-bowl-shared")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.hidePetRadial();
        this.spawnTapRipple(ev);
        this.toggleBowlMenu();
      });
      shell.querySelectorAll("[data-bowl-refill]").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const kind = String(btn.dataset.bowlRefill || "").split(":").pop();
          this.hideBowlMenus();
          if (kind === "food" || kind === "water" || kind === "both") this.refillPetBowl(kind);
        });
      });

      // Close radial menu & bowl popovers when clicking empty background
      scene.addEventListener("click", (ev) => {
        if (!ev.target.closest(".wn-pet-actor") && !ev.target.closest(".wn-pet-radial")) {
          this.hidePetRadial();
        }
        if (!ev.target.closest(".wn-pet-bowl-wrap")) {
          this.hideBowlMenus();
        }
      });

      // Tactile Drag-to-Pet Stroking, Single-Tap Pet & Double-Tap Move-Elsewhere on BOTH Pets!
      ["pet_cat", "pet_dog"].forEach((pid) => {
        const el = shell.querySelector(pid === "pet_cat" ? "#wn-pet-actor-cat" : "#wn-pet-actor-dog");
        if (!el) return;
        let dragging = false;
        let lastX = 0, lastY = 0;
        let strokeDist = 0;
        let strokeBurstDist = 0;
        let rewarded = false;
        let lastTapAt = 0;
        let singleTapTimer = 0;

        el.addEventListener("pointerdown", (ev) => {
          dragging = true;
          lastX = ev.clientX;
          lastY = ev.clientY;
          strokeDist = 0;
          strokeBurstDist = 0;
          rewarded = false;
          try { el.setPointerCapture(ev.pointerId); } catch {}
        });

        el.addEventListener("pointermove", (ev) => {
          if (!dragging) return;
          const dx = ev.clientX - lastX;
          const dy = ev.clientY - lastY;
          const step = Math.hypot(dx, dy);
          lastX = ev.clientX;
          lastY = ev.clientY;
          strokeDist += step;
          strokeBurstDist += step;
          if (strokeBurstDist >= 26) {
            strokeBurstDist = 0;
            this.spawnBurst(pid, "♡", 2);
            CD.CottageAudio.playFoley("purr_stroke");
            if (navigator.vibrate) try { navigator.vibrate(10); } catch {}
            el.classList.add("is-purring");
            window.clearTimeout(el._purrTimer);
            el._purrTimer = window.setTimeout(() => el.classList.remove("is-purring"), 900);
          }
          if (strokeDist >= 72 && !rewarded) {
            rewarded = true;
            this.interactWithPet(pid, "pet", true);
          }
        });

        const finishPointer = (ev) => {
          if (!dragging) return;
          dragging = false;
          try { el.releasePointerCapture(ev.pointerId); } catch {}
          if (strokeDist < 14) {
            const now = Date.now();
            this.hidePetRadial();
            if (lastTapAt && now - lastTapAt <= 360) {
              if (singleTapTimer) { clearTimeout(singleTapTimer); singleTapTimer = 0; }
              lastTapAt = 0;
              this.nudgePetToMove(pid);
              return;
            }
            lastTapAt = now;
            this.spawnBurst(pid, "♡", 2);
            CD.CottageAudio.playFoley("purr_stroke");
            if (singleTapTimer) clearTimeout(singleTapTimer);
            singleTapTimer = window.setTimeout(() => {
              singleTapTimer = 0;
              if (!this.mounted) return;
              this.interactWithPet(pid, "pet", true);
            }, 250);
          }
        };
        el.addEventListener("pointerup", finishPointer);
        el.addEventListener("pointercancel", finishPointer);
      });

      // Damped 2.5D Cursor Parallax on Desktop (smoothly returns to neutral center on mouse leave!)
      const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!reducedMotion) {
        const kickParallax = () => {
          if (this.parallaxRaf) return;
          const lerpTick = () => {
            this.pCurX += (this.pTgtX - this.pCurX) * 0.08;
            this.pCurY += (this.pTgtY - this.pCurY) * 0.08;
            shell.style.setProperty("--px", this.pCurX.toFixed(3));
            shell.style.setProperty("--py", this.pCurY.toFixed(3));
            if (Math.abs(this.pTgtX - this.pCurX) > 0.004 || Math.abs(this.pTgtY - this.pCurY) > 0.004) {
              this.parallaxRaf = requestAnimationFrame(lerpTick);
            } else {
              this.pCurX = this.pTgtX;
              this.pCurY = this.pTgtY;
              shell.style.setProperty("--px", this.pCurX.toFixed(3));
              shell.style.setProperty("--py", this.pCurY.toFixed(3));
              this.parallaxRaf = 0;
            }
          };
          this.parallaxRaf = requestAnimationFrame(lerpTick);
        };
        scene.addEventListener("pointerenter", () => {
          if (window.innerWidth > 720) this.cachedSceneRect = scene.getBoundingClientRect();
        }, { passive: true });
        scene.addEventListener("pointermove", (ev) => {
          if (window.innerWidth <= 720) return;
          const rect = this.cachedSceneRect || (this.cachedSceneRect = scene.getBoundingClientRect());
          if (!rect.width || !rect.height) return;
          this.pTgtX = Math.max(-1, Math.min(1, ((ev.clientX - rect.left) / rect.width - 0.5) * 2));
          this.pTgtY = Math.max(-1, Math.min(1, ((ev.clientY - rect.top) / rect.height - 0.5) * 2));
          kickParallax();
        }, { passive: true });
        scene.addEventListener("pointerleave", () => {
          this.cachedSceneRect = null;
          this.pTgtX = 0;
          this.pTgtY = 0;
          kickParallax();
        });
      }

      if (!this._scrollBound) {
        this._scrollBound = true;
        window.addEventListener("scroll", () => {
          this.isScrolling = true;
          if (this.scrollTimer) clearTimeout(this.scrollTimer);
          this.scrollTimer = setTimeout(() => {
            this.isScrolling = false;
            this.scrollTimer = 0;
          }, window.WithNanaData?.CONSTRAINTS?.SCROLL_PAUSE_MS || 140);
        }, { passive: true });
      }
      if (!this._resizeBound) {
        this._resizeBound = true;
        window.addEventListener("resize", () => {
          this.cachedSceneRect = null;
          this.cachedSceneSize = null;
          if (!this.mounted || !this.tabActive || this.resizeRaf) return;
          this.resizeRaf = requestAnimationFrame(() => {
            this.resizeRaf = 0;
            if (!this.mounted || !this.tabActive) return;
            this.applyPetTransforms(true);
            this.resizeFxCanvas();
          });
        }, { passive: true });
      }
    }

    showPetRadial(petId) {
      const radial = this.container?.querySelector("#wn-pet-radial");
      const scene = this.container?.querySelector("#wn-cottage-scene");
      const petEl = scene?.querySelector(petId === "pet_cat" ? "#wn-pet-actor-cat" : "#wn-pet-actor-dog");
      if (!radial || !scene || !petEl) return;
      if (this.openRadialPetId === petId && !radial.hidden) {
        this.hidePetRadial();
        return;
      }
      this.openRadialPetId = petId;
      const st = this.host.getState();
      const pet = (st.pets || []).find((p) => p.id === petId);
      const treat = pet?.species === "cat" ? "🐟 喂鱼干" : "🦴 喂骨头";
      const play = pet?.species === "cat" ? "🪶 逗猫棒" : "🎾 抛网球";
      radial.innerHTML = `
        <button type="button" data-rad="pet">♡ 摸摸</button>
        <button type="button" data-rad="feed">${treat}</button>
        <button type="button" data-rad="play">${play}</button>
        <button type="button" data-rad="visit">🚄 串门</button>
        <button type="button" data-rad="profile">🎀 换装</button>
      `;
      const rect = petEl.getBoundingClientRect();
      const sRect = scene.getBoundingClientRect();
      const leftPx = Math.max(125, Math.min(sRect.width - 125, rect.left - sRect.left + rect.width / 2));
      const topPx = Math.max(54, rect.top - sRect.top - 10);
      radial.style.left = `${leftPx.toFixed(1)}px`;
      radial.style.top = `${topPx.toFixed(1)}px`;
      radial.hidden = false;

      radial.querySelectorAll("[data-rad]").forEach((b) => {
        b.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const act = b.dataset.rad;
          this.hidePetRadial();
          if (act === "pet" || act === "feed" || act === "play") this.interactWithPet(petId, act);
          else if (act === "visit") this.openPetsModal("visit");
          else if (act === "profile") this.openPetsModal("profile");
        });
      });
    }

    hidePetRadial() {
      const radial = this.container?.querySelector("#wn-pet-radial");
      if (radial) radial.hidden = true;
      this.openRadialPetId = "";
    }

    /* ==================== 5. SHOOTING STAR HEARTBEAT & LIVE 30S PULSE ==================== */
    triggerShootingStar(fromRole = "him") {
      const leftToRight = fromRole === "him";
      // Vista-canvas normalized coordinates (Layer 0 behind opaque living-room wall & central window pillar!)
      this.shootingStars.push({
        t: 0,
        sx: leftToRight ? 0.04 : 0.96,
        sy: 0.14 + Math.random() * 0.14,
        ex: leftToRight ? 0.96 : 0.04,
        ey: 0.28 + Math.random() * 0.14,
        life: 1
      });
      CD.CottageAudio.playFoley("star");

      // Both pets look up at the shooting star together!
      if (!this.petJumpRafs.pet_cat) this.petPositions.pet_cat.pose = "look_up";
      if (!this.petJumpRafs.pet_dog) this.petPositions.pet_dog.pose = "look_up";
      this.syncState(false);
      this.showPetBubble("pet_cat", CD.PET_WHISPERS.cat.look_up[0], 3400);
      if (this.lookUpTimer) clearTimeout(this.lookUpTimer);
      this.lookUpTimer = setTimeout(() => {
        this.lookUpTimer = 0;
        if (!this.mounted) return;
        if (this.petPositions.pet_cat.pose === "look_up") this.petPositions.pet_cat.pose = "cozy";
        if (this.petPositions.pet_dog.pose === "look_up") this.petPositions.pet_dog.pose = "cozy";
        this.syncState(false);
      }, 3600);
    }

    async sendShootingStarHeartbeat() {
      const st = this.host.getState();
      this.triggerShootingStar(st.viewer?.role || "him");
      const res = await this.host.apiFetch("/heartbeat", { method: "POST" });
      if (res.ok && res.data?.profile) {
        st.profile = res.data.profile;
        if (res.data.home) st.home = res.data.home;
        const other = st.viewer.role === "him" ? st.profile.her.name : st.profile.him.name;
        this.syncState(false);
        this.host.showToast(`✦ 一颗思念流星已划过夜空飞向 ${other}！小屋暖意 +8`, 2800);
      }
    }

    startPulseLoop() {
      if (this.pulseTimer) clearInterval(this.pulseTimer);
      this.pulseTickCount = 0;
      this.pulseTimer = window.setInterval(() => {
        if (document.hidden || !this.mounted || document.documentElement.classList.contains("wn-portal-open")) return;
        this.pulseTickCount = (this.pulseTickCount || 0) + 1;
        // Adaptive cadence: 5s on active living room tab, 15s on secondary tabs (cuts mobile cellular & battery drain!)
        if (!this.tabActive && this.pulseTickCount % 3 !== 0) return;
        this.runLivePulse();
      }, 5000);
    }

    syncPresenceVisual(shellEl = null) {
      const shell = shellEl || this.container?.querySelector("#wn-cottage-shell");
      if (!shell) return;
      const st = this.host.getState?.() || {};
      const myRole = st.viewer?.role || "him";
      const partnerName = myRole === "him" ? (st.profile?.her?.name || "娜娜") : (st.profile?.him?.name || "振国");
      const online = Boolean(this.partnerOnlineNow);
      const space = online ? (this.partnerSpaceNow || "cottage") : "";
      shell.classList.toggle("is-partner-here", online && space === "cottage");
      shell.classList.toggle("is-partner-nearby", online && space !== "cottage");
      const hudRight = shell.querySelector("#wn-hud-right");
      if (!hudRight) return;
      const sig = online ? `on:${space}:${partnerName}` : "off";
      if (hudRight.dataset.presSig === sig) return;
      hudRight.dataset.presSig = sig;
      if (online) {
        const label =
          space === "study"
            ? `📖 ${partnerName}在书房`
            : space === "gym"
              ? `🏃 ${partnerName}在运动间`
              : `${partnerName}在小屋`;
        const title =
          space === "study"
            ? `${partnerName}此刻正在书房里 · 点击悄悄挥手打招呼`
            : space === "gym"
              ? `${partnerName}此刻正在运动间 · 点击挥手加油`
              : `${partnerName}此刻也在小屋里 · 点击隔空挥手抱抱`;
        hudRight.innerHTML = `
          <button type="button" class="wn-hud-pill wn-presence-pill" id="wn-presence-pill" data-space="${esc(space)}" data-hud-act="presence-wave" title="${esc(title)}">
            <span class="wn-pres-dot" aria-hidden="true"></span>
            <span class="wn-pres-label">${esc(label)}</span>
            <span class="wn-pres-wave-ico" aria-hidden="true">👋</span>
          </button>
        `;
      } else {
        hudRight.innerHTML = "";
      }
      try { window.__WN_SYNC_ROOM_PRESENCE__?.(st.presence || null); } catch {}
    }

    dismissPresenceBanner() {
      const banner = this.container?.querySelector("#wn-presence-banner");
      if (this.presenceBannerTimer) {
        clearTimeout(this.presenceBannerTimer);
        this.presenceBannerTimer = 0;
      }
      if (!banner) return;
      banner.classList.remove("is-show");
      window.setTimeout(() => {
        if (!banner.classList.contains("is-show")) {
          banner.hidden = true;
          banner.innerHTML = "";
        }
      }, 320);
    }

    showPeriodDay1Embrace() {
      const shell = this.container?.querySelector("#wn-cottage-shell");
      const banner = shell?.querySelector("#wn-presence-banner");
      const st = this.host.getState?.() || {};
      const herName = st.profile?.her?.name || "娜娜";
      const himName = st.profile?.him?.name || "振国";

      try { CD.CottageAudio.playFoley("chime"); } catch {}
      const sweep = shell?.querySelector("#wn-presence-sweep");
      if (sweep) {
        sweep.classList.remove("is-active");
        void sweep.offsetWidth;
        sweep.classList.add("is-active");
        if (this.presenceSweepTimer) clearTimeout(this.presenceSweepTimer);
        this.presenceSweepTimer = window.setTimeout(() => sweep.classList.remove("is-active"), 1850);
      }
      this.spawnSceneFloat(50, 52, ["🫖", "🧡", "♡", "✨"], 8);

      const now = Date.now();
      if (now >= (this.petBusyUntil.pet_cat || 0)) {
        this.petPositions.pet_cat.pose = "purring";
        this.syncState(false);
        this.showPetBubble("pet_cat", `喵～${herName}今天辛苦啦，乖乖盖好小毯子，我陪你暖肚子 🧡`, 4800);
      }
      if (now >= (this.petBusyUntil.pet_dog || 0)) {
        window.setTimeout(() => {
          if (this.mounted) {
            this.showPetBubble("pet_dog", `汪～今天啥都不用忙，多喝热乎乎的水，${himName}一直在想你呢 🫖`, 4600);
          }
        }, 900);
      }

      if (!banner) return;
      banner.className = "wn-presence-banner is-period-day1";
      banner.hidden = false;
      banner.innerHTML = `
        <span class="wn-pb-ico" aria-hidden="true">🫖</span>
        <div class="wn-pb-copy">
          <div class="wn-pb-top">
            <strong>${esc(herName)}，今天辛苦啦</strong>
            <span class="wn-pb-tag">姨妈第 1 天</span>
          </div>
          <p>先喝口热水捂好暖宝宝，不舒服随时叫${esc(himName)}陪你</p>
        </div>
        <button type="button" class="wn-pb-wave-btn" data-pres-act="period-embrace">🧡 收下暖意</button>
        <button type="button" class="wn-pb-close" data-pres-act="dismiss" aria-label="收起提醒">×</button>
      `;
      requestAnimationFrame(() => banner.classList.add("is-show"));
      if (this.presenceBannerTimer) clearTimeout(this.presenceBannerTimer);
      this.presenceBannerTimer = window.setTimeout(() => this.dismissPresenceBanner(), 8200);
    }

    triggerPresenceCelebration(mode = "just_arrived", space = "cottage") {
      const shell = this.container?.querySelector("#wn-cottage-shell");
      const banner = shell?.querySelector("#wn-presence-banner");
      const st = this.host.getState?.() || {};
      const myRole = st.viewer?.role || "him";
      const partnerName = myRole === "him" ? (st.profile?.her?.name || "娜娜") : (st.profile?.him?.name || "振国");
      const sp = space === "study" || space === "gym" ? space : "cottage";

      // 1. Soft crystalline audio + tactile haptic feedback
      try { CD.CottageAudio.playFoley(mode === "wave" ? "star" : "chime"); } catch {}
      if (navigator.vibrate) {
        try { navigator.vibrate(mode === "wave" ? [14, 36, 18] : [18, 42, 24]); } catch {}
      }

      // 2. Warm champagne-gold doorway light sweep across the living room
      const sweep = shell?.querySelector("#wn-presence-sweep");
      if (sweep) {
        sweep.classList.remove("is-active");
        void sweep.offsetWidth;
        sweep.classList.add("is-active");
        if (this.presenceSweepTimer) clearTimeout(this.presenceSweepTimer);
        this.presenceSweepTimer = window.setTimeout(() => sweep.classList.remove("is-active"), 1850);
      }

      // 3. Romantic floating sparkles & hearts across the room
      const fxSyms =
        mode === "wave"
          ? ["👋", "♡", "✨", "✦"]
          : sp === "study"
            ? ["📖", "✦", "🕯️", "♡"]
            : sp === "gym"
              ? ["🏃", "💪", "✨", "♡"]
              : mode === "just_arrived"
                ? ["🚪", "♡", "✦", "✨"]
                : ["🏡", "♡", "✦", "✨"];
      this.spawnSceneFloat(50, 48, fxSyms, 8);
      window.setTimeout(() => {
        if (this.mounted) this.spawnSceneFloat(34, 62, ["✦", "♡"], 3);
      }, 240);
      window.setTimeout(() => {
        if (this.mounted) this.spawnSceneFloat(66, 62, ["✨", "♡"], 3);
      }, 420);

      // 4. Living pets cheerfully greet the couple!
      const now = Date.now();
      if (mode === "wave") {
        if (now >= (this.petBusyUntil.pet_dog || 0)) {
          const fromTxt = sp === "study" ? "从书房发来的" : sp === "gym" ? "从运动间发来的" : "";
          this.showPetBubble("pet_dog", `收到${partnerName}${fromTxt}问候啦 ♡`, 3600);
        }
      } else if (sp === "study") {
        if (now >= (this.petBusyUntil.pet_cat || 0)) {
          this.petPositions.pet_cat.pose = "purring";
          this.syncState(false);
          this.showPetBubble("pet_cat", `喵～${partnerName}正在隔壁书房亮着灯呢 📖`, 4200);
        }
      } else if (sp === "gym") {
        if (now >= (this.petBusyUntil.pet_dog || 0)) {
          this.petPositions.pet_dog.pose = "play_bow";
          this.syncState(false);
          this.showPetBubble("pet_dog", `汪！${partnerName}正在隔壁运动间锻炼呢 💪`, 4200);
        }
      } else if (mode === "just_arrived") {
        if (now >= (this.petBusyUntil.pet_dog || 0)) {
          this.petPositions.pet_dog.pose = "play_bow";
          this.syncState(false);
          this.showPetBubble("pet_dog", `汪！${partnerName}推门进屋啦 ✦`, 4200);
        }
        if (now >= (this.petBusyUntil.pet_cat || 0)) {
          window.setTimeout(() => {
            if (this.mounted) this.showPetBubble("pet_cat", `喵～欢迎${partnerName}回家 ♡`, 3800);
          }, 650);
        }
      } else if (mode === "already_here") {
        if (now >= (this.petBusyUntil.pet_cat || 0)) {
          this.petPositions.pet_cat.pose = "purring";
          this.syncState(false);
          this.showPetBubble("pet_cat", `喵！${partnerName}此刻也在屋里等你呢 ♡`, 4200);
        }
      }

      // 5. Cinematic Frosted-Glass Arrival Ribbon Banner
      if (!banner) return;
      let copy;
      if (mode === "wave") {
        const fromWhere = sp === "study" ? "从书房" : sp === "gym" ? "从运动间" : "";
        copy = {
          icon: "✨",
          badge: "隔空问候",
          title: `${partnerName}${fromWhere}向你挥手啦 ♡`,
          sub: sp === "study" ? "书房里也没忘抬头想着你" : sp === "gym" ? "训练间隙给你发来一个抱抱" : "隔着千里发来一个暖暖的抱抱",
          cta: "♡ 回个抱抱",
          act: "wave",
          cls: "is-wave"
        };
      } else if (sp === "study") {
        copy = {
          icon: "📖",
          badge: "书房亮灯中",
          title: `${partnerName}此刻正在书房`,
          sub: "在书房看书写字，可悄悄敲门问候",
          cta: "👋 敲门问候",
          act: "wave",
          cls: "is-study"
        };
      } else if (sp === "gym") {
        copy = {
          icon: "🏃",
          badge: "运动间在线",
          title: `${partnerName}此刻正在运动间`,
          sub: "正在隔壁运动间锻炼，点右侧一起去练",
          cta: "去运动间 →",
          act: "goto-gym",
          cls: "is-gym"
        };
      } else if (mode === "just_arrived") {
        copy = {
          icon: "🚪",
          badge: "刚刚推门",
          title: `${partnerName}刚刚来到小屋啦`,
          sub: "屋里的灯光都跟着暖了起来 ♡",
          cta: "👋 挥手抱抱",
          act: "wave",
          cls: "is-arrived"
        };
      } else {
        copy = {
          icon: "🏡",
          badge: "同在小屋",
          title: `${partnerName}此时也在小屋里`,
          sub: "隔着千里，恰好同一刻回到家里 ♡",
          cta: "👋 打个招呼",
          act: "wave",
          cls: "is-here"
        };
      }

      banner.className = `wn-presence-banner ${copy.cls}`;
      banner.hidden = false;
      banner.innerHTML = `
        <span class="wn-pb-ico" aria-hidden="true">${copy.icon}</span>
        <div class="wn-pb-copy">
          <div class="wn-pb-top">
            <strong>${esc(copy.title)}</strong>
            <span class="wn-pb-tag">${esc(copy.badge)}</span>
          </div>
          <p>${esc(copy.sub)}</p>
        </div>
        <button type="button" class="wn-pb-wave-btn" data-pres-act="${esc(copy.act)}">${copy.cta}</button>
        <button type="button" class="wn-pb-close" data-pres-act="dismiss" aria-label="收起提醒">×</button>
      `;
      requestAnimationFrame(() => banner.classList.add("is-show"));
      if (this.presenceBannerTimer) clearTimeout(this.presenceBannerTimer);
      this.presenceBannerTimer = window.setTimeout(() => this.dismissPresenceBanner(), 6800);
    }

    applyPresenceSnapshot(pres, { isBoot = false, source = "pulse" } = {}) {
      if (!pres || typeof pres !== "object") return;
      const st = this.host.getState?.() || {};
      st.presence = pres;
      const myRole = st.viewer?.role || "him";
      const mySide = myRole === "her" ? pres.her : pres.him;
      if (isBoot && mySide?.sessionId) {
        this.presenceSessionId = mySide.sessionId;
      }
      const partnerOnline = Boolean(pres.partnerOnline);
      const partnerSpace = partnerOnline ? (pres.partnerSpace || "cottage") : "";
      const partnerKey = `${pres.partnerSessionId || ""}:${partnerSpace}:${Number(pres.partnerSpaceSinceMs || pres.partnerEnteredAtMs || 0)}`;
      const partnerWaveAt = Number(pres.partnerWaveAtMs || 0);
      const partnerWaveSpace = pres.partnerWaveFromSpace || partnerSpace || "cottage";

      const prevSpace = this.partnerSpaceNow;
      this.partnerOnlineNow = partnerOnline;
      this.partnerSpaceNow = partnerSpace;
      this.syncPresenceVisual();

      if (isBoot || !this.presenceBooted) {
        this.presenceBooted = true;
        this.lastSeenPartnerWaveAtMs = partnerWaveAt;
        if (partnerOnline) {
          this.partnerWasOnline = true;
          if (this.lastNotifiedPartnerKey !== partnerKey) {
            this.lastNotifiedPartnerKey = partnerKey;
            this.lastPresenceArrivalHandledAt = Date.now();
            this.triggerPresenceCelebration("already_here", partnerSpace);
          }
        } else {
          this.partnerWasOnline = false;
        }
        return;
      }

      if (partnerOnline) {
        const justEntered = !this.partnerWasOnline || (partnerSpace && partnerSpace !== prevSpace) || (partnerKey && partnerKey !== this.lastNotifiedPartnerKey);
        this.partnerWasOnline = true;
        if (justEntered) {
          this.lastNotifiedPartnerKey = partnerKey;
          this.lastPresenceArrivalHandledAt = Date.now();
          this.triggerPresenceCelebration(source === "enter" ? "already_here" : "just_arrived", partnerSpace);
        } else if (partnerWaveAt > this.lastSeenPartnerWaveAtMs) {
          this.lastSeenPartnerWaveAtMs = partnerWaveAt;
          this.triggerPresenceCelebration("wave", partnerWaveSpace);
        }
      } else {
        this.partnerWasOnline = false;
        if (partnerWaveAt > this.lastSeenPartnerWaveAtMs) {
          this.lastSeenPartnerWaveAtMs = partnerWaveAt;
        }
      }
    }

    async notifyPresenceEnter() {
      const st = this.host.getState?.() || {};
      if (!st.authenticated || !this.mounted) return;
      if (document.documentElement.classList.contains("wn-portal-open")) return;
      try {
        const res = await this.host.apiFetch("/presence", {
          method: "POST",
          body: JSON.stringify({ state: "enter", space: "cottage", sessionId: this.presenceSessionId })
        });
        if (res.ok && res.data?.presence) {
          this.applyPresenceSnapshot(res.data.presence, { isBoot: false, source: "enter" });
        }
      } catch {}
    }

    notifyPresenceLeave() {
      const st = this.host.getState?.() || {};
      if (!st.authenticated) return;
      const body = JSON.stringify({ state: "leave", space: "cottage", sessionId: this.presenceSessionId });
      const url = "/api/journal/withnana/presence";
      try {
        if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
          const blob = new Blob([body], { type: "application/json" });
          if (navigator.sendBeacon(url, blob)) return;
        }
      } catch {}
      try {
        fetch(url, {
          method: "POST",
          credentials: "include",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body
        }).catch(() => {});
      } catch {}
    }

    async sendPresenceWave() {
      const now = Date.now();
      if (now < this.presenceWaveCooldownUntil) return;
      this.presenceWaveCooldownUntil = now + 2200;
      const st = this.host.getState?.() || {};
      const myRole = st.viewer?.role || "him";
      const partnerName = myRole === "him" ? (st.profile?.her?.name || "娜娜") : (st.profile?.him?.name || "振国");
      const targetSp = this.partnerSpaceNow || "cottage";
      this.dismissPresenceBanner();
      try { CD.CottageAudio.playFoley("star"); } catch {}
      this.spawnSceneFloat(52, 54, ["👋", "♡", "✨", "✦"], 9);
      const toastMsg =
        targetSp === "study"
          ? `👋 已悄悄向书房里的${partnerName}挥了挥手 ♡`
          : targetSp === "gym"
            ? `👋 已向运动间里的${partnerName}挥手加油啦 ♡`
            : `👋 已向屋里的${partnerName}挥手抱抱啦 ♡`;
      this.host.showToast(toastMsg, 2500);
      try {
        const res = await this.host.apiFetch("/presence", {
          method: "POST",
          body: JSON.stringify({ state: "wave", space: "cottage", sessionId: this.presenceSessionId })
        });
        if (res.ok && res.data?.presence) {
          this.applyPresenceSnapshot(res.data.presence, { isBoot: false, source: "pulse" });
        }
      } catch {}
    }

    async runLivePulse(recordVisit = false) {
      const st = this.host.getState();
      if (!st.authenticated) return;
      // Zero-overlap in-flight guard so slow mobile 4G networks never pile up redundant /pulse requests
      if (this.pulseInFlight && !recordVisit) return;
      this.pulseInFlight = true;
      try {
        await this._execLivePulse(recordVisit);
      } finally {
        this.pulseInFlight = false;
      }
    }

    async _execLivePulse(recordVisit = false) {
      const st = this.host.getState();
      if (!st.authenticated) return;
      const qs = new URLSearchParams();
      if (recordVisit) qs.set("visit", "1");
      if (this.mounted && !document.hidden && !document.documentElement.classList.contains("wn-portal-open")) {
        qs.set("inCottage", "1");
        qs.set("sid", this.presenceSessionId);
      }
      const qStr = qs.toString();
      const res = await this.host.apiFetch(qStr ? `/pulse?${qStr}` : "/pulse");
      if (!res.ok || !res.data?.ok) return;
      const d = res.data;
      if (d.presence) {
        this.applyPresenceSnapshot(d.presence, { isBoot: false, source: "pulse" });
      }
      const prev = this.lastPulseSig;
      this.lastPulseSig = d;
      if (d.visitBook && st.cottageV2) {
        const myRole = st.viewer?.role || "him";
        const prevMyCount = Number(st.cottageV2.visitBook?.[myRole]?.count || 0);
        const nextMyCount = Number(d.visitBook?.[myRole]?.count || 0);
        st.cottageV2.visitBook = d.visitBook;
        if (recordVisit && nextMyCount > prevMyCount) {
          this.syncState(false);
        }
      }
      // Real-time Shared Couple Favorites & Co-Listening Sync (runs on first pulse & every 8s pulse!)
      if (Array.isArray(d.musicFavorites)) {
        const prevFavSig = (CD.CottageAudio.getFavoriteTrackIds?.() || []).join(",");
        const nextFavSig = d.musicFavorites.join(",");
        if (prevFavSig !== nextFavSig) {
          CD.CottageAudio.setFavoriteTracks?.(d.musicFavorites);
          if (st.cottageV2?.prefs?.music) st.cottageV2.prefs.music.favorites = d.musicFavorites;
          this.syncTurntableVisual();
        }
      }
      if (d.musicLive && d.musicLive.trackId) {
        if (st.cottageV2?.prefs?.music) st.cottageV2.prefs.music.liveSync = d.musicLive;
        this.handleRemoteLiveSync(d.musicLive, d.serverNowMs || Date.now());
      }
      // Real-time Whole-House 12-Spot Hiding & Caught Notification sync (dual-side; silent put_back NEVER notifies hider!)
      if ((d.hidingSpots !== undefined || d.rugSecrets !== undefined || d.rugSecret !== undefined) && st.cottageV2?.prefs) {
        const myRole = st.viewer?.role || "him";
        const partnerRole = myRole === "him" ? "her" : "him";
        const partnerName = myRole === "him" ? (st.profile?.her?.name || "娜娜") : (st.profile?.him?.name || "振国");
        const prevSpots = this.getHidingSpotsMap(st.cottageV2.prefs);
        const nextRawPrefs = {
          ...st.cottageV2.prefs,
          ...(d.hidingSpots !== undefined ? { hidingSpots: d.hidingSpots } : {}),
          ...(d.rugSecrets !== undefined ? { rugSecrets: d.rugSecrets } : {}),
          ...(d.rugSecret !== undefined ? { rugSecret: d.rugSecret } : {})
        };
        const nextSpots = this.getHidingSpotsMap(nextRawPrefs);
        st.cottageV2.prefs.hidingSpots = nextSpots;
        st.cottageV2.prefs.rugSecrets = { him: nextSpots.him.rug || null, her: nextSpots.her.rug || null };
        if (d.rugSecret !== undefined) st.cottageV2.prefs.rugSecret = d.rugSecret || null;
        if (Number.isFinite(Number(d.rugFund))) st.cottageV2.prefs.rugFund = Number(d.rugFund);
        this.syncRugVisual();
        if (prev) {
          // Zero-spoiler partner hide hint: check max updatedAtMs across partner's hidden spots (NEVER reveals which spot!)
          const maxHiddenTs = (spotObj) =>
            Object.values(spotObj || {}).reduce(
              (acc, it) => (it && it.status === "hidden" ? Math.max(acc, Number(it.updatedAtMs || 0)) : acc),
              0
            );
          if (maxHiddenTs(nextSpots[partnerRole]) > maxHiddenTs(prevSpots[partnerRole])) {
            this.host.showToast(`✨ 刚才隐约听见屋里传来轻轻翻动东西的声音，${partnerName}好像藏了个小秘密…`, 3600);
          }
          // Caught notification: check both real-time pulse and unseen offline confiscations!
          this.checkConfiscatedAlerts(st, { isBoot: false });
        } else {
          this.checkConfiscatedAlerts(st, { isBoot: true });
        }
      }
      if (!prev) return;

      const otherRole = st.viewer.role === "him" ? "her" : "him";
      const otherHbNow = otherRole === "him" ? d.himHeartbeatAt : d.herHeartbeatAt;
      const otherHbPrev = otherRole === "him" ? prev.himHeartbeatAt : prev.herHeartbeatAt;

      if (otherHbNow && otherHbNow !== otherHbPrev) {
        this.triggerShootingStar(otherRole);
        const otherName = otherRole === "him" ? st.profile?.him?.name || "振国" : st.profile?.her?.name || "娜娜";
        this.host.showToast(`✦ ${otherName}刚刚从另一座城递来一颗思念流星！`, 3400);
      }
      if (d.cups?.lastClinkAt && d.cups.lastClinkAt !== prev.cups?.lastClinkAt) {
        CD.CottageAudio.playFoley("clink");
        this.spawnClinkSparks();
      }
      // Real-time Warm Tea Period Care & Comfort SOS sync
      if (d.periodCare && st.cottageV2?.prefs) {
        const prevPc = st.cottageV2.prefs.periodCare || {};
        const prevSosId = prevPc.sos?.id || "";
        const prevSosActive = Boolean(prevPc.sos?.active);
        const prevRespAt = prevPc.sos?.respondedAt || "";
        const nextPc = d.periodCare;
        const pcChanged = Number(nextPc.updatedAtMs || 0) !== Number(prevPc.updatedAtMs || 0);
        st.cottageV2.prefs.periodCare = nextPc;
        if (d.cups) st.cottageV2.cups = d.cups;
        if (pcChanged) {
          this.syncCupsVisual();
          if (typeof this.host.refreshCareTip === "function") this.host.refreshCareTip();
          const myRole = st.viewer?.role || "him";
          const himName = st.profile?.him?.name || "振国";
          const herName = st.profile?.her?.name || "娜娜";
          if (myRole === "him" && nextPc.sos?.active && (nextPc.sos.id !== prevSosId || !prevSosActive)) {
            CD.CottageAudio.playFoley("chime");
            this.spawnSceneFloat(46, 73, ["❤️‍🩹", "♡", "✦"], 7);
            this.host.showToast(`❤️‍🩹 ${herName}说肚子不舒服，茶杯亮起暖红光啦 · 点茶杯看看她`, 4000);
          } else if (myRole === "her" && nextPc.sos?.respondedAt && nextPc.sos.respondedAt !== prevRespAt) {
            CD.CottageAudio.playFoley("chime");
            this.spawnSceneFloat(46, 73, ["💌", "♡", "✨"], 7);
            this.host.showToast(`💌 ${himName}回应了你：“${nextPc.sos.responseText || "乖乖休息，我陪着你 ♡"}”`, 3800);
          }
        }
      }
      // Real-time Couple Visit Chronicle sync
      if (d.visitBook && st.cottageV2) {
        const prevOtherAt = prev.visitBook?.[otherRole]?.lastAt || "";
        const nextOtherAt = d.visitBook?.[otherRole]?.lastAt || "";
        st.cottageV2.visitBook = d.visitBook;
        if (nextOtherAt && nextOtherAt !== prevOtherAt) {
          this.syncState(false);
          // Avoid duplicate plain toast when our cinematic Co-Presence Arrival Banner just celebrated this arrival!
          if (Date.now() - (this.lastPresenceArrivalHandledAt || 0) > 15000) {
            const otherName = otherRole === "him" ? (st.profile?.him?.name || "振国") : (st.profile?.her?.name || "娜娜");
            const todayCnt = Number(d.visitBook?.[otherRole]?.todayCount || 1);
            this.host.showToast(`🚪 ${otherName}刚刚推门回到小屋 · 今日第 ${todayCnt} 次来访`, 2600);
          }
        }
      }
      // Real-time dual-partner Pet Food & Water Bowls sync (cat & dog bowls stay 100% in sync!)
      if (d.petBowls && typeof d.petBowls === "object") {
        this.syncBowlsFromCloud(d.petBowls, { fromPulse: Boolean(prev), st });
      }
      // Real-time dual-partner table lamp sync
      const lampNow = d.lampState;
      const lampPrev = prev.lampState;
      if (lampNow && lampNow.updatedAt && lampNow.updatedAt !== (lampPrev?.updatedAt || "")) {
        const localTs = Date.parse(this.lampManualPref?.updatedAt || "") || 0;
        const remoteTs = Date.parse(lampNow.updatedAt) || 0;
        if (remoteTs > localTs) {
          this.lampManualPref = { cycle: lampNow.cycle, level: lampNow.level, by: lampNow.by, updatedAt: lampNow.updatedAt };
          try { localStorage.setItem(LAMP_STORAGE_KEY, JSON.stringify(this.lampManualPref)); } catch {}
          if (st.cottageV2?.prefs) st.cottageV2.prefs.lampState = lampNow;
          this.syncState(false);
          if (lampNow.by && lampNow.by !== st.viewer.role) {
            CD.CottageAudio.playFoley("lamp");
            const partnerName = lampNow.by === "him" ? (st.profile?.him?.name || "振国") : (st.profile?.her?.name || "娜娜");
            const msg = lampNow.level === 0
              ? `🌙 ${partnerName}轻轻关上了客厅台灯`
              : `💡 ${partnerName}把台灯调到了 ${lampNow.level} 档 · ${LAMP_LEVEL_META[lampNow.level]?.name || ""}`;
            this.host.showToast(msg, 2200);
          }
        }
      }
      if (
        d.updatedAt !== prev.updatedAt ||
        d.incomingVisitPetId !== prev.incomingVisitPetId ||
        d.unreadMailCount !== prev.unreadMailCount ||
        (d.unreadSignal?.id || "") !== (prev.unreadSignal?.id || "")
      ) {
        if (typeof this.host.refreshLivePulse === "function") {
          await this.host.refreshLivePulse(d);
        }
      }
    }

    spawnWindowSkyLantern(pane = "random") {
      const reduced = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      if (reduced) return;
      if (this.windowLanterns.length >= 9) return;
      const isLeft = pane === "left" ? true : pane === "right" ? false : Math.random() < 0.5;
      const x = isLeft ? (0.14 + Math.random() * 0.28) : (0.58 + Math.random() * 0.28);
      this.windowLanterns.push({
        x,
        y: 0.72 + Math.random() * 0.14,
        vy: -(0.00055 + Math.random() * 0.00038),
        swayAmp: 0.00035 + Math.random() * 0.0003,
        swayFreq: 0.0014 + Math.random() * 0.0012,
        phase: Math.random() * Math.PI * 2,
        size: 0.65 + Math.random() * 0.55,
        alpha: 0
      });
    }

    triggerLanternWishes() {
      CD.CottageAudio.playFoley("chime");
      if (navigator.vibrate) try { navigator.vibrate([10, 24, 14]); } catch {}
      ["left", "right", "left"].forEach((pane, idx) => {
        setTimeout(() => {
          if (!this.mounted) return;
          this.spawnWindowSkyLantern(pane);
          if (idx === 1) this.spawnWindowSkyLantern("right");
        }, idx * 240);
      });
      if (!this.petJumpRafs.pet_cat) this.petPositions.pet_cat.pose = "look_up";
      if (!this.petJumpRafs.pet_dog) this.petPositions.pet_dog.pose = "look_up";
      this.syncState(false);
      if (this.lookUpTimer) clearTimeout(this.lookUpTimer);
      this.lookUpTimer = setTimeout(() => {
        this.lookUpTimer = 0;
        if (!this.mounted) return;
        if (this.petPositions.pet_cat.pose === "look_up") this.petPositions.pet_cat.pose = "cozy";
        if (this.petPositions.pet_dog.pose === "look_up") this.petPositions.pet_dog.pose = "cozy";
        this.syncState(false);
      }, 2800);
    }

    spawnWindowFireworkBurst(pane = "random", silent = true, theme = "newyear") {
      const reduced = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      if (reduced) return;
      const palettes = theme === "spring"
        ? [
            ["238,68,58", "255,212,102"],
            ["255,198,86", "255,240,190"],
            ["246,96,74", "255,224,132"],
            ["255,162,72", "255,232,168"]
          ]
        : [
            ["255,214,118", "255,244,210"],
            ["238,108,96", "255,214,132"],
            ["255,176,98", "255,238,196"],
            ["244,122,118", "255,228,158"]
          ];
      const pick = palettes[Math.floor(Math.random() * palettes.length)];
      const isLeft = pane === "left" ? true : pane === "right" ? false : Math.random() < 0.5;
      // Vista coordinates: left arch center ~0.27 (0.14..0.41), right arch center ~0.73 (0.59..0.86), upper sky y=0.14..0.38
      const cx = isLeft ? (0.17 + Math.random() * 0.22) : (0.61 + Math.random() * 0.22);
      const cy = 0.14 + Math.random() * 0.21;
      const count = 22;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.16;
        const spd = 0.0024 + Math.random() * 0.0046;
        const col = i % 3 === 0 ? pick[1] : pick[0];
        this.windowFireworks.push({
          x: cx,
          y: cy,
          px: cx,
          py: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd * 1.15 - 0.0008,
          life: 1.0,
          decay: 0.015 + Math.random() * 0.009,
          color: col,
          r: 1.4 + Math.random() * 1.4
        });
      }
      if (!silent) {
        try { CD.CottageAudio.playFoley("chime"); } catch {}
      }
    }

    triggerSkyFireworks(theme = "newyear") {
      const palette = theme === "spring"
        ? ["238,68,58", "255,212,102", "255,238,186", "246,102,78"]
        : ["255,214,118", "238,106,96", "255,244,210", "255,176,112"];
      const panes = ["left", "right", "left"];
      CD.CottageAudio.playFoley("chime");
      if (navigator.vibrate) try { navigator.vibrate([12, 26, 16]); } catch {}
      panes.forEach((p, idx) => {
        setTimeout(() => {
          if (!this.mounted) return;
          this.spawnWindowFireworkBurst(p, true, theme);
          if (idx === 1) {
            setTimeout(() => { if (this.mounted) this.spawnWindowFireworkBurst("right", true, theme); }, 160);
            CD.CottageAudio.playFoley("clink");
          }
          // Subtle inner sparkle accent reflected near upper arch
          const col = palette[idx % palette.length];
          for (let i = 0; i < 8; i++) {
            const ang = (Math.PI * 2 * i) / 8 + Math.random() * 0.2;
            const spd = 0.0012 + Math.random() * 0.0022;
            this.clinkSparks.push({
              x: p === "left" ? 0.43 : 0.57,
              y: 0.24,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              life: 0.85,
              color: col,
              r: 1.8 + Math.random() * 1.1
            });
          }
        }, idx * 240);
      });
      if (!this.petJumpRafs.pet_cat) this.petPositions.pet_cat.pose = "look_up";
      if (!this.petJumpRafs.pet_dog) this.petPositions.pet_dog.pose = "look_up";
      this.syncState(false);
      if (this.lookUpTimer) clearTimeout(this.lookUpTimer);
      this.lookUpTimer = setTimeout(() => {
        this.lookUpTimer = 0;
        if (!this.mounted) return;
        if (this.petPositions.pet_cat.pose === "look_up") this.petPositions.pet_cat.pose = "cozy";
        if (this.petPositions.pet_dog.pose === "look_up") this.petPositions.pet_dog.pose = "cozy";
        this.syncState(false);
      }, 2800);
    }

    tossPlayBall() {
      if (navigator.vibrate) try { navigator.vibrate([14, 24, 14]); } catch {}
      CD.CottageAudio.playFoley("chime");
      this.playToyAnimation("pet_cat");
      setTimeout(() => this.playToyAnimation("pet_dog"), 140);
      this.spawnBurst("pet_cat", "🧶", 4);
      this.spawnBurst("pet_dog", "🎾", 4);
      this.host.showToast("🧶 向羊毛地毯抛出了毛线球与网球，糯米和豆包追过去啦 ✦", 2200);
      // Also credit pet play gently in background
      const pickId = Math.random() < 0.5 ? "pet_cat" : "pet_dog";
      this.host.apiFetch(`/pets/${encodeURIComponent(pickId)}/interact`, {
        method: "POST",
        body: JSON.stringify({ action: "play" })
      }).then((res) => {
        if (res.ok && res.data?.home) {
          const st = this.host.getState();
          st.home = res.data.home;
          this.syncState(false);
        }
      }).catch(() => {});
    }

    spawnSceneFloat(xPct, yPct, symbols = ["✦"], count = 4) {
      const scene = this.container?.querySelector("#wn-cottage-scene");
      if (!scene) return;
      const w = scene.clientWidth || 1000;
      const h = scene.clientHeight || 562;
      const cx = (xPct / 100) * w;
      const cy = (yPct / 100) * h;
      for (let i = 0; i < count; i++) {
        const span = document.createElement("span");
        span.className = "wn-float-burst";
        span.textContent = symbols[i % symbols.length];
        span.style.left = `${cx + (Math.random() - 0.5) * 44}px`;
        span.style.top = `${cy + (Math.random() - 0.5) * 18}px`;
        span.style.setProperty("--dx", `${(Math.random() - 0.5) * 48}px`);
        span.style.animationDelay = `${i * 80}ms`;
        scene.appendChild(span);
        setTimeout(() => span.remove(), 1250);
      }
    }

    spawnTapRipple(ev) {
      const scene = this.container?.querySelector("#wn-cottage-scene");
      if (!scene || !ev) return;
      const rect = scene.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = Number.isFinite(ev.clientX) && ev.clientX > 0 ? ev.clientX - rect.left : rect.width * 0.5;
      const y = Number.isFinite(ev.clientY) && ev.clientY > 0 ? ev.clientY - rect.top : rect.height * 0.5;
      const ring = document.createElement("span");
      ring.className = "wn-tap-ripple";
      ring.style.left = `${x.toFixed(1)}px`;
      ring.style.top = `${y.toFixed(1)}px`;
      scene.appendChild(ring);
      window.setTimeout(() => ring.remove(), 680);
    }

    async refreshWindowWeather() {
      const st = this.host.getState();
      this.showWindowWeather = !this.showWindowWeather;
      const winBar = this.container?.querySelector("#wn-win-weather-bar");
      if (winBar) {
        winBar.hidden = !this.showWindowWeather;
        winBar.classList.toggle("is-visible", this.showWindowWeather);
      }
      const tipWin = this.container?.querySelector("#wn-tip-window");
      if (tipWin) tipWin.textContent = this.showWindowWeather ? "🪟 再次点击隐藏天气" : "🪟 点击查看双城天气";
      if (!this.showWindowWeather) {
        CD.CottageAudio.playFoley("chime");
        return;
      }
      const leftPhase = this.resolveCitySkyPhase(st.twinWeather?.him);
      const rightPhase = this.resolveCitySkyPhase(st.twinWeather?.her);
      const curFest = this.container?.querySelector("#wn-cottage-shell")?.dataset.festival || "none";
      if (curFest === "newyear") {
        this.triggerSkyFireworks("newyear");
        this.host.showToast("🎆 双城夜空为你放了一轮新年烟花！HAPPY NEW YEAR ✦", 2600);
      } else if (curFest === "spring") {
        this.triggerSkyFireworks("spring");
        this.host.showToast("🧨 双城夜空为你绽放新春烟花！祝新岁平安喜乐 ✦", 2600);
      } else if (curFest === "lantern") {
        this.triggerLanternWishes();
        this.host.showToast("🏮 双城夜空放飞了许愿孔明灯，愿人月两团圆 ✦", 2600);
      } else if (leftPhase === "night" || rightPhase === "night" || leftPhase === "dusk" || rightPhase === "dusk") {
        this.triggerShootingStar(st.viewer?.role || "him");
      } else {
        CD.CottageAudio.playFoley("chime");
      }
      if (typeof this.host.refreshTwinWeather === "function") {
        await this.host.refreshTwinWeather();
      }
    }

    openVisitChronicleModal() {
      const st = this.host.getState();
      const titleEl = document.getElementById("wn-simple-title");
      const bodyEl = document.getElementById("wn-simple-body");
      if (!titleEl || !bodyEl) return;
      const vb = st.cottageV2?.visitBook || {
        him: { count: 0, todayCount: 0, todayDate: "", lastAt: "" },
        her: { count: 0, todayCount: 0, todayDate: "", lastAt: "" },
        logs: []
      };
      const himName = st.profile?.him?.name || "振国";
      const herName = st.profile?.her?.name || "娜娜";
      const himCity = st.profile?.him?.city || "上海";
      const herCity = st.profile?.her?.city || "太原";
      const himCount = Math.max(0, Number(vb.him?.count) || 0);
      const herCount = Math.max(0, Number(vb.her?.count) || 0);
      const himToday = Math.max(0, Number(vb.him?.todayCount) || 0);
      const herToday = Math.max(0, Number(vb.her?.todayCount) || 0);
      const totalVisits = himCount + herCount;
      const todayTotal = himToday + herToday;
      const bothToday = himToday > 0 && herToday > 0;

      const bjDateKey = (ms) => new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
      const nowMs = Date.now();
      const todayKey = bjDateKey(nowMs);
      const yestKey = bjDateKey(nowMs - 86400000);
      const fmtVisit = (iso) => {
        if (!iso) return { exact: "尚未留痕", rel: "" };
        const ms = Date.parse(iso);
        if (!Number.isFinite(ms)) return { exact: "尚未留痕", rel: "" };
        const bj = new Date(ms + 8 * 3600 * 1000);
        const dKey = bj.toISOString().slice(0, 10);
        const hhmm = bj.toISOString().slice(11, 16);
        let exact = `${dKey.slice(5)} ${hhmm}`;
        if (dKey === todayKey) exact = `今天 ${hhmm}`;
        else if (dKey === yestKey) exact = `昨天 ${hhmm}`;
        const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
        let rel = "刚刚";
        if (diffSec >= 86400 * 2) rel = `${Math.floor(diffSec / 86400)} 天前`;
        else if (diffSec >= 86400) rel = "1 天前";
        else if (diffSec >= 3600) rel = `${Math.floor(diffSec / 3600)} 小时前`;
        else if (diffSec >= 60) rel = `${Math.floor(diffSec / 60)} 分钟前`;
        return { exact, rel };
      };

      const himLast = fmtVisit(vb.him?.lastAt);
      const herLast = fmtVisit(vb.her?.lastAt);
      const threeDayCutoff = nowMs - 3 * 24 * 3600 * 1000;
      const logs = (Array.isArray(vb.logs) ? vb.logs : []).filter((entry) => {
        const ms = Date.parse(entry?.at || "");
        return Number.isFinite(ms) && ms >= threeDayCutoff;
      });

      titleEl.textContent = "小屋来访手札 · 双城归家记";
      bodyEl.innerHTML = `
        <div class="wn-vb-modal">
          <div class="wn-vb-hero">
            <div class="wn-vb-hero-main">
              <span class="wn-vb-hero-kicker">COTTAGE GUESTBOOK · 归家档案</span>
              <div class="wn-vb-hero-total">累计共同推门 <strong>${totalVisits}</strong> 次</div>
            </div>
            <span class="wn-vb-hero-pill${bothToday ? " is-both" : ""}">
              ${bothToday ? "✦ 今日双人都回过小屋" : todayTotal > 0 ? `今日来访 ${todayTotal} 次` : "静候今日归来"}
            </span>
          </div>

          <div class="wn-vb-cards">
            <div class="wn-vb-card is-him">
              <div class="wn-vb-card-head">
                <span class="wn-vb-card-who"><i class="wn-vb-dot"></i>${esc(himName)}</span>
                <span class="wn-vb-card-city">${esc(himCity)}</span>
              </div>
              <div class="wn-vb-card-num">
                <strong>${himCount}</strong><span>次来访</span>
                ${himToday > 0 ? `<em class="wn-vb-today-tag">今日 +${himToday}</em>` : ""}
              </div>
              <div class="wn-vb-card-last">
                <span>最近：${esc(himLast.exact)}</span>
                ${himLast.rel ? `<em>${esc(himLast.rel)}</em>` : ""}
              </div>
            </div>

            <div class="wn-vb-card is-her">
              <div class="wn-vb-card-head">
                <span class="wn-vb-card-who"><i class="wn-vb-dot"></i>${esc(herName)}</span>
                <span class="wn-vb-card-city">${esc(herCity)}</span>
              </div>
              <div class="wn-vb-card-num">
                <strong>${herCount}</strong><span>次来访</span>
                ${herToday > 0 ? `<em class="wn-vb-today-tag">今日 +${herToday}</em>` : ""}
              </div>
              <div class="wn-vb-card-last">
                <span>最近：${esc(herLast.exact)}</span>
                ${herLast.rel ? `<em>${esc(herLast.rel)}</em>` : ""}
              </div>
            </div>
          </div>

          <div class="wn-vb-log-section">
            <div class="wn-vb-log-head">
              <strong>近 3 天来访时间轴</strong>
              <span>近 3 天共 ${logs.length} 条</span>
            </div>
            ${
              logs.length
                ? `<div class="wn-vb-log-list">
                    ${logs
                      .map((entry) => {
                        const isHer = entry.role === "her";
                        const who = isHer ? herName : himName;
                        const city = entry.city || (isHer ? herCity : himCity);
                        const ft = fmtVisit(entry.at);
                        return `
                          <div class="wn-vb-log-item ${isHer ? "is-her" : "is-him"}">
                            <span class="wn-vb-log-left">
                              <i class="wn-vb-dot"></i>
                              <strong>${esc(who)}</strong>
                              <span class="wn-vb-log-city">${esc(city)}</span>
                            </span>
                            <span class="wn-vb-log-right">
                              <b>${esc(ft.exact)}</b>
                              ${ft.rel ? `<em>${esc(ft.rel)}</em>` : ""}
                            </span>
                          </div>
                        `;
                      })
                      .join("")}
                  </div>`
                : `<div class="wn-empty" style="padding:1.2rem;"><p>近 3 天暂无新的来访记录，每一次推门回家都会温柔记在这里 ✦</p></div>`
            }
          </div>
          <p class="wn-vb-footnote">每次打开小屋自动记一笔（60 分钟内重复刷新不重复计数，时间轴仅显示近 3 天记录），数据双向同步并归档至云盘。</p>
          <div class="wn-vb-links">
            <button type="button" class="wn-spot-flip-btn" id="wn-vb-spot-tapestry">
              <span>🧵 掀开编织挂毯背面</span>
              <em>翻找或藏小秘密 ›</em>
            </button>
            <button type="button" class="wn-spot-flip-btn" id="wn-vb-open-notes">
              <span>📌 客厅温馨便利贴墙</span>
              <em>写张小叮嘱 ›</em>
            </button>
          </div>
        </div>
      `;
      bodyEl.querySelector("#wn-vb-spot-tapestry")?.addEventListener("click", () => {
        CD.CottageAudio.playFoley("chime");
        this.openRugSecretModal("spot", null, "tapestry");
      });
      bodyEl.querySelector("#wn-vb-open-notes")?.addEventListener("click", () => {
        CD.CottageAudio.playFoley("chime");
        this.openNotesModal();
      });
      this.host.openModal("wn-simple-modal");
    }

    openWallFramePicker(slotKey = "frame2") {
      const st = this.host.getState();
      const rawPhotos = (st.photos || []).filter((p) => !p.isSealed);
      const photos = typeof window.WithNanaData?.sortPhotosNewestFirst === "function"
        ? window.WithNanaData.sortPhotosNewestFirst(rawPhotos)
        : rawPhotos;
      const wf = st.cottageV2?.prefs?.wallFrames || {};
      const parsePref = (raw) => {
        if (!raw) return { id: "", x: 50, y: 26, zoom: 1 };
        if (typeof raw === "string") return { id: raw, x: 50, y: 26, zoom: 1 };
        return {
          id: String(raw.id || ""),
          x: Number.isFinite(Number(raw.x)) ? Math.max(0, Math.min(100, Math.round(Number(raw.x)))) : 50,
          y: Number.isFinite(Number(raw.y)) ? Math.max(0, Math.min(100, Math.round(Number(raw.y)))) : 26,
          zoom: Number.isFinite(Number(raw.zoom)) ? Math.max(1, Math.min(2.4, Number(raw.zoom))) : 1
        };
      };
      const isPortraitSlot = false;
      const selEl = this.container?.querySelector(slotKey === "frame1" ? "#wn-wf-1" : "#wn-wf-3");
      const initPref = parsePref(wf[slotKey]);
      let draft = {
        id: selEl?.dataset.photoId || initPref.id || (photos[0]?.id || ""),
        x: Number.isFinite(Number(selEl?.dataset.cropX)) ? Number(selEl.dataset.cropX) : initPref.x,
        y: Number.isFinite(Number(selEl?.dataset.cropY)) ? Number(selEl.dataset.cropY) : initPref.y,
        zoom: Number.isFinite(Number(selEl?.dataset.cropZoom)) ? Number(selEl.dataset.cropZoom) : initPref.zoom
      };
      const slotLabel = slotKey === "frame1" ? "右墙左胡桃木画框" : "右墙右胡桃木画框";

      const titleEl = document.getElementById("wn-simple-title");
      const bodyEl = document.getElementById("wn-simple-body");
      if (!titleEl || !bodyEl) return;
      titleEl.textContent = `客厅${slotLabel} · 选图与自动裁剪`;

      const computeSmartAutoCrop = (ph) => {
        const w = Number(ph?.width) || 0;
        const h = Number(ph?.height) || 0;
        if (isPortraitSlot) {
          // Vertical 4:5 frame to the left of the window: center subjects gently
          if (w > 0 && h > 0 && w / h > 1.15) return { x: 50, y: 36, zoom: 1.08 };
          return { x: 50, y: 24, zoom: 1.02 };
        }
        if (w > 0 && h > 0 && w / h > 1.25) {
          // Landscape photo -> slightly tighter zoom & upper-middle framing for subjects
          return { x: 50, y: 34, zoom: 1.08 };
        }
        // Portrait / square photo -> upper-third portrait-safe framing so faces never clip
        return { x: 50, y: 22, zoom: 1.04 };
      };

      const saveChoice = async (entry) => {
        const nextFrames = {
          frame1: parsePref(wf.frame1),
          frame2: parsePref(wf.frame2),
          frame3: parsePref(wf.frame3),
          [slotKey]: entry
        };
        const res = await this.host.apiFetch("/home/prefs", {
          method: "PUT",
          body: JSON.stringify({ wallFrames: nextFrames })
        });
        if (res.ok && res.data?.cottageV2) {
          st.cottageV2 = res.data.cottageV2;
          // Keep SWR cache synchronized immediately so reload displays the newly chosen wall frame at 0ms
          try {
            const raw = sessionStorage.getItem("withnana-swr-v1");
            if (raw) {
              const snap = JSON.parse(raw);
              if (snap?.data) {
                snap.data.cottageV2 = res.data.cottageV2;
                const chosenPhoto = photos.find((p) => p.id === entry.id);
                if (
                  chosenPhoto &&
                  typeof chosenPhoto.thumbData === "string" &&
                  (chosenPhoto.thumbData.startsWith("data:image/") || chosenPhoto.thumbData.startsWith("/api/"))
                ) {
                  const arr = Array.isArray(snap.data.photos) ? snap.data.photos : [];
                  const idx = arr.findIndex((p) => p && p.id === chosenPhoto.id);
                  const slim = {
                    id: chosenPhoto.id, city: chosenPhoto.city, takenDate: chosenPhoto.takenDate,
                    caption: chosenPhoto.caption, isStarred: chosenPhoto.isStarred,
                    filterStyle: chosenPhoto.filterStyle, frameStyle: chosenPhoto.frameStyle,
                    reunionId: chosenPhoto.reunionId, isSealed: chosenPhoto.isSealed,
                    thumbData: chosenPhoto.thumbData
                  };
                  if (idx !== -1) arr[idx] = slim;
                  else arr.unshift(slim);
                  snap.data.photos = arr;
                }
                const nextRaw = JSON.stringify(snap);
                if (nextRaw.length <= 520000) sessionStorage.setItem("withnana-swr-v1", nextRaw);
              }
            }
          } catch {}
          this.syncState(false);
          this.host.closeModal("wn-simple-modal");
          this.host.showToast(entry.id === "__none__" ? `已清空${slotLabel}` : `✦ 已保存客厅挂画与裁剪构图`, 2200);
        } else {
          this.host.showToast("保存失败，请稍后重试");
        }
      };

      const renderPickerBody = () => {
        const activePh = photos.find((p) => p.id === draft.id) || null;
        bodyEl.innerHTML = `
          <div class="wn-wf-picker">
            ${
              activePh
                ? `<div class="wn-wfp-crop-card">
                    <div class="wn-wfp-stage-col">
                      <div class="wn-wfp-frame-preview ${isPortraitSlot ? "is-portrait" : "is-landscape"}" id="wn-wfp-preview" title="拖动照片调整构图位置">
                        <img id="wn-wfp-preview-img" src="${activePh.thumbData}" alt="裁剪预览" draggable="false" style="object-position:${draft.x}% ${draft.y}%;transform:scale(${draft.zoom});transform-origin:${draft.x}% ${draft.y}%;">
                      </div>
                    </div>
                    <div class="wn-wfp-controls">
                      <div class="wn-wfp-preset-row">
                        <button type="button" class="wn-qp-chip" data-crop-preset="auto">✨ 智能人像</button>
                        <button type="button" class="wn-qp-chip" data-crop-preset="center">◎ 正中</button>
                        <button type="button" class="wn-qp-chip" data-crop-preset="closeup">🔍 特写</button>
                      </div>
                      <label class="wn-wfp-slider">
                        <span>缩放 <strong id="wn-wfp-zoom-val">${draft.zoom.toFixed(2)}×</strong></span>
                        <input id="wn-wfp-zoom" type="range" min="1" max="2.2" step="0.02" value="${draft.zoom}">
                      </label>
                      <label class="wn-wfp-slider">
                        <span>上下构图 <strong id="wn-wfp-y-val">${draft.y}%</strong></span>
                        <input id="wn-wfp-y" type="range" min="0" max="100" step="1" value="${draft.y}">
                      </label>
                      <div class="wn-wfp-save-row">
                        <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-wfp-save">保存挂画 ✦</button>
                        <button type="button" class="wn-ghost-btn wn-btn-sm" id="wn-wfp-view">看原图</button>
                      </div>
                    </div>
                  </div>`
                : ""
            }
            <div class="wn-wf-picker-top">
              <span class="wn-wf-picker-count">共 ${photos.length} 张 · 上滑浏览选图</span>
              <button type="button" class="wn-ghost-btn wn-btn-sm" id="wn-wfp-upload">+ 上传新照片</button>
            </div>
            <button type="button" class="wn-spot-flip-btn" id="wn-wfp-flip-back">
              <span>🔄 翻转看${slotKey === "frame1" ? "左相框" : "右相框"}背面</span>
              <em>翻找或藏小秘密 ›</em>
            </button>
            ${
              photos.length
                ? `<div class="wn-wf-picker-grid">
                    ${photos
                      .map(
                        (ph) => `
                      <button type="button" class="wn-wf-pick-tile${ph.id === draft.id ? " is-picked" : ""}" data-pick-pid="${esc(ph.id)}">
                        <img src="${ph.thumbData}" alt="${esc(ph.caption || ph.city || "照片")}" loading="lazy" decoding="async">
                        <span>${ph.id === draft.id ? "✓ 已选" : esc(ph.city || (ph.takenDate || "").slice(5) || "选这张")}</span>
                      </button>
                    `
                      )
                      .join("")}
                  </div>`
                : `<div class="wn-empty"><p>影壁还没有照片，点上方「+ 上传新照片」即可挂上墙 ✦</p></div>`
            }
            ${
              draft.id
                ? `<button type="button" class="wn-ghost-btn wn-btn-full" id="wn-wfp-clear" style="margin-top:2px;">恢复原画（暂不放照片）</button>`
                : ""
            }
          </div>
        `;

        const updatePreviewStyle = () => {
          const img = bodyEl.querySelector("#wn-wfp-preview-img");
          if (img) {
            img.style.objectPosition = `${draft.x}% ${draft.y}%`;
            img.style.transform = `scale(${draft.zoom})`;
            img.style.transformOrigin = `${draft.x}% ${draft.y}%`;
          }
          const zv = bodyEl.querySelector("#wn-wfp-zoom-val");
          if (zv) zv.textContent = `${draft.zoom.toFixed(2)}×`;
          const yv = bodyEl.querySelector("#wn-wfp-y-val");
          if (yv) yv.textContent = `${Math.round(draft.y)}%`;
          const zIn = bodyEl.querySelector("#wn-wfp-zoom");
          if (zIn) zIn.value = String(draft.zoom);
          const yIn = bodyEl.querySelector("#wn-wfp-y");
          if (yIn) yIn.value = String(Math.round(draft.y));
        };

        // Direct finger/mouse drag-to-pan on preview frame
        const pv = bodyEl.querySelector("#wn-wfp-preview");
        if (pv) {
          let drag = false, sx = 0, sy = 0, ox = draft.x, oy = draft.y;
          pv.addEventListener("pointerdown", (ev) => {
            drag = true; sx = ev.clientX; sy = ev.clientY; ox = draft.x; oy = draft.y;
            try { pv.setPointerCapture(ev.pointerId); } catch {}
          });
          pv.addEventListener("pointermove", (ev) => {
            if (!drag) return;
            const dx = (ev.clientX - sx) * 0.7;
            const dy = (ev.clientY - sy) * 0.7;
            draft.x = Math.max(0, Math.min(100, Math.round(ox - dx)));
            draft.y = Math.max(0, Math.min(100, Math.round(oy - dy)));
            updatePreviewStyle();
          });
          const endDrag = (ev) => { drag = false; try { pv.releasePointerCapture(ev.pointerId); } catch {} };
          pv.addEventListener("pointerup", endDrag);
          pv.addEventListener("pointercancel", endDrag);
        }

        bodyEl.querySelector("#wn-wfp-zoom")?.addEventListener("input", (ev) => {
          draft.zoom = Math.max(1, Math.min(2.2, Number(ev.target.value) || 1));
          updatePreviewStyle();
        });
        bodyEl.querySelector("#wn-wfp-y")?.addEventListener("input", (ev) => {
          draft.y = Math.max(0, Math.min(100, Math.round(Number(ev.target.value) || 0)));
          updatePreviewStyle();
        });
        bodyEl.querySelectorAll("[data-crop-preset]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const k = btn.dataset.cropPreset;
            if (k === "auto") {
              const auto = computeSmartAutoCrop(activePh);
              draft.x = auto.x; draft.y = auto.y; draft.zoom = auto.zoom;
            } else if (k === "center") {
              draft.x = 50; draft.y = 50; draft.zoom = 1;
            } else if (k === "closeup") {
              draft.x = 50; draft.y = 22; draft.zoom = 1.42;
            }
            updatePreviewStyle();
          });
        });

        bodyEl.querySelector("#wn-wfp-save")?.addEventListener("click", () => saveChoice({ ...draft }));
        bodyEl.querySelector("#wn-wfp-view")?.addEventListener("click", () => {
          this.host.closeModal("wn-simple-modal");
          if (draft.id) this.host.openLightboxById(draft.id);
        });
        bodyEl.querySelector("#wn-wfp-upload")?.addEventListener("click", () => {
          this.host.closeModal("wn-simple-modal");
          if (typeof this.host.openQuickPhotoSheet === "function") this.host.openQuickPhotoSheet();
          else this.host.openUploadModal();
        });
        bodyEl.querySelector("#wn-wfp-flip-back")?.addEventListener("click", () => {
          CD.CottageAudio.playFoley("chime");
          this.openRugSecretModal("spot", null, slotKey === "frame1" ? "frame1" : "frame2");
        });
        bodyEl.querySelector("#wn-wfp-clear")?.addEventListener("click", () => saveChoice({ id: "__none__", x: 50, y: 26, zoom: 1 }));
        bodyEl.querySelectorAll("[data-pick-pid]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const ph = photos.find((p) => p.id === btn.dataset.pickPid);
            if (!ph) return;
            const auto = computeSmartAutoCrop(ph);
            draft = { id: ph.id, x: auto.x, y: auto.y, zoom: auto.zoom };
            renderPickerBody();
            try { bodyEl.scrollTo({ top: 0, behavior: "smooth" }); } catch {}
          });
        });
      };

      renderPickerBody();
      this.host.openModal("wn-simple-modal");
    }

    openFestivalDecorModal() {
      const st = this.host.getState();
      const curTheme = st.cottageV2?.prefs?.festivalTheme || "auto";
      const themes = CD.FESTIVAL_THEMES || [];
      const titleEl = document.getElementById("wn-simple-title");
      const bodyEl = document.getElementById("wn-simple-body");
      if (!titleEl || !bodyEl) return;
      titleEl.textContent = "全年节日实景 · 14 套专属装扮";
      bodyEl.innerHTML = `
        <div class="wn-fest-picker">
          <p class="wn-fest-picker-desc">覆盖全年 14 套实景级客厅换装（窗外双城天气实时透出），自动模式按节日分量智能分层：圣诞/春节提前 10 天、大节提前 5 天、常规节提前 2–3 天，生日与重逢优先插播 ✦</p>
          <div class="wn-fest-grid">
            ${themes
              .map(
                (t) => `
              <button type="button" class="wn-fest-card${t.id === curTheme ? " is-active" : ""}" data-fest-pick="${esc(t.id)}">
                <strong>${esc(t.label)}</strong>
                ${t.desc ? `<small>${esc(t.desc)}</small>` : ""}
              </button>
            `
              )
              .join("")}
          </div>
          <button type="button" class="wn-spot-flip-btn" id="wn-fest-spot-olive" style="margin-top:4px;">
            <span>🪴 拨开橄榄树花盆鹅卵石</span>
            <em>翻找或藏小秘密 ›</em>
          </button>
        </div>
      `;
      bodyEl.querySelector("#wn-fest-spot-olive")?.addEventListener("click", () => {
        CD.CottageAudio.playFoley("chime");
        this.openRugSecretModal("spot", null, "olive");
      });
      bodyEl.querySelectorAll("[data-fest-pick]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const picked = btn.dataset.festPick;
          const res = await this.host.apiFetch("/home/prefs", {
            method: "PUT",
            body: JSON.stringify({ festivalTheme: picked })
          });
          if (res.ok && res.data?.cottageV2) {
            st.cottageV2 = res.data.cottageV2;
            this.syncState(false);
            this.host.closeModal("wn-simple-modal");
            const meta = themes.find((x) => x.id === picked);
            this.host.showToast(picked === "auto" ? "✦ 已切回自动按真实节日换装" : `✦ 小屋已换上「${meta?.short || picked}」主题装扮`, 2300);
          } else {
            this.host.showToast(res.data?.error || "切换失败，请稍后重试");
          }
        });
      });
      this.host.openModal("wn-simple-modal");
    }

    interactFireplace() {
      this.fireBoostUntil = Date.now() + 5000;
      const firePlaying = Boolean(CD.CottageAudio.isPlaying && (CD.CottageAudio.levels?.fireplace || 0) > 0.02);
      const musicActive = Boolean(CD.CottageAudio.getMusicState?.().playing);
      if (firePlaying) {
        // Stop ONLY fireplace/ambient mixer — NEVER interrupt the vinyl record!
        CD.CottageAudio.stopMixer?.();
        this.spawnSceneFloat(10.8, 72, ["✨", "🔥"], 4);
        this.showSpotToast("fireplace", musicActive ? "🔥 已收起背景炉火声，唱片继续播放" : "🔥 炉火轻摇，已收起壁炉柴火声");
      } else {
        CD.CottageAudio.startMixer({ fireplace: 0.68, rain: 0, purr: 0, piano: 0 });
        this.spawnSceneFloat(10.8, 72, ["✨", "🔥", "✦"], 7);
        for (let i = 0; i < 14; i++) {
          this.clinkSparks.push({
            x: 0.095 + Math.random() * 0.025,
            y: 0.78 + Math.random() * 0.04,
            vx: (Math.random() - 0.35) * 0.0024,
            vy: -0.0025 - Math.random() * 0.0038,
            life: 1.05,
            color: i % 2 === 0 ? "255,196,88" : "255,126,56",
            r: 1.8 + Math.random() * 1.4
          });
        }
        if (Date.now() >= (this.petBusyUntil.pet_cat || 0)) {
          this.movePetSmooth("pet_cat", { x: 23.2, y: 92.2, zone: "rug", arrivalPose: "cozy", arrivalFacingLeft: true, bubble: "烤烤壁炉好暖和呀~ 🔥" });
        } else {
          this.showPetBubble("pet_cat", "烤烤壁炉好暖和呀~ 🔥", 2800);
        }
        this.showSpotToast(
          "fireplace",
          musicActive
            ? "🔥 炉火转为白噪伴奏（再点关闭）"
            : "🔥 添了胡桃木柴，炉火正噼啪作响"
        );
      }
      this.syncState(false);
    }

    syncCupsVisual(shellEl = null) {
      const shell = shellEl || this.container?.querySelector("#wn-cottage-shell");
      if (!shell) return;
      const st = this.host.getState?.() || {};
      const myRole = st.viewer?.role || "him";
      const himName = st.profile?.him?.name || "振国";
      const herName = st.profile?.her?.name || "娜娜";
      const v2 = st.cottageV2 || {};
      const pcState = computePeriodCareState(v2.prefs?.periodCare);
      const cupsBtn = shell.querySelector("#wn-hs-cups");
      const glowEl = shell.querySelector("#wn-cups-glow");
      const tipEl = shell.querySelector("#wn-tip-cups");

      const showSosCrimson = myRole === "him" && (pcState.sosActive || (pcState.isOnPeriod && pcState.periodDay === 1));
      const showPreWarn = myRole === "him" && !showSosCrimson && (pcState.prePeriodAlert || pcState.isOnPeriod);
      const showHerWarmTea = myRole === "her" && (pcState.sosRespondedFresh || pcState.isOnPeriod);
      const showHerSos = myRole === "her" && (pcState.sosActive || pcState.monthlyCrampAsk);

      if (cupsBtn) {
        cupsBtn.classList.toggle("is-sos", showSosCrimson);
        cupsBtn.classList.toggle("is-pre-warn", showPreWarn || showHerSos);
        cupsBtn.classList.toggle("is-tea-warm", showHerWarmTea);
      }
      if (glowEl) {
        glowEl.hidden = !(showSosCrimson || showPreWarn || showHerWarmTea || showHerSos);
      }
      if (tipEl) {
        if (myRole === "him" && pcState.sosActive) {
          tipEl.textContent = `❤️‍🩹 ${herName}说肚子不舒服 · 点茶杯查看并安抚她`;
        } else if (myRole === "him" && pcState.isOnPeriod) {
          tipEl.textContent = pcState.periodDay === 1
            ? `❤️‍🩹 ${herName}今天姨妈第 1 天 · 点茶杯递热茶哄哄她`
            : `🫖 ${herName}经期第 ${pcState.periodDay} 天 · 点茶杯多关心她`;
        } else if (showPreWarn) {
          const dLbl = pcState.daysUntilNext > 0 ? `还有 ${pcState.daysUntilNext} 天` : "就在这两天";
          tipEl.textContent = `🤫 静默提醒 · 距第 9 天${dLbl} · 点茶杯查看`;
        } else if (myRole === "her" && pcState.sosRespondedFresh) {
          tipEl.textContent = `💌 ${himName}给你留了贴心回应 · 点茶杯看看`;
        } else if (myRole === "her" && pcState.isOnPeriod) {
          tipEl.textContent = pcState.periodDay === 1
            ? `🫖 姨妈第 1 天 · 暖暖的红糖姜茶已为你温好`
            : `🫖 经期第 ${pcState.periodDay} 天 · 记得保暖多喝热水`;
        } else if (showHerSos) {
          tipEl.textContent = pcState.sosActive
            ? `❤️‍🩹 已亮起${himName}的暖红茶杯 · 点茶杯查看`
            : "🌷 差不多过了一个月啦 · 点茶杯记一下有没有肚子疼";
        } else {
          tipEl.textContent = "🌸 暖茶经期日历";
        }
      }
    }

    async interactCoffeeCups() {
      CD.CottageAudio.playFoley("chime");
      this.spawnSceneFloat(46, 74, ["🌸", "✦", "♡"], 5);
      this.openCupsModal();
    }

    interactSofa() {
      const whispers = [
        "🛋️ 留好最软的角落，等你窝着看电影",
        "🛋️ 靠垫已经拍松啦，随时等你靠过来",
        "🛋️ 羊羔绒沙发理平啦，欢迎回来躺平"
      ];
      CD.CottageAudio.playFoley("purr_stroke");
      this.spawnSceneFloat(50, 65, ["✦", "♡", "☁"], 4);
      // Only one pet responds per tap (alternating cleanly, never both at once!)
      this._sofaPetToggle = !this._sofaPetToggle;
      if (this._sofaPetToggle && Date.now() >= (this.petBusyUntil.pet_cat || 0)) {
        if (this.petPositions.pet_cat.zone === "sofa") {
          this.petPositions.pet_cat.pose = Math.random() < 0.5 ? "stretch" : "purring";
          this.syncState(false);
          this.showPetBubble("pet_cat", "拍松的靠垫更软乎啦 ♡", 2600);
        } else {
          this.jumpCatToSofa("沙发拍松啦，我先来帮你暖暖位子 ♡");
        }
      } else if (Date.now() >= (this.petBusyUntil.pet_dog || 0)) {
        this.movePetSmooth("pet_dog", {
          x: 70.2, y: 92.6, zone: "rug",
          arrivalPose: "play_bow", arrivalFacingLeft: true,
          bubble: "汪！我在沙发边陪你们看电影 ✦"
        });
      }
      this.showSpotToast("sofa", whispers[Math.floor(Math.random() * whispers.length)]);
    }

    getHidingSpotsMap(prefs = null) {
      const p = prefs || this.host.getState?.()?.cottageV2?.prefs || {};
      const out = { him: {}, her: {} };
      if (p.hidingSpots && typeof p.hidingSpots === "object") {
        ["him", "her"].forEach((role) => {
          const src = p.hidingSpots[role];
          if (src && typeof src === "object") {
            for (const [sid, val] of Object.entries(src)) {
              if (HIDING_SPOT_MAP[sid] && val && typeof val === "object") {
                out[role][sid] = { ...val, spotId: sid };
              }
            }
          }
        });
      }
      // Seamless fallback for legacy rugSecrets / rugSecret
      if (!out.him.rug && p.rugSecrets?.him) out.him.rug = { ...p.rugSecrets.him, spotId: "rug" };
      if (!out.her.rug && p.rugSecrets?.her) out.her.rug = { ...p.rugSecrets.her, spotId: "rug" };
      if (p.rugSecret && typeof p.rugSecret === "object") {
        const by = p.rugSecret.by === "her" ? "her" : "him";
        if (!out[by].rug) out[by].rug = { ...p.rugSecret, spotId: "rug" };
      }
      return out;
    }

    getUnifiedStashInfo(prefs, role) {
      const map = this.getHidingSpotsMap(prefs);
      const roleSpots = map[role] || {};
      let amount = 0;
      let stashCount = 0;
      const spots = [];
      for (const [sid, item] of Object.entries(roleSpots)) {
        if (item && item.status === "hidden" && item.kind === "stash_money") {
          spots.push(sid);
          if ((Number(item.amount) || 0) > amount) amount = Number(item.amount) || 0;
          if ((Number(item.stashCount) || 1) > stashCount) stashCount = Number(item.stashCount) || 1;
        }
      }
      return { amount, stashCount, spots };
    }

    getOwnHiddenSpotsList(prefs, role) {
      const map = this.getHidingSpotsMap(prefs);
      const roleSpots = map[role] || {};
      const list = [];
      for (const spot of HIDING_SPOTS) {
        const item = roleSpots[spot.id];
        if (item && item.status === "hidden") {
          list.push({ spotId: spot.id, meta: spot, item });
        }
      }
      return list;
    }

    getRugSecretsMap(prefs = null) {
      const map = this.getHidingSpotsMap(prefs);
      return { him: map.him.rug || null, her: map.her.rug || null };
    }

    hideSpotPeekChip() {
      if (this.spotPeekChipTimer) {
        clearTimeout(this.spotPeekChipTimer);
        this.spotPeekChipTimer = 0;
      }
      if (this.spotPeekChipEl) {
        this.spotPeekChipEl.remove();
        this.spotPeekChipEl = null;
      }
    }

    showSpotToast(spotId, message, duration = 4800) {
      const meta = HIDING_SPOT_MAP[spotId];
      if (!meta) {
        this.host.showToast(message, duration);
        return;
      }
      const shortActMap = {
        sofa: "摸靠垫后 ›",
        lamp: "抬灯座 ›",
        vase: "搬花瓶 ›",
        fireplace: "翻小铁盒 ›",
        mailbox: "看信盘底 ›"
      };
      this.host.showToast(message, {
        duration,
        action: {
          label: shortActMap[spotId] || `${meta.actionLabel} ›`,
          onClick: () => {
            CD.CottageAudio.playFoley("chime");
            this.openRugSecretModal("spot", null, spotId);
          }
        }
      });
    }

    showSpotPeekChip(spotId) {
      const meta = HIDING_SPOT_MAP[spotId];
      if (!meta) return;
      this.showSpotToast(spotId, `${meta.icon} ${meta.label}`, 4600);
    }

    syncRugVisual(shellEl = null) {
      const shell = shellEl || this.container?.querySelector("#wn-cottage-shell");
      if (!shell) return;
      // Zero-spoiler policy across all 12 hiding spots: NEVER reveal glint/dot on the scene!
      const glint = shell.querySelector("#wn-rug-glint");
      const tip = shell.querySelector("#wn-tip-rug");
      const rugBtn = shell.querySelector("#wn-hs-rug");
      if (glint) glint.hidden = true;
      if (rugBtn) rugBtn.classList.remove("has-secret");
      if (tip) {
        tip.textContent = "✨ 轻点地毯 · 发现随机惊喜或翻找/藏秘密";
      }
    }

    interactRug(ev) {
      const st = this.host.getState?.() || {};
      const myRole = st.viewer?.role || "him";
      const partnerRole = myRole === "him" ? "her" : "him";
      const himName = st.profile?.him?.name || "振国";
      const herName = st.profile?.her?.name || "娜娜";
      const partnerName = myRole === "him" ? herName : himName;
      const catName = (st.pets || []).find((p) => p.species === "cat")?.name || "糯米";
      const dogName = (st.pets || []).find((p) => p.species === "dog")?.name || "豆包";
      const spotsMap = this.getHidingSpotsMap(st.cottageV2?.prefs);
      const partnerRs = spotsMap[partnerRole]?.rug || null;

      // Compute tap location inside scene for localized sparkle burst
      let fxX = 50;
      let fxY = 89;
      const scene = this.container?.querySelector("#wn-cottage-scene");
      if (ev && scene) {
        const sr = scene.getBoundingClientRect();
        if (sr.width > 0 && sr.height > 0) {
          fxX = Math.max(20, Math.min(80, ((ev.clientX - sr.left) / sr.width) * 100));
          fxY = Math.max(82, Math.min(96, ((ev.clientY - sr.top) / sr.height) * 100));
        }
      }

      // Case A: Partner hid a secret under the rug -> Dramatic Caught-Red-Handed Reveal!
      if (partnerRs && partnerRs.status === "hidden" && !partnerRs.peekedByPartner) {
        CD.CottageAudio.playFoley("chime");
        this.spawnSceneFloat(fxX, fxY - 3, ["✨", "💰", "💌", "✦"], 7);
        if (Date.now() >= (this.petBusyUntil.pet_dog || 0)) {
          this.showPetBubble("pet_dog", `汪汪！我就看见${partnerName}刚才鬼鬼祟祟蹲这儿！`, 3400);
        } else if (Date.now() >= (this.petBusyUntil.pet_cat || 0)) {
          this.showPetBubble("pet_cat", "喵！被我盯了好久，终于掀开啦 🐾", 3400);
        }
        this.openRugSecretModal("found", null, "rug");
        return;
      }

      // Case B: Trigger a delightful non-repeating random rug discovery event!
      const events = [
        {
          icon: "🐟",
          tag: "萌宠私藏",
          title: `摸到${catName}偷藏的小鱼干`,
          desc: `掀开羊绒毯角，发现一根咬了一半的小鱼干！${catName}立刻竖起耳朵，一脸「你怎么找到我小金库了」的表情。`,
          pet: "pet_cat",
          petPose: "curious_tilt",
          petBubble: "喵？！那是我的宵夜储备！",
          floats: ["🐟", "🐾", "✦"]
        },
        {
          icon: "🎾",
          tag: "绒毯奇遇",
          title: `滚出${dogName}埋了三天的网球`,
          desc: `轻拍地毯时咕噜噜滚出一颗沾着毛绒的小网球，${dogName}瞬间摇着尾巴冲过来邀功，想让你再陪它玩一局！`,
          pet: "pet_dog",
          petPose: "fetch_hop",
          petBubble: "汪！找到啦，快丢给我！🎾",
          floats: ["🎾", "✨", "🐾"]
        },
        {
          icon: "🧦",
          tag: "双城生活",
          title: `翻出一只${partnerName}落下的单只袜子`,
          desc: `地毯边角下居然压着一只软乎乎的袜子——一定是${partnerName}上次来住时走得太急忘带走的，先替TA收好吧。`,
          pet: "pet_dog",
          petPose: "sniff",
          petBubble: `嗅嗅… 是${partnerName}的味道 ♡`,
          floats: ["🧦", "♡", "✦"]
        },
        {
          icon: "🪙",
          tag: "今日小幸运",
          title: "叮当！绒毛里卡着一枚亮晶晶的一元硬币",
          desc: "扫地时指尖碰到一个冰凉的小圆片，原来是一枚闪亮的一元硬币！今日双城好运值悄悄 +1。",
          pet: "pet_cat",
          petPose: "pounce",
          petBubble: "亮晶晶的！借我拍一下～",
          floats: ["🪙", "✨", "✦"]
        },
        {
          icon: "🧹",
          tag: "认真打扫",
          title: "把羊绒地毯拍松理平了",
          desc: "认认真真把地毯拍松、抚平了每一道褶皱，窗外天光洒下来暖烘烘的，屋里顿时亮堂了不少。",
          pet: "pet_cat",
          petPose: "purring",
          petBubble: "地毯软乎乎的，好想打滚 ♡",
          floats: ["✨", "☁", "✦"]
        },
        {
          icon: "🍬",
          tag: "甜蜜彩蛋",
          title: "摸到一颗还没拆封的奶糖",
          desc: "在茶几旁的地毯边捡到一颗圆滚滚的大白兔奶糖，糖纸还崭新着，偷偷留到下次见面一人咬一半。",
          pet: "pet_dog",
          petPose: "head_tilt",
          petBubble: "汪？小狗能闻闻甜甜的味吗",
          floats: ["🍬", "♡", "✨"]
        },
        {
          icon: "📸",
          tag: "时光碎片",
          title: "拾起一张滑落的小拍立得便签",
          desc: `地毯缝隙里夹着一张微微卷边的便签纸，上面写着一行小字：“无论相隔 1,089 公里，今天也比昨天更想你。”`,
          pet: "pet_cat",
          petPose: "cozy",
          petBubble: "我也帮主人想你了 ✦",
          floats: ["📸", "♡", "✦"]
        },
        {
          icon: "🌸",
          tag: "跨城来风",
          title: "毯角粘着一片窗外飘来的花瓣",
          desc: `一片极轻的花瓣静静落在地毯纹理间，像是从${partnerName}所在的那座城市随晚风捎来的问候。`,
          pet: "pet_cat",
          petPose: "look_up",
          petBubble: "风里飘来香香的味道 🌸",
          floats: ["🌸", "🍃", "✨"]
        },
        {
          icon: "🔑",
          tag: "秘密信物",
          title: "发现一枚刻着 Z & N 的黄铜小挂件",
          desc: "指尖蹭过绒面摸到一枚温润的黄铜钥匙扣，背面细细刻着 Z & N，在客厅暖光里泛着柔光。",
          pet: "pet_dog",
          petPose: "cozy",
          petBubble: "守好咱们的小家钥匙！",
          floats: ["🔑", "✦", "✨"]
        },
        {
          icon: "🧶",
          tag: "慵懒午后",
          title: `踢到一团散开的奶油色毛线球`,
          desc: `地毯边滚出一小团蓬松毛线，${catName}立刻压低身子摆出蓄力扑击架势，客厅瞬间热闹起来！`,
          pet: "pet_cat",
          petPose: "bat_yarn",
          petBubble: "看我无影猫猫拳！🧶",
          floats: ["🧶", "🐾", "✦"]
        }
      ];

      let idx = Math.floor(Math.random() * events.length);
      if (idx === this._lastRugEventIdx && events.length > 1) {
        idx = (idx + 1 + Math.floor(Math.random() * (events.length - 1))) % events.length;
      }
      this._lastRugEventIdx = idx;
      const picked = events[idx];

      CD.CottageAudio.playFoley(picked.pet === "pet_cat" ? "purr_stroke" : "chime");
      this.spawnSceneFloat(fxX, fxY - 2, picked.floats || ["✨", "✦"], 5);
      if (picked.pet && Date.now() >= (this.petBusyUntil[picked.pet] || 0)) {
        if (picked.pet === "pet_dog" && this.petPositions.pet_dog?.zone === "rug") {
          this.movePetSmooth("pet_dog", {
            x: Math.max(20, Math.min(76, fxX + (fxX > 50 ? -8 : 8))),
            y: Math.max(84, Math.min(94, fxY)),
            zone: "rug",
            arrivalPose: picked.petPose || "play_bow",
            arrivalFacingLeft: fxX < (this.petPositions.pet_dog?.x || 50),
            bubble: picked.petBubble
          });
        } else {
          this.petPositions[picked.pet].pose = picked.petPose || "cozy";
          this.syncState(false);
          this.showPetBubble(picked.pet, picked.petBubble, 2800);
        }
      }
      this.openRugSecretModal("event", picked, "rug");
    }

    // Offline + Real-Time Caught/Confiscated Alert (guarantees hider is ALWAYS notified upon entering Cottage!)
    getSeenConfiscatedSet() {
      try {
        const raw = localStorage.getItem("withnana-seen-confiscated-v1");
        const arr = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : []);
      } catch {
        return new Set();
      }
    }

    markConfiscatedSeen(key) {
      if (!key) return;
      try {
        const list = [...this.getSeenConfiscatedSet()];
        if (!list.includes(key)) {
          list.unshift(key);
          localStorage.setItem("withnana-seen-confiscated-v1", JSON.stringify(list.slice(0, 40)));
        }
      } catch {}
    }

    checkConfiscatedAlerts(st, { isBoot = false } = {}) {
      if (!st?.cottageV2?.prefs || !st?.viewer?.role || !this.mounted) return;
      const myRole = st.viewer.role;
      const prefs = st.cottageV2.prefs;
      const seen = this.getSeenConfiscatedSet();
      const candidates = [];

      const spots = this.getHidingSpotsMap(prefs);
      for (const [sid, item] of Object.entries(spots[myRole] || {})) {
        if (!item || item.status !== "confiscated" || item.foundBy === myRole) continue;
        const ts = Number(item.updatedAtMs || Date.parse(item.foundAt || "") || 0);
        const key = `${item.id}:${ts || item.foundAt || sid}`;
        if (!seen.has(key)) {
          candidates.push({
            key,
            ts,
            spotId: sid,
            kind: item.kind || "stash_money",
            amount: Number(item.amount || 0),
            title: item.title || "小秘密",
            replyNote: item.replyNote || "",
            foundBy: item.foundBy || (myRole === "him" ? "her" : "him"),
            foundAt: item.foundAt || ""
          });
        }
      }

      const cutoffMs = Date.now() - 14 * 24 * 3600 * 1000;
      const hist = Array.isArray(prefs.rugHistory) ? prefs.rugHistory : [];
      for (const h of hist) {
        if (!h || h.by !== myRole || h.status !== "confiscated" || h.foundBy === myRole) continue;
        const ts = Date.parse(h.foundAt || "") || 0;
        if (ts && ts < cutoffMs) continue;
        const sid = h.spotId && HIDING_SPOT_MAP[h.spotId] ? h.spotId : "rug";
        const key = `${h.id}:${ts || h.foundAt || sid}`;
        const dupId = candidates.some((c) => c.key.startsWith(`${h.id}:`));
        const seenSameId = [...seen].some((k) => k.startsWith(`${h.id}:`));
        if (!seen.has(key) && !dupId && !seenSameId) {
          candidates.push({
            key,
            ts,
            spotId: sid,
            kind: h.kind || "stash_money",
            amount: Number(h.amount || 0),
            title: h.title || "小秘密",
            replyNote: h.replyNote || "",
            foundBy: h.foundBy || (myRole === "him" ? "her" : "him"),
            foundAt: h.foundAt || ""
          });
        }
      }

      if (!candidates.length) return;
      candidates.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      const latest = candidates[0];
      candidates.forEach((c) => this.markConfiscatedSeen(c.key));

      const showNow = () => {
        if (!this.mounted || !this.tabActive) return;
        this.openConfiscatedNoticeModal(latest, this.host.getState?.() || st);
      };

      if (this.confiscatedAlertTimer) { clearTimeout(this.confiscatedAlertTimer); this.confiscatedAlertTimer = 0; }
      if (isBoot) {
        this.confiscatedAlertTimer = window.setTimeout(() => {
          this.confiscatedAlertTimer = 0;
          showNow();
        }, 850);
      } else {
        showNow();
      }
    }

    openConfiscatedNoticeModal(item, st) {
      if (!item) return;
      const myRole = st?.viewer?.role || "him";
      const partnerName = myRole === "him" ? (st?.profile?.her?.name || "娜娜") : (st?.profile?.him?.name || "振国");
      const spotMeta = HIDING_SPOT_MAP[item.spotId] || HIDING_SPOT_MAP.rug;
      const isMoney = item.kind === "stash_money";
      const fundTotal = Number(st?.cottageV2?.prefs?.rugFund || 0);
      const foundTimeStr = (() => {
        const ms = Date.parse(item.foundAt || "") || item.ts || 0;
        if (!ms) return "";
        const bj = new Date(ms + 8 * 3600 * 1000);
        return `${bj.toISOString().slice(5, 10)} ${bj.toISOString().slice(11, 16)}`;
      })();

      CD.CottageAudio.playFoley("chime");
      this.spawnSceneFloat(50, 74, isMoney ? ["😱", "💰", "💸", "♡"] : ["💕", "🎁", "✨", "♡"], 9);

      const existingModal = document.getElementById("wn-simple-modal");
      if (existingModal && !existingModal.hidden) {
        const replyTxt = item.replyNote ? ` · “${item.replyNote}”` : "";
        this.host.showToast(
          `😱 ${partnerName}翻看【${spotMeta.label}】时没收了你的「${item.title}」${replyTxt}`,
          {
            duration: 5600,
            action: { label: "去看看 ›", onClick: () => this.openRugSecretModal("spot", null, item.spotId) }
          }
        );
        return;
      }

      const titleEl = document.getElementById("wn-simple-title");
      const bodyEl = document.getElementById("wn-simple-body");
      if (!titleEl || !bodyEl) return;

      titleEl.textContent = isMoney ? "😱 糟糕！私房钱被抓包充公啦" : "💕 你藏的小惊喜被发现啦";
      bodyEl.innerHTML = `
        <div class="wn-caught-alert-modal">
          <div class="wn-caught-alert-hero">
            <span class="wn-caught-alert-ico" aria-hidden="true">${isMoney ? "💰" : "🎁"}</span>
            <div class="wn-caught-alert-copy">
              <span class="wn-caught-alert-pill">${spotMeta.icon} 抓包地点 · ${esc(spotMeta.label)}${foundTimeStr ? ` · ${esc(foundTimeStr)}` : ""}</span>
              <h4>${esc(item.title)}</h4>
              <p>${esc(partnerName)}在翻看${esc(spotMeta.label)}时眼尖发现了你藏的小秘密${isMoney ? "，全屋私房钱已光荣充公归零并转入双人甜蜜基金！" : "，并且开心收下了这份心意 ♡"}</p>
            </div>
          </div>
          ${item.replyNote ? `<blockquote class="wn-rug-caught-note">${esc(partnerName)}现场留言：“${esc(item.replyNote)}”</blockquote>` : ""}
          ${isMoney ? `<div class="wn-rug-fund-bar"><div class="wn-rug-fund-left"><span>💰 当前双人甜蜜基金</span><strong>¥${fundTotal.toLocaleString("zh-CN")}</strong></div><span class="wn-rug-fund-hint">换个更隐秘的角落重新攒吧～</span></div>` : ""}
          <div class="wn-caught-alert-acts">
            <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-caught-ack-btn">${isMoney ? "认栽啦 😂" : "好开心 ♡"}</button>
            <button type="button" class="wn-ghost-btn wn-btn-sm" id="wn-caught-inspect-btn">去看看${esc(spotMeta.short)}</button>
          </div>
        </div>
      `;
      bodyEl.querySelector("#wn-caught-ack-btn")?.addEventListener("click", () => {
        this.host.closeModal("wn-simple-modal");
      });
      bodyEl.querySelector("#wn-caught-inspect-btn")?.addEventListener("click", () => {
        this.openRugSecretModal("spot", null, item.spotId);
      });
      this.host.openModal("wn-simple-modal");
    }

    // Playful random pet reactions when vinyl music is playing unmuted!
    handleMusicStateForPets(snap) {
      const ms = snap || CD.CottageAudio.getMusicState?.() || {};
      const audible = Boolean(ms.playing && !CD.CottageAudio.localMuted);
      const trackId = ms.track?.id || ms.track?.title || "";
      const justStarted = audible && (!this.wasMusicPlayingForPets || (trackId && trackId !== this.lastMusicTrackId));
      this.wasMusicPlayingForPets = audible;
      if (trackId) this.lastMusicTrackId = trackId;

      if (!audible) {
        if (this.petMusicTimer) { clearTimeout(this.petMusicTimer); this.petMusicTimer = 0; }
        return;
      }
      if (justStarted && this.isVisuallyRunning()) {
        if (this.petMusicTimer) { clearTimeout(this.petMusicTimer); this.petMusicTimer = 0; }
        this.petMusicTimer = window.setTimeout(() => {
          this.petMusicTimer = 0;
          this.triggerPetMusicGroove({ isTrackStart: true });
          this.syncPetMusicLoop();
        }, randRange(1500, 2500));
      } else {
        this.syncPetMusicLoop();
      }
    }

    syncPetMusicLoop() {
      if (this.petMusicTimer) return;
      const ms = CD.CottageAudio.getMusicState?.() || {};
      if (!ms.playing || CD.CottageAudio.localMuted || !this.isVisuallyRunning()) return;
      this.petMusicTimer = window.setTimeout(() => {
        this.petMusicTimer = 0;
        const cur = CD.CottageAudio.getMusicState?.() || {};
        if (!cur.playing || CD.CottageAudio.localMuted || !this.isVisuallyRunning()) return;
        this.triggerPetMusicGroove({ isTrackStart: false });
        this.syncPetMusicLoop();
      }, randRange(16000, 28000));
    }

    triggerPetMusicGroove({ isTrackStart = false } = {}) {
      if (!this.isVisuallyRunning() || !this.container) return;
      const ms = CD.CottageAudio.getMusicState?.() || {};
      if (!ms.playing || CD.CottageAudio.localMuted) return;
      const now = Date.now();
      const bjHr = CD.getBeijingHour ? CD.getBeijingHour() : 20;
      const isDeepNight = bjHr >= 23.5 || bjHr < 6.0;
      if (isDeepNight && !isTrackStart) return;

      const eligible = ["pet_cat", "pet_dog"].filter((pid) => {
        if (this.activeEaterPetId === pid) return false;
        if (now < (this.petBusyUntil[pid] || 0)) return false;
        return true;
      });
      if (!eligible.length) return;
      const petId = eligible[Math.floor(Math.random() * eligible.length)];
      const isCat = petId === "pet_cat";
      const sp = isCat ? "cat" : "dog";
      const pos = this.petPositions[petId];
      if (!pos) return;

      const happyPoses = isCat
        ? (pos.zone === "sofa" ? ["knead", "purring", "curious_tilt", "stretch"] : ["belly_roll", "bat_yarn", "purring", "curious_tilt"])
        : ["tail_chase", "fetch_hop", "play_bow", "belly_rub", "purring"];
      const nextPose = happyPoses[Math.floor(Math.random() * happyPoses.length)];
      pos.pose = nextPose;
      this.petBusyUntil[petId] = now + 4200;
      this.setPetPoseHold(petId, nextPose, randRange(9000, 14000));
      this.syncState(false);

      const actorEl = this.container.querySelector(isCat ? "#wn-pet-actor-cat" : "#wn-pet-actor-dog");
      if (actorEl) {
        actorEl.classList.remove("is-music-groove");
        void actorEl.offsetWidth;
        actorEl.classList.add("is-music-groove");
        if (this.petGrooveResetTimers[petId]) clearTimeout(this.petGrooveResetTimers[petId]);
        this.petGrooveResetTimers[petId] = window.setTimeout(() => {
          actorEl.classList.remove("is-music-groove");
          this.petGrooveResetTimers[petId] = 0;
        }, 3800);
      }

      const notes = ["🎵", "🎶", "✨", "♡"];
      this.spawnBurst(petId, notes[Math.floor(Math.random() * 2)], 3);
      const trackTitle = String(ms.track?.title || "").trim().slice(0, 18);
      const pool = CD.PET_WHISPERS[sp]?.music || ["跟着音乐摇尾巴 🎵"];
      let line = pool[Math.floor(Math.random() * pool.length)];
      if (trackTitle && (isTrackStart || Math.random() < 0.36)) {
        line = isCat
          ? `喵呜～正在放《${trackTitle}》，耳朵跟着节拍摇起来 🎵`
          : `汪！听见《${trackTitle}》尾巴忍不住跟着打拍子 🎶`;
      }
      this.showPetBubble(petId, line, 3400);
    }

    openRugSecretModal(initialMode = "event", randomEvent = null, initialSpotId = "rug") {
      const st = this.host.getState?.() || {};
      const myRole = st.viewer?.role || "him";
      const himName = st.profile?.him?.name || "振国";
      const herName = st.profile?.her?.name || "娜娜";
      const myName = myRole === "him" ? himName : herName;
      const partnerName = myRole === "him" ? herName : himName;

      const titleEl = document.getElementById("wn-simple-title");
      const body = document.getElementById("wn-simple-body");
      if (!titleEl || !body) return;

      let activeSpotId = HIDING_SPOT_MAP[initialSpotId] ? initialSpotId : "rug";
      let showHideForm = false;
      let chosenKind = "stash_money";
      let chosenAmount = 520;
      let draftNote = "";
      let draftTitle = "";
      let showHistory = false;
      let showSelfList = false;
      let rugBusy = false;

      const KIND_META = {
        stash_money: {
          icon: "💰",
          label: "偷藏私房钱",
          defaultTitle: (amt) => `偷藏的私房钱 ¥${amt}`,
          placeholder: myRole === "him" ? `求生欲备注（如：存着给${herName}买花和大闸蟹的！）` : `悄悄话备注（如：偷偷攒着和${himName}去旅行的基金！）`
        },
        love_note: {
          icon: "💌",
          label: "藏小情书",
          defaultTitle: (spotLbl) => `藏在${spotLbl}的小情书`,
          placeholder: `写一句只有${partnerName}翻到这里才会看到的悄悄话…`
        },
        coupon: {
          icon: "🎫",
          label: "专属兑换券",
          defaultTitle: () => myRole === "him" ? "无条件听话按摩券" : "下次见面超级贴贴券",
          placeholder: myRole === "him" ? "例如：凭此券随时召唤肩颈按摩30分钟 + 奶茶一杯" : "例如：凭此券下次见面直接解锁十个抱抱"
        },
        candy: {
          icon: "🍬",
          label: "藏颗小零食",
          defaultTitle: (spotLbl) => `${spotLbl}私藏的小甜点`,
          placeholder: "藏了一颗舍不得吃的糖/曲奇，留给翻到它的幸运儿～"
        }
      };

      const renderRugModal = () => {
        const curSt = this.host.getState?.() || st;
        const prefs = curSt.cottageV2?.prefs || {};
        const partnerRole = myRole === "him" ? "her" : "him";
        const spotsMap = this.getHidingSpotsMap(prefs);
        const spotMeta = HIDING_SPOT_MAP[activeSpotId] || HIDING_SPOT_MAP.rug;
        const partnerRs = spotsMap[partnerRole]?.[activeSpotId] || null;
        const ownRs = spotsMap[myRole]?.[activeSpotId] || null;
        const unifiedOwn = this.getUnifiedStashInfo(prefs, myRole);
        const unifiedPartner = this.getUnifiedStashInfo(prefs, partnerRole);
        const ownHiddenList = this.getOwnHiddenSpotsList(prefs, myRole);
        const ownHiddenSet = new Set(ownHiddenList.map((x) => x.spotId));

        const rugFund = Number(prefs.rugFund || 0);
        const rugHistory = Array.isArray(prefs.rugHistory) ? prefs.rugHistory : [];
        const isPartnerHidden = Boolean(partnerRs && partnerRs.status === "hidden");
        const isOwnHidden = Boolean(ownRs && ownRs.status === "hidden");
        const isOwnConfiscated = Boolean(ownRs && ownRs.status === "confiscated");
        const canAccumulateHere = Boolean(isOwnHidden && ownRs.kind === "stash_money");
        const hasAnyOwnMoney = unifiedOwn.amount > 0;

        titleEl.textContent = isPartnerHidden
          ? `${spotMeta.icon} 翻开${spotMeta.label} · 抓包成功！`
          : `${spotMeta.icon} ${spotMeta.label} · 全屋藏宝`;

        const partnerKm = partnerRs ? (KIND_META[partnerRs.kind] || KIND_META.stash_money) : null;
        const partnerIsMoney = Boolean(partnerRs && partnerRs.kind === "stash_money");
        const partnerTotalMoney = partnerIsMoney
          ? Math.max(Number(partnerRs.amount || 0), unifiedPartner.amount)
          : 0;
        const partnerFoundCardHtml = isPartnerHidden && partnerRs
          ? `<div class="wn-rug-caught-card">
               <div class="wn-rug-caught-badge">
                 ${partnerKm.icon} 翻看${esc(spotMeta.label)} · ${partnerIsMoney ? "发现全屋私房钱！" : "发现隐藏惊喜！"}
                 ${partnerRs.peekedByPartner ? " · 已悄悄放回过" : ""}
               </div>
               <h4 class="wn-rug-caught-title">${esc(partnerIsMoney ? `偷藏的私房钱 ¥${partnerTotalMoney}` : partnerRs.title)}</h4>
               <p class="wn-rug-caught-who">
                 ${esc(partnerName)}偷偷藏在${esc(spotMeta.label)}${partnerIsMoney && Number(partnerRs.stashCount) > 1 ? ` · 全屋累计偷藏 ${partnerRs.stashCount} 次` : ""}
               </p>
               ${partnerRs.note ? `<blockquote class="wn-rug-caught-note">“${esc(partnerRs.note)}”</blockquote>` : ""}
               <label class="wn-rug-reply-field">
                 <span>没收时给${esc(partnerName)}留句现场抓包小纸条（选填）</span>
                 <input id="wn-rug-reply-in" type="text" maxlength="120" placeholder="${partnerIsMoney ? `哼，在${spotMeta.label}抓个正着！全屋 ¥${partnerTotalMoney} 光荣充公～` : `哈哈翻看${spotMeta.label}被我发现啦，好开心 ♡`}">
               </label>
               <div class="wn-rug-caught-acts">
                 <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-rug-confiscate-btn">
                   ${partnerIsMoney ? `💰 没收充公 (+¥${partnerTotalMoney})` : "💕 开心收下这份惊喜"}
                 </button>
                 <button type="button" class="wn-ghost-btn wn-btn-sm" id="wn-rug-putback-btn" title="原封不动放回，不会通知${esc(partnerName)}">
                   🤭 悄悄放回
                 </button>
               </div>
             </div>`
          : "";

        const km = KIND_META[chosenKind] || KIND_META.stash_money;
        const effectiveKind = canAccumulateHere ? "stash_money" : chosenKind;
        const ownFormHtml = `
          <form id="wn-rug-hide-form" class="wn-rug-hide-form" novalidate>
            ${
              canAccumulateHere
                ? `<div class="wn-rug-accum-tip">💰 全屋累计私房钱当前为 <strong>¥${unifiedOwn.amount.toLocaleString("zh-CN")}</strong>（共藏 ${unifiedOwn.stashCount} 次），再藏私房钱将合并计入全屋总额！</div>`
                : `<div class="wn-rug-kind-grid">
                     ${Object.entries(KIND_META)
                       .map(
                         ([k, m]) => `
                       <button type="button" class="wn-rug-kind-btn${chosenKind === k ? " is-active" : ""}" data-rug-kind="${k}">
                         <span>${m.icon}</span>
                         <em>${m.label}</em>
                       </button>`
                       )
                       .join("")}
                   </div>
                   ${
                     chosenKind === "stash_money" && hasAnyOwnMoney
                       ? `<div class="wn-rug-accum-tip">💰 你已在其他角落藏过私房钱（全屋累计 <strong>¥${unifiedOwn.amount.toLocaleString("zh-CN")}</strong> · ${unifiedOwn.stashCount} 次），在这里续藏会自动合并到同一笔全屋总额！</div>`
                       : ""
                   }`
            }
            ${
              effectiveKind === "stash_money"
                ? `<div class="wn-rug-amt-row">
                     ${[52, 131.4, 520, 666]
                       .map(
                         (a) => `<button type="button" class="wn-rug-amt-chip${Number(chosenAmount) === a ? " is-active" : ""}" data-rug-amt="${a}">+¥${a}</button>`
                       )
                       .join("")}
                     <input id="wn-rug-amt-in" type="number" inputmode="decimal" min="1" max="99999" step="any" value="${chosenAmount}" placeholder="金额">
                   </div>`
                : `<input id="wn-rug-title-in" class="wn-rug-inp" type="text" maxlength="50" value="${esc(draftTitle || km.defaultTitle(spotMeta.label))}" placeholder="起个小标题">`
            }
            <input id="wn-rug-note-in" class="wn-rug-inp" type="text" maxlength="140" value="${esc(draftNote)}" placeholder="${esc(km.placeholder)}">
            <div class="wn-rug-form-acts">
              <button type="button" class="wn-ghost-btn wn-btn-sm" id="wn-rug-cancel-hide">取消</button>
              <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-rug-submit-btn">
                ${canAccumulateHere ? "🤫 再塞一笔进去" : `🤫 ${esc(spotMeta.hideVerb)}`}
              </button>
            </div>
          </form>
        `;

        const inspectionCardHtml = isPartnerHidden
          ? ""
          : activeSpotId === "rug" && randomEvent
            ? `<div class="wn-rug-event-card">
                 <div class="wn-rug-event-ico" aria-hidden="true">${randomEvent.icon}</div>
                 <div class="wn-rug-event-copy">
                   <span class="wn-rug-event-tag">${esc(randomEvent.tag)}</span>
                   <strong>${esc(randomEvent.title)}</strong>
                   <p>${esc(randomEvent.desc)}</p>
                 </div>
               </div>`
            : `<div class="wn-rug-event-card is-spot-inspect">
                 <div class="wn-rug-event-ico" aria-hidden="true">${spotMeta.icon}</div>
                 <div class="wn-rug-event-copy">
                   <span class="wn-rug-event-tag">翻看结果 · ${esc(spotMeta.short)}</span>
                   <strong>${esc(spotMeta.label)}</strong>
                   <p>${esc(spotMeta.emptyCopy)}</p>
                 </div>
               </div>`;

        body.innerHTML = `
          <div class="wn-rug-modal">
            ${partnerFoundCardHtml}
            ${inspectionCardHtml}

            <div class="wn-rug-fund-bar">
              <div class="wn-rug-fund-left">
                <span>💰 双人甜蜜基金</span>
                <strong>¥${rugFund.toLocaleString("zh-CN")}</strong>
              </div>
              ${
                rugHistory.length
                  ? `<button type="button" class="wn-rug-mini-link" id="wn-rug-hist-toggle">${showHistory ? "收起档案" : `抓包档案 (${rugHistory.length})`}</button>`
                  : `<span class="wn-rug-fund-hint">全屋抓到私房钱统一入账</span>`
              }
            </div>

            ${
              isOwnConfiscated && !showHideForm
                ? `<div class="wn-rug-own-card is-confiscated">
                     <div class="wn-rug-own-top">
                       <strong>😱 上次藏在${esc(spotMeta.label)}的秘密已被${esc(partnerName)}没收充公啦</strong>
                     </div>
                     <p class="wn-rug-own-detail">${esc(ownRs.title)}${ownRs.replyNote ? ` · TA留言：“${esc(ownRs.replyNote)}”` : ""}</p>
                     <small>${ownRs.kind === "stash_money" ? "全屋私房钱已归零，现在可以换个角落重新攒新一笔～" : "可以再藏一份新的小惊喜～"}</small>
                   </div>`
                : ""
            }

            ${
              isOwnHidden
                ? `<div class="wn-rug-own-card">
                     <div class="wn-rug-own-top">
                       <strong>🤫 你藏在${esc(spotMeta.label)}的秘密还安安静静待着</strong>
                       <button type="button" class="wn-rug-mini-link is-danger" id="wn-rug-retrieve-btn">${ownRs.kind === "stash_money" ? "收回全部私房钱" : "悄悄收回"}</button>
                     </div>
                     <p class="wn-rug-own-detail">
                       ${esc(ownRs.kind === "stash_money" ? `全屋私房钱 ¥${unifiedOwn.amount.toLocaleString("zh-CN")}` : ownRs.title)}${ownRs.kind === "stash_money" && unifiedOwn.stashCount > 1 ? `（全屋累计 ${unifiedOwn.stashCount} 次）` : ""}${ownRs.note ? ` · “${esc(ownRs.note)}”` : ""}
                     </p>
                     <small>${ownRs.kind === "stash_money" ? "全屋各处私房钱合并计算，任意一处被发现充公都会整笔清零哦～" : `静静藏在${spotMeta.label}，等${partnerName}自己翻出来发现～`}</small>
                     ${
                       canAccumulateHere && !showHideForm
                         ? `<div class="wn-rug-own-acts">
                              <button type="button" class="wn-btn-primary wn-btn-sm wn-btn-full" id="wn-rug-add-more-btn">
                                💰 + 再塞一笔私房钱（并入全屋总额）
                              </button>
                            </div>`
                         : ""
                     }
                   </div>
                   ${canAccumulateHere && showHideForm ? ownFormHtml : ""}`
                : showHideForm
                  ? ownFormHtml
                  : `<div class="wn-rug-cta-row">
                       <button type="button" class="wn-btn-primary wn-btn-sm wn-btn-full" id="wn-rug-open-hide">
                         🤫 偷偷藏个秘密在「${esc(spotMeta.label)}」
                       </button>
                     </div>`
            }

            ${
              ownHiddenList.length
                ? `<div class="wn-spot-self-bar">
                     <button type="button" class="wn-spot-self-toggle" id="wn-spot-self-toggle">
                       <span>🕵️ 我已藏了 <strong>${ownHiddenList.length}</strong> 处（仅自己可见${hasAnyOwnMoney ? ` · 全屋私房钱 ¥${unifiedOwn.amount.toLocaleString("zh-CN")}` : ""}）</span>
                       <em>${showSelfList ? "收起 ▴" : "查看 ▾"}</em>
                     </button>
                     ${
                       showSelfList
                         ? `<div class="wn-spot-self-chips">
                              ${ownHiddenList
                                .map(({ spotId: sid, meta: sm, item: it }) => `
                                  <button type="button" class="wn-spot-self-chip${sid === activeSpotId ? " is-cur" : ""}" data-spot-pick="${sid}">
                                    <span>${sm.icon} ${esc(sm.short)}</span>
                                    <small>${it.kind === "stash_money" ? `私房钱 ¥${unifiedOwn.amount}` : esc(it.title)}</small>
                                  </button>`)
                                .join("")}
                            </div>`
                         : ""
                     }
                   </div>`
                : ""
            }

            ${
              showHistory && rugHistory.length
                ? `<div class="wn-rug-hist-list">
                     ${rugHistory
                       .slice(0, 8)
                       .map((h) => {
                         const hider = h.by === "her" ? herName : himName;
                         const finder = h.foundBy === "her" ? herName : himName;
                         const badge = h.status === "confiscated" ? (h.kind === "stash_money" ? "已充公" : "已收下") : "已放过";
                         return `
                           <div class="wn-rug-hist-item">
                             <div class="wn-rug-hist-head">
                               <strong>${esc(h.title)}</strong>
                               <span>${badge}</span>
                             </div>
                             <small>${esc(hider)}偷藏 · 被${esc(finder)}翻出${h.replyNote ? ` · “${esc(h.replyNote)}”` : ""}</small>
                           </div>`;
                       })
                       .join("")}
                   </div>`
                : ""
            }
          </div>
        `;

        body.querySelectorAll("[data-spot-pick]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const nextSpot = btn.dataset.spotPick;
            if (!nextSpot || !HIDING_SPOT_MAP[nextSpot] || nextSpot === activeSpotId) return;
            activeSpotId = nextSpot;
            showHideForm = false;
            draftTitle = "";
            draftNote = "";
            CD.CottageAudio.playFoley("chime");
            renderRugModal();
          });
        });

        body.querySelector("#wn-spot-self-toggle")?.addEventListener("click", () => {
          showSelfList = !showSelfList;
          renderRugModal();
        });

        if (isPartnerHidden && partnerRs) {
          const resolveFound = async (action, triggerBtn) => {
            if (rugBusy) return;
            rugBusy = true;
            const origTxt = triggerBtn?.textContent || "";
            if (triggerBtn) {
              triggerBtn.disabled = true;
              triggerBtn.textContent = "处理中…";
            }
            try {
              const replyNote = action === "confiscate" ? (body.querySelector("#wn-rug-reply-in")?.value?.trim() || "") : "";
              const res = await this.host.apiFetch("/home/prefs", {
                method: "PUT",
                body: JSON.stringify({ rugSecret: { action, spotId: activeSpotId, targetRole: partnerRole, replyNote } })
              });
              if (res.ok && res.data?.cottageV2) {
                const liveSt = this.host.getState?.() || st;
                liveSt.cottageV2 = res.data.cottageV2;
                st.cottageV2 = res.data.cottageV2;
                this.syncRugVisual();
                CD.CottageAudio.playFoley("clink");
                this.spawnSceneFloat(50, 76, action === "confiscate" ? ["💰", "🎉", "♡"] : ["🤭", "✨", "✦"], 8);
                this.host.closeModal("wn-simple-modal");
                this.host.showToast(
                  action === "confiscate"
                    ? (partnerIsMoney
                        ? `💰 已在【${spotMeta.label}】抓包成功！全屋私房钱 ¥${partnerTotalMoney} 充公入基金，${partnerName}的私房钱已归零～`
                        : `💕 已收下${partnerName}藏在【${spotMeta.label}】的惊喜 ✦`)
                    : `🤭 已原封不动悄悄放回${spotMeta.label}，不会通知${partnerName}，等养肥了再抓～`,
                  3600
                );
              } else {
                this.host.showToast(res?.data?.error || "操作未能同步到小屋，请稍后再试", 2800);
              }
            } catch {
              this.host.showToast("网络开小差了，请稍后再试", 2800);
            } finally {
              rugBusy = false;
              if (triggerBtn && triggerBtn.isConnected) {
                triggerBtn.disabled = false;
                triggerBtn.textContent = origTxt;
              }
            }
          };
          const confiscateBtn = body.querySelector("#wn-rug-confiscate-btn");
          const putBackBtn = body.querySelector("#wn-rug-putback-btn");
          confiscateBtn?.addEventListener("click", () => resolveFound("confiscate", confiscateBtn));
          putBackBtn?.addEventListener("click", () => resolveFound("put_back", putBackBtn));
        }

        body.querySelector("#wn-rug-hist-toggle")?.addEventListener("click", () => {
          showHistory = !showHistory;
          renderRugModal();
        });
        body.querySelector("#wn-rug-open-hide")?.addEventListener("click", () => {
          showHideForm = true;
          renderRugModal();
        });
        body.querySelector("#wn-rug-add-more-btn")?.addEventListener("click", () => {
          chosenKind = "stash_money";
          showHideForm = true;
          renderRugModal();
        });
        body.querySelector("#wn-rug-cancel-hide")?.addEventListener("click", () => {
          showHideForm = false;
          renderRugModal();
        });
        body.querySelectorAll("[data-rug-kind]").forEach((btn) => {
          btn.addEventListener("click", () => {
            draftNote = body.querySelector("#wn-rug-note-in")?.value ?? draftNote;
            draftTitle = "";
            chosenKind = btn.dataset.rugKind || "stash_money";
            renderRugModal();
          });
        });
        body.querySelectorAll("[data-rug-amt]").forEach((btn) => {
          btn.addEventListener("click", () => {
            draftNote = body.querySelector("#wn-rug-note-in")?.value ?? draftNote;
            chosenAmount = Number(btn.dataset.rugAmt) || 520;
            renderRugModal();
          });
        });
        body.querySelector("#wn-rug-amt-in")?.addEventListener("input", (ev) => {
          const val = Number(ev.target?.value);
          if (Number.isFinite(val) && val > 0) chosenAmount = val;
        });
        body.querySelector("#wn-rug-note-in")?.addEventListener("input", (ev) => {
          draftNote = ev.target?.value || "";
        });
        body.querySelector("#wn-rug-title-in")?.addEventListener("input", (ev) => {
          draftTitle = ev.target?.value || "";
        });
        const retrieveBtn = body.querySelector("#wn-rug-retrieve-btn");
        retrieveBtn?.addEventListener("click", async () => {
          if (rugBusy) return;
          rugBusy = true;
          const origLbl = retrieveBtn.textContent;
          retrieveBtn.disabled = true;
          retrieveBtn.textContent = "收回中…";
          try {
            const res = await this.host.apiFetch("/home/prefs", {
              method: "PUT",
              body: JSON.stringify({ rugSecret: { action: "retrieve", spotId: activeSpotId } })
            });
            if (res.ok && res.data?.cottageV2) {
              const liveSt = this.host.getState?.() || st;
              liveSt.cottageV2 = res.data.cottageV2;
              st.cottageV2 = res.data.cottageV2;
              showHideForm = false;
              this.syncRugVisual();
              this.host.showToast(
                ownRs?.kind === "stash_money" ? "🤫 已把全屋私房钱悄悄收回口袋" : `🤫 已从${spotMeta.label}悄悄收回秘密`,
                2400
              );
              renderRugModal();
            } else {
              this.host.showToast(res?.data?.error || "收回失败，请稍后再试", 2600);
            }
          } catch {
            this.host.showToast("网络开小差了，请稍后再试", 2600);
          } finally {
            rugBusy = false;
            if (retrieveBtn.isConnected) {
              retrieveBtn.disabled = false;
              retrieveBtn.textContent = origLbl;
            }
          }
        });
        const submitHideSecret = async (ev) => {
          if (ev) ev.preventDefault();
          if (rugBusy) return;
          const submitBtn = body.querySelector("#wn-rug-submit-btn");
          const effKind = canAccumulateHere ? "stash_money" : chosenKind;
          const rawAmt = Number(body.querySelector("#wn-rug-amt-in")?.value);
          const amt = effKind === "stash_money"
            ? Math.max(1, Math.min(99999, Math.round(((Number.isFinite(rawAmt) && rawAmt > 0 ? rawAmt : chosenAmount) || 520) * 100) / 100))
            : 0;
          const title = effKind === "stash_money"
            ? `偷藏的私房钱 ¥${amt}`
            : (body.querySelector("#wn-rug-title-in")?.value?.trim() || draftTitle.trim() || km.defaultTitle(spotMeta.label));
          const note = (body.querySelector("#wn-rug-note-in")?.value ?? draftNote ?? "").trim();
          rugBusy = true;
          if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = "正在悄悄藏好…";
          }
          try {
            const res = await this.host.apiFetch("/home/prefs", {
              method: "PUT",
              body: JSON.stringify({
                rugSecret: { action: "hide", spotId: activeSpotId, kind: effKind, amount: amt, title, note }
              })
            });
            if (res.ok && res.data?.cottageV2) {
              const liveSt = this.host.getState?.() || st;
              liveSt.cottageV2 = res.data.cottageV2;
              st.cottageV2 = res.data.cottageV2;
              showHideForm = false;
              draftNote = "";
              draftTitle = "";
              this.syncRugVisual();
              try { CD.CottageAudio.playFoley("chime"); } catch {}
              try { this.spawnSceneFloat(50, 82, ["🤫", "✨", "✦"], 6); } catch {}
              const savedUnified = this.getUnifiedStashInfo(res.data.cottageV2.prefs, myRole);
              const savedSpot = this.getHidingSpotsMap(res.data.cottageV2.prefs)?.[myRole]?.[activeSpotId];
              const toastMsg = effKind === "stash_money" && savedUnified.stashCount > 1
                ? `🤫 已在【${spotMeta.label}】再藏 ¥${amt}，全屋累计私房钱达 ¥${savedUnified.amount}（共 ${savedUnified.stashCount} 次）！`
                : `🤫 ${myName}悄悄把「${savedSpot?.title || title}」藏进了【${spotMeta.label}】！`;
              this.host.showToast(toastMsg, 3400);
              renderRugModal();
            } else {
              const errMsg = res?.data?.error || (res?.status === 401 ? "登录状态已过期，请刷新页面重新进入小屋" : `未能藏好秘密（${res?.status || "网络波动"}），请重试`);
              this.host.showToast(errMsg, 3200);
            }
          } catch {
            this.host.showToast("网络开小差了，未能藏好秘密，请再点一次试试", 3000);
          } finally {
            rugBusy = false;
            if (submitBtn && submitBtn.isConnected) {
              submitBtn.disabled = false;
              submitBtn.textContent = canAccumulateHere ? "🤫 再塞一笔进去" : `🤫 ${spotMeta.hideVerb}`;
            }
          }
        };
        body.querySelector("#wn-rug-submit-btn")?.addEventListener("click", submitHideSecret);
        body.querySelector("#wn-rug-hide-form")?.addEventListener("submit", submitHideSecret);
      };

      renderRugModal();
      this.host.openModal("wn-simple-modal");
    }

    interactLeftArt() {
      CD.CottageAudio.playFoley("chime");
      this.spawnSceneFloat(6.2, 26, ["🎋", "✦", "✨"], 5);
      this.openFortuneModal();
    }

    interactVase() {
      CD.CottageAudio.playFoley("chime");
      this.spawnSceneFloat(14.5, 36, ["💧", "🌿", "✨", "🍃"], 6);
      const st = this.host.getState();
      const exp = Number(st.home?.plantExp || 0);
      const stageName = st.home?.plantStage?.name || "舒展新枝";
      const lines = [
        `🌿 轻洒了一小捧清水，壁炉台上的橄榄枝更翠绿了（${stageName} · 成长 ${exp}）`,
        "💧 橄榄枝挂上细密水珠，屋里飘起淡淡草木清香 ✦",
        "🌱 认真照顾着这束枝叶，等下一次相聚一起看它抽新芽"
      ];
      this.showSpotToast("vase", lines[Math.floor(Math.random() * lines.length)]);
    }

    interactTapestry() {
      CD.CottageAudio.playFoley("chime");
      this.spawnSceneFloat(22.5, 36, ["📌", "✦", "✉"], 4);
      this.openNotesModal();
    }

    interactCurtainLeft() {
      CD.CottageAudio.playFoley("curtain");
      this.spawnSceneFloat(31.5, 34, ["♫", "♪", "✦"], 5);
      this.openMixerModal();
    }

    async interactCurtainRight() {
      CD.CottageAudio.playFoley("curtain");
      this.breezeBoostUntil = Date.now() + 3600;
      this.spawnSceneFloat(68.2, 34, ["🍃", "✦", "〰"], 5);
      const st = this.host.getState();
      if (st.togetherMode?.active) {
        this.host.showToast("🍃 晚风轻拂亚麻纱帘，此刻正共享同一片天光 ✦", 2200);
        return;
      }
      const curMode = st.cottageV2?.prefs?.windowMode || "split";
      const order = ["split", "him", "her"];
      const nextMode = order[(order.indexOf(curMode) + 1) % order.length];
      if (!st.cottageV2) st.cottageV2 = { prefs: {} };
      if (!st.cottageV2.prefs) st.cottageV2.prefs = {};
      st.cottageV2.prefs.windowMode = nextMode;
      this.syncState(false);
      const himCity = st.profile?.him?.city || "上海";
      const herCity = st.profile?.her?.city || "太原";
      const msg = nextMode === "him"
        ? `🍃 轻拂纱帘 · 整扇拱窗已切为「${himCity}」全景天光`
        : nextMode === "her"
          ? `🍃 轻拂纱帘 · 整扇拱窗已切为「${herCity}」全景天光`
          : `🍃 轻拂纱帘 · 恢复左${himCity} · 右${herCity}双城分屏窗`;
      this.host.showToast(msg, 2200);
      try {
        const res = await this.host.apiFetch("/home/prefs", {
          method: "PUT",
          body: JSON.stringify({ windowMode: nextMode })
        });
        if (res.ok && res.data?.cottageV2) {
          st.cottageV2 = res.data.cottageV2;
          this.syncState(false);
        }
      } catch {}
    }

    interactConsole() {
      CD.CottageAudio.playFoley("chime");
      this.spawnSceneFloat(81.5, 68, ["🐾", "🎀", "✦"], 5);
      this.openPetsModal("profile");
    }

    interactOliveTree() {
      CD.CottageAudio.playFoley("curtain");
      this.spawnSceneFloat(92, 46, ["🌿", "✨", "✦"], 5);
      this.openFestivalDecorModal();
    }

    loadLampPref() {
      try {
        const raw = localStorage.getItem(LAMP_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.cycle === "string" && Number.isInteger(parsed.level) && parsed.level >= 0 && parsed.level <= 3) {
          return parsed;
        }
      } catch {}
      return null;
    }

    toggleLamp() {
      CD.CottageAudio.playFoley("lamp");
      // Touch-lamp 4-step cycle anytime (day or night!): 0(关灯) → 1(柔光) → 2(暖亮) → 3(通明) → 0(关灯)
      const st = this.host.getState();
      const myRole = st.viewer?.role === "her" ? "her" : "him";
      const nextLevel = (Number(this.currentLampLevel || 0) + 1) % 4;
      const cycle = getEveningCycleKey();
      const updatedAt = new Date().toISOString();
      this.lampManualPref = { cycle, level: nextLevel, by: myRole, updatedAt };
      if (st.cottageV2?.prefs) st.cottageV2.prefs.lampState = this.lampManualPref;
      try { localStorage.setItem(LAMP_STORAGE_KEY, JSON.stringify(this.lampManualPref)); } catch {}
      if (nextLevel > 0) {
        this.spawnSceneFloat(78.5, 47, nextLevel === 3 ? ["✦", "✨", "✦"] : ["✦"], nextLevel === 3 ? 3 : 2);
        // Brightening the lamp softly wakes a napping pet into a stretch
        ["pet_cat", "pet_dog"].forEach((pid) => {
          if (this.petPositions[pid]?.pose === "curled_sleep") {
            this.petPositions[pid].pose = pid === "pet_cat" ? "stretch" : "cozy";
          }
        });
      } else {
        this.spawnSceneFloat(78.5, 47, ["🌙"], 1);
      }
      this.syncState(false);
      const meta = LAMP_LEVEL_META[nextLevel] || LAMP_LEVEL_META[0];
      this.showSpotToast("lamp", meta.toast, 4200);
      // Coalesce rapid taps into a single cloud D1 sync so partner sees the change live!
      if (this.lampSyncTimer) clearTimeout(this.lampSyncTimer);
      this.lampSyncTimer = window.setTimeout(async () => {
        this.lampSyncTimer = 0;
        try {
          const r = await this.host.apiFetch("/home/prefs", {
            method: "PUT",
            body: JSON.stringify({ lampState: { cycle, level: nextLevel } })
          });
          if (r.ok && r.data?.cottageV2?.prefs?.lampState) {
            const saved = r.data.cottageV2.prefs.lampState;
            this.lampManualPref = saved;
            if (st.cottageV2) st.cottageV2 = r.data.cottageV2;
            try { localStorage.setItem(LAMP_STORAGE_KEY, JSON.stringify(saved)); } catch {}
          }
        } catch {}
      }, 220);
    }

    spawnClinkSparks() {
      for (let i = 0; i < 16; i++) {
        this.clinkSparks.push({
          x: 0.478,
          y: 0.748,
          vx: (Math.random() - 0.5) * 0.0045,
          vy: -0.002 - Math.random() * 0.004,
          life: 1
        });
      }
    }

    spawnBurst(petId, symbol = "♡", count = 4) {
      const scene = this.container?.querySelector("#wn-cottage-scene");
      const el = scene?.querySelector(petId === "pet_cat" ? "#wn-pet-actor-cat" : "#wn-pet-actor-dog");
      if (!scene || !el) return;
      const rect = el.getBoundingClientRect();
      const sRect = scene.getBoundingClientRect();
      const cx = rect.left - sRect.left + rect.width * 0.5;
      const cy = rect.top - sRect.top + rect.height * 0.22;
      for (let i = 0; i < count; i++) {
        const span = document.createElement("span");
        span.className = "wn-float-burst";
        span.textContent = i % 2 === 0 ? symbol : "✦";
        span.style.left = `${cx + (Math.random() - 0.5) * 32}px`;
        span.style.top = `${cy + (Math.random() - 0.5) * 14}px`;
        span.style.setProperty("--dx", `${(Math.random() - 0.5) * 36}px`);
        span.style.animationDelay = `${i * 70}ms`;
        scene.appendChild(span);
        setTimeout(() => span.remove(), 1150);
      }
    }

    showPetBubble(petId, text, duration = 3400) {
      const scene = this.container?.querySelector("#wn-cottage-scene");
      const el = scene?.querySelector(petId === "pet_cat" ? "#wn-pet-actor-cat" : "#wn-pet-actor-dog");
      if (!el) return;
      el.querySelector(".wn-pet-bubble")?.remove();
      const b = document.createElement("div");
      b.className = "wn-pet-bubble";
      b.textContent = text;
      el.appendChild(b);
      clearTimeout(this.bubbleTimers[petId]);
      this.bubbleTimers[petId] = setTimeout(() => b.remove(), duration);
    }

    playToyAnimation(petId) {
      const scene = this.container?.querySelector("#wn-cottage-scene");
      if (!scene) return;
      const w = scene.clientWidth || 1000;
      const h = scene.clientHeight || 508;
      const targetX = petId === "pet_dog" ? 56 + Math.random() * 5.2 : 39.5 + Math.random() * 5.2;
      const targetY = 85.5 + Math.random() * 3.0;
      const toy = document.createElement("div");
      toy.className = "wn-toy-actor";
      toy.textContent = petId === "pet_dog" ? "🎾" : "🪶";
      toy.style.transform = `translate3d(${(0.5 * w).toFixed(0)}px, ${(0.52 * h).toFixed(0)}px, 0)`;
      scene.appendChild(toy);
      requestAnimationFrame(() => {
        toy.style.transform = `translate3d(${((targetX / 100) * w).toFixed(0)}px, ${((targetY / 100) * h - 18).toFixed(0)}px, 0) rotate(220deg)`;
      });

      const prevPos = { ...this.petPositions[petId] };
      this.releaseBowlLock(petId);
      this.petPositions[petId] = { x: targetX, y: targetY, facingLeft: targetX < prevPos.x, pose: "walk", zone: "rug" };
      this.syncState(false);
      setTimeout(() => {
        toy.style.opacity = "0";
        setTimeout(() => toy.remove(), 260);
        this.petPositions[petId] = { x: petId === "pet_dog" ? 53.8 : 46.2, y: 86.0, facingLeft: petId === "pet_dog", pose: "playful" };
        this.syncState(false);
      }, 1500);
    }

    async interactWithPet(petId, action, fromStroke = false) {
      if (navigator.vibrate) {
        try { navigator.vibrate(action === "play" ? [14, 24, 14] : 14); } catch {}
      }
      if (!fromStroke) CD.CottageAudio.playFoley(action === "pet" ? "purr_stroke" : "chime");

      const el = this.container?.querySelector(petId === "pet_cat" ? "#wn-pet-actor-cat" : "#wn-pet-actor-dog");
      if (el) {
        el.classList.remove("is-jumping");
        void el.offsetWidth;
        el.classList.add("is-jumping");
      }
      this.spawnBurst(petId, action === "feed" ? "🐟" : action === "play" ? "✦" : "♡", 4);
      if (action === "play") this.playToyAnimation(petId);

      const res = await this.host.apiFetch(`/pets/${encodeURIComponent(petId)}/interact`, {
        method: "POST",
        body: JSON.stringify({ action })
      });
      if (!res.ok || !res.data?.pet) {
        this.host.showToast(res.data?.error || "互动稍后再试哦");
        return;
      }

      const st = this.host.getState();
      const idx = (st.pets || []).findIndex((p) => p.id === petId);
      if (idx !== -1) st.pets[idx] = res.data.pet;
      if (res.data.home) st.home = res.data.home;
      if (res.data.petLogs) st.petLogs = res.data.petLogs;

      const sp = res.data.pet.species;
      const curFestId = this.container?.querySelector("#wn-cottage-shell")?.dataset.festival || "none";
      const festWhisperMap = {
        newyear: sp === "cat"
          ? ["喵～新年快乐！烟花亮起来好暖呀 🎆", "HAPPY NEW YEAR ♡ 新一年也要陪你们黏在一起", "喵！新年的红丝带和小鱼干我全都要 🎀"]
          : ["汪！新年快乐！祝你们新一年天天开心 🎆", "HAPPY NEW YEAR ✦ 一起看窗外跨年烟花呀！", "汪汪！新年第一份抱抱先送给你们 🧧"],
        spring: sp === "cat"
          ? ["喵～新春大吉！除夕守岁我陪你们看春晚 🏮", "恭喜发财，今天能多加一勺猫粮吗 🧧", "喵呜～年桔树亮晶晶的，团圆好暖呀 ♡"]
          : ["汪！新年发大财，压岁钱红包拿来 🧧", "汪汪！除夕夜壁炉好暖，祝你们万事顺遂 🧨", "新年快乐！今年也要一直和我们黏在一起 🏮"],
        lantern: sp === "cat"
          ? ["喵～桂花黑芝麻汤圆好香呀，元宵团圆 🍡", "上元灯夕花灯如昼，小玉兔灯真好看 🏮", "喵！快看窗外飘起好多许愿孔明灯 ✨"]
          : ["汪！元宵节快乐，今晚一起赏月猜灯谜 🏮", "汪汪！我对着孔明灯许愿你们永远开心 ✨", "热乎乎的汤圆香气飘满客厅啦 🍡"]
      };
      const festPool = festWhisperMap[curFestId];
      const pool = (festPool && Math.random() < 0.75)
        ? festPool
        : (CD.PET_WHISPERS[sp]?.[action === "pet" ? "purring" : action === "play" ? "playful" : "excited"] || ["开心 ✦"]);
      const line = pool[Math.floor(Math.random() * pool.length)];
      const nextPose = action === "pet" ? "purring" : action === "play" ? "playful" : "excited";
      this.releaseBowlLock(petId);
      this.petPositions[petId].pose = nextPose;
      this.petBurstLeft[petId] = Math.max(this.petBurstLeft[petId] || 0, 2);
      this.setPetPoseHold(petId, nextPose);
      this.syncState(false);
      this.schedulePetBrain(petId);
      this.showPetBubble(petId, line);

      if (res.data?.pet?.name) {
        this.host.showToast(`${res.data.pet.name}蹭了蹭你的掌心 ♡`, 1900);
      }
    }

    /* ==================== 6. UNIFIED LEFT-WALL BOWLS, EXCLUSIVE EATING LOCK & LONG-HOLD PET BRAINS ==================== */
    getCatRightSofaSpot() {
      const festId = this.container?.querySelector("#wn-cottage-shell")?.dataset.festival || "none";
      const centerBusy = ["valentine", "birthday", "reunion", "christmas", "newyear", "spring", "lantern"].includes(festId);
      const minX = centerBusy ? 60.4 : 57.2;
      const maxX = centerBusy ? 62.4 : 60.8;
      // Grounded comfortably on the plush bouclé sofa seat cushion (clear of festive centerpieces!)
      return { x: Number((minX + Math.random() * (maxX - minX)).toFixed(1)), y: 73.1 };
    }

    getDogHearthSpot() {
      return {
        x: Number((15.6 + Math.random() * 2.0).toFixed(1)),
        y: Number((92.8 + Math.random() * 1.6).toFixed(1))
      };
    }

    loadInitialPetPositions() {
      const bjHr = CD.getBeijingHour ? CD.getBeijingHour() : 20;
      const isLateNight = bjHr >= 23 || bjHr < 6.5;
      const catDefaultPose = isLateNight ? "curled_sleep" : (Math.random() < 0.5 ? "knead" : "curious_tilt");
      const dogDefaultPose = isLateNight ? "curled_sleep" : (Math.random() < 0.5 ? "head_tilt" : "fetch_hop");
      const now = Date.now();
      const def = {
        pet_cat: {
          x: 58.4, y: 73.1, facingLeft: true, pose: catDefaultPose, zone: "sofa", scale: 0.76, moveMs: 1200,
          holdUntil: now + computePoseHoldMs(catDefaultPose, bjHr)
        },
        pet_dog: {
          x: 16.4, y: 93.4, facingLeft: true, pose: dogDefaultPose, zone: "rug", scale: 0.96, moveMs: 1200,
          holdUntil: now + computePoseHoldMs(dogDefaultPose, bjHr)
        }
      };
      let restoredAny = false;
      try {
        const raw = localStorage.getItem(PET_LIFE_STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          ["pet_cat", "pet_dog"].forEach((pid) => {
            const s = saved?.[pid];
            if (!s || !Number.isFinite(Number(s.x)) || !Number.isFinite(Number(s.y))) return;
            if (!Number.isFinite(Number(s.holdUntil)) || Number(s.holdUntil) <= now) return;
            if (["walk", "eat", "drink"].includes(s.pose)) return;
            const nextZone = pid === "pet_cat" && s.zone === "sofa" ? "sofa" : "rug";
            const safePt =
              nextZone === "rug"
                ? this.clampClearRugPoint(Number(s.x), Number(s.y), false)
                : { x: Math.max(36.0, Math.min(62.8, Number(s.x))), y: 73.1 };
            def[pid] = {
              ...def[pid],
              x: safePt.x,
              y: safePt.y,
              zone: nextZone,
              facingLeft: Boolean(s.facingLeft),
              pose: String(s.pose || defaultPose),
              holdUntil: Number(s.holdUntil)
            };
            restoredAny = true;
          });
        }
      } catch {}
      if (!restoredAny) {
        try {
          localStorage.setItem(PET_LIFE_STORAGE_KEY, JSON.stringify({
            pet_cat: { x: def.pet_cat.x, y: def.pet_cat.y, zone: def.pet_cat.zone, facingLeft: def.pet_cat.facingLeft, pose: def.pet_cat.pose, holdUntil: def.pet_cat.holdUntil },
            pet_dog: { x: def.pet_dog.x, y: def.pet_dog.y, zone: def.pet_dog.zone, facingLeft: def.pet_dog.facingLeft, pose: def.pet_dog.pose, holdUntil: def.pet_dog.holdUntil }
          }));
        } catch {}
      }
      return def;
    }

    releaseBowlLock(petId) {
      if (this.activeEaterPetId === petId) {
        this.activeEaterPetId = "";
        this.activeEaterUntil = 0;
      }
    }

    savePetLifeState() {
      try {
        const out = {};
        ["pet_cat", "pet_dog"].forEach((pid) => {
          const p = this.petPositions[pid];
          if (!p) return;
          out[pid] = {
            x: p.x, y: p.y, zone: p.zone, facingLeft: Boolean(p.facingLeft),
            pose: p.pose, holdUntil: Number(p.holdUntil || 0)
          };
        });
        localStorage.setItem(PET_LIFE_STORAGE_KEY, JSON.stringify(out));
      } catch {}
    }

    setPetPoseHold(petId, pose, customMs = 0) {
      const pos = this.petPositions[petId];
      if (!pos) return;
      const bjHr = CD.getBeijingHour ? CD.getBeijingHour() : 20;
      const dur = customMs > 0 ? customMs : computePoseHoldMs(pose, bjHr);
      pos.holdUntil = Date.now() + dur;
      this.savePetLifeState();
    }

    loadBowlState() {
      const def = { food: 1, water: 2, updatedAtMs: 0, by: "", lastAction: "" };
      try {
        const raw = localStorage.getItem(BOWL_STORAGE_KEY);
        if (raw) {
          const p = JSON.parse(raw);
          return {
            food: Math.max(0, Math.min(2, Number(p?.food ?? 1))),
            water: Math.max(0, Math.min(2, Number(p?.water ?? 2))),
            updatedAtMs: Math.max(0, Math.floor(Number(p?.updatedAtMs || 0))),
            by: p?.by === "her" ? "her" : p?.by === "him" ? "him" : "",
            lastAction: String(p?.lastAction || "")
          };
        }
        const legacy = localStorage.getItem("withnana-pet-bowls-v1");
        if (legacy) {
          const lp = JSON.parse(legacy);
          return {
            food: Math.max(0, Math.min(2, Math.max(Number(lp?.cat?.food ?? 1), Number(lp?.dog?.food ?? 1)))),
            water: Math.max(0, Math.min(2, Math.max(Number(lp?.cat?.water ?? 2), Number(lp?.dog?.water ?? 2)))),
            updatedAtMs: 0,
            by: "",
            lastAction: ""
          };
        }
      } catch {}
      return def;
    }

    saveBowlState() {
      try { localStorage.setItem(BOWL_STORAGE_KEY, JSON.stringify(this.bowls)); } catch {}
    }

    syncBowlsFromCloud(cloudBowls, { fromPulse = false, st = null, shell = null } = {}) {
      if (!cloudBowls || typeof cloudBowls !== "object") return;
      const cloudTs = Math.max(0, Math.floor(Number(cloudBowls.updatedAtMs || 0)));
      const localTs = Math.max(0, Math.floor(Number(this.bowls?.updatedAtMs || 0)));
      // Accept cloud state whenever cloud is newer (or on initial load before local has a synced timestamp)
      if (cloudTs <= 0 || (localTs > 0 && cloudTs <= localTs)) return;

      const nextFood = Math.max(0, Math.min(2, Math.round(Number(cloudBowls.food ?? 1))));
      const nextWater = Math.max(0, Math.min(2, Math.round(Number(cloudBowls.water ?? 2))));
      const nextAction = String(cloudBowls.lastAction || "");
      const nextBy = cloudBowls.by === "her" ? "her" : cloudBowls.by === "him" ? "him" : "";

      this.bowls = {
        food: nextFood,
        water: nextWater,
        updatedAtMs: cloudTs,
        by: nextBy,
        lastAction: nextAction
      };
      this.saveBowlState();
      const stateRef = st || this.host.getState?.();
      if (stateRef?.cottageV2?.prefs) stateRef.cottageV2.prefs.petBowls = { ...this.bowls };
      this.renderPetBowls(shell);

      if (fromPulse && nextBy && stateRef?.viewer?.role && nextBy !== stateRef.viewer.role) {
        const partnerName = nextBy === "him" ? (stateRef.profile?.him?.name || "振国") : (stateRef.profile?.her?.name || "娜娜");
        if (nextAction === "refill_both" || nextAction === "refill_food" || nextAction === "refill_water") {
          const isBoth = nextAction === "refill_both";
          const isFood = nextAction === "refill_food" || isBoth;
          CD.CottageAudio.playFoley(isFood ? "kibble" : "water");
          this.spawnSceneFloat(
            23.2,
            77.4,
            isBoth ? ["🥣", "💧", "🐟", "🦴", "✨"] : isFood ? ["🥣", "🐟", "🦴", "✨"] : ["💧", "✨", "🫧"],
            isBoth ? 6 : 4
          );
          const msg = isBoth
            ? `🥣💧 ${partnerName}刚一键添满了猫粮狗粮与清水 ✦`
            : isFood
              ? `🥣 ${partnerName}刚给糯米和豆包添满了猫粮狗粮 ✦`
              : `💧 ${partnerName}刚给糯米和豆包换上了新鲜清水 ✦`;
          this.host.showToast(msg, 2800);
          if (!this.activeEaterPetId) {
            const firstId = this.lastEaterPetId === "pet_cat" ? "pet_dog" : "pet_cat";
            this.sendPetToBowl(firstId, isFood ? "food" : "water", { syncConsume: false });
          }
        }
      }
    }

    pushBowlsToCloud(lastAction = "refill_food") {
      const st = this.host.getState?.();
      const myRole = st?.viewer?.role || "him";
      const reqSeq = (this._bowlSyncSeq = (this._bowlSyncSeq || 0) + 1);
      this.bowls.updatedAtMs = Date.now();
      this.bowls.by = myRole;
      this.bowls.lastAction = lastAction;
      this.saveBowlState();
      if (st?.cottageV2?.prefs) {
        st.cottageV2.prefs.petBowls = { ...this.bowls };
      }
      this.host.apiFetch("/home/prefs", {
        method: "PUT",
        body: JSON.stringify({
          petBowls: {
            food: this.bowls.food,
            water: this.bowls.water,
            lastAction
          }
        })
      }).then((res) => {
        if (reqSeq !== this._bowlSyncSeq) return;
        const saved = res?.ok ? res.data?.cottageV2?.prefs?.petBowls : null;
        if (saved && Number(saved.updatedAtMs || 0) > 0) {
          // Always adopt authoritative server timestamp to avoid client clock skew across partners
          this.bowls.updatedAtMs = Number(saved.updatedAtMs);
          this.bowls.food = Number(saved.food ?? this.bowls.food);
          this.bowls.water = Number(saved.water ?? this.bowls.water);
          this.bowls.by = saved.by || this.bowls.by;
          this.bowls.lastAction = saved.lastAction || this.bowls.lastAction;
          this.saveBowlState();
          const liveSt = this.host.getState?.();
          if (liveSt?.cottageV2?.prefs) liveSt.cottageV2.prefs.petBowls = saved;
          this.renderPetBowls();
        }
      }).catch(() => {});
    }

    renderPetBowls(shellEl = null) {
      const shell = shellEl || this.container?.querySelector("#wn-cottage-shell");
      if (!shell || typeof CD.buildPetBowlSvg !== "function") return;
      const slot = shell.querySelector("#wn-bowl-art-shared");
      if (!slot) return;
      const st = this.bowls || { food: 1, water: 2 };
      const sig = `shared:${st.food}:${st.water}`;
      if (slot.dataset.sig === sig) return;
      slot.dataset.sig = sig;
      slot.innerHTML = CD.buildPetBowlSvg("shared", st.food, st.water);
    }

    toggleBowlMenu() {
      this.openBowlMenu = !this.openBowlMenu;
      const pop = this.container?.querySelector("#wn-bowl-pop-shared");
      if (pop) pop.hidden = !this.openBowlMenu;
    }

    hideBowlMenus() {
      this.openBowlMenu = false;
      const pop = this.container?.querySelector("#wn-bowl-pop-shared");
      if (pop) pop.hidden = true;
    }

    refillPetBowl(kind = "food") {
      const isBoth = kind === "both";
      const isFood = kind === "food" || isBoth;
      if (isBoth) {
        this.bowls.food = 2;
        this.bowls.water = 2;
      } else {
        this.bowls[kind] = 2;
      }
      this.pushBowlsToCloud(isBoth ? "refill_both" : isFood ? "refill_food" : "refill_water");
      this.renderPetBowls();

      CD.CottageAudio.playFoley(isFood ? "kibble" : "water");
      if (isBoth) {
        window.setTimeout(() => { try { CD.CottageAudio.playFoley("water"); } catch {} }, 260);
      }
      if (navigator.vibrate) try { navigator.vibrate(isBoth ? [12, 40, 12] : 12); } catch {}
      this.spawnSceneFloat(
        23.2,
        77.4,
        isBoth ? ["🥣", "💧", "🐟", "🦴", "✨"] : isFood ? ["🥣", "🐟", "🦴", "✨"] : ["💧", "✨", "🫧"],
        isBoth ? 7 : 5
      );

      // Strictly dispatch ONE pet first and politely queue the second pet so cat & dog NEVER eat at the same time!
      const firstId = this.activeEaterPetId
        ? this.activeEaterPetId
        : (this.lastEaterPetId === "pet_cat" ? "pet_dog" : "pet_cat");
      const secondId = firstId === "pet_cat" ? "pet_dog" : "pet_cat";
      const pets = this.host.getState()?.pets || [];
      const firstName = pets.find((p) => p.id === firstId)?.name || (firstId === "pet_cat" ? "糯米" : "豆包");
      const secondName = pets.find((p) => p.id === secondId)?.name || (secondId === "pet_cat" ? "糯米" : "豆包");
      const dispatchKind = isBoth ? "food" : kind;
      const queueKind = isBoth ? "food" : kind;

      this.host.showToast(
        isBoth
          ? `🥣💧 口粮与清水已一键添满 · ${firstName}先过来干饭，${secondName}乖乖排队哦 ✦`
          : isFood
            ? `🥣 靠墙食盆已添满新鲜口粮 · ${firstName}先过来干饭，${secondName}乖乖排队哦 ✦`
            : `💧 靠墙水盆已换满凉白开 · ${firstName}先过去喝水，${secondName}稍后接着来 ✦`,
        2600
      );

      if (isFood) {
        this.host.apiFetch(`/pets/${encodeURIComponent(firstId)}/interact`, {
          method: "POST",
          body: JSON.stringify({ action: "feed" })
        }).then((res) => {
          if (res.ok && res.data?.pet) {
            const st = this.host.getState();
            const idx = (st.pets || []).findIndex((p) => p.id === firstId);
            if (idx !== -1) st.pets[idx] = res.data.pet;
            if (res.data.home) st.home = res.data.home;
          }
        }).catch(() => {});
      }

      if (!this.activeEaterPetId) {
        this.bowlQueue = { petId: secondId, kind: queueKind };
        this.sendPetToBowl(firstId, dispatchKind);
      } else {
        this.bowlQueue = { petId: secondId, kind: queueKind };
      }
    }

    // Double-Tap Pet -> Immediately wake and send the pet hopping/trotting/zooming to a new spot!
    nudgePetToMove(petId) {
      const pos = this.petPositions[petId];
      if (!pos || !this.mounted) return;
      const isCat = petId === "pet_cat";
      if (this.petActionTimers[petId]) { clearTimeout(this.petActionTimers[petId]); this.petActionTimers[petId] = 0; }
      if (this.petBrainTimers[petId]) { clearTimeout(this.petBrainTimers[petId]); this.petBrainTimers[petId] = 0; }
      if (this.petJumpRafs[petId]) { cancelAnimationFrame(this.petJumpRafs[petId]); this.petJumpRafs[petId] = 0; }
      if (this.activeEaterPetId === petId) {
        this.activeEaterPetId = "";
        this.activeEaterUntil = 0;
      }
      pos.holdUntil = 0;
      this.petBusyUntil[petId] = Date.now() + 2800;
      this.petBurstLeft[petId] = Math.max(this.petBurstLeft[petId] || 0, 2);

      CD.CottageAudio.playFoley(isCat ? "purr_stroke" : "fire_crack");
      if (navigator.vibrate) try { navigator.vibrate([10, 30, 14]); } catch {}
      this.spawnBurst(petId, "🐾", 3);

      const pickFarSpot = () => {
        for (let i = 0; i < 10; i++) {
          const cand = this.pickClearFloorSpot(petId);
          if (Math.hypot(cand.x - pos.x, (cand.y - pos.y) * 1.4) >= 18) return cand;
        }
        return pos.x < 50 ? { x: 71.5, y: 94.8 } : { x: 28.5, y: 94.8 };
      };

      if (isCat) {
        if (pos.zone === "sofa") {
          const roll = Math.random();
          this.showPetBubble("pet_cat", "喵呜～跳下来换个地方溜达 🐾", 2200);
          this.jumpCatOffSofa(() => {
            if (!this.mounted) return;
            if (roll < 0.34) {
              this.runPetZoomies("pet_cat");
              return;
            }
            const spot = pickFarSpot();
            const arrive = ["pounce", "bat_yarn", "curious_tilt", "belly_roll"][Math.floor(Math.random() * 4)];
            this.movePetSmooth("pet_cat", {
              x: spot.x, y: spot.y, zone: "rug", speedFactor: 1.25, arrivalPose: arrive,
              onArrive: () => {
                this.petBusyUntil.pet_cat = 0;
                this.setPetPoseHold("pet_cat", arrive);
                this.schedulePetBrain("pet_cat");
              }
            });
          });
        } else if (Math.random() < 0.42) {
          this.jumpCatToSofa("蹭一下沙发靠垫去 ✦");
        } else if (Math.random() < 0.35) {
          this.runPetZoomies("pet_cat");
        } else {
          const spot = pickFarSpot();
          const arrive = ["pounce", "bat_yarn", "curious_tilt", "belly_roll"][Math.floor(Math.random() * 4)];
          this.showPetBubble("pet_cat", "喵！我去那边巡逻啦 🐾", 2200);
          this.movePetSmooth("pet_cat", {
            x: spot.x, y: spot.y, zone: "rug", speedFactor: 1.28, arrivalPose: arrive,
            onArrive: () => {
              this.petBusyUntil.pet_cat = 0;
              this.setPetPoseHold("pet_cat", arrive);
              this.schedulePetBrain("pet_cat");
            }
          });
        }
        return;
      }

      // Dog double-tap: leave hearth -> explore rug / zoomies / invite cat; or return to opposite side / hearth!
      const nearHearth = pos.x < 24;
      const roll = Math.random();
      if (nearHearth) {
        if (roll < 0.32) {
          this.runPetZoomies("pet_dog");
          return;
        }
        const spot = { x: Number((54 + Math.random() * 20).toFixed(1)), y: Number((94.6 + Math.random() * 1.8).toFixed(1)) };
        const arrive = ["play_bow", "tail_chase", "fetch_hop", "head_tilt"][Math.floor(Math.random() * 4)];
        this.showPetBubble("pet_dog", "汪！烤暖啦，去客厅溜达一圈 🐾", 2200);
        this.movePetSmooth("pet_dog", {
          x: spot.x, y: spot.y, zone: "rug", speedFactor: 1.25, arrivalPose: arrive,
          onArrive: () => {
            this.petBusyUntil.pet_dog = 0;
            this.setPetPoseHold("pet_dog", arrive);
            this.schedulePetBrain("pet_dog");
          }
        });
      } else if (roll < 0.28) {
        const hearth = this.getDogHearthSpot();
        this.showPetBubble("pet_dog", "回壁炉旁边烤烤小肚皮 🔥", 2200);
        this.movePetSmooth("pet_dog", {
          x: hearth.x, y: hearth.y, zone: "rug", speedFactor: 1.2, arrivalPose: "cozy", arrivalFacingLeft: false,
          onArrive: () => {
            this.petBusyUntil.pet_dog = 0;
            this.setPetPoseHold("pet_dog", "cozy");
            this.schedulePetBrain("pet_dog");
          }
        });
      } else if (roll < 0.56) {
        this.runPetZoomies("pet_dog");
      } else {
        const spot = pickFarSpot();
        const arrive = ["play_bow", "tail_chase", "fetch_hop", "dig_rug"][Math.floor(Math.random() * 4)];
        this.showPetBubble("pet_dog", "汪汪！换个地盘继续玩 ✦", 2200);
        this.movePetSmooth("pet_dog", {
          x: spot.x, y: spot.y, zone: "rug", speedFactor: 1.28, arrivalPose: arrive,
          onArrive: () => {
            this.petBusyUntil.pet_dog = 0;
            this.setPetPoseHold("pet_dog", arrive);
            this.schedulePetBrain("pet_dog");
          }
        });
      }
    }

    sendPetToBowl(petId, kind = "food", { syncConsume = true } = {}) {
      // Auto-expire stale bowl lock watchdog (>26s) so interruptions can NEVER cause a deadlock!
      if (this.activeEaterPetId && this.activeEaterUntil && Date.now() > this.activeEaterUntil) {
        this.activeEaterPetId = "";
        this.activeEaterUntil = 0;
      }
      // STRICT MUTUAL EXCLUSION: never allow both cat & dog to occupy the shared left-wall bowls simultaneously!
      if (this.activeEaterPetId && this.activeEaterPetId !== petId) {
        if (!this.bowlQueue) this.bowlQueue = { petId, kind };
        return;
      }
      if ((this.bowls?.[kind] || 0) <= 0) return;

      const isCat = petId === "pet_cat";
      const sp = isCat ? "cat" : "dog";
      const isFood = kind === "food";
      this.activeEaterPetId = petId;
      this.activeEaterUntil = Date.now() + 26000;
      this.lastEaterPetId = petId;

      // Floor-grounded shared bowl sits at left: 22.8%, top: 83.2% -> snout aligns directly in front of food/water bowl
      const bowlX = isFood ? 23.8 : 25.2;
      const bowlY = 85.2;
      const pose = isFood ? "eat" : "drink";
      const pool = CD.PET_WHISPERS[sp]?.[pose] || ["好香呀 ✦"];
      const line = pool[Math.floor(Math.random() * pool.length)];
      const eatDurationMs = randRange(6000, 8500);
      this.petBusyUntil[petId] = Date.now() + eatDurationMs + 4200;

      const finishMeal = () => {
        if (!this.mounted) return;
        if (syncConsume && this.bowls[kind] > 0) {
          this.bowls[kind] = Math.max(0, this.bowls[kind] - 1);
          this.pushBowlsToCloud(isFood ? "eat" : "drink");
          this.renderPetBowls();
        }
        this.petPositions[petId].pose = "purring";
        this.spawnBurst(petId, "♡", 2);
        this.syncState(false);

        const returnSpot = isCat ? { x: 28.8, y: 90.4 } : this.getDogHearthSpot();
        this.petActionTimers[petId] = setTimeout(() => {
          this.petActionTimers[petId] = 0;
          if (!this.mounted) return;
          this.movePetSmooth(petId, {
            x: returnSpot.x,
            y: returnSpot.y,
            zone: "rug",
            arrivalPose: isCat ? "cozy" : "loaf",
            arrivalFacingLeft: !isCat,
            onArrive: () => {
              if (!this.mounted) return;
              this.setPetPoseHold(petId, isCat ? "cozy" : "loaf");
              if (this.activeEaterPetId === petId) this.activeEaterPetId = "";
              const nextJob = this.bowlQueue;
              this.bowlQueue = null;
              if (nextJob && nextJob.petId !== petId && (this.bowls?.[nextJob.kind] || 0) > 0) {
                setTimeout(() => {
                  if (this.mounted && !this.activeEaterPetId) {
                    this.sendPetToBowl(nextJob.petId, nextJob.kind);
                  }
                }, 1400);
              }
              if (isCat && Math.random() < 0.72) {
                setTimeout(() => {
                  if (this.mounted && this.activeEaterPetId !== "pet_cat" && this.petPositions.pet_cat.zone === "rug") {
                    this.jumpCatToSofa();
                  }
                }, 2600);
              }
            }
          });
        }, 1600);
      };

      const walkAndEat = () => {
        if (!this.mounted) return;
        this.movePetSmooth(petId, {
          x: bowlX, y: bowlY, zone: "rug",
          arrivalPose: pose,
          arrivalFacingLeft: true,
          onArrive: () => {
            if (!this.mounted) return;
            this.showPetBubble(petId, line, 3600);
            this.spawnBurst(petId, isFood ? (isCat ? "🐟" : "🦴") : "💧", 3);
            if (this.petActionTimers[petId]) clearTimeout(this.petActionTimers[petId]);
            this.petActionTimers[petId] = setTimeout(() => {
              this.petActionTimers[petId] = 0;
              finishMeal();
            }, eatDurationMs);
          }
        });
      };

      if (isCat && this.petPositions.pet_cat.zone === "sofa") {
        this.jumpCatOffSofa(walkAndEat, "left");
      } else {
        walkAndEat();
      }
    }

    // Organic Elliptical Exclusion Zone matching the real oval travertine coffee table (replaces stiff rectangular box!)
    getCoffeeTableEllipse() {
      return { cx: 50.2, cy: 84.4, rx: 14.8, ry: 7.4 };
    }

    pointInEllipse(x, y, el, pad = 1.0) {
      const dx = (x - el.cx) / (el.rx * pad);
      const dy = (y - el.cy) / (el.ry * pad);
      return dx * dx + dy * dy < 1.0;
    }

    // Clamp any rug coordinate smoothly outside the oval coffee table, fireplace hearth, sideboard & bowls
    clampClearRugPoint(x, y, allowBowls = false) {
      let cx = Math.max(15.6, Math.min(80.8, Number(x) || 50));
      let cy = Math.max(83.6, Math.min(96.6, Number(y) || 95.0));
      if (cy < 91.5 && cx < 18.2) cx = 18.6;
      if (cy < 90.0 && cx > 76.2) cx = 75.8;
      if (!allowBowls && cx >= 20.6 && cx <= 27.6 && cy < 87.6) {
        cy = 88.0;
      }
      const el = this.getCoffeeTableEllipse();
      const nx = (cx - el.cx) / el.rx;
      const ny = (cy - el.cy) / el.ry;
      const r2 = nx * nx + ny * ny;
      if (r2 < 1.04 * 1.04) {
        const ang = r2 < 1e-4 ? Math.PI * 0.5 : Math.atan2(Math.max(0.18, ny), nx);
        cx = el.cx + Math.cos(ang) * el.rx * 1.08;
        cy = Math.min(96.5, el.cy + Math.sin(ang) * el.ry * 1.08);
      }
      return { x: Number(cx.toFixed(1)), y: Number(cy.toFixed(1)) };
    }

    // Check if a straight line segment clips the oval coffee table
    segmentIntersectsEllipse(x1, y1, x2, y2, el, pad = 1.02) {
      const samples = 20;
      for (let i = 1; i < samples; i++) {
        const t = i / samples;
        if (this.pointInEllipse(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, el, pad)) return true;
      }
      return false;
    }

    // Evaluate a smooth Quadratic Bezier curve at parameter t in [0, 1]
    evalQuadBezier(p0, p1, p2, t) {
      const u = 1 - t;
      return {
        x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
        y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y
      };
    }

    // Plan a natural organic curved path (Quadratic Bezier) around the oval coffee table — zero robotic 90° corners!
    planOrganicCurveControl(x1, y1, x2, y2) {
      const el = this.getCoffeeTableEllipse();
      const p0 = { x: x1, y: y1 };
      const p2 = { x: x2, y: y2 };
      const midX = (x1 + x2) * 0.5;
      const midY = (y1 + y2) * 0.5;
      const dist = Math.hypot(x2 - x1, y2 - y1);

      const curveClearsTable = (ctrl) => {
        for (let i = 1; i < 24; i++) {
          const pt = this.evalQuadBezier(p0, ctrl, p2, i / 24);
          if (pt.x < 15.2 || pt.x > 81.5 || pt.y < 83.2 || pt.y > 96.8) return false;
          if (this.pointInEllipse(pt.x, pt.y, el, 1.0)) return false;
        }
        return true;
      };

      // If direct path is clear, add a subtle organic pet-stroll arc so motion feels alive rather than ruler-straight
      if (!this.segmentIntersectsEllipse(x1, y1, x2, y2, el, 1.02)) {
        if (dist > 6) {
          const perpX = -(y2 - y1) / dist;
          const perpY = (x2 - x1) / dist;
          const sway = (Math.random() < 0.5 ? 1 : -1) * Math.min(2.2, dist * 0.08);
          const organicCtrl = {
            x: Math.max(16, Math.min(80.5, midX + perpX * sway)),
            y: Math.max(84.2, Math.min(96.4, midY + perpY * sway * 0.6))
          };
          if (curveClearsTable(organicCtrl)) return organicCtrl;
        }
        return { x: midX, y: midY };
      }

      // Path crosses the oval coffee table -> sweep gracefully along a smooth foreground arc hugging the table's oval!
      const swayX = (Math.random() - 0.5) * 3.2;
      const candidateCtrls = [
        { x: midX + swayX, y: 97.6 },
        { x: el.cx + swayX, y: 98.4 },
        { x: x1 < el.cx ? el.cx - 8 : el.cx + 8, y: 98.8 },
        { x: el.cx, y: 99.6 },
        { x: el.cx, y: 101.2 }
      ];
      for (const ctrl of candidateCtrls) {
        if (curveClearsTable(ctrl)) return ctrl;
      }
      return { x: el.cx, y: 100.8 };
    }

    movePetSmooth(petId, { x, y, zone = "rug", arrivalPose = "cozy", arrivalFacingLeft = null, bubble = "", onArrive = null, movePose = "walk", speedFactor = 1 }) {
      const pos = this.petPositions[petId];
      if (!pos) return;
      if (this.petActionTimers[petId]) { clearTimeout(this.petActionTimers[petId]); this.petActionTimers[petId] = 0; }
      if (this.petJumpRafs[petId]) { cancelAnimationFrame(this.petJumpRafs[petId]); this.petJumpRafs[petId] = 0; }

      const isBowlTarget = arrivalPose === "eat" || arrivalPose === "drink";
      if (zone === "rug") {
        const safe = this.clampClearRugPoint(x, y, isBowlTarget);
        x = safe.x;
        y = safe.y;
      }

      const startX = pos.x;
      const startY = pos.y;
      const dist = Math.hypot(x - startX, (y - startY) * 1.4);
      const endScale = this.computeDepthScale(y, zone);

      if (dist < 1.6 && pos.zone === zone) {
        pos.x = x; pos.y = y; pos.zone = zone; pos.scale = endScale;
        pos.pose = arrivalPose;
        if (arrivalFacingLeft !== null) pos.facingLeft = arrivalFacingLeft;
        this.syncState(false);
        if (bubble) this.showPetBubble(petId, bubble, 3000);
        if (onArrive) onArrive();
        return;
      }

      const scene = this.container?.querySelector("#wn-cottage-scene");
      const el = scene?.querySelector(petId === "pet_cat" ? "#wn-pet-actor-cat" : "#wn-pet-actor-dog");

      // Single continuous smooth curved walk via RAF (zero robotic 90° stops!)
      if (pos.zone === "rug" && zone === "rug" && el) {
        const p0 = { x: startX, y: startY };
        const p2 = { x, y };
        const p1 = this.planOrganicCurveControl(startX, startY, x, y);
        let arcLen = 0;
        let prevPt = p0;
        for (let i = 1; i <= 12; i++) {
          const cur = this.evalQuadBezier(p0, p1, p2, i / 12);
          arcLen += Math.hypot(cur.x - prevPt.x, (cur.y - prevPt.y) * 1.4);
          prevPt = cur;
        }
        const moveMs = Math.round(Math.max(540, Math.min(2400, (arcLen * 48) / Math.max(0.5, speedFactor))));
        pos.pose = movePose;
        pos.zone = "rug";
        pos.facingLeft = x < startX;
        this.syncState(false);

        el.style.transition = "none";
        el.style.zIndex = "15";
        el.style.transformOrigin = "50% 100%";
        const t0 = performance.now();
        let lastX = startX;

        const step = (now) => {
          if (!this.mounted) { this.petJumpRafs[petId] = 0; return; }
          const rawT = Math.min(1, (now - t0) / moveMs);
          const ease = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
          const pt = this.evalQuadBezier(p0, p1, p2, ease);
          const cy = Math.max(82.0, Math.min(96.8, pt.y));
          const cx = Math.max(15.2, Math.min(81.5, pt.x));
          const sc = this.computeDepthScale(cy, "rug");
          if (Math.abs(cx - lastX) > 0.08) {
            const fl = cx < lastX;
            if (fl !== pos.facingLeft) {
              pos.facingLeft = fl;
              el.classList.toggle("is-facing-left", fl);
            }
            lastX = cx;
          }
          el.style.left = `${cx.toFixed(2)}%`;
          el.style.top = `${cy.toFixed(2)}%`;
          el.style.transform = `translate3d(-50%, -100%, 0) scale(${sc.toFixed(3)})`;
          pos.x = cx;
          pos.y = cy;
          pos.scale = sc;

          if (rawT < 1) {
            this.petJumpRafs[petId] = requestAnimationFrame(step);
          } else {
            this.petJumpRafs[petId] = 0;
            pos.x = x;
            pos.y = y;
            pos.zone = "rug";
            pos.scale = endScale;
            pos.pose = arrivalPose;
            if (arrivalFacingLeft !== null) pos.facingLeft = arrivalFacingLeft;
            el.style.transition = "";
            this.syncState(false);
            if (bubble) this.showPetBubble(petId, bubble, 3000);
            if (onArrive) onArrive();
          }
        };
        this.petJumpRafs[petId] = requestAnimationFrame(step);
        return;
      }

      const moveMs = Math.round(Math.max(520, Math.min(2200, (dist * 50) / Math.max(0.5, speedFactor))));
      pos.facingLeft = x < startX;
      pos.x = x;
      pos.y = y;
      pos.zone = zone;
      pos.scale = endScale;
      pos.moveMs = moveMs;
      pos.pose = movePose;
      this.syncState(false);

      this.petActionTimers[petId] = setTimeout(() => {
        this.petActionTimers[petId] = 0;
        if (!this.mounted) return;
        pos.pose = arrivalPose;
        if (arrivalFacingLeft !== null) pos.facingLeft = arrivalFacingLeft;
        this.syncState(false);
        if (bubble) this.showPetBubble(petId, bubble, 3000);
        if (onArrive) onArrive();
      }, moveMs + 40);
    }

    // Energetic Multi-Waypoint Zoomies! Releases true cat/dog playful sprint energy across the rug!
    runPetZoomies(petId) {
      const pos = this.petPositions[petId];
      if (!pos || !this.mounted) return;
      const isCat = petId === "pet_cat";
      const sp = isCat ? "cat" : "dog";
      const pool = CD.PET_WHISPERS[sp]?.zoomies || ["咻——客厅撒欢跑酷 💨"];
      const line = pool[Math.floor(Math.random() * pool.length)];
      this.petBusyUntil[petId] = Date.now() + 4200;

      const startDash = () => {
        if (!this.mounted) return;
        // Zoomies strictly sprint along the open foreground rug strip in front of the coffee table (y: 94.5..96.6)!
        const wp1 = { x: pos.x > 50 ? randRange(22, 32) : randRange(68, 78), y: Number((94.6 + Math.random() * 1.9).toFixed(1)) };
        const wp2 = { x: wp1.x > 50 ? randRange(24, 38) : randRange(62, 76), y: Number((94.8 + Math.random() * 1.8).toFixed(1)) };
        const finishPose = isCat ? (Math.random() < 0.5 ? "pounce" : "belly_roll") : (Math.random() < 0.5 ? "tail_chase" : "fetch_hop");
        this.showPetBubble(petId, line, 2600);
        this.spawnBurst(petId, "💨", 2);
        this.movePetSmooth(petId, {
          x: wp1.x, y: wp1.y, zone: "rug",
          movePose: "zoomies", speedFactor: 1.75, arrivalPose: "zoomies",
          onArrive: () => {
            if (!this.mounted) return;
            this.spawnBurst(petId, "✨", 2);
            this.movePetSmooth(petId, {
              x: wp2.x, y: wp2.y, zone: "rug",
              movePose: "zoomies", speedFactor: 1.75, arrivalPose: finishPose,
              onArrive: () => {
                if (!this.mounted) return;
                this.petBusyUntil[petId] = 0;
                this.setPetPoseHold(petId, finishPose);
                this.schedulePetBrain(petId);
              }
            });
          }
        });
      };

      if (isCat && pos.zone === "sofa") {
        this.jumpCatOffSofa(startDash);
      } else {
        startDash();
      }
    }

    // Cross-Pet Social Play: Dog trots over to invite Cat to play, exchanging adorable reactions!
    triggerCatDogPlay() {
      const catPos = this.petPositions.pet_cat;
      const dogPos = this.petPositions.pet_dog;
      if (!catPos || !dogPos || !this.mounted) return false;
      if (catPos.pose === "curled_sleep" || catPos.pose === "loaf") return false;
      if (this.activeEaterPetId || Date.now() < (this.petBusyUntil.pet_cat || 0)) return false;

      const targetX = catPos.zone === "sofa"
        ? Math.max(66.5, Math.min(75.5, catPos.x + 8))
        : Math.max(22, Math.min(78, catPos.x + (dogPos.x < catPos.x ? -13 : 13)));
      const targetY = catPos.zone === "sofa"
        ? 94.8
        : Math.max(94.4, Math.min(96.6, catPos.y));
      this.petBusyUntil.pet_dog = Date.now() + 3600;
      this.movePetSmooth("pet_dog", {
        x: targetX, y: targetY, zone: "rug",
        arrivalPose: "play_bow",
        arrivalFacingLeft: catPos.x < targetX,
        bubble: "汪！来一起玩呀 ✦",
        onArrive: () => {
          if (!this.mounted) return;
          this.petBusyUntil.pet_dog = 0;
          this.setPetPoseHold("pet_dog", "play_bow");
          const catResp = catPos.zone === "sofa" ? "curious_tilt" : (Math.random() < 0.5 ? "pounce" : "bat_yarn");
          catPos.pose = catResp;
          catPos.facingLeft = targetX < catPos.x;
          this.setPetPoseHold("pet_cat", catResp);
          this.syncState(false);
          this.showPetBubble("pet_cat", catPos.zone === "sofa" ? "居高临下看看小柴犬～" : "喵！接招吧 🐾", 2500);
          this.spawnBurst("pet_dog", "✦", 2);
          this.schedulePetBrain("pet_dog");
          this.schedulePetBrain("pet_cat");
        }
      });
      return true;
    }

    runParabolicJump(petId, targetX, targetY, targetZone, onLand = null) {
      const scene = this.container?.querySelector("#wn-cottage-scene");
      const el = scene?.querySelector(petId === "pet_cat" ? "#wn-pet-actor-cat" : "#wn-pet-actor-dog");
      const pos = this.petPositions[petId];
      if (!scene || !el || !pos) {
        if (onLand) onLand();
        return;
      }
      if (this.petJumpRafs[petId]) { cancelAnimationFrame(this.petJumpRafs[petId]); this.petJumpRafs[petId] = 0; }

      const startX = pos.x;
      const startY = pos.y;
      const startScale = Number.isFinite(Number(pos.scale)) ? Number(pos.scale) : this.computeDepthScale(startY, pos.zone);
      const endScale = this.computeDepthScale(targetY, targetZone);
      const facingLeft = targetX < startX;

      pos.facingLeft = facingLeft;
      pos.pose = "jump";
      this.syncState(false);

      el.style.transition = "none";
      el.style.zIndex = "15";
      el.style.transformOrigin = "50% 100%";
      el.classList.toggle("is-facing-left", facingLeft);

      const duration = 620;
      const arcHeightPct = 6.8;
      const t0 = performance.now();

      const step = (now) => {
        if (!this.mounted) { this.petJumpRafs[petId] = 0; return; }
        const rawT = Math.min(1, (now - t0) / duration);
        // Smooth ease-in-out horizontal, natural gravity parabola vertical (pure CSS percentages!)
        const ease = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
        const cx = startX + (targetX - startX) * ease;
        const cy = startY + (targetY - startY) * ease;
        const cs = startScale + (endScale - startScale) * ease;
        const liftPct = Math.sin(rawT * Math.PI) * arcHeightPct;
        el.style.left = `${cx.toFixed(2)}%`;
        el.style.top = `${(cy - liftPct).toFixed(2)}%`;
        el.style.transform = `translate3d(-50%, -100%, 0) scale(${cs.toFixed(3)})`;

        if (rawT < 1) {
          this.petJumpRafs[petId] = requestAnimationFrame(step);
        } else {
          this.petJumpRafs[petId] = 0;
          pos.x = targetX;
          pos.y = targetY;
          pos.zone = targetZone;
          pos.scale = endScale;
          pos.pose = "cozy";
          el.style.zIndex = targetZone === "sofa" ? "14" : "15";
          this.syncState(false);
          if (onLand) onLand();
        }
      };
      this.petJumpRafs[petId] = requestAnimationFrame(step);
    }

    jumpCatToSofa(customBubble = "") {
      const pos = this.petPositions.pet_cat;
      if (!pos || pos.zone === "sofa") return;
      const rightSpot = this.getCatRightSofaSpot();
      const launchX = 69.2;
      const launchY = 85.4;
      const landX = rightSpot.x;
      const landY = rightSpot.y;
      this.petBusyUntil.pet_cat = Date.now() + 3800;
      this.catSofaTurns = 0;

      this.movePetSmooth("pet_cat", {
        x: launchX, y: launchY, zone: "rug",
        arrivalPose: "look_up", arrivalFacingLeft: true,
        onArrive: () => {
          if (!this.mounted) return;
          this.petActionTimers.pet_cat = setTimeout(() => {
            this.petActionTimers.pet_cat = 0;
            this.runParabolicJump("pet_cat", landX, landY, "sofa", () => {
              const bjHr = CD.getBeijingHour ? CD.getBeijingHour() : 20;
              const isLateNight = bjHr >= 23 || bjHr < 6.5;
              const arrivePose = isLateNight ? "curled_sleep" : "loaf";
              this.petPositions.pet_cat.pose = arrivePose;
              this.petPositions.pet_cat.facingLeft = true;
              this.petBusyUntil.pet_cat = 0;
              this.setPetPoseHold("pet_cat", arrivePose);
              this.syncState(false);
              const pool = CD.PET_WHISPERS.cat.sofa;
              const line = customBubble || pool[Math.floor(Math.random() * pool.length)];
              if (customBubble || Math.random() < 0.55) this.showPetBubble("pet_cat", line, 3000);
              this.schedulePetBrain("pet_cat");
            });
          }, 260);
        }
      });
    }

    jumpCatOffSofa(onLand = null, preferSide = "") {
      const pos = this.petPositions.pet_cat;
      if (!pos || pos.zone !== "sofa") {
        if (onLand) onLand();
        return;
      }
      const useLeft = preferSide === "left" ? true : preferSide === "right" ? false : pos.x <= 50;
      const edgeX = useLeft ? 36.8 : 62.2;
      const landX = useLeft ? 28.8 : 70.0;
      const landY = 86.2;
      this.petBusyUntil.pet_cat = Math.max(this.petBusyUntil.pet_cat || 0, Date.now() + 2600);

      this.movePetSmooth("pet_cat", {
        x: edgeX, y: 72.0, zone: "sofa",
        arrivalPose: "cozy", arrivalFacingLeft: useLeft,
        onArrive: () => {
          if (!this.mounted) return;
          this.runParabolicJump("pet_cat", landX, landY, "rug", () => {
            this.catSofaTurns = 0;
            if (onLand) onLand();
          });
        }
      });
    }

    pickClearFloorSpot(petId) {
      const otherId = petId === "pet_cat" ? "pet_dog" : "pet_cat";
      const other = this.petPositions[otherId];
      // Strictly collision-free open rug zones (NEVER overlaps coffee table [34.5..65.5, 75..93.4], fireplace, bowls, or sideboard!)
      for (let tries = 0; tries < 10; tries++) {
        let tx, ty;
        const band = Math.random();
        if (band < 0.64) {
          // Wide sunlit foreground rug in front of the coffee table
          tx = 20 + Math.random() * 58;
          ty = 94.4 + Math.random() * 2.2;
        } else if (band < 0.82) {
          // Left open flank (between fireplace & coffee table, clear of bowls)
          tx = 20.5 + Math.random() * 11.0;
          ty = 87.6 + Math.random() * 6.4;
        } else {
          // Right open flank (between coffee table & sideboard)
          tx = 68.0 + Math.random() * 8.2;
          ty = 86.6 + Math.random() * 7.6;
        }
        const safe = this.clampClearRugPoint(tx, ty, false);
        if (other && other.zone === "rug" && Math.hypot(safe.x - other.x, (safe.y - other.y) * 1.4) < 13.0) {
          continue;
        }
        return safe;
      }
      return petId === "pet_cat" ? { x: 28.5, y: 95.2 } : { x: 71.5, y: 95.2 };
    }

    runCatDecision() {
      if (!this.isVisuallyRunning() || !this.container) return;
      const st = this.host.getState();
      const now = Date.now();
      const pos = this.petPositions.pet_cat;
      if (!pos || now < (this.petBusyUntil.pet_cat || 0) || now < (pos.holdUntil || 0)) return;
      if (this.activeEaterPetId === "pet_cat") return;
      if (st.togetherMode?.active) {
        if (pos.zone === "sofa") {
          this.jumpCatOffSofa(() => {
            this.movePetSmooth("pet_cat", { x: 43.0 + Math.random() * 1.2, y: 95.6, zone: "rug", arrivalPose: "purring", arrivalFacingLeft: false });
          });
          return;
        }
        this.petPositions.pet_cat = { x: 43.0 + Math.random() * 1.2, y: 95.6, facingLeft: false, pose: "purring", zone: "rug", scale: 1.0, moveMs: 1100 };
        this.setPetPoseHold("pet_cat", "purring");
        this.syncState(false);
        return;
      }

      const bjHr = CD.getBeijingHour ? CD.getBeijingHour() : 20;
      const isLateNight = bjHr >= 23 || bjHr < 6.5;
      const roll = Math.random();

      if (isLateNight) {
        if (pos.zone !== "sofa") {
          this.jumpCatToSofa("夜深了，回沙发右侧蜷着睡觉去啦 🌙");
          return;
        }
        const nextPose = roll < 0.9 ? "curled_sleep" : "groom";
        pos.pose = nextPose;
        pos.facingLeft = true;
        this.setPetPoseHold("pet_cat", nextPose);
        this.syncState(false);
        return;
      }

      // Balanced Cat Rhythm (动静结合): calm ~5-min nap -> gentle 2-4 action play/stroll -> curl back on sofa right!
      const wasResting = pos.pose === "loaf" || pos.pose === "curled_sleep";
      if (wasResting) {
        this.petBurstLeft.pet_cat = randRange(2, 4);
        pos.pose = "stretch";
        this.setPetPoseHold("pet_cat", "stretch");
        this.syncState(false);
        if (Math.random() < 0.45) this.showPetBubble("pet_cat", CD.PET_WHISPERS.cat.stretch[0], 2400);
        return;
      }

      if ((this.petBurstLeft.pet_cat || 0) > 0) {
        this.petBurstLeft.pet_cat -= 1;
        if (pos.zone === "sofa") {
          if (roll < 0.30) {
            // Occasionally hop down onto the rug to stretch legs, snack, or play
            this.jumpCatOffSofa(() => {
              if (!this.mounted) return;
              const r2 = Math.random();
              if (!this.activeEaterPetId && (this.bowls.food > 0 || this.bowls.water > 0) && r2 < 0.25) {
                const kind = this.bowls.food > 0 && (Math.random() < 0.6 || this.bowls.water === 0) ? "food" : "water";
                this.sendPetToBowl("pet_cat", kind);
                return;
              }
              if (r2 < 0.37) {
                this.runPetZoomies("pet_cat");
                return;
              }
              const spot = this.pickClearFloorSpot("pet_cat");
              const arrive = r2 < 0.58 ? "cozy" : r2 < 0.76 ? "bat_yarn" : r2 < 0.88 ? "belly_roll" : "curious_tilt";
              this.movePetSmooth("pet_cat", {
                x: spot.x, y: spot.y, zone: "rug", arrivalPose: arrive,
                onArrive: () => {
                  this.setPetPoseHold("pet_cat", arrive);
                  const wPool = CD.PET_WHISPERS.cat[arrive];
                  if (wPool && Math.random() < 0.38) this.showPetBubble("pet_cat", wPool[Math.floor(Math.random() * wPool.length)], 2400);
                }
              });
            });
            return;
          }
          // Calm sofa relaxation & gentle instinct moves (knead, groom, curious tilt, cozy)
          if (roll < 0.48) {
            const sofaSpot = { x: Number((44 + Math.random() * 17).toFixed(1)), y: 71.2 };
            const arrive = Math.random() < 0.5 ? "knead" : "groom";
            this.movePetSmooth("pet_cat", {
              x: sofaSpot.x, y: sofaSpot.y, zone: "sofa", arrivalPose: arrive,
              onArrive: () => {
                this.setPetPoseHold("pet_cat", arrive);
                const wPool = CD.PET_WHISPERS.cat[arrive];
                if (wPool && Math.random() < 0.35) this.showPetBubble("pet_cat", wPool[Math.floor(Math.random() * wPool.length)], 2400);
              }
            });
          } else {
            const sofaActs = ["cozy", "groom", "knead", "curious_tilt", "stretch", "pounce"];
            const actPose = sofaActs[Math.floor(Math.random() * sofaActs.length)];
            pos.pose = actPose;
            this.setPetPoseHold("pet_cat", actPose);
            this.syncState(false);
            const wPool = CD.PET_WHISPERS.cat[actPose];
            if (wPool && Math.random() < 0.32) this.showPetBubble("pet_cat", wPool[Math.floor(Math.random() * wPool.length)], 2400);
          }
          return;
        }

        // On the rug: mostly calm in-place cozy/groom/play, occasional stroll, rare zoomies treat!
        if (!this.activeEaterPetId && (this.bowls.food > 0 || this.bowls.water > 0) && roll < 0.14) {
          const kind = this.bowls.food > 0 && (Math.random() < 0.6 || this.bowls.water === 0) ? "food" : "water";
          this.sendPetToBowl("pet_cat", kind);
        } else if (roll < 0.24) {
          this.runPetZoomies("pet_cat");
        } else if (roll < 0.56) {
          const spot = this.pickClearFloorSpot("pet_cat");
          const rugActs = ["cozy", "groom", "bat_yarn", "belly_roll", "curious_tilt", "pounce"];
          const arrive = rugActs[Math.floor(Math.random() * rugActs.length)];
          this.movePetSmooth("pet_cat", {
            x: spot.x, y: spot.y, zone: "rug", arrivalPose: arrive,
            onArrive: () => {
              this.setPetPoseHold("pet_cat", arrive);
              const wPool = CD.PET_WHISPERS.cat[arrive];
              if (wPool && Math.random() < 0.34) this.showPetBubble("pet_cat", wPool[Math.floor(Math.random() * wPool.length)], 2400);
            }
          });
        } else {
          const inPlaceActs = ["cozy", "groom", "knead", "belly_roll", "bat_yarn", "curious_tilt"];
          const actPose = inPlaceActs[Math.floor(Math.random() * inPlaceActs.length)];
          pos.pose = actPose;
          this.setPetPoseHold("pet_cat", actPose);
          this.syncState(false);
          const wPool = CD.PET_WHISPERS.cat[actPose];
          if (wPool && Math.random() < 0.30) this.showPetBubble("pet_cat", wPool[Math.floor(Math.random() * wPool.length)], 2400);
        }
        return;
      }

      // Burst finished -> return to favorite right side of sofa & settle into a calm ~5-minute rest!
      const restPose = Math.random() < 0.55 ? "loaf" : "curled_sleep";
      if (pos.zone !== "sofa") {
        this.jumpCatToSofa();
      } else {
        const rightSpot = this.getCatRightSofaSpot();
        this.movePetSmooth("pet_cat", {
          x: rightSpot.x, y: rightSpot.y, zone: "sofa", arrivalPose: restPose, arrivalFacingLeft: true,
          onArrive: () => this.setPetPoseHold("pet_cat", restPose)
        });
      }
    }

    runDogDecision() {
      if (!this.isVisuallyRunning() || !this.container) return;
      const st = this.host.getState();
      const now = Date.now();
      const pos = this.petPositions.pet_dog;
      if (!pos || now < (this.petBusyUntil.pet_dog || 0) || now < (pos.holdUntil || 0)) return;
      if (this.activeEaterPetId === "pet_dog") return;
      if (st.togetherMode?.active) {
        this.petPositions.pet_dog = { x: 55.8 + Math.random() * 1.2, y: 95.6, facingLeft: true, pose: "purring", zone: "rug", scale: 1.0, moveMs: 1100 };
        this.setPetPoseHold("pet_dog", "purring");
        this.syncState(false);
        return;
      }

      const bjHr = CD.getBeijingHour ? CD.getBeijingHour() : 20;
      const isLateNight = bjHr >= 23 || bjHr < 6.5;
      const nearHearth = pos.x <= 24.5 && pos.y >= 89.5;
      const roll = Math.random();

      if (isLateNight) {
        if (!nearHearth) {
          const hs = this.getDogHearthSpot();
          this.movePetSmooth("pet_dog", {
            x: hs.x, y: hs.y, zone: "rug", arrivalPose: "curled_sleep", arrivalFacingLeft: true,
            bubble: "窝在壁炉旁暖暖地睡大觉啦 🌙",
            onArrive: () => this.setPetPoseHold("pet_dog", "curled_sleep")
          });
          return;
        }
        const nextPose = roll < 0.9 ? "curled_sleep" : "loaf";
        pos.pose = nextPose;
        pos.facingLeft = true;
        this.setPetPoseHold("pet_dog", nextPose);
        this.syncState(false);
        return;
      }

      // Balanced Dog Rhythm (动静结合): warm ~5-min hearth rest -> gentle 2-4 action stroll/play -> return to fireplace!
      const wasResting = pos.pose === "loaf" || pos.pose === "curled_sleep";
      if (wasResting) {
        this.petBurstLeft.pet_dog = randRange(2, 4);
        pos.pose = "play_bow";
        this.setPetPoseHold("pet_dog", "play_bow");
        this.syncState(false);
        if (Math.random() < 0.40) this.showPetBubble("pet_dog", CD.PET_WHISPERS.dog.play_bow[0], 2400);
        return;
      }

      if ((this.petBurstLeft.pet_dog || 0) > 0) {
        this.petBurstLeft.pet_dog -= 1;
        if (!this.activeEaterPetId && (this.bowls.food > 0 || this.bowls.water > 0) && roll < 0.14) {
          const kind = this.bowls.food > 0 && (Math.random() < 0.6 || this.bowls.water === 0) ? "food" : "water";
          this.sendPetToBowl("pet_dog", kind);
        } else if (roll < 0.24) {
          this.runPetZoomies("pet_dog");
        } else if (roll < 0.36 && this.triggerCatDogPlay()) {
          return;
        } else if (roll < 0.64) {
          const spot = this.pickClearFloorSpot("pet_dog");
          const dogActs = ["cozy", "head_tilt", "belly_rub", "sniff", "play_bow", "tail_chase", "fetch_hop"];
          const arrive = dogActs[Math.floor(Math.random() * dogActs.length)];
          this.movePetSmooth("pet_dog", {
            x: spot.x, y: spot.y, zone: "rug", arrivalPose: arrive,
            onArrive: () => {
              this.setPetPoseHold("pet_dog", arrive);
              const wPool = CD.PET_WHISPERS.dog[arrive];
              if (wPool && Math.random() < 0.32) this.showPetBubble("pet_dog", wPool[Math.floor(Math.random() * wPool.length)], 2400);
            }
          });
        } else {
          const inPlaceActs = ["cozy", "belly_rub", "head_tilt", "play_bow", "dig_rug", "tail_chase"];
          const actPose = inPlaceActs[Math.floor(Math.random() * inPlaceActs.length)];
          pos.pose = actPose;
          this.setPetPoseHold("pet_dog", actPose);
          this.syncState(false);
          const wPool = CD.PET_WHISPERS.dog[actPose];
          if (wPool && Math.random() < 0.30) this.showPetBubble("pet_dog", wPool[Math.floor(Math.random() * wPool.length)], 2400);
        }
        return;
      }

      // Burst finished -> trot back beside the warm fireplace hearth & settle into a ~5-minute rest!
      const restPose = Math.random() < 0.6 ? "loaf" : "curled_sleep";
      if (!nearHearth) {
        const hs = this.getDogHearthSpot();
        this.movePetSmooth("pet_dog", {
          x: hs.x, y: hs.y, zone: "rug", arrivalPose: restPose, arrivalFacingLeft: true,
          bubble: Math.random() < 0.35 ? CD.PET_WHISPERS.dog.hearth[0] : "",
          onArrive: () => this.setPetPoseHold("pet_dog", restPose)
        });
      } else {
        pos.pose = restPose;
        pos.facingLeft = true;
        this.setPetPoseHold("pet_dog", restPose);
        this.syncState(false);
      }
    }

    schedulePetBrain(petId, delayMs = 0) {
      if (this.petBrainTimers[petId]) { clearTimeout(this.petBrainTimers[petId]); this.petBrainTimers[petId] = 0; }
      if (!this.isVisuallyRunning()) return;
      const pos = this.petPositions[petId];
      const remHold = Math.max(0, (pos?.holdUntil || 0) - Date.now());
      const wait = delayMs > 0 ? delayMs : Math.min(8000, Math.max(800, remHold + 120));
      this.petBrainTimers[petId] = setTimeout(() => {
        this.petBrainTimers[petId] = 0;
        if (!this.isVisuallyRunning()) return;
        if (petId === "pet_cat") this.runCatDecision();
        else this.runDogDecision();
        this.schedulePetBrain(petId);
      }, wait);
    }

    startAiLoop() {
      this.schedulePetBrain("pet_cat", 6500);
      this.schedulePetBrain("pet_dog", 12000);
    }

    /* ==================== 7. CANVAS ATMOSPHERIC FX + SHOOTING STARS ==================== */
    resizeFxCanvas() {
      const cv = this.container?.querySelector("#wn-cottage-fx");
      const scene = this.container?.querySelector("#wn-cottage-scene");
      if (!cv || !scene) return;
      const bounds = window.WithNanaData?.CONSTRAINTS || {};
      const isMob = window.innerWidth <= 760;
      const dpr = isMob ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      const maxW = isMob ? (bounds.MOBILE_FX_MAX_W || 420) : 1080;
      const maxH = isMob ? (bounds.MOBILE_FX_MAX_H || 262) : 600;
      const targetW = Math.min(maxW, Math.max(280, Math.round(scene.clientWidth * dpr)));
      const targetH = Math.min(maxH, Math.max(175, Math.round(scene.clientHeight * dpr)));
      if (cv.width !== targetW || cv.height !== targetH) {
        cv.width = targetW;
        cv.height = targetH;
      }
      const vcv = this.container?.querySelector("#wn-window-vista-canvas");
      if (vcv) {
        const vDpr = Math.min(window.devicePixelRatio || 1, isMob ? 1.5 : 1.75);
        const vMaxW = isMob ? (bounds.MOBILE_VISTA_MAX_W || 480) : 680;
        const vMaxH = isMob ? (bounds.MOBILE_VISTA_MAX_H || 300) : 420;
        const vw = Math.min(vMaxW, Math.max(260, Math.round(vcv.clientWidth * vDpr)));
        const vh = Math.min(vMaxH, Math.max(160, Math.round(vcv.clientHeight * vDpr)));
        if (vcv.width !== vw || vcv.height !== vh) {
          vcv.width = vw;
          vcv.height = vh;
        }
      }
      if (!this.particles.length) {
        for (let i = 0; i < 66; i++) {
          const kind = i < 16 ? "dust" : i < 44 ? "snow" : i < 58 ? "rain" : "ember";
          const depth = kind === "snow" ? (i % 3) : (i % 2); // 0=far, 1=mid, 2=near bokeh
          this.particles.push({
            x: Math.random(),
            y: Math.random(),
            r: kind === "snow" ? (depth === 0 ? 1.1 : depth === 1 ? 2.1 : 3.4) + Math.random() * 0.9 : 1 + Math.random() * 2.0,
            depth,
            phase: Math.random() * Math.PI * 2,
            spin: (Math.random() - 0.5) * 0.03,
            angle: Math.random() * Math.PI,
            vx: (Math.random() - 0.5) * 0.00018,
            vy: -0.00009 - Math.random() * 0.00016,
            a: kind === "snow" ? (depth === 0 ? 0.36 : depth === 1 ? 0.68 : 0.45) : 0.25 + Math.random() * 0.55,
            kind
          });
        }
      }
    }

    drawFireplaceFlames(ctx, w, h, ts) {
      const t = ts * 0.001;
      const boostRem = Math.max(0, (this.fireBoostUntil || 0) - Date.now()) / 5000;
      const boostScale = 1 + 0.36 * boostRem;
      const flicker = (0.76 + 0.13 * Math.sin(t * 7.4) + 0.07 * Math.sin(t * 13.7 + 1.1) + 0.04 * Math.cos(t * 21.3)) * (1 + 0.24 * boostRem);

      // 1. Soft breathing warm firelight bounce onto hearth stone & rug edge (outside firebox clip)
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const bounce = ctx.createRadialGradient(w * 0.108, h * 0.785, 0, w * 0.118, h * 0.79, w * (0.13 + 0.03 * boostRem));
      bounce.addColorStop(0, `rgba(255, 166, 68, ${Math.min(0.42, 0.24 * flicker).toFixed(3)})`);
      bounce.addColorStop(0.45, `rgba(242, 118, 42, ${Math.min(0.22, 0.11 * flicker).toFixed(3)})`);
      bounce.addColorStop(1, "rgba(242, 118, 42, 0)");
      ctx.fillStyle = bounce;
      ctx.beginPath();
      ctx.arc(w * 0.118, h * 0.79, w * (0.13 + 0.03 * boostRem), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2. Strictly clip animated flames inside the 3/4 perspective firebox opening so zero glow leaks onto marble
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(w * 0.075, h * 0.635);
      ctx.lineTo(w * 0.132, h * 0.625);
      ctx.lineTo(w * 0.132, h * 0.838);
      ctx.lineTo(w * 0.075, h * 0.865);
      ctx.closePath();
      ctx.clip();
      ctx.globalCompositeOperation = "screen";

      const drawTongue = (bx, by, fw, fh, swayFreq, swayPhase, alphaMul) => {
        const scaledH = fh * boostScale;
        const sway = Math.sin(t * swayFreq + swayPhase) * fw * 0.34 + Math.cos(t * (swayFreq * 1.63) + swayPhase) * fw * 0.16;
        const stretch = 0.86 + 0.20 * Math.sin(t * (swayFreq * 1.18) + swayPhase * 1.7);
        const topX = bx + sway;
        const topY = by - scaledH * stretch;
        const g = ctx.createRadialGradient(bx, by - scaledH * 0.24, fw * 0.08, bx + sway * 0.35, by - scaledH * 0.45, scaledH * 0.92);
        g.addColorStop(0, `rgba(255, 250, 224, ${Math.min(1, 0.82 * alphaMul * flicker).toFixed(3)})`);
        g.addColorStop(0.30, `rgba(255, 198, 86, ${Math.min(0.95, 0.66 * alphaMul * flicker).toFixed(3)})`);
        g.addColorStop(0.66, `rgba(238, 102, 28, ${Math.min(0.75, 0.38 * alphaMul * flicker).toFixed(3)})`);
        g.addColorStop(1, "rgba(220, 62, 16, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(bx - fw * 0.56, by);
        ctx.bezierCurveTo(bx - fw * 0.72, by - scaledH * 0.36, topX - fw * 0.28, topY + scaledH * 0.26, topX, topY);
        ctx.bezierCurveTo(topX + fw * 0.28, topY + scaledH * 0.26, bx + fw * 0.72, by - scaledH * 0.36, bx + fw * 0.56, by);
        ctx.quadraticCurveTo(bx, by + fw * 0.24, bx - fw * 0.56, by);
        ctx.closePath();
        ctx.fill();
      };

      // 4 layered dancing flame tongues aligned to the burning birch logs
      drawTongue(w * 0.104, h * 0.828, w * 0.025, h * 0.132, 6.2, 0.0, 0.95);
      drawTongue(w * 0.091, h * 0.840, w * 0.019, h * 0.092, 7.8, 1.9, 0.82);
      drawTongue(w * 0.116, h * 0.816, w * 0.020, h * 0.104, 6.9, 3.6, 0.85);
      drawTongue(w * 0.105, h * 0.826, w * 0.014, h * 0.074, 9.4, 5.1, 1.0);

      // Hot glowing coal bed shimmer at log base
      const coals = ctx.createRadialGradient(w * 0.104, h * 0.822, 0, w * 0.104, h * 0.822, w * 0.032);
      coals.addColorStop(0, `rgba(255, 228, 146, ${(0.55 * flicker).toFixed(3)})`);
      coals.addColorStop(0.55, `rgba(246, 126, 38, ${(0.28 * flicker).toFixed(3)})`);
      coals.addColorStop(1, "rgba(246, 126, 38, 0)");
      ctx.fillStyle = coals;
      ctx.beginPath();
      ctx.arc(w * 0.104, h * 0.822, w * 0.032, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    startFxLoop() {
      if (this.fxRaf) cancelAnimationFrame(this.fxRaf);
      if (!this.isVisuallyRunning()) { this.fxRaf = 0; return; }
      let lastTs = performance.now();
      let lastDrawTs = 0;
      let lastVistaTs = 0;
      let lastVistaSig = "";
      const tick = (ts) => {
        if (!this.isVisuallyRunning()) { this.fxRaf = 0; return; }
        const cv = this.container?.querySelector("#wn-cottage-fx");
        const st = this.host.getState();
        const v2 = st.cottageV2 || { prefs: { curtainsOpen: true, windowMode: "split" } };
        const togetherActive = Boolean(st.togetherMode?.active);
        const wMode = togetherActive
          ? (st.viewer?.role === "her" ? "her" : "him")
          : (v2.prefs?.windowMode || "split");
        const curtainsOpen = true;
        const leftW = wMode === "her" ? st.twinWeather?.her : st.twinWeather?.him;
        const rightW = wMode === "him" ? st.twinWeather?.him : st.twinWeather?.her;
        const leftC = this.classifyWeather(leftW);
        const rightC = this.classifyWeather(rightW);
        const leftRain = curtainsOpen && leftC.isRain;
        const rightRain = curtainsOpen && rightC.isRain;
        // Strictly snow ONLY when real weather reports snowfall (no fake snow on cold clear days!)
        const leftSnow = curtainsOpen && leftC.isSnow;
        const rightSnow = curtainsOpen && rightC.isSnow;
        const nowWall = Date.now();
        const breezeActive = nowWall < (this.breezeBoostUntil || 0);
        const fireBoosting = nowWall < (this.fireBoostUntil || 0);
        const shellEl = this.container?.querySelector("#wn-cottage-shell");
        const activeFestId = shellEl?.dataset?.festival || "none";
        const isNewYearFest = activeFestId === "newyear";
        const isSpringFest = activeFestId === "spring";
        const isLanternFest = activeFestId === "lantern";
        // Periodic gentle twin-city fireworks on New Year & Spring Festival!
        if ((isNewYearFest || isSpringFest) && !this.windowFireworks.length && nowWall >= (this.nextAutoFireworkAt || 0)) {
          this.nextAutoFireworkAt = nowWall + (isSpringFest ? 3600 : 3400) + Math.round(Math.random() * 2400);
          this.spawnWindowFireworkBurst("random", true, isSpringFest ? "spring" : "newyear");
        }
        // Periodic warm glowing Kongming sky lanterns rising outside both cities on Lantern Festival!
        if (isLanternFest && nowWall >= (this.nextAutoLanternAt || 0)) {
          this.nextAutoLanternAt = nowWall + 2200 + Math.round(Math.random() * 1800);
          this.spawnWindowSkyLantern("random");
        }
        if (!isLanternFest && this.windowLanterns.length) this.windowLanterns.length = 0;
        const hasWinFw = this.windowFireworks.length > 0;
        const hasWinLanterns = this.windowLanterns.length > 0;
        const highMotion = Boolean(this.shootingStars.length || hasWinFw || hasWinLanterns || this.clinkSparks.length || leftRain || rightRain || leftSnow || rightSnow || breezeActive || fireBoosting);
        const fireLit = Boolean(shellEl?.classList.contains("is-fire-lit"));

        // Yield GPU & main thread completely during active touch scroll for locked 60/120fps scrolling
        if (this.isScrolling) {
          this.fxRaf = requestAnimationFrame(tick);
          return;
        }
        // Adaptive 3-tier frame pacing: 60fps for weather/stars/sparks, 24fps for embers, 10fps for calm dust (~85% GPU savings!)
        const minInterval = highMotion ? 0 : fireLit ? 42 : 100;
        if (minInterval > 0 && ts - lastDrawTs < minInterval) {
          this.fxRaf = requestAnimationFrame(tick);
          return;
        }
        lastDrawTs = ts;
        const dtScale = Math.min(2.4, Math.max(0.25, ((ts - lastTs) || 16.67) / 16.67));
        lastTs = ts;

        if (cv && cv.width > 0) {
          // Dirty-checked 2x HiDPI Window Vista Painter (avoids redundant 60fps full-canvas bitmap blits!)
          const vcv = this.container?.querySelector("#wn-window-vista-canvas");
          if (vcv && vcv.width > 0 && this.vistaPainter) {
            const lp = this.resolveCitySkyPhase(leftW);
            const rp = this.resolveCitySkyPhase(rightW);
            const isNightVista = lp === "night" || rp === "night";
            const hasStars = this.shootingStars.length > 0;
            const hasPrecip = leftRain || rightRain || leftSnow || rightSnow;
            const vistaCadence = (hasStars || hasWinFw || hasWinLanterns) ? 0 : hasPrecip ? 33 : isNightVista ? 90 : 2800;
            const himCityName = st.togetherMode?.active ? (st.togetherMode.city || st.profile?.him?.city || "上海") : (st.profile?.him?.city || "上海");
            const herCityName = st.togetherMode?.active ? (st.togetherMode.city || st.profile?.her?.city || "太原") : (st.profile?.her?.city || "太原");
            const himLat = st.togetherMode?.active ? (st.profile?.him?.lat ?? null) : (st.profile?.him?.lat ?? null);
            const himLon = st.togetherMode?.active ? (st.profile?.him?.lon ?? null) : (st.profile?.him?.lon ?? null);
            const herLat = st.profile?.her?.lat ?? null;
            const herLon = st.profile?.her?.lon ?? null;
            const artLoadedSig = this.vistaPainter.getCacheSig ? this.vistaPainter.getCacheSig() : "";
            const curVistaSig = `${vcv.width}x${vcv.height}|${wMode}|${curtainsOpen}|${lp}|${rp}|${leftW?.fx}|${rightW?.fx}|${himCityName}|${herCityName}|${artLoadedSig}`;
            if (hasStars || hasWinFw || hasWinLanterns || hasPrecip || curVistaSig !== lastVistaSig || ts - lastVistaTs >= vistaCadence) {
              lastVistaSig = curVistaSig;
              lastVistaTs = ts;
              const vctx = vcv.getContext("2d");
              const vw = vcv.width;
              const vh = vcv.height;
              vctx.clearRect(0, 0, vw, vh);
              if (wMode === "him") {
                this.vistaPainter.drawPane(vctx, { x: 0, y: 0, w: vw, h: vh, cityKind: "shanghai", cityName: himCityName, lat: himLat, lon: himLon, paneId: "him", weather: st.twinWeather?.him, ts, curtainsOpen });
              } else if (wMode === "her") {
                this.vistaPainter.drawPane(vctx, { x: 0, y: 0, w: vw, h: vh, cityKind: "taiyuan", cityName: herCityName, lat: herLat, lon: herLon, paneId: "her", weather: st.twinWeather?.her, ts, curtainsOpen });
              } else if (typeof this.vistaPainter.drawTwinPanes === "function") {
                this.vistaPainter.drawTwinPanes(vctx, {
                  w: vw,
                  h: vh,
                  left: { cityKind: "shanghai", cityName: himCityName, lat: himLat, lon: himLon, paneId: "him", weather: st.twinWeather?.him },
                  right: { cityKind: "taiyuan", cityName: herCityName, lat: herLat, lon: herLon, paneId: "her", weather: st.twinWeather?.her },
                  ts,
                  curtainsOpen
                });
              } else {
                const half = Math.floor(vw / 2);
                this.vistaPainter.drawPane(vctx, { x: 0, y: 0, w: half, h: vh, cityKind: "shanghai", cityName: himCityName, lat: himLat, lon: himLon, paneId: "him", weather: st.twinWeather?.him, ts, curtainsOpen });
                this.vistaPainter.drawPane(vctx, { x: half, y: 0, w: vw - half, h: vh, cityKind: "taiyuan", cityName: herCityName, lat: herLat, lon: herLon, paneId: "her", weather: st.twinWeather?.her, ts, curtainsOpen });
              }
              // Draw shooting stars strictly on Layer 0 (behind opaque wall, window mullions & center wall pillar!)
              if (hasStars) {
                vctx.save();
                for (let i = this.shootingStars.length - 1; i >= 0; i--) {
                  const s = this.shootingStars[i];
                  s.t += 0.020 * dtScale;
                  const curX = s.sx + (s.ex - s.sx) * s.t;
                  const curY = s.sy + (s.ey - s.sy) * s.t - Math.sin(s.t * Math.PI) * 0.09;
                  const tailT = Math.max(0, s.t - 0.22);
                  const tailX = s.sx + (s.ex - s.sx) * tailT;
                  const tailY = s.sy + (s.ey - s.sy) * tailT - Math.sin(tailT * Math.PI) * 0.09;
                  const alpha = Math.max(0, Math.sin(Math.min(1, s.t) * Math.PI));
                  const grad = vctx.createLinearGradient(tailX * vw, tailY * vh, curX * vw, curY * vh);
                  grad.addColorStop(0, "rgba(255, 226, 146, 0)");
                  grad.addColorStop(1, `rgba(255, 246, 206, ${alpha.toFixed(2)})`);
                  vctx.strokeStyle = grad;
                  vctx.lineWidth = Math.max(2.2, vw * 0.0055);
                  vctx.lineCap = "round";
                  vctx.beginPath();
                  vctx.moveTo(tailX * vw, tailY * vh);
                  vctx.lineTo(curX * vw, curY * vh);
                  vctx.stroke();
                  vctx.fillStyle = `rgba(255, 252, 232, ${alpha.toFixed(2)})`;
                  vctx.beginPath();
                  vctx.arc(curX * vw, curY * vh, Math.max(2.4, vw * 0.0062), 0, Math.PI * 2);
                  vctx.fill();
                  if (s.t >= 1) {
                    this.shootingStars.splice(i, 1);
                    if (!this.shootingStars.length) lastVistaSig = "";
                  }
                }
                vctx.restore();
              }
              // Draw New Year Twin-City Sky Fireworks strictly on Layer 0 (behind opaque window mullions & curtains!)
              if (hasWinFw) {
                vctx.save();
                vctx.globalCompositeOperation = "lighter";
                for (let i = this.windowFireworks.length - 1; i >= 0; i--) {
                  const fw = this.windowFireworks[i];
                  fw.px = fw.x;
                  fw.py = fw.y;
                  fw.x += fw.vx * dtScale;
                  fw.y += fw.vy * dtScale;
                  fw.vx *= Math.pow(0.975, dtScale);
                  fw.vy = fw.vy * Math.pow(0.975, dtScale) + 0.00011 * dtScale;
                  fw.life -= fw.decay * dtScale;
                  if (fw.life <= 0) {
                    this.windowFireworks.splice(i, 1);
                    if (!this.windowFireworks.length) lastVistaSig = "";
                    continue;
                  }
                  const a = Math.max(0, Math.min(1, fw.life));
                  vctx.strokeStyle = `rgba(${fw.color}, ${(a * 0.68).toFixed(2)})`;
                  vctx.lineWidth = Math.max(1.2, fw.r * 0.9);
                  vctx.lineCap = "round";
                  vctx.beginPath();
                  vctx.moveTo(fw.px * vw, fw.py * vh);
                  vctx.lineTo(fw.x * vw, fw.y * vh);
                  vctx.stroke();
                  vctx.fillStyle = `rgba(${fw.color}, ${(a * 0.95).toFixed(2)})`;
                  vctx.beginPath();
                  vctx.arc(fw.x * vw, fw.y * vh, Math.max(1.2, fw.r * (0.55 + a * 0.55)), 0, Math.PI * 2);
                  vctx.fill();
                }
                vctx.restore();
              }
              // Draw Lantern Festival Kongming Sky Lanterns rising softly behind the twin arched window mullions!
              if (hasWinLanterns) {
                vctx.save();
                for (let i = this.windowLanterns.length - 1; i >= 0; i--) {
                  const lt = this.windowLanterns[i];
                  lt.y += lt.vy * dtScale;
                  lt.x += Math.sin(ts * lt.swayFreq + lt.phase) * lt.swayAmp * dtScale;
                  const fadeIn = Math.min(1, (0.86 - lt.y) / 0.14);
                  const fadeOut = Math.min(1, (lt.y - 0.04) / 0.14);
                  const a = Math.max(0, Math.min(1, fadeIn, fadeOut));
                  if (lt.y <= 0.04) {
                    this.windowLanterns.splice(i, 1);
                    if (!this.windowLanterns.length) lastVistaSig = "";
                    continue;
                  }
                  const lx = lt.x * vw;
                  const ly = lt.y * vh;
                  const r = Math.max(3.6, vw * 0.0115 * lt.size * (0.65 + lt.y * 0.45));
                  // Soft warm halo
                  const halo = vctx.createRadialGradient(lx, ly, r * 0.15, lx, ly, r * 3.1);
                  halo.addColorStop(0, `rgba(255, 198, 96, ${(a * 0.56).toFixed(2)})`);
                  halo.addColorStop(0.5, `rgba(246, 132, 54, ${(a * 0.22).toFixed(2)})`);
                  halo.addColorStop(1, "rgba(246, 132, 54, 0)");
                  vctx.fillStyle = halo;
                  vctx.beginPath();
                  vctx.arc(lx, ly, r * 3.1, 0, Math.PI * 2);
                  vctx.fill();
                  // Warm glowing paper lantern trapezoid/oval body
                  const bodyG = vctx.createLinearGradient(lx, ly - r, lx, ly + r);
                  bodyG.addColorStop(0, `rgba(255, 146, 56, ${(a * 0.92).toFixed(2)})`);
                  bodyG.addColorStop(0.65, `rgba(255, 206, 108, ${(a * 0.96).toFixed(2)})`);
                  bodyG.addColorStop(1, `rgba(255, 248, 214, ${(a * 0.98).toFixed(2)})`);
                  vctx.fillStyle = bodyG;
                  vctx.beginPath();
                  vctx.ellipse(lx, ly, r * 0.72, r * 0.96, 0, 0, Math.PI * 2);
                  vctx.fill();
                }
                vctx.restore();
              }
            }
          }
          const ctx = cv.getContext("2d");
          const w = cv.width, h = cv.height;
          ctx.clearRect(0, 0, w, h);

          // Live flickering hearth fire + breathing firelight inside the left limestone fireplace
          if (fireLit) {
            this.drawFireplaceFlames(ctx, w, h, ts);
          }

          for (const p of this.particles) {
            if (p.kind === "dust") {
              if (isNewYearFest || isSpringFest) {
                // Festive New Year & Spring Festival slow-drifting champagne-gold & crimson micro confetti shimmer!
                p.y += (0.00060 + (p.r % 0.6) * 0.00036) * dtScale;
                p.x += (Math.sin(ts * 0.0022 + p.phase) * 0.00045 + (breezeActive ? -0.002 : 0)) * dtScale;
                if (p.y > 0.90) { p.y = 0.06; p.x = 0.12 + Math.random() * 0.76; }
                if (p.x < 0.06) p.x = 0.94;
                if (p.x > 0.94) p.x = 0.06;
                const isRed = isSpringFest ? (Math.round(p.phase * 10) % 2 === 0) : (Math.round(p.phase * 10) % 3 === 0);
                const shimmer = 0.44 + 0.34 * Math.abs(Math.sin(ts * 0.004 + p.phase));
                ctx.save();
                ctx.translate(p.x * w, p.y * h);
                ctx.rotate(ts * 0.0018 + p.phase);
                ctx.fillStyle = isRed
                  ? `rgba(222, 58, 52, ${(shimmer * 0.84).toFixed(2)})`
                  : `rgba(255, 214, 118, ${(shimmer * 0.90).toFixed(2)})`;
                const cw = Math.max(2.2, p.r * 1.35);
                const ch = Math.max(1.5, p.r * 0.82);
                ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);
                ctx.restore();
                continue;
              }
              if (isLanternFest) {
                // Lantern Festival warm floating amber firefly/lantern glow motes drifting gently upward!
                p.y -= (0.00042 + (p.r % 0.5) * 0.00028) * dtScale;
                p.x += (Math.sin(ts * 0.0018 + p.phase) * 0.00038 + (breezeActive ? -0.002 : 0)) * dtScale;
                if (p.y < 0.08) { p.y = 0.88; p.x = 0.12 + Math.random() * 0.76; }
                if (p.x < 0.08) p.x = 0.92;
                if (p.x > 0.92) p.x = 0.08;
                const pulse = 0.42 + 0.40 * Math.abs(Math.sin(ts * 0.0032 + p.phase));
                const gx = p.x * w, gy = p.y * h;
                const rr = Math.max(2.6, p.r * 1.9);
                const gr = ctx.createRadialGradient(gx, gy, 0.2, gx, gy, rr);
                gr.addColorStop(0, `rgba(255, 232, 162, ${(pulse * 0.88).toFixed(2)})`);
                gr.addColorStop(0.5, `rgba(255, 168, 76, ${(pulse * 0.36).toFixed(2)})`);
                gr.addColorStop(1, "rgba(255, 152, 62, 0)");
                ctx.fillStyle = gr;
                ctx.beginPath();
                ctx.arc(gx, gy, rr, 0, Math.PI * 2);
                ctx.fill();
                continue;
              }
              const breezeDx = breezeActive ? -0.0022 : 0;
              const breezeDy = breezeActive ? Math.sin(ts * 0.006 + p.phase) * 0.0008 : 0;
              p.x += (p.vx + breezeDx) * dtScale; p.y += (p.vy + breezeDy) * dtScale;
              if (p.y < 0.14) p.y = 0.88;
              if (p.x < 0.15) p.x = 0.85;
              if (p.x > 0.85) p.x = 0.15;
              const isTog = Boolean(st.togetherMode?.active);
              ctx.fillStyle = isTog
                ? `rgba(255, 224, 166, ${(p.a * 0.72).toFixed(2)})`
                : `rgba(255, 232, 178, ${(p.a * 0.45).toFixed(2)})`;
              ctx.beginPath(); ctx.arc(p.x * w, p.y * h, isTog ? p.r * 0.92 : p.r * 0.75, 0, Math.PI * 2); ctx.fill();
            } else if (p.kind === "ember" && fireLit) {
              if (p.x < 0.080 || p.x > 0.128 || p.y < 0.62 || p.y > 0.84) {
                p.x = 0.088 + Math.random() * 0.032;
                p.y = 0.80 + Math.random() * 0.035;
              }
              p.y -= (0.0014 + (p.r % 0.8) * 0.0005) * dtScale;
              p.x += Math.sin(ts * 0.005 + p.y * 52) * 0.00035 * dtScale;
              const life = Math.max(0, Math.min(1, (p.y - 0.62) / 0.21));
              ctx.save();
              ctx.globalCompositeOperation = "lighter";
              ctx.fillStyle = `rgba(255, ${Math.round(148 + life * 90)}, ${Math.round(48 + life * 60)}, ${(life * 0.88).toFixed(2)})`;
              ctx.beginPath(); ctx.arc(p.x * w, p.y * h, Math.max(0.9, p.r * 0.62 * (0.45 + life * 0.6)), 0, Math.PI * 2); ctx.fill();
              ctx.restore();
            }
          }

          for (let i = this.clinkSparks.length - 1; i >= 0; i--) {
            const sp = this.clinkSparks[i];
            sp.x += sp.vx * dtScale; sp.y += sp.vy * dtScale; sp.vy += 0.00012 * dtScale; sp.life -= 0.024 * dtScale;
            ctx.fillStyle = `rgba(${sp.color || "255, 214, 118"}, ${Math.max(0, sp.life).toFixed(2)})`;
            ctx.beginPath(); ctx.arc(sp.x * w, sp.y * h, sp.r || 2.8, 0, Math.PI * 2); ctx.fill();
            if (sp.life <= 0) this.clinkSparks.splice(i, 1);
          }
        }
        this.fxRaf = requestAnimationFrame(tick);
      };
      this.fxRaf = requestAnimationFrame(tick);
    }

    /* ==================== 8. INTERACTIVE MODALS (ALL MOBILE BOTTOM-SHEET READY) ==================== */
    openWindowModal() {
      const renderBody = () => {
        const st = this.host.getState();
        const prefs = st.cottageV2?.prefs || { curtainsOpen: true, windowMode: "split" };
        const himCity = st.profile?.him?.city || "上海";
        const herCity = st.profile?.her?.city || "太原";
        document.getElementById("wn-simple-title").textContent = "双城拱窗与亚麻纱帘";
        const body = document.getElementById("wn-simple-body");
        body.innerHTML = `
          <div class="wn-form-stack">
            <div class="wn-ctrl-row">
              <span>窗外双城景致模式</span>
              <div class="wn-pill-choices">
                <button type="button" class="${prefs.windowMode === "split" ? "is-active" : ""}" data-wmode="split">左${esc(himCity)} · 右${esc(herCity)}分屏窗</button>
                <button type="button" class="${prefs.windowMode === "him" ? "is-active" : ""}" data-wmode="him">全窗看${esc(himCity)}</button>
                <button type="button" class="${prefs.windowMode === "her" ? "is-active" : ""}" data-wmode="her">全窗看${esc(herCity)}</button>
              </div>
            </div>
            <div class="wn-visit-banner">
              <div>
                <strong style="font-family:var(--font-serif);">🪟 纱帘：${prefs.curtainsOpen ? "已拉开" : "已拉合"}</strong>
              </div>
              <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-curtain-toggle-btn">${prefs.curtainsOpen ? "拉合" : "拉开"}</button>
            </div>
          </div>
        `;
        body.querySelectorAll("[data-wmode]").forEach((b) => {
          b.addEventListener("click", async () => {
            const res = await this.host.apiFetch("/home/prefs", { method: "PUT", body: JSON.stringify({ windowMode: b.dataset.wmode }) });
            if (res.ok && res.data?.cottageV2) {
              st.cottageV2 = res.data.cottageV2;
              this.syncState(false);
              renderBody();
              this.host.showToast("🪟 窗外景致已切换 ✦");
            }
          });
        });
        body.querySelector("#wn-curtain-toggle-btn")?.addEventListener("click", async () => {
          CD.CottageAudio.playFoley("curtain");
          const res = await this.host.apiFetch("/home/prefs", { method: "PUT", body: JSON.stringify({ curtainsOpen: !prefs.curtainsOpen }) });
          if (res.ok && res.data?.cottageV2) {
            st.cottageV2 = res.data.cottageV2;
            this.syncState(false);
            renderBody();
            this.host.showToast(res.data.cottageV2.prefs.curtainsOpen ? "☀ 已拉开亚麻纱帘，迎接双城天光" : "🌙 已轻轻拉上纱帘");
          }
        });
      };
      renderBody();
      this.host.openModal("wn-simple-modal");
    }

    openCottageMoreModal() {
      const soundOn = CD.CottageAudio.hasActiveSound();
      document.getElementById("wn-simple-title").textContent = "小屋玩法";
      const body = document.getElementById("wn-simple-body");
      body.innerHTML = `
        <div class="wn-sheet-grid">
          <button type="button" class="wn-sheet-tile" data-cm="pets"><span>🐾</span><strong>宠窝换装</strong></button>
          <button type="button" class="wn-sheet-tile" data-cm="decor"><span>🏡</span><strong>软装工坊</strong></button>
          <button type="button" class="wn-sheet-tile" data-cm="visit"><span>🚄</span><strong>跨城串门</strong></button>
          <button type="button" class="wn-sheet-tile" data-cm="lamp"><span>🕯</span><strong>晚安灯</strong></button>
          <button type="button" class="wn-sheet-tile${soundOn ? " is-active" : ""}" data-cm="mixer"><span>♫</span><strong>${soundOn ? "白噪音·播" : "白噪音"}</strong></button>
          <button type="button" class="wn-sheet-tile" data-cm="snapshot"><span>📷</span><strong>拍立得</strong></button>
          <button type="button" class="wn-sheet-tile" data-cm="fortune"><span>🎋</span><strong>幸运签</strong></button>
          <button type="button" class="wn-sheet-tile" data-cm="notes"><span>📌</span><strong>便利贴</strong></button>
        </div>
      `;
      body.querySelectorAll("[data-cm]").forEach((b) => {
        b.addEventListener("click", () => {
          const act = b.dataset.cm;
          if (act === "pets") this.openPetsModal("profile");
          else if (act === "decor") this.openDecorModal("wallpaper");
          else if (act === "visit") this.openPetsModal("visit");
          else if (act === "lamp") this.toggleLamp();
          else if (act === "mixer") this.openMixerModal();
          else if (act === "snapshot") this.openSnapshotModal();
          else if (act === "diary") this.openDiaryModal();
          else if (act === "fortune") this.openFortuneModal();
          else if (act === "notes") this.openNotesModal();
        });
      });
      this.host.openModal("wn-simple-modal");
    }

    openCupsModal() {
      const initSt = this.host.getState?.() || {};
      const initPc = computePeriodCareState(initSt.cottageV2?.prefs?.periodCare);

      const todayStr = getBeijingDateStr(0);
      let calYear = Number(todayStr.slice(0, 4));
      let calMonth = Number(todayStr.slice(5, 7)); // 1..12
      let calSlideDir = ""; // "" | "prev" | "next"
      let suppressNextDayClickUntil = 0;
      let selectedDay = todayStr;
      let editMode = false;
      let editDaySet = new Set();
      let showFeelDrawer = Boolean(initPc.sosActive);
      let showHistory = false;
      let pcBusy = false;

      const todayLog = initPc.dailyLogs?.[todayStr] || {};
      let draftPain = Number(todayLog.pain || 2) || 2;
      let draftSymptoms = new Set(Array.isArray(todayLog.symptoms) ? todayLog.symptoms : []);
      let draftNote = String(todayLog.note || "");
      let draftAlsoCramp = !initPc.isOnPeriod && !initPc.activeCramp;
      let draftHimReply = "";

      const getCareChkState = (cycleKey) => {
        try {
          const parsed = JSON.parse(localStorage.getItem(CARE_CHK_STORAGE_KEY) || "{}");
          return parsed && parsed.key === cycleKey && parsed.done ? parsed.done : {};
        } catch { return {}; }
      };
      const toggleCareChk = (cycleKey, itemId) => {
        const cur = getCareChkState(cycleKey);
        cur[itemId] = !cur[itemId];
        try { localStorage.setItem(CARE_CHK_STORAGE_KEY, JSON.stringify({ key: cycleKey, done: cur })); } catch {}
      };

      const sendPeriodAction = async (payload, btnEl = null, busyText = "保存中…") => {
        if (pcBusy) return null;
        pcBusy = true;
        const origTxt = btnEl?.textContent || "";
        if (btnEl) {
          btnEl.disabled = true;
          btnEl.textContent = busyText;
        }
        try {
          const res = await this.host.apiFetch("/home/prefs", {
            method: "PUT",
            body: JSON.stringify({ periodCare: payload })
          });
          if (res.ok && res.data?.cottageV2) {
            const curSt = this.host.getState?.() || {};
            curSt.cottageV2 = res.data.cottageV2;
            this.syncCupsVisual();
            this.syncState(false);
            if (typeof this.host.refreshCareTip === "function") this.host.refreshCareTip();
            return res.data;
          }
          this.host.showToast(res?.data?.error || `保存失败（${res?.status || "网络波动"}），请重试`, 2800);
          return null;
        } catch {
          this.host.showToast("网络开小差了，请稍后再试", 2600);
          return null;
        } finally {
          pcBusy = false;
          if (btnEl && btnEl.isConnected) {
            btnEl.disabled = false;
            btnEl.textContent = origTxt;
          }
        }
      };

      const renderCalendarGrid = (pcState) => {
        const firstDow = new Date(Date.UTC(calYear, calMonth - 1, 1)).getUTCDay();
        const daysInMonth = new Date(Date.UTC(calYear, calMonth, 0)).getUTCDate();
        const periodSet = editMode
          ? editDaySet
          : expandCyclesToDaySet(pcState.cycles, pcState.today, pcState.periodLength);
        const crampSet = new Set((pcState.crampLogs || []).map((x) => x.date));
        const predSet = new Set();
        const day9Iso = pcState.predictedStart || "";
        if (!editMode && day9Iso) {
          for (let i = 0; i < pcState.periodLength; i++) {
            const dIso = addDaysIso(day9Iso, i);
            if (!periodSet.has(dIso)) predSet.add(dIso);
          }
        }
        const ask26Iso = !editMode && !pcState.activeCramp && pcState.day26Date && !periodSet.has(pcState.day26Date) ? pcState.day26Date : "";
        const cells = [];
        for (let i = 0; i < firstDow; i++) cells.push(`<span class="wn-pc-cell is-pad"></span>`);
        for (let day = 1; day <= daysInMonth; day++) {
          const iso = `${calYear}-${String(calMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const prevIso = addDaysIso(iso, -1);
          const nextIso = addDaysIso(iso, 1);
          const cls = ["wn-pc-cell"];
          if (editMode) cls.push("is-edit");
          let subTag = "";
          if (iso === pcState.today) cls.push("is-today");
          if (periodSet.has(iso)) {
            const hasPrev = periodSet.has(prevIso) && (firstDow + day - 1) % 7 !== 0;
            const hasNext = periodSet.has(nextIso) && (firstDow + day) % 7 !== 0;
            cls.push("is-period");
            if (hasPrev && hasNext) cls.push("is-ribbon-mid");
            else if (hasPrev) cls.push("is-ribbon-end");
            else if (hasNext) cls.push("is-ribbon-start");
            const isRangeStart = !periodSet.has(prevIso);
            const isRangeEnd = !periodSet.has(nextIso);
            subTag = isRangeStart && isRangeEnd ? "姨妈" : isRangeStart ? "开始" : isRangeEnd ? "结束" : "经期";
          } else if (!editMode && crampSet.has(iso)) {
            cls.push("is-cramp");
            subTag = "疼";
          } else if (!editMode && predSet.has(iso)) {
            const hasPrevP = predSet.has(prevIso) && (firstDow + day - 1) % 7 !== 0;
            const hasNextP = predSet.has(nextIso) && (firstDow + day) % 7 !== 0;
            cls.push("is-predicted");
            if (hasPrevP && hasNextP) cls.push("is-ribbon-mid");
            else if (hasPrevP) cls.push("is-ribbon-end");
            else if (hasNextP) cls.push("is-ribbon-start");
            if (iso === day9Iso) {
              cls.push("is-day9");
              subTag = "第9天";
            } else {
              subTag = "预计";
            }
          } else if (iso === ask26Iso) {
            cls.push("is-ask26");
            subTag = "26天";
          }
          if (!editMode && pcState.dailyLogs?.[iso]) cls.push("has-log");
          if (!editMode && iso === selectedDay) cls.push("is-selected");
          cells.push(
            `<button type="button" class="${cls.join(" ")}" data-pc-day="${iso}">
               <span class="wn-pc-dnum">${day}</span>
               ${editMode ? `<em class="wn-pc-chkdot">${periodSet.has(iso) ? "✓" : ""}</em>` : subTag ? `<em class="wn-pc-dtag">${subTag}</em>` : ""}
             </button>`
          );
        }
        return cells.join("");
      };

      const renderBody = () => {
        const st = this.host.getState?.() || {};
        const myRole = st.viewer?.role || "him";
        const isHer = myRole === "her";
        const himName = st.profile?.him?.name || "振国";
        const herName = st.profile?.her?.name || "娜娜";
        const pcState = computePeriodCareState(st.cottageV2?.prefs?.periodCare);
        const curPeriodDaySet = expandCyclesToDaySet(pcState.cycles, pcState.today, pcState.periodLength);

        document.getElementById("wn-simple-title").textContent = "🌸 暖茶经期日历";
        const body = document.getElementById("wn-simple-body");
        if (!body) return;

        let heroTag = "肚子疼第 9 天规律";
        let heroTitle = isHer
          ? "点月历右上角「标记经期」可补记过往经期，或记下肚子疼日 ♡"
          : `点「标记经期」可直接在月历上点选${herName}的经期日期`;
        let heroSub = "无固定周期 · 上次经期第 26 天提醒问是否肚子疼 · 肚子疼第 9 天来姨妈";
        let progressHtml = "";

        if (pcState.isOnPeriod) {
          heroTag = `经期第 ${pcState.periodDay} 天`;
          heroTitle = isHer
            ? "这几天好好歇着，保暖多喝热乎乎的水 ♡"
            : `${herName}正在经期第 ${pcState.periodDay} 天 · 多陪陪多哄哄她`;
          const endTxt = pcState.activeCycle.endDate && pcState.activeCycle.endDate !== pcState.activeCycle.startDate
            ? `–${formatShortCnDate(pcState.activeCycle.endDate)}`
            : "";
          heroSub = `本次 ${formatShortCnDate(pcState.activeCycle.startDate)}${endTxt}`;
        } else if (pcState.activeCramp) {
          const dIdx = pcState.crampDayIndex;
          const dLeft = pcState.daysUntilNext;
          heroTag = dIdx <= 9 ? `肚子疼第 ${dIdx} / 9 天` : `已过第 9 天（第 ${dIdx} 天）`;
          if (dLeft > 0) {
            heroTitle = isHer
              ? `预计 ${formatShortCnDate(pcState.predictedStart)}（第 9 天）来姨妈 · 还有 ${dLeft} 天`
              : `${herName} ${formatShortCnDate(pcState.activeCramp.date)} 肚子疼 · 还有 ${dLeft} 天到第 9 天`;
          } else if (dLeft === 0) {
            heroTitle = isHer
              ? "今天就是第 9 天啦 · 注意保暖，来了直接在日历标一下 ♡"
              : `今天就是第 9 天啦 · 随时准备照顾${herName}`;
          } else {
            heroTitle = isHer
              ? "预计就在这两天啦 · 注意休息别着凉 ♡"
              : `${herName}预计就在这两天，多留意她的状态`;
          }
          heroSub = `${formatShortCnDate(pcState.activeCramp.date)} 肚子疼 → 第 9 天 ${formatShortCnDate(pcState.predictedStart)}`;
          const filledSteps = Math.max(1, Math.min(9, dIdx));
          progressHtml = `
            <div class="wn-pc-steps" aria-label="第 ${filledSteps} / 9 天进度">
              ${Array.from({ length: 9 }, (_, i) => {
                const n = i + 1;
                const cls = ["wn-pc-step"];
                if (n < filledSteps) cls.push("is-done");
                else if (n === filledSteps) cls.push("is-now");
                if (n === 9) cls.push("is-target");
                return `<span class="${cls.join(" ")}">${n === 9 ? "9" : ""}</span>`;
              }).join("")}
            </div>
          `;
        } else if (pcState.lastAnchorDate) {
          heroTag = `距上次经期第 ${pcState.dayFromLastPeriod} 天`;
          const d26Left = pcState.day26Date ? diffDaysIso(pcState.today, pcState.day26Date) : null;
          const latestC = pcState.latest;
          const latestSpan = latestC && latestC.endDate
            ? `${formatShortCnDate(latestC.startDate)}–${formatShortCnDate(latestC.endDate)}（${(diffDaysIso(latestC.startDate, latestC.endDate) || 0) + 1}天）`
            : formatShortCnDate(pcState.lastAnchorDate);
          heroTitle = isHer
            ? (d26Left !== null && d26Left > 0
                ? `第 26 天（${formatShortCnDate(pcState.day26Date)}）会轻轻问你肚子疼没 ♡`
                : "已到第 26 天，如果开始肚子疼了点下方自动标第 9 天 ♡")
            : (d26Left !== null && d26Left > 0
                ? `第 26 天（${formatShortCnDate(pcState.day26Date)}）将自动提醒${herName}是否肚子疼`
                : `已到第 ${pcState.dayFromLastPeriod} 天，已提醒${herName}留意是否肚子疼`);
          heroSub = `上次经期 ${latestSpan} · 第 26 天 ${formatShortCnDate(pcState.day26Date)}`;
        }

        const symLabelMap = Object.fromEntries(PERIOD_SYMPTOMS.map((s) => [s.id, s.label]));
        const sosTimeStr = pcState.sos?.at
          ? new Date(Date.parse(pcState.sos.at) + 8 * 3600000).toISOString().slice(11, 16)
          : "";
        const isCurrentMonth = calYear === Number(todayStr.slice(0, 4)) && calMonth === Number(todayStr.slice(5, 7));
        const selectedLog = selectedDay ? pcState.dailyLogs?.[selectedDay] : null;
        const selectedIsPeriod = Boolean(selectedDay && curPeriodDaySet.has(selectedDay));
        const selectedIsCramp = Boolean(selectedDay && (pcState.crampLogs || []).some((x) => x.date === selectedDay));
        const careChkKey = pcState.activeCycle?.startDate || pcState.activeCramp?.date || pcState.today.slice(0, 7);
        const careChkDone = getCareChkState(careChkKey);
        const showHimChecklist = !isHer && (pcState.sosActive || pcState.prePeriodAlert || pcState.isOnPeriod);

        body.innerHTML = `
          <div class="wn-pc-wrap">
            ${
              isHer && pcState.monthlyCrampAsk
                ? `<div class="wn-pc-ask-card">
                     <div class="wn-pc-ask-head">
                       <strong>🌷 距上次经期第 ${pcState.dayFromLastPeriod} 天啦 · 肚子疼了吗？</strong>
                       <span>第 26 天提醒</span>
                     </div>
                     <p>上次经期是 ${esc(formatShortCnDate(pcState.lastAnchorDate))}，如果这两天肚子隐隐作痛，点一下记下来，我帮你标好第 9 天姨妈期～</p>
                     <div class="wn-pc-ask-acts">
                       <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-pc-ask-yes">🌷 今天肚子疼（标第9天）</button>
                       <button type="button" class="wn-pc-mini-btn" id="wn-pc-ask-no">还没疼</button>
                     </div>
                   </div>`
                : ""
            }

            ${
              !isHer && pcState.sosActive
                ? `<div class="wn-pc-alert is-sos">
                     <div class="wn-pc-alert-head">
                       <strong>❤️‍🩹 ${esc(herName)}刚刚说肚子不舒服</strong>
                       ${sosTimeStr ? `<span>${esc(sosTimeStr)}</span>` : ""}
                     </div>
                     <p class="wn-pc-alert-meta">
                       体感：${esc(PERIOD_PAIN_LABELS[pcState.sos?.pain || 2] || "有点疼")}${(pcState.sos?.symptoms || []).length ? ` · ${pcState.sos.symptoms.map((s) => esc(symLabelMap[s] || s)).join(" / ")}` : ""}
                     </p>
                     ${pcState.sos?.note ? `<blockquote class="wn-pc-quote">“${esc(pcState.sos.note)}”</blockquote>` : ""}
                     <div class="wn-pc-reply-box">
                       <div class="wn-pc-quick-chips">
                         ${HIM_QUICK_REPLIES.map((txt, i) => `<button type="button" class="wn-pc-qchip" data-pc-qreply="${i}">${esc(txt.slice(0, 14))}…</button>`).join("")}
                       </div>
                       <div class="wn-pc-reply-row">
                         <input id="wn-pc-him-reply-in" class="wn-rug-inp" type="text" maxlength="120" value="${esc(draftHimReply)}" placeholder="回她一句真心话（同步发到她手机）…">
                         <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-pc-him-reply-send">💌 安抚她</button>
                       </div>
                     </div>
                   </div>`
                : !isHer && pcState.prePeriodAlert
                  ? `<div class="wn-pc-alert is-pre">
                       <div class="wn-pc-alert-head">
                         <strong>🤫 静默温柔预警</strong>
                         <span>仅你可见</span>
                       </div>
                       <p class="wn-pc-alert-meta">
                         ${esc(herName)} ${esc(formatShortCnDate(pcState.activeCramp.date))} 肚子疼，${pcState.daysUntilNext > 0 ? `<strong>还有 ${pcState.daysUntilNext} 天就是第 9 天</strong>` : "<strong>就在这两天（第 9 天）</strong>"}。这两天别讲大道理、别惹生气，多哄哄她～
                       </p>
                     </div>`
                  : ""
            }

            ${
              isHer && pcState.sosRespondedFresh && pcState.sos?.responseText
                ? `<div class="wn-pc-warm-reply">
                     <div class="wn-pc-warm-ico">💌</div>
                     <div class="wn-pc-warm-copy">
                       <strong>${esc(himName)}的贴心回应</strong>
                       <p>“${esc(pcState.sos.responseText)}”</p>
                     </div>
                   </div>`
                : ""
            }

            <div class="wn-pc-hero${pcState.isOnPeriod ? " is-period" : ""}${pcState.sosActive ? " is-sos" : ""}">
              <div class="wn-pc-hero-top">
                <span class="wn-pc-pill">${esc(heroTag)}</span>
              </div>
              <strong class="wn-pc-hero-title">${esc(heroTitle)}</strong>
              <p class="wn-pc-hero-sub">${esc(heroSub)}</p>
              ${progressHtml}
            </div>

            <!-- APPLE-HEALTH / FLO STYLE INTERACTIVE CALENDAR (FRONT & CENTER!) -->
            <div class="wn-pc-cal-card${editMode ? " is-editing" : ""}">
              <div class="wn-pc-cal-head">
                <div class="wn-pc-cal-nav-grp">
                  <button type="button" class="wn-pc-cal-nav" id="wn-pc-cal-prev" aria-label="上个月">‹</button>
                  <strong>${calYear}年 ${calMonth}月</strong>
                  <button type="button" class="wn-pc-cal-nav" id="wn-pc-cal-next" aria-label="下个月">›</button>
                  ${!isCurrentMonth ? `<button type="button" class="wn-pc-mini-btn" id="wn-pc-cal-today">今</button>` : ""}
                </div>
                ${
                  editMode
                    ? `<button type="button" class="wn-pc-mini-btn" id="wn-pc-edit-cancel">取消</button>`
                    : `<button type="button" class="wn-pc-edit-pill" id="wn-pc-edit-enter">✏️ 标记经期</button>`
                }
              </div>

              ${
                editMode
                  ? `<div class="wn-pc-edit-hint">
                       <span>直接点击日期勾选 / 取消经期（左右滑动日历可切换月份）</span>
                     </div>`
                  : ""
              }

              <div class="wn-pc-cal-stage" id="wn-pc-cal-stage">
                <div class="wn-pc-cal-wk"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
                <div class="wn-pc-cal-grid${calSlideDir ? ` is-slide-${calSlideDir}` : ""}" id="wn-pc-cal-grid">${renderCalendarGrid(pcState)}</div>
              </div>

              ${
                editMode
                  ? `<div class="wn-pc-edit-bar">
                       <span>已勾选 <strong>${editDaySet.size}</strong> 天经期</span>
                       <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-pc-edit-save">✓ 保存标记</button>
                     </div>`
                  : `<div class="wn-pc-cal-legend">
                       <span><i class="dot-period"></i>已记经期</span>
                       <span><i class="dot-cramp"></i>肚子疼日</span>
                       <span><i class="dot-pred"></i>第9天姨妈期</span>
                       <span><i class="dot-ask26"></i>第26天问询</span>
                     </div>
                     ${
                       selectedDay
                         ? `<div class="wn-pc-day-bar">
                              <div class="wn-pc-day-info">
                                <strong>${esc(formatShortCnDate(selectedDay))}${selectedIsPeriod ? " · 经期" : selectedIsCramp ? " · 肚子疼日" : ""}</strong>
                                <span>${
                                  selectedLog
                                    ? `${PERIOD_PAIN_LABELS[selectedLog.pain || 0]}${(selectedLog.symptoms || []).length ? ` · ${selectedLog.symptoms.map((s) => symLabelMap[s] || s).join("/")}` : ""}${selectedLog.note ? ` · “${selectedLog.note}”` : ""}`
                                    : "轻点右侧一键标记或取消"
                                }</span>
                              </div>
                              <div class="wn-pc-day-acts">
                                <button type="button" class="wn-pc-mini-btn${selectedIsPeriod ? " is-on-p" : ""}" id="wn-pc-day-toggle-period">${selectedIsPeriod ? "取消经期" : "🌸 标经期"}</button>
                                <button type="button" class="wn-pc-mini-btn${selectedIsCramp ? " is-on-c" : ""}" id="wn-pc-day-toggle-cramp">${selectedIsCramp ? "取消疼日" : "🌷 标肚子疼"}</button>
                              </div>
                            </div>`
                         : ""
                     }`
              }
            </div>

            ${
              isHer && !editMode
                ? `<div class="wn-pc-her-box">
                     <div class="wn-pc-primary-row">
                       ${
                         pcState.isOnPeriod
                           ? `<button type="button" class="wn-btn-primary wn-btn-sm wn-pc-main-btn" id="wn-pc-end-today">✨ 今天结束了</button>`
                           : `<button type="button" class="wn-btn-primary wn-btn-sm wn-pc-main-btn" id="wn-pc-start-today">🌸 今天姨妈来了</button>
                              <button type="button" class="wn-pc-mini-btn wn-pc-cramp-btn" id="wn-pc-mark-cramp-today">🌷 标今天肚子疼</button>`
                       }
                       ${
                         pcState.sosActive
                           ? `<button type="button" class="wn-pc-sos-btn is-lit" id="wn-pc-sos-off">❤️‍🩹 已亮红光 · 好多啦</button>`
                           : `<button type="button" class="wn-pc-sos-btn" id="wn-pc-feel-toggle">❤️‍🩹 肚子不舒服</button>`
                       }
                     </div>

                     ${
                       showFeelDrawer
                         ? `<div class="wn-pc-feel-card">
                              <div class="wn-pc-sec-head">
                                <span>今日体感 & 告诉${esc(himName)}</span>
                                <div class="wn-pc-pain-seg">
                                  ${[1, 2, 3]
                                    .map((lvl) => `<button type="button" class="wn-pc-pain-btn${draftPain === lvl ? " is-active" : ""}" data-pc-pain="${lvl}">${PERIOD_PAIN_LABELS[lvl]}</button>`)
                                    .join("")}
                                </div>
                              </div>
                              <div class="wn-pc-sym-grid">
                                ${PERIOD_SYMPTOMS.map(
                                  (s) => `<button type="button" class="wn-pc-sym-chip${draftSymptoms.has(s.id) ? " is-active" : ""}" data-pc-sym="${s.id}">${s.label}</button>`
                                ).join("")}
                              </div>
                              <input id="wn-pc-note-in" class="wn-rug-inp" type="text" maxlength="120" value="${esc(draftNote)}" placeholder="想对${esc(himName)}说的话（选填，如：晚上想听你声音…）">
                              ${
                                !pcState.isOnPeriod && !pcState.activeCramp && !pcState.sosActive
                                  ? `<label class="wn-pc-chk-row">
                                       <input id="wn-pc-also-cramp" type="checkbox"${draftAlsoCramp ? " checked" : ""}>
                                       <span>同时记今天为「肚子疼日」（自动标第 9 天姨妈期）</span>
                                     </label>`
                                  : ""
                              }
                              <div class="wn-pc-sos-acts">
                                <button type="button" class="wn-ghost-btn wn-btn-sm" id="wn-pc-save-log">只记体感</button>
                                <button type="button" class="wn-pc-sos-btn" id="wn-pc-sos-on">❤️‍🩹 点亮${esc(himName)}的暖红茶杯</button>
                              </div>
                            </div>`
                         : ""
                     }
                   </div>`
                : ""
            }

            ${
              showHimChecklist && !editMode
                ? `<div class="wn-pc-chk-card">
                     <div class="wn-pc-sec-head"><span>💛 这几天的贴心小事（仅你可见）</span></div>
                     <div class="wn-pc-chk-list">
                       ${HIM_CARE_CHECKLIST.map(
                         (item) => `<label class="wn-pc-chk-item${careChkDone[item.id] ? " is-done" : ""}">
                           <input type="checkbox" data-pc-hchk="${item.id}"${careChkDone[item.id] ? " checked" : ""}>
                           <span>${esc(item.text)}</span>
                         </label>`
                       ).join("")}
                     </div>
                   </div>`
                : ""
            }

            ${
              !editMode && (pcState.cycles.length || pcState.crampLogs.length)
                ? `<div class="wn-pc-foot-bar">
                     <button type="button" class="wn-pc-mini-btn" id="wn-pc-hist-toggle">
                       ${showHistory ? "收起历史记录 ▴" : `历史记录（${pcState.cycles.length}次经期 · ${pcState.crampLogs.length}次肚子疼）▾`}
                     </button>
                   </div>`
                : ""
            }
            ${
              !editMode && showHistory
                ? `<div class="wn-pc-hist-box">
                     ${pcState.cycles
                       .slice(0, 10)
                       .map((c) => {
                         const days = c.endDate ? (diffDaysIso(c.startDate, c.endDate) || 0) + 1 : 0;
                         return `<div class="wn-pc-hist-row">
                           <span>🌸 ${esc(c.startDate)}${c.endDate ? ` 至 ${esc(c.endDate)}（${days}天）` : "（进行中）"}</span>
                           <button type="button" class="wn-pc-mini-btn is-del" data-pc-del-cyc="${esc(c.id)}">删除</button>
                         </div>`;
                       })
                       .join("")}
                     ${pcState.crampLogs
                       .slice(0, 8)
                       .map(
                         (x) => `<div class="wn-pc-hist-row">
                           <span>🌷 ${esc(x.date)} 肚子疼 → 第9天 ${esc(formatShortCnDate(addDaysIso(x.date, 8)))}</span>
                           <button type="button" class="wn-pc-mini-btn is-del" data-pc-del-cramp="${esc(x.id)}">删除</button>
                         </div>`
                       )
                       .join("")}
                   </div>`
                : ""
            }
          </div>
        `;

        // Consume one-shot directional slide animation flag
        calSlideDir = "";

        const stepCalendarMonth = (delta) => {
          if (!delta) return;
          calMonth += delta;
          if (calMonth < 1) { calMonth = 12; calYear -= 1; }
          else if (calMonth > 12) { calMonth = 1; calYear += 1; }
          calSlideDir = delta > 0 ? "next" : "prev";
          if (navigator.vibrate) try { navigator.vibrate(10); } catch {}
          renderBody();
        };

        // Calendar navigation, axis-locked horizontal swipe & Apple-Health Edit Mode
        body.querySelector("#wn-pc-cal-prev")?.addEventListener("click", () => stepCalendarMonth(-1));
        body.querySelector("#wn-pc-cal-next")?.addEventListener("click", () => stepCalendarMonth(1));
        body.querySelector("#wn-pc-cal-today")?.addEventListener("click", () => {
          const curY = Number(todayStr.slice(0, 4));
          const curM = Number(todayStr.slice(5, 7));
          const curVal = calYear * 12 + calMonth;
          const tgtVal = curY * 12 + curM;
          calSlideDir = tgtVal > curVal ? "next" : tgtVal < curVal ? "prev" : "";
          calYear = curY;
          calMonth = curM;
          selectedDay = todayStr;
          renderBody();
        });

        // Axis-locked horizontal swipe on calendar stage (swipe left -> next month, swipe right -> prev month)
        const calStage = body.querySelector("#wn-pc-cal-stage");
        const calGridEl = body.querySelector("#wn-pc-cal-grid");
        if (calStage && calGridEl) {
          let dragActive = false;
          let dragAxis = "";
          let dragPid = null;
          let startX = 0;
          let startY = 0;
          let startTs = 0;
          let curDx = 0;

          const finishSwipe = (cancelled = false) => {
            if (!dragActive) return;
            dragActive = false;
            if (dragPid !== null) {
              try { calStage.releasePointerCapture(dragPid); } catch {}
              dragPid = null;
            }
            if (dragAxis !== "x") {
              dragAxis = "";
              return;
            }
            suppressNextDayClickUntil = Date.now() + 220;
            const dt = Math.max(16, performance.now() - startTs);
            const vx = curDx / dt;
            const shouldStep = !cancelled && (Math.abs(curDx) >= 42 || (Math.abs(vx) >= 0.32 && Math.abs(curDx) >= 18));
            dragAxis = "";
            if (shouldStep) {
              stepCalendarMonth(curDx < 0 ? 1 : -1);
            } else {
              calGridEl.style.transition = "transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease";
              calGridEl.style.transform = "translate3d(0, 0, 0)";
              calGridEl.style.opacity = "1";
            }
          };

          calStage.addEventListener("pointerdown", (ev) => {
            if (ev.pointerType === "mouse" && ev.button !== 0) return;
            dragActive = true;
            dragAxis = "";
            dragPid = ev.pointerId;
            startX = ev.clientX;
            startY = ev.clientY;
            startTs = performance.now();
            curDx = 0;
          });
          calStage.addEventListener("pointermove", (ev) => {
            if (!dragActive || (dragPid !== null && ev.pointerId !== dragPid)) return;
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;
            if (!dragAxis) {
              if (Math.hypot(dx, dy) < 8) return;
              if (Math.abs(dx) > Math.abs(dy) * 1.15) {
                dragAxis = "x";
                try { calStage.setPointerCapture(ev.pointerId); } catch {}
                calGridEl.style.transition = "none";
                calGridEl.classList.remove("is-slide-next", "is-slide-prev");
              } else {
                dragAxis = "y";
                dragActive = false;
                return;
              }
            }
            if (dragAxis === "x") {
              ev.preventDefault();
              curDx = dx;
              const tx = Math.max(-96, Math.min(96, dx * 0.48));
              const op = Math.max(0.55, 1 - Math.abs(tx) / 220);
              calGridEl.style.transform = `translate3d(${tx.toFixed(1)}px, 0, 0)`;
              calGridEl.style.opacity = op.toFixed(3);
            }
          });
          calStage.addEventListener("pointerup", () => finishSwipe(false));
          calStage.addEventListener("pointercancel", () => finishSwipe(true));
        }
        body.querySelector("#wn-pc-edit-enter")?.addEventListener("click", () => {
          editMode = true;
          editDaySet = expandCyclesToDaySet(pcState.cycles, pcState.today, pcState.periodLength);
          renderBody();
        });
        body.querySelector("#wn-pc-edit-cancel")?.addEventListener("click", () => {
          editMode = false;
          renderBody();
        });
        body.querySelector("#wn-pc-edit-save")?.addEventListener("click", async (ev) => {
          const collapsed = collapseDaySetToCycles(editDaySet);
          const ok = await sendPeriodAction({ action: "set_cycles", cycles: collapsed }, ev.currentTarget, "保存中…");
          if (ok) {
            editMode = false;
            const latestNew = collapsed[0];
            const msg = latestNew
              ? `🌸 已保存经期标记（最近 ${formatShortCnDate(latestNew.startDate)}–${formatShortCnDate(latestNew.endDate)}）· 将在第 26 天（${formatShortCnDate(addDaysIso(latestNew.startDate, 25))}）提醒娜娜`
              : "已清空经期日历标记";
            CD.CottageAudio.playFoley("chime");
            this.host.showToast(msg, 3400);
            renderBody();
          }
        });

        // Tap any day on calendar: in editMode toggles directly at 60fps; in normal mode selects day!
        body.querySelectorAll("[data-pc-day]").forEach((b) => {
          b.addEventListener("click", () => {
            if (Date.now() < suppressNextDayClickUntil) return;
            const iso = b.dataset.pcDay || "";
            if (!iso) return;
            if (editMode) {
              if (editDaySet.has(iso)) editDaySet.delete(iso);
              else editDaySet.add(iso);
              renderBody();
            } else {
              selectedDay = iso;
              renderBody();
            }
          });
        });

        // Quick 1-tap toggle period or cramp on selected day (even outside edit mode!)
        body.querySelector("#wn-pc-day-toggle-period")?.addEventListener("click", async (ev) => {
          if (!selectedDay) return;
          const nextSet = new Set(curPeriodDaySet);
          const removing = nextSet.has(selectedDay);
          if (removing) nextSet.delete(selectedDay);
          else nextSet.add(selectedDay);
          const collapsed = collapseDaySetToCycles(nextSet);
          const ok = await sendPeriodAction({ action: "set_cycles", cycles: collapsed }, ev.currentTarget, "同步…");
          if (ok) {
            this.host.showToast(
              removing ? `已取消 ${formatShortCnDate(selectedDay)} 的经期标记` : `🌸 已将 ${formatShortCnDate(selectedDay)} 标记为经期`,
              2200
            );
            renderBody();
          }
        });
        body.querySelector("#wn-pc-day-toggle-cramp")?.addEventListener("click", async (ev) => {
          if (!selectedDay) return;
          const wasCramp = selectedIsCramp;
          const ok = await sendPeriodAction({ action: "toggle_cramp", date: selectedDay }, ev.currentTarget, "同步…");
          if (ok) {
            const d9 = formatShortCnDate(addDaysIso(selectedDay, 8));
            this.host.showToast(
              wasCramp ? `已取消 ${formatShortCnDate(selectedDay)} 的肚子疼标记` : `🌷 已标 ${formatShortCnDate(selectedDay)} 肚子疼 → 第 9 天（${d9}）姨妈期`,
              2800
            );
            renderBody();
          }
        });

        body.querySelector("#wn-pc-hist-toggle")?.addEventListener("click", () => { showHistory = !showHistory; renderBody(); });
        body.querySelectorAll("[data-pc-del-cramp]").forEach((b) => {
          b.addEventListener("click", async () => {
            const cid = b.dataset.pcDelCramp || "";
            if (!cid) return;
            const ok = await sendPeriodAction({ action: "delete_cramp", id: cid }, b, "删除…");
            if (ok) { this.host.showToast("已删除该条肚子疼记录", 1900); renderBody(); }
          });
        });
        body.querySelectorAll("[data-pc-del-cyc]").forEach((b) => {
          b.addEventListener("click", async () => {
            const cid = b.dataset.pcDelCyc || "";
            if (!cid) return;
            const ok = await sendPeriodAction({ action: "delete_cycle", id: cid }, b, "删除…");
            if (ok) { this.host.showToast("已删除该条经期记录", 1900); renderBody(); }
          });
        });

        // Day-26 gentle prompt actions (Her)
        body.querySelector("#wn-pc-ask-yes")?.addEventListener("click", async (ev) => {
          const ok = await sendPeriodAction({ action: "mark_cramp", date: pcState.today }, ev.currentTarget, "记录中…");
          if (ok) {
            CD.CottageAudio.playFoley("chime");
            const d9 = formatShortCnDate(addDaysIso(pcState.today, 8));
            this.host.showToast(`🌷 已记今天肚子疼，第 9 天（${d9}）已标好为预计姨妈期 ♡`, 3000);
            renderBody();
          }
        });
        body.querySelector("#wn-pc-ask-no")?.addEventListener("click", async (ev) => {
          const ok = await sendPeriodAction({ action: "snooze_cramp_check", days: 3 }, ev.currentTarget, "好的…");
          if (ok) {
            this.host.showToast("好的呀，3 天后再轻轻问你一次 ♡", 2200);
            renderBody();
          }
        });

        // Her actions
        body.querySelector("#wn-pc-start-today")?.addEventListener("click", async (ev) => {
          const ok = await sendPeriodAction({ action: "start_period", startDate: pcState.today }, ev.currentTarget, "暖窝开启中…");
          if (ok) {
            CD.CottageAudio.playFoley("chime");
            this.host.showToast("🫖 已为你开启姨妈第 1 天暖窝模式，乖乖保暖喝热水 ♡", 3400);
            // Gently notify Zhenguo right away so he can send extra care on Day 1!
            this.host.apiFetch("/signals", {
              method: "POST",
              body: JSON.stringify({ kind: "note", emoji: "🫖", text: `${herName}今天姨妈来了（第 1 天），记得多陪陪她、备好暖意 ♡` })
            }).catch(() => {});
            renderBody();
            window.setTimeout(() => this.showPeriodDay1Embrace(), 360);
          }
        });
        body.querySelector("#wn-pc-mark-cramp-today")?.addEventListener("click", async (ev) => {
          const ok = await sendPeriodAction({ action: "mark_cramp", date: pcState.today }, ev.currentTarget, "记录中…");
          if (ok) {
            CD.CottageAudio.playFoley("chime");
            const d9 = formatShortCnDate(addDaysIso(pcState.today, 8));
            this.host.showToast(`🌷 已记今天肚子疼，第 9 天（${d9}）已标好为预计姨妈期 ♡`, 3000);
            renderBody();
          }
        });
        body.querySelector("#wn-pc-end-today")?.addEventListener("click", async (ev) => {
          const ok = await sendPeriodAction({ action: "end_period", endDate: pcState.today, cycleId: pcState.activeCycle?.id || "" }, ev.currentTarget, "记录中…");
          if (ok) {
            CD.CottageAudio.playFoley("chime");
            this.host.showToast("✨ 太好啦！已记录今天结束，元气满满回归 ♡", 2600);
            renderBody();
          }
        });
        body.querySelector("#wn-pc-feel-toggle")?.addEventListener("click", () => {
          showFeelDrawer = !showFeelDrawer;
          renderBody();
        });
        body.querySelectorAll("[data-pc-pain]").forEach((b) => {
          b.addEventListener("click", () => {
            draftNote = body.querySelector("#wn-pc-note-in")?.value ?? draftNote;
            draftPain = Number(b.dataset.pcPain) || 2;
            renderBody();
          });
        });
        body.querySelectorAll("[data-pc-sym]").forEach((b) => {
          b.addEventListener("click", () => {
            draftNote = body.querySelector("#wn-pc-note-in")?.value ?? draftNote;
            const sid = b.dataset.pcSym;
            if (!sid) return;
            if (draftSymptoms.has(sid)) draftSymptoms.delete(sid);
            else draftSymptoms.add(sid);
            renderBody();
          });
        });
        body.querySelector("#wn-pc-note-in")?.addEventListener("input", (ev) => { draftNote = ev.target?.value || ""; });
        body.querySelector("#wn-pc-also-cramp")?.addEventListener("change", (ev) => { draftAlsoCramp = Boolean(ev.target?.checked); });
        body.querySelector("#wn-pc-save-log")?.addEventListener("click", async (ev) => {
          const noteVal = (body.querySelector("#wn-pc-note-in")?.value ?? draftNote ?? "").trim();
          const ok = await sendPeriodAction(
            { action: "log_day", date: pcState.today, pain: draftPain, symptoms: [...draftSymptoms], note: noteVal },
            ev.currentTarget,
            "保存中…"
          );
          if (ok) {
            showFeelDrawer = false;
            this.host.showToast("🌸 已保存今天的体感记录", 2200);
            renderBody();
          }
        });
        body.querySelector("#wn-pc-sos-on")?.addEventListener("click", async (ev) => {
          const noteVal = (body.querySelector("#wn-pc-note-in")?.value ?? draftNote ?? "").trim();
          const alsoCramp = Boolean(body.querySelector("#wn-pc-also-cramp")?.checked);
          const ok = await sendPeriodAction(
            { action: "sos_on", pain: draftPain, symptoms: [...draftSymptoms], note: noteVal, alsoMarkCramp: alsoCramp },
            ev.currentTarget,
            "点亮暖红光…"
          );
          if (ok) {
            showFeelDrawer = false;
            CD.CottageAudio.playFoley("chime");
            this.spawnSceneFloat(46, 73, ["❤️‍🩹", "♡", "✦"], 7);
            const d9Msg = alsoCramp ? `，并自动标好了第 9 天（${formatShortCnDate(addDaysIso(pcState.today, 8))}）` : "";
            this.host.showToast(`❤️‍🩹 已点亮${himName}端茶杯的暖红光${d9Msg}～`, 3200);
            renderBody();
          }
        });
        body.querySelector("#wn-pc-sos-off")?.addEventListener("click", async (ev) => {
          const ok = await sendPeriodAction({ action: "sos_off" }, ev.currentTarget, "熄灭中…");
          if (ok) { this.host.showToast("✨ 好多啦就好！已熄灭暖红茶杯提醒", 2200); renderBody(); }
        });

        // Him sincere reply & practical checklist
        body.querySelectorAll("[data-pc-qreply]").forEach((b) => {
          b.addEventListener("click", () => {
            const txt = HIM_QUICK_REPLIES[Number(b.dataset.pcQreply)] || "";
            draftHimReply = txt;
            const inp = body.querySelector("#wn-pc-him-reply-in");
            if (inp) { inp.value = txt; inp.focus(); }
          });
        });
        body.querySelector("#wn-pc-him-reply-in")?.addEventListener("input", (ev) => { draftHimReply = ev.target?.value || ""; });
        body.querySelector("#wn-pc-him-reply-send")?.addEventListener("click", async (ev) => {
          const msg = (body.querySelector("#wn-pc-him-reply-in")?.value ?? draftHimReply ?? "").trim() || HIM_QUICK_REPLIES[0];
          const ok = await sendPeriodAction(
            { action: "send_tea_card", type: "hug", drink: "暖心回应", emoji: "💌", message: msg },
            ev.currentTarget,
            "发送中…"
          );
          if (ok) {
            draftHimReply = "";
            CD.CottageAudio.playFoley("chime");
            this.spawnSceneFloat(46, 73, ["💌", "♡", "✨"], 7);
            this.host.showToast(`💌 已把贴心回应发给${herName}，暖红警报已转为温柔守护 ♡`, 3000);
            renderBody();
          }
        });
        body.querySelectorAll("[data-pc-hchk]").forEach((chk) => {
          chk.addEventListener("change", () => {
            toggleCareChk(careChkKey, chk.dataset.pcHchk);
            renderBody();
          });
        });
      };

      renderBody();
      this.host.openModal("wn-simple-modal");
    }

    openNotesModal() {
      let pickedColor = "butter";
      const renderBody = () => {
        const st = this.host.getState();
        const notes = st.cottageV2?.notes || [];
        const himName = st.profile?.him?.name || "振国";
        const herName = st.profile?.her?.name || "娜娜";
        document.getElementById("wn-simple-title").textContent = "玄关软木板 · 3 秒温馨便利贴";
        const body = document.getElementById("wn-simple-body");
        body.innerHTML = `
          <div class="wn-form-stack">
            <div class="wn-notes-board">
              ${notes.length
                ? notes.map((n) => {
                    const nc = CD.NOTE_COLORS[n.color] || CD.NOTE_COLORS.butter;
                    return `<div class="wn-sticky-card" style="background:${nc.bg};border:1px solid ${nc.border};">
                      <div>${esc(n.text)}</div>
                      <div class="wn-sticky-foot">
                        <span>— ${esc(n.author === "him" ? himName : herName)}</span>
                        <button type="button" class="wn-sticky-del" data-del-note="${esc(n.id)}">揭下</button>
                      </div>
                    </div>`;
                  }).join("")
                : `<div class="wn-empty" style="grid-column:1/-1;padding:1.2rem;"><p>软木板还空着，钉一张今天的小叮嘱吧 ✦</p></div>`}
            </div>
            <form id="wn-note-add-form" class="wn-form-stack">
              <div class="wn-pill-choices">
                ${Object.entries(CD.NOTE_COLORS).map(([k, v]) => `<button type="button" class="${k === pickedColor ? "is-active" : ""}" data-ncol="${k}">${v.label}</button>`).join("")}
              </div>
              <div class="wn-prompt-form">
                <input id="wn-note-in" type="text" maxlength="72" placeholder="比如：太原明天降温记得带围巾！/ 周五晚 8 点连麦看电影" required>
                <button type="submit" class="wn-btn-primary wn-btn-sm">钉上软木板 ✦</button>
              </div>
            </form>
            <button type="button" class="wn-spot-flip-btn" id="wn-notes-spot-tapestry">
              <span>🧵 掀开编织挂毯背面</span>
              <em>翻找或藏小秘密 ›</em>
            </button>
          </div>
        `;
        body.querySelector("#wn-notes-spot-tapestry")?.addEventListener("click", () => {
          CD.CottageAudio.playFoley("chime");
          this.openRugSecretModal("spot", null, "tapestry");
        });
        body.querySelectorAll("[data-ncol]").forEach((b) => {
          b.addEventListener("click", () => { pickedColor = b.dataset.ncol; renderBody(); });
        });
        body.querySelectorAll("[data-del-note]").forEach((b) => {
          b.addEventListener("click", async () => {
            const res = await this.host.apiFetch(`/home/notes/${encodeURIComponent(b.dataset.delNote)}`, { method: "DELETE" });
            if (res.ok && res.data?.cottageV2) {
              st.cottageV2 = res.data.cottageV2;
              this.syncState(false);
              renderBody();
            }
          });
        });
        body.querySelector("#wn-note-add-form")?.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const text = body.querySelector("#wn-note-in").value.trim();
          if (!text) return;
          const res = await this.host.apiFetch("/home/notes", { method: "POST", body: JSON.stringify({ text, color: pickedColor }) });
          if (res.ok && res.data?.cottageV2) {
            st.cottageV2 = res.data.cottageV2;
            if (res.data.home) st.home = res.data.home;
            if (res.data.petLogs) st.petLogs = res.data.petLogs;
            CD.CottageAudio.playFoley("chime");
            this.syncState(false);
            renderBody();
            this.host.showToast("📌 便利贴已钉在玄关软木板上！暖意 +8");
          }
        });
      };
      renderBody();
      this.host.openModal("wn-simple-modal");
    }

    async openMixerModal() {
      const st = this.host.getState();
      const vinyl = st.home?.vinyl || { trackTitle: "客厅黑胶留声" };
      const savedMix = st.cottageV2?.prefs?.mixer || { fireplace: 0.45, rain: 0, purr: 0, piano: 0.35 };
      const savedMusic = st.cottageV2?.prefs?.music || {};
      const curLevels = CD.CottageAudio.isPlaying ? { ...CD.CottageAudio.levels } : { ...savedMix };
      CD.CottageAudio.hydrateServerMusicPrefs?.(savedMusic);
      if (Array.isArray(st.cottageV2?.prefs?.songNotes)) {
        this.songNotes = st.cottageV2.prefs.songNotes;
      }

      const channels = [
        { key: "fireplace", label: "🔥 壁炉柴火" },
        { key: "rain", label: "🌧 窗外细雨" },
        { key: "purr", label: "🐱 小猫呼噜" },
        { key: "piano", label: "🎹 内置黑胶电钢" }
      ];

      const fmtSec = (s) => {
        if (!Number.isFinite(s) || s <= 0) return "0:00";
        const m = Math.floor(s / 60);
        const r = Math.floor(s % 60);
        return `${m}:${String(r).padStart(2, "0")}`;
      };

      const titleEl = document.getElementById("wn-simple-title");
      const body = document.getElementById("wn-simple-body");
      if (!titleEl || !body) return;
      titleEl.textContent = "黑胶唱片机";

      const VS_ICO = {
        prev: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="19 20 9 12 19 4 19 20" fill="currentColor" stroke="none"/><line x1="5" y1="5" x2="5" y2="19"/></svg>`,
        next: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4" fill="currentColor" stroke="none"/><line x1="19" y1="5" x2="19" y2="19"/></svg>`,
        play: `<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="7 4.5 20 12 7 19.5 7 4.5"/></svg>`,
        pause: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4.4" height="15" rx="1.4"/><rect x="13.6" y="4.5" width="4.4" height="15" rx="1.4"/></svg>`,
        shuffle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>`,
        repeat: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 2 21 6 17 10"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 22 3 18 7 14"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
        repeatOne: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 2 21 6 17 10"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 22 3 18 7 14"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><path d="M11 10.5l1.3-.9v5.4" stroke-width="1.7"/></svg>`,
        volHigh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9.5 9.5 0 0 1 0 14"/></svg>`,
        volLow: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>`,
        volMute: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`,
        moon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`,
        sparkle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/></svg>`,
        disc: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>`,
        note: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6z"/><path d="M4 8l8 5 8-5"/></svg>`,
        search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
        upload: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
        refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.5 15a9 9 0 1 1-2.1-9.4L23 10"/></svg>`,
        sliders: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`,
        folder: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
        plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
        close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
        heart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.4l-1.35-1.23C5.6 14.6 2.5 11.78 2.5 8.32 2.5 5.48 4.72 3.3 7.52 3.3c1.6 0 3.14.75 4.48 2.02 1.34-1.27 2.88-2.02 4.48-2.02 2.8 0 5.02 2.18 5.02 5.02 0 3.46-3.1 6.28-8.15 10.86L12 20.4z"/></svg>`,
        heartFilled: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.4l-1.35-1.23C5.6 14.6 2.5 11.78 2.5 8.32 2.5 5.48 4.72 3.3 7.52 3.3c1.6 0 3.14.75 4.48 2.02 1.34-1.27 2.88-2.02 4.48-2.02 2.8 0 5.02 2.18 5.02 5.02 0 3.46-3.1 6.28-8.15 10.86L12 20.4z"/></svg>`
      };

      const persistMusicPrefsCloud = (extra = {}) => {
        const msNow = CD.CottageAudio.getMusicState();
        const payload = {
          trackId: msNow.track?.id || savedMusic.trackId || "",
          trackTitle: msNow.track?.title || savedMusic.trackTitle || "",
          loopMode: msNow.loopMode || "shuffle",
          volume: msNow.volume ?? 0.28,
          backgroundPlay: msNow.backgroundPlay !== false,
          autoPlayDaily: Boolean(msNow.autoPlayDaily),
          favoritesOnly: Boolean(msNow.favoritesOnly),
          favorites: CD.CottageAudio.getFavoriteTrackIds?.() || [],
          ...extra
        };
        if (st.cottageV2?.prefs) st.cottageV2.prefs.music = { ...(st.cottageV2.prefs.music || {}), ...payload };
        this.host.apiFetch("/home/prefs", { method: "PUT", body: JSON.stringify({ music: payload }) }).catch(() => {});
      };

      const playByOffset = async (delta) => {
        await this.playTrackByOffset(delta);
        if (body.querySelector(".wn-vinyl-studio")) renderStudio();
      };

      CD.CottageAudio.musicEndedHandler = () => {
        if (this.coListeningWith) {
          this.syncTurntableVisual();
          return;
        }
        playByOffset(1);
      };
      CD.CottageAudio.musicNavHandler = (delta) => { playByOffset(delta); };

      const loopMeta = {
        shuffle: { icon: VS_ICO.shuffle, label: "随机", title: "当前：随机播放（点击切换）" },
        list: { icon: VS_ICO.repeat, label: "循环", title: "当前：列表循环（点击切换）" },
        single: { icon: VS_ICO.repeatOne, label: "单曲", title: "当前：单曲循环（点击切换）" }
      };
      const AUDIO_EXT_RE = /\.(mp3|m4a|aac|ogg|wav|flac)$/i;
      const himName = st.profile?.him?.name || "振国";
      const herName = st.profile?.her?.name || "娜娜";
      const myRole = st.viewer?.role || "him";
      const otherName = myRole === "him" ? herName : himName;

      let loadingCloud = !this.musicLoaded;
      let uploadingMsg = "";
      let uploadPct = 0;
      let isUploadingBatch = false;
      let isSeeking = false;
      let activeTab = "library"; // "library" | "notes"
      let searchQuery = "";
      let favFilterOnly = false;
      let showImportTray = false;
      let showAmbientDrawer = false;
      let lastRenderedTrackId = "";

      const findMatchingTrack = (songName, artistName = "") => {
        const qSong = String(songName || "").trim().toLowerCase();
        if (!qSong || !this.cloudTracks.length) return null;
        const qArtist = String(artistName || "").trim().toLowerCase();
        return (
          this.cloudTracks.find((t) => {
            const tt = String(t.title || "").toLowerCase();
            const ta = String(t.artist || "").toLowerCase();
            const songHit = tt === qSong || tt.includes(qSong) || qSong.includes(tt);
            if (!songHit) return false;
            if (!qArtist) return true;
            return ta.includes(qArtist) || qArtist.includes(ta);
          }) ||
          this.cloudTracks.find((t) => {
            const tt = String(t.title || "").toLowerCase();
            return tt.includes(qSong) || qSong.includes(tt);
          }) ||
          null
        );
      };

      const runAudioBatchUpload = async (rawFiles) => {
        const audioFiles = [...(rawFiles || [])].filter((f) => f && AUDIO_EXT_RE.test(f.name || ""));
        const ignoredCount = (rawFiles?.length || 0) - audioFiles.length;
        if (!audioFiles.length) {
          this.host.showToast("所选目录中未发现 MP3/M4A/FLAC/WAV 音频文件", 2400);
          return;
        }
        isUploadingBatch = true;
        const existingNames = new Set(this.cloudTracks.map((t) => String(t.fileName || "").trim()));
        const total = audioFiles.length;
        let done = 0;
        let uploaded = 0;
        let skipped = 0;
        let failed = 0;

        const updateProgressUi = () => {
          uploadPct = Math.round((done / total) * 100);
          uploadingMsg = `正在同步云盘唱片架：${done} / ${total} 首（新增 ${uploaded} · 已跳过 ${skipped}${failed ? ` · 失败 ${failed}` : ""}${ignoredCount ? ` · 已忽略 ${ignoredCount} 个非音频` : ""}）`;
          const stEl = body.querySelector("#wn-vs-upload-status");
          const barEl = body.querySelector("#wn-vs-upload-bar-fill");
          if (stEl) stEl.textContent = uploadingMsg;
          if (barEl) barEl.style.width = `${uploadPct}%`;
        };
        uploadingMsg = `准备上传 ${total} 首音频${ignoredCount ? `（已自动过滤 ${ignoredCount} 个 .lrc/非音频文件）` : ""}…`;
        uploadPct = 2;
        renderStudio();

        let cursor = 0;
        const CONCURRENCY = 3;
        const worker = async () => {
          while (cursor < audioFiles.length) {
            const f = audioFiles[cursor++];
            const cleanName = f.name.trim();
            if (existingNames.has(cleanName)) {
              skipped += 1;
              done += 1;
              updateProgressUi();
              continue;
            }
            let ok = false;
            for (let attempt = 0; attempt < 2 && !ok; attempt++) {
              try {
                const res = await fetch(
                  `/api/journal/withnana/music/upload?fileName=${encodeURIComponent(cleanName)}&skipExisting=1`,
                  {
                    method: "POST",
                    credentials: "include",
                    headers: { "Content-Type": f.type || "audio/mpeg" },
                    body: f
                  }
                );
                const data = await res.json().catch(() => ({}));
                if (res.ok && data?.track) {
                  ok = true;
                  existingNames.add(cleanName);
                  if (data.skipped) skipped += 1;
                  else uploaded += 1;
                  this.cloudTracks = [data.track, ...this.cloudTracks.filter((x) => x.id !== data.track.id)];
                }
              } catch {}
            }
            if (!ok) failed += 1;
            done += 1;
            updateProgressUi();
          }
        };
        await Promise.all(Array.from({ length: Math.min(CONCURRENCY, audioFiles.length) }, worker));

        isUploadingBatch = false;
        uploadingMsg = "";
        uploadPct = 0;
        this.cloudTracks.sort((a, b) => String(a.fileName || a.title || "").localeCompare(String(b.fileName || b.title || ""), "zh-Hans-CN"));
        this.host.showToast(
          `✦ 导入完成：新增 ${uploaded} 首${skipped ? `，跳过已存在 ${skipped} 首` : ""}${failed ? `，${failed} 首未成功` : ""}`,
          3400
        );
        renderStudio();
      };

      const renderStudio = () => {
        const ms = CD.CottageAudio.getMusicState();
        const activeTrack = ms.track || this.cloudTracks.find((t) => t.id === savedMusic.trackId) || this.cloudTracks[0] || null;
        const anyPlaying = CD.CottageAudio.hasActiveSound();
        const isTrackPlaying = Boolean(ms.playing || (!activeTrack && anyPlaying));
        const pct = ms.duration > 0 ? Math.min(100, (ms.currentTime / ms.duration) * 100) : 0;
        const volPct = Math.round((ms.volume ?? 0.28) * 100);
        const isMuted = volPct <= 0;
        const volSvg = isMuted ? VS_ICO.volMute : volPct <= 40 ? VS_ICO.volLow : VS_ICO.volHigh;
        const curLoop = loopMeta[ms.loopMode || "shuffle"] || loopMeta.shuffle;
        const nativeVol = Boolean(ms.nativeVolumeManaged);
        const favCount = this.cloudTracks.length
          ? this.cloudTracks.filter((tr) => CD.CottageAudio.isFavoriteTrack?.(tr.id)).length
          : (ms.favorites?.length || 0);
        const activeIsFav = Boolean(activeTrack?.id && CD.CottageAudio.isFavoriteTrack?.(activeTrack.id));
        lastRenderedTrackId = activeTrack?.id || "";

        const q = searchQuery.trim().toLowerCase();
        const baseTracks = favFilterOnly
          ? this.cloudTracks.filter((tr) => CD.CottageAudio.isFavoriteTrack?.(tr.id))
          : this.cloudTracks;
        const filteredTracks = q
          ? baseTracks.filter(
              (tr) =>
                String(tr.title || "").toLowerCase().includes(q) ||
                String(tr.artist || "").toLowerCase().includes(q) ||
                String(tr.fileName || "").toLowerCase().includes(q)
            )
          : baseTracks;
        const wishNotesCount = this.songNotes.filter((n) => n.status !== "played").length;
        const sortedNotes = [...this.songNotes].sort((a, b) => {
          if ((a.status === "played") !== (b.status === "played")) return a.status === "played" ? 1 : -1;
          return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
        });

        body.innerHTML = `
          <div class="wn-vinyl-studio is-redesign">
            <!-- ZONE 1: Unified Minimalist Turntable Hero Card -->
            <section class="wn-vs-hero">
              <div class="wn-vs-hero-top">
                <div class="wn-vs-disc-wrap${anyPlaying ? " is-spinning" : ""}" aria-hidden="true">
                  <div class="wn-vs-disc">
                    <div class="wn-vs-disc-label"></div>
                  </div>
                </div>
                <div class="wn-vs-hero-meta">
                  <strong class="wn-vs-title">${esc(activeTrack ? activeTrack.title : (vinyl.trackTitle || "客厅黑胶夜曲"))}</strong>
                  <span class="wn-vs-artist">${
                    this.coListeningWith && isTrackPlaying
                      ? `<i class="wn-vs-colisten-dot"></i>与${esc(this.coListeningWith)}同频 · ${esc(activeTrack?.artist || "云盘黑胶")}`
                      : esc(activeTrack ? (activeTrack.artist || "云盘黑胶") : (anyPlaying ? "内置 Lo-Fi 暖音播放中" : "点击播放云盘唱片或暖音"))
                  }</span>
                </div>
                ${
                  activeTrack
                    ? `<button type="button" class="wn-vs-hero-fav${activeIsFav ? " is-liked" : ""}" id="wn-vs-hero-fav" aria-label="${activeIsFav ? "取消喜欢" : "加入喜欢"}" title="${activeIsFav ? "已喜欢 · 点击取消" : "加入喜欢列表"}">
                         <span class="wn-vs-svg">${activeIsFav ? VS_ICO.heartFilled : VS_ICO.heart}</span>
                       </button>`
                    : ""
                }
              </div>

              ${
                activeTrack
                  ? `<div class="wn-vs-progress">
                      <span id="wn-vs-cur">${fmtSec(ms.currentTime)}</span>
                      <input id="wn-vs-seek" type="range" min="0" max="1000" value="${Math.round(pct * 10)}" aria-label="播放进度">
                      <span id="wn-vs-dur">${fmtSec(ms.duration)}</span>
                    </div>`
                  : ""
              }

              <div class="wn-vs-transport is-netease">
                <button type="button" class="wn-vs-ico-btn is-mode" id="wn-vs-loop" aria-label="${curLoop.title}" title="${curLoop.title}">
                  <span class="wn-vs-svg">${curLoop.icon}</span>
                  <span class="wn-vs-ico-sub">${curLoop.label}</span>
                </button>
                <button type="button" class="wn-vs-ico-btn is-skip" id="wn-vs-prev" ${this.cloudTracks.length < 2 ? "disabled" : ""} aria-label="上一首" title="上一首">
                  <span class="wn-vs-svg">${VS_ICO.prev}</span>
                </button>
                <button type="button" class="wn-vs-play-fab${isTrackPlaying ? " is-playing" : ""}" id="wn-vs-play" aria-label="${isTrackPlaying ? "暂停" : "播放"}" title="${isTrackPlaying ? "暂停" : "播放"}">
                  <span class="wn-vs-svg">${isTrackPlaying ? VS_ICO.pause : VS_ICO.play}</span>
                </button>
                <button type="button" class="wn-vs-ico-btn is-skip" id="wn-vs-next" ${this.cloudTracks.length < 2 ? "disabled" : ""} aria-label="下一首" title="下一首">
                  <span class="wn-vs-svg">${VS_ICO.next}</span>
                </button>
                <button type="button" class="wn-vs-ico-btn is-mode${showAmbientDrawer || CD.CottageAudio.isPlaying ? " is-active" : ""}" id="wn-vs-ambient-toggle" aria-label="环境白噪音混音" title="客厅环境白噪音（壁炉/细雨/呼噜）">
                  <span class="wn-vs-svg">${VS_ICO.sliders}</span>
                  <span class="wn-vs-ico-sub">氛围</span>
                </button>
              </div>

              <!-- Integrated Hairline Volume Bar -->
              <div class="wn-vs-vol-strip">
                <button type="button" class="wn-vs-mute-btn${isMuted ? " is-muted" : ""}" id="wn-vs-mute" aria-label="静音或恢复音量" title="静音 / 恢复">
                  <span class="wn-vs-svg">${volSvg}</span>
                </button>
                ${
                  nativeVol
                    ? `<div class="wn-vs-native-vol-note">
                         <span>${isMuted ? "已静音 · 点击左侧图标恢复" : "已启用系统原生后台播放 · 请用手机侧键调音量"}</span>
                       </div>`
                    : `<input id="wn-vs-vol" class="wn-vs-vol-range" type="range" min="0" max="100" value="${volPct}" aria-label="黑胶音量">
                       <span class="wn-vs-vol-val" id="wn-vs-vol-val">${volPct}%</span>
                       <div class="wn-vs-vol-steps" aria-label="快捷音量">
                         <button type="button" class="wn-vs-step${volPct > 0 && volPct <= 30 ? " is-active" : ""}" data-vol-preset="20">轻</button>
                         <button type="button" class="wn-vs-step${volPct > 30 && volPct <= 72 ? " is-active" : ""}" data-vol-preset="55">中</button>
                         <button type="button" class="wn-vs-step${volPct > 72 ? " is-active" : ""}" data-vol-preset="100">满</button>
                       </div>`
                }
              </div>

              <!-- Independent Local-Only Mute Toggle (Zero Disturbance to Partner!) -->
              <div class="wn-vs-local-mute-row">
                <button type="button" class="wn-vs-local-mute-btn${ms.localMuted ? " is-muted" : ""}" id="wn-vs-local-mute" aria-pressed="${Boolean(ms.localMuted)}">
                  <span class="wn-vs-svg">${ms.localMuted ? VS_ICO.volMute : VS_ICO.volHigh}</span>
                  <span>${ms.localMuted ? "已仅本机静音 · 不打扰对方（点此恢复有声）" : "仅本机静音 · 不影响另一半继续听"}</span>
                </button>
              </div>
            </section>

            <!-- Collapsible Ambient Mixer (only opens when sliders icon is tapped) -->
            ${
              showAmbientDrawer
                ? `<div class="wn-vs-drawer">
                    <div class="wn-vs-drawer-head">
                      <strong>客厅环境白噪音</strong>
                      <button type="button" class="wn-vs-drawer-act" id="wn-mix-master-btn">${CD.CottageAudio.isPlaying ? "关闭环境音" : "开启环境音"}</button>
                    </div>
                    <div class="wn-mixer-list">
                      ${channels
                        .map(
                          (c) => `
                        <label class="wn-mixer-row">
                          <span>${c.label}</span>
                          <input type="range" min="0" max="100" value="${Math.round((curLevels[c.key] || 0) * 100)}" data-mix-ch="${c.key}">
                          <span data-mix-val="${c.key}">${Math.round((curLevels[c.key] || 0) * 100)}%</span>
                        </label>`
                        )
                        .join("")}
                    </div>
                    <button type="button" class="wn-btn-primary wn-btn-sm wn-btn-full" id="wn-mix-save-btn" style="margin-top:8px;">保存环境音配方</button>
                  </div>`
                : ""
            }

            <!-- ZONE 2: Compact 1-Row 3-Pill Preferences (Background / Favorites-Only / Daily Auto) -->
            <div class="wn-vs-pref-row is-triple">
              <button type="button" class="wn-vs-pref-pill${ms.backgroundPlay !== false ? " is-on" : ""}" id="wn-vs-bg-pill" aria-pressed="${ms.backgroundPlay !== false}">
                <span class="wn-vs-svg">${VS_ICO.moon}</span>
                <span>后台播放</span>
                <em>${ms.backgroundPlay !== false ? "开" : "关"}</em>
              </button>
              <button type="button" class="wn-vs-pref-pill${ms.favoritesOnly ? " is-on" : ""}" id="wn-vs-favonly-pill" aria-pressed="${Boolean(ms.favoritesOnly)}" title="开启后切歌与随机播放仅从喜欢列表挑选">
                <span class="wn-vs-svg">${ms.favoritesOnly ? VS_ICO.heartFilled : VS_ICO.heart}</span>
                <span>只放喜欢</span>
                <em>${ms.favoritesOnly ? (favCount || "开") : "关"}</em>
              </button>
              <button type="button" class="wn-vs-pref-pill${ms.autoPlayDaily ? " is-on" : ""}" id="wn-vs-auto-pill" aria-pressed="${Boolean(ms.autoPlayDaily)}">
                <span class="wn-vs-svg">${VS_ICO.sparkle}</span>
                <span>首进随机</span>
                <em>${ms.autoPlayDaily ? "开" : "关"}</em>
              </button>
            </div>

            <!-- ZONE 3: Clean Segmented Tabs + Airy Track List / Song Request Notes -->
            <div class="wn-vs-tabs" role="tablist">
              <button type="button" class="wn-vs-tab${activeTab === "library" ? " is-active" : ""}" data-vs-tab="library" role="tab">
                <span class="wn-vs-svg">${VS_ICO.disc}</span>
                <span>唱片架</span>
                <b class="wn-vs-tab-cnt">${this.cloudTracks.length}</b>
              </button>
              <button type="button" class="wn-vs-tab${activeTab === "notes" ? " is-active" : ""}" data-vs-tab="notes" role="tab">
                <span class="wn-vs-svg">${VS_ICO.note}</span>
                <span>点歌纸条</span>
                ${wishNotesCount > 0 ? `<b class="wn-vs-tab-cnt is-accent">${wishNotesCount}</b>` : ""}
              </button>
            </div>

            ${
              activeTab === "library"
                ? `<div class="wn-vs-lib">
                    <div class="wn-vs-lib-toolbar">
                      <div class="wn-vs-search-box">
                        <span class="wn-vs-svg wn-vs-search-ico">${VS_ICO.search}</span>
                        <input id="wn-vs-search" class="wn-vs-search" type="search" value="${esc(searchQuery)}" placeholder="${favFilterOnly ? "在喜欢列表搜索…" : "搜索歌名或歌手…"}">
                      </div>
                      <button type="button" class="wn-vs-fav-filter${favFilterOnly ? " is-active" : ""}" id="wn-vs-fav-filter" aria-pressed="${favFilterOnly}" title="只看喜欢列表">
                        <span class="wn-vs-svg">${favFilterOnly ? VS_ICO.heartFilled : VS_ICO.heart}</span>
                        <span>${favCount > 0 ? favCount : "喜欢"}</span>
                      </button>
                      <button type="button" class="wn-vs-tool-btn${showImportTray ? " is-active" : ""}" id="wn-vs-import-toggle" aria-label="导入云盘音乐" title="导入 MP3 或整文件夹">
                        <span class="wn-vs-svg">${VS_ICO.upload}</span>
                      </button>
                      <button type="button" class="wn-vs-tool-btn" id="wn-vs-refresh" aria-label="刷新云盘曲库" title="刷新云盘曲库">
                        <span class="wn-vs-svg">${VS_ICO.refresh}</span>
                      </button>
                    </div>
                    ${
                      showImportTray || isUploadingBatch
                        ? `<div class="wn-vs-import-bar">
                            <label class="wn-vs-imp-btn is-primary${isUploadingBatch ? " is-disabled" : ""}">
                              <span class="wn-vs-svg">${VS_ICO.folder}</span>
                              <span>导入整文件夹</span>
                              <input id="wn-vs-folder" type="file" webkitdirectory directory multiple hidden ${isUploadingBatch ? "disabled" : ""}>
                            </label>
                            <label class="wn-vs-imp-btn${isUploadingBatch ? " is-disabled" : ""}">
                              <span class="wn-vs-svg">${VS_ICO.plus}</span>
                              <span>传单曲 MP3</span>
                              <input id="wn-vs-file" type="file" accept="audio/*,.mp3,.m4a,.aac,.ogg,.wav,.flac" multiple hidden ${isUploadingBatch ? "disabled" : ""}>
                            </label>
                          </div>`
                        : ""
                    }
                    ${
                      uploadingMsg
                        ? `<div class="wn-vs-upload-box">
                             <div class="wn-vs-status" id="wn-vs-upload-status">${esc(uploadingMsg)}</div>
                             <div class="wn-vs-upload-bar"><i id="wn-vs-upload-bar-fill" style="width:${uploadPct}%"></i></div>
                           </div>`
                        : ""
                    }
                    ${
                      loadingCloud
                        ? `<div class="wn-vs-empty">正在读取 Google 云盘唱片架…</div>`
                        : filteredTracks.length
                          ? `<div class="wn-vs-track-list">
                              ${filteredTracks
                                .map((tr, idx) => {
                                  const isCur = ms.track?.id === tr.id;
                                  const isEq = isCur && ms.playing;
                                  const isFav = Boolean(CD.CottageAudio.isFavoriteTrack?.(tr.id));
                                  return `
                                    <div class="wn-vs-track${isCur ? " is-active" : ""}">
                                      <button type="button" class="wn-vs-track-main" data-play-track="${esc(tr.id)}">
                                        <span class="wn-vs-track-idx">
                                          ${isEq ? `<i class="wn-vs-eq"><b></b><b></b><b></b></i>` : isCur ? `<span class="wn-vs-svg">${VS_ICO.play}</span>` : String(idx + 1).padStart(2, "0")}
                                        </span>
                                        <span class="wn-vs-track-meta">
                                          <strong>${esc(tr.title)}</strong>
                                          <small>${esc(tr.artist || "未知歌手")}</small>
                                        </span>
                                      </button>
                                      <button type="button" class="wn-vs-track-fav${isFav ? " is-liked" : ""}" data-fav-track="${esc(tr.id)}" aria-label="${isFav ? "取消喜欢" : "加入喜欢"}" title="${isFav ? "取消喜欢" : "加入喜欢"}">
                                        <span class="wn-vs-svg">${isFav ? VS_ICO.heartFilled : VS_ICO.heart}</span>
                                      </button>
                                      <button type="button" class="wn-vs-track-del" data-del-track="${esc(tr.id)}" aria-label="删除唱片" title="从云盘移除">
                                        <span class="wn-vs-svg">${VS_ICO.close}</span>
                                      </button>
                                    </div>
                                  `;
                                })
                                .join("")}
                            </div>`
                          : favFilterOnly && !searchQuery
                            ? `<div class="wn-vs-empty">喜欢列表还是空的，点曲目右侧 ♡ 即可收藏你们的专属歌单</div>`
                            : searchQuery
                              ? `<div class="wn-vs-empty">没有搜到「${esc(searchQuery)}」，切到「点歌纸条」记下来吧</div>`
                              : `<div class="wn-vs-empty">云盘唱片架已就绪，点上方上传图标导入 MP3 文件夹即可</div>`
                    }
                  </div>`
                : `<div class="wn-vs-notes-panel">
                    <form id="wn-vs-note-form" class="wn-vs-note-form">
                      <div class="wn-vs-note-row2">
                        <input id="wn-vsn-song" type="text" maxlength="72" placeholder="想听的歌名（如：晴天）" required>
                        <input id="wn-vsn-artist" type="text" maxlength="48" placeholder="歌手（选填）">
                      </div>
                      <input id="wn-vsn-msg" type="text" maxlength="160" placeholder="给${esc(otherName)}留句小纸条（选填）">
                      <button type="submit" class="wn-btn-primary wn-btn-sm wn-btn-full">贴一张点歌纸条</button>
                    </form>
                    ${
                      sortedNotes.length
                        ? `<div class="wn-vs-note-list">
                            ${sortedNotes
                              .map((n) => {
                                const who = n.by === "her" ? herName : himName;
                                const isPlayed = n.status === "played";
                                const matched = findMatchingTrack(n.song, n.artist);
                                return `
                                  <div class="wn-vs-note-card${isPlayed ? " is-played" : ""}${n.by === "her" ? " is-her" : " is-him"}">
                                    <div class="wn-vsn-top">
                                      <span class="wn-vsn-who">${esc(who)}点歌</span>
                                      <span class="wn-vsn-status">${isPlayed ? "已一起听过" : "想听"}</span>
                                    </div>
                                    <div class="wn-vsn-title">
                                      <strong>《${esc(n.song)}》</strong>
                                      ${n.artist ? `<em>${esc(n.artist)}</em>` : ""}
                                    </div>
                                    ${n.message ? `<p class="wn-vsn-msg">“${esc(n.message)}”</p>` : ""}
                                    <div class="wn-vsn-acts">
                                      ${
                                        matched
                                          ? `<button type="button" class="wn-vsn-play-btn" data-note-play="${esc(matched.id)}" data-note-id="${esc(n.id)}">立即播放</button>`
                                          : ""
                                      }
                                      <button type="button" class="wn-vsn-act-btn" data-note-toggle="${esc(n.id)}" data-next-status="${isPlayed ? "wish" : "played"}">
                                        ${isPlayed ? "再听一次" : "标记已听"}
                                      </button>
                                      <button type="button" class="wn-vsn-del-btn" data-note-del="${esc(n.id)}" aria-label="删除小纸条">
                                        <span class="wn-vs-svg">${VS_ICO.close}</span>
                                      </button>
                                    </div>
                                  </div>
                                `;
                              })
                              .join("")}
                          </div>`
                        : `<div class="wn-vs-empty">还没有点歌纸条，写下一首想和${esc(otherName)}一起听的歌吧</div>`
                    }
                  </div>`
            }
            <button type="button" class="wn-spot-flip-btn" id="wn-vs-spot-turntable">
              <span>💿 掀开唱片机底座 / 翻翻夹层</span>
              <em>翻找或藏小秘密 ›</em>
            </button>
          </div>
        `;

        // Playback controls
        body.querySelector("#wn-vs-spot-turntable")?.addEventListener("click", () => {
          if (this.musicUnsub) { try { this.musicUnsub(); } catch {} this.musicUnsub = null; }
          CD.CottageAudio.playFoley("chime");
          this.openRugSecretModal("spot", null, "turntable");
        });
        body.querySelector("#wn-vs-local-mute")?.addEventListener("click", async () => {
          await this.toggleLocalMuteAction();
          renderStudio();
        });
        body.querySelector("#wn-vs-hero-fav")?.addEventListener("click", () => {
          if (!activeTrack?.id) return;
          this.toggleTrackFavorite(activeTrack.id);
          renderStudio();
        });
        body.querySelector("#wn-vs-play")?.addEventListener("click", async () => {
          if (activeTrack) {
            if (ms.playing && ms.track?.id === activeTrack.id) {
              if (this.coListeningWith) {
                CD.CottageAudio.setLocalMute(true);
                CD.CottageAudio.pauseCloudTrack();
                this.host.showToast(`🔇 已仅本机静音暂停，不打扰${this.coListeningWith}继续听歌`, 2400);
              } else {
                CD.CottageAudio.pauseCloudTrack();
                this.broadcastLiveSync({ playing: false, track: activeTrack, positionSec: ms.currentTime });
              }
            } else {
              if (CD.CottageAudio.localMuted) CD.CottageAudio.setLocalMute(false);
              this.coListeningWith = "";
              this.remoteLiveSync = null;
              const ok = await CD.CottageAudio.playCloudTrack(activeTrack, { fadeIn: true });
              if (!ok) this.host.showToast("音频加载失败，请检查云盘连接或稍后重试");
              else this.broadcastLiveSync({ playing: true, track: activeTrack, positionSec: CD.CottageAudio.getMusicState().currentTime });
            }
          } else {
            if (CD.CottageAudio.isPlaying) {
              CD.CottageAudio.stopAll();
            } else {
              if (!Object.values(curLevels).some((v) => v > 0.02)) { curLevels.fireplace = 0.42; curLevels.piano = 0.42; }
              CD.CottageAudio.startMixer(curLevels);
              this.host.showToast("♫ 内置黑胶暖音已响起 ✦", 2000);
            }
          }
          this.syncState(false);
          this.syncTurntableVisual();
          renderStudio();
        });
        body.querySelector("#wn-vs-prev")?.addEventListener("click", () => playByOffset(-1));
        body.querySelector("#wn-vs-next")?.addEventListener("click", () => playByOffset(1));
        body.querySelector("#wn-vs-loop")?.addEventListener("click", () => {
          const order = ["shuffle", "list", "single"];
          const next = order[(order.indexOf(CD.CottageAudio.musicLoopMode || "shuffle") + 1) % order.length];
          CD.CottageAudio.setMusicLoopMode(next);
          persistMusicPrefsCloud({ loopMode: next });
          const modeLabel = next === "shuffle" ? "随机播放" : next === "list" ? "列表循环" : "单曲循环";
          this.host.showToast(`已切换为「${modeLabel}」`, 1500);
          renderStudio();
        });

        const seekInput = body.querySelector("#wn-vs-seek");
        if (seekInput) {
          seekInput.addEventListener("pointerdown", () => { isSeeking = true; });
          const endSeek = () => {
            if (!isSeeking) return;
            isSeeking = false;
            const msAfter = CD.CottageAudio.getMusicState();
            if (msAfter.playing && msAfter.track) {
              this.broadcastLiveSync({ playing: true, track: msAfter.track, positionSec: msAfter.currentTime });
            }
          };
          seekInput.addEventListener("pointerup", endSeek);
          seekInput.addEventListener("pointercancel", endSeek);
          seekInput.addEventListener("change", endSeek);
          seekInput.addEventListener("input", (ev) => {
            const dur = CD.CottageAudio.getMusicState().duration;
            if (dur > 0) CD.CottageAudio.seekCloudTrack((Number(ev.target.value) / 1000) * dur);
          });
        }

        // Volume slider, mute toggle & quick presets (instant local persist + debounced cloud sync!)
        const scheduleCloudVolSync = (v) => {
          if (this.volSyncTimer) clearTimeout(this.volSyncTimer);
          this.volSyncTimer = window.setTimeout(() => {
            this.volSyncTimer = 0;
            persistMusicPrefsCloud({ volume: v });
          }, 350);
        };
        const volInput = body.querySelector("#wn-vs-vol");
        if (volInput) {
          const handleVolEv = (ev) => {
            const pctVal = Number(ev.target.value);
            const v = pctVal / 100;
            CD.CottageAudio.setMusicVolume(v);
            const lbl = body.querySelector("#wn-vs-vol-val");
            if (lbl) lbl.textContent = `${pctVal}%`;
            const mBtn = body.querySelector("#wn-vs-mute");
            if (mBtn) {
              mBtn.classList.toggle("is-muted", pctVal <= 0);
              const sEl = mBtn.querySelector(".wn-vs-svg");
              if (sEl) sEl.innerHTML = pctVal <= 0 ? VS_ICO.volMute : pctVal <= 40 ? VS_ICO.volLow : VS_ICO.volHigh;
            }
            body.querySelectorAll("[data-vol-preset]").forEach((b) => {
              const pv = Number(b.dataset.volPreset);
              const active = (pv === 20 && pctVal > 0 && pctVal <= 30) || (pv === 55 && pctVal > 30 && pctVal <= 72) || (pv === 100 && pctVal > 72);
              b.classList.toggle("is-active", active);
            });
            scheduleCloudVolSync(v);
          };
          volInput.addEventListener("input", handleVolEv);
          volInput.addEventListener("change", handleVolEv);
        }
        body.querySelector("#wn-vs-mute")?.addEventListener("click", () => {
          const nextV = CD.CottageAudio.toggleMute();
          scheduleCloudVolSync(nextV);
          renderStudio();
        });
        body.querySelectorAll("[data-vol-preset]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const v = Number(btn.dataset.volPreset) / 100;
            CD.CottageAudio.setMusicVolume(v);
            scheduleCloudVolSync(v);
            renderStudio();
          });
        });

        // Collapsible Ambient Mixer & Import Tray toggles
        body.querySelector("#wn-vs-ambient-toggle")?.addEventListener("click", () => {
          showAmbientDrawer = !showAmbientDrawer;
          renderStudio();
        });
        body.querySelector("#wn-vs-import-toggle")?.addEventListener("click", () => {
          showImportTray = !showImportTray;
          renderStudio();
        });

        // Background Play & Daily Auto-Shuffle Compact Pills
        body.querySelector("#wn-vs-bg-pill")?.addEventListener("click", () => {
          const on = CD.CottageAudio.backgroundPlay === false;
          CD.CottageAudio.setBackgroundPlay(on);
          persistMusicPrefsCloud({ backgroundPlay: on });
          this.host.showToast(
            on
              ? (CD.CottageAudio.isIOSDevice?.() ? "已开启后台与锁屏播放（音量请用手机侧键调节）" : "已开启退到后台继续播放")
              : "已关闭后台播放（切到后台时自动暂停）",
            2400
          );
          renderStudio();
        });
        body.querySelector("#wn-vs-favonly-pill")?.addEventListener("click", () => {
          const next = !CD.CottageAudio.favoritesOnly;
          const likedCnt = this.cloudTracks.length
            ? this.cloudTracks.filter((tr) => CD.CottageAudio.isFavoriteTrack?.(tr.id)).length
            : (CD.CottageAudio.getFavoriteTrackIds?.().length || 0);
          if (next && likedCnt === 0) {
            this.host.showToast("还没有喜欢的唱片，点 ♡ 收藏几首即可只放喜欢列表", 2400);
            return;
          }
          CD.CottageAudio.setFavoritesOnly?.(next);
          persistMusicPrefsCloud({ favoritesOnly: next });
          this.syncTurntableVisual();
          this.host.showToast(
            next ? `♥ 已开启「只放喜欢」模式（共 ${likedCnt} 首）` : "已切回全部云盘曲库播放",
            2200
          );
          renderStudio();
        });
        body.querySelector("#wn-vs-auto-pill")?.addEventListener("click", () => {
          const on = !CD.CottageAudio.autoPlayDaily;
          CD.CottageAudio.setAutoPlayDaily(on);
          persistMusicPrefsCloud({ autoPlayDaily: on });
          this.host.showToast(on ? "已开启每日首次进暖居自动随机开播" : "已关闭每日首进自动播放", 2000);
          renderStudio();
        });
        body.querySelector("#wn-vs-fav-filter")?.addEventListener("click", () => {
          favFilterOnly = !favFilterOnly;
          renderStudio();
        });

        // Studio tabs
        body.querySelectorAll("[data-vs-tab]").forEach((btn) => {
          btn.addEventListener("click", () => {
            activeTab = btn.dataset.vsTab === "notes" ? "notes" : "library";
            renderStudio();
          });
        });

        // Search box (preserves cursor focus seamlessly without losing typing!)
        const searchInp = body.querySelector("#wn-vs-search");
        if (searchInp) {
          searchInp.addEventListener("input", (ev) => {
            searchQuery = ev.target.value;
            const pos = ev.target.selectionStart || searchQuery.length;
            renderStudio();
            const nextInp = body.querySelector("#wn-vs-search");
            if (nextInp) {
              nextInp.focus();
              try { nextInp.setSelectionRange(pos, pos); } catch {}
            }
          });
        }

        body.querySelector("#wn-vs-refresh")?.addEventListener("click", () => fetchCloudTracks(true));
        body.querySelector("#wn-vs-folder")?.addEventListener("change", (ev) => {
          if (ev.target.files?.length) runAudioBatchUpload(ev.target.files);
          ev.target.value = "";
        });
        body.querySelector("#wn-vs-file")?.addEventListener("change", (ev) => {
          if (ev.target.files?.length) runAudioBatchUpload(ev.target.files);
          ev.target.value = "";
        });

        body.querySelectorAll("[data-play-track]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const tr = this.cloudTracks.find((x) => x.id === btn.dataset.playTrack);
            if (!tr) return;
            if (ms.track?.id === tr.id && ms.playing) {
              if (this.coListeningWith) {
                CD.CottageAudio.setLocalMute(true);
                CD.CottageAudio.pauseCloudTrack();
                this.host.showToast(`🔇 已仅本机静音暂停，不打扰${this.coListeningWith}继续听歌`, 2400);
              } else {
                CD.CottageAudio.pauseCloudTrack();
                this.broadcastLiveSync({ playing: false, track: tr, positionSec: ms.currentTime });
              }
            } else {
              if (CD.CottageAudio.localMuted) CD.CottageAudio.setLocalMute(false);
              this.coListeningWith = "";
              this.remoteLiveSync = null;
              const ok = await CD.CottageAudio.playCloudTrack(tr, { fadeIn: false });
              if (ok) this.broadcastLiveSync({ playing: true, track: tr, positionSec: 0 });
            }
            this.syncState(false);
            this.syncTurntableVisual();
            renderStudio();
          });
        });

        body.querySelectorAll("[data-fav-track]").forEach((btn) => {
          btn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            const tid = btn.dataset.favTrack;
            if (!tid) return;
            this.toggleTrackFavorite(tid);
            renderStudio();
          });
        });

        body.querySelectorAll("[data-del-track]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const tid = btn.dataset.delTrack;
            if (!tid) return;
            if (btn.dataset.armed !== "1") {
              btn.dataset.armed = "1";
              const orig = btn.textContent;
              btn.textContent = "确认？";
              window.setTimeout(() => {
                if (btn.dataset.armed === "1") {
                  btn.dataset.armed = "";
                  btn.textContent = orig;
                }
              }, 3200);
              return;
            }
            btn.dataset.armed = "";
            btn.disabled = true;
            const res = await this.host.apiFetch(`/music/${encodeURIComponent(tid)}`, { method: "DELETE" });
            if (res.ok) {
              if (CD.CottageAudio.musicTrack?.id === tid) CD.CottageAudio.stopCloudTrack();
              this.cloudTracks = this.cloudTracks.filter((x) => x.id !== tid);
              this.host.showToast("已从云盘唱片架移除", 1800);
              this.syncTurntableVisual();
              renderStudio();
            } else {
              btn.disabled = false;
            }
          });
        });

        // Song Request Little Notes Form & Actions
        body.querySelector("#wn-vs-note-form")?.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const song = body.querySelector("#wn-vsn-song")?.value?.trim() || "";
          const artist = body.querySelector("#wn-vsn-artist")?.value?.trim() || "";
          const message = body.querySelector("#wn-vsn-msg")?.value?.trim() || "";
          if (!song) return;
          const res = await this.host.apiFetch("/music/notes", {
            method: "POST",
            body: JSON.stringify({ song, artist, message })
          });
          if (res.ok && Array.isArray(res.data?.songNotes)) {
            this.songNotes = res.data.songNotes;
            if (res.data.cottageV2) st.cottageV2 = res.data.cottageV2;
            const matched = findMatchingTrack(song, artist);
            this.host.showToast(
              matched ? `💌 已记下《${song}》，曲库里正好有这首，可直接播放 ✦` : `💌 已贴好点歌小纸条《${song}》✦`,
              2600
            );
            this.syncTurntableVisual();
            renderStudio();
          } else {
            this.host.showToast(res.data?.error || "保存点歌纸条失败");
          }
        });

        body.querySelectorAll("[data-note-play]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const tr = this.cloudTracks.find((x) => x.id === btn.dataset.notePlay);
            if (!tr) return;
            this.coListeningWith = "";
            const ok = await CD.CottageAudio.playCloudTrack(tr, { fadeIn: true });
            if (ok) this.broadcastLiveSync({ playing: true, track: tr, positionSec: 0 });
            this.host.showToast(`♫ 正在为你播放《${tr.title}》✦`, 2200);
            this.syncTurntableVisual();
            renderStudio();
          });
        });

        body.querySelectorAll("[data-note-toggle]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const nid = btn.dataset.noteToggle;
            const nextStatus = btn.dataset.nextStatus || "played";
            const res = await this.host.apiFetch(`/music/notes/${encodeURIComponent(nid)}`, {
              method: "PUT",
              body: JSON.stringify({ status: nextStatus })
            });
            if (res.ok && Array.isArray(res.data?.songNotes)) {
              this.songNotes = res.data.songNotes;
              if (res.data.cottageV2) st.cottageV2 = res.data.cottageV2;
              this.syncTurntableVisual();
              renderStudio();
            }
          });
        });

        body.querySelectorAll("[data-note-del]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const nid = btn.dataset.noteDel;
            const res = await this.host.apiFetch(`/music/notes/${encodeURIComponent(nid)}`, { method: "DELETE" });
            if (res.ok && Array.isArray(res.data?.songNotes)) {
              this.songNotes = res.data.songNotes;
              if (res.data.cottageV2) st.cottageV2 = res.data.cottageV2;
              this.syncTurntableVisual();
              renderStudio();
            }
          });
        });

        // Ambient white noise mixer
        const masterBtn = body.querySelector("#wn-mix-master-btn");
        masterBtn?.addEventListener("click", () => {
          if (CD.CottageAudio.isPlaying) {
            CD.CottageAudio.stopMixer?.();
            this.host.showToast("已关闭客厅环境白噪音");
          } else {
            if (!Object.values(curLevels).some((v) => v > 0.02)) { curLevels.fireplace = 0.45; curLevels.piano = 0.35; }
            CD.CottageAudio.startMixer(curLevels);
            this.host.showToast("♫ 客厅治愈环境音已开启 ✦");
          }
          this.syncState(false);
          renderStudio();
        });

        body.querySelectorAll("[data-mix-ch]").forEach((rng) => {
          rng.addEventListener("input", () => {
            const ch = rng.dataset.mixCh;
            const v = Number(rng.value) / 100;
            curLevels[ch] = v;
            const lbl = body.querySelector(`[data-mix-val="${ch}"]`);
            if (lbl) lbl.textContent = `${rng.value}%`;
            if (!CD.CottageAudio.isPlaying && v > 0.02) {
              CD.CottageAudio.startMixer(curLevels);
            } else {
              CD.CottageAudio.applyLevels(curLevels);
            }
            this.syncState(false);
          });
        });

        body.querySelector("#wn-mix-save-btn")?.addEventListener("click", async () => {
          const msNow = CD.CottageAudio.getMusicState();
          const pRes = await this.host.apiFetch("/home/prefs", {
            method: "PUT",
            body: JSON.stringify({
              mixer: curLevels,
              music: {
                trackId: msNow.track?.id || savedMusic.trackId || "",
                trackTitle: msNow.track?.title || savedMusic.trackTitle || "",
                loopMode: msNow.loopMode || "shuffle",
                volume: msNow.volume ?? 0.28,
                backgroundPlay: msNow.backgroundPlay !== false,
                autoPlayDaily: msNow.autoPlayDaily !== false
              }
            })
          });
          if (pRes.ok && pRes.data?.cottageV2) st.cottageV2 = pRes.data.cottageV2;
          this.host.showToast("✦ 黑胶设置与环境音配方已保存", 2000);
          this.syncState(false);
        });
      };

      const fetchCloudTracks = async (force = false) => {
        if (this.musicLoaded && !force) return;
        loadingCloud = true;
        renderStudio();
        await this.ensureCloudTracksLoaded(force);
        loadingCloud = false;
        if (!body.querySelector(".wn-vinyl-studio")) return;
        renderStudio();
      };

      if (this.musicUnsub) { try { this.musicUnsub(); } catch {} this.musicUnsub = null; }
      this.musicUnsub = CD.CottageAudio.onMusicChange((snap, reason) => {
        // Auto-detach listener once modal closes or switches away so zero background DOM work runs!
        if (!body.querySelector(".wn-vinyl-studio")) {
          if (this.musicUnsub) { try { this.musicUnsub(); } catch {} this.musicUnsub = null; }
          return;
        }
        const curEl = body.querySelector("#wn-vs-cur");
        const durEl = body.querySelector("#wn-vs-dur");
        const seekEl = body.querySelector("#wn-vs-seek");
        if (curEl) curEl.textContent = fmtSec(snap.currentTime);
        if (durEl) durEl.textContent = fmtSec(snap.duration);
        if (seekEl && !isSeeking && snap.duration > 0) {
          seekEl.value = String(Math.round((snap.currentTime / snap.duration) * 1000));
        }
        if (reason === "state") {
          const playBtn = body.querySelector("#wn-vs-play");
          const discWrap = body.querySelector(".wn-vs-disc-wrap");
          const anyPlaying = CD.CottageAudio.hasActiveSound();
          const nowTrackPlaying = Boolean(snap.playing || (!snap.track && anyPlaying));
          if (playBtn) {
            playBtn.classList.toggle("is-playing", nowTrackPlaying);
            playBtn.setAttribute("aria-label", nowTrackPlaying ? "暂停" : "播放");
            playBtn.innerHTML = `<span class="wn-vs-svg">${nowTrackPlaying ? VS_ICO.pause : VS_ICO.play}</span>`;
          }
          if (discWrap) discWrap.classList.toggle("is-spinning", anyPlaying);
          if (snap.track?.id && snap.track.id !== lastRenderedTrackId && document.activeElement?.id !== "wn-vs-search") {
            renderStudio();
          }
        }
      });

      renderStudio();
      this.host.openModal("wn-simple-modal");
      fetchCloudTracks(false);
    }

    async openSnapshotModal() {
      CD.CottageAudio.playFoley("shutter");
      const sceneEl = this.container?.querySelector("#wn-cottage-scene");
      const st = this.host.getState();
      document.getElementById("wn-simple-title").textContent = "一键抓拍 · 温馨小屋纪念拍立得";
      const body = document.getElementById("wn-simple-body");
      body.innerHTML = `<div class="wn-empty" style="padding:2rem;"><p>✦ 正在暗房定格此刻的小屋光影与糯米、豆包…</p></div>`;
      this.host.openModal("wn-simple-modal");

      const snap = await CD.renderCottagePolaroid(sceneEl, st);
      body.innerHTML = `
        <div class="wn-form-stack">
          <img class="wn-polaroid-snap-img" src="${snap.imageData}" alt="小屋纪念拍立得">
          <div style="display:flex;flex-wrap:wrap;gap:0.55rem;justify-content:center;">
            <button type="button" class="wn-ghost-btn" id="wn-snap-dl-btn">保存高清图到相册</button>
            <button type="button" class="wn-btn-primary" id="wn-snap-save-gal-btn">✦ 一键存入「影壁」珍藏</button>
          </div>
        </div>
      `;
      body.querySelector("#wn-snap-dl-btn")?.addEventListener("click", () => {
        const a = document.createElement("a");
        const ext = snap.imageData.startsWith("data:image/jpeg") ? "jpg" : "webp";
        a.download = `qianli-nuanju-cottage-${CD.getBeijingNow().toISOString().slice(0, 10)}.${ext}`;
        a.href = snap.imageData;
        a.click();
        this.host.showToast("📷 小屋纪念拍立得已下载！");
      });
      body.querySelector("#wn-snap-save-gal-btn")?.addEventListener("click", async (ev) => {
        const btn = ev.currentTarget;
        btn.disabled = true;
        btn.textContent = "正在收入影壁…";
        const res = await this.host.apiFetch("/photos", {
          method: "POST",
          body: JSON.stringify({
            thumbData: snap.thumbData,
            imageData: snap.imageData,
            width: snap.width,
            height: snap.height,
            dominantColor: "#C59A5B",
            takenDate: CD.getBeijingNow().toISOString().slice(0, 10),
            city: st.viewer.role === "him" ? st.profile?.him?.city || "上海" : st.profile?.her?.city || "太原",
            caption: snap.caption,
            tags: ["温馨小屋", "猫狗暖窝"],
            frameStyle: "polaroid",
            filterStyle: "original",
            isMoment: true
          })
        });
        if (res.ok) {
          this.host.closeModal("wn-simple-modal");
          await this.host.refreshAll();
          this.host.showToast("✦ 这帧小屋拍立得已永久收入「影壁」！暖意 +25", 2800);
        } else {
          btn.disabled = false;
          btn.textContent = "✦ 一键存入「影壁」珍藏";
          this.host.showToast(res.data?.error || "保存失败");
        }
      });
    }

    openDecorModal(initialSlot = "wallpaper") {
      this.decorActiveSlot = initialSlot;
      const renderBody = () => {
        const st = this.host.getState();
        const home = st.home;
        const unlocked = new Set(home?.unlocked || []);
        const curSlot = CD.DECOR_SLOTS.find((s) => s.key === this.decorActiveSlot) || CD.DECOR_SLOTS[0];
        const equippedId = home?.decor?.[curSlot.key];

        document.getElementById("wn-simple-title").textContent = `小屋软装工坊 · 当前暖意 ✦ ${home?.warmth || 0}`;
        const body = document.getElementById("wn-simple-body");
        body.innerHTML = `
          <div class="wn-form-stack">
            <div class="wn-decor-tabs">
              ${CD.DECOR_SLOTS.map(
                (s) => `<button type="button" class="wn-mini-tab${s.key === curSlot.key ? " is-active" : ""}" data-dec-slot="${s.key}">${esc(s.label)}</button>`
              ).join("")}
            </div>
            <div class="wn-decor-grid">
              ${curSlot.items
                .map((it) => {
                  const isEquipped = equippedId === it.id;
                  const isUnlocked = it.cost === 0 || unlocked.has(`${curSlot.key}:${it.id}`);
                  return `
                    <button type="button" class="wn-decor-card${isEquipped ? " is-equipped" : ""}" data-dec-pick="${it.id}">
                      <span class="wn-decor-swatch" style="background:${it.swatch};"></span>
                      <span class="wn-decor-info"><strong>${esc(it.label)}</strong><small>${esc(it.desc)}</small></span>
                      <span class="wn-decor-price">${isEquipped ? "已布置" : isUnlocked ? "换上" : `✦ ${it.cost}`}</span>
                    </button>`;
                })
                .join("")}
            </div>
            <p class="wn-auth-hint" style="text-align:left;margin:0.15rem 0 0;">
              💡 暖意值全部由你们的真实生活自然累积：传合影 +25、记相聚 +40、云干杯 +18、双人接力撸宠再送 +25！
            </p>
          </div>
        `;
        body.querySelectorAll("[data-dec-slot]").forEach((b) => {
          b.addEventListener("click", () => { this.decorActiveSlot = b.dataset.decSlot; renderBody(); });
        });
        body.querySelectorAll("[data-dec-pick]").forEach((b) => {
          b.addEventListener("click", async () => {
            const res = await this.host.apiFetch("/home/decor", { method: "PUT", body: JSON.stringify({ slot: curSlot.key, itemId: b.dataset.decPick }) });
            if (!res.ok) { this.host.showToast(res.data?.error || "切换失败"); return; }
            const state = this.host.getState();
            state.home = res.data.home;
            if (res.data.petLogs) state.petLogs = res.data.petLogs;
            CD.CottageAudio.playFoley("chime");
            this.syncState(false);
            renderBody();
            this.host.showToast(res.data.newlyUnlocked ? "✦ 新软装已解锁并布置进小屋！" : "✦ 小屋已换上新装扮！");
          });
        });
      };
      renderBody();
      this.host.openModal("wn-simple-modal");
    }

    openPetsModal(tab = "profile") {
      let curTab = tab;
      const renderBody = () => {
        const st = this.host.getState();
        const pets = st.pets || [];
        const home = st.home;
        const unlocked = new Set(home?.unlocked || []);
        const myRole = st.viewer?.role || "him";
        const otherCity = myRole === "him" ? st.profile?.her?.city || "太原" : st.profile?.him?.city || "上海";
        const otherName = myRole === "him" ? st.profile?.her?.name || "娜娜" : st.profile?.him?.name || "振国";

        document.getElementById("wn-simple-title").textContent = "猫狗暖窝 · 养成与跨城串门";
        const body = document.getElementById("wn-simple-body");
        const allPostcards = pets.flatMap((p) => p.postcards || []).sort((a, b) => (b.receivedAt || "").localeCompare(a.receivedAt || ""));

        let innerHtml = "";
        if (curTab === "profile") {
          innerHtml = `
            <div class="wn-pet-cards-grid">
              ${pets.map((pet) => {
                const breedsObj = pet.species === "cat" ? CD.CAT_BREEDS : CD.DOG_BREEDS;
                const avatar = pet.species === "cat" ? CD.buildCatSvg(pet, { idPrefix: "md" }) : CD.buildDogSvg(pet, { idPrefix: "md" });
                return `
                  <div class="wn-pet-panel-card">
                    <div class="wn-pet-panel-head">
                      <div class="wn-pet-avatar-box">${avatar}</div>
                      <div style="flex:1;min-width:0;">
                        <strong style="font-family:var(--font-serif);font-size:1rem;">${esc(pet.name)}</strong>
                        <div style="font-size:0.73rem;color:var(--gold);margin-top:2px;">Lv.${pet.level} · ${esc(pet.stage)}</div>
                      </div>
                    </div>
                    <div class="wn-pet-bars">
                      <div class="wn-pet-bar-row"><span>亲密度</span><div class="wn-pet-track"><div class="wn-pet-fill" style="width:${pet.affection}%;"></div></div><span>${pet.affection}</span></div>
                      <div class="wn-pet-bar-row"><span>暖饱度</span><div class="wn-pet-track"><div class="wn-pet-fill" style="width:${pet.satiety}%;"></div></div><span>${pet.satiety}</span></div>
                      <div class="wn-pet-bar-row"><span>成长值</span><div class="wn-pet-track"><div class="wn-pet-fill" style="width:${pet.progressPct}%;"></div></div><span>${pet.progressPct}%</span></div>
                    </div>
                    <label class="wn-field"><span>昵称</span><input type="text" maxlength="16" value="${esc(pet.name)}" data-pet-name-in="${esc(pet.id)}"></label>
                    <label class="wn-field"><span>品种</span>
                      <select data-pet-breed-in="${esc(pet.id)}">
                        ${Object.values(breedsObj).map((b) => `<option value="${b.id}" ${b.id === pet.breed ? "selected" : ""}>${esc(b.label)} · ${esc(b.desc)}</option>`).join("")}
                      </select>
                    </label>
                    <label class="wn-field"><span>小配饰（暖意 ✦ ${home?.warmth || 0}）</span>
                      <select data-pet-acc-in="${esc(pet.id)}">
                        ${CD.PET_ACCESSORIES.map((a) => {
                          const owned = a.cost === 0 || unlocked.has(`acc:${a.id}`);
                          return `<option value="${a.id}" ${a.id === pet.accessory ? "selected" : ""}>${esc(a.label)}${owned ? "" : ` (✦ ${a.cost} 解锁)`}</option>`;
                        }).join("")}
                      </select>
                    </label>
                    <button type="button" class="wn-btn-primary wn-btn-sm" data-pet-save="${esc(pet.id)}">保存${esc(pet.name)}装扮</button>
                  </div>`;
              }).join("")}
            </div>`;
        } else if (curTab === "visit") {
          const giftPresets = CD.VISIT_GIFTS[myRole] || CD.VISIT_GIFTS.him;
          const activeIncoming = pets.find((p) => p.visit?.active && p.visit.toRole === myRole);
          innerHtml = `
            <div class="wn-form-stack">
              ${activeIncoming ? `<div class="wn-visit-banner"><div><strong style="font-family:var(--font-serif);color:var(--rose);">🎒 ${esc(activeIncoming.name)}从${esc(activeIncoming.visit.fromCity)}带来「${esc(activeIncoming.visit.gift)}」！</strong><p style="margin:0.25rem 0 0;font-size:0.82rem;color:var(--text);">“${esc(activeIncoming.visit.message)}”</p></div><button type="button" class="wn-btn-primary wn-btn-sm" data-recv-btn="${esc(activeIncoming.id)}">迎进屋收下 ✦</button></div>` : ""}
              <form id="wn-visit-form" class="wn-form-stack">
                <label class="wn-field"><span>派哪只小家伙去${esc(otherCity)}看${esc(otherName)}？</span>
                  <select id="wn-visit-pet">${pets.map((p) => `<option value="${esc(p.id)}">${p.species === "cat" ? "🐱" : "🐶"} ${esc(p.name)}（Lv.${p.level}）</option>`).join("")}</select>
                </label>
                <label class="wn-field"><span>往小书包里塞一份城市伴手礼</span>
                  <input id="wn-visit-gift" type="text" maxlength="40" value="${esc(giftPresets[0])}">
                  <div class="wn-pill-choices" style="margin-top:0.35rem;">${giftPresets.map((g) => `<button type="button" data-gift-pick="${esc(g)}">${esc(g)}</button>`).join("")}</div>
                </label>
                <label class="wn-field"><span>给${esc(otherName)}带一句悄悄话</span><textarea id="wn-visit-msg" rows="2" maxlength="160" placeholder="让小家伙替你跨越千里送去拥抱…"></textarea></label>
                <button type="submit" class="wn-btn-primary wn-btn-full">背上小书包，出发去${esc(otherCity)} ✦</button>
              </form>
            </div>`;
        } else {
          innerHtml = allPostcards.length
            ? `<div class="wn-form-stack">${allPostcards.map((c) => `<div class="wn-log-item" style="display:grid;gap:0.3rem;padding:0.75rem 0.9rem;"><div style="display:flex;justify-content:space-between;align-items:center;"><strong style="color:var(--gold);">${c.species === "cat" ? "🐱" : "🐶"} ${esc(c.petName)} · ${esc(c.fromCity)} → ${esc(c.toCity)}</strong><small>${esc(c.date || "")}</small></div><div style="font-size:0.84rem;color:var(--text-strong);">伴手礼：${esc(c.gift)}</div><div style="font-size:0.8rem;color:var(--muted);">“${esc(c.message)}”</div></div>`).join("")}</div>`
            : `<div class="wn-empty" style="padding:1.6rem;"><p>派糯米或豆包坐高铁去对方城市串门一次，就能收集第一张双城旅行明信片 ✦</p></div>`;
        }

        body.innerHTML = `
          <div class="wn-form-stack">
            <div class="wn-decor-tabs">
              <button type="button" class="wn-mini-tab${curTab === "profile" ? " is-active" : ""}" data-ptab="profile">双宠档案与换装</button>
              <button type="button" class="wn-mini-tab${curTab === "visit" ? " is-active" : ""}" data-ptab="visit">🚄 派宠跨城串门</button>
              <button type="button" class="wn-mini-tab${curTab === "postcards" ? " is-active" : ""}" data-ptab="postcards">📮 旅行明信片 (${allPostcards.length})</button>
            </div>
            ${innerHtml}
          </div>`;

        body.querySelectorAll("[data-ptab]").forEach((b) => b.addEventListener("click", () => { curTab = b.dataset.ptab; renderBody(); }));
        body.querySelectorAll("[data-pet-save]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const pid = btn.dataset.petSave;
            const res = await this.host.apiFetch(`/pets/${encodeURIComponent(pid)}`, {
              method: "PUT",
              body: JSON.stringify({
                name: body.querySelector(`[data-pet-name-in="${pid}"]`)?.value?.trim(),
                breed: body.querySelector(`[data-pet-breed-in="${pid}"]`)?.value,
                accessory: body.querySelector(`[data-pet-acc-in="${pid}"]`)?.value
              })
            });
            if (!res.ok) { this.host.showToast(res.data?.error || "保存失败"); return; }
            const state = this.host.getState();
            const idx = state.pets.findIndex((p) => p.id === pid);
            if (idx !== -1) state.pets[idx] = res.data.pet;
            if (res.data.home) state.home = res.data.home;
            this.syncState(false);
            renderBody();
            this.host.showToast(`✦ ${res.data.pet.name}的新造型已经更新啦！`);
          });
        });
        body.querySelectorAll("[data-gift-pick]").forEach((b) => b.addEventListener("click", () => { const inp = body.querySelector("#wn-visit-gift"); if (inp) inp.value = b.dataset.giftPick; }));
        body.querySelector("[data-recv-btn]")?.addEventListener("click", async (ev) => { await this.receivePetVisit(ev.currentTarget.dataset.recvBtn); curTab = "postcards"; renderBody(); });
        body.querySelector("#wn-visit-form")?.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const pid = body.querySelector("#wn-visit-pet").value;
          const res = await this.host.apiFetch(`/pets/${encodeURIComponent(pid)}/visit`, {
            method: "POST",
            body: JSON.stringify({ gift: body.querySelector("#wn-visit-gift").value.trim(), message: body.querySelector("#wn-visit-msg").value.trim() })
          });
          if (!res.ok) { this.host.showToast(res.data?.error || "出发失败"); return; }
          const state = this.host.getState();
          const idx = state.pets.findIndex((p) => p.id === pid);
          if (idx !== -1) state.pets[idx] = res.data.pet;
          if (res.data.home) state.home = res.data.home;
          if (res.data.petLogs) state.petLogs = res.data.petLogs;
          this.host.closeModal("wn-simple-modal");
          this.syncState(false);
          this.host.showToast(`🚄 ${res.data.pet.name}已背上小书包踏上去${otherCity}的旅途，等${otherName}拆礼物啦！`, 3000);
        });
      };
      renderBody();
      this.host.openModal("wn-simple-modal");
    }

    async receivePetVisit(petId) {
      const res = await this.host.apiFetch(`/pets/${encodeURIComponent(petId)}/visit/receive`, { method: "POST" });
      if (!res.ok) { this.host.showToast(res.data?.error || "签收失败"); return; }
      const st = this.host.getState();
      const idx = (st.pets || []).findIndex((p) => p.id === petId);
      if (idx !== -1) st.pets[idx] = res.data.pet;
      if (res.data.home) st.home = res.data.home;
      if (res.data.petLogs) st.petLogs = res.data.petLogs;
      CD.CottageAudio.playFoley("chime");
      this.syncState(false);
      this.spawnBurst(petId, "🎁", 5);
      this.showPetBubble(petId, `把「${res.data.postcard.gift}」平安送到啦！`, 4200);
      this.host.showToast(`✦ 收到来自${res.data.postcard.fromCity}的「${res.data.postcard.gift}」与旅行明信片！暖意 +25`, 3200);
    }

    openLampModal() {
      this.toggleLamp();
    }

    openFortuneModal() {
      const renderBody = () => {
        const st = this.host.getState();
        const fortune = st.home?.fortune || { customSlips: [], lastDrawn: null };
        document.getElementById("wn-simple-title").textContent = "茶几黄铜幸运签筒 · 今日约会灵感";
        const body = document.getElementById("wn-simple-body");
        body.innerHTML = `
          <div class="wn-form-stack">
            <div class="wn-fortune-card">${fortune.lastDrawn ? `“${esc(fortune.lastDrawn.text)}”` : "轻摇茶几上的黄铜签筒，抽一支属于今天的小确幸 ✦"}</div>
            <button type="button" class="wn-btn-primary wn-btn-full" id="wn-fortune-draw-btn">🎋 摇一摇 · 抽一支幸运签</button>
            <form id="wn-fortune-add-form" class="wn-prompt-form" style="margin-top:0.2rem;">
              <input id="wn-fortune-new-in" type="text" maxlength="80" placeholder="往签筒里塞一个你们专属的约会小点子…">
              <button type="submit" class="wn-ghost-btn">放进签筒</button>
            </form>
            <button type="button" class="wn-spot-flip-btn" id="wn-fortune-spot-art">
              <span>🎨 轻轻掀开左侧壁画背面</span>
              <em>翻找或藏小秘密 ›</em>
            </button>
          </div>`;
        body.querySelector("#wn-fortune-spot-art")?.addEventListener("click", () => {
          CD.CottageAudio.playFoley("chime");
          this.openRugSecretModal("spot", null, "left_art");
        });
        body.querySelector("#wn-fortune-draw-btn")?.addEventListener("click", async () => {
          CD.CottageAudio.playFoley("chime");
          const res = await this.host.apiFetch("/home/fortune/draw", { method: "POST" });
          if (res.ok && res.data?.home) { st.home = res.data.home; renderBody(); this.host.showToast("🎋 抽中一支今日幸运签 ✦"); }
        });
        body.querySelector("#wn-fortune-add-form")?.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const text = body.querySelector("#wn-fortune-new-in").value.trim();
          if (!text) return;
          const res = await this.host.apiFetch("/home/fortune/add", { method: "POST", body: JSON.stringify({ text }) });
          if (res.ok && res.data?.home) { st.home = res.data.home; body.querySelector("#wn-fortune-new-in").value = ""; this.host.showToast("✦ 已把你们的专属点子塞进签筒！"); }
        });
      };
      renderBody();
      this.host.openModal("wn-simple-modal");
    }

    openDiaryModal() {
      const st = this.host.getState();
      const diaryEntries = CD.buildPetDailyDiary(st);
      const logs = st.petLogs || [];
      const souvenirs = st.souvenirs || [];
      document.getElementById("wn-simple-title").textContent = "小宠每日视角日记 & 小屋手账";
      const body = document.getElementById("wn-simple-body");
      body.innerHTML = `
        <div class="wn-form-stack">
          ${diaryEntries.length ? `<div><span class="wn-kicker">PET'S SECRET DIARY · 糯米与豆包的今日观察</span><div style="display:grid;gap:0.55rem;margin-top:0.5rem;">${diaryEntries.map((d) => `<div class="wn-diary-card"><strong>${esc(d.author)}</strong>${esc(d.text)}</div>`).join("")}</div></div>` : ""}
          <div>
            <span class="wn-kicker">MANTEL SOUVENIRS · 相聚解锁的城市纪念摆件（${souvenirs.length}）</span>
            <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-top:0.45rem;">
              ${souvenirs.length ? souvenirs.map((s) => `<span class="wn-city-pill" title="${esc(s.desc)}">✦ ${esc(s.city)} · ${esc(s.name)}</span>`).join("") : `<span style="font-size:0.8rem;color:var(--muted);">完成一次相聚记录后，壁炉架会自动添置对应城市的纪念摆件 ✦</span>`}
            </div>
          </div>
          <div>
            <span class="wn-kicker">COZY LOGS · 小屋暖心动态</span>
            <div class="wn-log-feed" style="margin-top:0.45rem;">
              ${logs.map((l) => {
                let bj = "";
                const ms = Date.parse(l.createdAt || "");
                if (Number.isFinite(ms)) bj = new Date(ms + 8 * 3600 * 1000).toISOString().slice(5, 16).replace("T", " ");
                return `<div class="wn-log-item"><span>${esc(l.message)}</span><small>${esc(bj)}</small></div>`;
              }).join("")}
            </div>
          </div>
        </div>`;
      this.host.openModal("wn-simple-modal");
    }
  }

  LivingCottageController.computePeriodCareState = computePeriodCareState;
  window.WithNanaCottageController = LivingCottageController;
})();
