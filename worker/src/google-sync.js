/**
 * Warm Study Sanctuary — Google Ecosystem Integration (OAuth 2.0 + Calendar + Drive + E-Book Cloud Vault)
 * Zero runtime dependencies; runs identically on Cloudflare Workers (D1) and Node.js 24 (local SQLite).
 *
 * Security invariants:
 * - OAuth tokens are AES-256-GCM encrypted at rest using a key derived from SESSION_SECRET.
 * - Minimal Google scopes: openid email profile calendar.events drive.file (never full-drive).
 * - Single-use 256-bit CSRF state + HttpOnly SameSite=Lax double-submit nonce cookie.
 * - Locked E2EE diaries are NEVER uploaded in plaintext to Google Drive.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const OAUTH_NONCE_COOKIE = "google_oauth_nonce";
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const CALENDAR_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_DRIVE_BOOK_BYTES = 45 * 1024 * 1024; // 45 MB safety cap for Worker memory

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/drive.file"
].join(" ");

export const DEFAULT_GOOGLE_SETTINGS = {
  autoDriveSync: true,
  syncEncryptedDiaries: "skip", // "skip" | "ciphertext"
  autoSyncBooks: true,
  calendarWriteFocus: true,
  allowGoogleQuickLogin: true,
  googleLoginDisabled: false
};

const ALLOWED_NEXT_PATHS = new Map([
  ["/", "/"],
  ["/index.html", "/"],
  ["/journal", "/journal/"],
  ["/journal/", "/journal/"],
  ["/journal/index.html", "/journal/"],
  ["/resume", "/resume/"],
  ["/resume/", "/resume/"],
  ["/resume/index.html", "/resume/"],
  ["/stats", "/stats/"],
  ["/stats/", "/stats/"],
  ["/stats/index.html", "/stats/"],
  ["/withnana", "/withnana/"],
  ["/withnana/", "/withnana/"],
  ["/withnana/index.html", "/withnana/"],
  ["/gym", "/gym/"],
  ["/gym/", "/gym/"],
  ["/gym/index.html", "/gym/"],
  ["/desk", "/desk/"],
  ["/desk/", "/desk/"],
  ["/desk/index.html", "/desk/"]
]);

const NEXT_PATH_LABELS = {
  "/": "学术主页",
  "/journal/": "午后书房",
  "/resume/": "简历工坊",
  "/stats/": "访客观测台",
  "/withnana/": "千里暖居",
  "/gym/": "栖光运动间",
  "/desk/": "个人工作台"
};

export function sanitizeNextPath(raw, fallback = "/journal/") {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  const pathOnly = trimmed.split(/[?#]/)[0];
  return ALLOWED_NEXT_PATHS.get(pathOnly) || fallback;
}

function securityHeaders(extra = {}) {
  const cacheCtrl = extra["Cache-Control"] ?? extra["cache-control"];
  const wantsNoCache = !cacheCtrl || /no-store|no-cache/i.test(String(cacheCtrl));
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    ...(wantsNoCache ? { Pragma: "no-cache" } : {}),
    ...extra
  };
}

function toShanghaiDateStr(raw, fallback = "") {
  if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return raw.trim();
  const ms = typeof raw === "number" ? raw : Date.parse(String(raw || ""));
  if (!Number.isFinite(ms)) {
    return fallback || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }
  return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function toShanghaiDateTimeStr(raw) {
  const ms = typeof raw === "number" ? raw : Date.parse(String(raw || ""));
  if (!Number.isFinite(ms)) return String(raw || "").slice(0, 16).replace("T", " ");
  return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
}

async function cancelBodyQuietly(res) {
  try {
    await res?.body?.cancel();
  } catch {}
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

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: securityHeaders({
      "Content-Type": "application/json; charset=utf-8",
      ...extraHeaders
    })
  });
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function toBase64(bytes) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function fromBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function timingSafeEqualString(a, b) {
  const ab = textEncoder.encode(String(a || ""));
  const bb = textEncoder.encode(String(b || ""));
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (!k) continue;
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}

function sanitizeFileSegment(name, fallback = "untitled") {
  const cleaned = String(name || "")
    .replace(/[\\/:*?"<>|\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

function getGoogleFetcher(env) {
  return typeof env.__GOOGLE_FETCH === "function" ? env.__GOOGLE_FETCH : fetch;
}

export function isGoogleConfigured(env) {
  return Boolean(
    env &&
      typeof env.GOOGLE_CLIENT_ID === "string" &&
      env.GOOGLE_CLIENT_ID.trim().length > 6 &&
      typeof env.GOOGLE_CLIENT_SECRET === "string" &&
      env.GOOGLE_CLIENT_SECRET.trim().length > 6
  );
}

export function resolveGoogleCallbackUrl(request, env) {
  if (env.GOOGLE_REDIRECT_URI && env.GOOGLE_REDIRECT_URI.trim()) {
    return env.GOOGLE_REDIRECT_URI.trim();
  }
  const reqUrl = new URL(request.url);
  if (env.ALLOWED_ORIGIN && reqUrl.hostname !== "127.0.0.1" && reqUrl.hostname !== "localhost") {
    return `${env.ALLOWED_ORIGIN.replace(/\/+$/, "")}/api/journal/google/callback`;
  }
  return `${reqUrl.origin}/api/journal/google/callback`;
}

function resolveJournalReturnOrigin(request, env) {
  const reqUrl = new URL(request.url);
  if (env.ALLOWED_ORIGIN && reqUrl.hostname !== "127.0.0.1" && reqUrl.hostname !== "localhost") {
    return env.ALLOWED_ORIGIN.replace(/\/+$/, "");
  }
  return reqUrl.origin;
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

/* ============================================================================
   1. AES-256-GCM TOKEN ENCRYPTION AT REST
   ============================================================================ */
async function deriveTokenAesKey(sessionSecret) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    textEncoder.encode(`warm-study-google-oauth-v1:${sessionSecret}`)
  );
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function encryptTokenPayload(payload, sessionSecret) {
  const key = await deriveTokenAesKey(sessionSecret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = textEncoder.encode(JSON.stringify(payload));
  const ctBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain);
  return JSON.stringify({
    v: 1,
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(ctBuf))
  });
}

async function decryptTokenPayload(encJson, sessionSecret) {
  const parsed = typeof encJson === "string" ? JSON.parse(encJson) : encJson;
  if (!parsed?.iv || !parsed?.ct) throw new Error("Encrypted token payload malformed");
  const key = await deriveTokenAesKey(sessionSecret);
  const iv = fromBase64(parsed.iv);
  const ct = fromBase64(parsed.ct);
  const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
  return JSON.parse(textDecoder.decode(plainBuf));
}

/* ============================================================================
   2. D1 SCHEMA INITIALIZATION
   ============================================================================ */
const googleSchemaByDb = new WeakSet();

export async function ensureGoogleTables(db) {
  if (!db || googleSchemaByDb.has(db)) return;
  await d1BatchSql(db, [
    `CREATE TABLE IF NOT EXISTS google_connections (
      id TEXT PRIMARY KEY,
      google_sub TEXT NOT NULL,
      email TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      scopes TEXT NOT NULL DEFAULT '',
      token_enc_json TEXT NOT NULL,
      drive_root_id TEXT DEFAULT NULL,
      drive_folders_json TEXT NOT NULL DEFAULT '{}',
      sync_settings_json TEXT NOT NULL DEFAULT '{}',
      last_drive_sync_at TEXT DEFAULT NULL,
      last_calendar_sync_at TEXT DEFAULT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS google_drive_map (
      entity_key TEXT PRIMARY KEY,
      drive_file_id TEXT NOT NULL,
      folder_name TEXT NOT NULL,
      file_name TEXT NOT NULL,
      local_updated_at TEXT NOT NULL,
      drive_modified_time TEXT DEFAULT NULL,
      synced_at TEXT NOT NULL
    )`,
    "CREATE INDEX IF NOT EXISTS idx_google_drive_file_id ON google_drive_map(drive_file_id)",
    "CREATE INDEX IF NOT EXISTS idx_google_drive_folder_name ON google_drive_map(folder_name, file_name)",
    `CREATE TABLE IF NOT EXISTS google_calendar_cache (
      cache_key TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      fetched_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS oauth_states (
      state TEXT PRIMARY KEY,
      nonce TEXT NOT NULL,
      intent TEXT NOT NULL,
      next_path TEXT NOT NULL DEFAULT '/journal/',
      created_at INTEGER NOT NULL
    )`,
    "CREATE INDEX IF NOT EXISTS idx_oauth_states_created ON oauth_states(created_at)"
  ]);

  try {
    const cols = await db.prepare("PRAGMA table_info(oauth_states)").all();
    const hasNextPath = (cols.results || []).some((c) => c && c.name === "next_path");
    if (!hasNextPath) {
      await db
        .prepare("ALTER TABLE oauth_states ADD COLUMN next_path TEXT NOT NULL DEFAULT '/journal/'")
        .run();
    }
  } catch {
    try {
      await db
        .prepare("ALTER TABLE oauth_states ADD COLUMN next_path TEXT NOT NULL DEFAULT '/journal/'")
        .run();
    } catch {
      // Column already exists
    }
  }
  googleSchemaByDb.add(db);
}

function hydrateConnection(row) {
  if (!row) return null;
  let folders = {};
  let settings = { ...DEFAULT_GOOGLE_SETTINGS };
  try {
    folders = row.drive_folders_json ? JSON.parse(row.drive_folders_json) : {};
  } catch {}
  try {
    const parsed = row.sync_settings_json ? JSON.parse(row.sync_settings_json) : {};
    const explicitDisabled = parsed.googleLoginDisabled === true;
    settings = {
      ...DEFAULT_GOOGLE_SETTINGS,
      ...parsed,
      allowGoogleQuickLogin: !explicitDisabled,
      googleLoginDisabled: explicitDisabled
    };
  } catch {}
  return {
    id: row.id,
    googleSub: row.google_sub,
    email: row.email,
    displayName: row.display_name || "",
    avatarUrl: row.avatar_url || "",
    scopes: row.scopes || "",
    tokenEncJson: row.token_enc_json,
    driveRootId: row.drive_root_id || null,
    driveFolders: folders,
    settings,
    lastDriveSyncAt: row.last_drive_sync_at || null,
    lastCalendarSyncAt: row.last_calendar_sync_at || null,
    updatedAt: row.updated_at
  };
}

async function getPrimaryConnection(db) {
  await ensureGoogleTables(db);
  const row = await db.prepare("SELECT * FROM google_connections WHERE id = 'primary'").first();
  return hydrateConnection(row);
}

export async function isGoogleQuickLoginEnabled(env) {
  if (!isGoogleConfigured(env) || !env.DB) return false;
  try {
    const conn = await getPrimaryConnection(env.DB);
    return Boolean(conn && conn.settings?.allowGoogleQuickLogin !== false);
  } catch {
    return false;
  }
}

export async function getDriveBookMap(db) {
  await ensureGoogleTables(db);
  const res = await db
    .prepare("SELECT entity_key, drive_file_id, file_name, synced_at FROM google_drive_map WHERE entity_key LIKE 'book:%'")
    .all();
  const map = new Map();
  for (const row of res.results || []) {
    const bookKey = row.entity_key.slice(5);
    map.set(bookKey, {
      driveFileId: row.drive_file_id,
      fileName: row.file_name,
      syncedAt: row.synced_at
    });
  }
  return map;
}

/* ============================================================================
   3. OAUTH 2.0 ACCOUNT BINDING, QUICK LOGIN, SETTINGS & DISCONNECT
   ============================================================================ */
export async function handleGoogleStatus(request, env) {
  const configured = isGoogleConfigured(env);
  const callbackUrl = resolveGoogleCallbackUrl(request, env);
  const conn = await getPrimaryConnection(env.DB);
  if (!conn) {
    return jsonResponse({
      ok: true,
      configured,
      connected: false,
      account: null,
      settings: { ...DEFAULT_GOOGLE_SETTINGS },
      callbackUrl
    });
  }
  return jsonResponse({
    ok: true,
    configured,
    connected: true,
    account: {
      email: conn.email,
      displayName: conn.displayName,
      avatarUrl: conn.avatarUrl,
      scopes: conn.scopes
    },
    settings: conn.settings,
    driveRootId: conn.driveRootId,
    lastDriveSyncAt: conn.lastDriveSyncAt,
    lastCalendarSyncAt: conn.lastCalendarSyncAt,
    callbackUrl
  });
}

export async function handleGoogleAuthStart(request, env, session) {
  if (!isGoogleConfigured(env)) {
    return jsonResponse(
      { error: "尚未在 Cloudflare Worker 配置 GOOGLE_CLIENT_ID 与 GOOGLE_CLIENT_SECRET。" },
      503
    );
  }
  const reqUrl = new URL(request.url);
  const intent = reqUrl.searchParams.get("intent") === "login" ? "login" : "bind";
  const nextPath = intent === "login" ? sanitizeNextPath(reqUrl.searchParams.get("next"), "/journal/") : "/journal/";

  if (intent === "bind" && !session) {
    return jsonResponse({ error: "请先登录书房后再绑定 Google 账号" }, 401);
  }
  if (intent === "login") {
    const allowed = await isGoogleQuickLoginEnabled(env);
    if (!allowed) {
      return jsonResponse({ error: "尚未开启已绑定 Google 账号一键快捷登录" }, 403);
    }
  }

  await ensureGoogleTables(env.DB);
  const now = Date.now();
  // Prune expired OAuth states
  await env.DB.prepare("DELETE FROM oauth_states WHERE created_at < ?").bind(now - OAUTH_STATE_TTL_MS).run();

  const state = bytesToHex(crypto.getRandomValues(new Uint8Array(24)));
  const nonce = bytesToHex(crypto.getRandomValues(new Uint8Array(24)));
  await env.DB
    .prepare("INSERT INTO oauth_states (state, nonce, intent, next_path, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(state, nonce, intent, nextPath, now)
    .run();

  const callbackUrl = resolveGoogleCallbackUrl(request, env);
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", env.GOOGLE_CLIENT_ID.trim());
  authUrl.searchParams.set("redirect_uri", callbackUrl);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", GOOGLE_SCOPES);
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("include_granted_scopes", "true");
  authUrl.searchParams.set("prompt", intent === "bind" ? "consent" : "select_account");
  authUrl.searchParams.set("state", state);

  const isHttps = reqUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  const domainAttr = resolveCookieDomainAttr(request, env);
  const nonceCookie = [
    `${OAUTH_NONCE_COOKIE}=${encodeURIComponent(nonce)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=600",
    ...(domainAttr ? [domainAttr] : []),
    ...(isHttps ? ["Secure"] : [])
  ].join("; ");

  return new Response(null, {
    status: 302,
    headers: securityHeaders({
      Location: authUrl.toString(),
      "Set-Cookie": nonceCookie
    })
  });
}

function htmlRedirectPage(targetUrl, extraHeaders = {}, label = "午后书房") {
  const safeHref = String(targetUrl || "/journal/").replace(/"/g, "&quot;");
  const safeLabel = String(label || "午后书房").replace(/[<>]/g, "");
  return new Response(
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${safeHref}"><title>正在返回${safeLabel}…</title></head><body style="font-family:serif;background:#F6F1EA;color:#2E241C;display:grid;place-items:center;height:100vh;margin:0;"><p>正在返回${safeLabel}…</p><script>window.location.replace(${JSON.stringify(targetUrl)});</script></body></html>`,
    {
      status: 200,
      headers: securityHeaders({
        "Content-Type": "text/html; charset=utf-8",
        ...extraHeaders
      })
    }
  );
}

export async function handleGoogleCallback(request, env, deps) {
  const returnOrigin = resolveJournalReturnOrigin(request, env);
  const reqUrl = new URL(request.url);
  const isHttps = reqUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  const domainAttr = resolveCookieDomainAttr(request, env);
  const clearNonce = [
    `${OAUTH_NONCE_COOKIE}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    ...(domainAttr ? [domainAttr] : []),
    ...(isHttps ? ["Secure"] : [])
  ].join("; ");

  const errorParam = reqUrl.searchParams.get("error");
  const code = reqUrl.searchParams.get("code") || "";
  const state = reqUrl.searchParams.get("state") || "";

  await ensureGoogleTables(env.DB);
  let stateRow = null;
  if (state) {
    stateRow = await env.DB.prepare("SELECT * FROM oauth_states WHERE state = ?").bind(state).first();
    if (stateRow) {
      await env.DB.prepare("DELETE FROM oauth_states WHERE state = ?").bind(state).run();
    }
  }
  const cookies = parseCookies(request.headers.get("cookie") || "");
  const cookieNonce = cookies[OAUTH_NONCE_COOKIE] || "";
  const isStateAuthentic = Boolean(
    stateRow &&
      Date.now() - Number(stateRow.created_at) <= OAUTH_STATE_TTL_MS &&
      timingSafeEqualString(stateRow.nonce, cookieNonce)
  );
  const targetPath =
    isStateAuthentic && stateRow?.intent === "login"
      ? sanitizeNextPath(stateRow.next_path, "/journal/")
      : "/journal/";
  const targetLabel = NEXT_PATH_LABELS[targetPath] || "午后书房";

  if (errorParam) {
    return htmlRedirectPage(`${returnOrigin}${targetPath}?google=cancelled`, { "Set-Cookie": clearNonce }, targetLabel);
  }

  if (!code || !state || !isGoogleConfigured(env)) {
    return htmlRedirectPage(`${returnOrigin}${targetPath}?google=error`, { "Set-Cookie": clearNonce }, targetLabel);
  }

  if (!isStateAuthentic) {
    return htmlRedirectPage(`${returnOrigin}/journal/?google=state_invalid`, { "Set-Cookie": clearNonce }, "午后书房");
  }

  const fetcher = getGoogleFetcher(env);
  const callbackUrl = resolveGoogleCallbackUrl(request, env);

  // Exchange authorization code for tokens
  const tokenRes = await fetcher("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID.trim(),
      client_secret: env.GOOGLE_CLIENT_SECRET.trim(),
      redirect_uri: callbackUrl,
      grant_type: "authorization_code"
    }).toString()
  });

  if (!tokenRes.ok) {
    await cancelBodyQuietly(tokenRes);
    return htmlRedirectPage(`${returnOrigin}${targetPath}?google=token_failed`, { "Set-Cookie": clearNonce }, targetLabel);
  }
  const tokenData = await tokenRes.json();
  const accessToken = tokenData.access_token || "";
  if (!accessToken) {
    return htmlRedirectPage(`${returnOrigin}${targetPath}?google=token_failed`, { "Set-Cookie": clearNonce }, targetLabel);
  }

  // Fetch Google user profile
  const userRes = await fetcher("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!userRes.ok) {
    await cancelBodyQuietly(userRes);
    return htmlRedirectPage(`${returnOrigin}${targetPath}?google=profile_failed`, { "Set-Cookie": clearNonce }, targetLabel);
  }
  const profile = await userRes.json();
  const googleSub = String(profile.sub || "").trim();
  const email = String(profile.email || "").trim().toLowerCase();
  if (!googleSub || !email) {
    return htmlRedirectPage(`${returnOrigin}${targetPath}?google=profile_failed`, { "Set-Cookie": clearNonce }, targetLabel);
  }

  const existing = await getPrimaryConnection(env.DB);

  // Intent A: Quick Login with already-bound owner Google account
  if (stateRow.intent === "login") {
    if (
      !existing ||
      existing.settings?.allowGoogleQuickLogin === false ||
      !timingSafeEqualString(existing.googleSub, googleSub) ||
      !timingSafeEqualString(existing.email.toLowerCase(), email)
    ) {
      return htmlRedirectPage(`${returnOrigin}${targetPath}?google=unauthorized`, { "Set-Cookie": clearNonce }, targetLabel);
    }
    const { token } = await deps.createSessionToken(
      env.JOURNAL_USERNAME.trim(),
      env.SESSION_SECRET,
      deps.rememberSeconds
    );
    const baseSessionCookie = deps.buildSessionCookie(token, deps.rememberSeconds, isHttps, Boolean(domainAttr));
    const sessionCookie = domainAttr ? `${baseSessionCookie}; ${domainAttr}` : baseSessionCookie;
    const headers = new Headers(securityHeaders({ "Content-Type": "text/html; charset=utf-8" }));
    headers.append("Set-Cookie", clearNonce);
    headers.append("Set-Cookie", sessionCookie);
    const destUrl = `${returnOrigin}${targetPath}`;
    return new Response(
      `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${destUrl.replace(/"/g, "&quot;")}"><title>欢迎归来…</title></head><body style="font-family:serif;background:#F6F1EA;color:#2E241C;display:grid;place-items:center;height:100vh;margin:0;"><p>身份已核验，正在进入${targetLabel}…</p><script>try{var p={type:"login",ts:Date.now(),r:Math.random().toString(36).slice(2,10)};if(typeof BroadcastChannel!=="undefined"){var ch=new BroadcastChannel("sanctuary-sso-v1");ch.postMessage(p);ch.close();}localStorage.setItem("sanctuary-sso-event",JSON.stringify(p));}catch(e){}window.location.replace(${JSON.stringify(destUrl)});</script></body></html>`,
      { status: 200, headers }
    );
  }

  // Intent B: Bind Google account to Study account
  let prevRefresh = "";
  if (existing && timingSafeEqualString(existing.googleSub, googleSub)) {
    try {
      const prevTokens = await decryptTokenPayload(existing.tokenEncJson, env.SESSION_SECRET);
      prevRefresh = prevTokens.refreshToken || "";
    } catch {}
  }

  const refreshToken = tokenData.refresh_token || prevRefresh;
  const expiresAt = Date.now() + Math.max(300, Number(tokenData.expires_in) || 3600) * 1000;
  const tokenEncJson = await encryptTokenPayload(
    { accessToken, refreshToken, expiresAt },
    env.SESSION_SECRET
  );

  const nowIso = new Date().toISOString();
  const nextSettings = existing?.settings ? { ...DEFAULT_GOOGLE_SETTINGS, ...existing.settings } : { ...DEFAULT_GOOGLE_SETTINGS };

  await env.DB
    .prepare(
      `INSERT INTO google_connections
       (id, google_sub, email, display_name, avatar_url, scopes, token_enc_json, drive_root_id,
        drive_folders_json, sync_settings_json, last_drive_sync_at, last_calendar_sync_at, updated_at)
       VALUES ('primary', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
        google_sub = excluded.google_sub,
        email = excluded.email,
        display_name = excluded.display_name,
        avatar_url = excluded.avatar_url,
        scopes = excluded.scopes,
        token_enc_json = excluded.token_enc_json,
        sync_settings_json = excluded.sync_settings_json,
        updated_at = excluded.updated_at`
    )
    .bind(
      googleSub,
      email,
      String(profile.name || "").trim().slice(0, 120),
      String(profile.picture || "").trim().slice(0, 500),
      String(tokenData.scope || GOOGLE_SCOPES).slice(0, 600),
      tokenEncJson,
      existing?.driveRootId || null,
      JSON.stringify(existing?.driveFolders || {}),
      JSON.stringify(nextSettings),
      existing?.lastDriveSyncAt || null,
      existing?.lastCalendarSyncAt || null,
      nowIso
    )
    .run();

  return htmlRedirectPage(`${returnOrigin}/journal/?google=connected`, { "Set-Cookie": clearNonce }, "午后书房");
}

export async function handleGoogleSettingsSave(request, env, readJsonBody) {
  const conn = await getPrimaryConnection(env.DB);
  if (!conn) return jsonResponse({ error: "请先绑定 Google 账号" }, 400);

  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const body = parsed.data || {};

  const nextAllowQuickLogin =
    body.allowGoogleQuickLogin !== undefined
      ? Boolean(body.allowGoogleQuickLogin)
      : conn.settings.allowGoogleQuickLogin;

  const next = {
    autoDriveSync: body.autoDriveSync !== undefined ? Boolean(body.autoDriveSync) : conn.settings.autoDriveSync,
    syncEncryptedDiaries:
      body.syncEncryptedDiaries === "ciphertext" || body.syncEncryptedDiaries === "skip"
        ? body.syncEncryptedDiaries
        : conn.settings.syncEncryptedDiaries,
    autoSyncBooks: body.autoSyncBooks !== undefined ? Boolean(body.autoSyncBooks) : conn.settings.autoSyncBooks,
    calendarWriteFocus:
      body.calendarWriteFocus !== undefined ? Boolean(body.calendarWriteFocus) : conn.settings.calendarWriteFocus,
    allowGoogleQuickLogin: nextAllowQuickLogin,
    googleLoginDisabled: !nextAllowQuickLogin
  };

  await env.DB
    .prepare("UPDATE google_connections SET sync_settings_json = ?, updated_at = ? WHERE id = 'primary'")
    .bind(JSON.stringify(next), new Date().toISOString())
    .run();

  return jsonResponse({ ok: true, settings: next });
}

export async function handleGoogleDisconnect(env) {
  const conn = await getPrimaryConnection(env.DB);
  if (conn) {
    try {
      const tokens = await decryptTokenPayload(conn.tokenEncJson, env.SESSION_SECRET);
      const tokenToRevoke = tokens.refreshToken || tokens.accessToken;
      if (tokenToRevoke) {
        const fetcher = getGoogleFetcher(env);
        const revRes = await fetcher(
          `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke)}`,
          { method: "POST" }
        ).catch(() => null);
        await cancelBodyQuietly(revRes);
      }
    } catch {}
  }
  await d1BatchWrite(env.DB, [
    env.DB.prepare("DELETE FROM google_connections WHERE id = 'primary'"),
    env.DB.prepare("DELETE FROM google_calendar_cache"),
    env.DB.prepare("DELETE FROM google_drive_map")
  ]);
  // Evict all in-isolate caches bound to the disconnected Google account
  _videoTokenCache = { token: "", expiresAtMs: 0 };
  _videoMetaCache.clear();
  musicListCache = { ts: 0, data: null };
  return jsonResponse({ ok: true });
}

/* ============================================================================
   4. AUTOMATIC ACCESS TOKEN REFRESH & AUTHENTICATED GOOGLE API CLIENT
   ============================================================================ */
async function getValidGoogleAccess(env) {
  if (!isGoogleConfigured(env)) return null;
  const conn = await getPrimaryConnection(env.DB);
  if (!conn) return null;

  const tokens = await decryptTokenPayload(conn.tokenEncJson, env.SESSION_SECRET);
  const now = Date.now();
  const storedExpMs = Number(tokens.expiresAt || 0);
  if (tokens.accessToken && storedExpMs > now + 120000) {
    return { conn, accessToken: tokens.accessToken, expiresAtMs: storedExpMs };
  }

  if (!tokens.refreshToken) {
    throw new Error("GOOGLE_REAUTH_REQUIRED");
  }

  const fetcher = getGoogleFetcher(env);
  const res = await fetcher("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID.trim(),
      client_secret: env.GOOGLE_CLIENT_SECRET.trim(),
      refresh_token: tokens.refreshToken,
      grant_type: "refresh_token"
    }).toString()
  });

  if (!res.ok) {
    await cancelBodyQuietly(res);
    throw new Error("GOOGLE_REAUTH_REQUIRED");
  }
  const refreshed = await res.json();
  const nextAccess = refreshed.access_token || "";
  if (!nextAccess) throw new Error("GOOGLE_REAUTH_REQUIRED");

  const nextPayload = {
    accessToken: nextAccess,
    refreshToken: refreshed.refresh_token || tokens.refreshToken,
    expiresAt: now + Math.max(300, Number(refreshed.expires_in) || 3600) * 1000
  };
  const nextEnc = await encryptTokenPayload(nextPayload, env.SESSION_SECRET);
  await env.DB
    .prepare("UPDATE google_connections SET token_enc_json = ?, updated_at = ? WHERE id = 'primary'")
    .bind(nextEnc, new Date().toISOString())
    .run();

  return { conn, accessToken: nextAccess, expiresAtMs: nextPayload.expiresAt };
}

/* ============================================================================
   5. GOOGLE CALENDAR TWO-WAY INTEGRATION
   ============================================================================ */
function normalizeCalendarEvent(ev) {
  const allDay = Boolean(ev.start?.date && !ev.start?.dateTime);
  const startRaw = ev.start?.dateTime || ev.start?.date || "";
  const endRaw = ev.end?.dateTime || ev.end?.date || "";

  let startTimeLabel = "全天";
  let endTimeLabel = "";
  let durationMinutes = 0;

  if (!allDay && startRaw) {
    const startMs = Date.parse(startRaw);
    const endMs = endRaw ? Date.parse(endRaw) : startMs + 3600 * 1000;
    if (Number.isFinite(startMs)) {
      const bjStart = new Date(startMs + 8 * 3600 * 1000);
      startTimeLabel = `${String(bjStart.getUTCHours()).padStart(2, "0")}:${String(bjStart.getUTCMinutes()).padStart(2, "0")}`;
      if (Number.isFinite(endMs) && endMs > startMs) {
        const bjEnd = new Date(endMs + 8 * 3600 * 1000);
        endTimeLabel = `${String(bjEnd.getUTCHours()).padStart(2, "0")}:${String(bjEnd.getUTCMinutes()).padStart(2, "0")}`;
        durationMinutes = Math.round((endMs - startMs) / 60000);
      }
    }
  }

  return {
    id: ev.id || "",
    summary: String(ev.summary || "（无标题日程）").trim(),
    description: String(ev.description || "").trim().slice(0, 600),
    location: String(ev.location || "").trim().slice(0, 180),
    start: startRaw,
    end: endRaw,
    allDay,
    startTimeLabel,
    endTimeLabel,
    durationMinutes,
    colorId: ev.colorId || "",
    htmlLink: ev.htmlLink || "",
    status: ev.status || "confirmed"
  };
}

export async function handleGoogleCalendarEvents(request, env) {
  let access;
  try {
    access = await getValidGoogleAccess(env);
  } catch (err) {
    if (err.message === "GOOGLE_REAUTH_REQUIRED") {
      return jsonResponse({ error: "Google 授权已失效，请在设置中重新连接账号。", needsReauth: true }, 401);
    }
    return jsonResponse({ error: "Google 凭证读取失败" }, 500);
  }
  if (!access) {
    return jsonResponse({ ok: true, connected: false, events: [] });
  }

  const reqUrl = new URL(request.url);
  const dateStr = reqUrl.searchParams.get("date") || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return jsonResponse({ error: "日期参数格式无效（需 YYYY-MM-DD）" }, 400);
  }
  const forceRefresh = reqUrl.searchParams.get("refresh") === "1";
  const cacheKey = `day:${dateStr}`;

  if (!forceRefresh) {
    const cached = await env.DB
      .prepare("SELECT payload_json, fetched_at FROM google_calendar_cache WHERE cache_key = ?")
      .bind(cacheKey)
      .first();
    if (cached && Date.now() - Number(cached.fetched_at) < CALENDAR_CACHE_TTL_MS) {
      try {
        return jsonResponse({
          ok: true,
          connected: true,
          date: dateStr,
          cached: true,
          events: JSON.parse(cached.payload_json)
        });
      } catch {}
    }
  }

  const timeMin = `${dateStr}T00:00:00+08:00`;
  const timeMax = `${dateStr}T23:59:59+08:00`;
  const calUrl = new URL("https://www.googleapis.com/calendar/v3/calendars/primary/events");
  calUrl.searchParams.set("timeMin", timeMin);
  calUrl.searchParams.set("timeMax", timeMax);
  calUrl.searchParams.set("singleEvents", "true");
  calUrl.searchParams.set("orderBy", "startTime");
  calUrl.searchParams.set("maxResults", "40");

  const fetcher = getGoogleFetcher(env);
  const res = await fetcher(calUrl.toString(), {
    headers: { Authorization: `Bearer ${access.accessToken}` }
  });
  if (!res.ok) {
    return jsonResponse({ error: "读取 Google 日历失败，请检查日历授权后重试。", statusCode: res.status }, 502);
  }
  const data = await res.json();
  const events = (data.items || [])
    .filter((ev) => ev.status !== "cancelled")
    .map(normalizeCalendarEvent);

  const nowMs = Date.now();
  await env.DB
    .prepare(
      `INSERT INTO google_calendar_cache (cache_key, payload_json, fetched_at)
       VALUES (?, ?, ?)
       ON CONFLICT(cache_key) DO UPDATE SET payload_json = excluded.payload_json, fetched_at = excluded.fetched_at`
    )
    .bind(cacheKey, JSON.stringify(events), nowMs)
    .run();

  await env.DB
    .prepare("UPDATE google_connections SET last_calendar_sync_at = ? WHERE id = 'primary'")
    .bind(new Date().toISOString())
    .run();

  return jsonResponse({ ok: true, connected: true, date: dateStr, cached: false, events });
}

export async function handleGoogleCalendarCreateEvent(request, env, readJsonBody) {
  let access;
  try {
    access = await getValidGoogleAccess(env);
  } catch {
    return jsonResponse({ error: "Google 授权已失效，请重新连接账号。", needsReauth: true }, 401);
  }
  if (!access) {
    return jsonResponse({ error: "请先在设置中绑定 Google 账号" }, 400);
  }

  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
  const body = parsed.data || {};

  const summary = String(body.summary || "").trim().slice(0, 180);
  const dateStr = String(body.date || "").trim();
  if (!summary || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return jsonResponse({ error: "请提供有效的日程标题与日期（YYYY-MM-DD）" }, 400);
  }

  const allDay = Boolean(body.allDay);
  const description = String(body.description || "来自午后书房 · Warm Study Sanctuary").trim().slice(0, 1000);
  const colorMap = { mit: "6", focus: "9", capsule: "11", custom: "2" };
  const colorId = colorMap[body.kind] || "6";

  let eventPayload;
  if (allDay) {
    // End date for Google Calendar all-day event is exclusive (+1 day)
    const nextDay = new Date(Date.parse(`${dateStr}T00:00:00Z`) + 86400 * 1000).toISOString().slice(0, 10);
    eventPayload = {
      summary,
      description,
      colorId,
      start: { date: dateStr },
      end: { date: nextDay }
    };
  } else {
    const startTime = /^\d{2}:\d{2}$/.test(String(body.startTime || "")) ? String(body.startTime) : "09:30";
    const durationMin = Math.max(15, Math.min(360, Math.floor(Number(body.durationMinutes) || 60)));
    const startDateTime = `${dateStr}T${startTime}:00+08:00`;
    const endMs = Date.parse(startDateTime) + durationMin * 60 * 1000;
    const bjEnd = new Date(endMs + 8 * 3600 * 1000);
    const endDateStr = bjEnd.toISOString().slice(0, 10);
    const endHHMM = `${String(bjEnd.getUTCHours()).padStart(2, "0")}:${String(bjEnd.getUTCMinutes()).padStart(2, "0")}`;
    eventPayload = {
      summary,
      description,
      colorId,
      start: { dateTime: startDateTime, timeZone: "Asia/Shanghai" },
      end: { dateTime: `${endDateStr}T${endHHMM}:00+08:00`, timeZone: "Asia/Shanghai" }
    };
  }

  const fetcher = getGoogleFetcher(env);
  const res = await fetcher("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${access.accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(eventPayload)
  });

  if (!res.ok) {
    return jsonResponse({ error: "写入 Google 日历失败，请稍后重试。" }, 502);
  }
  const created = await res.json();

  // Invalidate day & month caches
  await env.DB
    .prepare("DELETE FROM google_calendar_cache WHERE cache_key IN (?, ?)")
    .bind(`day:${dateStr}`, `month:${dateStr.slice(0, 7)}`)
    .run();

  return jsonResponse({ ok: true, event: normalizeCalendarEvent(created) }, 201);
}

export async function handleGoogleCalendarMonthDensity(request, env) {
  let access;
  try {
    access = await getValidGoogleAccess(env);
  } catch {
    return jsonResponse({ ok: true, connected: false, countsByDate: {}, totalEvents: 0, busyDays: 0 });
  }
  if (!access) {
    return jsonResponse({ ok: true, connected: false, countsByDate: {}, totalEvents: 0, busyDays: 0 });
  }

  const reqUrl = new URL(request.url);
  const monthStr = reqUrl.searchParams.get("month") || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(monthStr)) {
    return jsonResponse({ error: "月份格式无效（需 YYYY-MM）" }, 400);
  }
  const cacheKey = `month:${monthStr}`;
  const forceRefresh = reqUrl.searchParams.get("refresh") === "1";

  if (!forceRefresh) {
    const cached = await env.DB
      .prepare("SELECT payload_json, fetched_at FROM google_calendar_cache WHERE cache_key = ?")
      .bind(cacheKey)
      .first();
    if (cached && Date.now() - Number(cached.fetched_at) < CALENDAR_CACHE_TTL_MS * 3) {
      try {
        return jsonResponse({ ok: true, connected: true, month: monthStr, ...JSON.parse(cached.payload_json) });
      } catch {}
    }
  }

  const [y, m] = monthStr.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const calUrl = new URL("https://www.googleapis.com/calendar/v3/calendars/primary/events");
  calUrl.searchParams.set("timeMin", `${monthStr}-01T00:00:00+08:00`);
  calUrl.searchParams.set("timeMax", `${monthStr}-${String(lastDay).padStart(2, "0")}T23:59:59+08:00`);
  calUrl.searchParams.set("singleEvents", "true");
  calUrl.searchParams.set("maxResults", "250");

  const fetcher = getGoogleFetcher(env);
  const res = await fetcher(calUrl.toString(), {
    headers: { Authorization: `Bearer ${access.accessToken}` }
  });
  if (!res.ok) {
    return jsonResponse({ ok: true, connected: true, month: monthStr, countsByDate: {}, totalEvents: 0, busyDays: 0 });
  }
  const data = await res.json();
  const countsByDate = {};
  let totalEvents = 0;

  for (const ev of data.items || []) {
    if (ev.status === "cancelled") continue;
    const raw = ev.start?.dateTime || ev.start?.date || "";
    if (!raw) continue;
    let dStr = "";
    if (ev.start?.date) {
      dStr = ev.start.date.slice(0, 10);
    } else {
      const ms = Date.parse(raw);
      if (Number.isFinite(ms)) dStr = new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
    }
    if (dStr && dStr.startsWith(monthStr)) {
      countsByDate[dStr] = (countsByDate[dStr] || 0) + 1;
      totalEvents++;
    }
  }

  const busyDays = Object.values(countsByDate).filter((c) => c >= 3).length;
  const payload = { countsByDate, totalEvents, busyDays };

  await env.DB
    .prepare(
      `INSERT INTO google_calendar_cache (cache_key, payload_json, fetched_at)
       VALUES (?, ?, ?)
       ON CONFLICT(cache_key) DO UPDATE SET payload_json = excluded.payload_json, fetched_at = excluded.fetched_at`
    )
    .bind(cacheKey, JSON.stringify(payload), Date.now())
    .run();

  return jsonResponse({ ok: true, connected: true, month: monthStr, ...payload });
}

/* ============================================================================
   6. GOOGLE DRIVE FOLDER PROVISIONING, MARKDOWN SERIALIZERS & UPLOAD ENGINE
   ============================================================================ */
async function findOrCreateDriveFolder(fetcher, accessToken, folderName, parentId = null) {
  const safeName = folderName.replace(/'/g, "\\'");
  const qParts = [
    "mimeType = 'application/vnd.google-apps.folder'",
    `name = '${safeName}'`,
    "trashed = false"
  ];
  if (parentId) qParts.push(`'${parentId}' in parents`);

  const listUrl = new URL("https://www.googleapis.com/drive/v3/files");
  listUrl.searchParams.set("q", qParts.join(" and "));
  listUrl.searchParams.set("fields", "files(id,name)");
  listUrl.searchParams.set("pageSize", "1");

  const listRes = await fetcher(listUrl.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (listRes.ok) {
    const data = await listRes.json();
    if (data.files?.[0]?.id) return data.files[0].id;
  } else {
    await cancelBodyQuietly(listRes);
  }

  const createRes = await fetcher("https://www.googleapis.com/drive/v3/files?fields=id,name", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
      ...(parentId ? { parents: [parentId] } : {})
    })
  });
  if (!createRes.ok) {
    await cancelBodyQuietly(createRes);
    throw new Error(`Failed creating Drive folder ${folderName}`);
  }
  const created = await createRes.json();
  return created.id;
}

async function ensureDriveFolders(env, access) {
  const { conn, accessToken } = access;
  const required = ["Daily", "Diary", "Books", "BookNotes", "Principles", "Backups"];
  if (conn.driveRootId && required.every((k) => Boolean(conn.driveFolders?.[k]))) {
    return { rootId: conn.driveRootId, folders: conn.driveFolders };
  }

  const fetcher = getGoogleFetcher(env);
  const rootId = conn.driveRootId || (await findOrCreateDriveFolder(fetcher, accessToken, "WarmStudySanctuary", null));
  const folders = { ...(conn.driveFolders || {}) };

  for (const name of required) {
    if (!folders[name]) {
      folders[name] = await findOrCreateDriveFolder(fetcher, accessToken, name, rootId);
    }
  }

  await env.DB
    .prepare("UPDATE google_connections SET drive_root_id = ?, drive_folders_json = ?, updated_at = ? WHERE id = 'primary'")
    .bind(rootId, JSON.stringify(folders), new Date().toISOString())
    .run();
  conn.driveRootId = rootId;
  conn.driveFolders = folders;

  return { rootId, folders };
}

async function ensureCoupleDriveFolders(env, access) {
  const base = await ensureDriveFolders(env, access);
  const { conn, accessToken } = access;
  const folders = { ...(base.folders || {}) };
  const nestedSpecs = [
    ["WithNana", "WithNana", null],
    ["WithNanaPhotos", "Photos", "WithNana"],
    ["WithNanaLetters", "Letters", "WithNana"],
    ["WithNanaMemories", "Memories", "WithNana"],
    ["WithNanaMusic", "Music", "WithNana"],
    ["KineticRoom", "KineticRoom", null],
    ["KineticPhotos", "PhysiquePhotos", "KineticRoom"],
    ["KineticWorkouts", "Workouts", "KineticRoom"],
    ["KineticChat", "CompanionChat", "KineticRoom"],
    ["KineticChatMedia", "ChatMedia", "KineticRoom"]
  ];
  if (nestedSpecs.every(([key]) => Boolean(folders[key]))) {
    return { rootId: base.rootId, folders };
  }

  const fetcher = getGoogleFetcher(env);
  let changed = false;
  for (const [key, folderName, parentKey] of nestedSpecs) {
    if (!folders[key]) {
      const parentId = parentKey ? folders[parentKey] : base.rootId;
      folders[key] = await findOrCreateDriveFolder(fetcher, accessToken, folderName, parentId);
      changed = true;
    }
  }
  if (changed) {
    await env.DB
      .prepare("UPDATE google_connections SET drive_folders_json = ?, updated_at = ? WHERE id = 'primary'")
      .bind(JSON.stringify(folders), new Date().toISOString())
      .run();
    conn.driveFolders = folders;
  }
  return { rootId: base.rootId, folders };
}

export function parseDataUrlToBinary(dataUrl) {
  if (typeof dataUrl !== "string") return null;
  const m = dataUrl.match(/^data:([a-z0-9.+\/-]+)(?:;[^,]*)?;base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return null;
  const mimeType = m[1].toLowerCase();
  const cleanB64 = m[2].replace(/\s+/g, "");
  try {
    const bytes = fromBase64(cleanB64);
    if (!bytes.length) return null;
    const extMap = {
      "image/webp": "webp",
      "image/jpeg": "jpg",
      "image/jpg": "jpg",
      "image/png": "png",
      "image/gif": "gif",
      "audio/webm": "webm",
      "audio/mp4": "m4a",
      "audio/mpeg": "mp3",
      "audio/ogg": "ogg"
    };
    return { mimeType, ext: extMap[mimeType] || "bin", bytes };
  } catch {
    return null;
  }
}

async function upsertMappedDriveBinary(env, access, { entityKey, folderKey, fileName, mimeType, bytes, localUpdatedAt, useCoupleFolders = true }) {
  const { folders } = useCoupleFolders
    ? await ensureCoupleDriveFolders(env, access)
    : await ensureDriveFolders(env, access);
  const parentId = folders[folderKey];
  if (!parentId) throw new Error(`Missing Drive folder mapping for ${folderKey}`);

  const existing = await env.DB
    .prepare("SELECT drive_file_id FROM google_drive_map WHERE entity_key = ?")
    .bind(entityKey)
    .first();

  const fetcher = getGoogleFetcher(env);
  const uploaded = await upsertDriveBinaryFile(fetcher, access.accessToken, {
    existingFileId: existing?.drive_file_id || null,
    parentId,
    fileName,
    mimeType,
    bytes
  });

  const nowIso = new Date().toISOString();
  await env.DB
    .prepare(
      `INSERT INTO google_drive_map
       (entity_key, drive_file_id, folder_name, file_name, local_updated_at, drive_modified_time, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(entity_key) DO UPDATE SET
        drive_file_id = excluded.drive_file_id,
        folder_name = excluded.folder_name,
        file_name = excluded.file_name,
        local_updated_at = excluded.local_updated_at,
        drive_modified_time = excluded.drive_modified_time,
        synced_at = excluded.synced_at`
    )
    .bind(entityKey, uploaded.id, folderKey, fileName, localUpdatedAt || nowIso, uploaded.modifiedTime || nowIso, nowIso)
    .run();

  await env.DB
    .prepare("UPDATE google_connections SET last_drive_sync_at = ? WHERE id = 'primary'")
    .bind(nowIso)
    .run();

  return uploaded;
}

async function upsertDriveBinaryFile(fetcher, accessToken, { existingFileId, parentId, fileName, mimeType, bytes }) {
  const boundary = `study_boundary_${Date.now().toString(36)}`;
  const metadata = existingFileId
    ? { name: fileName, mimeType }
    : { name: fileName, mimeType, parents: [parentId] };

  const head = textEncoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`
  );
  const tail = textEncoder.encode(`\r\n--${boundary}--`);
  const body = new Uint8Array(head.length + bytes.length + tail.length);
  body.set(head, 0);
  body.set(bytes, head.length);
  body.set(tail, head.length + bytes.length);

  const uploadUrl = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,name,modifiedTime`
    : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime";

  const res = await fetcher(uploadUrl, {
    method: existingFileId ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`
    },
    body
  });
  if (!res.ok) {
    const status = res.status;
    await cancelBodyQuietly(res);
    // If cached file was manually deleted in Drive, retry fresh create once
    if (existingFileId && status === 404) {
      return upsertDriveBinaryFile(fetcher, accessToken, {
        existingFileId: null,
        parentId,
        fileName,
        mimeType,
        bytes
      });
    }
    throw new Error(`Drive upload failed (${status})`);
  }
  return res.json();
}

async function uploadDriveStreamResumable(
  fetcher,
  accessToken,
  { existingFileId = null, parentId, fileName, mimeType, bodyStream, contentLen = 0, isMockFetcher = false }
) {
  const initEndpoint = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=resumable&fields=id,name,size,modifiedTime`
    : "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,modifiedTime";
  const metadata = existingFileId ? { name: fileName } : { name: fileName, parents: [parentId] };

  let initRes = null;
  try {
    initRes = await fetcher(initEndpoint, {
      method: existingFileId ? "PATCH" : "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": mimeType,
        ...(contentLen > 0 ? { "X-Upload-Content-Length": String(contentLen) } : {})
      },
      body: JSON.stringify(metadata)
    });
  } catch (err) {
    if (isMockFetcher) return { fallbackMultipart: true };
    throw err;
  }

  if (!initRes.ok) {
    const st = initRes.status;
    await cancelBodyQuietly(initRes);
    if (existingFileId && st === 404) {
      return uploadDriveStreamResumable(fetcher, accessToken, {
        existingFileId: null,
        parentId,
        fileName,
        mimeType,
        bodyStream,
        contentLen,
        isMockFetcher
      });
    }
    if (isMockFetcher) return { fallbackMultipart: true };
    return { error: `云盘上传初始化失败 (${st})`, status: 502 };
  }

  const uploadUrl = initRes.headers.get("location");
  await cancelBodyQuietly(initRes);
  if (!uploadUrl) {
    if (isMockFetcher) return { fallbackMultipart: true };
    return { error: "未能获取云盘续传地址", status: 502 };
  }

  const putHeaders = { "Content-Type": mimeType };
  if (contentLen > 0) putHeaders["Content-Length"] = String(contentLen);
  const upRes = await fetcher(uploadUrl, {
    method: "PUT",
    headers: putHeaders,
    body: bodyStream
  });
  if (!upRes.ok) {
    const st = upRes.status;
    await cancelBodyQuietly(upRes);
    return { error: `写入 Google 云盘失败 (${st})`, status: 502 };
  }
  const uploaded = await upRes.json().catch(() => null);
  if (!uploaded?.id) {
    return { error: "云盘未返回文件 ID", status: 502 };
  }
  return { uploaded };
}

async function upsertMappedDriveText(
  env,
  access,
  {
    entityKey,
    folderKey,
    fileName,
    content,
    mimeType = "text/markdown; charset=utf-8",
    localUpdatedAt,
    existingDriveFileId = undefined,
    skipLastSyncUpdate = false
  }
) {
  const { folders } = await ensureDriveFolders(env, access);
  const parentId = folders[folderKey];
  let driveFileId = existingDriveFileId;
  if (driveFileId === undefined) {
    const existing = await env.DB
      .prepare("SELECT drive_file_id FROM google_drive_map WHERE entity_key = ?")
      .bind(entityKey)
      .first();
    driveFileId = existing?.drive_file_id || null;
  }

  const fetcher = getGoogleFetcher(env);
  const uploaded = await upsertDriveBinaryFile(fetcher, access.accessToken, {
    existingFileId: driveFileId || null,
    parentId,
    fileName,
    mimeType,
    bytes: textEncoder.encode(content)
  });

  const nowIso = new Date().toISOString();
  await env.DB
    .prepare(
      `INSERT INTO google_drive_map
       (entity_key, drive_file_id, folder_name, file_name, local_updated_at, drive_modified_time, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(entity_key) DO UPDATE SET
        drive_file_id = excluded.drive_file_id,
        folder_name = excluded.folder_name,
        file_name = excluded.file_name,
        local_updated_at = excluded.local_updated_at,
        drive_modified_time = excluded.drive_modified_time,
        synced_at = excluded.synced_at`
    )
    .bind(entityKey, uploaded.id, folderKey, fileName, localUpdatedAt || nowIso, uploaded.modifiedTime || nowIso, nowIso)
    .run();

  if (!skipLastSyncUpdate) {
    await env.DB
      .prepare("UPDATE google_connections SET last_drive_sync_at = ? WHERE id = 'primary'")
      .bind(nowIso)
      .run();
  }

  return uploaded;
}

function formatEntryMarkdown(entry) {
  const tagsLine = (entry.tags || []).map((t) => `"${String(t).replace(/"/g, "")}"`).join(", ");
  const lines = [
    "---",
    `id: "${entry.id}"`,
    `date: "${entry.entryDate}"`,
    `type: "${entry.templateType || "daily"}"`,
    `title: "${String(entry.title || "").replace(/"/g, '\\"')}"`,
    `mood: ${Number(entry.mood) || 0}`,
    `energy: ${Number(entry.energy) || 0}`,
    `tags: [${tagsLine}]`,
    `updated_at: "${entry.updatedAt || ""}"`,
    "---",
    "",
    `# ${entry.title || `${entry.entryDate} 手札`}`,
    ""
  ];
  if (entry.bookMeta?.bookTitle) {
    lines.push(`> **书目**：《${entry.bookMeta.bookTitle}》${entry.bookMeta.author ? ` · ${entry.bookMeta.author}` : ""}`);
    if (entry.bookMeta.quote) lines.push(`> **摘录**：“${entry.bookMeta.quote}”`);
    lines.push("");
  }
  for (const g of entry.grids || []) {
    if (!g.content || !String(g.content).trim()) continue;
    lines.push(`## ${g.prompt || "记录"}`, "", String(g.content).trim(), "");
  }
  return lines.join("\n");
}

function formatDiaryMarkdown(diary) {
  const tagsLine = (diary.tags || []).map((t) => `"${String(t).replace(/"/g, "")}"`).join(", ");
  return [
    "---",
    `id: "${diary.id}"`,
    `date: "${diary.diaryDate}"`,
    `title: "${String(diary.title || "").replace(/"/g, '\\"')}"`,
    `mood_color: "${diary.moodColor || "tianqing"}"`,
    `mood_label: "${diary.moodLabel || "澄明"}"`,
    `weather: "${String(diary.weather || "").replace(/"/g, '\\"')}"`,
    `location: "${String(diary.location || "").replace(/"/g, '\\"')}"`,
    `tags: [${tagsLine}]`,
    `updated_at: "${diary.updatedAt || ""}"`,
    "---",
    "",
    `# ${diary.title || `${diary.diaryDate} 案头随笔`}`,
    "",
    String(diary.content || "").trim(),
    ""
  ].join("\n");
}

function formatInsightMarkdown(ins) {
  const tagsLine = (ins.tags || []).map((t) => `"${String(t).replace(/"/g, "")}"`).join(", ");
  return [
    "---",
    `id: "${ins.id}"`,
    `category: "${ins.category || "principle"}"`,
    `mastery: "${ins.mastery || "seed"}"`,
    `source: "${String(ins.sourceLabel || ins.sourceDate || "").replace(/"/g, '\\"')}"`,
    `tags: [${tagsLine}]`,
    `updated_at: "${ins.updatedAt || ""}"`,
    "---",
    "",
    `# ${ins.title}`,
    "",
    String(ins.content || "").trim(),
    ""
  ].join("\n");
}

function formatBookHighlightsMarkdown(book, highlights) {
  const lines = [
    "---",
    `book_key: "${book.bookKey}"`,
    `title: "${String(book.bookTitle || "").replace(/"/g, '\\"')}"`,
    `author: "${String(book.author || "").replace(/"/g, '\\"')}"`,
    `progress_pct: ${Number(book.progressPct) || 0}`,
    `updated_at: "${book.updatedAt || ""}"`,
    "---",
    "",
    `# 《${book.bookTitle}》阅读划线与笔记`,
    "",
    `- 作者：${book.author || "未填"}`,
    `- 进度：${Math.round(Number(book.progressPct) || 0)}%`,
    ""
  ];
  for (const hl of highlights) {
    lines.push(`## ${hl.chapter || "正文"}${hl.pageLabel ? ` (${hl.pageLabel})` : ""}`);
    lines.push(`> ${hl.quote}`);
    if (hl.note) lines.push("", `**想法**：${hl.note}`);
    lines.push("");
  }
  return lines.join("\n");
}

/* ============================================================================
   7. BACKGROUND AUTO-MIRROR HOOKS (CALLED VIA ctx.waitUntil ON D1 WRITES)
   ============================================================================ */
export async function mirrorEntryToDrive(env, entry) {
  try {
    const access = await getValidGoogleAccess(env);
    if (!access || !access.conn.settings?.autoDriveSync) return;
    const slug = sanitizeFileSegment(entry.title || entry.templateType, "note");
    const fileName = `${entry.entryDate}-${slug}-${entry.id.slice(-4)}.md`;
    await upsertMappedDriveText(env, access, {
      entityKey: `entry:${entry.id}`,
      folderKey: "Daily",
      fileName,
      content: formatEntryMarkdown(entry),
      localUpdatedAt: entry.updatedAt
    });
  } catch (err) {
    console.warn("[google-drive-mirror-entry]", err?.message || err);
  }
}

export async function mirrorDiaryToDrive(env, diary) {
  try {
    const access = await getValidGoogleAccess(env);
    if (!access || !access.conn.settings?.autoDriveSync) return;

    // Zero-knowledge protection for Wax-Seal E2EE locked diaries
    const encPayload = diary.encryptedBlob || diary.encrypted;
    if (diary.isLocked) {
      if (access.conn.settings.syncEncryptedDiaries !== "ciphertext" || !encPayload) {
        return; // Strictly skip plaintext upload!
      }
      const fileName = `${diary.diaryDate}-sealed-${diary.id.slice(-6)}.enc.json`;
      await upsertMappedDriveText(env, access, {
        entityKey: `diary:${diary.id}`,
        folderKey: "Diary",
        fileName,
        content: JSON.stringify(
          {
            id: diary.id,
            diaryDate: diary.diaryDate,
            isLocked: true,
            encryptedBlob: encPayload,
            updatedAt: diary.updatedAt
          },
          null,
          2
        ),
        mimeType: "application/json; charset=utf-8",
        localUpdatedAt: diary.updatedAt
      });
      return;
    }

    const slug = sanitizeFileSegment(diary.title || "随笔", "diary");
    const fileName = `${diary.diaryDate}-${slug}-${diary.id.slice(-4)}.md`;
    await upsertMappedDriveText(env, access, {
      entityKey: `diary:${diary.id}`,
      folderKey: "Diary",
      fileName,
      content: formatDiaryMarkdown(diary),
      localUpdatedAt: diary.updatedAt
    });
  } catch (err) {
    console.warn("[google-drive-mirror-diary]", err?.message || err);
  }
}

export async function mirrorInsightToDrive(env, insight) {
  try {
    const access = await getValidGoogleAccess(env);
    if (!access || !access.conn.settings?.autoDriveSync) return;
    const slug = sanitizeFileSegment(insight.title, "principle");
    const fileName = `${slug}-${insight.id.slice(-4)}.md`;
    await upsertMappedDriveText(env, access, {
      entityKey: `insight:${insight.id}`,
      folderKey: "Principles",
      fileName,
      content: formatInsightMarkdown(insight),
      localUpdatedAt: insight.updatedAt
    });
  } catch (err) {
    console.warn("[google-drive-mirror-insight]", err?.message || err);
  }
}

export async function mirrorBookNotesToDrive(env, bookKey) {
  try {
    const access = await getValidGoogleAccess(env);
    if (!access || !access.conn.settings?.autoDriveSync) return;
    const bookRow = await env.DB.prepare("SELECT * FROM reader_books WHERE book_key = ?").bind(bookKey).first();
    if (!bookRow) return;
    const hlRes = await env.DB
      .prepare("SELECT * FROM reader_highlights WHERE book_key = ? ORDER BY created_at ASC")
      .bind(bookKey)
      .all();
    const highlights = (hlRes.results || []).map((r) => ({
      id: r.id,
      chapter: r.chapter || "",
      pageLabel: r.page_label || "",
      quote: r.quote || "",
      note: r.note || "",
      color: r.color || "amber"
    }));
    if (!highlights.length) return;
    const book = {
      bookKey: bookRow.book_key,
      bookTitle: bookRow.book_title,
      author: bookRow.author || "",
      progressPct: Number(bookRow.progress_pct) || 0,
      updatedAt: bookRow.updated_at
    };
    const fileName = `${sanitizeFileSegment(book.bookTitle, "book")}-阅读笔记.md`;
    await upsertMappedDriveText(env, access, {
      entityKey: `booknote:${bookKey}`,
      folderKey: "BookNotes",
      fileName,
      content: formatBookHighlightsMarkdown(book, highlights),
      localUpdatedAt: book.updatedAt
    });
  } catch (err) {
    console.warn("[google-drive-mirror-booknotes]", err?.message || err);
  }
}

/* ============================================================================
   8. BATCH FULL SYNC, TWO-WAY DIARY PULL & E-BOOK CLOUD VAULT (PHASE 2)
   ============================================================================ */
export async function handleGoogleDriveSyncAll(env, deps) {
  let access;
  try {
    access = await getValidGoogleAccess(env);
  } catch {
    return jsonResponse({ error: "Google 授权已失效，请重新连接账号。", needsReauth: true }, 401);
  }
  if (!access) return jsonResponse({ error: "请先绑定 Google 账号" }, 400);

  await ensureDriveFolders(env, access);
  await deps.ensureDiaryTable(env.DB);
  await deps.ensureReaderTables(env.DB);

  const [entriesRes, diariesRes, insightsRes, booksRes, hlRes, existingMapRes] = await Promise.all([
    env.DB.prepare("SELECT * FROM entries ORDER BY entry_date DESC").all(),
    env.DB.prepare("SELECT * FROM diaries ORDER BY diary_date DESC").all(),
    env.DB.prepare("SELECT * FROM insights ORDER BY updated_at DESC").all(),
    env.DB.prepare("SELECT * FROM reader_books ORDER BY updated_at DESC").all(),
    env.DB.prepare("SELECT * FROM reader_highlights ORDER BY created_at ASC").all(),
    env.DB.prepare("SELECT entity_key, drive_file_id, local_updated_at FROM google_drive_map").all()
  ]);

  const driveMap = new Map(
    (existingMapRes.results || []).map((r) => [
      r.entity_key,
      { driveFileId: r.drive_file_id || null, localUpdatedAt: r.local_updated_at || "" }
    ])
  );

  let syncedEntries = 0;
  let syncedDiaries = 0;
  let skippedLockedDiaries = 0;
  let skippedUnchanged = 0;
  let syncedInsights = 0;
  let syncedBookNotes = 0;

  const entries = (entriesRes.results || []).map(deps.hydrateEntry);
  for (const entry of entries) {
    const key = `entry:${entry.id}`;
    const mapped = driveMap.get(key);
    if (mapped && entry.updatedAt && mapped.localUpdatedAt >= entry.updatedAt) {
      skippedUnchanged++;
      syncedEntries++;
      continue;
    }
    const slug = sanitizeFileSegment(entry.title || entry.templateType, "note");
    await upsertMappedDriveText(env, access, {
      entityKey: key,
      folderKey: "Daily",
      fileName: `${entry.entryDate}-${slug}-${entry.id.slice(-4)}.md`,
      content: formatEntryMarkdown(entry),
      localUpdatedAt: entry.updatedAt,
      existingDriveFileId: mapped?.driveFileId || null,
      skipLastSyncUpdate: true
    });
    syncedEntries++;
  }

  const diaries = (diariesRes.results || []).map(deps.hydrateDiary);
  for (const diary of diaries) {
    const key = `diary:${diary.id}`;
    const mapped = driveMap.get(key);
    if (diary.isLocked) {
      const encPayload = diary.encryptedBlob || diary.encrypted;
      if (access.conn.settings.syncEncryptedDiaries === "ciphertext" && encPayload) {
        if (mapped && diary.updatedAt && mapped.localUpdatedAt >= diary.updatedAt) {
          skippedUnchanged++;
          syncedDiaries++;
          continue;
        }
        await upsertMappedDriveText(env, access, {
          entityKey: key,
          folderKey: "Diary",
          fileName: `${diary.diaryDate}-sealed-${diary.id.slice(-6)}.enc.json`,
          content: JSON.stringify({ id: diary.id, diaryDate: diary.diaryDate, isLocked: true, encryptedBlob: encPayload, updatedAt: diary.updatedAt }, null, 2),
          mimeType: "application/json; charset=utf-8",
          localUpdatedAt: diary.updatedAt,
          existingDriveFileId: mapped?.driveFileId || null,
          skipLastSyncUpdate: true
        });
        syncedDiaries++;
      } else {
        skippedLockedDiaries++;
      }
      continue;
    }
    if (mapped && diary.updatedAt && mapped.localUpdatedAt >= diary.updatedAt) {
      skippedUnchanged++;
      syncedDiaries++;
      continue;
    }
    const slug = sanitizeFileSegment(diary.title || "随笔", "diary");
    await upsertMappedDriveText(env, access, {
      entityKey: key,
      folderKey: "Diary",
      fileName: `${diary.diaryDate}-${slug}-${diary.id.slice(-4)}.md`,
      content: formatDiaryMarkdown(diary),
      localUpdatedAt: diary.updatedAt,
      existingDriveFileId: mapped?.driveFileId || null,
      skipLastSyncUpdate: true
    });
    syncedDiaries++;
  }

  const insights = (insightsRes.results || []).map(deps.hydrateInsight);
  for (const ins of insights) {
    const key = `insight:${ins.id}`;
    const mapped = driveMap.get(key);
    if (mapped && ins.updatedAt && mapped.localUpdatedAt >= ins.updatedAt) {
      skippedUnchanged++;
      syncedInsights++;
      continue;
    }
    await upsertMappedDriveText(env, access, {
      entityKey: key,
      folderKey: "Principles",
      fileName: `${sanitizeFileSegment(ins.title, "principle")}-${ins.id.slice(-4)}.md`,
      content: formatInsightMarkdown(ins),
      localUpdatedAt: ins.updatedAt,
      existingDriveFileId: mapped?.driveFileId || null,
      skipLastSyncUpdate: true
    });
    syncedInsights++;
  }

  const hlByBook = new Map();
  for (const r of hlRes.results || []) {
    if (!hlByBook.has(r.book_key)) hlByBook.set(r.book_key, []);
    hlByBook.get(r.book_key).push({
      chapter: r.chapter || "",
      pageLabel: r.page_label || "",
      quote: r.quote || "",
      note: r.note || ""
    });
  }
  for (const br of booksRes.results || []) {
    const hls = hlByBook.get(br.book_key) || [];
    if (!hls.length) continue;
    const key = `booknote:${br.book_key}`;
    const mapped = driveMap.get(key);
    if (mapped && br.updated_at && mapped.localUpdatedAt >= br.updated_at) {
      skippedUnchanged++;
      syncedBookNotes++;
      continue;
    }
    await upsertMappedDriveText(env, access, {
      entityKey: key,
      folderKey: "BookNotes",
      fileName: `${sanitizeFileSegment(br.book_title, "book")}-阅读笔记.md`,
      content: formatBookHighlightsMarkdown(
        { bookKey: br.book_key, bookTitle: br.book_title, author: br.author || "", progressPct: br.progress_pct, updatedAt: br.updated_at },
        hls
      ),
      localUpdatedAt: br.updated_at,
      existingDriveFileId: mapped?.driveFileId || null,
      skipLastSyncUpdate: true
    });
    syncedBookNotes++;
  }

  // Write dated full JSON snapshot to WarmStudySanctuary/Backups/
  const todayStr = toShanghaiDateStr(Date.now());
  const backupKey = `backup:${todayStr}`;
  const backupName = `study-backup-${todayStr}.json`;
  const finalSyncIso = new Date().toISOString();
  await upsertMappedDriveText(env, access, {
    entityKey: backupKey,
    folderKey: "Backups",
    fileName: backupName,
    content: JSON.stringify(
      {
        exportedAt: finalSyncIso,
        entries,
        diaries: diaries.filter((d) => !d.isLocked),
        insights
      },
      null,
      2
    ),
    mimeType: "application/json; charset=utf-8",
    localUpdatedAt: finalSyncIso,
    existingDriveFileId: driveMap.get(backupKey)?.driveFileId || null,
    skipLastSyncUpdate: true
  });

  // Also keep Cottage & Gym text/memory archives synced when Study "Sync All" runs (only if tables exist)
  let syncedCoupleArchives = false;
  try {
    const tbls = await env.DB
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('wn_photos','gym_workouts','gym_body_metrics')")
      .all();
    const names = new Set((tbls.results || []).map((r) => r.name));
    if (names.has("wn_photos")) await mirrorWithNanaRecordsToDrive(env, "all", access);
    if (names.has("gym_workouts") && names.has("gym_body_metrics")) await mirrorGymRecordsToDrive(env, "all", access);
    syncedCoupleArchives = names.size > 0;
  } catch {}

  await env.DB
    .prepare("UPDATE google_connections SET last_drive_sync_at = ? WHERE id = 'primary'")
    .bind(finalSyncIso)
    .run();

  return jsonResponse({
    ok: true,
    syncedEntries,
    syncedDiaries,
    skippedLockedDiaries,
    skippedUnchanged,
    syncedInsights,
    syncedBookNotes,
    syncedCoupleArchives,
    backupFile: backupName,
    syncedAt: finalSyncIso
  });
}

function parseMarkdownFrontmatter(raw) {
  const text = String(raw || "").replace(/\r\n?/g, "\n");
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {};
  let body = text;
  if (m) {
    body = m[2].trim();
    for (const line of m[1].split("\n")) {
      const idx = line.indexOf(":");
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim();
      let val = line.slice(idx + 1).trim();
      if (val.startsWith("[") && val.endsWith("]")) {
        meta[key] = val
          .slice(1, -1)
          .split(",")
          .map((s) => s.trim().replace(/^["']|["']$/g, ""))
          .filter(Boolean);
      } else {
        meta[key] = val.replace(/^["']|["']$/g, "");
      }
    }
  }
  // Strip matching leading # H1 title so we don't duplicate title inside body
  let title = meta.title || "";
  const h1 = body.match(/^#\s+(.+?)\n+([\s\S]*)$/);
  if (h1) {
    if (!title) title = h1[1].trim();
    body = h1[2].trim();
  }
  return { meta, title, body };
}

export async function handleGoogleDrivePullDiaries(env, deps) {
  let access;
  try {
    access = await getValidGoogleAccess(env);
  } catch {
    return jsonResponse({ error: "Google 授权已失效，请重新连接账号。", needsReauth: true }, 401);
  }
  if (!access) return jsonResponse({ error: "请先绑定 Google 账号" }, 400);

  const { folders } = await ensureDriveFolders(env, access);
  await deps.ensureDiaryTable(env.DB);
  const fetcher = getGoogleFetcher(env);

  const listUrl = new URL("https://www.googleapis.com/drive/v3/files");
  listUrl.searchParams.set("q", `'${folders.Diary}' in parents and trashed = false`);
  listUrl.searchParams.set("fields", "files(id,name,mimeType,modifiedTime)");
  listUrl.searchParams.set("pageSize", "100");

  const listRes = await fetcher(listUrl.toString(), {
    headers: { Authorization: `Bearer ${access.accessToken}` }
  });
  if (!listRes.ok) {
    await cancelBodyQuietly(listRes);
    return jsonResponse({ error: "读取 Google 云盘日记目录失败" }, 502);
  }
  const files = (await listRes.json()).files || [];

  // Prefetch Drive map & existing diaries to eliminate N+1 SELECTs inside the loop
  const [driveMapRes, existingDiariesRes] = await Promise.all([
    env.DB.prepare("SELECT entity_key, drive_file_id, drive_modified_time FROM google_drive_map").all(),
    env.DB.prepare("SELECT id, is_locked, title, mood_color, mood_label, weather, location, tags_json FROM diaries").all()
  ]);
  const mapByDriveId = new Map((driveMapRes.results || []).map((r) => [r.drive_file_id, r]));
  const existingDiaryById = new Map((existingDiariesRes.results || []).map((r) => [r.id, r]));

  let updatedCount = 0;
  let importedCount = 0;
  const writeStmts = [];

  for (const f of files) {
    if (!f.name || !f.name.endsWith(".md")) continue;
    const mapRow = mapByDriveId.get(f.id) || null;

    // Skip unchanged files
    if (mapRow && mapRow.drive_modified_time && f.modifiedTime && f.modifiedTime <= mapRow.drive_modified_time) {
      continue;
    }

    const mediaRes = await fetcher(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(f.id)}?alt=media`,
      { headers: { Authorization: `Bearer ${access.accessToken}` } }
    );
    if (!mediaRes.ok) {
      await cancelBodyQuietly(mediaRes);
      continue;
    }
    const rawMd = await mediaRes.text();
    const { meta, title, body } = parseMarkdownFrontmatter(rawMd);
    if (!body && !title) continue;

    const diaryId = meta.id || (mapRow?.entity_key?.startsWith("diary:") ? mapRow.entity_key.slice(6) : `diary_gd_${f.id.slice(0, 12)}`);
    const diaryDate = /^\d{4}-\d{2}-\d{2}$/.test(meta.date || "")
      ? meta.date
      : (f.name.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] || toShanghaiDateStr(Date.now()));

    const existing = existingDiaryById.get(diaryId) || null;
    if (existing && Number(existing.is_locked) === 1) {
      continue; // Never overwrite a locally wax-sealed E2EE diary
    }

    const nowIso = new Date().toISOString();
    const wordCount = `${title} ${body}`.replace(/\s+/g, "").length;
    const tags = Array.isArray(meta.tags) ? meta.tags : [];

    if (existing) {
      writeStmts.push(
        env.DB
          .prepare(
            `UPDATE diaries
             SET diary_date = ?, title = ?, content = ?, mood_color = ?, mood_label = ?,
                 weather = ?, location = ?, tags_json = ?, word_count = ?, updated_at = ?
             WHERE id = ?`
          )
          .bind(
            diaryDate,
            title || existing.title,
            body,
            meta.mood_color || existing.mood_color || "tianqing",
            meta.mood_label || existing.mood_label || "澄明",
            meta.weather !== undefined ? meta.weather : existing.weather,
            meta.location !== undefined ? meta.location : existing.location,
            JSON.stringify(tags.length ? tags : JSON.parse(existing.tags_json || "[]")),
            wordCount,
            nowIso,
            diaryId
          )
      );
      updatedCount++;
    } else {
      writeStmts.push(
        env.DB
          .prepare(
            `INSERT INTO diaries
             (id, diary_date, title, content, paper_style, mood_color, mood_label, weather, location, bgm,
              tags_json, photos_json, is_three_line, is_starred, is_locked, encrypted_json, word_count, created_at, updated_at)
             VALUES (?, ?, ?, ?, 'xuan', ?, ?, ?, ?, '', ?, '[]', 0, 0, 0, NULL, ?, ?, ?)`
          )
          .bind(
            diaryId,
            diaryDate,
            title || f.name.replace(/\.md$/i, ""),
            body,
            meta.mood_color || "tianqing",
            meta.mood_label || "澄明",
            meta.weather || "",
            meta.location || "",
            JSON.stringify(tags),
            wordCount,
            nowIso,
            nowIso
          )
      );
      importedCount++;
    }

    writeStmts.push(
      env.DB
        .prepare(
          `INSERT INTO google_drive_map
           (entity_key, drive_file_id, folder_name, file_name, local_updated_at, drive_modified_time, synced_at)
           VALUES (?, ?, 'Diary', ?, ?, ?, ?)
           ON CONFLICT(entity_key) DO UPDATE SET
            drive_file_id = excluded.drive_file_id,
            file_name = excluded.file_name,
            local_updated_at = excluded.local_updated_at,
            drive_modified_time = excluded.drive_modified_time,
            synced_at = excluded.synced_at`
        )
        .bind(`diary:${diaryId}`, f.id, f.name, nowIso, f.modifiedTime || nowIso, nowIso)
    );
  }

  if (writeStmts.length) {
    const syncStamp = new Date().toISOString();
    writeStmts.push(
      env.DB
        .prepare("UPDATE google_connections SET last_drive_sync_at = ? WHERE id = 'primary'")
        .bind(syncStamp)
    );
    await d1BatchWrite(env.DB, writeStmts, 60);
  }

  const allRes = await env.DB.prepare("SELECT * FROM diaries ORDER BY diary_date DESC, created_at DESC").all();
  return jsonResponse({
    ok: true,
    updatedCount,
    importedCount,
    diaries: (allRes.results || []).map(deps.hydrateDiary)
  });
}

export async function handleGoogleDriveUploadBook(request, env, bookKey) {
  let access;
  try {
    access = await getValidGoogleAccess(env);
  } catch {
    return jsonResponse({ error: "Google 授权已失效，请重新连接账号。", needsReauth: true }, 401);
  }
  if (!access) return jsonResponse({ error: "请先绑定 Google 账号" }, 400);

  const reqUrl = new URL(request.url);
  const rawName = reqUrl.searchParams.get("fileName") || request.headers.get("x-book-filename") || `${bookKey}.epub`;
  let decodedName = rawName;
  try { decodedName = decodeURIComponent(rawName); } catch {}
  const fileName = sanitizeFileSegment(decodedName, `${bookKey}.epub`);
  const mimeType = request.headers.get("content-type") || "application/octet-stream";

  // Validate Content-Length up front BEFORE reading request.body to prevent 90MB double-copy OOM
  const rawContentLen = request.headers.get("content-length");
  const contentLen = rawContentLen !== null ? Number(rawContentLen) : -1;
  if (Number.isFinite(contentLen) && contentLen > MAX_DRIVE_BOOK_BYTES) {
    await cancelBodyQuietly(request);
    return jsonResponse({ error: "单本电子书超过 45MB 边缘上传上限，建议压缩后同步。" }, 413);
  }
  if (contentLen === 0 || !request.body) {
    return jsonResponse({ error: "上传电子书内容为空" }, 400);
  }

  const { folders } = await ensureDriveFolders(env, access);
  const entityKey = `book:${bookKey}`;
  const existing = await env.DB
    .prepare("SELECT drive_file_id FROM google_drive_map WHERE entity_key = ?")
    .bind(entityKey)
    .first();

  const fetcher = getGoogleFetcher(env);
  const isMockFetcher = typeof env.__GOOGLE_FETCH === "function";
  let uploaded = null;
  let finalSize = contentLen > 0 ? contentLen : 0;

  const streamRes = await uploadDriveStreamResumable(fetcher, access.accessToken, {
    existingFileId: existing?.drive_file_id || null,
    parentId: folders.Books,
    fileName,
    mimeType,
    bodyStream: request.body,
    contentLen: contentLen > 0 ? contentLen : 0,
    isMockFetcher
  });

  if (streamRes.fallbackMultipart) {
    const buf = await request.arrayBuffer();
    if (!buf.byteLength) return jsonResponse({ error: "上传电子书内容为空" }, 400);
    if (buf.byteLength > MAX_DRIVE_BOOK_BYTES) {
      return jsonResponse({ error: "单本电子书超过 45MB 边缘上传上限，建议压缩后同步。" }, 413);
    }
    finalSize = buf.byteLength;
    uploaded = await upsertDriveBinaryFile(fetcher, access.accessToken, {
      existingFileId: existing?.drive_file_id || null,
      parentId: folders.Books,
      fileName,
      mimeType,
      bytes: new Uint8Array(buf)
    });
  } else if (streamRes.error) {
    return jsonResponse({ error: streamRes.error }, streamRes.status || 502);
  } else {
    uploaded = streamRes.uploaded;
    finalSize = Number(uploaded.size || finalSize || 0);
  }

  const nowIso = new Date().toISOString();
  await env.DB
    .prepare(
      `INSERT INTO google_drive_map
       (entity_key, drive_file_id, folder_name, file_name, local_updated_at, drive_modified_time, synced_at)
       VALUES (?, ?, 'Books', ?, ?, ?, ?)
       ON CONFLICT(entity_key) DO UPDATE SET
        drive_file_id = excluded.drive_file_id,
        file_name = excluded.file_name,
        local_updated_at = excluded.local_updated_at,
        drive_modified_time = excluded.drive_modified_time,
        synced_at = excluded.synced_at`
    )
    .bind(entityKey, uploaded.id, fileName, nowIso, uploaded.modifiedTime || nowIso, nowIso)
    .run();

  return jsonResponse({
    ok: true,
    bookKey,
    driveFileId: uploaded.id,
    fileName,
    size: finalSize,
    syncedAt: nowIso
  });
}

export async function handleGoogleDriveDownloadBook(env, bookKey) {
  let access;
  try {
    access = await getValidGoogleAccess(env);
  } catch {
    return jsonResponse({ error: "Google 授权已失效，请重新连接账号。", needsReauth: true }, 401);
  }
  if (!access) return jsonResponse({ error: "请先绑定 Google 账号" }, 400);

  await ensureGoogleTables(env.DB);
  const mapRow = await env.DB
    .prepare("SELECT drive_file_id, file_name FROM google_drive_map WHERE entity_key = ?")
    .bind(`book:${bookKey}`)
    .first();
  if (!mapRow?.drive_file_id) {
    return jsonResponse({ error: "该书籍尚未备份至 Google 云盘" }, 404);
  }

  const fetcher = getGoogleFetcher(env);
  const mediaRes = await fetcher(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(mapRow.drive_file_id)}?alt=media`,
    { headers: { Authorization: `Bearer ${access.accessToken}` } }
  );
  if (!mediaRes.ok) {
    await cancelBodyQuietly(mediaRes);
    return jsonResponse({ error: "从 Google 云盘拉取电子书失败" }, 502);
  }

  // Stream Drive binary directly to client instead of buffering 45 MB into Worker isolate RAM!
  const streamBody = mediaRes.body || (await mediaRes.arrayBuffer());
  return new Response(streamBody, {
    status: 200,
    headers: securityHeaders({
      "Content-Type": mediaRes.headers.get("content-type") || "application/octet-stream",
      "X-Book-Filename": encodeURIComponent(mapRow.file_name || `${bookKey}.epub`)
    })
  });
}

/* ============================================================================
   9. UNIFIED COUPLE COTTAGE (/withnana/) & KINETIC ROOM (/gym/) GOOGLE DRIVE VAULT
   - ALL photos, voice notes & text records from BOTH owner (him) AND partner (her)
     automatically mirror into owner's Google Drive (WarmStudySanctuary/WithNana & KineticRoom).
   - Non-blocking via ctx.waitUntil() so upload/write latency stays <25ms!
   - Supports transparent Google Drive read-through if D1 full image_data is offloaded.
   ============================================================================ */
function roleDisplayZh(role) {
  return role === "her" ? "娜娜" : "振国";
}

function buildWithNanaPhotoFileName(row, ext) {
  const dateStr = row.taken_date ? toShanghaiDateStr(row.taken_date, "photo") : toShanghaiDateStr(row.created_at, "photo");
  const city = sanitizeFileSegment(row.city || "", "");
  const title = sanitizeFileSegment(row.title || row.caption || "", "合影");
  const who = roleDisplayZh(row.uploaded_by);
  const parts = [dateStr, city, title, who, String(row.id || "").slice(-5)].filter(Boolean);
  return `${parts.join("-").slice(0, 96)}.${ext}`;
}

function buildGymPhotoFileName(row, ext) {
  const dateStr = row.taken_date ? toShanghaiDateStr(row.taken_date, "physique") : toShanghaiDateStr(row.created_at, "physique");
  const who = roleDisplayZh(row.owner_role);
  const pose = sanitizeFileSegment(row.pose || "front", "front");
  const vis = row.visibility === "shared" ? "shared" : "private";
  return `${dateStr}-${who}-${pose}-${vis}-${String(row.id || "").slice(-5)}.${ext}`;
}

function formatWithNanaLetterMarkdown(row) {
  return [
    "---",
    `id: "${row.id}"`,
    `kind: "${row.kind || "open_when"}"`,
    `author: "${roleDisplayZh(row.author)}"`,
    `recipient: "${row.recipient === "both" ? "彼此" : roleDisplayZh(row.recipient)}"`,
    `trigger: "${String(row.trigger_label || "").replace(/"/g, '\\"')}"`,
    `unlock_date: "${row.unlock_date || ""}"`,
    `created_at: "${row.created_at || ""}"`,
    "---",
    "",
    `# ${row.title || "火漆信笺"}`,
    "",
    String(row.body || "").trim(),
    ""
  ].join("\n");
}

function formatReunionsMarkdown(rows) {
  const lines = ["# 千里暖居 · 双城相聚旅程档案", ""];
  for (const r of rows || []) {
    lines.push(`## 第 ${r.episode_num || ""} 站 · ${r.title || r.city || "相聚"} (${r.start_date || ""} ~ ${r.end_date || ""})`);
    lines.push(`- 城市：${r.from_city || ""} → ${r.to_city || r.city || ""} · 状态：${r.status || ""}`);
    if (r.distance_km) lines.push(`- 奔赴里程：${r.distance_km} km · 方式：${r.transport || ""}`);
    if (r.note_him) lines.push(`- 振国手记：${r.note_him}`);
    if (r.note_her) lines.push(`- 娜娜手记：${r.note_her}`);
    lines.push("");
  }
  return lines.join("\n");
}

function formatPromptsMarkdown(rows) {
  const lines = ["# 千里暖居 · 双人默契问答", ""];
  for (const r of rows || []) {
    lines.push(`## ${r.question || ""}`);
    lines.push(`- **振国**：${r.answer_him || "（待回答）"}`);
    lines.push(`- **娜娜**：${r.answer_her || "（待回答）"}`);
    lines.push("");
  }
  return lines.join("\n");
}

function formatWishesMarkdown(rows) {
  const lines = ["# 千里暖居 · 愿望清单", ""];
  for (const r of rows || []) {
    const done = r.status === "done" ? "x" : " ";
    lines.push(`- [${done}] **${r.title || ""}** (${r.category || "wish"}${r.completed_date ? ` · 完成于 ${r.completed_date}` : ""})${r.note ? ` — ${r.note}` : ""}`);
  }
  lines.push("");
  return lines.join("\n");
}

function formatGymWorkoutsMarkdown(rows) {
  const lines = ["# 栖光运动间 · 双人训练记录", ""];
  for (const r of rows || []) {
    const dist = r.distance_km ? ` · ${r.distance_km} km` : "";
    const cal = r.calories ? ` · ${r.calories} kcal` : "";
    lines.push(`- **${r.workout_date}** · [${roleDisplayZh(r.owner_role)}] **${r.title || r.type}** (${r.duration_min || 0} 分钟${dist}${cal})${r.note ? ` — ${r.note}` : ""}`);
  }
  lines.push("");
  return lines.join("\n");
}

function formatGymChatMarkdown(rows) {
  const lines = ["# 栖光运动间 · 陪练聊天档案", ""];
  const ordered = [...(rows || [])].reverse();
  for (const m of ordered) {
    if (Number(m.recalled) === 1) continue;
    const ts = toShanghaiDateTimeStr(m.created_at);
    const who = roleDisplayZh(m.from_role);
    let body = m.text_content || "";
    if (!body && m.msg_type && m.msg_type !== "text") body = `[${m.msg_type}]`;
    lines.push(`- \`${ts}\` **${who}**：${body}`);
  }
  lines.push("");
  return lines.join("\n");
}

export async function mirrorWithNanaPhotoToDrive(env, photoRow) {
  try {
    if (!photoRow?.id) return null;
    const access = await getValidGoogleAccess(env);
    if (!access || !access.conn.settings?.autoDriveSync) return null;
    const rawData = photoRow.image_data || photoRow.thumb_data || "";
    const parsed = parseDataUrlToBinary(rawData);
    if (!parsed) return null;
    const fileName = buildWithNanaPhotoFileName(photoRow, parsed.ext);
    const uploaded = await upsertMappedDriveBinary(env, access, {
      entityKey: `wn_photo:${photoRow.id}`,
      folderKey: "WithNanaPhotos",
      fileName,
      mimeType: parsed.mimeType,
      bytes: parsed.bytes,
      localUpdatedAt: photoRow.updated_at || photoRow.created_at,
      useCoupleFolders: true
    });
    await mirrorWithNanaRecordsToDrive(env, "photos-index", access);
    return uploaded;
  } catch (err) {
    console.warn("[google-drive-mirror-wn-photo]", err?.message || err);
    return null;
  }
}

export async function mirrorWithNanaLetterToDrive(env, letterRow) {
  try {
    if (!letterRow?.id) return null;
    const access = await getValidGoogleAccess(env);
    if (!access || !access.conn.settings?.autoDriveSync) return null;
    const dateStr = toShanghaiDateStr(letterRow.created_at, "letter");
    const slug = sanitizeFileSegment(letterRow.title || "信笺", "letter");
    const fileName = `${dateStr}-${roleDisplayZh(letterRow.author)}-${slug}-${letterRow.id.slice(-4)}.md`;
    return await upsertMappedDriveBinary(env, access, {
      entityKey: `wn_letter:${letterRow.id}`,
      folderKey: "WithNanaLetters",
      fileName,
      mimeType: "text/markdown; charset=utf-8",
      bytes: textEncoder.encode(formatWithNanaLetterMarkdown(letterRow)),
      localUpdatedAt: letterRow.updated_at || letterRow.created_at,
      useCoupleFolders: true
    });
  } catch (err) {
    console.warn("[google-drive-mirror-wn-letter]", err?.message || err);
    return null;
  }
}

export async function mirrorWithNanaRecordsToDrive(env, scope = "all", existingAccess = null) {
  try {
    const access = existingAccess || (await getValidGoogleAccess(env));
    if (!access || !access.conn.settings?.autoDriveSync) return false;
    const nowIso = new Date().toISOString();

    const doScope = (s) => scope === "all" || scope === s;
    if (doScope("photos-index")) {
      const res = await env.DB
        .prepare(
          `SELECT id, reunion_id, wish_id, width, height, dominant_color, taken_date, city, title, caption,
                  tags_json, frame_style, filter_style, is_starred, is_moment, back_note_him, back_note_him_at,
                  back_note_her, back_note_her_at, seal_unlock_date, uploaded_by, created_at, updated_at
           FROM wn_photos ORDER BY taken_date DESC, created_at DESC`
        )
        .all();
      await upsertMappedDriveBinary(env, access, {
        entityKey: "wn_archive:photos-index",
        folderKey: "WithNanaMemories",
        fileName: "photos-index.json",
        mimeType: "application/json; charset=utf-8",
        bytes: textEncoder.encode(JSON.stringify({ updatedAt: nowIso, count: (res.results || []).length, photos: res.results || [] }, null, 2)),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
    }
    if (doScope("reunions")) {
      const res = await env.DB.prepare("SELECT * FROM wn_reunions ORDER BY start_date DESC, episode_num DESC").all();
      const rows = res.results || [];
      await upsertMappedDriveBinary(env, access, {
        entityKey: "wn_archive:reunions-md",
        folderKey: "WithNanaMemories",
        fileName: "reunions.md",
        mimeType: "text/markdown; charset=utf-8",
        bytes: textEncoder.encode(formatReunionsMarkdown(rows)),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
      await upsertMappedDriveBinary(env, access, {
        entityKey: "wn_archive:reunions-json",
        folderKey: "WithNanaMemories",
        fileName: "reunions.json",
        mimeType: "application/json; charset=utf-8",
        bytes: textEncoder.encode(JSON.stringify({ updatedAt: nowIso, reunions: rows }, null, 2)),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
    }
    if (doScope("prompts")) {
      const res = await env.DB.prepare("SELECT * FROM wn_prompts ORDER BY created_at DESC").all();
      await upsertMappedDriveBinary(env, access, {
        entityKey: "wn_archive:prompts-md",
        folderKey: "WithNanaMemories",
        fileName: "prompts.md",
        mimeType: "text/markdown; charset=utf-8",
        bytes: textEncoder.encode(formatPromptsMarkdown(res.results || [])),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
    }
    if (doScope("wishes")) {
      const res = await env.DB.prepare("SELECT * FROM wn_wishes ORDER BY status ASC, created_at DESC").all();
      await upsertMappedDriveBinary(env, access, {
        entityKey: "wn_archive:wishes-md",
        folderKey: "WithNanaMemories",
        fileName: "wishes.md",
        mimeType: "text/markdown; charset=utf-8",
        bytes: textEncoder.encode(formatWishesMarkdown(res.results || [])),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
    }
    if (doScope("cottage")) {
      const [profileRow, homeRow, v2Row, petsRes, logsRes] = await Promise.all([
        env.DB.prepare("SELECT * FROM wn_profile LIMIT 1").first().catch(() => null),
        env.DB.prepare("SELECT * FROM wn_home_state LIMIT 1").first().catch(() => null),
        env.DB.prepare("SELECT * FROM wn_cottage_v2 LIMIT 1").first().catch(() => null),
        env.DB.prepare("SELECT * FROM wn_pets ORDER BY id ASC").all().catch(() => ({ results: [] })),
        env.DB.prepare("SELECT * FROM wn_pet_logs ORDER BY created_at DESC LIMIT 80").all().catch(() => ({ results: [] }))
      ]);
      // Strip all auth secrets (hashes, salts, invite hashes, phoneAuth) before archiving cottage state to Drive
      const safeProfile = profileRow
        ? {
            ...profileRow,
            partner_pass_hash: undefined,
            partner_pass_salt: undefined,
            partner_invite_hash: undefined,
            him_code_hash: undefined,
            her_code_hash: undefined
          }
        : null;
      let safeV2 = null;
      if (v2Row) {
        let safePrefsJson = v2Row.prefs_json || "{}";
        try {
          const parsedPrefs = JSON.parse(safePrefsJson);
          if (parsedPrefs && typeof parsedPrefs === "object") {
            delete parsedPrefs.phoneAuth;
            delete parsedPrefs.himCodeHash;
            delete parsedPrefs.himCodeSalt;
            safePrefsJson = JSON.stringify(parsedPrefs);
          }
        } catch {}
        safeV2 = { ...v2Row, prefs_json: safePrefsJson };
      }
      await upsertMappedDriveBinary(env, access, {
        entityKey: "wn_archive:cottage-state",
        folderKey: "WithNanaMemories",
        fileName: "cottage-state.json",
        mimeType: "application/json; charset=utf-8",
        bytes: textEncoder.encode(
          JSON.stringify(
            {
              updatedAt: nowIso,
              profile: safeProfile,
              home: homeRow || null,
              cottageV2: safeV2,
              pets: petsRes?.results || [],
              petLogs: logsRes?.results || []
            },
            null,
            2
          )
        ),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
    }
    return true;
  } catch (err) {
    console.warn("[google-drive-mirror-wn-records]", err?.message || err);
    return false;
  }
}

export async function mirrorGymPhotoToDrive(env, photoRow) {
  try {
    if (!photoRow?.id) return null;
    // Privacy invariant: NEVER mirror partner's ('her') private physique photos to owner's ('him') Google Drive!
    if (photoRow.owner_role === "her" && photoRow.visibility !== "shared") return null;
    const access = await getValidGoogleAccess(env);
    if (!access || !access.conn.settings?.autoDriveSync) return null;
    const rawData = photoRow.image_data || photoRow.thumb_data || "";
    const parsed = parseDataUrlToBinary(rawData);
    if (!parsed) return null;
    const fileName = buildGymPhotoFileName(photoRow, parsed.ext);
    const uploaded = await upsertMappedDriveBinary(env, access, {
      entityKey: `gym_photo:${photoRow.id}`,
      folderKey: "KineticPhotos",
      fileName,
      mimeType: parsed.mimeType,
      bytes: parsed.bytes,
      localUpdatedAt: photoRow.updated_at || photoRow.created_at,
      useCoupleFolders: true
    });
    await mirrorGymRecordsToDrive(env, "physique-index", access);
    return uploaded;
  } catch (err) {
    console.warn("[google-drive-mirror-gym-photo]", err?.message || err);
    return null;
  }
}

export async function mirrorGymChatMediaToDrive(env, msgRow, existingAccess = null) {
  try {
    if (!msgRow?.id || !msgRow.payload_json) return null;
    let payload = null;
    try {
      payload = typeof msgRow.payload_json === "string" ? JSON.parse(msgRow.payload_json) : msgRow.payload_json;
    } catch {
      return null;
    }
    const rawMedia = payload?.imageData || payload?.audioData || "";
    if (!rawMedia || typeof rawMedia !== "string" || !rawMedia.startsWith("data:")) return null;
    const parsed = parseDataUrlToBinary(rawMedia);
    if (!parsed) return null;
    const access = existingAccess || (await getValidGoogleAccess(env));
    if (!access || !access.conn.settings?.autoDriveSync) return null;
    const dateStr = toShanghaiDateStr(msgRow.created_at, "media");
    const who = roleDisplayZh(msgRow.from_role);
    const kind = msgRow.msg_type === "voice" ? "voice" : "photo";
    const fileName = `${dateStr}-${who}-${kind}-${msgRow.id.slice(-5)}.${parsed.ext}`;
    return await upsertMappedDriveBinary(env, access, {
      entityKey: `gym_media:${msgRow.id}`,
      folderKey: "KineticChatMedia",
      fileName,
      mimeType: parsed.mimeType,
      bytes: parsed.bytes,
      localUpdatedAt: msgRow.updated_at || msgRow.created_at,
      useCoupleFolders: true
    });
  } catch (err) {
    console.warn("[google-drive-mirror-gym-media]", err?.message || err);
    return null;
  }
}

export async function mirrorGymRecordsToDrive(env, scope = "all", existingAccess = null) {
  try {
    const access = existingAccess || (await getValidGoogleAccess(env));
    if (!access || !access.conn.settings?.autoDriveSync) return false;
    const nowIso = new Date().toISOString();
    const doScope = (s) => scope === "all" || scope === s;

    if (doScope("workouts")) {
      const res = await env.DB.prepare("SELECT * FROM gym_workouts ORDER BY workout_date DESC, created_at DESC").all();
      const rows = res.results || [];
      await upsertMappedDriveBinary(env, access, {
        entityKey: "gym_archive:workouts-md",
        folderKey: "KineticWorkouts",
        fileName: "workouts.md",
        mimeType: "text/markdown; charset=utf-8",
        bytes: textEncoder.encode(formatGymWorkoutsMarkdown(rows)),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
      await upsertMappedDriveBinary(env, access, {
        entityKey: "gym_archive:workouts-json",
        folderKey: "KineticWorkouts",
        fileName: "workouts.json",
        mimeType: "application/json; charset=utf-8",
        bytes: textEncoder.encode(JSON.stringify({ updatedAt: nowIso, count: rows.length, workouts: rows }, null, 2)),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
    }
    if (doScope("metrics")) {
      const [metricsRes, goalsRes] = await Promise.all([
        env.DB.prepare("SELECT * FROM gym_body_metrics ORDER BY log_date DESC, created_at DESC").all(),
        env.DB.prepare("SELECT * FROM gym_goals ORDER BY owner_role ASC").all()
      ]);
      await upsertMappedDriveBinary(env, access, {
        entityKey: "gym_archive:metrics-json",
        folderKey: "KineticWorkouts",
        fileName: "body-metrics-and-goals.json",
        mimeType: "application/json; charset=utf-8",
        bytes: textEncoder.encode(
          JSON.stringify({ updatedAt: nowIso, metrics: metricsRes.results || [], goals: goalsRes.results || [] }, null, 2)
        ),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
    }
    if (doScope("physique-index")) {
      const res = await env.DB
        .prepare(
          `SELECT id, owner_role, taken_date, pose, visibility, width, height, weight_kg, body_fat_pct,
                  waist_cm, note, cheered_by_partner, cheer_note, created_at, updated_at
           FROM gym_photos
           WHERE NOT (owner_role = 'her' AND visibility != 'shared')
           ORDER BY taken_date DESC, created_at DESC`
        )
        .all();
      await upsertMappedDriveBinary(env, access, {
        entityKey: "gym_archive:physique-index",
        folderKey: "KineticWorkouts",
        fileName: "physique-index.json",
        mimeType: "application/json; charset=utf-8",
        bytes: textEncoder.encode(JSON.stringify({ updatedAt: nowIso, count: (res.results || []).length, photos: res.results || [] }, null, 2)),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
    }
    if (doScope("chat")) {
      const res = await env.DB.prepare("SELECT * FROM gym_messages ORDER BY created_at DESC LIMIT 500").all();
      const rows = res.results || [];
      await upsertMappedDriveBinary(env, access, {
        entityKey: "gym_archive:chat-md",
        folderKey: "KineticChat",
        fileName: "companion-chat.md",
        mimeType: "text/markdown; charset=utf-8",
        bytes: textEncoder.encode(formatGymChatMarkdown(rows)),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
      // Strip inline base64 media from JSON transcript (media files live in ChatMedia/)
      const slimRows = rows.map((r) => {
        let p = null;
        try { p = r.payload_json ? JSON.parse(r.payload_json) : null; } catch {}
        if (p && (p.imageData || p.audioData)) {
          p = { ...p, ...(p.imageData ? { imageData: `[saved in ChatMedia: gym_media:${r.id}]` } : {}), ...(p.audioData ? { audioData: `[saved in ChatMedia: gym_media:${r.id}]` } : {}) };
        }
        return { ...r, payload: p, payload_json: undefined };
      });
      await upsertMappedDriveBinary(env, access, {
        entityKey: "gym_archive:chat-json",
        folderKey: "KineticChat",
        fileName: "messages.json",
        mimeType: "application/json; charset=utf-8",
        bytes: textEncoder.encode(JSON.stringify({ updatedAt: nowIso, count: slimRows.length, messages: slimRows }, null, 2)),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
    }
    if (doScope("strength")) {
      const sRes = await env.DB.prepare("SELECT owner_role, state_json, updated_at FROM gym_strength_state ORDER BY owner_role ASC").all().catch(() => ({ results: [] }));
      const byRole = {};
      const mdLines = [`# OpenGym Strength & Routine Archive`, ``, `> Updated: ${nowIso}`, ``];
      for (const r of sRes.results || []) {
        let parsed = null;
        try { parsed = JSON.parse(r.state_json); } catch {}
        if (!parsed) continue;
        byRole[r.owner_role] = { ...parsed, updatedAt: r.updated_at || parsed.updatedAt || nowIso };
        const sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
        const routines = Array.isArray(parsed.routines) ? parsed.routines : [];
        mdLines.push(`## ${r.owner_role === "her" ? "娜娜 (her)" : "振国 (him)"}`);
        mdLines.push(`- 计划数：${routines.length} · 历史训练：${sessions.length} 次`);
        for (const s of sessions.slice(0, 20)) {
          mdLines.push(`  - ${s.date || ""} · **${s.title || "力量训练"}** (${s.durationMin || 0} min · ${Math.round(s.totalVolumeKg || 0)} kg · ${s.prCount || 0} PR)`);
        }
        mdLines.push(``);
      }
      await upsertMappedDriveBinary(env, access, {
        entityKey: "gym_archive:strength-json",
        folderKey: "KineticWorkouts",
        fileName: "opengym-strength.json",
        mimeType: "application/json; charset=utf-8",
        bytes: textEncoder.encode(JSON.stringify({ format: "opengym-kinetic-v1", updatedAt: nowIso, profiles: byRole }, null, 2)),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
      await upsertMappedDriveBinary(env, access, {
        entityKey: "gym_archive:strength-md",
        folderKey: "KineticWorkouts",
        fileName: "strength-summary.md",
        mimeType: "text/markdown; charset=utf-8",
        bytes: textEncoder.encode(mdLines.join("\n")),
        localUpdatedAt: nowIso,
        useCoupleFolders: true
      });
    }
    return true;
  } catch (err) {
    console.warn("[google-drive-mirror-gym-records]", err?.message || err);
    return false;
  }
}

export async function syncGymStrengthToDrive(env) {
  try {
    const access = await getValidGoogleAccess(env);
    if (!access) {
      return { ok: false, error: "尚未在午后书房连接 Google 云盘（请由主理人在书房授权 Google Drive）。" };
    }
    const nowIso = new Date().toISOString();
    const sRes = await env.DB.prepare("SELECT owner_role, state_json, updated_at FROM gym_strength_state ORDER BY owner_role ASC").all().catch(() => ({ results: [] }));
    const byRole = {};
    for (const r of sRes.results || []) {
      try { byRole[r.owner_role] = { ...JSON.parse(r.state_json), updatedAt: r.updated_at || nowIso }; } catch {}
    }
    await upsertMappedDriveBinary(env, access, {
      entityKey: "gym_archive:strength-json",
      folderKey: "KineticWorkouts",
      fileName: "opengym-strength.json",
      mimeType: "application/json; charset=utf-8",
      bytes: textEncoder.encode(JSON.stringify({ format: "opengym-kinetic-v1", updatedAt: nowIso, profiles: byRole }, null, 2)),
      localUpdatedAt: nowIso,
      useCoupleFolders: true
    });
    return { ok: true, syncedAt: nowIso, profilesCount: Object.keys(byRole).length };
  } catch (err) {
    return { ok: false, error: `Google 云盘同步失败：${err?.message || "未知错误"}` };
  }
}

export async function restoreGymStrengthFromDrive(env, ownerRole) {
  try {
    const bin = await readDriveEntityBinary(env, "gym_archive:strength-json");
    if (!bin || !bin.bytes) {
      return { ok: false, error: "Google 云盘中暂未找到 opengym-strength.json 备份，请先执行一次同步。" };
    }
    const text = new TextDecoder().decode(bin.bytes);
    const parsed = JSON.parse(text);
    const profile = parsed?.profiles?.[ownerRole] || (parsed?.routines || parsed?.sessions ? parsed : null);
    if (!profile || typeof profile !== "object") {
      return { ok: false, error: `云盘备份中暂未包含当前角色（${ownerRole}）的训练记录。` };
    }
    return { ok: true, state: profile, backupUpdatedAt: parsed?.updatedAt || null };
  } catch (err) {
    return { ok: false, error: `从 Google 云盘恢复失败：${err?.message || "解析错误"}` };
  }
}

export async function trashDriveEntity(env, entityKey) {
  try {
    if (!entityKey) return false;
    await ensureGoogleTables(env.DB);
    const mapRow = await env.DB
      .prepare("SELECT drive_file_id FROM google_drive_map WHERE entity_key = ?")
      .bind(entityKey)
      .first();
    if (!mapRow?.drive_file_id) return false;
    const access = await getValidGoogleAccess(env);
    if (!access) return false;
    const fetcher = getGoogleFetcher(env);
    const trashRes = await fetcher(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(mapRow.drive_file_id)}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${access.accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ trashed: true })
    }).catch(() => null);
    await cancelBodyQuietly(trashRes);
    await env.DB.prepare("DELETE FROM google_drive_map WHERE entity_key = ?").bind(entityKey).run();
    return true;
  } catch (err) {
    console.warn("[google-drive-trash-entity]", err?.message || err);
    return false;
  }
}

export async function readDriveEntityBinary(env, entityKey) {
  try {
    if (!entityKey) return null;
    await ensureGoogleTables(env.DB);
    const mapRow = await env.DB
      .prepare("SELECT drive_file_id, file_name FROM google_drive_map WHERE entity_key = ?")
      .bind(entityKey)
      .first();
    if (!mapRow?.drive_file_id) return null;
    const access = await getValidGoogleAccess(env);
    if (!access) return null;
    const fetcher = getGoogleFetcher(env);
    const mediaRes = await fetcher(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(mapRow.drive_file_id)}?alt=media`,
      { headers: { Authorization: `Bearer ${access.accessToken}` } }
    );
    if (!mediaRes.ok) {
      await cancelBodyQuietly(mediaRes);
      return null;
    }
    const buf = await mediaRes.arrayBuffer();
    const ct = mediaRes.headers.get("content-type") || (mapRow.file_name?.endsWith(".webp") ? "image/webp" : mapRow.file_name?.endsWith(".png") ? "image/png" : "image/jpeg");
    return { bytes: new Uint8Array(buf), mimeType: ct, fileName: mapRow.file_name || "" };
  } catch {
    return null;
  }
}

export async function readDriveEntityDataUrl(env, entityKey) {
  const bin = await readDriveEntityBinary(env, entityKey);
  if (!bin?.bytes?.length) return "";
  return `data:${bin.mimeType};base64,${toBase64(bin.bytes)}`;
}

export async function handleGoogleDriveSyncCoupleBatch(request, env) {
  let access;
  try {
    access = await getValidGoogleAccess(env);
  } catch {
    return jsonResponse({ error: "Google 授权已失效，请重新连接账号。", needsReauth: true }, 401);
  }
  if (!access) return jsonResponse({ error: "请先绑定 Google 账号" }, 400);

  const reqUrl = new URL(request.url);
  const limit = Math.max(1, Math.min(25, Math.round(Number(reqUrl.searchParams.get("limit")) || 15)));
  const syncArchives = reqUrl.searchParams.get("archives") !== "0";

  const { folders } = await ensureCoupleDriveFolders(env, access);
  const existingMapRes = await env.DB
    .prepare("SELECT entity_key, local_updated_at FROM google_drive_map WHERE entity_key LIKE 'wn_%' OR entity_key LIKE 'gym_%'")
    .all();
  const syncedMap = new Map((existingMapRes.results || []).map((r) => [r.entity_key, r.local_updated_at || ""]));

  let opsUsed = 0;
  let syncedWnPhotos = 0;
  let syncedGymPhotos = 0;
  let syncedChatMedia = 0;
  let syncedLetters = 0;
  let remainingPhotos = 0;

  // 1. Incremental Cottage Photos (with full image_data decoded to real image files in Drive)
  const wnPhotoMeta = await env.DB
    .prepare("SELECT id, updated_at, created_at FROM wn_photos ORDER BY taken_date DESC, created_at DESC")
    .all()
    .catch(() => ({ results: [] }));
  for (const meta of wnPhotoMeta.results || []) {
    const key = `wn_photo:${meta.id}`;
    const stamp = meta.updated_at || meta.created_at || "";
    if (syncedMap.has(key) && syncedMap.get(key) >= stamp) continue;
    if (opsUsed >= limit) {
      remainingPhotos++;
      continue;
    }
    const fullRow = await env.DB.prepare("SELECT * FROM wn_photos WHERE id = ?").bind(meta.id).first();
    const parsed = fullRow ? parseDataUrlToBinary(fullRow.image_data || fullRow.thumb_data || "") : null;
    if (parsed) {
      await upsertMappedDriveBinary(env, access, {
        entityKey: key,
        folderKey: "WithNanaPhotos",
        fileName: buildWithNanaPhotoFileName(fullRow, parsed.ext),
        mimeType: parsed.mimeType,
        bytes: parsed.bytes,
        localUpdatedAt: stamp,
        useCoupleFolders: true
      });
      syncedWnPhotos++;
      opsUsed++;
    }
  }

  // 2. Incremental Gym Physique Photos (strictly exclude her's private physique photos!)
  const gymPhotoMeta = await env.DB
    .prepare(
      `SELECT id, updated_at, created_at FROM gym_photos
       WHERE NOT (owner_role = 'her' AND visibility != 'shared')
       ORDER BY taken_date DESC, created_at DESC`
    )
    .all()
    .catch(() => ({ results: [] }));
  for (const meta of gymPhotoMeta.results || []) {
    const key = `gym_photo:${meta.id}`;
    const stamp = meta.updated_at || meta.created_at || "";
    if (syncedMap.has(key) && syncedMap.get(key) >= stamp) continue;
    if (opsUsed >= limit) {
      remainingPhotos++;
      continue;
    }
    const fullRow = await env.DB.prepare("SELECT * FROM gym_photos WHERE id = ?").bind(meta.id).first();
    const parsed = fullRow ? parseDataUrlToBinary(fullRow.image_data || fullRow.thumb_data || "") : null;
    if (parsed) {
      await upsertMappedDriveBinary(env, access, {
        entityKey: key,
        folderKey: "KineticPhotos",
        fileName: buildGymPhotoFileName(fullRow, parsed.ext),
        mimeType: parsed.mimeType,
        bytes: parsed.bytes,
        localUpdatedAt: stamp,
        useCoupleFolders: true
      });
      syncedGymPhotos++;
      opsUsed++;
    }
  }

  // 3. Incremental Gym Companion Chat Media (photos & voice notes)
  const chatMediaRows = await env.DB
    .prepare("SELECT id, from_role, msg_type, payload_json, created_at, updated_at FROM gym_messages WHERE msg_type IN ('photo', 'voice') AND recalled = 0 ORDER BY created_at DESC")
    .all()
    .catch(() => ({ results: [] }));
  for (const mRow of chatMediaRows.results || []) {
    const key = `gym_media:${mRow.id}`;
    const stamp = mRow.updated_at || mRow.created_at || "";
    if (syncedMap.has(key) && syncedMap.get(key) >= stamp) continue;
    if (opsUsed >= limit) {
      remainingPhotos++;
      continue;
    }
    const up = await mirrorGymChatMediaToDrive(env, mRow, access);
    if (up) {
      syncedChatMedia++;
      opsUsed++;
    }
  }

  // 4. Incremental Cottage Letters
  const letterRows = await env.DB
    .prepare("SELECT * FROM wn_letters ORDER BY created_at DESC")
    .all()
    .catch(() => ({ results: [] }));
  for (const lRow of letterRows.results || []) {
    const key = `wn_letter:${lRow.id}`;
    const stamp = lRow.updated_at || lRow.created_at || "";
    if (syncedMap.has(key) && syncedMap.get(key) >= stamp) continue;
    if (opsUsed >= limit) {
      remainingPhotos++;
      continue;
    }
    await upsertMappedDriveBinary(env, access, {
      entityKey: key,
      folderKey: "WithNanaLetters",
      fileName: `${toShanghaiDateStr(lRow.created_at, "letter")}-${roleDisplayZh(lRow.author)}-${sanitizeFileSegment(lRow.title || "信笺", "letter")}-${lRow.id.slice(-4)}.md`,
      mimeType: "text/markdown; charset=utf-8",
      bytes: textEncoder.encode(formatWithNanaLetterMarkdown(lRow)),
      localUpdatedAt: stamp,
      useCoupleFolders: true
    });
    syncedLetters++;
    opsUsed++;
  }

  // 5. Sync all Cottage & Gym Markdown + JSON memory/workout/chat archives when media batch finishes or requested
  let syncedArchives = false;
  if (syncArchives && remainingPhotos === 0) {
    await mirrorWithNanaRecordsToDrive(env, "all", access);
    await mirrorGymRecordsToDrive(env, "all", access);
    syncedArchives = true;
  }

  return jsonResponse({
    ok: true,
    account: access.conn.email,
    syncedWnPhotos,
    syncedGymPhotos,
    syncedChatMedia,
    syncedLetters,
    syncedArchives,
    remainingPhotos,
    done: remainingPhotos === 0,
    folders: {
      WithNana: folders.WithNana,
      WithNanaPhotos: folders.WithNanaPhotos,
      WithNanaLetters: folders.WithNanaLetters,
      WithNanaMemories: folders.WithNanaMemories,
      KineticRoom: folders.KineticRoom,
      KineticPhotos: folders.KineticPhotos,
      KineticWorkouts: folders.KineticWorkouts,
      KineticChat: folders.KineticChat,
      KineticChatMedia: folders.KineticChatMedia
    },
    syncedAt: new Date().toISOString()
  });
}

let lastCatchUpAttemptMs = 0;
export async function catchUpCoupleDriveInBackground(env, batchLimit = 10) {
  try {
    const now = Date.now();
    if (now - lastCatchUpAttemptMs < 20_000) return false;
    lastCatchUpAttemptMs = now;

    const access = await getValidGoogleAccess(env);
    if (!access || !access.conn.settings?.autoDriveSync) return false;

    // Fast O(1) check: are there any unsynced photos or missing archive markers?
    const counts = await env.DB
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM wn_photos p WHERE NOT EXISTS (SELECT 1 FROM google_drive_map m WHERE m.entity_key = 'wn_photo:' || p.id)) AS unsynced_wn,
          (SELECT COUNT(*) FROM gym_photos g WHERE NOT (g.owner_role = 'her' AND g.visibility != 'shared') AND NOT EXISTS (SELECT 1 FROM google_drive_map m WHERE m.entity_key = 'gym_photo:' || g.id)) AS unsynced_gym,
          (SELECT COUNT(*) FROM google_drive_map WHERE entity_key IN ('wn_archive:reunions-md','gym_archive:workouts-md')) AS archives_ok`
      )
      .first()
      .catch(() => null);
    if (!counts) return false;
    const unsyncedTotal = Number(counts.unsynced_wn || 0) + Number(counts.unsynced_gym || 0);
    if (unsyncedTotal === 0 && Number(counts.archives_ok || 0) >= 2) {
      return false; // Everything already synced — zero Drive API calls!
    }

    const fakeReq = new Request(`https://internal/api/journal/google/drive/sync-couple?limit=${batchLimit}`);
    await handleGoogleDriveSyncCoupleBatch(fakeReq, env);
    return true;
  } catch (err) {
    console.warn("[google-drive-catchup]", err?.message || err);
    return false;
  }
}

/* ============================================================================
   10. COTTAGE VINYL TURNTABLE CLOUD MP3 LIBRARY (WarmStudySanctuary/WithNana/Music)
   ============================================================================ */
const MAX_DRIVE_AUDIO_BYTES = 25 * 1024 * 1024;
const ALLOWED_AUDIO_EXT = /\.(mp3|m4a|aac|ogg|wav|flac)$/i;
let musicListCache = { ts: 0, data: null };

async function assertTrackInWithNanaMusic(env, access, safeId) {
  await ensureGoogleTables(env.DB);
  const mapped = await env.DB
    .prepare("SELECT drive_file_id FROM google_drive_map WHERE drive_file_id = ? AND folder_name = 'WithNanaMusic'")
    .bind(safeId)
    .first()
    .catch(() => null);
  if (mapped?.drive_file_id) return true;

  // Allow files placed directly into WarmStudySanctuary/WithNana/Music/ while strictly rejecting Study/other Drive files!
  const { folders } = await ensureCoupleDriveFolders(env, access);
  const fetcher = getGoogleFetcher(env);
  const metaRes = await fetcher(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(safeId)}?fields=id,name,parents,trashed,modifiedTime`,
    { headers: { Authorization: `Bearer ${access.accessToken}` } }
  );
  if (!metaRes.ok) {
    await cancelBodyQuietly(metaRes);
    return false;
  }
  const meta = await metaRes.json().catch(() => null);
  if (!meta || meta.trashed || !Array.isArray(meta.parents) || !meta.parents.includes(folders.WithNanaMusic)) {
    return false;
  }
  const nowIso = new Date().toISOString();
  await env.DB
    .prepare(
      `INSERT INTO google_drive_map
       (entity_key, drive_file_id, folder_name, file_name, local_updated_at, drive_modified_time, synced_at)
       VALUES (?, ?, 'WithNanaMusic', ?, ?, ?, ?)
       ON CONFLICT(entity_key) DO NOTHING`
    )
    .bind(`wn_music:${safeId}`, safeId, meta.name || `${safeId}.mp3`, nowIso, meta.modifiedTime || nowIso, nowIso)
    .run()
    .catch(() => {});
  return true;
}

function parseAudioTrackMeta(fileName = "") {
  let base = String(fileName || "").replace(ALLOWED_AUDIO_EXT, "").trim() || "未命名唱片";
  // Strip leading 2-3 digit chart prefixes like "001 2.35AM-郑润泽" or "006Beside Me-Spylent"
  base = base.replace(/^\d{3}[\s._-]*(?=\S)/, "").trim() || base;
  const spaced = base.split(/\s+[-–—]\s+/);
  if (spaced.length >= 2) {
    return { artist: spaced[0].trim().slice(0, 48), title: spaced.slice(1).join(" - ").trim().slice(0, 72) };
  }
  // NetEase style "歌名-歌手" (split on last hyphen so titles like "2.35AM" or "A-B-歌手" stay intact)
  const lastDash = base.lastIndexOf("-");
  if (lastDash > 0 && lastDash < base.length - 1) {
    const title = base.slice(0, lastDash).trim();
    const artist = base.slice(lastDash + 1).trim();
    if (title && artist) {
      return { title: title.slice(0, 72), artist: artist.slice(0, 48) };
    }
  }
  return { artist: "云盘黑胶", title: base.slice(0, 72) };
}

function guessAudioMime(fileName = "", fallback = "audio/mpeg") {
  const f = String(fileName || "").toLowerCase();
  if (f.endsWith(".mp3")) return "audio/mpeg";
  if (f.endsWith(".m4a") || f.endsWith(".aac")) return "audio/mp4";
  if (f.endsWith(".ogg")) return "audio/ogg";
  if (f.endsWith(".wav")) return "audio/wav";
  if (f.endsWith(".flac")) return "audio/flac";
  return fallback && fallback.startsWith("audio/") ? fallback : "audio/mpeg";
}

export async function listWithNanaDriveMusic(env, opts = {}) {
  const force = Boolean(opts?.force);
  if (!force && musicListCache.data && Date.now() - musicListCache.ts < 45_000) {
    return musicListCache.data;
  }
  await ensureGoogleTables(env.DB);
  let access = null;
  try {
    access = await getValidGoogleAccess(env);
  } catch {
    return { ok: true, connected: false, tracks: [] };
  }
  if (!access) return { ok: true, connected: false, tracks: [] };

  const { folders } = await ensureCoupleDriveFolders(env, access);
  const folderId = folders.WithNanaMusic;
  const fetcher = getGoogleFetcher(env);
  const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
  const byId = new Map();
  let pageToken = "";
  for (let page = 0; page < 4; page++) {
    const tokenPart = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "";
    const listRes = await fetcher(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(id,name,mimeType,size,modifiedTime)&orderBy=name&pageSize=500${tokenPart}`,
      { headers: { Authorization: `Bearer ${access.accessToken}` } }
    );
    if (!listRes.ok) {
      await cancelBodyQuietly(listRes);
      break;
    }
    const data = await listRes.json().catch(() => ({}));
    const files = Array.isArray(data?.files) ? data.files : [];
    for (const f of files) {
      if (!f || !f.id) continue;
      if (!ALLOWED_AUDIO_EXT.test(f.name || "") && !String(f.mimeType || "").startsWith("audio/")) continue;
      const meta = parseAudioTrackMeta(f.name);
      byId.set(f.id, {
        id: f.id,
        fileName: f.name,
        title: meta.title,
        artist: meta.artist,
        mimeType: guessAudioMime(f.name, f.mimeType),
        size: Number(f.size || 0),
        modifiedTime: f.modifiedTime || "",
        streamUrl: `/api/journal/withnana/music/${encodeURIComponent(f.id)}/stream`
      });
    }
    pageToken = typeof data?.nextPageToken === "string" ? data.nextPageToken : "";
    if (!pageToken) break;
  }
  // Merge D1 google_drive_map so freshly uploaded tracks appear instantaneously with zero Drive index lag
  const rows = await env.DB
    .prepare("SELECT drive_file_id, file_name, drive_modified_time FROM google_drive_map WHERE folder_name = 'WithNanaMusic' ORDER BY synced_at DESC")
    .all()
    .catch(() => ({ results: [] }));
  for (const r of rows.results || []) {
    if (!r?.drive_file_id || byId.has(r.drive_file_id)) continue;
    const meta = parseAudioTrackMeta(r.file_name);
    byId.set(r.drive_file_id, {
      id: r.drive_file_id,
      fileName: r.file_name,
      title: meta.title,
      artist: meta.artist,
      mimeType: guessAudioMime(r.file_name),
      size: 0,
      modifiedTime: r.drive_modified_time || "",
      streamUrl: `/api/journal/withnana/music/${encodeURIComponent(r.drive_file_id)}/stream`
    });
  }
  const result = { ok: true, connected: true, folderId, tracks: [...byId.values()] };
  musicListCache = { ts: Date.now(), data: result };
  return result;
}

export async function uploadWithNanaDriveMusic(request, env) {
  let access;
  try {
    access = await getValidGoogleAccess(env);
  } catch {
    return jsonResponse({ error: "Google 云盘授权已失效，请先在书房重新连接。" }, 401);
  }
  if (!access) return jsonResponse({ error: "尚未绑定 Google 云盘，无法上传音乐。" }, 400);

  const reqUrl = new URL(request.url);
  const rawName = reqUrl.searchParams.get("fileName") || request.headers.get("x-track-filename") || "track.mp3";
  let decodedName = rawName;
  try { decodedName = decodeURIComponent(rawName); } catch {}
  const fileName = sanitizeFileSegment(decodedName, "track.mp3");
  if (!ALLOWED_AUDIO_EXT.test(fileName)) {
    return jsonResponse({ error: "目前支持 mp3 / m4a / aac / ogg / wav / flac 音频文件" }, 400);
  }
  const skipExisting = reqUrl.searchParams.get("skipExisting") === "1";
  if (skipExisting) {
    await ensureGoogleTables(env.DB);
    const existing = await env.DB
      .prepare("SELECT drive_file_id, file_name, drive_modified_time FROM google_drive_map WHERE folder_name = 'WithNanaMusic' AND file_name = ? LIMIT 1")
      .bind(fileName)
      .first()
      .catch(() => null);
    if (existing?.drive_file_id) {
      const meta = parseAudioTrackMeta(existing.file_name || fileName);
      return jsonResponse({
        ok: true,
        skipped: true,
        track: {
          id: existing.drive_file_id,
          fileName: existing.file_name || fileName,
          title: meta.title,
          artist: meta.artist,
          mimeType: guessAudioMime(fileName),
          size: 0,
          modifiedTime: existing.drive_modified_time || "",
          streamUrl: `/api/journal/withnana/music/${encodeURIComponent(existing.drive_file_id)}/stream`
        }
      });
    }
  }
  // Validate Content-Length up front BEFORE reading request.body to prevent Worker RAM OOM
  const rawContentLen = request.headers.get("content-length");
  const contentLen = rawContentLen !== null ? Number(rawContentLen) : -1;
  if (Number.isFinite(contentLen) && contentLen > MAX_DRIVE_AUDIO_BYTES) {
    await cancelBodyQuietly(request);
    return jsonResponse({ error: "单首音频超过 25MB 上限，请压缩为标准 MP3 后上传" }, 413);
  }
  if (contentLen === 0 || !request.body) {
    return jsonResponse({ error: "音频文件内容为空" }, 400);
  }

  const { folders } = await ensureCoupleDriveFolders(env, access);
  const fetcher = getGoogleFetcher(env);
  const isMockFetcher = typeof env.__GOOGLE_FETCH === "function";
  const mimeType = guessAudioMime(fileName, request.headers.get("content-type") || "audio/mpeg");
  let uploaded = null;
  let finalSize = contentLen > 0 ? contentLen : 0;

  const streamRes = await uploadDriveStreamResumable(fetcher, access.accessToken, {
    existingFileId: null,
    parentId: folders.WithNanaMusic,
    fileName,
    mimeType,
    bodyStream: request.body,
    contentLen: contentLen > 0 ? contentLen : 0,
    isMockFetcher
  });

  if (streamRes.fallbackMultipart) {
    const buf = await request.arrayBuffer();
    if (!buf.byteLength) return jsonResponse({ error: "音频文件内容为空" }, 400);
    if (buf.byteLength > MAX_DRIVE_AUDIO_BYTES) {
      return jsonResponse({ error: "单首音频超过 25MB 上限，请压缩为标准 MP3 后上传" }, 413);
    }
    finalSize = buf.byteLength;
    uploaded = await upsertDriveBinaryFile(fetcher, access.accessToken, {
      existingFileId: null,
      parentId: folders.WithNanaMusic,
      fileName,
      mimeType,
      bytes: new Uint8Array(buf)
    });
  } else if (streamRes.error) {
    return jsonResponse({ error: streamRes.error }, streamRes.status || 502);
  } else {
    uploaded = streamRes.uploaded;
    finalSize = Number(uploaded.size || finalSize || 0);
  }

  const nowIso = new Date().toISOString();
  const entityKey = `wn_music:${uploaded.id}`;
  await env.DB
    .prepare(
      `INSERT INTO google_drive_map
       (entity_key, drive_file_id, folder_name, file_name, local_updated_at, drive_modified_time, synced_at)
       VALUES (?, ?, 'WithNanaMusic', ?, ?, ?, ?)
       ON CONFLICT(entity_key) DO UPDATE SET
        drive_file_id = excluded.drive_file_id,
        file_name = excluded.file_name,
        local_updated_at = excluded.local_updated_at,
        drive_modified_time = excluded.drive_modified_time,
        synced_at = excluded.synced_at`
    )
    .bind(entityKey, uploaded.id, fileName, nowIso, uploaded.modifiedTime || nowIso, nowIso)
    .run();

  const meta = parseAudioTrackMeta(fileName);
  musicListCache = { ts: 0, data: null };
  return jsonResponse({
    ok: true,
    track: {
      id: uploaded.id,
      fileName,
      title: meta.title,
      artist: meta.artist,
      mimeType,
      size: finalSize,
      modifiedTime: uploaded.modifiedTime || nowIso,
      streamUrl: `/api/journal/withnana/music/${encodeURIComponent(uploaded.id)}/stream`
    }
  });
}

export async function deleteWithNanaDriveMusic(env, trackId) {
  const safeId = String(trackId || "").replace(/[^A-Za-z0-9_-]/g, "");
  if (!safeId) return jsonResponse({ error: "无效音轨 ID" }, 400);
  let access;
  try {
    access = await getValidGoogleAccess(env);
  } catch {
    return jsonResponse({ error: "Google 云盘授权已失效" }, 401);
  }
  if (!access) return jsonResponse({ error: "尚未绑定 Google 云盘" }, 400);

  const allowed = await assertTrackInWithNanaMusic(env, access, safeId);
  if (!allowed) return jsonResponse({ error: "该文件不属于小屋唱片曲库，已拒绝访问" }, 403);

  const fetcher = getGoogleFetcher(env);
  const delRes = await fetcher(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(safeId)}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${access.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ trashed: true })
  }).catch(() => null);
  await cancelBodyQuietly(delRes);
  await env.DB
    .prepare("DELETE FROM google_drive_map WHERE entity_key = ? OR drive_file_id = ?")
    .bind(`wn_music:${safeId}`, safeId)
    .run()
    .catch(() => {});
  musicListCache = { ts: 0, data: null };
  return jsonResponse({ ok: true, deleted: safeId });
}

export async function streamWithNanaDriveMusic(request, env, trackId, scheduleBg = null) {
  const safeId = String(trackId || "").replace(/[^A-Za-z0-9_-]/g, "");
  if (!safeId) return jsonResponse({ error: "无效音轨 ID" }, 400);

  const method = (request.method || "GET").toUpperCase();
  const rangeHdr = request.headers.get("range") || "";
  const isRangeReq = /^bytes=\d+-\d*$/i.test(rangeHdr.trim());
  const runBg = typeof scheduleBg === "function" ? scheduleBg : (p) => p;
  const trackEtag = `"wn-music-${safeId}"`;

  // Verify the requested Drive ID belongs strictly to WithNanaMusic before serving (even on ETag / cache hits!)
  let access;
  try {
    access = await getValidGoogleAccess(env);
  } catch {
    _videoTokenCache = { token: "", expiresAtMs: 0 };
    return jsonResponse({ error: "Google 云盘授权已失效" }, 401);
  }
  if (!access) return jsonResponse({ error: "尚未绑定 Google 云盘" }, 400);

  const allowed = await assertTrackInWithNanaMusic(env, access, safeId);
  if (!allowed) return jsonResponse({ error: "该音频不属于小屋唱片曲库，已拒绝访问" }, 403);

  if (!isRangeReq && request.headers.get("if-none-match") === trackEtag) {
    return new Response(null, {
      status: 304,
      headers: securityHeaders({
        ETag: trackEtag,
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=86400",
        Vary: "Cookie"
      })
    });
  }

  // Authenticated Edge Cache (caches.default) for HEAD & Range chunks (206 wrapped as 200)
  const edgeCache = typeof caches !== "undefined" && caches?.default ? caches.default : null;
  const cacheKeyUrl = `https://wn-music-edge.internal/v1/${safeId}/${method === "HEAD" ? "head" : encodeURIComponent(rangeHdr || "full")}`;
  const cacheReq = new Request(cacheKeyUrl, { method: "GET" });
  if (edgeCache && (method === "HEAD" || isRangeReq)) {
    try {
      const hit = await edgeCache.match(cacheReq);
      if (hit) {
        const origStatus = Number(hit.headers.get("x-orig-status") || hit.status) || 200;
        const hitHeaders = new Headers(hit.headers);
        hitHeaders.delete("x-orig-status");
        hitHeaders.set("Cache-Control", "private, max-age=86400");
        hitHeaders.set("X-Edge-Audio-Cache", "HIT");
        return new Response(method === "HEAD" ? null : hit.body, {
          status: origStatus,
          headers: hitHeaders
        });
      }
    } catch {}
  }

  let accessToken = "";
  try {
    accessToken = await getFastGoogleAccessToken(env);
  } catch {
    _videoTokenCache = { token: "", expiresAtMs: 0 };
    return jsonResponse({ error: "Google 云盘授权已失效" }, 401);
  }
  if (!accessToken) accessToken = access.accessToken;
  const fetcher = getGoogleFetcher(env);

  if (method === "HEAD") {
    let meta = _videoMetaCache.get(`music:${safeId}`);
    if (!meta || Date.now() - meta.cachedAtMs > 10 * 60 * 1000) {
      let mRes = await fetcher(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(safeId)}?fields=size,mimeType,name,md5Checksum`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (mRes.status === 401) {
        await cancelBodyQuietly(mRes);
        _videoTokenCache = { token: "", expiresAtMs: 0 };
        accessToken = await getFastGoogleAccessToken(env).catch(() => "");
        if (accessToken) {
          mRes = await fetcher(
            `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(safeId)}?fields=size,mimeType,name,md5Checksum`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
        }
      }
      if (!mRes.ok) {
        const st = mRes.status;
        await cancelBodyQuietly(mRes);
        return jsonResponse({ error: "无法获取唱片音频信息" }, st === 404 ? 404 : 502);
      }
      const mj = await mRes.json().catch(() => ({}));
      meta = {
        size: String(mj.size || ""),
        mimeType: guessAudioMime(mj.name || "", mj.mimeType || "audio/mpeg"),
        etag: mj.md5Checksum ? `"${mj.md5Checksum}"` : trackEtag,
        cachedAtMs: Date.now()
      };
      setBoundedCache(_videoMetaCache, `music:${safeId}`, meta, 128);
    }
    const headHeaders = securityHeaders({
      "Content-Type": meta.mimeType,
      "Accept-Ranges": "bytes",
      ...(meta.size ? { "Content-Length": meta.size } : {}),
      ETag: meta.etag || trackEtag,
      "Cache-Control": "private, max-age=86400",
      "X-Edge-Audio-Cache": "MISS"
    });
    const headResp = new Response(null, { status: 200, headers: headHeaders });
    if (edgeCache) {
      const ch = new Headers(headHeaders);
      ch.set("Cache-Control", "public, max-age=86400");
      ch.set("X-Orig-Status", "200");
      runBg(edgeCache.put(cacheReq, new Response("", { status: 200, headers: ch })).catch(() => {}));
    }
    return headResp;
  }

  const reqHeaders = { Authorization: `Bearer ${accessToken}` };
  if (rangeHdr) reqHeaders.Range = rangeHdr;

  let mediaRes = await fetcher(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(safeId)}?alt=media`,
    { headers: reqHeaders }
  );
  if (mediaRes.status === 401) {
    await cancelBodyQuietly(mediaRes);
    _videoTokenCache = { token: "", expiresAtMs: 0 };
    accessToken = await getFastGoogleAccessToken(env).catch(() => "");
    if (accessToken) {
      reqHeaders.Authorization = `Bearer ${accessToken}`;
      mediaRes = await fetcher(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(safeId)}?alt=media`,
        { headers: reqHeaders }
      );
    }
  }
  if (!mediaRes.ok && mediaRes.status !== 206) {
    const st = mediaRes.status;
    await cancelBodyQuietly(mediaRes);
    return jsonResponse({ error: "无法从云盘读取该唱片音频" }, st === 404 ? 404 : 502);
  }

  const outHeaders = {
    "Content-Type": mediaRes.headers.get("content-type") || "audio/mpeg",
    "Accept-Ranges": "bytes",
    ETag: trackEtag,
    "Cache-Control": "private, max-age=86400",
    "X-Edge-Audio-Cache": "MISS"
  };
  const contentRange = mediaRes.headers.get("content-range");
  const contentLength = mediaRes.headers.get("content-length");
  if (contentRange) outHeaders["Content-Range"] = contentRange;
  if (contentLength) outHeaders["Content-Length"] = contentLength;

  const status = mediaRes.status === 206 ? 206 : 200;
  const resp = new Response(mediaRes.body || (await mediaRes.arrayBuffer()), {
    status,
    headers: securityHeaders(outHeaders)
  });

  const clNum = Number(contentLength || 0);
  if (edgeCache && status === 206 && clNum > 0 && clNum <= 4_500_000) {
    try {
      const cacheCopy = resp.clone();
      const cacheHeaders = new Headers(cacheCopy.headers);
      cacheHeaders.set("Cache-Control", "public, max-age=86400");
      cacheHeaders.set("X-Orig-Status", "206");
      runBg(edgeCache.put(cacheReq, new Response(cacheCopy.body, { status: 200, headers: cacheHeaders })).catch(() => {}));
    } catch {}
  }
  return resp;
}

/* ============================================================================
   11. KINETIC ROOM TEACHING LIBRARY VIDEO STREAMING & UPLOAD (Google Drive)
   - Stores large training MP4/MOV/WebM files in private Google Drive KineticRoom
     using streaming resumable upload (0 MB Worker RAM buffering!).
   - Streams video with full HTTP Range (206 Partial Content) for iOS Safari scrubbing.
   ============================================================================ */
export async function uploadGymGuideVideoToDrive(request, env, guideId, { fileName = "", mimeType = "video/mp4" } = {}) {
  let access;
  try {
    access = await getValidGoogleAccess(env);
  } catch {
    return { ok: false, status: 401, error: "Google 云盘授权已失效，请重新连接账号" };
  }
  if (!access) return { ok: false, status: 400, error: "尚未绑定 Google 云盘" };

  const safeName = sanitizeFileSegment(fileName || `${guideId}.mp4`, `${guideId}.mp4`);
  const safeMime = /^video\/(mp4|webm|quicktime|x-m4v)$/i.test(mimeType) ? mimeType : "video/mp4";
  const contentLen = Number(request.headers.get("content-length") || 0);
  if (contentLen > 95 * 1024 * 1024) {
    return { ok: false, status: 413, error: "单个教学视频请控制在 95MB 以内" };
  }

  const { folders } = await ensureCoupleDriveFolders(env, access);
  const parentId = folders.KineticRoom || folders.Root;
  const fetcher = getGoogleFetcher(env);

  // Initiate Google Drive resumable upload session
  const initRes = await fetcher("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,modifiedTime", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${access.accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": safeMime,
      ...(contentLen > 0 ? { "X-Upload-Content-Length": String(contentLen) } : {})
    },
    body: JSON.stringify({
      name: safeName,
      parents: [parentId]
    })
  });
  if (!initRes.ok) {
    const st = initRes.status;
    await cancelBodyQuietly(initRes);
    return { ok: false, status: 502, error: `云盘上传初始化失败 (${st})` };
  }
  const uploadUrl = initRes.headers.get("location");
  await cancelBodyQuietly(initRes);
  if (!uploadUrl) {
    return { ok: false, status: 502, error: "未能获取云盘续传地址" };
  }

  const putHeaders = { "Content-Type": safeMime };
  if (contentLen > 0) putHeaders["Content-Length"] = String(contentLen);

  const upRes = await fetcher(uploadUrl, {
    method: "PUT",
    headers: putHeaders,
    body: request.body
  });
  if (!upRes.ok) {
    const st = upRes.status;
    await cancelBodyQuietly(upRes);
    return { ok: false, status: 502, error: `视频写入云盘失败 (${st})` };
  }
  const uploaded = await upRes.json().catch(() => null);
  if (!uploaded?.id) {
    return { ok: false, status: 502, error: "云盘未返回文件 ID" };
  }

  const nowIso = new Date().toISOString();
  await ensureGoogleTables(env.DB);
  await env.DB
    .prepare(
      `INSERT INTO google_drive_map
       (entity_key, drive_file_id, folder_name, file_name, local_updated_at, drive_modified_time, synced_at)
       VALUES (?, ?, 'KineticRoom', ?, ?, ?, ?)
       ON CONFLICT(entity_key) DO UPDATE SET
        drive_file_id = excluded.drive_file_id,
        file_name = excluded.file_name,
        local_updated_at = excluded.local_updated_at,
        drive_modified_time = excluded.drive_modified_time,
        synced_at = excluded.synced_at`
    )
    .bind(`gym_guide_video:${guideId}`, uploaded.id, safeName, nowIso, uploaded.modifiedTime || nowIso, nowIso)
    .run();

  return {
    ok: true,
    driveFileId: uploaded.id,
    fileName: safeName,
    size: Number(uploaded.size || contentLen || 0)
  };
}

// In-isolate hot memoization for video Range requests (eliminates 2 D1 queries per 206 chunk -> 0.01ms!)
let _videoTokenCache = { token: "", expiresAtMs: 0 };
const _videoMetaCache = new Map(); // driveFileId -> { size, mimeType, cachedAtMs } (bounded <= 128 entries)
let _videoHmacKeyCache = { secret: "", key: null };

function setBoundedCache(map, key, val, maxEntries = 128) {
  if (map.has(key)) map.delete(key);
  while (map.size >= maxEntries) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
  map.set(key, val);
}

async function getVideoHmacKey(secret) {
  const sec = String(secret || "");
  if (!sec) return null;
  if (_videoHmacKeyCache.secret === sec && _videoHmacKeyCache.key) return _videoHmacKeyCache.key;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`gym-video-v1:${sec}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  _videoHmacKeyCache = { secret: sec, key };
  return key;
}

function bytesToB64Url(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function signGymVideoTicket(guideId, driveFileId, secret, ttlSec = 14400) {
  const key = await getVideoHmacKey(secret);
  if (!key || !guideId || !driveFileId) return "";
  const exp = Math.floor(Date.now() / 1000) + Math.max(300, Number(ttlSec) || 14400);
  const msg = `${guideId}.${driveFileId}.${exp}`;
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return `${exp}.${bytesToB64Url(new Uint8Array(sigBuf))}`;
}

export async function verifyGymVideoTicket(guideId, driveFileId, ticket, secret) {
  try {
    const key = await getVideoHmacKey(secret);
    if (!key || !guideId || !driveFileId || !ticket) return false;
    const dot = String(ticket).indexOf(".");
    if (dot <= 0) return false;
    const exp = Number(ticket.slice(0, dot));
    const sig = ticket.slice(dot + 1);
    if (!Number.isFinite(exp) || !sig || Math.floor(Date.now() / 1000) > exp) return false;
    const msg = `${guideId}.${driveFileId}.${exp}`;
    const expectedBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
    const expected = bytesToB64Url(new Uint8Array(expectedBuf));
    if (expected.length !== sig.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
    return diff === 0;
  } catch {
    return false;
  }
}

async function getFastGoogleAccessToken(env) {
  if (_videoTokenCache.token && Date.now() < _videoTokenCache.expiresAtMs - 60_000) {
    return _videoTokenCache.token;
  }
  const access = await getValidGoogleAccess(env);
  if (!access?.accessToken) return "";
  const expMs = Number(access.expiresAtMs || 0) || (Date.now() + 25 * 60 * 1000);
  _videoTokenCache = { token: access.accessToken, expiresAtMs: expMs };
  return access.accessToken;
}

export async function streamGymGuideVideoFromDrive(request, env, driveFileId, scheduleBg = null) {
  const safeId = String(driveFileId || "").replace(/[^A-Za-z0-9_-]/g, "");
  if (!safeId) return jsonResponse({ error: "无效视频 ID" }, 400);

  const method = (request.method || "GET").toUpperCase();
  const rangeHdr = request.headers.get("range") || "";
  const isRangeReq = /^bytes=\d+-\d*$/i.test(rangeHdr.trim());
  const runBg = typeof scheduleBg === "function" ? scheduleBg : (p) => p;

  // 1) Authenticated Cloudflare Edge Cache (caches.default) for Range chunks & HEAD metadata
  // Note: Cloudflare Cache API only caches HTTP 200 (rejects 206), so we store 206 chunks wrapped as 200
  // with X-Orig-Status: 206 and re-emit true HTTP 206 Partial Content on HIT!
  const edgeCache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKeyUrl = `https://gym-video-edge.internal/v2/${safeId}/${method === "HEAD" ? "head" : encodeURIComponent(rangeHdr || "full")}`;
  const cacheReq = new Request(cacheKeyUrl, { method: "GET" });
  if (edgeCache && (method === "HEAD" || isRangeReq)) {
    try {
      const hit = await edgeCache.match(cacheReq);
      if (hit) {
        const origStatus = Number(hit.headers.get("x-orig-status") || hit.status) || 200;
        const hitHeaders = new Headers(hit.headers);
        hitHeaders.delete("x-orig-status");
        hitHeaders.set("Cache-Control", "private, max-age=86400, immutable");
        hitHeaders.set("X-Edge-Video-Cache", "HIT");
        return new Response(method === "HEAD" ? null : hit.body, {
          status: origStatus,
          headers: hitHeaders
        });
      }
    } catch {}
  }

  let accessToken = "";
  try {
    accessToken = await getFastGoogleAccessToken(env);
  } catch {
    _videoTokenCache = { token: "", expiresAtMs: 0 };
    return jsonResponse({ error: "Google 云盘授权已失效" }, 401);
  }
  if (!accessToken) return jsonResponse({ error: "尚未绑定 Google 云盘" }, 400);

  const fetcher = getGoogleFetcher(env);

  // Fast HEAD support for iOS Safari AVPlayer range negotiation (~1 RTT)
  if (method === "HEAD") {
    let meta = _videoMetaCache.get(safeId);
    if (!meta || Date.now() - meta.cachedAtMs > 10 * 60 * 1000) {
      const mRes = await fetcher(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(safeId)}?fields=size,mimeType,md5Checksum`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!mRes.ok) {
        const st = mRes.status;
        await cancelBodyQuietly(mRes);
        return jsonResponse({ error: "无法获取教学视频信息" }, st === 404 ? 404 : 502);
      }
      const mj = await mRes.json().catch(() => ({}));
      const rawMime = String(mj.mimeType || "").toLowerCase();
      meta = {
        size: String(mj.size || ""),
        mimeType: rawMime.startsWith("video/") ? rawMime : "video/mp4",
        etag: mj.md5Checksum ? `"${mj.md5Checksum}"` : `"gv-${safeId}"`,
        cachedAtMs: Date.now()
      };
      setBoundedCache(_videoMetaCache, safeId, meta, 128);
    }
    const headHeaders = securityHeaders({
      "Content-Type": meta.mimeType,
      "Accept-Ranges": "bytes",
      ...(meta.size ? { "Content-Length": meta.size } : {}),
      ETag: meta.etag,
      "Cache-Control": "private, max-age=86400",
      "X-Edge-Video-Cache": "MISS"
    });
    const headResp = new Response(null, { status: 200, headers: headHeaders });
    if (edgeCache) {
      const ch = new Headers(headHeaders);
      ch.set("Cache-Control", "public, max-age=86400");
      ch.set("X-Orig-Status", "200");
      runBg(edgeCache.put(cacheReq, new Response("", { status: 200, headers: ch })).catch(() => {}));
    }
    return headResp;
  }

  const reqHeaders = { Authorization: `Bearer ${accessToken}` };
  // For initial open-ended "bytes=0-" probe, cap chunk to 2 MB so first frame starts in <250ms & is Edge-cacheable!
  let effectiveRange = rangeHdr;
  if (/^bytes=0-$/i.test(rangeHdr.trim())) {
    effectiveRange = "bytes=0-2097151";
  }
  if (effectiveRange) reqHeaders.Range = effectiveRange;

  let mediaRes = await fetcher(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(safeId)}?alt=media`,
    { headers: reqHeaders }
  );
  if (mediaRes.status === 401) {
    await cancelBodyQuietly(mediaRes);
    _videoTokenCache = { token: "", expiresAtMs: 0 };
    accessToken = await getFastGoogleAccessToken(env).catch(() => "");
    if (accessToken) {
      reqHeaders.Authorization = `Bearer ${accessToken}`;
      mediaRes = await fetcher(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(safeId)}?alt=media`,
        { headers: reqHeaders }
      );
    }
  }
  if (!mediaRes.ok && mediaRes.status !== 206) {
    const st = mediaRes.status;
    await cancelBodyQuietly(mediaRes);
    return jsonResponse({ error: "无法从云盘读取教学视频" }, st === 404 ? 404 : 502);
  }

  const rawCt = String(mediaRes.headers.get("content-type") || "").toLowerCase();
  const outHeaders = {
    "Content-Type": rawCt.startsWith("video/") ? rawCt : "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=86400, immutable",
    ETag: `"gv-${safeId}"`,
    "X-Edge-Video-Cache": "MISS"
  };
  const contentRange = mediaRes.headers.get("content-range");
  const contentLength = mediaRes.headers.get("content-length");
  if (contentRange) outHeaders["Content-Range"] = contentRange;
  if (contentLength) outHeaders["Content-Length"] = contentLength;

  const status = mediaRes.status === 206 ? 206 : 200;
  const resp = new Response(mediaRes.body || (await mediaRes.arrayBuffer()), {
    status,
    headers: securityHeaders(outHeaders)
  });

  // Warm Cloudflare Edge Cache for Range chunks <= 4.5 MB wrapped as HTTP 200 (100% compatible with Cache API!)
  const clNum = Number(contentLength || 0);
  if (edgeCache && status === 206 && clNum > 0 && clNum <= 4_500_000) {
    try {
      const cacheCopy = resp.clone();
      const cacheHeaders = new Headers(cacheCopy.headers);
      cacheHeaders.set("Cache-Control", "public, max-age=86400");
      cacheHeaders.set("X-Orig-Status", "206");
      runBg(edgeCache.put(cacheReq, new Response(cacheCopy.body, { status: 200, headers: cacheHeaders })).catch(() => {}));
    } catch {}
  }
  return resp;
}
