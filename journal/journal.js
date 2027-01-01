(function () {
  "use strict";

  const SSO = window.SanctuarySSO || null;
  const API_BASE = (SSO && SSO.API_BASE) || "/api/journal";
  const DARK_STORAGE_KEY = "homepage-dark-mode";
  const LIGHT_OVERRIDE_KEY = "study-light-override";
  const DRAFT_PREFIX = "journal-draft-v1:";
  const STUDY_SWR_KEY = "study-bootstrap-swr-v1";
  const STUDY_SWR_MAX_AGE_MS = 30 * 60 * 1000;

  const STUDY_CONSTRAINTS = Object.freeze({
    ASSET_VER: "20270101i",
    API_TIMEOUT_MS: 15000,
    BOOT_SAFETY_TIMEOUT_MS: 12000,
    DRAFT_DEBOUNCE_MS: 400,
    AUTOSAVE_DEBOUNCE_MS: 2200,
    READER_PREFETCH_DELAY_MS: 3500
  });

  // Dirty-view lazy rendering & O(1) index caches
  const dirtyViews = new Set(["review", "vault", "stats"]);
  let dataCacheVersion = 0;
  let draftSaveTimer = null;
  let editorDirtySeq = 0;
  const modalLastFocusMap = new Map();
  let readerLoadPromise = null;
  let readerCssLoaded = false;

  function bumpDataCaches() {
    dataCacheVersion += 1;
    groupedBooksCache.key = "";
    entriesByDateCache.key = "";
    habitCountByDateCache.key = "";
  }

  const entriesByDateCache = { key: "", map: new Map() };
  function getEntriesByDateMap() {
    const sig = `${dataCacheVersion}:${state.entries.length}`;
    if (entriesByDateCache.key === sig) return entriesByDateCache.map;
    const m = new Map();
    for (const e of state.entries) {
      if (!e || !e.entryDate) continue;
      let arr = m.get(e.entryDate);
      if (!arr) {
        arr = [];
        m.set(e.entryDate, arr);
      }
      arr.push(e);
    }
    entriesByDateCache.key = sig;
    entriesByDateCache.map = m;
    return m;
  }

  const habitCountByDateCache = { key: "", map: new Map() };
  function getCompletedHabitCountByDateMap() {
    const sig = `${dataCacheVersion}:${state.habitLogs.length}`;
    if (habitCountByDateCache.key === sig) return habitCountByDateCache.map;
    const m = new Map();
    for (const l of state.habitLogs) {
      if (l && l.completed && l.logDate) {
        m.set(l.logDate, (m.get(l.logDate) || 0) + 1);
      }
    }
    habitCountByDateCache.key = sig;
    habitCountByDateCache.map = m;
    return m;
  }

  const groupedBooksCache = { key: "", list: [] };

  function ensureReaderStylesheetLoaded() {
    if (readerCssLoaded || document.querySelector('link[href*="sanctuary-reader.css"]')) {
      readerCssLoaded = true;
      return;
    }
    readerCssLoaded = true;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `sanctuary-reader.css?v=${STUDY_CONSTRAINTS.ASSET_VER}`;
    document.head.appendChild(link);
  }

  function ensureStudyReaderLoaded() {
    if (window.StudyReader) return Promise.resolve(window.StudyReader);
    if (readerLoadPromise) return readerLoadPromise;
    ensureReaderStylesheetLoaded();
    readerLoadPromise = import(`./sanctuary-reader.js?v=${STUDY_CONSTRAINTS.ASSET_VER}`)
      .then(() => {
        bumpDataCaches();
        return window.StudyReader || null;
      })
      .catch((err) => {
        readerLoadPromise = null;
        console.warn("[StudyReader] lazy load failed:", err);
        return null;
      });
    return readerLoadPromise;
  }

  const TEMPLATE_META = {
    daily: {
      label: "每日手札",
      grids: [
        { id: "g1", prompt: "今日微光 · 关键推进", placeholder: "今天哪怕做成了一件小事，也值得被看见与肯定……" },
        { id: "g2", prompt: "核心新知 · 能力增量", placeholder: "今天学到的一个概念、方法、代码技巧或新视角……" },
        { id: "g3", prompt: "卡点觉察 · 根因反思", placeholder: "哪里卡住了或被消耗了？下次如何更从容地应对？" },
        { id: "g4", prompt: "情绪与精力注记", placeholder: "什么滋养了今天的我，什么耗散了注意力？" },
        { id: "g5", prompt: "阅读 / 文献一得", placeholder: "一页书、一篇论文或一句话带来的微小启发……" },
        { id: "g6", prompt: "明日锚点 · MIT", placeholder: "明天只要专注推进哪 1–2 件最关键的事，就算赢？" }
      ]
    },
    research: {
      label: "科研复盘",
      grids: [
        { id: "rs1", prompt: "问题与科学假设", placeholder: "今天聚焦的核心科学问题或模型假设是什么？" },
        { id: "rs2", prompt: "实验与代码进展", placeholder: "完成了哪些脚本、消融实验、数据处理或出图？" },
        { id: "rs3", prompt: "报错与避坑方案", placeholder: "踩了什么坑？根因与可复用的解决方案是什么？" },
        { id: "rs4", prompt: "论文与文献推进", placeholder: "精读了哪篇文献，或改通了哪一段论述逻辑？" },
        { id: "rs5", prompt: "关键物理 / 方法洞察", placeholder: "数据与曲线背后指向了什么本质机制？" },
        { id: "rs6", prompt: "下一步实验计划", placeholder: "明天回到工位后第一件可直接动手的动作……" }
      ]
    },
    reading: {
      label: "读书心得",
      grids: [
        { id: "r1", prompt: "核心命题与全书框架", placeholder: "作者最想回答的核心问题与底层逻辑脉络是什么？" },
        { id: "r2", prompt: "触动我的金句与片段", placeholder: "记下让你停顿思考的句子，以及为什么它击中了你……" },
        { id: "r3", prompt: "与我科研或生活的联结", placeholder: "书里的观点如何照见我当下的研究、习惯或困惑？" },
        { id: "r4", prompt: "转化为一条可执行行动", placeholder: "把阅读变成能力：未来一周我准备在哪件事上践行它？" }
      ]
    },
    review: {
      label: "阶段复盘",
      grids: [
        { id: "rv1", prompt: "本阶段最值得骄傲的突破", placeholder: "回顾这周 / 这个月，最令自己欣慰的成长与成果……" },
        { id: "rv2", prompt: "重复出现的模式与盲区", placeholder: "哪些低效惯性或情绪波动反复出现？如何从系统上修正？" },
        { id: "rv3", prompt: "已沉淀的方法与原则", placeholder: "哪些经验值得升级为个人知识卡片长期复用？" },
        { id: "rv4", prompt: "下阶段核心聚焦", placeholder: "下一阶段最重要的 1–3 个里程碑与节奏安排……" }
      ]
    }
  };

  const PROMPT_BANK = [
    "如果把今天拍成一帧画面，最值得留存的瞬间是什么？",
    "今天哪件事给我带来了心流体验？",
    "今天我在哪件事上消耗了多余精力，以后可以果断舍弃？",
    "今天对哪个既有观点产生了新的思考或修正？",
    "如果重过今天一次，我会在哪个节点做出不同选择？",
    "今天最值得感谢的人、事或某个微小善意是什么？",
    "今天我是否守住了最重要的深度专注时段？",
    "我最近一直在回避但其实只需要 15 分钟就能启动的事是什么？",
    "今天有什么经验值得提炼成「原则卡片」留给未来的自己？",
    "今天的身体状态（睡眠、饮食、运动）给了我什么信号？",
    "今天读到或听到的哪句话，最值得反复回味？",
    "当前科研 / 工作主线上，最关键的瓶颈究竟是什么？",
    "今天我为长期目标（半年或一年后的自己）投下的一票是什么？",
    "有哪些正在担心的事，其实把下一步写清楚就会消解一半焦虑？",
    "今天有哪些值得肯定自己的小习惯或自律瞬间？",
    "如果向一年后的自己介绍今天，我会怎么总结它？"
  ];

  const CATEGORY_LABELS = {
    research: "科研方法",
    mental_model: "思维模型",
    engineering: "工程技巧",
    reading: "读书洞见",
    principle: "个人原则",
    action: "行动清单"
  };

  const MASTERY_LABELS = {
    seed: "初识 · Seed",
    practicing: "实践中 · Practicing",
    mastered: "已内化 · Mastered"
  };

  const BOOK_CATEGORY_LABELS = {
    thinking: "思维哲学",
    humanities: "人文社科",
    biography: "传记文学",
    life: "修身生活",
    science: "自然科学",
    finance: "金融投资"
  };

  const BOOK_CATEGORY_ORDER = ["thinking", "humanities", "biography", "life", "science", "finance"];

  const LEGACY_BOOK_CATEGORY_MAP = {
    research: "science",
    tech: "science",
    "思维哲学": "thinking",
    "思维方法": "thinking",
    "人文社科": "humanities",
    "传记文学": "biography",
    "修身生活": "life",
    "自然科学": "science",
    "科研文献": "science",
    "工程技术": "science",
    "金融投资": "finance"
  };

  function normalizeBookCategory(raw) {
    const key = String(raw || "").trim();
    if (BOOK_CATEGORY_LABELS[key]) return key;
    if (LEGACY_BOOK_CATEGORY_MAP[key]) return LEGACY_BOOK_CATEGORY_MAP[key];
    return "thinking";
  }

  const BOOK_STATUS_LABELS = {
    want: "想读待看",
    reading: "在读中",
    finished: "已读完",
    deep: "二刷精读"
  };

  const MOOD_LABELS = ["", "低沉", "平淡", "平和", "愉悦", "丰盈"];
  const MOOD_LONG_LABELS = ["", "略显低沉", "平淡安静", "平稳平和", "轻盈愉悦", "丰盈笃定"];
  const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

  const SVG_ICONS = {
    moon: '<svg class="sf-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z"/></svg>',
    sun: '<svg class="sf-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    candle: '<svg class="sf-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c1.6 2 2.5 3.4 2.5 4.8a2.5 2.5 0 01-5 0C9.5 6.4 10.4 5 12 3z"/><rect x="8.5" y="12" width="7" height="9" rx="1.5"/><path d="M12 10.3V12"/></svg>',
    deskLamp: '<svg class="sf-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 10l4-6h4l3 6H8z"/><path d="M15 4l2.5 2.5L13 13v7"/><path d="M9 20h8"/><path d="M10.5 12.5L8 15.5" opacity="0.55"/></svg>',
    morningSun: '<svg class="sf-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17h16"/><path d="M7 17a5 5 0 0110 0"/><path d="M12 5v3M6.2 9.2l2 2M17.8 9.2l-2 2"/></svg>',
    duskSun: '<svg class="sf-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16h18"/><path d="M6 20h12"/><path d="M7 16a5 5 0 0110 0"/><path d="M12 6v2.5M6.8 9.8l1.6 1.6M17.2 9.8l-1.6 1.6"/></svg>',
    shuffle: '<svg class="sf-ico sf-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    sparkle: '<svg class="sf-ico sf-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.1 5.6L20 11l-5.9 2.4L12 19l-2.1-5.6L4 11l5.9-2.4z"/></svg>',
    close: '<svg class="sf-ico sf-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    check: '<svg class="sf-ico" style="width:10px;height:10px;stroke-width:2.6" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
    plus: '<svg class="sf-ico" style="width:10px;height:10px;stroke-width:2.3" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    habit_research: '<svg class="sf-ico sf-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>',
    habit_reading: '<svg class="sf-ico sf-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>',
    habit_exercise: '<svg class="sf-ico sf-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 12h-4l-3 7-4-14-3 7H2"/></svg>',
    habit_sleep: '<svg class="sf-ico sf-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z"/></svg>',
    habit_reflect: '<svg class="sf-ico sf-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.1 5.6L20 11l-5.9 2.4L12 19l-2.1-5.6L4 11l5.9-2.4z"/></svg>',
    expand: '<svg class="sf-ico sf-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>'
  };

  function renderHabitIcon(habit) {
    if (SVG_ICONS[habit.id]) return SVG_ICONS[habit.id];
    return `<span>${escapeHtml(habit.icon || "✦")}</span>`;
  }

  const _initBjNow = new Date(Date.now() + 8 * 3600 * 1000);
  const state = {
    authenticated: false,
    user: null,
    activeView: "today",
    vaultTab: "books",
    statsTab: "overview",
    reviewMode: "cards",
    calendarYear: _initBjNow.getUTCFullYear(),
    calendarMonth: _initBjNow.getUTCMonth(),
    trendRange: 14,
    zenMode: false,
    zenGridIndex: null,

    // Cloud synced data
    entries: [],
    habits: [],
    habitLogs: [],
    insights: [],
    annotations: [],
    capsules: [],
    preferences: {
      reminderEnabled: true,
      reminderTime: "22:00",
      reminderMessage: "夜色渐深，花三分钟记录今日的微光与思考，让这一天温柔落锚。",
      defaultTemplate: "daily",
      weatherEnabled: true,
      weatherMode: "auto",
      weatherCity: "上海",
      weatherLat: 31.2304,
      weatherLon: 121.4737,
      customWisdom: [],
      mitDoneByDate: {},
      bookCatalog: [],
      scholarAiEnabled: false
    },

    // Current editor working copy
    selectedDate: getTodayStr(),
    editor: createEmptyEditor(getTodayStr(), "daily"),
    isDirty: false,
    isSaving: false,
    autoSaveTimer: null,

    // Filters & modal cursors
    diaries: [],
    reviewFilterType: "all",
    reviewSearch: "",
    reviewTag: "",
    reviewMonth: "",
    insightCategory: "all",
    insightMastery: "all",
    bookCategoryFilter: "all",
    bookStatusFilter: "all",
    bookSearch: "",
    activeDossierBookKey: null,
    mitExpanded: false,
    slipTab: "wisdom",
    modalEntryList: [],
    modalEntryIndex: -1,
    currentEcho: null,
    reminderShownDate: null,

    // Interactive Studio states
    cmdItems: [],
    cmdSelected: 0,
    flashcardDeck: [],
    flashcardIndex: 0,
    posterData: null,
    posterTheme: "paper",
    lightMode: "auto",
    lightPhase: "afternoon",
    slashTarget: null,
    slashIndex: 0,
    wikilinkTarget: null,
    wikilinkIndex: 0,
    wikilinkItems: [],
    wisdomIndex: -1,
    mitDismissedDate: null,
    incenseTotalSec: 25 * 60,
    incenseRemainingSec: 25 * 60,
    incenseTimer: null,
    lastEscTime: 0
  };

  /* ======================== UTILITIES ======================== */
  function $(id) {
    return document.getElementById(id);
  }

  // Authoritative Study Clock: strictly Beijing Time (Asia/Shanghai, UTC+8) computed from Unix epoch,
  // immune to browser OS timezone or foreign VPN/proxy IP shifts.
  function getStudyClockNow(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date || Date.now());
    const bj = new Date(d.getTime() + 8 * 3600 * 1000);
    const year = bj.getUTCFullYear();
    const month = bj.getUTCMonth() + 1;
    const day = bj.getUTCDate();
    const hour = bj.getUTCHours();
    const minute = bj.getUTCMinutes();
    const second = bj.getUTCSeconds();
    const mo = String(month).padStart(2, "0");
    const da = String(day).padStart(2, "0");
    const hh = String(hour).padStart(2, "0");
    const mm = String(minute).padStart(2, "0");
    const ss = String(second).padStart(2, "0");
    return {
      year,
      month,
      day,
      dateStr: `${year}-${mo}-${da}`,
      hour,
      minute,
      second,
      mins: hour * 60 + minute,
      offsetMinutes: 480,
      hhmm: `${hh}:${mm}`,
      hhmmss: `${hh}:${mm}:${ss}`,
      city: "北京",
      utcLabel: "UTC+8",
      timeZone: "北京时间 (Asia/Shanghai, UTC+8)"
    };
  }

  function getTodayStr() {
    return getStudyClockNow().dateStr;
  }

  function formatDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function parseDateStr(str) {
    const [y, m, d] = str.split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }

  function utcDayStamp(dateStr) {
    const [y, m, d] = String(dateStr || "").split("-").map(Number);
    return Date.UTC(y || 1970, (m || 1) - 1, d || 1);
  }

  function isTypingTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    if (target.isContentEditable) return true;
    const tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  function syncAmbientDockPopoverClass() {
    const dock = $("ambient-light-dock");
    if (!dock) return;
    const isOpen = (id) => {
      const el = $(id);
      return window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(el) : Boolean(el && !el.hidden);
    };
    dock.classList.toggle(
      "is-popover-open",
      isOpen("ambient-light-popover") || isOpen("study-desk-popover") || isOpen("vinyl-mixer-popover")
    );
  }

  function saveBootstrapSwrCache(data) {
    if (!data || typeof data !== "object") return;
    try {
      // Strictly non-E2EE shell snapshot only (never cache decrypted E2EE diary plaintext or cipher blobs)
      const snapshot = {
        ts: Date.now(),
        user: data.user || null,
        entries: Array.isArray(data.entries) ? data.entries : [],
        habits: Array.isArray(data.habits) ? data.habits : [],
        habitLogs: Array.isArray(data.habitLogs) ? data.habitLogs : [],
        insights: Array.isArray(data.insights) ? data.insights : [],
        annotations: Array.isArray(data.annotations) ? data.annotations : [],
        capsules: Array.isArray(data.capsules)
          ? data.capsules.map((c) => (c?.isLocked ? { ...c, body: "" } : c))
          : [],
        preferences: data.preferences || {},
        expressionSummary: data.expressionSummary || null
      };
      sessionStorage.setItem(STUDY_SWR_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore storage quota errors
    }
  }

  function loadBootstrapSwrCache() {
    try {
      const raw = sessionStorage.getItem(STUDY_SWR_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || !parsed.ts) return null;
      if (Date.now() - Number(parsed.ts) > STUDY_SWR_MAX_AGE_MS) {
        sessionStorage.removeItem(STUDY_SWR_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function clearBootstrapSwrCache() {
    try {
      sessionStorage.removeItem(STUDY_SWR_KEY);
    } catch {}
  }

  function addDays(dateStr, delta) {
    const d = parseDateStr(dateStr);
    d.setDate(d.getDate() + delta);
    return formatDate(d);
  }

  function formatFriendlyDate(dateStr) {
    const d = parseDateStr(dateStr);
    const weekday = WEEKDAYS[d.getDay()];
    const today = getTodayStr();
    const yesterday = addDays(today, -1);
    const suffix = dateStr === today ? " · 今天" : dateStr === yesterday ? " · 昨天" : "";
    return `${dateStr} · ${weekday}${suffix}`;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderSafeMarkdown(rawText) {
    const safe = escapeHtml(rawText || "").trim();
    if (!safe) return "";
    const lines = safe.split(/\r?\n/);
    const htmlParts = [];
    let inList = false;

    function formatInline(line) {
      return line
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*]+)\*/g, "<em>$1</em>")
        .replace(/\[\[([^\]]+)\]\]/g, (_, target) => `<button class="wikilink-chip" type="button" data-wikilink="${target}">[[${target}]]</button>`);
    }

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        if (inList) {
          htmlParts.push("</ul>");
          inList = false;
        }
        continue;
      }
      if (/^[-*•]\s+/.test(line)) {
        if (!inList) {
          htmlParts.push("<ul>");
          inList = true;
        }
        htmlParts.push(`<li>${formatInline(line.replace(/^[-*•]\s+/, ""))}</li>`);
      } else if (/^&gt;\s?/.test(line)) {
        if (inList) {
          htmlParts.push("</ul>");
          inList = false;
        }
        htmlParts.push(`<blockquote>${formatInline(line.replace(/^&gt;\s?/, ""))}</blockquote>`);
      } else {
        if (inList) {
          htmlParts.push("</ul>");
          inList = false;
        }
        htmlParts.push(`<p>${formatInline(line)}</p>`);
      }
    }
    if (inList) htmlParts.push("</ul>");
    return htmlParts.join("");
  }

  function countWords(editor) {
    let str = editor.title || "";
    for (const g of editor.grids || []) str += " " + (g.content || "");
    if (editor.bookMeta) str += " " + (editor.bookMeta.quote || "");
    const cjk = (str.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
    const latin = (str.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, " ").match(/[A-Za-z0-9_'-]+/g) || []).length;
    return cjk + latin;
  }

  function createEmptyEditor(dateStr, templateType) {
    const tpl = TEMPLATE_META[templateType] || TEMPLATE_META.daily;
    return {
      id: null,
      entryDate: dateStr,
      templateType: TEMPLATE_META[templateType] ? templateType : "daily",
      title: "",
      mood: 0,
      energy: 0,
      tags: templateType === "reading" ? ["读书心得"] : [],
      isStarred: false,
      grids: tpl.grids.map((g) => ({
        id: g.id,
        prompt: g.prompt,
        placeholder: g.placeholder,
        content: ""
      })),
      bookMeta:
        templateType === "reading"
          ? { bookTitle: "", author: "", category: "thinking", status: "reading", rating: 0, progress: "", quote: "" }
          : null
    };
  }

  function showToast(msg, duration = 2200, opts = null) {
    const el = $("journal-toast");
    if (!el) return;
    el.innerHTML = "";
    const span = document.createElement("span");
    span.className = "toast-msg";
    span.textContent = msg;
    el.appendChild(span);

    const hasAction = opts && typeof opts.onAction === "function" && opts.actionLabel;
    el.classList.toggle("has-action", Boolean(hasAction));
    if (hasAction) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toast-action-btn";
      btn.textContent = opts.actionLabel;
      btn.addEventListener("click", () => {
        window.clearTimeout(showToast._timer);
        el.classList.remove("is-visible", "has-action");
        el.hidden = true;
        opts.onAction();
      });
      el.appendChild(btn);
    }

    el.hidden = false;
    el.classList.add("is-visible");
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => {
      el.classList.remove("is-visible");
      window.setTimeout(() => {
        el.hidden = true;
        el.classList.remove("has-action");
      }, 200);
    }, duration);
  }

  /* Accurate Caret Viewport Coordinates inside <textarea> (for non-occluding Slash & WikiLink Popovers) */
  function getTextareaCaretViewportRect(textarea, pos) {
    const rect = textarea.getBoundingClientRect();
    const cs = window.getComputedStyle(textarea);
    const mirror = document.createElement("div");
    const props = [
      "boxSizing", "width", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
      "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth",
      "fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing", "lineHeight",
      "textTransform", "wordSpacing", "tabSize", "whiteSpace", "overflowWrap", "wordBreak"
    ];
    mirror.style.position = "fixed";
    mirror.style.top = "-9999px";
    mirror.style.left = "-9999px";
    mirror.style.visibility = "hidden";
    mirror.style.pointerEvents = "none";
    mirror.style.whiteSpace = "pre-wrap";
    mirror.style.wordWrap = "break-word";
    props.forEach((p) => {
      mirror.style[p] = cs[p];
    });
    mirror.style.width = `${textarea.clientWidth}px`;
    const before = textarea.value.slice(0, pos);
    mirror.textContent = before;
    const marker = document.createElement("span");
    marker.textContent = textarea.value.slice(pos, pos + 1) || "\u200b";
    mirror.appendChild(marker);
    document.body.appendChild(mirror);
    const mRect = marker.getBoundingClientRect();
    const bRect = mirror.getBoundingClientRect();
    const relX = mRect.left - bRect.left;
    const relY = mRect.top - bRect.top;
    const lineH = Math.max(18, parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 15) * 1.5);
    document.body.removeChild(mirror);

    const left = rect.left + Math.max(8, Math.min(rect.width - 24, relX - textarea.scrollLeft));
    const top = rect.top + Math.max(4, Math.min(rect.height - lineH, relY - textarea.scrollTop));
    return { left, top, bottom: top + lineH, lineHeight: lineH };
  }

  /* Smart Markdown Checklist / Bullet / Numbered List Continuation on Enter & Tab */
  function attachSmartListGuards(textarea) {
    if (!textarea || textarea._smartListGuardsBound) return;
    textarea._smartListGuardsBound = true;
    textarea.addEventListener("keypress", (ev) => {
      if (ev.key === "Enter" && performance.now() - (textarea._smartListHandledAt || 0) < 80) {
        ev.preventDefault();
      }
    });
    textarea.addEventListener("beforeinput", (ev) => {
      if (
        (ev.inputType === "insertLineBreak" || ev.inputType === "insertParagraph" || ev.data === "\n") &&
        performance.now() - (textarea._smartListHandledAt || 0) < 80
      ) {
        ev.preventDefault();
      }
    });
  }

  function handleSmartListEnter(ev, textarea, onValueChanged) {
    if (!textarea || ev.isComposing) return false;
    attachSmartListGuards(textarea);
    if (ev.key === "Enter" && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      if (textarea.selectionStart !== textarea.selectionEnd) return false;
      const pos = textarea.selectionStart;
      const val = textarea.value;
      const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
      const lineBeforeCaret = val.slice(lineStart, pos);
      const m = lineBeforeCaret.match(/^(\s*)(?:([-*•]\s+\[[ xX]\]\s+)|([-*•]\s+)|(\d+)(\.\s+))(.*)$/);
      if (!m) return false;

      const [, indent, taskPfx, bulletPfx, numStr, numDot, rest] = m;
      const fullLineEnd = val.indexOf("\n", pos);
      const restAfterCaret = val.slice(pos, fullLineEnd === -1 ? val.length : fullLineEnd);

      ev.preventDefault();
      ev.stopPropagation();
      textarea._smartListHandledAt = performance.now();
      if (!rest.trim() && !restAfterCaret.trim()) {
        // Pressing Enter on an empty list item exits the list cleanly
        const nextVal = val.slice(0, lineStart) + val.slice(pos);
        textarea.value = nextVal;
        textarea.setSelectionRange(lineStart, lineStart);
      } else {
        const nextPrefix = taskPfx
          ? `${indent}- [ ] `
          : bulletPfx
            ? `${indent}${bulletPfx}`
            : `${indent}${Number(numStr) + 1}${numDot}`;
        const insert = `\n${nextPrefix}`;
        textarea.value = val.slice(0, pos) + insert + val.slice(pos);
        const nextPos = pos + insert.length;
        textarea.setSelectionRange(nextPos, nextPos);
      }
      if (typeof onValueChanged === "function") onValueChanged();
      return true;
    }

    if (ev.key === "Tab" && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const pos = textarea.selectionStart;
      const val = textarea.value;
      const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
      const lineEnd = val.indexOf("\n", pos);
      const line = val.slice(lineStart, lineEnd === -1 ? val.length : lineEnd);
      if (!/^\s*(?:[-*•]\s+|\d+\.\s+)/.test(line)) return false;
      ev.preventDefault();
      if (ev.shiftKey) {
        if (line.startsWith("  ")) {
          textarea.value = val.slice(0, lineStart) + line.slice(2) + val.slice(lineEnd === -1 ? val.length : lineEnd);
          const nextPos = Math.max(lineStart, pos - 2);
          textarea.setSelectionRange(nextPos, nextPos);
          if (typeof onValueChanged === "function") onValueChanged();
        }
      } else {
        textarea.value = val.slice(0, lineStart) + "  " + val.slice(lineStart);
        textarea.setSelectionRange(pos + 2, pos + 2);
        if (typeof onValueChanged === "function") onValueChanged();
      }
      return true;
    }
    return false;
  }

  async function apiFetch(pathname, options = {}) {
    const { timeoutMs = STUDY_CONSTRAINTS.API_TIMEOUT_MS, signal: extSignal, ...restOpts } = options || {};
    const controller = !extSignal && timeoutMs > 0 && typeof AbortController === "function" ? new AbortController() : null;
    let timer = null;
    if (controller) {
      timer = window.setTimeout(() => controller.abort(), timeoutMs);
    }
    const opts = {
      credentials: "include",
      headers: {
        ...(restOpts.body ? { "Content-Type": "application/json" } : {}),
        ...(restOpts.headers || {})
      },
      ...restOpts,
      signal: extSignal || controller?.signal
    };
    try {
      const res = await fetch(`${API_BASE}${pathname}`, opts);
      let data = null;
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        try {
          data = await res.json();
        } catch {
          data = null;
        }
      }
      return { ok: res.ok, status: res.status, data, response: res };
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }

  /* ======================== TIME-ADAPTIVE AMBIENT LIGHT ENGINE ======================== */
  const PHASE_META = {
    morning: {
      label: "清晨微光",
      kicker: "清晨微光 · MORNING STUDY",
      greeting: "晨光清朗，从一件清晰的小事开启今日。",
      whisper: "趁思绪最澄澈的时刻，先落笔今天的第一个微光锚点。",
      themeColor: "#F7F5F0",
      icon: "morningSun"
    },
    afternoon: {
      label: "午后暖阳",
      kicker: "午后暖阳 · AFTERNOON STUDY",
      greeting: "午后日光正好，慢下来落墨几行思绪。",
      whisper: "不必面面俱到，写下今天最触动你的一个片段即可。",
      themeColor: "#F6F1EA",
      icon: "candle"
    },
    dusk: {
      label: "黄昏琥珀",
      kicker: "黄昏琥珀 · AMBER DUSK",
      greeting: "暮色渐暖，伴着窗外余晖收束今日的收获吧。",
      whisper: "三两句诚实的复盘，就是送给未来自己最温厚的复利。",
      themeColor: "#F2E6D9",
      icon: "duskSun"
    },
    night: {
      label: "复古台灯",
      kicker: "深夜台灯 · LAMP-LIT NIGHT",
      greeting: "夜深了，台灯暖光下记下两三句便可安心歇息。",
      whisper: "放下未尽的完美主义，明日的案头依然为你留白。",
      themeColor: "#1C1714",
      icon: "deskLamp"
    }
  };

  function getAutoTimePhase(date = new Date()) {
    if (window.StudyAstronomy && typeof window.StudyAstronomy.getAutoLightPhase === "function") {
      return window.StudyAstronomy.getAutoLightPhase(date);
    }
    const { mins } = getStudyClockNow(date);
    if (mins >= 360 && mins < 690) return "morning";
    if (mins >= 690 && mins < 1050) return "afternoon";
    if (mins >= 1050 && mins < 1170) return "dusk";
    return "night";
  }

  function updateAmbientClockReadout() {
    const dNow = new Date();
    const now = getStudyClockNow(dNow);
    const autoPhase = getAutoTimePhase(dNow);
    const autoMeta = PHASE_META[autoPhase] || PHASE_META.afternoon;
    const astro = window.StudyAstronomy;
    const geo = astro?.getGeo?.() || { city: "上海", lat: 31.336, lon: 121.503 };
    const cityLabel = geo.city || now.city || "上海";

    const clockEl = $("ambient-clock-readout");
    if (clockEl) {
      const suffix = state.lightMode === "auto" ? "北京时间" : "北京时间 · 手动";
      clockEl.textContent = `${now.hhmmss} · ${suffix}`;
      clockEl.title = `当前时区：${now.timeZone}（${now.dateStr} ${now.hhmmss}）`;
    }

    if (astro) {
      const sunTimes = astro.getSunTimes(dNow, geo.lat, geo.lon);
      const fmtBj = typeof astro.formatBeijingHHMM === "function" ? astro.formatBeijingHHMM : (dt) => astro.formatLocalHHMM(dt, geo);
      const riseStr = fmtBj(sunTimes.sunrise);
      const noonStr = fmtBj(sunTimes.solarNoon);
      const setStr = fmtBj(sunTimes.sunset);
      const civilDuskStr = fmtBj(sunTimes.civilDusk);
      const moon = astro.getLunarPositionAndPhase(dNow, geo.lat, geo.lon);
      const moonNote =
        moon.altDeg > 2
          ? `${moon.name}·${astro.getCompassLabel(moon.azDeg)}${Math.round(moon.altDeg)}°`
          : `${moon.name}·地平下`;

      const autoDesc = $("ambient-auto-desc");
      if (autoDesc) {
        autoDesc.textContent = `日出 ${riseStr} · 日落 ${setStr} · ${moonNote} · 「${autoMeta.label}」`;
      }
      if ($("ambient-desc-morning")) {
        $("ambient-desc-morning").textContent = `日出 ${riseStr} 前后至午间 · 清朗天光`;
      }
      if ($("ambient-desc-afternoon")) {
        $("ambient-desc-afternoon").textContent = `正午 ${noonStr} 至日落前 · 晴朗天光`;
      }
      if ($("ambient-desc-dusk")) {
        $("ambient-desc-dusk").textContent = `日落 ${setStr} 前后 · 焦糖余晖`;
      }
      if ($("ambient-desc-night")) {
        $("ambient-desc-night").textContent = `${civilDuskStr} 暮色散尽至破晓 · 复古台灯`;
      }
    } else {
      const autoDesc = $("ambient-auto-desc");
      if (autoDesc) {
        autoDesc.textContent = `${cityLabel} ${now.hhmm} · 自动匹配「${autoMeta.label}」`;
      }
    }
  }

  function applyAmbientLight(mode = "auto", options = {}) {
    const { persist = true, silent = true } = options;
    const validModes = ["auto", "morning", "afternoon", "dusk", "night"];
    const nextMode = validModes.includes(mode) ? mode : "auto";
    const resolvedPhase = nextMode === "auto" ? getAutoTimePhase() : nextMode;
    const meta = PHASE_META[resolvedPhase] || PHASE_META.afternoon;
    const isNight = resolvedPhase === "night";

    state.lightMode = nextMode;
    state.lightPhase = resolvedPhase;

    document.documentElement.classList.remove("dark-mode-init");
    document.documentElement.setAttribute("data-time-phase", resolvedPhase);
    document.body.setAttribute("data-time-phase", resolvedPhase);
    document.body.classList.toggle("dark-mode", isNight);

    // Sync ambient lamp dock readout & icons
    const lampIcon = $("ambient-lamp-icon");
    if (lampIcon) lampIcon.innerHTML = SVG_ICONS[meta.icon] || SVG_ICONS.candle;
    const phaseLabel = $("ambient-phase-label");
    if (phaseLabel) phaseLabel.textContent = meta.label;
    const autoBadge = $("ambient-auto-badge");
    if (autoBadge) autoBadge.hidden = nextMode !== "auto";
    updateAmbientClockReadout();

    document.querySelectorAll("[data-light-mode]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.lightMode === nextMode);
    });

    document.querySelectorAll(".lamp-ico-slot").forEach((slot) => {
      slot.innerHTML = SVG_ICONS[meta.icon] || SVG_ICONS.candle;
    });

    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(isNight));
      const label = btn.querySelector("[data-theme-label]");
      const shortLabel = btn.querySelector("[data-theme-short]");
      if (label) {
        label.textContent = isNight ? "切换午后暖阳" : "点亮深夜台灯";
      } else if (shortLabel) {
        shortLabel.textContent = meta.label;
      }
    });

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", meta.themeColor);

    if (persist) {
      try {
        if (nextMode === "auto") {
          localStorage.removeItem(LIGHT_OVERRIDE_KEY);
        } else {
          localStorage.setItem(
            LIGHT_OVERRIDE_KEY,
            JSON.stringify({ mode: nextMode, date: getStudyClockNow().dateStr })
          );
        }
        localStorage.setItem(DARK_STORAGE_KEY, isNight ? "1" : "0");
      } catch {
        // ignore
      }
    }

    updateCompanionHeader();

    if (!silent) {
      const msg =
        nextMode === "auto"
          ? `已开启随天光自动调光 · 当前：${meta.label}`
          : isNight
          ? "已点亮深夜复古台灯 · 暖黄聚光已开启"
          : `已切换至「${meta.label}」光影（今日手动定格）`;
      showToast(msg, 1800);
    }
  }

  function setDarkMode(enabled) {
    applyAmbientLight(enabled ? "night" : "afternoon", { persist: true, silent: true });
  }

  function initTheme() {
    let savedMode = "auto";
    try {
      const raw = localStorage.getItem(LIGHT_OVERRIDE_KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed && ["morning", "afternoon", "dusk", "night"].includes(parsed.mode) && parsed.date === getStudyClockNow().dateStr) {
            savedMode = parsed.mode;
          } else {
            localStorage.removeItem(LIGHT_OVERRIDE_KEY);
          }
        } catch {
          // Legacy bare string from older version: clear so auto-time resumes cleanly
          localStorage.removeItem(LIGHT_OVERRIDE_KEY);
        }
      }
    } catch {
      savedMode = "auto";
    }
    applyAmbientLight(savedMode, { persist: false, silent: true });

    let liveClockTimer = null;
    const stopLiveClock = () => {
      if (liveClockTimer) {
        window.clearInterval(liveClockTimer);
        liveClockTimer = null;
      }
    };
    const startLiveClock = () => {
      stopLiveClock();
      updateAmbientClockReadout();
      liveClockTimer = window.setInterval(() => {
        const pop = $("ambient-light-popover");
        if (!pop || pop.hidden) {
          stopLiveClock();
          return;
        }
        updateAmbientClockReadout();
      }, 1000);
    };

    let lastKnownTodayStr = getTodayStr();
    const syncClockAndAutoPhase = () => {
      if (document.hidden) return;
      updateAmbientClockReadout();
      const curToday = getTodayStr();
      if (curToday !== lastKnownTodayStr) {
        const prevToday = lastKnownTodayStr;
        lastKnownTodayStr = curToday;
        if (state.lightMode !== "auto") {
          try {
            const raw = localStorage.getItem(LIGHT_OVERRIDE_KEY);
            const parsed = raw ? JSON.parse(raw) : null;
            if (!parsed || parsed.date !== curToday) {
              localStorage.removeItem(LIGHT_OVERRIDE_KEY);
              applyAmbientLight("auto", { persist: false, silent: true });
            }
          } catch {
            applyAmbientLight("auto", { persist: false, silent: true });
          }
        }
        if (state.authenticated) {
          updateCompanionHeader();
          if (state.selectedDate === prevToday && !state.isDirty && countWords(state.editor) === 0 && !state.editor.id) {
            loadDateIntoEditor(curToday);
          } else {
            const dd = $("date-display-text");
            if (dd) dd.textContent = formatFriendlyDate(state.selectedDate);
            const dtBtn = $("date-today-btn");
            if (dtBtn) dtBtn.hidden = state.selectedDate === curToday;
          }
          checkGentleCallouts();
        }
      }
      if (state.lightMode === "auto") {
        const autoPhase = getAutoTimePhase();
        if (autoPhase !== state.lightPhase) {
          applyAmbientLight("auto", { persist: false, silent: true });
        }
      }
    };

    // Legacy quick toggle buttons switch cleanly between Afternoon Warmth & Night Desk Lamp
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const isNight = state.lightPhase === "night";
        applyAmbientLight(isNight ? "afternoon" : "night", { persist: true, silent: false });
        const dockMenu = $("dock-more-menu");
        if (dockMenu) dockMenu.hidden = true;
        const moreBtn = $("dock-more-btn");
        if (moreBtn) moreBtn.setAttribute("aria-expanded", "false");
        document.body.classList.remove("is-dock-menu-open");
      });
    });

    // Ambient light dimmer popover triggers (Desktop pill + Mobile icon)
    const toggleLightPopover = (ev) => {
      ev.stopPropagation();
      const pop = $("ambient-light-popover");
      const btn = $("ambient-lamp-btn");
      if (!pop) return;
      const currentlyOpen = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(pop) : !pop.hidden;
      const nextOpen = !currentlyOpen;
      if (nextOpen) {
        if (window.StudyMotion?.showWithEnter) window.StudyMotion.showWithEnter(pop);
        else pop.hidden = false;
      } else {
        if (window.StudyMotion?.hideWithExit) window.StudyMotion.hideWithExit(pop);
        else pop.hidden = true;
      }
      if (btn) btn.setAttribute("aria-expanded", String(nextOpen));
      if (nextOpen) {
        closeAllPopovers("ambient-light-popover");
        startLiveClock();
      } else {
        stopLiveClock();
      }
      syncAmbientDockPopoverClass();
    };

    const lampBtn = $("ambient-lamp-btn");
    if (lampBtn) lampBtn.addEventListener("click", toggleLightPopover);
    document.querySelectorAll("[data-light-popover-trigger]").forEach((el) => {
      el.addEventListener("click", toggleLightPopover);
    });

    document.querySelectorAll("[data-light-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyAmbientLight(btn.dataset.lightMode, { persist: true, silent: false });
        const pop = $("ambient-light-popover");
        if (pop) {
          if (window.StudyMotion?.hideWithExit) window.StudyMotion.hideWithExit(pop);
          else pop.hidden = true;
        }
        stopLiveClock();
        if (lampBtn) lampBtn.setAttribute("aria-expanded", "false");
        syncAmbientDockPopoverClass();
      });
    });

    // Keep clock & auto time-phase continuously synced (every 15s + on tab wake / focus)
    window.setInterval(syncClockAndAutoPhase, 15 * 1000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") syncClockAndAutoPhase();
    });
    window.addEventListener("focus", syncClockAndAutoPhase);
    window.addEventListener("pageshow", syncClockAndAutoPhase);
  }

  /* ======================== AUTHENTICATION ======================== */
  function showAuthBanner(message, isInfo = false) {
    const banner = $("auth-status-banner");
    if (!banner) return;
    if (!message) {
      banner.hidden = true;
      banner.textContent = "";
      return;
    }
    banner.hidden = false;
    banner.classList.toggle("is-info", isInfo);
    banner.textContent = message;
  }

  const SESSION_HINT_KEY = "study-session-hint";

  function setSessionHint(active) {
    try {
      if (active) localStorage.setItem(SESSION_HINT_KEY, "1");
      else localStorage.removeItem(SESSION_HINT_KEY);
    } catch {
      // ignore storage errors
    }
  }

  function hasSessionHint() {
    try {
      return localStorage.getItem(SESSION_HINT_KEY) === "1";
    } catch {
      return false;
    }
  }

  function dismissBootVeil() {
    const veil = $("study-boot-veil");
    if (!veil || veil.hidden) return;
    veil.classList.add("is-resolved");
    window.setTimeout(() => {
      veil.hidden = true;
    }, 240);
  }

  function showAuthGate() {
    state.authenticated = false;
    state.user = null;
    document.body.classList.add("is-auth-visible");
    $("auth-gate").hidden = false;
    $("app-shell").hidden = true;
    dismissBootVeil();
    const pwdInput = $("login-password");
    if (pwdInput) pwdInput.value = "";
    if (window.StudyAtelier && typeof window.StudyAtelier.updateAdaptiveLayout === "function") {
      window.requestAnimationFrame(() => window.StudyAtelier.updateAdaptiveLayout());
    }
  }

  function renderStudyPartnerPresence(pres) {
    const chip = $("study-partner-presence");
    if (!chip) return;
    if (!pres || !pres.partnerOnline) {
      chip.hidden = true;
      chip.dataset.space = "";
      return;
    }
    const sp = pres.partnerSpace || "cottage";
    const meta = window.SpacePresence?.getMeta?.(sp) || { label: "小屋", icon: "🏡" };
    const text = sp === "gym" ? "娜娜此刻在运动间" : "娜娜此刻在小屋";
    chip.hidden = false;
    chip.dataset.space = sp;
    chip.title = `${text} · 点击从书房向她挥挥手`;
    chip.innerHTML = `<span class="spp-dot" aria-hidden="true"></span><span>${meta.icon} ${text}</span><span class="spp-wave" aria-hidden="true">👋</span>`;
  }

  function startStudyPresence() {
    if (!window.SpacePresence) return;
    const chip = $("study-partner-presence");
    if (chip && !chip.dataset.boundWave) {
      chip.dataset.boundWave = "1";
      chip.addEventListener("click", async () => {
        const sp = chip.dataset.space || "cottage";
        const meta = window.SpacePresence.getMeta(sp);
        await window.SpacePresence.wave();
        showToast(`👋 已从书房向${meta.label}里的娜娜挥了挥手 ♡`, 2600);
      });
    }
    window.SpacePresence.start({
      space: "study",
      onPresence: (pres) => renderStudyPartnerPresence(pres),
      onWave: (_pres, fromMeta) => {
        showToast(`👋 娜娜${fromMeta.fromText}向书房里的你挥了挥手 ♡`, 3600);
      }
    });
  }

  function showAppShell() {
    document.body.classList.remove("is-auth-visible");
    $("auth-gate").hidden = true;
    $("app-shell").hidden = false;
    dismissBootVeil();
    if (state.user) {
      $("sidebar-username").textContent = `@${state.user.username} · 午后书房`;
    }
    startStudyPresence();
    if (window.StudyAtelier && typeof window.StudyAtelier.updateAdaptiveLayout === "function") {
      window.requestAnimationFrame(() => window.StudyAtelier.updateAdaptiveLayout());
    }
  }

  function clearSessionState({ clearLocalDrafts = true } = {}) {
    clearBootstrapSwrCache();
    window.SpacePresence?.stop?.();
    renderStudyPartnerPresence(null);
    if (state.autoSaveTimer) {
      window.clearTimeout(state.autoSaveTimer);
      state.autoSaveTimer = null;
    }
    if (draftSaveTimer) {
      window.clearTimeout(draftSaveTimer);
      draftSaveTimer = null;
    }
    if (state.incenseTimer) {
      window.clearInterval(state.incenseTimer);
      state.incenseTimer = null;
    }
    if (zenTimerInterval) {
      window.clearInterval(zenTimerInterval);
      zenTimerInterval = null;
      zenTimerRemaining = 0;
      $("zen-timer-btn")?.classList.remove("is-active");
      const zLbl = $("zen-timer-label");
      if (zLbl) zLbl.textContent = "3 分钟静思";
    }
    if (oceanAudio.playing) {
      oceanAudio.stop();
    } else if (oceanAudio.ctx && oceanAudio.ctx.state === "running") {
      oceanAudio.ctx.suspend().catch(() => {});
    }
    if (speechRec) {
      try {
        speechRec.abort?.();
        speechRec.stop?.();
      } catch {}
      speechRec = null;
      $("voice-capture-btn")?.classList.remove("is-listening");
      const vLbl = $("voice-capture-label");
      if (vLbl) vLbl.textContent = "语音低语";
    }
    if (state.zenMode) {
      exitZenMode();
    }
    togglePrivacyVeil(false);
    const veilEl = $("privacy-veil");
    if (veilEl) {
      veilEl.classList.remove("is-open", "is-closing");
      veilEl.hidden = true;
    }
    if (typeof startGentleReminderLoop === "function" && startGentleReminderLoop._timer) {
      window.clearInterval(startGentleReminderLoop._timer);
      startGentleReminderLoop._timer = null;
    }
    if (typeof liveWeatherTimer !== "undefined" && liveWeatherTimer) {
      window.clearInterval(liveWeatherTimer);
      liveWeatherTimer = null;
    }
    if (typeof privacyClockTimer !== "undefined" && privacyClockTimer) {
      window.clearInterval(privacyClockTimer);
      privacyClockTimer = null;
    }
    studySoundscape?.muteAll?.();
    document.body.style.overflow = "";
    document.body.style.paddingRight = "";
    editorDirtySeq += 1;
    state.authenticated = false;
    state.user = null;
    state.isDirty = false;
    state.entries = [];
    state.habits = [];
    state.habitLogs = [];
    state.insights = [];
    state.diaries = [];
    state.annotations = [];
    state.capsules = [];
    state.modalEntryList = [];
    state.flashcardDeck = [];
    state.posterData = null;
    state.currentEcho = null;
    bumpDataCaches();
    dirtyViews.add("review");
    dirtyViews.add("vault");
    dirtyViews.add("stats");

    const posterCanvas = $("poster-canvas");
    if (posterCanvas) {
      posterCanvas.width = 0;
      posterCanvas.height = 0;
    }

    if (clearLocalDrafts) {
      try {
        const toRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(DRAFT_PREFIX)) toRemove.push(k);
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
        [
          "study-silk-bookmarks-v1",
          "study-diary-margin-notes-v1",
          "study-capsule-replies-v1",
          "study-brass-inbox-v1",
          "study-polaroid-backnotes-v1"
        ].forEach((k) => localStorage.removeItem(k));
      } catch {}
    }

    window.StudyDiary?.wipeSessionSecrets?.({ clearDrafts: clearLocalDrafts, reason: "logout" });
    window.StudyCraft?.resetSession?.();
    window.StudyAtelier?.resetSession?.();
    window.StudyReader?.resetSession?.();
    window.StudyGoogle?.resetSession?.();
    window.StudyExpression?.resetSession?.();
  }

  async function checkSessionOnBoot() {
    const hadHint = hasSessionHint();
    const swr = hadHint ? loadBootstrapSwrCache() : null;
    if (swr) {
      state.authenticated = true;
      state.user = swr.user || { username: "admin" };
      applyBootstrapPayload(swr, { fromSwr: true });
    }

    const safetyTimer = window.setTimeout(() => {
      if (!state.authenticated && $("study-boot-veil") && !$("study-boot-veil").hidden) {
        showAuthGate();
        showAuthBanner("网络连接较慢，已先为你打开登录入口，可随时重试。", true);
      }
    }, STUDY_CONSTRAINTS.BOOT_SAFETY_TIMEOUT_MS);

    try {
      // True 1-RTT Direct Boot: single /bootstrap handles authenticated payload AND 401 gate metadata!
      const boot = await apiFetch("/bootstrap", { timeoutMs: STUDY_CONSTRAINTS.API_TIMEOUT_MS });
      window.clearTimeout(safetyTimer);

      if (boot.ok && boot.data) {
        state.authenticated = true;
        state.user = boot.data.user || { username: "admin" };
        setSessionHint(true);
        saveBootstrapSwrCache(boot.data);
        applyBootstrapPayload(boot.data, { fromSwr: false, hadSwr: Boolean(swr) });
        return;
      }

      if (boot.status === 404) {
        clearBootstrapSwrCache();
        setSessionHint(false);
        if (swr) clearSessionState({ clearLocalDrafts: false });
        showAuthGate();
        showAuthBanner(
          "私人反思空间服务端尚未连接，请稍后重试或完成私有后端绑定后登录。",
          true
        );
        return;
      }

      if (boot.status === 401) {
        clearBootstrapSwrCache();
        setSessionHint(false);
        if (swr) clearSessionState({ clearLocalDrafts: false });
        if (boot.data) applyGoogleQuickLoginUi(boot.data);
        showAuthGate();
        if (boot.data && boot.data.configured === false) {
          showAuthBanner("服务端已连通，但尚未完成账号安全密钥配置。", true);
        } else if (hadHint) {
          showAuthBanner("上次登录凭证已过期，请重新验证身份进入书房。", true);
        }
        return;
      }

      if (swr) {
        showToast("云端连接波动，当前展示本地缓存视图", 2400);
        return;
      }
      setSessionHint(false);
      showAuthGate();
      showAuthBanner(boot.data?.error || "服务端暂时不可用，请稍后重试。", true);
    } catch {
      window.clearTimeout(safetyTimer);
      if (swr) {
        showToast("网络暂时不可用，当前展示本地缓存视图", 2400);
        return;
      }
      showAuthGate();
      showAuthBanner("无法连接到反思后端服务，请检查网络或 Cloudflare Worker 路由配置。", true);
    }
  }

  function applyGoogleQuickLoginUi(healthData) {
    const wrap = $("google-quick-login-wrap");
    const btn = $("google-quick-login-btn");
    if (btn) {
      btn.href = SSO ? SSO.getGoogleLoginUrl("/journal/") : `${API_BASE}/google/auth-start?intent=login&next=%2Fjournal%2F`;
    }
    if (wrap) wrap.hidden = !Boolean(healthData?.googleQuickLoginEnabled);
    const pkWrap = $("journal-passkey-wrap");
    const pkBtn = $("journal-passkey-btn");
    const sec = window.WithNanaSecurity;
    if (pkWrap && sec) {
      const canPk = Boolean(sec.isPasskeySupported?.() && !sec.isWeChatBrowser?.() && (healthData?.passkeyEnabled || sec.hasLocalPasskeyHint?.()));
      pkWrap.hidden = !canPk;
      if (canPk && pkBtn && !pkBtn.dataset.pkBound) {
        pkBtn.dataset.pkBound = "1";
        pkBtn.addEventListener("click", async () => {
          showAuthBanner("");
          const orig = pkBtn.innerHTML;
          pkBtn.disabled = true;
          pkBtn.textContent = "等待面容 ID / 通行密钥验证…";
          try {
            const r = await sec.loginWithPasskey();
            if (r?.ok && r.data?.ok) {
              if (!r.data.isOwner) {
                showAuthBanner("该通行密钥为伴侣权限，仅限千里暖居与运动间使用。", true);
                return;
              }
              setSessionHint(true);
              SSO?.broadcastLogin?.();
              await checkSessionOnBoot();
              return;
            }
            showAuthBanner(r?.error || "通行密钥验证未完成，请重试或使用账号密码登录。");
          } catch {
            showAuthBanner("通行密钥验证异常，请重试或使用账号密码登录。");
          } finally {
            pkBtn.disabled = false;
            pkBtn.innerHTML = orig;
          }
        });
      }
    }
    window.StudyGoogle?.syncQuickLoginGate?.(healthData);
  }

  function applyRemoteLogoutLock() {
    if (!state.authenticated) return;
    setSessionHint(false);
    clearSessionState({ clearLocalDrafts: true });
    closeAllModals();
    showAuthGate();
    showAuthBanner("已在其他空间退出登录，书房已同步锁定。", true);
    apiFetch("/bootstrap")
      .then((h) => {
        if (h?.data) applyGoogleQuickLoginUi(h.data);
      })
      .catch(() => {});
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();
    showAuthBanner("");
    const username = $("login-username").value.trim();
    const password = $("login-password").value;
    const remember = $("login-remember").checked;
    const submitBtn = $("login-submit");

    if (!username || !password) {
      showAuthBanner("请输入用户名和密码。");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "正在验证身份……";

    try {
      const res = await apiFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password, remember })
      });
      if (!res.ok) {
        if (res.status === 404) {
          showAuthBanner("未找到 /api/journal 登录接口，请先部署 Cloudflare Worker 并绑定域名路由。");
        } else {
          showAuthBanner(res.data?.error || "登录失败，请检查用户名与密码。");
        }
        return;
      }
      state.authenticated = true;
      state.user = res.data.user;
      setSessionHint(true);
      SSO?.broadcastLogin();
      if (window.StudyAtelier && typeof window.StudyAtelier.playDoorTransition === "function") {
        await window.StudyAtelier.playDoorTransition(() => bootstrapWorkspace());
      } else {
        await bootstrapWorkspace();
      }
      showToast("推门入室，欢迎回到午后书房");
    } catch {
      showAuthBanner("网络异常，请稍后重试。");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "推门进入书房";
    }
  }

  async function handleLogout() {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    setSessionHint(false);
    SSO?.broadcastLogout();
    clearSessionState({ clearLocalDrafts: true });
    closeAllModals();
    showAuthGate();
    apiFetch("/bootstrap")
      .then((h) => {
        if (h?.data) applyGoogleQuickLoginUi(h.data);
      })
      .catch(() => {});
    showToast("已安全退出并锁定全部空间");
  }

  /* ======================== BOOTSTRAP & SYNC ======================== */
  function applyBootstrapPayload(data, { fromSwr = false, hadSwr = false } = {}) {
    state.entries = data.entries || [];
    state.habits = data.habits || [];
    state.habitLogs = data.habitLogs || [];
    state.insights = data.insights || [];
    state.annotations = data.annotations || [];
    state.capsules = data.capsules || [];
    if (!fromSwr) {
      state.diaries = data.diaries || [];
    }
    state.expressionSummary = data.expressionSummary || null;
    state.preferences = { ...state.preferences, ...(data.preferences || {}) };
    bumpDataCaches();
    window.StudySeal?.syncFromPreferences?.(state.preferences);

    showAppShell();
    updateCompanionHeader();
    if (!hadSwr || fromSwr) renderDailyWisdom();
    pickMemoryEcho();
    if (!hadSwr || !state.isDirty) {
      loadDateIntoEditor(state.selectedDate);
    } else {
      renderHabitStrip();
      renderDayEntriesStrip();
    }
    // Mark auxiliary views dirty & update lightweight nav badges; only active view renders now!
    renderAllAuxiliaryViews();
    checkGentleCallouts();
    if (!fromSwr) {
      syncWeatherFromPreferences();
      if (window.StudyDiary && typeof window.StudyDiary.onBootstrap === "function") {
        window.StudyDiary.onBootstrap();
      }
    }
    if (window.StudyAtelier && typeof window.StudyAtelier.onBootstrap === "function") {
      window.StudyAtelier.onBootstrap();
    }
    if (window.StudyCraft && typeof window.StudyCraft.onBootstrap === "function") {
      window.StudyCraft.onBootstrap();
    }
    if (!fromSwr) {
      if (window.StudyReader && typeof window.StudyReader.onBootstrap === "function") {
        window.StudyReader.onBootstrap();
      } else if (state.activeView === "vault") {
        ensureStudyReaderLoaded();
      } else {
        // Gentle post-boot idle prefetch so opening Bookshelf later feels instantaneous
        window.setTimeout(() => {
          if (state.authenticated && !window.StudyReader) {
            ensureStudyReaderLoaded();
          }
        }, STUDY_CONSTRAINTS.READER_PREFETCH_DELAY_MS);
      }
      if (window.StudyGoogle && typeof window.StudyGoogle.onBootstrap === "function") {
        window.StudyGoogle.onBootstrap();
      }
      startGentleReminderLoop();
    }
    if (window.StudyExpression && typeof window.StudyExpression.onBootstrap === "function") {
      window.StudyExpression.onBootstrap(state.expressionSummary);
    }
    window.requestAnimationFrame(syncAllSliders);
  }

  async function bootstrapWorkspace() {
    const res = await apiFetch("/bootstrap");
    if (!res.ok) {
      if (res.status === 401) {
        clearBootstrapSwrCache();
        setSessionHint(false);
        showAuthGate();
        showAuthBanner("上次登录凭证已过期，请重新验证身份进入书房。", true);
        return;
      }
      showToast(res.data?.error || "加载数据失败");
      return;
    }
    saveBootstrapSwrCache(res.data || {});
    applyBootstrapPayload(res.data || {});
  }

  function setDirtyState(dirty, scheduleSync = true) {
    state.isDirty = dirty;
    if (dirty) editorDirtySeq += 1;
    const pill = $("sync-status-pill");
    const mobileDot = $("mobile-sync-dot");
    if (pill) {
      pill.textContent = dirty ? "编辑中…" : "已同步";
      pill.classList.toggle("is-dirty", dirty);
    }
    if (mobileDot) {
      mobileDot.classList.toggle("is-dirty", dirty);
      mobileDot.title = dirty ? "有未保存草稿" : "云端已同步";
    }
    if (dirty) {
      scheduleSaveLocalDraft();
      if (scheduleSync) scheduleAutoSave();
    } else {
      if (draftSaveTimer) {
        window.clearTimeout(draftSaveTimer);
        draftSaveTimer = null;
      }
      if (state.autoSaveTimer) {
        window.clearTimeout(state.autoSaveTimer);
        state.autoSaveTimer = null;
      }
    }
  }

  function scheduleSaveLocalDraft() {
    if (draftSaveTimer) window.clearTimeout(draftSaveTimer);
    draftSaveTimer = window.setTimeout(() => {
      draftSaveTimer = null;
      saveLocalDraft();
    }, STUDY_CONSTRAINTS.DRAFT_DEBOUNCE_MS);
  }

  function scheduleAutoSave() {
    if (state.autoSaveTimer) window.clearTimeout(state.autoSaveTimer);
    state.autoSaveTimer = window.setTimeout(() => {
      if (!state.authenticated || !state.isDirty || state.isSaving) return;
      const wc = countWords(state.editor);
      const hasBook = state.editor.bookMeta && state.editor.bookMeta.bookTitle;
      if (wc > 0 || hasBook) {
        saveCurrentEntry({ silent: true });
      }
    }, STUDY_CONSTRAINTS.AUTOSAVE_DEBOUNCE_MS);
  }

  /* Flush unsaved edits immediately to cloud in background before switching dates/templates/tabs */
  function flushDirtyEditorInBackground(opts = {}) {
    if (!state.authenticated || !state.isDirty || state.isSaving || !state.editor) return;
    const wc = countWords(state.editor);
    const hasBook = Boolean(state.editor.bookMeta && state.editor.bookMeta.bookTitle);
    if (wc === 0 && !hasBook) return;

    if (state.autoSaveTimer) {
      window.clearTimeout(state.autoSaveTimer);
      state.autoSaveTimer = null;
    }
    if (draftSaveTimer) {
      window.clearTimeout(draftSaveTimer);
      draftSaveTimer = null;
    }
    saveLocalDraft();
    const flushSeq = editorDirtySeq;
    const targetDate = state.editor.entryDate;
    const targetTemplate = state.editor.templateType;
    const targetOriginalId = state.editor.id || null;
    const snap = {
      id: targetOriginalId || undefined,
      entryDate: targetDate,
      templateType: targetTemplate,
      title: state.editor.title,
      mood: state.editor.mood,
      energy: state.editor.energy,
      tags: [...(state.editor.tags || [])],
      isStarred: Boolean(state.editor.isStarred),
      grids: (state.editor.grids || []).map(({ id, prompt, content }) => ({ id, prompt, content })),
      bookMeta: targetTemplate === "reading" && state.editor.bookMeta ? { ...state.editor.bookMeta } : null
    };
    const endpoint = snap.id ? `/entries/${encodeURIComponent(snap.id)}` : "/entries";
    const method = snap.id ? "PUT" : "POST";
    apiFetch(endpoint, { method, body: JSON.stringify(snap), keepalive: Boolean(opts.keepalive) })
      .then((res) => {
        if (res.ok && res.data?.entry) {
          const saved = res.data.entry;
          upsertLocalEntry(saved);
          const sameTarget = Boolean(
            state.editor &&
            state.editor.entryDate === targetDate &&
            state.editor.templateType === targetTemplate &&
            (!targetOriginalId || state.editor.id === targetOriginalId || !state.editor.id)
          );
          if (sameTarget) {
            state.editor.id = saved.id;
          }
          if (!sameTarget || editorDirtySeq === flushSeq) {
            clearLocalDraft(saved.entryDate, saved.templateType);
            if (sameTarget) setDirtyState(false, false);
          }
          renderAllAuxiliaryViews();
        }
      })
      .catch(() => {});
  }

  function draftKey(dateStr, templateType) {
    return `${DRAFT_PREFIX}${dateStr}:${templateType}`;
  }

  function saveLocalDraft() {
    try {
      localStorage.setItem(
        draftKey(state.editor.entryDate, state.editor.templateType),
        JSON.stringify({ savedAt: Date.now(), editor: state.editor })
      );
    } catch {
      // ignore quota errors
    }
  }

  function clearLocalDraft(dateStr, templateType) {
    try {
      localStorage.removeItem(draftKey(dateStr, templateType));
    } catch {
      // ignore
    }
  }

  function loadLocalDraftRecord(dateStr, templateType) {
    try {
      const raw = localStorage.getItem(draftKey(dateStr, templateType));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.editor ? parsed : null;
    } catch {
      return null;
    }
  }

  /* ======================== GENTLE COMPANION & ECHO ======================== */
  function updateCompanionHeader() {
    const phase = state.lightPhase || getAutoTimePhase();
    const meta = PHASE_META[phase] || PHASE_META.afternoon;
    const timeEl = $("companion-time-label");
    const greetEl = $("companion-greeting");
    const whisperEl = $("companion-whisper");
    if (timeEl) timeEl.textContent = meta.kicker;
    if (greetEl) greetEl.textContent = meta.greeting;
    if (whisperEl) whisperEl.textContent = meta.whisper;
  }

  function pickMemoryEcho() {
    const today = getTodayStr();
    const candidates = [];

    // 1. Exact 7 / 30 / 365 days ago
    for (const offset of [7, 30, 365]) {
      const targetDate = addDays(today, -offset);
      const match = state.entries.find((e) => e.entryDate === targetDate);
      if (match) {
        candidates.push({
          type: "entry",
          label: `✦ ${offset === 365 ? "去年今日" : `${offset} 天前的回响`} · ${match.entryDate}`,
          item: match,
          text: extractEntrySnippet(match)
        });
      }
    }

    // 2. Pinned insights
    for (const ins of state.insights) {
      candidates.push({
        type: "insight",
        label: ins.isPinned ? `★ 置顶原则 · ${CATEGORY_LABELS[ins.category] || "沉淀"}` : `✦ 往日知识卡 · ${CATEGORY_LABELS[ins.category] || "沉淀"}`,
        item: ins,
        text: `${ins.title} — ${ins.content}`
      });
    }

    // 3. Past entries (excluding today)
    for (const e of state.entries) {
      if (e.entryDate === today) continue;
      const snip = extractEntrySnippet(e);
      if (snip) {
        candidates.push({
          type: "entry",
          label: `✦ 往日回响 · ${e.entryDate}`,
          item: e,
          text: snip
        });
      }
    }

    const labelEl = $("echo-label");
    const contentEl = $("echo-content");
    const openBtn = $("echo-open-btn");

    if (!candidates.length) {
      state.currentEcho = null;
      labelEl.textContent = "✦ 往日回响";
      contentEl.textContent = "当你坚持写下每日心得或提炼原则卡，这里会温柔浮现过往的智慧回响。";
      openBtn.hidden = true;
      return;
    }

    // Avoid repeating the exact same item if refreshing
    let pool = candidates;
    if (state.currentEcho && candidates.length > 1) {
      pool = candidates.filter((c) => c.item.id !== state.currentEcho.item.id);
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    state.currentEcho = chosen;
    labelEl.textContent = chosen.label;
    contentEl.textContent = chosen.text;
    openBtn.hidden = false;
  }

  function extractEntrySnippet(entry) {
    if (entry.bookMeta && entry.bookMeta.quote) {
      return `《${entry.bookMeta.bookTitle || "读书笔记"}》“${entry.bookMeta.quote}”`;
    }
    const filled = (entry.grids || []).find((g) => g.content && g.content.trim());
    if (filled) return `${filled.prompt}：${filled.content.trim()}`;
    return entry.title || "";
  }

  function checkGentleCallouts() {
    const today = getTodayStr();
    const yesterday = addDays(today, -1);

    // Priority 1: Unlocked Time Capsule waiting to be unsealed!
    const readyCapsule = (state.capsules || []).find((c) => !c.isLocked && !c.openedAt);
    if (readyCapsule) {
      showGentleCallout(
        `时光慢递送达：一封封缄于 ${readyCapsule.sealedAt} 的信《${readyCapsule.title}》今日可以启封阅读。`,
        "立即拆封",
        () => openCapsuleReader(readyCapsule)
      );
      return;
    }

    const hasToday = state.entries.some((e) => e.entryDate === today && e.wordCount > 0);
    const hasYesterday = state.entries.some((e) => e.entryDate === yesterday && e.wordCount > 0);

    if (!hasToday && !hasYesterday && state.entries.length > 0) {
      showGentleCallout(
        "昨日留白也无妨，习惯本就允许呼吸与松弛。你可以随时补记昨日，或从今天轻装重启。",
        "去补记昨日",
        () => loadDateIntoEditor(yesterday)
      );
      return;
    }
    hideGentleCallout();
  }

  function showGentleCallout(text, actionLabel, actionFn) {
    const box = $("gentle-callout");
    const txt = $("gentle-callout-text");
    const act = $("gentle-callout-action");
    if (!box || !txt) return;
    txt.textContent = text;
    if (actionLabel && actionFn) {
      act.textContent = actionLabel;
      act.hidden = false;
      act.onclick = () => {
        hideGentleCallout();
        actionFn();
      };
    } else {
      act.hidden = true;
      act.onclick = null;
    }
    box.hidden = false;
  }

  function hideGentleCallout() {
    const box = $("gentle-callout");
    if (box) box.hidden = true;
  }

  function startGentleReminderLoop() {
    if (startGentleReminderLoop._timer) clearInterval(startGentleReminderLoop._timer);
    const check = () => {
      if (!state.authenticated || !state.preferences.reminderEnabled) return;
      const today = getTodayStr();
      if (state.reminderShownDate === today) return;
      const hasToday = state.entries.some((e) => e.entryDate === today && e.wordCount > 0);
      if (hasToday) return;

      const [rh, rm] = String(state.preferences.reminderTime || "22:00").split(":").map(Number);
      const now = getStudyClockNow();
      if (now.hour > rh || (now.hour === rh && now.minute >= rm)) {
        state.reminderShownDate = today;
        const msg = state.preferences.reminderMessage || "到今天的温柔复盘时间啦，写下一两句今日锚点吧。";
        showGentleCallout(`◔ ${msg}`, "开始记录今日", () => {
          switchView("today");
          loadDateIntoEditor(today);
        });
        if ("Notification" in window && Notification.permission === "granted") {
          try {
            new Notification("反思手札 · 温柔提醒", { body: msg });
          } catch {
            // ignore
          }
        }
      }
    };
    check();
    startGentleReminderLoop._timer = window.setInterval(check, 60 * 1000);
  }

  /* ======================== TODAY EDITOR & GRID DIARY ======================== */
  function loadDateIntoEditor(dateStr, preferredEntryId = null, forceNewTemplate = null) {
    if (
      state.isDirty &&
      state.editor &&
      (state.editor.entryDate !== dateStr ||
        (preferredEntryId && state.editor.id !== preferredEntryId) ||
        (forceNewTemplate && state.editor.templateType !== forceNewTemplate))
    ) {
      flushDirtyEditorInBackground();
    }
    editorDirtySeq += 1;
    state.selectedDate = dateStr;
    const dayEntries = state.entries.filter((e) => e.entryDate === dateStr);

    let target = null;
    if (preferredEntryId) {
      target = dayEntries.find((e) => e.id === preferredEntryId) || null;
    } else if (forceNewTemplate) {
      target = dayEntries.find((e) => e.templateType === forceNewTemplate) || null;
    } else {
      target = dayEntries.find((e) => e.templateType === "daily") || dayEntries[0] || null;
    }

    if (target) {
      const localRecord = loadLocalDraftRecord(target.entryDate, target.templateType);
      const serverTs = new Date(target.updatedAt || 0).getTime();
      if (localRecord && localRecord.editor.id === target.id && localRecord.savedAt > serverTs + 1500) {
        state.editor = localRecord.editor;
        setDirtyState(true);
      } else {
        const tpl = TEMPLATE_META[target.templateType] || TEMPLATE_META.daily;
        state.editor = {
          id: target.id,
          entryDate: target.entryDate,
          templateType: target.templateType,
          title: target.title || "",
          mood: target.mood || 0,
          energy: target.energy || 0,
          tags: [...(target.tags || [])],
          isStarred: Boolean(target.isStarred),
          grids: (target.grids && target.grids.length ? target.grids : tpl.grids).map((g, i) => {
            const matchedTpl = tpl.grids.find((tg) => (g.id && tg.id === g.id) || (g.prompt && tg.prompt === g.prompt));
            return {
              id: g.id || `g_${i + 1}`,
              prompt: g.prompt || "",
              placeholder: matchedTpl?.placeholder || "写下你的思考与感悟……",
              content: g.content || ""
            };
          }),
          bookMeta: target.bookMeta
            ? { ...target.bookMeta }
            : target.templateType === "reading"
            ? { bookTitle: "", author: "", status: "reading", rating: 0, progress: "", quote: "" }
            : null
        };
        setDirtyState(false);
      }
    } else {
      const tplType = forceNewTemplate || state.preferences.defaultTemplate || "daily";
      const localRecord = loadLocalDraftRecord(dateStr, tplType);
      if (localRecord && !localRecord.editor.id) {
        state.editor = localRecord.editor;
        setDirtyState(true);
      } else {
        state.editor = createEmptyEditor(dateStr, tplType);
        setDirtyState(false);
      }
    }

    renderTodayWorkspace();
    if (window.StudyGoogle && typeof window.StudyGoogle.onDateChange === "function") {
      window.StudyGoogle.onDateChange(dateStr);
    }
  }

  function renderTodayWorkspace() {
    // Date bar
    $("date-display-text").textContent = formatFriendlyDate(state.selectedDate);
    $("date-picker-input").value = state.selectedDate;
    $("date-today-btn").hidden = state.selectedDate === getTodayStr();

    // Template tabs
    document.querySelectorAll(".tpl-pill").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.template === state.editor.templateType);
    });

    // Multi-entry strip for same day
    renderDayEntriesStrip();

    // Habits for selectedDate
    renderHabitStrip();

    // Title & star & weekly summary button
    $("entry-title-input").value = state.editor.title || "";
    const starBtn = $("entry-star-btn");
    starBtn.classList.toggle("is-starred", Boolean(state.editor.isStarred));
    starBtn.textContent = state.editor.isStarred ? "★" : "☆";
    starBtn.setAttribute("aria-pressed", String(Boolean(state.editor.isStarred)));
    $("auto-weekly-summary-btn").hidden = state.editor.templateType !== "review";

    // Book metadata panel
    const isReading = state.editor.templateType === "reading";
    $("book-meta-panel").hidden = !isReading;
    if (isReading) {
      if (!state.editor.bookMeta) {
        state.editor.bookMeta = { bookTitle: "", author: "", category: "thinking", status: "reading", rating: 0, progress: "", quote: "" };
      }
      $("book-title-input").value = state.editor.bookMeta.bookTitle || "";
      $("book-author-input").value = state.editor.bookMeta.author || "";
      if ($("book-category-select")) $("book-category-select").value = normalizeBookCategory(state.editor.bookMeta.category);
      $("book-status-select").value = state.editor.bookMeta.status || "reading";
      $("book-progress-input").value = state.editor.bookMeta.progress || "";
      $("book-quote-input").value = state.editor.bookMeta.quote || "";
      renderBookRatingStars();
    }

    // Mood & energy
    document.querySelectorAll("#mood-selector button").forEach((btn) => {
      btn.classList.toggle("is-selected", Number(btn.dataset.mood) === Number(state.editor.mood));
    });
    document.querySelectorAll("#energy-selector button").forEach((btn) => {
      btn.classList.toggle("is-selected", Number(btn.dataset.energy) === Number(state.editor.energy));
    });

    renderTagChips();
    updateMetaSummaryPill();
    renderYesterdayMitStrip();
    renderGridDiaryBoard();
    window.requestAnimationFrame(syncAllSliders);
    updateWordStat();
  }

  function updateMetaSummaryPill() {
    const el = $("meta-summary-text");
    if (!el) return;
    const parts = [];
    if (state.editor.mood) parts.push(MOOD_LABELS[state.editor.mood]);
    if (state.editor.energy) parts.push(`精力${state.editor.energy}`);
    if (state.editor.tags && state.editor.tags.length) {
      parts.push(
        state.editor.tags.length <= 2
          ? state.editor.tags.map((t) => `#${t}`).join(" ")
          : `#${state.editor.tags[0]} +${state.editor.tags.length - 1}`
      );
    }
    el.textContent = parts.length ? parts.join(" · ") : "状态与标签";
  }

  function renderDayEntriesStrip() {
    const strip = $("day-entries-strip");
    const dayEntries = state.entries.filter((e) => e.entryDate === state.selectedDate);
    // Keep interface ultra-clean: only show multi-entry switcher when there are 2+ entries on the same day
    if (dayEntries.length < 2) {
      strip.hidden = true;
      return;
    }
    strip.hidden = false;
    strip.innerHTML = "";

    dayEntries.forEach((entry) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `day-entry-chip${entry.id === state.editor.id ? " is-active" : ""}`;
      const typeName = TEMPLATE_META[entry.templateType]?.label || entry.templateType;
      const label = entry.bookMeta?.bookTitle
        ? `${typeName} · 《${entry.bookMeta.bookTitle}》`
        : entry.title
        ? `${typeName} · ${entry.title.slice(0, 14)}`
        : `${typeName} (${entry.wordCount}字)`;
      chip.textContent = label;
      chip.addEventListener("click", () => loadDateIntoEditor(state.selectedDate, entry.id));
      strip.appendChild(chip);
    });
  }

  function renderBookRatingStars() {
    const rating = Number(state.editor.bookMeta?.rating || 0);
    document.querySelectorAll("#book-rating-stars button").forEach((btn) => {
      btn.classList.toggle("is-lit", Number(btn.dataset.rating) <= rating);
    });
  }

  function renderTagChips() {
    const container = $("entry-tag-chips");
    container.innerHTML = "";
    (state.editor.tags || []).forEach((tag) => {
      const chip = document.createElement("span");
      chip.className = "tag-chip";
      chip.innerHTML = `#${escapeHtml(tag)} <button type="button" aria-label="移除标签">×</button>`;
      chip.querySelector("button").addEventListener("click", () => {
        state.editor.tags = state.editor.tags.filter((t) => t !== tag);
        setDirtyState(true);
        renderTagChips();
        updateMetaSummaryPill();
      });
      container.appendChild(chip);
    });
  }

  function addTagToEditor(raw) {
    const clean = String(raw || "").replace(/^#+/, "").trim().slice(0, 24);
    if (!clean) return;
    if (!state.editor.tags.includes(clean)) {
      state.editor.tags.push(clean);
      setDirtyState(true);
      renderTagChips();
      updateMetaSummaryPill();
    }
  }

  function autoResizeTextarea(ta, minHeight = 102) {
    ta.style.height = "auto";
    ta.style.height = Math.max(minHeight, ta.scrollHeight) + "px";
  }

  function getEditorialCardLayout(idx, total, grid = null) {
    const promptText = String(grid?.prompt || "");
    const gridId = String(grid?.id || "");
    const isHero = idx === 0 && (gridId === "g1" || gridId === "r1" || gridId === "b1" || gridId === "w1" || /微光|关键推进|核心进展|核心洞察|高光|进展/.test(promptText));
    const isMit = gridId === "g6" || /明日|MIT|锚点|行动|下阶段|下一步/.test(promptText);

    if (isHero) {
      return {
        cls: "grid-card--hero",
        tag: /微光/.test(promptText) ? "HERO · 今日微光" : "HERO · 核心主线",
        minH: 112
      };
    }
    if (isMit && idx === total - 1) {
      return {
        cls: "grid-card--anchor",
        tag: /明日|MIT/.test(promptText) ? "MIT · 明日落锚" : "ANCHOR · 行动落锚",
        minH: 90
      };
    }
    if (total >= 6) {
      if (idx === 1 || idx === 2) return { cls: "grid-card--pair", tag: "", minH: 98 };
      if (idx === 3) return { cls: "grid-card--secondary grid-card--secondary-narrow", tag: "", minH: 92 };
      if (idx === 4) return { cls: "grid-card--secondary grid-card--secondary-wide", tag: "", minH: 92 };
      if (idx === 5) return { cls: isMit ? "grid-card--anchor" : "grid-card--extra", tag: isMit ? "MIT · 明日落锚" : "", minH: 90 };
      return { cls: "grid-card--extra", tag: "", minH: 94 };
    }
    if (total === 4) {
      if (idx === 1 || idx === 2) return { cls: "grid-card--pair", tag: "", minH: 98 };
      if (idx === 3) return { cls: isMit ? "grid-card--anchor" : "grid-card--pair", tag: isMit ? "ANCHOR · 行动落锚" : "", minH: 90 };
    }
    return { cls: "grid-card--pair", tag: "", minH: 98 };
  }

  function renderGridDiaryBoard() {
    const board = $("grid-diary-board");
    board.innerHTML = "";
    const total = state.editor.grids.length;
    const frag = document.createDocumentFragment();
    const pendingResizes = [];

    state.editor.grids.forEach((grid, idx) => {
      const layout = getEditorialCardLayout(idx, total, grid);
      const card = document.createElement("article");
      card.className = `grid-card ${layout.cls}${grid.content && grid.content.trim() ? " has-content" : ""}${state.zenGridIndex === idx ? " is-focused-grid" : ""}`;
      card.dataset.gridIdx = String(idx);

      const numStr = String(idx + 1).padStart(2, "0");
      const roleTagHtml = layout.tag ? `<span class="grid-role-tag">${escapeHtml(layout.tag)}</span>` : "";
      const isMitAnchor = layout.cls === "grid-card--anchor" || /明日|MIT|锚点/i.test(grid.prompt || "");
      const gcalMitBtnHtml = isMitAnchor
        ? `<button class="grid-tool-btn grid-gcal-mit-btn" type="button" data-gcal-mit title="将此明日最关键事项排入 Google 日历"${window.StudyGoogle?.isConnected?.() ? "" : " hidden"}>排入日历</button>`
        : "";
      const initCardWc = (grid.content || "").replace(/\s+/g, "").length;
      card.innerHTML = `
        <div class="grid-card-head">
          <span class="grid-index">${numStr}</span>
          <input
            class="grid-prompt-input"
            type="text"
            value="${escapeHtml(grid.prompt)}"
            aria-label="手札引导问题 ${idx + 1}"
            maxlength="120"
          >
          ${roleTagHtml}
          <div class="grid-card-tools">
            ${gcalMitBtnHtml}
            <button class="grid-tool-btn" type="button" data-focus-grid title="书房单格专注写作" aria-label="单格专注">${SVG_ICONS.expand}</button>
            <button class="grid-tool-btn" type="button" data-dice title="随机换一个反思问题" aria-label="换一个问题">${SVG_ICONS.shuffle}</button>
            <button class="grid-tool-btn" type="button" data-distill title="提炼为个人知识/原则卡" aria-label="提炼为知识卡">${SVG_ICONS.sparkle}</button>
            ${total > 1 ? `<button class="grid-tool-btn" type="button" data-remove title="移除此便笺（支持撤销）" aria-label="移除此便笺">${SVG_ICONS.close}</button>` : ""}
          </div>
        </div>
        <textarea
          class="grid-textarea"
          placeholder="${escapeHtml(grid.placeholder || "落笔写下一两句此刻的思考与收获……（输入 / 快捷插入 · Ctrl+Enter 跳转下一格）")}"
        >${escapeHtml(grid.content || "")}</textarea>
        <span class="grid-card-wc" aria-hidden="true"${initCardWc ? "" : " hidden"}>${initCardWc} 字</span>
      `;

      const promptInput = card.querySelector(".grid-prompt-input");
      const textarea = card.querySelector(".grid-textarea");
      const cardWcEl = card.querySelector(".grid-card-wc");

      const syncTextareaChanged = () => {
        state.editor.grids[idx].content = textarea.value;
        const cardWc = textarea.value.replace(/\s+/g, "").length;
        card.classList.toggle("has-content", cardWc > 0);
        if (cardWcEl) {
          cardWcEl.hidden = cardWc === 0;
          cardWcEl.textContent = `${cardWc} 字`;
        }
        autoResizeTextarea(textarea, layout.minH);
        setDirtyState(true);
        updateWordStat();
      };

      promptInput.addEventListener("input", () => {
        state.editor.grids[idx].prompt = promptInput.value;
        setDirtyState(true);
      });

      textarea.addEventListener("input", () => {
        syncTextareaChanged();
        handleSlashCheck(textarea, idx);
        handleWikiLinkCheck(textarea, idx);
      });

      textarea.addEventListener("keydown", (ev) => {
        if (handleWikiLinkKeydown(ev, textarea, idx)) return;
        if (handleSlashKeydown(ev, textarea, idx)) return;
        if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") {
          ev.preventDefault();
          const allTas = [...board.querySelectorAll(".grid-textarea")];
          const nextTa = allTas[idx + 1];
          if (nextTa) {
            nextTa.focus();
            nextTa.scrollIntoView({ behavior: "smooth", block: "center" });
          } else {
            saveCurrentEntry();
          }
          return;
        }
        handleSmartListEnter(ev, textarea, syncTextareaChanged);
      });

      const gcalMitBtn = card.querySelector("[data-gcal-mit]");
      if (gcalMitBtn) {
        gcalMitBtn.addEventListener("click", () => {
          const raw = (state.editor.grids[idx].content || "").trim();
          const firstLine = raw
            .split(/\r?\n/)
            .map((l) => l.replace(/^[-*•\d.\s\[\]xX]+/, "").trim())
            .find(Boolean);
          const targetDate = addDays(state.selectedDate || getTodayStr(), 1);
          window.StudyGoogle?.openQuickSchedule?.({
            summary: firstLine ? firstLine.slice(0, 80) : "书房深度专注 · MIT",
            date: targetDate,
            startTime: "09:30",
            durationMinutes: 60,
            kind: "mit"
          });
        });
      }

      card.querySelector("[data-focus-grid]").addEventListener("click", () => {
        if (state.zenMode && state.zenGridIndex === idx) {
          exitZenMode();
        } else {
          enterZenMode(idx);
          window.setTimeout(() => textarea.focus(), 80);
        }
      });

      card.querySelector("[data-dice]").addEventListener("click", () => {
        const choices = PROMPT_BANK.filter((p) => p !== state.editor.grids[idx].prompt);
        const nextPrompt = choices[Math.floor(Math.random() * choices.length)];
        state.editor.grids[idx].prompt = nextPrompt;
        promptInput.value = nextPrompt;
        setDirtyState(true);
        textarea.focus();
      });

      card.querySelector("[data-distill]").addEventListener("click", () => {
        const text = (state.editor.grids[idx].content || "").trim();
        if (!text) {
          showToast("先在这个格子里写下一点想法，再提炼成知识卡片吧");
          textarea.focus();
          return;
        }
        openInsightModal({
          title: text.split(/[。！？\n]/)[0].slice(0, 42),
          content: text,
          category: state.editor.templateType === "reading" ? "reading" : state.editor.templateType === "research" ? "research" : "principle",
          sourceEntryId: state.editor.id,
          sourceDate: state.editor.entryDate,
          sourceLabel: state.editor.bookMeta?.bookTitle
            ? `《${state.editor.bookMeta.bookTitle}》`
            : `${TEMPLATE_META[state.editor.templateType]?.label || "反思"} · ${state.editor.grids[idx].prompt}`,
          tags: state.editor.tags
        });
      });

      const removeBtn = card.querySelector("[data-remove]");
      if (removeBtn) {
        removeBtn.addEventListener("click", () => {
          const removedGrid = { ...state.editor.grids[idx] };
          const removedIdx = idx;
          state.editor.grids.splice(idx, 1);
          setDirtyState(true);
          renderGridDiaryBoard();
          updateWordStat();
          const label = (removedGrid.prompt || `第 ${removedIdx + 1} 格`).slice(0, 14);
          showToast(`已移除「${label}」`, 6000, {
            actionLabel: "撤销",
            onAction: () => {
              const restoreAt = Math.min(removedIdx, state.editor.grids.length);
              state.editor.grids.splice(restoreAt, 0, removedGrid);
              setDirtyState(true);
              renderGridDiaryBoard();
              updateWordStat();
              const restoredTa = $("grid-diary-board")?.querySelectorAll(".grid-textarea")?.[restoreAt];
              if (restoredTa) restoredTa.focus();
              showToast(`已恢复「${label}」✦`, 1500);
            }
          });
        });
      }

      frag.appendChild(card);
      pendingResizes.push([textarea, layout.minH]);
    });
    // Append all cards in 1 DOM commit, then batch textarea auto-resizes (eliminates interleaved layout thrash!)
    board.appendChild(frag);
    for (const [ta, minH] of pendingResizes) {
      ta.style.height = "auto";
    }
    const measured = pendingResizes.map(([ta, minH]) => Math.max(minH, ta.scrollHeight + 2));
    for (let i = 0; i < pendingResizes.length; i++) {
      pendingResizes[i][0].style.height = `${measured[i]}px`;
    }
  }

  function updateWordStat() {
    const wc = countWords(state.editor);
    const filledGrids = state.editor.grids.filter((g) => g.content && g.content.trim()).length;
    let gentleMsg = "写下一句即刻落锚";
    if (wc > 0 && wc < 40) gentleMsg = "很棒的开始，写下一句就是今日的锚点";
    else if (wc >= 40 && wc < 180) gentleMsg = "思绪清澈，持续沉淀中";
    else if (wc >= 180) gentleMsg = "今日深度反思已非常丰盈";
    $("editor-word-stat").textContent = `${wc} 字 · 已写 ${filledGrids}/${state.editor.grids.length} 格 · ${gentleMsg}`;

    const dotsWrap = $("editor-grid-dots");
    if (dotsWrap) {
      // Patch existing dots in-place on keystrokes instead of tearing down & recreating DOM nodes
      if (dotsWrap.children.length === state.editor.grids.length) {
        state.editor.grids.forEach((g, idx) => {
          const dot = dotsWrap.children[idx];
          if (!dot) return;
          const filled = Boolean(g.content && g.content.trim());
          dot.classList.toggle("is-filled", filled);
          const nextTitle = `跳至 0${idx + 1} ${g.prompt || "便笺"} (Alt+${idx + 1})`;
          if (dot.title !== nextTitle) {
            dot.title = nextTitle;
            dot.setAttribute("aria-label", nextTitle);
          }
        });
      } else {
        dotsWrap.innerHTML = "";
        state.editor.grids.forEach((g, idx) => {
          const filled = Boolean(g.content && g.content.trim());
          const dot = document.createElement("button");
          dot.type = "button";
          dot.className = `editor-grid-dot${filled ? " is-filled" : ""}`;
          dot.title = `跳至 0${idx + 1} ${g.prompt || "便笺"} (Alt+${idx + 1})`;
          dot.setAttribute("aria-label", dot.title);
          dot.addEventListener("click", () => {
            const ta = $("grid-diary-board")?.querySelectorAll(".grid-textarea")?.[idx];
            if (ta) {
              ta.scrollIntoView({ behavior: "smooth", block: "center" });
              window.setTimeout(() => ta.focus(), 160);
            }
          });
          dotsWrap.appendChild(dot);
        });
      }
    }
  }

  function switchTemplate(nextType) {
    if (state.editor.templateType === nextType) return;
    // Check if there is an existing saved entry of that template on this date
    const existing = state.entries.find(
      (e) => e.entryDate === state.selectedDate && e.templateType === nextType
    );
    if (existing) {
      loadDateIntoEditor(state.selectedDate, existing.id);
      return;
    }

    const hasContent = countWords(state.editor) > 0;
    if (!state.editor.id && !hasContent) {
      editorDirtySeq += 1;
      state.editor = createEmptyEditor(state.selectedDate, nextType);
    } else if (state.editor.id) {
      // Starting a new entry of another template on the same date (e.g., adding a Reading Note)
      editorDirtySeq += 1;
      state.editor = createEmptyEditor(state.selectedDate, nextType);
      setDirtyState(false);
    } else {
      // Keep typed text in first matching grids if switching before saving
      const tpl = TEMPLATE_META[nextType];
      const oldContents = state.editor.grids.map((g) => g.content).filter(Boolean);
      state.editor.templateType = nextType;
      state.editor.grids = tpl.grids.map((g, i) => ({
        id: g.id,
        prompt: g.prompt,
        placeholder: g.placeholder,
        content: oldContents[i] || ""
      }));
      state.editor.bookMeta =
        nextType === "reading"
          ? { bookTitle: "", author: "", status: "reading", rating: 0, progress: "", quote: "" }
          : null;
      setDirtyState(true);
    }
    renderTodayWorkspace();
  }

  function populateWeeklySummary() {
    const end = state.selectedDate;
    const start = addDays(end, -6);
    const weekEntries = state.entries.filter((e) => e.entryDate >= start && e.entryDate <= end && e.templateType !== "review");
    const weekLogs = state.habitLogs.filter((l) => l.logDate >= start && l.logDate <= end && l.completed);

    const tagCounts = new Map();
    const highlights = [];
    for (const e of weekEntries) {
      (e.tags || []).forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1));
      const g1 = (e.grids || []).find((g) => g.content && g.content.trim());
      if (g1) highlights.push(`- ${e.entryDate}：${g1.content.trim().slice(0, 60)}`);
    }
    const topTags = [...tagCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([t]) => `#${t}`)
      .join(" ");

    const summaryText = [
      `周期：${start} 至 ${end}`,
      `共记录 ${weekEntries.length} 篇反思，完成习惯打卡 ${weekLogs.length} 次。`,
      topTags ? `高频主题：${topTags}` : "",
      highlights.length ? "\n近期微光摘录：\n" + highlights.slice(0, 5).join("\n") : ""
    ]
      .filter(Boolean)
      .join("\n");

    if (!state.editor.title) state.editor.title = `${start.slice(5)} ~ ${end.slice(5)} 阶段复盘`;
    if (state.editor.grids[0]) {
      state.editor.grids[0].content = state.editor.grids[0].content
        ? `${state.editor.grids[0].content}\n\n${summaryText}`
        : summaryText;
    }
    setDirtyState(true);
    renderTodayWorkspace();
    showToast("已自动汇总近 7 天记录与打卡脉络");
  }

  async function saveCurrentEntry(options = {}) {
    const silent = Boolean(options && options.silent);
    if (state.isSaving) return;
    if (state.autoSaveTimer) {
      window.clearTimeout(state.autoSaveTimer);
      state.autoSaveTimer = null;
    }
    if (draftSaveTimer) {
      window.clearTimeout(draftSaveTimer);
      draftSaveTimer = null;
    }
    const wc = countWords(state.editor);
    const hasBook = state.editor.bookMeta && state.editor.bookMeta.bookTitle;
    if (wc === 0 && !hasBook) {
      if (!silent) showToast("先在任意一个格子里写下一句话再保存吧");
      return;
    }

    const saveSeq = editorDirtySeq;
    const targetDate = state.editor.entryDate;
    const targetTemplate = state.editor.templateType;
    const targetOriginalId = state.editor.id || null;

    state.isSaving = true;
    const saveBtn = $("save-entry-btn");
    const saveTopBtn = $("save-entry-top-btn");
    const syncPill = $("sync-status-pill");
    if (syncPill) syncPill.textContent = "保存中…";
    if (!silent) {
      saveBtn.disabled = true;
      saveBtn.textContent = "保存中……";
      if (saveTopBtn) {
        saveTopBtn.disabled = true;
        saveTopBtn.textContent = "保存中…";
      }
    }

    let shouldRescheduleConcurrent = false;
    try {
      const payload = {
        id: targetOriginalId || undefined,
        entryDate: targetDate,
        templateType: targetTemplate,
        title: state.editor.title,
        mood: state.editor.mood,
        energy: state.editor.energy,
        tags: [...(state.editor.tags || [])],
        isStarred: Boolean(state.editor.isStarred),
        grids: state.editor.grids.map(({ id, prompt, content }) => ({ id, prompt, content })),
        bookMeta: targetTemplate === "reading" && state.editor.bookMeta ? { ...state.editor.bookMeta } : null
      };

      const endpoint = targetOriginalId ? `/entries/${encodeURIComponent(targetOriginalId)}` : "/entries";
      const method = targetOriginalId ? "PUT" : "POST";
      const res = await apiFetch(endpoint, { method, body: JSON.stringify(payload) });

      if (!res.ok) {
        if (res.status === 401) {
          clearBootstrapSwrCache();
          setSessionHint(false);
          showAuthGate();
          showAuthBanner("会话已过期，请重新登录。");
          return;
        }
        if (!silent) showToast(res.data?.error || "保存失败，草稿已保留在本地");
        return;
      }

      const saved = res.data.entry;
      upsertLocalEntry(saved);

      const sameEditorTarget = Boolean(
        state.editor &&
        state.editor.entryDate === targetDate &&
        state.editor.templateType === targetTemplate &&
        (!targetOriginalId || state.editor.id === targetOriginalId || !state.editor.id)
      );
      if (sameEditorTarget) {
        state.editor.id = saved.id;
      }

      if (editorDirtySeq === saveSeq && sameEditorTarget) {
        clearLocalDraft(saved.entryDate, saved.templateType);
        setDirtyState(false, false);
        const hm = getStudyClockNow().hhmm;
        if (syncPill) syncPill.textContent = `已同步 · ${hm}`;
      } else if (!sameEditorTarget) {
        clearLocalDraft(saved.entryDate, saved.templateType);
      } else {
        // Concurrent keystrokes occurred during in-flight save; preserve dirty state and reschedule!
        shouldRescheduleConcurrent = true;
      }

      // Reflect auto-checked habit locally too
      if (saved.wordCount > 0 && state.habits.some((h) => h.id === "habit_reflect" && !h.archived)) {
        if (!state.habitLogs.some((l) => l.habitId === "habit_reflect" && l.logDate === saved.entryDate)) {
          state.habitLogs.push({
            habitId: "habit_reflect",
            logDate: saved.entryDate,
            completed: true,
            note: "auto"
          });
          bumpDataCaches();
        }
      }

      // Avoid interrupting focus/caret on silent auto-save; only refresh visible Today chrome
      // (Review / Vault / Stats re-render fresh on tab switch, eliminating hidden-view DOM churn while typing!)
      renderHabitStrip();
      renderDayEntriesStrip();
      if (!silent) {
        renderAllAuxiliaryViews();
      } else {
        updateNavBadgesOnly();
      }
      hideGentleCallout();
      if (!silent) {
        if (sameEditorTarget && editorDirtySeq === saveSeq) {
          renderTodayWorkspace();
        }
        showToast("已温柔落锚并同步云端 ✓");
      }
    } catch {
      if (!silent) showToast("网络波动，内容已安全暂存在本地浏览器草稿");
    } finally {
      state.isSaving = false;
      saveBtn.disabled = false;
      saveBtn.textContent = "保存记录";
      if (saveTopBtn) {
        saveTopBtn.disabled = false;
        saveTopBtn.textContent = "保存";
      }
      if (shouldRescheduleConcurrent && state.isDirty) {
        scheduleSaveLocalDraft();
        scheduleAutoSave();
      }
    }
  }

  function upsertLocalEntry(entry) {
    const idx = state.entries.findIndex((e) => e.id === entry.id);
    if (idx >= 0) state.entries[idx] = entry;
    else state.entries.unshift(entry);
    state.entries.sort((a, b) => (b.entryDate + b.updatedAt).localeCompare(a.entryDate + a.updatedAt));
    bumpDataCaches();
    dirtyViews.add("review");
    dirtyViews.add("vault");
    dirtyViews.add("stats");
  }

  /* ======================== HABITS ======================== */
  function getActiveHabits() {
    return state.habits.filter((h) => !h.archived);
  }

  function isHabitDoneOn(habitId, dateStr) {
    return state.habitLogs.some((l) => l.habitId === habitId && l.logDate === dateStr && l.completed);
  }

  function renderHabitStrip() {
    const container = $("habit-pills-container");
    const activeHabits = getActiveHabits();
    container.innerHTML = "";
    let doneCount = 0;

    activeHabits.forEach((h) => {
      const done = isHabitDoneOn(h.id, state.selectedDate);
      if (done) doneCount++;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.habitId = String(h.id);
      btn.className = `habit-pill habit-stamp${done ? " is-done" : ""}`;
      btn.setAttribute("aria-pressed", String(done));
      btn.innerHTML = `${renderHabitIcon(h)}<span>${escapeHtml(h.name)}</span><span class="habit-check-badge">${done ? "印" : "＋"}</span>`;
      btn.addEventListener("click", () => toggleHabit(h.id, state.selectedDate, !done));
      container.appendChild(btn);
    });

    $("habit-ratio-badge").textContent = `${doneCount}/${activeHabits.length}`;
    const ring = $("habit-ring-fg");
    if (ring) {
      const pct = activeHabits.length ? doneCount / activeHabits.length : 0;
      const circumference = 2 * Math.PI * 9;
      ring.style.strokeDashoffset = (circumference * (1 - pct)).toFixed(2);
    }
  }

  const habitToggleInFlight = new Set();

  async function toggleHabit(habitId, logDate, nextState) {
    const lockKey = `${habitId}|${logDate}`;
    if (habitToggleInFlight.has(lockKey)) return;
    habitToggleInFlight.add(lockKey);

    try {
      // Snapshot prior state for clean rollback on network/API failure
      const idx = state.habitLogs.findIndex((l) => l.habitId === habitId && l.logDate === logDate);
      const prevEntry = idx >= 0 ? { ...state.habitLogs[idx] } : null;

      // Optimistic UI update
      if (nextState) {
        if (idx >= 0) state.habitLogs[idx].completed = true;
        else state.habitLogs.push({ habitId, logDate, completed: true, note: "" });
      } else if (idx >= 0) {
        state.habitLogs.splice(idx, 1);
      }
      bumpDataCaches();
      renderHabitStrip();
      markViewsDirty("review", "stats");

      const res = await apiFetch("/habit-logs/toggle", {
        method: "POST",
        body: JSON.stringify({ habitId, logDate, completed: nextState })
      }).catch(() => ({ ok: false }));

      if (!res.ok) {
        // Exact rollback of optimistic habit mutation
        const curIdx = state.habitLogs.findIndex((l) => l.habitId === habitId && l.logDate === logDate);
        if (prevEntry) {
          if (curIdx >= 0) state.habitLogs[curIdx] = prevEntry;
          else state.habitLogs.push(prevEntry);
        } else if (curIdx >= 0) {
          state.habitLogs.splice(curIdx, 1);
        }
        bumpDataCaches();
        renderHabitStrip();
        markViewsDirty("review", "stats");
        showToast("打卡同步失败，已恢复原状态，请稍后重试");
      } else if (nextState) {
        const habit = state.habits.find((h) => h.id === habitId);
        showToast(`已钤印「${habit ? habit.name : "日课"}」✦`, 1400);
      }
    } finally {
      habitToggleInFlight.delete(lockKey);
    }
  }

  function renderHabitManager() {
    const list = $("habit-manager-list");
    list.innerHTML = "";
    state.habits.forEach((h) => {
      const row = document.createElement("div");
      row.className = "habit-manager-row";
      row.innerHTML = `
        <span><strong>${escapeHtml(h.icon)}</strong> ${escapeHtml(h.name)} ${h.archived ? "<em>(已归档)</em>" : ""}</span>
        <div class="modal-action-group">
          <button class="text-btn" type="button" data-toggle-archive>${h.archived ? "恢复" : "归档"}</button>
          <button class="text-btn" type="button" data-delete-habit style="color:var(--danger)">删除</button>
        </div>
      `;
      const archiveBtn = row.querySelector("[data-toggle-archive]");
      const deleteBtn = row.querySelector("[data-delete-habit]");
      archiveBtn.addEventListener("click", async () => {
        if (archiveBtn.disabled || deleteBtn.disabled) return;
        archiveBtn.disabled = true;
        deleteBtn.disabled = true;
        try {
          const res = await apiFetch(`/habits/${encodeURIComponent(h.id)}`, {
            method: "PUT",
            body: JSON.stringify({ archived: !h.archived })
          });
          if (res.ok) {
            h.archived = res.data.habit.archived;
            bumpDataCaches();
            markViewsDirty("review", "stats");
            renderHabitManager();
            renderHabitStrip();
            renderStatsView();
          } else {
            showToast(res.data?.error || "更新习惯状态失败，请稍后重试");
          }
        } finally {
          archiveBtn.disabled = false;
          deleteBtn.disabled = false;
        }
      });
      deleteBtn.addEventListener("click", async () => {
        if (archiveBtn.disabled || deleteBtn.disabled) return;
        if (!window.confirm(`确定删除习惯「${h.name}」及其历史打卡记录吗？`)) return;
        archiveBtn.disabled = true;
        deleteBtn.disabled = true;
        try {
          const res = await apiFetch(`/habits/${encodeURIComponent(h.id)}`, { method: "DELETE" });
          if (res.ok) {
            state.habits = state.habits.filter((x) => x.id !== h.id);
            state.habitLogs = state.habitLogs.filter((l) => l.habitId !== h.id);
            bumpDataCaches();
            markViewsDirty("review", "stats");
            renderHabitManager();
            renderHabitStrip();
            renderStatsView();
            showToast("已删除习惯");
          } else {
            showToast(res.data?.error || "删除习惯失败，请稍后重试");
          }
        } finally {
          archiveBtn.disabled = false;
          deleteBtn.disabled = false;
        }
      });
      list.appendChild(row);
    });
  }

  /* ======================== VIEW 2: TIMELINE CARD WALL & MODAL ======================== */
  function populateReviewFilters() {
    const tagSel = $("review-tag-filter");
    const monthSel = $("review-month-filter");
    const allTags = new Set();
    const allMonths = new Set();
    state.entries.forEach((e) => {
      (e.tags || []).forEach((t) => allTags.add(t));
      if (e.entryDate) allMonths.add(e.entryDate.slice(0, 7));
    });

    const prevTag = tagSel.value;
    tagSel.innerHTML = '<option value="">全部标签</option>';
    [...allTags].sort().forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t;
      opt.textContent = `#${t}`;
      tagSel.appendChild(opt);
    });
    tagSel.value = allTags.has(prevTag) ? prevTag : "";

    const prevMonth = monthSel.value;
    monthSel.innerHTML = '<option value="">全部月份</option>';
    [...allMonths].sort().reverse().forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m;
      monthSel.appendChild(opt);
    });
    monthSel.value = allMonths.has(prevMonth) ? prevMonth : "";
  }

  function getFilteredReviewEntries() {
    const q = state.reviewSearch.trim().toLowerCase();
    return state.entries.filter((e) => {
      if (state.reviewFilterType === "starred" && !e.isStarred) return false;
      if (state.reviewFilterType !== "all" && state.reviewFilterType !== "starred" && e.templateType !== state.reviewFilterType) {
        return false;
      }
      if (state.reviewTag && !(e.tags || []).includes(state.reviewTag)) return false;
      if (state.reviewMonth && !e.entryDate.startsWith(state.reviewMonth)) return false;
      if (q) {
        const hay = [
          e.entryDate,
          e.title,
          (e.tags || []).join(" "),
          e.bookMeta?.bookTitle || "",
          e.bookMeta?.author || "",
          e.bookMeta?.quote || "",
          ...(e.grids || []).map((g) => `${g.prompt} ${g.content}`)
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderReviewWall() {
    populateReviewFilters();
    const grid = $("review-cards-grid");
    const list = getFilteredReviewEntries();
    const revBadge = $("nav-badge-review");
    if (revBadge) revBadge.textContent = String(state.entries.length);
    grid.innerHTML = "";

    if (!list.length) {
      grid.innerHTML = `
        <div class="empty-state">
          <strong>暂无匹配的时光卡片</strong>
          <p>调整筛选条件，或回到「今日格志」写下第一条反思吧。</p>
        </div>
      `;
      return;
    }

    const habitCountByDate = getCompletedHabitCountByDateMap();
    const frag = document.createDocumentFragment();
    list.forEach((entry, index) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "review-card";
      card.dataset.type = entry.templateType;

      const typeLabel = TEMPLATE_META[entry.templateType]?.label || entry.templateType;
      const displayTitle =
        entry.templateType === "reading" && entry.bookMeta?.bookTitle
          ? `《${entry.bookMeta.bookTitle}》${entry.title ? ` · ${entry.title}` : ""}`
          : entry.title || `${entry.entryDate} ${typeLabel}`;

      const filledGrids = (entry.grids || []).filter((g) => g.content && g.content.trim()).slice(0, 2);
      const excerptsHtml = filledGrids
        .map(
          (g) =>
            `<div class="review-excerpt-item"><strong>${escapeHtml(g.prompt)}：</strong>${escapeHtml(g.content.trim())}</div>`
        )
        .join("");

      const dayHabitCount = habitCountByDate.get(entry.entryDate) || 0;
      const moodText = entry.mood ? `心情 ${MOOD_LABELS[entry.mood]}` : "";
      const starMark = entry.isStarred ? " ★" : "";
      const tagsHtml = (entry.tags || [])
        .slice(0, 3)
        .map((t) => `<span>#${escapeHtml(t)}</span>`)
        .join("");

      card.innerHTML = `
        <div class="review-card-top">
          <span class="review-date">${escapeHtml(entry.entryDate)}${starMark}</span>
          <span class="type-badge ${escapeHtml(entry.templateType)}">${escapeHtml(typeLabel)}</span>
        </div>
        <h3 class="review-card-title">${escapeHtml(displayTitle)}</h3>
        <div class="review-excerpts">${excerptsHtml || '<div class="review-excerpt-item">点击展开完整记录</div>'}</div>
        <div class="review-card-foot">
          <div class="mini-tags">${tagsHtml}</div>
          <span>${[moodText, dayHabitCount ? `打卡 ${dayHabitCount}` : "", `${entry.wordCount}字`].filter(Boolean).join(" · ")}</span>
        </div>
      `;

      card.addEventListener("click", () => openEntryModal(list, index));
      frag.appendChild(card);
    });
    grid.appendChild(frag);
  }

  function openEntryModal(list, index) {
    if (!list.length || index < 0 || index >= list.length) return;
    state.modalEntryList = list;
    state.modalEntryIndex = index;
    renderEntryModalContent();
    openModal("entry-modal");
  }

  function renderEntryModalContent() {
    const entry = state.modalEntryList[state.modalEntryIndex];
    if (!entry) return;
    const typeLabel = TEMPLATE_META[entry.templateType]?.label || entry.templateType;
    const displayTitle =
      entry.templateType === "reading" && entry.bookMeta?.bookTitle
        ? `《${entry.bookMeta.bookTitle}》${entry.title ? ` — ${entry.title}` : ""}`
        : entry.title || `${formatFriendlyDate(entry.entryDate)} ${typeLabel}`;

    $("entry-modal-meta").textContent = `${formatFriendlyDate(entry.entryDate)} · ${typeLabel}`;
    $("entry-modal-title").textContent = displayTitle;

    const body = $("entry-modal-body");
    const dayHabits = state.habitLogs
      .filter((l) => l.logDate === entry.entryDate && l.completed)
      .map((l) => state.habits.find((h) => h.id === l.habitId))
      .filter(Boolean);

    const pills = [];
    if (entry.mood) pills.push(`心情：${MOOD_LONG_LABELS[entry.mood]} (${entry.mood}/5)`);
    if (entry.energy) pills.push(`精力：${entry.energy}/5`);
    pills.push(`${entry.wordCount} 字`);
    (entry.tags || []).forEach((t) => pills.push(`#${t}`));
    dayHabits.forEach((h) => pills.push(`✓ ${h.name}`));

    let html = `<div class="reader-meta-strip">${pills.map((p) => `<span class="reader-pill">${escapeHtml(p)}</span>`).join("")}</div>`;

    if (entry.bookMeta && entry.bookMeta.bookTitle) {
      const stars = entry.bookMeta.rating ? "★".repeat(entry.bookMeta.rating) + "☆".repeat(5 - entry.bookMeta.rating) : "";
      html += `
        <div class="book-meta-panel" style="margin-bottom:1rem;">
          <div><strong>《${escapeHtml(entry.bookMeta.bookTitle)}》</strong> ${entry.bookMeta.author ? `· ${escapeHtml(entry.bookMeta.author)}` : ""} ${stars ? `· <span style="color:#d4963a">${stars}</span>` : ""}</div>
          <div style="font-size:0.82rem;color:var(--muted);">状态：${escapeHtml(BOOK_STATUS_LABELS[entry.bookMeta.status] || "阅读中")} ${entry.bookMeta.progress ? `· 进度：${escapeHtml(entry.bookMeta.progress)}` : ""}</div>
          ${entry.bookMeta.quote ? `<div class="book-quote-box">“${escapeHtml(entry.bookMeta.quote)}”</div>` : ""}
        </div>
      `;
    }

    html += '<div class="reader-grid-list">';
    const filledGrids = (entry.grids || []).filter((g) => g.content && g.content.trim());
    filledGrids.forEach((g, idx) => {
      html += `
        <div class="reader-grid-block">
          <div class="reader-grid-head">
            <h4>${escapeHtml(g.prompt || `格子 ${idx + 1}`)}</h4>
            <button class="text-btn" type="button" data-modal-distill-grid="${idx}">✦ 提炼为知识卡</button>
          </div>
          <div class="reader-markdown">${renderSafeMarkdown(g.content)}</div>
        </div>
      `;
    });
    if (!filledGrids.length) {
      html += '<p style="color:var(--muted)">此篇尚无正文内容。</p>';
    }
    html += "</div>";

    const linkedInsights = state.insights.filter((ins) => ins.sourceEntryId === entry.id);
    if (linkedInsights.length) {
      html += `
        <div style="margin-top:1.1rem;padding-top:0.85rem;border-top:1px solid var(--line);">
          <div class="meta-mini-label" style="margin-bottom:0.45rem;">✦ 由本篇提炼的知识卡片 (${linkedInsights.length})</div>
          <div class="mini-tags">
            ${linkedInsights.map((ins) => `<button class="day-entry-chip" type="button" data-open-linked-insight="${escapeHtml(ins.id)}">✦ ${escapeHtml(ins.title)}</button>`).join("")}
          </div>
        </div>
      `;
    }

    const entryBacklinks = findBacklinksForEntry(entry);
    if (entryBacklinks.length) {
      html += `
        <div class="backlinks-box">
          <h4>双向提及 · 引用过此篇的手札 (${entryBacklinks.length})</h4>
          <div class="backlinks-list">
            ${entryBacklinks
              .map(
                (ref) =>
                  `<button class="backlink-pill" type="button" data-open-backlink-entry="${escapeHtml(ref.id)}">${escapeHtml(ref.entryDate)} · ${escapeHtml(ref.title || TEMPLATE_META[ref.templateType]?.label || "手札")}</button>`
              )
              .join("")}
          </div>
        </div>
      `;
    }

    const UNSEALED_ANN_KEY = "study-unsealed-annotations-v1";
    const getUnsealedAnnSet = () => {
      try {
        const arr = JSON.parse(localStorage.getItem(UNSEALED_ANN_KEY) || "[]");
        return new Set(Array.isArray(arr) ? arr : []);
      } catch {
        return new Set();
      }
    };
    const markUnsealedAnn = (annId, unsealed) => {
      try {
        const s = getUnsealedAnnSet();
        if (unsealed) s.add(annId);
        else s.delete(annId);
        localStorage.setItem(UNSEALED_ANN_KEY, JSON.stringify([...s].slice(-400)));
      } catch {}
    };

    const unsealedSet = getUnsealedAnnSet();
    const entryNotes = (state.annotations || []).filter((a) => a.entryId === entry.id);
    const freshAnnId = state._freshAnnotationId || null;
    state._freshAnnotationId = null;

    html += `
      <div class="margin-annotations-section">
        <div class="margin-annotations-head">
          <h4>朱砂眉批 · 与当时的自己对话 (${entryNotes.length})</h4>
          <button type="button" class="text-btn margin-seal-config-btn" data-modal-open-seal>改印</button>
        </div>
        <div class="margin-note-list" id="modal-margin-note-list">
          ${
            entryNotes.length
              ? entryNotes
                  .map((note) => {
                    const showSeal = !unsealedSet.has(note.id);
                    const sealHtml =
                      showSeal && window.StudySeal?.renderSealHtml
                        ? window.StudySeal.renderSealHtml({
                            size: "sm",
                            fresh: Boolean(freshAnnId && freshAnnId === note.id),
                            className: "margin-note-seal"
                          })
                        : "";
                    return `
                <div class="margin-note-item">
                  <div class="margin-note-body">
                    <div>${escapeHtml(note.content)}</div>
                    <span class="margin-note-time">批注于 ${escapeHtml((note.createdAt || "").slice(0, 10))}</span>
                  </div>
                  <div class="margin-note-tail">
                    ${sealHtml}
                    <button class="text-btn" type="button" data-del-annotation="${escapeHtml(note.id)}" style="color:var(--danger);font-size:0.74rem;">删</button>
                  </div>
                </div>`;
                  })
                  .join("")
              : '<div style="font-size:0.82rem;color:var(--muted);font-family:var(--font-serif);">尚未落眉批。隔些时日再回读，留下一句此刻的新感悟吧。</div>'
          }
        </div>
        <form class="margin-note-form" id="modal-margin-note-form">
          <input id="modal-margin-note-input" type="text" maxlength="500" placeholder="写一句朱砂眉批（不改动原文，留给未来的对照）……" required>
          <label class="margin-seal-toggle" title="落批时自动盖上个人朱砂印章">
            <input type="checkbox" id="modal-margin-seal-check" checked>
            <span class="margin-seal-preview-mini">${window.StudySeal?.renderSealHtml?.({ size: "xs", respectEnabled: false }) || ""}</span>
            <span>钤印</span>
          </label>
          <button class="btn-ghost-sm" type="submit">落眉批</button>
        </form>
      </div>
    `;

    body.innerHTML = html;

    body.querySelector("[data-modal-open-seal]")?.addEventListener("click", () => {
      openModal("settings-modal");
      window.setTimeout(() => {
        $("seal-settings-block")?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 120);
    });

    // Bind inline [[wikilink]] chips inside reader markdown
    body.querySelectorAll("[data-wikilink]").forEach((btn) => {
      btn.addEventListener("click", () => navigateWikiLink(btn.dataset.wikilink));
    });

    body.querySelectorAll("[data-open-backlink-entry]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ref = state.entries.find((x) => x.id === btn.dataset.openBacklinkEntry);
        if (ref) openEntryModal([ref], 0);
      });
    });

    const annForm = $("modal-margin-note-form");
    if (annForm) {
      annForm.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const input = $("modal-margin-note-input");
        const submitBtn = annForm.querySelector('button[type="submit"]');
        const content = (input?.value || "").trim();
        if (!content || submitBtn?.disabled) return;
        const wantSeal = $("modal-margin-seal-check") ? Boolean($("modal-margin-seal-check").checked) : true;
        if (submitBtn) submitBtn.disabled = true;
        try {
          const res = await apiFetch("/annotations", {
            method: "POST",
            body: JSON.stringify({ entryId: entry.id, content })
          });
          if (res.ok && res.data?.annotation) {
            const ann = res.data.annotation;
            markUnsealedAnn(ann.id, !wantSeal);
            state._freshAnnotationId = wantSeal ? ann.id : null;
            state.annotations.push(ann);
            renderEntryModalContent();
            const sealLabel = window.StudySeal?.getSealDisplayLabel?.() || "王振国印";
            const sealActive = wantSeal && window.StudySeal?.getSeal?.().enabled !== false;
            showToast(sealActive ? `朱砂眉批已落印「${sealLabel}」✦` : "已落朱砂眉批 ✦", 1600);
          } else {
            showToast(res.data?.error || "眉批保存失败");
          }
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }

    body.querySelectorAll("[data-del-annotation]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.delAnnotation;
        const res = await apiFetch(`/annotations/${encodeURIComponent(id)}`, { method: "DELETE" });
        if (res.ok) {
          state.annotations = state.annotations.filter((a) => a.id !== id);
          renderEntryModalContent();
          showToast("已移除该条眉批", 1200);
        }
      });
    });

    // Bind distill buttons inside modal
    body.querySelectorAll("[data-modal-distill-grid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const g = filledGrids[Number(btn.dataset.modalDistillGrid)];
        if (!g) return;
        openInsightModal({
          title: g.content.trim().split(/[。！？\n]/)[0].slice(0, 42),
          content: g.content.trim(),
          category: entry.templateType === "reading" ? "reading" : entry.templateType === "research" ? "research" : "principle",
          sourceEntryId: entry.id,
          sourceDate: entry.entryDate,
          sourceLabel: entry.bookMeta?.bookTitle ? `《${entry.bookMeta.bookTitle}》` : `${typeLabel} · ${g.prompt}`,
          tags: entry.tags
        });
      });
    });

    body.querySelectorAll("[data-open-linked-insight]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ins = state.insights.find((x) => x.id === btn.dataset.openLinkedInsight);
        if (ins) openInsightModal(ins);
      });
    });

    // Footer button states
    $("modal-prev-entry").disabled = state.modalEntryIndex <= 0;
    $("modal-next-entry").disabled = state.modalEntryIndex >= state.modalEntryList.length - 1;
    $("modal-star-entry").textContent = entry.isStarred ? "★ 已标星" : "☆ 标星";
    $("modal-star-entry").hidden = !entry.id;
    $("modal-delete-entry").hidden = !entry.id;
  }

  function entryToMarkdown(entry) {
    const typeLabel = TEMPLATE_META[entry.templateType]?.label || entry.templateType;
    const out = [`# ${entry.entryDate} ${entry.title || typeLabel}`];
    if (entry.bookMeta?.bookTitle) {
      out.push(`> 《${entry.bookMeta.bookTitle}》 ${entry.bookMeta.author || ""}`);
      if (entry.bookMeta.quote) out.push(`> “${entry.bookMeta.quote}”`);
    }
    if (entry.tags?.length) out.push(`标签：${entry.tags.map((t) => `#${t}`).join(" ")}`);
    out.push("");
    (entry.grids || []).forEach((g) => {
      if (!g.content || !g.content.trim()) return;
      out.push(`## ${g.prompt}`, "", g.content.trim(), "");
    });
    return out.join("\n");
  }

  /* ======================== VIEW 3: VAULT & CATEGORIZED BOOKSHELF ======================== */
  function normalizeBookKey(title) {
    return String(title || "").trim().toLowerCase();
  }

  function inferBookCategory(entry) {
    const metaCat = entry?.bookMeta?.category;
    if (metaCat && (BOOK_CATEGORY_LABELS[metaCat] || LEGACY_BOOK_CATEGORY_MAP[metaCat])) {
      return normalizeBookCategory(metaCat);
    }
    const hay = `${entry?.bookMeta?.bookTitle || ""} ${entry?.title || ""} ${(entry?.tags || []).join(" ")}`.toLowerCase();
    if (/金融|投资|理财|股票|基金|估值|财务|宏观|货币|资本|巴菲特|芒格|量化|交易|财报|周期|资产|wealth|invest|finance|stock|trading|econ/.test(hay)) return "finance";
    if (/doi:|arxiv|carbon|ocean|pco2|paper|nature|science|physics|biology|math|climate|python|code|算法|工程|论文|综述|科研|实验|物理|化学|生物|海洋|气候|天文|宇宙|数学|自然|科学|进化|生态|科普/.test(hay)) return "science";
    if (/传记|小说|散文|文学|诗|回忆录|自传|名著/.test(hay)) return "biography";
    if (/哲学|思维|逻辑|认知|方法论|心智|决策|美学|存在主义|禅/.test(hay)) return "thinking";
    if (/历史|社会|人类|经济|心理|文明|政治|文化|法律|地理|思想史/.test(hay)) return "humanities";
    if (/养生|健康|运动|生活|饮食|睡眠|冥想|修身|习惯|茶/.test(hay)) return "life";
    return "thinking";
  }

  function buildGroupedBooks() {
    const catalog = Array.isArray(state.preferences.bookCatalog) ? state.preferences.bookCatalog : [];
    const readerBooks = window.StudyReader?.getSyncedBooks?.() || [];
    const readerSig = readerBooks.map((rb) => `${rb.bookKey}:${rb.progressPct || 0}:${rb.updatedAt || ""}:${rb.hasLocalFile ? 1 : 0}`).join("|");
    const cacheKey = `${dataCacheVersion}:${state.entries.length}:${catalog.length}:${readerSig}`;
    if (groupedBooksCache.key === cacheKey) return groupedBooksCache.list;

    const map = new Map();

    // 1. Seed from user's explicit Book Catalog (supports "want to read" & edited shelf category/status)
    catalog.forEach((item) => {
      const title = String(item?.bookTitle || "").trim();
      if (!title) return;
      const key = normalizeBookKey(title);
      map.set(key, {
        key,
        bookTitle: title,
        author: item.author || "",
        category: normalizeBookCategory(item.category),
        status: BOOK_STATUS_LABELS[item.status] ? item.status : "reading",
        rating: Number(item.rating) || 0,
        progress: item.progress || "",
        quote: item.quote || "",
        spineColor: typeof item.spineColor === "string" && /^#[0-9a-fA-F]{6}$/.test(item.spineColor) ? item.spineColor.toUpperCase() : "",
        spineColorMode: ["auto", "custom", "category"].includes(item.spineColorMode)
          ? item.spineColorMode
          : item.spineColor
          ? "custom"
          : "auto",
        notes: [],
        totalWords: 0,
        latestDate: item.updatedAt ? String(item.updatedAt).slice(0, 10) : getTodayStr(),
        fromCatalog: true
      });
    });

    // 2. Group all reading entries by normalized Book Title
    const readingEntries = state.entries.filter((e) => e.templateType === "reading");
    readingEntries.forEach((entry) => {
      const meta = entry.bookMeta || {};
      const title = String(meta.bookTitle || entry.title || "未命名书目").trim();
      const key = normalizeBookKey(title);
      let book = map.get(key);
      if (!book) {
        book = {
          key,
          bookTitle: title,
          author: meta.author || "",
          category: inferBookCategory(entry),
          status: BOOK_STATUS_LABELS[meta.status] ? meta.status : "reading",
          rating: Number(meta.rating) || 0,
          progress: meta.progress || "",
          quote: meta.quote || "",
          notes: [],
          totalWords: 0,
          latestDate: entry.entryDate || "",
          fromCatalog: false
        };
        map.set(key, book);
      } else {
        if (!book.author && meta.author) book.author = meta.author;
        if (!book.quote && meta.quote) book.quote = meta.quote;
        if (!book.progress && meta.progress) book.progress = meta.progress;
        if (Number(meta.rating) > book.rating) book.rating = Number(meta.rating);
        if (!book.fromCatalog && meta.category && (BOOK_CATEGORY_LABELS[meta.category] || LEGACY_BOOK_CATEGORY_MAP[meta.category])) {
          book.category = normalizeBookCategory(meta.category);
        }
        if (entry.entryDate && entry.entryDate > book.latestDate) book.latestDate = entry.entryDate;
      }
      book.notes.push(entry);
      book.totalWords += Number(entry.wordCount) || 0;
    });

    // 3. Merge cloud-synced / locally-imported E-Books from StudyReader
    const readerHighlightCountFn = window.StudyReader?.getHighlightCountForBook;
    readerBooks.forEach((rb) => {
      if (!rb || !rb.bookTitle) return;
      const key = normalizeBookKey(rb.bookKey || rb.bookTitle);
      let book = map.get(key);
      const validCat = normalizeBookCategory(rb.category);
      const validStatus = BOOK_STATUS_LABELS[rb.status] ? rb.status : "reading";
      const pctStr = rb.progressPct > 0 ? `${Math.round(rb.progressPct)}%` : "";
      if (!book) {
        book = {
          key,
          bookTitle: rb.bookTitle,
          author: rb.author || "",
          category: validCat,
          status: validStatus,
          rating: 0,
          progress: pctStr,
          quote: "",
          notes: [],
          totalWords: 0,
          latestDate: rb.updatedAt ? String(rb.updatedAt).slice(0, 10) : getTodayStr(),
          fromCatalog: false
        };
        map.set(key, book);
      } else {
        if (!book.author && rb.author) book.author = rb.author;
        if (pctStr) book.progress = pctStr;
        if (rb.progressPct >= 99) book.status = "finished";
        if (rb.updatedAt && String(rb.updatedAt).slice(0, 10) > (book.latestDate || "")) {
          book.latestDate = String(rb.updatedAt).slice(0, 10);
        }
      }
      book.readerBook = rb;
      book.progressPct = Number(rb.progressPct) || 0;
      book.ebookFormat = String(rb.format || "epub").toUpperCase();
      book.highlightCount = typeof readerHighlightCountFn === "function" ? readerHighlightCountFn(rb.bookKey || key) : 0;
      book.hasLocalEbook = Boolean(rb.hasLocalFile);
    });

    const list = [...map.values()];
    list.forEach((b) => {
      b.notes.sort((a, b2) => (b2.entryDate + (b2.updatedAt || "")).localeCompare(a.entryDate + (a.updatedAt || "")));
    });
    list.sort((a, b) => (b.latestDate || "").localeCompare(a.latestDate || ""));
    groupedBooksCache.key = cacheKey;
    groupedBooksCache.list = list;
    return list;
  }

  async function upsertBookCatalogEntry(bookMeta) {
    const title = String(bookMeta.bookTitle || "").trim();
    if (!title) return;
    const key = normalizeBookKey(title);
    const catalog = Array.isArray(state.preferences.bookCatalog) ? [...state.preferences.bookCatalog] : [];
    const idx = catalog.findIndex((c) => normalizeBookKey(c.bookTitle) === key);
    const existing = idx >= 0 ? catalog[idx] : {};
    const hasCustomMode = bookMeta.spineColorMode !== undefined;
    const hasCustomColor = bookMeta.spineColor !== undefined;
    const nextItem = {
      bookTitle: title,
      author: bookMeta.author || "",
      category: normalizeBookCategory(bookMeta.category),
      status: BOOK_STATUS_LABELS[bookMeta.status] ? bookMeta.status : "reading",
      rating: Number(bookMeta.rating) || 0,
      progress: bookMeta.progress || "",
      quote: bookMeta.quote || "",
      spineColorMode: hasCustomMode
        ? (["auto", "custom", "category"].includes(bookMeta.spineColorMode) ? bookMeta.spineColorMode : "auto")
        : (existing.spineColorMode || (existing.spineColor ? "custom" : "auto")),
      spineColor: hasCustomColor
        ? (typeof bookMeta.spineColor === "string" && /^#[0-9a-fA-F]{6}$/.test(bookMeta.spineColor) ? bookMeta.spineColor.toUpperCase() : "")
        : (existing.spineColor || ""),
      updatedAt: new Date().toISOString()
    };
    if (idx >= 0) catalog[idx] = { ...existing, ...nextItem };
    else catalog.unshift(nextItem);
    state.preferences.bookCatalog = catalog;
    bumpDataCaches();
    await apiFetch("/preferences", { method: "PUT", body: JSON.stringify({ bookCatalog: catalog }) });
  }

  function renderBookCardElement(book) {
    const statusLabel = BOOK_STATUS_LABELS[book.status] || "在读中";
    const progressSuffix = book.progress && book.progress.trim() !== statusLabel ? ` · ${book.progress}` : "";
    const latestNote = book.notes[0] || null;
    const firstGrid = latestNote ? (latestNote.grids || []).find((g) => g.content && g.content.trim()) : null;
    const latestHl = !firstGrid && !latestNote?.title ? window.StudyReader?.getLatestHighlightForBook?.(book.key) : null;
    const preview = firstGrid
      ? `${firstGrid.prompt}：${firstGrid.content.trim()}`
      : latestNote?.title
      ? latestNote.title
      : latestHl
      ? `${latestHl.note ? `${latestHl.note} — ` : ""}${window.StudyReader?.formatDisplayQuote?.(latestHl.quote) || `“${latestHl.quote}”`}`
      : book.readerBook
      ? "点击卡片即刻展开沉浸阅读，划选正文自动同步云端笔记。"
      : "尚未落笔心得，点击右侧「+ 写心得」开始第一篇读书思考。";
    const stars = book.rating ? "★".repeat(book.rating) + "☆".repeat(5 - book.rating) : "未评分";

    const card = document.createElement("article");
    const spineAppearance = window.StudyCraft?.resolveBookSpineAppearance?.(book);
    const cardAccentHex = spineAppearance?.theme?.hex || "";
    card.className = `book-card${book.readerBook ? " has-ebook" : ""}${cardAccentHex ? " has-custom-spine" : ""}`;
    if (cardAccentHex) card.style.setProperty("--card-spine-color", cardAccentHex);
    card.dataset.bookCat = book.category;
    card.tabIndex = 0;
    const ebookBadgeHtml = book.readerBook
      ? `<span class="book-format-pill">${escapeHtml(book.ebookFormat || "EPUB")}${book.progressPct > 0 ? ` · ${Math.round(book.progressPct)}%` : ""}${book.readerBook.driveFileId ? " · ☁" : ""}</span>`
      : "";
    const ebookCoverHtml = book.readerBook?.coverDataUrl
      ? `<img class="book-card-thumb" src="${escapeHtml(book.readerBook.coverDataUrl)}" alt="《${escapeHtml(book.bookTitle)}》封面" loading="lazy">`
      : "";
    const highlightSummary = book.highlightCount ? ` · ${book.highlightCount} 条划线` : "";
    card.innerHTML = `
      <div class="book-card-head">
        <div class="book-card-head-main">
          ${ebookCoverHtml}
          <div>
            <h3 class="book-card-title">${escapeHtml(book.bookTitle)}</h3>
            <div class="book-card-author">${escapeHtml(book.author || "作者未填")}${escapeHtml(progressSuffix)}</div>
          </div>
        </div>
        <div class="book-card-badges">
          ${ebookBadgeHtml}
          <span class="type-badge reading">${escapeHtml(statusLabel)}</span>
        </div>
      </div>
      ${book.readerBook ? `<div class="book-card-progress-bar" aria-hidden="true"><span style="width:${Math.max(2, Math.min(100, Math.round(book.progressPct || 0)))}%"></span></div>` : ""}
      <div style="color:var(--brass);font-size:0.9rem;">${stars}</div>
      ${book.quote ? `<div class="book-quote-box">“${escapeHtml(book.quote)}”</div>` : ""}
      <div class="review-excerpt-item">${escapeHtml(preview)}</div>
      <div class="book-card-actions">
        <span class="book-note-count-pill">共 ${book.notes.length} 篇心得${book.totalWords ? ` · ${book.totalWords} 字` : ""}${highlightSummary}</span>
        <div class="book-card-action-btns">
          ${book.readerBook ? `<button class="text-btn is-read-cta" type="button" data-open-ebook-reader>沉浸阅读 →</button>` : ""}
          <button class="text-btn" type="button" data-quick-book-note>+ 写心得</button>
          <button class="text-btn is-danger" type="button" data-delete-book title="从书架永久下架并丢弃此书">下架</button>
        </div>
      </div>
    `;

    card.addEventListener("click", (ev) => {
      if (
        ev.target.closest?.("[data-quick-book-note]") ||
        ev.target.closest?.("[data-open-ebook-reader]") ||
        ev.target.closest?.("[data-delete-book]")
      ) {
        return;
      }
      if (book.readerBook) {
        ensureStudyReaderLoaded().then((r) => r?.openBook?.(book.key));
      } else {
        openBookDossier(book.key, false);
      }
    });
    const readBtn = card.querySelector("[data-open-ebook-reader]");
    if (readBtn) {
      readBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        ensureStudyReaderLoaded().then((r) => r?.openBook?.(book.key));
      });
    }
    card.querySelector("[data-quick-book-note]").addEventListener("click", (ev) => {
      ev.stopPropagation();
      openBookDossier(book.key, true);
    });
    card.querySelector("[data-delete-book]")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openDeleteBookModal(book.key);
    });
    return card;
  }

  let pendingDeleteBookKey = null;

  function openDeleteBookModal(bookKey) {
    const books = buildGroupedBooks();
    const normKey = normalizeBookKey(bookKey);
    const book = books.find(
      (b) => b.key === bookKey || b.key === normKey || (b.readerBook && b.readerBook.bookKey === bookKey)
    );
    if (!book) {
      showToast("未找到该书目，书架可能已更新");
      return;
    }

    pendingDeleteBookKey = book.key;
    const titleEl = $("book-delete-modal-title");
    const listEl = $("book-delete-summary-list");
    const driveNoteEl = $("book-delete-drive-note");
    const confirmBtn = $("book-delete-confirm-btn");

    if (titleEl) titleEl.textContent = `将《${book.bookTitle}》下架丢弃？`;
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = "确认下架丢弃";
    }

    const items = [];
    if (book.readerBook) {
      const fmt = escapeHtml(book.ebookFormat || "电子书");
      const pct = Math.round(book.progressPct || 0);
      items.push(`<li><strong>${fmt} 电子书</strong>：本机原书缓存与云端阅读进度${pct > 0 ? `（当前已读 ${pct}%）` : ""}</li>`);
    }
    if (book.highlightCount > 0) {
      items.push(`<li><strong>${book.highlightCount} 条四色划线与批注</strong>（云端同步记录）</li>`);
    }
    if (book.notes.length > 0) {
      items.push(`<li><strong>${book.notes.length} 篇读书心得</strong>${book.totalWords ? `（累计 ${book.totalWords} 字）` : ""}</li>`);
    }
    items.push(`<li><strong>书架目录项</strong>（分类、评分、阅读状态与书脊装帧色）</li>`);
    if (listEl) listEl.innerHTML = items.join("");

    if (driveNoteEl) {
      if (book.readerBook?.driveFileId) {
        driveNoteEl.textContent = "提示：你先前备份至 Google 云盘中的原书副本不会被删除，仅从本地书房与云端书架记录移除。";
        driveNoteEl.hidden = false;
      } else {
        driveNoteEl.hidden = true;
      }
    }

    openModal("book-delete-modal");
  }

  async function executeDeleteBook() {
    const targetKey = pendingDeleteBookKey;
    if (!targetKey) return;
    const books = buildGroupedBooks();
    const book = books.find((b) => b.key === targetKey);
    if (!book) {
      closeModal("book-delete-modal");
      pendingDeleteBookKey = null;
      return;
    }

    const confirmBtn = $("book-delete-confirm-btn");
    if (confirmBtn) {
      confirmBtn.disabled = true;
      confirmBtn.textContent = "正在下架…";
    }

    try {
      // 1. Delete synced reader book(s), local IndexedDB blob, and highlights
      if (book.readerBook && !window.StudyReader) {
        await ensureStudyReaderLoaded();
      }
      const readerKeys = new Set();
      if (book.readerBook?.bookKey) readerKeys.add(book.readerBook.bookKey);
      if (book.key) readerKeys.add(book.key);
      for (const rk of readerKeys) {
        if (window.StudyReader?.deleteBook) {
          await window.StudyReader.deleteBook(rk, { withHighlights: true });
        }
      }

      // 2. Delete all associated reading note entries so the book does not resurrect from entries
      const noteIdsToRemove = new Set();
      for (const note of book.notes || []) {
        if (!note?.id) continue;
        const delRes = await apiFetch(`/entries/${encodeURIComponent(note.id)}`, { method: "DELETE" });
        if (delRes.ok) {
          noteIdsToRemove.add(note.id);
        }
      }
      if (noteIdsToRemove.size > 0) {
        state.entries = state.entries.filter((e) => !noteIdsToRemove.has(e.id));
      }

      // 3. Remove from explicit bookCatalog preferences
      const prevCatalog = Array.isArray(state.preferences.bookCatalog) ? state.preferences.bookCatalog : [];
      const nextCatalog = prevCatalog.filter((c) => normalizeBookKey(c?.bookTitle) !== book.key);
      if (nextCatalog.length !== prevCatalog.length) {
        state.preferences.bookCatalog = nextCatalog;
        await apiFetch("/preferences", { method: "PUT", body: JSON.stringify({ bookCatalog: nextCatalog }) });
      }

      // 4. Close modals & clean active dossier reference
      closeModal("book-delete-modal");
      if (state.activeDossierBookKey === book.key) {
        state.activeDossierBookKey = null;
        closeModal("book-dossier-modal");
      }
      pendingDeleteBookKey = null;

      renderAllAuxiliaryViews();
      renderVaultView();
      showToast(`已将《${book.bookTitle}》从书架下架丢弃`, 2200);
    } catch (err) {
      console.error("[executeDeleteBook]", err);
      showToast("下架书籍时遇到异常，请稍后重试");
      if (confirmBtn) {
        confirmBtn.disabled = false;
        confirmBtn.textContent = "确认下架丢弃";
      }
    }
  }

  function openBookDossier(bookKey, focusComposer = false) {
    state.activeDossierBookKey = bookKey;
    renderBookDossier();
    const form = $("dossier-note-form");
    const toggleBtn = $("dossier-toggle-composer-btn");
    if (form) form.hidden = !focusComposer;
    if (toggleBtn) toggleBtn.textContent = focusComposer ? "收起表单" : "+ 续写心得";
    openModal("book-dossier-modal");
    const dossierBody = $("book-dossier-modal")?.querySelector(".modal-body");
    if (dossierBody) dossierBody.scrollTop = 0;
    if (focusComposer) {
      window.setTimeout(() => $("dossier-note-content")?.focus(), 80);
    }
  }

  function renderBookDossier() {
    const books = buildGroupedBooks();
    const book = books.find((b) => b.key === state.activeDossierBookKey);
    if (!book) return;

    $("dossier-book-kicker").textContent = `BOOK DOSSIER · ${BOOK_CATEGORY_LABELS[book.category] || "思维哲学"}`;
    $("dossier-book-title").textContent = `《${book.bookTitle}》`;
    $("dossier-notes-heading").textContent = `本书历次心得 (${book.notes.length} 篇 · 共 ${book.totalWords} 字)`;

    const headerEl = $("dossier-book-header");
    const catOptions = BOOK_CATEGORY_ORDER.map(
      (c) => `<option value="${c}"${book.category === c ? " selected" : ""}>${BOOK_CATEGORY_LABELS[c]}</option>`
    ).join("");
    const statusOptions = Object.entries(BOOK_STATUS_LABELS)
      .map(([k, v]) => `<option value="${k}"${book.status === k ? " selected" : ""}>${v}</option>`)
      .join("");
    const starBtns = [1, 2, 3, 4, 5]
      .map((n) => `<button type="button" data-dossier-rate="${n}" class="${n <= book.rating ? "is-lit" : ""}" aria-label="${n}星">★</button>`)
      .join("");

    const presets = window.StudyCraft?.SPINE_PRESETS || [];
    const curSpineMode = book.spineColorMode || (book.spineColor ? "custom" : "auto");
    const curSpineHex = book.spineColor || "";
    const resolvedSpine = window.StudyCraft?.resolveBookSpineAppearance?.(book);
    const pickerVal = curSpineHex || resolvedSpine?.hex || "#2B4742";
    const hasCover = Boolean(book.readerBook?.coverDataUrl);

    headerEl.innerHTML = `
      <div class="dossier-meta-controls">
        <span><strong>作者：</strong>${escapeHtml(book.author || "未填")}</span>
        <span class="dossier-stars" role="radiogroup" aria-label="修改本书评分">${starBtns}</span>
        <label>分类：<select id="dossier-cat-select">${catOptions}</select></label>
        <label>状态：<select id="dossier-status-select">${statusOptions}</select></label>
      </div>
      <div class="dossier-spine-row">
        <span><strong>书脊装帧：</strong></span>
        <button type="button" class="dossier-spine-mode-pill${curSpineMode === "auto" ? " is-active" : ""}" data-dossier-spine-mode="auto">${hasCover ? "随封面自适应" : "自动"}</button>
        <button type="button" class="dossier-spine-mode-pill${curSpineMode === "category" ? " is-active" : ""}" data-dossier-spine-mode="category">分类默认</button>
        <span class="dossier-spine-swatches">
          ${presets
            .map(
              (p) =>
                `<button type="button" class="dossier-spine-dot${curSpineMode === "custom" && curSpineHex === p.hex ? " is-active" : ""}" style="background:${p.hex};" data-dossier-spine-hex="${p.hex}" title="${p.name}" aria-label="设为${p.name}"></button>`
            )
            .join("")}
        </span>
        <label class="spine-custom-label" title="自由选择任意书脊颜色">
          <input type="color" id="dossier-spine-color-input" class="spine-color-input" value="${pickerVal}">
          <span>自选</span>
        </label>
      </div>
      ${book.quote ? `<div class="book-quote-box">“${escapeHtml(book.quote)}”</div>` : ""}
    `;

    headerEl.querySelectorAll("[data-dossier-spine-mode]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const mode = btn.dataset.dossierSpineMode;
        if (window.StudyCraft?.saveBookSpineStyle) {
          await window.StudyCraft.saveBookSpineStyle(book.key, mode, "");
        } else {
          await upsertBookCatalogEntry({ ...book, spineColorMode: mode, spineColor: "" });
          renderVaultView();
          renderBookDossier();
        }
        showToast(mode === "auto" ? "书脊已设为随封面自适应 ✦" : "书脊已恢复分类默认宋锦色", 1500);
      });
    });

    headerEl.querySelectorAll("[data-dossier-spine-hex]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const hex = btn.dataset.dossierSpineHex;
        if (window.StudyCraft?.saveBookSpineStyle) {
          await window.StudyCraft.saveBookSpineStyle(book.key, "custom", hex);
        } else {
          await upsertBookCatalogEntry({ ...book, spineColorMode: "custom", spineColor: hex });
          renderVaultView();
          renderBookDossier();
        }
        showToast(`书脊装帧色已换为「${btn.title || hex}」✦`, 1500);
      });
    });

    $("dossier-spine-color-input")?.addEventListener("change", async (ev) => {
      const hex = String(ev.target.value || "").toUpperCase();
      if (!/^#[0-9A-F]{6}$/.test(hex)) return;
      if (window.StudyCraft?.saveBookSpineStyle) {
        await window.StudyCraft.saveBookSpineStyle(book.key, "custom", hex);
      } else {
        await upsertBookCatalogEntry({ ...book, spineColorMode: "custom", spineColor: hex });
        renderVaultView();
        renderBookDossier();
      }
      showToast(`书脊装帧色已自定义为 ${hex} ✦`, 1500);
    });

    headerEl.querySelectorAll("[data-dossier-rate]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const val = Number(btn.dataset.dossierRate);
        book.rating = book.rating === val ? 0 : val;
        await upsertBookCatalogEntry(book);
        renderVaultView();
        renderBookDossier();
        showToast(book.rating ? `评分已更新为 ${book.rating} 星 ★` : "已清除评分", 1300);
      });
    });

    $("dossier-cat-select").addEventListener("change", async (ev) => {
      book.category = ev.target.value;
      await upsertBookCatalogEntry(book);
      renderVaultView();
      renderBookDossier();
      showToast(`已归入「${BOOK_CATEGORY_LABELS[book.category]}」书架`, 1400);
    });
    $("dossier-status-select").addEventListener("change", async (ev) => {
      book.status = ev.target.value;
      await upsertBookCatalogEntry(book);
      renderVaultView();
      renderBookDossier();
      showToast(`阅读状态已更新为「${BOOK_STATUS_LABELS[book.status]}」`, 1400);
    });

    const listEl = $("dossier-notes-list");
    listEl.innerHTML = "";
    if (!book.notes.length) {
      listEl.innerHTML = '<div class="empty-state" style="padding:1.4rem;"><p>这本书刚刚上架，在上方写下你的第一篇阅读心得吧。</p></div>';
    } else {
      book.notes.forEach((note, idx) => {
        const filled = (note.grids || []).filter((g) => g.content && g.content.trim());
        const noteCard = document.createElement("article");
        noteCard.className = "dossier-note-card";
        const bodyHtml = filled.length
          ? filled
              .map(
                (g) => `<div class="reader-markdown"><p><strong>${escapeHtml(g.prompt)}：</strong></p>${renderSafeMarkdown(g.content)}</div>`
              )
              .join("")
          : '<div style="font-size:0.84rem;color:var(--muted);">（仅记录了书目与摘录）</div>';
        noteCard.innerHTML = `
          <div class="dossier-note-top">
            <strong>${escapeHtml(note.title || `${note.entryDate} 读书心得`)}${note.bookMeta?.progress ? ` · ${escapeHtml(note.bookMeta.progress)}` : ""}</strong>
            <span>${escapeHtml(note.entryDate)}</span>
          </div>
          ${note.bookMeta?.quote ? `<div class="book-quote-box" style="margin:0.15rem 0;">“${escapeHtml(note.bookMeta.quote)}”</div>` : ""}
          ${bodyHtml}
          <div class="modal-action-group" style="justify-content:flex-end;margin-top:0.2rem;">
            <button class="text-btn" type="button" data-dossier-distill>✦ 提炼原则卡</button>
            <button class="text-btn" type="button" data-dossier-open-note>精读 / 眉批 / 编辑 →</button>
          </div>
        `;
        noteCard.querySelectorAll("[data-wikilink]").forEach((chip) => {
          chip.addEventListener("click", () => {
            closeModal("book-dossier-modal");
            navigateWikiLink(chip.dataset.wikilink);
          });
        });
        noteCard.querySelector("[data-dossier-distill]").addEventListener("click", () => {
          const text = filled.map((g) => g.content.trim()).join("\n\n") || note.bookMeta?.quote || "";
          openInsightModal({
            title: (note.title || book.bookTitle).slice(0, 42),
            content: text,
            category: "reading",
            sourceEntryId: note.id,
            sourceDate: note.entryDate,
            sourceLabel: `《${book.bookTitle}》`,
            tags: ["读书心得", BOOK_CATEGORY_LABELS[book.category] || "阅读"]
          });
        });
        noteCard.querySelector("[data-dossier-open-note]").addEventListener("click", () => {
          closeModal("book-dossier-modal");
          openEntryModal(book.notes, idx);
        });
        listEl.appendChild(noteCard);
      });
    }

    if (window.StudyReader && typeof window.StudyReader.renderDossierIntegration === "function") {
      window.StudyReader.renderDossierIntegration(book);
    } else if (book.readerBook) {
      ensureStudyReaderLoaded().then((r) => {
        if (r && state.activeDossierBookKey === book.key) r.renderDossierIntegration?.(book);
      });
    }
  }

  async function handleDossierNoteSubmit(ev) {
    ev.preventDefault();
    const books = buildGroupedBooks();
    const book = books.find((b) => b.key === state.activeDossierBookKey);
    if (!book) return;
    const noteTitle = ($("dossier-note-title").value || "").trim();
    const progress = ($("dossier-note-progress").value || "").trim();
    const content = ($("dossier-note-content").value || "").trim();
    const quote = ($("dossier-note-quote").value || "").trim();
    if (!content) return;

    const btn = $("dossier-note-submit-btn");
    btn.disabled = true;
    btn.textContent = "保存中…";
    try {
      const payload = {
        entryDate: getTodayStr(),
        templateType: "reading",
        title: noteTitle || `《${book.bookTitle}》读后心得`,
        mood: 4,
        energy: 4,
        tags: ["读书心得", BOOK_CATEGORY_LABELS[book.category] || "阅读"],
        isStarred: false,
        bookMeta: {
          bookTitle: book.bookTitle,
          author: book.author,
          category: book.category,
          status: book.status === "want" ? "reading" : book.status,
          rating: book.rating,
          progress: progress || book.progress,
          quote: quote || book.quote
        },
        grids: [
          { id: "r1", prompt: "读书心得与思考", content },
          ...(quote ? [{ id: "r2", prompt: "触动我的金句与片段", content: quote }] : [])
        ]
      };
      const res = await apiFetch("/entries", { method: "POST", body: JSON.stringify(payload) });
      if (!res.ok || !res.data?.entry) {
        showToast(res.data?.error || "心得保存失败");
        return;
      }
      upsertLocalEntry(res.data.entry);
      if (book.status === "want" || progress || quote) {
        await upsertBookCatalogEntry({
          ...book,
          status: book.status === "want" ? "reading" : book.status,
          progress: progress || book.progress,
          quote: quote || book.quote
        });
      }
      $("dossier-note-title").value = "";
      $("dossier-note-progress").value = "";
      $("dossier-note-content").value = "";
      $("dossier-note-quote").value = "";
      renderAllAuxiliaryViews();
      renderBookDossier();
      showToast(`已为《${book.bookTitle}》新增一篇心得 ✦`, 1700);
    } finally {
      btn.disabled = false;
      btn.textContent = "保存至本书心得";
    }
  }

  function renderVaultView() {
    const groupedBooks = buildGroupedBooks();
    $("vault-insights-count").textContent = String(state.insights.length);
    $("vault-books-count").textContent = String(groupedBooks.length);
    $("nav-badge-vault").textContent = String(state.insights.length + groupedBooks.length);

    // Insights grid
    const insGrid = $("insights-grid");
    const filteredIns = state.insights.filter((ins) => {
      if (state.insightCategory !== "all" && ins.category !== state.insightCategory) return false;
      if (state.insightMastery !== "all" && ins.mastery !== state.insightMastery) return false;
      return true;
    });

    insGrid.innerHTML = "";
    if (!filteredIns.length) {
      insGrid.innerHTML = `
        <div class="empty-state">
          <strong>知识与原则库虚位以待</strong>
          <p>在任意每日手札点击「✦」即可把宝贵思考提炼成可复用的个人原则卡片。</p>
        </div>
      `;
    } else {
      filteredIns.forEach((ins) => {
        const card = document.createElement("article");
        card.className = `insight-card${ins.isPinned ? " is-pinned" : ""}`;
        card.tabIndex = 0;
        card.innerHTML = `
          <div class="insight-card-head">
            <span class="type-badge">${ins.isPinned ? "★ " : ""}${escapeHtml(CATEGORY_LABELS[ins.category] || ins.category)}</span>
            <span class="mastery-badge ${escapeHtml(ins.mastery)}">${escapeHtml(MASTERY_LABELS[ins.mastery] || ins.mastery)}</span>
          </div>
          <h3>${escapeHtml(ins.title)}</h3>
          <p>${escapeHtml(ins.content)}</p>
          <div class="insight-card-foot">
            <span>${escapeHtml(ins.sourceLabel || ins.sourceDate || "个人沉淀")}</span>
            <span>温故 ${ins.reviewCount || 0} 次</span>
          </div>
        `;
        card.addEventListener("click", () => openInsightModal(ins));
        card.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            openInsightModal(ins);
          }
        });
        insGrid.appendChild(card);
      });
    }

    // Categorized Bookshelf Sections
    const shelf = $("bookshelf-grid");
    shelf.innerHTML = "";
    const qBook = (state.bookSearch || "").trim().toLowerCase();
    const filteredBooks = groupedBooks.filter((b) => {
      if (state.bookCategoryFilter !== "all" && b.category !== state.bookCategoryFilter) return false;
      if (state.bookStatusFilter !== "all" && b.status !== state.bookStatusFilter) return false;
      if (qBook) {
        const hay = `${b.bookTitle} ${b.author} ${b.quote}`.toLowerCase();
        if (!hay.includes(qBook)) return false;
      }
      return true;
    });

    if (!filteredBooks.length) {
      shelf.innerHTML = `
        <div class="empty-state">
          <strong>该分类书架暂时空置</strong>
          <p>点击右上角「+ 上架新书」把想读或正在精读的书目/论文摆上书架，随后可在每本书下自由续写多篇心得。</p>
        </div>
      `;
    } else {
      const activeCats =
        state.bookCategoryFilter === "all"
          ? BOOK_CATEGORY_ORDER.filter((c) => filteredBooks.some((b) => b.category === c))
          : [state.bookCategoryFilter];

      activeCats.forEach((catKey) => {
        const catBooks = filteredBooks.filter((b) => b.category === catKey);
        if (!catBooks.length) return;
        const section = document.createElement("section");
        section.className = "shelf-category-group";
        const notesTotal = catBooks.reduce((sum, b) => sum + b.notes.length, 0);
        section.innerHTML = `
          <div class="shelf-category-head">
            <h3 class="shelf-category-title">${escapeHtml(BOOK_CATEGORY_LABELS[catKey] || catKey)}</h3>
            <span class="shelf-category-count">${catBooks.length} 册 · ${notesTotal} 篇心得</span>
          </div>
          <div class="bookshelf-grid"></div>
        `;
        const gridEl = section.querySelector(".bookshelf-grid");
        catBooks.forEach((book) => gridEl.appendChild(renderBookCardElement(book)));
        shelf.appendChild(section);
      });
    }
    if (window.StudyCraft && typeof window.StudyCraft.renderBookshelfSpines === "function") {
      window.StudyCraft.renderBookshelfSpines(filteredBooks);
    }
  }

  function openInsightModal(prefill = {}) {
    const isEdit = Boolean(prefill.id);
    $("insight-modal-title").textContent = isEdit ? "回顾与编辑知识卡片" : "提炼为个人知识 / 原则卡";
    $("insight-id-input").value = prefill.id || "";
    $("insight-source-entry-input").value = prefill.sourceEntryId || "";
    $("insight-source-date-input").value = prefill.sourceDate || state.selectedDate;
    $("insight-title-input").value = prefill.title || "";
    $("insight-content-input").value = prefill.content || "";
    $("insight-category-select").value = prefill.category || "principle";
    $("insight-mastery-select").value = prefill.mastery || "seed";
    $("insight-source-label-input").value = prefill.sourceLabel || "";
    $("insight-tags-input").value = Array.isArray(prefill.tags) ? prefill.tags.join(" ") : "";
    $("insight-pinned-input").checked = Boolean(prefill.isPinned);

    const bumpBtn = $("insight-review-bump-btn");
    bumpBtn.hidden = !isEdit;
    bumpBtn.textContent = `今日温故 (已回看 ${prefill.reviewCount || 0} 次)`;
    $("insight-delete-btn").hidden = !isEdit;
    const posterBtn = $("insight-poster-btn");
    if (posterBtn) posterBtn.hidden = !isEdit;

    // Render Backlinks referencing this insight card
    const blBox = $("insight-backlinks-box");
    if (blBox) {
      const refs = isEdit ? findBacklinksForInsight(prefill) : [];
      if (refs.length) {
        blBox.hidden = false;
        blBox.innerHTML = `
          <h4>双向提及 · 践行/引用过此原则的手札 (${refs.length})</h4>
          <div class="backlinks-list">
            ${refs
              .map(
                (ref) =>
                  `<button class="backlink-pill" type="button" data-open-ins-backlink="${escapeHtml(ref.id)}">${escapeHtml(ref.entryDate)} · ${escapeHtml(ref.title || TEMPLATE_META[ref.templateType]?.label || "手札")}</button>`
              )
              .join("")}
          </div>
        `;
        blBox.querySelectorAll("[data-open-ins-backlink]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const target = state.entries.find((x) => x.id === btn.dataset.openInsBacklink);
            if (target) {
              closeModal("insight-modal");
              openEntryModal([target], 0);
            }
          });
        });
      } else {
        blBox.hidden = true;
        blBox.innerHTML = "";
      }
    }

    openModal("insight-modal");
  }

  async function handleInsightSubmit(event) {
    event.preventDefault();
    const id = $("insight-id-input").value.trim();
    const payload = {
      title: $("insight-title-input").value.trim(),
      content: $("insight-content-input").value.trim(),
      category: $("insight-category-select").value,
      mastery: $("insight-mastery-select").value,
      sourceEntryId: $("insight-source-entry-input").value || null,
      sourceDate: $("insight-source-date-input").value || getTodayStr(),
      sourceLabel: $("insight-source-label-input").value.trim(),
      tags: $("insight-tags-input").value
        .split(/[\s,，]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      isPinned: $("insight-pinned-input").checked
    };
    if (!payload.title || !payload.content) {
      showToast("请填写知识标题与详细阐释");
      return;
    }

    const submitBtn = event.submitter || $("insight-form")?.querySelector('button[type="submit"]');
    if (submitBtn?.disabled) return;
    if (submitBtn) submitBtn.disabled = true;
    try {
      const res = await apiFetch(id ? `/insights/${encodeURIComponent(id)}` : "/insights", {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        showToast(res.data?.error || "保存知识卡失败");
        return;
      }
      const saved = res.data.insight;
      const idx = state.insights.findIndex((x) => x.id === saved.id);
      if (idx >= 0) state.insights[idx] = saved;
      else state.insights.unshift(saved);

      closeModal("insight-modal");
      renderAllAuxiliaryViews();
      pickMemoryEcho();
      showToast(id ? "知识卡片已更新 ✓" : "已成功提炼沉淀到个人知识库 ✦");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  /* ======================== VIEW 4: STATISTICS & VISUALIZATION ======================== */
  function computeStreaks() {
    const activeDates = new Set();
    state.entries.forEach((e) => {
      if (e.wordCount > 0) activeDates.add(e.entryDate);
    });
    const sorted = [...activeDates].sort();
    if (!sorted.length) return { current: 0, best: 0, totalDays: 0 };

    // Best streak
    let best = 1;
    let run = 1;
    for (let i = 1; i < sorted.length; i++) {
      if (addDays(sorted[i - 1], 1) === sorted[i]) {
        run++;
        if (run > best) best = run;
      } else {
        run = 1;
      }
    }

    // Current streak (graceful: if today not yet logged, still counts up to yesterday)
    const today = getTodayStr();
    const yesterday = addDays(today, -1);
    let cursor = activeDates.has(today) ? today : activeDates.has(yesterday) ? yesterday : null;
    let current = 0;
    while (cursor && activeDates.has(cursor)) {
      current++;
      cursor = addDays(cursor, -1);
    }

    return { current, best, totalDays: sorted.length };
  }

  function renderStatsView() {
    const streaks = computeStreaks();
    const totalWords = state.entries.reduce((sum, e) => sum + (e.wordCount || 0), 0);
    const booksCount = state.entries.filter((e) => e.templateType === "reading").length;
    const masteredCount = state.insights.filter((i) => i.mastery === "mastered").length;

    $("nav-badge-streak").textContent = `${streaks.current}天`;

    $("stats-kpi-grid").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">当前连续反思</div>
        <div class="kpi-value">${streaks.current}<small>天</small></div>
        <div class="kpi-sub">历史最长 ${streaks.best} 天 · 累计 ${streaks.totalDays} 天</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">累计沉淀字数</div>
        <div class="kpi-value">${totalWords.toLocaleString()}<small>字</small></div>
        <div class="kpi-sub">共 ${state.entries.length} 篇格志与复盘</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">读书心得沉淀</div>
        <div class="kpi-value">${booksCount}<small>册</small></div>
        <div class="kpi-sub">持续将外部输入转为思考</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">个人知识 / 原则卡</div>
        <div class="kpi-value">${state.insights.length}<small>张</small></div>
        <div class="kpi-sub">已内化 ${masteredCount} 张 · 反思转化为能力</div>
      </div>
    `;

    renderAutoInsights(streaks);
    renderCorrelationCompass();
    renderOceanHeatmap();
    renderMoodEnergyChart(state.trendRange);
    renderHabitStatsBars();
    renderTagAndTemplateStats();
    if (window.StudyCraft && typeof window.StudyCraft.renderCraftStats === "function") {
      window.StudyCraft.renderCraftStats();
    }
    if (window.StudyGoogle && typeof window.StudyGoogle.renderCalendarEnergyInsight === "function") {
      window.StudyGoogle.renderCalendarEnergyInsight();
    }
  }

  function renderAutoInsights(streaks) {
    const list = $("auto-insights-list");
    const bullets = [];

    if (state.entries.length === 0) {
      bullets.push("写下第一篇每日格志后，这里会自动为你发现状态节律、习惯关联与成长亮点。");
    } else {
      if (streaks.current >= 3) {
        bullets.push(`你已连续 ${streaks.current} 天为自己留出反思空间，稳定的节奏正在形成复利。`);
      } else {
        bullets.push(`你已经沉淀了 ${state.entries.length} 篇思考与 ${state.insights.length} 张知识卡，每一次落笔都在塑形思维。`);
      }

      // Exercise / habit correlation with energy
      const energyEntries = state.entries.filter((e) => e.energy > 0);
      if (energyEntries.length >= 4) {
        const exDates = new Set(state.habitLogs.filter((l) => l.habitId === "habit_exercise" && l.completed).map((l) => l.logDate));
        const withEx = energyEntries.filter((e) => exDates.has(e.entryDate));
        const withoutEx = energyEntries.filter((e) => !exDates.has(e.entryDate));
        if (withEx.length >= 2 && withoutEx.length >= 2) {
          const avgWith = withEx.reduce((s, e) => s + e.energy, 0) / withEx.length;
          const avgWithout = withoutEx.reduce((s, e) => s + e.energy, 0) / withoutEx.length;
          const diff = (avgWith - avgWithout).toFixed(1);
          if (Number(diff) > 0.2) {
            bullets.push(`在「运动锻炼」打卡的日子里，你的平均精力专注度高出 +${diff} 分，身体节律正在滋养你的科研状态。`);
          }
        }
      }

      // Strongest habit in last 30 days
      const activeHabits = getActiveHabits();
      const cutoff = addDays(getTodayStr(), -29);
      let topHabit = null;
      let topCount = 0;
      for (const h of activeHabits) {
        const c = state.habitLogs.filter((l) => l.habitId === h.id && l.logDate >= cutoff && l.completed).length;
        if (c > topCount) {
          topCount = c;
          topHabit = h;
        }
      }
      if (topHabit && topCount > 0) {
        bullets.push(`近 30 天表现最稳健的习惯是「${topHabit.name}」，已完成 ${topCount} 天（${Math.round((topCount / 30) * 100)}%）。`);
      }

      // Knowledge conversion
      if (state.insights.length > 0) {
        const ratio = Math.round((state.insights.filter((i) => i.mastery !== "seed").length / state.insights.length) * 100);
        bullets.push(`你的知识库中有 ${ratio}% 的原则卡片已进入「实践中 / 已内化」阶段，反思正在真实转化为行动能力。`);
      }
    }

    list.innerHTML = bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("");
  }

  function showFloatTip(text, x, y) {
    const tip = $("chart-float-tip");
    if (!tip) return;
    tip.textContent = text;
    tip.style.left = `${Math.max(90, Math.min(window.innerWidth - 90, x))}px`;
    tip.style.top = `${Math.max(44, y)}px`;
    tip.hidden = false;
  }

  function hideFloatTip() {
    const tip = $("chart-float-tip");
    if (tip) tip.hidden = true;
  }

  function renderOceanHeatmap() {
    const container = $("ocean-heatmap");
    const monthsRow = $("heatmap-months");
    const readout = $("heatmap-hover-readout");
    container.innerHTML = "";
    if (monthsRow) monthsRow.innerHTML = "";

    const totalWeeks = 38;
    const endDay = parseDateStr(getTodayStr());
    const startDay = new Date(endDay);
    startDay.setDate(startDay.getDate() - (totalWeeks * 7 - 1) - startDay.getDay());

    const entriesByDate = new Map();
    state.entries.forEach((e) => {
      if (!entriesByDate.has(e.entryDate)) entriesByDate.set(e.entryDate, []);
      entriesByDate.get(e.entryDate).push(e);
    });

    const habitsByDate = new Map();
    state.habitLogs.forEach((l) => {
      if (!l.completed) return;
      habitsByDate.set(l.logDate, (habitsByDate.get(l.logDate) || 0) + 1);
    });

    let lastMonth = -1;
    let dayIndex = 0;
    const cur = new Date(startDay);
    while (cur <= endDay) {
      if (cur.getDay() === 0 && monthsRow) {
        const span = document.createElement("span");
        const m = cur.getMonth();
        if (m !== lastMonth) {
          span.textContent = `${m + 1}月`;
          lastMonth = m;
        }
        monthsRow.appendChild(span);
      }

      const dateStr = formatDate(cur);
      const dayEntries = entriesByDate.get(dateStr) || [];
      const words = dayEntries.reduce((s, e) => s + (e.wordCount || 0), 0);
      const hCount = habitsByDate.get(dateStr) || 0;
      const score = (words > 0 ? 1 : 0) + (words >= 80 ? 1 : 0) + (words >= 200 ? 1 : 0) + (hCount >= 3 ? 1 : 0);
      const level = Math.min(4, score || (hCount > 0 ? 1 : 0));

      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = `hm-cell hm-lv-${level}`;
      const shortTip = dayEntries.length
        ? `${dateStr} · ${dayEntries.length}篇 (${words}字) · 打卡${hCount}`
        : hCount > 0
        ? `${dateStr} · 打卡 ${hCount} 项`
        : `${dateStr} · 留白日`;
      const desc = dayEntries.length
        ? `${dateStr} · ${dayEntries.length} 篇记录 (${words} 字) · 打卡 ${hCount} 项（点击弹窗回顾）`
        : hCount > 0
        ? `${dateStr} · 完成打卡 ${hCount} 项 · 暂无文字反思（点击补记）`
        : `${dateStr} · 留白日（点击补记）`;
      cell.setAttribute("aria-label", desc);

      cell.addEventListener("mouseenter", (ev) => {
        readout.textContent = desc;
        const rect = cell.getBoundingClientRect();
        showFloatTip(shortTip, rect.left + rect.width / 2, rect.top - 4);
      });
      cell.addEventListener("mouseleave", hideFloatTip);
      cell.addEventListener("click", () => {
        hideFloatTip();
        if (dayEntries.length) {
          openEntryModal(dayEntries, 0);
        } else {
          switchView("today");
          loadDateIntoEditor(dateStr);
          showToast(`已切换至 ${dateStr}，可随时补记`);
        }
      });

      container.appendChild(cell);
      cur.setDate(cur.getDate() + 1);
      dayIndex++;
    }
  }

  function renderMoodEnergyChart(days = 14) {
    const wrap = $("mood-energy-chart");
    const today = getTodayStr();
    const dates = [];
    for (let i = days - 1; i >= 0; i--) dates.push(addDays(today, -i));

    const entriesByDate = getEntriesByDateMap();
    const points = dates.map((d) => {
      const dayEntries = entriesByDate.get(d) || [];
      const moods = dayEntries.map((e) => e.mood).filter((v) => v > 0);
      const energies = dayEntries.map((e) => e.energy).filter((v) => v > 0);
      return {
        date: d,
        mood: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null,
        energy: energies.length ? energies.reduce((a, b) => a + b, 0) / energies.length : null
      };
    });

    const hasAny = points.some((p) => p.mood !== null || p.energy !== null);
    if (!hasAny) {
      wrap.innerHTML = '<div class="empty-state" style="padding:1.6rem;">记录几次心情与精力评分后，这里将绘制你的内在波动曲线。</div>';
      return;
    }

    const W = 520;
    const H = 200;
    const pad = { top: 18, right: 16, bottom: 28, left: 28 };
    const innerW = W - pad.left - pad.right;
    const innerH = H - pad.top - pad.bottom;

    const xOf = (idx) => pad.left + (innerW * idx) / Math.max(1, points.length - 1);
    const yOf = (val) => pad.top + innerH - ((val - 1) / 4) * innerH;

    function buildPath(key) {
      const valid = points
        .map((p, idx) => (p[key] !== null ? { x: xOf(idx), y: yOf(p[key]), val: p[key], date: p.date, idx } : null))
        .filter(Boolean);
      if (!valid.length) return { d: "", area: "", dots: [] };
      let d = `M ${valid[0].x.toFixed(1)} ${valid[0].y.toFixed(1)}`;
      for (let i = 1; i < valid.length; i++) {
        const prev = valid[i - 1];
        const curr = valid[i];
        const cx = ((prev.x + curr.x) / 2).toFixed(1);
        d += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
      }
      const bottomY = (pad.top + innerH).toFixed(1);
      const area = `${d} L ${valid[valid.length - 1].x.toFixed(1)} ${bottomY} L ${valid[0].x.toFixed(1)} ${bottomY} Z`;
      return { d, area, dots: valid };
    }

    const moodSeries = buildPath("mood");
    const energySeries = buildPath("energy");

    let gridLines = "";
    for (let v = 1; v <= 5; v++) {
      const y = yOf(v).toFixed(1);
      gridLines += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="currentColor" stroke-opacity="0.14" stroke-dasharray="3 4"/>`;
      gridLines += `<text x="${pad.left - 8}" y="${Number(y) + 4}" text-anchor="end" font-size="10.5" fill="currentColor" opacity="0.76">${v}</text>`;
    }

    const step = days > 20 ? 6 : 3;
    let xLabels = "";
    points.forEach((p, idx) => {
      if (idx % step === 0 || idx === points.length - 1) {
        xLabels += `<text x="${xOf(idx).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.76">${p.date.slice(5)}</text>`;
      }
    });

    const moodDots = moodSeries.dots
      .map(
        (pt) =>
          `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="4.2" fill="var(--accent)" stroke="var(--modal-bg)" stroke-width="1.6"/>`
      )
      .join("");

    const energyDots = energySeries.dots
      .map(
        (pt) =>
          `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="3.6" fill="var(--bar-2)" stroke="var(--modal-bg)" stroke-width="1.5"/>`
      )
      .join("");

    const hitTargets = points
      .map((p, idx) => {
        if (p.mood === null && p.energy === null) return "";
        const x = xOf(idx).toFixed(1);
        return `<rect data-pt-idx="${idx}" x="${(xOf(idx) - 12).toFixed(1)}" y="${pad.top}" width="24" height="${innerH}" fill="transparent" style="cursor:pointer"/>`;
      })
      .join("");

    wrap.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="心情与精力趋势图">
        <defs>
          <linearGradient id="moodAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.18"/>
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${gridLines}
        ${xLabels}
        <line id="chart-hover-line" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + innerH}" stroke="var(--accent)" stroke-opacity="0.45" stroke-width="1" stroke-dasharray="2 3" style="display:none"/>
        ${moodSeries.area ? `<path d="${moodSeries.area}" fill="url(#moodAreaGrad)"/>` : ""}
        ${energySeries.d ? `<path d="${energySeries.d}" fill="none" stroke="var(--bar-2)" stroke-width="2.1" stroke-dasharray="5 3" stroke-linecap="round"/>` : ""}
        ${moodSeries.d ? `<path d="${moodSeries.d}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round"/>` : ""}
        ${energyDots}
        ${moodDots}
        ${hitTargets}
      </svg>
      <div class="chart-legend">
        <span><i class="legend-dot" style="background:var(--accent)"></i> 心情指数 (1–5)</span>
        <span><i class="legend-dot" style="background:var(--bar-2)"></i> 精力专注 (1–5)</span>
      </div>
    `;

    const hoverLine = wrap.querySelector("#chart-hover-line");
    wrap.querySelectorAll("[data-pt-idx]").forEach((rect) => {
      const idx = Number(rect.getAttribute("data-pt-idx"));
      const pt = points[idx];
      rect.addEventListener("mouseenter", (ev) => {
        if (hoverLine) {
          hoverLine.setAttribute("x1", xOf(idx).toFixed(1));
          hoverLine.setAttribute("x2", xOf(idx).toFixed(1));
          hoverLine.style.display = "";
        }
        const parts = [pt.date];
        if (pt.mood !== null) parts.push(`心情 ${pt.mood.toFixed(1)} (${MOOD_LABELS[Math.round(pt.mood)] || ""})`);
        if (pt.energy !== null) parts.push(`精力 ${pt.energy.toFixed(1)}`);
        const r = rect.getBoundingClientRect();
        showFloatTip(parts.join(" · "), r.left + r.width / 2, r.top + 12);
      });
      rect.addEventListener("mouseleave", () => {
        if (hoverLine) hoverLine.style.display = "none";
        hideFloatTip();
      });
    });
  }

  function renderHabitStatsBars() {
    const container = $("habit-stats-bars");
    const activeHabits = getActiveHabits();
    const cutoff = addDays(getTodayStr(), -29);
    container.innerHTML = "";

    activeHabits.forEach((h) => {
      const count = state.habitLogs.filter((l) => l.habitId === h.id && l.logDate >= cutoff && l.completed).length;
      const pct = Math.min(100, Math.round((count / 30) * 100));
      const row = document.createElement("div");
      row.className = "hstat-row";
      row.innerHTML = `
        <div class="hstat-top">
          <span class="hstat-name">${renderHabitIcon(h)}<span>${escapeHtml(h.name)}</span></span>
          <span class="hstat-meta">${count} / 30 天 (${pct}%)</span>
        </div>
        <div class="hstat-track">
          <div class="hstat-fill" style="transform:scaleX(${(pct / 100).toFixed(3)})"></div>
        </div>
      `;
      container.appendChild(row);
    });
  }

  function renderTagAndTemplateStats() {
    const tagBox = $("tag-distribution");
    const counts = new Map();
    state.entries.forEach((e) => {
      (e.tags || []).forEach((t) => counts.set(t, (counts.get(t) || 0) + 1));
    });
    const sortedTags = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
    tagBox.innerHTML = sortedTags.length
      ? sortedTags
          .map(([t, c]) => `<span class="tag-stat-pill">#${escapeHtml(t)} <b>${c}</b></span>`)
          .join("")
      : '<span style="color:var(--muted);font-size:0.86rem;">添加标签后将在这里呈现你的核心关注主题。</span>';

    const funnelBox = $("knowledge-funnel-box");
    if (funnelBox) {
      const seedN = state.insights.filter((i) => i.mastery === "seed").length;
      const pracN = state.insights.filter((i) => i.mastery === "practicing").length;
      const mastN = state.insights.filter((i) => i.mastery === "mastered").length;
      const insTotal = Math.max(1, seedN + pracN + mastN);
      funnelBox.innerHTML = `
        <div class="hstat-top">
          <span>知识内化漏斗（共 ${state.insights.length} 张原则卡）</span>
          <span class="hstat-meta">内化率 ${state.insights.length ? Math.round((mastN / state.insights.length) * 100) : 0}%</span>
        </div>
        <div class="funnel-bar-track">
          ${seedN ? `<div class="funnel-seg-seed" style="width:${(seedN / insTotal) * 100}%"></div>` : ""}
          ${pracN ? `<div class="funnel-seg-practicing" style="width:${(pracN / insTotal) * 100}%"></div>` : ""}
          ${mastN ? `<div class="funnel-seg-mastered" style="width:${(mastN / insTotal) * 100}%"></div>` : ""}
        </div>
        <div class="funnel-legend">
          <span><i class="legend-dot" style="background:var(--tone-reading)"></i> 初识 ${seedN}</span>
          <span><i class="legend-dot" style="background:var(--accent)"></i> 实践中 ${pracN}</span>
          <span><i class="legend-dot" style="background:var(--success)"></i> 已内化 ${mastN}</span>
        </div>
      `;
    }

    const tplBox = $("template-distribution");
    const total = Math.max(1, state.entries.length);
    tplBox.innerHTML = Object.entries(TEMPLATE_META)
      .map(([key, meta]) => {
        const cnt = state.entries.filter((e) => e.templateType === key).length;
        const pct = Math.round((cnt / total) * 100);
        return `
          <div class="hstat-row">
            <div class="hstat-top">
              <span>${escapeHtml(meta.label)}</span>
              <span class="hstat-meta">${cnt} 篇 (${pct}%)</span>
            </div>
            <div class="hstat-track">
              <div class="hstat-fill" style="transform:scaleX(${(pct / 100).toFixed(3)})"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function updateNavBadgesOnly() {
    const revBadge = $("nav-badge-review");
    if (revBadge) revBadge.textContent = String(state.entries.length);
    const groupedBooks = buildGroupedBooks();
    const insCnt = $("vault-insights-count");
    if (insCnt) insCnt.textContent = String(state.insights.length);
    const bkCnt = $("vault-books-count");
    if (bkCnt) bkCnt.textContent = String(groupedBooks.length);
    const vaultBadge = $("nav-badge-vault");
    if (vaultBadge) vaultBadge.textContent = String(state.insights.length + groupedBooks.length);
    const streakBadge = $("nav-badge-streak");
    if (streakBadge) streakBadge.textContent = `${computeStreaks().current}天`;
  }

  function flushDirtyViewIfActive(viewName) {
    if (!dirtyViews.has(viewName)) return;
    dirtyViews.delete(viewName);
    if (viewName === "review") {
      renderReviewWall();
      if (state.reviewMode === "calendar") renderMonthCalendar();
      if (state.reviewMode === "capsules") renderCapsulesPanel();
    } else if (viewName === "vault") {
      renderVaultView();
    } else if (viewName === "stats") {
      if (state.statsTab === "review") {
        dirtyViews.delete("review");
        renderReviewWall();
        if (state.reviewMode === "calendar") renderMonthCalendar();
        if (state.reviewMode === "capsules") renderCapsulesPanel();
        if (state.reviewMode === "thread") window.StudyCraft?.renderReviewThread?.();
      } else {
        renderStatsView();
      }
    }
  }

  function markViewsDirty(...views) {
    for (const v of views) dirtyViews.add(v);
    updateNavBadgesOnly();
    if (dirtyViews.has(state.activeView)) {
      flushDirtyViewIfActive(state.activeView);
    } else if (state.activeView === "stats" && state.statsTab === "review" && dirtyViews.has("review")) {
      flushDirtyViewIfActive("review");
    }
  }

  function renderAllAuxiliaryViews() {
    bumpDataCaches();
    markViewsDirty("review", "vault", "stats");
  }

  /* ======================== NAVIGATION & MODALS ======================== */
  const VIEW_TITLES = {
    today: "今日手札",
    diary: "案头日记",
    expression: "表达日课",
    vault: "读书与沉淀",
    stats: "足迹与回顾"
  };

  function switchView(rawViewName) {
    let viewName = rawViewName;
    let targetStatsTab = null;
    if (rawViewName === "review") {
      viewName = "stats";
      targetStatsTab = "review";
    }
    if (!VIEW_TITLES[viewName]) return;
    const performSwitch = () => {
      if (state.zenMode && viewName !== "today") exitZenMode();
      state.activeView = viewName;
      if (targetStatsTab && typeof window.__studySwitchStatsTab === "function") {
        window.__studySwitchStatsTab(targetStatsTab, { silentScroll: true });
      }
      document.querySelectorAll(".workspace-view").forEach((sec) => {
        const active = sec.id === `view-${viewName}`;
        sec.hidden = !active;
        sec.classList.toggle("is-active", active);
      });
      document.querySelectorAll("[data-view]").forEach((btn) => {
        const isBottomWrite = btn.classList.contains("bottom-tab") && btn.dataset.view === "today";
        const active = btn.dataset.view === viewName || (isBottomWrite && viewName === "diary");
        btn.classList.toggle("is-active", active);
      });
      document.querySelectorAll("[data-mobile-write-tab]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.mobileWriteTab === viewName);
      });
      $("mobile-view-title").textContent = VIEW_TITLES[viewName];

      if (viewName === "diary" && window.StudyDiary && typeof window.StudyDiary.onEnterView === "function") {
        window.StudyDiary.onEnterView();
      }
      if (viewName === "vault") {
        dirtyViews.delete("vault");
        renderVaultView();
        if (!window.StudyReader) {
          ensureStudyReaderLoaded().then((r) => {
            if (r && state.activeView === "vault") renderVaultView();
          });
        }
      }
      if (viewName === "stats") {
        if (state.statsTab === "review") {
          dirtyViews.delete("review");
          renderReviewWall();
          if (state.reviewMode === "calendar") renderMonthCalendar();
          if (state.reviewMode === "capsules") renderCapsulesPanel();
          if (state.reviewMode === "thread") window.StudyCraft?.renderReviewThread?.();
        } else {
          dirtyViews.delete("stats");
          renderStatsView();
        }
      }
      if (window.StudyAtelier && typeof window.StudyAtelier.onViewChange === "function") {
        window.StudyAtelier.onViewChange(viewName);
      }
      if (window.StudyCraft && typeof window.StudyCraft.onViewChange === "function") {
        window.StudyCraft.onViewChange(viewName);
      }
      if (window.StudyExpression && typeof window.StudyExpression.onViewChange === "function") {
        window.StudyExpression.onViewChange(viewName);
      }
      window.scrollTo({ top: 0, behavior: "instant" });
      if (document.body) document.body.scrollTop = 0;
      if (document.documentElement) document.documentElement.scrollTop = 0;
      window.requestAnimationFrame(syncAllSliders);
    };
    if (window.StudyAtelier && typeof window.StudyAtelier.withViewTransition === "function") {
      window.StudyAtelier.withViewTransition(performSwitch);
    } else {
      performSwitch();
    }
  }

  function openModal(id) {
    const el = $(id);
    if (!el) return;
    if (document.activeElement instanceof HTMLElement && !el.contains(document.activeElement)) {
      modalLastFocusMap.set(id, document.activeElement);
    }
    if (id === "quick-modal") syncQuickCapturePromptOptions();
    if (window.StudyMotion?.showWithEnter) window.StudyMotion.showWithEnter(el);
    else el.hidden = false;
    document.body.classList.add("is-modal-open");
    const dialog = el.querySelector(".modal-dialog");
    if (dialog) {
      if (!dialog.hasAttribute("tabindex")) dialog.tabIndex = -1;
      dialog.focus({ preventScroll: true });
    }
  }

  function closeModal(id) {
    const el = $(id);
    if (!el) return;
    if (id === "entry-modal") hideSelectionPop();
    const releasePosterCanvas = () => {
      if (id === "poster-modal") {
        const pc = $("poster-canvas");
        if (pc) {
          pc.width = 0;
          pc.height = 0;
        }
      }
    };
    const lastFocusedEl = modalLastFocusMap.get(id) || null;
    modalLastFocusMap.delete(id);
    const restoreFocus = () => {
      if (lastFocusedEl && lastFocusedEl.isConnected && !lastFocusedEl.disabled) {
        try {
          lastFocusedEl.focus({ preventScroll: true });
        } catch {}
      }
    };
    const syncBodyModalState = () => {
      const anyOpen = Array.from(document.querySelectorAll(".modal-overlay")).some((m) =>
        window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(m) : !m.hidden
      );
      if (!anyOpen) document.body.classList.remove("is-modal-open");
    };
    if (window.StudyMotion?.hideWithExit) {
      window.StudyMotion.hideWithExit(el, () => {
        releasePosterCanvas();
        syncBodyModalState();
        restoreFocus();
      });
      syncBodyModalState();
    } else {
      el.hidden = true;
      releasePosterCanvas();
      syncBodyModalState();
      restoreFocus();
    }
    window.dispatchEvent(new CustomEvent("study:modal-closed", { detail: { id } }));
  }

  function closeAllModals() {
    document.querySelectorAll(".modal-overlay").forEach((m) => {
      if (window.StudyMotion?.hideWithExit) window.StudyMotion.hideWithExit(m);
      else m.hidden = true;
    });
    hideSelectionPop();
    hideSlashMenu();
    document.body.classList.remove("is-modal-open");
  }

  /* ======================== SLIDING SEGMENTED PILLS & SPECULAR SHEEN ======================== */
  function syncSegmentedGroup(container) {
    if (!container || container.offsetParent === null) return;
    const active = container.querySelector(".is-active");
    if (!active) return;
    let slider = container.querySelector(":scope > .seg-slider");
    if (!slider) {
      slider = document.createElement("span");
      slider.className = "seg-slider";
      slider.setAttribute("aria-hidden", "true");
      container.prepend(slider);
      container.classList.add("has-slider");
    }
    const leftPx = active.offsetLeft;
    const rightPx = Math.max(0, container.clientWidth - (active.offsetLeft + active.offsetWidth));
    slider.style.clipPath = `inset(0px ${rightPx.toFixed(1)}px 0px ${leftPx.toFixed(1)}px round 999px)`;
  }

  function syncAllSliders() {
    document.querySelectorAll(".template-tabs, .vault-subtabs, .stats-subtabs, .range-switch").forEach(syncSegmentedGroup);
  }

  function initSpecularSheen() {
    if (window.StudyMotion?.usesLerpSheen) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let sheenRaf = 0;
    let pendingCard = null;
    let pendingX = 0;
    let pendingY = 0;
    document.addEventListener(
      "pointermove",
      (ev) => {
        const card = ev.target.closest?.(".grid-card, .review-card, .insight-card, .book-card, .kpi-card");
        if (!card) return;
        pendingCard = card;
        pendingX = ev.clientX;
        pendingY = ev.clientY;
        if (sheenRaf) return;
        sheenRaf = requestAnimationFrame(() => {
          sheenRaf = 0;
          if (!pendingCard) return;
          const rect = pendingCard.getBoundingClientRect();
          pendingCard.style.setProperty("--mx", `${(pendingX - rect.left).toFixed(0)}px`);
          pendingCard.style.setProperty("--my", `${(pendingY - rect.top).toFixed(0)}px`);
          pendingCard = null;
        });
      },
      { passive: true }
    );
  }

  /* ======================== ZEN FOCUS MODE & PROCEDURAL OCEAN SOUNDSCAPE ======================== */
  const oceanAudio = {
    ctx: null,
    gain: null,
    source: null,
    lfo: null,
    playing: false,
    _suspendTimer: null,
    start() {
      if (this.playing) return;
      if (this._suspendTimer) {
        window.clearTimeout(this._suspendTimer);
        this._suspendTimer = null;
      }
      if (this.source || this.lfo || this.gain) {
        try { this.source?.stop(); } catch {}
        try { this.source?.disconnect(); } catch {}
        try { this.lfo?.stop(); } catch {}
        try { this.lfo?.disconnect(); } catch {}
        try { this.gain?.disconnect(); } catch {}
        this.source = null;
        this.lfo = null;
        this.gain = null;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        showToast("当前浏览器不支持音频合成");
        return;
      }
      const ctx = this.ctx || new AudioCtx();
      this.ctx = ctx;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});

      const length = ctx.sampleRate * 4;
      const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
          b6 = white * 0.115926;
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 420;
      filter.Q.value = 0.7;

      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.085; // ~12s gentle ocean tide
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      masterGain.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 1.4);

      source.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(ctx.destination);

      source.start();
      lfo.start();
      this.source = source;
      this.lfo = lfo;
      this.gain = masterGain;
      this.playing = true;
      updateOceanSoundBtn();
    },
    stop() {
      if (!this.playing || !this.ctx || !this.gain) return;
      const now = this.ctx.currentTime;
      try {
        this.gain.gain.cancelScheduledValues(now);
        this.gain.gain.setValueAtTime(this.gain.gain.value, now);
        this.gain.gain.linearRampToValueAtTime(0.0001, now + 0.5);
        const src = this.source;
        const lfo = this.lfo;
        const gainRef = this.gain;
        const ctxRef = this.ctx;
        if (this._suspendTimer) window.clearTimeout(this._suspendTimer);
        this._suspendTimer = window.setTimeout(() => {
          this._suspendTimer = null;
          try { src?.stop(); } catch {}
          try { src?.disconnect(); } catch {}
          try { lfo?.stop(); } catch {}
          try { lfo?.disconnect(); } catch {}
          try { gainRef?.disconnect(); } catch {}
          if (this.source === src) this.source = null;
          if (this.lfo === lfo) this.lfo = null;
          if (this.gain === gainRef) this.gain = null;
          if (!this.playing && ctxRef && ctxRef.state === "running") {
            ctxRef.suspend().catch(() => {});
          }
        }, 550);
      } catch {}
      this.playing = false;
      updateOceanSoundBtn();
    },
    toggle() {
      if (this.playing) this.stop();
      else this.start();
    }
  };

  function updateOceanSoundBtn() {
    const btn = $("ocean-sound-btn");
    const label = $("ocean-sound-label");
    if (!btn || !label) return;
    btn.classList.toggle("is-active", oceanAudio.playing);
    btn.setAttribute("aria-pressed", String(oceanAudio.playing));
    label.textContent = oceanAudio.playing ? "窗外风声 · 聆听中" : "窗外风声";
  }

  let zenTimerInterval = null;
  let zenTimerRemaining = 0;

  function toggleZenTimer() {
    const btn = $("zen-timer-btn");
    const label = $("zen-timer-label");
    if (zenTimerInterval) {
      window.clearInterval(zenTimerInterval);
      zenTimerInterval = null;
      zenTimerRemaining = 0;
      btn.classList.remove("is-active");
      label.textContent = "3 分钟静思";
      return;
    }
    zenTimerRemaining = 180;
    btn.classList.add("is-active");
    const renderTick = () => {
      const m = String(Math.floor(zenTimerRemaining / 60)).padStart(2, "0");
      const s = String(zenTimerRemaining % 60).padStart(2, "0");
      label.textContent = `${m}:${s}`;
    };
    renderTick();
    zenTimerInterval = window.setInterval(() => {
      zenTimerRemaining--;
      if (zenTimerRemaining <= 0) {
        window.clearInterval(zenTimerInterval);
        zenTimerInterval = null;
        btn.classList.remove("is-active");
        label.textContent = "3 分钟静思";
        showToast("3 分钟静思完成，感谢你留给自己的这段温柔时光 ✦", 3200);
        return;
      }
      renderTick();
    }, 1000);
  }

  function enterZenMode(gridIdx = null) {
    if (state.activeView !== "today") switchView("today");
    state.zenMode = true;
    state.zenGridIndex = typeof gridIdx === "number" ? gridIdx : null;
    document.body.classList.add("is-zen-mode");
    document.body.classList.toggle("is-zen-single", state.zenGridIndex !== null);
    $("zen-bar").hidden = false;
    const gridName =
      state.zenGridIndex !== null && state.editor.grids[state.zenGridIndex]
        ? ` · ${state.editor.grids[state.zenGridIndex].prompt}`
        : "";
    $("zen-context-label").textContent = `${state.selectedDate}${gridName}`;
    renderGridDiaryBoard();
  }

  function exitZenMode() {
    state.zenMode = false;
    state.zenGridIndex = null;
    document.body.classList.remove("is-zen-mode", "is-zen-single");
    $("zen-bar").hidden = true;
    if (oceanAudio.playing) oceanAudio.stop();
    if (zenTimerInterval) toggleZenTimer();
    renderGridDiaryBoard();
    window.requestAnimationFrame(syncAllSliders);
  }

  /* ======================== COMMAND PALETTE (CMD+K) ======================== */
  function buildCommandItems(query) {
    const q = String(query || "").trim().toLowerCase();
    const actions = [
      { group: "快捷动作", title: "打开 3 秒闪念速记", sub: "Quick Capture", run: () => { openModal("quick-modal"); window.setTimeout(() => $("quick-text-input").focus(), 60); } },
      { group: "快捷动作", title: state.zenMode ? "退出禅意专注模式" : "进入禅意专注写作模式", sub: "⌘⇧F", run: () => (state.zenMode ? exitZenMode() : enterZenMode()) },
      { group: "快捷动作", title: "记一篇新的读书心得", sub: "Reading Note", run: () => { switchView("today"); state.editor = createEmptyEditor(getTodayStr(), "reading"); state.selectedDate = getTodayStr(); setDirtyState(false); renderTodayWorkspace(); $("book-title-input").focus(); } },
      { group: "快捷动作", title: "新建个人知识 / 原则卡片", sub: "Knowledge Vault", run: () => openInsightModal({}) },
      { group: "快捷动作", title: "进入表达日课（15 分钟开口练）", sub: "Expression Studio", run: () => window.StudyExpression?.openStudio?.() },
      { group: "快捷动作", title: "开启知识卡片温故练习", sub: "Spaced Review", run: () => openFlashcardDeck() },
      { group: "快捷动作", title: "封缄一封「时光慢递」给未来的信", sub: "Time Capsule", run: () => openCapsuleComposer() },
      { group: "快捷动作", title: "刊印《书房月刊 / 年刊》排版 PDF", sub: "Chronicle", run: () => openChronicleModal() },
      { group: "快捷动作", title: "拉下防窥宣纸帘幕（隐私隐身）", sub: "⌘.", run: () => togglePrivacyVeil(true) },
      { group: "快捷动作", title: "随机漫步一篇历史反思", sub: "Serendipity", run: () => { if (state.entries.length) openEntryModal(state.entries, Math.floor(Math.random() * state.entries.length)); else showToast("暂无历史记录"); } },
      { group: "视图跳转", title: "今日格志工作台", sub: "Today", run: () => switchView("today") },
      { group: "视图跳转", title: "表达日课 · 每日开口训练", sub: "Expression", run: () => switchView("expression") },
      { group: "视图跳转", title: "读书书架与认知沉淀库", sub: "Vault", run: () => switchView("vault") },
      { group: "视图跳转", title: "足迹 · 节律洞察与热力图", sub: "Analytics", run: () => { window.__studySwitchStatsTab?.("overview"); switchView("stats"); } },
      { group: "视图跳转", title: "足迹 · 时光回顾与月历", sub: "Archive", run: () => switchView("review") },
      { group: "系统设置", title: "光影：随天光自动调光", sub: "Auto Light", run: () => applyAmbientLight("auto", { persist: true, silent: false }) },
      { group: "系统设置", title: "光影：午后暖阳书房", sub: "Afternoon", run: () => applyAmbientLight("afternoon", { persist: true, silent: false }) },
      { group: "系统设置", title: "光影：点亮深夜复古台灯", sub: "Desk Lamp", run: () => applyAmbientLight("night", { persist: true, silent: false }) },
      { group: "系统设置", title: "主页安全 · IP 黑名单解封与口令", sub: "Security / Blacklist", run: () => { openModal("settings-modal"); $("sec-refresh-bl-btn")?.click(); } },
      { group: "系统设置", title: "温柔提醒与 Markdown / JSON 备份", sub: "Settings", run: () => { openModal("settings-modal"); $("sec-refresh-bl-btn")?.click(); } },
      { group: "系统设置", title: "返回学术主页 (zhenguowang.dpdns.org)", sub: "Homepage", run: () => { window.location.href = "../"; } }
    ];

    const matched = [];
    actions.forEach((a) => {
      if (!q || `${a.title} ${a.sub} ${a.group}`.toLowerCase().includes(q)) matched.push(a);
    });

    const entryMatches = state.entries
      .filter((e) => {
        if (!q) return false;
        const hay = `${e.entryDate} ${e.title} ${(e.tags || []).join(" ")} ${e.bookMeta?.bookTitle || ""} ${(e.grids || []).map((g) => g.content).join(" ")}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 6);

    entryMatches.forEach((e, idx) => {
      const label = e.bookMeta?.bookTitle ? `《${e.bookMeta.bookTitle}》` : e.title || `${e.entryDate} ${TEMPLATE_META[e.templateType]?.label || "反思"}`;
      matched.push({
        group: "历史记录",
        title: label,
        sub: e.entryDate,
        run: () => openEntryModal(entryMatches, idx)
      });
    });

    const insMatches = state.insights
      .filter((ins) => {
        if (!q) return false;
        return `${ins.title} ${ins.content} ${(ins.tags || []).join(" ")}`.toLowerCase().includes(q);
      })
      .slice(0, 5);

    insMatches.forEach((ins) => {
      matched.push({
        group: "知识与原则卡",
        title: ins.title,
        sub: CATEGORY_LABELS[ins.category] || "原则",
        run: () => openInsightModal(ins)
      });
    });

    return matched.slice(0, 14);
  }

  function openCommandPalette() {
    if (!state.authenticated) return;
    const input = $("cmd-input");
    input.value = "";
    state.cmdSelected = 0;
    renderCmdResults("");
    openModal("cmd-modal");
    window.setTimeout(() => input.focus(), 40);
  }

  function renderCmdResults(query) {
    const box = $("cmd-results");
    state.cmdItems = buildCommandItems(query);
    if (state.cmdSelected >= state.cmdItems.length) state.cmdSelected = 0;
    box.innerHTML = "";

    if (!state.cmdItems.length) {
      box.innerHTML = '<div style="padding:1.4rem;text-align:center;color:var(--muted);font-size:0.86rem;">未找到匹配的记录或命令</div>';
      return;
    }

    let lastGroup = "";
    state.cmdItems.forEach((item, idx) => {
      if (item.group !== lastGroup) {
        const gl = document.createElement("div");
        gl.className = "cmd-group-label";
        gl.textContent = item.group;
        box.appendChild(gl);
        lastGroup = item.group;
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `cmd-item${idx === state.cmdSelected ? " is-selected" : ""}`;
      btn.setAttribute("role", "option");
      btn.innerHTML = `<span class="cmd-item-main"><span class="cmd-item-title">${escapeHtml(item.title)}</span></span><span class="cmd-item-sub">${escapeHtml(item.sub)}</span>`;
      btn.addEventListener("mouseenter", () => {
        state.cmdSelected = idx;
        box.querySelectorAll(".cmd-item").forEach((el, i) => el.classList.toggle("is-selected", i === idx));
      });
      btn.addEventListener("click", () => executeCmdItem(idx));
      box.appendChild(btn);
    });
  }

  function executeCmdItem(index) {
    const item = state.cmdItems[index];
    if (!item) return;
    closeModal("cmd-modal");
    item.run();
  }

  /* ======================== TEXT-SELECTION DISTILL POPOVER ======================== */
  let selectedDistillText = "";

  function hideSelectionPop() {
    const pop = $("selection-distill-pop");
    if (pop) pop.hidden = true;
    selectedDistillText = "";
  }

  function checkSelectionInModal() {
    if ($("entry-modal").hidden || !$("insight-modal").hidden) {
      hideSelectionPop();
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      hideSelectionPop();
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 6 || text.length > 1500) {
      hideSelectionPop();
      return;
    }
    const bodyEl = $("entry-modal-body");
    if (!bodyEl || !bodyEl.contains(sel.anchorNode)) {
      hideSelectionPop();
      return;
    }
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) return;
    selectedDistillText = text;
    const pop = $("selection-distill-pop");
    pop.style.left = `${Math.max(110, Math.min(window.innerWidth - 110, rect.left + rect.width / 2))}px`;
    pop.style.top = `${Math.max(52, rect.top - 8)}px`;
    pop.hidden = false;
  }

  /* ======================== FLASHCARD SPACED REVIEW DECK ======================== */
  function openFlashcardDeck() {
    if (!state.insights.length) {
      showToast("知识库暂无卡片，先从每日格志里提炼一张原则卡吧");
      return;
    }
    const rank = { seed: 0, practicing: 1, mastered: 2 };
    state.flashcardDeck = [...state.insights].sort(
      (a, b) => (rank[a.mastery] ?? 1) - (rank[b.mastery] ?? 1) || (a.reviewCount || 0) - (b.reviewCount || 0)
    );
    state.flashcardIndex = 0;
    renderCurrentFlashcard();
    openModal("flashcard-modal");
  }

  function renderCurrentFlashcard() {
    const deck = state.flashcardDeck;
    const card = deck[state.flashcardIndex];
    if (!card) return;
    $("flashcard-progress").textContent = `SPACED REVIEW · ${state.flashcardIndex + 1} / ${deck.length}`;
    const nextMastery = card.mastery === "seed" ? "practicing" : card.mastery === "practicing" ? "mastered" : null;
    const levelBtn = $("flashcard-levelup-btn");
    levelBtn.hidden = !nextMastery;
    if (nextMastery) {
      levelBtn.textContent = nextMastery === "practicing" ? "进阶：实践中 ↑" : "进阶：已内化 ✓";
    }

    $("flashcard-stage").innerHTML = `
      <div class="flashcard-meta">
        <span class="type-badge">${escapeHtml(CATEGORY_LABELS[card.category] || card.category)}</span>
        <span class="mastery-badge ${escapeHtml(card.mastery)}">${escapeHtml(MASTERY_LABELS[card.mastery] || card.mastery)}</span>
      </div>
      <h4 class="flashcard-title">${escapeHtml(card.title)}</h4>
      <p class="flashcard-content">${escapeHtml(card.content)}</p>
      <div class="flashcard-foot">
        <span>${escapeHtml(card.sourceLabel || card.sourceDate || "个人沉淀")}</span>
        <span>已温故 ${card.reviewCount || 0} 次</span>
      </div>
    `;
  }

  async function advanceFlashcard(opts = {}) {
    const card = state.flashcardDeck[state.flashcardIndex];
    if (card && (opts.incrementReview || opts.levelUp)) {
      const nextMastery = opts.levelUp
        ? card.mastery === "seed"
          ? "practicing"
          : "mastered"
        : card.mastery;
      const res = await apiFetch(`/insights/${encodeURIComponent(card.id)}`, {
        method: "PUT",
        body: JSON.stringify({ incrementReview: true, mastery: nextMastery })
      });
      if (res.ok) {
        const updated = res.data.insight;
        const idx = state.insights.findIndex((x) => x.id === updated.id);
        if (idx >= 0) state.insights[idx] = updated;
        state.flashcardDeck[state.flashcardIndex] = updated;
        renderAllAuxiliaryViews();
        showToast(opts.levelUp ? `已进阶至「${MASTERY_LABELS[nextMastery]}」✦` : "温故而知新 +1 ✓", 1500);
      }
    }
    state.flashcardIndex = (state.flashcardIndex + 1) % state.flashcardDeck.length;
    renderCurrentFlashcard();
  }

  /* ======================== EDITORIAL POSTER PNG STUDIO ======================== */
  const POSTER_THEMES = {
    paper: { bg: "#F3ECE2", card: "#FFFDF9", border: "rgba(170,140,110,0.26)", accent: "#9A5E35", title: "#231915", text: "#2E231F", muted: "#7A6A60" },
    midnight: { bg: "#1C1714", card: "#261F1A", border: "rgba(224,174,102,0.28)", accent: "#E0A866", title: "#F6EFE5", text: "#E6DBD0", muted: "#9D8D7E" },
    porcelain: { bg: "#F4F2EC", card: "#FFFDFB", border: "rgba(154,136,118,0.22)", accent: "#6F6255", title: "#241D18", text: "#382F29", muted: "#7C7066" }
  };

  const NO_LINE_START_PUNCT = new Set(Array.from("，。！？；：、》」』”’）】.,!?;:)"));

  function wrapCanvasText(ctx, text, maxWidth) {
    const lines = [];
    const paragraphs = String(text || "").split(/\r?\n/);
    for (const para of paragraphs) {
      if (!para.trim()) {
        lines.push("");
        continue;
      }
      let current = "";
      for (const ch of para) {
        const candidate = current + ch;
        if (ctx.measureText(candidate).width > maxWidth && current) {
          if (NO_LINE_START_PUNCT.has(ch) && current.length > 1) {
            // Pull previous character down with leading punctuation (Chinese kinsoku rule)
            const prevChar = current.slice(-1);
            lines.push(current.slice(0, -1));
            current = prevChar + ch;
          } else {
            lines.push(current);
            current = ch;
          }
        } else {
          current = candidate;
        }
      }
      if (current) lines.push(current);
    }
    return lines;
  }

  function openPosterStudio(data) {
    state.posterData = data;
    renderPosterCanvas();
    openModal("poster-modal");
  }

  function renderPosterCanvas() {
    const canvas = $("poster-canvas");
    const data = state.posterData;
    if (!canvas || !data) return;
    const ctx = canvas.getContext("2d");
    const theme = POSTER_THEMES[state.posterTheme] || POSTER_THEMES.porcelain;
    const W = 1080;
    const H = 1350;
    canvas.width = W;
    canvas.height = H;

    // Background & inner luxury card
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);

    const m = 64;
    ctx.fillStyle = theme.card;
    ctx.beginPath();
    ctx.roundRect(m, m, W - m * 2, H - m * 2, 32);
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle Ocean Compass watermark top-right
    ctx.save();
    ctx.translate(W - 175, 185);
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(26, 0);
    ctx.moveTo(0, -26);
    ctx.lineTo(0, 26);
    ctx.stroke();
    ctx.restore();

    // Kicker
    ctx.fillStyle = theme.accent;
    ctx.font = '700 24px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(String(data.kicker || "REFLECTION NOTE").toUpperCase(), 126, 178);

    // Title
    ctx.fillStyle = theme.title;
    ctx.font = '600 46px "Noto Serif SC", "Songti SC", Georgia, serif';
    const titleLines = wrapCanvasText(ctx, data.title || "每日反思", W - 260).slice(0, 3);
    let y = 255;
    for (const tl of titleLines) {
      ctx.fillText(tl, 126, y);
      y += 66;
    }

    // Accent hairline divider
    y += 14;
    ctx.fillStyle = theme.accent;
    ctx.fillRect(126, y, 72, 3);
    y += 68;

    // Body text
    ctx.fillStyle = theme.text;
    ctx.font = '400 32px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif';
    const bodyLines = wrapCanvasText(ctx, data.body || "", W - 252).slice(0, 14);
    for (const line of bodyLines) {
      if (y > H - 230) break;
      if (line === "") {
        y += 28;
      } else {
        ctx.fillText(line, 126, y);
        y += 54;
      }
    }

    // Footer hairline & colophon
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(126, H - 196);
    ctx.lineTo(W - 126, H - 196);
    ctx.stroke();

    ctx.fillStyle = theme.muted;
    ctx.font = '600 24px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(data.meta || getTodayStr(), 126, H - 142);

    const sealEnabled = window.StudySeal?.getSeal?.().enabled !== false;
    ctx.textAlign = "right";
    ctx.fillStyle = theme.accent;
    ctx.font = '600 24px "Noto Serif SC", Georgia, serif';
    ctx.fillText("海洋书房 · 反思手札", sealEnabled ? W - 208 : W - 126, H - 142);
    ctx.textAlign = "left";

    if (sealEnabled && window.StudySeal?.drawSealOnCanvas) {
      const isDarkTheme = state.posterTheme === "midnight" || state.posterTheme === "night" || state.posterTheme === "obsidian" || state.posterTheme === "ink";
      window.StudySeal.drawSealOnCanvas(ctx, W - 156, H - 148, 60, {
        darkBg: isDarkTheme,
        paperColor: theme.card,
        tiltDeg: -3.2,
        alpha: 0.9
      });
    }
  }

  function downloadPosterPng() {
    const canvas = $("poster-canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    const stamp = state.posterData?.date || getTodayStr();
    link.download = `reflection-card-${stamp}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    showToast("高清反思卡片 PNG 已下载 ✓");
  }

  /* ======================== ARCHITECTURAL MONTH CALENDAR VIEW ======================== */
  function renderMonthCalendar() {
    const grid = $("calendar-days-grid");
    const titleEl = $("cal-month-title");
    if (!grid || !titleEl) return;

    const year = state.calendarYear;
    const month = state.calendarMonth;
    titleEl.textContent = `${year} 年 ${month + 1} 月`;

    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const startDate = new Date(year, month, 1 - startOffset);
    const todayStr = getTodayStr();

    const byDate = new Map();
    state.entries.forEach((e) => {
      if (!byDate.has(e.entryDate)) byDate.set(e.entryDate, []);
      byDate.get(e.entryDate).push(e);
    });

    grid.innerHTML = "";
    const cur = new Date(startDate);
    for (let i = 0; i < 42; i++) {
      const dateStr = formatDate(cur);
      const isOutside = cur.getMonth() !== month;
      const dayEntries = byDate.get(dateStr) || [];

      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.date = dateStr;
      btn.className = `cal-day${isOutside ? " is-outside" : ""}${dateStr === todayStr ? " is-today" : ""}${dayEntries.length ? " has-entry" : ""}`;

      const pips = dayEntries
        .slice(0, 3)
        .map((e) => `<span class="cal-pip ${escapeHtml(e.templateType)}"></span>`)
        .join("");

      const preview = dayEntries[0]
        ? dayEntries[0].bookMeta?.bookTitle
          ? `《${dayEntries[0].bookMeta.bookTitle}》`
          : dayEntries[0].title || extractEntrySnippet(dayEntries[0])
        : "";

      btn.innerHTML = `
        <div class="cal-day-top">
          <span class="cal-day-num">${cur.getDate()}</span>
          <span class="cal-pips">${pips}</span>
        </div>
        ${preview ? `<span class="cal-snippet">${escapeHtml(preview)}</span>` : ""}
      `;

      btn.addEventListener("click", () => {
        if (dayEntries.length) {
          openEntryModal(dayEntries, 0);
        } else {
          switchView("today");
          loadDateIntoEditor(dateStr);
          showToast(`已切换到 ${dateStr}，开始补记`);
        }
      });

      grid.appendChild(btn);
      cur.setDate(cur.getDate() + 1);
    }
    if (window.StudyGoogle && typeof window.StudyGoogle.decorateCalendarMonth === "function") {
      window.StudyGoogle.decorateCalendarMonth(year, month);
    }
  }

  /* ======================== SLASH COMMANDS (/) ======================== */
  const SLASH_COMMANDS = [
    { key: "/time", label: "当前时间", insert: () => `[${getStudyClockNow().hhmm}] ` },
    { key: "/todo", label: "行动清单", insert: () => "- [ ] " },
    { key: "/quote", label: "引用摘录", insert: () => "> " },
    { key: "/mit", label: "今日关键", insert: () => "**今日最关键**：" },
    { key: "/book", label: "书名标记", insert: () => "《》" },
    { key: "/idea", label: "灵感火花", insert: () => "**灵感**：" }
  ];

  function hideSlashMenu() {
    const menu = $("slash-menu");
    if (menu) menu.hidden = true;
    state.slashTarget = null;
  }

  function positionFloatingTextMenu(menu, textarea, pos, menuWidth = 236, menuHeightEst = 230) {
    const caret = getTextareaCaretViewportRect(textarea, pos);
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const left = Math.max(12, Math.min(vw - menuWidth - 12, caret.left));
    const roomBelow = vh - caret.bottom - 14;
    const top =
      roomBelow >= menuHeightEst || roomBelow >= caret.top - 24
        ? Math.min(vh - 60, caret.bottom + 6)
        : Math.max(12, caret.top - menuHeightEst - 6);
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  }

  function handleSlashCheck(textarea, gridIdx, customCommands = null, onApplied = null) {
    const pos = textarea.selectionStart;
    const before = textarea.value.slice(0, pos);
    const match = before.match(/(?:^|\s)(\/[a-z]*)$/i);
    if (!match) {
      hideSlashMenu();
      return;
    }
    const query = match[1].toLowerCase();
    const pool = Array.isArray(customCommands) ? customCommands : SLASH_COMMANDS;
    const list = pool.filter((c) => c.key.startsWith(query));
    if (!list.length) {
      hideSlashMenu();
      return;
    }

    state.slashTarget = { textarea, gridIdx, tokenStart: pos - match[1].length, tokenEnd: pos, list, onApplied };
    state.slashIndex = 0;

    const menu = $("slash-menu");
    menu.innerHTML = "";
    list.forEach((cmd, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `slash-item${i === 0 ? " is-selected" : ""}`;
      btn.innerHTML = `<strong>${escapeHtml(cmd.key)}</strong><span>${escapeHtml(cmd.label)}</span>`;
      btn.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        applySlashCommand(cmd);
      });
      menu.appendChild(btn);
    });

    menu.hidden = false;
    const estH = Math.min(250, list.length * 36 + 18);
    positionFloatingTextMenu(menu, textarea, pos, 232, estH);
  }

  function handleSlashKeydown(ev, textarea, gridIdx) {
    if (!state.slashTarget || $("slash-menu").hidden) return false;
    const { list } = state.slashTarget;
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      state.slashIndex = (state.slashIndex + 1) % list.length;
      $("slash-menu").querySelectorAll(".slash-item").forEach((el, i) => el.classList.toggle("is-selected", i === state.slashIndex));
      return true;
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      state.slashIndex = (state.slashIndex - 1 + list.length) % list.length;
      $("slash-menu").querySelectorAll(".slash-item").forEach((el, i) => el.classList.toggle("is-selected", i === state.slashIndex));
      return true;
    } else if (ev.key === "Enter" || ev.key === "Tab") {
      ev.preventDefault();
      applySlashCommand(list[state.slashIndex]);
      return true;
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      hideSlashMenu();
      return true;
    }
    return false;
  }

  function applySlashCommand(cmd) {
    if (!state.slashTarget || !cmd) return;
    const { textarea, gridIdx, tokenStart, tokenEnd, onApplied } = state.slashTarget;
    const insertText = cmd.insert();
    const val = textarea.value;
    textarea.value = val.slice(0, tokenStart) + insertText + val.slice(tokenEnd);
    const nextPos = insertText === "《》" ? tokenStart + 1 : tokenStart + insertText.length;
    textarea.setSelectionRange(nextPos, nextPos);
    if (typeof onApplied === "function") {
      onApplied(textarea);
    } else if (typeof gridIdx === "number" && state.editor.grids[gridIdx]) {
      state.editor.grids[gridIdx].content = textarea.value;
      autoResizeTextarea(textarea);
      setDirtyState(true);
      updateWordStat();
    }
    hideSlashMenu();
    textarea.focus();
  }

  /* ============================================================================
     14-FEATURE WARM STUDY ENGINES
     (Daily Wisdom · Yesterday MIT · Soundscape Mixer · Incense Timer · Weather ·
      Privacy Veil · [[Wiki-Links]] & Backlinks · Time Capsules · DOI/arXiv/ISBN ·
      Voice Capture · Correlation Compass · Scholar Letter · Editorial Chronicle)
     ============================================================================ */

  /* 1. Daily Life Wisdom Bookmark (每日一箴) */
  function getAllWisdomQuotes() {
    const custom = Array.isArray(state.preferences.customWisdom) ? state.preferences.customWisdom : [];
    const base = Array.isArray(window.STUDY_WISDOM_BANK) ? window.STUDY_WISDOM_BANK : [];
    return [...custom, ...base];
  }

  function hashDateIndex(dateStr, mod) {
    let h = 2166136261;
    for (let i = 0; i < dateStr.length; i++) {
      h ^= dateStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h) % Math.max(1, mod);
  }

  function getCurrentWisdom() {
    const all = getAllWisdomQuotes();
    if (!all.length) return { tag: "定力", text: "静中藏争，稳中藏急，忙中藏亡；遇事缓三秒，事缓则圆。" };
    if (state.wisdomIndex < 0 || state.wisdomIndex >= all.length) {
      state.wisdomIndex = hashDateIndex(getTodayStr(), all.length);
    }
    return all[state.wisdomIndex];
  }

  function renderDailyWisdom() {
    const item = getCurrentWisdom();
    const tagEl = $("wisdom-tag");
    const textEl = $("wisdom-text");
    const veilQuote = $("privacy-veil-quote");
    const veilTag = $("privacy-veil-tag");
    if (tagEl) tagEl.textContent = item.tag || "一箴";
    if (textEl) textEl.textContent = item.text || "";
    if (veilQuote) veilQuote.textContent = item.text || "";
    if (veilTag) veilTag.textContent = item.tag || "一箴";
  }

  /* 2. Yesterday's MIT Hand-off Slip (昨日锚点续接) */
  function extractYesterdayMitItems(selectedDate) {
    const yest = addDays(selectedDate, -1);
    const yEntries = state.entries.filter((e) => e.entryDate === yest);
    const items = [];
    for (const e of yEntries) {
      for (const g of e.grids || []) {
        if (g.id === "g6" || /明日锚点|MIT|下一步/i.test(g.prompt || "")) {
          const lines = String(g.content || "")
            .split(/\r?\n/)
            .map((l) => l.replace(/^\s*(?:[-*•□☐✓]|\d+[.、)])\s*/, "").trim())
            .filter(Boolean);
          lines.forEach((line) => {
            if (!items.includes(line)) items.push(line);
          });
        }
      }
    }
    return { yest, items };
  }

  function renderYesterdayMitStrip() {
    const strip = $("yesterday-mit-strip");
    const listEl = $("yesterday-mit-list");
    const kickerEl = $("yesterday-mit-kicker");
    if (!strip || !listEl) return;

    if (state.mitDismissedDate === state.selectedDate) {
      strip.hidden = true;
      return;
    }

    const { yest, items } = extractYesterdayMitItems(state.selectedDate);
    if (!items.length) {
      strip.hidden = true;
      return;
    }

    strip.hidden = false;
    const doneMap = state.preferences.mitDoneByDate || {};
    const doneList = Array.isArray(doneMap[state.selectedDate]) ? doneMap[state.selectedDate] : [];
    const remaining = items.filter((t) => !doneList.includes(t)).length;
    if (kickerEl) kickerEl.textContent = `昨日锚点 · 待续 ${remaining}/${items.length}`;
    const summaryEl = $("yesterday-mit-summary");
    if (summaryEl) {
      const nextOne = items.find((t) => !doneList.includes(t)) || items[0];
      summaryEl.textContent = remaining === 0 ? "已全部兑现 ✓" : nextOne;
    }

    const expanded = Boolean(state.mitExpanded);
    strip.classList.toggle("is-collapsed", !expanded);
    listEl.hidden = !expanded;
    if ($("mit-expand-btn")) $("mit-expand-btn").setAttribute("aria-expanded", String(expanded));
    if ($("mit-toggle-label")) $("mit-toggle-label").textContent = expanded ? "收起" : "展开勾选";

    listEl.innerHTML = "";
    items.slice(0, 6).forEach((itemText) => {
      const checked = doneList.includes(itemText);
      const row = document.createElement("div");
      row.className = `mit-item${checked ? " is-done" : ""}`;
      row.innerHTML = `
        <label class="mit-check-label">
          <input type="checkbox"${checked ? " checked" : ""}>
          <span>${escapeHtml(itemText)}</span>
        </label>
        <button class="text-btn" type="button" data-push-mit>→ 记入微光</button>
      `;

      row.querySelector("input").addEventListener("change", async (ev) => {
        const isChecked = ev.target.checked;
        row.classList.toggle("is-done", isChecked);
        const map = { ...(state.preferences.mitDoneByDate || {}) };
        const prev = new Set(Array.isArray(map[state.selectedDate]) ? map[state.selectedDate] : []);
        if (isChecked) prev.add(itemText);
        else prev.delete(itemText);
        map[state.selectedDate] = [...prev];
        state.preferences.mitDoneByDate = map;
        renderYesterdayMitStrip();
        await apiFetch("/preferences", { method: "PUT", body: JSON.stringify({ mitDoneByDate: map }) });
        if (isChecked) showToast("昨日锚点已兑现 ✓", 1300);
      });

      row.querySelector("[data-push-mit]").addEventListener("click", () => {
        if (!state.editor.grids[0]) return;
        const cur = (state.editor.grids[0].content || "").trim();
        const line = `✓ 完成昨日锚点：${itemText}`;
        if (!cur.includes(itemText)) {
          state.editor.grids[0].content = cur ? `${cur}\n${line}` : line;
          setDirtyState(true);
          renderGridDiaryBoard();
          updateWordStat();
          showToast("已摘入「01 今日微光 · 关键推进」✦", 1500);
        } else {
          showToast("该项已在今日微光中", 1200);
        }
      });

      listEl.appendChild(row);
    });
  }

  /* 3. 3-Track Pure Web Audio Study Soundscape Mixer (窗外细雨 / 暖炉柴火 / 深夜微风 + 心流自适应滤波) */
  const studySoundscape = {
    ctx: null,
    _initialized: false,
    _idleSuspendTimer: null,
    masterFilter: null,
    duckGain: null,
    _ducked: false,
    tracks: {},
    penSoundEnabled: false,
    lastPenAt: 0,
    clockAudio: {
      volume: 0,
      timer: null,
      tickFlip: false
    },
    windowAudio: {
      enabled: false,
      weather: "clear",
      intensity: 0.65,
      detail: "clear",
      mutedByUser: false,
      bedGain: null,
      bedFilter: null,
      rainBedGain: null,
      rainBedFilter: null,
      ambientTimer: null
    },
    cancelIdleSuspend() {
      if (this._idleSuspendTimer) {
        window.clearTimeout(this._idleSuspendTimer);
        this._idleSuspendTimer = null;
      }
    },
    scheduleIdleSuspend(delayMs = 1800) {
      this.cancelIdleSuspend();
      if (!this.ctx) return;
      this._idleSuspendTimer = window.setTimeout(() => {
        this._idleSuspendTimer = null;
        if (this.ctx && this.ctx.state === "running" && !this.isActive()) {
          this.ctx.suspend().catch(() => {});
        }
      }, delayMs);
    },
    ensureCtx() {
      if (this.ctx && this._initialized) {
        if (!this.isActive()) this.scheduleIdleSuspend(4500);
        return this.ctx;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = this.ctx || new AudioCtx();
      this.ctx = ctx;

      const masterFilter = ctx.createBiquadFilter();
      masterFilter.type = "lowpass";
      masterFilter.frequency.value = 14000;
      masterFilter.Q.value = 0.55;
      const duckGain = ctx.createGain();
      duckGain.gain.value = this._ducked ? 0.42 : 1;
      masterFilter.connect(duckGain);
      duckGain.connect(ctx.destination);
      this.masterFilter = masterFilter;
      this.duckGain = duckGain;

      const makeNoiseBuffer = (seconds, mode) => {
        const len = ctx.sampleRate * seconds;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          if (mode === "rain") {
            // Soft pink-weighted rain bed (cozy behind-glass texture, zero harsh hiss)
            b0 = 0.997 * b0 + w * 0.029;
            b1 = 0.985 * b1 + w * 0.032;
            b2 = 0.950 * b2 + w * 0.048;
            last = 0.68 * last + 0.32 * (b0 + b1 + b2 + w * 0.14);
            data[i] = last * 0.68 + (Math.random() < 0.0012 ? (Math.random() - 0.5) * 0.36 : 0);
          } else if (mode === "hearth") {
            last = (last + 0.045 * w) / 1.045;
            const crackle = Math.random() < 0.00055 ? (Math.random() * 2 - 1) * 0.85 : 0;
            data[i] = last * 2.2 + crackle;
          } else {
            last = (last + 0.018 * w) / 1.018;
            data[i] = last * 2.6;
          }
        }
        return buf;
      };
      this.createNoiseBuffer = (seconds, mode = "paper") => makeNoiseBuffer(seconds, mode);

      const buildTrack = (key, filterType, freq, q) => {
        const src = ctx.createBufferSource();
        src.buffer = makeNoiseBuffer(4, key);
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = freq;
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(masterFilter);
        src.start();
        this.tracks[key] = { src, filter, gain };
      };

      buildTrack("rain", "bandpass", 1350, 0.55);
      buildTrack("hearth", "lowpass", 420, 0.7);
      buildTrack("breeze", "lowpass", 340, 0.65);

      // Dedicated Whisper-Gentle Window Atmosphere Bus (muffled behind wooden-framed glass)
      const wRainSrc = ctx.createBufferSource();
      wRainSrc.buffer = makeNoiseBuffer(5, "rain");
      wRainSrc.loop = true;
      const wRainHp = ctx.createBiquadFilter();
      wRainHp.type = "highpass";
      wRainHp.frequency.value = 170;
      const wRainLp = ctx.createBiquadFilter();
      wRainLp.type = "lowpass";
      wRainLp.frequency.value = 860;
      wRainLp.Q.value = 0.6;
      const wRainGain = ctx.createGain();
      wRainGain.gain.value = 0;
      wRainSrc.connect(wRainHp);
      wRainHp.connect(wRainLp);
      wRainLp.connect(wRainGain);
      wRainGain.connect(masterFilter);
      wRainSrc.start();

      const wAirSrc = ctx.createBufferSource();
      wAirSrc.buffer = makeNoiseBuffer(5, "breeze");
      wAirSrc.loop = true;
      const wAirFilter = ctx.createBiquadFilter();
      wAirFilter.type = "lowpass";
      wAirFilter.frequency.value = 340;
      wAirFilter.Q.value = 0.65;
      const wAirGain = ctx.createGain();
      wAirGain.gain.value = 0;
      wAirSrc.connect(wAirFilter);
      wAirFilter.connect(wAirGain);
      wAirGain.connect(masterFilter);
      wAirSrc.start();

      this.windowAudio.rainBedFilter = wRainLp;
      this.windowAudio.rainBedGain = wRainGain;
      this.windowAudio.bedFilter = wAirFilter;
      this.windowAudio.bedGain = wAirGain;
      this._initialized = true;
      if (!this.isActive()) this.scheduleIdleSuspend(4500);
      return ctx;
    },
    setFlowCutoff(freqHz) {
      if (!this.ctx || !this.masterFilter) return;
      const clamped = Math.max(780, Math.min(14000, Number(freqHz) || 14000));
      this.masterFilter.frequency.setTargetAtTime(clamped, this.ctx.currentTime, 0.45);
    },
    isActive() {
      const sliderOn = [...document.querySelectorAll("[data-sound-track]")].some((s) => Number(s.value) > 0);
      return sliderOn || Boolean(this.windowAudio.enabled) || this.clockAudio.volume > 0;
    },
    playClockTick() {
      try {
        if (!this.clockAudio.volume || !this.ctx || this.ctx.state !== "running" || document.hidden) return;
        const now = this.ctx.currentTime;
        this.clockAudio.tickFlip = !this.clockAudio.tickFlip;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        // Warm muffled antique walnut pendulum tick-tock
        osc.type = "triangle";
        const f0 = this.clockAudio.tickFlip ? 640 : 510;
        osc.frequency.setValueAtTime(f0, now);
        osc.frequency.exponentialRampToValueAtTime(f0 * 0.36, now + 0.026);
        filter.type = "bandpass";
        filter.frequency.value = this.clockAudio.tickFlip ? 820 : 660;
        filter.Q.value = 2.4;
        const peak = 0.036 * this.clockAudio.volume;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(peak, now + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterFilter || this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.048);
      } catch {}
    },
    playPenStroke() {
      try {
        if (!this.penSoundEnabled) return;
        const nowMs = performance.now();
        if (nowMs - this.lastPenAt < 62) return;
        this.lastPenAt = nowMs;
        const ctx = this.ensureCtx();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        const len = Math.round(ctx.sampleRate * 0.042);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.sin((i / len) * Math.PI);
          data[i] = (Math.random() * 2 - 1) * env * 0.35;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1750 + Math.random() * 520;
        bp.Q.value = 1.9;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.022, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
        src.connect(bp);
        bp.connect(gain);
        gain.connect(this.masterFilter || ctx.destination);
        src.start(now);
      } catch {}
    },
    playTeaPour() {
      try {
        const ctx = this.ensureCtx();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        const dur = 0.56;
        const len = Math.round(ctx.sampleRate * dur);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          const env = Math.sin(Math.min(1, t * 5) * (Math.PI / 2)) * Math.pow(1 - t, 0.72);
          const w = Math.random() * 2 - 1;
          last = 0.74 * last + 0.26 * w;
          data[i] = last * env * 0.9;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        // Rising resonant ceramic cavity bandpass pitch mimics pouring warm tea into a porcelain cup!
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.Q.value = 3.2;
        bp.frequency.setValueAtTime(580, now);
        bp.frequency.exponentialRampToValueAtTime(1480, now + dur);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0008, now);
        gain.gain.linearRampToValueAtTime(0.068, now + 0.09);
        gain.gain.exponentialRampToValueAtTime(0.0002, now + dur);
        src.connect(bp);
        bp.connect(gain);
        gain.connect(this.masterFilter || ctx.destination);
        src.start(now);
      } catch {}
    },
    playTeaSip() {
      try {
        const ctx = this.ensureCtx();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;

        // 1. Delicate porcelain lift brush (tiny celadon chime at 0.04s)
        const liftOsc = ctx.createOscillator();
        const liftGain = ctx.createGain();
        liftOsc.type = "sine";
        liftOsc.frequency.setValueAtTime(1640, now + 0.04);
        liftOsc.frequency.exponentialRampToValueAtTime(1580, now + 0.22);
        liftGain.gain.setValueAtTime(0.0001, now + 0.04);
        liftGain.gain.exponentialRampToValueAtTime(0.011, now + 0.055);
        liftGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
        liftOsc.connect(liftGain);
        liftGain.connect(this.masterFilter || ctx.destination);
        liftOsc.start(now + 0.04);
        liftOsc.stop(now + 0.28);

        // 2. Whisper-soft warm tea sip swirl at peak tilt (~0.72s)
        const sipStart = now + 0.72;
        const dur = 0.46;
        const len = Math.round(ctx.sampleRate * dur);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const p = i / len;
          const env = Math.sin(p * Math.PI) * Math.pow(Math.sin(Math.min(1, p * 2.2) * (Math.PI / 2)), 0.8);
          last = 0.82 * last + 0.18 * (Math.random() * 2 - 1);
          data[i] = last * env * 1.4;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.Q.value = 2.6;
        bp.frequency.setValueAtTime(620, sipStart);
        bp.frequency.exponentialRampToValueAtTime(1180, sipStart + dur * 0.55);
        bp.frequency.exponentialRampToValueAtTime(760, sipStart + dur);
        const sipGain = ctx.createGain();
        sipGain.gain.setValueAtTime(0.0001, sipStart);
        sipGain.gain.linearRampToValueAtTime(0.026, sipStart + 0.12);
        sipGain.gain.exponentialRampToValueAtTime(0.0001, sipStart + dur);
        src.connect(bp);
        bp.connect(sipGain);
        sipGain.connect(this.masterFilter || ctx.destination);
        src.start(sipStart);

        // 3. Serene celadon porcelain-on-walnut settle clink (~1.96s)
        const setAt = now + 1.96;
        const clink = ctx.createOscillator();
        const clink2 = ctx.createOscillator();
        const clinkGain = ctx.createGain();
        clink.type = "sine";
        clink2.type = "triangle";
        clink.frequency.setValueAtTime(1240, setAt);
        clink.frequency.exponentialRampToValueAtTime(1120, setAt + 0.16);
        clink2.frequency.setValueAtTime(310, setAt);
        clink2.frequency.exponentialRampToValueAtTime(185, setAt + 0.09);
        clinkGain.gain.setValueAtTime(0.0001, setAt);
        clinkGain.gain.linearRampToValueAtTime(0.022, setAt + 0.006);
        clinkGain.gain.exponentialRampToValueAtTime(0.0001, setAt + 0.19);
        clink.connect(clinkGain);
        clink2.connect(clinkGain);
        clinkGain.connect(this.masterFilter || ctx.destination);
        clink.start(setAt);
        clink2.start(setAt);
        clink.stop(setAt + 0.21);
        clink2.stop(setAt + 0.12);
      } catch {}
    },
    playTeaTap(kind = "cool") {
      try {
        const ctx = this.ensureCtx();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        const f0 = kind === "hot" ? 1880 : kind === "empty" ? 2140 : 1380;
        osc.frequency.setValueAtTime(f0, now);
        osc.frequency.exponentialRampToValueAtTime(f0 * 0.86, now + 0.11);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.018, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
        osc.connect(gain);
        gain.connect(this.masterFilter || ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      } catch {}
    },
    playTeaBlow() {
      try {
        const ctx = this.ensureCtx();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        const dur = 0.58;
        const len = Math.round(ctx.sampleRate * dur);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const p = i / len;
          const env = Math.sin(Math.min(1, p * 2.5) * (Math.PI / 2)) * Math.pow(1 - p, 0.9);
          last = 0.78 * last + 0.22 * (Math.random() * 2 - 1);
          data[i] = last * env * 1.6;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.Q.value = 1.4;
        bp.frequency.setValueAtTime(420, now);
        bp.frequency.exponentialRampToValueAtTime(840, now + 0.22);
        bp.frequency.exponentialRampToValueAtTime(360, now + dur);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.036, now + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(bp);
        bp.connect(gain);
        gain.connect(ctx.destination);
        src.start(now);
      } catch {}
    },
    playTeaReadyBell() {
      try {
        if (document.hidden) return;
        const ctx = this.ensureCtx();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        // Serene two-note Ru-ware celadon chime gently announcing tea has reached ideal 65°C!
        [
          { f: 1174.66, t: 0, dur: 0.72, vol: 0.022 },
          { f: 1567.98, t: 0.19, dur: 0.96, vol: 0.018 }
        ].forEach((n) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(n.f, now + n.t);
          gain.gain.setValueAtTime(0.0001, now + n.t);
          gain.gain.exponentialRampToValueAtTime(n.vol, now + n.t + 0.022);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
          osc.connect(gain);
          gain.connect(this.masterFilter || ctx.destination);
          osc.start(now + n.t);
          osc.stop(now + n.t + n.dur + 0.04);
        });
      } catch {}
    },
    playGlassDrop(intensity = 0.6) {
      try {
        if (!this.windowAudio.enabled || !this.ctx || this.ctx.state !== "running") return;
        const now = this.ctx.currentTime;
        // Soft water-droplet resonance tapping glass (tiny filtered sine sweep, whisper level)
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const baseFreq = 1280 + Math.random() * 1150;
        osc.type = "sine";
        osc.frequency.setValueAtTime(baseFreq, now);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.62, now + 0.042);
        const peak = Math.max(0.005, Math.min(0.022, 0.015 * intensity));
        gain.gain.setValueAtTime(0.0002, now);
        gain.gain.exponentialRampToValueAtTime(peak, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
        osc.connect(gain);
        gain.connect(this.masterFilter || this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.065);
      } catch {}
    },
    playWindowAccent(weather) {
      try {
        if (!this.windowAudio.enabled || !this.ctx || this.ctx.state !== "running") return;
        const now = this.ctx.currentTime;
        if (weather === "rain") {
          this.playGlassDrop(0.55 + Math.random() * 0.45);
          if (Math.random() < 0.35) {
            window.setTimeout(() => this.playGlassDrop(0.35 + Math.random() * 0.3), 140 + Math.random() * 240);
          }
          return;
        }
        if (weather === "snow") {
          // Rare delicate frost crystal overtone
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(1760 + Math.random() * 320, now);
          gain.gain.setValueAtTime(0.0002, now);
          gain.gain.exponentialRampToValueAtTime(0.006, now + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
          osc.connect(gain);
          gain.connect(this.masterFilter || this.ctx.destination);
          osc.start(now);
          osc.stop(now + 1.4);
          return;
        }
        if (weather === "clear") {
          // Rare distant gentle breathy courtyard wind-chime note
          const notes = [587.33, 659.25, 783.99, 880.0, 1046.5];
          const f = notes[Math.floor(Math.random() * notes.length)];
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(f, now);
          gain.gain.setValueAtTime(0.0002, now);
          gain.gain.exponentialRampToValueAtTime(0.011, now + 0.05);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
          osc.connect(gain);
          gain.connect(this.masterFilter || this.ctx.destination);
          osc.start(now);
          osc.stop(now + 1.9);
        }
      } catch {}
    },
    windowOpenAcoustics: false,
    setWindowOpenAcoustics(isOpen) {
      this.windowOpenAcoustics = Boolean(isOpen);
      const ctx = this.ctx;
      const wa = this.windowAudio;
      if (!ctx || !wa) return;
      const t = ctx.currentTime;
      const w = wa.weather || "clear";
      if (wa.enabled && wa.rainBedFilter && wa.bedFilter && wa.rainBedGain && wa.bedGain) {
        const openBoost = this.windowOpenAcoustics ? 1.55 : 1.0;
        const inten = Number.isFinite(Number(wa.intensity)) ? Math.max(0.15, Math.min(1, Number(wa.intensity))) : 0.68;
        if (w === "rain") {
          const rainScale = 0.34 + inten * 0.82;
          wa.rainBedFilter.frequency.setTargetAtTime((this.windowOpenAcoustics ? 1120 : 620) + inten * (this.windowOpenAcoustics ? 520 : 340), t, 0.42);
          wa.rainBedGain.gain.setTargetAtTime(0.082 * rainScale * (this.windowOpenAcoustics ? 1.28 : 1), t, 0.42);
          wa.bedFilter.frequency.setTargetAtTime(this.windowOpenAcoustics ? 460 : 280, t, 0.42);
          wa.bedGain.gain.setTargetAtTime(0.024 * (0.55 + inten * 0.65) * openBoost, t, 0.42);
        } else if (w === "snow") {
          const snowScale = 0.55 + inten * 0.65;
          wa.bedFilter.frequency.setTargetAtTime((this.windowOpenAcoustics ? 320 : 190) + inten * 110, t, 0.42);
          wa.bedGain.gain.setTargetAtTime(0.036 * snowScale * (this.windowOpenAcoustics ? 1.32 : 1), t, 0.42);
        } else if (w === "cloudy") {
          wa.bedFilter.frequency.setTargetAtTime(this.windowOpenAcoustics ? 520 : 320, t, 0.42);
          wa.bedGain.gain.setTargetAtTime(0.044 * (this.windowOpenAcoustics ? 1.32 : 1), t, 0.42);
        } else {
          wa.bedFilter.frequency.setTargetAtTime(this.windowOpenAcoustics ? 680 : 410, t, 0.42);
          wa.bedGain.gain.setTargetAtTime(0.038 * (this.windowOpenAcoustics ? 1.38 : 1), t, 0.42);
        }
      }
      if (this.masterFilter) {
        this.masterFilter.frequency.setTargetAtTime(this.windowOpenAcoustics ? 14000 : 8600, t, 0.48);
      }
    },
    playWindowCasementSound(opening = true) {
      try {
        const ctx = this.ensureCtx();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;

        const playBrassClick = (startAt, f0, f1, peak) => {
          const osc = ctx.createOscillator();
          const bp = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(f0, startAt);
          osc.frequency.exponentialRampToValueAtTime(f1, startAt + 0.032);
          bp.type = "bandpass";
          bp.frequency.value = (f0 + f1) * 0.55;
          bp.Q.value = 3.2;
          gain.gain.setValueAtTime(0.0001, startAt);
          gain.gain.linearRampToValueAtTime(peak, startAt + 0.004);
          gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.042);
          osc.connect(bp);
          bp.connect(gain);
          gain.connect(ctx.destination);
          osc.start(startAt);
          osc.stop(startAt + 0.05);
        };

        const playAirSwell = (startAt, dur, fStart, fPeak, fEnd, peakGain) => {
          const len = Math.max(128, Math.round(ctx.sampleRate * dur));
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const data = buf.getChannelData(0);
          let last = 0;
          for (let i = 0; i < len; i++) {
            const p = i / len;
            const env = Math.sin(Math.min(1, p * 2.4) * (Math.PI / 2)) * Math.pow(Math.max(0, 1 - p), 0.75);
            last = 0.84 * last + 0.16 * (Math.random() * 2 - 1);
            data[i] = last * env * 2.1;
          }
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const bp = ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.setValueAtTime(fStart, startAt);
          bp.frequency.exponentialRampToValueAtTime(fPeak, startAt + dur * 0.36);
          bp.frequency.exponentialRampToValueAtTime(fEnd, startAt + dur);
          bp.Q.value = 1.1;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, startAt);
          gain.gain.linearRampToValueAtTime(peakGain, startAt + dur * 0.25);
          gain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
          src.connect(bp);
          bp.connect(gain);
          gain.connect(ctx.destination);
          src.start(startAt);
        };

        if (opening) {
          // 1. Crisp antique brass latch turn
          playBrassClick(now, 1520, 880, 0.026);
          // 2. Gentle hollow walnut casement pivot whisper
          const woodOsc = ctx.createOscillator();
          const woodGain = ctx.createGain();
          woodOsc.type = "sine";
          woodOsc.frequency.setValueAtTime(168, now + 0.11);
          woodOsc.frequency.exponentialRampToValueAtTime(218, now + 0.34);
          woodGain.gain.setValueAtTime(0.0001, now + 0.11);
          woodGain.gain.linearRampToValueAtTime(0.014, now + 0.17);
          woodGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
          woodOsc.connect(woodGain);
          woodGain.connect(ctx.destination);
          woodOsc.start(now + 0.11);
          woodOsc.stop(now + 0.44);
          // 3. Silky incoming outdoor courtyard breeze swell
          playAirSwell(now + 0.14, 0.82, 260, 680, 340, 0.044);
        } else {
          // 1. Soft receding air sweep as sashes pull shut
          playAirSwell(now, 0.38, 480, 340, 190, 0.026);
          // 2. Warm hollow walnut meeting-stile thud
          const thudOsc = ctx.createOscillator();
          const thudGain = ctx.createGain();
          thudOsc.type = "triangle";
          thudOsc.frequency.setValueAtTime(148, now + 0.34);
          thudOsc.frequency.exponentialRampToValueAtTime(68, now + 0.49);
          thudGain.gain.setValueAtTime(0.0001, now + 0.34);
          thudGain.gain.linearRampToValueAtTime(0.042, now + 0.352);
          thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.51);
          thudOsc.connect(thudGain);
          thudGain.connect(ctx.destination);
          thudOsc.start(now + 0.34);
          thudOsc.stop(now + 0.53);
          // 3. Brass latch snap back into place
          playBrassClick(now + 0.46, 1140, 1580, 0.022);
        }
      } catch {}
    },
    playBirdChirp(urgent = false) {
      try {
        if (document.hidden || !this.ctx || this.ctx.state !== "running") return;
        const ctx = this.ctx;
        const now = ctx.currentTime;

        const playSyllable = (startAt, f0, fPeak, fEnd, dur, peakGain) => {
          const osc = ctx.createOscillator();
          const mod = ctx.createOscillator();
          const modGain = ctx.createGain();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(f0, startAt);
          osc.frequency.exponentialRampToValueAtTime(fPeak, startAt + dur * 0.45);
          osc.frequency.exponentialRampToValueAtTime(fEnd, startAt + dur);
          // Subtle songbird syrinx vibrato
          mod.type = "sine";
          mod.frequency.value = urgent ? 46 : 32;
          modGain.gain.value = urgent ? 68 : 34;
          mod.connect(modGain);
          modGain.connect(osc.frequency);

          gain.gain.setValueAtTime(0.0001, startAt);
          gain.gain.exponentialRampToValueAtTime(peakGain, startAt + dur * 0.22);
          gain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
          osc.connect(gain);
          gain.connect(this.masterFilter || ctx.destination);
          osc.start(startAt);
          mod.start(startAt);
          osc.stop(startAt + dur + 0.015);
          mod.stop(startAt + dur + 0.015);
        };

        if (urgent) {
          // Lively startled double-chirp + whisper-soft wing flutter
          const base = 3180 + Math.random() * 480;
          playSyllable(now, base * 0.92, base * 1.18, base * 1.04, 0.068, 0.019);
          playSyllable(now + 0.088, base * 1.02, base * 1.24, base * 0.96, 0.072, 0.016);
          const len = Math.round(ctx.sampleRate * 0.12);
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const d = buf.getChannelData(0);
          for (let i = 0; i < len; i++) {
            const p = i / len;
            const pulse = 0.5 + 0.5 * Math.sin(p * Math.PI * 6);
            d[i] = (Math.random() * 2 - 1) * Math.sin(p * Math.PI) * pulse * 0.6;
          }
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const bp = ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.value = 1480;
          bp.Q.value = 1.6;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.022, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
          src.connect(bp);
          bp.connect(g);
          g.connect(ctx.destination);
          src.start(now);
        } else {
          // Poetic gentle two-note courtyard songbird greeting
          const base = 2650 + Math.random() * 520;
          playSyllable(now, base * 0.88, base * 1.16, base * 0.98, 0.11, 0.015);
          playSyllable(now + 0.16, base * 1.05, base * 1.26, base * 0.94, 0.13, 0.012);
        }
      } catch {}
    },
    playBirdSong(speciesKey = "swallow") {
      try {
        if (document.hidden) return;
        const ctx = this.ensureCtx();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;

        const playNote = (t0, fStart, fPeak, fEnd, dur, vol, vibFreq = 28, vibAmt = 26) => {
          const osc = ctx.createOscillator();
          const mod = ctx.createOscillator();
          const modGain = ctx.createGain();
          const gain = ctx.createGain();
          osc.type = speciesKey === "snowy_owl" || speciesKey === "dove" ? "sine" : "triangle";
          osc.frequency.setValueAtTime(fStart, t0);
          osc.frequency.exponentialRampToValueAtTime(fPeak, t0 + dur * 0.45);
          osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur);
          mod.type = "sine";
          mod.frequency.value = vibFreq;
          modGain.gain.value = vibAmt;
          mod.connect(modGain);
          modGain.connect(osc.frequency);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.22);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
          osc.connect(gain);
          gain.connect(this.masterFilter || ctx.destination);
          osc.start(t0);
          mod.start(t0);
          osc.stop(t0 + dur + 0.02);
          mod.stop(t0 + dur + 0.02);
        };

        const vk = String(speciesKey || "swallow");
        if (vk === "owl" || vk === "snowy_owl") {
          // Soft ethereal low midnight owl hoot (hoo... hoo-oo)
          playNote(now, 410, 440, 390, 0.28, 0.024, 6, 8);
          playNote(now + 0.36, 425, 455, 370, 0.44, 0.022, 5, 10);
        } else if (vk === "dove") {
          // Gentle warm courtyard dove coo
          playNote(now, 560, 620, 540, 0.22, 0.02, 14, 14);
          playNote(now + 0.26, 610, 660, 520, 0.32, 0.018, 12, 16);
        } else if (vk === "hoopoe") {
          // Iconic rhythmic three-beat hoopoe call ("oop-oop-oop")
          playNote(now, 740, 810, 720, 0.12, 0.022, 10, 12);
          playNote(now + 0.16, 750, 825, 730, 0.12, 0.022, 10, 12);
          playNote(now + 0.32, 740, 800, 700, 0.15, 0.02, 10, 12);
        } else if (vk === "kingfisher") {
          // Sparkling high crystalline river kingfisher whistle
          playNote(now, 3680, 4180, 3850, 0.095, 0.016, 36, 48);
          playNote(now + 0.12, 3920, 4420, 3960, 0.11, 0.015, 40, 52);
        } else if (vk === "whiteeye") {
          // Delicate clear silver-bell three-note trill
          playNote(now, 3120, 3560, 3320, 0.09, 0.015, 32, 34);
          playNote(now + 0.11, 3420, 3840, 3520, 0.1, 0.015, 34, 38);
          playNote(now + 0.24, 3280, 3720, 3200, 0.13, 0.013, 28, 30);
        } else if (vk === "bluebird") {
          // Mellow lyrical descending warble
          playNote(now, 2480, 2860, 2320, 0.15, 0.017, 22, 28);
          playNote(now + 0.19, 2640, 2940, 2420, 0.17, 0.015, 20, 24);
        } else if (vk === "oriole") {
          // Rich liquid flute-like golden oriole / blackbird phrase
          playNote(now, 1780, 2320, 1940, 0.16, 0.019, 16, 20);
          playNote(now + 0.19, 2120, 2640, 1860, 0.22, 0.017, 14, 18);
        } else if (vk === "seabird") {
          // Airy coastal gull / alpine chough breeze cry
          playNote(now, 1620, 2040, 1420, 0.24, 0.016, 12, 18);
          playNote(now + 0.28, 1760, 1980, 1340, 0.26, 0.013, 10, 14);
        } else if (vk === "finch") {
          // Cheerful bouncy golden-finch cadence
          playNote(now, 2740, 3280, 2920, 0.09, 0.016, 36, 42);
          playNote(now + 0.12, 2960, 3540, 3120, 0.09, 0.016, 38, 44);
          playNote(now + 0.24, 3180, 3720, 3360, 0.12, 0.014, 32, 36);
        } else {
          // Swallow bright agile spring twitter
          playNote(now, 2840, 3460, 3020, 0.1, 0.016, 38, 46);
          playNote(now + 0.13, 3140, 3780, 3240, 0.11, 0.015, 42, 50);
          playNote(now + 0.27, 2980, 3520, 2860, 0.12, 0.013, 34, 38);
        }
      } catch {}
    },
    playPigeonLetterOpen() {
      try {
        const ctx = this.ensureCtx();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        // Soft Xuan-paper letter unfold rustle + serene warm wax-seal chime + dove coo
        const buf = this.createNoiseBuffer(0.32);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(1250, now);
        bp.frequency.exponentialRampToValueAtTime(2200, now + 0.26);
        bp.Q.value = 1.4;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.032, now + 0.06);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(ctx.destination);
        src.start(now);
        src.stop(now + 0.32);

        [587.33, 880.0, 1174.66].forEach((freq, idx) => {
          const t0 = now + 0.09 + idx * 0.085;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.exponentialRampToValueAtTime(0.017 / (1 + idx * 0.25), t0 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.68);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.72);
        });
      } catch {}
    },
    playBirdPeck() {
      try {
        if (document.hidden || !this.ctx || this.ctx.state !== "running") return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(1480 + Math.random() * 380, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.022);
        bp.type = "bandpass";
        bp.frequency.value = 1120;
        bp.Q.value = 2.6;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.022, now + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
        osc.connect(bp);
        bp.connect(gain);
        gain.connect(this.masterFilter || ctx.destination);
        osc.start(now);
        osc.stop(now + 0.032);
      } catch {}
    },
    playSeedScatter() {
      try {
        const ctx = this.ensureCtx();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        // 6 delicate millet grain wooden taps cascading across the walnut windowsill
        for (let i = 0; i < 6; i++) {
          const t0 = now + i * 0.045 + Math.random() * 0.018;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          const f = 1720 + Math.random() * 880;
          osc.frequency.setValueAtTime(f, t0);
          osc.frequency.exponentialRampToValueAtTime(f * 0.62, t0 + 0.022);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.015 + Math.random() * 0.008, t0 + 0.003);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.028);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.032);
        }
      } catch {}
    },
    playFeatherChime() {
      try {
        const ctx = this.ensureCtx();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        [1046.5, 1318.5, 1568.0].forEach((freq, idx) => {
          const t0 = now + idx * 0.075;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.exponentialRampToValueAtTime(0.018 / (1 + idx * 0.25), t0 + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.52);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.56);
        });
      } catch {}
    },
    setWindowAtmosphere(enabled, weather, intensity = null, detail = null) {
      const wa = this.windowAudio;
      if (typeof weather === "string" && weather) wa.weather = weather;
      if (Number.isFinite(Number(intensity))) wa.intensity = Math.max(0.12, Math.min(1, Number(intensity)));
      if (typeof detail === "string" && detail) wa.detail = detail;
      if (typeof enabled === "boolean") wa.enabled = enabled;

      if (!wa.enabled) {
        if (wa.ambientTimer) {
          window.clearInterval(wa.ambientTimer);
          wa.ambientTimer = null;
        }
        if (this.ctx && wa.rainBedGain && wa.bedGain) {
          const t = this.ctx.currentTime;
          wa.rainBedGain.gain.setTargetAtTime(0, t, 0.35);
          wa.bedGain.gain.setTargetAtTime(0, t, 0.35);
        }
        this.updateIndicator();
        if (!this.isActive()) this.scheduleIdleSuspend(1600);
        return;
      }

      const ctx = this.ensureCtx();
      if (!ctx || !wa.rainBedGain || !wa.bedGain) return;
      this.cancelIdleSuspend();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});

      const t = ctx.currentTime;
      const w = wa.weather || "clear";
      const inten = Number.isFinite(Number(wa.intensity)) ? Math.max(0.15, Math.min(1, Number(wa.intensity))) : 0.68;
      // Whisper-gentle, intensity-calibrated acoustic levels (毛毛雨 soft whisper -> 大雨/暴雨 full cadence!)
      if (w === "rain") {
        const rainScale = 0.34 + inten * 0.82;
        wa.rainBedFilter.frequency.setTargetAtTime((this.windowOpenAcoustics ? 1120 : 620) + inten * (this.windowOpenAcoustics ? 520 : 340), t, 0.6);
        wa.rainBedGain.gain.setTargetAtTime((this.windowOpenAcoustics ? 0.105 : 0.082) * rainScale, t, 0.55);
        wa.bedFilter.frequency.setTargetAtTime(this.windowOpenAcoustics ? 460 : 280, t, 0.6);
        wa.bedGain.gain.setTargetAtTime((this.windowOpenAcoustics ? 0.036 : 0.024) * (0.55 + inten * 0.65), t, 0.55);
      } else if (w === "snow") {
        const snowScale = 0.55 + inten * 0.65;
        wa.rainBedGain.gain.setTargetAtTime(0.004 * snowScale, t, 0.55);
        wa.bedFilter.frequency.setTargetAtTime((this.windowOpenAcoustics ? 320 : 190) + inten * 110, t, 0.6);
        wa.bedGain.gain.setTargetAtTime((this.windowOpenAcoustics ? 0.048 : 0.036) * snowScale, t, 0.55);
      } else if (w === "cloudy") {
        const fogHush = String(wa.detail || "").startsWith("fog") || wa.detail === "rime-fog" ? 0.72 : 1.0;
        wa.rainBedGain.gain.setTargetAtTime(0.005 * fogHush, t, 0.55);
        wa.bedFilter.frequency.setTargetAtTime((this.windowOpenAcoustics ? 520 : 320) * fogHush, t, 0.6);
        wa.bedGain.gain.setTargetAtTime((this.windowOpenAcoustics ? 0.058 : 0.044) * fogHush, t, 0.55);
      } else {
        wa.rainBedGain.gain.setTargetAtTime(0, t, 0.55);
        wa.bedFilter.frequency.setTargetAtTime(this.windowOpenAcoustics ? 680 : 410, t, 0.6);
        wa.bedGain.gain.setTargetAtTime(this.windowOpenAcoustics ? 0.052 : 0.038, t, 0.55);
      }

      if (wa.ambientTimer) window.clearInterval(wa.ambientTimer);
      wa.ambientTimer = window.setInterval(() => {
        if (document.hidden || !wa.enabled) return;
        const curW = wa.weather || "clear";
        const curInten = Number.isFinite(Number(wa.intensity)) ? Number(wa.intensity) : 0.65;
        const prob = curW === "rain" ? (0.24 + curInten * 0.56) : curW === "snow" ? (0.1 + curInten * 0.14) : curW === "clear" ? 0.2 : 0.1;
        if (Math.random() < prob) this.playWindowAccent(curW);
      }, 2400);

      this.updateIndicator();
    },
    playSoftChime() {
      try {
        if (!this.ctx || this.ctx.state !== "running" || !this.isActive()) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(1046.5, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 1.1);
        gain.gain.setValueAtTime(0.0005, now);
        gain.gain.exponentialRampToValueAtTime(0.025, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 1.5);
      } catch {}
    },
    playDoorSoftSound() {
      try {
        const ctx = this.ensureCtx();
        if (!ctx || ctx.state === "suspended") return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(196, now);
        osc.frequency.exponentialRampToValueAtTime(130.8, now + 0.35);
        gain.gain.setValueAtTime(0.0008, now);
        gain.gain.exponentialRampToValueAtTime(0.035, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.5);
        if (!this.isActive()) this.scheduleIdleSuspend(900);
      } catch {}
    },
    setVolume(trackKey, pct) {
      const clampedPct = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
      const vol = clampedPct / 100;
      // Keep every synced mixer slider (vinyl mixer + desk popover) visually in lockstep
      document.querySelectorAll(`[data-sound-track="${trackKey}"]`).forEach((sl) => {
        if (String(sl.value) !== String(clampedPct)) sl.value = String(clampedPct);
      });

      if (trackKey === "clock") {
        this.clockAudio.volume = vol;
        if (vol === 0) {
          if (this.clockAudio.timer) {
            window.clearInterval(this.clockAudio.timer);
            this.clockAudio.timer = null;
          }
          this.updateIndicator();
          if (!this.isActive()) this.scheduleIdleSuspend(1200);
          return;
        }
        const ctx = this.ensureCtx();
        this.cancelIdleSuspend();
        if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
        if (!this.clockAudio.timer) {
          this.playClockTick();
          this.clockAudio.timer = window.setInterval(() => this.playClockTick(), 1000);
        }
        this.updateIndicator();
        return;
      }

      if (vol === 0 && !this.ctx) {
        this.updateIndicator();
        return;
      }
      const ctx = this.ensureCtx();
      if (!ctx || !this.tracks[trackKey]) return;
      if (vol > 0) {
        this.cancelIdleSuspend();
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
      }
      const scale = trackKey === "rain" ? 0.16 : trackKey === "hearth" ? 0.22 : 0.19;
      this.tracks[trackKey].gain.gain.setTargetAtTime(vol * scale, ctx.currentTime, 0.14);
      this.updateIndicator();
      if (vol === 0 && !this.isActive()) {
        this.scheduleIdleSuspend(1200);
      }
    },
    muteAll() {
      document.querySelectorAll("[data-sound-track]").forEach((slider) => {
        slider.value = "0";
        this.setVolume(slider.dataset.soundTrack, 0);
      });
      this.setVolume("clock", 0);
      this.windowAudio.mutedByUser = true;
      this.setWindowAtmosphere(false);
      if (window.StudyAtelier && typeof window.StudyAtelier.syncWindowAudioUi === "function") {
        window.StudyAtelier.syncWindowAudioUi();
      }
      if (window.StudyAtelier && typeof window.StudyAtelier.syncVinylMixerUi === "function") {
        window.StudyAtelier.syncVinylMixerUi();
      }
      this.updateIndicator();
      this.scheduleIdleSuspend(900);
    },
    setDucking(ducked) {
      this._ducked = Boolean(ducked);
      if (!this.ctx || !this.duckGain) return;
      try {
        const now = this.ctx.currentTime;
        const target = this._ducked ? 0.42 : 1.0;
        this.duckGain.gain.cancelScheduledValues(now);
        this.duckGain.gain.setValueAtTime(this.duckGain.gain.value, now);
        this.duckGain.gain.linearRampToValueAtTime(target, now + 0.35);
      } catch {}
    },
    updateIndicator() {
      const ambientActive = this.isActive();
      const vinylActive = Boolean(window.StudyAtelier?.isVinylMusicPlaying?.());
      const anyActive = ambientActive || vinylActive;
      const btn = $("study-desk-btn");
      if (btn) btn.classList.toggle("is-active", ambientActive || Boolean(state.incenseTimer));
      ["vinyl-mixer-btn", "vinyl-mixer-btn-mob"].forEach((id) => {
        const el = $(id);
        if (el) {
          el.classList.toggle("is-spinning", anyActive);
          el.classList.toggle("is-active", anyActive);
        }
      });
      if (window.StudyAtelier && typeof window.StudyAtelier.syncVinylMixerUi === "function") {
        window.StudyAtelier.syncVinylMixerUi();
      }
    },
    playSingingBowl() {
      try {
        const ctx = this.ensureCtx();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        [432, 864, 1296].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.exponentialRampToValueAtTime(0.14 / (i + 1), now + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.0005, now + 3.6 - i * 0.6);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 3.8);
        });
      } catch {}
    }
  };

  /* 4. Incense Focus Timer (一炷香深潜计时) */
  function renderIncenseUi() {
    const mm = String(Math.floor(state.incenseRemainingSec / 60)).padStart(2, "0");
    const ss = String(state.incenseRemainingSec % 60).padStart(2, "0");
    const pct = Math.max(0, Math.min(100, (state.incenseRemainingSec / Math.max(1, state.incenseTotalSec)) * 100));
    const clock = $("incense-clock");
    const fill = $("incense-fill");
    const ember = $("incense-ember");
    const wrap = $("incense-track-wrap");
    const badge = $("desk-timer-badge");
    const btn = $("incense-toggle-btn");
    const status = $("incense-status-text");

    if (clock) clock.textContent = `${mm}:${ss}`;
    if (fill) fill.style.transform = `scaleX(${(pct / 100).toFixed(4)})`;
    if (ember) {
      const trackW = fill?.parentElement?.clientWidth || 160;
      const emberX = Math.max(0, (trackW * pct) / 100 - 4);
      ember.style.transform = `translate3d(${emberX.toFixed(1)}px, -50%, 0)`;
    }
    if (wrap) wrap.classList.toggle("is-burning", Boolean(state.incenseTimer));
    if (badge) {
      badge.hidden = !state.incenseTimer;
      badge.textContent = `${mm}:${ss}`;
    }
    if (btn) btn.textContent = state.incenseTimer ? "息香" : "点香";
    if (status) status.textContent = state.incenseTimer ? "香篆缓燃 · 深度沉浸中" : "择一柱香专注当下";
    studySoundscape.updateIndicator();
    if (window.StudyAtelier && typeof window.StudyAtelier.onIncenseUpdate === "function") {
      window.StudyAtelier.onIncenseUpdate(state.incenseRemainingSec, state.incenseTotalSec, Boolean(state.incenseTimer));
    }
  }

  function setIncenseMinutes(mins) {
    if (state.incenseTimer) {
      window.clearInterval(state.incenseTimer);
      state.incenseTimer = null;
    }
    state.incenseTotalSec = mins * 60;
    state.incenseRemainingSec = mins * 60;
    state.incenseTopic = "";
    document.querySelectorAll("[data-incense-min]").forEach((b) => {
      b.classList.toggle("is-active", Number(b.dataset.incenseMin) === mins);
    });
    renderIncenseUi();
  }

  function startIncenseForMinutes(mins, topic = "") {
    const cleanMins = Math.max(5, Math.min(120, Math.round(Number(mins) || 25)));
    if (state.incenseTimer) {
      window.clearInterval(state.incenseTimer);
      state.incenseTimer = null;
    }
    state.incenseTotalSec = cleanMins * 60;
    state.incenseRemainingSec = cleanMins * 60;
    state.incenseTopic = String(topic || "").trim().slice(0, 80);
    document.querySelectorAll("[data-incense-min]").forEach((b) => {
      b.classList.toggle("is-active", Number(b.dataset.incenseMin) === cleanMins);
    });
    toggleIncenseTimer();
    if (state.incenseTopic) {
      showToast(`已为「${state.incenseTopic}」点亮 ${cleanMins} 分钟一炷香 ✦`, 2200);
    }
  }

  function toggleIncenseTimer() {
    if (state.incenseTimer) {
      window.clearInterval(state.incenseTimer);
      state.incenseTimer = null;
      renderIncenseUi();
      showToast("已息香，稍作歇息", 1400);
      return;
    }
    if (state.incenseRemainingSec <= 0) state.incenseRemainingSec = state.incenseTotalSec;
    state.incenseTimer = window.setInterval(() => {
      state.incenseRemainingSec--;
      if (state.incenseRemainingSec <= 0) {
        window.clearInterval(state.incenseTimer);
        state.incenseTimer = null;
        state.incenseRemainingSec = state.incenseTotalSec;
        renderIncenseUi();
        studySoundscape.playSingingBowl();
        const minsDone = Math.round(state.incenseTotalSec / 60);
        const doneTopic = state.incenseTopic || "";
        state.incenseTopic = "";
        showToast(`一炷香（${minsDone} 分钟）圆满燃尽 ✦`, 3400);
        // Auto-stamp deep research habit if active and not yet stamped today
        const researchHabit = state.habits.find((h) => h.id === "habit_research" && !h.archived);
        if (researchHabit && !isHabitDoneOn("habit_research", getTodayStr())) {
          toggleHabit("habit_research", getTodayStr(), true);
        }
        window.StudyGoogle?.onIncenseCompleted?.(minsDone, doneTopic);
        return;
      }
      renderIncenseUi();
    }, 1000);
    renderIncenseUi();
    showToast("香已点起，祝你进入心流 ✦", 1500);
  }

  /* 5. Arch Window Live Location Weather Sync (Silent GPS + Cloudflare Edge CF + Scene Geo + Manual City + 20-Min Refresh) */
  const LIVE_WEATHER_POLL_MS = 20 * 60 * 1000;
  const LIVE_WEATHER_WAKE_STALE_MS = 15 * 60 * 1000;
  const GPS_CACHE_KEY = "study-gps-coords-v1";
  const WEATHER_SNAP_CACHE_KEY = "study-live-weather-cache-v2";
  const WEATHER_SNAP_TTL_MS = 45 * 60 * 1000;
  const VALID_WEATHER_MODES = ["auto", "gps", "scene", "city"];
  let liveWeatherTimer = null;
  let lastLiveWeatherFetchAt = 0;
  let manualWeatherOverride = false;
  let liveWeatherFetchSeq = 0;
  let lastResolvedWeather = null;

  function mapWmoWeather(code, metrics = {}) {
    const c = Number(code);
    const numOrNull = (v) => (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
    const precip = numOrNull(metrics.precipitation);
    const rainMm = numOrNull(metrics.rain ?? metrics.rainMm);
    const showersMm = numOrNull(metrics.showers ?? metrics.showersMm);
    const snowCm = numOrNull(metrics.snowfall ?? metrics.snowfallCm);
    const visM = numOrNull(metrics.visibilityM ?? metrics.visibility);
    const hum = numOrNull(metrics.humidity);
    const wind = numOrNull(metrics.windKmh);
    const tempC = numOrNull(metrics.tempC);
    const liquidMm = Math.max(0, (rainMm || 0) + (showersMm || 0), precip !== null && !(snowCm > 0) ? precip : 0);

    if ([95, 96, 99].includes(c)) {
      const severe = c === 96 || c === 99 || liquidMm >= 12 || (wind !== null && wind >= 35);
      return { fx: "rain", label: severe ? "强雷阵雨" : "雷阵雨", detail: "thunder", intensity: 1.0 };
    }
    if ([56, 57, 66, 67].includes(c) || (liquidMm >= 0.1 && snowCm !== null && snowCm >= 0.05)) {
      const isLight = c === 56 || c === 57;
      return { fx: "rain", label: isLight ? "冻毛毛雨" : (snowCm > 0 ? "雨夹雪" : "冻雨"), detail: "sleet", intensity: isLight ? 0.48 : 0.72 };
    }
    if ([71, 73, 75, 77, 85, 86].includes(c) || (snowCm !== null && snowCm > 0.02)) {
      if (c === 75 || c === 86 || (snowCm !== null && snowCm >= 2.4)) {
        const isBlizzard = (snowCm !== null && snowCm >= 4.5) || ((snowCm === null || snowCm >= 2.0) && wind !== null && wind >= 28);
        return { fx: "snow", label: isBlizzard ? "暴雪" : "大雪", detail: isBlizzard ? "blizzard" : "heavy-snow", intensity: isBlizzard ? 1.0 : 0.92 };
      }
      if (c === 73 || (snowCm !== null && snowCm >= 0.8)) return { fx: "snow", label: "中雪", detail: "snow", intensity: 0.74 };
      if (c === 77 || (snowCm !== null && snowCm > 0 && snowCm < 0.18)) return { fx: "snow", label: "零星小雪", detail: "snow-flurry", intensity: 0.22 };
      return { fx: "snow", label: "小雪", detail: "light-snow", intensity: 0.46 };
    }
    if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(c) || liquidMm >= 0.08) {
      if (c === 65 || c === 82 || liquidMm >= 8.0) {
        const isDownpour = liquidMm >= 16.0 || (c === 82 && liquidMm >= 10.0);
        return { fx: "rain", label: isDownpour ? "暴雨" : "大雨", detail: isDownpour ? "downpour" : "heavy-rain", intensity: isDownpour ? 1.0 : 0.90 };
      }
      if (c === 63 || c === 81 || liquidMm >= 2.5) return { fx: "rain", label: "中雨", detail: "rain", intensity: 0.74 };
      if (c === 51) return { fx: "rain", label: "毛毛雨", detail: "drizzle-light", intensity: 0.18 };
      if (c === 53 || c === 55) {
        if (liquidMm >= 0.9) return { fx: "rain", label: "小雨", detail: "light-rain", intensity: 0.50 };
        if (precip !== null && precip > 0 && precip < 0.2) return { fx: "rain", label: "毛毛雨", detail: "drizzle-light", intensity: 0.18 };
        return { fx: "rain", label: "微雨", detail: "drizzle-moderate", intensity: 0.34 };
      }
      if (precip !== null && precip > 0 && precip < 0.2) return { fx: "rain", label: "毛毛雨", detail: "drizzle-light", intensity: 0.18 };
      if (precip !== null && precip >= 0.2 && precip < 0.55) return { fx: "rain", label: "微雨", detail: "drizzle-moderate", intensity: 0.34 };
      return { fx: "rain", label: c === 80 ? "小阵雨" : "小雨", detail: "light-rain", intensity: 0.52 };
    }
    if (c === 48) return { fx: "cloudy", label: "冻雾", detail: "rime-fog", intensity: 0.92 };
    if (c === 45 || (visM !== null && visM < 1500)) {
      if (tempC !== null && tempC <= 0 && (visM === null || visM < 900)) return { fx: "cloudy", label: "冻雾", detail: "rime-fog", intensity: 0.92 };
      if (visM !== null && visM < 500) return { fx: "cloudy", label: "浓雾", detail: "fog-dense", intensity: 0.98 };
      if (visM !== null && visM >= 1500) return { fx: "cloudy", label: "淡雾", detail: "fog-light", intensity: 0.36 };
      return { fx: "cloudy", label: "薄雾", detail: "fog-moderate", intensity: 0.68 };
    }
    if (visM !== null && visM < 4500 && (hum === null || hum >= 76)) return { fx: "cloudy", label: "淡雾", detail: "fog-light", intensity: 0.36 };
    if (c === 3) return { fx: "cloudy", label: "阴天", detail: "overcast", intensity: 0.68 };
    if (c === 2) return { fx: "cloudy", label: "多云", detail: "partly-cloudy", intensity: 0.42 };
    if (c === 1) return { fx: "clear", label: "晴间少云", detail: "few-clouds", intensity: 0.18 };
    return { fx: "clear", label: "晴朗", detail: "clear", intensity: 0 };
  }

  function getCachedGpsCoords() {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(GPS_CACHE_KEY) || "null");
      if (parsed && typeof parsed.lat === "number" && typeof parsed.lon === "number" && Date.now() - parsed.ts < 30 * 60 * 1000) {
        return parsed;
      }
    } catch {}
    return null;
  }

  async function isGpsPermissionAlreadyGranted() {
    try {
      if (!navigator.permissions || typeof navigator.permissions.query !== "function") return false;
      const st = await navigator.permissions.query({ name: "geolocation" });
      return st && st.state === "granted";
    } catch {
      return false;
    }
  }

  function requestBrowserGpsCoords(forceFresh = false) {
    if (!forceFresh) {
      const cached = getCachedGpsCoords();
      if (cached) return Promise.resolve(cached);
    }
    if (!navigator.geolocation) return Promise.resolve(null);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: Math.round(pos.coords.latitude * 10000) / 10000,
            lon: Math.round(pos.coords.longitude * 10000) / 10000,
            ts: Date.now()
          };
          try { sessionStorage.setItem(GPS_CACHE_KEY, JSON.stringify(coords)); } catch {}
          resolve(coords);
        },
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 6500, maximumAge: 15 * 60 * 1000 }
      );
    });
  }

  async function fetchClientIpGeoFallback() {
    try {
      const resp = await fetch("https://get.geojs.io/v1/ip/geo.json", {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(3200)
      });
      if (!resp.ok) return null;
      const d = await resp.json();
      const lat = Number(d?.latitude);
      const lon = Number(d?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) return null;
      return {
        lat: Math.round(lat * 10000) / 10000,
        lon: Math.round(lon * 10000) / 10000,
        city: typeof d?.city === "string" && d.city.trim() ? d.city.trim() : ""
      };
    } catch {
      return null;
    }
  }

  function buildWeatherCacheScopeKey(mode) {
    if (mode === "scene") {
      const sid = window.StudyWindowScenes?.getActiveSceneId?.() || "campus_jiangwan";
      return `scene:${sid}`;
    }
    if (mode === "city") {
      return `city:${state.preferences.weatherCity || "上海"}`;
    }
    return mode;
  }

  function readWarmWeatherCache(scopeKey) {
    try {
      const parsed = JSON.parse(localStorage.getItem(WEATHER_SNAP_CACHE_KEY) || "null");
      if (parsed && parsed.scopeKey === scopeKey && parsed.payload && Date.now() - Number(parsed.ts || 0) < WEATHER_SNAP_TTL_MS) {
        return parsed.payload;
      }
    } catch {}
    return null;
  }

  function writeWarmWeatherCache(scopeKey, payload) {
    try {
      localStorage.setItem(WEATHER_SNAP_CACHE_KEY, JSON.stringify({ scopeKey, ts: Date.now(), payload }));
    } catch {}
  }

  function syncWeatherControlsVisibility() {
    const enabled = Boolean(state.preferences.weatherEnabled);
    const mode = VALID_WEATHER_MODES.includes(state.preferences.weatherMode) ? state.preferences.weatherMode : "auto";
    const toggle = $("weather-sync-toggle");
    const modeSel = $("weather-mode-select");
    const citySel = $("weather-city-select");
    const cityWrap = $("window-city-select-wrap");
    const sourceRow = $("weather-source-row");
    const refreshBtn = $("weather-refresh-btn");
    if (toggle) toggle.checked = enabled;
    if (modeSel) modeSel.value = mode;
    document.querySelectorAll("[data-weather-mode]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.weatherMode === mode);
    });
    if (sourceRow) sourceRow.hidden = !enabled;
    const hideCity = !enabled || mode !== "city";
    if (cityWrap) cityWrap.hidden = hideCity;
    if (citySel) {
      citySel.hidden = hideCity;
      if (state.preferences.weatherCity) {
        const match = [...citySel.options].find((o) => o.value.startsWith(`${state.preferences.weatherCity}|`));
        if (match) citySel.value = match.value;
      }
    }
    if (refreshBtn) refreshBtn.hidden = !enabled;
  }

  function markManualWeatherOverride(fx) {
    if (!state.preferences.weatherEnabled) return;
    manualWeatherOverride = true;
    const metaEl = $("weather-sync-meta");
    const names = { clear: "晴朗微风", cloudy: "微阴薄雾", rain: "细雨轻落", snow: "岁寒飞雪" };
    if (metaEl) {
      metaEl.textContent = `手动赏景（${names[fx] || "自选"}）· 点「刷新实景」恢复`;
    }
  }

  async function fetchAndApplyWeather({ forceRefresh = false, silent = true } = {}) {
    const fxEl = $("arch-weather-fx");
    const badge = $("weather-live-badge");
    const metaEl = $("weather-sync-meta");

    if (!state.preferences.weatherEnabled) {
      manualWeatherOverride = false;
      const savedManual = (() => { try { return localStorage.getItem("study-window-weather"); } catch { return ""; } })();
      const nextFx = ["clear", "cloudy", "rain", "snow"].includes(savedManual) ? savedManual : "clear";
      if (fxEl) fxEl.setAttribute("data-weather", nextFx);
      if (badge) badge.textContent = savedManual ? "手动心境天象" : "手动模式";
      if (metaEl) metaEl.textContent = "已关闭自动同步 · 可自由切换窗外晴/雾/雨/雪";
      if (window.StudyAtelier && typeof window.StudyAtelier.onWeatherChanged === "function") {
        window.StudyAtelier.onWeatherChanged(nextFx, {
          manualDisabled: true,
          label: savedManual ? "手动心境天象" : "静默晴光"
        });
      }
      return;
    }

    if (manualWeatherOverride && !forceRefresh) {
      return;
    }
    if (forceRefresh) {
      manualWeatherOverride = false;
    }

    const reqSeq = ++liveWeatherFetchSeq;
    let mode = VALID_WEATHER_MODES.includes(state.preferences.weatherMode) ? state.preferences.weatherMode : "auto";
    let lat = Number(state.preferences.weatherLat) || 31.2304;
    let lon = Number(state.preferences.weatherLon) || 121.4737;
    let city = state.preferences.weatherCity || "上海";
    let usedSilentAutoGps = false;

    const applyResolved = (resolved, { fromWarmCache = false } = {}) => {
      if (reqSeq !== liveWeatherFetchSeq) return;
      if (!fromWarmCache) lastLiveWeatherFetchAt = Date.now();
      const fx = ["clear", "cloudy", "rain", "snow"].includes(resolved.fx) ? resolved.fx : "clear";
      const displayCity = resolved.city || city;
      const tempSuffix = typeof resolved.tempC === "number" ? ` ${Math.round(resolved.tempC)}°C` : "";
      const labelTxt = `${displayCity} · ${resolved.label || "晴朗"}${tempSuffix}`;
      if (fxEl) fxEl.setAttribute("data-weather", fx);
      if (badge) badge.textContent = labelTxt;

      const isValidNum = (v) => v !== null && v !== "" && typeof v !== "boolean" && Number.isFinite(Number(v));
      const resolvedLat = isValidNum(resolved.latitude)
        ? Number(resolved.latitude)
        : isValidNum(resolved.lat)
          ? Number(resolved.lat)
          : lat;
      const resolvedLon = isValidNum(resolved.longitude)
        ? Number(resolved.longitude)
        : isValidNum(resolved.lon)
          ? Number(resolved.lon)
          : lon;

      // Cross-check browser OS timezone vs edge IP timezone to detect cross-region VPN/proxy!
      const browserOffsetSec = -new Date().getTimezoneOffset() * 60;
      const resolvedOffset = isValidNum(resolved.utcOffsetSeconds) ? Number(resolved.utcOffsetSeconds) : null;
      const isEdgeIpSource = resolved.source === "edge-auto" || resolved.source === "client-ip-auto";
      const vpnSuspected = Boolean(
        mode === "auto" &&
        !usedSilentAutoGps &&
        isEdgeIpSource &&
        resolvedOffset !== null &&
        Math.abs(browserOffsetSec - resolvedOffset) > 3600
      );

      const clk = getStudyClockNow();
      const srcNote =
        usedSilentAutoGps || resolved.source === "gps"
          ? "精准定位实景"
          : resolved.source === "scene"
            ? "随窗景地实景"
            : resolved.source === "edge-auto"
              ? "边缘自动定位"
              : resolved.source === "client-ip-auto"
                ? "网络自动定位"
                : resolved.source === "manual"
                  ? "指定城市实景"
                  : "默认城市实景";
      if (metaEl) {
        if (resolved.degraded) {
          metaEl.textContent = `${srcNote} · 气象服务波动，保留静景`;
        } else if (vpnSuspected) {
          metaEl.textContent = `检测到网络出口（${displayCity}）与本机时区不符 · 点「精准定位」校正`;
        } else {
          const extras = [];
          if (typeof resolved.precipitation === "number" && resolved.precipitation >= 0.1) {
            extras.push(`降水 ${resolved.precipitation}mm/h`);
          } else if (typeof resolved.snowfallCm === "number" && resolved.snowfallCm >= 0.05) {
            extras.push(`降雪 ${resolved.snowfallCm}cm/h`);
          }
          if (typeof resolved.visibilityM === "number" && resolved.visibilityM < 4500) {
            extras.push(`能见度 ${resolved.visibilityM >= 1000 ? `${(resolved.visibilityM / 1000).toFixed(1)}km` : `${resolved.visibilityM}m`}`);
          }
          if (typeof resolved.windKmh === "number" && resolved.windKmh >= 18) {
            extras.push(`风 ${resolved.windKmh}km/h`);
          }
          const extraNote = extras.length ? ` · ${extras.join(" · ")}` : "";
          metaEl.textContent = fromWarmCache
            ? `${srcNote} · 正在静默校对实景…`
            : `${srcNote} · ${clk.hhmm} 同步${extraNote} · 20 分刷新`;
        }
      }

      if (window.StudyAstronomy && typeof window.StudyAstronomy.updateGeo === "function") {
        // Update astronomical solar/lunar coordinates for ANY real location globally whenever:
        // (1) user chose gps / city / scene, OR (2) silent GPS succeeded, OR (3) IP timezone matches device OS timezone!
        const shouldSyncAstro = !vpnSuspected;
        if (shouldSyncAstro) {
          window.StudyAstronomy.updateGeo({
            lat: resolvedLat,
            lon: resolvedLon,
            city: displayCity,
            timezone: resolved.timezone || "",
            utcOffsetSeconds: resolvedOffset
          });
        }
        // Re-sync sunrise/sunset circadian phase immediately whenever city or timezone updates!
        if (state.lightMode === "auto") {
          const nextAuto = getAutoTimePhase();
          if (nextAuto !== state.lightPhase) {
            applyAmbientLight("auto", { persist: false, silent: true });
          } else {
            updateAmbientClockReadout();
          }
        } else {
          updateAmbientClockReadout();
        }
      }

      const detailFallback = mapWmoWeather(resolved.weatherCode ?? 0, resolved);
      const telemetry = {
        fx,
        label: labelTxt,
        weatherLabel: resolved.label || detailFallback.label,
        city: displayCity,
        lat: resolvedLat,
        lon: resolvedLon,
        timezone: resolved.timezone || "",
        utcOffsetSeconds: resolvedOffset,
        tempC: typeof resolved.tempC === "number" ? resolved.tempC : null,
        humidity: typeof resolved.humidity === "number" ? resolved.humidity : null,
        windKmh: typeof resolved.windKmh === "number" ? resolved.windKmh : null,
        windGustKmh: typeof resolved.windGustKmh === "number" ? resolved.windGustKmh : null,
        cloudCover: typeof resolved.cloudCover === "number" ? resolved.cloudCover : null,
        precipitation: typeof resolved.precipitation === "number" ? resolved.precipitation : null,
        rainMm: typeof resolved.rainMm === "number" ? resolved.rainMm : null,
        snowfallCm: typeof resolved.snowfallCm === "number" ? resolved.snowfallCm : null,
        visibilityM: typeof resolved.visibilityM === "number" ? resolved.visibilityM : null,
        weatherCode: isValidNum(resolved.weatherCode) ? Number(resolved.weatherCode) : 0,
        detail: typeof resolved.detail === "string" && resolved.detail ? resolved.detail : detailFallback.detail,
        intensity: isValidNum(resolved.intensity) ? Number(resolved.intensity) : detailFallback.intensity,
        source: usedSilentAutoGps ? "gps" : resolved.source || mode,
        mode,
        vpnSuspected,
        degraded: Boolean(resolved.degraded)
      };
      lastResolvedWeather = telemetry;
      if (!fromWarmCache && !resolved.degraded) {
        writeWarmWeatherCache(cacheScopeKey, { ...resolved, city: displayCity, latitude: resolvedLat, longitude: resolvedLon });
      }

      if (window.StudyAtelier && typeof window.StudyAtelier.onWeatherChanged === "function") {
        window.StudyAtelier.onWeatherChanged(fx, telemetry);
      }
      if (!silent && !fromWarmCache) {
        showToast(`窗外已同步「${labelTxt}」✦`, 1900);
      }
    };

    const cacheScopeKey = buildWeatherCacheScopeKey(mode);
    // Warm-cache hydration: paint last-known real weather on frame 1 (zero flash from clear -> rain!)
    if (!forceRefresh) {
      const warm = readWarmWeatherCache(cacheScopeKey);
      if (warm) {
        applyResolved(warm, { fromWarmCache: true });
      }
    }

    if (badge && (!lastResolvedWeather || forceRefresh)) {
      badge.textContent =
        mode === "auto"
          ? "自动感知中…"
          : mode === "gps"
            ? "定位获取中…"
            : mode === "scene"
              ? "窗景气象同步中…"
              : `${city} · 获取中…`;
    }

    const params = new URLSearchParams();
    if (forceRefresh) params.set("refresh", "1");

    if (mode === "scene") {
      const activeScene = window.StudyWindowScenes?.getActiveScene?.();
      const sGeo = activeScene?.geo || { lat: 31.336, lon: 121.503, city: "上海" };
      lat = Number(sGeo.lat) || 31.336;
      lon = Number(sGeo.lon) || 121.503;
      city = sGeo.city || activeScene?.shortName || "上海";
      params.set("mode", "scene");
      params.set("lat", String(lat));
      params.set("lon", String(lon));
      params.set("city", city);
    } else if (mode === "gps") {
      const gps = await requestBrowserGpsCoords(forceRefresh);
      if (reqSeq !== liveWeatherFetchSeq) return;
      if (gps) {
        lat = gps.lat;
        lon = gps.lon;
        params.set("mode", "gps");
        params.set("lat", String(lat));
        params.set("lon", String(lon));
      } else {
        mode = "auto";
        params.set("mode", "auto");
        if (!silent) showToast("未获取浏览器定位权限，已自动回退为无弹窗城市感知", 2200);
      }
    } else if (mode === "city") {
      params.set("mode", "city");
      params.set("lat", String(lat));
      params.set("lon", String(lon));
      params.set("city", city);
    } else {
      // Auto mode: if browser geolocation permission was ALREADY granted previously, silently use true GPS (0 popups, VPN-immune!)
      const granted = await isGpsPermissionAlreadyGranted();
      if (reqSeq !== liveWeatherFetchSeq) return;
      if (granted) {
        const gps = await requestBrowserGpsCoords(forceRefresh);
        if (reqSeq !== liveWeatherFetchSeq) return;
        if (gps) {
          usedSilentAutoGps = true;
          lat = gps.lat;
          lon = gps.lon;
          params.set("mode", "gps");
          params.set("lat", String(lat));
          params.set("lon", String(lon));
        } else {
          params.set("mode", "auto");
        }
      } else {
        params.set("mode", "auto");
      }
    }

    // Primary path: Authenticated Cloudflare Worker Edge Auto-Location + Dual-Provider Weather Proxy
    let edgeRes = await apiFetch(`/live-weather?${params.toString()}`);
    if (reqSeq !== liveWeatherFetchSeq) return;

    // Off-edge / Localhost fallback: if Worker has no request.cf header, probe lightweight client IP geo so local preview also auto-locates!
    if (
      mode === "auto" &&
      !usedSilentAutoGps &&
      edgeRes.ok &&
      edgeRes.data &&
      edgeRes.data.source === "default-fallback"
    ) {
      const ipGeo = await fetchClientIpGeoFallback();
      if (reqSeq !== liveWeatherFetchSeq) return;
      if (ipGeo) {
        lat = ipGeo.lat;
        lon = ipGeo.lon;
        if (ipGeo.city) city = ipGeo.city;
        const retryParams = new URLSearchParams();
        retryParams.set("mode", "auto");
        retryParams.set("lat", String(lat));
        retryParams.set("lon", String(lon));
        if (ipGeo.city) retryParams.set("city", ipGeo.city);
        if (forceRefresh) retryParams.set("refresh", "1");
        const retryRes = await apiFetch(`/live-weather?${retryParams.toString()}`);
        if (reqSeq !== liveWeatherFetchSeq) return;
        if (retryRes.ok && retryRes.data && retryRes.data.ok) {
          edgeRes = retryRes;
        }
      }
    }

    const sceneUnrecognizedByOldWorker = mode === "scene" && edgeRes.ok && edgeRes.data && edgeRes.data.source !== "scene";
    if (edgeRes.ok && edgeRes.data && edgeRes.data.ok && !edgeRes.data.degraded && !sceneUnrecognizedByOldWorker) {
      applyResolved(edgeRes.data);
      return;
    }

    const isValidGeoNum = (v) => v !== null && v !== "" && typeof v !== "boolean" && Number.isFinite(Number(v));
    // Never swallow degraded Worker responses! Carry over resolved coordinates/city (unless scene mode fell back from an older Worker)
    if (edgeRes.ok && edgeRes.data && !sceneUnrecognizedByOldWorker) {
      if (isValidGeoNum(edgeRes.data.latitude)) lat = Number(edgeRes.data.latitude);
      if (isValidGeoNum(edgeRes.data.longitude)) lon = Number(edgeRes.data.longitude);
      if (typeof edgeRes.data.city === "string" && edgeRes.data.city.trim()) city = edgeRes.data.city.trim();
    }

    try {
      const directUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,cloud_cover,precipitation,rain,showers,snowfall,visibility,is_day&timezone=auto`;
      const resp = await fetch(directUrl, { signal: AbortSignal.timeout(6000) });
      if (!resp.ok) throw new Error("weather fetch failed");
      const json = await resp.json();
      if (reqSeq !== liveWeatherFetchSeq) return;
      const cur = json?.current || {};
      const code = Number(cur.weather_code ?? 0);
      const tempC = typeof cur.temperature_2m === "number" ? Math.round(cur.temperature_2m) : null;
      const humidity = typeof cur.relative_humidity_2m === "number" ? Math.round(cur.relative_humidity_2m) : null;
      const windKmh = typeof cur.wind_speed_10m === "number" ? Math.round(cur.wind_speed_10m) : null;
      const windGustKmh = typeof cur.wind_gusts_10m === "number" ? Math.round(cur.wind_gusts_10m) : null;
      const cloudCover = typeof cur.cloud_cover === "number" ? Math.round(cur.cloud_cover) : null;
      const precipitation = typeof cur.precipitation === "number" ? Math.round(cur.precipitation * 100) / 100 : null;
      const rainMm = typeof cur.rain === "number" ? Math.round(cur.rain * 100) / 100 : null;
      const showersMm = typeof cur.showers === "number" ? Math.round(cur.showers * 100) / 100 : null;
      const snowfallCm = typeof cur.snowfall === "number" ? Math.round(cur.snowfall * 100) / 100 : null;
      const visibilityM = typeof cur.visibility === "number" ? Math.round(cur.visibility) : null;
      const mapped = mapWmoWeather(code, {
        precipitation,
        rain: rainMm,
        showers: showersMm,
        snowfall: snowfallCm,
        visibilityM,
        humidity,
        windKmh,
        tempC,
        cloudCover
      });
      applyResolved({
        fx: mapped.fx,
        label: mapped.label,
        detail: mapped.detail,
        intensity: mapped.intensity,
        weatherCode: code,
        city,
        latitude: lat,
        longitude: lon,
        timezone: typeof json?.timezone === "string" ? json.timezone : "",
        utcOffsetSeconds: isValidGeoNum(json?.utc_offset_seconds) ? Number(json.utc_offset_seconds) : null,
        tempC,
        humidity,
        windKmh,
        windGustKmh,
        cloudCover,
        precipitation,
        rainMm,
        showersMm,
        snowfallCm,
        visibilityM,
        isDay: typeof cur.is_day === "number" ? cur.is_day : null,
        source: usedSilentAutoGps || mode === "gps" ? "gps" : mode === "scene" ? "scene" : edgeRes.data?.source || "manual",
        degraded: false
      });
    } catch {
      if (reqSeq !== liveWeatherFetchSeq) return;
      if (edgeRes.ok && edgeRes.data && edgeRes.data.ok) {
        applyResolved(edgeRes.data);
      } else {
        if (badge) badge.textContent = `${city} · 静默晴光`;
        if (metaEl) metaEl.textContent = "暂时无法连接气象服务，已静默保持当前窗景";
      }
    }
  }

  function startLiveWeatherPolling() {
    if (liveWeatherTimer) window.clearInterval(liveWeatherTimer);
    liveWeatherTimer = window.setInterval(() => {
      if (!state.authenticated || document.hidden || !state.preferences.weatherEnabled || manualWeatherOverride) return;
      fetchAndApplyWeather({ forceRefresh: false, silent: true });
    }, LIVE_WEATHER_POLL_MS);
  }

  document.addEventListener("visibilitychange", () => {
    if (!state.authenticated || document.hidden || !state.preferences.weatherEnabled || manualWeatherOverride) return;
    if (!lastLiveWeatherFetchAt || Date.now() - lastLiveWeatherFetchAt >= LIVE_WEATHER_WAKE_STALE_MS) {
      fetchAndApplyWeather({ forceRefresh: false, silent: true });
    }
  });

  window.addEventListener("online", () => {
    if (!state.authenticated || !state.preferences.weatherEnabled || manualWeatherOverride) return;
    fetchAndApplyWeather({ forceRefresh: true, silent: true });
  });

  function syncWeatherFromPreferences() {
    syncWeatherControlsVisibility();
    fetchAndApplyWeather({ forceRefresh: false, silent: true });
    startLiveWeatherPolling();
  }

  /* 6. One-Click macOS Silk × Xuan-Paper Privacy Veil (防窥宣纸帘幕 · ⌘. / Double Esc) */
  let privacyClockTimer = null;
  let privacyCloseTimer = null;
  let privacyVeilOpen = false;
  let privacyPointerRaf = 0;

  function updatePrivacyVeilLiveInfo() {
    const nowInfo = getStudyClockNow();
    const [hh = "14", mm = "00"] = String(nowInfo.hhmm || "14:00").split(":");
    const hhEl = $("privacy-clock-hh");
    const mmEl = $("privacy-clock-mm");
    if (hhEl) hhEl.textContent = hh;
    if (mmEl) mmEl.textContent = mm;
    if (!hhEl && $("privacy-veil-clock")) {
      $("privacy-veil-clock").textContent = nowInfo.hhmm;
    }

    const dateEl = $("privacy-veil-date");
    if (dateEl) {
      const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
      const d = new Date(Date.UTC(nowInfo.year, (nowInfo.month || 1) - 1, nowInfo.day || 1));
      const wk = weekdays[d.getUTCDay()] || "";
      dateEl.textContent = `${nowInfo.month}月${nowInfo.day}日 ${wk}`.trim();
    }

    const lunarEl = $("privacy-veil-lunar");
    if (lunarEl) {
      const solarText = $("solar-prop-text")?.textContent?.trim();
      const phaseLabels = {
        morning: "晨光初照",
        afternoon: "午后暖阳",
        dusk: "日暮归案",
        night: "深夜台灯"
      };
      const phase = document.body.getAttribute("data-time-phase") || "afternoon";
      lunarEl.textContent = solarText || phaseLabels[phase] || "岁时静好";
    }

    const weatherEl = $("privacy-veil-weather");
    const weatherDot = $("privacy-veil-weather-dot");
    if (weatherEl) {
      const wLabel = ($("weather-live-badge") || $("weather-status-label"))?.textContent?.trim() || "";
      const hasWeather = Boolean(wLabel && !/同步|定位|感知中|未开启|刷新中|加载/.test(wLabel));
      weatherEl.hidden = !hasWeather;
      if (weatherDot) weatherDot.hidden = !hasWeather;
      if (hasWeather) weatherEl.textContent = wLabel.replace(/\s*·\s*/g, " ");
    }
  }

  function onPrivacyVeilPointerMove(ev) {
    if (!privacyVeilOpen || privacyPointerRaf) return;
    const x = ev.clientX;
    const y = ev.clientY;
    privacyPointerRaf = window.requestAnimationFrame(() => {
      privacyPointerRaf = 0;
      const veil = $("privacy-veil");
      if (!veil || !privacyVeilOpen) return;
      veil.style.setProperty("--veil-mx", `${Math.round(x)}px`);
      veil.style.setProperty("--veil-my", `${Math.round(y)}px`);
    });
  }

  function togglePrivacyVeil(forceState) {
    const veil = $("privacy-veil");
    if (!veil) return;
    const nextOpen = typeof forceState === "boolean" ? forceState : !privacyVeilOpen;

    if (privacyCloseTimer) {
      window.clearTimeout(privacyCloseTimer);
      privacyCloseTimer = null;
    }

    if (nextOpen) {
      privacyVeilOpen = true;
      window.StudyDiary?.wipeSessionSecrets?.({ clearDrafts: false, reason: "veil" });
      veil.classList.remove("is-closing");
      veil.hidden = false;
      updatePrivacyVeilLiveInfo();
      renderDailyWisdom();
      window.StudySeal?.refreshAll?.(veil);
      document.body.classList.add("is-privacy-veil-open");

      // Trigger silky macOS curtain drop transition on the next animation frame
      window.requestAnimationFrame(() => {
        if (!privacyVeilOpen) return;
        veil.classList.add("is-open");
      });

      window.clearInterval(privacyClockTimer);
      privacyClockTimer = window.setInterval(updatePrivacyVeilLiveInfo, 15000);
      veil.addEventListener("pointermove", onPrivacyVeilPointerMove, { passive: true });
    } else {
      if (!privacyVeilOpen && veil.hidden) return;
      privacyVeilOpen = false;
      document.body.classList.remove("is-privacy-veil-open");
      veil.removeEventListener("pointermove", onPrivacyVeilPointerMove);
      if (privacyPointerRaf) {
        window.cancelAnimationFrame(privacyPointerRaf);
        privacyPointerRaf = 0;
      }
      window.clearInterval(privacyClockTimer);
      privacyClockTimer = null;

      veil.classList.remove("is-open");
      veil.classList.add("is-closing");
      const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      privacyCloseTimer = window.setTimeout(() => {
        privacyCloseTimer = null;
        if (!privacyVeilOpen) {
          veil.classList.remove("is-closing");
          veil.hidden = true;
        }
      }, reduced ? 120 : 280);
    }
  }

  /* 7. Bidirectional [[Wiki-Links]] & Backlinks */
  function hideWikiLinkMenu() {
    const menu = $("wikilink-menu");
    if (menu) menu.hidden = true;
    state.wikilinkTarget = null;
    state.wikilinkItems = [];
  }

  function buildWikiLinkCandidates(query) {
    const q = String(query || "").trim().toLowerCase();
    const list = [];
    for (const ins of state.insights) {
      if (!q || ins.title.toLowerCase().includes(q)) {
        list.push({ type: "原则卡", label: ins.title, sub: CATEGORY_LABELS[ins.category] || "原则" });
      }
    }
    for (const e of state.entries) {
      const title = e.bookMeta?.bookTitle ? `《${e.bookMeta.bookTitle}》` : e.title;
      if (title && (!q || title.toLowerCase().includes(q) || e.entryDate.includes(q))) {
        list.push({ type: e.bookMeta?.bookTitle ? "书架" : "手札", label: title, sub: e.entryDate });
      }
    }
    return list.slice(0, 8);
  }

  function handleWikiLinkCheck(textarea, gridIdx) {
    const pos = textarea.selectionStart;
    const before = textarea.value.slice(0, pos);
    const match = before.match(/\[\[([^\[\]\n]{0,40})$/);
    if (!match) {
      hideWikiLinkMenu();
      return;
    }
    const items = buildWikiLinkCandidates(match[1]);
    if (!items.length) {
      hideWikiLinkMenu();
      return;
    }
    state.wikilinkTarget = { textarea, gridIdx, tokenStart: pos - match[0].length, tokenEnd: pos };
    state.wikilinkItems = items;
    state.wikilinkIndex = 0;

    const menu = $("wikilink-menu");
    menu.innerHTML = "";
    items.forEach((item, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `slash-item${i === 0 ? " is-selected" : ""}`;
      btn.innerHTML = `<strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(item.label)}</strong><span>${escapeHtml(item.type)}</span>`;
      btn.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        applyWikiLink(item);
      });
      menu.appendChild(btn);
    });
    menu.hidden = false;
    const estH = Math.min(250, items.length * 38 + 18);
    positionFloatingTextMenu(menu, textarea, pos, 286, estH);
  }

  function handleWikiLinkKeydown(ev, textarea, gridIdx) {
    if (!state.wikilinkTarget || $("wikilink-menu").hidden) return false;
    const items = state.wikilinkItems;
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      state.wikilinkIndex = (state.wikilinkIndex + 1) % items.length;
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      state.wikilinkIndex = (state.wikilinkIndex - 1 + items.length) % items.length;
    } else if (ev.key === "Enter" || ev.key === "Tab") {
      ev.preventDefault();
      applyWikiLink(items[state.wikilinkIndex]);
      return true;
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      hideWikiLinkMenu();
      return true;
    } else {
      return false;
    }
    $("wikilink-menu").querySelectorAll(".slash-item").forEach((el, i) => {
      el.classList.toggle("is-selected", i === state.wikilinkIndex);
    });
    return true;
  }

  function applyWikiLink(item) {
    if (!state.wikilinkTarget || !item) return;
    const { textarea, gridIdx, tokenStart, tokenEnd } = state.wikilinkTarget;
    const val = textarea.value;
    const insertText = `[[${item.label}]]`;
    textarea.value = val.slice(0, tokenStart) + insertText + val.slice(tokenEnd);
    const nextPos = tokenStart + insertText.length;
    textarea.setSelectionRange(nextPos, nextPos);
    state.editor.grids[gridIdx].content = textarea.value;
    autoResizeTextarea(textarea);
    setDirtyState(true);
    updateWordStat();
    hideWikiLinkMenu();
    textarea.focus();
  }

  function navigateWikiLink(label) {
    const clean = String(label || "").trim();
    if (!clean) return;
    const ins =
      state.insights.find((x) => x.title === clean) ||
      state.insights.find((x) => (x.title || "").includes(clean));
    if (ins) {
      closeModal("entry-modal");
      openInsightModal(ins);
      return;
    }

    const strippedBook = clean.replace(/^[《「]|[》」]$/g, "");
    const books = buildGroupedBooks();
    const bk =
      books.find((b) => b.bookTitle === strippedBook) ||
      books.find((b) => b.bookTitle && b.bookTitle.includes(strippedBook));
    if (bk) {
      closeModal("entry-modal");
      openBookDossier(bk.key, false);
      return;
    }

    const entry =
      state.entries.find(
        (e) =>
          e.title === clean ||
          (e.bookMeta?.bookTitle && (`《${e.bookMeta.bookTitle}》` === clean || e.bookMeta.bookTitle === clean)) ||
          e.entryDate === clean
      ) || state.entries.find((e) => (e.title || "").includes(clean));
    if (entry) {
      openEntryModal([entry], 0);
      return;
    }

    const diaries = window.StudyDiary?.getDiaries?.() || [];
    const resolveD = (d) => window.StudyDiary?.resolveDiaryForDisplay?.(d) || d;
    const isUnlocked = (d, r) => !d.isLocked || r.isTemporarilyUnlocked;
    const dia =
      diaries.find((d) => {
        const r = resolveD(d);
        return isUnlocked(d, r) && (r.title === clean || d.diaryDate === clean);
      }) ||
      diaries.find((d) => {
        const r = resolveD(d);
        return isUnlocked(d, r) && (r.title || "").includes(clean);
      });
    if (dia) {
      closeModal("entry-modal");
      switchView("diary");
      window.StudyDiary?.loadDiaryIntoEditor?.(dia);
      return;
    }

    showToast(`未找到「${clean}」对应卡片、藏书、手札或日记`, 1800);
  }

  function entryFullText(entry) {
    return `${entry.title || ""} ${(entry.grids || []).map((g) => g.content || "").join(" ")}`;
  }

  function findBacklinksForInsight(ins) {
    if (!ins || !ins.title) return [];
    const token = `[[${ins.title}]]`;
    return state.entries.filter((e) => e.id === ins.sourceEntryId || entryFullText(e).includes(token));
  }

  function findBacklinksForEntry(entry) {
    if (!entry) return [];
    const targets = [];
    if (entry.title) targets.push(`[[${entry.title}]]`);
    if (entry.bookMeta?.bookTitle) targets.push(`[[《${entry.bookMeta.bookTitle}》]]`);
    if (!targets.length) return [];
    return state.entries.filter((other) => {
      if (other.id === entry.id) return false;
      const hay = entryFullText(other);
      return targets.some((t) => hay.includes(t));
    });
  }

  /* 8. Time Capsule Wax-Sealed Letters (时光慢递) */
  function renderCapsulesPanel() {
    const grid = $("capsules-grid");
    if (!grid) return;
    const list = state.capsules || [];
    if (!list.length) {
      grid.innerHTML = '<div class="empty-state"><p>尚未封缄慢递信件。点击右上角「+ 封缄一封新信」，写给 30 天或一年后的自己吧。</p></div>';
      return;
    }
    const today = getTodayStr();
    grid.innerHTML = "";
    list.forEach((cap) => {
      const card = document.createElement("article");
      const statusCls = cap.isLocked ? "is-locked" : cap.openedAt ? "is-ready is-opened" : "is-ready";
      card.className = `capsule-card ${statusCls}`;

      const daysLeft = Math.max(
        0,
        Math.round((utcDayStamp(cap.unlockDate) - utcDayStamp(today)) / 86400000)
      );
      const sealChar = cap.isLocked ? "封" : cap.openedAt ? "阅" : "启";
      const previewText = cap.isLocked
        ? `已由服务端朱砂火漆锁存，距离 ${cap.unlockDate} 启封还剩 ${daysLeft} 天。`
        : cap.openedAt
        ? (cap.body || "").slice(0, 90) + ((cap.body || "").length > 90 ? "…" : "")
        : "约定日期已至，点击轻揭朱砂火漆，阅读来自过去自己的一封信。";

      card.innerHTML = `
        <div class="wax-seal-medallion" aria-hidden="true">${sealChar}</div>
        <h4 class="capsule-title">${escapeHtml(cap.title)}</h4>
        <div class="capsule-dates">封缄于 ${escapeHtml(cap.sealedAt)} · 启封日 ${escapeHtml(cap.unlockDate)}</div>
        <p class="capsule-preview">${escapeHtml(previewText)}</p>
        <div class="review-card-foot">
          <span>${cap.isLocked ? `火漆封缄中 · 余 ${daysLeft} 天` : cap.openedAt ? "已拆封收藏" : "✦ 今日可启封"}</span>
          <button class="text-btn" type="button" data-del-capsule="${escapeHtml(cap.id)}" style="color:var(--muted);">移除</button>
        </div>
      `;

      card.addEventListener("click", (ev) => {
        if (ev.target.closest?.("[data-del-capsule]")) return;
        if (cap.isLocked) {
          showToast(`此信将于 ${cap.unlockDate} 启封（还剩 ${daysLeft} 天），请耐心等待时间发酵 ✦`, 2200);
          return;
        }
        openCapsuleReader(cap);
      });

      const delBtn = card.querySelector("[data-del-capsule]");
      delBtn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        if (delBtn.disabled) return;
        if (!window.confirm(`确定要移除时光慢递「${cap.title || "致未来的信"}」吗？删除后无法恢复。`)) return;
        delBtn.disabled = true;
        try {
          const res = await apiFetch(`/capsules/${encodeURIComponent(cap.id)}`, { method: "DELETE" });
          if (res.ok) {
            state.capsules = state.capsules.filter((c) => c.id !== cap.id);
            try {
              const rawReplies = localStorage.getItem("study-capsule-replies-v1");
              if (rawReplies) {
                const replyMap = JSON.parse(rawReplies);
                if (replyMap && typeof replyMap === "object" && cap.id in replyMap) {
                  delete replyMap[cap.id];
                  localStorage.setItem("study-capsule-replies-v1", JSON.stringify(replyMap));
                }
              }
            } catch {}
            renderCapsulesPanel();
            checkGentleCallouts();
            showToast("已移除该封慢递", 1300);
          } else {
            showToast(res.data?.error || "移除慢递失败，请稍后重试", 2000);
          }
        } finally {
          delBtn.disabled = false;
        }
      });

      grid.appendChild(card);
    });
  }

  function openCapsuleComposer() {
    $("capsule-modal-kicker").textContent = "TIME CAPSULE · 时光慢递";
    $("capsule-modal-title").textContent = "封缄一封给未来的信";
    $("capsule-form").hidden = false;
    $("capsule-reader-view").hidden = true;
    $("capsule-title-input").value = "";
    $("capsule-body-input").value = "";
    $("capsule-date-input").value = addDays(getTodayStr(), 30);
    const gcalCapWrap = $("capsule-gcal-wrap");
    if (gcalCapWrap) gcalCapWrap.hidden = !Boolean(window.StudyGoogle?.isConnected?.());
    openModal("capsule-modal");
  }

  async function openCapsuleReader(cap) {
    const wasNewlyOpened = !cap.openedAt;
    let resolved = cap;
    if (!cap.openedAt) {
      const res = await apiFetch(`/capsules/${encodeURIComponent(cap.id)}/open`, { method: "POST" });
      if (res.ok && res.data?.capsule) {
        resolved = res.data.capsule;
        const idx = state.capsules.findIndex((c) => c.id === resolved.id);
        if (idx >= 0) state.capsules[idx] = resolved;
        renderCapsulesPanel();
        checkGentleCallouts();
      }
    }
    $("capsule-modal-kicker").textContent = `封缄于 ${resolved.sealedAt} · 启封于 ${resolved.unlockDate}`;
    $("capsule-modal-title").textContent = resolved.title || "致未来自己的一封信";
    $("capsule-form").hidden = true;
    const reader = $("capsule-reader-view");
    reader.hidden = false;
    reader.innerHTML = `<div class="capsule-letter-paper">${escapeHtml(resolved.body || "")}</div>`;
    if (window.StudyCraft && typeof window.StudyCraft.enhanceCapsuleReader === "function") {
      window.StudyCraft.enhanceCapsuleReader(resolved, reader, wasNewlyOpened);
    }
    openModal("capsule-modal");
  }

  /* 9. DOI / arXiv / ISBN Auto Metadata Lookup */
  async function handleMetadataLookupClick() {
    const input = $("metadata-lookup-input");
    const btn = $("metadata-lookup-btn");
    const q = (input?.value || "").trim();
    if (!q) {
      showToast("请先粘贴 DOI、arXiv 编号或 ISBN");
      input?.focus();
      return;
    }
    btn.disabled = true;
    btn.textContent = "抓取中…";
    try {
      let m = null;
      let sourceType = "DOI";
      const res = await apiFetch(`/metadata?q=${encodeURIComponent(q)}`);
      if (res.ok && res.data?.meta) {
        m = res.data.meta;
        sourceType = res.data.sourceType || "META";
      } else if (window.StudyAtelier && typeof window.StudyAtelier.fetchPublicMetadataFallback === "function") {
        const fb = await window.StudyAtelier.fetchPublicMetadataFallback(q);
        if (fb && fb.meta) {
          m = fb.meta;
          sourceType = fb.sourceType || "WEB";
        }
      }
      if (!m) {
        showToast(res.data?.error || "未检索到对应文献/书目信息");
        return;
      }
      if (!state.editor.bookMeta) {
        state.editor.bookMeta = { bookTitle: "", author: "", status: "reading", rating: 0, progress: "", quote: "" };
      }
      if (m.bookTitle) state.editor.bookMeta.bookTitle = m.bookTitle;
      if (m.author) state.editor.bookMeta.author = m.author;
      if (m.progress) state.editor.bookMeta.progress = m.progress;
      if (m.quote && !state.editor.bookMeta.quote) state.editor.bookMeta.quote = m.quote;
      if (!state.editor.title && m.bookTitle) state.editor.title = `${m.bookTitle.slice(0, 36)} · 精读心得`;
      setDirtyState(true);
      renderTodayWorkspace();
      window.dispatchEvent(new CustomEvent("study:metadata-resolved", { detail: { ...m, query: q, sourceType } }));
      showToast(`已自动填好 ${String(sourceType).toUpperCase()} 元数据 ✦`, 1800);
    } catch {
      showToast("元数据抓取失败，请检查网络");
    } finally {
      btn.disabled = false;
      btn.textContent = "自动抓取元数据";
    }
  }

  /* 10. Voice Whisper Capture (Web Speech API) */
  let speechRec = null;

  function toggleVoiceCapture() {
    const btn = $("voice-capture-btn");
    const label = $("voice-capture-label");
    const SpeechApi = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechApi) {
      showToast("当前浏览器暂不支持原生语音识别（推荐使用 Chrome / Edge / Safari）", 2400);
      return;
    }
    if (speechRec) {
      try { speechRec.stop(); } catch {}
      speechRec = null;
      btn?.classList.remove("is-listening");
      if (label) label.textContent = "语音低语";
      return;
    }
    const rec = new SpeechApi();
    rec.lang = "zh-CN";
    rec.continuous = true;
    rec.interimResults = false;
    rec.onstart = () => {
      btn?.classList.add("is-listening");
      if (label) label.textContent = "聆听中…点此停止";
    };
    rec.onresult = (ev) => {
      let transcript = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) transcript += ev.results[i][0].transcript;
      }
      if (transcript.trim()) {
        const ta = $("quick-text-input");
        ta.value = ta.value ? `${ta.value} ${transcript.trim()}` : transcript.trim();
      }
    };
    rec.onerror = () => {
      showToast("语音监听已结束或麦克风未授权", 1800);
    };
    rec.onend = () => {
      speechRec = null;
      btn?.classList.remove("is-listening");
      if (label) label.textContent = "语音低语";
    };
    speechRec = rec;
    try { rec.start(); } catch {}
  }

  /* 11. Mood × Habit Correlation Compass (习惯 × 心境相关性罗盘) */
  function renderCorrelationCompass() {
    const container = $("correlation-compass-list");
    if (!container) return;
    const activeHabits = getActiveHabits();
    const rated = state.entries.filter((e) => e.mood > 0 || e.energy > 0);
    if (rated.length < 3 || !activeHabits.length) {
      container.innerHTML = '<div style="font-size:0.84rem;color:var(--muted);font-family:var(--font-serif);">记录至少 3 篇带有心情与精力评分的手札后，这里会自动呈现每项日课对你状态的真实抬升幅度。</div>';
      return;
    }

    const rows = activeHabits.map((h) => {
      const doneDates = new Set(state.habitLogs.filter((l) => l.habitId === h.id && l.completed).map((l) => l.logDate));
      const moodWith = rated.filter((e) => e.mood > 0 && doneDates.has(e.entryDate));
      const moodWithout = rated.filter((e) => e.mood > 0 && !doneDates.has(e.entryDate));
      const enWith = rated.filter((e) => e.energy > 0 && doneDates.has(e.entryDate));
      const enWithout = rated.filter((e) => e.energy > 0 && !doneDates.has(e.entryDate));
      const avg = (arr, k) => (arr.length ? arr.reduce((s, x) => s + x[k], 0) / arr.length : null);
      // Enforce minimum sample guard (>=2 stamped AND >=2 unstamped) to prevent noisy small-sample swings
      const moodDelta = moodWith.length >= 2 && moodWithout.length >= 2 ? avg(moodWith, "mood") - avg(moodWithout, "mood") : null;
      const energyDelta = enWith.length >= 2 && enWithout.length >= 2 ? avg(enWith, "energy") - avg(enWithout, "energy") : null;
      const withMoodAvg = avg(moodWith, "mood");
      return { habit: h, moodDelta, energyDelta, withMoodAvg, sample: moodWith.length };
    });

    rows.sort((a, b) => (b.moodDelta ?? -9) - (a.moodDelta ?? -9));
    container.innerHTML = rows
      .map((r) => {
        const fmt = (val, unit) => {
          if (val === null) return "";
          const sign = val >= 0 ? "+" : "";
          const cls = val > 0.05 ? "is-up" : val < -0.05 ? "is-down" : "";
          return `<span class="corr-pill ${cls}">${sign}${val.toFixed(1)} ${unit}</span>`;
        };
        const badges =
          r.moodDelta !== null || r.energyDelta !== null
            ? `${fmt(r.moodDelta, "心情")}${fmt(r.energyDelta, "精力")}`
            : r.withMoodAvg !== null
            ? `<span class="corr-pill">样本积累中 · 已钤 ${r.sample} 次 (均分 ${r.withMoodAvg.toFixed(1)})</span>`
            : '<span class="corr-pill">样本积累中</span>';
        return `
          <div class="corr-row">
            <span class="corr-habit">${escapeHtml(r.habit.name)}</span>
            <span class="corr-badges">${badges}</span>
          </div>
        `;
      })
      .join("");
  }

  /* 12. Sunday Scholar Letter (周日书童来信) */
  async function generateScholarLetter() {
    const btn = $("generate-scholar-letter-btn");
    const box = $("scholar-letter-body");
    if (!btn || !box) return;
    btn.disabled = true;
    btn.textContent = "书童研墨中…";
    try {
      const res = await apiFetch("/scholar-letter", {
        method: "POST",
        body: JSON.stringify({ days: 7, useAi: Boolean(state.preferences.scholarAiEnabled) })
      });
      if (!res.ok || !res.data?.letter) {
        showToast(res.data?.error || "生成书童来信失败");
        return;
      }
      box.textContent = res.data.letter;
      showToast("书童已展信，请慢读 ✦", 1600);
    } catch {
      showToast("网络波动，未能送达来信");
    } finally {
      btn.disabled = false;
      btn.textContent = "重新展信";
    }
  }

  /* 13. Editorial Chronicle Monthly / Annual Printable Booklet (刊印书房月刊/年刊) */
  function openChronicleModal() {
    const sel = $("chronicle-period-select");
    if (!sel) return;
    const months = [...new Set(state.entries.map((e) => e.entryDate.slice(0, 7)))].sort().reverse();
    const years = [...new Set(state.entries.map((e) => e.entryDate.slice(0, 4)))].sort().reverse();
    const curMonth = getTodayStr().slice(0, 7);
    if (!months.includes(curMonth)) months.unshift(curMonth);

    sel.innerHTML = [
      ...months.map((m) => `<option value="month:${m}">${m} · 书房月刊</option>`),
      ...years.map((y) => `<option value="year:${y}">${y} · 年度合刊</option>`)
    ].join("");
    renderChronicleSheet(sel.value);
    openModal("chronicle-modal");
  }

  function renderChronicleSheet(periodKey) {
    const container = $("chronicle-preview-body");
    if (!container) return;
    const [kind, prefix] = String(periodKey || "").split(":");
    const entries = state.entries.filter((e) => e.entryDate.startsWith(prefix));
    const logs = state.habitLogs.filter((l) => l.completed && l.logDate.startsWith(prefix));
    const insights = state.insights.filter((i) => (i.sourceDate || i.createdAt || "").startsWith(prefix));
    const totalWords = entries.reduce((s, e) => s + (e.wordCount || 0), 0);
    const moods = entries.map((e) => e.mood).filter((v) => v > 0);
    const avgMood = moods.length ? (moods.reduce((a, b) => a + b, 0) / moods.length).toFixed(1) : "—";
    const books = entries.filter((e) => e.templateType === "reading" && e.bookMeta?.bookTitle);
    const starred = entries.filter((e) => e.isStarred);
    const highlights = starred.length ? starred : entries.slice(0, 6);

    const periodTitle = kind === "year" ? `${prefix} 年 · 午后书房年刊` : `${prefix} · 午后书房月刊`;

    const chronicleSealHtml = window.StudySeal?.renderSealHtml?.({ size: "md", className: "chronicle-cover-seal" }) || "";

    container.innerHTML = `
      <div class="chronicle-cover">
        <div class="chronicle-cover-kicker">WARM STUDY EDITORIAL CHRONICLE</div>
        <h2>${escapeHtml(periodTitle)}</h2>
        <div class="chronicle-cover-colophon">
          <p>刊印于 ${getTodayStr()} · 致持续向内生长的自己</p>
          ${chronicleSealHtml}
        </div>
      </div>
      <div class="chronicle-kpis">
        <div class="chronicle-kpi"><strong>${entries.length}</strong><span>手札篇数</span></div>
        <div class="chronicle-kpi"><strong>${totalWords.toLocaleString()}</strong><span>沉淀字数</span></div>
        <div class="chronicle-kpi"><strong>${logs.length}</strong><span>日课钤印</span></div>
        <div class="chronicle-kpi"><strong>${avgMood}</strong><span>平均心境</span></div>
      </div>
      ${
        insights.length
          ? `<div class="chronicle-section">
              <h3>一、本期沉淀原则与洞见 (${insights.length})</h3>
              ${insights
                .map(
                  (ins) => `<div class="chronicle-entry"><h4>✦ ${escapeHtml(ins.title)}</h4><p>${escapeHtml(ins.content)}</p></div>`
                )
                .join("")}
            </div>`
          : ""
      }
      ${
        books.length
          ? `<div class="chronicle-section">
              <h3>二、本期书影与摘录 (${books.length})</h3>
              ${books
                .map(
                  (b) => `<div class="chronicle-entry"><h4>《${escapeHtml(b.bookMeta.bookTitle)}》 ${b.bookMeta.author ? `· ${escapeHtml(b.bookMeta.author)}` : ""}</h4>${b.bookMeta.quote ? `<p>“${escapeHtml(b.bookMeta.quote)}”</p>` : ""}</div>`
                )
                .join("")}
            </div>`
          : ""
      }
      <div class="chronicle-section">
        <h3>${books.length || insights.length ? "三、" : "一、"}本期里程碑与手札精选</h3>
        ${
          highlights.length
            ? highlights
                .map((e) => {
                  const snippet = (e.grids || [])
                    .filter((g) => g.content && g.content.trim())
                    .slice(0, 2)
                    .map((g) => `<p><strong>${escapeHtml(g.prompt)}：</strong>${escapeHtml(g.content.trim())}</p>`)
                    .join("");
                  return `<div class="chronicle-entry"><h4>${escapeHtml(e.entryDate)} · ${escapeHtml(e.title || TEMPLATE_META[e.templateType]?.label || "每日手札")}</h4>${snippet}</div>`;
                })
                .join("")
            : '<p style="color:var(--muted);">本期尚无记录。</p>'
        }
      </div>
    `;
  }

  /* ======================== QUICK CAPTURE & ICS REMINDER ======================== */
  function syncQuickCapturePromptOptions() {
    const sel = $("quick-prompt-select");
    if (!sel) return;
    const today = getTodayStr();
    let prompts = [];
    if (state.editor && state.editor.entryDate === today && Array.isArray(state.editor.grids) && state.editor.grids.length) {
      prompts = state.editor.grids.map((g) => String(g.prompt || "").trim()).filter(Boolean);
    } else {
      const todayEntry = state.entries.find((e) => e.entryDate === today && e.templateType === "daily")
        || state.entries.find((e) => e.entryDate === today);
      if (todayEntry && Array.isArray(todayEntry.grids) && todayEntry.grids.length) {
        prompts = todayEntry.grids.map((g) => String(g.prompt || "").trim()).filter(Boolean);
      }
    }
    if (!prompts.length) {
      prompts = TEMPLATE_META.daily.grids.map((g) => g.prompt);
    }
    const prevVal = sel.value;
    const uniquePrompts = [...new Set(prompts)];
    sel.innerHTML = uniquePrompts
      .map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`)
      .join("");
    if (prevVal && uniquePrompts.includes(prevVal)) {
      sel.value = prevVal;
    }
  }

  async function handleQuickCaptureSubmit(event) {
    event.preventDefault();
    const text = $("quick-text-input").value.trim();
    const prompt = $("quick-prompt-select").value;
    const tag = $("quick-tag-input").value.trim();
    if (!text) return;

    const timeLabel = getStudyClockNow().hhmm;
    const today = getTodayStr();

    const submitBtn = event.submitter || $("quick-capture-form")?.querySelector('button[type="submit"]');
    if (submitBtn?.disabled) return;
    if (submitBtn) submitBtn.disabled = true;
    try {
      if (state.isDirty && state.selectedDate === today) {
        await saveCurrentEntry({ silent: true });
      }
      const res = await apiFetch("/entries/quick", {
        method: "POST",
        body: JSON.stringify({ entryDate: today, prompt, timeLabel, text, tag })
      });
      if (!res.ok) {
        showToast(res.data?.error || "速记保存失败");
        return;
      }

      upsertLocalEntry(res.data.entry);
      $("quick-text-input").value = "";
      $("quick-tag-input").value = "";
      closeModal("quick-modal");

      if (state.selectedDate === today) {
        loadDateIntoEditor(today, res.data.entry.id);
      }
      renderAllAuxiliaryViews();
      showToast("⚡ 已写入今日格志 ✓");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  function downloadDailyIcsReminder() {
    const timeVal = $("pref-reminder-time").value || "22:00";
    const [hh, mm] = timeVal.split(":");
    const msg = ($("pref-reminder-message").value || "花三分钟写下今天的反思与微光").replace(/[\r\n]/g, " ");
    const todayCompact = getTodayStr().replace(/-/g, "");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Zhenguo Journal//Daily Reflection//CN",
      "BEGIN:VEVENT",
      `UID:daily-reflection-${Date.now()}@zhenguowang.dpdns.org`,
      `DTSTAMP:${todayCompact}T000000Z`,
      `DTSTART:${todayCompact}T${hh}${mm}00`,
      "DURATION:PT10M",
      "RRULE:FREQ=DAILY",
      "SUMMARY:海洋书房 · 每日反思与打卡",
      `DESCRIPTION:${msg}\\n访问：https://zhenguowang.dpdns.org/journal/`,
      "URL:https://zhenguowang.dpdns.org/journal/",
      "BEGIN:VALARM",
      "TRIGGER:PT0M",
      "ACTION:DISPLAY",
      `DESCRIPTION:${msg}`,
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");

    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "daily-reflection-reminder.ics";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("已下载每日日历提醒 (.ics)，导入手机日历即可每日准时提醒");
  }

  /* ======================== EVENT BINDINGS ======================== */
  function bindEvents() {
    // Auth
    $("login-form").addEventListener("submit", handleLoginSubmit);
    $("toggle-password-btn").addEventListener("click", () => {
      const input = $("login-password");
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      $("toggle-password-btn").textContent = show ? "隐藏" : "显示";
    });
    document.querySelectorAll("[data-logout]").forEach((btn) => btn.addEventListener("click", handleLogout));

    // View switches
    document.querySelectorAll("[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    // Memory Echo & Gentle Callout
    $("echo-refresh-btn").addEventListener("click", pickMemoryEcho);
    $("echo-open-btn").addEventListener("click", () => {
      if (!state.currentEcho) return;
      if (state.currentEcho.type === "entry") {
        openEntryModal([state.currentEcho.item], 0);
      } else {
        openInsightModal(state.currentEcho.item);
      }
    });
    $("gentle-callout-dismiss").addEventListener("click", hideGentleCallout);

    // Date navigation
    $("date-prev-btn").addEventListener("click", () => loadDateIntoEditor(addDays(state.selectedDate, -1)));
    $("date-next-btn").addEventListener("click", () => loadDateIntoEditor(addDays(state.selectedDate, 1)));
    $("date-today-btn").addEventListener("click", () => loadDateIntoEditor(getTodayStr()));
    $("date-picker-input").addEventListener("change", (ev) => {
      if (ev.target.value) loadDateIntoEditor(ev.target.value);
    });

    // Template pills & same-day new entry button
    document.querySelectorAll(".tpl-pill").forEach((btn) => {
      btn.addEventListener("click", () => switchTemplate(btn.dataset.template));
    });
    $("new-same-day-btn").addEventListener("click", () => {
      const nextTpl = state.editor.templateType === "reading" ? "daily" : "reading";
      state.editor = createEmptyEditor(state.selectedDate, nextTpl);
      setDirtyState(false);
      renderTodayWorkspace();
      showToast(`已开启当日新的${TEMPLATE_META[nextTpl].label}`);
    });
    $("meta-drawer-toggle").addEventListener("click", () => {
      const drawer = $("meta-details-drawer");
      const btn = $("meta-drawer-toggle");
      const nextOpen = drawer.hidden;
      drawer.hidden = !nextOpen;
      btn.setAttribute("aria-expanded", String(nextOpen));
    });

    // Editor metadata
    $("entry-title-input").addEventListener("input", (ev) => {
      state.editor.title = ev.target.value;
      setDirtyState(true);
      updateWordStat();
    });
    $("entry-star-btn").addEventListener("click", () => {
      state.editor.isStarred = !state.editor.isStarred;
      setDirtyState(true);
      renderTodayWorkspace();
    });
    $("auto-weekly-summary-btn").addEventListener("click", populateWeeklySummary);

    // Book metadata fields
    const bindBookField = (id, key) => {
      $(id).addEventListener("input", (ev) => {
        if (!state.editor.bookMeta) state.editor.bookMeta = { bookTitle: "", author: "", status: "reading", rating: 0, progress: "", quote: "" };
        state.editor.bookMeta[key] = ev.target.value;
        setDirtyState(true);
        updateWordStat();
      });
    };
    bindBookField("book-title-input", "bookTitle");
    bindBookField("book-author-input", "author");
    if ($("book-category-select")) bindBookField("book-category-select", "category");
    bindBookField("book-status-select", "status");
    bindBookField("book-progress-input", "progress");
    bindBookField("book-quote-input", "quote");
    document.querySelectorAll("#book-rating-stars button").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state.editor.bookMeta) state.editor.bookMeta = { bookTitle: "", author: "", status: "reading", rating: 0, progress: "", quote: "" };
        const val = Number(btn.dataset.rating);
        state.editor.bookMeta.rating = state.editor.bookMeta.rating === val ? 0 : val;
        setDirtyState(true);
        renderBookRatingStars();
      });
    });

    // Mood & Energy
    document.querySelectorAll("#mood-selector button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = Number(btn.dataset.mood);
        state.editor.mood = state.editor.mood === val ? 0 : val;
        setDirtyState(true);
        renderTodayWorkspace();
      });
    });
    document.querySelectorAll("#energy-selector button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = Number(btn.dataset.energy);
        state.editor.energy = state.editor.energy === val ? 0 : val;
        setDirtyState(true);
        renderTodayWorkspace();
      });
    });

    // Tags
    $("entry-tag-input").addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === ",") {
        ev.preventDefault();
        addTagToEditor(ev.target.value);
        ev.target.value = "";
      }
    });
    document.querySelectorAll("[data-quick-tag]").forEach((btn) => {
      btn.addEventListener("click", () => addTagToEditor(btn.dataset.quickTag));
    });

    // Grid actions
    $("add-grid-card-btn").addEventListener("click", () => {
      const randomPrompt = PROMPT_BANK[Math.floor(Math.random() * PROMPT_BANK.length)];
      state.editor.grids.push({
        id: `custom_${Date.now().toString(36)}`,
        prompt: randomPrompt,
        placeholder: "写下你想额外记录的一段思考……",
        content: ""
      });
      setDirtyState(true);
      renderGridDiaryBoard();
      updateWordStat();
    });

    $("save-entry-btn").addEventListener("click", saveCurrentEntry);
    $("save-entry-top-btn").addEventListener("click", saveCurrentEntry);
    $("preview-current-card-btn").addEventListener("click", () => {
      const previewObj = {
        ...state.editor,
        wordCount: countWords(state.editor)
      };
      openEntryModal([previewObj], 0);
    });

    // Review filters (debounced 150ms for butter-smooth typing!)
    let reviewSearchTimer = 0;
    $("review-search-input").addEventListener("input", (ev) => {
      state.reviewSearch = ev.target.value;
      if (reviewSearchTimer) window.clearTimeout(reviewSearchTimer);
      reviewSearchTimer = window.setTimeout(() => {
        reviewSearchTimer = 0;
        renderReviewWall();
      }, 150);
    });
    document.querySelectorAll("#review-type-filters button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.reviewFilterType = btn.dataset.filterType;
        document.querySelectorAll("#review-type-filters button").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderReviewWall();
      });
    });
    $("review-tag-filter").addEventListener("change", (ev) => {
      state.reviewTag = ev.target.value;
      renderReviewWall();
    });
    $("review-month-filter").addEventListener("change", (ev) => {
      state.reviewMonth = ev.target.value;
      renderReviewWall();
    });
    $("random-review-btn").addEventListener("click", () => {
      if (!state.entries.length) {
        showToast("还没有历史记录可供漫步");
        return;
      }
      const idx = Math.floor(Math.random() * state.entries.length);
      openEntryModal(state.entries, idx);
    });

    // Vault tabs & filters (keep only 1 primary action button visible per sub-tab)
    const syncVaultHeaderActions = () => {
      document.querySelectorAll("[data-vault-action]").forEach((el) => {
        el.hidden = el.dataset.vaultAction !== state.vaultTab;
      });
    };
    const switchVaultTab = (tabName) => {
      if (!tabName) return;
      state.vaultTab = tabName;
      document.querySelectorAll("[data-vault-tab]").forEach((b) => b.classList.toggle("is-active", b.dataset.vaultTab === tabName));
      $("vault-panel-insights").hidden = state.vaultTab !== "insights";
      $("vault-panel-books").hidden = state.vaultTab !== "books";
      if ($("vault-panel-constellation")) $("vault-panel-constellation").hidden = state.vaultTab !== "constellation";
      syncVaultHeaderActions();
      if (window.StudyAtelier && typeof window.StudyAtelier.onVaultTabChange === "function") {
        window.StudyAtelier.onVaultTabChange(state.vaultTab);
      }
      window.requestAnimationFrame(syncAllSliders);
    };
    window.__studySwitchVaultTab = switchVaultTab;
    syncVaultHeaderActions();
    document.querySelectorAll("[data-vault-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchVaultTab(btn.dataset.vaultTab));
    });

    // Stats View Sub-tabs (节律与洞察 | 时光回顾)
    const syncStatsHeaderActions = () => {
      document.querySelectorAll("[data-stats-action]").forEach((el) => {
        el.hidden = el.dataset.statsAction !== state.statsTab;
      });
    };
    const switchStatsTab = (tabName) => {
      const next = tabName === "review" ? "review" : "overview";
      state.statsTab = next;
      document.querySelectorAll("[data-stats-tab]").forEach((b) => b.classList.toggle("is-active", b.dataset.statsTab === next));
      if ($("stats-panel-overview")) $("stats-panel-overview").hidden = next !== "overview";
      if ($("stats-panel-review")) $("stats-panel-review").hidden = next !== "review";
      syncStatsHeaderActions();
      if (state.activeView === "stats") {
        if (next === "review") {
          dirtyViews.delete("review");
          renderReviewWall();
          if (state.reviewMode === "calendar") renderMonthCalendar();
          if (state.reviewMode === "capsules") renderCapsulesPanel();
          if (state.reviewMode === "thread") window.StudyCraft?.renderReviewThread?.();
        } else {
          dirtyViews.delete("stats");
          renderStatsView();
          window.StudyCraft?.onViewChange?.("stats");
        }
      }
      window.requestAnimationFrame(syncAllSliders);
    };
    window.__studySwitchStatsTab = switchStatsTab;
    syncStatsHeaderActions();
    document.querySelectorAll("[data-stats-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchStatsTab(btn.dataset.statsTab));
    });
    document.querySelectorAll("#insight-category-filters button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.insightCategory = btn.dataset.insCat;
        document.querySelectorAll("#insight-category-filters button").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderVaultView();
      });
    });
    $("insight-mastery-filter").addEventListener("change", (ev) => {
      state.insightMastery = ev.target.value;
      renderVaultView();
    });
    $("new-insight-btn").addEventListener("click", () => openInsightModal({}));
    $("new-reading-shortcut-btn").addEventListener("click", () => {
      switchView("today");
      state.editor = createEmptyEditor(getTodayStr(), "reading");
      state.selectedDate = getTodayStr();
      setDirtyState(false);
      renderTodayWorkspace();
      $("book-title-input").focus();
    });

    // Stats trend range switch
    document.querySelectorAll("#trend-range-switch button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.trendRange = Number(btn.dataset.range) || 14;
        document.querySelectorAll("#trend-range-switch button").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderMoodEnergyChart(state.trendRange);
      });
    });

    // Entry Modal Footer actions
    $("modal-prev-entry").addEventListener("click", () => {
      if (state.modalEntryIndex > 0) {
        state.modalEntryIndex--;
        renderEntryModalContent();
      }
    });
    $("modal-next-entry").addEventListener("click", () => {
      if (state.modalEntryIndex < state.modalEntryList.length - 1) {
        state.modalEntryIndex++;
        renderEntryModalContent();
      }
    });
    $("modal-star-entry").addEventListener("click", async () => {
      const entry = state.modalEntryList[state.modalEntryIndex];
      if (!entry || !entry.id) return;
      const res = await apiFetch(`/entries/${encodeURIComponent(entry.id)}`, {
        method: "PUT",
        body: JSON.stringify({ isStarred: !entry.isStarred })
      });
      if (res.ok) {
        upsertLocalEntry(res.data.entry);
        state.modalEntryList[state.modalEntryIndex] = res.data.entry;
        renderEntryModalContent();
        renderAllAuxiliaryViews();
        showToast(res.data.entry.isStarred ? "已收藏为里程碑 ★" : "已取消里程碑标记");
      }
    });
    $("modal-copy-md").addEventListener("click", async () => {
      const entry = state.modalEntryList[state.modalEntryIndex];
      if (!entry) return;
      await copyToClipboard(entryToMarkdown(entry));
      showToast("已复制 Markdown 格式到剪贴板");
    });
    $("modal-distill-entry").addEventListener("click", () => {
      const entry = state.modalEntryList[state.modalEntryIndex];
      if (!entry) return;
      const snippet = extractEntrySnippet(entry);
      openInsightModal({
        title: entry.title || snippet.slice(0, 36),
        content: snippet,
        category: entry.templateType === "reading" ? "reading" : "principle",
        sourceEntryId: entry.id,
        sourceDate: entry.entryDate,
        sourceLabel: entry.bookMeta?.bookTitle ? `《${entry.bookMeta.bookTitle}》` : `${entry.entryDate} 反思`,
        tags: entry.tags
      });
    });
    $("modal-edit-entry").addEventListener("click", () => {
      const entry = state.modalEntryList[state.modalEntryIndex];
      if (!entry) return;
      closeModal("entry-modal");
      switchView("today");
      if (entry.id) loadDateIntoEditor(entry.entryDate, entry.id);
    });
    $("modal-delete-entry").addEventListener("click", async () => {
      const entry = state.modalEntryList[state.modalEntryIndex];
      const delBtn = $("modal-delete-entry");
      if (!entry || !entry.id || delBtn?.disabled) return;
      if (!window.confirm(`确定永久删除 ${entry.entryDate} 的这篇记录吗？`)) return;
      if (delBtn) delBtn.disabled = true;
      try {
        const res = await apiFetch(`/entries/${encodeURIComponent(entry.id)}`, { method: "DELETE" });
        if (res.ok) {
          state.entries = state.entries.filter((e) => e.id !== entry.id);
          bumpDataCaches();
          closeModal("entry-modal");
          if (state.editor.id === entry.id) loadDateIntoEditor(state.selectedDate);
          renderAllAuxiliaryViews();
          showToast("记录已删除");
        }
      } finally {
        if (delBtn) delBtn.disabled = false;
      }
    });

    // Insight Modal actions
    $("insight-form").addEventListener("submit", handleInsightSubmit);
    $("insight-review-bump-btn").addEventListener("click", async () => {
      const id = $("insight-id-input").value;
      if (!id) return;
      const res = await apiFetch(`/insights/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify({ incrementReview: true })
      });
      if (res.ok) {
        const idx = state.insights.findIndex((x) => x.id === id);
        if (idx >= 0) state.insights[idx] = res.data.insight;
        $("insight-review-bump-btn").textContent = `✓ 今日温故 (已回看 ${res.data.insight.reviewCount} 次)`;
        renderVaultView();
        showToast("温故而知新 +1 ✦");
      }
    });
    $("insight-delete-btn").addEventListener("click", async () => {
      const id = $("insight-id-input").value;
      const delBtn = $("insight-delete-btn");
      if (!id || delBtn?.disabled || !window.confirm("确定删除这张知识原则卡片吗？")) return;
      if (delBtn) delBtn.disabled = true;
      try {
        const res = await apiFetch(`/insights/${encodeURIComponent(id)}`, { method: "DELETE" });
        if (res.ok) {
          state.insights = state.insights.filter((x) => x.id !== id);
          closeModal("insight-modal");
          renderAllAuxiliaryViews();
          pickMemoryEcho();
          showToast("知识卡片已删除");
        }
      } finally {
        if (delBtn) delBtn.disabled = false;
      }
    });

    // Quick capture
    document.querySelectorAll("[data-open-quick-capture]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openModal("quick-modal");
        window.setTimeout(() => $("quick-text-input").focus(), 60);
      });
    });
    $("quick-capture-form").addEventListener("submit", handleQuickCaptureSubmit);

    // Habit manager
    $("open-habit-manager-btn").addEventListener("click", () => {
      renderHabitManager();
      openModal("habit-modal");
    });
    $("habit-add-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const icon = $("habit-new-icon").value.trim() || "✦";
      const name = $("habit-new-name").value.trim();
      const submitBtn = ev.submitter || $("habit-add-form")?.querySelector('button[type="submit"]');
      if (!name || submitBtn?.disabled) return;
      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await apiFetch("/habits", {
          method: "POST",
          body: JSON.stringify({ name, icon })
        });
        if (res.ok) {
          state.habits.push(res.data.habit);
          $("habit-new-name").value = "";
          renderHabitManager();
          renderHabitStrip();
          renderStatsView();
          showToast(`已添加新习惯「${name}」`);
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    // Owner-Only Homepage Security & IP Blacklist Controls
    async function refreshSiteBlacklistUi() {
      const metaEl = $("sec-blacklist-meta");
      const listEl = $("sec-blacklist-list");
      const clearBtn = $("sec-clear-bl-btn");
      if (!metaEl || !listEl) return;
      metaEl.textContent = "正在读取安全状态…";
      try {
        const res = await apiFetch("/security/blacklist");
        if (!res.ok || !res.data?.ok) {
          metaEl.textContent = res.data?.error || "暂时无法读取黑名单（需部署新版 Worker）";
          return;
        }
        const items = res.data.blacklist || [];
        metaEl.textContent = `当前已封禁 ${items.length} 个 IP · 会话版本 v${res.data.tokenVersion || 1} · 你的 IP：${res.data.currentIp || "未知"}`;
        if (clearBtn) clearBtn.hidden = items.length === 0;
        if (!items.length) {
          listEl.innerHTML = `<div style="padding:8px 10px;border-radius:10px;border:1px dashed var(--line);font-size:0.8rem;color:var(--muted);">当前没有被封禁的 IP，非常安全。</div>`;
          return;
        }
        listEl.innerHTML = items
          .map((item) => {
            const safeIp = escapeHtml(item.ip);
            const where = item.country ? ` · ${escapeHtml(item.country)}` : "";
            const when = item.blocked_at ? escapeHtml(String(item.blocked_at).replace("T", " ").slice(0, 16)) : "";
            return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:10px;border:1px solid var(--line);background:var(--surface-soft,rgba(0,0,0,0.02));font-size:0.8rem;">
              <div style="min-width:0;">
                <strong style="font-family:monospace;">${safeIp}</strong>${where}
                <div style="font-size:0.74rem;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${when} · 失败 ${Number(item.fail_count || 2)} 次</div>
              </div>
              <button type="button" class="btn-ghost-sm" data-sec-unblock-ip="${safeIp}">解除封禁</button>
            </div>`;
          })
          .join("");
      } catch {
        metaEl.textContent = "读取安全状态失败";
      }
    }

    $("sec-refresh-bl-btn")?.addEventListener("click", refreshSiteBlacklistUi);
    $("sec-clear-bl-btn")?.addEventListener("click", async () => {
      if (!window.confirm("确定解除全部已封禁的 IP 吗？")) return;
      const res = await apiFetch("/security/blacklist/unblock", { method: "POST", body: JSON.stringify({ all: true }) });
      if (res.ok) {
        showToast("已清空全部 IP 黑名单 ✓");
        refreshSiteBlacklistUi();
      } else {
        showToast(res.data?.error || "操作失败");
      }
    });
    $("sec-blacklist-list")?.addEventListener("click", async (ev) => {
      const btn = ev.target.closest("[data-sec-unblock-ip]");
      if (!btn) return;
      const ip = btn.getAttribute("data-sec-unblock-ip");
      btn.disabled = true;
      const res = await apiFetch("/security/blacklist/unblock", { method: "POST", body: JSON.stringify({ ip }) });
      if (res.ok) {
        showToast(`已解除 ${ip} 的封禁 ✓`);
        refreshSiteBlacklistUi();
      } else {
        btn.disabled = false;
        showToast(res.data?.error || "解除失败");
      }
    });
    $("sec-revoke-visitors-btn")?.addEventListener("click", async () => {
      if (!window.confirm("确定让所有已解锁主页的访客 Cookie 立刻失效吗？（你自己已登录书房不受影响）")) return;
      const res = await apiFetch("/security/revoke-visitors", { method: "POST" });
      if (res.ok) {
        showToast(`已使全部旧访客会话失效（v${res.data.tokenVersion}）✓`);
        refreshSiteBlacklistUi();
      } else {
        showToast(res.data?.error || "操作失败");
      }
    });
    $("sec-homekey-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const inp = $("sec-new-homekey");
      const key = (inp?.value || "").trim();
      const submitBtn = ev.submitter || $("sec-homekey-form")?.querySelector('button[type="submit"]');
      if (submitBtn?.disabled) return;
      if (key.length < 8) {
        showToast("新口令长度至少需要 8 位");
        return;
      }
      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await apiFetch("/security/homepage-key", { method: "POST", body: JSON.stringify({ key, revokeAll: true }) });
        if (res.ok) {
          inp.value = "";
          showToast("主页口令已更新，所有旧访客需重新验证 ✓");
          refreshSiteBlacklistUi();
        } else {
          showToast(res.data?.error || "更新口令失败");
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    // Settings & Backup
    document.querySelectorAll("[data-open-settings]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("pref-reminder-time").value = state.preferences.reminderTime || "22:00";
        $("pref-reminder-enabled").checked = Boolean(state.preferences.reminderEnabled);
        $("pref-reminder-message").value = state.preferences.reminderMessage || "";
        window.StudyGoogle?.refreshStatus?.();
        refreshSiteBlacklistUi();
        openModal("settings-modal");
      });
    });

    $("reminder-settings-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const submitBtn = ev.submitter || $("reminder-settings-form")?.querySelector('button[type="submit"]');
      if (submitBtn?.disabled) return;
      const payload = {
        reminderTime: $("pref-reminder-time").value || "22:00",
        reminderEnabled: $("pref-reminder-enabled").checked,
        reminderMessage: $("pref-reminder-message").value.trim()
      };
      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await apiFetch("/preferences", { method: "PUT", body: JSON.stringify(payload) });
        if (res.ok) {
          state.preferences = res.data.preferences;
          state.reminderShownDate = null;
          startGentleReminderLoop();
          showToast("温柔提醒设置已保存 ✓");
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    $("request-notif-btn").addEventListener("click", async () => {
      if (!("Notification" in window)) {
        showToast("当前浏览器不支持系统通知，可使用下方的 .ics 日历提醒");
        return;
      }
      const perm = await Notification.requestPermission();
      showToast(perm === "granted" ? "已开启浏览器温柔通知 ✓" : "未授予通知权限，可随时改用日历提醒");
    });

    $("download-ics-btn").addEventListener("click", downloadDailyIcsReminder);

    $("import-json-input").addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const json = JSON.parse(text);
        const res = await apiFetch("/import", { method: "POST", body: JSON.stringify(json) });
        if (res.ok) {
          await bootstrapWorkspace();
          closeModal("settings-modal");
          showToast(`已成功恢复 ${res.data.imported.entries} 篇记录与 ${res.data.imported.insights} 张知识卡`);
        } else {
          showToast(res.data?.error || "导入失败，请确认备份文件格式");
        }
      } catch {
        showToast("无法解析所选 JSON 备份文件");
      } finally {
        ev.target.value = "";
      }
    });

    // Modal close buttons
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });

    // Command Palette (Cmd+K)
    document.querySelectorAll("[data-open-cmd]").forEach((btn) => {
      btn.addEventListener("click", openCommandPalette);
    });
    $("cmd-input").addEventListener("input", (ev) => {
      state.cmdSelected = 0;
      renderCmdResults(ev.target.value);
    });
    $("cmd-input").addEventListener("keydown", (ev) => {
      if (!state.cmdItems.length) return;
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        state.cmdSelected = (state.cmdSelected + 1) % state.cmdItems.length;
        $("cmd-results").querySelectorAll(".cmd-item").forEach((el, i) => el.classList.toggle("is-selected", i === state.cmdSelected));
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        state.cmdSelected = (state.cmdSelected - 1 + state.cmdItems.length) % state.cmdItems.length;
        $("cmd-results").querySelectorAll(".cmd-item").forEach((el, i) => el.classList.toggle("is-selected", i === state.cmdSelected));
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        executeCmdItem(state.cmdSelected);
      }
    });

    // Zen Focus Mode & Ocean Soundscape
    $("zen-enter-btn").addEventListener("click", () => enterZenMode());
    $("zen-exit-btn").addEventListener("click", exitZenMode);
    $("zen-timer-btn").addEventListener("click", toggleZenTimer);
    $("ocean-sound-btn").addEventListener("click", () => oceanAudio.toggle());

    // Review Mode Switch (Cards | Topic Thread | Month Calendar | Time Capsules)
    document.querySelectorAll("#review-mode-switch button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.reviewMode = btn.dataset.reviewMode;
        document.querySelectorAll("#review-mode-switch button").forEach((b) => b.classList.toggle("is-active", b === btn));
        const isCards = state.reviewMode === "cards";
        const isThread = state.reviewMode === "thread";
        const isCal = state.reviewMode === "calendar";
        const isCap = state.reviewMode === "capsules";
        $("review-filter-bar").hidden = !isCards;
        $("review-cards-grid").hidden = !isCards;
        if ($("review-thread-panel")) $("review-thread-panel").hidden = !isThread;
        $("review-calendar-panel").hidden = !isCal;
        $("review-capsules-panel").hidden = !isCap;
        if (isThread && window.StudyCraft && typeof window.StudyCraft.renderReviewThread === "function") {
          window.StudyCraft.renderReviewThread();
        }
        if (isCal) renderMonthCalendar();
        if (isCap) renderCapsulesPanel();
        window.requestAnimationFrame(syncAllSliders);
      });
    });
    $("cal-prev-month").addEventListener("click", () => {
      state.calendarMonth--;
      if (state.calendarMonth < 0) {
        state.calendarMonth = 11;
        state.calendarYear--;
      }
      renderMonthCalendar();
    });
    $("cal-next-month").addEventListener("click", () => {
      state.calendarMonth++;
      if (state.calendarMonth > 11) {
        state.calendarMonth = 0;
        state.calendarYear++;
      }
      renderMonthCalendar();
    });

    // Text-Selection Distill inside Card Review Modal
    document.addEventListener("mouseup", () => window.setTimeout(checkSelectionInModal, 20));
    $("selection-distill-pop").addEventListener("click", () => {
      const entry = state.modalEntryList[state.modalEntryIndex];
      const text = selectedDistillText;
      hideSelectionPop();
      if (!text) return;
      openInsightModal({
        title: text.split(/[。！？\n]/)[0].slice(0, 42),
        content: text,
        category: entry?.templateType === "reading" ? "reading" : entry?.templateType === "research" ? "research" : "principle",
        sourceEntryId: entry?.id || null,
        sourceDate: entry?.entryDate || getTodayStr(),
        sourceLabel: entry?.bookMeta?.bookTitle ? `《${entry.bookMeta.bookTitle}》` : `${entry?.entryDate || ""} 划词提炼`,
        tags: entry?.tags || []
      });
    });

    // Flashcards Spaced Review
    $("open-flashcards-btn").addEventListener("click", openFlashcardDeck);
    $("flashcard-skip-btn").addEventListener("click", () => advanceFlashcard({}));
    $("flashcard-reviewed-btn").addEventListener("click", () => advanceFlashcard({ incrementReview: true }));
    $("flashcard-levelup-btn").addEventListener("click", () => advanceFlashcard({ levelUp: true }));

    // Poster Studio PNG Export
    $("modal-poster-entry").addEventListener("click", () => {
      const entry = state.modalEntryList[state.modalEntryIndex];
      if (!entry) return;
      const typeLabel = TEMPLATE_META[entry.templateType]?.label || "每日反思";
      const bodyParts = [];
      if (entry.bookMeta?.quote) bodyParts.push(`“${entry.bookMeta.quote}”`);
      (entry.grids || []).filter((g) => g.content && g.content.trim()).slice(0, 3).forEach((g) => {
        bodyParts.push(`${g.prompt}：${g.content.trim()}`);
      });
      openPosterStudio({
        kicker: `${entry.entryDate} · ${typeLabel}`,
        title: entry.bookMeta?.bookTitle ? `《${entry.bookMeta.bookTitle}》` : entry.title || `${entry.entryDate} ${typeLabel}`,
        body: bodyParts.join("\n\n"),
        meta: [entry.entryDate, entry.bookMeta?.author, (entry.tags || []).slice(0, 3).map((t) => `#${t}`).join(" ")].filter(Boolean).join(" · "),
        date: entry.entryDate
      });
    });
    $("insight-poster-btn").addEventListener("click", () => {
      openPosterStudio({
        kicker: CATEGORY_LABELS[$("insight-category-select").value] || "个人原则",
        title: $("insight-title-input").value.trim() || "认知沉淀",
        body: $("insight-content-input").value.trim(),
        meta: [$("insight-source-date-input").value || getTodayStr(), $("insight-source-label-input").value.trim()].filter(Boolean).join(" · "),
        date: $("insight-source-date-input").value || getTodayStr()
      });
    });
    document.querySelectorAll("#poster-theme-pills button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.posterTheme = btn.dataset.posterTheme;
        document.querySelectorAll("#poster-theme-pills button").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderPosterCanvas();
      });
    });
    $("poster-download-btn").addEventListener("click", downloadPosterPng);

    // Minimalist Hamburger Portal Dropdown (Resume / Cottage / Gym)
    const portalDeskBtn = $("study-portal-btn-desk");
    const portalMobBtn = $("study-portal-btn-mob");
    const portalMenu = $("study-portal-menu");
    const setPortalMenuOpen = (open) => {
      if (!portalMenu) return;
      const isOpen = Boolean(open);
      if (isOpen) {
        if (window.StudyMotion?.showWithEnter) window.StudyMotion.showWithEnter(portalMenu);
        else portalMenu.hidden = false;
      } else {
        if (window.StudyMotion?.hideWithExit) window.StudyMotion.hideWithExit(portalMenu);
        else portalMenu.hidden = true;
      }
      if (portalDeskBtn) portalDeskBtn.setAttribute("aria-expanded", String(isOpen));
      if (portalMobBtn) portalMobBtn.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) closeAllPopovers("study-portal-menu");
    };
    const togglePortalMenu = (ev) => {
      ev.stopPropagation();
      if (!portalMenu) return;
      const openNow = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(portalMenu) : !portalMenu.hidden;
      setPortalMenuOpen(!openNow);
    };
    if (portalDeskBtn) portalDeskBtn.addEventListener("click", togglePortalMenu);
    if (portalMobBtn) portalMobBtn.addEventListener("click", togglePortalMenu);
    if (portalMenu) {
      portalMenu.querySelectorAll("a.study-portal-item").forEach((item) => {
        item.addEventListener("click", () => setPortalMenuOpen(false));
      });
    }
    document.addEventListener("click", (ev) => {
      const openNow = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(portalMenu) : Boolean(portalMenu && !portalMenu.hidden);
      if (
        openNow &&
        !portalMenu.contains(ev.target) &&
        !portalDeskBtn?.contains(ev.target) &&
        !portalMobBtn?.contains(ev.target)
      ) {
        setPortalMenuOpen(false);
      }
    });

    // Unified 4-Space SSO Dropdown Switcher (Desktop Avatar + Mobile Header)
    const studySpaceBtn = $("study-space-btn");
    const mobileSpaceBtn = $("mobile-space-btn");
    const studySpaceMenu = $("study-space-menu");
    const setStudySpaceOpen = (open) => {
      if (!studySpaceMenu) return;
      const isOpen = Boolean(open);
      if (isOpen) {
        if (window.StudyMotion?.showWithEnter) window.StudyMotion.showWithEnter(studySpaceMenu);
        else studySpaceMenu.hidden = false;
      } else {
        if (window.StudyMotion?.hideWithExit) window.StudyMotion.hideWithExit(studySpaceMenu);
        else studySpaceMenu.hidden = true;
      }
      if (studySpaceBtn) studySpaceBtn.setAttribute("aria-expanded", String(isOpen));
      if (mobileSpaceBtn) mobileSpaceBtn.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) {
        closeAllPopovers("study-space-menu");
      }
    };
    const toggleStudySpace = (ev) => {
      ev.stopPropagation();
      if (!studySpaceMenu) return;
      const openNow = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(studySpaceMenu) : !studySpaceMenu.hidden;
      setStudySpaceOpen(!openNow);
    };
    if (studySpaceBtn) studySpaceBtn.addEventListener("click", toggleStudySpace);
    if (mobileSpaceBtn) mobileSpaceBtn.addEventListener("click", toggleStudySpace);
    if (studySpaceMenu) {
      studySpaceMenu.querySelectorAll("a.study-space-item").forEach((item) => {
        item.addEventListener("click", () => setStudySpaceOpen(false));
      });
    }
    document.addEventListener("click", (ev) => {
      const openNow = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(studySpaceMenu) : Boolean(studySpaceMenu && !studySpaceMenu.hidden);
      if (
        openNow &&
        !studySpaceMenu.contains(ev.target) &&
        !studySpaceBtn?.contains(ev.target) &&
        !mobileSpaceBtn?.contains(ev.target)
      ) {
        setStudySpaceOpen(false);
      }
    });

    // Slim floating dock "more" utility menu
    const dockMoreBtn = $("dock-more-btn");
    const dockMoreMenu = $("dock-more-menu");
    const setDockMoreOpen = (open) => {
      if (!dockMoreMenu) return;
      const isOpen = Boolean(open);
      if (isOpen) {
        if (window.StudyMotion?.showWithEnter) window.StudyMotion.showWithEnter(dockMoreMenu);
        else dockMoreMenu.hidden = false;
      } else {
        if (window.StudyMotion?.hideWithExit) window.StudyMotion.hideWithExit(dockMoreMenu);
        else dockMoreMenu.hidden = true;
      }
      if (dockMoreBtn) dockMoreBtn.setAttribute("aria-expanded", String(isOpen));
      document.body.classList.toggle("is-dock-menu-open", isOpen);
      if (isOpen) {
        closeAllPopovers("dock-more-menu");
      }
    };
    if (dockMoreBtn && dockMoreMenu) {
      dockMoreBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const openNow = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(dockMoreMenu) : !dockMoreMenu.hidden;
        setDockMoreOpen(!openNow);
      });
      dockMoreMenu.querySelectorAll("button, a").forEach((item) => {
        item.addEventListener("click", () => {
          setDockMoreOpen(false);
        });
      });
    }

    // 14-Feature Warm Study Controls Bindings
    const deskBtn = $("study-desk-btn");
    const deskPop = $("study-desk-popover");
    const toggleDeskPopover = (ev) => {
      ev.stopPropagation();
      if (!deskPop) return;
      const openNow = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(deskPop) : !deskPop.hidden;
      const nextOpen = !openNow;
      if (nextOpen) {
        if (window.StudyMotion?.showWithEnter) window.StudyMotion.showWithEnter(deskPop);
        else deskPop.hidden = false;
      } else {
        if (window.StudyMotion?.hideWithExit) window.StudyMotion.hideWithExit(deskPop);
        else deskPop.hidden = true;
      }
      if (deskBtn) deskBtn.setAttribute("aria-expanded", String(nextOpen));
      if (nextOpen) {
        closeAllPopovers("study-desk-popover");
        window.requestAnimationFrame(renderIncenseUi);
      }
      syncAmbientDockPopoverClass();
    };
    if (deskBtn) deskBtn.addEventListener("click", toggleDeskPopover);
    document.querySelectorAll("[data-desk-popover-trigger]").forEach((el) => el.addEventListener("click", toggleDeskPopover));

    document.querySelectorAll("[data-incense-min]").forEach((btn) => {
      btn.addEventListener("click", () => setIncenseMinutes(Number(btn.dataset.incenseMin) || 25));
    });
    if ($("incense-toggle-btn")) $("incense-toggle-btn").addEventListener("click", toggleIncenseTimer);
    document.querySelectorAll("[data-sound-track]").forEach((slider) => {
      slider.addEventListener("input", () => studySoundscape.setVolume(slider.dataset.soundTrack, slider.value));
    });
    if ($("soundscape-mute-btn")) $("soundscape-mute-btn").addEventListener("click", () => studySoundscape.muteAll());

    const saveWeatherPref = async () => {
      const enabled = Boolean($("weather-sync-toggle")?.checked);
      const mode = VALID_WEATHER_MODES.includes($("weather-mode-select")?.value)
        ? $("weather-mode-select").value
        : "auto";
      const [city, lat, lon] = String($("weather-city-select")?.value || "上海|31.2304|121.4737").split("|");
      state.preferences.weatherEnabled = enabled;
      state.preferences.weatherMode = mode;
      state.preferences.weatherCity = city;
      state.preferences.weatherLat = Number(lat);
      state.preferences.weatherLon = Number(lon);
      manualWeatherOverride = false;
      syncWeatherControlsVisibility();
      await apiFetch("/preferences", {
        method: "PUT",
        body: JSON.stringify({
          weatherEnabled: enabled,
          weatherMode: mode,
          weatherCity: city,
          weatherLat: Number(lat),
          weatherLon: Number(lon)
        })
      });
      await fetchAndApplyWeather({ forceRefresh: true, silent: false });
      startLiveWeatherPolling();
    };
    if ($("weather-sync-toggle")) $("weather-sync-toggle").addEventListener("change", saveWeatherPref);
    if ($("weather-mode-select")) $("weather-mode-select").addEventListener("change", saveWeatherPref);
    if ($("weather-city-select")) $("weather-city-select").addEventListener("change", saveWeatherPref);
    if ($("weather-refresh-btn")) {
      $("weather-refresh-btn").addEventListener("click", () => {
        fetchAndApplyWeather({ forceRefresh: true, silent: false });
      });
    }

    // Privacy Veil
    if ($("privacy-veil-btn")) $("privacy-veil-btn").addEventListener("click", () => togglePrivacyVeil(true));
    if ($("privacy-veil")) {
      $("privacy-veil").addEventListener("click", (ev) => {
        if (ev.target && ev.target.closest("#privacy-veil-shuffle")) return;
        togglePrivacyVeil(false);
      });
    }
    if ($("privacy-veil-shuffle")) {
      $("privacy-veil-shuffle").addEventListener("click", (ev) => {
        ev.stopPropagation();
        const btn = $("privacy-veil-shuffle");
        const wrap = document.querySelector(".privacy-veil-quote-wrap");
        const all = getAllWisdomQuotes();
        if (!all.length) return;
        btn?.classList.add("is-spinning");
        wrap?.classList.add("is-swapping");
        window.setTimeout(() => {
          state.wisdomIndex = (state.wisdomIndex + 1) % all.length;
          renderDailyWisdom();
          wrap?.classList.remove("is-swapping");
        }, 165);
        window.setTimeout(() => btn?.classList.remove("is-spinning"), 380);
      });
    }

    // Daily Life Wisdom controls
    if ($("wisdom-next-btn")) {
      $("wisdom-next-btn").addEventListener("click", () => {
        const all = getAllWisdomQuotes();
        if (!all.length) return;
        state.wisdomIndex = (state.wisdomIndex + 1) % all.length;
        renderDailyWisdom();
      });
    }
    if ($("wisdom-save-insight-btn")) {
      $("wisdom-save-insight-btn").addEventListener("click", () => {
        const cur = getCurrentWisdom();
        openInsightModal({
          title: cur.text.slice(0, 38),
          content: cur.text,
          category: "principle",
          sourceDate: getTodayStr(),
          sourceLabel: `案头日箴 · ${cur.tag || "修身"}`,
          tags: [cur.tag || "人生建议"]
        });
      });
    }
    if ($("wisdom-add-toggle-btn")) {
      $("wisdom-add-toggle-btn").addEventListener("click", () => {
        const form = $("wisdom-add-form");
        if (!form) return;
        form.hidden = !form.hidden;
        if (!form.hidden) $("wisdom-custom-input")?.focus();
      });
    }
    if ($("wisdom-add-cancel")) {
      $("wisdom-add-cancel").addEventListener("click", () => {
        $("wisdom-add-form").hidden = true;
      });
    }
    if ($("wisdom-add-form")) {
      $("wisdom-add-form").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const tag = ($("wisdom-custom-tag").value || "私藏").trim().slice(0, 6);
        const text = ($("wisdom-custom-input").value || "").trim().slice(0, 80);
        if (!text) return;
        const nextList = [{ tag, text }, ...(Array.isArray(state.preferences.customWisdom) ? state.preferences.customWisdom : [])].slice(0, 200);
        state.preferences.customWisdom = nextList;
        state.wisdomIndex = 0;
        renderDailyWisdom();
        $("wisdom-custom-input").value = "";
        $("wisdom-add-form").hidden = true;
        await apiFetch("/preferences", { method: "PUT", body: JSON.stringify({ customWisdom: nextList }) });
        showToast("已收录至案头私藏箴言 ✦", 1500);
      });
    }

    // Desk Dual-Slip Tab Switcher (今日一箴 | 往日回响)
    document.querySelectorAll("[data-slip-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.slipTab = btn.dataset.slipTab;
        document.querySelectorAll("[data-slip-tab]").forEach((b) => b.classList.toggle("is-active", b === btn));
        const isWisdom = state.slipTab === "wisdom";
        if ($("slip-body-wisdom")) $("slip-body-wisdom").hidden = !isWisdom;
        if ($("slip-wisdom-actions")) $("slip-wisdom-actions").hidden = !isWisdom;
        if ($("slip-body-echo")) $("slip-body-echo").hidden = isWisdom;
        if ($("slip-echo-actions")) $("slip-echo-actions").hidden = isWisdom;
        if (!isWisdom && $("wisdom-add-form")) $("wisdom-add-form").hidden = true;
      });
    });

    // Yesterday MIT expand/collapse + dismiss
    const toggleMitExpand = () => {
      state.mitExpanded = !state.mitExpanded;
      renderYesterdayMitStrip();
    };
    if ($("mit-expand-btn")) $("mit-expand-btn").addEventListener("click", toggleMitExpand);
    if ($("mit-toggle-label")) $("mit-toggle-label").addEventListener("click", toggleMitExpand);
    if ($("mit-dismiss-btn")) {
      $("mit-dismiss-btn").addEventListener("click", () => {
        state.mitDismissedDate = state.selectedDate;
        $("yesterday-mit-strip").hidden = true;
      });
    }

    // Bookshelf Search & Book Dossier Composer Toggle (debounced 160ms)
    if ($("book-search-input")) {
      let bookSearchTimer = 0;
      $("book-search-input").addEventListener("input", (ev) => {
        state.bookSearch = ev.target.value;
        if (bookSearchTimer) window.clearTimeout(bookSearchTimer);
        bookSearchTimer = window.setTimeout(() => {
          bookSearchTimer = 0;
          renderVaultView();
        }, 160);
      });
    }
    if ($("dossier-toggle-composer-btn")) {
      $("dossier-toggle-composer-btn").addEventListener("click", () => {
        const form = $("dossier-note-form");
        const btn = $("dossier-toggle-composer-btn");
        if (!form) return;
        const nextOpen = form.hidden;
        form.hidden = !nextOpen;
        if (btn) btn.textContent = nextOpen ? "收起表单" : "+ 续写心得";
        if (nextOpen) $("dossier-note-content")?.focus();
      });
    }
    if ($("dossier-delete-book-btn")) {
      $("dossier-delete-book-btn").addEventListener("click", () => {
        if (state.activeDossierBookKey) {
          openDeleteBookModal(state.activeDossierBookKey);
        }
      });
    }
    if ($("book-delete-confirm-btn")) {
      $("book-delete-confirm-btn").addEventListener("click", executeDeleteBook);
    }

    // Metadata Lookup & Voice Capture
    if ($("metadata-lookup-btn")) $("metadata-lookup-btn").addEventListener("click", handleMetadataLookupClick);
    if ($("voice-capture-btn")) $("voice-capture-btn").addEventListener("click", toggleVoiceCapture);

    // Time Capsules
    if ($("new-capsule-btn")) $("new-capsule-btn").addEventListener("click", openCapsuleComposer);
    if ($("capsule-form")) {
      $("capsule-form").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const submitBtn = ev.submitter || $("capsule-form")?.querySelector('button[type="submit"]');
        if (submitBtn?.disabled) return;
        const title = $("capsule-title-input").value.trim();
        const body = $("capsule-body-input").value.trim();
        const unlockDate = $("capsule-date-input").value;
        if (submitBtn) submitBtn.disabled = true;
        try {
          const res = await apiFetch("/capsules", {
            method: "POST",
            body: JSON.stringify({ title, body, unlockDate })
          });
          if (!res.ok || !res.data?.capsule) {
            showToast(res.data?.error || "封缄失败");
            return;
          }
          state.capsules.unshift(res.data.capsule);
          closeModal("capsule-modal");
          renderCapsulesPanel();
          checkGentleCallouts();
          showToast(`已以朱砂火漆封缄，约定于 ${unlockDate} 启封 ✦`, 2200);
          window.StudyGoogle?.onCapsuleCreated?.(res.data.capsule);
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }

    // Categorized Bookshelf Filters, Add Book Shelf Form & Book Dossier Bindings
    document.querySelectorAll("#book-category-filters button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.bookCategoryFilter = btn.dataset.bookCat;
        document.querySelectorAll("#book-category-filters button").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderVaultView();
      });
    });
    if ($("book-status-filter")) {
      $("book-status-filter").addEventListener("change", (ev) => {
        state.bookStatusFilter = ev.target.value;
        renderVaultView();
      });
    }
    if ($("toggle-add-book-btn")) {
      $("toggle-add-book-btn").addEventListener("click", () => {
        const form = $("shelf-add-book-form");
        if (!form) return;
        form.hidden = !form.hidden;
        if (!form.hidden) $("shelf-book-title")?.focus();
      });
    }
    if ($("cancel-add-book-btn")) {
      $("cancel-add-book-btn").addEventListener("click", () => {
        $("shelf-add-book-form").hidden = true;
      });
    }
    if ($("shelf-meta-btn")) {
      $("shelf-meta-btn").addEventListener("click", async () => {
        const q = ($("shelf-meta-input")?.value || "").trim();
        if (!q) {
          showToast("请粘贴 DOI、arXiv 编号或 ISBN");
          return;
        }
        const btn = $("shelf-meta-btn");
        btn.disabled = true;
        btn.textContent = "抓取中…";
        try {
          const res = await apiFetch(`/metadata?q=${encodeURIComponent(q)}`);
          if (res.ok && res.data?.meta) {
            const m = res.data.meta;
            if (m.bookTitle) $("shelf-book-title").value = m.bookTitle;
            if (m.author) $("shelf-book-author").value = m.author;
            if (m.progress) $("shelf-book-progress").value = m.progress;
            if (res.data.sourceType === "doi" || res.data.sourceType === "arxiv") {
              $("shelf-book-category").value = "science";
            }
            showToast("已抓取书目元数据 ✦", 1500);
          } else {
            showToast(res.data?.error || "未检索到元数据");
          }
        } finally {
          btn.disabled = false;
          btn.textContent = "抓取元数据";
        }
      });
    }
    if ($("shelf-add-book-form")) {
      $("shelf-add-book-form").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const submitBtn = ev.submitter || $("shelf-add-book-form")?.querySelector('button[type="submit"]');
        const bookTitle = ($("shelf-book-title").value || "").trim();
        if (!bookTitle || submitBtn?.disabled) return;
        const meta = {
          bookTitle,
          author: ($("shelf-book-author").value || "").trim(),
          category: $("shelf-book-category").value || "thinking",
          status: $("shelf-book-status").value || "reading",
          progress: ($("shelf-book-progress").value || "").trim(),
          rating: 0,
          quote: ""
        };
        if (submitBtn) submitBtn.disabled = true;
        try {
          await upsertBookCatalogEntry(meta);
          $("shelf-add-book-form").reset();
          $("shelf-add-book-form").hidden = true;
          renderVaultView();
          showToast(`《${bookTitle}》已归入「${BOOK_CATEGORY_LABELS[meta.category]}」书架 ✦`, 1800);
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }
    if ($("dossier-note-form")) {
      $("dossier-note-form").addEventListener("submit", handleDossierNoteSubmit);
    }
    if ($("dossier-open-full-editor-btn")) {
      $("dossier-open-full-editor-btn").addEventListener("click", () => {
        const books = buildGroupedBooks();
        const book = books.find((b) => b.key === state.activeDossierBookKey);
        closeModal("book-dossier-modal");
        switchView("today");
        state.selectedDate = getTodayStr();
        state.editor = createEmptyEditor(state.selectedDate, "reading");
        if (book) {
          state.editor.bookMeta = {
            bookTitle: book.bookTitle,
            author: book.author,
            category: book.category,
            status: book.status === "want" ? "reading" : book.status,
            rating: book.rating,
            progress: book.progress,
            quote: ""
          };
        }
        setDirtyState(false);
        renderTodayWorkspace();
        $("entry-title-input")?.focus();
      });
    }

    // Editorial Chronicle & Scholar Letter
    document.querySelectorAll("[data-open-chronicle]").forEach((btn) => btn.addEventListener("click", openChronicleModal));
    if ($("chronicle-period-select")) {
      $("chronicle-period-select").addEventListener("change", (ev) => renderChronicleSheet(ev.target.value));
    }
    if ($("chronicle-print-btn")) {
      $("chronicle-print-btn").addEventListener("click", () => {
        document.body.classList.add("is-printing-chronicle");
        const cleanupPrint = () => document.body.classList.remove("is-printing-chronicle");
        window.addEventListener("afterprint", cleanupPrint, { once: true });
        window.print();
        window.setTimeout(cleanupPrint, 800);
      });
    }
    if ($("generate-scholar-letter-btn")) {
      $("generate-scholar-letter-btn").addEventListener("click", generateScholarLetter);
    }

    // Mobile dual-slip ("今日一箴 / 往日回响") toggle so first-screen writing sits above the fold on phones
    $("mobile-slip-toggle")?.addEventListener("click", () => {
      const box = $("memory-echo-box");
      const btn = $("mobile-slip-toggle");
      if (!box || !btn) return;
      const nextOpen = !box.classList.contains("is-mobile-open");
      box.classList.toggle("is-mobile-open", nextOpen);
      btn.setAttribute("aria-expanded", String(nextOpen));
      btn.textContent = nextOpen ? "收起箴言 ▴" : "今日一箴 ▾";
    });

    // Quick Capture Ctrl/Cmd+Enter instant submit
    $("quick-text-input")?.addEventListener("keydown", (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") {
        ev.preventDefault();
        $("quick-capture-form")?.requestSubmit?.();
      }
    });

    // Sync sliders on segmented clicks & window resize
    document.querySelectorAll(".template-tabs button, .vault-subtabs button, .stats-subtabs button, .range-switch button").forEach((btn) => {
      btn.addEventListener("click", () => window.requestAnimationFrame(syncAllSliders));
    });
    let resizeSlidersRaf = 0;
    window.addEventListener("resize", () => {
      if (resizeSlidersRaf) return;
      resizeSlidersRaf = window.requestAnimationFrame(() => {
        resizeSlidersRaf = 0;
        syncAllSliders();
      });
    }, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && state.authenticated) {
        if (state.isDirty) flushDirtyEditorInBackground({ keepalive: true });
        window.StudyDiary?.flushDirtyDiary?.();
      }
    });
    // Lazy-load StudyReader on first click of #import-ebook-btn before prefetch finishes
    $("import-ebook-btn")?.addEventListener("click", () => {
      if (window.StudyReader) return;
      ensureStudyReaderLoaded().then((r) => {
        const inp = $("import-ebook-input");
        if (r && inp) {
          inp.value = "";
          inp.click();
        }
      });
    });
    window.addEventListener("beforeunload", (ev) => {
      if (!state.authenticated) return;
      const todayDirty = Boolean(state.isDirty && countWords(state.editor) > 0);
      const diaryDirty = Boolean(window.StudyDiary?.dState?.isDirty);
      if (todayDirty) saveLocalDraft();
      if (todayDirty || diaryDirty) {
        ev.preventDefault();
        ev.returnValue = "";
      }
    });
    document.addEventListener("click", (ev) => {
      if (!ev.target.closest?.("#slash-menu") && !ev.target.closest?.(".grid-textarea") && !ev.target.closest?.("#diary-content-input")) hideSlashMenu();
      if (!ev.target.closest?.("#wikilink-menu") && !ev.target.closest?.(".grid-textarea")) hideWikiLinkMenu();
      const lightPop = $("ambient-light-popover");
      const lightBtn = $("ambient-lamp-btn");
      const lightOpen = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(lightPop) : Boolean(lightPop && !lightPop.hidden);
      if (lightOpen && !ev.target.closest?.("#ambient-light-dock") && !ev.target.closest?.("[data-light-popover-trigger]")) {
        if (window.StudyMotion?.hideWithExit) window.StudyMotion.hideWithExit(lightPop, syncAmbientDockPopoverClass);
        else lightPop.hidden = true;
        if (lightBtn) lightBtn.setAttribute("aria-expanded", "false");
        syncAmbientDockPopoverClass();
      }
      const deskOpen = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(deskPop) : Boolean(deskPop && !deskPop.hidden);
      if (deskOpen && !ev.target.closest?.("#ambient-light-dock") && !ev.target.closest?.("[data-desk-popover-trigger]")) {
        if (window.StudyMotion?.hideWithExit) window.StudyMotion.hideWithExit(deskPop, syncAmbientDockPopoverClass);
        else deskPop.hidden = true;
        if (deskBtn) deskBtn.setAttribute("aria-expanded", "false");
        syncAmbientDockPopoverClass();
      }
      const dockMoreOpen = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(dockMoreMenu) : Boolean(dockMoreMenu && !dockMoreMenu.hidden);
      if (dockMoreOpen && !ev.target.closest?.(".dock-footer")) {
        setDockMoreOpen(false);
      }
    });

    // Global keyboard shortcuts
    document.addEventListener("keydown", (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key === ".") {
        if (state.authenticated) {
          ev.preventDefault();
          togglePrivacyVeil();
        }
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") {
        if (state.authenticated) {
          ev.preventDefault();
          if ($("cmd-modal").hidden) openCommandPalette();
          else closeModal("cmd-modal");
        }
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && ev.key.toLowerCase() === "f") {
        if (state.authenticated) {
          ev.preventDefault();
          if (state.zenMode) exitZenMode();
          else enterZenMode();
        }
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") {
        const anyModalOpen =
          document.body.classList.contains("is-modal-open") ||
          Array.from(document.querySelectorAll(".modal-overlay")).some((m) =>
            window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(m) : !m.hidden
          );
        if (state.authenticated && state.activeView === "today" && !anyModalOpen) {
          ev.preventDefault();
          saveCurrentEntry();
        }
      }
      if (ev.altKey && !ev.ctrlKey && !ev.metaKey && ev.key.toLowerCase() === "n") {
        if (state.authenticated) {
          ev.preventDefault();
          openModal("quick-modal");
          window.setTimeout(() => $("quick-text-input")?.focus(), 60);
        }
      }
      if (ev.altKey && !ev.ctrlKey && !ev.metaKey && /^[1-6]$/.test(ev.key)) {
        if (state.authenticated && state.activeView === "today" && !document.body.classList.contains("is-modal-open")) {
          const targetIdx = Number(ev.key) - 1;
          const ta = $("grid-diary-board")?.querySelectorAll(".grid-textarea")?.[targetIdx];
          if (ta) {
            ev.preventDefault();
            ta.scrollIntoView({ behavior: "smooth", block: "center" });
            window.setTimeout(() => ta.focus(), 100);
          }
        }
      }
      if (ev.key === "Escape") {
        if (privacyVeilOpen) {
          togglePrivacyVeil(false);
          return;
        }
        const goodnightVeil = $("goodnight-ritual-veil");
        if (goodnightVeil && !goodnightVeil.hidden) {
          if (window.StudyCraft?.closeGoodnightRitual) {
            window.StudyCraft.closeGoodnightRitual(false);
          } else {
            goodnightVeil.classList.remove("is-open");
            goodnightVeil.hidden = true;
          }
          document.body.classList.remove("is-modal-open");
          return;
        }
        // 1. Dismiss ANY active floating popover / HUD / inline menu first (never leaks into Privacy Veil or Reader!)
        if (closeAllPopovers(null)) {
          state.lastEscTime = 0;
          return;
        }
        if (!$("wikilink-menu").hidden) {
          hideWikiLinkMenu();
          return;
        }
        if (!$("slash-menu").hidden) {
          hideSlashMenu();
          return;
        }
        // 2. Dismiss topmost modal (including bird-journal-modal & pigeon-letter-modal!)
        const order = [
          "pigeon-letter-modal",
          "bird-journal-modal",
          "book-delete-modal",
          "public-essay-modal",
          "diary-photo-modal",
          "diary-lock-modal",
          "diary-burn-modal",
          "diary-book-modal",
          "book-dossier-modal",
          "chronicle-modal",
          "capsule-modal",
          "cmd-modal",
          "poster-modal",
          "flashcard-modal",
          "insight-modal",
          "quick-modal",
          "habit-modal",
          "settings-modal",
          "entry-modal"
        ];
        let closedAny = false;
        for (const id of order) {
          const modalEl = $(id);
          const isModalOpen = window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(modalEl) : Boolean(modalEl && !modalEl.hidden);
          if (isModalOpen) {
            closeModal(id);
            closedAny = true;
            break;
          }
        }
        if (closedAny || window.StudyMotion?.hasAnyExiting?.()) {
          state.lastEscTime = 0;
          return;
        }
        // 3. Reader overlay (closes right-drawer / TOC / typo first, then reader)
        if ($("sanctuary-reader-overlay") && !$("sanctuary-reader-overlay").hidden) {
          state.lastEscTime = 0;
          window.StudyReader?.handleEscape?.();
          return;
        }
        // 4. Zen focus or typing mode
        if (state.zenMode) {
          state.lastEscTime = 0;
          exitZenMode();
          return;
        }
        if (document.body.classList.contains("is-zen-typing")) {
          state.lastEscTime = 0;
          document.body.classList.remove("is-zen-typing");
          return;
        }
        // 5. Only when workspace is completely clear, arm 480ms double-Esc Privacy Curtain
        if (state.authenticated) {
          const now = Date.now();
          if (now - state.lastEscTime < 480) {
            state.lastEscTime = 0;
            togglePrivacyVeil(true);
          } else {
            state.lastEscTime = now;
          }
        }
      }
      if (!$("entry-modal").hidden && $("insight-modal").hidden && $("poster-modal").hidden && $("cmd-modal").hidden && !isTypingTarget(ev.target)) {
        if (ev.key === "ArrowLeft" && state.modalEntryIndex > 0) {
          state.modalEntryIndex--;
          renderEntryModalContent();
        } else if (ev.key === "ArrowRight" && state.modalEntryIndex < state.modalEntryList.length - 1) {
          state.modalEntryIndex++;
          renderEntryModalContent();
        }
      }
    });
  }

  /* ======================== DIARY & ATELIER MODULE BRIDGE ======================== */
  function appendToTodayGlimmer(text) {
    const clean = String(text || "").trim();
    if (!clean) return;
    const todayStr = getTodayStr();
    switchView("today");
    if (state.selectedDate !== todayStr) {
      loadDateIntoEditor(todayStr);
    }
    if (!state.editor.grids || !state.editor.grids.length) return;
    const prev = (state.editor.grids[0].content || "").trim();
    state.editor.grids[0].content = prev ? `${prev}\n${clean}` : clean;
    renderGridDiaryBoard();
    setDirtyState(true);
    updateWordStat();
    showToast("已摘录至今日六格「01 今日微光」，别忘了保存手札", 2200);
  }

  function closeAllPopovers(exceptId = null) {
    let closedAny = false;
    const isElOpen = (el) => (window.StudyMotion?.isOpen ? window.StudyMotion.isOpen(el) : Boolean(el && !el.hidden));
    const hideEl = (el) => {
      if (window.StudyMotion?.hideWithExit) window.StudyMotion.hideWithExit(el);
      else el.hidden = true;
    };
    const hidePair = (popId, btnIds = [], bodyClass = "") => {
      if (exceptId === popId) return;
      const pop = $(popId);
      if (isElOpen(pop)) {
        hideEl(pop);
        closedAny = true;
        for (const bid of btnIds) $(bid)?.setAttribute("aria-expanded", "false");
        if (bodyClass) document.body.classList.remove(bodyClass);
      }
    };

    hidePair("study-portal-menu", ["study-portal-btn-desk", "study-portal-btn-mob"]);
    hidePair("study-space-menu", ["study-space-btn", "mobile-space-btn"]);
    hidePair("ambient-light-popover", ["ambient-lamp-btn"]);
    hidePair("study-desk-popover", ["study-desk-btn"]);
    hidePair("dock-more-menu", ["dock-more-btn"], "is-dock-menu-open");
    hidePair("vinyl-mixer-popover", ["vinyl-mixer-btn", "vinyl-mixer-btn-mob"]);
    syncAmbientDockPopoverClass();
    hidePair("brass-clip-popover");

    if (exceptId !== "window-scene-popover") {
      const winPop = $("window-scene-popover");
      if (isElOpen(winPop)) {
        closedAny = true;
        if (window.StudyAtelier?.closeWindowPopover) window.StudyAtelier.closeWindowPopover();
        else hideEl(winPop);
      }
    }
    if (exceptId !== "spine-color-popover") {
      const spinePop = $("spine-color-popover");
      if (isElOpen(spinePop)) {
        closedAny = true;
        if (window.StudyCraft?.closeSpineColorPopover) window.StudyCraft.closeSpineColorPopover(true);
        else hideEl(spinePop);
      }
    }
    if (exceptId !== "lamp-hover-hud") {
      const lampDock = $("desk-lamp-fixture-dock");
      if (lampDock && lampDock.classList.contains("is-hud-open")) {
        lampDock.classList.remove("is-hud-open");
        closedAny = true;
      }
    }
    if (exceptId !== "tea-hover-hud") {
      const teaDock = $("desk-tea-dock");
      if (teaDock && teaDock.classList.contains("is-hud-open")) {
        teaDock.classList.remove("is-hud-open");
        closedAny = true;
      }
    }
    return closedAny;
  }

  function getCurrentWeatherText() {
    const label = ($("weather-live-badge") || $("weather-status-label"))?.textContent?.trim() || "";
    if (!label || /未开启|刷新中|加载|感知中|同步|定位/.test(label)) return "";
    return label;
  }

  function getCurrentModalEntry() {
    if (!Array.isArray(state.modalEntryList)) return null;
    return state.modalEntryList[state.modalEntryIndex] || null;
  }

  function getCurrentDossierBook() {
    const books = buildGroupedBooks();
    return books.find((b) => b.key === state.activeDossierBookKey) || null;
  }

  window.StudyDiaryBridge = {
    state,
    apiFetch,
    showToast,
    getStudyClockNow,
    getTodayStr,
    switchView,
    switchVaultTab: (tabName) => window.__studySwitchVaultTab?.(tabName),
    switchStatsTab: (tabName) => window.__studySwitchStatsTab?.(tabName),
    openModal,
    closeModal,
    openInsightModal,
    openEntryModal,
    openBookDossier,
    openDeleteBookModal,
    openQuickModal: () => {
      const inp = $("quick-text-input");
      if (inp) inp.value = "";
      openModal("quick-modal");
      window.setTimeout(() => $("quick-text-input")?.focus(), 60);
    },
    handleSlashCheck,
    handleSlashKeydown,
    hideSlashMenu,
    handleSmartListEnter,
    getTextareaCaretViewportRect,
    toggleVoiceCapture,
    openFlashcardModal: openFlashcardDeck,
    appendToTodayGlimmer,
    getCurrentWeatherText,
    getCurrentModalEntry,
    getCurrentDossierBook,
    renderTodayWorkspace,
    renderGridDiaryBoard,
    setDirtyState,
    updateWordStat,
    syncAllSliders,
    studySoundscape,
    buildGroupedBooks,
    normalizeBookKey,
    upsertBookCatalogEntry,
    upsertLocalEntry,
    renderVaultView,
    renderAllAuxiliaryViews,
    renderBookDossier,
    renderHabitStrip,
    renderStatsView,
    toggleHabit,
    isHabitDoneOn,
    BOOK_CATEGORY_LABELS,
    BOOK_CATEGORY_ORDER,
    normalizeBookCategory,
    BOOK_STATUS_LABELS,
    navigateWikiLink,
    openCapsuleReader,
    renderCapsulesPanel,
    markManualWeatherOverride,
    refreshLiveWeatherNow: () => fetchAndApplyWeather({ forceRefresh: true, silent: false }),
    onWindowSceneChanged: () => {
      if (state.preferences.weatherEnabled && state.preferences.weatherMode === "scene") {
        manualWeatherOverride = false;
        fetchAndApplyWeather({ forceRefresh: false, silent: true });
      }
    },
    getLiveWeatherSnapshot: () => (lastResolvedWeather ? { ...lastResolvedWeather, manualOverride: manualWeatherOverride } : null),
    toggleIncenseTimer,
    startIncenseForMinutes,
    isIncenseBurning: () => Boolean(state.incenseTimer),
    getIncenseClockText: () => $("incense-clock")?.textContent?.trim() || "",
    stopIncenseIfBurning: () => {
      if (state.incenseTimer) toggleIncenseTimer();
    },
    getApiBase: () => API_BASE,
    getSelectedDate: () => state.selectedDate,
    getLightMode: () => state.lightMode,
    ensureStudyReaderLoaded,
    STUDY_CONSTRAINTS,
    closeAllPopovers,
    syncAmbientDockPopoverClass,
    showAuthBanner
  };

  /* ======================== ZERO-CUT WITHNANA PORTAL BRIDGE ======================== */
  try {
    if (window.parent && window.parent !== window && window.parent.location?.origin === window.location.origin) {
      window.parent.postMessage({ type: "wn-portal-ready" }, window.location.origin);
      if (!window.__WN_PORTAL_BRIDGE_ACTIVE) {
        window.__WN_PORTAL_BRIDGE_ACTIVE = true;
        document.addEventListener("click", (ev) => {
          if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
          const a = ev.target?.closest?.("a[href]");
          if (!a || a.hasAttribute("download") || a.target === "_blank") return;
          const rawHref = a.getAttribute("href") || "";
          if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("javascript:")) return;
          try {
            const u = new URL(rawHref, window.location.href);
            if (u.origin !== window.location.origin) return;
            if (/^\/withnana(\/|$)/.test(u.pathname)) {
              ev.preventDefault();
              window.parent.postMessage({ type: "wn-portal-nav", target: "cottage", href: rawHref }, window.location.origin);
            } else if (/^\/gym(\/|$)/.test(u.pathname)) {
              ev.preventDefault();
              window.parent.postMessage({ type: "wn-portal-nav", target: "gym", href: rawHref }, window.location.origin);
            } else if (!/^\/journal(\/|$)/.test(u.pathname)) {
              ev.preventDefault();
              window.parent.postMessage({ type: "wn-portal-top", href: u.href }, window.location.origin);
            }
          } catch {}
        }, true);
      }
    }
  } catch {}

  /* ======================== INIT ======================== */
  const exportMdLink = $("export-md-link");
  const exportJsonLink = $("export-json-link");
  if (exportMdLink) exportMdLink.href = `${API_BASE}/export?format=markdown`;
  if (exportJsonLink) exportJsonLink.href = `${API_BASE}/export?format=json`;
  initTheme();
  initSpecularSheen();
  bindEvents();
  if (window.StudyDiary && typeof window.StudyDiary.init === "function") {
    window.StudyDiary.init();
  }
  SSO?.subscribe({
    onLogout: applyRemoteLogoutLock,
    onLogin: () => {
      if (!state.authenticated) {
        checkSessionOnBoot().then(() => window.requestAnimationFrame(syncAllSliders));
      }
    }
  });
  window.addEventListener("study:seal-updated", () => {
    if (!$("entry-modal")?.hidden && state.modalEntryList?.length) renderEntryModalContent();
    if (!$("poster-modal")?.hidden && state.posterData) renderPosterCanvas();
  });
  checkSessionOnBoot().then(() => window.requestAnimationFrame(syncAllSliders));
})();
