/**
 * Personal Workspace (/desk/) Cloud Sync API
 * - Strict owner-only access (mounted behind checkAuth in worker/src/index.js).
 * - Uses a single lightweight D1 table `desk_state` with zero impact on existing tables.
 */

const MAX_STATE_BYTES = 256 * 1024; // 256 KB guard

function todayShanghai() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function buildDefaultDeskState() {
  return {
    version: 1,
    updatedAt: null,
    lastFocusDate: todayShanghai(),
    top3: [],
    todos: [],
    ddls: [],
    subscriptions: [],
    scratchpad: "",
    anniversary: { title: "重要纪念日", date: "2024-02-14" },
    birthdays: [],
    widgets: [],
    prefs: {
      wallpaperId: "sunset_beach",
      customWallpaper: "",
      blur: 1,
      dim: 16,
      glassTheme: "light",
      hideLabels: false,
      searchEngine: "bing",
      cityA: { name: "太原·小店", lat: 37.79, lon: 112.56 },
      cityB: { name: "上海·杨浦", lat: 31.26, lon: 121.52 },
      showWeather: true,
      showCalendar: true,
      showAnniversary: true
    },
    links: [
      {
        id: "grp_spaces",
        name: "我的空间",
        items: [
          { id: "lnk_journal", title: "午后书房", url: "../journal/", desc: "格志与习惯" },
          { id: "lnk_cottage", title: "千里暖居", url: "../withnana/", desc: "双人小屋" },
          { id: "lnk_gym", title: "栖光运动间", url: "../gym/", desc: "打卡与笔记" },
          { id: "lnk_resume", title: "简历工坊", url: "../resume/", desc: "多版本简历" },
          { id: "lnk_stats", title: "访客观测台", url: "../stats/", desc: "匿名统计" }
        ]
      },
      {
        id: "grp_research",
        name: "科研与论文",
        items: [
          { id: "lnk_scholar", title: "Google Scholar", url: "https://scholar.google.com/", desc: "文献检索" },
          { id: "lnk_overleaf", title: "Overleaf", url: "https://www.overleaf.com/", desc: "LaTeX 写作" },
          { id: "lnk_arxiv", title: "arXiv", url: "https://arxiv.org/", desc: "预印本" },
          { id: "lnk_zenodo", title: "Zenodo", url: "https://zenodo.org/", desc: "数据归档" }
        ]
      },
      {
        id: "grp_dev",
        name: "开发与工具",
        items: [
          { id: "lnk_github", title: "GitHub", url: "https://github.com/layne1202", desc: "代码仓库" },
          { id: "lnk_cf", title: "Cloudflare", url: "https://dash.cloudflare.com/", desc: "Workers / D1" },
          { id: "lnk_gmail", title: "Gmail", url: "https://mail.google.com/", desc: "邮箱" },
          { id: "lnk_gpt", title: "ChatGPT", url: "https://chatgpt.com/", desc: "AI 助手" }
        ]
      }
    ]
  };
}

const deskTableReadyByDb = new WeakSet();

async function ensureDeskTable(env) {
  if (!env?.DB || deskTableReadyByDb.has(env.DB)) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS desk_state (
      id TEXT PRIMARY KEY,
      state_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`
  ).run();
  deskTableReadyByDb.add(env.DB);
}

function sanitizeDeskPayload(raw) {
  if (!raw || typeof raw !== "object") return null;
  const arrOrEmpty = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
  const strOrEmpty = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
  const clean = {
    version: 1,
    updatedAt: new Date().toISOString(),
    lastFocusDate: strOrEmpty(raw.lastFocusDate, 16) || todayShanghai(),
    top3: arrOrEmpty(raw.top3, 12),
    todos: arrOrEmpty(raw.todos, 200),
    ddls: arrOrEmpty(raw.ddls, 80),
    subscriptions: arrOrEmpty(raw.subscriptions, 120),
    scratchpad: strOrEmpty(raw.scratchpad, 40000),
    anniversary: raw.anniversary && typeof raw.anniversary === "object" ? raw.anniversary : undefined,
    birthdays: arrOrEmpty(raw.birthdays, 40),
    widgets: arrOrEmpty(raw.widgets, 80),
    prefs: raw.prefs && typeof raw.prefs === "object" ? raw.prefs : undefined,
    links: arrOrEmpty(raw.links, 24)
  };
  const serialized = JSON.stringify(clean);
  if (serialized.length > MAX_STATE_BYTES) {
    return { error: "工作台数据体积超出限制（最大 256 KB）" };
  }
  return { state: clean, serialized };
}

export async function handleDeskRequest(request, env, path, method, jsonResponse, readJsonBody) {
  if (!env.DB) {
    return jsonResponse({ ok: false, error: "D1 数据库未绑定" }, 503);
  }
  await ensureDeskTable(env);

  if (path === "/api/journal/desk" && method === "GET") {
    const row = await env.DB.prepare("SELECT state_json, updated_at FROM desk_state WHERE id = 'owner'").first();
    if (!row || !row.state_json) {
      return jsonResponse({
        ok: true,
        state: buildDefaultDeskState(),
        initialized: false
      });
    }
    try {
      const parsed = JSON.parse(row.state_json);
      return jsonResponse({
        ok: true,
        state: { ...buildDefaultDeskState(), ...parsed, updatedAt: row.updated_at || parsed.updatedAt || null },
        initialized: true
      });
    } catch {
      return jsonResponse({
        ok: true,
        state: buildDefaultDeskState(),
        initialized: false
      });
    }
  }

  if (path === "/api/journal/desk" && (method === "PUT" || method === "POST")) {
    let parsed = null;
    try {
      parsed = await readJsonBody(request);
    } catch {
      return jsonResponse({ ok: false, error: "请求体不是合法 JSON" }, 400);
    }
    if (parsed?.error) {
      return jsonResponse({ ok: false, error: parsed.error }, parsed.status || 400);
    }
    const body = Object.prototype.hasOwnProperty.call(parsed || {}, "data") ? parsed.data : parsed;
    const candidate = body && body.state && typeof body.state === "object" ? body.state : body;
    const result = sanitizeDeskPayload(candidate);
    if (!result) {
      return jsonResponse({ ok: false, error: "无效的工作台数据结构" }, 400);
    }
    if (result.error) {
      return jsonResponse({ ok: false, error: result.error }, 413);
    }
    await env.DB.prepare(
      `INSERT INTO desk_state (id, state_json, updated_at)
       VALUES ('owner', ?, ?)
       ON CONFLICT(id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`
    )
      .bind(result.serialized, result.state.updatedAt)
      .run();
    return jsonResponse({
      ok: true,
      updatedAt: result.state.updatedAt
    });
  }

  return jsonResponse({ ok: false, error: "未找到对应工作台接口" }, 404);
}
