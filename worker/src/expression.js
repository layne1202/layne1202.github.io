/**
 * Daily Expression Studio (表达日课) API Module
 * Private D1 storage & automation ingest endpoint for /journal/ Warm Study Sanctuary.
 * Zero runtime dependencies; 100% compatible with Cloudflare Workers D1 and local dev-server.
 */

const expressionSchemaByDb = new WeakSet();
const EXPRESSION_HABIT_ID = "habit_expression";

async function d1BatchWrite(db, stmts) {
  if (!stmts.length) return [];
  if (typeof db.batch === "function") return db.batch(stmts);
  const out = [];
  for (const s of stmts) out.push(await s.run());
  return out;
}

async function d1BatchRead(db, stmts) {
  if (!stmts.length) return [];
  if (typeof db.batch === "function") return db.batch(stmts);
  const out = [];
  for (const s of stmts) out.push(await s.all());
  return out;
}

async function d1BatchSql(db, sqlList) {
  if (!db || !sqlList || !sqlList.length) return;
  if (typeof db.batch === "function") {
    await db.batch(sqlList.map((sql) => db.prepare(sql)));
    return;
  }
  for (const sql of sqlList) {
    await db.prepare(sql).run();
  }
}

export async function ensureExpressionTable(db) {
  if (!db || expressionSchemaByDb.has(db)) return;
  try {
    await d1BatchSql(db, [
      `CREATE TABLE IF NOT EXISTS expression_issues (
        id TEXT PRIMARY KEY,
        issue_num INTEGER NOT NULL UNIQUE,
        issue_date TEXT NOT NULL,
        title TEXT NOT NULL,
        theme_category TEXT NOT NULL DEFAULT '',
        stage_label TEXT NOT NULL DEFAULT '',
        weekly_focus TEXT NOT NULL DEFAULT '',
        daily_pattern TEXT NOT NULL DEFAULT '',
        payload_json TEXT NOT NULL,
        completed_at TEXT DEFAULT NULL,
        checklist_json TEXT NOT NULL DEFAULT '{}',
        saved_keys_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      "CREATE INDEX IF NOT EXISTS idx_expression_issues_num ON expression_issues(issue_num DESC)",
      "CREATE INDEX IF NOT EXISTS idx_expression_issues_date ON expression_issues(issue_date DESC)",
      `CREATE TABLE IF NOT EXISTS expression_ingest_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    ]);
    expressionSchemaByDb.add(db);
  } catch (err) {
    console.error("[ensureExpressionTable]", err);
  }
}

function safeParseJson(raw, fallback) {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function cleanStr(val, maxLen = 2000) {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

function isValidDate(str) {
  return typeof str === "string" && /^\d{4}-\d{2}-\d{2}$/.test(str);
}

function getBeijingToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

export function hydrateExpressionIssue(row) {
  if (!row) return null;
  const payload = safeParseJson(row.payload_json, {});
  const checklist = safeParseJson(row.checklist_json, {});
  const savedKeys = safeParseJson(row.saved_keys_json, []);
  return {
    id: row.id,
    issueNum: Number(row.issue_num),
    issueDate: row.issue_date,
    title: row.title,
    themeCategory: row.theme_category || "",
    stageLabel: row.stage_label || "",
    weeklyFocus: row.weekly_focus || "",
    dailyPattern: row.daily_pattern || "",
    payload,
    completed: Boolean(row.completed_at),
    completedAt: row.completed_at || null,
    checklist: checklist && typeof checklist === "object" && !Array.isArray(checklist) ? checklist : {},
    savedKeys: Array.isArray(savedKeys) ? savedKeys.map((k) => String(k)) : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function getExpressionSummary(db) {
  await ensureExpressionTable(db);
  const [countsRow, latestRow] = await Promise.all([
    db.prepare(
      `SELECT COUNT(*) AS total_count,
              SUM(CASE WHEN completed_at IS NOT NULL THEN 1 ELSE 0 END) AS completed_count
       FROM expression_issues`
    ).first().catch(() => null),
    db.prepare(
      `SELECT issue_num, issue_date, title, theme_category, stage_label, daily_pattern, completed_at
       FROM expression_issues
       ORDER BY issue_num DESC
       LIMIT 1`
    ).first().catch(() => null)
  ]);

  return {
    totalIssues: Number(countsRow?.total_count || 0),
    completedIssues: Number(countsRow?.completed_count || 0),
    todayDate: getBeijingToday(),
    latestIssue: latestRow
      ? {
          issueNum: Number(latestRow.issue_num),
          issueDate: latestRow.issue_date,
          title: latestRow.title,
          themeCategory: latestRow.theme_category || "",
          stageLabel: latestRow.stage_label || "",
          dailyPattern: latestRow.daily_pattern || "",
          completed: Boolean(latestRow.completed_at),
          completedAt: latestRow.completed_at || null
        }
      : null
  };
}

function normalizeIssueInput(raw) {
  if (!raw || typeof raw !== "object") return { error: "期数数据必须为 JSON 对象" };
  const issueNum = Number(raw.issueNum ?? raw.issue_num ?? raw.issue);
  if (!Number.isInteger(issueNum) || issueNum < 1 || issueNum > 99999) {
    return { error: "issueNum 必须为有效正整数" };
  }
  const issueDate = isValidDate(raw.issueDate || raw.issue_date || raw.date)
    ? String(raw.issueDate || raw.issue_date || raw.date)
    : getBeijingToday();
  const title = cleanStr(raw.title || "", 200);
  if (!title) return { error: "title 不能为空" };

  const themeCategory = cleanStr(raw.themeCategory || raw.theme_category || "", 120);
  const stageLabel = cleanStr(raw.stageLabel || raw.stage_label || "", 120);
  const weeklyFocus = cleanStr(raw.weeklyFocus || raw.weekly_focus || "", 240);
  const dailyPattern = cleanStr(
    raw.dailyPattern || raw.daily_pattern || raw.dailyWeapon?.pattern || "",
    240
  );

  const payload = raw.payload && typeof raw.payload === "object"
    ? raw.payload
    : {
        subtitle: cleanStr(raw.subtitle || "", 240),
        minimalPlan: cleanStr(raw.minimalPlan || "", 500),
        yesterdayRelay: raw.yesterdayRelay || null,
        weeklyCheatSheet: raw.weeklyCheatSheet || null,
        articles: Array.isArray(raw.articles) ? raw.articles : [],
        dailyWeapon: raw.dailyWeapon || null,
        drills: Array.isArray(raw.drills) ? raw.drills : [],
        takeawayForNext: raw.takeawayForNext || null
      };

  const payloadJson = JSON.stringify(payload);
  if (payloadJson.length > 260_000) {
    return { error: "单期训练内容超出体积上限" };
  }

  return {
    data: {
      id: `expr_${String(issueNum).padStart(4, "0")}`,
      issueNum,
      issueDate,
      title,
      themeCategory,
      stageLabel,
      weeklyFocus,
      dailyPattern,
      payloadJson
    }
  };
}

async function upsertIssueRows(db, items) {
  if (!items.length) return [];
  const now = new Date().toISOString();
  const sql = `INSERT INTO expression_issues (
       id, issue_num, issue_date, title, theme_category, stage_label,
       weekly_focus, daily_pattern, payload_json, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(issue_num) DO UPDATE SET
       issue_date = excluded.issue_date,
       title = excluded.title,
       theme_category = excluded.theme_category,
       stage_label = excluded.stage_label,
       weekly_focus = excluded.weekly_focus,
       daily_pattern = excluded.daily_pattern,
       payload_json = excluded.payload_json,
       updated_at = excluded.updated_at
     RETURNING *`;
  const stmts = items.map((item) =>
    db.prepare(sql).bind(
      item.id,
      item.issueNum,
      item.issueDate,
      item.title,
      item.themeCategory,
      item.stageLabel,
      item.weeklyFocus,
      item.dailyPattern,
      item.payloadJson,
      now,
      now
    )
  );
  const saved = [];
  for (let i = 0; i < stmts.length; i += 30) {
    const chunk = stmts.slice(i, i + 30);
    const results = await d1BatchRead(db, chunk);
    for (const res of results) {
      const row = res?.results?.[0];
      if (row) saved.push(hydrateExpressionIssue(row));
    }
  }
  return saved;
}

async function ensureAndStampExpressionHabit(db, logDate, completed) {
  const now = new Date().toISOString();
  const writeStmts = [
    db.prepare(
      `INSERT OR IGNORE INTO habits (id, name, icon, color, sort_order, archived, created_at)
       VALUES (?, '表达日课', '言', '#9A5E35', 6, 0, ?)`
    ).bind(EXPRESSION_HABIT_ID, now)
  ];

  // Ensure it's unarchived when stamped
  if (completed) {
    writeStmts.push(db.prepare("UPDATE habits SET archived = 0 WHERE id = ?").bind(EXPRESSION_HABIT_ID));
    writeStmts.push(
      db.prepare(
        `INSERT INTO habit_logs (habit_id, log_date, completed, note, updated_at)
         VALUES (?, ?, 1, 'expression', ?)
         ON CONFLICT(habit_id, log_date) DO UPDATE SET
           completed = 1,
           note = 'expression',
           updated_at = excluded.updated_at`
      ).bind(EXPRESSION_HABIT_ID, logDate, now)
    );
  }
  await d1BatchWrite(db, writeStmts);

  const [habitRes, logRes] = await d1BatchRead(db, [
    db.prepare("SELECT * FROM habits WHERE id = ?").bind(EXPRESSION_HABIT_ID),
    db.prepare("SELECT habit_id, log_date, completed, note, updated_at FROM habit_logs WHERE habit_id = ? AND log_date = ?")
      .bind(EXPRESSION_HABIT_ID, logDate)
  ]);
  const habitRow = habitRes?.results?.[0] || null;
  const logRow = logRes?.results?.[0] || null;

  return {
    habit: habitRow
      ? {
          id: habitRow.id,
          name: habitRow.name,
          icon: habitRow.icon,
          color: habitRow.color,
          sortOrder: Number(habitRow.sort_order || 0),
          archived: Boolean(habitRow.archived),
          createdAt: habitRow.created_at
        }
      : null,
    habitLog: logRow
      ? {
          habitId: logRow.habit_id,
          logDate: logRow.log_date,
          completed: Boolean(logRow.completed),
          note: logRow.note || "",
          updatedAt: logRow.updated_at
        }
      : null
  };
}

async function sha256Hex(str) {
  const bytes = new TextEncoder().encode(str);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function handleExpressionIngest(request, env, { jsonResponse, readJsonBody, timingSafeEqualString }) {
  await ensureExpressionTable(env.DB);
  const configuredToken = typeof env.EXPRESSION_INGEST_TOKEN === "string" ? env.EXPRESSION_INGEST_TOKEN.trim() : "";
  const hashRow = configuredToken.length < 24
    ? await env.DB.prepare("SELECT value FROM expression_ingest_config WHERE key = 'token_sha256'").first().catch(() => null)
    : null;
  const configuredHash = typeof hashRow?.value === "string" ? hashRow.value.trim().toLowerCase() : "";

  if (configuredToken.length < 24 && !/^[0-9a-f]{64}$/.test(configuredHash)) {
    return jsonResponse({ error: "表达日课自动写入密钥未配置" }, 503);
  }

  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const providedToken = match ? match[1].trim() : "";
  if (!providedToken) {
    return jsonResponse({ error: "写入令牌无效" }, 401);
  }

  let authorized = false;
  if (configuredToken.length >= 24 && timingSafeEqualString(providedToken, configuredToken)) {
    authorized = true;
  } else if (/^[0-9a-f]{64}$/.test(configuredHash)) {
    const providedHash = await sha256Hex(providedToken);
    authorized = timingSafeEqualString(providedHash, configuredHash);
  }
  if (!authorized) {
    return jsonResponse({ error: "写入令牌无效" }, 401);
  }

  const parsed = await readJsonBody(request, 600_000);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const rawList = Array.isArray(parsed.data?.issues) ? parsed.data.issues : [parsed.data];
  if (!rawList.length || rawList.length > 60) {
    return jsonResponse({ error: "单次同步期数需在 1–60 期之间" }, 400);
  }

  const normalizedItems = [];
  for (const rawItem of rawList) {
    const normalized = normalizeIssueInput(rawItem);
    if (normalized.error) {
      return jsonResponse({ error: normalized.error }, 400);
    }
    normalizedItems.push(normalized.data);
  }
  const saved = await upsertIssueRows(env.DB, normalizedItems);

  const summary = await getExpressionSummary(env.DB);
  return jsonResponse({
    ok: true,
    count: saved.length,
    issues: saved,
    summary
  });
}

export async function handleExpressionRequest(request, env, path, method, { jsonResponse, readJsonBody }) {
  await ensureExpressionTable(env.DB);

  if (path === "/api/journal/expression/issues" && method === "GET") {
    const reqUrl = new URL(request.url);
    const isSlim = reqUrl.searchParams.get("slim") === "1";
    const cols = isSlim
      ? "id, issue_num, issue_date, title, theme_category, stage_label, weekly_focus, daily_pattern, '{}' AS payload_json, completed_at, checklist_json, saved_keys_json, created_at, updated_at"
      : "*";
    const res = await env.DB
      .prepare(`SELECT ${cols} FROM expression_issues ORDER BY issue_num DESC`)
      .all();
    const issues = (res.results || []).map(hydrateExpressionIssue);
    const completedIssues = issues.filter((it) => it.completed).length;
    return jsonResponse({
      issues,
      todayDate: getBeijingToday(),
      totalIssues: issues.length,
      completedIssues
    });
  }

  if (path === "/api/journal/expression/issues" && method === "POST") {
    const parsed = await readJsonBody(request, 400_000);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const rawList = Array.isArray(parsed.data?.issues) ? parsed.data.issues : [parsed.data];
    if (!rawList.length || rawList.length > 60) {
      return jsonResponse({ error: "期数列表无效" }, 400);
    }
    const normalizedItems = [];
    for (const rawItem of rawList) {
      const normalized = normalizeIssueInput(rawItem);
      if (normalized.error) return jsonResponse({ error: normalized.error }, 400);
      normalizedItems.push(normalized.data);
    }
    const saved = await upsertIssueRows(env.DB, normalizedItems);
    return jsonResponse({
      ok: true,
      issue: saved[saved.length - 1],
      issues: saved,
      summary: await getExpressionSummary(env.DB)
    });
  }

  const progressMatch = path.match(/^\/api\/journal\/expression\/issues\/(\d+)\/progress$/);
  if (progressMatch && (method === "PATCH" || method === "POST")) {
    const issueNum = Number(progressMatch[1]);
    const existing = await env.DB
      .prepare("SELECT issue_num, checklist_json, saved_keys_json, completed_at FROM expression_issues WHERE issue_num = ?")
      .bind(issueNum)
      .first();
    if (!existing) {
      return jsonResponse({ error: `未找到第 ${issueNum} 期表达日课` }, 404);
    }

    const parsed = await readJsonBody(request, 64_000);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const body = parsed.data || {};

    let checklist = safeParseJson(existing.checklist_json, {});
    if (!checklist || typeof checklist !== "object" || Array.isArray(checklist)) checklist = {};
    if (body.checklist && typeof body.checklist === "object" && !Array.isArray(body.checklist)) {
      const merged = { ...checklist };
      for (const [k, v] of Object.entries(body.checklist)) {
        const key = cleanStr(k, 80);
        if (!key) continue;
        if (typeof v === "boolean") merged[key] = v;
        else if (typeof v === "string") merged[key] = v.slice(0, 1200);
        else if (typeof v === "number" && Number.isFinite(v)) merged[key] = v;
      }
      checklist = merged;
    }

    let savedKeys = safeParseJson(existing.saved_keys_json, []);
    if (!Array.isArray(savedKeys)) savedKeys = [];
    if (Array.isArray(body.savedKeys)) {
      const set = new Set(savedKeys.map((x) => String(x)));
      for (const k of body.savedKeys) {
        const cleanKey = cleanStr(String(k), 120);
        if (cleanKey) set.add(cleanKey);
      }
      savedKeys = Array.from(set).slice(0, 80);
    }
    if (typeof body.addSavedKey === "string" && body.addSavedKey.trim()) {
      const set = new Set(savedKeys.map((x) => String(x)));
      set.add(cleanStr(body.addSavedKey, 120));
      savedKeys = Array.from(set).slice(0, 80);
    }

    const now = new Date().toISOString();
    let completedAt = existing.completed_at || null;
    let habitSync = null;
    if (typeof body.completed === "boolean") {
      completedAt = body.completed ? (completedAt || now) : null;
      if (body.completed) {
        const logDate = isValidDate(body.logDate) ? body.logDate : getBeijingToday();
        habitSync = await ensureAndStampExpressionHabit(env.DB, logDate, true);
      }
    }

    const updated = await env.DB.prepare(
      `UPDATE expression_issues
       SET checklist_json = ?, saved_keys_json = ?, completed_at = ?, updated_at = ?
       WHERE issue_num = ?
       RETURNING *`
    )
      .bind(JSON.stringify(checklist), JSON.stringify(savedKeys), completedAt, now, issueNum)
      .first();

    return jsonResponse({
      ok: true,
      issue: hydrateExpressionIssue(updated),
      habit: habitSync?.habit || null,
      habitLog: habitSync?.habitLog || null,
      summary: await getExpressionSummary(env.DB)
    });
  }

  const deleteMatch = path.match(/^\/api\/journal\/expression\/issues\/(\d+)$/);
  if (deleteMatch && method === "DELETE") {
    const issueNum = Number(deleteMatch[1]);
    await env.DB.prepare("DELETE FROM expression_issues WHERE issue_num = ?").bind(issueNum).run();
    return jsonResponse({ ok: true, issueNum, summary: await getExpressionSummary(env.DB) });
  }

  return jsonResponse({ error: "Expression endpoint not found" }, 404);
}
