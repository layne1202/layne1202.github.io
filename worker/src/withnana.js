/**
 * With Nana (/withnana/) — Dedicated Private Long-Distance Couple Space API Module
 * Routes: /api/journal/withnana/*
 *
 * Security & Isolation Architecture:
 * - Owner ("him"): automatically authenticated via main `journal_session` cookie (SSO),
 *   full management permissions (partner passphrase / invite token rotation, settings, backup).
 * - Partner ("her", Nana): authenticated ONLY via `withnana_session` cookie scoped to
 *   `Path=/api/journal/withnana` (HttpOnly, SameSite=Strict, 30-day sliding TTL).
 *   Because main `/api/journal/*` checks `journal_session` exclusively, Nana's cookie
 *   CANNOT access `/journal/`, `/resume/`, or `/stats/` under any circumstances.
 */

const PARTNER_COOKIE = "withnana_session";
const PARTNER_SESSION_SECONDS = 30 * 24 * 60 * 60; // 30 days for mobile PWA convenience
const PARTNER_RENEW_THRESHOLD_SECONDS = 14 * 24 * 60 * 60;
const MAX_LOGIN_FAILS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

const DEFAULT_FORGET_ME_NOT = {
  forHer: [
    { id: "fmn_her_1", label: "奶茶 / 饮品偏好", value: "" },
    { id: "fmn_her_2", label: "最爱的食物与口味", value: "" },
    { id: "fmn_her_3", label: "忌口 / 过敏提醒", value: "" },
    { id: "fmn_her_4", label: "衣码 / 鞋码 / 戒圈", value: "" },
    { id: "fmn_her_5", label: "喜欢的花与颜色", value: "" },
    { id: "fmn_her_6", label: "随口提过的礼物心愿", value: "" }
  ],
  forHim: [
    { id: "fmn_him_1", label: "咖啡 / 茶饮偏好", value: "" },
    { id: "fmn_him_2", label: "喜欢的菜与零食", value: "" },
    { id: "fmn_him_3", label: "衣码 / 鞋码", value: "" },
    { id: "fmn_him_4", label: "累了时的充电方式", value: "" },
    { id: "fmn_him_5", label: "随口提过想要的东西", value: "" }
  ]
};

const STARTER_WISHES = [
  { id: "wish_seed_1", title: "在太原一起吃一碗热腾腾的正宗刀削面", category: "food" },
  { id: "wish_seed_2", title: "一起在外滩吹晚风，看陆家嘴亮灯", category: "reunion" },
  { id: "wish_seed_3", title: "攒满 10 张跨越上海与太原的往返车票", category: "reunion" },
  { id: "wish_seed_4", title: "异地同步点同一份夜宵，开视频一起看一部老电影", category: "remote" },
  { id: "wish_seed_5", title: "一起去海边看一次真正的日出与晚霞", category: "travel" },
  { id: "wish_seed_6", title: "在冬天飘雪的日子，手牵手走完一条安静的老街", category: "travel" },
  { id: "wish_seed_7", title: "拍一套属于两个人的复古胶片四连拍装进相框", category: "reunion" },
  { id: "wish_seed_8", title: "在同一座城市醒来，慢慢一起逛早市买菜做一顿晚餐", category: "life" }
];

const STARTER_PROMPTS = [
  { id: "prm_seed_1", category: "memory", question: "回想我们第一次见面，你到现在还记得的第一个小细节是什么？" },
  { id: "prm_seed_2", category: "daily", question: "异地的时候，一天里哪个瞬间会让你突然特别想见我？" },
  { id: "prm_seed_3", category: "future", question: "如果下一次相聚多出完全空闲的一整天，你最想怎么和我虚度？" }
];

const textEncoder = new TextEncoder();

function cleanStr(val, maxLen = 500) {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

function cleanDate(val) {
  const s = cleanStr(val, 16);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
}

function getBeijingToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function parseJsonSafe(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function genId(prefix) {
  const rand = crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "").slice(0, 12) : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(str) {
  const digest = await crypto.subtle.digest("SHA-256", textEncoder.encode(String(str || "")));
  return bytesToHex(new Uint8Array(digest));
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const nums = [lat1, lon1, lat2, lon2].map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(nums[2] - nums[0]);
  const dLon = toRad(nums[3] - nums[1]);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(nums[0])) * Math.cos(toRad(nums[2])) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function sanitizeImageDataUrl(raw, maxLen = 780_000) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return "";
  if (!/^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) return "";
  return trimmed;
}

function sanitizeHexColor(raw, fallback = "#C59A5B") {
  const s = String(raw || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fallback;
}

function buildPartnerCookie(token, maxAgeSeconds, isHttps, crossSubdomain = false) {
  const attrs = [
    `${PARTNER_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/api/journal/withnana",
    "HttpOnly",
    crossSubdomain ? "SameSite=None" : "SameSite=Strict",
    `Max-Age=${maxAgeSeconds}`
  ];
  if (isHttps || crossSubdomain) attrs.push("Secure");
  return attrs.join("; ");
}

function buildClearPartnerCookie(isHttps, crossSubdomain = false) {
  const attrs = [
    `${PARTNER_COOKIE}=`,
    "Path=/api/journal/withnana",
    "HttpOnly",
    crossSubdomain ? "SameSite=None" : "SameSite=Strict",
    "Max-Age=0"
  ];
  if (isHttps || crossSubdomain) attrs.push("Secure");
  return attrs.join("; ");
}

async function ensureWithNanaTables(db) {
  const stmts = [
    `CREATE TABLE IF NOT EXISTS wn_profile (
      id TEXT PRIMARY KEY,
      site_title TEXT NOT NULL DEFAULT '与娜娜 · With Nana',
      subtitle TEXT NOT NULL DEFAULT '上海 ⇄ 太原 · 跨越山海的每一次奔赴',
      start_date TEXT NOT NULL DEFAULT '',
      him_name TEXT NOT NULL DEFAULT '振国',
      him_city TEXT NOT NULL DEFAULT '上海',
      him_lat REAL NOT NULL DEFAULT 31.2304,
      him_lon REAL NOT NULL DEFAULT 121.4737,
      him_status TEXT NOT NULL DEFAULT '在江湾写代码，也在想你',
      him_status_emoji TEXT NOT NULL DEFAULT '☕',
      him_status_at TEXT NOT NULL DEFAULT '',
      her_name TEXT NOT NULL DEFAULT '娜娜',
      her_city TEXT NOT NULL DEFAULT '太原',
      her_lat REAL NOT NULL DEFAULT 37.8706,
      her_lon REAL NOT NULL DEFAULT 112.5489,
      her_status TEXT NOT NULL DEFAULT '太原今天风很轻',
      her_status_emoji TEXT NOT NULL DEFAULT '🌷',
      her_status_at TEXT NOT NULL DEFAULT '',
      him_heartbeat_at TEXT NOT NULL DEFAULT '',
      her_heartbeat_at TEXT NOT NULL DEFAULT '',
      partner_pass_salt TEXT NOT NULL DEFAULT '',
      partner_pass_hash TEXT NOT NULL DEFAULT '',
      partner_invite_hash TEXT NOT NULL DEFAULT '',
      partner_token_version INTEGER NOT NULL DEFAULT 1,
      milestones_json TEXT NOT NULL DEFAULT '[]',
      forget_me_not_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS wn_reunions (
      id TEXT PRIMARY KEY,
      episode_num INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '太原',
      city_lat REAL DEFAULT NULL,
      city_lon REAL DEFAULT NULL,
      from_city TEXT NOT NULL DEFAULT '上海',
      to_city TEXT NOT NULL DEFAULT '太原',
      traveler TEXT NOT NULL DEFAULT 'him',
      transport TEXT NOT NULL DEFAULT 'train',
      ticket_no TEXT NOT NULL DEFAULT '',
      distance_km INTEGER NOT NULL DEFAULT 1089,
      cover_photo_id TEXT DEFAULT NULL,
      highlights_json TEXT NOT NULL DEFAULT '[]',
      note_him TEXT NOT NULL DEFAULT '',
      note_her TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT 'him',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_wn_reunions_date ON wn_reunions(start_date DESC, episode_num DESC)`,
    `CREATE TABLE IF NOT EXISTS wn_photos (
      id TEXT PRIMARY KEY,
      reunion_id TEXT DEFAULT NULL,
      wish_id TEXT DEFAULT NULL,
      thumb_data TEXT NOT NULL,
      image_data TEXT NOT NULL,
      width INTEGER NOT NULL DEFAULT 0,
      height INTEGER NOT NULL DEFAULT 0,
      dominant_color TEXT NOT NULL DEFAULT '#C59A5B',
      taken_date TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT '',
      city_lat REAL DEFAULT NULL,
      city_lon REAL DEFAULT NULL,
      title TEXT NOT NULL DEFAULT '',
      caption TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      frame_style TEXT NOT NULL DEFAULT 'editorial',
      filter_style TEXT NOT NULL DEFAULT 'original',
      tilt_deg REAL NOT NULL DEFAULT 0,
      is_starred INTEGER NOT NULL DEFAULT 0,
      is_moment INTEGER NOT NULL DEFAULT 0,
      back_note_him TEXT NOT NULL DEFAULT '',
      back_note_him_at TEXT NOT NULL DEFAULT '',
      back_note_her TEXT NOT NULL DEFAULT '',
      back_note_her_at TEXT NOT NULL DEFAULT '',
      seal_unlock_date TEXT NOT NULL DEFAULT '',
      uploaded_by TEXT NOT NULL DEFAULT 'him',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_wn_photos_date ON wn_photos(taken_date DESC, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_wn_photos_reunion ON wn_photos(reunion_id)`,
    `CREATE TABLE IF NOT EXISTS wn_letters (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL DEFAULT 'open_when',
      trigger_label TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT 'him',
      recipient TEXT NOT NULL DEFAULT 'her',
      unlock_date TEXT NOT NULL DEFAULT '',
      is_opened INTEGER NOT NULL DEFAULT 0,
      opened_at TEXT DEFAULT NULL,
      wax_color TEXT NOT NULL DEFAULT 'cinnabar',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_wn_letters_created ON wn_letters(created_at DESC)`,
    `CREATE TABLE IF NOT EXISTS wn_prompts (
      id TEXT PRIMARY KEY,
      question TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'memory',
      answer_him TEXT NOT NULL DEFAULT '',
      answer_him_at TEXT NOT NULL DEFAULT '',
      answer_her TEXT NOT NULL DEFAULT '',
      answer_her_at TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT 'system',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_wn_prompts_created ON wn_prompts(created_at DESC)`,
    `CREATE TABLE IF NOT EXISTS wn_wishes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'reunion',
      status TEXT NOT NULL DEFAULT 'todo',
      completed_date TEXT NOT NULL DEFAULT '',
      photo_id TEXT DEFAULT NULL,
      reunion_id TEXT DEFAULT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT 'him',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_wn_wishes_status ON wn_wishes(status, created_at DESC)`
  ];
  for (const sql of stmts) {
    await db.prepare(sql).run();
  }
}

async function ensureSeedCoupleData(db) {
  await ensureWithNanaTables(db);
  const now = new Date().toISOString();
  const existing = await db.prepare("SELECT id FROM wn_profile WHERE id = 'couple_main'").first();
  if (!existing) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO wn_profile
         (id, site_title, subtitle, start_date, him_name, him_city, him_lat, him_lon, him_status, him_status_emoji,
          her_name, her_city, her_lat, her_lon, her_status, her_status_emoji, milestones_json, forget_me_not_json, updated_at)
         VALUES ('couple_main', '与娜娜 · With Nana', '上海 ⇄ 太原 · 跨越山海的每一次奔赴', '',
                 '振国', '上海', 31.2304, 121.4737, '在上海想你，盼下一次见面', '☕',
                 '娜娜', '太原', 37.8706, 112.5489, '在太原好好生活，等下次相聚', '🌷',
                 '[]', ?, ?)`
      )
      .bind(JSON.stringify(DEFAULT_FORGET_ME_NOT), now)
      .run();
  }

  const wishCnt = await db.prepare("SELECT COUNT(*) AS cnt FROM wn_wishes").first();
  if (!wishCnt || Number(wishCnt.cnt) === 0) {
    for (const w of STARTER_WISHES) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO wn_wishes (id, title, category, status, created_by, created_at, updated_at)
           VALUES (?, ?, ?, 'todo', 'system', ?, ?)`
        )
        .bind(w.id, w.title, w.category, now, now)
        .run();
    }
  }

  const promptCnt = await db.prepare("SELECT COUNT(*) AS cnt FROM wn_prompts").first();
  if (!promptCnt || Number(promptCnt.cnt) === 0) {
    for (const p of STARTER_PROMPTS) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO wn_prompts (id, question, category, created_by, created_at, updated_at)
           VALUES (?, ?, ?, 'system', ?, ?)`
        )
        .bind(p.id, p.question, p.category, now, now)
        .run();
    }
  }
}

async function loadProfileRaw(db) {
  await ensureSeedCoupleData(db);
  return await db.prepare("SELECT * FROM wn_profile WHERE id = 'couple_main'").first();
}

function hydrateProfile(row, isOwner) {
  const forgetMeNot = parseJsonSafe(row.forget_me_not_json, DEFAULT_FORGET_ME_NOT);
  const safeForget = {
    forHer: Array.isArray(forgetMeNot?.forHer) ? forgetMeNot.forHer : DEFAULT_FORGET_ME_NOT.forHer,
    forHim: Array.isArray(forgetMeNot?.forHim) ? forgetMeNot.forHim : DEFAULT_FORGET_ME_NOT.forHim
  };
  const himLat = Number(row.him_lat) || 31.2304;
  const himLon = Number(row.him_lon) || 121.4737;
  const herLat = Number(row.her_lat) || 37.8706;
  const herLon = Number(row.her_lon) || 112.5489;
  return {
    siteTitle: row.site_title || "与娜娜 · With Nana",
    subtitle: row.subtitle || "上海 ⇄ 太原 · 跨越山海的每一次奔赴",
    startDate: row.start_date || "",
    him: {
      name: row.him_name || "振国",
      city: row.him_city || "上海",
      lat: himLat,
      lon: himLon,
      status: row.him_status || "",
      emoji: row.him_status_emoji || "☕",
      statusAt: row.him_status_at || "",
      heartbeatAt: row.him_heartbeat_at || ""
    },
    her: {
      name: row.her_name || "娜娜",
      city: row.her_city || "太原",
      lat: herLat,
      lon: herLon,
      status: row.her_status || "",
      emoji: row.her_status_emoji || "🌷",
      statusAt: row.her_status_at || "",
      heartbeatAt: row.her_heartbeat_at || ""
    },
    distanceKm: haversineKm(himLat, himLon, herLat, herLon),
    milestones: parseJsonSafe(row.milestones_json, []),
    forgetMeNot: safeForget,
    partnerConfigured: Boolean(row.partner_pass_hash || row.partner_invite_hash),
    hasPartnerPassphrase: Boolean(row.partner_pass_hash),
    hasPartnerInvite: Boolean(row.partner_invite_hash),
    partnerTokenVersion: isOwner ? Number(row.partner_token_version) || 1 : undefined,
    updatedAt: row.updated_at || ""
  };
}

function hydrateReunion(row) {
  return {
    id: row.id,
    episodeNum: Number(row.episode_num) || 1,
    title: row.title || "",
    status: ["planned", "active", "completed"].includes(row.status) ? row.status : "completed",
    startDate: row.start_date || "",
    endDate: row.end_date || row.start_date || "",
    city: row.city || "",
    cityLat: row.city_lat !== null && row.city_lat !== undefined ? Number(row.city_lat) : null,
    cityLon: row.city_lon !== null && row.city_lon !== undefined ? Number(row.city_lon) : null,
    fromCity: row.from_city || "",
    toCity: row.to_city || "",
    traveler: ["him", "her", "both"].includes(row.traveler) ? row.traveler : "him",
    transport: ["train", "flight", "car"].includes(row.transport) ? row.transport : "train",
    ticketNo: row.ticket_no || "",
    distanceKm: Number(row.distance_km) || 0,
    coverPhotoId: row.cover_photo_id || null,
    highlights: parseJsonSafe(row.highlights_json, []),
    noteHim: row.note_him || "",
    noteHer: row.note_her || "",
    createdBy: row.created_by || "him",
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function hydratePhoto(row, includeFull = true) {
  const today = getBeijingToday();
  const unlockDate = row.seal_unlock_date || "";
  const isSealed = Boolean(unlockDate && unlockDate > today);
  return {
    id: row.id,
    reunionId: row.reunion_id || null,
    wishId: row.wish_id || null,
    thumbData: isSealed ? "" : row.thumb_data || "",
    imageData: isSealed ? "" : includeFull ? row.image_data || row.thumb_data || "" : "",
    width: Number(row.width) || 0,
    height: Number(row.height) || 0,
    dominantColor: row.dominant_color || "#C59A5B",
    takenDate: row.taken_date || "",
    city: row.city || "",
    cityLat: row.city_lat !== null && row.city_lat !== undefined ? Number(row.city_lat) : null,
    cityLon: row.city_lon !== null && row.city_lon !== undefined ? Number(row.city_lon) : null,
    title: row.title || "",
    caption: isSealed ? "" : row.caption || "",
    tags: parseJsonSafe(row.tags_json, []),
    frameStyle: row.frame_style || "editorial",
    filterStyle: row.filter_style || "original",
    tiltDeg: Number(row.tilt_deg) || 0,
    isStarred: Boolean(row.is_starred),
    isMoment: Boolean(row.is_moment),
    backNoteHim: isSealed ? "" : row.back_note_him || "",
    backNoteHimAt: row.back_note_him_at || "",
    backNoteHer: isSealed ? "" : row.back_note_her || "",
    backNoteHerAt: row.back_note_her_at || "",
    sealUnlockDate: unlockDate,
    isSealed,
    uploadedBy: row.uploaded_by || "him",
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function hydrateLetter(row, viewerRole) {
  const today = getBeijingToday();
  const unlockDate = row.unlock_date || "";
  const timeLocked = Boolean(row.kind === "capsule" && unlockDate && unlockDate > today);
  const canReadBody = !timeLocked || row.author === viewerRole;
  return {
    id: row.id,
    kind: row.kind || "open_when",
    triggerLabel: row.trigger_label || "",
    title: row.title || "",
    body: canReadBody ? row.body || "" : "",
    author: row.author || "him",
    recipient: row.recipient || "her",
    unlockDate,
    isLocked: timeLocked,
    isOpened: Boolean(row.is_opened),
    openedAt: row.opened_at || null,
    waxColor: row.wax_color || "cinnabar",
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function hydratePrompt(row, viewerRole) {
  const himDone = Boolean(String(row.answer_him || "").trim());
  const herDone = Boolean(String(row.answer_her || "").trim());
  const bothDone = himDone && herDone;
  return {
    id: row.id,
    question: row.question || "",
    category: row.category || "memory",
    bothAnswered: bothDone,
    himAnswered: himDone,
    herAnswered: herDone,
    answerHim: bothDone || viewerRole === "him" ? row.answer_him || "" : "",
    answerHimAt: row.answer_him_at || "",
    answerHer: bothDone || viewerRole === "her" ? row.answer_her || "" : "",
    answerHerAt: row.answer_her_at || "",
    createdBy: row.created_by || "system",
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function hydrateWish(row) {
  return {
    id: row.id,
    title: row.title || "",
    category: row.category || "reunion",
    status: row.status === "done" ? "done" : "todo",
    completedDate: row.completed_date || "",
    photoId: row.photo_id || null,
    reunionId: row.reunion_id || null,
    note: row.note || "",
    createdBy: row.created_by || "him",
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function checkPartnerAuth(request, env, helpers) {
  const cookies = helpers.parseCookies(request.headers.get("cookie"));
  const token = cookies[PARTNER_COOKIE];
  if (!token || !env.SESSION_SECRET) return null;
  const payload = await helpers.verifySessionToken(token, env.SESSION_SECRET, "withnana:her");
  if (!payload) return null;
  const profile = await loadProfileRaw(env.DB);
  const currentVer = Number(profile?.partner_token_version) || 1;
  if (Number(payload.tv || 0) !== currentVer) return null;
  return { role: "her", isOwner: false, payload, profile };
}

async function resolveWithNanaAuth(request, env, helpers) {
  const ownerSession = await helpers.checkOwnerAuth();
  if (ownerSession) {
    const profile = await loadProfileRaw(env.DB);
    return { role: "him", isOwner: true, username: ownerSession.sub, profile };
  }
  const partnerAuth = await checkPartnerAuth(request, env, helpers);
  if (partnerAuth) return partnerAuth;
  return null;
}

async function createPartnerSessionToken(secret, tokenVersion, helpers) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: "withnana:her",
    role: "her",
    tv: Number(tokenVersion) || 1,
    iat: now,
    exp: now + PARTNER_SESSION_SECONDS,
    v: 1
  };
  // Reuse Worker's exact token verification format by signing via createSessionToken?
  // Note: createSessionToken only accepts (username, secret, ttlSeconds) without `tv`,
  // so sign using WebCrypto HMAC-SHA256 in the exact same base64url(payload).base64url(sig) format!
  const toB64Url = (bytes) => {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  };
  const encodedPayload = toB64Url(textEncoder.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, textEncoder.encode(encodedPayload)));
  return {
    token: `${encodedPayload}.${toB64Url(sig)}`,
    expiresAt: payload.exp * 1000
  };
}

async function checkPartnerRateLimit(db, ipKey) {
  const nowMs = Date.now();
  const row = await db.prepare("SELECT fail_count, locked_until FROM login_attempts WHERE ip_key = ?").bind(ipKey).first();
  if (row && Number(row.locked_until) > nowMs) {
    const mins = Math.max(1, Math.ceil((Number(row.locked_until) - nowMs) / 60000));
    return { locked: true, mins };
  }
  return { locked: false, failCount: Number(row?.fail_count || 0) };
}

async function recordPartnerLoginFailure(db, ipKey, prevCount) {
  const nextCount = prevCount + 1;
  const nowMs = Date.now();
  const lockedUntil = nextCount >= MAX_LOGIN_FAILS ? nowMs + LOCKOUT_MS : 0;
  await db
    .prepare(
      `INSERT INTO login_attempts (ip_key, fail_count, locked_until, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(ip_key) DO UPDATE SET fail_count = excluded.fail_count, locked_until = excluded.locked_until, updated_at = excluded.updated_at`
    )
    .bind(ipKey, nextCount, lockedUntil, nowMs)
    .run();
  return { nextCount, lockedUntil };
}

async function clearPartnerLoginFailures(db, ipKey) {
  await db.prepare("DELETE FROM login_attempts WHERE ip_key = ?").bind(ipKey).run();
}

export async function handleWithNanaRequest(request, env, path, method, helpers) {
  const { jsonResponse, readJsonBody, derivePasswordHash, isRequestHttps, securityHeaders, corsHeaders } = helpers;
  const subPath = path.replace(/^\/api\/journal\/withnana/, "") || "/";
  const isHttps = isRequestHttps(request);
  const crossSubdomain = Boolean(env.ALLOWED_ORIGIN && request.headers.get("origin") === env.ALLOWED_ORIGIN);

  if (!env || !env.DB || !env.SESSION_SECRET) {
    return jsonResponse({ error: "服务端密钥尚未配置" }, 503);
  }

  /* ==================== 1. PUBLIC AUTH & SESSION ENDPOINTS ==================== */
  if (subPath === "/health" && method === "GET") {
    const auth = await resolveWithNanaAuth(request, env, helpers);
    const profile = auth?.profile || (await loadProfileRaw(env.DB));
    let renewedCookie = "";
    if (auth && auth.role === "her" && auth.payload) {
      const remaining = Number(auth.payload.exp || 0) - Math.floor(Date.now() / 1000);
      if (remaining > 0 && remaining < PARTNER_RENEW_THRESHOLD_SECONDS) {
        const refreshed = await createPartnerSessionToken(env.SESSION_SECRET, profile.partner_token_version, helpers);
        renewedCookie = buildPartnerCookie(refreshed.token, PARTNER_SESSION_SECONDS, isHttps, crossSubdomain);
      }
    }
    return jsonResponse(
      {
        ok: true,
        authenticated: Boolean(auth),
        role: auth ? auth.role : null,
        isOwner: Boolean(auth?.isOwner),
        partnerPassEnabled: Boolean(profile?.partner_pass_hash),
        siteTitle: profile?.site_title || "与娜娜 · With Nana"
      },
      200,
      renewedCookie ? { "Set-Cookie": renewedCookie } : {}
    );
  }

  if (subPath === "/auth/partner-login" && method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || "unknown";
    const ipKey = `wn_partner:${ip}`;
    const rl = await checkPartnerRateLimit(env.DB, ipKey);
    if (rl.locked) {
      return jsonResponse({ error: `尝试次数过多，请 ${rl.mins} 分钟后再试。` }, 429);
    }

    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const passphrase = typeof parsed.data?.passphrase === "string" ? parsed.data.passphrase.trim() : "";
    const profile = await loadProfileRaw(env.DB);
    if (!profile?.partner_pass_hash || !profile?.partner_pass_salt) {
      return jsonResponse({ error: "尚未设置专属恋爱密语，请先由主理人登录后在「空间设置」里开启。" }, 400);
    }
    if (!passphrase) {
      return jsonResponse({ error: "请输入你们约定的专属恋爱密语" }, 400);
    }

    const iterations = Number(env.PBKDF2_ITERATIONS || 100000);
    const candidate = await derivePasswordHash(passphrase, profile.partner_pass_salt, iterations);
    if (candidate !== profile.partner_pass_hash) {
      const fail = await recordPartnerLoginFailure(env.DB, ipKey, rl.failCount);
      const remain = Math.max(0, MAX_LOGIN_FAILS - fail.nextCount);
      return jsonResponse(
        { error: remain > 0 ? `密语不对哦，还有 ${remain} 次机会` : "尝试次数过多，请 15 分钟后再试。" },
        fail.lockedUntil ? 429 : 401
      );
    }

    await clearPartnerLoginFailures(env.DB, ipKey);
    const issued = await createPartnerSessionToken(env.SESSION_SECRET, profile.partner_token_version, helpers);
    return jsonResponse(
      { ok: true, role: "her", isOwner: false, name: profile.her_name || "娜娜", expiresAt: issued.expiresAt },
      200,
      { "Set-Cookie": buildPartnerCookie(issued.token, PARTNER_SESSION_SECONDS, isHttps, crossSubdomain) }
    );
  }

  if (subPath === "/auth/invite" && method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || "unknown";
    const ipKey = `wn_invite:${ip}`;
    const rl = await checkPartnerRateLimit(env.DB, ipKey);
    if (rl.locked) {
      return jsonResponse({ error: `尝试次数过多，请 ${rl.mins} 分钟后再试。` }, 429);
    }
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const token = cleanStr(parsed.data?.token || "", 128);
    const profile = await loadProfileRaw(env.DB);
    if (!token || !profile?.partner_invite_hash) {
      await recordPartnerLoginFailure(env.DB, ipKey, rl.failCount);
      return jsonResponse({ error: "这份邀请卡已失效，请让对方重新发一张哦" }, 401);
    }
    const hashed = await sha256Hex(token);
    if (hashed !== profile.partner_invite_hash) {
      await recordPartnerLoginFailure(env.DB, ipKey, rl.failCount);
      return jsonResponse({ error: "这份邀请卡已失效，请让对方重新发一张哦" }, 401);
    }
    await clearPartnerLoginFailures(env.DB, ipKey);
    const issued = await createPartnerSessionToken(env.SESSION_SECRET, profile.partner_token_version, helpers);
    return jsonResponse(
      { ok: true, role: "her", isOwner: false, name: profile.her_name || "娜娜", expiresAt: issued.expiresAt },
      200,
      { "Set-Cookie": buildPartnerCookie(issued.token, PARTNER_SESSION_SECONDS, isHttps, crossSubdomain) }
    );
  }

  if (subPath === "/auth/logout" && method === "POST") {
    const headers = new Headers(
      securityHeaders({
        "Content-Type": "application/json; charset=utf-8",
        ...corsHeaders(request, env)
      })
    );
    headers.append("Set-Cookie", buildClearPartnerCookie(isHttps, crossSubdomain));
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }

  /* ==================== 2. AUTHENTICATION BARRIER (HIM OR HER ONLY) ==================== */
  const auth = await resolveWithNanaAuth(request, env, helpers);
  if (!auth) {
    return jsonResponse({ error: "请先验证你们的专属身份后再进入拾光馆" }, 401);
  }

  const viewerRole = auth.role; // "him" | "her"
  const isOwner = Boolean(auth.isOwner);

  /* ==================== 3. FULL BOOTSTRAP ==================== */
  if (subPath === "/bootstrap" && method === "GET") {
    const [profileRow, reunionsRes, photosRes, lettersRes, promptsRes, wishesRes] = await Promise.all([
      loadProfileRaw(env.DB),
      env.DB.prepare("SELECT * FROM wn_reunions ORDER BY start_date DESC, episode_num DESC").all(),
      env.DB
        .prepare(
          `SELECT id, reunion_id, wish_id, thumb_data, width, height, dominant_color, taken_date, city, city_lat, city_lon,
                  title, caption, tags_json, frame_style, filter_style, tilt_deg, is_starred, is_moment,
                  back_note_him, back_note_him_at, back_note_her, back_note_her_at, seal_unlock_date,
                  uploaded_by, created_at, updated_at
           FROM wn_photos ORDER BY taken_date DESC, created_at DESC`
        )
        .all(),
      env.DB.prepare("SELECT * FROM wn_letters ORDER BY created_at DESC").all(),
      env.DB.prepare("SELECT * FROM wn_prompts ORDER BY created_at DESC").all(),
      env.DB.prepare("SELECT * FROM wn_wishes ORDER BY status ASC, created_at DESC").all()
    ]);

    return jsonResponse({
      ok: true,
      viewer: {
        role: viewerRole,
        isOwner,
        name: viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜"
      },
      profile: hydrateProfile(profileRow, isOwner),
      reunions: (reunionsRes.results || []).map(hydrateReunion),
      photos: (photosRes.results || []).map((r) => hydratePhoto(r, false)),
      letters: (lettersRes.results || []).map((r) => hydrateLetter(r, viewerRole)),
      prompts: (promptsRes.results || []).map((r) => hydratePrompt(r, viewerRole)),
      wishes: (wishesRes.results || []).map(hydrateWish)
    });
  }

  /* ==================== 4. TWIN-CITY LIVE WEATHER (SHANGHAI & TAIYUAN) ==================== */
  if (subPath === "/twin-weather" && method === "GET") {
    const profileRow = await loadProfileRaw(env.DB);
    const p = hydrateProfile(profileRow, isOwner);
    const [himW, herW] = await Promise.all([
      helpers.fetchWeatherAtCoords(p.him.lat, p.him.lon, p.him.city, env),
      helpers.fetchWeatherAtCoords(p.her.lat, p.her.lon, p.her.city, env)
    ]);
    return jsonResponse({
      ok: true,
      distanceKm: p.distanceKm,
      him: himW,
      her: herW
    });
  }

  /* ==================== 5. PROFILE, STATUS, HEARTBEAT & PARTNER SECURITY ==================== */
  if (subPath === "/profile" && method === "PUT") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const cur = await loadProfileRaw(env.DB);
    const now = new Date().toISOString();

    const siteTitle = d.siteTitle !== undefined ? cleanStr(d.siteTitle, 40) || cur.site_title : cur.site_title;
    const subtitle = d.subtitle !== undefined ? cleanStr(d.subtitle, 100) : cur.subtitle;
    const startDate = d.startDate !== undefined ? cleanDate(d.startDate) : cur.start_date;
    const himName = d.himName !== undefined ? cleanStr(d.himName, 20) || cur.him_name : cur.him_name;
    const himCity = d.himCity !== undefined ? cleanStr(d.himCity, 24) || cur.him_city : cur.him_city;
    const himLat = Number.isFinite(Number(d.himLat)) ? Number(d.himLat) : Number(cur.him_lat);
    const himLon = Number.isFinite(Number(d.himLon)) ? Number(d.himLon) : Number(cur.him_lon);
    const herName = d.herName !== undefined ? cleanStr(d.herName, 20) || cur.her_name : cur.her_name;
    const herCity = d.herCity !== undefined ? cleanStr(d.herCity, 24) || cur.her_city : cur.her_city;
    const herLat = Number.isFinite(Number(d.herLat)) ? Number(d.herLat) : Number(cur.her_lat);
    const herLon = Number.isFinite(Number(d.herLon)) ? Number(d.herLon) : Number(cur.her_lon);

    let milestonesJson = cur.milestones_json;
    if (Array.isArray(d.milestones)) {
      const cleaned = d.milestones
        .slice(0, 24)
        .map((m) => ({
          id: cleanStr(m?.id || genId("ms"), 40),
          title: cleanStr(m?.title || "", 40),
          date: cleanDate(m?.date || ""),
          repeatYearly: Boolean(m?.repeatYearly)
        }))
        .filter((m) => m.title && m.date);
      milestonesJson = JSON.stringify(cleaned);
    }

    let forgetJson = cur.forget_me_not_json;
    if (d.forgetMeNot && typeof d.forgetMeNot === "object") {
      const cleanList = (arr) =>
        (Array.isArray(arr) ? arr : [])
          .slice(0, 30)
          .map((item) => ({
            id: cleanStr(item?.id || genId("fmn"), 40),
            label: cleanStr(item?.label || "", 36),
            value: cleanStr(item?.value || "", 260)
          }))
          .filter((item) => item.label);
      forgetJson = JSON.stringify({
        forHer: cleanList(d.forgetMeNot.forHer),
        forHim: cleanList(d.forgetMeNot.forHim)
      });
    }

    await env.DB
      .prepare(
        `UPDATE wn_profile
         SET site_title = ?, subtitle = ?, start_date = ?,
             him_name = ?, him_city = ?, him_lat = ?, him_lon = ?,
             her_name = ?, her_city = ?, her_lat = ?, her_lon = ?,
             milestones_json = ?, forget_me_not_json = ?, updated_at = ?
         WHERE id = 'couple_main'`
      )
      .bind(
        siteTitle, subtitle, startDate,
        himName, himCity, himLat, himLon,
        herName, herCity, herLat, herLon,
        milestonesJson, forgetJson, now
      )
      .run();

    const updated = await loadProfileRaw(env.DB);
    return jsonResponse({ ok: true, profile: hydrateProfile(updated, isOwner) });
  }

  if (subPath === "/status" && method === "PUT") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const statusText = cleanStr(parsed.data?.status || "", 80);
    const emoji = cleanStr(parsed.data?.emoji || "", 8) || (viewerRole === "him" ? "☕" : "🌷");
    const now = new Date().toISOString();
    if (viewerRole === "him") {
      await env.DB
        .prepare("UPDATE wn_profile SET him_status = ?, him_status_emoji = ?, him_status_at = ?, updated_at = ? WHERE id = 'couple_main'")
        .bind(statusText, emoji, now, now)
        .run();
    } else {
      await env.DB
        .prepare("UPDATE wn_profile SET her_status = ?, her_status_emoji = ?, her_status_at = ?, updated_at = ? WHERE id = 'couple_main'")
        .bind(statusText, emoji, now, now)
        .run();
    }
    const updated = await loadProfileRaw(env.DB);
    return jsonResponse({ ok: true, profile: hydrateProfile(updated, isOwner) });
  }

  if (subPath === "/heartbeat" && method === "POST") {
    const now = new Date().toISOString();
    if (viewerRole === "him") {
      await env.DB.prepare("UPDATE wn_profile SET him_heartbeat_at = ?, updated_at = ? WHERE id = 'couple_main'").bind(now, now).run();
    } else {
      await env.DB.prepare("UPDATE wn_profile SET her_heartbeat_at = ?, updated_at = ? WHERE id = 'couple_main'").bind(now, now).run();
    }
    const updated = await loadProfileRaw(env.DB);
    return jsonResponse({ ok: true, profile: hydrateProfile(updated, isOwner) });
  }

  // Owner-only: Set/Update Nana's passphrase OR generate/revoke one-click invite link
  if (subPath === "/partner-access" && method === "PUT") {
    if (!isOwner) {
      return jsonResponse({ error: "仅主理人可管理伴侣访问密语与邀请卡" }, 403);
    }
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const cur = await loadProfileRaw(env.DB);
    const now = new Date().toISOString();

    let nextSalt = cur.partner_pass_salt || "";
    let nextHash = cur.partner_pass_hash || "";
    let nextInviteHash = cur.partner_invite_hash || "";
    let nextVer = Number(cur.partner_token_version) || 1;
    let rawInviteToken = null;

    if (typeof d.passphrase === "string" && d.passphrase.trim()) {
      const pass = d.passphrase.trim();
      if (pass.length < 4 || pass.length > 64) {
        return jsonResponse({ error: "恋爱密语长度建议为 4–64 个字符" }, 400);
      }
      const randBytes = new Uint8Array(16);
      crypto.getRandomValues(randBytes);
      nextSalt = bytesToHex(randBytes);
      const iterations = Number(env.PBKDF2_ITERATIONS || 100000);
      nextHash = await derivePasswordHash(pass, nextSalt, iterations);
      if (d.revokeExistingSessions) nextVer += 1;
    }

    if (d.generateInvite === true) {
      const randBytes = new Uint8Array(20);
      crypto.getRandomValues(randBytes);
      rawInviteToken = bytesToHex(randBytes);
      nextInviteHash = await sha256Hex(rawInviteToken);
    }

    if (d.revokeAll === true) {
      nextInviteHash = "";
      nextVer += 1;
    }

    await env.DB
      .prepare(
        `UPDATE wn_profile
         SET partner_pass_salt = ?, partner_pass_hash = ?, partner_invite_hash = ?, partner_token_version = ?, updated_at = ?
         WHERE id = 'couple_main'`
      )
      .bind(nextSalt, nextHash, nextInviteHash, nextVer, now)
      .run();

    const updated = await loadProfileRaw(env.DB);
    return jsonResponse({
      ok: true,
      inviteToken: rawInviteToken,
      profile: hydrateProfile(updated, true)
    });
  }

  /* ==================== 6. REUNIONS (BOARDING PASS DOSSIERS) ==================== */
  if (subPath === "/reunions" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const title = cleanStr(d.title || "", 80);
    const startDate = cleanDate(d.startDate) || getBeijingToday();
    const endDate = cleanDate(d.endDate) || startDate;
    if (!title) return jsonResponse({ error: "请给这次相聚起一个温柔的标题" }, 400);

    const maxEp = await env.DB.prepare("SELECT MAX(episode_num) AS mx FROM wn_reunions").first();
    const episodeNum = Number(d.episodeNum) > 0 ? Math.round(Number(d.episodeNum)) : Number(maxEp?.mx || 0) + 1;
    const status = ["planned", "active", "completed"].includes(d.status)
      ? d.status
      : startDate > getBeijingToday()
        ? "planned"
        : "completed";
    const id = genId("reu");
    const now = new Date().toISOString();
    const highlights = Array.isArray(d.highlights)
      ? d.highlights
          .slice(0, 30)
          .map((h) => ({
            id: cleanStr(h?.id || genId("hl"), 36),
            text: cleanStr(typeof h === "string" ? h : h?.text || "", 120),
            done: Boolean(h?.done)
          }))
          .filter((h) => h.text)
      : [];

    await env.DB
      .prepare(
        `INSERT INTO wn_reunions
         (id, episode_num, title, status, start_date, end_date, city, city_lat, city_lon,
          from_city, to_city, traveler, transport, ticket_no, distance_km, cover_photo_id,
          highlights_json, note_him, note_her, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        episodeNum,
        title,
        status,
        startDate,
        endDate,
        cleanStr(d.city || "太原", 30),
        Number.isFinite(Number(d.cityLat)) ? Number(d.cityLat) : null,
        Number.isFinite(Number(d.cityLon)) ? Number(d.cityLon) : null,
        cleanStr(d.fromCity || "上海", 30),
        cleanStr(d.toCity || "太原", 30),
        ["him", "her", "both"].includes(d.traveler) ? d.traveler : "him",
        ["train", "flight", "car"].includes(d.transport) ? d.transport : "train",
        cleanStr(d.ticketNo || "", 32).toUpperCase(),
        Math.max(0, Math.min(50000, Math.round(Number(d.distanceKm) || 0))),
        cleanStr(d.coverPhotoId || "", 60) || null,
        JSON.stringify(highlights),
        cleanStr(d.noteHim || "", 2000),
        cleanStr(d.noteHer || "", 2000),
        viewerRole,
        now,
        now
      )
      .run();

    const row = await env.DB.prepare("SELECT * FROM wn_reunions WHERE id = ?").bind(id).first();
    return jsonResponse({ ok: true, reunion: hydrateReunion(row) }, 201);
  }

  const reunionMatch = subPath.match(/^\/reunions\/([^/]+)$/);
  if (reunionMatch) {
    const rid = decodeURIComponent(reunionMatch[1]);
    if (method === "PUT") {
      const existing = await env.DB.prepare("SELECT * FROM wn_reunions WHERE id = ?").bind(rid).first();
      if (!existing) return jsonResponse({ error: "未找到该次相聚记录" }, 404);
      const parsed = await readJsonBody(request);
      if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
      const d = parsed.data || {};
      const now = new Date().toISOString();

      let highlightsJson = existing.highlights_json;
      if (Array.isArray(d.highlights)) {
        highlightsJson = JSON.stringify(
          d.highlights
            .slice(0, 30)
            .map((h) => ({
              id: cleanStr(h?.id || genId("hl"), 36),
              text: cleanStr(typeof h === "string" ? h : h?.text || "", 120),
              done: Boolean(h?.done)
            }))
            .filter((h) => h.text)
        );
      }

      await env.DB
        .prepare(
          `UPDATE wn_reunions
           SET episode_num = ?, title = ?, status = ?, start_date = ?, end_date = ?,
               city = ?, city_lat = ?, city_lon = ?, from_city = ?, to_city = ?,
               traveler = ?, transport = ?, ticket_no = ?, distance_km = ?, cover_photo_id = ?,
               highlights_json = ?, note_him = ?, note_her = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(
          Number(d.episodeNum) > 0 ? Math.round(Number(d.episodeNum)) : existing.episode_num,
          d.title !== undefined ? cleanStr(d.title, 80) || existing.title : existing.title,
          ["planned", "active", "completed"].includes(d.status) ? d.status : existing.status,
          d.startDate !== undefined ? cleanDate(d.startDate) || existing.start_date : existing.start_date,
          d.endDate !== undefined ? cleanDate(d.endDate) || existing.end_date : existing.end_date,
          d.city !== undefined ? cleanStr(d.city, 30) : existing.city,
          d.cityLat !== undefined ? (Number.isFinite(Number(d.cityLat)) ? Number(d.cityLat) : null) : existing.city_lat,
          d.cityLon !== undefined ? (Number.isFinite(Number(d.cityLon)) ? Number(d.cityLon) : null) : existing.city_lon,
          d.fromCity !== undefined ? cleanStr(d.fromCity, 30) : existing.from_city,
          d.toCity !== undefined ? cleanStr(d.toCity, 30) : existing.to_city,
          ["him", "her", "both"].includes(d.traveler) ? d.traveler : existing.traveler,
          ["train", "flight", "car"].includes(d.transport) ? d.transport : existing.transport,
          d.ticketNo !== undefined ? cleanStr(d.ticketNo, 32).toUpperCase() : existing.ticket_no,
          d.distanceKm !== undefined ? Math.max(0, Math.min(50000, Math.round(Number(d.distanceKm) || 0))) : existing.distance_km,
          d.coverPhotoId !== undefined ? cleanStr(d.coverPhotoId || "", 60) || null : existing.cover_photo_id,
          highlightsJson,
          d.noteHim !== undefined ? cleanStr(d.noteHim, 2000) : existing.note_him,
          d.noteHer !== undefined ? cleanStr(d.noteHer, 2000) : existing.note_her,
          now,
          rid
        )
        .run();

      const updated = await env.DB.prepare("SELECT * FROM wn_reunions WHERE id = ?").bind(rid).first();
      return jsonResponse({ ok: true, reunion: hydrateReunion(updated) });
    }
    if (method === "DELETE") {
      await env.DB.prepare("UPDATE wn_photos SET reunion_id = NULL WHERE reunion_id = ?").bind(rid).run();
      await env.DB.prepare("UPDATE wn_wishes SET reunion_id = NULL WHERE reunion_id = ?").bind(rid).run();
      await env.DB.prepare("DELETE FROM wn_reunions WHERE id = ?").bind(rid).run();
      return jsonResponse({ ok: true, id: rid });
    }
  }

  /* ==================== 7. PHOTOS (GALLERY, POLAROID 3D BACK-NOTES & SEALED CAPSULES) ==================== */
  if (subPath === "/photos" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const imageData = sanitizeImageDataUrl(d.imageData, 780_000);
    const thumbData = sanitizeImageDataUrl(d.thumbData, 220_000) || imageData;
    if (!imageData) {
      return jsonResponse({ error: "图片格式无效或体积超出上限（请压缩为 WebP/JPEG 后上传）" }, 400);
    }

    const id = genId("pho");
    const now = new Date().toISOString();
    const reunionId = cleanStr(d.reunionId || "", 60) || null;
    const wishId = cleanStr(d.wishId || "", 60) || null;
    const takenDate = cleanDate(d.takenDate) || getBeijingToday();
    const tags = Array.isArray(d.tags)
      ? [...new Set(d.tags.map((t) => cleanStr(t, 24)).filter(Boolean))].slice(0, 10)
      : [];
    const tiltDeg = Number.isFinite(Number(d.tiltDeg))
      ? Math.max(-8, Math.min(8, Number(d.tiltDeg)))
      : Number(((Math.random() - 0.5) * 5.2).toFixed(2));
    const backNote = cleanStr(d.backNote || "", 600);
    const backNoteHim = viewerRole === "him" ? backNote : cleanStr(d.backNoteHim || "", 600);
    const backNoteHer = viewerRole === "her" ? backNote : cleanStr(d.backNoteHer || "", 600);

    await env.DB
      .prepare(
        `INSERT INTO wn_photos
         (id, reunion_id, wish_id, thumb_data, image_data, width, height, dominant_color,
          taken_date, city, city_lat, city_lon, title, caption, tags_json, frame_style, filter_style,
          tilt_deg, is_starred, is_moment, back_note_him, back_note_him_at, back_note_her, back_note_her_at,
          seal_unlock_date, uploaded_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        reunionId,
        wishId,
        thumbData,
        imageData,
        Math.max(0, Math.min(8000, Math.round(Number(d.width) || 0))),
        Math.max(0, Math.min(8000, Math.round(Number(d.height) || 0))),
        sanitizeHexColor(d.dominantColor, "#C59A5B"),
        takenDate,
        cleanStr(d.city || "", 30),
        Number.isFinite(Number(d.cityLat)) ? Number(d.cityLat) : null,
        Number.isFinite(Number(d.cityLon)) ? Number(d.cityLon) : null,
        cleanStr(d.title || "", 80),
        cleanStr(d.caption || "", 300),
        JSON.stringify(tags),
        ["editorial", "polaroid", "film35", "museum"].includes(d.frameStyle) ? d.frameStyle : "polaroid",
        ["original", "fuji", "kodak", "hk", "cream", "mono"].includes(d.filterStyle) ? d.filterStyle : "original",
        tiltDeg,
        d.isStarred ? 1 : 0,
        d.isMoment ? 1 : 0,
        backNoteHim,
        backNoteHim ? now : "",
        backNoteHer,
        backNoteHer ? now : "",
        cleanDate(d.sealUnlockDate || ""),
        viewerRole,
        now,
        now
      )
      .run();

    // Auto-set cover photo on reunion if missing!
    if (reunionId) {
      await env.DB
        .prepare("UPDATE wn_reunions SET cover_photo_id = COALESCE(cover_photo_id, ?), updated_at = ? WHERE id = ?")
        .bind(id, now, reunionId)
        .run();
    }
    // Auto-complete linked wish if wishId provided!
    if (wishId) {
      await env.DB
        .prepare("UPDATE wn_wishes SET status = 'done', completed_date = COALESCE(NULLIF(completed_date, ''), ?), photo_id = ?, reunion_id = COALESCE(reunion_id, ?), updated_at = ? WHERE id = ?")
        .bind(takenDate, id, reunionId, now, wishId)
        .run();
    }

    const row = await env.DB.prepare("SELECT * FROM wn_photos WHERE id = ?").bind(id).first();
    return jsonResponse({ ok: true, photo: hydratePhoto(row, true) }, 201);
  }

  const photoMatch = subPath.match(/^\/photos\/([^/]+)$/);
  if (photoMatch) {
    const pid = decodeURIComponent(photoMatch[1]);
    if (method === "GET") {
      const row = await env.DB.prepare("SELECT * FROM wn_photos WHERE id = ?").bind(pid).first();
      if (!row) return jsonResponse({ error: "未找到这张照片" }, 404);
      return jsonResponse({ ok: true, photo: hydratePhoto(row, true) });
    }
    if (method === "PUT") {
      const existing = await env.DB.prepare("SELECT * FROM wn_photos WHERE id = ?").bind(pid).first();
      if (!existing) return jsonResponse({ error: "未找到这张照片" }, 404);
      const parsed = await readJsonBody(request);
      if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
      const d = parsed.data || {};
      const now = new Date().toISOString();

      let backHim = existing.back_note_him || "";
      let backHimAt = existing.back_note_him_at || "";
      let backHer = existing.back_note_her || "";
      let backHerAt = existing.back_note_her_at || "";

      if (d.backNoteHim !== undefined && (viewerRole === "him" || isOwner)) {
        const next = cleanStr(d.backNoteHim, 600);
        if (next !== backHim) {
          backHim = next;
          backHimAt = next ? now : "";
        }
      }
      if (d.backNoteHer !== undefined && (viewerRole === "her" || isOwner)) {
        const next = cleanStr(d.backNoteHer, 600);
        if (next !== backHer) {
          backHer = next;
          backHerAt = next ? now : "";
        }
      }

      const tagsJson = Array.isArray(d.tags)
        ? JSON.stringify([...new Set(d.tags.map((t) => cleanStr(t, 24)).filter(Boolean))].slice(0, 10))
        : existing.tags_json;

      await env.DB
        .prepare(
          `UPDATE wn_photos
           SET reunion_id = ?, wish_id = ?, taken_date = ?, city = ?, city_lat = ?, city_lon = ?,
               title = ?, caption = ?, tags_json = ?, frame_style = ?, filter_style = ?, tilt_deg = ?,
               is_starred = ?, is_moment = ?, back_note_him = ?, back_note_him_at = ?,
               back_note_her = ?, back_note_her_at = ?, seal_unlock_date = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(
          d.reunionId !== undefined ? cleanStr(d.reunionId || "", 60) || null : existing.reunion_id,
          d.wishId !== undefined ? cleanStr(d.wishId || "", 60) || null : existing.wish_id,
          d.takenDate !== undefined ? cleanDate(d.takenDate) || existing.taken_date : existing.taken_date,
          d.city !== undefined ? cleanStr(d.city, 30) : existing.city,
          d.cityLat !== undefined ? (Number.isFinite(Number(d.cityLat)) ? Number(d.cityLat) : null) : existing.city_lat,
          d.cityLon !== undefined ? (Number.isFinite(Number(d.cityLon)) ? Number(d.cityLon) : null) : existing.city_lon,
          d.title !== undefined ? cleanStr(d.title, 80) : existing.title,
          d.caption !== undefined ? cleanStr(d.caption, 300) : existing.caption,
          tagsJson,
          ["editorial", "polaroid", "film35", "museum"].includes(d.frameStyle) ? d.frameStyle : existing.frame_style,
          ["original", "fuji", "kodak", "hk", "cream", "mono"].includes(d.filterStyle) ? d.filterStyle : existing.filter_style,
          d.tiltDeg !== undefined && Number.isFinite(Number(d.tiltDeg)) ? Math.max(-8, Math.min(8, Number(d.tiltDeg))) : existing.tilt_deg,
          d.isStarred !== undefined ? (d.isStarred ? 1 : 0) : existing.is_starred,
          d.isMoment !== undefined ? (d.isMoment ? 1 : 0) : existing.is_moment,
          backHim,
          backHimAt,
          backHer,
          backHerAt,
          d.sealUnlockDate !== undefined ? cleanDate(d.sealUnlockDate) : existing.seal_unlock_date,
          now,
          pid
        )
        .run();

      const updated = await env.DB.prepare("SELECT * FROM wn_photos WHERE id = ?").bind(pid).first();
      return jsonResponse({ ok: true, photo: hydratePhoto(updated, true) });
    }
    if (method === "DELETE") {
      await env.DB.prepare("UPDATE wn_reunions SET cover_photo_id = NULL WHERE cover_photo_id = ?").bind(pid).run();
      await env.DB.prepare("UPDATE wn_wishes SET photo_id = NULL WHERE photo_id = ?").bind(pid).run();
      await env.DB.prepare("DELETE FROM wn_photos WHERE id = ?").bind(pid).run();
      return jsonResponse({ ok: true, id: pid });
    }
  }

  /* ==================== 8. LETTERS (OPEN WHEN + TIME CAPSULES) ==================== */
  if (subPath === "/letters" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const title = cleanStr(d.title || "", 80);
    const body = cleanStr(d.body || "", 6000);
    if (!title || !body) return jsonResponse({ error: "请写下信件标题与正文" }, 400);

    const kind = ["open_when", "capsule", "love_note"].includes(d.kind) ? d.kind : "open_when";
    const id = genId("ltr");
    const now = new Date().toISOString();
    const recipient = viewerRole === "him" ? "her" : "him";
    await env.DB
      .prepare(
        `INSERT INTO wn_letters
         (id, kind, trigger_label, title, body, author, recipient, unlock_date, is_opened, opened_at, wax_color, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?)`
      )
      .bind(
        id,
        kind,
        cleanStr(d.triggerLabel || "", 60),
        title,
        body,
        viewerRole,
        ["him", "her", "both"].includes(d.recipient) ? d.recipient : recipient,
        cleanDate(d.unlockDate || ""),
        ["cinnabar", "champagne", "rose", "pine"].includes(d.waxColor) ? d.waxColor : "cinnabar",
        now,
        now
      )
      .run();

    const row = await env.DB.prepare("SELECT * FROM wn_letters WHERE id = ?").bind(id).first();
    return jsonResponse({ ok: true, letter: hydrateLetter(row, viewerRole) }, 201);
  }

  const letterOpenMatch = subPath.match(/^\/letters\/([^/]+)\/open$/);
  if (letterOpenMatch && method === "POST") {
    const lid = decodeURIComponent(letterOpenMatch[1]);
    const row = await env.DB.prepare("SELECT * FROM wn_letters WHERE id = ?").bind(lid).first();
    if (!row) return jsonResponse({ error: "未找到这封信" }, 404);
    const today = getBeijingToday();
    if (row.kind === "capsule" && row.unlock_date && row.unlock_date > today && row.author !== viewerRole) {
      return jsonResponse({ error: `这封胶囊信将于 ${row.unlock_date} 自动解封，再等等哦` }, 403);
    }
    const now = new Date().toISOString();
    if (!row.is_opened) {
      await env.DB
        .prepare("UPDATE wn_letters SET is_opened = 1, opened_at = ?, updated_at = ? WHERE id = ?")
        .bind(now, now, lid)
        .run();
    }
    const updated = await env.DB.prepare("SELECT * FROM wn_letters WHERE id = ?").bind(lid).first();
    return jsonResponse({ ok: true, letter: hydrateLetter(updated, viewerRole) });
  }

  const letterMatch = subPath.match(/^\/letters\/([^/]+)$/);
  if (letterMatch && method === "DELETE") {
    const lid = decodeURIComponent(letterMatch[1]);
    await env.DB.prepare("DELETE FROM wn_letters WHERE id = ?").bind(lid).run();
    return jsonResponse({ ok: true, id: lid });
  }

  /* ==================== 9. BLIND Q&A PROMPTS (MUTUAL REVEAL GATE) ==================== */
  if (subPath === "/prompts" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const question = cleanStr(parsed.data?.question || "", 200);
    if (!question) return jsonResponse({ error: "请输入一个想一起回答的问题" }, 400);
    const category = ["memory", "daily", "deep", "future", "playful"].includes(parsed.data?.category)
      ? parsed.data.category
      : "memory";
    const id = genId("prm");
    const now = new Date().toISOString();
    await env.DB
      .prepare(
        `INSERT INTO wn_prompts (id, question, category, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(id, question, category, viewerRole, now, now)
      .run();
    const row = await env.DB.prepare("SELECT * FROM wn_prompts WHERE id = ?").bind(id).first();
    return jsonResponse({ ok: true, prompt: hydratePrompt(row, viewerRole) }, 201);
  }

  const promptAnsMatch = subPath.match(/^\/prompts\/([^/]+)\/answer$/);
  if (promptAnsMatch && method === "PUT") {
    const pid = decodeURIComponent(promptAnsMatch[1]);
    const existing = await env.DB.prepare("SELECT * FROM wn_prompts WHERE id = ?").bind(pid).first();
    if (!existing) return jsonResponse({ error: "未找到该问答卡片" }, 404);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const answer = cleanStr(parsed.data?.answer || "", 1500);
    if (!answer) return jsonResponse({ error: "请先写下你的回答哦" }, 400);
    const now = new Date().toISOString();
    if (viewerRole === "him") {
      await env.DB
        .prepare("UPDATE wn_prompts SET answer_him = ?, answer_him_at = ?, updated_at = ? WHERE id = ?")
        .bind(answer, now, now, pid)
        .run();
    } else {
      await env.DB
        .prepare("UPDATE wn_prompts SET answer_her = ?, answer_her_at = ?, updated_at = ? WHERE id = ?")
        .bind(answer, now, now, pid)
        .run();
    }
    const updated = await env.DB.prepare("SELECT * FROM wn_prompts WHERE id = ?").bind(pid).first();
    return jsonResponse({ ok: true, prompt: hydratePrompt(updated, viewerRole) });
  }

  const promptDelMatch = subPath.match(/^\/prompts\/([^/]+)$/);
  if (promptDelMatch && method === "DELETE") {
    const pid = decodeURIComponent(promptDelMatch[1]);
    await env.DB.prepare("DELETE FROM wn_prompts WHERE id = ?").bind(pid).run();
    return jsonResponse({ ok: true, id: pid });
  }

  /* ==================== 10. WISHES (100 LITTLE THINGS + PHOTO STAMP) ==================== */
  if (subPath === "/wishes" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const title = cleanStr(d.title || "", 120);
    if (!title) return jsonResponse({ error: "请写下想一起完成的小心愿" }, 400);
    const id = genId("wish");
    const now = new Date().toISOString();
    await env.DB
      .prepare(
        `INSERT INTO wn_wishes (id, title, category, status, completed_date, photo_id, reunion_id, note, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        title,
        ["reunion", "remote", "travel", "food", "life"].includes(d.category) ? d.category : "reunion",
        d.status === "done" ? "done" : "todo",
        cleanDate(d.completedDate || ""),
        cleanStr(d.photoId || "", 60) || null,
        cleanStr(d.reunionId || "", 60) || null,
        cleanStr(d.note || "", 400),
        viewerRole,
        now,
        now
      )
      .run();
    const row = await env.DB.prepare("SELECT * FROM wn_wishes WHERE id = ?").bind(id).first();
    return jsonResponse({ ok: true, wish: hydrateWish(row) }, 201);
  }

  const wishMatch = subPath.match(/^\/wishes\/([^/]+)$/);
  if (wishMatch) {
    const wid = decodeURIComponent(wishMatch[1]);
    if (method === "PUT") {
      const existing = await env.DB.prepare("SELECT * FROM wn_wishes WHERE id = ?").bind(wid).first();
      if (!existing) return jsonResponse({ error: "未找到该心愿" }, 404);
      const parsed = await readJsonBody(request);
      if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
      const d = parsed.data || {};
      const now = new Date().toISOString();
      const nextStatus = d.status === "done" || d.status === "todo" ? d.status : existing.status;
      const nextCompleted =
        nextStatus === "done"
          ? cleanDate(d.completedDate || "") || existing.completed_date || getBeijingToday()
          : "";
      await env.DB
        .prepare(
          `UPDATE wn_wishes
           SET title = ?, category = ?, status = ?, completed_date = ?, photo_id = ?, reunion_id = ?, note = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(
          d.title !== undefined ? cleanStr(d.title, 120) || existing.title : existing.title,
          ["reunion", "remote", "travel", "food", "life"].includes(d.category) ? d.category : existing.category,
          nextStatus,
          nextCompleted,
          d.photoId !== undefined ? cleanStr(d.photoId || "", 60) || null : existing.photo_id,
          d.reunionId !== undefined ? cleanStr(d.reunionId || "", 60) || null : existing.reunion_id,
          d.note !== undefined ? cleanStr(d.note, 400) : existing.note,
          now,
          wid
        )
        .run();
      const updated = await env.DB.prepare("SELECT * FROM wn_wishes WHERE id = ?").bind(wid).first();
      return jsonResponse({ ok: true, wish: hydrateWish(updated) });
    }
    if (method === "DELETE") {
      await env.DB.prepare("DELETE FROM wn_wishes WHERE id = ?").bind(wid).run();
      return jsonResponse({ ok: true, id: wid });
    }
  }

  /* ==================== 11. FULL PORTABLE ARCHIVE EXPORT ==================== */
  if (subPath === "/export" && method === "GET") {
    const [profileRow, reunionsRes, photosRes, lettersRes, promptsRes, wishesRes] = await Promise.all([
      loadProfileRaw(env.DB),
      env.DB.prepare("SELECT * FROM wn_reunions ORDER BY start_date DESC").all(),
      env.DB.prepare("SELECT * FROM wn_photos ORDER BY taken_date DESC").all(),
      env.DB.prepare("SELECT * FROM wn_letters ORDER BY created_at DESC").all(),
      env.DB.prepare("SELECT * FROM wn_prompts ORDER BY created_at DESC").all(),
      env.DB.prepare("SELECT * FROM wn_wishes ORDER BY created_at DESC").all()
    ]);
    const payload = {
      schema: "withnana-archive-v1",
      exportedAt: new Date().toISOString(),
      profile: hydrateProfile(profileRow, false),
      reunions: (reunionsRes.results || []).map(hydrateReunion),
      photos: (photosRes.results || []).map((r) => hydratePhoto(r, true)),
      letters: (lettersRes.results || []).map((r) => hydrateLetter(r, viewerRole)),
      prompts: (promptsRes.results || []).map((r) => hydratePrompt(r, viewerRole)),
      wishes: (wishesRes.results || []).map(hydrateWish)
    };
    return new Response(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: securityHeaders({
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="withnana-memories-${getBeijingToday()}.json"`
      })
    });
  }

  return jsonResponse({ error: "Not Found" }, 404);
}
