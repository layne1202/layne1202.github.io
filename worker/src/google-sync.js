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
  ["/stats/index.html", "/stats/"]
]);

const NEXT_PATH_LABELS = {
  "/": "学术主页",
  "/journal/": "午后书房",
  "/resume/": "简历工坊",
  "/stats/": "访客观测台"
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
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    Pragma: "no-cache",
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
    if (k) out[k] = decodeURIComponent(v);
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
const googleSchemaByDb = new WeakMap();

export async function ensureGoogleTables(db) {
  if (googleSchemaByDb.get(db)) return;
  await db
    .prepare(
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
      )`
    )
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS google_drive_map (
        entity_key TEXT PRIMARY KEY,
        drive_file_id TEXT NOT NULL,
        folder_name TEXT NOT NULL,
        file_name TEXT NOT NULL,
        local_updated_at TEXT NOT NULL,
        drive_modified_time TEXT DEFAULT NULL,
        synced_at TEXT NOT NULL
      )`
    )
    .run();
  await db
    .prepare("CREATE INDEX IF NOT EXISTS idx_google_drive_file_id ON google_drive_map(drive_file_id)")
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS google_calendar_cache (
        cache_key TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        fetched_at INTEGER NOT NULL
      )`
    )
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS oauth_states (
        state TEXT PRIMARY KEY,
        nonce TEXT NOT NULL,
        intent TEXT NOT NULL,
        next_path TEXT NOT NULL DEFAULT '/journal/',
        created_at INTEGER NOT NULL
      )`
    )
    .run();
  await db
    .prepare("CREATE INDEX IF NOT EXISTS idx_oauth_states_created ON oauth_states(created_at)")
    .run();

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
  googleSchemaByDb.set(db, true);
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
      `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${destUrl.replace(/"/g, "&quot;")}"><title>欢迎归来…</title></head><body style="font-family:serif;background:#F6F1EA;color:#2E241C;display:grid;place-items:center;height:100vh;margin:0;"><p>身份已核验，正在进入${targetLabel}…</p><script>try{if(typeof BroadcastChannel!=="undefined"){var ch=new BroadcastChannel("sanctuary-sso-v1");ch.postMessage({type:"login",ts:Date.now()});ch.close();}localStorage.setItem("sanctuary-sso-event",JSON.stringify({type:"login",ts:Date.now(),r:Math.random()}));}catch(e){}window.location.replace(${JSON.stringify(destUrl)});</script></body></html>`,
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
        await fetcher(
          `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke)}`,
          { method: "POST" }
        ).catch(() => {});
      }
    } catch {}
  }
  await env.DB.prepare("DELETE FROM google_connections WHERE id = 'primary'").run();
  await env.DB.prepare("DELETE FROM google_calendar_cache").run();
  await env.DB.prepare("DELETE FROM google_drive_map").run();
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
  if (tokens.accessToken && Number(tokens.expiresAt || 0) > now + 120000) {
    return { conn, accessToken: tokens.accessToken };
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

  return { conn, accessToken: nextAccess };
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
  if (!createRes.ok) throw new Error(`Failed creating Drive folder ${folderName}`);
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
    // If cached file was manually deleted in Drive, retry fresh create once
    if (existingFileId && res.status === 404) {
      return upsertDriveBinaryFile(fetcher, accessToken, {
        existingFileId: null,
        parentId,
        fileName,
        mimeType,
        bytes
      });
    }
    throw new Error(`Drive upload failed (${res.status})`);
  }
  return res.json();
}

async function upsertMappedDriveText(env, access, { entityKey, folderKey, fileName, content, mimeType = "text/markdown; charset=utf-8", localUpdatedAt }) {
  const { folders } = await ensureDriveFolders(env, access);
  const parentId = folders[folderKey];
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

  await env.DB
    .prepare("UPDATE google_connections SET last_drive_sync_at = ? WHERE id = 'primary'")
    .bind(nowIso)
    .run();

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

  const [entriesRes, diariesRes, insightsRes, booksRes, hlRes] = await Promise.all([
    env.DB.prepare("SELECT * FROM entries ORDER BY entry_date DESC").all(),
    env.DB.prepare("SELECT * FROM diaries ORDER BY diary_date DESC").all(),
    env.DB.prepare("SELECT * FROM insights ORDER BY updated_at DESC").all(),
    env.DB.prepare("SELECT * FROM reader_books ORDER BY updated_at DESC").all(),
    env.DB.prepare("SELECT * FROM reader_highlights ORDER BY created_at ASC").all()
  ]);

  let syncedEntries = 0;
  let syncedDiaries = 0;
  let skippedLockedDiaries = 0;
  let syncedInsights = 0;
  let syncedBookNotes = 0;

  const entries = (entriesRes.results || []).map(deps.hydrateEntry);
  for (const entry of entries) {
    const slug = sanitizeFileSegment(entry.title || entry.templateType, "note");
    await upsertMappedDriveText(env, access, {
      entityKey: `entry:${entry.id}`,
      folderKey: "Daily",
      fileName: `${entry.entryDate}-${slug}-${entry.id.slice(-4)}.md`,
      content: formatEntryMarkdown(entry),
      localUpdatedAt: entry.updatedAt
    });
    syncedEntries++;
  }

  const diaries = (diariesRes.results || []).map(deps.hydrateDiary);
  for (const diary of diaries) {
    if (diary.isLocked) {
      const encPayload = diary.encryptedBlob || diary.encrypted;
      if (access.conn.settings.syncEncryptedDiaries === "ciphertext" && encPayload) {
        await upsertMappedDriveText(env, access, {
          entityKey: `diary:${diary.id}`,
          folderKey: "Diary",
          fileName: `${diary.diaryDate}-sealed-${diary.id.slice(-6)}.enc.json`,
          content: JSON.stringify({ id: diary.id, diaryDate: diary.diaryDate, isLocked: true, encryptedBlob: encPayload, updatedAt: diary.updatedAt }, null, 2),
          mimeType: "application/json; charset=utf-8",
          localUpdatedAt: diary.updatedAt
        });
        syncedDiaries++;
      } else {
        skippedLockedDiaries++;
      }
      continue;
    }
    const slug = sanitizeFileSegment(diary.title || "随笔", "diary");
    await upsertMappedDriveText(env, access, {
      entityKey: `diary:${diary.id}`,
      folderKey: "Diary",
      fileName: `${diary.diaryDate}-${slug}-${diary.id.slice(-4)}.md`,
      content: formatDiaryMarkdown(diary),
      localUpdatedAt: diary.updatedAt
    });
    syncedDiaries++;
  }

  const insights = (insightsRes.results || []).map(deps.hydrateInsight);
  for (const ins of insights) {
    await upsertMappedDriveText(env, access, {
      entityKey: `insight:${ins.id}`,
      folderKey: "Principles",
      fileName: `${sanitizeFileSegment(ins.title, "principle")}-${ins.id.slice(-4)}.md`,
      content: formatInsightMarkdown(ins),
      localUpdatedAt: ins.updatedAt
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
    await upsertMappedDriveText(env, access, {
      entityKey: `booknote:${br.book_key}`,
      folderKey: "BookNotes",
      fileName: `${sanitizeFileSegment(br.book_title, "book")}-阅读笔记.md`,
      content: formatBookHighlightsMarkdown(
        { bookKey: br.book_key, bookTitle: br.book_title, author: br.author || "", progressPct: br.progress_pct, updatedAt: br.updated_at },
        hls
      ),
      localUpdatedAt: br.updated_at
    });
    syncedBookNotes++;
  }

  // Write dated full JSON snapshot to WarmStudySanctuary/Backups/
  const todayStr = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  const backupName = `study-backup-${todayStr}.json`;
  await upsertMappedDriveText(env, access, {
    entityKey: `backup:${todayStr}`,
    folderKey: "Backups",
    fileName: backupName,
    content: JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        entries,
        diaries: diaries.filter((d) => !d.isLocked),
        insights
      },
      null,
      2
    ),
    mimeType: "application/json; charset=utf-8",
    localUpdatedAt: new Date().toISOString()
  });

  return jsonResponse({
    ok: true,
    syncedEntries,
    syncedDiaries,
    skippedLockedDiaries,
    syncedInsights,
    syncedBookNotes,
    backupFile: backupName,
    syncedAt: new Date().toISOString()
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
    return jsonResponse({ error: "读取 Google 云盘日记目录失败" }, 502);
  }
  const files = (await listRes.json()).files || [];

  let updatedCount = 0;
  let importedCount = 0;

  for (const f of files) {
    if (!f.name || !f.name.endsWith(".md")) continue;
    const mapRow = await env.DB
      .prepare("SELECT * FROM google_drive_map WHERE drive_file_id = ?")
      .bind(f.id)
      .first();

    // Skip unchanged files
    if (mapRow && mapRow.drive_modified_time && f.modifiedTime && f.modifiedTime <= mapRow.drive_modified_time) {
      continue;
    }

    const mediaRes = await fetcher(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(f.id)}?alt=media`,
      { headers: { Authorization: `Bearer ${access.accessToken}` } }
    );
    if (!mediaRes.ok) continue;
    const rawMd = await mediaRes.text();
    const { meta, title, body } = parseMarkdownFrontmatter(rawMd);
    if (!body && !title) continue;

    const diaryId = meta.id || (mapRow?.entity_key?.startsWith("diary:") ? mapRow.entity_key.slice(6) : `diary_gd_${f.id.slice(0, 12)}`);
    const diaryDate = /^\d{4}-\d{2}-\d{2}$/.test(meta.date || "")
      ? meta.date
      : (f.name.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10));

    const existing = await env.DB.prepare("SELECT * FROM diaries WHERE id = ?").bind(diaryId).first();
    if (existing && Number(existing.is_locked) === 1) {
      continue; // Never overwrite a locally wax-sealed E2EE diary
    }

    const nowIso = new Date().toISOString();
    const wordCount = `${title} ${body}`.replace(/\s+/g, "").length;
    const tags = Array.isArray(meta.tags) ? meta.tags : [];

    if (existing) {
      await env.DB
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
        .run();
      updatedCount++;
    } else {
      await env.DB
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
        .run();
      importedCount++;
    }

    await env.DB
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
      .run();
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
  const fileName = sanitizeFileSegment(decodeURIComponent(rawName), `${bookKey}.epub`);
  const mimeType = request.headers.get("content-type") || "application/octet-stream";

  const buf = await request.arrayBuffer();
  if (!buf.byteLength) {
    return jsonResponse({ error: "上传电子书内容为空" }, 400);
  }
  if (buf.byteLength > MAX_DRIVE_BOOK_BYTES) {
    return jsonResponse({ error: "单本电子书超过 45MB 边缘上传上限，建议压缩后同步。" }, 413);
  }

  const { folders } = await ensureDriveFolders(env, access);
  const entityKey = `book:${bookKey}`;
  const existing = await env.DB
    .prepare("SELECT drive_file_id FROM google_drive_map WHERE entity_key = ?")
    .bind(entityKey)
    .first();

  const fetcher = getGoogleFetcher(env);
  const uploaded = await upsertDriveBinaryFile(fetcher, access.accessToken, {
    existingFileId: existing?.drive_file_id || null,
    parentId: folders.Books,
    fileName,
    mimeType,
    bytes: new Uint8Array(buf)
  });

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
    size: buf.byteLength,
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
