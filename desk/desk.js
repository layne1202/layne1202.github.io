(() => {
  "use strict";

  const API_DESK = "/api/journal/desk";
  const API_LOGIN = "/api/journal/auth/login";
  const API_LOGOUT = "/api/journal/auth/logout";
  const CACHE_KEY = "desk_state_cache_v2";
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

  // Curated aesthetic wallpapers (CSS multi-layer gradients + optional remote high-res photo layered on top)
  const WALLPAPERS = [
    {
      id: "sunset_beach",
      name: "暮色海岸",
      fallback: "radial-gradient(ellipse at 50% 24%, #f4bfa4 0%, #d49689 36%, #886c70 62%, #3b3235 100%)",
      url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1920&q=80"
    },
    {
      id: "misty_lake",
      name: "雾隐山湖",
      fallback: "linear-gradient(160deg, #91a8be 0%, #5a7790 42%, #2c4257 100%)",
      url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1920&q=80"
    },
    {
      id: "aurora_night",
      name: "极光深蓝",
      fallback: "radial-gradient(ellipse at 30% 20%, #2dd4bf 0%, #1d4ed8 45%, #0f172a 100%)",
      url: "https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1920&q=80"
    },
    {
      id: "sakura_dawn",
      name: "樱粉晨曦",
      fallback: "linear-gradient(155deg, #fce7f3 0%, #e9b7c8 45%, #8b6a7a 100%)",
      url: "https://images.unsplash.com/photo-1522383225653-ed111181a951?auto=format&fit=crop&w=1920&q=80"
    },
    {
      id: "alpine_snow",
      name: "雪岭松风",
      fallback: "linear-gradient(165deg, #cbd5e1 0%, #64748b 50%, #1e293b 100%)",
      url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1920&q=80"
    },
    {
      id: "amber_dusk",
      name: "琥珀余晖",
      fallback: "radial-gradient(circle at 70% 22%, #fbbf24 0%, #b45309 42%, #3b2318 100%)",
      url: ""
    },
    {
      id: "forest_rain",
      name: "青苔雨林",
      fallback: "linear-gradient(155deg, #52796f 0%, #2f3e46 65%, #162226 100%)",
      url: ""
    },
    {
      id: "indigo_silk",
      name: "靛青丝雾",
      fallback: "radial-gradient(ellipse at 35% 18%, #6366f1 0%, #312e81 48%, #0f172a 100%)",
      url: ""
    }
  ];

  const ICON_COLORS = [
    "linear-gradient(135deg, #38bdf8, #0284c7)",
    "linear-gradient(135deg, #fb7185, #e11d48)",
    "linear-gradient(135deg, #34d399, #059669)",
    "linear-gradient(135deg, #a78bfa, #6d28d9)",
    "linear-gradient(135deg, #1e293b, #0f172a)",
    "linear-gradient(135deg, #fb923c, #ea580c)"
  ];

  const WEATHER_CODES = {
    0: ["晴", "☀️"],
    1: ["晴间多云", "🌤"],
    2: ["多云", "⛅"],
    3: ["阴", "☁️"],
    45: ["雾", "🌫"],
    48: ["雾凇", "🌫"],
    51: ["小毛雨", "🌦"],
    61: ["小雨", "🌧"],
    63: ["中雨", "🌧"],
    65: ["大雨", "⛈"],
    71: ["小雪", "🌨"],
    73: ["中雪", "❄️"],
    80: ["阵雨", "🌦"],
    95: ["雷阵雨", "⛈"]
  };

  const $ = (id) => document.getElementById(id);

  let state = null;
  let subFilter = "active";
  let saveTimer = null;
  let toastTimer = null;
  let cmdItems = [];
  let cmdActiveIdx = 0;

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function todayStr() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());
    const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${m.year}-${m.month}-${m.day}`;
  }

  function daysBetween(targetDateStr) {
    if (!targetDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(targetDateStr)) return null;
    const t0 = new Date(`${todayStr()}T00:00:00+08:00`).getTime();
    const t1 = new Date(`${targetDateStr}T00:00:00+08:00`).getTime();
    return Math.round((t1 - t0) / 86400000);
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
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function defaultState() {
    return {
      version: 2,
      updatedAt: null,
      anniversary: { title: "重要纪念日", date: "2024-02-14" },
      prefs: {
        wallpaperId: "sunset_beach",
        customWallpaper: "",
        blur: 2,
        dim: 18,
        searchEngine: "bing",
        cityA: { name: "太原·小店", lat: 37.79, lon: 112.56 },
        cityB: { name: "上海·杨浦", lat: 31.26, lon: 121.52 },
        showWeather: true,
        showCalendar: true,
        showAnniversary: true
      },
      todos: [],
      ddls: [
        { id: "d_xmas", title: "圣诞节", date: "2026-12-25", tag: "节日" },
        { id: "d_ny", title: "元旦节", date: "2027-01-01", tag: "节日" }
      ],
      subscriptions: [],
      scratchpad: "",
      links: [
        {
          id: "grp_spaces",
          name: "桌面图标",
          items: [
            { id: "l_journal", title: "午后书房", url: "../journal/", color: ICON_COLORS[0] },
            { id: "l_cottage", title: "千里暖居", url: "../withnana/", color: ICON_COLORS[1] },
            { id: "l_gym", title: "运动间", url: "../gym/", color: ICON_COLORS[2] },
            { id: "l_resume", title: "简历工坊", url: "../resume/", color: ICON_COLORS[3] },
            { id: "l_github", title: "GitHub", url: "https://github.com/layne1202", color: ICON_COLORS[4] },
            { id: "l_gpt", title: "ChatGPT", url: "https://chatgpt.com/", color: ICON_COLORS[2] },
            { id: "l_overleaf", title: "Overleaf", url: "https://www.overleaf.com/", color: ICON_COLORS[5] }
          ]
        }
      ]
    };
  }

  function flattenLinks() {
    const out = [];
    for (const g of state.links || []) {
      for (const it of g.items || []) out.push({ groupId: g.id, item: it });
    }
    return out;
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
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(state));
    } catch {}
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
        if (!res.ok) throw new Error("save failed");
        setSyncChip("synced", "已同步");
        $("pad-status").textContent = "已同步云端";
      } catch {
        setSyncChip("offline", "本地暂存");
        $("pad-status").textContent = "已暂存本地";
      }
    }, 320);
  }

  function showGate() {
    $("desk-app").hidden = true;
    $("desk-gate").hidden = false;
  }

  function showApp() {
    $("desk-gate").hidden = true;
    $("desk-app").hidden = false;
  }

  // Wallpaper Engine
  function applyWallpaper() {
    const prefs = state.prefs || {};
    const layer = $("wp-layer");
    const blur = Number.isFinite(Number(prefs.blur)) ? Number(prefs.blur) : 2;
    const dim = Number.isFinite(Number(prefs.dim)) ? Number(prefs.dim) : 18;
    document.documentElement.style.setProperty("--wp-blur", `${blur}px`);
    document.documentElement.style.setProperty("--wp-dim", `${dim / 100}`);

    let localData = "";
    try {
      localData = localStorage.getItem(LOCAL_WP_KEY) || "";
    } catch {}

    if (prefs.wallpaperId === "local" && localData) {
      layer.style.backgroundImage = `url("${localData}")`;
    } else if (prefs.wallpaperId === "custom" && prefs.customWallpaper) {
      layer.style.backgroundImage = `url("${prefs.customWallpaper}")`;
    } else {
      const wp = WALLPAPERS.find((w) => w.id === prefs.wallpaperId) || WALLPAPERS[0];
      layer.style.backgroundImage = wp.url ? `url("${wp.url}"), ${wp.fallback}` : wp.fallback;
    }

    $("opt-blur").value = String(blur);
    $("opt-blur-val").textContent = `${blur}px`;
    $("opt-dim").value = String(dim);
    $("opt-dim-val").textContent = `${dim}%`;

    document.querySelectorAll("[data-toggle-widget]").forEach((cb) => {
      const key = cb.dataset.toggleWidget;
      const showKey = `show${key[0].toUpperCase()}${key.slice(1)}`;
      const visible = prefs[showKey] !== false;
      cb.checked = visible;
      document.querySelectorAll(`[data-widget="${key}"]`).forEach((el) => (el.hidden = !visible));
    });
  }

  function renderWallpaperGallery() {
    const wrap = $("wp-gallery");
    const current = state.prefs?.wallpaperId || "sunset_beach";
    wrap.innerHTML = WALLPAPERS.map(
      (w) => `
      <button type="button" class="wp-thumb ${w.id === current ? "is-active" : ""}" data-wp-id="${w.id}" style="background-image:${w.url ? `url('${w.url}'), ${w.fallback}` : w.fallback}">
        <span>${escapeHtml(w.name)}</span>
      </button>`
    ).join("");
  }

  // Clock & Lunar Calendar
  function updateClockAndCal() {
    const now = new Date();
    const hm = new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Shanghai",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(now);
    const fullDate = new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Shanghai",
      month: "long",
      day: "numeric",
      weekday: "long"
    }).format(now);
    $("hero-clock").textContent = hm;
    $("hero-date").textContent = fullDate;

    const parts = new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      weekday: "short"
    }).formatToParts(now);
    const pm = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    $("cal-day").textContent = pm.day || "--";
    $("cal-weekday").textContent = pm.weekday || "";
    $("cal-ym").textContent = `${pm.year}年${pm.month}月`;

    try {
      const lunar = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", {
        timeZone: "Asia/Shanghai",
        month: "long",
        day: "numeric"
      }).format(now);
      $("cal-lunar").textContent = lunar.replace(/^\d+/, "");
    } catch {
      $("cal-lunar").textContent = "农历";
    }
  }

  // Widgets Rendering
  function renderAnniversary() {
    const anni = state.anniversary || { title: "重要纪念日", date: "2024-02-14" };
    $("anni-title").textContent = anni.title || "重要纪念日";
    $("anni-date").textContent = anni.date || "--";
    const diff = daysBetween(anni.date);
    const days = diff === null ? "--" : Math.abs(diff).toLocaleString("zh-CN");
    $("anni-days").textContent = days;
  }

  function renderTodos() {
    const todos = state.todos || [];
    const pending = todos.filter((t) => !t.done);
    $("todo-count-num").textContent = String(pending.length);

    const previewUl = $("todo-preview-list");
    const previewItems = pending.slice(0, 5);
    previewUl.innerHTML = previewItems.length
      ? previewItems
          .map(
            (t, idx) => `
          <li>
            <button type="button" class="w-todo-item ${t.done ? "is-done" : ""}" data-action="toggle-todo" data-id="${escapeHtml(t.id)}">
              <span class="w-todo-bar" style="background:${TODO_COLORS[idx % TODO_COLORS.length]}"></span>
              <span class="w-todo-text">${escapeHtml(t.text)}</span>
            </button>
          </li>`
          )
          .join("")
      : `<li style="color:#94a3b8;font-size:12px;padding-top:10px;">今天很清爽，点右上角「新建计划 »」</li>`;

    const fullUl = $("todo-full-list");
    fullUl.innerHTML = todos.length
      ? todos
          .map(
            (t) => `
          <li class="task-row ${t.done ? "is-done" : ""}">
            <button class="task-check ${t.done ? "is-checked" : ""}" type="button" data-action="toggle-todo" data-id="${escapeHtml(t.id)}" aria-label="完成">
              <svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg>
            </button>
            <span class="task-text">${escapeHtml(t.text)}</span>
            <button class="mini-action is-danger" type="button" data-action="del-todo" data-id="${escapeHtml(t.id)}">删</button>
          </li>`
          )
          .join("")
      : `<li class="empty-hint">暂无待办记录。</li>`;
  }

  function renderAppIcons() {
    const anchor = $("app-icons-anchor");
    const items = flattenLinks();
    anchor.innerHTML = items
      .map(({ groupId, item }, i) => {
        const isExt = /^https?:\/\//i.test(item.url);
        const bg = item.color || ICON_COLORS[i % ICON_COLORS.length];
        const ch = (item.title || "?").trim().slice(0, 1).toUpperCase();
        return `
      <div class="wt-slot wt-span-1x1">
        <a class="w-app-tile" href="${escapeHtml(item.url)}" style="background:${bg}" ${isExt ? 'target="_blank" rel="noopener noreferrer"' : ""}>
          <span>${escapeHtml(ch)}</span>
          <button class="w-app-edit" type="button" data-action="edit-link" data-group="${escapeHtml(groupId)}" data-id="${escapeHtml(item.id)}" aria-label="编辑图标">
            <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/></svg>
          </button>
        </a>
        <span class="wt-label">${escapeHtml(item.title)}</span>
      </div>`;
      })
      .join("");
  }

  function renderDdls() {
    const list = [...(state.ddls || [])]
      .filter((d) => {
        const diff = daysBetween(d.date);
        return diff === null || diff >= 0;
      })
      .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));

    if (!list.length) {
      $("ddl-hero-days").textContent = "--";
      $("ddl-hero-name").textContent = "暂无倒计时";
      $("ddl-hero-date").textContent = "点击添加";
      $("ddl-mini-list").innerHTML = "";
    } else {
      const hero = list[0];
      const hd = daysBetween(hero.date);
      $("ddl-hero-days").textContent = hd === null ? "--" : String(hd);
      $("ddl-hero-name").textContent = hero.title;
      $("ddl-hero-date").textContent = hero.date;
      $("ddl-mini-list").innerHTML = list
        .slice(1, 3)
        .map((d) => {
          const dd = daysBetween(d.date);
          return `<li><span>${escapeHtml(d.title)}</span><b>${dd === null ? "-" : `${dd}天`}</b></li>`;
        })
        .join("");
    }

    const full = [...(state.ddls || [])].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
    $("ddl-full-list").innerHTML = full.length
      ? full
          .map((d) => {
            const diff = daysBetween(d.date);
            const label = diff === null ? "未设" : diff < 0 ? `逾期 ${Math.abs(diff)} 天` : diff === 0 ? "今天" : `剩 ${diff} 天`;
            return `
          <li class="task-row">
            <div class="task-text"><strong>${escapeHtml(d.title)}</strong> <small style="color:#64748b">${escapeHtml(d.date)}</small></div>
            <span class="cmd-tag">${label}</span>
            <button class="mini-action" type="button" data-action="edit-ddl" data-id="${escapeHtml(d.id)}">改</button>
            <button class="mini-action is-danger" type="button" data-action="del-ddl" data-id="${escapeHtml(d.id)}">完</button>
          </li>`;
          })
          .join("")
      : `<li class="empty-hint">暂无节日或 DDL。</li>`;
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

  function renderSubs() {
    const all = state.subscriptions || [];
    const active = all.filter((s) => !s.paused);
    const monthly = active.reduce((s, x) => s + subMonthlyCny(x), 0);
    const yearly = monthly * 12;
    const soon = active.filter((x) => {
      if (x.cycle === "once") return false;
      const d = daysBetween(x.nextDate);
      return d !== null && d <= 7;
    }).length;

    $("w-subs-monthly").textContent = `¥${Math.round(monthly).toLocaleString("zh-CN")}`;
    $("w-subs-summary").textContent = `${active.length} 项生效中 · 年估 ¥${Math.round(yearly).toLocaleString("zh-CN")}`;
    const wBadge = $("w-subs-soon");
    wBadge.hidden = soon === 0;
    wBadge.textContent = `${soon} 临期`;
    $("w-subs-bar-fill").style.width = `${Math.min(100, Math.max(12, Math.round((monthly / 500) * 100)))}%`;

    $("subs-monthly").textContent = `¥${Math.round(monthly).toLocaleString("zh-CN")}`;
    $("subs-yearly").textContent = `¥${Math.round(yearly).toLocaleString("zh-CN")}`;
    $("subs-active-count").textContent = String(active.length);
    $("subs-soon-count").textContent = String(soon);

    const shown = (subFilter === "paused" ? all.filter((s) => s.paused) : active).sort((a, b) =>
      (a.nextDate || "9999").localeCompare(b.nextDate || "9999")
    );
    $("subs-list").innerHTML = shown.length
      ? shown
          .map((s) => {
            const sym = CURRENCY_SYMBOLS[s.currency] || "¥";
            const diff = s.nextDate ? daysBetween(s.nextDate) : null;
            let cls = "";
            let st = s.paused ? "已停用" : s.autoRenew ? "自动续费" : "手动续费";
            if (!s.paused && diff !== null && s.cycle !== "once") {
              if (diff < 0) {
                cls = "is-overdue";
                st = `过期 ${Math.abs(diff)} 天`;
              } else if (diff <= 7) {
                cls = "is-soon";
                st = diff === 0 ? "今日到期" : `${diff} 天后`;
              }
            }
            return `
          <article class="sub-card ${cls}">
            <div class="sub-top">
              <div><div class="sub-name">${escapeHtml(s.name)}</div><span class="sub-cat">${escapeHtml(s.category || "其他")}</span></div>
              <div class="sub-price"><strong>${sym}${Number(s.amount || 0).toFixed(Number(s.amount || 0) % 1 ? 2 : 0)}</strong><small>${CYCLE_LABELS[s.cycle] || "月付"}</small></div>
            </div>
            <div class="sub-meta"><span>下次：${escapeHtml(s.nextDate || "未设")}</span><span class="sub-status ${cls}">${st}</span></div>
            ${s.note ? `<p class="sub-note">${escapeHtml(s.note)}</p>` : ""}
            <div class="sub-actions">
              ${!s.paused && s.cycle !== "once" ? `<button class="btn btn-sm btn-secondary" type="button" data-action="renew-sub" data-id="${escapeHtml(s.id)}">已续费 +1 周期</button>` : `<span></span>`}
              <div>
                <button class="mini-action" type="button" data-action="toggle-sub-pause" data-id="${escapeHtml(s.id)}">${s.paused ? "恢复" : "停用"}</button>
                <button class="mini-action" type="button" data-action="edit-sub" data-id="${escapeHtml(s.id)}">改</button>
                <button class="mini-action is-danger" type="button" data-action="del-sub" data-id="${escapeHtml(s.id)}">删</button>
              </div>
            </div>
          </article>`;
          })
          .join("")
      : `<p class="empty-hint">${subFilter === "paused" ? "暂无已停用订阅。" : "点击右上角「+ 记录订阅」开始统计。"}</p>`;
  }

  function renderNote() {
    const txt = state.scratchpad || "";
    $("w-note-preview").textContent = txt.trim() ? txt.trim().split("\n")[0].slice(0, 18) : "新建笔记 »";
    const ta = $("scratchpad-input");
    if (document.activeElement !== ta) ta.value = txt;
    $("pad-stats").textContent = `${txt.length} 字`;
  }

  function renderEngineBadge() {
    const eng = SEARCH_ENGINES.find((e) => e.id === state.prefs?.searchEngine) || SEARCH_ENGINES[0];
    $("engine-badge").textContent = eng.badge;
  }

  async function fetchCityWeather(city, prefix) {
    $(`${prefix}-name`).textContent = city.name;
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FShanghai&forecast_days=1`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("weather");
      const data = await res.json();
      const t = Math.round(data.current.temperature_2m);
      const code = data.current.weather_code;
      const hi = Math.round(data.daily.temperature_2m_max[0]);
      const lo = Math.round(data.daily.temperature_2m_min[0]);
      const [label, ico] = WEATHER_CODES[code] || ["多云", "⛅"];
      $(`${prefix}-temp`).textContent = `${t}°`;
      $(`${prefix}-ico`).textContent = ico;
      $(`${prefix}-desc`).textContent = `${label} ${hi}° ~ ${lo}°`;
    } catch {
      $(`${prefix}-temp`).textContent = "--°";
      $(`${prefix}-desc`).textContent = "点击配置城市";
    }
  }

  function renderWeather() {
    const prefs = state.prefs || {};
    fetchCityWeather(prefs.cityA || { name: "太原·小店", lat: 37.79, lon: 112.56 }, "wa");
    fetchCityWeather(prefs.cityB || { name: "上海·杨浦", lat: 31.26, lon: 121.52 }, "wb");
  }

  function renderAll() {
    applyWallpaper();
    renderWallpaperGallery();
    renderEngineBadge();
    renderAnniversary();
    renderTodos();
    renderAppIcons();
    renderDdls();
    renderSubs();
    renderNote();
    renderWeather();
  }

  // Generic Editor
  function closeModal(id) {
    $(id).hidden = true;
  }

  function openEditor({ title, html, onSubmit, onDelete }) {
    $("editor-title").textContent = title;
    const form = $("editor-form");
    form.innerHTML = `${html}
      <div class="editor-actions">
        ${onDelete ? `<button type="button" class="btn btn-sm btn-danger-ghost" id="editor-del-btn">删除</button>` : `<span></span>`}
        <div class="editor-actions-right">
          <button type="button" class="btn btn-sm btn-ghost" id="editor-cancel-btn">取消</button>
          <button type="submit" class="btn btn-sm btn-primary">保存</button>
        </div>
      </div>`;
    $("editor-modal").hidden = false;
    $("editor-cancel-btn").onclick = () => closeModal("editor-modal");
    if (onDelete) {
      $("editor-del-btn").onclick = () => {
        onDelete();
        closeModal("editor-modal");
      };
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      if (onSubmit(new FormData(form)) !== false) closeModal("editor-modal");
    };
  }

  function openLinkEditor(groupId = null, existing = null) {
    openEditor({
      title: existing ? "编辑桌面图标" : "添加桌面图标",
      html: `
        <label class="field"><span>名称</span><input name="title" maxlength="24" required value="${escapeHtml(existing?.title || "")}" placeholder="例如：Zotero" /></label>
        <label class="field"><span>网址或相对路径</span><input name="url" maxlength="300" required value="${escapeHtml(existing?.url || "")}" placeholder="https://..." /></label>`,
      onSubmit(fd) {
        const title = String(fd.get("title") || "").trim();
        let url = String(fd.get("url") || "").trim();
        if (!title || !url) return false;
        if (!/^(https?:\/\/|\.\.?\/|\/)/i.test(url)) url = `https://${url}`;
        if (!state.links.length) state.links.push({ id: "grp_spaces", name: "桌面图标", items: [] });
        if (existing && groupId) {
          existing.title = title;
          existing.url = url;
        } else {
          const idx = flattenLinks().length;
          state.links[0].items.push({ id: uid("l"), title, url, color: ICON_COLORS[idx % ICON_COLORS.length] });
        }
        renderAppIcons();
        scheduleSave();
      },
      onDelete:
        existing && groupId
          ? () => {
              const g = state.links.find((x) => x.id === groupId);
              if (g) g.items = g.items.filter((i) => i.id !== existing.id);
              renderAppIcons();
              scheduleSave();
            }
          : null
    });
  }

  function openAnniEditor() {
    const anni = state.anniversary || { title: "重要纪念日", date: "2024-02-14" };
    openEditor({
      title: "编辑纪念日",
      html: `
        <label class="field"><span>标题</span><input name="title" maxlength="24" required value="${escapeHtml(anni.title)}" /></label>
        <label class="field"><span>起始日期</span><input name="date" type="date" required value="${escapeHtml(anni.date)}" /></label>`,
      onSubmit(fd) {
        state.anniversary = { title: String(fd.get("title") || "").trim(), date: String(fd.get("date") || "") };
        renderAnniversary();
        scheduleSave();
      }
    });
  }

  function openDdlEditor(existing = null) {
    openEditor({
      title: existing ? "编辑 DDL" : "新增节日 / DDL",
      html: `
        <label class="field"><span>名称</span><input name="title" maxlength="60" required value="${escapeHtml(existing?.title || "")}" placeholder="例如：ESSD 返修提交" /></label>
        <label class="field"><span>日期</span><input name="date" type="date" required value="${escapeHtml(existing?.date || todayStr())}" /></label>`,
      onSubmit(fd) {
        const title = String(fd.get("title") || "").trim();
        const date = String(fd.get("date") || "");
        if (!title || !date) return false;
        if (existing) {
          existing.title = title;
          existing.date = date;
        } else {
          state.ddls.push({ id: uid("d"), title, date, tag: "DDL" });
        }
        renderDdls();
        scheduleSave();
      },
      onDelete: existing
        ? () => {
            state.ddls = state.ddls.filter((x) => x.id !== existing.id);
            renderDdls();
            scheduleSave();
          }
        : null
    });
  }

  function openSubEditor(existing = null) {
    const catOpts = SUB_CATS.map((c) => `<option value="${c}" ${(existing?.category || "AI") === c ? "selected" : ""}>${c}</option>`).join("");
    openEditor({
      title: existing ? "编辑会员订阅" : "记录会员订阅",
      html: `
        <label class="field"><span>服务名称</span><input name="name" maxlength="60" required value="${escapeHtml(existing?.name || "")}" placeholder="例如：ChatGPT Plus / iCloud+" /></label>
        <div class="field-row-2">
          <label class="field"><span>金额</span><input name="amount" type="number" step="0.01" min="0" required value="${escapeHtml(existing?.amount ?? "")}" /></label>
          <label class="field"><span>币种</span><select name="currency"><option value="CNY" ${(existing?.currency || "CNY") === "CNY" ? "selected" : ""}>CNY (¥)</option><option value="USD" ${existing?.currency === "USD" ? "selected" : ""}>USD ($)</option><option value="EUR" ${existing?.currency === "EUR" ? "selected" : ""}>EUR (€)</option></select></label>
        </div>
        <div class="field-row-2">
          <label class="field"><span>周期</span><select name="cycle"><option value="monthly" ${(existing?.cycle || "monthly") === "monthly" ? "selected" : ""}>月付</option><option value="quarterly" ${existing?.cycle === "quarterly" ? "selected" : ""}>季付</option><option value="yearly" ${existing?.cycle === "yearly" ? "selected" : ""}>年付</option><option value="once" ${existing?.cycle === "once" ? "selected" : ""}>一次性</option></select></label>
          <label class="field"><span>分类</span><select name="category">${catOpts}</select></label>
        </div>
        <label class="field"><span>下次续费/到期日期</span><input name="nextDate" type="date" value="${escapeHtml(existing?.nextDate || addCycleDate(todayStr(), "monthly"))}" /></label>
        <label class="check-row"><input name="autoRenew" type="checkbox" ${(existing?.autoRenew ?? true) ? "checked" : ""} /><span>已开启自动续费</span></label>
        <label class="field"><span>备注</span><input name="note" maxlength="100" value="${escapeHtml(existing?.note || "")}" /></label>`,
      onSubmit(fd) {
        const name = String(fd.get("name") || "").trim();
        const amount = Number(fd.get("amount"));
        if (!name || !Number.isFinite(amount) || amount < 0) return false;
        const p = {
          id: existing?.id || uid("sub"),
          name,
          amount,
          currency: String(fd.get("currency") || "CNY"),
          cycle: String(fd.get("cycle") || "monthly"),
          category: String(fd.get("category") || "其他"),
          nextDate: String(fd.get("nextDate") || ""),
          autoRenew: fd.get("autoRenew") === "on",
          note: String(fd.get("note") || "").trim(),
          paused: Boolean(existing?.paused)
        };
        if (existing) Object.assign(existing, p);
        else state.subscriptions.push(p);
        renderSubs();
        scheduleSave();
        toast(existing ? "已更新订阅" : "已记录订阅");
      },
      onDelete: existing
        ? () => {
            state.subscriptions = state.subscriptions.filter((x) => x.id !== existing.id);
            renderSubs();
            scheduleSave();
          }
        : null
    });
  }

  function openCityEditor(slot) {
    const key = slot === "a" ? "cityA" : "cityB";
    const cur = state.prefs[key] || { name: "", lat: 31.23, lon: 121.47 };
    openEditor({
      title: `设置城市 ${slot.toUpperCase()} 天气`,
      html: `
        <label class="field"><span>显示名称</span><input name="name" maxlength="20" required value="${escapeHtml(cur.name)}" /></label>
        <div class="field-row-2">
          <label class="field"><span>纬度 (lat)</span><input name="lat" type="number" step="0.01" required value="${escapeHtml(cur.lat)}" /></label>
          <label class="field"><span>经度 (lon)</span><input name="lon" type="number" step="0.01" required value="${escapeHtml(cur.lon)}" /></label>
        </div>`,
      onSubmit(fd) {
        state.prefs[key] = {
          name: String(fd.get("name") || "").trim(),
          lat: Number(fd.get("lat")),
          lon: Number(fd.get("lon"))
        };
        renderWeather();
        scheduleSave();
      }
    });
  }

  // Command Palette
  function buildCmdCatalog() {
    const out = [
      { title: "随机切换唯美壁纸", sub: "从精选壁纸库切换", tag: "壁纸", run: randomWallpaper },
      { title: "打开壁纸与外观设置", sub: "上传本地壁纸 / 模糊度 / 遮罩", tag: "设置", run: () => ($("settings-drawer").hidden = false) },
      { title: "记录会员订阅", sub: "月均 / 年总自动折算", tag: "订阅", run: () => openSubEditor(null) },
      { title: "新建待办计划", sub: "写入 To do", tag: "待办", run: () => ($("todo-modal").hidden = false) },
      { title: "新增节日 / DDL", sub: "倒计时管理", tag: "DDL", run: () => openDdlEditor(null) },
      { title: "打开暂存便签", sub: "自动同步云端", tag: "笔记", run: () => ($("note-modal").hidden = false) }
    ];
    for (const { item } of flattenLinks()) {
      out.push({
        title: item.title,
        sub: item.url,
        tag: "入口",
        run: () => {
          if (/^https?:\/\//i.test(item.url)) window.open(item.url, "_blank", "noopener,noreferrer");
          else window.location.href = item.url;
        }
      });
    }
    return out;
  }

  function renderCmd(q) {
    const key = (q || "").trim().toLowerCase();
    const list = buildCmdCatalog();
    cmdItems = key ? list.filter((i) => `${i.title} ${i.sub} ${i.tag}`.toLowerCase().includes(key)) : list;
    cmdActiveIdx = 0;
    $("cmd-results").innerHTML = cmdItems
      .map(
        (it, idx) => `
      <li><button type="button" class="cmd-item ${idx === 0 ? "is-selected" : ""}" data-cmd-idx="${idx}">
        <span><strong>${escapeHtml(it.title)}</strong><small>${escapeHtml(it.sub)}</small></span>
        <span class="cmd-tag">${escapeHtml(it.tag)}</span>
      </button></li>`
      )
      .join("");
  }

  function randomWallpaper() {
    const cur = state.prefs.wallpaperId;
    const pool = WALLPAPERS.filter((w) => w.id !== cur);
    const pick = pool[Math.floor(Math.random() * pool.length)] || WALLPAPERS[0];
    state.prefs.wallpaperId = pick.id;
    applyWallpaper();
    renderWallpaperGallery();
    scheduleSave();
    toast(`已切换壁纸：${pick.name}`);
  }

  function handleLocalWallpaperUpload(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1600;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        try {
          localStorage.setItem(LOCAL_WP_KEY, dataUrl);
          state.prefs.wallpaperId = "local";
          applyWallpaper();
          renderWallpaperGallery();
          scheduleSave();
          toast("已应用本地壁纸");
        } catch {
          toast("图片过大，请换一张小一点的图片");
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function bindEvents() {
    // Login & Logout
    $("lock-btn").addEventListener("click", async () => {
      try {
        await fetch(API_LOGOUT, { method: "POST", credentials: "same-origin" });
      } catch {}
      showGate();
    });
    $("desk-login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = $("gate-error");
      errEl.hidden = true;
      try {
        const res = await fetch(API_LOGIN, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: $("gate-username").value.trim(),
            password: $("gate-password").value,
            remember: $("gate-remember").checked
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          errEl.textContent = data.error || "账号或密码不正确";
          errEl.hidden = false;
          return;
        }
        $("gate-password").value = "";
        await loadDeskState();
      } catch {
        errEl.textContent = "网络异常，请重试";
        errEl.hidden = false;
      }
    });

    // Search capsule
    $("engine-btn").addEventListener("click", () => {
      const idx = SEARCH_ENGINES.findIndex((e) => e.id === state.prefs.searchEngine);
      const next = SEARCH_ENGINES[(idx + 1) % SEARCH_ENGINES.length];
      state.prefs.searchEngine = next.id;
      renderEngineBadge();
      scheduleSave();
      toast(`搜索引擎：${next.name}`);
    });
    $("search-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const q = $("search-input").value.trim();
      if (!q) {
        $("cmd-modal").hidden = false;
        $("cmd-input").value = "";
        renderCmd("");
        setTimeout(() => $("cmd-input").focus(), 15);
        return;
      }
      const eng = SEARCH_ENGINES.find((e) => e.id === state.prefs.searchEngine) || SEARCH_ENGINES[0];
      window.open(`${eng.url}${encodeURIComponent(q)}`, "_blank", "noopener,noreferrer");
      $("search-input").value = "";
    });

    // Widget openers
    $("w-anni").addEventListener("click", openAnniEditor);
    $("todo-new-btn").addEventListener("click", () => ($("todo-modal").hidden = false));
    $("w-ddl").addEventListener("click", () => ($("ddl-modal").hidden = false));
    $("w-subs").addEventListener("click", () => ($("subs-modal").hidden = false));
    $("w-note").addEventListener("click", () => ($("note-modal").hidden = false));
    $("w-weather-a").addEventListener("click", () => openCityEditor("a"));
    $("w-weather-b").addEventListener("click", () => openCityEditor("b"));
    $("add-tile-btn").addEventListener("click", () => openLinkEditor(null, null));
    $("add-ddl-btn").addEventListener("click", () => openDdlEditor(null));
    $("add-sub-btn").addEventListener("click", () => openSubEditor(null));

    // Settings drawer
    $("settings-btn").addEventListener("click", () => ($("settings-drawer").hidden = false));
    $("settings-close").addEventListener("click", () => ($("settings-drawer").hidden = true));
    $("settings-drawer").addEventListener("click", (e) => {
      if (e.target.id === "settings-drawer") $("settings-drawer").hidden = true;
    });
    $("quick-wp-btn").addEventListener("click", randomWallpaper);
    $("wp-random-btn").addEventListener("click", randomWallpaper);
    $("wp-gallery").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-wp-id]");
      if (!btn) return;
      state.prefs.wallpaperId = btn.dataset.wpId;
      applyWallpaper();
      renderWallpaperGallery();
      scheduleSave();
    });
    $("wp-url-apply").addEventListener("click", () => {
      const url = $("wp-url-input").value.trim();
      if (!/^https?:\/\//i.test(url)) return toast("请输入合法的 https:// 图片地址");
      state.prefs.customWallpaper = url;
      state.prefs.wallpaperId = "custom";
      applyWallpaper();
      renderWallpaperGallery();
      scheduleSave();
      toast("已应用自定义壁纸");
    });
    $("wp-file-input").addEventListener("change", (e) => handleLocalWallpaperUpload(e.target.files?.[0]));
    $("opt-blur").addEventListener("input", (e) => {
      state.prefs.blur = Number(e.target.value);
      applyWallpaper();
      scheduleSave();
    });
    $("opt-dim").addEventListener("input", (e) => {
      state.prefs.dim = Number(e.target.value);
      applyWallpaper();
      scheduleSave();
    });
    document.querySelectorAll("[data-toggle-widget]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const key = cb.dataset.toggleWidget;
        state.prefs[`show${key[0].toUpperCase()}${key.slice(1)}`] = cb.checked;
        applyWallpaper();
        scheduleSave();
      });
    });

    // Todo add
    $("todo-add-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = $("todo-add-input");
      const text = inp.value.trim();
      if (!text) return;
      state.todos.unshift({ id: uid("td"), text, done: false });
      inp.value = "";
      renderTodos();
      scheduleSave();
    });

    // Note scratchpad
    $("scratchpad-input").addEventListener("input", (e) => {
      state.scratchpad = e.target.value;
      renderNote();
      scheduleSave();
    });
    $("pad-copy-btn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(state.scratchpad || "");
        toast("已复制便签内容");
      } catch {
        toast("复制失败");
      }
    });
    $("pad-clear-btn").addEventListener("click", () => {
      if (!state.scratchpad || !window.confirm("确定清空便签吗？")) return;
      state.scratchpad = "";
      renderNote();
      scheduleSave();
    });

    // Subs filter
    document.querySelectorAll("[data-sub-filter]").forEach((t) => {
      t.addEventListener("click", () => {
        subFilter = t.dataset.subFilter;
        document.querySelectorAll("[data-sub-filter]").forEach((x) => x.classList.toggle("is-active", x === t));
        renderSubs();
      });
    });

    // Modal close buttons & backdrops
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll(".modal-backdrop").forEach((bd) => {
      bd.addEventListener("click", (e) => {
        if (e.target === bd) bd.hidden = true;
      });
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
        if (p) {
          closeModal("cmd-modal");
          p.run();
        }
      }
    });
    $("cmd-results").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cmd-idx]");
      if (!btn) return;
      const p = cmdItems[Number(btn.dataset.cmdIdx)];
      if (p) {
        closeModal("cmd-modal");
        p.run();
      }
    });

    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if ($("desk-app").hidden) return;
        const m = $("cmd-modal");
        m.hidden = !m.hidden;
        if (!m.hidden) {
          $("cmd-input").value = "";
          renderCmd("");
          setTimeout(() => $("cmd-input").focus(), 15);
        }
      } else if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop, .drawer-backdrop").forEach((m) => (m.hidden = true));
      }
    });

    // Delegated actions
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action === "toggle-todo") {
        const t = state.todos.find((x) => x.id === id);
        if (t) t.done = !t.done;
        renderTodos();
        scheduleSave();
      } else if (action === "del-todo") {
        state.todos = state.todos.filter((x) => x.id !== id);
        renderTodos();
        scheduleSave();
      } else if (action === "edit-link") {
        e.preventDefault();
        e.stopPropagation();
        const g = state.links.find((x) => x.id === btn.dataset.group);
        const it = g?.items?.find((x) => x.id === id);
        if (it) openLinkEditor(g.id, it);
      } else if (action === "edit-ddl") {
        const d = state.ddls.find((x) => x.id === id);
        if (d) openDdlEditor(d);
      } else if (action === "del-ddl") {
        state.ddls = state.ddls.filter((x) => x.id !== id);
        renderDdls();
        scheduleSave();
      } else if (action === "renew-sub") {
        const s = state.subscriptions.find((x) => x.id === id);
        if (s) {
          s.nextDate = addCycleDate(s.nextDate, s.cycle);
          renderSubs();
          scheduleSave();
          toast(`已续费至 ${s.nextDate}`);
        }
      } else if (action === "toggle-sub-pause") {
        const s = state.subscriptions.find((x) => x.id === id);
        if (s) {
          s.paused = !s.paused;
          renderSubs();
          scheduleSave();
        }
      } else if (action === "edit-sub") {
        const s = state.subscriptions.find((x) => x.id === id);
        if (s) openSubEditor(s);
      } else if (action === "del-sub") {
        state.subscriptions = state.subscriptions.filter((x) => x.id !== id);
        renderSubs();
        scheduleSave();
      }
    });
  }

  async function loadDeskState() {
    try {
      const res = await fetch(API_DESK, { credentials: "same-origin" });
      if (res.status === 401) return showGate();
      if (!res.ok) throw new Error("fetch");
      const data = await res.json();
      const def = defaultState();
      state = {
        ...def,
        ...(data.state || {}),
        prefs: { ...def.prefs, ...(data.state?.prefs || {}) },
        anniversary: { ...def.anniversary, ...(data.state?.anniversary || {}) }
      };
      persistLocal();
      setSyncChip("synced", "已同步");
      showApp();
      renderAll();
    } catch {
      let cached = null;
      try {
        cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      } catch {}
      state = cached ? { ...defaultState(), ...cached } : defaultState();
      setSyncChip("offline", "本地暂存");
      showApp();
      renderAll();
    }
  }

  updateClockAndCal();
  setInterval(updateClockAndCal, 30000);
  bindEvents();
  loadDeskState();
})();
