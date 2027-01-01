/**
 * Private Grid Diary & Knowledge Vault API
 * Target runtime: Cloudflare Workers + D1 (zero npm runtime dependencies)
 * Also runs unmodified in worker/dev-server.mjs on Node.js 24+ for local testing.
 */
import {
  ensureGoogleTables,
  isGoogleQuickLoginEnabled,
  getDriveBookMap,
  handleGoogleStatus,
  handleGoogleAuthStart,
  handleGoogleCallback,
  handleGoogleSettingsSave,
  handleGoogleDisconnect,
  handleGoogleCalendarEvents,
  handleGoogleCalendarCreateEvent,
  handleGoogleCalendarMonthDensity,
  mirrorEntryToDrive,
  mirrorDiaryToDrive,
  mirrorInsightToDrive,
  mirrorBookNotesToDrive,
  trashDriveEntity,
  handleGoogleDriveSyncAll,
  handleGoogleDriveSyncCoupleBatch,
  handleGoogleDrivePullDiaries,
  handleGoogleDriveUploadBook,
  handleGoogleDriveDownloadBook
} from "./google-sync.js";
import {
  handleListResumeShares,
  handleCreateResumeShare,
  handleRevokeResumeShare,
  handleGetPublicResumeShare,
  handleUnlockPublicResumeShare
} from "./resume-shares.js";
import { handleWithNanaRequest } from "./withnana.js";
import { handleDeskRequest } from "./desk.js";
import {
  ensureExpressionTable,
  getExpressionSummary,
  handleExpressionIngest,
  handleExpressionRequest
} from "./expression.js";

function scheduleBg(ctx, promise) {
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(promise);
  } else {
    Promise.resolve(promise).catch(() => {});
  }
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

async function d1BatchWrite(db, stmts, chunkSize = 60) {
  if (!db || !stmts || !stmts.length) return;
  if (typeof db.batch === "function") {
    for (let i = 0; i < stmts.length; i += chunkSize) {
      await db.batch(stmts.slice(i, i + chunkSize));
    }
    return;
  }
  for (const s of stmts) {
    await s.run();
  }
}

async function hasOwnerPasskey(db) {
  if (!db) return false;
  try {
    const row = await db.prepare("SELECT COUNT(*) AS cnt FROM wn_passkeys WHERE role = 'him'").first();
    return Number(row?.cnt || 0) > 0;
  } catch {
    return false;
  }
}

const SESSION_COOKIE = "journal_session";
const HOME_ACCESS_COOKIE = "home_access";
const PBKDF2_ITERATIONS = 100000; // Maximum supported by Cloudflare Workers Web Crypto API
const MAX_LOGIN_FAILURES = 5;
const HOME_MAX_FAILURES = 2; // 2 wrong homepage keys -> permanent IP blacklist (owner-only unblock)
const HOME_SESSION_SECONDS = 7 * 24 * 60 * 60; // Tightened 7-day visitor cookie
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const SHORT_SESSION_SECONDS = 24 * 60 * 60; // 24 hours
const REMEMBER_SESSION_SECONDS = 30 * 24 * 60 * 60; // Unified 30-day session across all spaces
const SLIDING_RENEW_THRESHOLD_SECONDS = 15 * 24 * 60 * 60; // Silently refresh remembered sessions when < 15 days remain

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
  weatherEnabled: true,
  weatherMode: "auto",
  weatherCity: "上海",
  weatherLat: 31.2304,
  weatherLon: 121.4737,
  customWisdom: [],
  mitDoneByDate: {},
  bookCatalog: [],
  scholarAiEnabled: false,
  scholarSeal: null
};

const VALID_TEMPLATES = new Set(["daily", "research", "reading", "review"]);
const VALID_CATEGORIES = new Set(["research", "mental_model", "engineering", "reading", "principle", "action"]);
const VALID_MASTERY = new Set(["seed", "practicing", "mastered"]);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function securityHeaders(extra = {}) {
  const cacheCtrl = extra["Cache-Control"] ?? extra["cache-control"];
  const wantsNoCache = !cacheCtrl || /no-store|no-cache/i.test(String(cacheCtrl));
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
    "X-Permitted-Cross-Domain-Policies": "none",
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    ...(wantsNoCache ? { Pragma: "no-cache" } : {}),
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
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      map[key] = decodeURIComponent(rawVal);
    } catch {
      map[key] = rawVal;
    }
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
      "Access-Control-Allow-Methods": "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Book-Filename, Range",
      "Access-Control-Expose-Headers": "X-Book-Filename, Content-Disposition, Content-Range, Accept-Ranges, Content-Length, ETag",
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

function resolveCookieDomainAttr(request, env) {
  try {
    const reqHost = new URL(request.url).hostname;
    if (!env.ALLOWED_ORIGIN || reqHost === "127.0.0.1" || reqHost === "localhost") return "";
    const allowedHost = new URL(env.ALLOWED_ORIGIN).hostname;
    if (reqHost === allowedHost || reqHost.endsWith(`.${allowedHost}`)) {
      return `Domain=${allowedHost}`;
    }
  } catch {}
  return "";
}

function isCrossSubdomainRequest(request, env) {
  const origin = request?.headers?.get("origin");
  if (!env?.ALLOWED_ORIGIN || !origin || origin !== env.ALLOWED_ORIGIN) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return false;
  }
}

function buildScopedSessionCookie(request, env, token, maxAgeSeconds) {
  const isHttps = isRequestHttps(request);
  const domainAttr = resolveCookieDomainAttr(request, env);
  const crossSubdomain = isCrossSubdomainRequest(request, env);
  const base = buildSessionCookie(token, maxAgeSeconds, isHttps, crossSubdomain);
  return domainAttr ? `${base}; ${domainAttr}` : base;
}

async function maybeBuildSlidingSessionCookie(request, env, session) {
  if (!session || typeof session.exp !== "number" || typeof session.iat !== "number") return "";
  const totalTtl = session.exp - session.iat;
  if (totalTtl < SLIDING_RENEW_THRESHOLD_SECONDS) return "";
  const nowSec = Math.floor(Date.now() / 1000);
  const remaining = session.exp - nowSec;
  if (remaining <= 0 || remaining >= SLIDING_RENEW_THRESHOLD_SECONDS) return "";
  const { token } = await createSessionToken(
    env.JOURNAL_USERNAME.trim(),
    env.SESSION_SECRET,
    REMEMBER_SESSION_SECONDS
  );
  return buildScopedSessionCookie(request, env, token, REMEMBER_SESSION_SECONDS);
}

function isRequestHttps(request) {
  const url = new URL(request.url);
  if (url.protocol === "https:") return true;
  const forwarded = request.headers.get("x-forwarded-proto");
  return forwarded === "https";
}

function getClientIp(request) {
  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp && cfIp.trim()) return cfIp.trim().slice(0, 64);
  const realIp = request.headers.get("x-real-ip");
  if (realIp && realIp.trim()) return realIp.trim().slice(0, 64);
  const fwd = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (fwd || "local").slice(0, 64);
}

function checkSameOrigin(request, env) {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  const secFetchSite = (request.headers.get("sec-fetch-site") || "").trim().toLowerCase();
  if (secFetchSite === "cross-site") return false;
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

const VALID_BOOK_CATEGORIES = new Set(["thinking", "humanities", "biography", "life", "science", "finance"]);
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
  if (VALID_BOOK_CATEGORIES.has(key)) return key;
  if (LEGACY_BOOK_CATEGORY_MAP[key]) return LEGACY_BOOK_CATEGORY_MAP[key];
  return "thinking";
}

function sanitizeBookMeta(meta) {
  if (!meta || typeof meta !== "object") return null;
  const bookTitle = sanitizeString(meta.bookTitle || "", 200);
  const author = sanitizeString(meta.author || "", 120);
  const category = normalizeBookCategory(meta.category);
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

const STUDY_CONSTRAINTS = Object.freeze({
  MAX_JSON_BODY_BYTES: 2 * 1024 * 1024,
  MAX_DIARY_PHOTO_CHARS: 380_000,
  MAX_DIARY_PHOTOS: 4,
  MAX_E2EE_CIPHERTEXT_CHARS: 1_800_000,
  MAX_READER_COVER_CHARS: 280_000,
  MAX_WEATHER_CACHE_ENTRIES: 48,
  TIMEZONE_OFFSET_MS: 8 * 3600 * 1000
});

const seededHabitsByDb = new WeakSet();
const extendedSchemaByDb = new WeakSet();
const diarySchemaByDb = new WeakSet();
const resumeSchemaByDb = new WeakSet();
const readerSchemaByDb = new WeakSet();
const siteSecuritySchemaByDb = new WeakSet();
const analyticsSchemaByDb = new WeakSet();

async function ensureSeedHabits(db) {
  if (!db || seededHabitsByDb.has(db)) return;
  const existing = await db.prepare("SELECT COUNT(*) as cnt FROM habits").first();
  if (!existing || Number(existing.cnt) === 0) {
    const now = new Date().toISOString();
    await d1BatchWrite(
      db,
      DEFAULT_HABITS.map((h) =>
        db
          .prepare(
            "INSERT OR IGNORE INTO habits (id, name, icon, color, sort_order, archived, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)"
          )
          .bind(h.id, h.name, h.icon, h.color, h.sort_order, now)
      )
    );
  }
  seededHabitsByDb.add(db);
}

async function loadPreferences(db, { includeInternal = false } = {}) {
  const res = await db.prepare("SELECT key, value_json FROM preferences").all();
  const prefs = { ...DEFAULT_PREFERENCES };
  for (const row of res.results || []) {
    if (!includeInternal && row.key === "siteAnalyticsConfig") continue;
    prefs[row.key] = parseJsonSafe(row.value_json, prefs[row.key]);
  }
  return prefs;
}

async function readJsonBody(request, maxBytes = STUDY_CONSTRAINTS.MAX_JSON_BODY_BYTES) {
  const limit =
    Number.isFinite(Number(maxBytes)) && Number(maxBytes) > 0
      ? Number(maxBytes)
      : STUDY_CONSTRAINTS.MAX_JSON_BODY_BYTES;
  const limitLabel = limit >= 1024 * 1024 ? `${Math.round(limit / (1024 * 1024))}MB` : `${Math.round(limit / 1024)}KB`;
  try {
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > limit) {
      return { error: `请求体过大（上限 ${limitLabel}）`, status: 413 };
    }
    const text = await request.text();
    // Enforce hard body cap even for chunked transfer-encoding (missing Content-Length header!)
    if (text.length > limit) {
      return { error: `请求体过大（上限 ${limitLabel}）`, status: 413 };
    }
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

function buildHomeAccessCookie(token, maxAgeSeconds, isHttps, crossSubdomain = false) {
  const attrs = [
    `${HOME_ACCESS_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    crossSubdomain ? "SameSite=Lax" : "SameSite=Strict",
    `Max-Age=${maxAgeSeconds}`
  ];
  if (isHttps) attrs.push("Secure");
  return attrs.join("; ");
}

function buildClearHomeAccessCookie(isHttps, crossSubdomain = false) {
  const attrs = [
    `${HOME_ACCESS_COOKIE}=`,
    "Path=/",
    "HttpOnly",
    crossSubdomain ? "SameSite=Lax" : "SameSite=Strict",
    "Max-Age=0"
  ];
  if (isHttps) attrs.push("Secure");
  return attrs.join("; ");
}

async function ensureSiteSecurityTables(env) {
  if (!env?.DB || siteSecuritySchemaByDb.has(env.DB)) return;
  await d1BatchSql(env.DB, [
    `CREATE TABLE IF NOT EXISTS site_ip_blacklist (
      ip TEXT PRIMARY KEY,
      fail_count INTEGER NOT NULL DEFAULT 2,
      reason TEXT NOT NULL DEFAULT 'homepage_key_failures',
      user_agent TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '',
      blocked_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS site_access_config (
      id TEXT PRIMARY KEY,
      key_hash TEXT NOT NULL DEFAULT '',
      key_salt TEXT NOT NULL DEFAULT '',
      token_version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT ''
    )`
  ]);
  try {
    const cols = await env.DB.prepare("PRAGMA table_info(site_access_config)").all();
    const hasVer = (cols.results || []).some((c) => c.name === "token_version");
    if (!hasVer) {
      await env.DB.prepare("ALTER TABLE site_access_config ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1").run();
    }
  } catch {}
  siteSecuritySchemaByDb.add(env.DB);
}

async function isIpBlacklisted(env, ip) {
  if (!env?.DB || !ip) return null;
  await ensureSiteSecurityTables(env);
  return env.DB
    .prepare("SELECT ip, fail_count, reason, country, blocked_at FROM site_ip_blacklist WHERE ip = ?")
    .bind(ip)
    .first()
    .catch(() => null);
}

async function getHomeTokenVersion(env) {
  if (!env?.DB) return 1;
  await ensureSiteSecurityTables(env);
  const row = await env.DB
    .prepare("SELECT token_version FROM site_access_config WHERE id = 'homepage'")
    .first()
    .catch(() => null);
  return Math.max(1, Number(row?.token_version || 1));
}

async function checkHomeAccess(request, env) {
  if (!env?.SESSION_SECRET) return { unlocked: false, isOwner: false, blocked: false };
  // Owner session always bypasses IP blacklist to prevent accidental self-lockout
  if (isServerConfigured(env)) {
    const ownerSess = await checkAuth(request, env);
    if (ownerSess) return { unlocked: true, isOwner: true, blocked: false };
  }
  const ip = getClientIp(request);
  const bl = await isIpBlacklisted(env, ip);
  if (bl) return { unlocked: false, isOwner: false, blocked: true };

  const cookies = parseCookies(request.headers.get("cookie") || "");
  const tok = cookies[HOME_ACCESS_COOKIE];
  if (tok) {
    const payload = await verifySessionToken(tok, env.SESSION_SECRET);
    const tokenVer = await getHomeTokenVersion(env);
    const expectedSub = `site:home:v${tokenVer}`;
    if (payload && (payload.sub === expectedSub || (tokenVer === 1 && payload.sub === "site:home"))) {
      return { unlocked: true, isOwner: false, blocked: false };
    }
  }
  return { unlocked: false, isOwner: false, blocked: false };
}

async function handleSiteAccess(request, env) {
  const status = await checkHomeAccess(request, env);
  if (status.blocked) {
    return jsonResponse(
      { ok: false, unlocked: false, blocked: true, error: "当前访问已被限制，仅管理员可解除。" },
      403
    );
  }
  return jsonResponse({ ok: true, unlocked: status.unlocked });
}

async function handleSiteUnlock(request, env) {
  if (!env?.DB || !env?.SESSION_SECRET) {
    return jsonResponse({ error: "服务暂不可用" }, 503);
  }
  await ensureSiteSecurityTables(env);

  // Owner already authenticated via Study session can unlock seamlessly
  const isOwner = isServerConfigured(env) ? Boolean(await checkAuth(request, env)) : false;
  const ip = getClientIp(request);
  if (!isOwner) {
    const existingBl = await isIpBlacklisted(env, ip);
    if (existingBl) {
      return jsonResponse(
        { ok: false, blocked: true, error: "当前访问已被限制，仅管理员可解除。" },
        403
      );
    }
  }

  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const rawKey = typeof parsed.data?.key === "string" ? parsed.data.key.trim() : "";
  if (!rawKey) return jsonResponse({ error: "请输入访问口令" }, 400);
  if (rawKey.length > 128) return jsonResponse({ error: "口令格式无效" }, 400);

  let valid = false;
  const cfg = await env.DB
    .prepare("SELECT key_hash, key_salt, token_version FROM site_access_config WHERE id = 'homepage'")
    .first()
    .catch(() => null);
  if (cfg?.key_hash && cfg?.key_salt) {
    const computed = await derivePasswordHash(rawKey, cfg.key_salt, PBKDF2_ITERATIONS);
    valid = timingSafeEqualString(computed.toLowerCase(), String(cfg.key_hash).toLowerCase());
  } else if (env.HOMEPAGE_ACCESS_KEY) {
    valid = timingSafeEqualString(rawKey, String(env.HOMEPAGE_ACCESS_KEY).trim());
  }

  const ipKey = `site_home:${ip}`;
  const now = Date.now();

  if (!valid) {
    if (isOwner) {
      return jsonResponse({ ok: false, error: "口令不正确" }, 401);
    }
    const afterRow = await env.DB
      .prepare(
        `INSERT INTO login_attempts (ip_key, fail_count, locked_until, updated_at)
         VALUES (?, 1, 0, ?)
         ON CONFLICT(ip_key) DO UPDATE SET
           fail_count = login_attempts.fail_count + 1,
           locked_until = 0,
           updated_at = excluded.updated_at
         RETURNING fail_count`
      )
      .bind(ipKey, now)
      .first();
    const nextCount = Number(afterRow?.fail_count || 1);

    if (nextCount >= HOME_MAX_FAILURES) {
      const ua = String(request.headers.get("user-agent") || "").slice(0, 180);
      const country = String(request.cf?.country || request.headers.get("cf-ipcountry") || "").slice(0, 16);
      const nowIso = new Date().toISOString();
      await env.DB
        .prepare(
          `INSERT INTO site_ip_blacklist (ip, fail_count, reason, user_agent, country, blocked_at)
           VALUES (?, ?, 'homepage_key_failures', ?, ?, ?)
           ON CONFLICT(ip) DO UPDATE SET fail_count = excluded.fail_count, user_agent = excluded.user_agent, country = excluded.country, blocked_at = excluded.blocked_at`
        )
        .bind(ip, nextCount, ua, country, nowIso)
        .run();
      await env.DB.prepare("DELETE FROM login_attempts WHERE ip_key = ?").bind(ipKey).run();
      return jsonResponse(
        { ok: false, blocked: true, error: "连续 2 次验证失败，当前 IP 已被永久封禁，仅管理员可解除。" },
        403
      );
    }

    const remain = Math.max(0, HOME_MAX_FAILURES - nextCount);
    return jsonResponse(
      { ok: false, remaining: remain, error: `口令不正确，剩余 ${remain} 次尝试机会。` },
      401
    );
  }

  await env.DB.prepare("DELETE FROM login_attempts WHERE ip_key = ?").bind(ipKey).run();
  const tokenVer = Math.max(1, Number(cfg?.token_version || 1));
  const isHttps = isRequestHttps(request);
  const crossSubdomain = isCrossSubdomainRequest(request, env);
  const domainAttr = resolveCookieDomainAttr(request, env);
  const { token } = await createSessionToken(`site:home:v${tokenVer}`, env.SESSION_SECRET, HOME_SESSION_SECONDS);
  const baseHomeCookie = buildHomeAccessCookie(token, HOME_SESSION_SECONDS, isHttps, crossSubdomain);
  return jsonResponse(
    { ok: true, unlocked: true },
    200,
    { "Set-Cookie": domainAttr ? `${baseHomeCookie}; ${domainAttr}` : baseHomeCookie }
  );
}

function handleSiteLock(request, env) {
  const isHttps = isRequestHttps(request);
  const crossSubdomain = isCrossSubdomainRequest(request, env);
  const domainAttr = resolveCookieDomainAttr(request, env);
  const headers = new Headers(
    securityHeaders({
      "Content-Type": "application/json; charset=utf-8"
    })
  );
  headers.append("Set-Cookie", buildClearHomeAccessCookie(isHttps, crossSubdomain));
  if (domainAttr) {
    headers.append("Set-Cookie", `${buildClearHomeAccessCookie(isHttps, crossSubdomain)}; ${domainAttr}`);
  }
  return new Response(JSON.stringify({ ok: true, unlocked: false }), { status: 200, headers });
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
    // Single atomic SQL upsert + expired-lock reset defeats concurrent brute-force race conditions!
    const lockUntilCandidate = now + LOCK_DURATION_MS;
    const afterRow = await env.DB
      .prepare(
        `INSERT INTO login_attempts (ip_key, fail_count, locked_until, updated_at)
         VALUES (?, 1, 0, ?)
         ON CONFLICT(ip_key) DO UPDATE SET
           fail_count = CASE
             WHEN login_attempts.locked_until > 0 AND login_attempts.locked_until <= ? THEN 1
             ELSE login_attempts.fail_count + 1
           END,
           locked_until = CASE
             WHEN (CASE WHEN login_attempts.locked_until > 0 AND login_attempts.locked_until <= ? THEN 1 ELSE login_attempts.fail_count + 1 END) >= ? THEN ?
             WHEN login_attempts.locked_until > 0 AND login_attempts.locked_until <= ? THEN 0
             ELSE login_attempts.locked_until
           END,
           updated_at = excluded.updated_at
         RETURNING fail_count, locked_until`
      )
      .bind(ipKey, now, now, now, MAX_LOGIN_FAILURES, lockUntilCandidate, now)
      .first();
    const nextCount = Number(afterRow?.fail_count || 1);
    const lockedUntil = Number(afterRow?.locked_until || 0) > now ? Number(afterRow.locked_until) : 0;

    const remainingTries = Math.max(0, MAX_LOGIN_FAILURES - nextCount);
    const message = lockedUntil
      ? "连续输错次数过多，已安全锁定 15 分钟。"
      : `用户名或密码不正确（当前还可尝试 ${remainingTries} 次）。`;

    return jsonResponse({ error: message }, lockedUntil ? 429 : 401);
  }

  await env.DB.prepare("DELETE FROM login_attempts WHERE ip_key = ?").bind(ipKey).run();

  const ttl = remember ? REMEMBER_SESSION_SECONDS : SHORT_SESSION_SECONDS;
  const { token, expiresAt } = await createSessionToken(env.JOURNAL_USERNAME.trim(), env.SESSION_SECRET, ttl);
  const cookie = buildScopedSessionCookie(request, env, token, ttl);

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

async function ensureExtendedTables(db) {
  if (!db || extendedSchemaByDb.has(db)) return;
  try {
    await d1BatchSql(db, [
      `CREATE TABLE IF NOT EXISTS annotations (
        id TEXT PRIMARY KEY,
        entry_id TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      "CREATE INDEX IF NOT EXISTS idx_annotations_entry ON annotations(entry_id, created_at)",
      "CREATE INDEX IF NOT EXISTS idx_insights_source_entry ON insights(source_entry_id)",
      `CREATE TABLE IF NOT EXISTS time_capsules (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL,
        unlock_date TEXT NOT NULL,
        sealed_at TEXT NOT NULL,
        opened_at TEXT DEFAULT NULL,
        created_at TEXT NOT NULL
      )`,
      "CREATE INDEX IF NOT EXISTS idx_capsules_unlock ON time_capsules(unlock_date ASC)"
    ]);
    extendedSchemaByDb.add(db);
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

let diarySchemaReady = false;

const VALID_DIARY_PAPERS = new Set(["xuan", "lined", "grid"]);
const VALID_MOOD_COLORS = new Set(["tianqing", "ehuang", "nuanzhe", "songyan", "muhui", "jianghong"]);
const MOOD_COLOR_DEFAULTS = {
  tianqing: "澄明",
  ehuang: "明朗",
  nuanzhe: "踏实",
  songyan: "沉静",
  muhui: "微倦",
  jianghong: "炽热"
};

async function ensureDiaryTable(db) {
  if (!db || diarySchemaByDb.has(db)) return;
  try {
    await d1BatchSql(db, [
      `CREATE TABLE IF NOT EXISTS diaries (
        id TEXT PRIMARY KEY,
        diary_date TEXT NOT NULL,
        title TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL DEFAULT '',
        paper_style TEXT NOT NULL DEFAULT 'xuan',
        mood_color TEXT NOT NULL DEFAULT 'tianqing',
        mood_label TEXT NOT NULL DEFAULT '澄明',
        weather TEXT NOT NULL DEFAULT '',
        location TEXT NOT NULL DEFAULT '',
        bgm TEXT NOT NULL DEFAULT '',
        tags_json TEXT NOT NULL DEFAULT '[]',
        photos_json TEXT NOT NULL DEFAULT '[]',
        is_three_line INTEGER NOT NULL DEFAULT 0,
        is_starred INTEGER NOT NULL DEFAULT 0,
        is_locked INTEGER NOT NULL DEFAULT 0,
        encrypted_json TEXT DEFAULT NULL,
        word_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      "CREATE INDEX IF NOT EXISTS idx_diaries_date ON diaries(diary_date DESC, created_at DESC)",
      "CREATE INDEX IF NOT EXISTS idx_diaries_mood ON diaries(mood_color)"
    ]);
    diarySchemaByDb.add(db);
  } catch (err) {
    console.error("[ensureDiaryTable]", err);
  }
}

async function ensureResumeWorkspaceTable(db) {
  if (!db || resumeSchemaByDb.has(db)) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS resume_workspaces (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    )
    .run();
  resumeSchemaByDb.add(db);
}

const VALID_READER_FORMATS = new Set(["epub", "pdf", "mobi", "azw3", "kf8", "fb2", "cbz", "txt", "md"]);
const VALID_READER_COLORS = new Set(["cinnabar", "amber", "indigo", "pine"]);
const VALID_READER_STYLES = new Set(["highlight", "squiggly", "underline"]);
const VALID_READER_STATUSES = new Set(["want", "reading", "finished"]);

async function ensureReaderTables(db) {
  if (!db || readerSchemaByDb.has(db)) return;
  await d1BatchSql(db, [
    `CREATE TABLE IF NOT EXISTS reader_books (
      book_key TEXT PRIMARY KEY,
      book_title TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '经典阅读',
      format TEXT NOT NULL DEFAULT 'epub',
      file_name TEXT NOT NULL DEFAULT '',
      file_size INTEGER NOT NULL DEFAULT 0,
      cover_data_url TEXT DEFAULT NULL,
      locator_json TEXT DEFAULT NULL,
      progress_pct REAL NOT NULL DEFAULT 0,
      reading_seconds INTEGER NOT NULL DEFAULT 0,
      bookmarks_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'reading',
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS reader_highlights (
      id TEXT PRIMARY KEY,
      book_key TEXT NOT NULL,
      locator TEXT NOT NULL,
      chapter TEXT NOT NULL DEFAULT '',
      page_label TEXT NOT NULL DEFAULT '',
      quote TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT 'amber',
      style TEXT NOT NULL DEFAULT 'highlight',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    "CREATE INDEX IF NOT EXISTS idx_reader_highlights_book ON reader_highlights(book_key, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_reader_books_updated ON reader_books(updated_at DESC)"
  ]);
  readerSchemaByDb.add(db);
}

function sanitizeReaderCoverDataUrl(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 280000) return null;
  if (!/^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) return null;
  return trimmed;
}

function sanitizeReaderBookmarks(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list.slice(0, 120)) {
    if (!item || typeof item !== "object") continue;
    const locator = sanitizeString(item.locator || "", 500);
    if (!locator) continue;
    out.push({
      id: sanitizeString(item.id || generateId("bm"), 64) || generateId("bm"),
      locator,
      chapter: sanitizeString(item.chapter || "", 180),
      pageLabel: sanitizeString(item.pageLabel || "", 60),
      excerpt: sanitizeString(item.excerpt || "", 260),
      createdAt: sanitizeString(item.createdAt || new Date().toISOString(), 40)
    });
  }
  return out;
}

function sanitizeReaderLocator(loc) {
  if (!loc || typeof loc !== "object") return null;
  const cfi = sanitizeString(loc.cfi || "", 500);
  const fraction = Number.isFinite(Number(loc.fraction))
    ? Math.max(0, Math.min(1, Number(loc.fraction)))
    : null;
  const pageIndex = Number.isFinite(Number(loc.pageIndex))
    ? Math.max(0, Math.floor(Number(loc.pageIndex)))
    : null;
  const chapterLabel = sanitizeString(loc.chapterLabel || "", 180);
  const pageLabel = sanitizeString(loc.pageLabel || "", 60);
  if (!cfi && fraction === null && pageIndex === null) return null;
  return { cfi, fraction, pageIndex, chapterLabel, pageLabel };
}

function hydrateReaderBook(row) {
  let locator = null;
  let bookmarks = [];
  try {
    locator = row.locator_json ? JSON.parse(row.locator_json) : null;
  } catch {
    locator = null;
  }
  try {
    const parsed = row.bookmarks_json ? JSON.parse(row.bookmarks_json) : [];
    bookmarks = Array.isArray(parsed) ? parsed : [];
  } catch {
    bookmarks = [];
  }
  return {
    bookKey: row.book_key,
    bookTitle: row.book_title,
    author: row.author || "",
    category: row.category || "经典阅读",
    format: VALID_READER_FORMATS.has(row.format) ? row.format : "epub",
    fileName: row.file_name || "",
    fileSize: Number(row.file_size) || 0,
    coverDataUrl: row.cover_data_url || null,
    locator,
    progressPct: Math.max(0, Math.min(100, Number(row.progress_pct) || 0)),
    readingSeconds: Math.max(0, Math.floor(Number(row.reading_seconds) || 0)),
    bookmarks,
    status: VALID_READER_STATUSES.has(row.status) ? row.status : "reading",
    updatedAt: row.updated_at
  };
}

function hydrateReaderHighlight(row) {
  return {
    id: row.id,
    bookKey: row.book_key,
    locator: row.locator,
    chapter: row.chapter || "",
    pageLabel: row.page_label || "",
    quote: row.quote || "",
    note: row.note || "",
    color: VALID_READER_COLORS.has(row.color) ? row.color : "amber",
    style: VALID_READER_STYLES.has(row.style) ? row.style : "highlight",
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function handleGetReaderState(env) {
  await ensureReaderTables(env.DB);
  const [booksRes, highlightsRes, driveBooksMap] = await Promise.all([
    env.DB.prepare("SELECT * FROM reader_books ORDER BY updated_at DESC").all(),
    env.DB.prepare("SELECT * FROM reader_highlights ORDER BY created_at DESC").all(),
    getDriveBookMap(env.DB).catch(() => new Map())
  ]);
  return jsonResponse({
    books: (booksRes.results || []).map((row) => {
      const hydrated = hydrateReaderBook(row);
      const driveInfo = driveBooksMap.get(hydrated.bookKey);
      return {
        ...hydrated,
        driveFileId: driveInfo?.driveFileId || null,
        driveSyncedAt: driveInfo?.syncedAt || null
      };
    }),
    highlights: (highlightsRes.results || []).map(hydrateReaderHighlight)
  });
}

async function handleUpsertReaderBook(request, env, rawBookKey) {
  await ensureReaderTables(env.DB);
  const bookKey = sanitizeString(rawBookKey || "", 180);
  if (!bookKey) return jsonResponse({ error: "书籍标识不能为空" }, 400);

  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const body = parsed.data || {};

  const existingRow = await env.DB
    .prepare(
      `SELECT book_key, book_title, author, category, format, file_name, file_size,
              locator_json, progress_pct, reading_seconds, bookmarks_json, status, updated_at
       FROM reader_books WHERE book_key = ?`
    )
    .bind(bookKey)
    .first();
  const current = existingRow ? hydrateReaderBook(existingRow) : null;

  const bookTitle =
    body.bookTitle !== undefined
      ? sanitizeString(body.bookTitle, 200)
      : current?.bookTitle || bookKey;
  if (!bookTitle) return jsonResponse({ error: "书名不能为空" }, 400);

  const author =
    body.author !== undefined ? sanitizeString(body.author, 160) : current?.author || "";
  const category =
    body.category !== undefined
      ? sanitizeString(body.category, 60) || "经典阅读"
      : current?.category || "经典阅读";
  const format =
    body.format !== undefined && VALID_READER_FORMATS.has(String(body.format).toLowerCase())
      ? String(body.format).toLowerCase()
      : current?.format || "epub";
  const fileName =
    body.fileName !== undefined ? sanitizeString(body.fileName, 240) : current?.fileName || "";
  const fileSize =
    body.fileSize !== undefined
      ? Math.max(0, Math.floor(Number(body.fileSize) || 0))
      : current?.fileSize || 0;
  const coverProvided = body.coverDataUrl !== undefined;
  const coverExplicitNull = body.coverDataUrl === null;
  const sanitizedCover = coverProvided && !coverExplicitNull ? sanitizeReaderCoverDataUrl(body.coverDataUrl) : null;
  const locator =
    body.locator !== undefined
      ? sanitizeReaderLocator(body.locator)
      : current?.locator ?? null;
  const progressPct =
    body.progressPct !== undefined
      ? Math.round(Math.max(0, Math.min(100, Number(body.progressPct) || 0)) * 10) / 10
      : current?.progressPct || 0;
  const readingSeconds =
    body.readingSeconds !== undefined
      ? Math.max(current?.readingSeconds || 0, Math.floor(Number(body.readingSeconds) || 0))
      : current?.readingSeconds || 0;
  const bookmarks =
    body.bookmarks !== undefined
      ? sanitizeReaderBookmarks(body.bookmarks)
      : current?.bookmarks || [];
  let status =
    body.status !== undefined && VALID_READER_STATUSES.has(body.status)
      ? body.status
      : current?.status || "reading";
  if (progressPct >= 99) status = "finished";

  const now = new Date().toISOString();
  // Avoid reading/rewriting 280 KB cover_data_url on every page-turn PUT when coverDataUrl is omitted!
  const coverUpdateExpr = coverExplicitNull
    ? "NULL"
    : sanitizedCover
      ? "excluded.cover_data_url"
      : "reader_books.cover_data_url";
  await env.DB
    .prepare(
      `INSERT INTO reader_books
       (book_key, book_title, author, category, format, file_name, file_size, cover_data_url,
        locator_json, progress_pct, reading_seconds, bookmarks_json, status, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(book_key) DO UPDATE SET
        book_title = excluded.book_title,
        author = excluded.author,
        category = excluded.category,
        format = excluded.format,
        file_name = excluded.file_name,
        file_size = excluded.file_size,
        cover_data_url = ${coverUpdateExpr},
        locator_json = excluded.locator_json,
        progress_pct = excluded.progress_pct,
        reading_seconds = excluded.reading_seconds,
        bookmarks_json = excluded.bookmarks_json,
        status = excluded.status,
        updated_at = excluded.updated_at`
    )
    .bind(
      bookKey,
      bookTitle,
      author,
      category,
      format,
      fileName,
      fileSize,
      sanitizedCover,
      locator ? JSON.stringify(locator) : null,
      progressPct,
      readingSeconds,
      JSON.stringify(bookmarks),
      status,
      now
    )
    .run();

  // Avoid echoing 280 KB coverDataUrl on every page-turn PUT when cover wasn't modified!
  const responseBook = {
    bookKey,
    bookTitle,
    author,
    category,
    format,
    fileName,
    fileSize,
    ...(coverProvided ? { coverDataUrl: coverExplicitNull ? null : sanitizedCover } : {}),
    locator,
    progressPct,
    readingSeconds,
    bookmarks,
    status,
    updatedAt: now
  };
  return jsonResponse({ ok: true, book: responseBook });
}

async function handleDeleteReaderBook(request, env, rawBookKey) {
  await ensureReaderTables(env.DB);
  const bookKey = sanitizeString(rawBookKey || "", 180);
  if (!bookKey) return jsonResponse({ error: "书籍标识不能为空" }, 400);
  const url = new URL(request.url);
  await env.DB.prepare("DELETE FROM reader_books WHERE book_key = ?").bind(bookKey).run();
  if (url.searchParams.get("withHighlights") === "1") {
    await env.DB.prepare("DELETE FROM reader_highlights WHERE book_key = ?").bind(bookKey).run();
  }
  // Clean up orphaned Google Drive file mappings so re-importing never collides with stale Drive IDs
  try {
    await env.DB
      .prepare("DELETE FROM google_drive_map WHERE entity_key IN (?, ?)")
      .bind(`book:${bookKey}`, `booknote:${bookKey}`)
      .run();
  } catch {}
  return jsonResponse({ ok: true, bookKey });
}

async function handleCreateReaderHighlight(request, env) {
  await ensureReaderTables(env.DB);
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const body = parsed.data || {};

  const bookKey = sanitizeString(body.bookKey || "", 180);
  const locator = sanitizeString(body.locator || "", 500);
  const quote = sanitizeString(body.quote || "", 4000);
  if (!bookKey || !locator || !quote) {
    return jsonResponse({ error: "划线缺少必要字段（书籍、定位或摘录内容）" }, 400);
  }

  const id = body.id ? sanitizeString(body.id, 80) : generateId("rhl");
  const chapter = sanitizeString(body.chapter || "", 180);
  const pageLabel = sanitizeString(body.pageLabel || "", 60);
  const note = sanitizeString(body.note || "", 4000);
  const color = VALID_READER_COLORS.has(body.color) ? body.color : "amber";
  const style = VALID_READER_STYLES.has(body.style) ? body.style : "highlight";
  const now = new Date().toISOString();

  const existing = await env.DB
    .prepare("SELECT id FROM reader_highlights WHERE id = ?")
    .bind(id)
    .first();

  if (existing) {
    await env.DB
      .prepare(
        `UPDATE reader_highlights
         SET locator = ?, chapter = ?, page_label = ?, quote = ?, note = ?, color = ?, style = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(locator, chapter, pageLabel, quote, note, color, style, now, id)
      .run();
  } else {
    await env.DB
      .prepare(
        `INSERT INTO reader_highlights
         (id, book_key, locator, chapter, page_label, quote, note, color, style, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(id, bookKey, locator, chapter, pageLabel, quote, note, color, style, now, now)
      .run();
  }

  const saved = await env.DB
    .prepare("SELECT * FROM reader_highlights WHERE id = ?")
    .bind(id)
    .first();
  return jsonResponse({ ok: true, highlight: hydrateReaderHighlight(saved) }, existing ? 200 : 201);
}

async function handleUpdateReaderHighlight(request, env, rawId) {
  await ensureReaderTables(env.DB);
  const id = sanitizeString(rawId || "", 80);
  const existing = await env.DB
    .prepare("SELECT * FROM reader_highlights WHERE id = ?")
    .bind(id)
    .first();
  if (!existing) return jsonResponse({ error: "未找到该条划线笔记" }, 404);

  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const body = parsed.data || {};
  const current = hydrateReaderHighlight(existing);

  const note = body.note !== undefined ? sanitizeString(body.note, 4000) : current.note;
  const color = body.color !== undefined && VALID_READER_COLORS.has(body.color) ? body.color : current.color;
  const style = body.style !== undefined && VALID_READER_STYLES.has(body.style) ? body.style : current.style;
  const chapter = body.chapter !== undefined ? sanitizeString(body.chapter, 180) : current.chapter;
  const pageLabel = body.pageLabel !== undefined ? sanitizeString(body.pageLabel, 60) : current.pageLabel;
  const now = new Date().toISOString();

  await env.DB
    .prepare(
      `UPDATE reader_highlights
       SET chapter = ?, page_label = ?, note = ?, color = ?, style = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(chapter, pageLabel, note, color, style, now, id)
    .run();

  const saved = await env.DB
    .prepare("SELECT * FROM reader_highlights WHERE id = ?")
    .bind(id)
    .first();
  return jsonResponse({ ok: true, highlight: hydrateReaderHighlight(saved) });
}

async function handleDeleteReaderHighlight(env, rawId) {
  await ensureReaderTables(env.DB);
  const id = sanitizeString(rawId || "", 80);
  const deleted = await env.DB
    .prepare("DELETE FROM reader_highlights WHERE id = ? RETURNING book_key")
    .bind(id)
    .first()
    .catch(() => null);
  return { resp: jsonResponse({ ok: true, id }), bookKey: deleted?.book_key || "" };
}

async function handleGetResumeWorkspace(env) {
  await ensureResumeWorkspaceTable(env.DB);
  const row = await env.DB
    .prepare("SELECT payload_json, updated_at FROM resume_workspaces WHERE id = 'default'")
    .first();
  if (!row || !row.payload_json) {
    return jsonResponse({ workspace: null, updatedAt: null });
  }
  try {
    const workspace = JSON.parse(row.payload_json);
    return jsonResponse({ workspace, updatedAt: row.updated_at || null });
  } catch {
    return jsonResponse({ workspace: null, updatedAt: null });
  }
}

async function handleSaveResumeWorkspace(request, env) {
  await ensureResumeWorkspaceTable(env.DB);
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);

  const data = parsed.data;
  if (
    !data ||
    typeof data !== "object" ||
    !data.masterLibrary ||
    typeof data.masterLibrary !== "object" ||
    !Array.isArray(data.versions) ||
    data.versions.length === 0 ||
    typeof data.activeVersionId !== "string"
  ) {
    return jsonResponse({ error: "简历工作区数据格式无效，至少需包含履历库与 1 个投递版本。" }, 400);
  }

  const now = new Date().toISOString();
  const payload = {
    schemaVersion: 1,
    masterLibrary: data.masterLibrary,
    versions: data.versions,
    activeVersionId: data.activeVersionId,
    ...(Array.isArray(data.snapshots) ? { snapshots: data.snapshots.slice(0, 25) } : {}),
    ...(Array.isArray(data.applications) ? { applications: data.applications.slice(0, 120) } : {}),
    updatedAt: now
  };
  const serialized = JSON.stringify(payload);
  if (serialized.length > 2000000) {
    return jsonResponse({ error: "简历工作区体积超过云端单条上限（2.0MB），请先压缩证件照或精简历史快照后重试。" }, 413);
  }

  await env.DB
    .prepare(
      `INSERT INTO resume_workspaces (id, payload_json, updated_at)
       VALUES ('default', ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`
    )
    .bind(serialized, now)
    .run();

  return jsonResponse({ ok: true, updatedAt: now });
}

function sanitizeDiaryPhotos(photos) {
  if (!Array.isArray(photos)) return [];
  const out = [];
  for (const p of photos.slice(0, STUDY_CONSTRAINTS.MAX_DIARY_PHOTOS)) {
    if (!p || typeof p !== "object") continue;
    const dataUrl = typeof p.dataUrl === "string" ? p.dataUrl.trim() : "";
    if (!dataUrl || dataUrl.length > STUDY_CONSTRAINTS.MAX_DIARY_PHOTO_CHARS) continue;
    // Strictly forbid image/svg+xml to prevent stored XSS payloads!
    if (!/^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) continue;
    const rawAngle = Number(p.angle);
    const angle = Number.isFinite(rawAngle) ? Math.max(-4.5, Math.min(4.5, Math.round(rawAngle * 10) / 10)) : 0;
    out.push({
      id: sanitizeString(p.id || generateId("ph"), 64) || generateId("ph"),
      dataUrl,
      caption: sanitizeString(p.caption || "", 120),
      angle
    });
  }
  return out;
}

function sanitizeEncryptedBlob(blob) {
  if (!blob || typeof blob !== "object") return null;
  const salt = sanitizeString(blob.salt || "", 128);
  const iv = sanitizeString(blob.iv || "", 64);
  const ct = typeof blob.ct === "string" ? blob.ct.trim() : "";
  if (!salt || !iv || !ct || ct.length > 1800000) return null;
  return { v: 1, salt, iv, ct };
}

function countPlainDiaryWords(title, content) {
  const combined = `${title || ""} ${content || ""}`.replace(/\s+/g, "");
  return combined.length;
}

function hydrateDiary(row) {
  const isLocked = Boolean(row.is_locked);
  return {
    id: row.id,
    diaryDate: row.diary_date,
    title: isLocked ? "" : row.title || "",
    content: isLocked ? "" : row.content || "",
    paperStyle: VALID_DIARY_PAPERS.has(row.paper_style) ? row.paper_style : "xuan",
    moodColor: VALID_MOOD_COLORS.has(row.mood_color) ? row.mood_color : "tianqing",
    moodLabel: row.mood_label || MOOD_COLOR_DEFAULTS[row.mood_color] || "澄明",
    weather: isLocked ? "" : row.weather || "",
    location: isLocked ? "" : row.location || "",
    bgm: isLocked ? "" : row.bgm || "",
    tags: isLocked ? [] : parseJsonSafe(row.tags_json, []),
    photos: isLocked ? [] : parseJsonSafe(row.photos_json, []),
    isThreeLine: Boolean(row.is_three_line),
    isStarred: Boolean(row.is_starred),
    isLocked,
    encryptedBlob: isLocked ? parseJsonSafe(row.encrypted_json, null) : null,
    wordCount: Number(row.word_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function handleCreateDiary(request, env) {
  await ensureDiaryTable(env.DB);
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const b = parsed.data || {};
  const diaryDate = isValidDateString(b.diaryDate) ? b.diaryDate : getBeijingToday();
  const paperStyle = VALID_DIARY_PAPERS.has(b.paperStyle) ? b.paperStyle : "xuan";
  const moodColor = VALID_MOOD_COLORS.has(b.moodColor) ? b.moodColor : "tianqing";
  const moodLabel = sanitizeString(b.moodLabel || MOOD_COLOR_DEFAULTS[moodColor] || "澄明", 20);
  const isThreeLine = b.isThreeLine ? 1 : 0;
  const isStarred = b.isStarred ? 1 : 0;
  const isLocked = b.isLocked ? 1 : 0;

  let title = "";
  let content = "";
  let weather = "";
  let location = "";
  let bgm = "";
  let tags = [];
  let photos = [];
  let encryptedBlob = null;
  let wordCount = 0;

  if (isLocked) {
    encryptedBlob = sanitizeEncryptedBlob(b.encryptedBlob);
    if (!encryptedBlob) {
      return jsonResponse({ error: "加锁日记缺少有效的端到端密文载荷。" }, 400);
    }
    wordCount = Math.max(0, Math.min(500000, Number(b.wordCount) || 0));
  } else {
    title = sanitizeString(b.title || "", 200);
    content = typeof b.content === "string" ? b.content.slice(0, 120000) : "";
    weather = sanitizeString(b.weather || "", 60);
    location = sanitizeString(b.location || "", 80);
    bgm = sanitizeString(b.bgm || "", 120);
    tags = sanitizeTags(b.tags);
    photos = sanitizeDiaryPhotos(b.photos);
    if (!title && !content.trim() && !photos.length) {
      return jsonResponse({ error: "请先写下几行日记或贴上一张照片再保存。" }, 400);
    }
    wordCount = countPlainDiaryWords(title, content);
  }

  const id = generateId("dry");
  const now = new Date().toISOString();
  await env.DB
    .prepare(
      `INSERT INTO diaries
       (id, diary_date, title, content, paper_style, mood_color, mood_label, weather, location, bgm,
        tags_json, photos_json, is_three_line, is_starred, is_locked, encrypted_json, word_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      diaryDate,
      title,
      content,
      paperStyle,
      moodColor,
      moodLabel,
      weather,
      location,
      bgm,
      JSON.stringify(tags),
      JSON.stringify(photos),
      isThreeLine,
      isStarred,
      isLocked,
      encryptedBlob ? JSON.stringify(encryptedBlob) : null,
      wordCount,
      now,
      now
    )
    .run();

  const row = await env.DB.prepare("SELECT * FROM diaries WHERE id = ?").bind(id).first();
  return jsonResponse({ diary: hydrateDiary(row) }, 201);
}

async function handleUpdateDiary(request, env, diaryId) {
  await ensureDiaryTable(env.DB);
  const existing = await env.DB.prepare("SELECT * FROM diaries WHERE id = ?").bind(diaryId).first();
  if (!existing) return jsonResponse({ error: "日记记录不存在" }, 404);

  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const b = parsed.data || {};

  const diaryDate = isValidDateString(b.diaryDate) ? b.diaryDate : existing.diary_date;
  const paperStyle = VALID_DIARY_PAPERS.has(b.paperStyle) ? b.paperStyle : existing.paper_style;
  const moodColor = VALID_MOOD_COLORS.has(b.moodColor) ? b.moodColor : existing.mood_color;
  const moodLabel = b.moodLabel !== undefined
    ? sanitizeString(b.moodLabel || MOOD_COLOR_DEFAULTS[moodColor] || "澄明", 20)
    : existing.mood_label;
  const isThreeLine = b.isThreeLine !== undefined ? (b.isThreeLine ? 1 : 0) : existing.is_three_line;
  const isStarred = b.isStarred !== undefined ? (b.isStarred ? 1 : 0) : existing.is_starred;
  const isLocked = b.isLocked !== undefined ? (b.isLocked ? 1 : 0) : existing.is_locked;

  let title = existing.title;
  let content = existing.content;
  let weather = existing.weather;
  let location = existing.location;
  let bgm = existing.bgm;
  let tagsJson = existing.tags_json;
  let photosJson = existing.photos_json;
  let encryptedJson = existing.encrypted_json;
  let wordCount = Number(existing.word_count || 0);

  if (isLocked) {
    const nextBlob = b.encryptedBlob !== undefined ? sanitizeEncryptedBlob(b.encryptedBlob) : parseJsonSafe(existing.encrypted_json, null);
    if (!nextBlob) return jsonResponse({ error: "加锁日记缺少有效的端到端密文载荷。" }, 400);
    // Wipe plaintext fields on lock
    title = "";
    content = "";
    weather = "";
    location = "";
    bgm = "";
    tagsJson = "[]";
    photosJson = "[]";
    encryptedJson = JSON.stringify(nextBlob);
    if (b.wordCount !== undefined) {
      wordCount = Math.max(0, Math.min(500000, Number(b.wordCount) || 0));
    }
  } else {
    // Guard against accidental E2EE ciphertext wipe if a partial PUT sends { isLocked: false } without decrypted plaintext!
    if (Boolean(existing.is_locked) && b.title === undefined && b.content === undefined && b.photos === undefined) {
      return jsonResponse({ error: "解除火漆加密时必须提供已解密的日记内容，防止密文被意外清空。" }, 400);
    }
    title = b.title !== undefined ? sanitizeString(b.title, 200) : existing.title;
    content = b.content !== undefined && typeof b.content === "string" ? b.content.slice(0, 120000) : existing.content;
    weather = b.weather !== undefined ? sanitizeString(b.weather, 60) : existing.weather;
    location = b.location !== undefined ? sanitizeString(b.location, 80) : existing.location;
    bgm = b.bgm !== undefined ? sanitizeString(b.bgm, 120) : existing.bgm;
    tagsJson = b.tags !== undefined ? JSON.stringify(sanitizeTags(b.tags)) : existing.tags_json;
    photosJson = b.photos !== undefined ? JSON.stringify(sanitizeDiaryPhotos(b.photos)) : existing.photos_json;
    encryptedJson = null;
    wordCount = countPlainDiaryWords(title, content);
  }

  const now = new Date().toISOString();
  await env.DB
    .prepare(
      `UPDATE diaries
       SET diary_date = ?, title = ?, content = ?, paper_style = ?, mood_color = ?, mood_label = ?,
           weather = ?, location = ?, bgm = ?, tags_json = ?, photos_json = ?,
           is_three_line = ?, is_starred = ?, is_locked = ?, encrypted_json = ?, word_count = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      diaryDate,
      title,
      content,
      paperStyle,
      moodColor,
      moodLabel,
      weather,
      location,
      bgm,
      tagsJson,
      photosJson,
      isThreeLine,
      isStarred,
      isLocked,
      encryptedJson,
      wordCount,
      now,
      diaryId
    )
    .run();

  const row = await env.DB.prepare("SELECT * FROM diaries WHERE id = ?").bind(diaryId).first();
  return jsonResponse({ diary: hydrateDiary(row) });
}

async function collectBootstrapPayload(env, { slim = false } = {}) {
  await Promise.all([
    ensureSeedHabits(env.DB),
    ensureExtendedTables(env.DB),
    ensureDiaryTable(env.DB),
    ensureExpressionTable(env.DB)
  ]);
  const todayStr = getBeijingToday();
  const diarySql = slim
    ? `SELECT id, diary_date, title, content, paper_style, mood_color, mood_label, weather, location, bgm,
              tags_json, '[]' AS photos_json, is_three_line, is_starred, is_locked, encrypted_json, word_count, created_at, updated_at
       FROM diaries ORDER BY diary_date DESC, created_at DESC`
    : "SELECT * FROM diaries ORDER BY diary_date DESC, created_at DESC";
  const [entriesRes, habitsRes, logsRes, insightsRes, annotationsRes, capsulesRes, diariesRes, preferences, expressionSummary] = await Promise.all([
    env.DB.prepare("SELECT * FROM entries ORDER BY entry_date DESC, updated_at DESC").all(),
    env.DB.prepare("SELECT * FROM habits ORDER BY sort_order ASC, created_at ASC").all(),
    env.DB.prepare("SELECT habit_id, log_date, completed, note, updated_at FROM habit_logs ORDER BY log_date DESC").all(),
    env.DB.prepare("SELECT * FROM insights ORDER BY is_pinned DESC, updated_at DESC").all(),
    env.DB.prepare("SELECT * FROM annotations ORDER BY created_at ASC").all(),
    env.DB.prepare("SELECT * FROM time_capsules ORDER BY unlock_date ASC, created_at DESC").all(),
    env.DB.prepare(diarySql).all(),
    loadPreferences(env.DB),
    getExpressionSummary(env.DB)
  ]);

  return {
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
    diaries: (diariesRes.results || []).map(hydrateDiary),
    preferences,
    expressionSummary,
    serverTime: new Date().toISOString()
  };
}

async function handleBootstrap(request, env, session = null) {
  const slim = request ? new URL(request.url).searchParams.get("slim") === "1" : false;
  const payload = await collectBootstrapPayload(env, { slim });
  let renewedCookie = "";
  let extraAuth = {};
  if (session && request) {
    renewedCookie = await maybeBuildSlidingSessionCookie(request, env, session);
    const expiresAt = renewedCookie
      ? (Math.floor(Date.now() / 1000) + REMEMBER_SESSION_SECONDS) * 1000
      : session.exp * 1000;
    extraAuth = {
      authenticated: true,
      user: { username: session.sub },
      expiresAt
    };
  }
  return jsonResponse(
    { ...extraAuth, ...payload },
    200,
    renewedCookie ? { "Set-Cookie": renewedCookie } : {}
  );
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
    : getBeijingToday();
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

  const entryDate = isValidDateString(body.entryDate) ? body.entryDate : getBeijingToday();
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
  const sourceDate = isValidDateString(body.sourceDate) ? body.sourceDate : getBeijingToday();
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

function sanitizeScholarSeal(raw) {
  if (!raw || typeof raw !== "object") return null;
  const validStyles = new Set(["zhuhong", "baiwen", "vertical", "oval", "custom"]);
  const validInks = new Set(["xiling", "zhusha", "chensha"]);
  const text = String(raw.text || "王振国").replace(/\s+/g, "").slice(0, 6) || "王振国";
  const style = validStyles.has(raw.style) ? raw.style : "zhuhong";
  const ink = validInks.has(raw.ink) ? raw.ink : "xiling";
  const autoSuffix = raw.autoSuffix !== false;
  const enabled = raw.enabled !== false;
  const blendMultiply = raw.blendMultiply !== false;
  let customImage = "";
  if (typeof raw.customImage === "string" && raw.customImage.length <= 160000) {
    if (/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(raw.customImage)) {
      customImage = raw.customImage;
    }
  }
  return { text, style, ink, autoSuffix, enabled, blendMultiply, customImage };
}

async function handleSavePreferences(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const allowedKeys = Object.keys(DEFAULT_PREFERENCES);
  const now = new Date().toISOString();
  const stmts = [];

  for (const key of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(parsed.data, key)) {
      const value = key === "scholarSeal" ? sanitizeScholarSeal(parsed.data[key]) : parsed.data[key];
      stmts.push(
        env.DB
          .prepare(
            `INSERT INTO preferences (key, value_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          )
          .bind(key, JSON.stringify(value), now)
      );
    }
  }
  await d1BatchWrite(env.DB, stmts);
  const preferences = await loadPreferences(env.DB);
  return jsonResponse({ ok: true, preferences });
}

function buildMarkdownExport(entries, habits, habitLogs, insights) {
  const bjStamp = new Date(Date.now() + 8 * 3600 * 1000).toISOString().replace("T", " ").slice(0, 19);
  const lines = [
    "# 每日反思与知识沉淀归档",
    "",
    `> 导出时间：${bjStamp} (北京时间 UTC+8)`,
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
  // Collect directly without serializing & re-parsing JSON (3x lower Worker RAM peak!)
  const payload = await collectBootstrapPayload(env);
  const dateStamp = getBeijingToday();

  if (format === "markdown" || format === "md") {
    let md = buildMarkdownExport(payload.entries, payload.habits, payload.habitLogs, payload.insights);
    if (Array.isArray(payload.diaries) && payload.diaries.length) {
      const dLines = ["", "## 三、自由日记随笔", ""];
      for (const d of payload.diaries) {
        if (d.isLocked) {
          dLines.push(`### ${d.diaryDate} · [私密火漆加密日记]`, "", "> 此篇日记已采用客户端端到端加密，请在书房内解锁查看。", "", "---", "");
          continue;
        }
        dLines.push(`### ${d.diaryDate}${d.title ? ` — ${d.title}` : ""}`);
        const dMeta = [d.moodLabel ? `心境：${d.moodLabel}` : "", d.weather, d.location, d.bgm ? `BGM：${d.bgm}` : ""].filter(Boolean);
        if (dMeta.length) dLines.push(`> ${dMeta.join(" · ")}`, "");
        if (d.content) dLines.push(d.content.trim(), "");
        if (Array.isArray(d.photos) && d.photos.length) {
          dLines.push(`*附拍立得照片 ${d.photos.length} 张*`, "");
        }
        dLines.push("---", "");
      }
      md += "\n" + dLines.join("\n");
    }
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
  const stmts = [];

  if (Array.isArray(data.habits)) {
    for (const h of data.habits.slice(0, 50)) {
      if (!h || !h.id || !h.name) continue;
      stmts.push(
        env.DB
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
      );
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
      stmts.push(
        env.DB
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
      );
      importedEntries++;
    }
  }

  if (Array.isArray(data.habitLogs)) {
    for (const log of data.habitLogs.slice(0, 20000)) {
      if (!log || !log.habitId || !isValidDateString(log.logDate) || !log.completed) continue;
      stmts.push(
        env.DB
          .prepare(
            `INSERT OR REPLACE INTO habit_logs (habit_id, log_date, completed, note, updated_at)
             VALUES (?, ?, 1, ?, ?)`
          )
          .bind(sanitizeString(log.habitId, 80), log.logDate, sanitizeString(log.note || "", 200), log.updatedAt || now)
      );
    }
  }

  if (Array.isArray(data.insights)) {
    for (const ins of data.insights.slice(0, 5000)) {
      if (!ins || !ins.id || (!ins.title && !ins.content)) continue;
      stmts.push(
        env.DB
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
      );
      importedInsights++;
    }
  }

  if (Array.isArray(data.annotations)) {
    await ensureExtendedTables(env.DB);
    for (const ann of data.annotations.slice(0, 10000)) {
      if (!ann || !ann.id || !ann.entryId || !ann.content) continue;
      stmts.push(
        env.DB
          .prepare("INSERT OR REPLACE INTO annotations (id, entry_id, content, created_at) VALUES (?, ?, ?, ?)")
          .bind(sanitizeString(ann.id, 80), sanitizeString(ann.entryId, 80), sanitizeString(ann.content, 2000), ann.createdAt || now)
      );
    }
  }

  if (Array.isArray(data.capsules)) {
    await ensureExtendedTables(env.DB);
    for (const cap of data.capsules.slice(0, 1000)) {
      if (!cap || !cap.id || !cap.body || !isValidDateString(cap.unlockDate)) continue;
      stmts.push(
        env.DB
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
      );
    }
  }

  let importedDiaries = 0;
  if (Array.isArray(data.diaries)) {
    await ensureDiaryTable(env.DB);
    for (const d of data.diaries.slice(0, 5000)) {
      if (!d || !d.id || !isValidDateString(d.diaryDate)) continue;
      const isLocked = d.isLocked ? 1 : 0;
      const encBlob = isLocked ? sanitizeEncryptedBlob(d.encryptedBlob) : null;
      if (isLocked && !encBlob) continue;
      const photos = isLocked ? [] : sanitizeDiaryPhotos(d.photos);
      const title = isLocked ? "" : sanitizeString(d.title || "", 200);
      const content = isLocked ? "" : (typeof d.content === "string" ? d.content.slice(0, 120000) : "");
      const wordCount = isLocked ? Number(d.wordCount || 0) : countPlainDiaryWords(title, content);
      stmts.push(
        env.DB
          .prepare(
            `INSERT OR REPLACE INTO diaries
             (id, diary_date, title, content, paper_style, mood_color, mood_label, weather, location, bgm,
              tags_json, photos_json, is_three_line, is_starred, is_locked, encrypted_json, word_count, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            sanitizeString(d.id, 80),
            d.diaryDate,
            title,
            content,
            VALID_DIARY_PAPERS.has(d.paperStyle) ? d.paperStyle : "xuan",
            VALID_MOOD_COLORS.has(d.moodColor) ? d.moodColor : "tianqing",
            sanitizeString(d.moodLabel || "澄明", 20),
            isLocked ? "" : sanitizeString(d.weather || "", 60),
            isLocked ? "" : sanitizeString(d.location || "", 80),
            isLocked ? "" : sanitizeString(d.bgm || "", 120),
            isLocked ? "[]" : JSON.stringify(sanitizeTags(d.tags)),
            JSON.stringify(photos),
            d.isThreeLine ? 1 : 0,
            d.isStarred ? 1 : 0,
            isLocked,
            encBlob ? JSON.stringify(encBlob) : null,
            wordCount,
            d.createdAt || now,
            d.updatedAt || now
          )
      );
      importedDiaries++;
    }
  }

  await d1BatchWrite(env.DB, stmts, 60);

  return jsonResponse({
    ok: true,
    imported: { entries: importedEntries, insights: importedInsights, habits: importedHabits, diaries: importedDiaries }
  });
}

/* ============================================================================
 * First-Party Privacy-Friendly Homepage Analytics (Cloudflare Edge + D1)
 * ============================================================================ */

const DEFAULT_ANALYTICS_CONFIG = {
  showPublicCounter: true,
  showPublicMap: true,
  trackOrg: true,
  retentionDays: 365
};

const VALID_SITE_EVENT_TYPES = new Set([
  "pub_doi",
  "pub_dataset",
  "pub_copy",
  "email_copy",
  "social_click",
  "feedback_yes",
  "lightbox",
  "lang_switch",
  "theme_toggle",
  "outbound"
]);

const HOMEPAGE_SECTIONS = [
  "about",
  "education",
  "research",
  "news",
  "publications",
  "projects",
  "skills",
  "awards",
  "activities",
  "interests",
  "contact"
];

const BOT_UA_PATTERN =
  /bot\b|crawler|spider|slurp|ahrefs|semrush|mj12bot|dotbot|bytespider|gptbot|claudebot|ccbot|petalbot|yandexbot|baiduspider|sogou|360spider|bingpreview|facebookexternalhit|twitterbot|telegrambot|whatsapp|curl\/|wget\/|python-requests|python-urllib|scrapy|uptime|pingdom|datadog|statuscake|monitor/i;

const ACADEMIC_ORG_PATTERN =
  /university|universit|institute|academy|college|school|cernet|cstnet|edu\b|research|ocean|marine|noaa|nasa|whoi|scripps|geomar|eth\b|max planck|cnrs|ifremer|csiro|fudan|tsinghua|peking|zhejiang|nanjing|shanghai jiao|xiamen|qingdao|cas\b|observatory|laboratory|lab\b|national center|met office|ecmwf|jamstec/i;

const collectRateMap = new Map();

function checkCollectRateLimit(key, limit = 60, windowMs = 60000) {
  const now = Date.now();
  if (collectRateMap.size > 2000) {
    for (const [k, v] of collectRateMap.entries()) {
      if (now - v.start > windowMs) collectRateMap.delete(k);
    }
  }
  const bucket = collectRateMap.get(key);
  if (!bucket || now - bucket.start > windowMs) {
    collectRateMap.set(key, { start: now, count: 1 });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

async function ensureAnalyticsTables(db) {
  if (!db || analyticsSchemaByDb.has(db)) return;
  try {
    await d1BatchSql(db, [
      `CREATE TABLE IF NOT EXISTS site_visits (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        visit_date TEXT NOT NULL,
        visit_hour INTEGER NOT NULL DEFAULT 0,
        visitor_hash TEXT NOT NULL,
        is_new_visitor INTEGER NOT NULL DEFAULT 1,
        path TEXT NOT NULL DEFAULT '/',
        referrer_host TEXT NOT NULL DEFAULT '',
        source_tag TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT 'XX',
        region TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        lat REAL DEFAULT NULL,
        lon REAL DEFAULT NULL,
        timezone TEXT NOT NULL DEFAULT '',
        org TEXT NOT NULL DEFAULT '',
        device TEXT NOT NULL DEFAULT 'desktop',
        os TEXT NOT NULL DEFAULT 'Other',
        browser TEXT NOT NULL DEFAULT 'Other',
        lang TEXT NOT NULL DEFAULT 'en',
        theme TEXT NOT NULL DEFAULT 'light',
        max_section TEXT NOT NULL DEFAULT 'about',
        max_depth INTEGER NOT NULL DEFAULT 10,
        duration_sec INTEGER NOT NULL DEFAULT 0,
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      "CREATE INDEX IF NOT EXISTS idx_site_visits_date ON site_visits(visit_date DESC)",
      "CREATE INDEX IF NOT EXISTS idx_site_visits_session ON site_visits(session_id)",
      "CREATE INDEX IF NOT EXISTS idx_site_visits_visitor ON site_visits(visitor_hash, visit_date)",
      "CREATE INDEX IF NOT EXISTS idx_site_visits_country ON site_visits(country)",
      "CREATE INDEX IF NOT EXISTS idx_site_visits_created ON site_visits(created_at DESC)",
      `CREATE TABLE IF NOT EXISTS site_events (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        event_date TEXT NOT NULL,
        visitor_hash TEXT NOT NULL,
        event_type TEXT NOT NULL,
        target_key TEXT NOT NULL DEFAULT '',
        target_label TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT 'XX',
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`,
      "CREATE INDEX IF NOT EXISTS idx_site_events_date ON site_events(event_date DESC)",
      "CREATE INDEX IF NOT EXISTS idx_site_events_type ON site_events(event_type, target_key)",
      "CREATE INDEX IF NOT EXISTS idx_site_events_session ON site_events(session_id)"
    ]);
    analyticsSchemaByDb.add(db);
  } catch (err) {
    console.error("[ensureAnalyticsTables]", err);
  }
}

async function loadAnalyticsConfig(db) {
  try {
    const row = await db.prepare("SELECT value_json FROM preferences WHERE key = 'siteAnalyticsConfig'").first();
    const parsed = row ? parseJsonSafe(row.value_json, {}) : {};
    return {
      showPublicCounter: parsed.showPublicCounter !== undefined ? Boolean(parsed.showPublicCounter) : DEFAULT_ANALYTICS_CONFIG.showPublicCounter,
      showPublicMap: parsed.showPublicMap !== undefined ? Boolean(parsed.showPublicMap) : DEFAULT_ANALYTICS_CONFIG.showPublicMap,
      trackOrg: parsed.trackOrg !== undefined ? Boolean(parsed.trackOrg) : DEFAULT_ANALYTICS_CONFIG.trackOrg,
      retentionDays: Math.max(30, Math.min(1825, Number(parsed.retentionDays) || DEFAULT_ANALYTICS_CONFIG.retentionDays))
    };
  } catch {
    return { ...DEFAULT_ANALYTICS_CONFIG };
  }
}

function getBeijingDateParts() {
  const shifted = new Date(Date.now() + 8 * 3600 * 1000);
  return {
    date: shifted.toISOString().slice(0, 10),
    hour: shifted.getUTCHours()
  };
}

function shiftBeijingDate(daysAgo) {
  const shifted = new Date(Date.now() + 8 * 3600 * 1000 - daysAgo * 86400 * 1000);
  return shifted.toISOString().slice(0, 10);
}

function parseUserAgent(ua) {
  const s = String(ua || "");
  let device = "desktop";
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(s)) device = "tablet";
  else if (/mobi|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(s)) device = "mobile";

  let os = "Other";
  if (/iphone|ipad|ipod/i.test(s)) os = "iOS";
  else if (/android/i.test(s)) os = "Android";
  else if (/windows/i.test(s)) os = "Windows";
  else if (/mac os x|macintosh/i.test(s)) os = "macOS";
  else if (/linux|x11/i.test(s)) os = "Linux";

  let browser = "Other";
  if (/micromessenger/i.test(s)) browser = "WeChat";
  else if (/edg\//i.test(s)) browser = "Edge";
  else if (/firefox|fxios/i.test(s)) browser = "Firefox";
  else if (/chrome|crios/i.test(s) && !/edg\//i.test(s)) browser = "Chrome";
  else if (/safari/i.test(s) && !/chrome|crios|android/i.test(s)) browser = "Safari";

  return { device, os, browser };
}

function sanitizeReferrerHost(referrer) {
  const raw = sanitizeString(referrer || "", 500);
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (!host || host === "zhenguowang.dpdns.org" || host === "localhost" || host === "127.0.0.1") {
      return "";
    }
    return host.slice(0, 120);
  } catch {
    return "";
  }
}

function sanitizeSourceTag(raw) {
  return sanitizeString(raw || "", 40)
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "");
}

function sanitizeSessionId(raw) {
  return sanitizeString(raw || "", 64).replace(/[^a-zA-Z0-9_-]/g, "");
}

function extractGeoContext(request, env, config) {
  const cf = request.cf || null;
  const isLocal = env.RUNTIME_MODE === "local-sqlite";
  let country = "XX";
  let region = "";
  let city = "";
  let lat = null;
  let lon = null;
  let timezone = "";
  let org = "";

  if (cf && typeof cf === "object") {
    country = sanitizeString(String(cf.country || "XX").toUpperCase(), 8) || "XX";
    region = sanitizeString(String(cf.region || ""), 80);
    city = sanitizeString(String(cf.city || ""), 80);
    const nLat = Number(cf.latitude);
    const nLon = Number(cf.longitude);
    if (Number.isFinite(nLat) && Number.isFinite(nLon) && (nLat !== 0 || nLon !== 0)) {
      lat = Math.round(nLat * 100) / 100;
      lon = Math.round(nLon * 100) / 100;
    }
    timezone = sanitizeString(String(cf.timezone || ""), 60);
    if (config.trackOrg && cf.asOrganization) {
      org = sanitizeString(String(cf.asOrganization), 120);
    }
  } else if (isLocal) {
    // Allow deterministic local testing via headers only in local-sqlite mode
    const hCountry = request.headers.get("x-test-country");
    const hCity = request.headers.get("x-test-city");
    const hOrg = request.headers.get("x-test-org");
    const hLat = request.headers.get("x-test-lat");
    const hLon = request.headers.get("x-test-lon");
    country = sanitizeString((hCountry || "CN").toUpperCase(), 8) || "CN";
    region = sanitizeString(request.headers.get("x-test-region") || "Shanghai", 80);
    city = sanitizeString(hCity || "Shanghai", 80);
    const nLat = hLat !== null ? Number(hLat) : 31.23;
    const nLon = hLon !== null ? Number(hLon) : 121.47;
    if (Number.isFinite(nLat) && Number.isFinite(nLon)) {
      lat = Math.round(nLat * 100) / 100;
      lon = Math.round(nLon * 100) / 100;
    }
    timezone = "Asia/Shanghai";
    org = config.trackOrg ? sanitizeString(hOrg || "Fudan University (Local Dev)", 120) : "";
  }

  return { country, region, city, lat, lon, timezone, org };
}

async function computeVisitorHash(ip, ua, env) {
  const salt = env.SESSION_SECRET || "zhenguo-site-analytics-salt-v1";
  const sig = await signHmac(`${ip}|${String(ua || "").slice(0, 180)}`, salt);
  return bytesToHex(sig).slice(0, 24);
}

async function handleSiteCollect(request, env) {
  await ensureAnalyticsTables(env.DB);
  const ua = request.headers.get("user-agent") || "";
  if (BOT_UA_PATTERN.test(ua)) {
    return jsonResponse({ ok: true, skipped: "bot" }, 202);
  }

  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const body = parsed.data || {};
  const isLocal = env.RUNTIME_MODE === "local-sqlite";
  const forceCollect = isLocal && Boolean(body.forceCollect);

  // Exclude authenticated owner automatically so personal previews never pollute stats
  if (!forceCollect && isServerConfigured(env)) {
    const ownerSession = await checkAuth(request, env);
    if (ownerSession) {
      return jsonResponse({ ok: true, skipped: "owner" }, 202);
    }
  }

  const ip = getClientIp(request);
  const visitorHash = await computeVisitorHash(ip, ua, env);
  if (!checkCollectRateLimit(visitorHash, 90, 60000)) {
    return jsonResponse({ ok: true, skipped: "rate_limited" }, 429);
  }

  const type = sanitizeString(body.type || "pageview", 24);
  const sessionId = sanitizeSessionId(body.sessionId) || generateId("ses");
  const { date: visitDate, hour: visitHour } = getBeijingDateParts();
  const now = new Date().toISOString();
  const config = await loadAnalyticsConfig(env.DB);
  const geo = extractGeoContext(request, env, config);

  if (type === "pageview") {
    const existingSession = await env.DB
      .prepare("SELECT id FROM site_visits WHERE session_id = ? LIMIT 1")
      .bind(sessionId)
      .first();
    if (existingSession) {
      return jsonResponse({ ok: true, deduped: true, sessionId });
    }

    const priorVisitor = await env.DB
      .prepare("SELECT id FROM site_visits WHERE visitor_hash = ? LIMIT 1")
      .bind(visitorHash)
      .first();
    const isNewVisitor = priorVisitor ? 0 : 1;

    const uaInfo = parseUserAgent(ua);
    const pathClean = sanitizeString(body.path || "/", 120) || "/";
    const referrerHost = sanitizeReferrerHost(body.referrer);
    const sourceTag = sanitizeSourceTag(body.sourceTag);
    const lang = body.lang === "zh" ? "zh" : "en";
    const theme = body.theme === "dark" ? "dark" : "light";

    await env.DB
      .prepare(
        `INSERT INTO site_visits
         (id, session_id, visit_date, visit_hour, visitor_hash, is_new_visitor, path, referrer_host, source_tag,
          country, region, city, lat, lon, timezone, org, device, os, browser, lang, theme,
          max_section, max_depth, duration_sec, is_demo, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'about', 10, 0, 0, ?, ?)`
      )
      .bind(
        generateId("vis"),
        sessionId,
        visitDate,
        visitHour,
        visitorHash,
        isNewVisitor,
        pathClean,
        referrerHost,
        sourceTag,
        geo.country,
        geo.region,
        geo.city,
        geo.lat,
        geo.lon,
        geo.timezone,
        geo.org,
        uaInfo.device,
        uaInfo.os,
        uaInfo.browser,
        lang,
        theme,
        now,
        now
      )
      .run();

    return jsonResponse({ ok: true, sessionId, isNewVisitor: Boolean(isNewVisitor) }, 201);
  }

  if (type === "engagement") {
    const existing = await env.DB
      .prepare("SELECT id, max_section, max_depth, duration_sec FROM site_visits WHERE session_id = ? LIMIT 1")
      .bind(sessionId)
      .first();
    if (!existing) return jsonResponse({ ok: true, skipped: "no_session" });

    const reqSection = sanitizeString(body.maxSection || "", 32);
    const oldIdx = HOMEPAGE_SECTIONS.indexOf(existing.max_section || "about");
    const newIdx = HOMEPAGE_SECTIONS.indexOf(reqSection);
    const bestSection = newIdx > oldIdx ? reqSection : existing.max_section || "about";
    const bestDepth = Math.max(Number(existing.max_depth) || 0, Math.max(0, Math.min(100, Math.round(Number(body.maxDepth) || 0))));
    const bestDuration = Math.max(
      Number(existing.duration_sec) || 0,
      Math.max(0, Math.min(7200, Math.round(Number(body.durationSec) || 0)))
    );
    const lang = body.lang === "zh" ? "zh" : body.lang === "en" ? "en" : null;
    const theme = body.theme === "dark" ? "dark" : body.theme === "light" ? "light" : null;

    await env.DB
      .prepare(
        `UPDATE site_visits
         SET max_section = ?, max_depth = ?, duration_sec = ?,
             lang = COALESCE(?, lang), theme = COALESCE(?, theme), updated_at = ?
         WHERE id = ?`
      )
      .bind(bestSection, bestDepth, bestDuration, lang, theme, now, existing.id)
      .run();

    return jsonResponse({ ok: true, updated: true });
  }

  if (type === "event") {
    const eventType = sanitizeString(body.eventType || "", 32);
    if (!VALID_SITE_EVENT_TYPES.has(eventType)) {
      return jsonResponse({ error: "不支持的事件类型" }, 400);
    }
    const targetKey = sanitizeString(body.targetKey || "", 120);
    const targetLabel = sanitizeString(body.targetLabel || targetKey, 160);

    // Deduplicate feedback_yes per session
    if (eventType === "feedback_yes") {
      const dup = await env.DB
        .prepare("SELECT id FROM site_events WHERE session_id = ? AND event_type = 'feedback_yes' LIMIT 1")
        .bind(sessionId)
        .first();
      if (dup) {
        const cntRow = await env.DB
          .prepare("SELECT COUNT(*) as cnt FROM site_events WHERE event_type = 'feedback_yes'")
          .first();
        return jsonResponse({ ok: true, deduped: true, feedbackYes: Number(cntRow?.cnt || 0) });
      }
    }

    await env.DB
      .prepare(
        `INSERT INTO site_events (id, session_id, event_date, visitor_hash, event_type, target_key, target_label, country, is_demo, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .bind(generateId("evt"), sessionId, visitDate, visitorHash, eventType, targetKey, targetLabel, geo.country, now)
      .run();

    if (eventType === "feedback_yes") {
      const cntRow = await env.DB
        .prepare("SELECT COUNT(*) as cnt FROM site_events WHERE event_type = 'feedback_yes'")
        .first();
      return jsonResponse({ ok: true, feedbackYes: Number(cntRow?.cnt || 0) }, 201);
    }

    return jsonResponse({ ok: true }, 201);
  }

  return jsonResponse({ error: "无效的上报类型" }, 400);
}

const SITE_SUMMARY_CACHE_URL = "https://site-summary-edge.internal/v1/summary";

async function purgeSiteSummaryCache() {
  try {
    const edgeCache = typeof caches !== "undefined" && caches?.default ? caches.default : null;
    if (edgeCache) await edgeCache.delete(new Request(SITE_SUMMARY_CACHE_URL, { method: "GET" }));
  } catch {}
}

async function handleSiteSummary(env, ctx = null) {
  const edgeCache = typeof caches !== "undefined" && caches?.default ? caches.default : null;
  const cacheReq = new Request(SITE_SUMMARY_CACHE_URL, { method: "GET" });
  if (edgeCache) {
    try {
      const hit = await edgeCache.match(cacheReq);
      if (hit) return new Response(hit.body, { status: hit.status, headers: new Headers(hit.headers) });
    } catch {}
  }

  await ensureAnalyticsTables(env.DB);
  const config = await loadAnalyticsConfig(env.DB);
  const { date: today } = getBeijingDateParts();

  const [totalsRow, todayRow, countriesRow, citiesRow, feedbackRow, pointsRes] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) as pv, COUNT(DISTINCT visitor_hash) as uv FROM site_visits").first(),
    env.DB.prepare("SELECT COUNT(*) as pv FROM site_visits WHERE visit_date = ?").bind(today).first(),
    env.DB.prepare("SELECT COUNT(DISTINCT country) as cnt FROM site_visits WHERE country != '' AND country != 'XX'").first(),
    env.DB.prepare("SELECT COUNT(DISTINCT city || '|' || country) as cnt FROM site_visits WHERE city != ''").first(),
    env.DB.prepare("SELECT COUNT(*) as cnt FROM site_events WHERE event_type = 'feedback_yes'").first(),
    config.showPublicMap
      ? env.DB
          .prepare(
            `SELECT country, city, ROUND(AVG(lat), 2) as lat, ROUND(AVG(lon), 2) as lon, COUNT(*) as visits
             FROM site_visits
             WHERE lat IS NOT NULL AND lon IS NOT NULL
             GROUP BY country, city
             ORDER BY visits DESC
             LIMIT 120`
          )
          .all()
      : Promise.resolve({ results: [] })
  ]);

  const resp = jsonResponse(
    {
      config: {
        showPublicCounter: config.showPublicCounter,
        showPublicMap: config.showPublicMap
      },
      totals: {
        pv: Number(totalsRow?.pv || 0),
        uv: Number(totalsRow?.uv || 0),
        todayPv: Number(todayRow?.pv || 0),
        countriesCount: Number(countriesRow?.cnt || 0),
        citiesCount: Number(citiesRow?.cnt || 0),
        feedbackYes: Number(feedbackRow?.cnt || 0)
      },
      points: (pointsRes.results || []).map((r) => ({
        country: r.country || "XX",
        city: r.city || r.country || "",
        lat: Number(r.lat),
        lon: Number(r.lon),
        visits: Number(r.visits || 0)
      }))
    },
    200,
    { "Cache-Control": "public, max-age=60" }
  );

  if (edgeCache) {
    scheduleBg(ctx, edgeCache.put(cacheReq, resp.clone()).catch(() => {}));
  }
  return resp;
}

async function handleAnalyticsDashboard(request, env) {
  await ensureAnalyticsTables(env.DB);
  const config = await loadAnalyticsConfig(env.DB);
  const url = new URL(request.url);
  const rawRange = (url.searchParams.get("range") || "30d").toLowerCase();
  const rangeDays = rawRange === "7d" ? 7 : rawRange === "90d" ? 90 : rawRange === "all" ? null : 30;
  const rangeKey = rangeDays === 7 ? "7d" : rangeDays === 90 ? "90d" : rangeDays === null ? "all" : "30d";
  const { date: today } = getBeijingDateParts();
  const sinceDate = rangeDays ? shiftBeijingDate(rangeDays - 1) : "1970-01-01";

  const [allTimeRow, todayRow, visitsRes, eventsRes] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) as pv, COUNT(DISTINCT visitor_hash) as uv FROM site_visits").first(),
    env.DB
      .prepare("SELECT COUNT(*) as pv, COUNT(DISTINCT visitor_hash) as uv FROM site_visits WHERE visit_date = ?")
      .bind(today)
      .first(),
    env.DB
      .prepare("SELECT * FROM site_visits WHERE visit_date >= ? ORDER BY created_at DESC LIMIT 10000")
      .bind(sinceDate)
      .all(),
    env.DB
      .prepare("SELECT * FROM site_events WHERE event_date >= ? ORDER BY created_at DESC LIMIT 10000")
      .bind(sinceDate)
      .all()
  ]);

  const visits = visitsRes.results || [];
  const events = eventsRes.results || [];

  const pv = visits.length;
  const uvSet = new Set();
  const newVisitorSet = new Set();
  const countrySet = new Set();
  const citySet = new Set();
  let totalDuration = 0;
  let durationCount = 0;
  let totalDepth = 0;

  const dailyMap = new Map();
  const hourly = new Array(24).fill(0);
  const countryMap = new Map();
  const cityMap = new Map();
  const pointMap = new Map();
  const orgMap = new Map();
  const refMap = new Map();
  const srcMap = new Map();
  const deviceMap = new Map();
  const osMap = new Map();
  const browserMap = new Map();
  const langMap = new Map();
  const themeMap = new Map();
  const sectionReach = new Array(HOMEPAGE_SECTIONS.length).fill(0);

  for (const v of visits) {
    uvSet.add(v.visitor_hash);
    if (Number(v.is_new_visitor) === 1) newVisitorSet.add(v.visitor_hash);
    const c = v.country && v.country !== "XX" ? v.country : "XX";
    if (c !== "XX") countrySet.add(c);
    if (v.city) citySet.add(`${v.city}|${c}`);

    const dur = Number(v.duration_sec || 0);
    if (dur > 0) {
      totalDuration += dur;
      durationCount += 1;
    }
    totalDepth += Number(v.max_depth || 10);

    // Daily series
    if (!dailyMap.has(v.visit_date)) {
      dailyMap.set(v.visit_date, { pv: 0, uvSet: new Set() });
    }
    const dm = dailyMap.get(v.visit_date);
    dm.pv += 1;
    dm.uvSet.add(v.visitor_hash);

    // Hourly (UTC+8)
    const hr = Math.max(0, Math.min(23, Number(v.visit_hour) || 0));
    hourly[hr] += 1;

    // Country
    if (!countryMap.has(c)) countryMap.set(c, { country: c, visits: 0, uvSet: new Set() });
    const cm = countryMap.get(c);
    cm.visits += 1;
    cm.uvSet.add(v.visitor_hash);

    // City
    const cityLabel = v.city || (c !== "XX" ? c : "Unknown");
    const cityKey = `${cityLabel}|${c}`;
    if (!cityMap.has(cityKey)) cityMap.set(cityKey, { city: cityLabel, country: c, visits: 0, uvSet: new Set() });
    const ctm = cityMap.get(cityKey);
    ctm.visits += 1;
    ctm.uvSet.add(v.visitor_hash);

    // Map point
    if (v.lat !== null && v.lon !== null && Number.isFinite(Number(v.lat)) && Number.isFinite(Number(v.lon))) {
      if (!pointMap.has(cityKey)) {
        pointMap.set(cityKey, {
          country: c,
          city: cityLabel,
          lat: Number(v.lat),
          lon: Number(v.lon),
          visits: 0,
          uvSet: new Set(),
          orgs: new Map()
        });
      }
      const pm = pointMap.get(cityKey);
      pm.visits += 1;
      pm.uvSet.add(v.visitor_hash);
      if (v.org) pm.orgs.set(v.org, (pm.orgs.get(v.org) || 0) + 1);
    }

    // Org
    if (v.org) {
      if (!orgMap.has(v.org)) {
        orgMap.set(v.org, {
          org: v.org,
          country: c,
          visits: 0,
          uvSet: new Set(),
          isAcademic: ACADEMIC_ORG_PATTERN.test(v.org)
        });
      }
      const om = orgMap.get(v.org);
      om.visits += 1;
      om.uvSet.add(v.visitor_hash);
    }

    // Referrer
    const refKey = v.referrer_host || "direct";
    refMap.set(refKey, (refMap.get(refKey) || 0) + 1);

    // Source tag (?src=)
    if (v.source_tag) {
      if (!srcMap.has(v.source_tag)) srcMap.set(v.source_tag, { source: v.source_tag, visits: 0, uvSet: new Set() });
      const sm = srcMap.get(v.source_tag);
      sm.visits += 1;
      sm.uvSet.add(v.visitor_hash);
    }

    // Tech breakdown
    deviceMap.set(v.device || "desktop", (deviceMap.get(v.device || "desktop") || 0) + 1);
    osMap.set(v.os || "Other", (osMap.get(v.os || "Other") || 0) + 1);
    browserMap.set(v.browser || "Other", (browserMap.get(v.browser || "Other") || 0) + 1);
    langMap.set(v.lang || "en", (langMap.get(v.lang || "en") || 0) + 1);
    themeMap.set(v.theme || "light", (themeMap.get(v.theme || "light") || 0) + 1);

    // Section funnel (reaching index k implies reaching 0..k)
    const sIdx = Math.max(0, HOMEPAGE_SECTIONS.indexOf(v.max_section || "about"));
    for (let i = 0; i <= sIdx; i++) sectionReach[i] += 1;
  }

  // Build continuous daily series
  const dailySeries = [];
  if (rangeDays) {
    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = shiftBeijingDate(i);
      const entry = dailyMap.get(d);
      dailySeries.push({ date: d, pv: entry ? entry.pv : 0, uv: entry ? entry.uvSet.size : 0 });
    }
  } else {
    const sortedDates = Array.from(dailyMap.keys()).sort();
    for (const d of sortedDates) {
      const entry = dailyMap.get(d);
      dailySeries.push({ date: d, pv: entry.pv, uv: entry.uvSet.size });
    }
  }

  // Events aggregation & session lookup
  const eventsByType = {};
  const eventItemMap = new Map();
  const eventsBySession = new Map();
  let feedbackYes = 0;

  for (const ev of events) {
    eventsByType[ev.event_type] = (eventsByType[ev.event_type] || 0) + 1;
    if (ev.event_type === "feedback_yes") feedbackYes += 1;
    const itemKey = `${ev.event_type}|${ev.target_key}`;
    if (!eventItemMap.has(itemKey)) {
      eventItemMap.set(itemKey, {
        eventType: ev.event_type,
        targetKey: ev.target_key,
        targetLabel: ev.target_label || ev.target_key,
        count: 0
      });
    }
    eventItemMap.get(itemKey).count += 1;

    if (!eventsBySession.has(ev.session_id)) eventsBySession.set(ev.session_id, []);
    const arr = eventsBySession.get(ev.session_id);
    if (arr.length < 8) {
      arr.push({ type: ev.event_type, label: ev.target_label || ev.target_key });
    }
  }

  const mapCounts = (m) =>
    Array.from(m.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

  const uv = uvSet.size;
  const recentVisits = visits.slice(0, 60).map((v) => ({
    id: v.id,
    visitDate: v.visit_date,
    createdAt: v.created_at,
    country: v.country,
    region: v.region,
    city: v.city,
    org: v.org,
    referrerHost: v.referrer_host,
    sourceTag: v.source_tag,
    device: v.device,
    os: v.os,
    browser: v.browser,
    lang: v.lang,
    theme: v.theme,
    maxSection: v.max_section,
    maxDepth: Number(v.max_depth || 0),
    durationSec: Number(v.duration_sec || 0),
    isNewVisitor: Boolean(v.is_new_visitor),
    isDemo: Boolean(v.is_demo),
    events: eventsBySession.get(v.session_id) || []
  }));

  return jsonResponse({
    config,
    range: rangeKey,
    sinceDate,
    kpis: {
      pv,
      uv,
      todayPv: Number(todayRow?.pv || 0),
      todayUv: Number(todayRow?.uv || 0),
      totalAllTimePv: Number(allTimeRow?.pv || 0),
      totalAllTimeUv: Number(allTimeRow?.uv || 0),
      newVisitorRate: uv > 0 ? Math.round((newVisitorSet.size / uv) * 100) : 0,
      countriesCount: countrySet.size,
      citiesCount: citySet.size,
      avgDurationSec: durationCount > 0 ? Math.round(totalDuration / durationCount) : 0,
      avgDepth: pv > 0 ? Math.round(totalDepth / pv) : 0,
      totalEvents: events.length,
      feedbackYes
    },
    dailySeries,
    hourlyDistribution: hourly,
    mapPoints: Array.from(pointMap.values())
      .map((p) => ({
        country: p.country,
        city: p.city,
        lat: p.lat,
        lon: p.lon,
        visits: p.visits,
        uv: p.uvSet.size,
        topOrgs: Array.from(p.orgs.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([name]) => name)
      }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 150),
    topCountries: Array.from(countryMap.values())
      .map((x) => ({ country: x.country, visits: x.visits, uv: x.uvSet.size }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 20),
    topCities: Array.from(cityMap.values())
      .map((x) => ({ city: x.city, country: x.country, visits: x.visits, uv: x.uvSet.size }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 20),
    topOrgs: Array.from(orgMap.values())
      .map((x) => ({ org: x.org, country: x.country, visits: x.visits, uv: x.uvSet.size, isAcademic: x.isAcademic }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 20),
    topReferrers: Array.from(refMap.entries())
      .map(([host, count]) => ({ host, visits: count }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 15),
    topSources: Array.from(srcMap.values())
      .map((x) => ({ source: x.source, visits: x.visits, uv: x.uvSet.size }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 15),
    academicEvents: {
      byType: eventsByType,
      topItems: Array.from(eventItemMap.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 25)
    },
    sectionFunnel: HOMEPAGE_SECTIONS.map((sec, idx) => ({
      section: sec,
      visits: sectionReach[idx],
      rate: pv > 0 ? Math.round((sectionReach[idx] / pv) * 100) : 0
    })),
    techBreakdown: {
      devices: mapCounts(deviceMap),
      os: mapCounts(osMap),
      browsers: mapCounts(browserMap),
      langs: mapCounts(langMap),
      themes: mapCounts(themeMap)
    },
    recentVisits
  });
}

async function handleAnalyticsConfigSave(request, env) {
  await ensureAnalyticsTables(env.DB);
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const current = await loadAnalyticsConfig(env.DB);
  const body = parsed.data || {};
  const next = {
    showPublicCounter: body.showPublicCounter !== undefined ? Boolean(body.showPublicCounter) : current.showPublicCounter,
    showPublicMap: body.showPublicMap !== undefined ? Boolean(body.showPublicMap) : current.showPublicMap,
    trackOrg: body.trackOrg !== undefined ? Boolean(body.trackOrg) : current.trackOrg,
    retentionDays: body.retentionDays !== undefined
      ? Math.max(30, Math.min(1825, Number(body.retentionDays) || 365))
      : current.retentionDays
  };
  await env.DB
    .prepare(
      `INSERT INTO preferences (key, value_json, updated_at)
       VALUES ('siteAnalyticsConfig', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    )
    .bind(JSON.stringify(next), new Date().toISOString())
    .run();

  return jsonResponse({ ok: true, config: next });
}

function csvCell(val) {
  let s = String(val ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function handleAnalyticsExport(request, env) {
  await ensureAnalyticsTables(env.DB);
  const url = new URL(request.url);
  const format = (url.searchParams.get("format") || "json").toLowerCase();
  const [visitsRes, eventsRes] = await Promise.all([
    env.DB.prepare("SELECT * FROM site_visits ORDER BY created_at DESC LIMIT 20000").all(),
    env.DB.prepare("SELECT * FROM site_events ORDER BY created_at DESC LIMIT 20000").all()
  ]);
  const visits = visitsRes.results || [];
  const events = eventsRes.results || [];
  const stamp = getBeijingDateParts().date;

  if (format === "csv") {
    const header = [
      "visit_date",
      "created_at",
      "country",
      "region",
      "city",
      "org",
      "referrer_host",
      "source_tag",
      "device",
      "os",
      "browser",
      "lang",
      "theme",
      "max_section",
      "max_depth",
      "duration_sec",
      "is_new_visitor"
    ];
    const lines = [header.join(",")];
    for (const v of visits) {
      lines.push(header.map((k) => csvCell(v[k])).join(","));
    }
    return new Response("\uFEFF" + lines.join("\r\n"), {
      status: 200,
      headers: securityHeaders({
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="homepage-visits-${stamp}.csv"`
      })
    });
  }

  return new Response(
    JSON.stringify({ exportedAt: new Date().toISOString(), visits, events }, null, 2),
    {
      status: 200,
      headers: securityHeaders({
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="homepage-analytics-${stamp}.json"`
      })
    }
  );
}

async function handleAnalyticsClear(request, env) {
  await ensureAnalyticsTables(env.DB);
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const body = parsed.data || {};
  if (!body.confirm) {
    return jsonResponse({ error: "请确认后再执行清理操作。" }, 400);
  }
  const scope = sanitizeString(body.scope || "demo", 16);
  const { date: today } = getBeijingDateParts();

  if (scope === "demo") {
    const r1 = await env.DB.prepare("DELETE FROM site_visits WHERE is_demo = 1").run();
    const r2 = await env.DB.prepare("DELETE FROM site_events WHERE is_demo = 1").run();
    return jsonResponse({ ok: true, scope, deletedVisits: r1.meta?.changes || 0, deletedEvents: r2.meta?.changes || 0 });
  }
  if (scope === "today") {
    const r1 = await env.DB.prepare("DELETE FROM site_visits WHERE visit_date = ?").bind(today).run();
    const r2 = await env.DB.prepare("DELETE FROM site_events WHERE event_date = ?").bind(today).run();
    return jsonResponse({ ok: true, scope, deletedVisits: r1.meta?.changes || 0, deletedEvents: r2.meta?.changes || 0 });
  }
  if (scope === "all") {
    const r1 = await env.DB.prepare("DELETE FROM site_visits").run();
    const r2 = await env.DB.prepare("DELETE FROM site_events").run();
    return jsonResponse({ ok: true, scope, deletedVisits: r1.meta?.changes || 0, deletedEvents: r2.meta?.changes || 0 });
  }
  return jsonResponse({ error: "不支持的清理范围" }, 400);
}

/* ======================== LIVE LOCATION WEATHER ENGINE (CLOUDFLARE EDGE CF + GPS + SCENE + CITY) ======================== */
const CF_CITY_ZH_MAP = {
  shanghai: "上海",
  beijing: "北京",
  hangzhou: "杭州",
  shenzhen: "深圳",
  guangzhou: "广州",
  chengdu: "成都",
  nanjing: "南京",
  suzhou: "苏州",
  wuhan: "武汉",
  xian: "西安",
  "xi'an": "西安",
  chongqing: "重庆",
  tianjin: "天津",
  qingdao: "青岛",
  xiamen: "厦门",
  ningbo: "宁波",
  wuxi: "无锡",
  changsha: "长沙",
  zhengzhou: "郑州",
  hefei: "合肥",
  dalian: "大连",
  shenyang: "沈阳",
  harbin: "哈尔滨",
  changchun: "长春",
  kunming: "昆明",
  fuzhou: "福州",
  jinan: "济南",
  zhuhai: "珠海",
  sanya: "三亚",
  haikou: "海口",
  guilin: "桂林",
  nanning: "南宁",
  guiyang: "贵阳",
  nanchang: "南昌",
  taiyuan: "太原",
  shijiazhuang: "石家庄",
  lanzhou: "兰州",
  xining: "西宁",
  yinchuan: "银川",
  hohhot: "呼和浩特",
  urumqi: "乌鲁木齐",
  lhasa: "拉萨",
  dunhuang: "敦煌",
  zhoushan: "舟山",
  wenzhou: "温州",
  jiaxing: "嘉兴",
  shaoxing: "绍兴",
  changzhou: "常州",
  nantong: "南通",
  yangzhou: "扬州",
  dongguan: "东莞",
  foshan: "佛山",
  "hong kong": "香港",
  macau: "澳门",
  taipei: "台北",
  kaohsiung: "高雄",
  tokyo: "东京",
  osaka: "大阪",
  kyoto: "京都",
  sapporo: "札幌",
  fukuoka: "福冈",
  singapore: "新加坡",
  seoul: "首尔",
  busan: "釜山",
  bangkok: "曼谷",
  london: "伦敦",
  paris: "巴黎",
  "new york": "纽约",
  "san francisco": "旧金山",
  "san jose": "圣何塞",
  "los angeles": "洛杉矶",
  seattle: "西雅图",
  boston: "波士顿",
  chicago: "芝加哥",
  sydney: "悉尼",
  melbourne: "墨尔本",
  auckland: "奥克兰",
  zurich: "苏黎世",
  geneva: "日内瓦",
  zermatt: "采尔马特",
  berlin: "柏林",
  munich: "慕尼黑",
  frankfurt: "法兰克福",
  amsterdam: "阿姆斯特丹",
  rome: "罗马",
  milan: "米兰",
  madrid: "马德里",
  barcelona: "巴塞罗那",
  athens: "雅典",
  santorini: "圣托里尼",
  oslo: "奥斯陆",
  tromso: "特罗姆瑟",
  stockholm: "斯德哥尔摩",
  reykjavik: "雷克雅未克",
  toronto: "多伦多",
  vancouver: "温哥华"
};

const KNOWN_CITY_ANCHORS = [
  { name: "上海", lat: 31.2304, lon: 121.4737 },
  { name: "北京", lat: 39.9042, lon: 116.4074 },
  { name: "杭州", lat: 30.2741, lon: 120.1551 },
  { name: "南京", lat: 32.0603, lon: 118.7969 },
  { name: "苏州", lat: 31.2989, lon: 120.5853 },
  { name: "无锡", lat: 31.4912, lon: 120.3119 },
  { name: "宁波", lat: 29.8683, lon: 121.544 },
  { name: "舟山", lat: 30.016, lon: 122.1068 },
  { name: "深圳", lat: 22.5431, lon: 114.0579 },
  { name: "广州", lat: 23.1291, lon: 113.2644 },
  { name: "珠海", lat: 22.271, lon: 113.5767 },
  { name: "成都", lat: 30.5728, lon: 104.0668 },
  { name: "重庆", lat: 29.563, lon: 106.5516 },
  { name: "武汉", lat: 30.5928, lon: 114.3055 },
  { name: "长沙", lat: 28.2282, lon: 112.9388 },
  { name: "西安", lat: 34.3416, lon: 108.9398 },
  { name: "天津", lat: 39.0842, lon: 117.2009 },
  { name: "青岛", lat: 36.0671, lon: 120.3826 },
  { name: "济南", lat: 36.6512, lon: 117.1201 },
  { name: "厦门", lat: 24.4798, lon: 118.0894 },
  { name: "福州", lat: 26.0745, lon: 119.2965 },
  { name: "郑州", lat: 34.7466, lon: 113.6253 },
  { name: "合肥", lat: 31.8206, lon: 117.2272 },
  { name: "大连", lat: 38.914, lon: 121.6147 },
  { name: "沈阳", lat: 41.8057, lon: 123.4315 },
  { name: "哈尔滨", lat: 45.8038, lon: 126.5349 },
  { name: "长春", lat: 43.8171, lon: 125.3235 },
  { name: "昆明", lat: 24.8801, lon: 102.8329 },
  { name: "桂林", lat: 25.274, lon: 110.299 },
  { name: "南宁", lat: 22.817, lon: 108.3665 },
  { name: "贵阳", lat: 26.647, lon: 106.6302 },
  { name: "南昌", lat: 28.682, lon: 115.8579 },
  { name: "太原", lat: 37.8706, lon: 112.5489 },
  { name: "石家庄", lat: 38.0428, lon: 114.5149 },
  { name: "兰州", lat: 36.0611, lon: 103.8343 },
  { name: "敦煌", lat: 40.1421, lon: 94.662 },
  { name: "乌鲁木齐", lat: 43.8256, lon: 87.6168 },
  { name: "拉萨", lat: 29.65, lon: 91.1 },
  { name: "三亚", lat: 18.2528, lon: 109.512 },
  { name: "海口", lat: 20.044, lon: 110.1999 },
  { name: "香港", lat: 22.3193, lon: 114.1694 },
  { name: "澳门", lat: 22.1987, lon: 113.5439 },
  { name: "台北", lat: 25.033, lon: 121.5654 },
  { name: "东京", lat: 35.6762, lon: 139.6503 },
  { name: "河口湖", lat: 35.516, lon: 138.751 },
  { name: "京都", lat: 35.0116, lon: 135.7681 },
  { name: "大阪", lat: 34.6937, lon: 135.5023 },
  { name: "首尔", lat: 37.5665, lon: 126.978 },
  { name: "新加坡", lat: 1.3521, lon: 103.8198 },
  { name: "伦敦", lat: 51.5074, lon: -0.1278 },
  { name: "巴黎", lat: 48.8566, lon: 2.3522 },
  { name: "苏黎世", lat: 47.3769, lon: 8.5417 },
  { name: "采尔马特", lat: 46.0207, lon: 7.7491 },
  { name: "柏林", lat: 52.52, lon: 13.405 },
  { name: "阿姆斯特丹", lat: 52.3676, lon: 4.9041 },
  { name: "罗弗敦", lat: 68.2086, lon: 13.882 },
  { name: "圣托里尼", lat: 36.4618, lon: 25.3753 },
  { name: "纽约", lat: 40.7128, lon: -74.006 },
  { name: "波士顿", lat: 42.3601, lon: -71.0589 },
  { name: "旧金山", lat: 37.7749, lon: -122.4194 },
  { name: "洛杉矶", lat: 34.0522, lon: -118.2437 },
  { name: "西雅图", lat: 47.6062, lon: -122.3321 },
  { name: "多伦多", lat: 43.6532, lon: -79.3832 },
  { name: "温哥华", lat: 49.2827, lon: -123.1207 },
  { name: "悉尼", lat: -33.8688, lon: 151.2093 },
  { name: "墨尔本", lat: -37.8136, lon: 144.9631 }
];

const LIVE_WEATHER_CACHE = new Map();
const LIVE_WEATHER_TTL_MS = 10 * 60 * 1000;
const REVERSE_GEO_CACHE = new Map();
const REVERSE_GEO_TTL_MS = 6 * 60 * 60 * 1000;

function normalizeZhPlaceLabel(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  const lowerMapped = CF_CITY_ZH_MAP[s.toLowerCase()];
  if (lowerMapped) return lowerMapped;
  // Clean Chinese administrative suffix ("上海市" -> "上海", "杭州市" -> "杭州")
  if (/^[\u4e00-\u9fff]{3,8}[市省]$/.test(s)) {
    s = s.slice(0, -1);
  }
  return s.slice(0, 24);
}

function translateCfCity(rawCity, rawRegion) {
  const clean = String(rawCity || "").trim();
  if (clean) {
    const mapped = CF_CITY_ZH_MAP[clean.toLowerCase()];
    if (mapped) return mapped;
    return normalizeZhPlaceLabel(clean);
  }
  const reg = String(rawRegion || "").trim();
  if (reg) {
    const mappedReg = CF_CITY_ZH_MAP[reg.toLowerCase()];
    if (mappedReg) return mappedReg;
    return normalizeZhPlaceLabel(reg);
  }
  return "";
}

function guessNearestCityLabel(lat, lon, maxDeg = 0.85) {
  let bestName = "";
  let bestDist = Infinity;
  for (const c of KNOWN_CITY_ANCHORS) {
    const d = Math.hypot(lat - c.lat, lon - c.lon);
    if (d < bestDist) {
      bestDist = d;
      bestName = c.name;
    }
  }
  return bestDist <= maxDeg ? bestName : "";
}

async function reverseGeocodeCity(lat, lon, env) {
  if (env?.RUNTIME_MODE === "test") return "";
  const key = `${lat.toFixed(1)},${lon.toFixed(1)}`;
  const nowMs = Date.now();
  const cached = REVERSE_GEO_CACHE.get(key);
  if (cached && nowMs - cached.ts < REVERSE_GEO_TTL_MS) {
    return cached.city;
  }
  try {
    const geoUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=zh`;
    const resp = await fetch(geoUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(2500),
      cf: { cacheTtl: 21600, cacheEverything: true }
    });
    if (!resp.ok) return "";
    const d = await resp.json();
    const raw = d?.city || d?.locality || d?.principalSubdivision || "";
    const label = normalizeZhPlaceLabel(raw);
    if (label) {
      REVERSE_GEO_CACHE.set(key, { ts: nowMs, city: label });
      if (REVERSE_GEO_CACHE.size > 64) {
        const oldest = REVERSE_GEO_CACHE.keys().next().value;
        if (oldest) REVERSE_GEO_CACHE.delete(oldest);
      }
    }
    return label;
  } catch {
    return "";
  }
}

function mapLiveWmoCode(code, metrics = {}) {
  const c = Number(code);
  const numOrNull = (v) => (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
  const precip = numOrNull(metrics.precipitation);
  const rainMm = numOrNull(metrics.rain);
  const showersMm = numOrNull(metrics.showers);
  const snowCm = numOrNull(metrics.snowfall);
  const visM = numOrNull(metrics.visibilityM ?? metrics.visibility);
  const hum = numOrNull(metrics.humidity);
  const wind = numOrNull(metrics.windKmh);
  const tempC = numOrNull(metrics.tempC);
  const liquidMm = Math.max(0, (rainMm || 0) + (showersMm || 0), precip !== null && !(snowCm > 0) ? precip : 0);

  // 1. Thunderstorm (WMO 95 / 96 / 99)
  if ([95, 96, 99].includes(c)) {
    const severe = c === 96 || c === 99 || liquidMm >= 12 || (wind !== null && wind >= 35);
    return { fx: "rain", label: severe ? "强雷阵雨" : "雷阵雨", detail: "thunder", intensity: 1.0 };
  }

  // 2. Freezing rain / Sleet / Mixed Rain + Snow (WMO 56/57/66/67 or concurrent rain + snow)
  if ([56, 57, 66, 67].includes(c) || (liquidMm >= 0.1 && snowCm !== null && snowCm >= 0.05)) {
    const isLight = c === 56 || c === 57;
    return {
      fx: "rain",
      label: c === 56 || c === 57 ? "冻毛毛雨" : (snowCm > 0 ? "雨夹雪" : "冻雨"),
      detail: "sleet",
      intensity: isLight ? 0.48 : 0.72
    };
  }

  // 3. Snowfall tiers (零星小雪 / 小雪 / 中雪 / 大雪 / 暴雪) — WMO + real snowfall cm/h + wind
  if ([71, 73, 75, 77, 85, 86].includes(c) || (snowCm !== null && snowCm > 0.02)) {
    if (c === 75 || c === 86 || (snowCm !== null && snowCm >= 2.4)) {
      const isBlizzard = (snowCm !== null && snowCm >= 4.5) || ((snowCm === null || snowCm >= 2.0) && wind !== null && wind >= 28);
      return { fx: "snow", label: isBlizzard ? "暴雪" : "大雪", detail: isBlizzard ? "blizzard" : "heavy-snow", intensity: isBlizzard ? 1.0 : 0.92 };
    }
    if (c === 73 || (snowCm !== null && snowCm >= 0.8)) {
      return { fx: "snow", label: "中雪", detail: "snow", intensity: 0.74 };
    }
    if (c === 77 || (snowCm !== null && snowCm > 0 && snowCm < 0.18)) {
      return { fx: "snow", label: "零星小雪", detail: "snow-flurry", intensity: 0.22 };
    }
    return { fx: "snow", label: "小雪", detail: "light-snow", intensity: 0.46 };
  }

  // 4. Rain & Drizzle tiers (毛毛雨 / 微雨 / 小雨 / 中雨 / 大雨 / 暴雨) — WMO + real mm/h rate
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(c) || liquidMm >= 0.08) {
    if (c === 65 || c === 82 || liquidMm >= 8.0) {
      const isDownpour = liquidMm >= 16.0 || (c === 82 && liquidMm >= 10.0);
      return { fx: "rain", label: isDownpour ? "暴雨" : "大雨", detail: isDownpour ? "downpour" : "heavy-rain", intensity: isDownpour ? 1.0 : 0.90 };
    }
    if (c === 63 || c === 81 || liquidMm >= 2.5) {
      return { fx: "rain", label: "中雨", detail: "rain", intensity: 0.74 };
    }
    if (c === 51) {
      return { fx: "rain", label: "毛毛雨", detail: "drizzle-light", intensity: 0.18 };
    }
    if (c === 53 || c === 55) {
      if (liquidMm >= 0.9) return { fx: "rain", label: "小雨", detail: "light-rain", intensity: 0.50 };
      if (precip !== null && precip > 0 && precip < 0.2) return { fx: "rain", label: "毛毛雨", detail: "drizzle-light", intensity: 0.18 };
      return { fx: "rain", label: "微雨", detail: "drizzle-moderate", intensity: 0.34 };
    }
    // WMO 61 / 80 (light rain / light shower) refined by real precipitation rate!
    if (precip !== null && precip > 0 && precip < 0.2) {
      return { fx: "rain", label: "毛毛雨", detail: "drizzle-light", intensity: 0.18 };
    }
    if (precip !== null && precip >= 0.2 && precip < 0.55) {
      return { fx: "rain", label: "微雨", detail: "drizzle-moderate", intensity: 0.34 };
    }
    return { fx: "rain", label: c === 80 ? "小阵雨" : "小雨", detail: "light-rain", intensity: 0.52 };
  }

  // 5. Fog & Mist tiers (冻雾 / 浓雾 / 薄雾 / 淡雾) — WMO 45/48 + real visibility (meters) & humidity
  if (c === 48) {
    return { fx: "cloudy", label: "冻雾", detail: "rime-fog", intensity: 0.92 };
  }
  if (c === 45 || (visM !== null && visM < 1500)) {
    if (tempC !== null && tempC <= 0 && (visM === null || visM < 900)) {
      return { fx: "cloudy", label: "冻雾", detail: "rime-fog", intensity: 0.92 };
    }
    if (visM !== null && visM < 500) {
      return { fx: "cloudy", label: "浓雾", detail: "fog-dense", intensity: 0.98 };
    }
    if (visM !== null && visM >= 1500) {
      return { fx: "cloudy", label: "淡雾", detail: "fog-light", intensity: 0.36 };
    }
    return { fx: "cloudy", label: "薄雾", detail: "fog-moderate", intensity: 0.68 };
  }
  if (visM !== null && visM < 4500 && (hum === null || hum >= 76)) {
    return { fx: "cloudy", label: "淡雾", detail: "fog-light", intensity: 0.36 };
  }

  // 6. Sky & Cloud cover tiers (晴朗 / 晴间少云 / 多云 / 阴天)
  if (c === 3) return { fx: "cloudy", label: "阴天", detail: "overcast", intensity: 0.68 };
  if (c === 2) return { fx: "cloudy", label: "多云", detail: "partly-cloudy", intensity: 0.42 };
  if (c === 1) return { fx: "clear", label: "晴间少云", detail: "few-clouds", intensity: 0.18 };
  return { fx: "clear", label: "晴朗", detail: "clear", intensity: 0 };
}

function mapWttrWwoCode(wwoCode) {
  const c = Number(wwoCode);
  if ([200, 386, 389, 392, 395].includes(c)) return { fx: "rain", label: "雷阵雨", detail: "thunder", intensity: 1.0, wmo: 95 };
  if ([308, 359].includes(c)) return { fx: "rain", label: "大雨", detail: "heavy-rain", intensity: 0.9, wmo: 65 };
  if ([302, 305, 356].includes(c)) return { fx: "rain", label: "中雨", detail: "rain", intensity: 0.74, wmo: 63 };
  if ([179, 182, 185, 281, 284, 311, 314, 317, 320, 362, 365, 374, 377].includes(c)) {
    return { fx: "rain", label: "雨夹雪", detail: "sleet", intensity: 0.7, wmo: 66 };
  }
  if ([176, 293, 296, 299, 353].includes(c)) return { fx: "rain", label: "小雨", detail: "light-rain", intensity: 0.52, wmo: 61 };
  if (c === 263) return { fx: "rain", label: "毛毛雨", detail: "drizzle-light", intensity: 0.18, wmo: 51 };
  if (c === 266) return { fx: "rain", label: "微雨", detail: "drizzle-moderate", intensity: 0.34, wmo: 53 };
  if ([230, 335, 338, 371].includes(c)) return { fx: "snow", label: "大雪", detail: "heavy-snow", intensity: 0.92, wmo: 75 };
  if ([227, 329, 332].includes(c)) return { fx: "snow", label: "中雪", detail: "snow", intensity: 0.74, wmo: 73 };
  if ([323, 326, 368].includes(c)) return { fx: "snow", label: "小雪", detail: "light-snow", intensity: 0.46, wmo: 71 };
  if (c === 260) return { fx: "cloudy", label: "冻雾", detail: "rime-fog", intensity: 0.92, wmo: 48 };
  if (c === 248) return { fx: "cloudy", label: "浓雾", detail: "fog-dense", intensity: 0.98, wmo: 45 };
  if (c === 143) return { fx: "cloudy", label: "淡雾", detail: "fog-light", intensity: 0.36, wmo: 45 };
  if (c === 122) return { fx: "cloudy", label: "阴天", detail: "overcast", intensity: 0.68, wmo: 3 };
  if (c === 119) return { fx: "cloudy", label: "多云", detail: "partly-cloudy", intensity: 0.42, wmo: 2 };
  if (c === 116) return { fx: "clear", label: "晴间少云", detail: "few-clouds", intensity: 0.18, wmo: 1 };
  return { fx: "clear", label: "晴朗", detail: "clear", intensity: 0, wmo: 0 };
}

async function fetchSecondaryWttrWeather(lat, lon, basePayload) {
  const wttrUrl = `https://wttr.in/${encodeURIComponent(lat)},${encodeURIComponent(lon)}?format=j1`;
  const resp = await fetch(wttrUrl, {
    headers: { Accept: "application/json", "User-Agent": "SanctuaryStudy/1.0" },
    signal: AbortSignal.timeout(4500),
    cf: { cacheTtl: 600, cacheEverything: true }
  });
  if (!resp.ok) throw new Error(`wttr status ${resp.status}`);
  const data = await resp.json();
  const cur = Array.isArray(data?.current_condition) ? data.current_condition[0] : null;
  if (!cur) throw new Error("wttr empty payload");
  const baseWwo = mapWttrWwoCode(cur.weatherCode);
  const tempC = Number.isFinite(Number(cur.temp_C)) ? Math.round(Number(cur.temp_C)) : null;
  const humidity = Number.isFinite(Number(cur.humidity)) ? Math.round(Number(cur.humidity)) : null;
  const windKmh = Number.isFinite(Number(cur.windspeedKmph)) ? Math.round(Number(cur.windspeedKmph)) : null;
  const cloudCover = Number.isFinite(Number(cur.cloudcover)) ? Math.round(Number(cur.cloudcover)) : null;
  const precipitation = Number.isFinite(Number(cur.precipMM)) ? Number(cur.precipMM) : null;
  const visibilityM = Number.isFinite(Number(cur.visibility)) ? Math.round(Number(cur.visibility) * 1000) : null;
  const mapped = mapLiveWmoCode(baseWwo.wmo, { precipitation, visibilityM, humidity, windKmh, tempC, cloudCover });
  return {
    ...basePayload,
    provider: "wttr",
    weatherCode: baseWwo.wmo,
    fx: mapped.fx,
    label: mapped.label,
    detail: mapped.detail,
    intensity: mapped.intensity,
    tempC,
    humidity,
    windKmh,
    windGustKmh: null,
    cloudCover,
    precipitation,
    rainMm: mapped.fx === "rain" ? precipitation : 0,
    snowfallCm: 0,
    visibilityM
  };
}

async function handleLiveWeather(request, env) {
  const url = new URL(request.url);
  const rawMode = String(url.searchParams.get("mode") || "auto").toLowerCase();
  const mode = ["auto", "gps", "city", "scene"].includes(rawMode) ? rawMode : "auto";
  const forceRefresh = url.searchParams.get("refresh") === "1";

  let lat = 31.2304;
  let lon = 121.4737;
  let city = "上海";
  let cityRaw = "";
  let source = "default-fallback";

  const qLat = Number(url.searchParams.get("lat"));
  const qLon = Number(url.searchParams.get("lon"));
  const qCity = sanitizeString(url.searchParams.get("city") || "", 40);
  const hasValidQueryCoords =
    url.searchParams.has("lat") &&
    url.searchParams.has("lon") &&
    Number.isFinite(qLat) &&
    Number.isFinite(qLon) &&
    qLat >= -90 &&
    qLat <= 90 &&
    qLon >= -180 &&
    qLon <= 180;

  if (mode === "gps" && hasValidQueryCoords) {
    lat = Math.round(qLat * 10000) / 10000;
    lon = Math.round(qLon * 10000) / 10000;
    city = qCity || guessNearestCityLabel(lat, lon, 0.85) || (await reverseGeocodeCity(lat, lon, env)) || "当前定位";
    source = "gps";
  } else if (mode === "scene" && hasValidQueryCoords) {
    lat = Math.round(qLat * 10000) / 10000;
    lon = Math.round(qLon * 10000) / 10000;
    city = qCity || guessNearestCityLabel(lat, lon, 0.85) || (await reverseGeocodeCity(lat, lon, env)) || "窗景实景";
    source = "scene";
  } else if (mode === "city" && hasValidQueryCoords) {
    lat = Math.round(qLat * 10000) / 10000;
    lon = Math.round(qLon * 10000) / 10000;
    city = qCity || guessNearestCityLabel(lat, lon, 0.85) || "指定城市";
    source = "manual";
  } else {
    // Auto Mode: Zero-popup Cloudflare Edge city/coordinate perception via request.cf!
    const cf = request.cf || null;
    const cfLat = cf && cf.latitude !== undefined ? Number(cf.latitude) : NaN;
    const cfLon = cf && cf.longitude !== undefined ? Number(cf.longitude) : NaN;
    if (Number.isFinite(cfLat) && Number.isFinite(cfLon) && Math.abs(cfLat) <= 90 && Math.abs(cfLon) <= 180 && (cfLat !== 0 || cfLon !== 0)) {
      lat = Math.round(cfLat * 10000) / 10000;
      lon = Math.round(cfLon * 10000) / 10000;
      cityRaw = String(cf.city || cf.region || "").trim();
      city = translateCfCity(cf.city, cf.region) || guessNearestCityLabel(lat, lon, 0.85) || (await reverseGeocodeCity(lat, lon, env)) || "当前定位";
      source = "edge-auto";
    } else if (hasValidQueryCoords) {
      lat = Math.round(qLat * 10000) / 10000;
      lon = Math.round(qLon * 10000) / 10000;
      city = qCity || guessNearestCityLabel(lat, lon, 0.85) || (await reverseGeocodeCity(lat, lon, env)) || "当前定位";
      source = "client-ip-auto";
    } else {
      // Only touch D1 for the 3 tiny weather keys when fallback is actually needed (skipping 160 KB scholarSeal/bookCatalog!)
      const rows = await env.DB
        .prepare("SELECT key, value_json FROM preferences WHERE key IN ('weatherLat', 'weatherLon', 'weatherCity')")
        .all();
      const map = Object.fromEntries((rows.results || []).map((r) => [r.key, parseJsonSafe(r.value_json, null)]));
      if (Number.isFinite(Number(map.weatherLat))) lat = Number(map.weatherLat);
      if (Number.isFinite(Number(map.weatherLon))) lon = Number(map.weatherLon);
      if (map.weatherCity) city = String(map.weatherCity);
    }
  }

  const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const nowMs = Date.now();
  const cached = !forceRefresh ? LIVE_WEATHER_CACHE.get(cacheKey) : null;
  if (cached && nowMs - cached.ts < LIVE_WEATHER_TTL_MS) {
    return jsonResponse({
      ...cached.payload,
      mode,
      source,
      city,
      cityRaw: cityRaw || cached.payload.cityRaw || "",
      cached: true
    });
  }

  const basePayload = {
    ok: true,
    mode,
    source,
    provider: "open-meteo",
    city,
    cityRaw,
    latitude: lat,
    longitude: lon,
    timezone: "",
    utcOffsetSeconds: null,
    sunriseIso: null,
    sunsetIso: null,
    weatherCode: 0,
    fx: "clear",
    label: "晴朗",
    detail: "clear",
    intensity: 0,
    tempC: null,
    humidity: null,
    windKmh: null,
    windGustKmh: null,
    cloudCover: null,
    precipitation: null,
    rainMm: null,
    showersMm: null,
    snowfallCm: null,
    visibilityM: null,
    isDay: null,
    fetchedAt: new Date(nowMs).toISOString(),
    degraded: false
  };

  if (env.RUNTIME_MODE === "test") {
    return jsonResponse({
      ...basePayload,
      timezone: "Asia/Shanghai",
      utcOffsetSeconds: 28800,
      tempC: 18,
      humidity: 58,
      windKmh: 9,
      windGustKmh: 16,
      cloudCover: 18,
      precipitation: 0,
      rainMm: 0,
      showersMm: 0,
      snowfallCm: 0,
      visibilityM: 18000,
      isDay: 1
    });
  }

  try {
    const meteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,cloud_cover,precipitation,rain,showers,snowfall,visibility,is_day&daily=sunrise,sunset&forecast_days=1&timezone=auto`;
    const resp = await fetch(meteoUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5500),
      cf: { cacheTtl: 600, cacheEverything: true }
    });
    if (!resp.ok) throw new Error(`open-meteo status ${resp.status}`);
    const data = await resp.json();
    const cur = data?.current || {};
    const daily = data?.daily || {};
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
    const mapped = mapLiveWmoCode(code, {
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
    const payload = {
      ...basePayload,
      timezone: typeof data?.timezone === "string" ? data.timezone : "",
      utcOffsetSeconds: Number.isFinite(Number(data?.utc_offset_seconds))
        ? Number(data.utc_offset_seconds)
        : null,
      sunriseIso: Array.isArray(daily.sunrise) && daily.sunrise[0] ? String(daily.sunrise[0]) : null,
      sunsetIso: Array.isArray(daily.sunset) && daily.sunset[0] ? String(daily.sunset[0]) : null,
      weatherCode: code,
      fx: mapped.fx,
      label: mapped.label,
      detail: mapped.detail,
      intensity: mapped.intensity,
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
      isDay: typeof cur.is_day === "number" ? cur.is_day : null
    };
    LIVE_WEATHER_CACHE.set(cacheKey, { ts: nowMs, payload });
    if (LIVE_WEATHER_CACHE.size > 48) {
      const oldestKey = LIVE_WEATHER_CACHE.keys().next().value;
      if (oldestKey) LIVE_WEATHER_CACHE.delete(oldestKey);
    }
    return jsonResponse(payload);
  } catch {
    try {
      const secondary = await fetchSecondaryWttrWeather(lat, lon, basePayload);
      LIVE_WEATHER_CACHE.set(cacheKey, { ts: nowMs, payload: secondary });
      if (LIVE_WEATHER_CACHE.size > 48) {
        const oldestKey = LIVE_WEATHER_CACHE.keys().next().value;
        if (oldestKey) LIVE_WEATHER_CACHE.delete(oldestKey);
      }
      return jsonResponse(secondary);
    } catch {
      return jsonResponse({ ...basePayload, degraded: true });
    }
  }
}

async function fetchWeatherAtCoords(lat, lon, city, env) {
  const safeLat = Number.isFinite(Number(lat)) ? Math.round(Number(lat) * 10000) / 10000 : 31.2304;
  const safeLon = Number.isFinite(Number(lon)) ? Math.round(Number(lon) * 10000) / 10000 : 121.4737;
  const safeCity = sanitizeString(city || "", 32) || guessNearestCityLabel(safeLat, safeLon, 0.85) || "上海";
  const cacheKey = `${safeLat.toFixed(2)},${safeLon.toFixed(2)}`;
  const nowMs = Date.now();
  const cached = LIVE_WEATHER_CACHE.get(cacheKey);
  if (cached && nowMs - cached.ts < LIVE_WEATHER_TTL_MS) {
    return { ...cached.payload, city: safeCity, cached: true };
  }
  const basePayload = {
    ok: true,
    city: safeCity,
    latitude: safeLat,
    longitude: safeLon,
    timezone: "Asia/Shanghai",
    utcOffsetSeconds: 28800,
    sunriseIso: null,
    sunsetIso: null,
    weatherCode: 0,
    fx: "clear",
    label: "晴朗",
    detail: "clear",
    intensity: 0,
    tempC: null,
    humidity: null,
    windKmh: null,
    windGustKmh: null,
    cloudCover: null,
    precipitation: null,
    rainMm: null,
    showersMm: null,
    snowfallCm: null,
    visibilityM: null,
    isDay: 1,
    fetchedAt: new Date(nowMs).toISOString(),
    degraded: false
  };
  if (env?.RUNTIME_MODE === "test") {
    return { ...basePayload, tempC: safeLat > 35 ? 11 : 18, humidity: 54, windKmh: 10, windGustKmh: 16, cloudCover: 20, precipitation: 0, rainMm: 0, showersMm: 0, snowfallCm: 0, visibilityM: 18000 };
  }
  try {
    const meteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(safeLat)}&longitude=${encodeURIComponent(safeLon)}&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,cloud_cover,precipitation,rain,showers,snowfall,visibility,is_day&daily=sunrise,sunset&forecast_days=1&timezone=auto`;
    const resp = await fetch(meteoUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(4800),
      cf: { cacheTtl: 600, cacheEverything: true }
    });
    if (!resp.ok) throw new Error(`open-meteo ${resp.status}`);
    const data = await resp.json();
    const cur = data?.current || {};
    const daily = data?.daily || {};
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
    const mapped = mapLiveWmoCode(code, {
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
    const payload = {
      ...basePayload,
      timezone: typeof data?.timezone === "string" ? data.timezone : "Asia/Shanghai",
      utcOffsetSeconds: Number.isFinite(Number(data?.utc_offset_seconds)) ? Number(data.utc_offset_seconds) : 28800,
      sunriseIso: Array.isArray(daily.sunrise) && daily.sunrise[0] ? String(daily.sunrise[0]) : null,
      sunsetIso: Array.isArray(daily.sunset) && daily.sunset[0] ? String(daily.sunset[0]) : null,
      weatherCode: code,
      fx: mapped.fx,
      label: mapped.label,
      detail: mapped.detail,
      intensity: mapped.intensity,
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
      isDay: typeof cur.is_day === "number" ? cur.is_day : 1
    };
    LIVE_WEATHER_CACHE.set(cacheKey, { ts: nowMs, payload });
    if (LIVE_WEATHER_CACHE.size > STUDY_CONSTRAINTS.MAX_WEATHER_CACHE_ENTRIES) {
      const oldestKey = LIVE_WEATHER_CACHE.keys().next().value;
      if (oldestKey) LIVE_WEATHER_CACHE.delete(oldestKey);
    }
    return payload;
  } catch {
    try {
      const secondary = await fetchSecondaryWttrWeather(safeLat, safeLon, basePayload);
      LIVE_WEATHER_CACHE.set(cacheKey, { ts: nowMs, payload: secondary });
      if (LIVE_WEATHER_CACHE.size > STUDY_CONSTRAINTS.MAX_WEATHER_CACHE_ENTRIES) {
        const oldestKey = LIVE_WEATHER_CACHE.keys().next().value;
        if (oldestKey) LIVE_WEATHER_CACHE.delete(oldestKey);
      }
      return secondary;
    } catch {
      return { ...basePayload, degraded: true };
    }
  }
}

export default {
  async fetch(request, env, ctx) {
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

    const isSitePath = path.startsWith("/api/site") || path.startsWith("/api/journal/site");
    if (!path.startsWith("/api/journal") && !isSitePath) {
      return withCors(jsonResponse({ error: "Not Found" }, 404));
    }

    if (!checkSameOrigin(request, env)) {
      return withCors(jsonResponse({ error: "Origin not allowed" }, 403));
    }

    try {
      // Public first-party homepage access-key gate & analytics endpoints
      if ((path === "/api/site/access" || path === "/api/journal/site/access") && method === "GET") {
        return withCors(await handleSiteAccess(request, env));
      }

      if ((path === "/api/site/unlock" || path === "/api/journal/site/unlock") && method === "POST") {
        return withCors(await handleSiteUnlock(request, env));
      }

      if ((path === "/api/site/lock" || path === "/api/journal/site/lock") && method === "POST") {
        return withCors(handleSiteLock(request, env));
      }

      if ((path === "/api/site/collect" || path === "/api/journal/site/collect") && method === "POST") {
        const bl = await isIpBlacklisted(env, getClientIp(request));
        if (bl) return withCors(jsonResponse({ error: "Access denied" }, 403));
        return withCors(await handleSiteCollect(request, env));
      }

      if ((path === "/api/site/summary" || path === "/api/journal/site/summary") && method === "GET") {
        const bl = await isIpBlacklisted(env, getClientIp(request));
        if (bl) return withCors(jsonResponse({ error: "Access denied" }, 403));
        return withCors(await handleSiteSummary(env, ctx));
      }

      if (path === "/api/journal/health" && method === "GET") {
        const session = isServerConfigured(env) ? await checkAuth(request, env) : null;
        const googleQuickLoginEnabled = isServerConfigured(env) ? await isGoogleQuickLoginEnabled(env) : false;
        const passkeyEnabled = await hasOwnerPasskey(env.DB);
        const renewedCookie = session ? await maybeBuildSlidingSessionCookie(request, env, session) : "";
        return withCors(
          jsonResponse(
            {
              ok: true,
              configured: isServerConfigured(env),
              authenticated: Boolean(session),
              googleQuickLoginEnabled,
              passkeyEnabled,
              sessionDays: 30,
              runtime: env.RUNTIME_MODE || "cloudflare-d1"
            },
            200,
            renewedCookie ? { "Set-Cookie": renewedCookie } : {}
          )
        );
      }

      if (path === "/api/journal/auth/login" && method === "POST") {
        return withCors(await handleLogin(request, env));
      }

      if (path === "/api/journal/auth/logout" && method === "POST") {
        const crossSubdomain = isCrossSubdomainRequest(request, env);
        const isHttps = isRequestHttps(request);
        // Revoke any paired withnana:him tracked session row so logout invalidates all owner spaces!
        try {
          const cookies = parseCookies(request.headers.get("cookie"));
          const wnTok = cookies.withnana_session;
          if (wnTok && env.SESSION_SECRET && env.DB) {
            const wnPayload = await verifySessionToken(wnTok, env.SESSION_SECRET, "withnana:him");
            if (wnPayload?.sid) {
              await env.DB
                .prepare("UPDATE wn_sessions SET revoked_at = ? WHERE id = ? AND role = 'him'")
                .bind(new Date().toISOString(), wnPayload.sid)
                .run();
            }
          }
        } catch {}

        const headers = new Headers(
          securityHeaders({
            "Content-Type": "application/json; charset=utf-8",
            ...corsHeaders(request, env)
          })
        );
        const wnClearAttrs = [
          "withnana_session=",
          "Path=/api/journal/withnana",
          "HttpOnly",
          crossSubdomain ? "SameSite=Lax" : "SameSite=Strict",
          "Max-Age=0",
          ...(isHttps ? ["Secure"] : [])
        ].join("; ");
        headers.append("Set-Cookie", buildClearCookie(isHttps, crossSubdomain));
        headers.append("Set-Cookie", wnClearAttrs);
        const domainAttr = resolveCookieDomainAttr(request, env);
        if (domainAttr) {
          headers.append("Set-Cookie", `${buildClearCookie(isHttps, crossSubdomain)}; ${domainAttr}`);
          headers.append("Set-Cookie", `${wnClearAttrs}; ${domainAttr}`);
        } else if (env.ALLOWED_ORIGIN) {
          try {
            const allowedHost = new URL(env.ALLOWED_ORIGIN).hostname;
            if (allowedHost && allowedHost !== "localhost" && allowedHost !== "127.0.0.1") {
              headers.append("Set-Cookie", `${buildClearCookie(isHttps, true)}; Domain=${allowedHost}`);
              headers.append("Set-Cookie", `${wnClearAttrs}; Domain=${allowedHost}`);
            }
          } catch {}
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
      }

      // Google OAuth 2.0 Start & Callback (auth-start enforces session for intent=bind & bound whitelist for intent=login)
      if (path === "/api/journal/google/auth-start" && method === "GET") {
        if (!isServerConfigured(env)) {
          return withCors(jsonResponse({ error: "服务尚未完成密钥配置" }, 503));
        }
        const optSession = await checkAuth(request, env);
        return withCors(await handleGoogleAuthStart(request, env, optSession));
      }

      if (path === "/api/journal/google/callback" && method === "GET") {
        if (!isServerConfigured(env)) {
          return withCors(jsonResponse({ error: "服务尚未完成密钥配置" }, 503));
        }
        return await handleGoogleCallback(request, env, {
          createSessionToken,
          buildSessionCookie,
          rememberSeconds: REMEMBER_SESSION_SECONDS
        });
      }

      // Public Read-Only Resume Share Endpoints (No Private Vault Session Required)
      const publicShareUnlockMatch = path.match(/^\/api\/journal\/resume-share\/([^/]+)\/unlock$/);
      if (publicShareUnlockMatch && method === "POST") {
        return withCors(
          await handleUnlockPublicResumeShare(
            request,
            env,
            decodeURIComponent(publicShareUnlockMatch[1]),
            readJsonBody
          )
        );
      }

      const publicShareMatch = path.match(/^\/api\/journal\/resume-share\/([^/]+)$/);
      if (publicShareMatch && method === "GET") {
        return withCors(
          await handleGetPublicResumeShare(env, decodeURIComponent(publicShareMatch[1]))
        );
      }

      // Dedicated Private Long-Distance Couple Space (/withnana/) with Isolated Partner Auth
      if (path.startsWith("/api/journal/withnana")) {
        return withCors(
          await handleWithNanaRequest(request, env, path, method, {
            checkOwnerAuth: () => (isServerConfigured(env) ? checkAuth(request, env) : Promise.resolve(null)),
            isGoogleQuickLoginEnabled: () => (isServerConfigured(env) ? isGoogleQuickLoginEnabled(env) : Promise.resolve(false)),
            issueOwnerJournalCookie: async () => {
              if (!isServerConfigured(env)) return "";
              const { token } = await createSessionToken(
                env.JOURNAL_USERNAME.trim(),
                env.SESSION_SECRET,
                REMEMBER_SESSION_SECONDS
              );
              return buildScopedSessionCookie(request, env, token, REMEMBER_SESSION_SECONDS);
            },
            buildClearJournalCookies: () => {
              const isHttps = isRequestHttps(request);
              const crossSubdomain = isCrossSubdomainRequest(request, env);
              const out = [buildClearCookie(isHttps, crossSubdomain)];
              const domainAttr = resolveCookieDomainAttr(request, env);
              if (domainAttr) {
                out.push(`${buildClearCookie(isHttps, crossSubdomain)}; ${domainAttr}`);
              } else if (env.ALLOWED_ORIGIN) {
                try {
                  const allowedHost = new URL(env.ALLOWED_ORIGIN).hostname;
                  if (allowedHost && allowedHost !== "localhost" && allowedHost !== "127.0.0.1") {
                    out.push(`${buildClearCookie(isHttps, true)}; Domain=${allowedHost}`);
                  }
                } catch {}
              }
              return out;
            },
            readJsonBody,
            derivePasswordHash,
            createSessionToken,
            verifySessionToken,
            parseCookies,
            isRequestHttps,
            securityHeaders,
            jsonResponse,
            corsHeaders,
            fetchWeatherAtCoords,
            reverseGeocodeCity,
            guessNearestCityLabel,
            scheduleBackground: (promise) => scheduleBg(ctx, promise)
          })
        );
      }

      if (path === "/api/journal/expression/ingest" && method === "POST") {
        return withCors(
          await handleExpressionIngest(request, env, {
            jsonResponse,
            readJsonBody,
            timingSafeEqualString
          })
        );
      }

      // All endpoints below require a valid authenticated session
      if (!isServerConfigured(env)) {
        return withCors(jsonResponse({ error: "服务尚未完成密钥配置" }, 503));
      }

      const session = await checkAuth(request, env);
      if (!session) {
        // 1-RTT cold-boot support: /bootstrap 401 carries login-gate flags directly so frontend skips fallback /health!
        if (path === "/api/journal/bootstrap" && method === "GET") {
          const [googleQuickLoginEnabled, passkeyEnabled] = await Promise.all([
            isGoogleQuickLoginEnabled(env).catch(() => false),
            hasOwnerPasskey(env.DB)
          ]);
          return withCors(
            jsonResponse(
              {
                ok: false,
                authenticated: false,
                configured: isServerConfigured(env),
                googleQuickLoginEnabled,
                passkeyEnabled,
                sessionDays: 30,
                error: "未登录或登录已过期，请重新验证身份。"
              },
              401
            )
          );
        }
        return withCors(jsonResponse({ error: "未登录或登录已过期，请重新验证身份。" }, 401));
      }

      if (path === "/api/journal/desk" || path.startsWith("/api/journal/desk/")) {
        return withCors(await handleDeskRequest(request, env, path, method, jsonResponse, readJsonBody));
      }

      // Owner-Only Homepage Security & IP Blacklist Management (Strictly behind checkAuth!)
      if (path === "/api/journal/security/blacklist" && method === "GET") {
        await ensureSiteSecurityTables(env);
        const [blRes, tokenVer] = await Promise.all([
          env.DB
            .prepare("SELECT ip, fail_count, reason, user_agent, country, blocked_at FROM site_ip_blacklist ORDER BY blocked_at DESC LIMIT 200")
            .all(),
          getHomeTokenVersion(env)
        ]);
        return withCors(
          jsonResponse({
            ok: true,
            currentIp: getClientIp(request),
            tokenVersion: tokenVer,
            blacklist: blRes.results || []
          })
        );
      }

      if (path === "/api/journal/security/blacklist/unblock" && method === "POST") {
        await ensureSiteSecurityTables(env);
        const parsed = await readJsonBody(request);
        if (parsed.error) return withCors(jsonResponse({ error: parsed.error }, parsed.status));
        if (parsed.data?.all === true) {
          await env.DB.prepare("DELETE FROM site_ip_blacklist").run();
          await env.DB.prepare("DELETE FROM login_attempts WHERE ip_key LIKE 'site_home:%'").run();
          return withCors(jsonResponse({ ok: true, clearedAll: true }));
        }
        const targetIp = String(parsed.data?.ip || "").trim().slice(0, 64);
        if (!targetIp) return withCors(jsonResponse({ error: "缺少待解除的 IP 地址" }, 400));
        await env.DB.prepare("DELETE FROM site_ip_blacklist WHERE ip = ?").bind(targetIp).run();
        await env.DB.prepare("DELETE FROM login_attempts WHERE ip_key = ? OR ip_key = ?").bind(`site_home:${targetIp}`, targetIp).run();
        return withCors(jsonResponse({ ok: true, unblockedIp: targetIp }));
      }

      if (path === "/api/journal/security/blacklist/block" && method === "POST") {
        await ensureSiteSecurityTables(env);
        const parsed = await readJsonBody(request);
        if (parsed.error) return withCors(jsonResponse({ error: parsed.error }, parsed.status));
        const targetIp = String(parsed.data?.ip || "").trim().slice(0, 64);
        if (!targetIp) return withCors(jsonResponse({ error: "请输入有效的 IP 地址" }, 400));
        if (targetIp === getClientIp(request)) {
          return withCors(jsonResponse({ error: "不能手动封禁你当前正在使用的 IP" }, 400));
        }
        const reason = String(parsed.data?.reason || "manual_owner_block").trim().slice(0, 64);
        const nowIso = new Date().toISOString();
        await env.DB
          .prepare(
            `INSERT INTO site_ip_blacklist (ip, fail_count, reason, user_agent, country, blocked_at)
             VALUES (?, 2, ?, 'manual', '', ?)
             ON CONFLICT(ip) DO UPDATE SET reason = excluded.reason, blocked_at = excluded.blocked_at`
          )
          .bind(targetIp, reason, nowIso)
          .run();
        return withCors(jsonResponse({ ok: true, blockedIp: targetIp }));
      }

      if (path === "/api/journal/security/revoke-visitors" && method === "POST") {
        await ensureSiteSecurityTables(env);
        const curVer = await getHomeTokenVersion(env);
        const nextVer = curVer + 1;
        const nowIso = new Date().toISOString();
        const existing = await env.DB.prepare("SELECT key_hash, key_salt FROM site_access_config WHERE id = 'homepage'").first().catch(() => null);
        await env.DB
          .prepare(
            `INSERT INTO site_access_config (id, key_hash, key_salt, token_version, updated_at)
             VALUES ('homepage', ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET token_version = excluded.token_version, updated_at = excluded.updated_at`
          )
          .bind(existing?.key_hash || "", existing?.key_salt || "", nextVer, nowIso)
          .run();
        return withCors(jsonResponse({ ok: true, tokenVersion: nextVer }));
      }

      if (path === "/api/journal/security/homepage-key" && method === "POST") {
        await ensureSiteSecurityTables(env);
        const parsed = await readJsonBody(request);
        if (parsed.error) return withCors(jsonResponse({ error: parsed.error }, parsed.status));
        const newKey = typeof parsed.data?.key === "string" ? parsed.data.key.trim() : "";
        if (newKey.length < 8 || newKey.length > 128) {
          return withCors(jsonResponse({ error: "访问口令长度需在 8 到 128 位之间" }, 400));
        }
        const saltBytes = new Uint8Array(16);
        crypto.getRandomValues(saltBytes);
        const saltHex = bytesToHex(saltBytes);
        const hashHex = await derivePasswordHash(newKey, saltHex, PBKDF2_ITERATIONS);
        const curVer = await getHomeTokenVersion(env);
        const nextVer = parsed.data?.revokeAll === false ? curVer : curVer + 1;
        const nowIso = new Date().toISOString();
        await env.DB
          .prepare(
            `INSERT INTO site_access_config (id, key_hash, key_salt, token_version, updated_at)
             VALUES ('homepage', ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET key_hash = excluded.key_hash, key_salt = excluded.key_salt, token_version = excluded.token_version, updated_at = excluded.updated_at`
          )
          .bind(hashHex, saltHex, nextVer, nowIso)
          .run();
        return withCors(jsonResponse({ ok: true, tokenVersion: nextVer, updatedAt: nowIso }));
      }

      if (path === "/api/journal/expression" || path.startsWith("/api/journal/expression/")) {
        return withCors(
          await handleExpressionRequest(request, env, path, method, {
            jsonResponse,
            readJsonBody
          })
        );
      }

      if (path === "/api/journal/auth/me" && method === "GET") {
        const renewedCookie = await maybeBuildSlidingSessionCookie(request, env, session);
        const expiresAt = renewedCookie
          ? (Math.floor(Date.now() / 1000) + REMEMBER_SESSION_SECONDS) * 1000
          : session.exp * 1000;
        return withCors(
          jsonResponse(
            {
              authenticated: true,
              user: { username: session.sub },
              expiresAt
            },
            200,
            renewedCookie ? { "Set-Cookie": renewedCookie } : {}
          )
        );
      }

      if (path === "/api/journal/bootstrap" && method === "GET") {
        return withCors(await handleBootstrap(request, env, session));
      }

      if (path === "/api/journal/entries" && method === "GET") {
        const res = await env.DB.prepare("SELECT * FROM entries ORDER BY entry_date DESC, updated_at DESC").all();
        return withCors(jsonResponse({ entries: (res.results || []).map(hydrateEntry) }));
      }

      if (path === "/api/journal/entries" && method === "POST") {
        const resp = await handleCreateEntry(request, env);
        if (resp.ok) {
          const cloneData = await resp.clone().json().catch(() => null);
          if (cloneData?.entry) scheduleBg(ctx, mirrorEntryToDrive(env, cloneData.entry));
        }
        return withCors(resp);
      }

      if (path === "/api/journal/entries/quick" && method === "POST") {
        const resp = await handleQuickCapture(request, env);
        if (resp.ok) {
          const cloneData = await resp.clone().json().catch(() => null);
          if (cloneData?.entry) scheduleBg(ctx, mirrorEntryToDrive(env, cloneData.entry));
        }
        return withCors(resp);
      }

      const entryMatch = path.match(/^\/api\/journal\/entries\/([^/]+)$/);
      if (entryMatch) {
        const entryId = decodeURIComponent(entryMatch[1]);
        if (method === "PUT") {
          const resp = await handleUpdateEntry(request, env, entryId);
          if (resp.ok) {
            const cloneData = await resp.clone().json().catch(() => null);
            if (cloneData?.entry) scheduleBg(ctx, mirrorEntryToDrive(env, cloneData.entry));
          }
          return withCors(resp);
        }
        if (method === "DELETE") {
          await env.DB.prepare("DELETE FROM entries WHERE id = ?").bind(entryId).run();
          // Cascade-clean child annotations and unlink insights so zero orphan rows remain
          try { await env.DB.prepare("DELETE FROM annotations WHERE entry_id = ?").bind(entryId).run(); } catch {}
          try { await env.DB.prepare("UPDATE insights SET source_entry_id = NULL WHERE source_entry_id = ?").bind(entryId).run(); } catch {}
          scheduleBg(ctx, trashDriveEntity(env, `entry:${entryId}`));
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
        const resp = await handleCreateInsight(request, env);
        if (resp.ok) {
          const cloneData = await resp.clone().json().catch(() => null);
          if (cloneData?.insight) scheduleBg(ctx, mirrorInsightToDrive(env, cloneData.insight));
        }
        return withCors(resp);
      }

      const insightMatch = path.match(/^\/api\/journal\/insights\/([^/]+)$/);
      if (insightMatch) {
        const insightId = decodeURIComponent(insightMatch[1]);
        if (method === "PUT") {
          const resp = await handleUpdateInsight(request, env, insightId);
          if (resp.ok) {
            const cloneData = await resp.clone().json().catch(() => null);
            if (cloneData?.insight) scheduleBg(ctx, mirrorInsightToDrive(env, cloneData.insight));
          }
          return withCors(resp);
        }
        if (method === "DELETE") {
          await env.DB.prepare("DELETE FROM insights WHERE id = ?").bind(insightId).run();
          scheduleBg(ctx, trashDriveEntity(env, `insight:${insightId}`));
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

      if (path === "/api/journal/live-weather" && method === "GET") {
        return withCors(await handleLiveWeather(request, env));
      }

      if (path === "/api/journal/scholar-letter" && method === "POST") {
        return withCors(await handleScholarLetter(request, env));
      }

      if (path === "/api/journal/diaries" && method === "GET") {
        await ensureDiaryTable(env.DB);
        const res = await env.DB.prepare("SELECT * FROM diaries ORDER BY diary_date DESC, created_at DESC").all();
        return withCors(jsonResponse({ diaries: (res.results || []).map(hydrateDiary) }));
      }

      if (path === "/api/journal/diaries" && method === "POST") {
        const resp = await handleCreateDiary(request, env);
        if (resp.ok) {
          const cloneData = await resp.clone().json().catch(() => null);
          if (cloneData?.diary) scheduleBg(ctx, mirrorDiaryToDrive(env, cloneData.diary));
        }
        return withCors(resp);
      }

      const diaryMatch = path.match(/^\/api\/journal\/diaries\/([^/]+)$/);
      if (diaryMatch) {
        const diaryId = decodeURIComponent(diaryMatch[1]);
        if (method === "PUT") {
          const resp = await handleUpdateDiary(request, env, diaryId);
          if (resp.ok) {
            const cloneData = await resp.clone().json().catch(() => null);
            if (cloneData?.diary) scheduleBg(ctx, mirrorDiaryToDrive(env, cloneData.diary));
          }
          return withCors(resp);
        }
        if (method === "DELETE") {
          await ensureDiaryTable(env.DB);
          await env.DB.prepare("DELETE FROM diaries WHERE id = ?").bind(diaryId).run();
          scheduleBg(ctx, trashDriveEntity(env, `diary:${diaryId}`));
          return withCors(jsonResponse({ ok: true, id: diaryId }));
        }
      }

      if (path === "/api/journal/analytics" && method === "GET") {
        return withCors(await handleAnalyticsDashboard(request, env));
      }

      if (path === "/api/journal/analytics/config" && method === "PUT") {
        const resp = await handleAnalyticsConfigSave(request, env);
        await purgeSiteSummaryCache();
        return withCors(resp);
      }

      if (path === "/api/journal/analytics/export" && method === "GET") {
        return withCors(await handleAnalyticsExport(request, env));
      }

      if (path === "/api/journal/analytics/clear" && method === "POST") {
        const resp = await handleAnalyticsClear(request, env);
        await purgeSiteSummaryCache();
        return withCors(resp);
      }

      if (path === "/api/journal/export" && method === "GET") {
        return withCors(await handleExport(request, env));
      }

      if (path === "/api/journal/import" && method === "POST") {
        return withCors(await handleImport(request, env));
      }

      if (path === "/api/journal/resume-workspace" && method === "GET") {
        return withCors(await handleGetResumeWorkspace(env));
      }

      if (path === "/api/journal/resume-workspace" && method === "PUT") {
        return withCors(await handleSaveResumeWorkspace(request, env));
      }

      if (path === "/api/journal/resume-shares" && method === "GET") {
        return withCors(await handleListResumeShares(env));
      }

      if (path === "/api/journal/resume-shares" && method === "POST") {
        return withCors(await handleCreateResumeShare(request, env, readJsonBody));
      }

      const shareRevokeMatch = path.match(/^\/api\/journal\/resume-shares\/([^/]+)$/);
      if (shareRevokeMatch && method === "DELETE") {
        return withCors(
          await handleRevokeResumeShare(env, decodeURIComponent(shareRevokeMatch[1]))
        );
      }

      if (path === "/api/journal/reader/state" && method === "GET") {
        return withCors(await handleGetReaderState(env));
      }

      const readerBookMatch = path.match(/^\/api\/journal\/reader\/books\/([^/]+)$/);
      if (readerBookMatch) {
        const bookKey = decodeURIComponent(readerBookMatch[1]);
        if (method === "PUT") return withCors(await handleUpsertReaderBook(request, env, bookKey));
        if (method === "DELETE") return withCors(await handleDeleteReaderBook(request, env, bookKey));
      }

      if (path === "/api/journal/reader/highlights" && method === "POST") {
        const resp = await handleCreateReaderHighlight(request, env);
        if (resp.ok) {
          const cloneData = await resp.clone().json().catch(() => null);
          if (cloneData?.highlight?.bookKey) {
            scheduleBg(ctx, mirrorBookNotesToDrive(env, cloneData.highlight.bookKey));
          }
        }
        return withCors(resp);
      }

      const readerHighlightMatch = path.match(/^\/api\/journal\/reader\/highlights\/([^/]+)$/);
      if (readerHighlightMatch) {
        const hlId = decodeURIComponent(readerHighlightMatch[1]);
        if (method === "PUT") {
          const resp = await handleUpdateReaderHighlight(request, env, hlId);
          if (resp.ok) {
            const cloneData = await resp.clone().json().catch(() => null);
            if (cloneData?.highlight?.bookKey) {
              scheduleBg(ctx, mirrorBookNotesToDrive(env, cloneData.highlight.bookKey));
            }
          }
          return withCors(resp);
        }
        if (method === "DELETE") {
          const { resp, bookKey } = await handleDeleteReaderHighlight(env, hlId);
          if (bookKey) scheduleBg(ctx, mirrorBookNotesToDrive(env, bookKey));
          return withCors(resp);
        }
      }

      // Google Ecosystem Routes (OAuth status/settings/disconnect + Calendar + Drive + E-Book Cloud Vault)
      if (path === "/api/journal/google/status" && method === "GET") {
        return withCors(await handleGoogleStatus(request, env));
      }

      if (path === "/api/journal/google/settings" && method === "PUT") {
        return withCors(await handleGoogleSettingsSave(request, env, readJsonBody));
      }

      if (path === "/api/journal/google/disconnect" && method === "POST") {
        return withCors(await handleGoogleDisconnect(env));
      }

      if (path === "/api/journal/google/calendar/events" && method === "GET") {
        return withCors(await handleGoogleCalendarEvents(request, env));
      }

      if (path === "/api/journal/google/calendar/events" && method === "POST") {
        return withCors(await handleGoogleCalendarCreateEvent(request, env, readJsonBody));
      }

      if (path === "/api/journal/google/calendar/month-density" && method === "GET") {
        return withCors(await handleGoogleCalendarMonthDensity(request, env));
      }

      if (path === "/api/journal/google/drive/sync-all" && method === "POST") {
        return withCors(
          await handleGoogleDriveSyncAll(env, {
            ensureDiaryTable,
            ensureReaderTables,
            hydrateEntry,
            hydrateDiary,
            hydrateInsight
          })
        );
      }

      if (path === "/api/journal/google/drive/sync-couple" && method === "POST") {
        return withCors(await handleGoogleDriveSyncCoupleBatch(request, env));
      }

      if (path === "/api/journal/google/drive/pull-diaries" && method === "POST") {
        return withCors(
          await handleGoogleDrivePullDiaries(env, {
            ensureDiaryTable,
            hydrateDiary
          })
        );
      }

      const googleDriveBookMatch = path.match(/^\/api\/journal\/google\/drive\/books\/([^/]+)$/);
      if (googleDriveBookMatch) {
        const bookKey = decodeURIComponent(googleDriveBookMatch[1]);
        if (method === "POST") return withCors(await handleGoogleDriveUploadBook(request, env, bookKey));
        if (method === "GET") return withCors(await handleGoogleDriveDownloadBook(env, bookKey));
      }

      return withCors(jsonResponse({ error: "API 路由不存在" }, 404));
    } catch (error) {
      if (error instanceof URIError) {
        return withCors(jsonResponse({ error: "无效的 URL 编码参数" }, 400));
      }
      console.error(
        "[journal-worker-error]",
        `${error?.name || typeof error}: ${error?.message || String(error)}`,
        error?.stack || ""
      );
      return withCors(jsonResponse({ error: "服务器内部错误，请稍后重试。" }, 500));
    }
  }
};
