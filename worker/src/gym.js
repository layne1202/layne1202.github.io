/**
 * 栖光运动间 · Kinetic Room (/gym/) — Dual-Person Fitness & Physique Transformation API Module
 * Mounted under: /api/journal/withnana/gym/*
 *
 * Explicit Architectural Invariants & Security Boundaries:
 * 1. Zero-Relogin Dual-Role Auth + Strict Study Isolation:
 *    - Shares `/api/journal/withnana` auth scope (`journal_session` for him, `withnana_session` for him/her).
 *    - Partner session cookie remains strictly scoped to `/api/journal/withnana` and NEVER reaches Study/Resume.
 * 2. Strict Physique Photo Privacy Invariant:
 *    - Photos with `visibility = 'private'` are NEVER returned in `/bootstrap`, `/photos/:id`, or `/export`
 *      to the other partner (enforced server-side in SQL & route guards).
 * 3. Memory & Payload Invariant:
 *    - Full-res `image_data` (<= 820 KB WebP/JPEG/PNG/GIF; SVG strictly blocked) is ONLY served by
 *      `GET /gym/photos/:id` (with `Cache-Control: private, max-age=86400`) and `GET /gym/export`.
 *    - `/gym/bootstrap` and mutations NEVER echo full `image_data`.
 * 4. Timezone Invariant:
 *    - All calendar dates, weekly rings (Monday–Sunday), and streaks strictly use Asia/Shanghai (UTC+8).
 */

import {
  handleGoogleCalendarCreateEvent,
  parseDataUrlToBinary,
  mirrorGymPhotoToDrive,
  mirrorGymRecordsToDrive,
  mirrorGymChatMediaToDrive,
  trashDriveEntity,
  readDriveEntityBinary,
  readDriveEntityDataUrl,
  uploadGymGuideVideoToDrive,
  streamGymGuideVideoFromDrive,
  signGymVideoTicket
} from "./google-sync.js";

const _guideDriveIdCache = new Map(); // guideId -> { id, ts }

export const GYM_CONSTRAINTS = Object.freeze({
  WORKOUT_TYPES: Object.freeze(["badminton", "posture", "fitness", "swim", "cycle", "walk", "incline", "hiit"]),
  LEGACY_WORKOUT_TYPE_MAP: Object.freeze({
    ball: "badminton",
    yoga: "posture",
    strength: "fitness",
    hike: "incline",
    run: "walk"
  }),
  POSE_TYPES: Object.freeze(["front", "side", "back", "gym"]),
  INTENSITY_LEVELS: Object.freeze(["easy", "moderate", "hard"]),
  VISIBILITY_MODES: Object.freeze(["private", "shared"]),
  MESSAGE_TYPES: Object.freeze([
    "text",
    "sticker",
    "photo",
    "workout_card",
    "invite",
    "coupon",
    "poke",
    "voice",
    "cottage_event",
    "music_share",
    "sync_together",
    "heartbeat",
    "pet_cameo"
  ]),
  REACTION_EMOJIS: Object.freeze(["🔥", "❤️", "👏", "😂", "💪", "🏆", "🥺", "👍", "🫶", "🎉"]),
  MAX_IMAGE_CHARS: 820_000,
  MAX_THUMB_CHARS: 200_000,
  MAX_CHAT_PHOTO_CHARS: 360_000,
  MAX_CHAT_VOICE_CHARS: 220_000,
  MAX_CHAT_VOICE_SEC: 15,
  MAX_CHAT_MESSAGES_BOOT: 80,
  MAX_CHAT_MESSAGES_STORED: 500,
  RECALL_WINDOW_MS: 125_000,
  STATUS_TTL_MS: 12 * 3600 * 1000,
  MAX_DURATION_MIN: 600,
  MAX_DISTANCE_KM: 300,
  MAX_WORKOUTS_BOOT: 450,
  MAX_PHOTOS_BOOT: 200,
  MAX_METRICS_BOOT: 260,
  MAX_CHEERS_BOOT: 40,
  TIMEZONE_OFFSET_MS: 8 * 3600 * 1000
});

const WORKOUT_TYPE_LABELS = {
  badminton: "羽毛球",
  posture: "体态改善",
  fitness: "健身",
  swim: "游泳",
  cycle: "骑行",
  walk: "散步",
  incline: "爬坡",
  hiit: "HIIT"
};

const KCAL_PER_MIN = {
  badminton: 8.0,
  posture: 3.8,
  fitness: 6.8,
  swim: 9.4,
  cycle: 8.4,
  walk: 5.2,
  incline: 7.8,
  hiit: 11.0
};

function normalizeWorkoutType(raw, fallback = "badminton") {
  if (typeof raw !== "string") return fallback;
  const k = raw.trim().toLowerCase();
  if (GYM_CONSTRAINTS.WORKOUT_TYPES.includes(k)) return k;
  if (GYM_CONSTRAINTS.LEGACY_WORKOUT_TYPE_MAP[k]) return GYM_CONSTRAINTS.LEGACY_WORKOUT_TYPE_MAP[k];
  return fallback;
}

const INTENSITY_MUL = {
  easy: 0.82,
  moderate: 1.0,
  hard: 1.24
};

function cleanStr(val, maxLen = 300) {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

function cleanMultiline(val, maxLen = 4000) {
  if (typeof val !== "string") return "";
  return val.replace(/\r\n/g, "\n").trim().slice(0, maxLen);
}

function cleanDate(val) {
  const s = cleanStr(val, 16);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
}

function getBeijingToday() {
  return new Date(Date.now() + GYM_CONSTRAINTS.TIMEZONE_OFFSET_MS).toISOString().slice(0, 10);
}

function getBeijingWeekStart(todayStr) {
  const base = cleanDate(todayStr) || getBeijingToday();
  const [y, m, d] = base.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay(); // 0=Sun, 1=Mon, ...
  const deltaToMon = dow === 0 ? -6 : 1 - dow;
  dt.setUTCDate(dt.getUTCDate() + deltaToMon);
  return dt.toISOString().slice(0, 10);
}

function shiftIsoDate(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function genId(prefix) {
  const rand = crypto.randomUUID
    ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
    : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function parseOptionalNumber(val, min, max, decimals = 2) {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  const factor = Math.pow(10, decimals);
  return Math.round(n * factor) / factor;
}

function sanitizeImageDataUrl(val, maxChars) {
  if (typeof val !== "string") return "";
  const s = val.trim();
  if (!s || s.length > maxChars) return "";
  // Strictly allow raster formats only (blocks stored XSS via data:image/svg+xml)
  if (!/^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/.test(s)) return "";
  return s;
}

function sanitizeAudioDataUrl(val, maxChars) {
  if (typeof val !== "string") return "";
  const s = val.trim();
  if (!s || s.length > maxChars) return "";
  // Strictly allow safe browser-recorded audio MIME types only
  if (!/^data:audio\/(webm|mp4|ogg|mpeg|wav|aac|x-m4a)(?:;\s*codecs=[A-Za-z0-9.,_-]+)?;base64,[A-Za-z0-9+/=]+$/.test(s)) {
    return "";
  }
  return s;
}

function safeJsonParse(raw, fallback = {}) {
  if (!raw || typeof raw !== "string") return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

/* ==================== SCHEMA INITIALIZATION (PER-DB WEAKMAP CACHED) ==================== */
const gymSchemaPromisesByDb = new WeakMap();

export async function ensureGymTables(db) {
  let pending = gymSchemaPromisesByDb.get(db);
  if (pending) return pending;
  pending = (async () => {
    // 1-query read-only fast path: avoids 20+ sequential DDL/seed D1 RPCs on live D1
    try {
      const probe = await db
        .prepare(
          `SELECT
             (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN (
               'gym_workouts','gym_body_metrics','gym_goals','gym_photos',
               'gym_cheers','gym_messages','gym_partner_status','gym_rest_days',
               'gym_guide_likes','gym_guide_comments'
             )) AS tbl_cnt,
             (SELECT COUNT(*) FROM pragma_table_info('gym_workouts') WHERE name = 'joined_from_id') AS has_joined,
             (SELECT COUNT(*) FROM pragma_table_info('gym_guides') WHERE name = 'workout_ref_json') AS has_wk_ref,
             (SELECT COUNT(*) FROM gym_goals WHERE owner_role IN ('him','her')) AS goals_cnt,
             (SELECT COUNT(*) FROM gym_partner_status WHERE owner_role IN ('him','her')) AS status_cnt`
        )
        .first();
      if (
        probe &&
        Number(probe.tbl_cnt) >= 10 &&
        Number(probe.has_joined) >= 1 &&
        Number(probe.has_wk_ref) >= 1 &&
        Number(probe.goals_cnt) >= 2 &&
        Number(probe.status_cnt) >= 2
      ) {
        return;
      }
    } catch {
      // Fresh/unmigrated DB — fall through to DDL + seed
    }
    const stmts = [
      `CREATE TABLE IF NOT EXISTS gym_workouts (
        id TEXT PRIMARY KEY,
        owner_role TEXT NOT NULL DEFAULT 'him',
        workout_date TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'run',
        duration_min INTEGER NOT NULL DEFAULT 30,
        distance_km REAL,
        calories INTEGER NOT NULL DEFAULT 0,
        intensity TEXT NOT NULL DEFAULT 'moderate',
        title TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        location TEXT NOT NULL DEFAULT '',
        cheered_by_partner INTEGER NOT NULL DEFAULT 0,
        cheer_note TEXT NOT NULL DEFAULT '',
        cheered_at TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_gym_workouts_date ON gym_workouts(workout_date DESC, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_gym_workouts_owner_date ON gym_workouts(owner_role, workout_date DESC)`,
      `CREATE TABLE IF NOT EXISTS gym_photos (
        id TEXT PRIMARY KEY,
        owner_role TEXT NOT NULL DEFAULT 'him',
        taken_date TEXT NOT NULL,
        pose TEXT NOT NULL DEFAULT 'front',
        visibility TEXT NOT NULL DEFAULT 'private',
        image_data TEXT NOT NULL,
        thumb_data TEXT NOT NULL DEFAULT '',
        width INTEGER NOT NULL DEFAULT 0,
        height INTEGER NOT NULL DEFAULT 0,
        weight_kg REAL,
        body_fat_pct REAL,
        waist_cm REAL,
        note TEXT NOT NULL DEFAULT '',
        cheered_by_partner INTEGER NOT NULL DEFAULT 0,
        cheer_note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_gym_photos_owner_date ON gym_photos(owner_role, taken_date DESC, created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS gym_body_metrics (
        id TEXT PRIMARY KEY,
        owner_role TEXT NOT NULL DEFAULT 'him',
        log_date TEXT NOT NULL,
        weight_kg REAL,
        body_fat_pct REAL,
        waist_cm REAL,
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_gym_metrics_owner_date ON gym_body_metrics(owner_role, log_date DESC)`,
      `CREATE TABLE IF NOT EXISTS gym_goals (
        owner_role TEXT PRIMARY KEY,
        weekly_workouts INTEGER NOT NULL DEFAULT 4,
        weekly_minutes INTEGER NOT NULL DEFAULT 180,
        weekly_cardio_km REAL NOT NULL DEFAULT 15,
        target_weight_kg REAL,
        target_body_fat_pct REAL,
        target_waist_cm REAL,
        challenge_title TEXT NOT NULL DEFAULT '90天体态重塑计划',
        challenge_target_sessions INTEGER NOT NULL DEFAULT 40,
        challenge_start_date TEXT NOT NULL DEFAULT '',
        challenge_end_date TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT ''
      )`,
      `CREATE TABLE IF NOT EXISTS gym_cheers (
        id TEXT PRIMARY KEY,
        from_role TEXT NOT NULL DEFAULT 'him',
        to_role TEXT NOT NULL DEFAULT 'her',
        kind TEXT NOT NULL DEFAULT 'cheer',
        emoji TEXT NOT NULL DEFAULT '🔥',
        message TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_gym_cheers_created ON gym_cheers(created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS gym_messages (
        id TEXT PRIMARY KEY,
        from_role TEXT NOT NULL DEFAULT 'him',
        to_role TEXT NOT NULL DEFAULT 'her',
        msg_type TEXT NOT NULL DEFAULT 'text',
        text_content TEXT NOT NULL DEFAULT '',
        payload_json TEXT NOT NULL DEFAULT '{}',
        reply_to_id TEXT NOT NULL DEFAULT '',
        read_at TEXT NOT NULL DEFAULT '',
        recalled INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_gym_messages_created ON gym_messages(created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_gym_messages_updated ON gym_messages(updated_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_gym_messages_unread ON gym_messages(from_role, read_at, recalled)`,
      `CREATE TABLE IF NOT EXISTS gym_partner_status (
        owner_role TEXT PRIMARY KEY,
        status_emoji TEXT NOT NULL DEFAULT '',
        status_text TEXT NOT NULL DEFAULT '',
        status_expires_at TEXT NOT NULL DEFAULT '',
        poke_suffix TEXT NOT NULL DEFAULT '的肩膀，问今晚要不要去流汗 💦',
        avatar_data TEXT NOT NULL DEFAULT '',
        last_read_at TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT ''
      )`,
      `CREATE TABLE IF NOT EXISTS gym_rest_days (
        owner_role TEXT NOT NULL,
        rest_date TEXT NOT NULL,
        reason TEXT NOT NULL DEFAULT '温柔休整日',
        created_at TEXT NOT NULL,
        PRIMARY KEY (owner_role, rest_date)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_gym_rest_days_date ON gym_rest_days(rest_date DESC)`,
      `CREATE TABLE IF NOT EXISTS gym_guides (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        subtitle TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'posture',
        kind TEXT NOT NULL DEFAULT 'video',
        duration_sec INTEGER NOT NULL DEFAULT 0,
        cover_data TEXT NOT NULL DEFAULT '',
        video_source TEXT NOT NULL DEFAULT 'gdrive',
        video_drive_id TEXT NOT NULL DEFAULT '',
        video_url TEXT NOT NULL DEFAULT '',
        article_body TEXT NOT NULL DEFAULT '',
        steps_json TEXT NOT NULL DEFAULT '[]',
        chapters_json TEXT NOT NULL DEFAULT '[]',
        tags_json TEXT NOT NULL DEFAULT '[]',
        is_period_friendly INTEGER NOT NULL DEFAULT 0,
        is_pinned INTEGER NOT NULL DEFAULT 0,
        completed_count INTEGER NOT NULL DEFAULT 0,
        author_role TEXT NOT NULL DEFAULT 'him',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_gym_guides_pinned ON gym_guides(is_pinned DESC, updated_at DESC)`,
      `CREATE TABLE IF NOT EXISTS gym_guide_notes (
        id TEXT PRIMARY KEY,
        guide_id TEXT NOT NULL,
        time_sec INTEGER NOT NULL DEFAULT 0,
        author_role TEXT NOT NULL DEFAULT 'him',
        emoji TEXT NOT NULL DEFAULT '💛',
        text_content TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_gym_guide_notes_guide ON gym_guide_notes(guide_id, time_sec ASC)`,
      `CREATE TABLE IF NOT EXISTS gym_guide_likes (
        guide_id TEXT NOT NULL,
        role TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (guide_id, role)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_gym_guide_likes_guide ON gym_guide_likes(guide_id)`,
      `CREATE TABLE IF NOT EXISTS gym_guide_comments (
        id TEXT PRIMARY KEY,
        guide_id TEXT NOT NULL,
        author_role TEXT NOT NULL DEFAULT 'him',
        reply_to_id TEXT NOT NULL DEFAULT '',
        reply_to_role TEXT NOT NULL DEFAULT '',
        text_content TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_gym_guide_comments_guide ON gym_guide_comments(guide_id, created_at ASC)`
    ];
    if (typeof db.batch === "function") {
      await db.batch(stmts.map((sql) => db.prepare(sql)));
    } else {
      for (const sql of stmts) {
        await db.prepare(sql).run();
      }
    }
    // Idempotent column migration for co-workout join tracking, custom chat avatars & note workout linkage
    try {
      const cols = await db.prepare("PRAGMA table_info(gym_workouts)").all();
      const hasJoinedCol = (cols.results || []).some((c) => c.name === "joined_from_id");
      if (!hasJoinedCol) {
        await db.prepare("ALTER TABLE gym_workouts ADD COLUMN joined_from_id TEXT NOT NULL DEFAULT ''").run();
      }
      const stCols = await db.prepare("PRAGMA table_info(gym_partner_status)").all();
      const hasAvCol = (stCols.results || []).some((c) => c.name === "avatar_data");
      if (!hasAvCol) {
        await db.prepare("ALTER TABLE gym_partner_status ADD COLUMN avatar_data TEXT NOT NULL DEFAULT ''").run();
      }
      const gdCols = await db.prepare("PRAGMA table_info(gym_guides)").all();
      const hasWkRefCol = (gdCols.results || []).some((c) => c.name === "workout_ref_json");
      if (!hasWkRefCol) {
        await db.prepare("ALTER TABLE gym_guides ADD COLUMN workout_ref_json TEXT NOT NULL DEFAULT ''").run();
      }
    } catch {}
    const now = new Date().toISOString();
    const today = getBeijingToday();
    const end90 = shiftIsoDate(today, 90);
    await db
      .prepare(
        `INSERT OR IGNORE INTO gym_goals
         (owner_role, weekly_workouts, weekly_minutes, weekly_cardio_km, challenge_title, challenge_target_sessions, challenge_start_date, challenge_end_date, updated_at)
         VALUES ('him', 4, 180, 15, '90天体态重塑计划', 40, ?, ?, ?)`
      )
      .bind(today, end90, now)
      .run();
    await db
      .prepare(
        `INSERT OR IGNORE INTO gym_goals
         (owner_role, weekly_workouts, weekly_minutes, weekly_cardio_km, challenge_title, challenge_target_sessions, challenge_start_date, challenge_end_date, updated_at)
         VALUES ('her', 3, 150, 10, '90天轻盈元气计划', 32, ?, ?, ?)`
      )
      .bind(today, end90, now)
      .run();
    await db
      .prepare(
        `INSERT OR IGNORE INTO gym_partner_status
         (owner_role, status_emoji, status_text, status_expires_at, poke_suffix, last_read_at, updated_at)
         VALUES ('him', '', '', '', '的肩膀，问今晚打不打羽毛球 🏸', '', ?)`
      )
      .bind(now)
      .run();
    await db
      .prepare(
        `INSERT OR IGNORE INTO gym_partner_status
         (owner_role, status_emoji, status_text, status_expires_at, poke_suffix, last_read_at, updated_at)
         VALUES ('her', '', '', '', '的小脸，夸夸今天超自律 ✨', '', ?)`
      )
      .bind(now)
      .run();
  })().catch((err) => {
    gymSchemaPromisesByDb.delete(db);
    throw err;
  });
  gymSchemaPromisesByDb.set(db, pending);
  return pending;
}

/* ==================== HYDRATORS & SUMMARY ENGINE ==================== */
function hydrateWorkout(row) {
  return {
    id: row.id,
    ownerRole: row.owner_role === "her" ? "her" : "him",
    workoutDate: row.workout_date,
    type: normalizeWorkoutType(row.type, "badminton"),
    durationMin: Math.max(1, Number(row.duration_min) || 30),
    distanceKm: row.distance_km !== null && row.distance_km !== undefined ? Number(row.distance_km) : null,
    calories: Math.max(0, Number(row.calories) || 0),
    intensity: GYM_CONSTRAINTS.INTENSITY_LEVELS.includes(row.intensity) ? row.intensity : "moderate",
    title: row.title || "",
    note: row.note || "",
    location: row.location || "",
    cheeredByPartner: Boolean(row.cheered_by_partner),
    cheerNote: row.cheer_note || "",
    cheeredAt: row.cheered_at || "",
    joinedFromId: row.joined_from_id || "",
    createdAt: row.created_at || "",
    updatedAt: row.updated_at || ""
  };
}

function buildGymThumbUrl(row) {
  const v = encodeURIComponent(row.updated_at || row.created_at || "1");
  return `/api/journal/withnana/gym/photos/${encodeURIComponent(row.id)}/thumb?v=${v}`;
}

function hydratePhoto(row, includeFullImage = false) {
  const resolvedThumb = row.thumb_data ? row.thumb_data : row.has_thumb ? buildGymThumbUrl(row) : "";
  const out = {
    id: row.id,
    ownerRole: row.owner_role === "her" ? "her" : "him",
    takenDate: row.taken_date,
    pose: GYM_CONSTRAINTS.POSE_TYPES.includes(row.pose) ? row.pose : "front",
    visibility: row.visibility === "shared" ? "shared" : "private",
    thumbData: resolvedThumb,
    width: Number(row.width) || 0,
    height: Number(row.height) || 0,
    weightKg: row.weight_kg !== null && row.weight_kg !== undefined ? Number(row.weight_kg) : null,
    bodyFatPct: row.body_fat_pct !== null && row.body_fat_pct !== undefined ? Number(row.body_fat_pct) : null,
    waistCm: row.waist_cm !== null && row.waist_cm !== undefined ? Number(row.waist_cm) : null,
    note: row.note || "",
    cheeredByPartner: Boolean(row.cheered_by_partner),
    cheerNote: row.cheer_note || "",
    createdAt: row.created_at || "",
    updatedAt: row.updated_at || ""
  };
  if (includeFullImage) {
    out.imageData = row.image_data || row.thumb_data || "";
  }
  return out;
}

function hydrateMetric(row) {
  return {
    id: row.id,
    ownerRole: row.owner_role === "her" ? "her" : "him",
    logDate: row.log_date,
    weightKg: row.weight_kg !== null && row.weight_kg !== undefined ? Number(row.weight_kg) : null,
    bodyFatPct: row.body_fat_pct !== null && row.body_fat_pct !== undefined ? Number(row.body_fat_pct) : null,
    waistCm: row.waist_cm !== null && row.waist_cm !== undefined ? Number(row.waist_cm) : null,
    note: row.note || "",
    createdAt: row.created_at || "",
    updatedAt: row.updated_at || ""
  };
}

function hydrateGoal(row, role) {
  const today = getBeijingToday();
  return {
    ownerRole: role,
    weeklyWorkouts: Math.max(1, Math.min(14, Number(row?.weekly_workouts) || (role === "him" ? 4 : 3))),
    weeklyMinutes: Math.max(30, Math.min(2000, Number(row?.weekly_minutes) || (role === "him" ? 180 : 150))),
    weeklyCardioKm: Math.max(1, Math.min(300, Number(row?.weekly_cardio_km) || (role === "him" ? 15 : 10))),
    targetWeightKg: row?.target_weight_kg !== null && row?.target_weight_kg !== undefined ? Number(row.target_weight_kg) : null,
    targetBodyFatPct: row?.target_body_fat_pct !== null && row?.target_body_fat_pct !== undefined ? Number(row.target_body_fat_pct) : null,
    targetWaistCm: row?.target_waist_cm !== null && row?.target_waist_cm !== undefined ? Number(row.target_waist_cm) : null,
    challengeTitle: row?.challenge_title || (role === "him" ? "90天体态重塑计划" : "90天轻盈元气计划"),
    challengeTargetSessions: Math.max(4, Math.min(365, Number(row?.challenge_target_sessions) || (role === "him" ? 40 : 32))),
    challengeStartDate: row?.challenge_start_date || today,
    challengeEndDate: row?.challenge_end_date || shiftIsoDate(today, 90),
    updatedAt: row?.updated_at || ""
  };
}

function hydrateCheer(row) {
  return {
    id: row.id,
    fromRole: row.from_role === "her" ? "her" : "him",
    toRole: row.to_role === "her" ? "her" : "him",
    kind: ["cheer", "nudge", "praise"].includes(row.kind) ? row.kind : "cheer",
    emoji: row.emoji || "🔥",
    message: row.message || "",
    createdAt: row.created_at || ""
  };
}

function hydratePartnerStatus(row, role, nowIso = new Date().toISOString(), isRestToday = false, restDates = []) {
  const defaultSuffix = role === "her" ? "的小脸，夸夸今天超自律 ✨" : "的肩膀，问今晚打不打羽毛球 🏸";
  const expiresAt = row?.status_expires_at || "";
  const expired = Boolean(expiresAt && expiresAt < nowIso);
  return {
    ownerRole: role,
    statusEmoji: expired ? "" : row?.status_emoji || "",
    statusText: expired ? "" : row?.status_text || "",
    statusExpiresAt: expired ? "" : expiresAt,
    pokeSuffix: row?.poke_suffix || defaultSuffix,
    avatarData: row?.avatar_data || "",
    lastReadAt: row?.last_read_at || "",
    isRestToday: Boolean(isRestToday),
    restDates: Array.isArray(restDates) ? restDates : [],
    updatedAt: row?.updated_at || ""
  };
}

function hydrateMessage(row) {
  const recalled = Boolean(row.recalled);
  const payload = recalled ? {} : safeJsonParse(row.payload_json, {});
  return {
    id: row.id,
    fromRole: row.from_role === "her" ? "her" : "him",
    toRole: row.to_role === "her" ? "her" : "him",
    msgType: GYM_CONSTRAINTS.MESSAGE_TYPES.includes(row.msg_type) ? row.msg_type : "text",
    textContent: recalled ? "" : row.text_content || "",
    payload,
    replyToId: row.reply_to_id || "",
    readAt: row.read_at || "",
    recalled,
    createdAt: row.created_at || "",
    updatedAt: row.updated_at || ""
  };
}

async function fetchRestDaysMap(db) {
  const cutoff = shiftIsoDate(getBeijingToday(), -90);
  const res = await db
    .prepare("SELECT owner_role, rest_date FROM gym_rest_days WHERE rest_date >= ? ORDER BY rest_date DESC")
    .bind(cutoff)
    .all();
  const out = { him: new Set(), her: new Set() };
  for (const r of res.results || []) {
    if (r.owner_role === "him" || r.owner_role === "her") {
      out[r.owner_role].add(r.rest_date);
    }
  }
  return out;
}

async function pushGymChatEvent(db, { fromRole = "him", msgType = "cottage_event", textContent = "", payload = {}, dedupKey = "", dedupWindowMs = 0 } = {}) {
  try {
    const from = fromRole === "her" ? "her" : "him";
    const to = from === "her" ? "him" : "her";
    const now = new Date().toISOString();
    if (dedupKey && dedupWindowMs > 0) {
      const cutoff = new Date(Date.now() - dedupWindowMs).toISOString();
      const recent = await db
        .prepare("SELECT id FROM gym_messages WHERE msg_type = ? AND created_at >= ? AND payload_json LIKE ? LIMIT 1")
        .bind(msgType, cutoff, `%"dedupKey":"${dedupKey}"%`)
        .first();
      if (recent?.id) return false;
    }
    const id = genId("gms");
    const fullPayload = { ...payload, ...(dedupKey ? { dedupKey } : {}), reactions: {} };
    await db
      .prepare(
        `INSERT INTO gym_messages (id, from_role, to_role, msg_type, text_content, payload_json, reply_to_id, read_at, recalled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, '', '', 0, ?, ?)`
      )
      .bind(id, from, to, msgType, cleanStr(textContent, 180), JSON.stringify(fullPayload), now, now)
      .run();
    return true;
  } catch {
    return false;
  }
}

async function maybeTriggerDualWorkoutPetCameo(db, workoutDate, actorRole) {
  try {
    const today = getBeijingToday();
    if (workoutDate !== today) return;
    const other = actorRole === "her" ? "him" : "her";
    const otherRow = await db.prepare("SELECT id FROM gym_workouts WHERE owner_role = ? AND workout_date = ? LIMIT 1").bind(other, today).first();
    if (!otherRow?.id) return;
    await pushGymChatEvent(db, {
      fromRole: actorRole,
      msgType: "pet_cameo",
      textContent: "糯米叼来两朵小花：今天爸爸妈妈都运动打卡啦！双人自律达成 ✨",
      payload: { pet: "cat", emoji: "🐾" },
      dedupKey: `dual_wk_${today}`,
      dedupWindowMs: 24 * 3600 * 1000
    });
  } catch {}
}

async function maybeTriggerWeeklyGoalCard(db, viewerRole, actorName, workoutDate) {
  try {
    const today = getBeijingToday();
    const weekStart = getBeijingWeekStart(today);
    if (workoutDate < weekStart || workoutDate > today) return;
    const [goalRow, statsRow] = await Promise.all([
      db.prepare("SELECT weekly_workouts FROM gym_goals WHERE owner_role = ?").bind(viewerRole).first(),
      db.prepare("SELECT COUNT(*) AS cnt, COALESCE(SUM(duration_min), 0) AS mins FROM gym_workouts WHERE owner_role = ? AND workout_date >= ? AND workout_date <= ?").bind(viewerRole, weekStart, today).first()
    ]);
    const target = Math.max(1, Number(goalRow?.weekly_workouts || 4));
    const cnt = Number(statsRow?.cnt || 0);
    const mins = Number(statsRow?.mins || 0);
    if (cnt === target) {
      await pushGymChatEvent(db, {
        fromRole: viewerRole,
        msgType: "cottage_event",
        textContent: `🏆 ${actorName}达成了本周运动目标（${cnt}/${target} 练 · ${mins} 分钟）！`,
        payload: {
          eventKind: "gym_milestone",
          targetId: weekStart,
          emoji: "🏆",
          title: `${actorName}达成了本周运动目标！`,
          subtitle: `本周已完成 ${cnt}/${target} 练 · 累计 ${mins} 分钟，快来颁一枚金牌 🎉`
        },
        dedupKey: `wk_goal_${viewerRole}_${weekStart}`,
        dedupWindowMs: 7 * 24 * 3600 * 1000
      });
    }
  } catch {}
}

async function fetchPartnerStatuses(db, restMapInput = null) {
  const nowIso = new Date().toISOString();
  const today = getBeijingToday();
  const [res, restMap] = await Promise.all([
    db.prepare("SELECT * FROM gym_partner_status").all(),
    restMapInput ? Promise.resolve(restMapInput) : fetchRestDaysMap(db)
  ]);
  const out = {
    him: hydratePartnerStatus(null, "him", nowIso, restMap.him.has(today), [...restMap.him].slice(0, 30)),
    her: hydratePartnerStatus(null, "her", nowIso, restMap.her.has(today), [...restMap.her].slice(0, 30))
  };
  for (const r of res.results || []) {
    if (r.owner_role === "him" || r.owner_role === "her") {
      out[r.owner_role] = hydratePartnerStatus(r, r.owner_role, nowIso, restMap[r.owner_role].has(today), [...restMap[r.owner_role]].slice(0, 30));
    }
  }
  return out;
}

async function fetchWalletCoupons(db) {
  const res = await db
    .prepare("SELECT * FROM gym_messages WHERE msg_type = 'coupon' AND recalled = 0 ORDER BY created_at DESC LIMIT 40")
    .all();
  return (res.results || []).map(hydrateMessage);
}

async function fetchActiveInvites(db) {
  const cutoffIso = new Date(Date.now() - 14 * 86400 * 1000).toISOString();
  const res = await db
    .prepare(
      `SELECT * FROM gym_messages
       WHERE msg_type = 'invite' AND recalled = 0 AND created_at >= ?
       ORDER BY created_at DESC
       LIMIT 20`
    )
    .bind(cutoffIso)
    .all();
  return (res.results || [])
    .map(hydrateMessage)
    .filter((m) => m.payload?.status === "accepted" || m.payload?.status === "pending");
}

async function autoCheckStudyExerciseHabit(db, workoutDate, sportLabel, durationMin) {
  try {
    const habit = await db
      .prepare(
        `SELECT id FROM habits
         WHERE archived = 0 AND (id = 'habit_exercise' OR name LIKE '%运动%' OR name LIKE '%锻炼%')
         ORDER BY CASE WHEN id = 'habit_exercise' THEN 0 ELSE 1 END
         LIMIT 1`
      )
      .first();
    if (!habit?.id) return false;
    const now = new Date().toISOString();
    const note = `栖光运动间自动同步 · ${sportLabel} ${durationMin}分钟`;
    await db
      .prepare(
        `INSERT INTO habit_logs (habit_id, log_date, completed, note, updated_at)
         VALUES (?, ?, 1, ?, ?)
         ON CONFLICT(habit_id, log_date) DO UPDATE SET
           completed = 1,
           note = CASE WHEN habit_logs.note = '' THEN excluded.note ELSE habit_logs.note END,
           updated_at = excluded.updated_at`
      )
      .bind(habit.id, workoutDate, note, now)
      .run();
    return true;
  } catch {
    return false;
  }
}

function parseInviteScheduleToDateTime(scheduledTime, todayStr) {
  const raw = String(scheduledTime || "").trim();
  const timeMatch = raw.match(/(\d{1,2})\s*[:：]\s*(\d{2})/);
  let hh = 20;
  let mm = 0;
  if (timeMatch) {
    hh = Math.max(0, Math.min(23, Number(timeMatch[1])));
    mm = Math.max(0, Math.min(59, Number(timeMatch[2])));
  } else if (/早|晨/.test(raw)) {
    hh = 7;
    mm = 30;
  } else if (/午|下午/.test(raw)) {
    hh = 15;
    mm = 0;
  }
  const startTime = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;

  const isoMatch = raw.match(/(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return { date: isoMatch[1], startTime };
  if (/明天|明早|明晚/.test(raw)) return { date: shiftIsoDate(todayStr, 1), startTime };
  if (/后天/.test(raw)) return { date: shiftIsoDate(todayStr, 2), startTime };
  const wkMatch = raw.match(/周([一二三四五六日天])/);
  if (wkMatch) {
    const map = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
    const targetDow = map[wkMatch[1]];
    const [y, m, d] = todayStr.split("-").map(Number);
    const curDow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    let diff = (targetDow - curDow + 7) % 7;
    if (diff === 0) diff = 7;
    return { date: shiftIsoDate(todayStr, diff), startTime };
  }
  return { date: todayStr, startTime };
}

async function countUnreadMessages(db, partnerRole) {
  const row = await db
    .prepare("SELECT COUNT(*) as cnt FROM gym_messages WHERE from_role = ? AND read_at = '' AND recalled = 0")
    .bind(partnerRole)
    .first();
  return Number(row?.cnt || 0);
}

function computeRoleStats(workouts, goals, todayStr, weekStartStr, restSet = new Set()) {
  let weekWorkouts = 0;
  let weekMinutes = 0;
  let weekCardioKm = 0;
  let weekCalories = 0;
  let totalMinutes = 0;
  let totalCalories = 0;
  let longestRunKm = 0;
  let longestCardioKm = 0;
  let longestSwimM = 0;
  let longestSessionMin = 0;
  const activeDates = new Set();

  for (const w of workouts) {
    const t = normalizeWorkoutType(w.type, "badminton");
    activeDates.add(w.workoutDate);
    totalMinutes += w.durationMin;
    totalCalories += w.calories;
    if (w.durationMin > longestSessionMin) longestSessionMin = w.durationMin;
    if ((t === "walk" || t === "incline") && w.distanceKm && w.distanceKm > longestRunKm) longestRunKm = w.distanceKm;
    if (["walk", "incline", "cycle"].includes(t) && w.distanceKm && w.distanceKm > longestCardioKm) longestCardioKm = w.distanceKm;
    if (t === "swim" && w.distanceKm) {
      const meters = Math.round(w.distanceKm * 1000);
      if (meters > longestSwimM) longestSwimM = meters;
    }
    if (w.workoutDate >= weekStartStr && w.workoutDate <= todayStr) {
      weekWorkouts += 1;
      weekMinutes += w.durationMin;
      weekCalories += w.calories;
      if (w.distanceKm && ["swim", "cycle", "walk", "incline"].includes(t)) {
        weekCardioKm += w.distanceKm;
      }
    }
  }

  // Current streak (graceful: today or yesterday counts; Rest Days act as Streak Protection Shield!)
  const yesterday = shiftIsoDate(todayStr, -1);
  let streak = 0;
  let cursor =
    activeDates.has(todayStr) || restSet.has(todayStr)
      ? todayStr
      : activeDates.has(yesterday) || restSet.has(yesterday)
        ? yesterday
        : "";
  let guard = 0;
  while (cursor && (activeDates.has(cursor) || restSet.has(cursor)) && guard < 400) {
    if (activeDates.has(cursor)) streak += 1;
    cursor = shiftIsoDate(cursor, -1);
    guard += 1;
  }

  // Best streak (with rest-day shield bridging)
  const combinedDates = [...new Set([...activeDates, ...restSet])].sort();
  let bestStreak = 0;
  let run = 0;
  for (let i = 0; i < combinedDates.length; i++) {
    const d = combinedDates[i];
    const contiguous = i > 0 && shiftIsoDate(combinedDates[i - 1], 1) === d;
    if (!contiguous) run = 0;
    if (activeDates.has(d)) run += 1;
    if (run > bestStreak) bestStreak = run;
  }

  // Challenge progress
  const chStart = goals.challengeStartDate || "";
  const chEnd = goals.challengeEndDate || "";
  const challengeSessions = workouts.filter(
    (w) => (!chStart || w.workoutDate >= chStart) && (!chEnd || w.workoutDate <= chEnd)
  ).length;

  const latest = workouts[0] || null;
  return {
    weekWorkouts,
    weekMinutes,
    weekCardioKm: Math.round(weekCardioKm * 100) / 100,
    weekCalories,
    totalWorkouts: workouts.length,
    totalMinutes,
    totalCalories,
    streak,
    bestStreak,
    longestRunKm: Math.round(longestRunKm * 100) / 100,
    longestCardioKm: Math.round(longestCardioKm * 100) / 100,
    longestSwimM,
    longestSessionMin,
    challengeSessions,
    isRestToday: restSet.has(todayStr),
    lastWorkoutDate: latest?.workoutDate || "",
    lastWorkoutType: latest?.type || "",
    lastWorkoutDuration: latest?.durationMin || 0
  };
}

function countCoWorkoutDaysWeek(himWorkouts, herWorkouts, weekStartStr, todayStr) {
  const himDates = new Set(
    himWorkouts.filter((w) => w.workoutDate >= weekStartStr && w.workoutDate <= todayStr).map((w) => w.workoutDate)
  );
  const herDates = new Set(
    herWorkouts.filter((w) => w.workoutDate >= weekStartStr && w.workoutDate <= todayStr).map((w) => w.workoutDate)
  );
  let count = 0;
  for (const d of himDates) {
    if (herDates.has(d)) count += 1;
  }
  return count;
}

/**
 * Ultra-lightweight Gym summary for the Cottage (/withnana/) side-door live status card.
 * Includes live unread chat badge, pending invites & partner live status with 0 extra RTTs!
 */
async function batchRead(db, stmts) {
  if (typeof db.batch === "function") return db.batch(stmts);
  return Promise.all(stmts.map((s) => s.all()));
}

function buildRestDaysMapFromRows(rows) {
  const out = { him: new Set(), her: new Set() };
  for (const r of rows || []) {
    if (r.owner_role === "him" || r.owner_role === "her") {
      out[r.owner_role].add(r.rest_date);
    }
  }
  return out;
}

function buildPartnerStatusesFromRows(rows, restMap, todayStr) {
  const nowIso = new Date().toISOString();
  const out = {
    him: hydratePartnerStatus(null, "him", nowIso, restMap.him.has(todayStr), [...restMap.him].slice(0, 30)),
    her: hydratePartnerStatus(null, "her", nowIso, restMap.her.has(todayStr), [...restMap.her].slice(0, 30))
  };
  for (const r of rows || []) {
    if (r.owner_role === "him" || r.owner_role === "her") {
      out[r.owner_role] = hydratePartnerStatus(r, r.owner_role, nowIso, restMap[r.owner_role].has(todayStr), [...restMap[r.owner_role]].slice(0, 30));
    }
  }
  return out;
}

export async function getGymSummaryForCottage(db, viewerRole = "him") {
  await ensureGymTables(db);
  const today = getBeijingToday();
  const weekStart = getBeijingWeekStart(today);
  const partnerRole = viewerRole === "her" ? "him" : "her";
  const restCutoff = shiftIsoDate(today, -90);
  const inviteCutoff = new Date(Date.now() - 14 * 86400 * 1000).toISOString();

  // Single D1 batch RPC on Cloudflare D1 (graceful parallel fallback in local SQLite test shim)
  const [wkRes, goalsRes, restRes, statusRes, unreadRes, inviteRes] = await batchRead(db, [
    db
      .prepare(
        `SELECT id, owner_role, workout_date, type, duration_min, distance_km, calories, created_at
         FROM gym_workouts
         ORDER BY workout_date DESC, created_at DESC
         LIMIT 120`
      ),
    db.prepare("SELECT * FROM gym_goals"),
    db.prepare("SELECT owner_role, rest_date FROM gym_rest_days WHERE rest_date >= ? ORDER BY rest_date DESC").bind(restCutoff),
    db.prepare("SELECT * FROM gym_partner_status"),
    db.prepare("SELECT COUNT(*) as cnt FROM gym_messages WHERE from_role = ? AND read_at = '' AND recalled = 0").bind(partnerRole),
    db.prepare(
      `SELECT * FROM gym_messages
       WHERE msg_type = 'invite' AND recalled = 0 AND created_at >= ?
       ORDER BY created_at DESC
       LIMIT 20`
    ).bind(inviteCutoff)
  ]);

  const restMap = buildRestDaysMapFromRows(restRes.results);
  const partnerStatuses = buildPartnerStatusesFromRows(statusRes.results, restMap, today);
  const unreadChatCount = Number(unreadRes.results?.[0]?.cnt || 0);
  const activeInvites = (inviteRes.results || [])
    .map(hydrateMessage)
    .filter((m) => m.payload?.status === "accepted" || m.payload?.status === "pending");

  const goalMap = { him: hydrateGoal(null, "him"), her: hydrateGoal(null, "her") };
  for (const r of goalsRes.results || []) {
    if (r.owner_role === "him" || r.owner_role === "her") {
      goalMap[r.owner_role] = hydrateGoal(r, r.owner_role);
    }
  }

  const all = (wkRes.results || []).map((r) => ({
    id: r.id || "",
    ownerRole: r.owner_role === "her" ? "her" : "him",
    workoutDate: r.workout_date,
    type: normalizeWorkoutType(r.type, "badminton"),
    durationMin: Number(r.duration_min) || 0,
    distanceKm: r.distance_km !== null && r.distance_km !== undefined ? Number(r.distance_km) : null,
    calories: Number(r.calories) || 0,
    createdAt: r.created_at || ""
  }));
  const himList = all.filter((w) => w.ownerRole === "him");
  const herList = all.filter((w) => w.ownerRole === "her");
  const himStats = computeRoleStats(himList, goalMap.him, today, weekStart, restMap.him);
  const herStats = computeRoleStats(herList, goalMap.her, today, weekStart, restMap.her);
  const coWorkoutDaysWeek = countCoWorkoutDaysWeek(himList, herList, weekStart, today);
  const pendingInviteCount = activeInvites.filter((inv) => inv.toRole === viewerRole && inv.payload?.status === "pending").length;
  const pSt = partnerStatuses[partnerRole];
  const pickLatest = (list) =>
    list[0]
      ? {
          id: list[0].id,
          type: list[0].type,
          label: WORKOUT_TYPE_LABELS[list[0].type] || "运动",
          durationMin: list[0].durationMin,
          distanceKm: list[0].distanceKm,
          workoutDate: list[0].workoutDate,
          createdAt: list[0].createdAt
        }
      : null;

  return {
    today,
    weekStart,
    him: {
      weekWorkouts: himStats.weekWorkouts,
      weeklyGoal: goalMap.him.weeklyWorkouts,
      weekMinutes: himStats.weekMinutes,
      streak: himStats.streak,
      isRestToday: himStats.isRestToday,
      lastWorkoutDate: himStats.lastWorkoutDate,
      lastWorkoutType: himStats.lastWorkoutType,
      lastWorkoutLabel: WORKOUT_TYPE_LABELS[himStats.lastWorkoutType] || "",
      latestWorkout: pickLatest(himList)
    },
    her: {
      weekWorkouts: herStats.weekWorkouts,
      weeklyGoal: goalMap.her.weeklyWorkouts,
      weekMinutes: herStats.weekMinutes,
      streak: herStats.streak,
      isRestToday: herStats.isRestToday,
      lastWorkoutDate: herStats.lastWorkoutDate,
      lastWorkoutType: herStats.lastWorkoutType,
      lastWorkoutLabel: WORKOUT_TYPE_LABELS[herStats.lastWorkoutType] || "",
      latestWorkout: pickLatest(herList)
    },
    coupleWeekWorkouts: himStats.weekWorkouts + herStats.weekWorkouts,
    coupleWeekMinutes: himStats.weekMinutes + herStats.weekMinutes,
    coWorkoutDaysWeek,
    unreadChatCount,
    pendingInviteCount,
    partnerStatus: pSt
      ? { statusEmoji: pSt.statusEmoji, statusText: pSt.statusText, isRestToday: pSt.isRestToday }
      : { statusEmoji: "", statusText: "", isRestToday: false }
  };
}

function estimateCalories(type, durationMin, intensity) {
  const base = KCAL_PER_MIN[type] || 6.5;
  const mul = INTENSITY_MUL[intensity] || 1.0;
  return Math.max(10, Math.round(base * durationMin * mul));
}

/* ==================== MAIN GYM ROUTER ==================== */
export async function handleGymRequest(request, env, subPath, method, ctx) {
  const {
    viewerRole,
    isOwner,
    auth,
    profileRow,
    renewedCookie,
    securityMeta,
    readJsonBody,
    jsonResponse,
    securityHeaders,
    rewardCottage,
    scheduleBackground
  } = ctx;
  const scheduleBg = typeof scheduleBackground === "function" ? scheduleBackground : () => {};
  const secHdrs = typeof securityHeaders === "function" ? securityHeaders : (h) => h;

  await ensureGymTables(env.DB);
  const gymPath = subPath.slice("/gym".length) || "/";
  const partnerRole = viewerRole === "him" ? "her" : "him";
  const himName = profileRow?.him_name || "振国";
  const herName = profileRow?.her_name || "娜娜";
  const actorName = viewerRole === "him" ? himName : herName;

  /* -------------------- 1. 1-RTT SINGLE-BATCH BOOTSTRAP (11 SELECTs -> 1 D1 RPC!) -------------------- */
  if (gymPath === "/bootstrap" && method === "GET") {
    const today = getBeijingToday();
    const weekStart = getBeijingWeekStart(today);
    const restCutoff = shiftIsoDate(today, -90);
    const inviteCutoff = new Date(Date.now() - 14 * 86400 * 1000).toISOString();

    const [
      workoutsRes,
      photosRes,
      metricsRes,
      goalsRes,
      cheersRes,
      msgsRes,
      restRes,
      unreadRes,
      couponsRes,
      invitesRes,
      statusRes
    ] = await batchRead(env.DB, [
      env.DB
        .prepare(
          `SELECT * FROM gym_workouts
           ORDER BY workout_date DESC, created_at DESC
           LIMIT ?`
        )
        .bind(GYM_CONSTRAINTS.MAX_WORKOUTS_BOOT),
      // STRICT PRIVACY INVARIANT: Partner NEVER receives private physique photos or metadata!
      env.DB
        .prepare(
          `SELECT id, owner_role, taken_date, pose, visibility,
                  (CASE WHEN LENGTH(thumb_data) > 0 THEN 1 ELSE 0 END) AS has_thumb,
                  width, height, weight_kg, body_fat_pct, waist_cm, note,
                  cheered_by_partner, cheer_note, created_at, updated_at
           FROM gym_photos
           WHERE owner_role = ? OR visibility = 'shared'
           ORDER BY taken_date DESC, created_at DESC
           LIMIT ?`
        )
        .bind(viewerRole, GYM_CONSTRAINTS.MAX_PHOTOS_BOOT),
      env.DB
        .prepare(
          `SELECT * FROM gym_body_metrics
           ORDER BY log_date DESC, created_at DESC
           LIMIT ?`
        )
        .bind(GYM_CONSTRAINTS.MAX_METRICS_BOOT),
      env.DB.prepare("SELECT * FROM gym_goals"),
      env.DB
        .prepare(
          `SELECT * FROM gym_cheers
           ORDER BY created_at DESC
           LIMIT ?`
        )
        .bind(GYM_CONSTRAINTS.MAX_CHEERS_BOOT),
      env.DB
        .prepare(
          `SELECT * FROM gym_messages
           ORDER BY created_at DESC
           LIMIT ?`
        )
        .bind(GYM_CONSTRAINTS.MAX_CHAT_MESSAGES_BOOT),
      env.DB
        .prepare("SELECT owner_role, rest_date FROM gym_rest_days WHERE rest_date >= ? ORDER BY rest_date DESC")
        .bind(restCutoff),
      env.DB
        .prepare("SELECT COUNT(*) as cnt FROM gym_messages WHERE from_role = ? AND read_at = '' AND recalled = 0")
        .bind(partnerRole),
      env.DB.prepare("SELECT * FROM gym_messages WHERE msg_type = 'coupon' AND recalled = 0 ORDER BY created_at DESC LIMIT 40"),
      env.DB
        .prepare(
          `SELECT * FROM gym_messages
           WHERE msg_type = 'invite' AND recalled = 0 AND created_at >= ?
           ORDER BY created_at DESC
           LIMIT 20`
        )
        .bind(inviteCutoff),
      env.DB.prepare("SELECT * FROM gym_partner_status")
    ]);

    const restMap = buildRestDaysMapFromRows(restRes.results);
    const unreadChatCount = Number(unreadRes.results?.[0]?.cnt || 0);
    const coupons = (couponsRes.results || []).map(hydrateMessage);
    const activeInvites = (invitesRes.results || [])
      .map(hydrateMessage)
      .filter((m) => m.payload?.status === "accepted" || m.payload?.status === "pending");
    const partnerStatuses = buildPartnerStatusesFromRows(statusRes.results, restMap, today);

    const goals = {
      him: hydrateGoal(null, "him"),
      her: hydrateGoal(null, "her")
    };
    for (const r of goalsRes.results || []) {
      if (r.owner_role === "him" || r.owner_role === "her") {
        goals[r.owner_role] = hydrateGoal(r, r.owner_role);
      }
    }

    const workouts = (workoutsRes.results || []).map(hydrateWorkout);
    const photos = (photosRes.results || []).map((r) => hydratePhoto(r, false));
    const metrics = (metricsRes.results || []).map(hydrateMetric);
    const cheers = (cheersRes.results || []).map(hydrateCheer);
    const messages = (msgsRes.results || []).map(hydrateMessage).reverse();

    const himWorkouts = workouts.filter((w) => w.ownerRole === "him");
    const herWorkouts = workouts.filter((w) => w.ownerRole === "her");
    const summary = {
      today,
      weekStart,
      coWorkoutDaysWeek: countCoWorkoutDaysWeek(himWorkouts, herWorkouts, weekStart, today),
      him: computeRoleStats(himWorkouts, goals.him, today, weekStart, restMap.him),
      her: computeRoleStats(herWorkouts, goals.her, today, weekStart, restMap.her)
    };

    return jsonResponse(
      {
        ok: true,
        authenticated: true,
        serverTime: new Date().toISOString(),
        viewer: {
          role: viewerRole,
          isOwner,
          authVia: auth.authVia || "token",
          hasJournalSso: Boolean(auth.hasJournalSso),
          sessionDays: securityMeta?.sessionDays || 30,
          currentSessionId: securityMeta?.currentSessionId || "",
          myPasskeyCount: Number(securityMeta?.myPasskeyCount || 0),
          totalPasskeys: Number(securityMeta?.totalPasskeys || 0),
          pinPublicDisabled: Boolean(securityMeta?.pinPublicDisabled),
          name: actorName
        },
        names: { him: himName, her: herName },
        today,
        weekStart,
        workouts,
        photos,
        metrics,
        goals,
        cheers,
        messages,
        coupons,
        activeInvites,
        restDays: { him: [...restMap.him], her: [...restMap.her] },
        partnerStatuses,
        unreadChatCount,
        summary
      },
      200,
      renewedCookie ? { "Set-Cookie": renewedCookie } : {}
    );
  }

  /* -------------------- 2. WORKOUT CHECK-IN CRUD + PARTNER CHEER -------------------- */
  if (gymPath === "/workouts" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const type = normalizeWorkoutType(d.type, "badminton");
    const workoutDate = cleanDate(d.workoutDate) || getBeijingToday();
    const durationMin = Math.max(1, Math.min(GYM_CONSTRAINTS.MAX_DURATION_MIN, Math.round(Number(d.durationMin) || 30)));
    const distanceKm = parseOptionalNumber(d.distanceKm, 0.01, GYM_CONSTRAINTS.MAX_DISTANCE_KM, 2);
    const intensity = GYM_CONSTRAINTS.INTENSITY_LEVELS.includes(d.intensity) ? d.intensity : "moderate";
    const rawCal = parseOptionalNumber(d.calories, 1, 5000, 0);
    const calories = rawCal !== null ? rawCal : estimateCalories(type, durationMin, intensity);
    const title = cleanStr(d.title || "", 60);
    const note = cleanStr(d.note || "", 400);
    const location = cleanStr(d.location || "", 48);
    const inviteMessageId = cleanStr(d.inviteMessageId || "", 60);
    const now = new Date().toISOString();
    const id = genId("wk");

    await env.DB
      .prepare(
        `INSERT INTO gym_workouts
         (id, owner_role, workout_date, type, duration_min, distance_km, calories, intensity, title, note, location, joined_from_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)`
      )
      .bind(id, viewerRole, workoutDate, type, durationMin, distanceKm, calories, intensity, title, note, location, now, now)
      .run();

    // Check same-day co-workout resonance!
    const partnerSameDay = await env.DB
      .prepare("SELECT id FROM gym_workouts WHERE owner_role = ? AND workout_date = ? LIMIT 1")
      .bind(partnerRole, workoutDate)
      .first();
    const coWorkoutTriggered = Boolean(partnerSameDay?.id);
    const label = WORKOUT_TYPE_LABELS[type] || "运动";

    // Auto-notify Cottage Chat on today's workout (with 10-min anti-spam dedup)
    if (d.shareToChat !== false && workoutDate === getBeijingToday()) {
      const sportTitle = title || label;
      await pushGymChatEvent(env.DB, {
        fromRole: viewerRole,
        msgType: "cottage_event",
        textContent: `⚡ ${actorName}完成了 ${durationMin} 分钟${sportTitle}`,
        payload: {
          eventKind: "gym_workout",
          targetId: id,
          emoji: type === "posture" ? "🧘‍♀️" : type === "badminton" ? "🏸" : type === "swim" ? "🏊" : "🔥",
          title: `${actorName}完成了 ${durationMin} 分钟「${sportTitle}」`,
          subtitle: note ? `“${note.slice(0, 80)}”` : `${distanceKm ? `${distanceKm}km · ` : ""}消耗约 ${calories} kcal · 快给 TA 递冰水夸夸 🧊`
        },
        dedupKey: `wk_push_${viewerRole}`,
        dedupWindowMs: 10 * 60 * 1000
      });
    }
    if (coWorkoutTriggered) {
      await maybeTriggerDualWorkoutPetCameo(env.DB, workoutDate, viewerRole);
    }
    await maybeTriggerWeeklyGoalCard(env.DB, viewerRole, actorName, workoutDate);

    // Auto-complete linked couple invite card if user checked in via an accepted invite!
    let completedInvite = null;
    if (inviteMessageId) {
      const invRow = await env.DB.prepare("SELECT * FROM gym_messages WHERE id = ? AND msg_type = 'invite' AND recalled = 0").bind(inviteMessageId).first();
      if (invRow) {
        const invPayload = safeJsonParse(invRow.payload_json, {});
        invPayload.status = "completed";
        invPayload.completedAt = now;
        invPayload.completedBy = viewerRole;
        await env.DB
          .prepare("UPDATE gym_messages SET payload_json = ?, updated_at = ? WHERE id = ?")
          .bind(JSON.stringify(invPayload), now, inviteMessageId)
          .run();
        const updInv = await env.DB.prepare("SELECT * FROM gym_messages WHERE id = ?").bind(inviteMessageId).first();
        completedInvite = updInv ? hydrateMessage(updInv) : null;
      }
    }

    // Gently reward Cottage warmth & pet diary (Double resonance warmth when both trained today!)
    if (typeof rewardCottage === "function") {
      const distTxt = distanceKm ? (type === "swim" ? ` · ${Math.round(distanceKm * 1000)}m` : ` · ${distanceKm}km`) : "";
      const partnerNm = partnerRole === "her" ? herName : himName;
      await rewardCottage(env.DB, {
        actor: viewerRole,
        warmthDelta: coWorkoutTriggered ? 25 : 10,
        plantDelta: coWorkoutTriggered ? 10 : 5,
        actionType: "gym",
        logMessage: coWorkoutTriggered
          ? `${actorName}完成了 ${durationMin} 分钟${label}${distTxt}，和${partnerNm}同日默契流汗，暖居亮起双倍暖光 ✦`
          : `${actorName}在栖光运动间完成了 ${durationMin} 分钟${label}${distTxt}，回来时眼里满是元气 ✦`
      }).catch(() => {});
    }

    // Owner-only silent sync to Warm Study Sanctuary's exercise habit (strict zero-privilege escalation for partner!)
    const studyHabitSynced = viewerRole === "him" ? await autoCheckStudyExerciseHabit(env.DB, workoutDate, label, durationMin) : false;

    const row = await env.DB.prepare("SELECT * FROM gym_workouts WHERE id = ?").bind(id).first();
    scheduleBg(mirrorGymRecordsToDrive(env, "workouts"));
    return jsonResponse({ ok: true, workout: hydrateWorkout(row), coWorkoutTriggered, studyHabitSynced, completedInvite }, 201);
  }

  // 1-Tap Co-Workout Join ("🤝 我也一起练了") — zero-form clone of partner's workout + chat celebration + double warmth
  const wkJoinMatch = gymPath.match(/^\/workouts\/([^/]+)\/join$/);
  if (wkJoinMatch && method === "POST") {
    let sourceId;
    try {
      sourceId = decodeURIComponent(wkJoinMatch[1]);
    } catch {
      return jsonResponse({ error: "无效的训练记录 ID" }, 400);
    }
    const src = await env.DB.prepare("SELECT * FROM gym_workouts WHERE id = ?").bind(sourceId).first();
    if (!src) return jsonResponse({ error: "对应的训练记录不存在" }, 404);
    if (src.owner_role === viewerRole) {
      return jsonResponse({ error: "这条已经是你的打卡记录啦 ✦" }, 400);
    }

    // Idempotency guard: avoid accidental double-tap duplicates
    const existingJoin = await env.DB
      .prepare("SELECT * FROM gym_workouts WHERE owner_role = ? AND joined_from_id = ? LIMIT 1")
      .bind(viewerRole, sourceId)
      .first();
    if (existingJoin) {
      return jsonResponse({ ok: true, alreadyJoined: true, workout: hydrateWorkout(existingJoin) }, 200);
    }

    const type = normalizeWorkoutType(src.type, "badminton");
    const label = WORKOUT_TYPE_LABELS[type] || "运动";
    const partnerNm = partnerRole === "her" ? herName : himName;
    const now = new Date().toISOString();
    const newId = genId("wk");
    const joinNote = `与${partnerNm}一起合练 ✦`;

    await env.DB
      .prepare(
        `INSERT INTO gym_workouts
         (id, owner_role, workout_date, type, duration_min, distance_km, calories, intensity, title, note, location, joined_from_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        newId,
        viewerRole,
        src.workout_date,
        type,
        src.duration_min,
        src.distance_km,
        src.calories,
        src.intensity,
        src.title || label,
        joinNote,
        src.location || "",
        sourceId,
        now,
        now
      )
      .run();

    // Post celebratory co-workout badge card in 「陪练」 chat
    const msgId = genId("gms");
    const msgPayload = {
      workoutId: newId,
      ownerRole: viewerRole,
      type,
      sportLabel: label,
      title: `🤝 双人合练 · ${src.title || label}`,
      durationMin: Number(src.duration_min) || 30,
      distanceKm: src.distance_km !== null && src.distance_km !== undefined ? Number(src.distance_km) : null,
      calories: Number(src.calories) || 0,
      intensity: src.intensity || "moderate",
      workoutDate: src.workout_date,
      location: src.location || "",
      note: `${actorName} & ${partnerNm} 今日并肩挥汗达成 ✦`,
      isCoWorkout: true,
      reactions: {}
    };
    await env.DB
      .prepare(
        `INSERT INTO gym_messages
         (id, from_role, to_role, msg_type, text_content, payload_json, reply_to_id, read_at, recalled, created_at, updated_at)
         VALUES (?, ?, ?, 'workout_card', ?, ?, '', '', 0, ?, ?)`
      )
      .bind(msgId, viewerRole, partnerRole, `🤝 和${partnerNm}合练达成 · ${src.title || label} ${src.duration_min}分钟`, JSON.stringify(msgPayload), now, now)
      .run();

    // Double Cottage warmth & Study habit auto-check for owner
    if (typeof rewardCottage === "function") {
      await rewardCottage(env.DB, {
        actor: viewerRole,
        warmthDelta: 25,
        plantDelta: 10,
        actionType: "gym",
        logMessage: `${actorName}与${partnerNm}今天一起合练了 ${src.duration_min} 分钟${label}，暖居亮起双倍暖光 ✦`
      }).catch(() => {});
    }
    const studyHabitSynced = viewerRole === "him" ? await autoCheckStudyExerciseHabit(env.DB, src.workout_date, label, Number(src.duration_min) || 30) : false;

    const [wkRow, msgRow] = await Promise.all([
      env.DB.prepare("SELECT * FROM gym_workouts WHERE id = ?").bind(newId).first(),
      env.DB.prepare("SELECT * FROM gym_messages WHERE id = ?").bind(msgId).first()
    ]);
    scheduleBg(Promise.all([mirrorGymRecordsToDrive(env, "workouts"), mirrorGymRecordsToDrive(env, "chat")]));
    return jsonResponse(
      {
        ok: true,
        coWorkoutTriggered: true,
        studyHabitSynced,
        workout: hydrateWorkout(wkRow),
        message: msgRow ? hydrateMessage(msgRow) : null,
        serverTime: now
      },
      201
    );
  }

  const wkMatch = gymPath.match(/^\/workouts\/([^/]+)$/);
  if (wkMatch && (method === "PUT" || method === "DELETE")) {
    let id;
    try {
      id = decodeURIComponent(wkMatch[1]);
    } catch {
      return jsonResponse({ error: "无效的训练记录 ID" }, 400);
    }
    const cur = await env.DB.prepare("SELECT * FROM gym_workouts WHERE id = ?").bind(id).first();
    if (!cur) return jsonResponse({ error: "训练记录不存在" }, 404);
    if (cur.owner_role !== viewerRole) {
      return jsonResponse({ error: "只能编辑或删除自己的训练打卡记录" }, 403);
    }
    if (method === "DELETE") {
      await env.DB.prepare("DELETE FROM gym_workouts WHERE id = ?").bind(id).run();
      scheduleBg(mirrorGymRecordsToDrive(env, "workouts"));
      return jsonResponse({ ok: true, deletedId: id });
    }
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const type = d.type !== undefined ? normalizeWorkoutType(d.type, normalizeWorkoutType(cur.type, "badminton")) : normalizeWorkoutType(cur.type, "badminton");
    const workoutDate = d.workoutDate !== undefined ? cleanDate(d.workoutDate) || cur.workout_date : cur.workout_date;
    const durationMin =
      d.durationMin !== undefined
        ? Math.max(1, Math.min(GYM_CONSTRAINTS.MAX_DURATION_MIN, Math.round(Number(d.durationMin) || cur.duration_min)))
        : cur.duration_min;
    const distanceKm =
      d.distanceKm !== undefined ? parseOptionalNumber(d.distanceKm, 0.01, GYM_CONSTRAINTS.MAX_DISTANCE_KM, 2) : cur.distance_km;
    const intensity =
      d.intensity !== undefined && GYM_CONSTRAINTS.INTENSITY_LEVELS.includes(d.intensity) ? d.intensity : cur.intensity;
    const calories =
      d.calories !== undefined
        ? parseOptionalNumber(d.calories, 1, 5000, 0) ?? estimateCalories(type, durationMin, intensity)
        : estimateCalories(type, durationMin, intensity);
    const title = d.title !== undefined ? cleanStr(d.title, 60) : cur.title;
    const note = d.note !== undefined ? cleanStr(d.note, 400) : cur.note;
    const location = d.location !== undefined ? cleanStr(d.location, 48) : cur.location;
    const now = new Date().toISOString();

    await env.DB
      .prepare(
        `UPDATE gym_workouts
         SET workout_date = ?, type = ?, duration_min = ?, distance_km = ?, calories = ?, intensity = ?,
             title = ?, note = ?, location = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(workoutDate, type, durationMin, distanceKm, calories, intensity, title, note, location, now, id)
      .run();

    const updated = await env.DB.prepare("SELECT * FROM gym_workouts WHERE id = ?").bind(id).first();
    scheduleBg(mirrorGymRecordsToDrive(env, "workouts"));
    return jsonResponse({ ok: true, workout: hydrateWorkout(updated) });
  }

  const wkCheerMatch = gymPath.match(/^\/workouts\/([^/]+)\/cheer$/);
  if (wkCheerMatch && method === "POST") {
    let id;
    try {
      id = decodeURIComponent(wkCheerMatch[1]);
    } catch {
      return jsonResponse({ error: "无效的训练记录 ID" }, 400);
    }
    const cur = await env.DB.prepare("SELECT * FROM gym_workouts WHERE id = ?").bind(id).first();
    if (!cur) return jsonResponse({ error: "训练记录不存在" }, 404);
    if (cur.owner_role === viewerRole) {
      return jsonResponse({ error: "留给另一半为你点赞加油吧 ✦" }, 400);
    }
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const cheerNote = cleanStr(parsed.data?.cheerNote || "", 80);
    const nextCheered = parsed.data?.cheered !== undefined ? (parsed.data.cheered ? 1 : 0) : cur.cheered_by_partner ? 0 : 1;
    const now = new Date().toISOString();

    await env.DB
      .prepare(
        `UPDATE gym_workouts
         SET cheered_by_partner = ?, cheer_note = ?, cheered_at = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(nextCheered, nextCheered ? cheerNote || cur.cheer_note || "超自律，给你鼓掌！" : "", nextCheered ? now : "", now, id)
      .run();

    const updated = await env.DB.prepare("SELECT * FROM gym_workouts WHERE id = ?").bind(id).first();
    scheduleBg(mirrorGymRecordsToDrive(env, "workouts"));
    return jsonResponse({ ok: true, workout: hydrateWorkout(updated) });
  }

  /* -------------------- 3. PHYSIQUE PROGRESS PHOTOS TIMELINE (PRIVACY-ENFORCED) -------------------- */
  if (gymPath === "/photos" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const imageData = sanitizeImageDataUrl(d.imageData, GYM_CONSTRAINTS.MAX_IMAGE_CHARS);
    if (!imageData) {
      return jsonResponse({ error: "请上传有效的 WebP / JPEG / PNG 体态照片（压缩后不超过 800 KB）" }, 400);
    }
    const thumbData = sanitizeImageDataUrl(d.thumbData, GYM_CONSTRAINTS.MAX_THUMB_CHARS) || imageData.slice(0, GYM_CONSTRAINTS.MAX_THUMB_CHARS);
    const takenDate = cleanDate(d.takenDate) || getBeijingToday();
    const pose = GYM_CONSTRAINTS.POSE_TYPES.includes(d.pose) ? d.pose : "front";
    const visibility = d.visibility === "shared" ? "shared" : "private";
    const width = Math.max(0, Math.min(4000, Math.round(Number(d.width) || 0)));
    const height = Math.max(0, Math.min(4000, Math.round(Number(d.height) || 0)));
    const weightKg = parseOptionalNumber(d.weightKg, 25, 250, 1);
    const bodyFatPct = parseOptionalNumber(d.bodyFatPct, 3, 60, 1);
    const waistCm = parseOptionalNumber(d.waistCm, 40, 180, 1);
    const note = cleanStr(d.note || "", 260);
    const now = new Date().toISOString();
    const id = genId("gph");

    await env.DB
      .prepare(
        `INSERT INTO gym_photos
         (id, owner_role, taken_date, pose, visibility, image_data, thumb_data, width, height,
          weight_kg, body_fat_pct, waist_cm, note, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(id, viewerRole, takenDate, pose, visibility, imageData, thumbData, width, height, weightKg, bodyFatPct, waistCm, note, now, now)
      .run();

    // Auto-record body metrics curve point if user provided weight / bodyFat / waist on this photo
    let syncedMetric = null;
    if (weightKg !== null || bodyFatPct !== null || waistCm !== null) {
      const existingMetric = await env.DB
        .prepare("SELECT * FROM gym_body_metrics WHERE owner_role = ? AND log_date = ? ORDER BY created_at DESC LIMIT 1")
        .bind(viewerRole, takenDate)
        .first();
      if (existingMetric) {
        await env.DB
          .prepare(
            `UPDATE gym_body_metrics
             SET weight_kg = COALESCE(?, weight_kg),
                 body_fat_pct = COALESCE(?, body_fat_pct),
                 waist_cm = COALESCE(?, waist_cm),
                 updated_at = ?
             WHERE id = ?`
          )
          .bind(weightKg, bodyFatPct, waistCm, now, existingMetric.id)
          .run();
        const mRow = await env.DB.prepare("SELECT * FROM gym_body_metrics WHERE id = ?").bind(existingMetric.id).first();
        syncedMetric = hydrateMetric(mRow);
      } else {
        const mId = genId("gm");
        await env.DB
          .prepare(
            `INSERT INTO gym_body_metrics (id, owner_role, log_date, weight_kg, body_fat_pct, waist_cm, note, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(mId, viewerRole, takenDate, weightKg, bodyFatPct, waistCm, note ? `体态留影同步 · ${note.slice(0, 60)}` : "体态留影同步", now, now)
          .run();
        const mRow = await env.DB.prepare("SELECT * FROM gym_body_metrics WHERE id = ?").bind(mId).first();
        syncedMetric = hydrateMetric(mRow);
      }
    }

    const row = await env.DB
      .prepare(
        `SELECT id, owner_role, taken_date, pose, visibility, thumb_data, width, height,
                weight_kg, body_fat_pct, waist_cm, note, cheered_by_partner, cheer_note,
                created_at, updated_at
         FROM gym_photos WHERE id = ?`
      )
      .bind(id)
      .first();
    // Auto-mirror genuine full-res physique photo (+ optional metric) to owner's Google Drive for BOTH him & her!
    scheduleBg(
      mirrorGymPhotoToDrive(env, {
        ...(row || {}),
        id,
        owner_role: viewerRole,
        taken_date: takenDate,
        pose,
        visibility,
        image_data: imageData,
        thumb_data: thumbData,
        created_at: now,
        updated_at: now
      }).then(() => (syncedMetric ? mirrorGymRecordsToDrive(env, "metrics") : null))
    );
    // Never echo full imageData back on POST
    return jsonResponse({ ok: true, photo: hydratePhoto(row, false), metric: syncedMetric }, 201);
  }

  // Ultra-fast immutable binary thumbnail & full-media streaming endpoints (strict privacy check!)
  const photoBinMatch = gymPath.match(/^\/photos\/([^/]+)\/(thumb|media)$/);
  if (photoBinMatch && method === "GET") {
    let id;
    try {
      id = decodeURIComponent(photoBinMatch[1]);
    } catch {
      return jsonResponse({ error: "无效的照片 ID" }, 400);
    }
    const kind = photoBinMatch[2];
    const col = kind === "media" ? "image_data, thumb_data" : "thumb_data";
    const cur = await env.DB
      .prepare(`SELECT id, owner_role, visibility, ${col}, updated_at, created_at FROM gym_photos WHERE id = ?`)
      .bind(id)
      .first();
    if (!cur) return jsonResponse({ error: "体态照片不存在" }, 404);
    if (cur.owner_role !== viewerRole && cur.visibility !== "shared") {
      return jsonResponse({ error: "该体态照片已设为仅本人可见" }, 403);
    }
    const etag = `"gym-${kind}-${cur.id}-${cur.updated_at || cur.created_at || "1"}"`;
    if (request.headers.get("if-none-match") === etag) {
      return new Response(null, {
        status: 304,
        headers: secHdrs({ ETag: etag, "Cache-Control": "private, max-age=31536000, immutable", Vary: "Cookie" })
      });
    }
    let bin = parseDataUrlToBinary(kind === "media" ? cur.image_data || cur.thumb_data : cur.thumb_data);
    if (!bin && kind === "media") {
      bin = await readDriveEntityBinary(env, `gym_photo:${cur.id}`);
    }
    if (!bin) return jsonResponse({ error: "图片数据不可用" }, 404);
    return new Response(bin.bytes, {
      status: 200,
      headers: secHdrs({
        "Content-Type": bin.mimeType,
        ETag: etag,
        "Cache-Control": "private, max-age=31536000, immutable",
        Vary: "Cookie"
      })
    });
  }

  if (gymPath === "/photos/visibility-all" && method === "PUT") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const nextVis = parsed.data?.visibility === "shared" ? "shared" : "private";
    const now = new Date().toISOString();
    const res = await env.DB
      .prepare("UPDATE gym_photos SET visibility = ?, updated_at = ? WHERE owner_role = ? AND visibility != ?")
      .bind(nextVis, now, viewerRole, nextVis)
      .run();
    const updatedCount = Number(res?.meta?.changes || 0);
    return jsonResponse({ ok: true, visibility: nextVis, updatedCount });
  }

  const photoMatch = gymPath.match(/^\/photos\/([^/]+)$/);
  if (photoMatch && (method === "GET" || method === "PUT" || method === "DELETE")) {
    let id;
    try {
      id = decodeURIComponent(photoMatch[1]);
    } catch {
      return jsonResponse({ error: "无效的照片 ID" }, 400);
    }
    const cur = await env.DB.prepare("SELECT * FROM gym_photos WHERE id = ?").bind(id).first();
    if (!cur) return jsonResponse({ error: "体态照片不存在" }, 404);

    if (method === "GET") {
      // STRICT PRIVACY INVARIANT: Partner CANNOT fetch full-res private photos
      if (cur.owner_role !== viewerRole && cur.visibility !== "shared") {
        return jsonResponse({ error: "该体态照片已设为仅本人可见" }, 403);
      }
      const etag = `"gym-photo-${cur.id}-${cur.updated_at || cur.created_at || "1"}"`;
      if (request.headers.get("if-none-match") === etag) {
        return new Response(null, {
          status: 304,
          headers: secHdrs({ ETag: etag, "Cache-Control": "private, max-age=86400", Vary: "Cookie" })
        });
      }
      if (!cur.image_data || cur.image_data === "__gdrive__") {
        const driveUrl = await readDriveEntityDataUrl(env, `gym_photo:${cur.id}`);
        if (driveUrl) cur.image_data = driveUrl;
      }
      return jsonResponse(
        { ok: true, photo: hydratePhoto(cur, true) },
        200,
        { ETag: etag, "Cache-Control": "private, max-age=86400", Vary: "Cookie" }
      );
    }

    if (cur.owner_role !== viewerRole) {
      return jsonResponse({ error: "只能修改或删除自己上传的体态照片" }, 403);
    }
    if (method === "DELETE") {
      await env.DB.prepare("DELETE FROM gym_photos WHERE id = ?").bind(id).run();
      scheduleBg(trashDriveEntity(env, `gym_photo:${id}`).then(() => mirrorGymRecordsToDrive(env, "physique-index")));
      return jsonResponse({ ok: true, deletedId: id });
    }

    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const takenDate = d.takenDate !== undefined ? cleanDate(d.takenDate) || cur.taken_date : cur.taken_date;
    const pose = d.pose !== undefined && GYM_CONSTRAINTS.POSE_TYPES.includes(d.pose) ? d.pose : cur.pose;
    const visibility = d.visibility !== undefined ? (d.visibility === "shared" ? "shared" : "private") : cur.visibility;
    const weightKg = d.weightKg !== undefined ? parseOptionalNumber(d.weightKg, 25, 250, 1) : cur.weight_kg;
    const bodyFatPct = d.bodyFatPct !== undefined ? parseOptionalNumber(d.bodyFatPct, 3, 60, 1) : cur.body_fat_pct;
    const waistCm = d.waistCm !== undefined ? parseOptionalNumber(d.waistCm, 40, 180, 1) : cur.waist_cm;
    const note = d.note !== undefined ? cleanStr(d.note, 260) : cur.note;
    const now = new Date().toISOString();

    await env.DB
      .prepare(
        `UPDATE gym_photos
         SET taken_date = ?, pose = ?, visibility = ?, weight_kg = ?, body_fat_pct = ?, waist_cm = ?, note = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(takenDate, pose, visibility, weightKg, bodyFatPct, waistCm, note, now, id)
      .run();

    const updated = await env.DB
      .prepare(
        `SELECT id, owner_role, taken_date, pose, visibility, thumb_data, width, height,
                weight_kg, body_fat_pct, waist_cm, note, cheered_by_partner, cheer_note,
                created_at, updated_at
         FROM gym_photos WHERE id = ?`
      )
      .bind(id)
      .first();
    scheduleBg(mirrorGymRecordsToDrive(env, "physique-index"));
    return jsonResponse({ ok: true, photo: hydratePhoto(updated, false) });
  }

  const photoCheerMatch = gymPath.match(/^\/photos\/([^/]+)\/cheer$/);
  if (photoCheerMatch && method === "POST") {
    let id;
    try {
      id = decodeURIComponent(photoCheerMatch[1]);
    } catch {
      return jsonResponse({ error: "无效的照片 ID" }, 400);
    }
    const cur = await env.DB.prepare("SELECT * FROM gym_photos WHERE id = ?").bind(id).first();
    if (!cur) return jsonResponse({ error: "体态照片不存在" }, 404);
    if (cur.owner_role === viewerRole) {
      return jsonResponse({ error: "留给另一半为你点赞鼓励吧 ✦" }, 400);
    }
    if (cur.visibility !== "shared") {
      return jsonResponse({ error: "该照片未对伴侣开放" }, 403);
    }
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const cheerNote = cleanStr(parsed.data?.cheerNote || "", 80);
    const nextCheered = parsed.data?.cheered !== undefined ? (parsed.data.cheered ? 1 : 0) : cur.cheered_by_partner ? 0 : 1;
    const now = new Date().toISOString();

    await env.DB
      .prepare("UPDATE gym_photos SET cheered_by_partner = ?, cheer_note = ?, updated_at = ? WHERE id = ?")
      .bind(nextCheered, nextCheered ? cheerNote || cur.cheer_note || "变化肉眼可见，太厉害啦！" : "", now, id)
      .run();

    const updated = await env.DB
      .prepare(
        `SELECT id, owner_role, taken_date, pose, visibility, thumb_data, width, height,
                weight_kg, body_fat_pct, waist_cm, note, cheered_by_partner, cheer_note,
                created_at, updated_at
         FROM gym_photos WHERE id = ?`
      )
      .bind(id)
      .first();
    scheduleBg(mirrorGymRecordsToDrive(env, "physique-index"));
    return jsonResponse({ ok: true, photo: hydratePhoto(updated, false) });
  }

  /* -------------------- 4. BODY METRICS (WEIGHT / BODY FAT / WAIST) -------------------- */
  if (gymPath === "/metrics" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const logDate = cleanDate(d.logDate) || getBeijingToday();
    const weightKg = parseOptionalNumber(d.weightKg, 25, 250, 1);
    const bodyFatPct = parseOptionalNumber(d.bodyFatPct, 3, 60, 1);
    const waistCm = parseOptionalNumber(d.waistCm, 40, 180, 1);
    if (weightKg === null && bodyFatPct === null && waistCm === null) {
      return jsonResponse({ error: "请至少填写体重、体脂率或腰围中的一项" }, 400);
    }
    const note = cleanStr(d.note || "", 160);
    const now = new Date().toISOString();

    const existing = await env.DB
      .prepare("SELECT * FROM gym_body_metrics WHERE owner_role = ? AND log_date = ? ORDER BY created_at DESC LIMIT 1")
      .bind(viewerRole, logDate)
      .first();

    let id;
    if (existing) {
      id = existing.id;
      await env.DB
        .prepare(
          `UPDATE gym_body_metrics
           SET weight_kg = ?, body_fat_pct = ?, waist_cm = ?, note = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(
          weightKg !== null ? weightKg : existing.weight_kg,
          bodyFatPct !== null ? bodyFatPct : existing.body_fat_pct,
          waistCm !== null ? waistCm : existing.waist_cm,
          note || existing.note,
          now,
          id
        )
        .run();
    } else {
      id = genId("gm");
      await env.DB
        .prepare(
          `INSERT INTO gym_body_metrics (id, owner_role, log_date, weight_kg, body_fat_pct, waist_cm, note, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(id, viewerRole, logDate, weightKg, bodyFatPct, waistCm, note, now, now)
        .run();
    }

    const row = await env.DB.prepare("SELECT * FROM gym_body_metrics WHERE id = ?").bind(id).first();
    scheduleBg(mirrorGymRecordsToDrive(env, "metrics"));
    return jsonResponse({ ok: true, metric: hydrateMetric(row) }, existing ? 200 : 201);
  }

  const metricMatch = gymPath.match(/^\/metrics\/([^/]+)$/);
  if (metricMatch && method === "DELETE") {
    let id;
    try {
      id = decodeURIComponent(metricMatch[1]);
    } catch {
      return jsonResponse({ error: "无效的记录 ID" }, 400);
    }
    const cur = await env.DB.prepare("SELECT * FROM gym_body_metrics WHERE id = ?").bind(id).first();
    if (!cur) return jsonResponse({ error: "身体指标记录不存在" }, 404);
    if (cur.owner_role !== viewerRole) {
      return jsonResponse({ error: "只能删除自己的身体指标记录" }, 403);
    }
    await env.DB.prepare("DELETE FROM gym_body_metrics WHERE id = ?").bind(id).run();
    scheduleBg(mirrorGymRecordsToDrive(env, "metrics"));
    return jsonResponse({ ok: true, deletedId: id });
  }

  /* -------------------- 5. PERSONAL GOALS & MILESTONES -------------------- */
  if (gymPath === "/goals" && method === "PUT") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const curRow = await env.DB.prepare("SELECT * FROM gym_goals WHERE owner_role = ?").bind(viewerRole).first();
    const cur = hydrateGoal(curRow, viewerRole);
    const now = new Date().toISOString();

    const weeklyWorkouts =
      d.weeklyWorkouts !== undefined
        ? Math.max(1, Math.min(14, Math.round(Number(d.weeklyWorkouts) || cur.weeklyWorkouts)))
        : cur.weeklyWorkouts;
    const weeklyMinutes =
      d.weeklyMinutes !== undefined
        ? Math.max(30, Math.min(2000, Math.round(Number(d.weeklyMinutes) || cur.weeklyMinutes)))
        : cur.weeklyMinutes;
    const weeklyCardioKm =
      d.weeklyCardioKm !== undefined
        ? Math.max(1, Math.min(300, Math.round((Number(d.weeklyCardioKm) || cur.weeklyCardioKm) * 10) / 10))
        : cur.weeklyCardioKm;
    const targetWeightKg =
      d.targetWeightKg !== undefined ? parseOptionalNumber(d.targetWeightKg, 25, 250, 1) : cur.targetWeightKg;
    const targetBodyFatPct =
      d.targetBodyFatPct !== undefined ? parseOptionalNumber(d.targetBodyFatPct, 3, 60, 1) : cur.targetBodyFatPct;
    const targetWaistCm =
      d.targetWaistCm !== undefined ? parseOptionalNumber(d.targetWaistCm, 40, 180, 1) : cur.targetWaistCm;
    const challengeTitle =
      d.challengeTitle !== undefined ? cleanStr(d.challengeTitle, 40) || cur.challengeTitle : cur.challengeTitle;
    const challengeTargetSessions =
      d.challengeTargetSessions !== undefined
        ? Math.max(4, Math.min(365, Math.round(Number(d.challengeTargetSessions) || cur.challengeTargetSessions)))
        : cur.challengeTargetSessions;
    const challengeStartDate =
      d.challengeStartDate !== undefined ? cleanDate(d.challengeStartDate) || cur.challengeStartDate : cur.challengeStartDate;
    const challengeEndDate =
      d.challengeEndDate !== undefined ? cleanDate(d.challengeEndDate) || cur.challengeEndDate : cur.challengeEndDate;

    await env.DB
      .prepare(
        `INSERT INTO gym_goals
         (owner_role, weekly_workouts, weekly_minutes, weekly_cardio_km, target_weight_kg, target_body_fat_pct,
          target_waist_cm, challenge_title, challenge_target_sessions, challenge_start_date, challenge_end_date, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(owner_role) DO UPDATE SET
           weekly_workouts = excluded.weekly_workouts,
           weekly_minutes = excluded.weekly_minutes,
           weekly_cardio_km = excluded.weekly_cardio_km,
           target_weight_kg = excluded.target_weight_kg,
           target_body_fat_pct = excluded.target_body_fat_pct,
           target_waist_cm = excluded.target_waist_cm,
           challenge_title = excluded.challenge_title,
           challenge_target_sessions = excluded.challenge_target_sessions,
           challenge_start_date = excluded.challenge_start_date,
           challenge_end_date = excluded.challenge_end_date,
           updated_at = excluded.updated_at`
      )
      .bind(
        viewerRole,
        weeklyWorkouts,
        weeklyMinutes,
        weeklyCardioKm,
        targetWeightKg,
        targetBodyFatPct,
        targetWaistCm,
        challengeTitle,
        challengeTargetSessions,
        challengeStartDate,
        challengeEndDate,
        now
      )
      .run();

    const updated = await env.DB.prepare("SELECT * FROM gym_goals WHERE owner_role = ?").bind(viewerRole).first();
    scheduleBg(mirrorGymRecordsToDrive(env, "metrics"));
    return jsonResponse({ ok: true, goal: hydrateGoal(updated, viewerRole) });
  }

  /* -------------------- 6. COUPLE CHEERS & ACCOUNTABILITY NUDGE -------------------- */
  if (gymPath === "/cheers" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const kind = ["cheer", "nudge", "praise"].includes(d.kind) ? d.kind : "cheer";
    const emoji = cleanStr(d.emoji || "", 8) || (kind === "nudge" ? "⚡" : kind === "praise" ? "👏" : "🔥");
    const defaultMsg =
      kind === "nudge"
        ? "今天准备去出汗了吗？等你一起点亮本周运动环！"
        : kind === "praise"
          ? "今天的训练状态太棒了，继续闪闪发光 ✦"
          : "给你送来一颗元气打气弹，加油冲呀！";
    const message = cleanStr(d.message || "", 120) || defaultMsg;
    const now = new Date().toISOString();
    const id = genId("gch");

    await env.DB
      .prepare(
        `INSERT INTO gym_cheers (id, from_role, to_role, kind, emoji, message, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(id, viewerRole, partnerRole, kind, emoji, message, now)
      .run();

    // Trim old cheers beyond 80 rows to keep table compact
    await env.DB
      .prepare("DELETE FROM gym_cheers WHERE id NOT IN (SELECT id FROM gym_cheers ORDER BY created_at DESC LIMIT 80)")
      .run();

    // Unify Today's quick cheer bar with the 「陪练」 chat stream
    const mirrorMsgId = genId("gms");
    const mirrorPayload = JSON.stringify({ fromQuickCheer: true, kind, emoji, reactions: {} });
    await env.DB
      .prepare(
        `INSERT INTO gym_messages
         (id, from_role, to_role, msg_type, text_content, payload_json, reply_to_id, read_at, recalled, created_at, updated_at)
         VALUES (?, ?, ?, 'text', ?, ?, '', '', 0, ?, ?)`
      )
      .bind(mirrorMsgId, viewerRole, partnerRole, `${emoji} ${message}`.trim(), mirrorPayload, now, now)
      .run();

    const [row, msgRow] = await Promise.all([
      env.DB.prepare("SELECT * FROM gym_cheers WHERE id = ?").bind(id).first(),
      env.DB.prepare("SELECT * FROM gym_messages WHERE id = ?").bind(mirrorMsgId).first()
    ]);
    return jsonResponse({ ok: true, cheer: hydrateCheer(row), message: msgRow ? hydrateMessage(msgRow) : null }, 201);
  }

  /* -------------------- 6B. COUPLE COMPANION CHAT（「陪练」聊天室）-------------------- */
  if (gymPath === "/messages" && method === "GET") {
    const url = new URL(request.url);
    const after = cleanStr(url.searchParams.get("after") || "", 40);
    const slim = url.searchParams.get("slim") === "1";
    const includeStatus = url.searchParams.get("status") === "1";
    const limit = Math.max(10, Math.min(120, Math.round(Number(url.searchParams.get("limit")) || GYM_CONSTRAINTS.MAX_CHAT_MESSAGES_BOOT)));
    // Capture cursor BEFORE query so concurrent partner writes during query execution are NEVER skipped!
    const queryStartIso = new Date().toISOString();

    if (after && slim) {
      const stmts = [
        env.DB
          .prepare(
            `SELECT * FROM gym_messages
             WHERE updated_at >= ?
             ORDER BY updated_at ASC
             LIMIT ?`
          )
          .bind(after, limit),
        env.DB
          .prepare("SELECT COUNT(*) as cnt FROM gym_messages WHERE from_role = ? AND read_at = '' AND recalled = 0")
          .bind(partnerRole)
      ];
      const batchRes = typeof env.DB.batch === "function"
        ? await env.DB.batch(stmts)
        : [await stmts[0].all(), await stmts[1].all()];
      const rows = batchRes[0]?.results || [];
      const unreadChatCount = Number(batchRes[1]?.results?.[0]?.cnt || 0);
      // Fast-path zero-change slim delta response (~75 bytes, 0 JSON parse overhead!)
      if (!rows.length && !includeStatus) {
        return jsonResponse({
          ok: true,
          unchanged: true,
          serverTime: queryStartIso,
          messages: [],
          unreadChatCount
        });
      }
      const messages = rows.map(hydrateMessage);
      let syncCursor = queryStartIso;
      for (const m of messages) {
        if (m.updatedAt && m.updatedAt > syncCursor) syncCursor = m.updatedAt;
      }
      const resp = {
        ok: true,
        serverTime: syncCursor,
        messages,
        unreadChatCount
      };
      if (includeStatus) {
        resp.partnerStatuses = await fetchPartnerStatuses(env.DB);
      }
      if (messages.some((m) => m.msgType === "coupon" || m.msgType === "invite")) {
        const [coupons, activeInvites] = await Promise.all([
          fetchWalletCoupons(env.DB),
          fetchActiveInvites(env.DB)
        ]);
        resp.coupons = coupons;
        resp.activeInvites = activeInvites;
      }
      return jsonResponse(resp);
    }

    let rows;
    if (after) {
      const res = await env.DB
        .prepare(
          `SELECT * FROM gym_messages
           WHERE updated_at >= ?
           ORDER BY created_at ASC
           LIMIT ?`
        )
        .bind(after, limit)
        .all();
      rows = res.results || [];
    } else {
      const res = await env.DB
        .prepare(
          `SELECT * FROM gym_messages
           ORDER BY created_at DESC
           LIMIT ?`
        )
        .bind(limit)
        .all();
      rows = (res.results || []).reverse();
    }

    const [partnerStatuses, unreadChatCount, coupons, activeInvites] = await Promise.all([
      fetchPartnerStatuses(env.DB),
      countUnreadMessages(env.DB, partnerRole),
      fetchWalletCoupons(env.DB),
      fetchActiveInvites(env.DB)
    ]);

    const messages = rows.map(hydrateMessage);
    let syncCursor = queryStartIso;
    for (const m of messages) {
      if (m.updatedAt && m.updatedAt > syncCursor) syncCursor = m.updatedAt;
    }

    return jsonResponse({
      ok: true,
      serverTime: syncCursor,
      messages,
      coupons,
      activeInvites,
      partnerStatuses,
      unreadChatCount
    });
  }

  if (gymPath === "/messages" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const msgType = GYM_CONSTRAINTS.MESSAGE_TYPES.includes(d.msgType) ? d.msgType : "text";
    const replyToId = cleanStr(d.replyToId || "", 60);
    const now = new Date().toISOString();
    const id = genId("gms");

    let textContent = "";
    let payload = { reactions: {} };

    if (msgType === "text") {
      textContent = cleanStr(d.text || d.textContent || "", 500);
      if (!textContent) {
        return jsonResponse({ error: "请输入想对 TA 说的话" }, 400);
      }
    } else if (msgType === "sticker") {
      const p = d.payload || {};
      const stickerId = cleanStr(p.stickerId || d.stickerId || "", 32);
      const emoji = cleanStr(p.emoji || d.emoji || "🔥", 8);
      const label = cleanStr(p.label || d.label || "冲鸭", 24);
      const sub = cleanStr(p.sub || "", 40);
      const tone = cleanStr(p.tone || "amber", 16);
      if (!stickerId && !label) {
        return jsonResponse({ error: "请选择一张贴纸" }, 400);
      }
      textContent = `[贴纸] ${label}`;
      payload = { stickerId, emoji, label, sub, tone, reactions: {} };
    } else if (msgType === "photo") {
      const p = d.payload || {};
      const imageData = sanitizeImageDataUrl(p.imageData || d.imageData, GYM_CONSTRAINTS.MAX_CHAT_PHOTO_CHARS);
      if (!imageData) {
        return jsonResponse({ error: "请上传有效的 WebP / JPEG / PNG 随手拍（压缩后不超过 350 KB）" }, 400);
      }
      const caption = cleanStr(p.caption || d.caption || "", 120);
      const width = Math.max(0, Math.min(2400, Math.round(Number(p.width) || 0)));
      const height = Math.max(0, Math.min(2400, Math.round(Number(p.height) || 0)));
      textContent = caption || "[随手拍]";
      payload = { imageData, caption, width, height, reactions: {} };
    } else if (msgType === "workout_card") {
      const p = d.payload || {};
      const workoutId = cleanStr(p.workoutId || d.workoutId || "", 60);
      if (!workoutId) {
        return jsonResponse({ error: "请选择一条要晒出的训练记录" }, 400);
      }
      const wkRow = await env.DB.prepare("SELECT * FROM gym_workouts WHERE id = ?").bind(workoutId).first();
      if (!wkRow) {
        return jsonResponse({ error: "对应的训练记录不存在" }, 404);
      }
      const wk = hydrateWorkout(wkRow);
      const label = WORKOUT_TYPE_LABELS[wk.type] || "运动";
      textContent = cleanStr(d.text || d.textContent || "", 140) || `晒一练 · ${wk.title || label} ${wk.durationMin}分钟`;
      payload = {
        workoutId: wk.id,
        ownerRole: wk.ownerRole,
        type: wk.type,
        sportLabel: label,
        title: wk.title || label,
        durationMin: wk.durationMin,
        distanceKm: wk.distanceKm,
        calories: wk.calories,
        intensity: wk.intensity,
        workoutDate: wk.workoutDate,
        location: wk.location,
        note: wk.note,
        reactions: {}
      };
    } else if (msgType === "invite") {
      const p = d.payload || {};
      const sport = normalizeWorkoutType(p.sport || d.sport, "badminton");
      const sportLabel = WORKOUT_TYPE_LABELS[sport] || "羽毛球";
      const scheduledTime = cleanStr(p.scheduledTime || d.scheduledTime || "今晚 20:00", 48);
      const location = cleanStr(p.location || d.location || "", 48);
      const note = cleanStr(p.note || d.note || "一起去流点漂亮的汗呀", 120);
      textContent = `向你发起约练：${sportLabel} · ${scheduledTime}`;
      payload = {
        sport,
        sportLabel,
        scheduledTime,
        location,
        note,
        status: "pending",
        respondedAt: "",
        responseNote: "",
        reactions: {}
      };
    } else if (msgType === "coupon") {
      const p = d.payload || {};
      const emoji = cleanStr(p.emoji || d.emoji || "🧋", 8);
      const title = cleanStr(p.title || d.title || "", 40);
      if (!title) {
        return jsonResponse({ error: "请填写奖励券名称" }, 400);
      }
      const desc = cleanStr(p.desc || d.desc || "运动达成即可随时兑换 ✦", 100);
      const conditionWorkouts = Math.max(0, Math.min(14, Math.round(Number(p.conditionWorkouts ?? d.conditionWorkouts ?? 0) || 0)));
      textContent = `送你一张奖励券：${emoji} ${title}`;
      payload = {
        emoji,
        title,
        desc,
        conditionWorkouts,
        status: "active",
        redeemedAt: "",
        reactions: {}
      };
    } else if (msgType === "poke") {
      const p = d.payload || {};
      const statuses = await fetchPartnerStatuses(env.DB);
      const targetName = partnerRole === "her" ? herName : himName;
      const suffix = cleanStr(p.suffix || "", 36) || statuses[partnerRole]?.pokeSuffix || "的肩膀，提醒今晚去流汗 💦";
      textContent = `${actorName} 拍了拍 ${targetName} ${suffix}`;
      payload = { targetRole: partnerRole, suffix, reactions: {} };
    } else if (msgType === "voice") {
      const p = d.payload || {};
      const audioData = sanitizeAudioDataUrl(p.audioData || d.audioData, GYM_CONSTRAINTS.MAX_CHAT_VOICE_CHARS);
      if (!audioData) {
        return jsonResponse({ error: "语音格式不受支持或超过时长限制（最长 15 秒）" }, 400);
      }
      const durationSec = Math.max(1, Math.min(GYM_CONSTRAINTS.MAX_CHAT_VOICE_SEC, Math.round(Number(p.durationSec || d.durationSec) || 2)));
      const rawBars = Array.isArray(p.bars) ? p.bars.slice(0, 24) : [];
      const bars = rawBars.map((v) => Math.max(0.15, Math.min(1, Math.round((Number(v) || 0.3) * 100) / 100)));
      textContent = `[语音 ${durationSec}"]`;
      payload = { audioData, durationSec, bars, reactions: {} };
    } else if (msgType === "music_share") {
      const p = d.payload || {};
      const trackId = cleanStr(p.trackId || d.trackId || "", 96);
      const title = cleanStr(p.title || d.title || "小屋黑胶唱片", 80);
      const artist = cleanStr(p.artist || d.artist || "", 60);
      textContent = `🎵 递给你一首黑胶：《${title}》`;
      payload = { trackId, title, artist, reactions: {} };
    } else if (msgType === "sync_together") {
      const p = d.payload || {};
      const emoji = cleanStr(p.emoji || "⏱️", 8);
      const title = cleanStr(p.title || d.title || "一起做一件事", 60);
      const durationMin = Math.max(1, Math.min(180, Math.round(Number(p.durationMin || 8) || 8)));
      const kind = cleanStr(p.kind || "custom", 24);
      textContent = `${emoji} 邀你异地同步：${title}`;
      payload = { kind, emoji, title, durationMin, readyRoles: [viewerRole], startedAt: "", reactions: {} };
    } else if (msgType === "heartbeat") {
      const p = d.payload || {};
      const distanceKm = Math.max(0, Math.min(40000, Math.round(Number(p.distanceKm || 1089) || 1089)));
      const note = cleanStr(p.note || d.note || `隔着 ${distanceKm} 公里想了你一下`, 80);
      textContent = `💓 ${note}`;
      payload = { distanceKm, note, reactions: {} };
    } else if (msgType === "pet_cameo") {
      const p = d.payload || {};
      const pet = p.pet === "dog" ? "dog" : "cat";
      const emoji = cleanStr(p.emoji || (pet === "dog" ? "🐕" : "🐾"), 8);
      const note = cleanStr(p.text || d.text || "糯米叼来一朵小花路过聊天室～", 120);
      textContent = note;
      payload = { pet, emoji, reactions: {} };
    } else if (msgType === "cottage_event") {
      const p = d.payload || {};
      const eventKind = cleanStr(p.eventKind || "note", 32);
      const targetId = cleanStr(p.targetId || "", 80);
      const title = cleanStr(p.title || d.text || "小屋新动态", 100);
      const subtitle = cleanStr(p.subtitle || "", 140);
      const emoji = cleanStr(p.emoji || "✦", 8);
      textContent = `${emoji} ${title}`;
      payload = { eventKind, targetId, title, subtitle, emoji, reactions: {} };
    }

    const syncAfter = cleanStr(d.syncAfter || "", 40);
    const payloadStr = JSON.stringify(payload);
    const insertStmt = env.DB
      .prepare(
        `INSERT INTO gym_messages
         (id, from_role, to_role, msg_type, text_content, payload_json, reply_to_id, read_at, recalled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, '', 0, ?, ?)`
      )
      .bind(id, viewerRole, partnerRole, msgType, textContent, payloadStr, replyToId, now, now);

    let deltaMessages = [];
    if (syncAfter && typeof env.DB.batch === "function") {
      // Single D1 batch hop: INSERT my message + pull any partner messages since syncAfter!
      const batchRes = await env.DB.batch([
        insertStmt,
        env.DB
          .prepare(
            `SELECT * FROM gym_messages
             WHERE updated_at >= ? AND id != ?
             ORDER BY updated_at ASC
             LIMIT 40`
          )
          .bind(syncAfter, id)
      ]);
      deltaMessages = (batchRes[1]?.results || []).map(hydrateMessage);
    } else {
      await insertStmt.run();
    }

    // Probabilistic trim (~5% of sends) to avoid full-table scan penalty on every chat message
    if (Math.random() < 0.05) {
      await env.DB
        .prepare(
          `DELETE FROM gym_messages
           WHERE id NOT IN (SELECT id FROM gym_messages ORDER BY created_at DESC LIMIT ?)`
        )
        .bind(GYM_CONSTRAINTS.MAX_CHAT_MESSAGES_STORED)
        .run()
        .catch(() => {});
    }

    const rawMsgRow = {
      id,
      from_role: viewerRole,
      to_role: partnerRole,
      msg_type: msgType,
      text_content: textContent,
      payload_json: payloadStr,
      reply_to_id: replyToId,
      read_at: "",
      recalled: 0,
      created_at: now,
      updated_at: now
    };
    const createdMsg = hydrateMessage(rawMsgRow);
    // Non-blocking background sync of companion chat transcript & any photo/voice media to owner's Google Drive!
    scheduleBg(
      Promise.all([
        msgType === "photo" || msgType === "voice" ? mirrorGymChatMediaToDrive(env, rawMsgRow) : Promise.resolve(null),
        mirrorGymRecordsToDrive(env, "chat")
      ])
    );
    return jsonResponse({ ok: true, message: createdMsg, deltaMessages, serverTime: now }, 201);
  }

  if (gymPath === "/messages/read" && method === "POST") {
    const now = new Date().toISOString();
    const s1 = env.DB
      .prepare("UPDATE gym_messages SET read_at = ?, updated_at = ? WHERE from_role = ? AND read_at = '' AND recalled = 0")
      .bind(now, now, partnerRole);
    const s2 = env.DB
      .prepare(
        `INSERT INTO gym_partner_status (owner_role, last_read_at, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(owner_role) DO UPDATE SET last_read_at = excluded.last_read_at, updated_at = excluded.updated_at`
      )
      .bind(viewerRole, now, now);
    let readCount = 0;
    if (typeof env.DB.batch === "function") {
      const b = await env.DB.batch([s1, s2]);
      readCount = Number(b[0]?.meta?.changes || 0);
    } else {
      const res = await s1.run();
      await s2.run();
      readCount = Number(res?.meta?.changes || 0);
    }
    return jsonResponse({ ok: true, readCount, readAt: now });
  }

  const msgInteractMatch = gymPath.match(/^\/messages\/([^/]+)\/interact$/);
  if (msgInteractMatch && method === "POST") {
    let id;
    try {
      id = decodeURIComponent(msgInteractMatch[1]);
    } catch {
      return jsonResponse({ error: "无效的消息 ID" }, 400);
    }
    const cur = await env.DB.prepare("SELECT * FROM gym_messages WHERE id = ?").bind(id).first();
    if (!cur) return jsonResponse({ error: "消息不存在" }, 404);
    if (cur.recalled) return jsonResponse({ error: "该消息已撤回" }, 400);

    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const action = cleanStr(d.action || "", 32);
    const payload = safeJsonParse(cur.payload_json, {});
    const now = new Date().toISOString();

    if (action === "react") {
      const emoji = cleanStr(d.emoji || "", 8);
      if (!GYM_CONSTRAINTS.REACTION_EMOJIS.includes(emoji)) {
        return jsonResponse({ error: "不支持的表情回应" }, 400);
      }
      if (!payload.reactions || typeof payload.reactions !== "object") payload.reactions = {};
      const list = Array.isArray(payload.reactions[emoji]) ? [...payload.reactions[emoji]] : [];
      const idx = list.indexOf(viewerRole);
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        list.push(viewerRole);
      }
      if (list.length) payload.reactions[emoji] = list;
      else delete payload.reactions[emoji];

      const nextPayloadStr = JSON.stringify(payload);
      await env.DB
        .prepare("UPDATE gym_messages SET payload_json = ?, updated_at = ? WHERE id = ?")
        .bind(nextPayloadStr, now, id)
        .run();
      return jsonResponse({ ok: true, message: hydrateMessage({ ...cur, payload_json: nextPayloadStr, updated_at: now }), serverTime: now });
    }

    if (action === "invite_respond") {
      if (cur.msg_type !== "invite") return jsonResponse({ error: "不是约练邀请卡" }, 400);
      if (cur.to_role !== viewerRole) return jsonResponse({ error: "等待另一半来应战哦 ✦" }, 403);
      const decision = d.decision === "reschedule" ? "reschedule" : "accepted";
      payload.status = decision;
      payload.respondedAt = now;
      payload.responseNote = cleanStr(d.note || "", 80);

      await env.DB
        .prepare("UPDATE gym_messages SET payload_json = ?, read_at = CASE WHEN read_at = '' THEN ? ELSE read_at END, updated_at = ? WHERE id = ?")
        .bind(JSON.stringify(payload), now, now, id)
        .run();
      const updated = await env.DB.prepare("SELECT * FROM gym_messages WHERE id = ?").bind(id).first();
      return jsonResponse({ ok: true, message: hydrateMessage(updated), serverTime: now });
    }

    if (action === "invite_complete") {
      if (cur.msg_type !== "invite") return jsonResponse({ error: "不是约练邀请卡" }, 400);
      payload.status = "completed";
      payload.completedAt = now;
      payload.completedBy = viewerRole;
      const nextPayloadStr = JSON.stringify(payload);
      await env.DB
        .prepare("UPDATE gym_messages SET payload_json = ?, updated_at = ? WHERE id = ?")
        .bind(nextPayloadStr, now, id)
        .run();
      return jsonResponse({ ok: true, message: hydrateMessage({ ...cur, payload_json: nextPayloadStr, updated_at: now }), serverTime: now });
    }

    if (action === "coupon_redeem") {
      if (cur.msg_type !== "coupon") return jsonResponse({ error: "不是奖励券卡片" }, 400);
      if (cur.to_role !== viewerRole) return jsonResponse({ error: "这张奖励券是送给另一半的哦 ✦" }, 403);
      if (payload.status === "redeemed") return jsonResponse({ error: "这张奖励券已经核销过啦 ✓" }, 400);

      const cond = Math.max(0, Number(payload.conditionWorkouts) || 0);
      if (cond > 0) {
        const today = getBeijingToday();
        const weekStart = getBeijingWeekStart(today);
        const cntRow = await env.DB
          .prepare("SELECT COUNT(*) as cnt FROM gym_workouts WHERE owner_role = ? AND workout_date >= ? AND workout_date <= ?")
          .bind(viewerRole, weekStart, today)
          .first();
        const myWeekWorkouts = Number(cntRow?.cnt || 0);
        if (myWeekWorkouts < cond) {
          const left = cond - myWeekWorkouts;
          return jsonResponse({ error: `本周已完成 ${myWeekWorkouts}/${cond} 练，再打卡 ${left} 练即可核销解锁 💪` }, 400);
        }
      }

      payload.status = "redeemed";
      payload.redeemedAt = now;
      await env.DB
        .prepare("UPDATE gym_messages SET payload_json = ?, read_at = CASE WHEN read_at = '' THEN ? ELSE read_at END, updated_at = ? WHERE id = ?")
        .bind(JSON.stringify(payload), now, now, id)
        .run();
      const updated = await env.DB.prepare("SELECT * FROM gym_messages WHERE id = ?").bind(id).first();
      return jsonResponse({ ok: true, message: hydrateMessage(updated), serverTime: now });
    }

    if (action === "sync_ready") {
      if (cur.msg_type !== "sync_together") return jsonResponse({ error: "不是异地同步卡片" }, 400);
      const ready = Array.isArray(payload.readyRoles) ? [...payload.readyRoles] : [];
      if (!ready.includes(viewerRole)) ready.push(viewerRole);
      payload.readyRoles = ready;
      if (ready.includes("him") && ready.includes("her") && !payload.startedAt) {
        payload.startedAt = now;
      }
      await env.DB
        .prepare("UPDATE gym_messages SET payload_json = ?, read_at = CASE WHEN read_at = '' THEN ? ELSE read_at END, updated_at = ? WHERE id = ?")
        .bind(JSON.stringify(payload), now, now, id)
        .run();
      const updated = await env.DB.prepare("SELECT * FROM gym_messages WHERE id = ?").bind(id).first();
      return jsonResponse({ ok: true, message: hydrateMessage(updated), serverTime: now });
    }

    if (action === "recall") {
      if (cur.from_role !== viewerRole) return jsonResponse({ error: "只能撤回自己发出的消息" }, 403);
      const createdMs = Date.parse(cur.created_at || "");
      if (Number.isFinite(createdMs) && Date.now() - createdMs > GYM_CONSTRAINTS.RECALL_WINDOW_MS) {
        return jsonResponse({ error: "发送已超过 2 分钟，无法撤回" }, 400);
      }
      await env.DB
        .prepare("UPDATE gym_messages SET recalled = 1, text_content = '', payload_json = '{}', updated_at = ? WHERE id = ?")
        .bind(now, id)
        .run();
      const updated = await env.DB.prepare("SELECT * FROM gym_messages WHERE id = ?").bind(id).first();
      return jsonResponse({ ok: true, message: hydrateMessage(updated), serverTime: now });
    }

    return jsonResponse({ error: "不支持的互动操作" }, 400);
  }

  // Owner-only 1-tap sync of accepted couple invite to Google Calendar (partner seamlessly uses client .ics!)
  const invCalMatch = gymPath.match(/^\/invites\/([^/]+)\/calendar$/);
  if (invCalMatch && method === "POST") {
    if (!isOwner || viewerRole !== "him") {
      return jsonResponse({ error: "伴侣请直接下载 .ics 日历文件添加到手机日历 ✦", useIcs: true }, 403);
    }
    let id;
    try {
      id = decodeURIComponent(invCalMatch[1]);
    } catch {
      return jsonResponse({ error: "无效的邀请 ID" }, 400);
    }
    const cur = await env.DB.prepare("SELECT * FROM gym_messages WHERE id = ? AND msg_type = 'invite' AND recalled = 0").bind(id).first();
    if (!cur) return jsonResponse({ error: "约练邀请不存在" }, 404);
    const p = safeJsonParse(cur.payload_json, {});
    const today = getBeijingToday();
    const { date, startTime } = parseInviteScheduleToDateTime(p.scheduledTime, today);
    const sportLabel = p.sportLabel || WORKOUT_TYPE_LABELS[normalizeWorkoutType(p.sport, "badminton")] || "运动";
    const summary = `🤝 和${herName}约练 · ${sportLabel}${p.location ? ` @ ${p.location}` : ""}`;
    const description = [p.note ? `附言：${p.note}` : "", p.location ? `地点：${p.location}` : "", "来自栖光运动间 · Kinetic Room"]
      .filter(Boolean)
      .join("\n");
    return handleGoogleCalendarCreateEvent(request, env, async () => ({
      data: { summary, date, startTime, durationMinutes: 60, description, kind: "custom" }
    }));
  }

  if (gymPath === "/status" && method === "PUT") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const curRow = await env.DB.prepare("SELECT * FROM gym_partner_status WHERE owner_role = ?").bind(viewerRole).first();
    const cur = hydratePartnerStatus(curRow, viewerRole);
    const now = new Date().toISOString();
    const today = getBeijingToday();

    const statusEmoji = d.statusEmoji !== undefined ? cleanStr(d.statusEmoji, 8) : cur.statusEmoji;
    const statusText = d.statusText !== undefined ? cleanStr(d.statusText, 24) : cur.statusText;
    const clearStatus = d.clearStatus === true || (d.statusText !== undefined && !statusText);
    const statusExpiresAt = clearStatus
      ? ""
      : statusText
        ? new Date(Date.now() + GYM_CONSTRAINTS.STATUS_TTL_MS).toISOString()
        : cur.statusExpiresAt;
    const pokeSuffix =
      d.pokeSuffix !== undefined ? cleanStr(d.pokeSuffix, 36) || cur.pokeSuffix : cur.pokeSuffix;
    const avatarData =
      d.avatarData !== undefined
        ? (d.avatarData ? sanitizeImageDataUrl(d.avatarData, 140_000) : "")
        : (cur.avatarData || "");

    await env.DB
      .prepare(
        `INSERT INTO gym_partner_status
         (owner_role, status_emoji, status_text, status_expires_at, poke_suffix, avatar_data, last_read_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(owner_role) DO UPDATE SET
           status_emoji = excluded.status_emoji,
           status_text = excluded.status_text,
           status_expires_at = excluded.status_expires_at,
           poke_suffix = excluded.poke_suffix,
           avatar_data = excluded.avatar_data,
           updated_at = excluded.updated_at`
      )
      .bind(viewerRole, clearStatus ? "" : statusEmoji, clearStatus ? "" : statusText, statusExpiresAt, pokeSuffix, avatarData, cur.lastReadAt, now)
      .run();

    // Gentle Rest Day Shield ("🫖 温柔休整日"): protects streak without breaking!
    const isGentleRestText = /休整|恢复|生理期|姨妈/.test(clearStatus ? "" : statusText);
    if (clearStatus || d.restDay === false || (d.statusText !== undefined && !isGentleRestText && d.restDay !== true)) {
      await env.DB.prepare("DELETE FROM gym_rest_days WHERE owner_role = ? AND rest_date = ?").bind(viewerRole, today).run();
    } else if (d.restDay === true || isGentleRestText) {
      await env.DB
        .prepare(
          `INSERT INTO gym_rest_days (owner_role, rest_date, reason, created_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(owner_role, rest_date) DO UPDATE SET reason = excluded.reason`
        )
        .bind(viewerRole, today, statusText || "温柔休整日", now)
        .run();
      await pushGymChatEvent(env.DB, {
        fromRole: viewerRole,
        msgType: "cottage_event",
        textContent: `🫖 ${actorName}今天开启了温柔休整日`,
        payload: {
          eventKind: "gym_rest_day",
          targetId: today,
          emoji: "🫖",
          title: `${actorName}今天开启了温柔休整日`,
          subtitle: "连续打卡已自动保护，今天只管好好休息就好～"
        },
        dedupKey: `rest_day_${viewerRole}_${today}`,
        dedupWindowMs: 24 * 3600 * 1000
      });
    }

    const restMap = await fetchRestDaysMap(env.DB);
    const statuses = await fetchPartnerStatuses(env.DB, restMap);
    return jsonResponse({
      ok: true,
      status: statuses[viewerRole],
      partnerStatuses: statuses,
      restDays: { him: [...restMap.him], her: [...restMap.her] }
    });
  }

  /* -------------------- 6C. COUPLE NOTES COMMUNITY（「笔记」万物图文/视频分享 + 点赞评论 + 心动弹幕 + 运动联动）-------------------- */
  const sanitizeWorkoutRef = (raw) => {
    if (!raw || typeof raw !== "object") return null;
    const title = cleanStr(raw.title || "", 64);
    const type = cleanStr(raw.type || "", 24);
    const durationMin = Math.max(0, Math.min(600, Math.round(Number(raw.durationMin) || 0)));
    if (!title && !type && !durationMin && !raw.isFollowAlong) return null;
    return {
      id: cleanStr(raw.id || "", 64),
      title,
      type,
      icon: cleanStr(raw.icon || "⚡", 12),
      durationMin,
      calories: Math.max(0, Math.min(5000, Math.round(Number(raw.calories) || 0))),
      distanceKm: parseOptionalNumber(raw.distanceKm, 0, 500, 2),
      intensity: cleanStr(raw.intensity || "", 24),
      workoutDate: cleanStr(raw.workoutDate || "", 16),
      isFollowAlong: Boolean(raw.isFollowAlong)
    };
  };

  const hydrateGuide = async (row, notes = [], likes = [], comments = []) => {
    const parseArr = (s) => {
      try { const a = JSON.parse(s || "[]"); return Array.isArray(a) ? a : []; } catch { return []; }
    };
    const parseObj = (s) => {
      if (!s) return null;
      try { const o = JSON.parse(s); return o && typeof o === "object" && !Array.isArray(o) ? o : null; } catch { return null; }
    };
    let streamUrl = row.video_url || "";
    if (row.video_drive_id) {
      const ticket = await signGymVideoTicket(row.id, row.video_drive_id, env.SESSION_SECRET).catch(() => "");
      const qs = ticket
        ? `?v=${encodeURIComponent(row.video_drive_id)}&st=${encodeURIComponent(ticket)}`
        : `?v=${encodeURIComponent(row.video_drive_id)}`;
      streamUrl = `/api/journal/withnana/gym/guides/${encodeURIComponent(row.id)}/video${qs}`;
    }
    const likedRoles = Array.from(new Set(likes.map((l) => (l.role === "her" ? "her" : "him"))));
    const hydratedComments = comments.map((c) => ({
      id: c.id,
      guideId: c.guide_id,
      authorRole: c.author_role === "her" ? "her" : "him",
      replyToId: c.reply_to_id || "",
      replyToRole: c.reply_to_role === "her" ? "her" : c.reply_to_role === "him" ? "him" : "",
      text: c.text_content || "",
      createdAt: c.created_at || ""
    }));
    return {
      id: row.id,
      title: row.title || "",
      subtitle: row.subtitle || "",
      category: row.category || "daily",
      kind: row.kind === "article" ? "article" : "video",
      durationSec: Math.max(0, Number(row.duration_sec) || 0),
      coverData: row.cover_data || "",
      videoSource: row.video_source || "gdrive",
      videoDriveId: row.video_drive_id || "",
      videoUrl: row.video_url || "",
      streamUrl,
      articleBody: row.article_body || "",
      steps: parseArr(row.steps_json),
      chapters: parseArr(row.chapters_json),
      tags: parseArr(row.tags_json),
      workoutRef: parseObj(row.workout_ref_json),
      isPeriodFriendly: Boolean(row.is_period_friendly),
      isPinned: Boolean(row.is_pinned),
      completedCount: Math.max(0, Number(row.completed_count) || 0),
      authorRole: row.author_role === "her" ? "her" : "him",
      createdAt: row.created_at || "",
      updatedAt: row.updated_at || "",
      likedRoles,
      likeCount: likedRoles.length,
      likedByMe: likedRoles.includes(viewerRole),
      comments: hydratedComments,
      commentCount: hydratedComments.length,
      notes: notes.map((n) => ({
        id: n.id,
        guideId: n.guide_id,
        timeSec: Math.max(0, Number(n.time_sec) || 0),
        authorRole: n.author_role === "her" ? "her" : "him",
        emoji: n.emoji || "💛",
        text: n.text_content || "",
        createdAt: n.created_at || ""
      }))
    };
  };

  const hydrateSingleGuide = async (gid) => {
    const [gRow, nRes, lRes, cRes] = await Promise.all([
      env.DB.prepare("SELECT * FROM gym_guides WHERE id = ?").bind(gid).first(),
      env.DB.prepare("SELECT * FROM gym_guide_notes WHERE guide_id = ? ORDER BY time_sec ASC").bind(gid).all(),
      env.DB.prepare("SELECT * FROM gym_guide_likes WHERE guide_id = ?").bind(gid).all(),
      env.DB.prepare("SELECT * FROM gym_guide_comments WHERE guide_id = ? ORDER BY created_at ASC").bind(gid).all()
    ]);
    if (!gRow) return null;
    return hydrateGuide(gRow, nRes.results || [], lRes.results || [], cRes.results || []);
  };

  const fetchAllGuides = async () => {
    const [gRes, nRes, lRes, cRes] = await Promise.all([
      env.DB.prepare("SELECT * FROM gym_guides ORDER BY is_pinned DESC, created_at DESC LIMIT 90").all(),
      env.DB.prepare("SELECT * FROM gym_guide_notes ORDER BY time_sec ASC, created_at ASC LIMIT 400").all(),
      env.DB.prepare("SELECT * FROM gym_guide_likes LIMIT 500").all(),
      env.DB.prepare("SELECT * FROM gym_guide_comments ORDER BY created_at ASC LIMIT 800").all()
    ]);
    const notesByGuide = new Map();
    for (const n of (nRes.results || [])) {
      if (!notesByGuide.has(n.guide_id)) notesByGuide.set(n.guide_id, []);
      notesByGuide.get(n.guide_id).push(n);
    }
    const likesByGuide = new Map();
    for (const l of (lRes.results || [])) {
      if (!likesByGuide.has(l.guide_id)) likesByGuide.set(l.guide_id, []);
      likesByGuide.get(l.guide_id).push(l);
    }
    const commentsByGuide = new Map();
    for (const c of (cRes.results || [])) {
      if (!commentsByGuide.has(c.guide_id)) commentsByGuide.set(c.guide_id, []);
      commentsByGuide.get(c.guide_id).push(c);
    }
    return Promise.all(
      (gRes.results || []).map((g) =>
        hydrateGuide(
          g,
          notesByGuide.get(g.id) || [],
          likesByGuide.get(g.id) || [],
          commentsByGuide.get(g.id) || []
        )
      )
    );
  };

  if (gymPath === "/guides" && method === "GET") {
    const guides = await fetchAllGuides();
    return jsonResponse({ ok: true, guides });
  }

  if (gymPath === "/guides" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const title = cleanStr(d.title, 80);
    if (!title) return jsonResponse({ error: "请填写笔记标题" }, 400);
    const now = new Date().toISOString();
    const id = cleanStr(d.id || genId("gd"), 64);
    const kind = d.kind === "article" ? "article" : "video";
    const allowedCats = ["daily", "workout", "life", "posture", "stretch", "period", "core", "cardio", "article"];
    const category = allowedCats.includes(d.category) ? d.category : (kind === "article" ? "daily" : "posture");
    const durationSec = Math.max(0, Math.min(7200, Math.round(Number(d.durationSec) || 0)));
    const coverData = d.coverData ? sanitizeImageDataUrl(d.coverData, 260_000) : "";
    const videoSource = d.videoSource === "url" ? "url" : "gdrive";
    const videoDriveId = cleanStr(d.videoDriveId || "", 120);
    const videoUrl = cleanStr(d.videoUrl || "", 400);
    const articleBody = cleanMultiline(d.articleBody || "", 4000);
    const steps = (Array.isArray(d.steps) ? d.steps : []).slice(0, 16).map((st) => ({
      title: cleanStr(st?.title || "", 60),
      desc: cleanMultiline(st?.desc || "", 500),
      tip: cleanStr(st?.tip || "", 140),
      imageData: st?.imageData ? sanitizeImageDataUrl(st.imageData, 280_000) : ""
    })).filter((st) => st.title || st.desc || st.imageData);
    const chapters = (Array.isArray(d.chapters) ? d.chapters : []).slice(0, 20).map((ch) => ({
      timeSec: Math.max(0, Math.min(7200, Math.round(Number(ch?.timeSec) || 0))),
      label: cleanStr(ch?.label || "", 40)
    })).filter((ch) => ch.label);
    const tags = (Array.isArray(d.tags) ? d.tags : []).slice(0, 8).map((t) => cleanStr(t, 24)).filter(Boolean);
    const wkRef = sanitizeWorkoutRef(d.workoutRef);

    await env.DB
      .prepare(
        `INSERT INTO gym_guides
         (id, title, subtitle, category, kind, duration_sec, cover_data, video_source, video_drive_id, video_url,
          article_body, steps_json, chapters_json, tags_json, workout_ref_json, is_period_friendly, is_pinned, completed_count, author_role, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
      )
      .bind(
        id,
        title,
        cleanStr(d.subtitle || "", 140),
        category,
        kind,
        durationSec,
        coverData,
        videoSource,
        videoDriveId,
        videoUrl,
        articleBody,
        JSON.stringify(steps),
        JSON.stringify(chapters),
        JSON.stringify(tags),
        wkRef ? JSON.stringify(wkRef) : "",
        d.isPeriodFriendly ? 1 : 0,
        d.isPinned ? 1 : 0,
        viewerRole,
        now,
        now
      )
      .run();

    // Optional initial timeline love-note danmaku
    const initNotes = Array.isArray(d.notes) ? d.notes.slice(0, 20) : [];
    for (const n of initNotes) {
      const txt = cleanStr(n?.text || "", 120);
      if (!txt) continue;
      await env.DB
        .prepare(
          `INSERT INTO gym_guide_notes (id, guide_id, time_sec, author_role, emoji, text_content, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          genId("gdn"),
          id,
          Math.max(0, Math.min(7200, Math.round(Number(n?.timeSec) || 0))),
          n?.authorRole === "her" ? "her" : viewerRole,
          cleanStr(n?.emoji || "💛", 8),
          txt,
          now,
          now
        )
        .run();
    }

    await pushGymChatEvent(env.DB, {
      fromRole: viewerRole,
      msgType: "cottage_event",
      textContent: `📕 ${actorName}发布了新笔记：《${title}》`,
      payload: {
        eventKind: "gym_guide_new",
        targetId: id,
        emoji: kind === "article" ? "📕" : "🎬",
        title: `${actorName}发布了新笔记：《${title}》`,
        subtitle: wkRef?.title
          ? `关联运动：${wkRef.title} · 点此去点赞评论 ✦`
          : "点此前往运动间「笔记」查看并点赞评论 ✦"
      }
    });
    return jsonResponse({ ok: true, guide: await hydrateSingleGuide(id) }, 201);
  }

  const guideUploadMatch = gymPath.match(/^\/guides\/([^/]+)\/upload-video$/);
  if (guideUploadMatch && method === "POST") {
    const gid = decodeURIComponent(guideUploadMatch[1]);
    const existing = await env.DB.prepare("SELECT * FROM gym_guides WHERE id = ?").bind(gid).first();
    if (!existing) return jsonResponse({ error: "未找到该教学课程" }, 404);
    const reqUrl = new URL(request.url);
    const fileName = decodeURIComponent(reqUrl.searchParams.get("fileName") || request.headers.get("x-video-filename") || `${gid}.mp4`);
    const mimeType = request.headers.get("content-type") || "video/mp4";
    const up = await uploadGymGuideVideoToDrive(request, env, gid, { fileName, mimeType });
    if (!up.ok) return jsonResponse({ error: up.error || "视频上传失败" }, up.status || 502);
    const now = new Date().toISOString();
    await env.DB
      .prepare("UPDATE gym_guides SET video_source = 'gdrive', video_drive_id = ?, updated_at = ? WHERE id = ?")
      .bind(up.driveFileId, now, gid)
      .run();
    _guideDriveIdCache.set(gid, { id: up.driveFileId, ts: Date.now() });
    return jsonResponse({ ok: true, driveFileId: up.driveFileId, size: up.size, guide: await hydrateSingleGuide(gid) });
  }

  // In-isolate LRU map for guideId -> driveFileId so video 206 Range chunks hit 0 D1 queries!
  const guideVideoMatch = gymPath.match(/^\/guides\/([^/]+)\/video$/);
  if (guideVideoMatch && (method === "GET" || method === "HEAD")) {
    const gid = decodeURIComponent(guideVideoMatch[1]);
    let driveId = _guideDriveIdCache.get(gid);
    if (!driveId || Date.now() - driveId.ts > 5 * 60 * 1000) {
      const existing = await env.DB.prepare("SELECT video_drive_id FROM gym_guides WHERE id = ?").bind(gid).first();
      if (!existing?.video_drive_id) return jsonResponse({ error: "该课程暂无云端视频文件" }, 404);
      driveId = { id: existing.video_drive_id, ts: Date.now() };
      _guideDriveIdCache.set(gid, driveId);
    }
    return streamGymGuideVideoFromDrive(request, env, driveId.id, scheduleBg);
  }

  const guideCompleteMatch = gymPath.match(/^\/guides\/([^/]+)\/complete$/);
  if (guideCompleteMatch && method === "POST") {
    const gid = decodeURIComponent(guideCompleteMatch[1]);
    const existing = await env.DB.prepare("SELECT * FROM gym_guides WHERE id = ?").bind(gid).first();
    if (!existing) return jsonResponse({ error: "未找到该教学课程" }, 404);
    const now = new Date().toISOString();
    const today = getBeijingToday();
    const durMin = Math.max(5, Math.min(180, Math.round((Number(existing.duration_sec) || 480) / 60)));
    const sportMap = { posture: "posture", stretch: "posture", period: "posture", core: "fitness", cardio: "hiit", article: "posture" };
    const sportType = sportMap[existing.category] || "posture";
    const wkId = genId("wk");
    const note = `完成跟练「${existing.title}」✦`;

    await env.DB.prepare("UPDATE gym_guides SET completed_count = completed_count + 1, updated_at = ? WHERE id = ?").bind(now, gid).run();
    await env.DB
      .prepare(
        `INSERT INTO gym_workouts
         (id, owner_role, workout_date, type, duration_min, distance_km, calories, intensity, title, note, location, joined_from_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?, 'moderate', ?, ?, '', '', ?, ?)`
      )
      .bind(wkId, viewerRole, today, sportType, durMin, Math.round(durMin * 4.5), cleanStr(existing.title, 60), note, now, now)
      .run();

    await pushGymChatEvent(env.DB, {
      fromRole: viewerRole,
      msgType: "cottage_event",
      textContent: `🧘‍♀️ ${actorName}刚完成了 ${durMin} 分钟《${existing.title}》跟练`,
      payload: {
        eventKind: "gym_workout",
        targetId: wkId,
        emoji: "🧘‍♀️",
        title: `${actorName}完成了 ${durMin} 分钟「${existing.title}」`,
        subtitle: "教程跟练一键打卡达成 · 快给 TA 递杯冰水夸夸 🧊"
      }
    });
    await maybeTriggerDualWorkoutPetCameo(env.DB, today, viewerRole);
    await maybeTriggerWeeklyGoalCard(env.DB, viewerRole, actorName, today);

    const [hydratedGuide, wRow] = await Promise.all([
      hydrateSingleGuide(gid),
      env.DB.prepare("SELECT * FROM gym_workouts WHERE id = ?").bind(wkId).first()
    ]);
    return jsonResponse({
      ok: true,
      guide: hydratedGuide,
      workout: hydrateWorkout(wRow)
    });
  }

  /* ---- Note Likes (❤️ 点赞 / 双击红心) ---- */
  const guideLikeMatch = gymPath.match(/^\/guides\/([^/]+)\/like$/);
  if (guideLikeMatch && method === "POST") {
    const gid = decodeURIComponent(guideLikeMatch[1]);
    const existing = await env.DB.prepare("SELECT id, title, author_role FROM gym_guides WHERE id = ?").bind(gid).first();
    if (!existing) return jsonResponse({ error: "未找到该篇笔记" }, 404);
    const parsed = await readJsonBody(request).catch(() => ({ data: {} }));
    const d = parsed?.data || {};
    const curLike = await env.DB
      .prepare("SELECT role FROM gym_guide_likes WHERE guide_id = ? AND role = ?")
      .bind(gid, viewerRole)
      .first();
    const wantLike = typeof d.liked === "boolean" ? d.liked : !curLike;
    const now = new Date().toISOString();

    if (wantLike && !curLike) {
      await env.DB
        .prepare("INSERT OR REPLACE INTO gym_guide_likes (guide_id, role, created_at) VALUES (?, ?, ?)")
        .bind(gid, viewerRole, now)
        .run();
      if (existing.author_role !== viewerRole) {
        await pushGymChatEvent(env.DB, {
          fromRole: viewerRole,
          msgType: "cottage_event",
          textContent: `❤️ ${actorName}赞了你的笔记《${existing.title}》`,
          payload: {
            eventKind: "gym_note_like",
            targetId: gid,
            emoji: "❤️",
            title: `${actorName}赞了你的笔记《${existing.title}》`,
            subtitle: "点此前往运动间「笔记」查看互动 ✦"
          },
          dedupKey: `nlike_${viewerRole}_${gid}`,
          dedupWindowMs: 24 * 60 * 60 * 1000
        });
      }
    } else if (!wantLike && curLike) {
      await env.DB
        .prepare("DELETE FROM gym_guide_likes WHERE guide_id = ? AND role = ?")
        .bind(gid, viewerRole)
        .run();
    }

    const lRes = await env.DB.prepare("SELECT role FROM gym_guide_likes WHERE guide_id = ?").bind(gid).all();
    const likedRoles = Array.from(new Set((lRes.results || []).map((l) => (l.role === "her" ? "her" : "him"))));
    return jsonResponse({
      ok: true,
      liked: likedRoles.includes(viewerRole),
      likeCount: likedRoles.length,
      likedRoles
    });
  }

  /* ---- Note Comments & Replies (💬 评论与回复) ---- */
  const guideCommentDelMatch = gymPath.match(/^\/guides\/([^/]+)\/comments\/([^/]+)$/);
  if (guideCommentDelMatch && method === "DELETE") {
    const gid = decodeURIComponent(guideCommentDelMatch[1]);
    const cid = decodeURIComponent(guideCommentDelMatch[2]);
    const cRow = await env.DB
      .prepare("SELECT id, author_role FROM gym_guide_comments WHERE id = ? AND guide_id = ?")
      .bind(cid, gid)
      .first();
    if (!cRow) return jsonResponse({ error: "未找到该评论" }, 404);
    if (cRow.author_role !== viewerRole && viewerRole !== "him") {
      return jsonResponse({ error: "只能删除自己发表的评论" }, 403);
    }
    await env.DB.prepare("DELETE FROM gym_guide_comments WHERE id = ? AND guide_id = ?").bind(cid, gid).run();
    const cRes = await env.DB
      .prepare("SELECT * FROM gym_guide_comments WHERE guide_id = ? ORDER BY created_at ASC")
      .bind(gid)
      .all();
    const comments = (cRes.results || []).map((c) => ({
      id: c.id,
      guideId: c.guide_id,
      authorRole: c.author_role === "her" ? "her" : "him",
      replyToId: c.reply_to_id || "",
      replyToRole: c.reply_to_role === "her" ? "her" : c.reply_to_role === "him" ? "him" : "",
      text: c.text_content || "",
      createdAt: c.created_at || ""
    }));
    return jsonResponse({ ok: true, deletedId: cid, comments, commentCount: comments.length });
  }

  const guideCommentsMatch = gymPath.match(/^\/guides\/([^/]+)\/comments$/);
  if (guideCommentsMatch && method === "POST") {
    const gid = decodeURIComponent(guideCommentsMatch[1]);
    const existing = await env.DB.prepare("SELECT id, title, author_role FROM gym_guides WHERE id = ?").bind(gid).first();
    if (!existing) return jsonResponse({ error: "未找到该篇笔记" }, 404);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const text = cleanMultiline(d.text || "", 500);
    if (!text) return jsonResponse({ error: "评论内容不能为空" }, 400);

    const cid = genId("gdc");
    const now = new Date().toISOString();
    const replyToId = cleanStr(d.replyToId || "", 64);
    const replyToRole = d.replyToRole === "her" ? "her" : d.replyToRole === "him" ? "him" : "";

    await env.DB
      .prepare(
        `INSERT INTO gym_guide_comments (id, guide_id, author_role, reply_to_id, reply_to_role, text_content, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(cid, gid, viewerRole, replyToId, replyToRole, text, now)
      .run();

    await pushGymChatEvent(env.DB, {
      fromRole: viewerRole,
      msgType: "cottage_event",
      textContent: `💬 ${actorName}评论了笔记《${existing.title}》：${text.slice(0, 32)}`,
      payload: {
        eventKind: "gym_note_comment",
        targetId: gid,
        emoji: "💬",
        title: `${actorName}${replyToRole ? "回复了你的评论" : "评论了笔记"}《${existing.title}》`,
        subtitle: `“${text.slice(0, 44)}${text.length > 44 ? "…" : ""}” · 点此查看回复`
      }
    });

    const cRes = await env.DB
      .prepare("SELECT * FROM gym_guide_comments WHERE guide_id = ? ORDER BY created_at ASC")
      .bind(gid)
      .all();
    const comments = (cRes.results || []).map((c) => ({
      id: c.id,
      guideId: c.guide_id,
      authorRole: c.author_role === "her" ? "her" : "him",
      replyToId: c.reply_to_id || "",
      replyToRole: c.reply_to_role === "her" ? "her" : c.reply_to_role === "him" ? "him" : "",
      text: c.text_content || "",
      createdAt: c.created_at || ""
    }));
    return jsonResponse({
      ok: true,
      comment: comments.find((c) => c.id === cid) || null,
      comments,
      commentCount: comments.length
    }, 201);
  }

  const guideNoteDelMatch = gymPath.match(/^\/guides\/([^/]+)\/notes\/([^/]+)$/);
  if (guideNoteDelMatch && method === "DELETE") {
    const gid = decodeURIComponent(guideNoteDelMatch[1]);
    const nid = decodeURIComponent(guideNoteDelMatch[2]);
    await env.DB.prepare("DELETE FROM gym_guide_notes WHERE id = ? AND guide_id = ?").bind(nid, gid).run();
    const nRows = await env.DB.prepare("SELECT * FROM gym_guide_notes WHERE guide_id = ? ORDER BY time_sec ASC").bind(gid).all();
    return jsonResponse({
      ok: true,
      notes: (nRows.results || []).map((n) => ({
        id: n.id,
        guideId: n.guide_id,
        timeSec: Math.max(0, Number(n.time_sec) || 0),
        authorRole: n.author_role === "her" ? "her" : "him",
        emoji: n.emoji || "💛",
        text: n.text_content || "",
        createdAt: n.created_at || ""
      }))
    });
  }

  const guideNotesMatch = gymPath.match(/^\/guides\/([^/]+)\/notes$/);
  if (guideNotesMatch && method === "POST") {
    const gid = decodeURIComponent(guideNotesMatch[1]);
    const existing = await env.DB.prepare("SELECT id, title FROM gym_guides WHERE id = ?").bind(gid).first();
    if (!existing) return jsonResponse({ error: "未找到该教学课程" }, 404);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const text = cleanStr(d.text, 120);
    if (!text) return jsonResponse({ error: "写一句鼓励弹幕吧" }, 400);
    const now = new Date().toISOString();
    const nid = cleanStr(d.id || genId("gdn"), 64);
    const timeSec = Math.max(0, Math.min(7200, Math.round(Number(d.timeSec) || 0)));
    const emoji = cleanStr(d.emoji || "💛", 8);
    await env.DB
      .prepare(
        `INSERT INTO gym_guide_notes (id, guide_id, time_sec, author_role, emoji, text_content, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET time_sec = excluded.time_sec, emoji = excluded.emoji, text_content = excluded.text_content, updated_at = excluded.updated_at`
      )
      .bind(nid, gid, timeSec, viewerRole, emoji, text, now, now)
      .run();
    await pushGymChatEvent(env.DB, {
      fromRole: viewerRole,
      msgType: "cottage_event",
      textContent: `💌 ${actorName}在《${existing.title}》里藏了新的心动弹幕`,
      payload: {
        eventKind: "gym_danmaku_new",
        targetId: gid,
        emoji: "💌",
        title: `${actorName}在《${existing.title}》里藏了心动弹幕`,
        subtitle: "不剧透内容 · 下次跟练记得打开弹幕接收惊喜哦 ✦"
      },
      dedupKey: `dm_${viewerRole}_${gid}`,
      dedupWindowMs: 10 * 60 * 1000
    });
    const nRows = await env.DB.prepare("SELECT * FROM gym_guide_notes WHERE guide_id = ? ORDER BY time_sec ASC").bind(gid).all();
    return jsonResponse({
      ok: true,
      notes: (nRows.results || []).map((n) => ({
        id: n.id,
        guideId: n.guide_id,
        timeSec: Math.max(0, Number(n.time_sec) || 0),
        authorRole: n.author_role === "her" ? "her" : "him",
        emoji: n.emoji || "💛",
        text: n.text_content || "",
        createdAt: n.created_at || ""
      }))
    }, 201);
  }

  const guideItemMatch = gymPath.match(/^\/guides\/([^/]+)$/);
  if (guideItemMatch) {
    const gid = decodeURIComponent(guideItemMatch[1]);
    if (method === "PUT") {
      const existing = await env.DB.prepare("SELECT * FROM gym_guides WHERE id = ?").bind(gid).first();
      if (!existing) return jsonResponse({ error: "未找到该教学课程" }, 404);
      const parsed = await readJsonBody(request);
      if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
      const d = parsed.data || {};
      const now = new Date().toISOString();
      await env.DB
        .prepare(
          `UPDATE gym_guides
           SET title = ?, subtitle = ?, category = ?, duration_sec = ?, cover_data = ?,
               video_url = ?, article_body = ?, steps_json = ?, chapters_json = ?, tags_json = ?,
               is_period_friendly = ?, is_pinned = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(
          d.title !== undefined ? cleanStr(d.title, 80) || existing.title : existing.title,
          d.subtitle !== undefined ? cleanStr(d.subtitle, 140) : existing.subtitle,
          d.category !== undefined ? cleanStr(d.category, 24) : existing.category,
          d.durationSec !== undefined ? Math.max(0, Math.min(7200, Math.round(Number(d.durationSec) || 0))) : existing.duration_sec,
          d.coverData !== undefined ? (d.coverData ? sanitizeImageDataUrl(d.coverData, 260_000) : "") : existing.cover_data,
          d.videoUrl !== undefined ? cleanStr(d.videoUrl, 400) : existing.video_url,
          d.articleBody !== undefined ? cleanMultiline(d.articleBody, 4000) : existing.article_body,
          Array.isArray(d.steps) ? JSON.stringify(d.steps.slice(0, 16)) : existing.steps_json,
          Array.isArray(d.chapters) ? JSON.stringify(d.chapters.slice(0, 20)) : existing.chapters_json,
          Array.isArray(d.tags) ? JSON.stringify(d.tags.slice(0, 8)) : existing.tags_json,
          d.isPeriodFriendly !== undefined ? (d.isPeriodFriendly ? 1 : 0) : existing.is_period_friendly,
          d.isPinned !== undefined ? (d.isPinned ? 1 : 0) : existing.is_pinned,
          now,
          gid
        )
        .run();
      return jsonResponse({ ok: true, guide: await hydrateSingleGuide(gid) });
    }
    if (method === "DELETE") {
      await Promise.all([
        env.DB.prepare("DELETE FROM gym_guide_notes WHERE guide_id = ?").bind(gid).run(),
        env.DB.prepare("DELETE FROM gym_guide_likes WHERE guide_id = ?").bind(gid).run(),
        env.DB.prepare("DELETE FROM gym_guide_comments WHERE guide_id = ?").bind(gid).run()
      ]);
      await env.DB.prepare("DELETE FROM gym_guides WHERE id = ?").bind(gid).run();
      return jsonResponse({ ok: true, id: gid });
    }
  }

  /* -------------------- 7. PERSONAL BACKUP EXPORT (PRIVACY-SAFE) -------------------- */
  if (gymPath === "/export" && method === "GET") {
    const [wkRes, phRes, mtRes, glRes] = await Promise.all([
      env.DB.prepare("SELECT * FROM gym_workouts WHERE owner_role = ? ORDER BY workout_date DESC").bind(viewerRole).all(),
      env.DB.prepare("SELECT * FROM gym_photos WHERE owner_role = ? ORDER BY taken_date DESC").bind(viewerRole).all(),
      env.DB.prepare("SELECT * FROM gym_body_metrics WHERE owner_role = ? ORDER BY log_date DESC").bind(viewerRole).all(),
      env.DB.prepare("SELECT * FROM gym_goals WHERE owner_role = ?").bind(viewerRole).first()
    ]);

    return jsonResponse(
      {
        exportedAt: new Date().toISOString(),
        space: "kinetic-room",
        ownerRole: viewerRole,
        workouts: (wkRes.results || []).map(hydrateWorkout),
        photos: (phRes.results || []).map((r) => hydratePhoto(r, true)),
        metrics: (mtRes.results || []).map(hydrateMetric),
        goal: hydrateGoal(glRes, viewerRole)
      },
      200,
      {
        "Content-Disposition": `attachment; filename="kinetic-room-${viewerRole}-${getBeijingToday()}.json"`
      }
    );
  }

  return jsonResponse({ error: "未找到对应的栖光运动间接口" }, 404);
}
