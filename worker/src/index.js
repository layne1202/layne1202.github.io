/**
 * Private Grid Diary & Knowledge Vault API
 * Target runtime: Cloudflare Workers + D1 (zero npm runtime dependencies)
 * Also runs unmodified in worker/dev-server.mjs on Node.js 24+ for local testing.
 */

const SESSION_COOKIE = "journal_session";
const PBKDF2_ITERATIONS = 100000; // Maximum supported by Cloudflare Workers Web Crypto API
const MAX_LOGIN_FAILURES = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const SHORT_SESSION_SECONDS = 24 * 60 * 60; // 24 hours
const REMEMBER_SESSION_SECONDS = 14 * 24 * 60 * 60; // 14 days

const DEFAULT_HABITS = [
  { id: "habit_research", name: "深度科研", icon: "◈", color: "#2f6f8f", sort_order: 1 },
  { id: "habit_reading", name: "阅读沉淀", icon: "▤", color: "#3d7a8a", sort_order: 2 },
  { id: "habit_exercise", name: "运动锻炼", icon: "◉", color: "#4e8fa6", sort_order: 3 },
  { id: "habit_sleep", name: "早睡休整", icon: "◐", color: "#23506b", sort_order: 4 },
  { id: "habit_reflect", name: "每日反思", icon: "✦", color: "#5fa8c7", sort_order: 5 }
];

const DEFAULT_PREFERENCES = {
  reminderEnabled: true,
  reminderTime: "22:00",
  reminderMessage: "夜色渐深，花三分钟记录今日的微光与思考，让这一天温柔落锚。",
  defaultTemplate: "daily",
  customDailyPrompts: null,
  goalWordsPerDay: 120,
  weatherEnabled: false,
  weatherCity: "上海",
  weatherLat: 31.2304,
  weatherLon: 121.4737,
  customWisdom: [],
  mitDoneByDate: {},
  bookCatalog: [],
  scholarAiEnabled: false
};

const VALID_TEMPLATES = new Set(["daily", "research", "reading", "review"]);
const VALID_CATEGORIES = new Set(["research", "mental_model", "engineering", "reading", "principle", "action"]);
const VALID_MASTERY = new Set(["seed", "practicing", "mastered"]);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function securityHeaders(extra = {}) {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    "Pragma": "no-cache",
    ...extra
  };
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: securityHeaders({
      "Content-Type": "application/json; charset=utf-8",
      ...extraHeaders
    })
  });
}

function toBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  if (typeof hex !== "string" || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function timingSafeEqualBytes(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function timingSafeEqualString(a, b) {
  const aBytes = textEncoder.encode(String(a || ""));
  const bBytes = textEncoder.encode(String(b || ""));
  if (aBytes.length !== bBytes.length) {
    // Compare against itself to keep timing profile steady
    timingSafeEqualBytes(aBytes, aBytes);
    return false;
  }
  return timingSafeEqualBytes(aBytes, bBytes);
}

export async function derivePasswordHash(password, saltHex, iterations = PBKDF2_ITERATIONS) {
  const saltBytes = hexToBytes(saltHex);
  if (!saltBytes || saltBytes.length < 8) {
    throw new Error("Invalid password salt format.");
  }
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations,
      hash: "SHA-256"
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

async function signHmac(message, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, textEncoder.encode(message));
  return new Uint8Array(sig);
}

async function createSessionToken(username, secret, ttlSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: username,
    iat: now,
    exp: now + ttlSeconds,
    v: 1
  };
  const encodedPayload = toBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const signature = await signHmac(encodedPayload, secret);
  return {
    token: `${encodedPayload}.${toBase64Url(signature)}`,
    expiresAt: payload.exp * 1000
  };
}

async function verifySessionToken(token, secret, expectedUsername) {
  if (!token || typeof token !== "string" || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  try {
    const expectedSig = await signHmac(encodedPayload, secret);
    const providedSig = fromBase64Url(encodedSig);
    if (!timingSafeEqualBytes(expectedSig, providedSig)) return null;

    const payload = JSON.parse(textDecoder.decode(fromBase64Url(encodedPayload)));
    const now = Math.floor(Date.now() / 1000);
    if (!payload || typeof payload.exp !== "number" || payload.exp <= now) return null;
    if (expectedUsername && !timingSafeEqualString(payload.sub, expectedUsername)) return null;
    return payload;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader) {
  const map = {};
  if (!cookieHeader) return map;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) map[key] = decodeURIComponent(val);
  }
  return map;
}

function corsHeaders(request, env) {
  const origin = request?.headers?.get("origin");
  if (!origin) return {};
  const allowed = env?.ALLOWED_ORIGIN || "";
  if (allowed && origin === allowed) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };
  }
  return {};
}

function buildSessionCookie(token, maxAgeSeconds, isHttps, crossSubdomain = false) {
  const attrs = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    crossSubdomain ? "SameSite=Lax" : "SameSite=Strict",
    `Max-Age=${maxAgeSeconds}`
  ];
  if (isHttps) attrs.push("Secure");
  return attrs.join("; ");
}

function buildClearCookie(isHttps, crossSubdomain = false) {
  const attrs = [
    `${SESSION_COOKIE}=`,
    "Path=/",
    "HttpOnly",
    crossSubdomain ? "SameSite=Lax" : "SameSite=Strict",
    "Max-Age=0"
  ];
  if (isHttps) attrs.push("Secure");
  return attrs.join("; ");
}

function isRequestHttps(request) {
  const url = new URL(request.url);
  if (url.protocol === "https:") return true;
  const forwarded = request.headers.get("x-forwarded-proto");
  return forwarded === "https";
}

function getClientIp(request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

function checkSameOrigin(request, env) {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  const origin = request.headers.get("origin");
  if (!origin) return true; // Non-browser clients / curl / same-origin without Origin header
  try {
    const reqUrl = new URL(request.url);
    const originUrl = new URL(origin);
    if (originUrl.host === reqUrl.host) return true;
    if (env.ALLOWED_ORIGIN && origin === env.ALLOWED_ORIGIN) return true;
    return false;
  } catch {
    return false;
  }
}

function generateId(prefix) {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return `${prefix}_${Date.now().toString(36)}_${bytesToHex(bytes)}`;
}

function isValidDateString(str) {
  return typeof str === "string" && /^\d{4}-\d{2}-\d{2}$/.test(str);
}

function sanitizeString(value, maxLen = 20000) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function sanitizeTags(tags) {
  if (!Array.isArray(tags)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of tags) {
    if (typeof raw !== "string") continue;
    const clean = raw.replace(/^#+/, "").trim().slice(0, 24);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 12) break;
  }
  return out;
}

function sanitizeGrids(grids) {
  if (!Array.isArray(grids)) return [];
  const out = [];
  for (let i = 0; i < Math.min(grids.length, 16); i++) {
    const g = grids[i];
    if (!g || typeof g !== "object") continue;
    out.push({
      id: sanitizeString(g.id || `grid_${i + 1}`, 64) || `grid_${i + 1}`,
      prompt: sanitizeString(g.prompt || "", 120),
      content: typeof g.content === "string" ? g.content.slice(0, 20000) : ""
    });
  }
  return out;
}

const VALID_BOOK_CATEGORIES = new Set(["research", "thinking", "humanities", "biography", "tech", "life"]);

function sanitizeBookMeta(meta) {
  if (!meta || typeof meta !== "object") return null;
  const bookTitle = sanitizeString(meta.bookTitle || "", 200);
  const author = sanitizeString(meta.author || "", 120);
  const category = VALID_BOOK_CATEGORIES.has(meta.category) ? meta.category : "thinking";
  const status = ["want", "reading", "finished", "deep"].includes(meta.status) ? meta.status : "reading";
  const rating = Math.max(0, Math.min(5, Number(meta.rating) || 0));
  const progress = sanitizeString(meta.progress || "", 60);
  const quote = sanitizeString(meta.quote || "", 2000);
  if (!bookTitle && !author && !quote && !rating) return null;
  return { bookTitle, author, category, status, rating, progress, quote };
}

function computeWordCount(title, grids, bookMeta) {
  let combined = String(title || "");
  for (const g of grids || []) {
    combined += " " + String(g.content || "");
  }
  if (bookMeta) {
    combined += " " + String(bookMeta.quote || "");
  }
  // Count CJK characters individually + Latin/digit words
  const cjk = (combined.match(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g) || []).length;
  const latin = (combined.replace(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g, " ").match(/[A-Za-z0-9_'-]+/g) || []).length;
  return cjk + latin;
}

function parseJsonSafe(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function hydrateEntry(row) {
  return {
    id: row.id,
    entryDate: row.entry_date,
    templateType: row.template_type,
    title: row.title || "",
    mood: Number(row.mood) || 0,
    energy: Number(row.energy) || 0,
    tags: parseJsonSafe(row.tags_json, []),
    grids: parseJsonSafe(row.grids_json, []),
    bookMeta: parseJsonSafe(row.book_meta_json, null),
    isStarred: Boolean(row.is_starred),
    wordCount: Number(row.word_count) || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function hydrateHabit(row) {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon || "✦",
    color: row.color || "#2f6f8f",
    sortOrder: Number(row.sort_order) || 0,
    archived: Boolean(row.archived),
    createdAt: row.created_at
  };
}

function hydrateInsight(row) {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    category: row.category || "principle",
    mastery: row.mastery || "seed",
    sourceEntryId: row.source_entry_id || null,
    sourceDate: row.source_date || null,
    sourceLabel: row.source_label || "",
    tags: parseJsonSafe(row.tags_json, []),
    isPinned: Boolean(row.is_pinned),
    reviewCount: Number(row.review_count) || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function ensureSeedHabits(db) {
  const existing = await db.prepare("SELECT COUNT(*) as cnt FROM habits").first();
  if (existing && Number(existing.cnt) > 0) return;
  const now = new Date().toISOString();
  for (const h of DEFAULT_HABITS) {
    await db
      .prepare(
        "INSERT OR IGNORE INTO habits (id, name, icon, color, sort_order, archived, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)"
      )
      .bind(h.id, h.name, h.icon, h.color, h.sort_order, now)
      .run();
  }
}

async function loadPreferences(db) {
  const res = await db.prepare("SELECT key, value_json FROM preferences").all();
  const prefs = { ...DEFAULT_PREFERENCES };
  for (const row of res.results || []) {
    prefs[row.key] = parseJsonSafe(row.value_json, prefs[row.key]);
  }
  return prefs;
}

async function readJsonBody(request) {
  try {
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > 2 * 1024 * 1024) {
      return { error: "请求体过大（上限 2MB）", status: 413 };
    }
    const text = await request.text();
    if (!text) return { data: {} };
    return { data: JSON.parse(text) };
  } catch {
    return { error: "无效的 JSON 请求格式", status: 400 };
  }
}

async function checkAuth(request, env) {
  const cookies = parseCookies(request.headers.get("cookie"));
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  return await verifySessionToken(token, env.SESSION_SECRET, env.JOURNAL_USERNAME);
}

function isServerConfigured(env) {
  return Boolean(
    env &&
    env.DB &&
    env.JOURNAL_USERNAME &&
    env.JOURNAL_PASSWORD_HASH &&
    env.JOURNAL_PASSWORD_SALT &&
    env.SESSION_SECRET
  );
}

async function handleLogin(request, env) {
  if (!isServerConfigured(env)) {
    return jsonResponse(
      { error: "服务端密钥尚未配置，请先按照部署指南配置 Cloudflare Workers Secrets 与 D1 数据库。" },
      503
    );
  }

  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const { username = "", password = "", remember = true } = parsed.data;

  const ipKey = getClientIp(request);
  const now = Date.now();

  const attempt = await env.DB
    .prepare("SELECT fail_count, locked_until FROM login_attempts WHERE ip_key = ?")
    .bind(ipKey)
    .first();

  if (attempt && Number(attempt.locked_until) > now) {
    const remainSec = Math.ceil((Number(attempt.locked_until) - now) / 1000);
    const remainMin = Math.ceil(remainSec / 60);
    return jsonResponse(
      {
        error: `登录尝试次数过多，为保护隐私已暂时锁定，请约 ${remainMin} 分钟后再试。`,
        retryAfterSeconds: remainSec
      },
      429,
      { "Retry-After": String(remainSec) }
    );
  }

  const cleanUser = String(username || "").trim();
  const rawPassword = String(password || "");

  let valid = false;
  if (cleanUser && rawPassword) {
    const userMatch = timingSafeEqualString(cleanUser, env.JOURNAL_USERNAME.trim());
    const iterations = Math.min(
      PBKDF2_ITERATIONS,
      Math.max(10000, Number(env.PBKDF2_ITERATIONS) || PBKDF2_ITERATIONS)
    );
    const computedHash = await derivePasswordHash(rawPassword, env.JOURNAL_PASSWORD_SALT, iterations);
    const hashMatch = timingSafeEqualString(computedHash.toLowerCase(), env.JOURNAL_PASSWORD_HASH.toLowerCase());
    valid = userMatch && hashMatch;
  }

  if (!valid) {
    const prevCount = attempt && Number(attempt.locked_until) <= now && Number(attempt.locked_until) > 0
      ? 0
      : Number(attempt?.fail_count || 0);
    const nextCount = prevCount + 1;
    const lockedUntil = nextCount >= MAX_LOGIN_FAILURES ? now + LOCK_DURATION_MS : 0;

    await env.DB
      .prepare(
        `INSERT INTO login_attempts (ip_key, fail_count, locked_until, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(ip_key) DO UPDATE SET fail_count = excluded.fail_count, locked_until = excluded.locked_until, updated_at = excluded.updated_at`
      )
      .bind(ipKey, nextCount, lockedUntil, now)
      .run();

    const remainingTries = Math.max(0, MAX_LOGIN_FAILURES - nextCount);
    const message = lockedUntil
      ? "连续输错次数过多，已安全锁定 15 分钟。"
      : `用户名或密码不正确（当前还可尝试 ${remainingTries} 次）。`;

    return jsonResponse({ error: message }, lockedUntil ? 429 : 401);
  }

  await env.DB.prepare("DELETE FROM login_attempts WHERE ip_key = ?").bind(ipKey).run();

  const ttl = remember ? REMEMBER_SESSION_SECONDS : SHORT_SESSION_SECONDS;
  const { token, expiresAt } = await createSessionToken(env.JOURNAL_USERNAME.trim(), env.SESSION_SECRET, ttl);
  const crossSubdomain = Boolean(env.ALLOWED_ORIGIN && request.headers.get("origin") === env.ALLOWED_ORIGIN);
  const cookie = buildSessionCookie(token, ttl, isRequestHttps(request), crossSubdomain);

  return jsonResponse(
    {
      ok: true,
      user: { username: env.JOURNAL_USERNAME.trim() },
      expiresAt
    },
    200,
    { "Set-Cookie": cookie }
  );
}

let extendedSchemaReady = false;

async function ensureExtendedTables(db) {
  if (extendedSchemaReady) return;
  try {
    await db.prepare(
      `CREATE TABLE IF NOT EXISTS annotations (
        id TEXT PRIMARY KEY,
        entry_id TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`
    ).run();
    await db.prepare("CREATE INDEX IF NOT EXISTS idx_annotations_entry ON annotations(entry_id, created_at)").run();
    await db.prepare(
      `CREATE TABLE IF NOT EXISTS time_capsules (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL,
        unlock_date TEXT NOT NULL,
        sealed_at TEXT NOT NULL,
        opened_at TEXT DEFAULT NULL,
        created_at TEXT NOT NULL
      )`
    ).run();
    await db.prepare("CREATE INDEX IF NOT EXISTS idx_capsules_unlock ON time_capsules(unlock_date ASC)").run();
    extendedSchemaReady = true;
  } catch (err) {
    console.error("[ensureExtendedTables]", err);
  }
}

function getBeijingToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function hydrateAnnotation(row) {
  return {
    id: row.id,
    entryId: row.entry_id,
    content: row.content,
    createdAt: row.created_at
  };
}

function hydrateCapsule(row, todayStr) {
  const isUnlocked = row.unlock_date <= todayStr;
  return {
    id: row.id,
    title: row.title || "致未来自己的一封信",
    body: isUnlocked ? row.body : "",
    unlockDate: row.unlock_date,
    sealedAt: row.sealed_at,
    openedAt: row.opened_at || null,
    isLocked: !isUnlocked,
    createdAt: row.created_at
  };
}

async function handleBootstrap(env) {
  await ensureSeedHabits(env.DB);
  await ensureExtendedTables(env.DB);
  const todayStr = getBeijingToday();
  const [entriesRes, habitsRes, logsRes, insightsRes, annotationsRes, capsulesRes, preferences] = await Promise.all([
    env.DB.prepare("SELECT * FROM entries ORDER BY entry_date DESC, updated_at DESC").all(),
    env.DB.prepare("SELECT * FROM habits ORDER BY sort_order ASC, created_at ASC").all(),
    env.DB.prepare("SELECT habit_id, log_date, completed, note, updated_at FROM habit_logs ORDER BY log_date DESC").all(),
    env.DB.prepare("SELECT * FROM insights ORDER BY is_pinned DESC, updated_at DESC").all(),
    env.DB.prepare("SELECT * FROM annotations ORDER BY created_at ASC").all(),
    env.DB.prepare("SELECT * FROM time_capsules ORDER BY unlock_date ASC, created_at DESC").all(),
    loadPreferences(env.DB)
  ]);

  return jsonResponse({
    entries: (entriesRes.results || []).map(hydrateEntry),
    habits: (habitsRes.results || []).map(hydrateHabit),
    habitLogs: (logsRes.results || []).map((row) => ({
      habitId: row.habit_id,
      logDate: row.log_date,
      completed: Boolean(row.completed),
      note: row.note || "",
      updatedAt: row.updated_at
    })),
    insights: (insightsRes.results || []).map(hydrateInsight),
    annotations: (annotationsRes.results || []).map(hydrateAnnotation),
    capsules: (capsulesRes.results || []).map((row) => hydrateCapsule(row, todayStr)),
    preferences,
    serverTime: new Date().toISOString()
  });
}

async function autoCheckReflectHabit(db, entryDate, wordCount) {
  if (wordCount <= 0) return;
  const reflectHabit = await db
    .prepare("SELECT id FROM habits WHERE id = 'habit_reflect' AND archived = 0")
    .first();
  if (!reflectHabit) return;
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT OR IGNORE INTO habit_logs (habit_id, log_date, completed, note, updated_at)
       VALUES ('habit_reflect', ?, 1, 'auto', ?)`
    )
    .bind(entryDate, now)
    .run();
}

async function handleCreateEntry(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const body = parsed.data;

  const entryDate = isValidDateString(body.entryDate)
    ? body.entryDate
    : new Date().toISOString().slice(0, 10);
  const templateType = VALID_TEMPLATES.has(body.templateType) ? body.templateType : "daily";
  const title = sanitizeString(body.title || "", 200);
  const mood = Math.max(0, Math.min(5, Number(body.mood) || 0));
  const energy = Math.max(0, Math.min(5, Number(body.energy) || 0));
  const tags = sanitizeTags(body.tags);
  const grids = sanitizeGrids(body.grids);
  const bookMeta = sanitizeBookMeta(body.bookMeta);
  const isStarred = body.isStarred ? 1 : 0;
  const wordCount = computeWordCount(title, grids, bookMeta);
  const now = new Date().toISOString();
  const id = body.id && typeof body.id === "string" ? sanitizeString(body.id, 80) : generateId("entry");

  const existing = await env.DB.prepare("SELECT id, created_at FROM entries WHERE id = ?").bind(id).first();
  if (existing) {
    await env.DB
      .prepare(
        `UPDATE entries
         SET entry_date = ?, template_type = ?, title = ?, mood = ?, energy = ?,
             tags_json = ?, grids_json = ?, book_meta_json = ?, is_starred = ?, word_count = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        entryDate,
        templateType,
        title,
        mood,
        energy,
        JSON.stringify(tags),
        JSON.stringify(grids),
        bookMeta ? JSON.stringify(bookMeta) : null,
        isStarred,
        wordCount,
        now,
        id
      )
      .run();
  } else {
    await env.DB
      .prepare(
        `INSERT INTO entries
         (id, entry_date, template_type, title, mood, energy, tags_json, grids_json, book_meta_json, is_starred, word_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        entryDate,
        templateType,
        title,
        mood,
        energy,
        JSON.stringify(tags),
        JSON.stringify(grids),
        bookMeta ? JSON.stringify(bookMeta) : null,
        isStarred,
        wordCount,
        now,
        now
      )
      .run();
  }

  await autoCheckReflectHabit(env.DB, entryDate, wordCount);
  const saved = await env.DB.prepare("SELECT * FROM entries WHERE id = ?").bind(id).first();
  return jsonResponse({ ok: true, entry: hydrateEntry(saved) }, existing ? 200 : 201);
}

async function handleUpdateEntry(request, env, id) {
  const existing = await env.DB.prepare("SELECT * FROM entries WHERE id = ?").bind(id).first();
  if (!existing) return jsonResponse({ error: "未找到该篇记录" }, 404);

  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const body = parsed.data;
  const current = hydrateEntry(existing);

  const entryDate = body.entryDate !== undefined && isValidDateString(body.entryDate) ? body.entryDate : current.entryDate;
  const templateType = body.templateType !== undefined && VALID_TEMPLATES.has(body.templateType) ? body.templateType : current.templateType;
  const title = body.title !== undefined ? sanitizeString(body.title, 200) : current.title;
  const mood = body.mood !== undefined ? Math.max(0, Math.min(5, Number(body.mood) || 0)) : current.mood;
  const energy = body.energy !== undefined ? Math.max(0, Math.min(5, Number(body.energy) || 0)) : current.energy;
  const tags = body.tags !== undefined ? sanitizeTags(body.tags) : current.tags;
  const grids = body.grids !== undefined ? sanitizeGrids(body.grids) : current.grids;
  const bookMeta = body.bookMeta !== undefined ? sanitizeBookMeta(body.bookMeta) : current.bookMeta;
  const isStarred = body.isStarred !== undefined ? (body.isStarred ? 1 : 0) : (current.isStarred ? 1 : 0);
  const wordCount = computeWordCount(title, grids, bookMeta);
  const now = new Date().toISOString();

  await env.DB
    .prepare(
      `UPDATE entries
       SET entry_date = ?, template_type = ?, title = ?, mood = ?, energy = ?,
           tags_json = ?, grids_json = ?, book_meta_json = ?, is_starred = ?, word_count = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      entryDate,
      templateType,
      title,
      mood,
      energy,
      JSON.stringify(tags),
      JSON.stringify(grids),
      bookMeta ? JSON.stringify(bookMeta) : null,
      isStarred,
      wordCount,
      now,
      id
    )
    .run();

  await autoCheckReflectHabit(env.DB, entryDate, wordCount);
  const saved = await env.DB.prepare("SELECT * FROM entries WHERE id = ?").bind(id).first();
  return jsonResponse({ ok: true, entry: hydrateEntry(saved) });
}

async function handleQuickCapture(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const body = parsed.data;
  const text = sanitizeString(body.text || "", 8000);
  if (!text) return jsonResponse({ error: "请输入想要记录的内容" }, 400);

  const entryDate = isValidDateString(body.entryDate) ? body.entryDate : new Date().toISOString().slice(0, 10);
  const targetPrompt = sanitizeString(body.prompt || "今日微光 · 关键推进", 120);
  const timeStamp = sanitizeString(body.timeLabel || "", 20);
  const tag = sanitizeString(body.tag || "", 24);
  const line = timeStamp ? `[${timeStamp}] ${text}` : text;

  const existingRow = await env.DB
    .prepare("SELECT * FROM entries WHERE entry_date = ? AND template_type = 'daily' ORDER BY updated_at DESC LIMIT 1")
    .bind(entryDate)
    .first();

  const now = new Date().toISOString();

  if (existingRow) {
    const entry = hydrateEntry(existingRow);
    const grids = Array.isArray(entry.grids) ? [...entry.grids] : [];
    const idx = grids.findIndex((g) => g.prompt === targetPrompt);
    if (idx >= 0) {
      grids[idx] = {
        ...grids[idx],
        content: grids[idx].content ? `${grids[idx].content}\n${line}` : line
      };
    } else {
      grids.push({ id: `grid_${Date.now().toString(36)}`, prompt: targetPrompt, content: line });
    }
    const tags = tag ? sanitizeTags([...entry.tags, tag]) : entry.tags;
    const wordCount = computeWordCount(entry.title, grids, entry.bookMeta);
    await env.DB
      .prepare("UPDATE entries SET grids_json = ?, tags_json = ?, word_count = ?, updated_at = ? WHERE id = ?")
      .bind(JSON.stringify(grids), JSON.stringify(tags), wordCount, now, entry.id)
      .run();
    await autoCheckReflectHabit(env.DB, entryDate, wordCount);
    const updated = await env.DB.prepare("SELECT * FROM entries WHERE id = ?").bind(entry.id).first();
    return jsonResponse({ ok: true, entry: hydrateEntry(updated) });
  }

  const defaultGrids = [
    { id: "g1", prompt: "今日微光 · 关键推进", content: "" },
    { id: "g2", prompt: "核心新知 · 能力增量", content: "" },
    { id: "g3", prompt: "卡点觉察 · 根因反思", content: "" },
    { id: "g4", prompt: "情绪与精力注记", content: "" },
    { id: "g5", prompt: "阅读 / 文献一得", content: "" },
    { id: "g6", prompt: "明日锚点 · MIT", content: "" }
  ];
  const targetIdx = defaultGrids.findIndex((g) => g.prompt === targetPrompt);
  if (targetIdx >= 0) {
    defaultGrids[targetIdx].content = line;
  } else {
    defaultGrids[0].content = line;
  }

  const id = generateId("entry");
  const tags = tag ? sanitizeTags([tag]) : [];
  const wordCount = computeWordCount("", defaultGrids, null);
  await env.DB
    .prepare(
      `INSERT INTO entries
       (id, entry_date, template_type, title, mood, energy, tags_json, grids_json, book_meta_json, is_starred, word_count, created_at, updated_at)
       VALUES (?, ?, 'daily', '', 0, 0, ?, ?, NULL, 0, ?, ?, ?)`
    )
    .bind(id, entryDate, JSON.stringify(tags), JSON.stringify(defaultGrids), wordCount, now, now)
    .run();

  await autoCheckReflectHabit(env.DB, entryDate, wordCount);
  const created = await env.DB.prepare("SELECT * FROM entries WHERE id = ?").bind(id).first();
  return jsonResponse({ ok: true, entry: hydrateEntry(created) }, 201);
}

async function handleCreateHabit(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const name = sanitizeString(parsed.data.name || "", 32);
  if (!name) return jsonResponse({ error: "习惯名称不能为空" }, 400);

  const icon = sanitizeString(parsed.data.icon || "✦", 8) || "✦";
  const color = /^#[0-9a-fA-F]{6}$/.test(parsed.data.color || "") ? parsed.data.color : "#2f6f8f";
  const maxOrder = await env.DB.prepare("SELECT MAX(sort_order) as m FROM habits").first();
  const sortOrder = (Number(maxOrder?.m) || 0) + 1;
  const id = generateId("habit");
  const now = new Date().toISOString();

  await env.DB
    .prepare("INSERT INTO habits (id, name, icon, color, sort_order, archived, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)")
    .bind(id, name, icon, color, sortOrder, now)
    .run();

  const saved = await env.DB.prepare("SELECT * FROM habits WHERE id = ?").bind(id).first();
  return jsonResponse({ ok: true, habit: hydrateHabit(saved) }, 201);
}

async function handleUpdateHabit(request, env, id) {
  const existing = await env.DB.prepare("SELECT * FROM habits WHERE id = ?").bind(id).first();
  if (!existing) return jsonResponse({ error: "习惯不存在" }, 404);
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const body = parsed.data;

  const name = body.name !== undefined ? sanitizeString(body.name, 32) || existing.name : existing.name;
  const icon = body.icon !== undefined ? sanitizeString(body.icon, 8) || existing.icon : existing.icon;
  const color = body.color !== undefined && /^#[0-9a-fA-F]{6}$/.test(body.color) ? body.color : existing.color;
  const archived = body.archived !== undefined ? (body.archived ? 1 : 0) : existing.archived;
  const sortOrder = body.sortOrder !== undefined ? Number(body.sortOrder) || existing.sort_order : existing.sort_order;

  await env.DB
    .prepare("UPDATE habits SET name = ?, icon = ?, color = ?, archived = ?, sort_order = ? WHERE id = ?")
    .bind(name, icon, color, archived, sortOrder, id)
    .run();

  const saved = await env.DB.prepare("SELECT * FROM habits WHERE id = ?").bind(id).first();
  return jsonResponse({ ok: true, habit: hydrateHabit(saved) });
}

async function handleToggleHabitLog(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const { habitId, logDate, completed, note = "" } = parsed.data;
  if (!habitId || !isValidDateString(logDate)) {
    return jsonResponse({ error: "参数无效：缺少 habitId 或日期" }, 400);
  }
  const now = new Date().toISOString();
  if (completed) {
    await env.DB
      .prepare(
        `INSERT INTO habit_logs (habit_id, log_date, completed, note, updated_at)
         VALUES (?, ?, 1, ?, ?)
         ON CONFLICT(habit_id, log_date) DO UPDATE SET completed = 1, note = excluded.note, updated_at = excluded.updated_at`
      )
      .bind(sanitizeString(habitId, 80), logDate, sanitizeString(note, 200), now)
      .run();
  } else {
    await env.DB
      .prepare("DELETE FROM habit_logs WHERE habit_id = ? AND log_date = ?")
      .bind(sanitizeString(habitId, 80), logDate)
      .run();
  }
  return jsonResponse({ ok: true, habitId, logDate, completed: Boolean(completed) });
}

async function handleCreateInsight(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const body = parsed.data;
  const title = sanitizeString(body.title || "", 160);
  const content = sanitizeString(body.content || "", 10000);
  if (!title && !content) return jsonResponse({ error: "知识卡片标题或内容不能同时为空" }, 400);

  const id = generateId("insight");
  const category = VALID_CATEGORIES.has(body.category) ? body.category : "principle";
  const mastery = VALID_MASTERY.has(body.mastery) ? body.mastery : "seed";
  const sourceEntryId = body.sourceEntryId ? sanitizeString(body.sourceEntryId, 80) : null;
  const sourceDate = isValidDateString(body.sourceDate) ? body.sourceDate : new Date().toISOString().slice(0, 10);
  const sourceLabel = sanitizeString(body.sourceLabel || "", 120);
  const tags = sanitizeTags(body.tags);
  const isPinned = body.isPinned ? 1 : 0;
  const now = new Date().toISOString();

  await env.DB
    .prepare(
      `INSERT INTO insights
       (id, title, content, category, mastery, source_entry_id, source_date, source_label, tags_json, is_pinned, review_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .bind(
      id,
      title || content.slice(0, 32),
      content,
      category,
      mastery,
      sourceEntryId,
      sourceDate,
      sourceLabel,
      JSON.stringify(tags),
      isPinned,
      now,
      now
    )
    .run();

  const saved = await env.DB.prepare("SELECT * FROM insights WHERE id = ?").bind(id).first();
  return jsonResponse({ ok: true, insight: hydrateInsight(saved) }, 201);
}

async function handleUpdateInsight(request, env, id) {
  const existing = await env.DB.prepare("SELECT * FROM insights WHERE id = ?").bind(id).first();
  if (!existing) return jsonResponse({ error: "未找到该知识卡片" }, 404);
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const body = parsed.data;
  const current = hydrateInsight(existing);

  const title = body.title !== undefined ? sanitizeString(body.title, 160) : current.title;
  const content = body.content !== undefined ? sanitizeString(body.content, 10000) : current.content;
  const category = body.category !== undefined && VALID_CATEGORIES.has(body.category) ? body.category : current.category;
  const mastery = body.mastery !== undefined && VALID_MASTERY.has(body.mastery) ? body.mastery : current.mastery;
  const sourceLabel = body.sourceLabel !== undefined ? sanitizeString(body.sourceLabel, 120) : current.sourceLabel;
  const tags = body.tags !== undefined ? sanitizeTags(body.tags) : current.tags;
  const isPinned = body.isPinned !== undefined ? (body.isPinned ? 1 : 0) : (current.isPinned ? 1 : 0);
  const reviewCount = body.incrementReview ? current.reviewCount + 1 : current.reviewCount;
  const now = new Date().toISOString();

  await env.DB
    .prepare(
      `UPDATE insights
       SET title = ?, content = ?, category = ?, mastery = ?, source_label = ?,
           tags_json = ?, is_pinned = ?, review_count = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      title,
      content,
      category,
      mastery,
      sourceLabel,
      JSON.stringify(tags),
      isPinned,
      reviewCount,
      now,
      id
    )
    .run();

  const saved = await env.DB.prepare("SELECT * FROM insights WHERE id = ?").bind(id).first();
  return jsonResponse({ ok: true, insight: hydrateInsight(saved) });
}

async function handleCreateAnnotation(request, env) {
  await ensureExtendedTables(env.DB);
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const entryId = sanitizeString(parsed.data.entryId || "", 80);
  const content = sanitizeString(parsed.data.content || "", 2000);
  if (!entryId || !content) {
    return jsonResponse({ error: "眉批内容不能为空。" }, 400);
  }
  const id = generateId("ann");
  const now = new Date().toISOString();
  await env.DB
    .prepare("INSERT INTO annotations (id, entry_id, content, created_at) VALUES (?, ?, ?, ?)")
    .bind(id, entryId, content, now)
    .run();
  return jsonResponse({ ok: true, annotation: { id, entryId, content, createdAt: now } }, 201);
}

async function handleCreateCapsule(request, env) {
  await ensureExtendedTables(env.DB);
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const title = sanitizeString(parsed.data.title || "致未来自己的一封信", 160);
  const body = sanitizeString(parsed.data.body || "", 15000);
  const unlockDate = parsed.data.unlockDate;
  if (!body) return jsonResponse({ error: "信件正文不能为空。" }, 400);
  if (!isValidDateString(unlockDate)) return jsonResponse({ error: "请选择有效的启封日期 (YYYY-MM-DD)。" }, 400);

  const id = generateId("cap");
  const now = new Date().toISOString();
  const todayStr = getBeijingToday();
  await env.DB
    .prepare(
      "INSERT INTO time_capsules (id, title, body, unlock_date, sealed_at, opened_at, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)"
    )
    .bind(id, title, body, unlockDate, todayStr, now)
    .run();
  const row = await env.DB.prepare("SELECT * FROM time_capsules WHERE id = ?").bind(id).first();
  return jsonResponse({ ok: true, capsule: hydrateCapsule(row, todayStr) }, 201);
}

async function handleOpenCapsule(env, id) {
  await ensureExtendedTables(env.DB);
  const row = await env.DB.prepare("SELECT * FROM time_capsules WHERE id = ?").bind(id).first();
  if (!row) return jsonResponse({ error: "慢递信件不存在。" }, 404);
  const todayStr = getBeijingToday();
  if (row.unlock_date > todayStr) {
    return jsonResponse({ error: `此信已朱砂封缄，将于 ${row.unlock_date} 开启。` }, 403);
  }
  const now = new Date().toISOString();
  if (!row.opened_at) {
    await env.DB.prepare("UPDATE time_capsules SET opened_at = ? WHERE id = ?").bind(now, id).run();
    row.opened_at = now;
  }
  return jsonResponse({ ok: true, capsule: hydrateCapsule(row, todayStr) });
}

async function handleMetadataLookup(request) {
  const url = new URL(request.url);
  const raw = sanitizeString(url.searchParams.get("q") || "", 160)
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .replace(/^arxiv:\s*/i, "")
    .replace(/^https?:\/\/arxiv\.org\/(abs|pdf)\//i, "")
    .replace(/\.pdf$/i, "")
    .trim();

  if (!raw) return jsonResponse({ error: "请输入 DOI、arXiv 编号或 ISBN。" }, 400);

  // 1. DOI pattern (e.g. 10.1038/s41586-021-03819-2)
  if (/^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/.test(raw)) {
    try {
      const resp = await fetch(`https://api.crossref.org/works/${encodeURIComponent(raw)}`, {
        headers: { "User-Agent": "WarmStudyJournal/1.0 (mailto:research@zhenguowang.dpdns.org)" },
        signal: AbortSignal.timeout(7000)
      });
      if (!resp.ok) return jsonResponse({ error: "未在 Crossref 找到该 DOI 对应文献。" }, 404);
      const data = await resp.json();
      const msg = data?.message || {};
      const title = Array.isArray(msg.title) ? msg.title[0] : msg.title || "";
      const authors = Array.isArray(msg.author)
        ? msg.author.slice(0, 4).map((a) => [a.given, a.family].filter(Boolean).join(" ")).join(", ") +
          (msg.author.length > 4 ? " et al." : "")
        : "";
      const year = msg.published?.["date-parts"]?.[0]?.[0] || msg["published-print"]?.["date-parts"]?.[0]?.[0] || "";
      const venue = Array.isArray(msg["container-title"]) ? msg["container-title"][0] : "";
      return jsonResponse({
        ok: true,
        sourceType: "doi",
        meta: {
          bookTitle: sanitizeString(title, 180),
          author: sanitizeString(authors, 120),
          progress: sanitizeString([venue, year].filter(Boolean).join(" · "), 60),
          quote: `DOI: ${raw}`
        }
      });
    } catch {
      return jsonResponse({ error: "查询 Crossref 超时，请稍后重试。" }, 502);
    }
  }

  // 2. arXiv ID pattern (e.g. 2401.12345 or 2401.12345v2)
  if (/^\d{4}\.\d{4,5}(v\d+)?$/i.test(raw)) {
    try {
      const resp = await fetch(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(raw)}`, {
        signal: AbortSignal.timeout(7000)
      });
      if (!resp.ok) return jsonResponse({ error: "未在 arXiv 找到该编号。" }, 404);
      const xml = await resp.text();
      const entryBlock = xml.split("<entry>")[1] || "";
      if (!entryBlock) return jsonResponse({ error: "未找到对应的 arXiv 论文条目。" }, 404);
      const titleMatch = entryBlock.match(/<title>([\s\S]*?)<\/title>/i);
      const pubMatch = entryBlock.match(/<published>(\d{4})/i);
      const authorMatches = [...entryBlock.matchAll(/<name>([\s\S]*?)<\/name>/gi)].map((m) => m[1].trim());
      const title = (titleMatch?.[1] || "").replace(/\s+/g, " ").trim();
      const authors = authorMatches.slice(0, 4).join(", ") + (authorMatches.length > 4 ? " et al." : "");
      return jsonResponse({
        ok: true,
        sourceType: "arxiv",
        meta: {
          bookTitle: sanitizeString(title, 180),
          author: sanitizeString(authors, 120),
          progress: `arXiv:${raw}${pubMatch ? ` · ${pubMatch[1]}` : ""}`,
          quote: `https://arxiv.org/abs/${raw}`
        }
      });
    } catch {
      return jsonResponse({ error: "查询 arXiv 超时，请稍后重试。" }, 502);
    }
  }

  // 3. ISBN-10 / ISBN-13
  const cleanIsbn = raw.replace(/[-\s]/g, "");
  if (/^(\d{9}[\dXx]|\d{13})$/.test(cleanIsbn)) {
    try {
      const resp = await fetch(
        `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(cleanIsbn)}&format=json&jscmd=data`,
        { signal: AbortSignal.timeout(7000) }
      );
      if (!resp.ok) return jsonResponse({ error: "未在 OpenLibrary 找到该 ISBN 书籍。" }, 404);
      const json = await resp.json();
      const book = json?.[`ISBN:${cleanIsbn}`];
      if (!book) return jsonResponse({ error: "暂未检索到该 ISBN 的公开书目信息。" }, 404);
      const authors = Array.isArray(book.authors) ? book.authors.map((a) => a.name).slice(0, 3).join(", ") : "";
      const pages = book.number_of_pages ? `${book.number_of_pages} 页` : "";
      const pub = book.publish_date || "";
      return jsonResponse({
        ok: true,
        sourceType: "isbn",
        meta: {
          bookTitle: sanitizeString(book.title || "", 180),
          author: sanitizeString(authors, 120),
          progress: sanitizeString([pub, pages].filter(Boolean).join(" · "), 60),
          quote: `ISBN ${cleanIsbn}`
        }
      });
    } catch {
      return jsonResponse({ error: "查询书目元数据超时，请稍后重试。" }, 502);
    }
  }

  return jsonResponse({ error: "格式未识别：请粘贴标准 DOI（如 10.1038/...）、arXiv 编号（如 2401.12345）或 ISBN。" }, 400);
}

async function handleScholarLetter(request, env) {
  await ensureExtendedTables(env.DB);
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);

  const todayStr = getBeijingToday();
  const daysBack = Math.min(30, Math.max(7, Number(parsed.data.days) || 7));
  const startDate = new Date(Date.now() + 8 * 3600 * 1000 - (daysBack - 1) * 86400 * 1000).toISOString().slice(0, 10);

  const [entriesRes, habitsRes, logsRes, insightsRes] = await Promise.all([
    env.DB.prepare("SELECT * FROM entries WHERE entry_date >= ? ORDER BY entry_date DESC").bind(startDate).all(),
    env.DB.prepare("SELECT * FROM habits WHERE archived = 0 ORDER BY sort_order ASC").all(),
    env.DB.prepare("SELECT * FROM habit_logs WHERE log_date >= ? AND completed = 1").bind(startDate).all(),
    env.DB.prepare("SELECT * FROM insights ORDER BY updated_at DESC LIMIT 8").all()
  ]);

  const entries = (entriesRes.results || []).map(hydrateEntry);
  const habits = (habitsRes.results || []).map(hydrateHabit);
  const logs = logsRes.results || [];
  const insights = (insightsRes.results || []).map(hydrateInsight);

  // Optional Cloudflare Workers AI if bound and opted in
  const useCloudAi = Boolean(parsed.data.useAi && env.AI);
  if (useCloudAi && entries.length > 0) {
    try {
      const digest = entries
        .slice(0, 10)
        .map((e) => `[${e.entryDate}] ${e.title}: ${(e.grids || []).map((g) => `${g.prompt}:${g.content}`).join(" | ").slice(0, 280)}`)
        .join("\n");
      const aiRes = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
        messages: [
          {
            role: "system",
            content: "你是一位温润克制的书房书童。请用约220字优雅中文写一封周日短笺：1) 点出本周最亮眼的一处进展；2) 指出一个温和的卡点或节律提醒；3) 提出一个值得下周深思的苏格拉底式问题。不要说教，不要浮夸。"
          },
          { role: "user", content: `近 ${daysBack} 天手札摘录：\n${digest}` }
        ]
      });
      if (aiRes?.response) {
        return jsonResponse({
          ok: true,
          mode: "cloudflare-ai",
          period: `${startDate} ~ ${todayStr}`,
          letter: String(aiRes.response).trim()
        });
      }
    } catch (err) {
      console.error("[scholar-letter-ai-fallback]", err);
    }
  }

  // Zero-cost 100% private structured literary synthesis from real D1 records
  const totalWords = entries.reduce((sum, e) => sum + (e.wordCount || 0), 0);
  const moods = entries.map((e) => e.mood).filter((v) => v > 0);
  const avgMood = moods.length ? (moods.reduce((a, b) => a + b, 0) / moods.length).toFixed(1) : null;
  const tagCounts = new Map();
  let brightest = "";
  let blocker = "";
  for (const e of entries) {
    (e.tags || []).forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1));
    for (const g of e.grids || []) {
      const txt = (g.content || "").trim();
      if (!txt) continue;
      if (!brightest && /微光|推进|突破|核心/.test(g.prompt || "")) brightest = `「${txt.slice(0, 56)}${txt.length > 56 ? "…" : ""}」`;
      if (!blocker && /卡点|报错|盲区|反思/.test(g.prompt || "")) blocker = `「${txt.slice(0, 56)}${txt.length > 56 ? "…" : ""}」`;
    }
  }
  const topHabitCounts = new Map();
  logs.forEach((l) => topHabitCounts.set(l.habit_id, (topHabitCounts.get(l.habit_id) || 0) + 1));
  const bestHabit = habits
    .map((h) => ({ name: h.name, cnt: topHabitCounts.get(h.id) || 0 }))
    .sort((a, b) => b.cnt - a.cnt)[0];
  const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => `#${t}`).join("、");

  const paragraphs = [];
  paragraphs.push(`展信安好（${startDate} — ${todayStr}）：`);
  if (!entries.length) {
    paragraphs.push(`过去 ${daysBack} 天案头尚且留白。留白不是停滞，而是重新蓄力的间隙；今晚不妨只写下「今日微光」里的一句话，让节奏重新流动起来。`);
  } else {
    paragraphs.push(
      `这 ${daysBack} 天里，你在书房落笔 ${entries.length} 篇手札、共 ${totalWords} 字，完成日课钤印 ${logs.length} 次${avgMood ? `，心境均值稳在 ${avgMood}/5` : ""}${topTags ? `，思绪最常流连于 ${topTags}` : ""}。`
    );
    if (brightest) {
      paragraphs.push(`一、本周最亮的一束微光：你写下的 ${brightest}，说明你正把注意力稳稳锚定在真正产生成果的主线上。`);
    }
    if (blocker) {
      paragraphs.push(`二、一处值得温柔留意的节律：回头看你记录的 ${blocker}——下周遇到类似时刻，不妨先停顿三秒，把「局部打磨」与「关键结论」拆开处理。`);
    } else if (bestHabit && bestHabit.cnt > 0) {
      paragraphs.push(`二、最稳固的日常护城河：「${bestHabit.name}」共钤印 ${bestHabit.cnt} 次，它是托住你本周状态的一根定海神针。`);
    }
  }

  const question = insights.length
    ? `三、留给下周的一个问题：在你的原则库里，「${insights[0].title}」已写下多日——下周哪一个具体场景，可以让你把这条原则真真正正践行一次？`
    : "三、留给下周的一个问题：如果下周只允许你全力攻克一件「做成它，其余琐事便迎刃而解」的事，那会是哪一件？";
  paragraphs.push(question);
  paragraphs.push("—— 午后书房 · 书童谨上");

  return jsonResponse({
    ok: true,
    mode: "local-synthesis",
    period: `${startDate} ~ ${todayStr}`,
    letter: paragraphs.join("\n\n")
  });
}

async function handleSavePreferences(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const allowedKeys = Object.keys(DEFAULT_PREFERENCES);
  const now = new Date().toISOString();

  for (const key of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(parsed.data, key)) {
      await env.DB
        .prepare(
          `INSERT INTO preferences (key, value_json, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
        )
        .bind(key, JSON.stringify(parsed.data[key]), now)
        .run();
    }
  }
  const preferences = await loadPreferences(env.DB);
  return jsonResponse({ ok: true, preferences });
}

function buildMarkdownExport(entries, habits, habitLogs, insights) {
  const lines = [
    "# 每日反思与知识沉淀归档",
    "",
    `> 导出时间：${new Date().toISOString()}`,
    `> 共计 ${entries.length} 篇记录 · ${insights.length} 张知识与原则卡`,
    ""
  ];

  if (insights.length) {
    lines.push("## 一、个人知识与原则沉淀库", "");
    for (const ins of insights) {
      lines.push(`### ${ins.isPinned ? "★ " : ""}${ins.title}`);
      lines.push(`- 分类：\`${ins.category}\` | 掌握程度：\`${ins.mastery}\`${ins.sourceDate ? ` | 源自：${ins.sourceDate}` : ""}`);
      if (ins.tags.length) lines.push(`- 标签：${ins.tags.map((t) => `#${t}`).join(" ")}`);
      lines.push("", ins.content, "");
    }
  }

  lines.push("## 二、时光反思记录", "");
  const habitMap = new Map(habits.map((h) => [h.id, h.name]));
  const logsByDate = new Map();
  for (const log of habitLogs) {
    if (!log.completed) continue;
    if (!logsByDate.has(log.logDate)) logsByDate.set(log.logDate, []);
    logsByDate.get(log.logDate).push(habitMap.get(log.habitId) || log.habitId);
  }

  for (const e of entries) {
    const titleSuffix = e.title ? ` — ${e.title}` : "";
    lines.push(`### ${e.entryDate} [${e.templateType}]${titleSuffix}`);
    const meta = [];
    if (e.mood) meta.push(`心情 ${e.mood}/5`);
    if (e.energy) meta.push(`精力 ${e.energy}/5`);
    if (e.tags.length) meta.push(e.tags.map((t) => `#${t}`).join(" "));
    const dayHabits = logsByDate.get(e.entryDate);
    if (dayHabits && dayHabits.length) meta.push(`打卡：${dayHabits.join("、")}`);
    if (meta.length) lines.push(`> ${meta.join(" · ")}`, "");

    if (e.bookMeta && e.bookMeta.bookTitle) {
      lines.push(
        `**《${e.bookMeta.bookTitle}》**${e.bookMeta.author ? ` / ${e.bookMeta.author}` : ""}${e.bookMeta.rating ? ` · ${"★".repeat(e.bookMeta.rating)}` : ""}`
      );
      if (e.bookMeta.quote) lines.push(`> "${e.bookMeta.quote}"`);
      lines.push("");
    }

    for (const g of e.grids || []) {
      if (!g.content || !g.content.trim()) continue;
      lines.push(`#### ${g.prompt || "反思记录"}`, "", g.content.trim(), "");
    }
    lines.push("---", "");
  }

  return lines.join("\n");
}

async function handleExport(request, env) {
  const url = new URL(request.url);
  const format = url.searchParams.get("format") || "json";
  const bootstrapResp = await handleBootstrap(env);
  const payload = await bootstrapResp.json();
  const dateStamp = new Date().toISOString().slice(0, 10);

  if (format === "markdown" || format === "md") {
    const md = buildMarkdownExport(payload.entries, payload.habits, payload.habitLogs, payload.insights);
    return new Response(md, {
      status: 200,
      headers: securityHeaders({
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="reflection-archive-${dateStamp}.md"`
      })
    });
  }

  return new Response(JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), ...payload }, null, 2), {
    status: 200,
    headers: securityHeaders({
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="reflection-backup-${dateStamp}.json"`
    })
  });
}

async function handleImport(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const data = parsed.data;
  if (!data || typeof data !== "object") return jsonResponse({ error: "备份格式无效" }, 400);

  const now = new Date().toISOString();
  let importedEntries = 0;
  let importedInsights = 0;
  let importedHabits = 0;

  if (Array.isArray(data.habits)) {
    for (const h of data.habits.slice(0, 50)) {
      if (!h || !h.id || !h.name) continue;
      await env.DB
        .prepare(
          `INSERT OR REPLACE INTO habits (id, name, icon, color, sort_order, archived, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          sanitizeString(h.id, 80),
          sanitizeString(h.name, 32),
          sanitizeString(h.icon || "✦", 8),
          /^#[0-9a-fA-F]{6}$/.test(h.color || "") ? h.color : "#2f6f8f",
          Number(h.sortOrder) || 0,
          h.archived ? 1 : 0,
          h.createdAt || now
        )
        .run();
      importedHabits++;
    }
  }

  if (Array.isArray(data.entries)) {
    for (const e of data.entries.slice(0, 5000)) {
      if (!e || !e.id || !isValidDateString(e.entryDate)) continue;
      const grids = sanitizeGrids(e.grids);
      const bookMeta = sanitizeBookMeta(e.bookMeta);
      const title = sanitizeString(e.title || "", 200);
      const wordCount = computeWordCount(title, grids, bookMeta);
      await env.DB
        .prepare(
          `INSERT OR REPLACE INTO entries
           (id, entry_date, template_type, title, mood, energy, tags_json, grids_json, book_meta_json, is_starred, word_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          sanitizeString(e.id, 80),
          e.entryDate,
          VALID_TEMPLATES.has(e.templateType) ? e.templateType : "daily",
          title,
          Math.max(0, Math.min(5, Number(e.mood) || 0)),
          Math.max(0, Math.min(5, Number(e.energy) || 0)),
          JSON.stringify(sanitizeTags(e.tags)),
          JSON.stringify(grids),
          bookMeta ? JSON.stringify(bookMeta) : null,
          e.isStarred ? 1 : 0,
          wordCount,
          e.createdAt || now,
          e.updatedAt || now
        )
        .run();
      importedEntries++;
    }
  }

  if (Array.isArray(data.habitLogs)) {
    for (const log of data.habitLogs.slice(0, 20000)) {
      if (!log || !log.habitId || !isValidDateString(log.logDate) || !log.completed) continue;
      await env.DB
        .prepare(
          `INSERT OR REPLACE INTO habit_logs (habit_id, log_date, completed, note, updated_at)
           VALUES (?, ?, 1, ?, ?)`
        )
        .bind(sanitizeString(log.habitId, 80), log.logDate, sanitizeString(log.note || "", 200), log.updatedAt || now)
        .run();
    }
  }

  if (Array.isArray(data.insights)) {
    for (const ins of data.insights.slice(0, 5000)) {
      if (!ins || !ins.id || (!ins.title && !ins.content)) continue;
      await env.DB
        .prepare(
          `INSERT OR REPLACE INTO insights
           (id, title, content, category, mastery, source_entry_id, source_date, source_label, tags_json, is_pinned, review_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          sanitizeString(ins.id, 80),
          sanitizeString(ins.title || "", 160),
          sanitizeString(ins.content || "", 10000),
          VALID_CATEGORIES.has(ins.category) ? ins.category : "principle",
          VALID_MASTERY.has(ins.mastery) ? ins.mastery : "seed",
          ins.sourceEntryId ? sanitizeString(ins.sourceEntryId, 80) : null,
          isValidDateString(ins.sourceDate) ? ins.sourceDate : null,
          sanitizeString(ins.sourceLabel || "", 120),
          JSON.stringify(sanitizeTags(ins.tags)),
          ins.isPinned ? 1 : 0,
          Number(ins.reviewCount) || 0,
          ins.createdAt || now,
          ins.updatedAt || now
        )
        .run();
      importedInsights++;
    }
  }

  if (Array.isArray(data.annotations)) {
    await ensureExtendedTables(env.DB);
    for (const ann of data.annotations.slice(0, 10000)) {
      if (!ann || !ann.id || !ann.entryId || !ann.content) continue;
      await env.DB
        .prepare("INSERT OR REPLACE INTO annotations (id, entry_id, content, created_at) VALUES (?, ?, ?, ?)")
        .bind(sanitizeString(ann.id, 80), sanitizeString(ann.entryId, 80), sanitizeString(ann.content, 2000), ann.createdAt || now)
        .run();
    }
  }

  if (Array.isArray(data.capsules)) {
    await ensureExtendedTables(env.DB);
    for (const cap of data.capsules.slice(0, 1000)) {
      if (!cap || !cap.id || !cap.body || !isValidDateString(cap.unlockDate)) continue;
      await env.DB
        .prepare(
          "INSERT OR REPLACE INTO time_capsules (id, title, body, unlock_date, sealed_at, opened_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(
          sanitizeString(cap.id, 80),
          sanitizeString(cap.title || "", 160),
          sanitizeString(cap.body, 15000),
          cap.unlockDate,
          isValidDateString(cap.sealedAt) ? cap.sealedAt : getBeijingToday(),
          cap.openedAt || null,
          cap.createdAt || now
        )
        .run();
    }
  }

  return jsonResponse({
    ok: true,
    imported: { entries: importedEntries, insights: importedInsights, habits: importedHabits }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();
    const extraCors = corsHeaders(request, env);

    function withCors(resp) {
      if (!Object.keys(extraCors).length) return resp;
      const merged = new Headers(resp.headers);
      for (const [k, v] of Object.entries(extraCors)) merged.set(k, v);
      return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: merged });
    }

    if (method === "OPTIONS") {
      if (!Object.keys(extraCors).length) {
        return new Response(null, { status: 403, headers: securityHeaders() });
      }
      return new Response(null, {
        status: 204,
        headers: securityHeaders({ ...extraCors, "Access-Control-Max-Age": "86400" })
      });
    }

    if (!path.startsWith("/api/journal")) {
      return withCors(jsonResponse({ error: "Not Found" }, 404));
    }

    if (!checkSameOrigin(request, env)) {
      return withCors(jsonResponse({ error: "Origin not allowed" }, 403));
    }

    try {
      if (path === "/api/journal/health" && method === "GET") {
        const session = isServerConfigured(env) ? await checkAuth(request, env) : null;
        return withCors(
          jsonResponse({
            ok: true,
            configured: isServerConfigured(env),
            authenticated: Boolean(session),
            runtime: env.RUNTIME_MODE || "cloudflare-d1"
          })
        );
      }

      if (path === "/api/journal/auth/login" && method === "POST") {
        return withCors(await handleLogin(request, env));
      }

      if (path === "/api/journal/auth/logout" && method === "POST") {
        const crossSubdomain = Boolean(env.ALLOWED_ORIGIN && request.headers.get("origin") === env.ALLOWED_ORIGIN);
        return withCors(
          jsonResponse(
            { ok: true },
            200,
            { "Set-Cookie": buildClearCookie(isRequestHttps(request), crossSubdomain) }
          )
        );
      }

      // All endpoints below require a valid authenticated session
      if (!isServerConfigured(env)) {
        return withCors(jsonResponse({ error: "服务尚未完成密钥配置" }, 503));
      }

      const session = await checkAuth(request, env);
      if (!session) {
        return withCors(jsonResponse({ error: "未登录或登录已过期，请重新验证身份。" }, 401));
      }

      if (path === "/api/journal/auth/me" && method === "GET") {
        return withCors(
          jsonResponse({
            authenticated: true,
            user: { username: session.sub },
            expiresAt: session.exp * 1000
          })
        );
      }

      if (path === "/api/journal/bootstrap" && method === "GET") {
        return withCors(await handleBootstrap(env));
      }

      if (path === "/api/journal/entries" && method === "GET") {
        const res = await env.DB.prepare("SELECT * FROM entries ORDER BY entry_date DESC, updated_at DESC").all();
        return withCors(jsonResponse({ entries: (res.results || []).map(hydrateEntry) }));
      }

      if (path === "/api/journal/entries" && method === "POST") {
        return withCors(await handleCreateEntry(request, env));
      }

      if (path === "/api/journal/entries/quick" && method === "POST") {
        return withCors(await handleQuickCapture(request, env));
      }

      const entryMatch = path.match(/^\/api\/journal\/entries\/([^/]+)$/);
      if (entryMatch) {
        const entryId = decodeURIComponent(entryMatch[1]);
        if (method === "PUT") return withCors(await handleUpdateEntry(request, env, entryId));
        if (method === "DELETE") {
          await env.DB.prepare("DELETE FROM entries WHERE id = ?").bind(entryId).run();
          return withCors(jsonResponse({ ok: true, id: entryId }));
        }
      }

      if (path === "/api/journal/habits" && method === "POST") {
        return withCors(await handleCreateHabit(request, env));
      }

      const habitMatch = path.match(/^\/api\/journal\/habits\/([^/]+)$/);
      if (habitMatch) {
        const habitId = decodeURIComponent(habitMatch[1]);
        if (method === "PUT") return withCors(await handleUpdateHabit(request, env, habitId));
        if (method === "DELETE") {
          await env.DB.prepare("DELETE FROM habits WHERE id = ?").bind(habitId).run();
          await env.DB.prepare("DELETE FROM habit_logs WHERE habit_id = ?").bind(habitId).run();
          return withCors(jsonResponse({ ok: true, id: habitId }));
        }
      }

      if (path === "/api/journal/habit-logs/toggle" && method === "POST") {
        return withCors(await handleToggleHabitLog(request, env));
      }

      if (path === "/api/journal/insights" && method === "POST") {
        return withCors(await handleCreateInsight(request, env));
      }

      const insightMatch = path.match(/^\/api\/journal\/insights\/([^/]+)$/);
      if (insightMatch) {
        const insightId = decodeURIComponent(insightMatch[1]);
        if (method === "PUT") return withCors(await handleUpdateInsight(request, env, insightId));
        if (method === "DELETE") {
          await env.DB.prepare("DELETE FROM insights WHERE id = ?").bind(insightId).run();
          return withCors(jsonResponse({ ok: true, id: insightId }));
        }
      }

      if (path === "/api/journal/preferences" && method === "PUT") {
        return withCors(await handleSavePreferences(request, env));
      }

      if (path === "/api/journal/annotations" && method === "POST") {
        return withCors(await handleCreateAnnotation(request, env));
      }

      const annMatch = path.match(/^\/api\/journal\/annotations\/([^/]+)$/);
      if (annMatch && method === "DELETE") {
        await ensureExtendedTables(env.DB);
        const annId = decodeURIComponent(annMatch[1]);
        await env.DB.prepare("DELETE FROM annotations WHERE id = ?").bind(annId).run();
        return withCors(jsonResponse({ ok: true, id: annId }));
      }

      if (path === "/api/journal/capsules" && method === "POST") {
        return withCors(await handleCreateCapsule(request, env));
      }

      const capOpenMatch = path.match(/^\/api\/journal\/capsules\/([^/]+)\/open$/);
      if (capOpenMatch && method === "POST") {
        const capId = decodeURIComponent(capOpenMatch[1]);
        return withCors(await handleOpenCapsule(env, capId));
      }

      const capMatch = path.match(/^\/api\/journal\/capsules\/([^/]+)$/);
      if (capMatch && method === "DELETE") {
        await ensureExtendedTables(env.DB);
        const capId = decodeURIComponent(capMatch[1]);
        await env.DB.prepare("DELETE FROM time_capsules WHERE id = ?").bind(capId).run();
        return withCors(jsonResponse({ ok: true, id: capId }));
      }

      if (path === "/api/journal/metadata" && method === "GET") {
        return withCors(await handleMetadataLookup(request));
      }

      if (path === "/api/journal/scholar-letter" && method === "POST") {
        return withCors(await handleScholarLetter(request, env));
      }

      if (path === "/api/journal/export" && method === "GET") {
        return withCors(await handleExport(request, env));
      }

      if (path === "/api/journal/import" && method === "POST") {
        return withCors(await handleImport(request, env));
      }

      return withCors(jsonResponse({ error: "API 路由不存在" }, 404));
    } catch (error) {
      console.error("[journal-worker-error]", error);
      return withCors(jsonResponse({ error: "服务器内部错误，请稍后重试。" }, 500));
    }
  }
};
