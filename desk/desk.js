(() => {
  "use strict";

  const API_DESK = "/api/journal/desk";
  const API_LOGIN = "/api/journal/auth/login";
  const API_LOGOUT = "/api/journal/auth/logout";
  const CACHE_KEY = "desk_state_cache_v3";
  const LOCAL_WP_KEY = "desk_custom_wp_local_v1";

  const FX_TO_CNY = { CNY: 1, USD: 7.2, EUR: 7.8 };
  const CYCLE_LABELS = { monthly: "月付", quarterly: "季付", yearly: "年付", once: "一次性" };
  const CURRENCY_SYMBOLS = { CNY: "¥", USD: "$", EUR: "€" };
  const SUB_CATS = ["AI", "科研", "效率", "云服务", "影音", "其他"];
  const TODO_COLORS = ["#f97316", "#f59e0b", "#10b981", "#3b82f6", "#ec4899"];

  const SEARCH_ENGINES = [
    { id: "bing", badge: "B", name: "Bing", url: "https://www.bing.com/search?q=" },
    { id: "google", badge: "G", name: "Google", url: "https://www.google.com/search?q=" },
    { id: "baidu", badge: "百", name: "百度", url: "https://www.baidu.com/s?wd=" },
    { id: "scholar", badge: "S", name: "Scholar", url: "https://scholar.google.com/scholar?q=" }
  ];

  const WALLPAPERS = [
    { id: "sunset_beach", name: "暮色海岸", fallback: "radial-gradient(ellipse at 50% 24%, #f4bfa4 0%, #d49689 36%, #886c70 62%, #3b3235 100%)", url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1920&q=80" },
    { id: "misty_lake", name: "雾隐山湖", fallback: "linear-gradient(160deg, #91a8be 0%, #5a7790 42%, #2c4257 100%)", url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1920&q=80" },
    { id: "aurora_night", name: "极光深蓝", fallback: "radial-gradient(ellipse at 30% 20%, #2dd4bf 0%, #1d4ed8 45%, #0f172a 100%)", url: "https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1920&q=80" },
    { id: "sakura_dawn", name: "樱粉晨曦", fallback: "linear-gradient(155deg, #fce7f3 0%, #e9b7c8 45%, #8b6a7a 100%)", url: "https://images.unsplash.com/photo-1522383225653-ed111181a951?auto=format&fit=crop&w=1920&q=80" },
    { id: "alpine_snow", name: "雪岭松风", fallback: "linear-gradient(165deg, #cbd5e1 0%, #64748b 50%, #1e293b 100%)", url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1920&q=80" },
    { id: "amber_dusk", name: "琥珀余晖", fallback: "radial-gradient(circle at 70% 22%, #fbbf24 0%, #b45309 42%, #3b2318 100%)", url: "" },
    { id: "forest_rain", name: "青苔雨林", fallback: "linear-gradient(155deg, #52796f 0%, #2f3e46 65%, #162226 100%)", url: "" },
    { id: "indigo_silk", name: "靛青丝雾", fallback: "radial-gradient(ellipse at 35% 18%, #6366f1 0%, #312e81 48%, #0f172a 100%)", url: "" }
  ];

  const ICON_COLORS = [
    "linear-gradient(135deg, #38bdf8, #0284c7)",
    "linear-gradient(135deg, #fb7185, #e11d48)",
    "linear-gradient(135deg, #34d399, #059669)",
    "linear-gradient(135deg, #a78bfa, #6d28d9)",
    "linear-gradient(135deg, #1e293b, #0f172a)",
    "linear-gradient(135deg, #fb923c, #ea580c)"
  ];

  const WIDGET_CATALOG = [
    { type: "anniversary", title: "纪念日", desc: "记录重要日子，看着天数浪漫跳动。", sizes: ["1x2", "2x2"], defaultConfig: { title: "重要纪念日", date: "2024-02-14" } },
    { type: "todo", title: "待办 To do", desc: "WeTab 经典彩色竖条清单与快速计划管理。", sizes: ["1x2", "2x2", "2x4"], defaultConfig: {} },
    { type: "weather", title: "实时天气", desc: "Open-Meteo 免 Key 实时气温与高低温度，可加多城。", sizes: ["1x2", "2x2"], defaultConfig: { name: "上海·杨浦", lat: 31.26, lon: 121.52 } },
    { type: "calendar", title: "撕页日历", desc: "红字大日期 + 原生精准农历与星期。", sizes: ["1x2"], defaultConfig: {} },
    { type: "countdown", title: "节日 · DDL", desc: "斜角 Next 徽标，倒数最近的重要节点与 DDL。", sizes: ["1x2", "2x2"], defaultConfig: {} },
    { type: "birthday", title: "生日提醒", desc: "自动循环计算距离下一个生日的天数。", sizes: ["1x2"], defaultConfig: { name: "朋友生日", date: "02-06" } },
    { type: "subs", title: "会员与订阅", desc: "汇总折合月均/年总支出与 7 天临期提醒。", sizes: ["1x2", "2x2"], defaultConfig: {} },
    { type: "note", title: "Notebook 笔记", desc: "随手暂存命令、灵感、LaTeX 片段，云端同步。", sizes: ["1x2"], defaultConfig: {} },
    { type: "pomodoro", title: "番茄时钟", desc: "真正可运行的 25 分钟专注倒计时。", sizes: ["1x2", "2x2"], defaultConfig: { minutes: 25 } },
    { type: "yearprogress", title: "今年余额", desc: "实时计算今年已过百分比与剩余天数。", sizes: ["1x2"], defaultConfig: {} },
    { type: "quote", title: "每日一言", desc: "轻点随机换一句治愈短句。", sizes: ["1x2", "2x2"], defaultConfig: { idx: 0 } }
  ];

  const PRESET_ICONS = [
    { title: "午后书房", url: "../journal/", color: ICON_COLORS[0] },
    { title: "千里暖居", url: "../withnana/", color: ICON_COLORS[1] },
    { title: "运动间", url: "../gym/", color: ICON_COLORS[2] },
    { title: "简历工坊", url: "../resume/", color: ICON_COLORS[3] },
    { title: "访客统计", url: "../stats/", color: ICON_COLORS[4] },
    { title: "GitHub", url: "https://github.com/layne1202", color: ICON_COLORS[4] },
    { title: "ChatGPT", url: "https://chatgpt.com/", color: ICON_COLORS[2] },
    { title: "Claude", url: "https://claude.ai/", color: ICON_COLORS[5] },
    { title: "Overleaf", url: "https://www.overleaf.com/", color: "linear-gradient(135deg,#4ade80,#15803d)" },
    { title: "Scholar", url: "https://scholar.google.com/", color: ICON_COLORS[0] },
    { title: "arXiv", url: "https://arxiv.org/", color: ICON_COLORS[1] },
    { title: "Cloudflare", url: "https://dash.cloudflare.com/", color: ICON_COLORS[5] },
    { title: "YouTube", url: "https://www.youtube.com/", color: "linear-gradient(135deg,#ef4444,#b91c1c)" },
    { title: "B站", url: "https://www.bilibili.com/", color: "linear-gradient(135deg,#38bdf8,#0ea5e9)" },
    { title: "Gmail", url: "https://mail.google.com/", color: "linear-gradient(135deg,#f87171,#dc2626)" }
  ];

  const QUOTES = [
    { text: "星光不问赶路人，时光不负有心人。", author: "佚名" },
    { text: "凡是过往，皆为序章。", author: "莎士比亚" },
    { text: "慢慢来，谁不是翻山越岭去爱。", author: "随笔" },
    { text: "把今天过好，就是对未来最好的礼物。", author: "随笔" },
    { text: "Keep looking up, stay curious.", author: "Note" },
    { text: "海水有尽头，月亮有圆缺，而热爱没有。", author: "随笔" }
  ];

  const WEATHER_CODES = {
    0: ["晴", "☀️"], 1: ["晴间多云", "🌤"], 2: ["多云", "⛅"], 3: ["阴", "☁️"],
    45: ["雾", "🌫"], 48: ["雾凇", "🌫"], 51: ["小毛雨", "🌦"], 61: ["小雨", "🌧"],
    63: ["中雨", "🌧"], 65: ["大雨", "⛈"], 71: ["小雪", "🌨"], 73: ["中雪", "❄️"],
    80: ["阵雨", "🌦"], 95: ["雷阵雨", "⛈"]
  };

  const SIZE_LABELS = { "1x2": "小 (1×2)", "2x2": "中 (2×2)", "2x4": "大 (2×4)" };

  const $ = (id) => document.getElementById(id);

  let state = null;
  let editMode = false;
  let subFilter = "active";
  let saveTimer = null;
  let toastTimer = null;
  let dragWidgetId = null;
  let weatherCache = {};
  let pomoTimers = {};
  let cmdItems = [];
  let cmdActiveIdx = 0;

  function uid(p) {
    return `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function todayStr() {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
    const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${m.year}-${m.month}-${m.day}`;
  }

  function daysBetween(target) {
    if (!target || !/^\d{4}-\d{2}-\d{2}$/.test(target)) return null;
    const t0 = new Date(`${todayStr()}T00:00:00+08:00`).getTime();
    const t1 = new Date(`${target}T00:00:00+08:00`).getTime();
    return Math.round((t1 - t0) / 86400000);
  }

  function nextBirthdayDays(mmdd) {
    if (!mmdd || !/^\d{2}-\d{2}$/.test(mmdd)) return null;
    const today = todayStr();
    const year = Number(today.slice(0, 4));
    let diff = daysBetween(`${year}-${mmdd}`);
    if (diff !== null && diff < 0) diff = daysBetween(`${year + 1}-${mmdd}`);
    return diff;
  }

  function addCycleDate(dateStr, cycle) {
    const base = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : todayStr();
    const [y, m, d] = base.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (cycle === "yearly") dt.setUTCFullYear(dt.getUTCFullYear() + 1);
    else if (cycle === "quarterly") dt.setUTCMonth(dt.getUTCMonth() + 3);
    else dt.setUTCMonth(dt.getUTCMonth() + 1);
    return dt.toISOString().slice(0, 10);
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function defaultWidgets() {
    return [
      { id: uid("w"), type: "anniversary", size: "2x2", config: { title: "重要纪念日", date: "2024-02-14" } },
      { id: uid("w"), type: "todo", size: "2x4", config: {} },
      { id: uid("w"), type: "icon", size: "1x1", config: { title: "午后书房", url: "../journal/", color: ICON_COLORS[0] } },
      { id: uid("w"), type: "icon", size: "1x1", config: { title: "千里暖居", url: "../withnana/", color: ICON_COLORS[1] } },
      { id: uid("w"), type: "icon", size: "1x1", config: { title: "运动间", url: "../gym/", color: ICON_COLORS[2] } },
      { id: uid("w"), type: "icon", size: "1x1", config: { title: "GitHub", url: "https://github.com/layne1202", color: ICON_COLORS[4] } },
      { id: uid("w"), type: "icon", size: "1x1", config: { title: "ChatGPT", url: "https://chatgpt.com/", color: ICON_COLORS[2] } },
      { id: uid("w"), type: "icon", size: "1x1", config: { title: "Overleaf", url: "https://www.overleaf.com/", color: "linear-gradient(135deg,#4ade80,#15803d)" } },
      { id: uid("w"), type: "icon", size: "1x1", config: { title: "简历工坊", url: "../resume/", color: ICON_COLORS[3] } },
      { id: uid("w"), type: "countdown", size: "2x2", config: {} },
      { id: uid("w"), type: "calendar", size: "1x2", config: {} },
      { id: uid("w"), type: "weather", size: "1x2", config: { name: "太原·小店", lat: 37.79, lon: 112.56 } },
      { id: uid("w"), type: "weather", size: "1x2", config: { name: "上海·杨浦", lat: 31.26, lon: 121.52 } },
      { id: uid("w"), type: "subs", size: "2x2", config: {} },
      { id: uid("w"), type: "note", size: "1x2", config: {} },
      { id: uid("w"), type: "yearprogress", size: "1x2", config: {} }
    ];
  }

  function defaultState() {
    return {
      version: 3,
      updatedAt: null,
      prefs: {
        wallpaperId: "sunset_beach",
        customWallpaper: "",
        blur: 1,
        dim: 16,
        glassTheme: "light",
        hideLabels: false,
        searchEngine: "bing"
      },
      widgets: defaultWidgets(),
      todos: [],
      ddls: [
        { id: "d_xmas", title: "圣诞节", date: "2026-12-25" },
        { id: "d_ny", title: "元旦节", date: "2027-01-01" }
      ],
      subscriptions: [],
      scratchpad: ""
    };
  }

  function migrateIfNeeded(raw) {
    const def = defaultState();
    const s = { ...def, ...(raw || {}), prefs: { ...def.prefs, ...(raw?.prefs || {}) } };
    if (!Array.isArray(s.widgets) || s.widgets.length === 0) {
      s.widgets = defaultWidgets();
      // Preserve legacy links if migrating from v1/v2
      if (Array.isArray(raw?.links) && raw.links.length) {
        const legacyIcons = [];
        for (const g of raw.links) {
          for (const it of g.items || []) {
            legacyIcons.push({ id: uid("w"), type: "icon", size: "1x1", config: { title: it.title, url: it.url, color: it.color || ICON_COLORS[0] } });
          }
        }
        if (legacyIcons.length) {
          s.widgets = [...s.widgets.filter((w) => w.type !== "icon"), ...legacyIcons];
        }
      }
      if (raw?.anniversary?.date) {
        const aw = s.widgets.find((w) => w.type === "anniversary");
        if (aw) aw.config = { title: raw.anniversary.title || "重要纪念日", date: raw.anniversary.date };
      }
    }
    return s;
  }

  function toast(msg) {
    const el = $("desk-toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 2200);
  }

  function setSyncChip(mode, label) {
    const el = $("desk-sync-chip");
    if (!el) return;
    el.dataset.state = mode;
    el.textContent = label;
  }

  function persistLocal() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(state)); } catch {}
  }

  function scheduleSave() {
    state.updatedAt = new Date().toISOString();
    persistLocal();
    setSyncChip("syncing", "同步中…");
    $("pad-status").textContent = "保存中…";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        const res = await fetch(API_DESK, {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state })
        });
        if (res.status === 401) return showGate();
        if (!res.ok) throw new Error("save");
        setSyncChip("synced", "已同步");
        $("pad-status").textContent = "已同步云端";
      } catch {
        setSyncChip("offline", "本地暂存");
        $("pad-status").textContent = "已暂存本地";
      }
    }, 320);
  }

  function showGate() { $("desk-app").hidden = true; $("desk-gate").hidden = false; }
  function showApp() { $("desk-gate").hidden = true; $("desk-app").hidden = false; }

  function applyPrefs() {
    const p = state.prefs || {};
    const blur = Number.isFinite(Number(p.blur)) ? Number(p.blur) : 1;
    const dim = Number.isFinite(Number(p.dim)) ? Number(p.dim) : 16;
    document.documentElement.style.setProperty("--wp-blur", `${blur}px`);
    document.documentElement.style.setProperty("--wp-dim", `${dim / 100}`);
    document.body.classList.toggle("glass-dark", p.glassTheme === "dark");
    document.body.classList.toggle("hide-labels", Boolean(p.hideLabels));

    let localData = "";
    try { localData = localStorage.getItem(LOCAL_WP_KEY) || ""; } catch {}
    const layer = $("wp-layer");
    if (p.wallpaperId === "local" && localData) {
      layer.style.backgroundImage = `url("${localData}")`;
    } else if (p.wallpaperId === "custom" && p.customWallpaper) {
      layer.style.backgroundImage = `url("${p.customWallpaper}")`;
    } else {
      const wp = WALLPAPERS.find((w) => w.id === p.wallpaperId) || WALLPAPERS[0];
      layer.style.backgroundImage = wp.url ? `url("${wp.url}"), ${wp.fallback}` : wp.fallback;
    }

    $("opt-blur").value = String(blur);
    $("opt-blur-val").textContent = `${blur}px`;
    $("opt-dim").value = String(dim);
    $("opt-dim-val").textContent = `${dim}%`;
    $("opt-dark-glass").checked = p.glassTheme === "dark";
    $("opt-hide-labels").checked = Boolean(p.hideLabels);

    const eng = SEARCH_ENGINES.find((e) => e.id === p.searchEngine) || SEARCH_ENGINES[0];
    $("engine-badge").textContent = eng.badge;
  }

  function renderWallpaperGallery() {
    const cur = state.prefs?.wallpaperId || "sunset_beach";
    $("wp-gallery").innerHTML = WALLPAPERS.map(
      (w) => `<button type="button" class="wp-thumb ${w.id === cur ? "is-active" : ""}" data-wp-id="${w.id}" style="background-image:${w.url ? `url('${w.url}'), ${w.fallback}` : w.fallback}"><span>${escapeHtml(w.name)}</span></button>`
    ).join("");
  }

  function renderStore() {
    $("store-widgets-pane").innerHTML = WIDGET_CATALOG.map(
      (c) => `
      <div class="store-card">
        <div class="store-card-top"><strong>${escapeHtml(c.title)}</strong></div>
        <p>${escapeHtml(c.desc)}</p>
        <div class="store-add-row">
          ${c.sizes.map((sz) => `<button class="btn btn-sm btn-secondary" type="button" data-add-widget="${c.type}" data-add-size="${sz}">+ ${SIZE_LABELS[sz]}</button>`).join("")}
        </div>
      </div>`
    ).join("");

    $("preset-icons-grid").innerHTML = PRESET_ICONS.map(
      (p, i) => `
      <button class="preset-icon-btn" type="button" data-add-preset="${i}">
        <span class="preset-dot" style="background:${p.color}">${escapeHtml(p.title.slice(0, 1))}</span>
        <span>${escapeHtml(p.title)}</span>
      </button>`
    ).join("");
  }

  function subMonthlyCny(sub) {
    const amt = Number(sub.amount || 0);
    if (!Number.isFinite(amt) || amt <= 0) return 0;
    const cny = amt * (FX_TO_CNY[sub.currency] || 1);
    if (sub.cycle === "yearly") return cny / 12;
    if (sub.cycle === "quarterly") return cny / 3;
    if (sub.cycle === "once") return 0;
    return cny;
  }

  function widgetControlsHtml(w) {
    return `
      <div class="wt-ctrl">
        <button class="wt-dot-btn" type="button" data-wact="menu" data-wid="${escapeHtml(w.id)}" title="编辑 / 改尺寸" aria-label="编辑">
          <svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>
        </button>
        <button class="wt-dot-btn is-del" type="button" data-wact="delete" data-wid="${escapeHtml(w.id)}" title="删除" aria-label="删除">
          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>`;
  }

  function renderWidgetHtml(w) {
    const cfg = w.config || {};
    const sz = w.size || "1x2";
    const spanCls = `wt-span-${sz}`;
    let inner = "";
    let label = "";

    if (w.type === "icon") {
      const isExt = /^https?:\/\//i.test(cfg.url || "");
      const style = cfg.iconUrl
        ? `background-image:url('${escapeHtml(cfg.iconUrl)}');`
        : `background:${cfg.color || ICON_COLORS[0]};`;
      label = cfg.title || "快捷入口";
      inner = `<a class="w-app-tile" href="${escapeHtml(cfg.url || "#")}" style="${style}" ${isExt ? 'target="_blank" rel="noopener noreferrer"' : ""}>${cfg.iconUrl ? "" : escapeHtml((cfg.title || "?").slice(0, 1).toUpperCase())}</a>`;
    } else if (w.type === "anniversary") {
      const diff = daysBetween(cfg.date);
      label = "纪念日";
      inner = `<button type="button" class="w-card w-anni ${sz === "1x2" ? "is-compact" : ""}" data-open-edit="${w.id}">
        <span class="w-anni-kicker">${escapeHtml(cfg.title || "重要纪念日")}</span>
        <span class="w-anni-num"><strong>${diff === null ? "--" : Math.abs(diff).toLocaleString("zh-CN")}</strong><small>天</small></span>
        <span class="w-anni-sub">${escapeHtml(cfg.date || "")}</span>
      </button>`;
    } else if (w.type === "todo") {
      const pending = (state.todos || []).filter((t) => !t.done);
      label = "待办";
      if (sz === "1x2") {
        inner = `<button type="button" class="w-card w-glass-light w-todo is-s" data-open-modal="todo-modal">
          <span class="w-todo-label">To do</span>
          <span class="w-todo-count"><strong>${pending.length}</strong><small>项</small></span>
        </button>`;
      } else {
        const preview = pending.slice(0, sz === "2x4" ? 5 : 4);
        inner = `<section class="w-card w-glass-light w-todo ${sz === "2x2" ? "is-m" : ""}">
          <div class="w-todo-left">
            <div class="w-todo-ico"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 9.5h7M8.5 13h7M8.5 16.5h4.5"/></svg></div>
            <div class="w-todo-label">To do</div>
            <div class="w-todo-count"><strong>${pending.length}</strong><small>条</small></div>
          </div>
          <div class="w-todo-right">
            <div class="w-todo-head"><button class="w-todo-new" type="button" data-open-modal="todo-modal">新建计划 »</button></div>
            <ul class="w-todo-list">
              ${preview.length ? preview.map((t, i) => `<li><button type="button" class="w-todo-item" data-action="toggle-todo" data-id="${escapeHtml(t.id)}"><span class="w-todo-bar" style="background:${TODO_COLORS[i % TODO_COLORS.length]}"></span><span class="w-todo-text">${escapeHtml(t.text)}</span></button></li>`).join("") : `<li style="color:#94a3b8;font-size:12px;">点右上角「新建计划 »」</li>`}
            </ul>
          </div>
        </section>`;
      }
    } else if (w.type === "countdown") {
      const list = [...(state.ddls || [])].filter((d) => { const df = daysBetween(d.date); return df === null || df >= 0; }).sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
      const hero = list[0];
      label = "节日 · DDL";
      inner = `<button type="button" class="w-card w-ddl ${sz === "1x2" ? "is-compact" : ""}" data-open-modal="ddl-modal">
        ${sz !== "1x2" ? `<span class="w-ddl-ribbon">Next</span>` : ""}
        <div class="w-ddl-hero">
          <div class="w-ddl-big"><strong>${hero ? daysBetween(hero.date) : "--"}</strong><small>天</small></div>
          <div class="w-ddl-name">${escapeHtml(hero?.title || "暂无日程")}</div>
          ${sz !== "1x2" ? `<div class="w-ddl-date">${escapeHtml(hero?.date || "点击添加")}</div>` : ""}
        </div>
        ${sz !== "1x2" ? `<ul class="w-ddl-list">${list.slice(1, 3).map((d) => `<li><span>${escapeHtml(d.title)}</span><b>${daysBetween(d.date)}天</b></li>`).join("")}</ul>` : ""}
      </button>`;
    } else if (w.type === "calendar") {
      const now = new Date();
      const parts = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "numeric", day: "numeric", weekday: "short" }).formatToParts(now);
      const pm = Object.fromEntries(parts.map((p) => [p.type, p.value]));
      let lunar = "农历";
      try { lunar = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", { timeZone: "Asia/Shanghai", month: "long", day: "numeric" }).format(now).replace(/^\d+/, ""); } catch {}
      label = "日历";
      inner = `<div class="w-card w-glass-light w-cal">
        <div class="w-cal-day-wrap"><strong>${pm.day}</strong><span>${pm.weekday}</span></div>
        <div class="w-cal-meta"><div>${pm.year}年${pm.month}月</div><div>${lunar}</div></div>
      </div>`;
    } else if (w.type === "weather") {
      const wc = weatherCache[w.id] || { temp: "--", ico: "⛅", desc: "加载中…" };
      label = "天气";
      inner = `<button type="button" class="w-card w-weather ${sz === "2x2" ? "is-m" : ""}" data-open-edit="${w.id}">
        <strong class="w-temp">${wc.temp}°</strong>
        <div class="w-weather-info">
          <div class="w-city-row"><span>${escapeHtml(cfg.name || "城市")}</span><span>${wc.ico}</span></div>
          <div class="w-wdesc">${escapeHtml(wc.desc)}</div>
        </div>
      </button>`;
    } else if (w.type === "birthday") {
      const diff = nextBirthdayDays(cfg.date);
      label = "生日";
      inner = `<button type="button" class="w-card w-birth" data-open-edit="${w.id}">
        <div><div style="font-weight:600;font-size:13px;">${escapeHtml(cfg.name || "生日")}</div><small>${escapeHtml(cfg.date || "")}</small></div>
        <div><strong>${diff === null ? "--" : diff}</strong><small> 天</small></div>
      </button>`;
    } else if (w.type === "subs") {
      const active = (state.subscriptions || []).filter((s) => !s.paused);
      const monthly = active.reduce((sum, s) => sum + subMonthlyCny(s), 0);
      const soon = active.filter((s) => s.cycle !== "once" && daysBetween(s.nextDate) !== null && daysBetween(s.nextDate) <= 7).length;
      label = "会员订阅";
      inner = `<button type="button" class="w-card w-subs ${sz === "1x2" ? "is-compact" : ""}" data-open-modal="subs-modal">
        <div class="w-subs-head"><span>会员与订阅</span>${soon ? `<span class="w-subs-badge">${soon} 临期</span>` : ""}</div>
        <div class="w-subs-price"><strong>¥${Math.round(monthly).toLocaleString("zh-CN")}</strong><small>/月</small></div>
        ${sz !== "1x2" ? `<div class="w-subs-foot">${active.length} 项生效 · 年估 ¥${Math.round(monthly * 12).toLocaleString("zh-CN")}</div><div class="w-subs-bar"><span style="width:${Math.min(100, Math.max(12, Math.round((monthly / 500) * 100)))}%"></span></div>` : ""}
      </button>`;
    } else if (w.type === "note") {
      const first = (state.scratchpad || "").trim().split("\n")[0];
      label = "笔记";
      inner = `<button type="button" class="w-card w-note" data-open-modal="note-modal">
        <span class="w-note-ico"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/></svg></span>
        <div class="w-note-copy"><strong>Notebook</strong><small>${escapeHtml(first ? first.slice(0, 18) : "新建笔记 »")}</small></div>
      </button>`;
    } else if (w.type === "pomodoro") {
      const pt = pomoTimers[w.id] || { left: (cfg.minutes || 25) * 60, running: false };
      const mm = String(Math.floor(pt.left / 60)).padStart(2, "0");
      const ss = String(pt.left % 60).padStart(2, "0");
      label = "番茄时钟";
      inner = `<div class="w-card w-pomo ${sz === "1x2" ? "is-compact" : ""}">
        <div class="w-pomo-time">${mm}:${ss}</div>
        <button class="w-pomo-btn" type="button" data-pomo-toggle="${w.id}">${pt.running ? "暂停" : "开始专注"}</button>
      </div>`;
    } else if (w.type === "yearprogress") {
      const now = new Date();
      const y = now.getFullYear();
      const start = new Date(y, 0, 1).getTime();
      const end = new Date(y + 1, 0, 1).getTime();
      const pct = Math.min(100, Math.max(0, Math.round(((now.getTime() - start) / (end - start)) * 100)));
      const leftDays = Math.ceil((end - now.getTime()) / 86400000);
      label = "今年余额";
      inner = `<div class="w-card w-glass-light w-year">
        <div class="w-year-head"><span>${y} 进度</span><span>${pct}%</span></div>
        <div class="w-year-bar"><span style="width:${pct}%"></span></div>
        <small>今年还剩约 ${leftDays} 天</small>
      </div>`;
    } else if (w.type === "quote") {
      const q = QUOTES[(cfg.idx || 0) % QUOTES.length];
      label = "每日一言";
      inner = `<button type="button" class="w-card w-glass-light w-quote" data-quote-next="${w.id}">
        <p>“${escapeHtml(q.text)}”</p>
        <small>— ${escapeHtml(q.author)}</small>
      </button>`;
    }

    return `<div class="wt-slot ${spanCls}" draggable="true" data-wid="${escapeHtml(w.id)}">
      ${widgetControlsHtml(w)}
      ${inner}
      <span class="wt-label">${escapeHtml(label)}</span>
    </div>`;
  }

  function renderGrid() {
    const html = (state.widgets || []).map(renderWidgetHtml).join("");
    const addTile = `<div class="wt-slot wt-span-1x1 is-add-slot">
      <button id="add-tile-btn" class="w-add-tile" type="button" title="添加小组件或图标" aria-label="添加">
        <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
      </button>
      <span class="wt-label">添加</span>
    </div>`;
    $("wt-grid").innerHTML = html + addTile;
    fetchAllWeathers();
  }

  async function fetchAllWeathers() {
    for (const w of state.widgets || []) {
      if (w.type !== "weather") continue;
      if (weatherCache[w.id]?.loaded) continue;
      const cfg = w.config || { lat: 31.26, lon: 121.52 };
      weatherCache[w.id] = { temp: "--", ico: "⛅", desc: "加载中…", loaded: true };
      try {
        const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${cfg.lat}&longitude=${cfg.lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FShanghai&forecast_days=1`);
        if (!res.ok) throw new Error("err");
        const data = await res.json();
        const [label, ico] = WEATHER_CODES[data.current.weather_code] || ["多云", "⛅"];
        weatherCache[w.id] = {
          temp: Math.round(data.current.temperature_2m),
          ico,
          desc: `${label} ${Math.round(data.daily.temperature_2m_max[0])}° ~ ${Math.round(data.daily.temperature_2m_min[0])}°`,
          loaded: true
        };
        const slot = document.querySelector(`[data-wid="${w.id}"]`);
        if (slot) {
          const tempEl = slot.querySelector(".w-temp");
          const descEl = slot.querySelector(".w-wdesc");
          if (tempEl) tempEl.textContent = `${weatherCache[w.id].temp}°`;
          if (descEl) descEl.textContent = weatherCache[w.id].desc;
        }
      } catch {
        weatherCache[w.id].desc = "点右上角配置";
      }
    }
  }

  function renderModalsData() {
    // Todos modal
    const todos = state.todos || [];
    $("todo-full-list").innerHTML = todos.length
      ? todos.map((t) => `<li class="task-row ${t.done ? "is-done" : ""}">
          <button class="task-check ${t.done ? "is-checked" : ""}" type="button" data-action="toggle-todo" data-id="${escapeHtml(t.id)}"><svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg></button>
          <span class="task-text">${escapeHtml(t.text)}</span>
          <button class="mini-action is-danger" type="button" data-action="del-todo" data-id="${escapeHtml(t.id)}">删</button>
        </li>`).join("")
      : `<li class="empty-hint">暂无待办记录。</li>`;

    // DDLs modal
    const ddls = [...(state.ddls || [])].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
    $("ddl-full-list").innerHTML = ddls.length
      ? ddls.map((d) => {
          const df = daysBetween(d.date);
          return `<li class="task-row"><div class="task-text"><strong>${escapeHtml(d.title)}</strong> <small style="color:#64748b">${escapeHtml(d.date)}</small></div>
            <span class="cmd-tag">${df === null ? "-" : df < 0 ? `逾期${Math.abs(df)}天` : `${df}天`}</span>
            <button class="mini-action" type="button" data-action="edit-ddl" data-id="${escapeHtml(d.id)}">改</button>
            <button class="mini-action is-danger" type="button" data-action="del-ddl" data-id="${escapeHtml(d.id)}">完</button></li>`;
        }).join("")
      : `<li class="empty-hint">暂无节日或 DDL。</li>`;

    // Subs modal
    const all = state.subscriptions || [];
    const active = all.filter((s) => !s.paused);
    const monthly = active.reduce((sum, s) => sum + subMonthlyCny(s), 0);
    const soon = active.filter((s) => s.cycle !== "once" && daysBetween(s.nextDate) !== null && daysBetween(s.nextDate) <= 7).length;
    $("subs-monthly").textContent = `¥${Math.round(monthly).toLocaleString("zh-CN")}`;
    $("subs-yearly").textContent = `¥${Math.round(monthly * 12).toLocaleString("zh-CN")}`;
    $("subs-active-count").textContent = String(active.length);
    $("subs-soon-count").textContent = String(soon);
    const shown = (subFilter === "paused" ? all.filter((s) => s.paused) : active).sort((a, b) => (a.nextDate || "9999").localeCompare(b.nextDate || "9999"));
    $("subs-list").innerHTML = shown.length
      ? shown.map((s) => {
          const sym = CURRENCY_SYMBOLS[s.currency] || "¥";
          const df = s.nextDate ? daysBetween(s.nextDate) : null;
          let cls = "", st = s.paused ? "已停用" : s.autoRenew ? "自动续费" : "手动续费";
          if (!s.paused && df !== null && s.cycle !== "once") {
            if (df < 0) { cls = "is-overdue"; st = `过期 ${Math.abs(df)} 天`; }
            else if (df <= 7) { cls = "is-soon"; st = df === 0 ? "今日到期" : `${df} 天后`; }
          }
          return `<article class="sub-card ${cls}">
            <div class="sub-top"><div><div class="sub-name">${escapeHtml(s.name)}</div><span class="sub-cat">${escapeHtml(s.category || "其他")}</span></div>
            <div class="sub-price"><strong>${sym}${s.amount}</strong><small>${CYCLE_LABELS[s.cycle] || "月付"}</small></div></div>
            <div class="sub-meta"><span>下次：${escapeHtml(s.nextDate || "未设")}</span><span class="sub-status ${cls}">${st}</span></div>
            ${s.note ? `<p class="sub-note">${escapeHtml(s.note)}</p>` : ""}
            <div class="sub-actions">${!s.paused && s.cycle !== "once" ? `<button class="btn btn-sm btn-secondary" type="button" data-action="renew-sub" data-id="${escapeHtml(s.id)}">已续费 +1 周期</button>` : `<span></span>`}
              <div><button class="mini-action" type="button" data-action="toggle-sub-pause" data-id="${escapeHtml(s.id)}">${s.paused ? "恢复" : "停用"}</button>
              <button class="mini-action" type="button" data-action="edit-sub" data-id="${escapeHtml(s.id)}">改</button>
              <button class="mini-action is-danger" type="button" data-action="del-sub" data-id="${escapeHtml(s.id)}">删</button></div>
            </div></article>`;
        }).join("")
      : `<p class="empty-hint">${subFilter === "paused" ? "暂无已停用订阅。" : "点击右上角「+ 记录订阅」开始统计。"}</p>`;

    // Scratchpad
    const ta = $("scratchpad-input");
    if (document.activeElement !== ta) ta.value = state.scratchpad || "";
    $("pad-stats").textContent = `${(state.scratchpad || "").length} 字`;
  }

  function renderAll() {
    applyPrefs();
    renderWallpaperGallery();
    renderStore();
    renderGrid();
    renderModalsData();
  }

  function updateClock() {
    const now = new Date();
    $("hero-clock").textContent = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
    $("hero-date").textContent = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "long", day: "numeric", weekday: "long" }).format(now);
  }

  // Context Menu
  function hideCtx() { $("ctx-menu").hidden = true; }

  function openWidgetMenu(wid, x, y) {
    const w = state.widgets.find((it) => it.id === wid);
    if (!w) return;
    const meta = WIDGET_CATALOG.find((c) => c.type === w.type);
    const sizes = meta?.sizes || [];
    const menu = $("ctx-menu");
    menu.innerHTML = `
      ${["icon", "anniversary", "weather", "birthday", "pomodoro"].includes(w.type) ? `<button class="ctx-item" type="button" data-ctx="edit" data-wid="${wid}">编辑内容…</button>` : ""}
      ${sizes.length > 1 ? `<div class="ctx-size-row">${sizes.map((sz) => `<button class="ctx-size-btn ${w.size === sz ? "is-active" : ""}" type="button" data-ctx="size" data-size="${sz}" data-wid="${wid}">${sz}</button>`).join("")}</div>` : ""}
      <button class="ctx-item" type="button" data-ctx="left" data-wid="${wid}">← 前移一位</button>
      <button class="ctx-item" type="button" data-ctx="right" data-wid="${wid}">后移一位 →</button>
      <div class="ctx-sep"></div>
      <button class="ctx-item is-danger" type="button" data-ctx="delete" data-wid="${wid}">从桌面删除</button>`;
    menu.hidden = false;
    const vw = window.innerWidth, vh = window.innerHeight;
    menu.style.left = `${Math.min(x, vw - 190)}px`;
    menu.style.top = `${Math.min(y, vh - 220)}px`;
  }

  function openDesktopMenu(x, y) {
    const menu = $("ctx-menu");
    menu.innerHTML = `
      <button class="ctx-item" type="button" data-ctx="open-store-w">+ 添加小组件</button>
      <button class="ctx-item" type="button" data-ctx="open-store-i">+ 添加快捷图标</button>
      <button class="ctx-item" type="button" data-ctx="random-wp">随机换壁纸</button>
      <button class="ctx-item" type="button" data-ctx="toggle-edit">${editMode ? "退出整理模式" : "整理桌面组件"}</button>
      <div class="ctx-sep"></div>
      <button class="ctx-item" type="button" data-ctx="open-settings">壁纸与桌面设置</button>`;
    menu.hidden = false;
    menu.style.left = `${Math.min(x, window.innerWidth - 190)}px`;
    menu.style.top = `${Math.min(y, window.innerHeight - 220)}px`;
  }

  // Editor Modal
  function openEditor({ title, html, onSubmit, onDelete }) {
    $("editor-title").textContent = title;
    const form = $("editor-form");
    form.innerHTML = `${html}<div class="editor-actions">${onDelete ? `<button type="button" class="btn btn-sm btn-danger-ghost" id="ed-del">删除</button>` : `<span></span>`}<div class="editor-actions-right"><button type="button" class="btn btn-sm btn-ghost" id="ed-cancel">取消</button><button type="submit" class="btn btn-sm btn-primary">保存</button></div></div>`;
    $("editor-modal").hidden = false;
    $("ed-cancel").onclick = () => ($("editor-modal").hidden = true);
    if (onDelete) $("ed-del").onclick = () => { onDelete(); $("editor-modal").hidden = true; };
    form.onsubmit = (e) => {
      e.preventDefault();
      if (onSubmit(new FormData(form)) !== false) $("editor-modal").hidden = true;
    };
  }

  function editWidget(w) {
    const cfg = w.config || {};
    if (w.type === "icon") {
      openEditor({
        title: "编辑快捷图标",
        html: `<label class="field"><span>名称</span><input name="title" maxlength="24" required value="${escapeHtml(cfg.title || "")}" /></label>
               <label class="field"><span>网址或相对路径</span><input name="url" maxlength="300" required value="${escapeHtml(cfg.url || "")}" /></label>
               <label class="field"><span>自定义图标图片 URL（可选）</span><input name="iconUrl" maxlength="300" value="${escapeHtml(cfg.iconUrl || "")}" placeholder="留空则显示首字母渐变方块" /></label>`,
        onSubmit(fd) {
          let url = String(fd.get("url") || "").trim();
          if (!/^(https?:\/\/|\.\.?\/|\/)/i.test(url)) url = `https://${url}`;
          w.config = { ...cfg, title: String(fd.get("title") || "").trim(), url, iconUrl: String(fd.get("iconUrl") || "").trim() };
          renderGrid(); scheduleSave();
        },
        onDelete() { deleteWidget(w.id); }
      });
    } else if (w.type === "anniversary") {
      openEditor({
        title: "编辑纪念日",
        html: `<label class="field"><span>标题</span><input name="title" maxlength="24" required value="${escapeHtml(cfg.title || "")}" /></label>
               <label class="field"><span>日期</span><input name="date" type="date" required value="${escapeHtml(cfg.date || todayStr())}" /></label>`,
        onSubmit(fd) { w.config = { title: String(fd.get("title") || "").trim(), date: String(fd.get("date") || "") }; renderGrid(); scheduleSave(); },
        onDelete() { deleteWidget(w.id); }
      });
    } else if (w.type === "weather") {
      openEditor({
        title: "编辑天气城市",
        html: `<label class="field"><span>城市显示名</span><input name="name" maxlength="20" required value="${escapeHtml(cfg.name || "")}" /></label>
               <div class="field-row-2"><label class="field"><span>纬度</span><input name="lat" type="number" step="0.01" required value="${escapeHtml(cfg.lat ?? 31.26)}" /></label>
               <label class="field"><span>经度</span><input name="lon" type="number" step="0.01" required value="${escapeHtml(cfg.lon ?? 121.52)}" /></label></div>`,
        onSubmit(fd) { w.config = { name: String(fd.get("name") || "").trim(), lat: Number(fd.get("lat")), lon: Number(fd.get("lon")) }; delete weatherCache[w.id]; renderGrid(); scheduleSave(); },
        onDelete() { deleteWidget(w.id); }
      });
    } else if (w.type === "birthday") {
      openEditor({
        title: "编辑生日提醒",
        html: `<label class="field"><span>姓名</span><input name="name" maxlength="20" required value="${escapeHtml(cfg.name || "")}" /></label>
               <label class="field"><span>月-日 (MM-DD)</span><input name="date" required pattern="\\d{2}-\\d{2}" value="${escapeHtml(cfg.date || "02-06")}" placeholder="例如 02-06" /></label>`,
        onSubmit(fd) { w.config = { name: String(fd.get("name") || "").trim(), date: String(fd.get("date") || "").trim() }; renderGrid(); scheduleSave(); },
        onDelete() { deleteWidget(w.id); }
      });
    } else if (w.type === "pomodoro") {
      openEditor({
        title: "编辑番茄钟",
        html: `<label class="field"><span>专注时长（分钟）</span><input name="minutes" type="number" min="1" max="120" required value="${escapeHtml(cfg.minutes || 25)}" /></label>`,
        onSubmit(fd) { const mins = Math.max(1, Math.min(120, Number(fd.get("minutes") || 25))); w.config = { minutes: mins }; delete pomoTimers[w.id]; renderGrid(); scheduleSave(); },
        onDelete() { deleteWidget(w.id); }
      });
    }
  }

  function addCustomIconDialog() {
    openEditor({
      title: "添加自定义图标",
      html: `<label class="field"><span>名称</span><input name="title" maxlength="24" required placeholder="例如：Zotero" /></label>
             <label class="field"><span>网址或相对路径</span><input name="url" maxlength="300" required placeholder="https://..." /></label>
             <label class="field"><span>图标图片 URL（可选）</span><input name="iconUrl" maxlength="300" placeholder="留空自动生成渐变方块" /></label>`,
      onSubmit(fd) {
        let url = String(fd.get("url") || "").trim();
        if (!/^(https?:\/\/|\.\.?\/|\/)/i.test(url)) url = `https://${url}`;
        const color = ICON_COLORS[state.widgets.length % ICON_COLORS.length];
        state.widgets.push({ id: uid("w"), type: "icon", size: "1x1", config: { title: String(fd.get("title") || "").trim(), url, iconUrl: String(fd.get("iconUrl") || "").trim(), color } });
        renderGrid(); scheduleSave(); toast("已添加到桌面");
      }
    });
  }

  function deleteWidget(wid) {
    state.widgets = state.widgets.filter((x) => x.id !== wid);
    renderGrid(); scheduleSave(); toast("已从桌面移除");
  }

  function openDdlEditor(existing = null) {
    openEditor({
      title: existing ? "编辑 DDL" : "新增节日 / DDL",
      html: `<label class="field"><span>名称</span><input name="title" maxlength="60" required value="${escapeHtml(existing?.title || "")}" /></label>
             <label class="field"><span>日期</span><input name="date" type="date" required value="${escapeHtml(existing?.date || todayStr())}" /></label>`,
      onSubmit(fd) {
        if (existing) { existing.title = String(fd.get("title") || "").trim(); existing.date = String(fd.get("date") || ""); }
        else state.ddls.push({ id: uid("d"), title: String(fd.get("title") || "").trim(), date: String(fd.get("date") || "") });
        renderGrid(); renderModalsData(); scheduleSave();
      },
      onDelete: existing ? () => { state.ddls = state.ddls.filter((x) => x.id !== existing.id); renderGrid(); renderModalsData(); scheduleSave(); } : null
    });
  }

  function openSubEditor(existing = null) {
    const catOpts = SUB_CATS.map((c) => `<option value="${c}" ${(existing?.category || "AI") === c ? "selected" : ""}>${c}</option>`).join("");
    openEditor({
      title: existing ? "编辑会员订阅" : "记录会员订阅",
      html: `<label class="field"><span>服务名称</span><input name="name" maxlength="60" required value="${escapeHtml(existing?.name || "")}" /></label>
             <div class="field-row-2"><label class="field"><span>金额</span><input name="amount" type="number" step="0.01" min="0" required value="${escapeHtml(existing?.amount ?? "")}" /></label>
             <label class="field"><span>币种</span><select name="currency"><option value="CNY" ${(existing?.currency || "CNY") === "CNY" ? "selected" : ""}>CNY</option><option value="USD" ${existing?.currency === "USD" ? "selected" : ""}>USD</option><option value="EUR" ${existing?.currency === "EUR" ? "selected" : ""}>EUR</option></select></label></div>
             <div class="field-row-2"><label class="field"><span>周期</span><select name="cycle"><option value="monthly" ${(existing?.cycle || "monthly") === "monthly" ? "selected" : ""}>月付</option><option value="quarterly" ${existing?.cycle === "quarterly" ? "selected" : ""}>季付</option><option value="yearly" ${existing?.cycle === "yearly" ? "selected" : ""}>年付</option><option value="once" ${existing?.cycle === "once" ? "selected" : ""}>一次性</option></select></label>
             <label class="field"><span>分类</span><select name="category">${catOpts}</select></label></div>
             <label class="field"><span>下次续费/到期日期</span><input name="nextDate" type="date" value="${escapeHtml(existing?.nextDate || addCycleDate(todayStr(), "monthly"))}" /></label>
             <label class="check-row"><input name="autoRenew" type="checkbox" ${(existing?.autoRenew ?? true) ? "checked" : ""} /><span>自动续费</span></label>
             <label class="field"><span>备注</span><input name="note" maxlength="100" value="${escapeHtml(existing?.note || "")}" /></label>`,
      onSubmit(fd) {
        const p = {
          id: existing?.id || uid("sub"), name: String(fd.get("name") || "").trim(), amount: Number(fd.get("amount")),
          currency: String(fd.get("currency") || "CNY"), cycle: String(fd.get("cycle") || "monthly"),
          category: String(fd.get("category") || "其他"), nextDate: String(fd.get("nextDate") || ""),
          autoRenew: fd.get("autoRenew") === "on", note: String(fd.get("note") || "").trim(), paused: Boolean(existing?.paused)
        };
        if (existing) Object.assign(existing, p); else state.subscriptions.push(p);
        renderGrid(); renderModalsData(); scheduleSave();
      },
      onDelete: existing ? () => { state.subscriptions = state.subscriptions.filter((x) => x.id !== existing.id); renderGrid(); renderModalsData(); scheduleSave(); } : null
    });
  }

  function setEditMode(on) {
    editMode = Boolean(on);
    document.body.classList.toggle("is-editing", editMode);
    $("edit-bar").hidden = !editMode;
    $("edit-mode-label").textContent = editMode ? "完成" : "整理";
  }

  function randomWallpaper() {
    const pool = WALLPAPERS.filter((w) => w.id !== state.prefs.wallpaperId);
    const pick = pool[Math.floor(Math.random() * pool.length)] || WALLPAPERS[0];
    state.prefs.wallpaperId = pick.id;
    applyPrefs(); renderWallpaperGallery(); scheduleSave(); toast(`已换壁纸：${pick.name}`);
  }

  function buildCmdCatalog() {
    const out = [
      { title: "添加小组件", sub: "打开组件商店（11 款）", tag: "桌面", run: () => ($("store-drawer").hidden = false) },
      { title: "添加自定义快捷图标", sub: "自定义链接与图标", tag: "桌面", run: addCustomIconDialog },
      { title: "整理桌面（编辑/删除/拖动）", sub: "切换整理模式", tag: "桌面", run: () => setEditMode(!editMode) },
      { title: "随机切换壁纸", sub: "精选唯美壁纸", tag: "壁纸", run: randomWallpaper },
      { title: "记录会员订阅", sub: "自动折算月均/年总", tag: "订阅", run: () => openSubEditor(null) }
    ];
    for (const w of state.widgets || []) {
      if (w.type === "icon") {
        out.push({ title: w.config.title, sub: w.config.url, tag: "入口", run: () => { /^https?:\/\//i.test(w.config.url) ? window.open(w.config.url, "_blank", "noopener,noreferrer") : (window.location.href = w.config.url); } });
      }
    }
    return out;
  }

  function renderCmd(q) {
    const k = (q || "").trim().toLowerCase();
    const list = buildCmdCatalog();
    cmdItems = k ? list.filter((i) => `${i.title} ${i.sub} ${i.tag}`.toLowerCase().includes(k)) : list;
    cmdActiveIdx = 0;
    $("cmd-results").innerHTML = cmdItems.map((it, idx) => `<li><button type="button" class="cmd-item ${idx === 0 ? "is-selected" : ""}" data-cmd-idx="${idx}"><span><strong>${escapeHtml(it.title)}</strong><small>${escapeHtml(it.sub)}</small></span><span class="cmd-tag">${escapeHtml(it.tag)}</span></button></li>`).join("");
  }

  function bindEvents() {
    $("edit-mode-btn").addEventListener("click", () => setEditMode(!editMode));
    $("minimal-btn")?.addEventListener("click", () => {
      document.body.classList.toggle("is-minimal");
      toast(document.body.classList.contains("is-minimal") ? "已进入极简模式" : "已恢复桌面组件");
    });
    $("search-input")?.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        $("engine-btn").click();
      }
    });
    $("edit-done-btn").addEventListener("click", () => setEditMode(false));
    $("edit-add-btn").addEventListener("click", () => ($("store-drawer").hidden = false));
    $("quick-wp-btn").addEventListener("click", randomWallpaper);
    $("wp-random-btn").addEventListener("click", randomWallpaper);
    $("settings-btn").addEventListener("click", () => ($("settings-drawer").hidden = false));
    $("add-ddl-btn").addEventListener("click", () => openDdlEditor(null));
    $("add-sub-btn").addEventListener("click", () => openSubEditor(null));
    $("store-custom-icon-btn").addEventListener("click", addCustomIconDialog);

    // Search
    $("engine-btn").addEventListener("click", () => {
      const idx = SEARCH_ENGINES.findIndex((e) => e.id === state.prefs.searchEngine);
      const next = SEARCH_ENGINES[(idx + 1) % SEARCH_ENGINES.length];
      state.prefs.searchEngine = next.id;
      applyPrefs(); scheduleSave(); toast(`搜索引擎：${next.name}`);
    });
    $("search-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const q = $("search-input").value.trim();
      if (!q) { $("cmd-modal").hidden = false; $("cmd-input").value = ""; renderCmd(""); setTimeout(() => $("cmd-input").focus(), 15); return; }
      const eng = SEARCH_ENGINES.find((x) => x.id === state.prefs.searchEngine) || SEARCH_ENGINES[0];
      window.open(`${eng.url}${encodeURIComponent(q)}`, "_blank", "noopener,noreferrer");
      $("search-input").value = "";
    });

    // Store tabs
    document.querySelectorAll("[data-store-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.dataset.storeTab;
        document.querySelectorAll("[data-store-tab]").forEach((b) => b.classList.toggle("is-active", b === btn));
        $("store-widgets-pane").hidden = t !== "widgets";
        $("store-icons-pane").hidden = t !== "icons";
      });
    });

    // Wallpaper & Appearance
    $("wp-gallery").addEventListener("click", (e) => {
      const b = e.target.closest("[data-wp-id]");
      if (!b) return;
      state.prefs.wallpaperId = b.dataset.wpId;
      applyPrefs(); renderWallpaperGallery(); scheduleSave();
    });
    $("wp-url-apply").addEventListener("click", () => {
      const url = $("wp-url-input").value.trim();
      if (!/^https?:\/\//i.test(url)) return toast("请输入合法 https:// 图片地址");
      state.prefs.customWallpaper = url; state.prefs.wallpaperId = "custom";
      applyPrefs(); renderWallpaperGallery(); scheduleSave(); toast("已应用自定义壁纸");
    });
    $("wp-file-input").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        const img = new Image();
        img.onload = () => {
          const s = Math.min(1, 1600 / img.width);
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          try {
            localStorage.setItem(LOCAL_WP_KEY, c.toDataURL("image/jpeg", 0.82));
            state.prefs.wallpaperId = "local"; applyPrefs(); renderWallpaperGallery(); scheduleSave(); toast("已应用本地壁纸");
          } catch { toast("图片过大，请换小一点的"); }
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
    $("opt-blur").addEventListener("input", (e) => { state.prefs.blur = Number(e.target.value); applyPrefs(); scheduleSave(); });
    $("opt-dim").addEventListener("input", (e) => { state.prefs.dim = Number(e.target.value); applyPrefs(); scheduleSave(); });
    $("opt-dark-glass").addEventListener("change", (e) => { state.prefs.glassTheme = e.target.checked ? "dark" : "light"; applyPrefs(); scheduleSave(); });
    $("opt-hide-labels").addEventListener("change", (e) => { state.prefs.hideLabels = e.target.checked; applyPrefs(); scheduleSave(); });

    // Backup & Reset
    $("export-json-btn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `desk-backup-${todayStr()}.json`; a.click();
    });
    $("import-json-input").addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        state = migrateIfNeeded(parsed);
        renderAll(); scheduleSave(); toast("配置已恢复");
      } catch { toast("JSON 文件解析失败"); }
    });
    $("reset-layout-btn").addEventListener("click", () => {
      if (!window.confirm("重置为默认桌面小组件布局？（待办/订阅/便签会保留）")) return;
      state.widgets = defaultWidgets();
      renderGrid(); scheduleSave(); toast("已重置默认布局");
    });

    // Todo & Note
    $("todo-add-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = $("todo-add-input"), txt = inp.value.trim();
      if (!txt) return;
      state.todos.unshift({ id: uid("td"), text: txt, done: false });
      inp.value = ""; renderGrid(); renderModalsData(); scheduleSave();
    });
    $("scratchpad-input").addEventListener("input", (e) => {
      state.scratchpad = e.target.value;
      $("pad-stats").textContent = `${state.scratchpad.length} 字`;
      renderGrid(); scheduleSave();
    });
    $("pad-copy-btn").addEventListener("click", async () => { try { await navigator.clipboard.writeText(state.scratchpad || ""); toast("已复制"); } catch {} });
    $("pad-clear-btn").addEventListener("click", () => { if (!state.scratchpad || !window.confirm("清空便签？")) return; state.scratchpad = ""; renderGrid(); renderModalsData(); scheduleSave(); });

    // Subs filter
    document.querySelectorAll("[data-sub-filter]").forEach((t) => {
      t.addEventListener("click", () => {
        subFilter = t.dataset.subFilter;
        document.querySelectorAll("[data-sub-filter]").forEach((x) => x.classList.toggle("is-active", x === t));
        renderModalsData();
      });
    });

    // Login / Logout
    $("lock-btn").addEventListener("click", async () => { try { await fetch(API_LOGOUT, { method: "POST", credentials: "same-origin" }); } catch {} showGate(); });
    $("desk-login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      $("gate-error").hidden = true;
      try {
        const res = await fetch(API_LOGIN, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: $("gate-username").value.trim(), password: $("gate-password").value, remember: $("gate-remember").checked }) });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) { $("gate-error").textContent = d.error || "登录失败"; $("gate-error").hidden = false; return; }
        $("gate-password").value = ""; await loadDeskState();
      } catch { $("gate-error").textContent = "网络异常"; $("gate-error").hidden = false; }
    });

    // Right-click menu
    document.addEventListener("contextmenu", (e) => {
      if ($("desk-app").hidden || e.target.closest(".modal-backdrop, .drawer-backdrop, .search-capsule")) return;
      const slot = e.target.closest(".wt-slot:not(.is-add-slot)");
      e.preventDefault();
      if (slot?.dataset?.wid) openWidgetMenu(slot.dataset.wid, e.clientX, e.clientY);
      else openDesktopMenu(e.clientX, e.clientY);
    });

    // Drag-and-drop reordering
    const grid = $("wt-grid");
    grid.addEventListener("dragstart", (e) => {
      const slot = e.target.closest(".wt-slot:not(.is-add-slot)");
      if (!slot) return;
      dragWidgetId = slot.dataset.wid;
      slot.classList.add("is-dragging");
      e.dataTransfer.effectAllowed = "move";
    });
    grid.addEventListener("dragover", (e) => {
      const slot = e.target.closest(".wt-slot:not(.is-add-slot)");
      if (!slot || !dragWidgetId || slot.dataset.wid === dragWidgetId) return;
      e.preventDefault();
      document.querySelectorAll(".is-drag-over").forEach((el) => el.classList.remove("is-drag-over"));
      slot.classList.add("is-drag-over");
    });
    grid.addEventListener("drop", (e) => {
      const slot = e.target.closest(".wt-slot:not(.is-add-slot)");
      if (!slot || !dragWidgetId || slot.dataset.wid === dragWidgetId) return;
      e.preventDefault();
      const from = state.widgets.findIndex((x) => x.id === dragWidgetId);
      const to = state.widgets.findIndex((x) => x.id === slot.dataset.wid);
      if (from >= 0 && to >= 0) {
        const [moved] = state.widgets.splice(from, 1);
        state.widgets.splice(to, 0, moved);
        renderGrid(); scheduleSave();
      }
      dragWidgetId = null;
    });
    grid.addEventListener("dragend", () => {
      dragWidgetId = null;
      document.querySelectorAll(".is-dragging, .is-drag-over").forEach((el) => el.classList.remove("is-dragging", "is-drag-over"));
    });

    // Click delegation
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#ctx-menu") && !e.target.closest('[data-wact="menu"]')) hideCtx();

      const closeD = e.target.closest("[data-close-drawer]");
      if (closeD) { $(closeD.dataset.closeDrawer).hidden = true; return; }
      const closeM = e.target.closest("[data-close-modal]");
      if (closeM) { $(closeM.dataset.closeModal).hidden = true; return; }
      if (e.target.classList.contains("drawer-backdrop") || e.target.classList.contains("modal-backdrop")) { e.target.hidden = true; return; }

      if (e.target.closest("#add-tile-btn")) { $("store-drawer").hidden = false; return; }

      // Add widget from store
      const addW = e.target.closest("[data-add-widget]");
      if (addW) {
        const meta = WIDGET_CATALOG.find((c) => c.type === addW.dataset.addWidget);
        if (meta) {
          state.widgets.push({ id: uid("w"), type: meta.type, size: addW.dataset.addSize, config: { ...(meta.defaultConfig || {}) } });
          renderGrid(); scheduleSave(); toast(`已添加「${meta.title}」`);
        }
        return;
      }

      // Add preset icon
      const addP = e.target.closest("[data-add-preset]");
      if (addP) {
        const p = PRESET_ICONS[Number(addP.dataset.addPreset)];
        if (p) { state.widgets.push({ id: uid("w"), type: "icon", size: "1x1", config: { ...p } }); renderGrid(); scheduleSave(); toast(`已添加「${p.title}」`); }
        return;
      }

      // Widget control buttons (⋯ / ×)
      const wact = e.target.closest("[data-wact]");
      if (wact) {
        e.preventDefault(); e.stopPropagation();
        const wid = wact.dataset.wid;
        if (wact.dataset.wact === "delete") deleteWidget(wid);
        else {
          const r = wact.getBoundingClientRect();
          openWidgetMenu(wid, r.left - 130, r.bottom + 6);
        }
        return;
      }

      // Context menu actions
      const ctx = e.target.closest("[data-ctx]");
      if (ctx) {
        const act = ctx.dataset.ctx, wid = ctx.dataset.wid;
        const idx = state.widgets.findIndex((x) => x.id === wid);
        if (act === "edit" && idx >= 0) editWidget(state.widgets[idx]);
        else if (act === "delete" && idx >= 0) deleteWidget(wid);
        else if (act === "size" && idx >= 0) { state.widgets[idx].size = ctx.dataset.size; renderGrid(); scheduleSave(); }
        else if (act === "left" && idx > 0) { [state.widgets[idx - 1], state.widgets[idx]] = [state.widgets[idx], state.widgets[idx - 1]]; renderGrid(); scheduleSave(); }
        else if (act === "right" && idx >= 0 && idx < state.widgets.length - 1) { [state.widgets[idx + 1], state.widgets[idx]] = [state.widgets[idx], state.widgets[idx + 1]]; renderGrid(); scheduleSave(); }
        else if (act === "open-store-w") { $("store-drawer").hidden = false; document.querySelector('[data-store-tab="widgets"]').click(); }
        else if (act === "open-store-i") { $("store-drawer").hidden = false; document.querySelector('[data-store-tab="icons"]').click(); }
        else if (act === "random-wp") randomWallpaper();
        else if (act === "toggle-edit") setEditMode(!editMode);
        else if (act === "open-settings") $("settings-drawer").hidden = false;
        hideCtx();
        return;
      }

      // Open modals / editors from widget click (disabled while editing)
      if (!editMode) {
        const om = e.target.closest("[data-open-modal]");
        if (om) { renderModalsData(); $(om.dataset.openModal).hidden = false; return; }
        const oe = e.target.closest("[data-open-edit]");
        if (oe) { const w = state.widgets.find((x) => x.id === oe.dataset.openEdit); if (w) editWidget(w); return; }
      }

      // Pomodoro toggle
      const pomo = e.target.closest("[data-pomo-toggle]");
      if (pomo) {
        const wid = pomo.dataset.pomoToggle;
        const w = state.widgets.find((x) => x.id === wid);
        const cur = pomoTimers[wid] || { left: (w?.config?.minutes || 25) * 60, running: false, timer: null };
        if (cur.running) {
          clearInterval(cur.timer); cur.running = false;
        } else {
          cur.running = true;
          cur.timer = setInterval(() => {
            cur.left = Math.max(0, cur.left - 1);
            if (cur.left === 0) { clearInterval(cur.timer); cur.running = false; toast("专注时间到！"); }
            const el = document.querySelector(`[data-wid="${wid}"] .w-pomo-time`);
            if (el) el.textContent = `${String(Math.floor(cur.left / 60)).padStart(2, "0")}:${String(cur.left % 60).padStart(2, "0")}`;
          }, 1000);
        }
        pomoTimers[wid] = cur;
        pomo.textContent = cur.running ? "暂停" : "开始专注";
        return;
      }

      // Quote next
      const qt = e.target.closest("[data-quote-next]");
      if (qt) {
        const w = state.widgets.find((x) => x.id === qt.dataset.quoteNext);
        if (w) { w.config.idx = ((w.config.idx || 0) + 1) % QUOTES.length; renderGrid(); scheduleSave(); }
        return;
      }

      // Data actions (todos / ddls / subs)
      const act = e.target.closest("[data-action]");
      if (act) {
        const a = act.dataset.action, id = act.dataset.id;
        if (a === "toggle-todo") { const t = state.todos.find((x) => x.id === id); if (t) t.done = !t.done; renderGrid(); renderModalsData(); scheduleSave(); }
        else if (a === "del-todo") { state.todos = state.todos.filter((x) => x.id !== id); renderGrid(); renderModalsData(); scheduleSave(); }
        else if (a === "edit-ddl") { const d = state.ddls.find((x) => x.id === id); if (d) openDdlEditor(d); }
        else if (a === "del-ddl") { state.ddls = state.ddls.filter((x) => x.id !== id); renderGrid(); renderModalsData(); scheduleSave(); }
        else if (a === "renew-sub") { const s = state.subscriptions.find((x) => x.id === id); if (s) { s.nextDate = addCycleDate(s.nextDate, s.cycle); renderGrid(); renderModalsData(); scheduleSave(); toast(`已续费至 ${s.nextDate}`); } }
        else if (a === "toggle-sub-pause") { const s = state.subscriptions.find((x) => x.id === id); if (s) { s.paused = !s.paused; renderGrid(); renderModalsData(); scheduleSave(); } }
        else if (a === "edit-sub") { const s = state.subscriptions.find((x) => x.id === id); if (s) openSubEditor(s); }
        else if (a === "del-sub") { state.subscriptions = state.subscriptions.filter((x) => x.id !== id); renderGrid(); renderModalsData(); scheduleSave(); }
      }
    });

    // Command palette
    $("cmd-input").addEventListener("input", (e) => renderCmd(e.target.value));
    $("cmd-input").addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!cmdItems.length) return;
        cmdActiveIdx = (cmdActiveIdx + (e.key === "ArrowDown" ? 1 : -1) + cmdItems.length) % cmdItems.length;
        document.querySelectorAll(".cmd-item").forEach((el, i) => el.classList.toggle("is-selected", i === cmdActiveIdx));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const p = cmdItems[cmdActiveIdx];
        if (p) { $("cmd-modal").hidden = true; p.run(); }
      }
    });
    $("cmd-results").addEventListener("click", (e) => {
      const b = e.target.closest("[data-cmd-idx]");
      if (!b) return;
      const p = cmdItems[Number(b.dataset.cmdIdx)];
      if (p) { $("cmd-modal").hidden = true; p.run(); }
    });

    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if ($("desk-app").hidden) return;
        const m = $("cmd-modal"); m.hidden = !m.hidden;
        if (!m.hidden) { $("cmd-input").value = ""; renderCmd(""); setTimeout(() => $("cmd-input").focus(), 15); }
      } else if (e.key === "Escape") {
        hideCtx();
        document.querySelectorAll(".modal-backdrop, .drawer-backdrop").forEach((m) => (m.hidden = true));
      }
    });
  }

  async function loadDeskState() {
    try {
      const res = await fetch(API_DESK, { credentials: "same-origin" });
      if (res.status === 401) return showGate();
      if (!res.ok) throw new Error("fetch");
      const data = await res.json();
      state = migrateIfNeeded(data.state);
      persistLocal(); setSyncChip("synced", "已同步"); showApp(); renderAll();
    } catch {
      let cached = null;
      try { cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); } catch {}
      state = migrateIfNeeded(cached);
      setSyncChip("offline", "本地暂存"); showApp(); renderAll();
    }
  }

  updateClock();
  setInterval(updateClock, 30000);
  bindEvents();
  loadDeskState();
})();
