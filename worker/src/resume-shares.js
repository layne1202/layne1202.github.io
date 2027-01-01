/**
 * Controllable Read-Only Resume Share Links + View Analytics
 * Storage: Cloudflare D1 (`resume_shares` table) — zero npm runtime dependencies.
 */

const TOKEN_REGEX = /^[A-Za-z0-9_-]{12,48}$/;
const MAX_ACTIVE_SHARES = 40;
const MAX_SHARE_PAYLOAD_BYTES = 450000;
const SHARE_PBKDF2_ITERATIONS = 60000;
const SHARE_MAX_UNLOCK_FAILS = 5;
const SHARE_UNLOCK_LOCK_MS = 15 * 60 * 1000;

const resumeSharesReadyByDb = new WeakSet();

function jsonResp(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      ...extraHeaders
    }
  });
}

function getShareClientIp(request) {
  const cfIp = request?.headers?.get("cf-connecting-ip");
  if (cfIp && cfIp.trim()) return cfIp.trim().slice(0, 64);
  const realIp = request?.headers?.get("x-real-ip");
  if (realIp && realIp.trim()) return realIp.trim().slice(0, 64);
  const fwd = request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (fwd || "local").slice(0, 64);
}

function cleanText(val, maxLen = 160) {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

function bytesToBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function generateShareToken() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hashPasscode(password, saltBase64) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: enc.encode(saltBase64),
      iterations: SHARE_PBKDF2_ITERATIONS,
      hash: "SHA-256"
    },
    keyMaterial,
    256
  );
  return bytesToBase64Url(new Uint8Array(bits));
}

export async function ensureResumeSharesTable(db) {
  if (!db || resumeSharesReadyByDb.has(db)) return;
  const stmts = [
    `CREATE TABLE IF NOT EXISTS resume_shares (
      token TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      version_title TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      password_hash TEXT,
      password_salt TEXT,
      redacted INTEGER NOT NULL DEFAULT 0,
      allow_print INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT,
      revoked INTEGER NOT NULL DEFAULT 0,
      views_count INTEGER NOT NULL DEFAULT 0,
      last_viewed_at TEXT,
      created_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_resume_shares_created ON resume_shares(created_at DESC)`,
    `CREATE TABLE IF NOT EXISTS login_attempts (
      ip_key TEXT PRIMARY KEY,
      fail_count INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0
    )`
  ];
  if (typeof db.batch === "function") {
    await db.batch(stmts.map((sql) => db.prepare(sql)));
  } else {
    for (const sql of stmts) {
      await db.prepare(sql).run();
    }
  }
  resumeSharesReadyByDb.add(db);
}

function summarizeShareRow(row) {
  return {
    token: row.token,
    label: row.label,
    versionTitle: row.version_title,
    hasPassword: Boolean(row.password_hash),
    redacted: Boolean(row.redacted),
    allowPrint: Boolean(row.allow_print),
    expiresAt: row.expires_at || null,
    revoked: Boolean(row.revoked),
    viewsCount: Number(row.views_count || 0),
    lastViewedAt: row.last_viewed_at || null,
    createdAt: row.created_at
  };
}

function isRowExpired(row) {
  if (!row.expires_at) return false;
  const expMs = Date.parse(row.expires_at);
  return Number.isFinite(expMs) && Date.now() > expMs;
}

export async function handleListResumeShares(env) {
  await ensureResumeSharesTable(env.DB);
  const res = await env.DB
    .prepare(
      `SELECT token, label, version_title, password_hash, redacted, allow_print,
              expires_at, revoked, views_count, last_viewed_at, created_at
       FROM resume_shares
       ORDER BY created_at DESC
       LIMIT 60`
    )
    .all();

  const shares = (res.results || []).map(summarizeShareRow);
  return jsonResp({ shares });
}

export async function handleCreateResumeShare(request, env, readJsonBody) {
  await ensureResumeSharesTable(env.DB);
  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResp({ error: parsed.error }, parsed.status);

  const body = parsed.data || {};
  const version = body.version;
  if (!version || typeof version !== "object" || !Array.isArray(version.sections)) {
    return jsonResp({ error: "分享内容缺少有效的简历版本数据" }, 400);
  }

  const serialized = JSON.stringify(version);
  if (serialized.length > MAX_SHARE_PAYLOAD_BYTES) {
    return jsonResp(
      { error: "分享简历体积过大（超过 450KB），建议压缩证件照或开启隐私脱敏后再创建外链。" },
      413
    );
  }

  // Prune only revoked or expired links when at cap; refuse with 409 if 40 live shares remain
  const nowIsoCheck = new Date().toISOString();
  const countRow = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM resume_shares").first();
  if (Number(countRow?.cnt || 0) >= MAX_ACTIVE_SHARES) {
    await env.DB
      .prepare(
        `DELETE FROM resume_shares
         WHERE revoked = 1 OR (expires_at IS NOT NULL AND expires_at < ?)`
      )
      .bind(nowIsoCheck)
      .run();
    const afterRow = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM resume_shares").first();
    if (Number(afterRow?.cnt || 0) >= MAX_ACTIVE_SHARES) {
      return jsonResp(
        { error: `有效分享链接已达上限（${MAX_ACTIVE_SHARES} 条），请先撤销不再使用的旧链接后再创建。` },
        409
      );
    }
  }

  const token = generateShareToken();
  const versionTitle = cleanText(version.title || "个人简历", 120) || "个人简历";
  const label = cleanText(body.label || `${versionTitle} 分享链接`, 120) || `${versionTitle} 分享链接`;
  const redacted = body.redacted ? 1 : 0;
  const allowPrint = body.allowPrint === false ? 0 : 1;

  let expiresAt = null;
  if (body.expiresInDays !== null && body.expiresInDays !== undefined) {
    const days = Number(body.expiresInDays);
    if (Number.isFinite(days) && days > 0 && days <= 365) {
      expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    }
  }

  let passwordHash = null;
  let passwordSalt = null;
  const rawPassword = typeof body.password === "string" ? body.password.trim() : "";
  if (rawPassword) {
    if (rawPassword.length > 64) {
      return jsonResp({ error: "访问口令长度不能超过 64 个字符" }, 400);
    }
    const saltBytes = new Uint8Array(12);
    crypto.getRandomValues(saltBytes);
    passwordSalt = bytesToBase64Url(saltBytes);
    passwordHash = await hashPasscode(rawPassword, passwordSalt);
  }

  const now = new Date().toISOString();
  await env.DB
    .prepare(
      `INSERT INTO resume_shares
       (token, label, version_title, payload_json, password_hash, password_salt,
        redacted, allow_print, expires_at, revoked, views_count, last_viewed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, ?)`
    )
    .bind(
      token,
      label,
      versionTitle,
      serialized,
      passwordHash,
      passwordSalt,
      redacted,
      allowPrint,
      expiresAt,
      now
    )
    .run();

  return jsonResp(
    {
      ok: true,
      share: {
        token,
        label,
        versionTitle,
        hasPassword: Boolean(passwordHash),
        redacted: Boolean(redacted),
        allowPrint: Boolean(allowPrint),
        expiresAt,
        revoked: false,
        viewsCount: 0,
        lastViewedAt: null,
        createdAt: now
      }
    },
    201
  );
}

export async function handleRevokeResumeShare(env, rawToken) {
  await ensureResumeSharesTable(env.DB);
  const token = cleanText(rawToken, 64);
  if (!TOKEN_REGEX.test(token)) {
    return jsonResp({ error: "无效的分享链接令牌" }, 400);
  }

  await env.DB
    .prepare("UPDATE resume_shares SET revoked = 1 WHERE token = ?")
    .bind(token)
    .run();

  return jsonResp({ ok: true, token });
}

export async function handleGetPublicResumeShare(env, rawToken) {
  await ensureResumeSharesTable(env.DB);
  const token = cleanText(rawToken, 64);
  if (!TOKEN_REGEX.test(token)) {
    return jsonResp({ error: "分享链接不存在或格式无效。" }, 404);
  }

  const row = await env.DB
    .prepare("SELECT * FROM resume_shares WHERE token = ?")
    .bind(token)
    .first();

  if (!row || row.revoked) {
    return jsonResp({ error: "该分享链接已失效或已被发布者撤销。" }, 404);
  }

  if (isRowExpired(row)) {
    return jsonResp({ error: "该分享链接已超过有效期。" }, 410);
  }

  // If password protected, return metadata only without incrementing view count yet
  if (row.password_hash) {
    return jsonResp({
      requiresPassword: true,
      label: row.label,
      versionTitle: row.version_title,
      redacted: Boolean(row.redacted),
      allowPrint: Boolean(row.allow_print),
      expiresAt: row.expires_at || null
    });
  }

  const now = new Date().toISOString();
  const upd = await env.DB
    .prepare("UPDATE resume_shares SET views_count = views_count + 1, last_viewed_at = ? WHERE token = ? RETURNING views_count")
    .bind(now, token)
    .first();
  const nextCount = Number(upd?.views_count ?? Number(row.views_count || 0) + 1);

  try {
    const version = JSON.parse(row.payload_json);
    return jsonResp({
      requiresPassword: false,
      label: row.label,
      versionTitle: row.version_title,
      redacted: Boolean(row.redacted),
      allowPrint: Boolean(row.allow_print),
      expiresAt: row.expires_at || null,
      viewsCount: nextCount,
      version
    });
  } catch {
    return jsonResp({ error: "分享数据解析异常。" }, 500);
  }
}

export async function handleUnlockPublicResumeShare(request, env, rawToken, readJsonBody) {
  await ensureResumeSharesTable(env.DB);
  const token = cleanText(rawToken, 64);
  if (!TOKEN_REGEX.test(token)) {
    return jsonResp({ error: "分享链接不存在或格式无效。" }, 404);
  }

  const ip = getShareClientIp(request);
  const ipKey = `resume_share:${ip}:${token}`;
  const nowMs = Date.now();
  const attempt = await env.DB
    .prepare("SELECT fail_count, locked_until FROM login_attempts WHERE ip_key = ?")
    .bind(ipKey)
    .first()
    .catch(() => null);
  if (attempt && Number(attempt.locked_until) > nowMs) {
    const remainSec = Math.max(1, Math.ceil((Number(attempt.locked_until) - nowMs) / 1000));
    const remainMin = Math.max(1, Math.ceil(remainSec / 60));
    return jsonResp(
      { error: `口令尝试次数过多，请约 ${remainMin} 分钟后再试。`, retryAfterSeconds: remainSec },
      429,
      { "Retry-After": String(remainSec) }
    );
  }

  const parsed = await readJsonBody(request);
  if (parsed.error) return jsonResp({ error: parsed.error }, parsed.status);
  const password = typeof parsed.data?.password === "string" ? parsed.data.password.trim() : "";
  if (password.length > 64) {
    return jsonResp({ error: "访问口令长度不能超过 64 个字符。" }, 400);
  }

  const row = await env.DB
    .prepare("SELECT * FROM resume_shares WHERE token = ?")
    .bind(token)
    .first();

  if (!row || row.revoked) {
    return jsonResp({ error: "该分享链接已失效或已被发布者撤销。" }, 404);
  }

  if (isRowExpired(row)) {
    return jsonResp({ error: "该分享链接已超过有效期。" }, 410);
  }

  if (row.password_hash && row.password_salt) {
    const recordFailure = async (fallbackMsg) => {
      const lockUntilCandidate = nowMs + SHARE_UNLOCK_LOCK_MS;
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
        .bind(ipKey, nowMs, nowMs, nowMs, SHARE_MAX_UNLOCK_FAILS, lockUntilCandidate, nowMs)
        .first()
        .catch(() => null);
      const locked = Number(afterRow?.locked_until || 0) > nowMs;
      if (locked) {
        const remainSec = Math.max(1, Math.ceil((Number(afterRow.locked_until) - nowMs) / 1000));
        return jsonResp(
          { error: "口令输错次数过多，已安全锁定 15 分钟。", retryAfterSeconds: remainSec },
          429,
          { "Retry-After": String(remainSec) }
        );
      }
      return jsonResp({ error: fallbackMsg }, 403);
    };

    if (!password) {
      return recordFailure("请输入访问口令。");
    }
    const candidate = await hashPasscode(password, row.password_salt);
    if (!timingSafeEqualStr(candidate, row.password_hash)) {
      return recordFailure("访问口令错误，请重试。");
    }
    await env.DB.prepare("DELETE FROM login_attempts WHERE ip_key = ?").bind(ipKey).run().catch(() => {});
  }

  const now = new Date().toISOString();
  const upd = await env.DB
    .prepare("UPDATE resume_shares SET views_count = views_count + 1, last_viewed_at = ? WHERE token = ? RETURNING views_count")
    .bind(now, token)
    .first();
  const nextCount = Number(upd?.views_count ?? Number(row.views_count || 0) + 1);

  try {
    const version = JSON.parse(row.payload_json);
    return jsonResp({
      requiresPassword: false,
      label: row.label,
      versionTitle: row.version_title,
      redacted: Boolean(row.redacted),
      allowPrint: Boolean(row.allow_print),
      expiresAt: row.expires_at || null,
      viewsCount: nextCount,
      version
    });
  } catch {
    return jsonResp({ error: "分享数据解析异常。" }, 500);
  }
}
