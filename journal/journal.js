(function () {
  "use strict";

  const IS_LOCAL_HOST = ["127.0.0.1", "localhost"].includes(window.location.hostname);
  const API_BASE = IS_LOCAL_HOST
    ? "/api/journal"
    : "https://journal-api.zhenguowang.dpdns.org/api/journal";
  const DARK_STORAGE_KEY = "homepage-dark-mode";
  const DRAFT_PREFIX = "journal-draft-v1:";

  const TEMPLATE_META = {
    daily: {
      label: "每日格志",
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

  const BOOK_STATUS_LABELS = {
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

  const state = {
    authenticated: false,
    user: null,
    activeView: "today",
    vaultTab: "insights",
    reviewMode: "cards",
    calendarYear: new Date().getFullYear(),
    calendarMonth: new Date().getMonth(),
    trendRange: 14,
    zenMode: false,
    zenGridIndex: null,

    // Cloud synced data
    entries: [],
    habits: [],
    habitLogs: [],
    insights: [],
    preferences: {
      reminderEnabled: true,
      reminderTime: "22:00",
      reminderMessage: "夜色渐深，花三分钟记录今日的微光与思考，让这一天温柔落锚。",
      defaultTemplate: "daily"
    },

    // Current editor working copy
    selectedDate: getTodayStr(),
    editor: createEmptyEditor(getTodayStr(), "daily"),
    isDirty: false,
    isSaving: false,
    autoSaveTimer: null,

    // Filters & modal cursors
    reviewFilterType: "all",
    reviewSearch: "",
    reviewTag: "",
    reviewMonth: "",
    insightCategory: "all",
    insightMastery: "all",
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
    posterTheme: "porcelain",
    slashTarget: null,
    slashIndex: 0
  };

  /* ======================== UTILITIES ======================== */
  function $(id) {
    return document.getElementById(id);
  }

  function getTodayStr() {
    const d = new Date();
    return formatDate(d);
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
        .replace(/\*([^*]+)\*/g, "<em>$1</em>");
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
          ? { bookTitle: "", author: "", status: "reading", rating: 0, progress: "", quote: "" }
          : null
    };
  }

  function showToast(msg, duration = 2200) {
    const el = $("journal-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    el.classList.add("is-visible");
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => {
      el.classList.remove("is-visible");
      window.setTimeout(() => {
        el.hidden = true;
      }, 200);
    }, duration);
  }

  async function apiFetch(pathname, options = {}) {
    const opts = {
      credentials: IS_LOCAL_HOST ? "same-origin" : "include",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {})
      },
      ...options
    };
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

  /* ======================== THEME SYNC ======================== */
  function setDarkMode(enabled) {
    document.documentElement.classList.remove("dark-mode-init");
    document.body.classList.toggle("dark-mode", enabled);
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(enabled));
      const ico = btn.querySelector("svg.sf-ico");
      if (ico) {
        ico.outerHTML = enabled ? SVG_ICONS.sun : SVG_ICONS.moon;
      }
      const label = btn.querySelector("[data-theme-label]");
      const shortLabel = btn.querySelector("[data-theme-short]");
      if (label) {
        label.textContent = enabled ? "切换浅色模式" : "切换深色模式";
      } else if (shortLabel) {
        shortLabel.textContent = enabled ? "浅色" : "深色";
      }
    });
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", enabled ? "#081119" : "#1d4862");
    try {
      localStorage.setItem(DARK_STORAGE_KEY, enabled ? "1" : "0");
    } catch {
      // ignore
    }
  }

  function initTheme() {
    let dark = false;
    try {
      dark = localStorage.getItem(DARK_STORAGE_KEY) === "1";
    } catch {
      dark = false;
    }
    setDarkMode(dark);
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setDarkMode(!document.body.classList.contains("dark-mode"));
      });
    });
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

  function showAuthGate() {
    state.authenticated = false;
    state.user = null;
    $("auth-gate").hidden = false;
    $("app-shell").hidden = true;
    const pwdInput = $("login-password");
    if (pwdInput) pwdInput.value = "";
  }

  function showAppShell() {
    $("auth-gate").hidden = true;
    $("app-shell").hidden = false;
    if (state.user) {
      $("sidebar-username").textContent = `@${state.user.username} · 海洋书房`;
    }
  }

  async function checkSessionOnBoot() {
    try {
      const health = await apiFetch("/health");
      if (health.status === 404) {
        showAuthGate();
        showAuthBanner(
          "私人反思空间服务端尚未连接，请稍后重试或完成私有后端绑定后登录。",
          true
        );
        return;
      }
      if (health.ok && health.data && !health.data.configured) {
        showAuthGate();
        showAuthBanner("服务端已连通，但尚未完成账号安全密钥配置。", true);
        return;
      }
      if (health.ok && health.data && health.data.authenticated) {
        const me = await apiFetch("/auth/me");
        if (me.ok && me.data?.authenticated) {
          state.authenticated = true;
          state.user = me.data.user;
          await bootstrapWorkspace();
          return;
        }
      }
    } catch {
      showAuthGate();
      showAuthBanner("无法连接到反思后端服务，请检查网络或 Cloudflare Worker 路由配置。", true);
      return;
    }
    showAuthGate();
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
      await bootstrapWorkspace();
      showToast("欢迎回到海洋书房");
    } catch {
      showAuthBanner("网络异常，请稍后重试。");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "进入私人反思空间";
    }
  }

  async function handleLogout() {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    state.entries = [];
    state.habits = [];
    state.habitLogs = [];
    state.insights = [];
    closeAllModals();
    showAuthGate();
    showToast("已安全退出登录");
  }

  /* ======================== BOOTSTRAP & SYNC ======================== */
  async function bootstrapWorkspace() {
    const res = await apiFetch("/bootstrap");
    if (!res.ok) {
      if (res.status === 401) {
        showAuthGate();
        return;
      }
      showToast(res.data?.error || "加载数据失败");
      return;
    }
    state.entries = res.data.entries || [];
    state.habits = res.data.habits || [];
    state.habitLogs = res.data.habitLogs || [];
    state.insights = res.data.insights || [];
    state.preferences = { ...state.preferences, ...(res.data.preferences || {}) };

    showAppShell();
    updateCompanionHeader();
    pickMemoryEcho();
    loadDateIntoEditor(state.selectedDate);
    renderAllAuxiliaryViews();
    checkGentleCallouts();
    startGentleReminderLoop();
    window.requestAnimationFrame(syncAllSliders);
  }

  function setDirtyState(dirty, scheduleSync = true) {
    state.isDirty = dirty;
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
      saveLocalDraft();
      if (scheduleSync) scheduleAutoSave();
    } else if (state.autoSaveTimer) {
      window.clearTimeout(state.autoSaveTimer);
      state.autoSaveTimer = null;
    }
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
    }, 2200);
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
    const hour = new Date().getHours();
    let timeLabel = "静思时刻";
    let greeting = "你好，给思绪留一处温柔的港湾。";
    let whisper = "写下今天最触动你的一个格子，就是送给未来自己的锚点。";

    if (hour >= 5 && hour < 9) {
      timeLabel = "清晨航程 · MORNING";
      greeting = "早安，新的一天从清晰的目标开始。";
      whisper = "可以先填好今天的「明日/今日锚点」，或补记昨晚沉淀下来的一句想法。";
    } else if (hour >= 9 && hour < 12) {
      timeLabel = "深水专注 · FORENOON";
      greeting = "上午好，愿你守住属于自己的深海专注时段。";
      whisper = "遇到灵光一闪的实验想法或金句，随时点右下角 ⚡ 闪念速记。";
    } else if (hour >= 12 && hour < 18) {
      timeLabel = "午后巡航 · AFTERNOON";
      greeting = "午后安好，适时停顿本身就是高效的一部分。";
      whisper = "花一分钟觉察一下此刻的精力与情绪，调整好下午的节奏。";
    } else if (hour >= 18 && hour < 22) {
      timeLabel = "傍晚收锚 · EVENING";
      greeting = "辛苦了一天，慢慢梳理今天的收获与微光吧。";
      whisper = "不必追求长篇大论，三两句诚实的复盘就足以带来复利。";
    } else {
      timeLabel = "深夜港湾 · LATE NIGHT";
      greeting = "夜深了，记下两三句今日锚点就可以安心休息。";
      whisper = "放下未尽的完美主义，明天依然有充裕的时间继续远航。";
    }

    $("companion-time-label").textContent = timeLabel;
    $("companion-greeting").textContent = greeting;
    $("companion-whisper").textContent = whisper;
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
      const now = new Date();
      if (now.getHours() > rh || (now.getHours() === rh && now.getMinutes() >= rm)) {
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
          grids: (target.grids && target.grids.length ? target.grids : tpl.grids).map((g, i) => ({
            id: g.id || `g_${i + 1}`,
            prompt: g.prompt || "",
            placeholder: tpl.grids[i]?.placeholder || "写下你的思考与感悟……",
            content: g.content || ""
          })),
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
        state.editor.bookMeta = { bookTitle: "", author: "", status: "reading", rating: 0, progress: "", quote: "" };
      }
      $("book-title-input").value = state.editor.bookMeta.bookTitle || "";
      $("book-author-input").value = state.editor.bookMeta.author || "";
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
    renderGridDiaryBoard();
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

  function autoResizeTextarea(ta) {
    ta.style.height = "auto";
    ta.style.height = Math.max(102, ta.scrollHeight) + "px";
  }

  function renderGridDiaryBoard() {
    const board = $("grid-diary-board");
    board.innerHTML = "";

    state.editor.grids.forEach((grid, idx) => {
      const card = document.createElement("article");
      card.className = `grid-card${grid.content && grid.content.trim() ? " has-content" : ""}${state.zenGridIndex === idx ? " is-focused-grid" : ""}`;

      const numStr = String(idx + 1).padStart(2, "0");
      card.innerHTML = `
        <div class="grid-card-head">
          <span class="grid-index">${numStr}</span>
          <input
            class="grid-prompt-input"
            type="text"
            value="${escapeHtml(grid.prompt)}"
            aria-label="格子引导问题 ${idx + 1}"
            maxlength="120"
          >
          <div class="grid-card-tools">
            <button class="grid-tool-btn" type="button" data-focus-grid title="禅意单格专注写作" aria-label="单格专注">${SVG_ICONS.expand}</button>
            <button class="grid-tool-btn" type="button" data-dice title="随机换一个反思问题" aria-label="换一个问题">${SVG_ICONS.shuffle}</button>
            <button class="grid-tool-btn" type="button" data-distill title="提炼为个人知识/原则卡" aria-label="提炼为知识卡">${SVG_ICONS.sparkle}</button>
            ${state.editor.grids.length > 1 ? `<button class="grid-tool-btn" type="button" data-remove title="移除此格" aria-label="移除此格">${SVG_ICONS.close}</button>` : ""}
          </div>
        </div>
        <textarea
          class="grid-textarea"
          placeholder="${escapeHtml(grid.placeholder || "写下一两句此刻的思考与收获……（输入 / 呼出快捷插入）")}"
        >${escapeHtml(grid.content || "")}</textarea>
      `;

      const promptInput = card.querySelector(".grid-prompt-input");
      const textarea = card.querySelector(".grid-textarea");

      promptInput.addEventListener("input", () => {
        state.editor.grids[idx].prompt = promptInput.value;
        setDirtyState(true);
      });

      textarea.addEventListener("input", () => {
        state.editor.grids[idx].content = textarea.value;
        card.classList.toggle("has-content", Boolean(textarea.value.trim()));
        autoResizeTextarea(textarea);
        setDirtyState(true);
        updateWordStat();
        handleSlashCheck(textarea, idx);
      });

      textarea.addEventListener("keydown", (ev) => {
        handleSlashKeydown(ev, textarea, idx);
      });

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
          state.editor.grids.splice(idx, 1);
          setDirtyState(true);
          renderGridDiaryBoard();
          updateWordStat();
        });
      }

      board.appendChild(card);
      autoResizeTextarea(textarea);
    });
  }

  function updateWordStat() {
    const wc = countWords(state.editor);
    const filledGrids = state.editor.grids.filter((g) => g.content && g.content.trim()).length;
    let gentleMsg = "写下一句即刻落锚";
    if (wc > 0 && wc < 40) gentleMsg = "很棒的开始，写下一句就是今日的锚点";
    else if (wc >= 40 && wc < 180) gentleMsg = "思绪清澈，持续沉淀中";
    else if (wc >= 180) gentleMsg = "今日深度反思已非常丰盈";
    $("editor-word-stat").textContent = `${wc} 字 · 已写 ${filledGrids}/${state.editor.grids.length} 格 · ${gentleMsg}`;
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
      state.editor = createEmptyEditor(state.selectedDate, nextType);
    } else if (state.editor.id) {
      // Starting a new entry of another template on the same date (e.g., adding a Reading Note)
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
    const wc = countWords(state.editor);
    const hasBook = state.editor.bookMeta && state.editor.bookMeta.bookTitle;
    if (wc === 0 && !hasBook) {
      if (!silent) showToast("先在任意一个格子里写下一句话再保存吧");
      return;
    }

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

    try {
      const payload = {
        id: state.editor.id || undefined,
        entryDate: state.editor.entryDate,
        templateType: state.editor.templateType,
        title: state.editor.title,
        mood: state.editor.mood,
        energy: state.editor.energy,
        tags: state.editor.tags,
        isStarred: state.editor.isStarred,
        grids: state.editor.grids.map(({ id, prompt, content }) => ({ id, prompt, content })),
        bookMeta: state.editor.templateType === "reading" ? state.editor.bookMeta : null
      };

      const endpoint = state.editor.id ? `/entries/${encodeURIComponent(state.editor.id)}` : "/entries";
      const method = state.editor.id ? "PUT" : "POST";
      const res = await apiFetch(endpoint, { method, body: JSON.stringify(payload) });

      if (!res.ok) {
        if (res.status === 401) {
          showAuthGate();
          showAuthBanner("会话已过期，请重新登录。");
          return;
        }
        if (!silent) showToast(res.data?.error || "保存失败，草稿已保留在本地");
        return;
      }

      const saved = res.data.entry;
      upsertLocalEntry(saved);
      state.editor.id = saved.id;
      clearLocalDraft(saved.entryDate, saved.templateType);
      setDirtyState(false, false);

      const now = new Date();
      const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      if (syncPill) syncPill.textContent = `已同步 · ${hm}`;

      // Reflect auto-checked habit locally too
      if (saved.wordCount > 0 && state.habits.some((h) => h.id === "habit_reflect" && !h.archived)) {
        if (!state.habitLogs.some((l) => l.habitId === "habit_reflect" && l.logDate === saved.entryDate)) {
          state.habitLogs.push({
            habitId: "habit_reflect",
            logDate: saved.entryDate,
            completed: true,
            note: "auto"
          });
        }
      }

      // Avoid interrupting focus/caret on silent auto-save; only refresh auxiliary chrome
      renderHabitStrip();
      renderDayEntriesStrip();
      renderAllAuxiliaryViews();
      hideGentleCallout();
      if (!silent) {
        renderTodayWorkspace();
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
    }
  }

  function upsertLocalEntry(entry) {
    const idx = state.entries.findIndex((e) => e.id === entry.id);
    if (idx >= 0) state.entries[idx] = entry;
    else state.entries.unshift(entry);
    state.entries.sort((a, b) => (b.entryDate + b.updatedAt).localeCompare(a.entryDate + a.updatedAt));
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
      btn.className = `habit-pill${done ? " is-done" : ""}`;
      btn.setAttribute("aria-pressed", String(done));
      btn.innerHTML = `${renderHabitIcon(h)}<span>${escapeHtml(h.name)}</span><span class="habit-check-badge">${done ? SVG_ICONS.check : SVG_ICONS.plus}</span>`;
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

  async function toggleHabit(habitId, logDate, nextState) {
    // Optimistic UI update
    const idx = state.habitLogs.findIndex((l) => l.habitId === habitId && l.logDate === logDate);
    if (nextState) {
      if (idx >= 0) state.habitLogs[idx].completed = true;
      else state.habitLogs.push({ habitId, logDate, completed: true, note: "" });
    } else if (idx >= 0) {
      state.habitLogs.splice(idx, 1);
    }
    renderHabitStrip();
    renderStatsView();

    const res = await apiFetch("/habit-logs/toggle", {
      method: "POST",
      body: JSON.stringify({ habitId, logDate, completed: nextState })
    });
    if (!res.ok) {
      showToast("打卡同步失败，请稍后重试");
    } else if (nextState) {
      const habit = state.habits.find((h) => h.id === habitId);
      showToast(`${habit ? habit.name : "习惯"} 已打卡 ✓`, 1300);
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
      row.querySelector("[data-toggle-archive]").addEventListener("click", async () => {
        const res = await apiFetch(`/habits/${encodeURIComponent(h.id)}`, {
          method: "PUT",
          body: JSON.stringify({ archived: !h.archived })
        });
        if (res.ok) {
          h.archived = res.data.habit.archived;
          renderHabitManager();
          renderHabitStrip();
          renderStatsView();
        }
      });
      row.querySelector("[data-delete-habit]").addEventListener("click", async () => {
        if (!window.confirm(`确定删除习惯「${h.name}」及其历史打卡记录吗？`)) return;
        const res = await apiFetch(`/habits/${encodeURIComponent(h.id)}`, { method: "DELETE" });
        if (res.ok) {
          state.habits = state.habits.filter((x) => x.id !== h.id);
          state.habitLogs = state.habitLogs.filter((l) => l.habitId !== h.id);
          renderHabitManager();
          renderHabitStrip();
          renderStatsView();
          showToast("已删除习惯");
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
    $("nav-badge-review").textContent = String(state.entries.length);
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

      const dayHabitCount = state.habitLogs.filter((l) => l.logDate === entry.entryDate && l.completed).length;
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
      grid.appendChild(card);
    });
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

    body.innerHTML = html;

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

  /* ======================== VIEW 3: VAULT & BOOKSHELF ======================== */
  function renderVaultView() {
    const books = state.entries.filter((e) => e.templateType === "reading");
    $("vault-insights-count").textContent = String(state.insights.length);
    $("vault-books-count").textContent = String(books.length);
    $("nav-badge-vault").textContent = String(state.insights.length + books.length);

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
          <p>在任意每日格志点击「✦」即可把宝贵思考提炼成可复用的个人原则卡片。</p>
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

    // Bookshelf grid
    const shelf = $("bookshelf-grid");
    shelf.innerHTML = "";
    if (!books.length) {
      shelf.innerHTML = `
        <div class="empty-state">
          <strong>书架还没有读书心得</strong>
          <p>点击右上角「+ 记读书心得」，把读过的好书与核心论文沉淀成自己的思考。</p>
        </div>
      `;
    } else {
      books.forEach((bookEntry, idx) => {
        const meta = bookEntry.bookMeta || {};
        const statusLabel = BOOK_STATUS_LABELS[meta.status] || "阅读中";
        const progressSuffix =
          meta.progress && meta.progress.trim() !== statusLabel ? ` · ${meta.progress}` : "";
        const firstGrid = (bookEntry.grids || []).find((g) => g.content && g.content.trim());
        const reflectionPreview = firstGrid
          ? `${firstGrid.prompt}：${firstGrid.content.trim()}`
          : bookEntry.title || "点击弹窗精读完整读书心得";
        const stars = meta.rating ? "★".repeat(meta.rating) + "☆".repeat(5 - meta.rating) : "未评分";
        const card = document.createElement("article");
        card.className = "book-card";
        card.tabIndex = 0;
        card.innerHTML = `
          <div class="book-card-head">
            <div>
              <h3 class="book-card-title">${escapeHtml(meta.bookTitle || bookEntry.title || "未命名书目")}</h3>
              <div class="book-card-author">${escapeHtml(meta.author || "作者未填")}${escapeHtml(progressSuffix)}</div>
            </div>
            <span class="type-badge reading">${escapeHtml(statusLabel)}</span>
          </div>
          <div style="color:#d4963a;font-size:0.9rem;">${stars}</div>
          ${meta.quote ? `<div class="book-quote-box">“${escapeHtml(meta.quote)}”</div>` : ""}
          <div class="review-excerpt-item">${escapeHtml(reflectionPreview)}</div>
          <div class="review-card-foot">
            <span>${escapeHtml(bookEntry.entryDate)}</span>
            <span>点击弹窗精读 →</span>
          </div>
        `;
        card.addEventListener("click", () => openEntryModal(books, idx));
        shelf.appendChild(card);
      });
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
    renderOceanHeatmap();
    renderMoodEnergyChart(state.trendRange);
    renderHabitStatsBars();
    renderTagAndTemplateStats();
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

    const today = new Date();
    const totalWeeks = 38;
    const endDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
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

    const points = dates.map((d) => {
      const dayEntries = state.entries.filter((e) => e.entryDate === d);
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
          <div class="hstat-fill" style="width:${pct}%"></div>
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
              <div class="hstat-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderAllAuxiliaryViews() {
    renderReviewWall();
    renderVaultView();
    renderStatsView();
  }

  /* ======================== NAVIGATION & MODALS ======================== */
  const VIEW_TITLES = {
    today: "今日格志",
    review: "时光回顾",
    vault: "读书与沉淀",
    stats: "成长统计"
  };

  function switchView(viewName) {
    if (!VIEW_TITLES[viewName]) return;
    if (state.zenMode && viewName !== "today") exitZenMode();
    state.activeView = viewName;
    document.querySelectorAll(".workspace-view").forEach((sec) => {
      const active = sec.id === `view-${viewName}`;
      sec.hidden = !active;
      sec.classList.toggle("is-active", active);
    });
    document.querySelectorAll("[data-view]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.view === viewName);
    });
    $("mobile-view-title").textContent = VIEW_TITLES[viewName];

    if (viewName === "review") {
      renderReviewWall();
      if (state.reviewMode === "calendar") renderMonthCalendar();
    }
    if (viewName === "vault") renderVaultView();
    if (viewName === "stats") renderStatsView();
    window.scrollTo({ top: 0, behavior: "instant" });
    window.requestAnimationFrame(syncAllSliders);
  }

  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.hidden = false;
    document.body.classList.add("is-modal-open");
  }

  function closeModal(id) {
    const el = $(id);
    if (!el) return;
    el.hidden = true;
    if (id === "entry-modal") hideSelectionPop();
    const anyOpen = Array.from(document.querySelectorAll(".modal-overlay")).some((m) => !m.hidden);
    if (!anyOpen) document.body.classList.remove("is-modal-open");
  }

  function closeAllModals() {
    document.querySelectorAll(".modal-overlay").forEach((m) => {
      m.hidden = true;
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
    slider.style.width = `${active.offsetWidth}px`;
    slider.style.transform = `translateX(${active.offsetLeft}px)`;
  }

  function syncAllSliders() {
    document.querySelectorAll(".template-tabs, .vault-subtabs, .range-switch").forEach(syncSegmentedGroup);
  }

  function initSpecularSheen() {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    document.addEventListener(
      "pointermove",
      (ev) => {
        const card = ev.target.closest?.(".grid-card, .review-card, .insight-card, .book-card, .kpi-card");
        if (!card) return;
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${(ev.clientX - rect.left).toFixed(0)}px`);
        card.style.setProperty("--my", `${(ev.clientY - rect.top).toFixed(0)}px`);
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
    start() {
      if (this.playing) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        showToast("当前浏览器不支持音频合成");
        return;
      }
      const ctx = this.ctx || new AudioCtx();
      this.ctx = ctx;
      if (ctx.state === "suspended") ctx.resume();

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
        window.setTimeout(() => {
          try { src?.stop(); lfo?.stop(); } catch {}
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
    label.textContent = oceanAudio.playing ? "海浪声 · 聆听中" : "海浪声";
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
      { group: "快捷动作", title: "开启知识卡片温故练习", sub: "Spaced Review", run: () => openFlashcardDeck() },
      { group: "快捷动作", title: "随机漫步一篇历史反思", sub: "Serendipity", run: () => { if (state.entries.length) openEntryModal(state.entries, Math.floor(Math.random() * state.entries.length)); else showToast("暂无历史记录"); } },
      { group: "视图跳转", title: "今日格志工作台", sub: "Today", run: () => switchView("today") },
      { group: "视图跳转", title: "时光回顾 · 卡片墙与月历", sub: "Archive", run: () => switchView("review") },
      { group: "视图跳转", title: "读书书架与认知沉淀库", sub: "Vault", run: () => switchView("vault") },
      { group: "视图跳转", title: "成长统计与海洋热力图", sub: "Analytics", run: () => switchView("stats") },
      { group: "系统设置", title: "切换深色 / 浅色模式", sub: "Theme", run: () => setDarkMode(!document.body.classList.contains("dark-mode")) },
      { group: "系统设置", title: "温柔提醒与 Markdown / JSON 备份", sub: "Settings", run: () => openModal("settings-modal") },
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
    porcelain: { bg: "#f9fbfc", card: "#ffffff", border: "rgba(31,100,136,0.22)", accent: "#1f6488", title: "#111b24", text: "#2e3a44", muted: "#647482" },
    midnight: { bg: "#081119", card: "#0f1c28", border: "rgba(114,200,236,0.26)", accent: "#72c8ec", title: "#f2f7fb", text: "#cfe0ec", muted: "#849eb0" },
    paper: { bg: "#f4efe6", card: "#fbf8f2", border: "rgba(154,105,57,0.28)", accent: "#9a6939", title: "#231d16", text: "#3d342a", muted: "#7e7162" }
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

    ctx.textAlign = "right";
    ctx.fillStyle = theme.accent;
    ctx.font = '600 24px "Noto Serif SC", Georgia, serif';
    ctx.fillText("海洋书房 · 反思手札", W - 126, H - 142);
    ctx.textAlign = "left";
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
  }

  /* ======================== SLASH COMMANDS (/) ======================== */
  const SLASH_COMMANDS = [
    { key: "/time", label: "当前时间", insert: () => { const d = new Date(); return `[${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}] `; } },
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

  function handleSlashCheck(textarea, gridIdx) {
    const pos = textarea.selectionStart;
    const before = textarea.value.slice(0, pos);
    const match = before.match(/(?:^|\s)(\/[a-z]*)$/i);
    if (!match) {
      hideSlashMenu();
      return;
    }
    const query = match[1].toLowerCase();
    const list = SLASH_COMMANDS.filter((c) => c.key.startsWith(query));
    if (!list.length) {
      hideSlashMenu();
      return;
    }

    state.slashTarget = { textarea, gridIdx, tokenStart: pos - match[1].length, tokenEnd: pos, list };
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

    const rect = textarea.getBoundingClientRect();
    menu.style.left = `${Math.max(12, Math.min(window.innerWidth - 240, rect.left + 12))}px`;
    menu.style.top = `${Math.max(12, Math.min(window.innerHeight - 220, rect.top + 34))}px`;
    menu.hidden = false;
  }

  function handleSlashKeydown(ev, textarea, gridIdx) {
    if (!state.slashTarget || $("slash-menu").hidden) return;
    const { list } = state.slashTarget;
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      state.slashIndex = (state.slashIndex + 1) % list.length;
      $("slash-menu").querySelectorAll(".slash-item").forEach((el, i) => el.classList.toggle("is-selected", i === state.slashIndex));
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      state.slashIndex = (state.slashIndex - 1 + list.length) % list.length;
      $("slash-menu").querySelectorAll(".slash-item").forEach((el, i) => el.classList.toggle("is-selected", i === state.slashIndex));
    } else if (ev.key === "Enter" || ev.key === "Tab") {
      ev.preventDefault();
      applySlashCommand(list[state.slashIndex]);
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      hideSlashMenu();
    }
  }

  function applySlashCommand(cmd) {
    if (!state.slashTarget || !cmd) return;
    const { textarea, gridIdx, tokenStart, tokenEnd } = state.slashTarget;
    const insertText = cmd.insert();
    const val = textarea.value;
    textarea.value = val.slice(0, tokenStart) + insertText + val.slice(tokenEnd);
    const nextPos = insertText === "《》" ? tokenStart + 1 : tokenStart + insertText.length;
    textarea.setSelectionRange(nextPos, nextPos);
    state.editor.grids[gridIdx].content = textarea.value;
    autoResizeTextarea(textarea);
    setDirtyState(true);
    updateWordStat();
    hideSlashMenu();
    textarea.focus();
  }

  /* ======================== QUICK CAPTURE & ICS REMINDER ======================== */
  async function handleQuickCaptureSubmit(event) {
    event.preventDefault();
    const text = $("quick-text-input").value.trim();
    const prompt = $("quick-prompt-select").value;
    const tag = $("quick-tag-input").value.trim();
    if (!text) return;

    const now = new Date();
    const timeLabel = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const today = getTodayStr();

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

    // Review filters
    $("review-search-input").addEventListener("input", (ev) => {
      state.reviewSearch = ev.target.value;
      renderReviewWall();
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

    // Vault tabs & filters
    document.querySelectorAll("[data-vault-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.vaultTab = btn.dataset.vaultTab;
        document.querySelectorAll("[data-vault-tab]").forEach((b) => b.classList.toggle("is-active", b === btn));
        $("vault-panel-insights").hidden = state.vaultTab !== "insights";
        $("vault-panel-books").hidden = state.vaultTab !== "books";
      });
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
      if (!entry || !entry.id) return;
      if (!window.confirm(`确定永久删除 ${entry.entryDate} 的这篇记录吗？`)) return;
      const res = await apiFetch(`/entries/${encodeURIComponent(entry.id)}`, { method: "DELETE" });
      if (res.ok) {
        state.entries = state.entries.filter((e) => e.id !== entry.id);
        closeModal("entry-modal");
        if (state.editor.id === entry.id) loadDateIntoEditor(state.selectedDate);
        renderAllAuxiliaryViews();
        showToast("记录已删除");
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
      if (!id || !window.confirm("确定删除这张知识原则卡片吗？")) return;
      const res = await apiFetch(`/insights/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        state.insights = state.insights.filter((x) => x.id !== id);
        closeModal("insight-modal");
        renderAllAuxiliaryViews();
        pickMemoryEcho();
        showToast("知识卡片已删除");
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
      if (!name) return;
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
    });

    // Settings & Backup
    document.querySelectorAll("[data-open-settings]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("pref-reminder-time").value = state.preferences.reminderTime || "22:00";
        $("pref-reminder-enabled").checked = Boolean(state.preferences.reminderEnabled);
        $("pref-reminder-message").value = state.preferences.reminderMessage || "";
        openModal("settings-modal");
      });
    });

    $("reminder-settings-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const payload = {
        reminderTime: $("pref-reminder-time").value || "22:00",
        reminderEnabled: $("pref-reminder-enabled").checked,
        reminderMessage: $("pref-reminder-message").value.trim()
      };
      const res = await apiFetch("/preferences", { method: "PUT", body: JSON.stringify(payload) });
      if (res.ok) {
        state.preferences = res.data.preferences;
        state.reminderShownDate = null;
        startGentleReminderLoop();
        showToast("温柔提醒设置已保存 ✓");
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

    // Review Mode Switch (Cards | Month Calendar)
    document.querySelectorAll("#review-mode-switch button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.reviewMode = btn.dataset.reviewMode;
        document.querySelectorAll("#review-mode-switch button").forEach((b) => b.classList.toggle("is-active", b === btn));
        const isCal = state.reviewMode === "calendar";
        $("review-filter-bar").hidden = isCal;
        $("review-cards-grid").hidden = isCal;
        $("review-calendar-panel").hidden = !isCal;
        if (isCal) renderMonthCalendar();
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

    // Sync sliders on segmented clicks & window resize
    document.querySelectorAll(".template-tabs button, .vault-subtabs button, .range-switch button").forEach((btn) => {
      btn.addEventListener("click", () => window.requestAnimationFrame(syncAllSliders));
    });
    window.addEventListener("resize", () => window.requestAnimationFrame(syncAllSliders));
    window.addEventListener("beforeunload", () => {
      if (state.authenticated && state.isDirty) saveLocalDraft();
    });
    document.addEventListener("click", (ev) => {
      if (!ev.target.closest?.("#slash-menu") && !ev.target.closest?.(".grid-textarea")) hideSlashMenu();
    });

    // Global keyboard shortcuts
    document.addEventListener("keydown", (ev) => {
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
        if (state.authenticated && state.activeView === "today" && $("entry-modal").hidden && $("insight-modal").hidden) {
          ev.preventDefault();
          saveCurrentEntry();
        }
      }
      if (ev.key === "Escape") {
        if (!$("slash-menu").hidden) {
          hideSlashMenu();
          return;
        }
        const order = ["cmd-modal", "poster-modal", "flashcard-modal", "insight-modal", "quick-modal", "habit-modal", "settings-modal", "entry-modal"];
        let closedAny = false;
        for (const id of order) {
          if (!$(id).hidden) {
            closeModal(id);
            closedAny = true;
            break;
          }
        }
        if (!closedAny && state.zenMode) exitZenMode();
      }
      if (!$("entry-modal").hidden && $("insight-modal").hidden && $("poster-modal").hidden && $("cmd-modal").hidden) {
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

  /* ======================== INIT ======================== */
  const exportMdLink = $("export-md-link");
  const exportJsonLink = $("export-json-link");
  if (exportMdLink) exportMdLink.href = `${API_BASE}/export?format=markdown`;
  if (exportJsonLink) exportJsonLink.href = `${API_BASE}/export?format=json`;
  initTheme();
  initSpecularSheen();
  bindEvents();
  checkSessionOnBoot().then(() => window.requestAnimationFrame(syncAllSliders));
})();
