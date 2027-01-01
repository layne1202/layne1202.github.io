/**
 * 千里暖居 · 栖光 (/withnana/) — Dedicated Private Long-Distance Couple Space API Module
 * Routes: /api/journal/withnana/*
 *
 * Explicit Architectural Invariants & Security Boundaries:
 * 1. Dual-Role Strict Isolation:
 *    - Owner ("him"): authenticated via main `journal_session` SSO OR `withnana_session` ("withnana:him", 15d).
 *    - Partner ("her", Nana): authenticated ONLY via `withnana_session` ("withnana:her") scoped strictly to
 *      `Path=/api/journal/withnana` (HttpOnly, SameSite=Strict, 15-day sliding TTL).
 *    - `withnana_session` NEVER grants access to `/api/journal/*` (Study / Resume / Analytics).
 * 2. Coordinate Invariant:
 *    - Valid WGS-84 coordinates obey `lat ∈ [-90, 90]`, `lon ∈ [-180, 180]`; missing coordinates stay `null` (NEVER `0, 0`).
 * 3. Payload & Memory Invariant:
 *    - Full-resolution `imageData` (<= 780 KB) is ONLY returned by `GET /photos/:id` & `GET /export`.
 *    - List/mutation endpoints (`/bootstrap`, `POST /photos`, `PUT /photos/:id`) NEVER echo full `imageData`.
 * 4. Timezone Invariant:
 *    - All logical calendar dates (capsules, check-in streaks, sealed photos) use Asia/Shanghai (UTC+8).
 */

import { handleGymRequest, getGymSummaryForCottage } from "./gym.js";
import {
  parseDataUrlToBinary,
  mirrorWithNanaPhotoToDrive,
  mirrorWithNanaLetterToDrive,
  mirrorWithNanaRecordsToDrive,
  trashDriveEntity,
  readDriveEntityBinary,
  readDriveEntityDataUrl,
  catchUpCoupleDriveInBackground,
  listWithNanaDriveMusic,
  uploadWithNanaDriveMusic,
  deleteWithNanaDriveMusic,
  streamWithNanaDriveMusic,
  verifyGymVideoTicket,
  streamGymGuideVideoFromDrive
} from "./google-sync.js";
import {
  toB64Url,
  randomB64Url,
  verifyRegistrationResponse,
  verifyAuthenticationResponse
} from "./webauthn.js";

export const WITHNANA_CONSTRAINTS = Object.freeze({
  PARTNER_COOKIE: "withnana_session",
  SESSION_DAYS: 30,
  PARTNER_SESSION_SECONDS: 30 * 24 * 60 * 60,
  PARTNER_RENEW_THRESHOLD_SECONDS: 15 * 24 * 60 * 60,
  MAX_LOGIN_FAILS: 5,
  LOCKOUT_MS: 15 * 60 * 1000,
  GLOBAL_MAX_FAILS_L1: 10,
  GLOBAL_LOCK_L1_MS: 30 * 60 * 1000,
  GLOBAL_MAX_FAILS_L2: 20,
  GLOBAL_LOCK_L2_MS: 120 * 60 * 1000,
  GLOBAL_DECAY_MS: 60 * 60 * 1000,
  INVITE_TTL_SECONDS: 10 * 60,
  CHALLENGE_TTL_SECONDS: 5 * 60,
  HEARTBEAT_COOLDOWN_MS: 120 * 1000,
  MAX_IMAGE_CHARS: 780_000,
  MAX_THUMB_CHARS: 220_000,
  MAX_FOOTPRINTS: 120,
  MAX_PET_LOGS_BOOT: 24,
  MAX_PET_LOGS_STORED: 40,
  TIMEZONE_OFFSET_MS: 8 * 3600 * 1000
});

const PARTNER_COOKIE = WITHNANA_CONSTRAINTS.PARTNER_COOKIE;
const PARTNER_SESSION_SECONDS = WITHNANA_CONSTRAINTS.PARTNER_SESSION_SECONDS;
const PARTNER_RENEW_THRESHOLD_SECONDS = WITHNANA_CONSTRAINTS.PARTNER_RENEW_THRESHOLD_SECONDS;
const MAX_LOGIN_FAILS = WITHNANA_CONSTRAINTS.MAX_LOGIN_FAILS;
const LOCKOUT_MS = WITHNANA_CONSTRAINTS.LOCKOUT_MS;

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

const DEFAULT_HOME_DECOR = {
  wallpaper: "ivory_french",
  nest: "knit_cloud",
  plant: "tulip",
  lamp: "pleated_warm",
  garland: "fairy_lights",
  fireplace: "hearth_warm"
};

const DECOR_CATALOG = {
  wallpaper: {
    ivory_french: { label: "暖象牙法式奶油木屋", cost: 0 },
    walnut_hearth: { label: "深夜胡桃木复古壁炉", cost: 45 },
    kyoto_wood: { label: "日式原木阳光茶室", cost: 55 },
    parisian_dusk: { label: "橘粉落日画室", cost: 65 }
  },
  nest: {
    knit_cloud: { label: "针织云朵暖窝", cost: 0 },
    vintage_trunk: { label: "复古行李箱改暖窝", cost: 40 },
    rattan_cabin: { label: "藤编小树洞窝", cost: 50 },
    berry_plush: { label: "奶油草莓毛绒窝", cost: 60 }
  },
  plant: {
    tulip: { label: "奶油郁金香", cost: 0 },
    monstera: { label: "晴日龟背竹", cost: 30 },
    osmanthus: { label: "秋日金桂枝", cost: 45 },
    sakura: { label: "春樱玻璃瓶", cost: 55 }
  },
  lamp: {
    pleated_warm: { label: "百褶奶油台灯", cost: 0 },
    wax_warmer: { label: "融蜡香薰暖灯", cost: 35 },
    paper_lantern: { label: "和纸月光灯笼", cost: 45 },
    star_globe: { label: "星河玻璃夜灯", cost: 60 }
  },
  garland: {
    fairy_lights: { label: "暖金星星灯串", cost: 0 },
    ivy_vine: { label: "常春藤干花串", cost: 30 },
    bunting_linen: { label: "亚麻手工小旗", cost: 35 },
    none: { label: "留白极简墙面", cost: 0 }
  },
  fireplace: {
    hearth_warm: { label: "经典奶油砖壁炉", cost: 0 },
    cast_iron: { label: "复古铸铁小火炉", cost: 50 }
  }
};

const PET_BREEDS = {
  cat: ["orange", "ragdoll", "calico", "silver", "tuxedo"],
  dog: ["shiba", "corgi", "golden", "bichon", "border"]
};

const PET_ACCESSORIES = {
  none: { label: "自然原貌", cost: 0 },
  backpack: { label: "串门小书包", cost: 0 },
  scarf_rose: { label: "暖红针织围巾", cost: 35 },
  bow_fudan: { label: "复旦蓝小领结", cost: 35 },
  straw_hat: { label: "海边假日草帽", cost: 45 },
  crown_star: { label: "星光小王冠", cost: 70 }
};

const DEFAULT_FORTUNE_SLIPS = [
  "今晚各自买一杯喜欢的饮品，开语音同步看同一部老电影",
  "下一次太原/上海见面，挑一条没走过的小马路牵手散步",
  "各自拍一张此刻窗外天空传上影壁，拼成双城纪念明信片",
  "挑一张影壁里的旧合影 3D 翻到背面，补写一句当时没说出口的话",
  "趁着今晚微风，给对方封一封「当你很累时打开」的火漆信",
  "各自为对方挑一首歌，把歌名挂到小屋角落的黑胶留声机上",
  "开启 25 分钟台灯云自习陪伴，结束时互发一张桌面照",
  "派糯米或豆包背上小书包去对方城市串门，带一句专属悄悄话",
  "今晚早点放下手机，点击茶几台灯替彼此留一盏晚安小夜灯",
  "去「足迹」里的心愿清单，一起添一件今年最想完成的小事",
  "下一次重逢，各自偷偷给对方挑一件 50 元以内的小礼物",
  "认真写下这周最想感谢对方的三件小事，发在今晚的语音前"
];

const CITY_SOUVENIR_MAP = {
  太原: { id: "suv_taiyuan", city: "太原", name: "晋祠古柏小盆景", icon: "pine", desc: "来自龙城太原的温暖重逢纪念" },
  上海: { id: "suv_shanghai", city: "上海", name: "梧桐复古小台灯", icon: "lamp", desc: "来自申城梧桐树下的晚风纪念" },
  杭州: { id: "suv_hangzhou", city: "杭州", name: "西湖青瓷小茶盏", icon: "tea", desc: "烟雨西湖畔的慢时光" },
  北京: { id: "suv_beijing", city: "北京", name: "红墙银杏铜书签", icon: "leaf", desc: "北平秋色里的并肩同行" },
  成都: { id: "suv_chengdu", city: "成都", name: "竹编小熊猫茶宠", icon: "tea", desc: "锦官城里的安逸烟火气" },
  青岛: { id: "suv_qingdao", city: "青岛", name: "海风贝壳风铃", icon: "shell", desc: "听见海浪拍岸的夏日约定" },
  厦门: { id: "suv_xiamen", city: "厦门", name: "鼓浪屿贝壳风铃", icon: "shell", desc: "海岛阳光与咸湿海风" },
  南京: { id: "suv_nanjing", city: "南京", name: "紫金山梧桐标本", icon: "leaf", desc: "金陵城里的温柔秋日" },
  苏州: { id: "suv_suzhou", city: "苏州", name: "平江路桂花香囊", icon: "flower", desc: "江南小桥流水的甜香" }
};

const textEncoder = new TextEncoder();

function cleanStr(val, maxLen = 500) {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

function parseOptionalCoord(val, min, max) {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function normalizeDateRange(startDate, endDate) {
  const s = cleanDate(startDate);
  const e = cleanDate(endDate);
  if (!s) return { startDate: e || getBeijingToday(), endDate: e || getBeijingToday() };
  if (!e) return { startDate: s, endDate: s };
  return e < s ? { startDate: e, endDate: s } : { startDate: s, endDate: e };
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
    crossSubdomain ? "SameSite=Lax" : "SameSite=Strict",
    `Max-Age=${maxAgeSeconds}`
  ];
  if (isHttps) attrs.push("Secure");
  return attrs.join("; ");
}

function buildClearPartnerCookie(isHttps, crossSubdomain = false) {
  const attrs = [
    `${PARTNER_COOKIE}=`,
    "Path=/api/journal/withnana",
    "HttpOnly",
    crossSubdomain ? "SameSite=Lax" : "SameSite=Strict",
    "Max-Age=0"
  ];
  if (isHttps) attrs.push("Secure");
  return attrs.join("; ");
}

async function d1BatchRead(db, stmts) {
  if (!stmts || !stmts.length) return [];
  if (typeof db.batch === "function") return db.batch(stmts);
  const out = [];
  for (const s of stmts) out.push(await s.all());
  return out;
}

async function patchCottagePrefsKeys(db, patchObj, nowIso = new Date().toISOString(), extraSetSql = "", extraBinds = [], extraWhereSql = "", extraWhereBinds = []) {
  const entries = Object.entries(patchObj || {}).filter(([k, v]) => /^[A-Za-z0-9_]+$/.test(k) && v !== undefined);
  if (!entries.length && !extraSetSql) return null;
  let expr = "CASE WHEN json_valid(prefs_json) AND json_type(prefs_json) = 'object' THEN prefs_json ELSE '{}' END";
  const binds = [];
  if (entries.length) {
    const args = [];
    for (const [k, v] of entries) {
      args.push(`'$.${k}'`, "json(?)");
      binds.push(JSON.stringify(v));
    }
    expr = `json_set(${expr}, ${args.join(", ")})`;
  }
  const setParts = [`prefs_json = ${expr}`, "updated_at = ?"];
  binds.push(nowIso);
  if (extraSetSql) {
    setParts.push(extraSetSql);
    binds.push(...extraBinds);
  }
  const whereClause = extraWhereSql ? `id = 'cottage_v2_main' AND (${extraWhereSql})` : "id = 'cottage_v2_main'";
  binds.push(...extraWhereBinds);
  return db
    .prepare(`UPDATE wn_cottage_v2 SET ${setParts.join(", ")} WHERE ${whereClause} RETURNING *`)
    .bind(...binds)
    .first();
}

async function consumeWebAuthnChallenge(db, challengeId) {
  try {
    return await db
      .prepare("DELETE FROM wn_webauthn_challenges WHERE id = ? RETURNING id, challenge, purpose, role, expires_at")
      .bind(challengeId)
      .first();
  } catch {
    const row = await db
      .prepare("SELECT id, challenge, purpose, role, expires_at FROM wn_webauthn_challenges WHERE id = ?")
      .bind(challengeId)
      .first();
    if (!row) return null;
    const del = await db.prepare("DELETE FROM wn_webauthn_challenges WHERE id = ?").bind(challengeId).run();
    return del?.meta?.changes ? row : null;
  }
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
    `CREATE INDEX IF NOT EXISTS idx_wn_photos_wish ON wn_photos(wish_id)`,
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
    `CREATE INDEX IF NOT EXISTS idx_wn_letters_recipient_open ON wn_letters(recipient, is_opened, unlock_date)`,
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
    `CREATE INDEX IF NOT EXISTS idx_wn_wishes_status ON wn_wishes(status, created_at DESC)`,
    `CREATE TABLE IF NOT EXISTS wn_home_state (
      id TEXT PRIMARY KEY,
      warmth INTEGER NOT NULL DEFAULT 120,
      total_warmth_earned INTEGER NOT NULL DEFAULT 120,
      plant_exp INTEGER NOT NULL DEFAULT 15,
      decor_json TEXT NOT NULL DEFAULT '{}',
      unlocked_json TEXT NOT NULL DEFAULT '[]',
      goodnight_json TEXT NOT NULL DEFAULT '{}',
      focus_json TEXT NOT NULL DEFAULT '{}',
      vinyl_json TEXT NOT NULL DEFAULT '{}',
      fortune_json TEXT NOT NULL DEFAULT '{}',
      co_care_date TEXT NOT NULL DEFAULT '',
      co_care_him INTEGER NOT NULL DEFAULT 0,
      co_care_her INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS wn_pets (
      id TEXT PRIMARY KEY,
      species TEXT NOT NULL,
      name TEXT NOT NULL,
      breed TEXT NOT NULL,
      accessory TEXT NOT NULL DEFAULT 'none',
      exp INTEGER NOT NULL DEFAULT 18,
      affection INTEGER NOT NULL DEFAULT 72,
      satiety INTEGER NOT NULL DEFAULT 84,
      mood TEXT NOT NULL DEFAULT 'cozy',
      last_fed_at TEXT NOT NULL DEFAULT '',
      last_fed_by TEXT NOT NULL DEFAULT '',
      last_pet_at TEXT NOT NULL DEFAULT '',
      last_pet_by TEXT NOT NULL DEFAULT '',
      last_play_at TEXT NOT NULL DEFAULT '',
      last_play_by TEXT NOT NULL DEFAULT '',
      visit_json TEXT NOT NULL DEFAULT '{}',
      postcards_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS wn_pet_logs (
      id TEXT PRIMARY KEY,
      actor TEXT NOT NULL DEFAULT 'him',
      pet_id TEXT NOT NULL DEFAULT '',
      action_type TEXT NOT NULL DEFAULT 'care',
      message TEXT NOT NULL,
      warmth_delta INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_wn_pet_logs_created ON wn_pet_logs(created_at DESC)`,
    `CREATE TABLE IF NOT EXISTS wn_cottage_v2 (
      id TEXT PRIMARY KEY,
      cups_json TEXT NOT NULL DEFAULT '{}',
      notes_json TEXT NOT NULL DEFAULT '[]',
      prefs_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS login_attempts (
      ip_key TEXT PRIMARY KEY,
      fail_count INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS wn_sessions (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL DEFAULT 'her',
      auth_via TEXT NOT NULL DEFAULT 'token',
      device_label TEXT NOT NULL DEFAULT 'iPhone Safari',
      ip_city TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      revoked_at TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE INDEX IF NOT EXISTS idx_wn_sessions_role ON wn_sessions(role, revoked_at, expires_at)`,
    `CREATE TABLE IF NOT EXISTS wn_passkeys (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      device_name TEXT NOT NULL DEFAULT 'iPhone 面容 ID',
      public_key_jwk TEXT NOT NULL,
      sign_count INTEGER NOT NULL DEFAULT 0,
      transports TEXT NOT NULL DEFAULT 'internal',
      created_at TEXT NOT NULL,
      last_used_at TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE INDEX IF NOT EXISTS idx_wn_passkeys_role ON wn_passkeys(role)`,
    `CREATE TABLE IF NOT EXISTS wn_webauthn_challenges (
      id TEXT PRIMARY KEY,
      challenge TEXT NOT NULL,
      purpose TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT '',
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_wn_challenges_expires ON wn_webauthn_challenges(expires_at)`,
    `CREATE TABLE IF NOT EXISTS wn_device_invites (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      target_role TEXT NOT NULL DEFAULT 'her',
      label TEXT NOT NULL DEFAULT '',
      expires_at INTEGER NOT NULL,
      used_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_wn_device_invites_expires ON wn_device_invites(expires_at)`
  ];
  if (typeof db.batch === "function") {
    await db.batch(stmts.map((sql) => db.prepare(sql)));
  } else {
    for (const sql of stmts) {
      await db.prepare(sql).run();
    }
  }
}

// Store ONLY completion readiness (WeakSet), NEVER an in-flight Promise!
// In Cloudflare Workers, caching an in-flight Promise across requests causes a canceled cold request
// to permanently poison the isolate with cross-request IoContext errors (instant 1ms HTTP 500s).
const coupleDataReadyByDb = new WeakSet();

async function ensureSeedCoupleData(db) {
  if (!db || coupleDataReadyByDb.has(db)) return;
  // 1-query read-only fast path: avoids 29 sequential DDL/seed D1 RPCs per isolate
  // (prevents hitting Cloudflare Workers' 50-subrequest limit on /bootstrap!)
  try {
    const probe = await db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN (
             'wn_profile','wn_reunions','wn_photos','wn_letters','wn_prompts','wn_wishes',
             'wn_home_state','wn_pets','wn_pet_logs','wn_cottage_v2','login_attempts',
             'wn_sessions','wn_passkeys','wn_webauthn_challenges','wn_device_invites'
           )) AS tbl_cnt,
           (SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name IN (
             'idx_wn_photos_wish','idx_wn_letters_recipient_open','idx_wn_challenges_expires','idx_wn_device_invites_expires'
           )) AS idx_cnt,
           (SELECT COUNT(*) FROM wn_profile WHERE id = 'couple_main') AS has_profile,
           (SELECT COUNT(*) FROM wn_home_state WHERE id = 'home_main') AS has_home,
           (SELECT COUNT(*) FROM wn_cottage_v2 WHERE id = 'cottage_v2_main') AS has_v2,
           (SELECT COUNT(*) FROM wn_pets) AS pet_cnt`
      )
      .first();
    if (
      probe &&
      Number(probe.tbl_cnt) >= 15 &&
      Number(probe.idx_cnt) >= 4 &&
      Number(probe.has_profile) >= 1 &&
      Number(probe.has_home) >= 1 &&
      Number(probe.has_v2) >= 1 &&
      Number(probe.pet_cnt) >= 1
    ) {
      coupleDataReadyByDb.add(db);
      return;
    }
  } catch {
    // Fresh/unmigrated DB — fall through to batched DDL + initial seed
  }
  await ensureWithNanaTables(db);
  await seedInitialRows(db);
  coupleDataReadyByDb.add(db);
}

async function seedInitialRows(db) {
  const now = new Date().toISOString();
  const existing = await db.prepare("SELECT id FROM wn_profile WHERE id = 'couple_main'").first();
  if (!existing) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO wn_profile
         (id, site_title, subtitle, start_date, him_name, him_city, him_lat, him_lon, him_status, him_status_emoji,
          her_name, her_city, her_lat, her_lon, her_status, her_status_emoji, milestones_json, forget_me_not_json, updated_at)
         VALUES ('couple_main', '千里暖居 · 栖光', '上海 ⇄ 太原 · 千里共一盏暖灯', '',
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

  const homeRow = await db.prepare("SELECT id FROM wn_home_state WHERE id = 'home_main'").first();
  if (!homeRow) {
    const defaultUnlocked = [
      "wallpaper:ivory_french",
      "nest:knit_cloud",
      "plant:tulip",
      "lamp:pleated_warm",
      "garland:fairy_lights",
      "garland:none",
      "fireplace:hearth_warm",
      "acc:none",
      "acc:backpack"
    ];
    await db
      .prepare(
        `INSERT OR IGNORE INTO wn_home_state
         (id, warmth, total_warmth_earned, plant_exp, decor_json, unlocked_json, goodnight_json, focus_json, vinyl_json, fortune_json, updated_at)
         VALUES ('home_main', 120, 120, 15, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        JSON.stringify(DEFAULT_HOME_DECOR),
        JSON.stringify(defaultUnlocked),
        JSON.stringify({ active: false, by: "", note: "", at: "" }),
        JSON.stringify({ him: { active: false, label: "", endsAt: "", startedAt: "" }, her: { active: false, label: "", endsAt: "", startedAt: "" } }),
        JSON.stringify({ sound: "fireplace", trackTitle: "坂本龙一 · Aqua", sharedBy: "him", updatedAt: now }),
        JSON.stringify({ customSlips: [], lastDrawn: null }),
        now
      )
      .run();
  }

  const petCnt = await db.prepare("SELECT COUNT(*) AS cnt FROM wn_pets").first();
  if (!petCnt || Number(petCnt.cnt) === 0) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO wn_pets
         (id, species, name, breed, accessory, exp, affection, satiety, mood, visit_json, postcards_json, updated_at)
         VALUES ('pet_cat', 'cat', '糯米', 'orange', 'none', 18, 76, 86, 'cozy', '{}', '[]', ?)`
      )
      .bind(now)
      .run();
    await db
      .prepare(
        `INSERT OR IGNORE INTO wn_pets
         (id, species, name, breed, accessory, exp, affection, satiety, mood, visit_json, postcards_json, updated_at)
         VALUES ('pet_dog', 'dog', '豆包', 'shiba', 'none', 18, 78, 86, 'cozy', '{}', '[]', ?)`
      )
      .bind(now)
      .run();
    await db
      .prepare(
        `INSERT OR IGNORE INTO wn_pet_logs (id, actor, pet_id, action_type, message, warmth_delta, created_at)
         VALUES ('log_seed_1', 'pet', 'pet_cat', 'welcome', '糯米和豆包已经搬进你们的暖象牙木屋，正窝在圆形地毯上等你们回家 ✦', 0, ?)`
      )
      .bind(now)
      .run();
  }

  const v2Row = await db.prepare("SELECT id FROM wn_cottage_v2 WHERE id = 'cottage_v2_main'").first();
  if (!v2Row) {
    const starterNotes = [
      { id: "note_seed_1", author: "him", text: "上海的风很轻，太原记得多穿一点呀 ✦", color: "butter", tilt: -2.4, createdAt: now }
    ];
    await db
      .prepare(
        `INSERT OR IGNORE INTO wn_cottage_v2 (id, cups_json, notes_json, prefs_json, updated_at)
         VALUES ('cottage_v2_main', ?, ?, ?, ?)`
      )
      .bind(
        JSON.stringify({ him: { drink: "", emoji: "", at: "" }, her: { drink: "", emoji: "", at: "" }, lastClinkAt: "" }),
        JSON.stringify(starterNotes),
        JSON.stringify({ curtainsOpen: true, windowMode: "split", mixer: { fireplace: 0.45, rain: 0, purr: 0, piano: 0.35 } }),
        now
      )
      .run();
  }
}

async function loadCottageV2Raw(db) {
  await ensureSeedCoupleData(db);
  return await db.prepare("SELECT * FROM wn_cottage_v2 WHERE id = 'cottage_v2_main'").first();
}

function normalizeWallFrameEntry(val) {
  if (!val) return { id: "", x: 50, y: 26, zoom: 1 };
  if (typeof val === "string") {
    return { id: cleanStr(val, 48), x: 50, y: 26, zoom: 1 };
  }
  if (typeof val === "object") {
    const id = cleanStr(val.id || "", 48);
    const x = Number.isFinite(Number(val.x)) ? Math.max(0, Math.min(100, Math.round(Number(val.x)))) : 50;
    const y = Number.isFinite(Number(val.y)) ? Math.max(0, Math.min(100, Math.round(Number(val.y)))) : 26;
    const zoom = Number.isFinite(Number(val.zoom)) ? Math.max(1, Math.min(2.4, Math.round(Number(val.zoom) * 100) / 100)) : 1;
    return { id, x, y, zoom };
  }
  return { id: "", x: 50, y: 26, zoom: 1 };
}

const VALID_FESTIVAL_THEMES = [
  "auto", "none",
  "spring", "lantern", "valentine", "qingming", "labor", "dragonboat",
  "qixi", "midautumn", "national", "double9", "halloween", "solstice",
  "christmas", "newyear", "birthday", "reunion"
];

async function appendOwnerJournalSso(resp, isOwner, helpers) {
  if (!isOwner || typeof helpers?.issueOwnerJournalCookie !== "function") return resp;
  try {
    const jCookie = await helpers.issueOwnerJournalCookie();
    if (!jCookie) return resp;
    const headers = new Headers(resp.headers);
    headers.append("Set-Cookie", jCookie);
    return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers });
  } catch {
    return resp;
  }
}

async function getStudySummaryForOwner(db) {
  try {
    const today = getBeijingToday();
    const [todayRow, datesRes, totalRow, habitsRow, logsRow] = await Promise.all([
      db.prepare("SELECT COUNT(*) AS cnt, COALESCE(SUM(word_count), 0) AS words FROM entries WHERE entry_date = ?").bind(today).first(),
      db.prepare("SELECT DISTINCT entry_date FROM entries ORDER BY entry_date DESC LIMIT 60").all(),
      db.prepare("SELECT COUNT(*) AS cnt FROM entries").first(),
      db.prepare("SELECT COUNT(*) AS cnt FROM habits WHERE archived = 0").first(),
      db.prepare("SELECT COUNT(*) AS cnt FROM habit_logs WHERE log_date = ? AND completed = 1").bind(today).first()
    ]);
    const dateSet = new Set((datesRes?.results || []).map((r) => String(r.entry_date || "")));
    const todayWritten = Number(todayRow?.cnt || 0) > 0;
    let streakDays = 0;
    const baseMs = Date.parse(`${today}T12:00:00+08:00`);
    const startOffset = todayWritten ? 0 : 1;
    for (let i = startOffset; i < 60; i++) {
      const iso = new Date(baseMs - i * 86400 * 1000 + 8 * 3600 * 1000).toISOString().slice(0, 10);
      if (dateSet.has(iso)) streakDays++;
      else break;
    }
    return {
      todayWritten,
      todayWordCount: Number(todayRow?.words || 0),
      streakDays,
      habitsDone: Number(logsRow?.cnt || 0),
      habitsTotal: Number(habitsRow?.cnt || 0),
      totalEntries: Number(totalRow?.cnt || 0)
    };
  } catch {
    return null;
  }
}

const COTTAGE_VISIT_DEBOUNCE_MS = 60 * 60 * 1000;
const COTTAGE_VISIT_LOG_WINDOW_MS = 3 * 24 * 3600 * 1000;

function normalizeCityCovers(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= 120) break;
    const ck = cleanStr(k, 32);
    const pid = cleanStr(v || "", 60);
    if (ck && pid) {
      out[ck] = pid;
      count++;
    }
  }
  return out;
}

function normalizeVisitBook(raw, today) {
  const src = raw && typeof raw === "object" ? raw : {};
  const nowMs = Date.now();
  const cutoffMs = nowMs - COTTAGE_VISIT_LOG_WINDOW_MS;
  const cleanSide = (s) => {
    const count = Math.max(0, Math.floor(Number(s?.count) || 0));
    const todayDate = cleanDate(s?.todayDate || "");
    const todayCount = todayDate === today ? Math.max(0, Math.floor(Number(s?.todayCount) || 0)) : 0;
    const lastAt = typeof s?.lastAt === "string" && s.lastAt.length <= 40 ? s.lastAt : "";
    return { count, todayCount, todayDate: todayDate === today ? today : todayDate, lastAt };
  };
  const rawLogs = Array.isArray(src.logs) ? src.logs : [];
  const logs = rawLogs
    .map((item) => ({
      role: item?.role === "her" ? "her" : "him",
      at: typeof item?.at === "string" && item.at.length <= 40 ? item.at : "",
      city: cleanStr(item?.city || "", 24)
    }))
    .filter((item) => {
      if (!item.at) return false;
      const ms = Date.parse(item.at);
      return Number.isFinite(ms) && ms >= cutoffMs;
    })
    .slice(0, 60);
  return {
    him: cleanSide(src.him),
    her: cleanSide(src.her),
    logs
  };
}

async function recordCottageVisit(db, v2Row, viewerRole, city = "") {
  try {
    const role = viewerRole === "her" ? "her" : "him";
    const today = getBeijingToday();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const existingRaw = parseJsonSafe(v2Row?.prefs_json, {});
    const book = normalizeVisitBook(existingRaw?.visitBook, today);
    const side = book[role];
    const lastMs = side.lastAt ? Date.parse(side.lastAt) : NaN;
    const isNewDay = side.todayDate !== today;
    const shouldIncrement = !side.lastAt || !Number.isFinite(lastMs) || isNewDay || nowMs - lastMs >= COTTAGE_VISIT_DEBOUNCE_MS;
    if (!shouldIncrement) {
      return { v2Row, recorded: false };
    }
    const nextSide = {
      count: side.count + 1,
      todayCount: isNewDay ? 1 : side.todayCount + 1,
      todayDate: today,
      lastAt: nowIso
    };
    const nextLogs = [{ role, at: nowIso, city: cleanStr(city || "", 24) }, ...book.logs].slice(0, 60);
    const nextBook = {
      him: role === "him" ? nextSide : book.him,
      her: role === "her" ? nextSide : book.her,
      logs: nextLogs
    };
    const freshRow = await patchCottagePrefsKeys(db, { visitBook: nextBook }, nowIso);
    return {
      v2Row: freshRow || { ...(v2Row || { id: "cottage_v2_main" }), prefs_json: JSON.stringify({ ...(existingRaw && typeof existingRaw === "object" ? existingRaw : {}), visitBook: nextBook }), updated_at: nowIso },
      recorded: true
    };
  } catch {
    return { v2Row, recorded: false };
  }
}

const COTTAGE_PRESENCE_TTL_MS = 35 * 1000;
const VALID_PRESENCE_SPACES = new Set(["cottage", "gym", "study"]);

function normalizePresenceSpace(raw, isOwner = true) {
  const s = String(raw || "").trim().toLowerCase();
  if (!VALID_PRESENCE_SPACES.has(s)) return "cottage";
  if (s === "study" && !isOwner) return "cottage";
  return s;
}

function normalizePresenceSide(raw, nowMs = Date.now()) {
  const src = raw && typeof raw === "object" ? raw : {};
  const activeAtMs = Math.max(0, Math.floor(Number(src.activeAtMs) || 0));
  const enteredAtMs = Math.max(0, Math.floor(Number(src.enteredAtMs) || 0));
  const spaceSinceMs = Math.max(0, Math.floor(Number(src.spaceSinceMs) || enteredAtMs || 0));
  const waveAtMs = Math.max(0, Math.floor(Number(src.waveAtMs) || 0));
  const waveCount = Math.max(0, Math.floor(Number(src.waveCount) || 0));
  const sessionId = cleanStr(src.sessionId || "", 48);
  const rawSpace = String(src.space || "").trim().toLowerCase();
  const lastSpace = VALID_PRESENCE_SPACES.has(rawSpace) ? rawSpace : "cottage";
  const rawWaveSpace = String(src.waveFromSpace || "").trim().toLowerCase();
  const waveFromSpace = VALID_PRESENCE_SPACES.has(rawWaveSpace) ? rawWaveSpace : "";
  const online = activeAtMs > 0 && nowMs - activeAtMs <= COTTAGE_PRESENCE_TTL_MS;
  return {
    activeAtMs,
    enteredAtMs,
    spaceSinceMs,
    sessionId,
    space: online ? lastSpace : "",
    lastSpace,
    waveAtMs,
    waveCount,
    waveFromSpace,
    online
  };
}

function deriveCottagePresence(prefsRaw, viewerRole = "", nowMs = Date.now()) {
  const src = prefsRaw && typeof prefsRaw === "object" ? prefsRaw : {};
  const him = normalizePresenceSide(src.presenceHim, nowMs);
  const her = normalizePresenceSide(src.presenceHer, nowMs);
  const role = viewerRole === "her" ? "her" : viewerRole === "him" ? "him" : "";
  const partnerRole = role ? (role === "him" ? "her" : "him") : "";
  const mySide = role === "her" ? her : role === "him" ? him : null;
  const partnerSide = partnerRole === "her" ? her : partnerRole === "him" ? him : null;
  return {
    him,
    her,
    bothOnline: Boolean(him.online && her.online),
    bothInSameSpace: Boolean(him.online && her.online && him.space && him.space === her.space),
    partnerRole,
    partnerOnline: Boolean(partnerSide?.online),
    partnerSpace: partnerSide?.online ? partnerSide.space : "",
    partnerSpaceSinceMs: partnerSide?.online ? (partnerSide.spaceSinceMs || partnerSide.enteredAtMs || 0) : 0,
    partnerEnteredAtMs: partnerSide?.enteredAtMs || 0,
    partnerSessionId: partnerSide?.sessionId || "",
    partnerWaveAtMs: partnerSide?.waveAtMs || 0,
    partnerWaveCount: partnerSide?.waveCount || 0,
    partnerWaveFromSpace: partnerSide?.waveFromSpace || "",
    myOnline: Boolean(mySide?.online),
    mySpace: mySide?.online ? mySide.space : "",
    serverNowMs: nowMs
  };
}

async function touchCottagePresence(
  db,
  v2Row,
  viewerRole,
  { state = "heartbeat", sessionId = "", space = "cottage", isOwner = true } = {}
) {
  const nowMs = Date.now();
  const role = viewerRole === "her" ? "her" : "him";
  const key = role === "her" ? "presenceHer" : "presenceHim";
  const jsonPath = role === "her" ? "$.presenceHer" : "$.presenceHim";
  const rawSpace = String(space || "").trim().toLowerCase();
  const hasExplicitSpace = VALID_PRESENCE_SPACES.has(rawSpace);
  const safeSpace = normalizePresenceSpace(rawSpace || "cottage", isOwner && role === "him");
  try {
    const existingRaw = parseJsonSafe(v2Row?.prefs_json, {});
    const cur = normalizePresenceSide(existingRaw?.[key], nowMs);
    const cleanSid = cleanStr(sessionId || "", 48) || cur.sessionId || genId("cp");
    let nextSide;
    if (state === "leave") {
      // Guard against stale pagehide/sendBeacon leave arriving AFTER user navigated to another space!
      const sidMismatch = Boolean(sessionId && cur.sessionId && cleanSid !== cur.sessionId);
      const spaceMismatch = Boolean(hasExplicitSpace && cur.online && cur.lastSpace && cur.lastSpace !== safeSpace);
      if (sidMismatch || spaceMismatch) {
        return {
          v2Row,
          presence: deriveCottagePresence(existingRaw, role, nowMs)
        };
      }
      nextSide = {
        activeAtMs: 0,
        enteredAtMs: cur.enteredAtMs,
        spaceSinceMs: cur.spaceSinceMs,
        sessionId: cur.sessionId,
        space: cur.lastSpace || safeSpace,
        waveAtMs: cur.waveAtMs,
        waveCount: cur.waveCount,
        waveFromSpace: cur.waveFromSpace
      };
    } else if (state === "wave") {
      const effectiveSpace = hasExplicitSpace ? safeSpace : (cur.lastSpace || "cottage");
      const spaceChanged = cur.online && cur.lastSpace !== effectiveSpace;
      nextSide = {
        activeAtMs: nowMs,
        enteredAtMs: cur.online && cur.enteredAtMs ? cur.enteredAtMs : nowMs,
        spaceSinceMs: !cur.online || spaceChanged ? nowMs : (cur.spaceSinceMs || cur.enteredAtMs || nowMs),
        sessionId: cleanSid,
        space: effectiveSpace,
        waveAtMs: nowMs,
        waveCount: cur.waveCount + 1,
        waveFromSpace: effectiveSpace
      };
    } else if (state === "enter") {
      const spaceChanged = cur.online && cur.lastSpace !== safeSpace;
      const isFreshSession = !cur.online || spaceChanged || (sessionId && cleanSid !== cur.sessionId);
      nextSide = {
        activeAtMs: nowMs,
        enteredAtMs: isFreshSession ? nowMs : (cur.enteredAtMs || nowMs),
        spaceSinceMs: !cur.online || spaceChanged ? nowMs : (cur.spaceSinceMs || cur.enteredAtMs || nowMs),
        sessionId: cleanSid,
        space: safeSpace,
        waveAtMs: cur.waveAtMs,
        waveCount: cur.waveCount,
        waveFromSpace: cur.waveFromSpace
      };
    } else {
      // heartbeat: preserve sessionId & enteredAtMs while in same space; refresh spaceSinceMs on room transitions
      const spaceChanged = cur.online && cur.lastSpace !== safeSpace;
      nextSide = {
        activeAtMs: nowMs,
        enteredAtMs: cur.online && !spaceChanged && cur.enteredAtMs ? cur.enteredAtMs : nowMs,
        spaceSinceMs: cur.online && !spaceChanged && cur.spaceSinceMs ? cur.spaceSinceMs : nowMs,
        sessionId: cur.online && !spaceChanged && cur.sessionId ? cur.sessionId : cleanSid,
        space: safeSpace,
        waveAtMs: cur.waveAtMs,
        waveCount: cur.waveCount,
        waveFromSpace: cur.waveFromSpace
      };
    }
    // Atomic per-role JSON field update so concurrent him/her heartbeats NEVER clobber each other or periodCare/rugSecret!
    await db
      .prepare(
        `UPDATE wn_cottage_v2
         SET prefs_json = json_set(
           CASE WHEN json_valid(prefs_json) AND json_type(prefs_json) = 'object' THEN prefs_json ELSE '{}' END,
           '${jsonPath}',
           json(?)
         )
         WHERE id = 'cottage_v2_main'`
      )
      .bind(JSON.stringify(nextSide))
      .run();
    const freshRow = await db.prepare("SELECT * FROM wn_cottage_v2 WHERE id = 'cottage_v2_main'").first();
    const effectiveRow = freshRow || v2Row;
    const freshPrefs = parseJsonSafe(effectiveRow?.prefs_json, {});
    return {
      v2Row: effectiveRow,
      presence: deriveCottagePresence(freshPrefs, role, nowMs)
    };
  } catch {
    const fallbackPrefs = parseJsonSafe(v2Row?.prefs_json, {});
    return {
      v2Row,
      presence: deriveCottagePresence(fallbackPrefs, role, nowMs)
    };
  }
}

const DEFAULT_TAKEOUT_TEMPLATES = [
  {
    id: "tpl_ginger",
    label: "红糖姜茶外卖备注",
    text: "女生生理期喝的，麻烦一定做滚烫热的、去冰全糖，姜味暖一点，辛苦商家多套一个保温袋，谢谢！"
  },
  {
    id: "tpl_warm_meal",
    label: "清淡暖胃餐备注",
    text: "家里女生生理期，麻烦少油少辣、完全不要冰饮和生冷配菜，如果方便麻烦多给一小碗热汤，非常感谢！"
  },
  {
    id: "tpl_hot_milk_tea",
    label: "热奶茶/红豆鲜奶备注",
    text: "女生经期喝的，请做热饮（要烫一点不要温的）、少糖、去冰，有红豆或燕麦可以加一份，谢谢老板！"
  }
];

function normalizePeriodCare(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const cycleLength = Number.isFinite(Number(src.cycleLength))
    ? Math.max(21, Math.min(45, Math.round(Number(src.cycleLength))))
    : 28;
  const periodLength = Number.isFinite(Number(src.periodLength))
    ? Math.max(2, Math.min(10, Math.round(Number(src.periodLength))))
    : 5;
  const rawCycles = Array.isArray(src.cycles) ? src.cycles : [];
  const cycles = rawCycles
    .map((c) => {
      const startDate = cleanDate(c?.startDate || "");
      const endDateRaw = cleanDate(c?.endDate || "");
      const endDate = endDateRaw && startDate && endDateRaw >= startDate ? endDateRaw : "";
      if (!startDate) return null;
      return {
        id: cleanStr(c?.id || genId("cyc"), 40),
        startDate,
        endDate,
        pain: Number.isFinite(Number(c?.pain)) ? Math.max(0, Math.min(3, Math.round(Number(c.pain)))) : 0,
        mood: cleanStr(c?.mood || "", 24),
        note: cleanStr(c?.note || "", 120)
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
    .slice(0, 36);

  const dailyLogs = {};
  if (src.dailyLogs && typeof src.dailyLogs === "object" && !Array.isArray(src.dailyLogs)) {
    const entries = Object.entries(src.dailyLogs)
      .filter(([k]) => Boolean(cleanDate(k)))
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 90);
    for (const [dateKey, v] of entries) {
      if (!v || typeof v !== "object") continue;
      dailyLogs[dateKey] = {
        pain: Number.isFinite(Number(v.pain)) ? Math.max(0, Math.min(3, Math.round(Number(v.pain)))) : 0,
        mood: cleanStr(v.mood || "", 24),
        symptoms: Array.isArray(v.symptoms)
          ? [...new Set(v.symptoms.map((s) => cleanStr(s || "", 18)).filter(Boolean))].slice(0, 8)
          : [],
        note: cleanStr(v.note || "", 120),
        updatedAt: cleanStr(v.updatedAt || "", 40)
      };
    }
  }

  const rawSos = src.sos && typeof src.sos === "object" ? src.sos : null;
  const sos =
    rawSos && cleanStr(rawSos.id || "", 48)
      ? {
          id: cleanStr(rawSos.id || "", 48),
          active: Boolean(rawSos.active),
          at: cleanStr(rawSos.at || "", 40),
          pain: Number.isFinite(Number(rawSos.pain)) ? Math.max(0, Math.min(3, Math.round(Number(rawSos.pain)))) : 2,
          mood: cleanStr(rawSos.mood || "", 24),
          symptoms: Array.isArray(rawSos.symptoms)
            ? [...new Set(rawSos.symptoms.map((s) => cleanStr(s || "", 18)).filter(Boolean))].slice(0, 8)
            : [],
          note: cleanStr(rawSos.note || "", 140),
          respondedAt: cleanStr(rawSos.respondedAt || "", 40),
          responseDrink: cleanStr(rawSos.responseDrink || "", 32),
          responseEmoji: cleanStr(rawSos.responseEmoji || "", 8),
          responseText: cleanStr(rawSos.responseText || "", 140),
          updatedAtMs: Math.max(0, Math.floor(Number(rawSos.updatedAtMs) || 0))
        }
      : null;

  const rawTemplates = Array.isArray(src.takeoutTemplates) ? src.takeoutTemplates : [];
  const cleanedTemplates = rawTemplates
    .slice(0, 8)
    .map((t, idx) => ({
      id: cleanStr(t?.id || `tpl_${idx + 1}`, 36),
      label: cleanStr(t?.label || "", 28),
      text: cleanStr(t?.text || "", 220)
    }))
    .filter((t) => t.label && t.text);
  const takeoutTemplates = cleanedTemplates.length ? cleanedTemplates : DEFAULT_TAKEOUT_TEMPLATES.map((t) => ({ ...t }));

  const careHistory = (Array.isArray(src.careHistory) ? src.careHistory : [])
    .slice(0, 20)
    .map((h) => ({
      id: cleanStr(h?.id || "", 48),
      at: cleanStr(h?.at || "", 40),
      by: h?.by === "her" ? "her" : "him",
      type: ["tea_card", "takeout", "hug"].includes(h?.type) ? h.type : "tea_card",
      drink: cleanStr(h?.drink || "", 32),
      emoji: cleanStr(h?.emoji || "🫖", 8),
      message: cleanStr(h?.message || "", 140)
    }))
    .filter((h) => h.id && (h.drink || h.message));

  const crampLogs = (Array.isArray(src.crampLogs) ? src.crampLogs : [])
    .map((x) => {
      const date = cleanDate(x?.date || "");
      if (!date) return null;
      return {
        id: cleanStr(x?.id || genId("crmp"), 40),
        date,
        note: cleanStr(x?.note || "", 120)
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 36);
  const crampCheckSnoozeUntil = cleanDate(src.crampCheckSnoozeUntil || "");

  return {
    cycleLength,
    periodLength,
    cycles,
    crampLogs,
    crampCheckSnoozeUntil,
    dailyLogs,
    sos,
    takeoutTemplates,
    careHistory,
    updatedAtMs: Math.max(0, Math.floor(Number(src.updatedAtMs) || 0))
  };
}

function hydrateCottageV2(row, opts = {}) {
  const includeAudio = opts.includeAudio !== false;
  const cupsRaw = parseJsonSafe(row?.cups_json, {});
  const nowMs = Date.now();
  const sixHoursMs = 6 * 3600 * 1000;
  const cleanCup = (c) => {
    const at = c?.at || "";
    const fresh = Boolean(c?.drink) && Boolean(at) && nowMs - Date.parse(at) < sixHoursMs;
    return {
      drink: cleanStr(c?.drink || "", 24),
      emoji: cleanStr(c?.emoji || "", 6),
      at,
      steaming: fresh
    };
  };
  const himCup = cleanCup(cupsRaw?.him);
  const herCup = cleanCup(cupsRaw?.her);
  const notesRaw = parseJsonSafe(row?.notes_json, []);
  const notes = (Array.isArray(notesRaw) ? notesRaw : []).slice(0, 4).map((n) => ({
    id: cleanStr(n?.id || genId("nt"), 32),
    author: n?.author === "her" ? "her" : "him",
    text: cleanStr(n?.text || "", 72),
    color: ["butter", "blush", "sage", "sky"].includes(n?.color) ? n.color : "butter",
    tilt: Number.isFinite(Number(n?.tilt)) ? Math.max(-6, Math.min(6, Number(n.tilt))) : 0,
    createdAt: n?.createdAt || ""
  }));
  const prefsRaw = parseJsonSafe(row?.prefs_json, {});
  const mixRaw = prefsRaw?.mixer && typeof prefsRaw.mixer === "object" ? prefsRaw.mixer : {};
  const clampVol = (v, fb = 0) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(1, Number(v))) : fb);
  const rawFootprints = Array.isArray(prefsRaw?.footprints) ? prefsRaw.footprints : [];
  const footprints = rawFootprints
    .slice(0, 120)
    .map((fp) => ({
      id: cleanStr(fp?.id || genId("fp"), 40),
      city: cleanStr(fp?.city || "", 32),
      province: cleanStr(fp?.province || "", 32),
      lat: parseOptionalCoord(fp?.lat, -90, 90),
      lon: parseOptionalCoord(fp?.lon, -180, 180),
      status: fp?.status === "want" ? "want" : "visited",
      date: cleanDate(fp?.date || ""),
      note: cleanStr(fp?.note || "", 240),
      addedBy: fp?.addedBy === "her" ? "her" : "him",
      updatedAt: fp?.updatedAt || ""
    }))
    .filter((fp) => fp.city && fp.lat !== null && fp.lon !== null);
  const rawCheckin = prefsRaw?.dailyCheckin && typeof prefsRaw.dailyCheckin === "object" ? prefsRaw.dailyCheckin : {};
  const today = getBeijingToday();
  const streak = Number(rawCheckin.streak) || 0;
  const dailyCheckin = {
    streak,
    lastBothDate: cleanDate(rawCheckin.lastBothDate || ""),
    himToday: rawCheckin.himDate === today ? { mood: cleanStr(rawCheckin.himMood || "☀️", 8), note: cleanStr(rawCheckin.himNote || "", 60), at: rawCheckin.himAt || "" } : null,
    herToday: rawCheckin.herDate === today ? { mood: cleanStr(rawCheckin.herMood || "🌷", 8), note: cleanStr(rawCheckin.herNote || "", 60), at: rawCheckin.herAt || "" } : null
  };
  const rawSignals = Array.isArray(prefsRaw?.signals) ? prefsRaw.signals : [];
  const signals = rawSignals
    .slice(0, 24)
    .map((s) => ({
      id: cleanStr(s?.id || genId("sig"), 40),
      from: s?.from === "her" ? "her" : "him",
      to: s?.to === "her" ? "her" : "him",
      kind: ["kiss", "miss", "hug", "meal", "sleep", "note", "voice"].includes(s?.kind) ? s.kind : "miss",
      emoji: cleanStr(s?.emoji || "💕", 8),
      text: cleanStr(s?.text || "", 80),
      audioData:
        includeAudio && !s?.readAt && typeof s?.audioData === "string" && s.audioData.startsWith("data:audio/") && s.audioData.length <= 280000
          ? s.audioData
          : "",
      audioDuration: Number.isFinite(Number(s?.audioDuration)) ? Math.max(1, Math.min(20, Math.round(Number(s.audioDuration)))) : 0,
      replyToId: cleanStr(s?.replyToId || "", 40),
      createdAt: s?.createdAt || "",
      readAt: s?.readAt || ""
    }))
    .filter((s) => s.text || s.emoji || s.audioData);
  const rawPocket = Array.isArray(prefsRaw?.datePocket) ? prefsRaw.datePocket : [];
  const datePocket = rawPocket
    .slice(0, 60)
    .map((p) => ({
      id: cleanStr(p?.id || genId("dp"), 40),
      title: cleanStr(p?.title || "", 60),
      city: cleanStr(p?.city || "", 24),
      cat: ["food", "date", "movie", "trip"].includes(p?.cat) ? p.cat : "date",
      addedBy: p?.addedBy === "her" ? "her" : "him",
      done: Boolean(p?.done),
      doneAt: cleanDate(p?.doneAt || ""),
      createdAt: p?.createdAt || ""
    }))
    .filter((p) => p.title);
  const todaySignalsCount = signals.filter((s) => {
    if (!s.createdAt) return false;
    const ms = Date.parse(s.createdAt);
    if (!Number.isFinite(ms)) return false;
    return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10) === today;
  }).length;
  const rawLamp = prefsRaw?.lampState && typeof prefsRaw.lampState === "object" ? prefsRaw.lampState : null;
  const lampState =
    rawLamp && /^\d{4}-\d{2}-\d{2}$/.test(String(rawLamp.cycle || "")) && Number.isInteger(Number(rawLamp.level))
      ? {
          cycle: String(rawLamp.cycle),
          level: Math.max(0, Math.min(3, Number(rawLamp.level))),
          by: rawLamp.by === "her" ? "her" : "him",
          updatedAt: String(rawLamp.updatedAt || "")
        }
      : null;
  return {
    cups: {
      him: himCup,
      her: herCup,
      bothSteaming: himCup.steaming && herCup.steaming,
      lastClinkAt: cupsRaw?.lastClinkAt || ""
    },
    notes,
    footprints,
    dailyCheckin,
    signals,
    datePocket,
    todaySignalsCount,
    visitBook: normalizeVisitBook(prefsRaw?.visitBook, today),
    prefs: {
      curtainsOpen: prefsRaw?.curtainsOpen !== false,
      windowMode: ["split", "him", "her"].includes(prefsRaw?.windowMode) ? prefsRaw.windowMode : "split",
      festivalTheme: VALID_FESTIVAL_THEMES.includes(prefsRaw?.festivalTheme) ? prefsRaw.festivalTheme : "auto",
      lampState,
      wallFrames: {
        frame1: normalizeWallFrameEntry(prefsRaw?.wallFrames?.frame1),
        frame2: normalizeWallFrameEntry(prefsRaw?.wallFrames?.frame2),
        frame3: normalizeWallFrameEntry(prefsRaw?.wallFrames?.frame3)
      },
      cityCovers: normalizeCityCovers(prefsRaw?.cityCovers),
      mixer: {
        fireplace: clampVol(mixRaw.fireplace, 0.45),
        rain: clampVol(mixRaw.rain, 0),
        purr: clampVol(mixRaw.purr, 0),
        piano: clampVol(mixRaw.piano, 0.35)
      },
      music: {
        trackId: cleanStr(prefsRaw?.music?.trackId || "", 96),
        trackTitle: cleanStr(prefsRaw?.music?.trackTitle || "", 80),
        loopMode: ["list", "single", "shuffle"].includes(prefsRaw?.music?.loopMode) ? prefsRaw.music.loopMode : "shuffle",
        volume: clampVol(prefsRaw?.music?.volume, 0.28),
        backgroundPlay: prefsRaw?.music?.backgroundPlay !== false,
        autoPlayDaily: prefsRaw?.music?.autoPlayDaily === true,
        favorites: Array.isArray(prefsRaw?.music?.favorites)
          ? [...new Set(prefsRaw.music.favorites.map((id) => cleanStr(id || "", 96)).filter(Boolean))].slice(0, 500)
          : [],
        favoritesOnly: prefsRaw?.music?.favoritesOnly === true,
        liveSync:
          prefsRaw?.music?.liveSync && typeof prefsRaw.music.liveSync === "object"
            ? {
                playing: Boolean(prefsRaw.music.liveSync.playing),
                trackId: cleanStr(prefsRaw.music.liveSync.trackId || "", 96),
                trackTitle: cleanStr(prefsRaw.music.liveSync.trackTitle || "", 80),
                trackArtist: cleanStr(prefsRaw.music.liveSync.trackArtist || "", 60),
                positionSec: Math.max(0, Math.min(7200, Number(prefsRaw.music.liveSync.positionSec) || 0)),
                by: prefsRaw.music.liveSync.by === "her" ? "her" : "him",
                source: prefsRaw.music.liveSync.source === "study" ? "study" : "cottage",
                updatedAtMs: Math.max(0, Math.floor(Number(prefsRaw.music.liveSync.updatedAtMs) || 0))
              }
            : null
      },
      songNotes: (Array.isArray(prefsRaw?.songNotes) ? prefsRaw.songNotes : [])
        .slice(0, 60)
        .map((n) => ({
          id: cleanStr(n?.id || "", 48),
          song: cleanStr(n?.song || "", 72),
          artist: cleanStr(n?.artist || "", 48),
          message: cleanStr(n?.message || "", 160),
          by: n?.by === "her" ? "her" : "him",
          status: n?.status === "played" ? "played" : "wish",
          createdAt: cleanStr(n?.createdAt || "", 40),
          playedAt: cleanStr(n?.playedAt || "", 40)
        }))
        .filter((n) => n.id && n.song),
      rugSecrets: (() => {
        const normItem = (raw, fallbackBy, fallbackSpot = "rug") => {
          if (!raw || typeof raw !== "object" || !cleanStr(raw.id || "", 48)) return null;
          const validSpots = new Set(["rug", "frame1", "frame2", "left_art", "tapestry", "sofa", "turntable", "lamp", "vase", "fireplace", "mailbox", "olive"]);
          const sid = validSpots.has(raw.spotId) ? raw.spotId : fallbackSpot;
          return {
            id: cleanStr(raw.id || "", 48),
            spotId: sid,
            kind: ["stash_money", "love_note", "coupon", "candy"].includes(raw.kind) ? raw.kind : "stash_money",
            amount: Number.isFinite(Number(raw.amount))
              ? Math.max(0, Math.min(999999, Math.round(Number(raw.amount) * 100) / 100))
              : 0,
            stashCount: Math.max(1, Math.min(999, Math.floor(Number(raw.stashCount) || 1))),
            title: cleanStr(raw.title || "", 60),
            note: cleanStr(raw.note || "", 160),
            by: raw.by === "her" ? "her" : raw.by === "him" ? "him" : fallbackBy,
            createdAt: cleanStr(raw.createdAt || "", 40),
            status: ["hidden", "confiscated", "spared"].includes(raw.status) ? raw.status : "hidden",
            foundBy: raw.foundBy === "her" ? "her" : raw.foundBy === "him" ? "him" : "",
            foundAt: cleanStr(raw.foundAt || "", 40),
            replyNote: cleanStr(raw.replyNote || "", 160),
            peekedByPartner: Boolean(raw.peekedByPartner),
            peekedAt: cleanStr(raw.peekedAt || "", 40),
            updatedAtMs: Math.max(0, Math.floor(Number(raw.updatedAtMs) || 0))
          };
        };
        const rawMap = prefsRaw?.rugSecrets && typeof prefsRaw.rugSecrets === "object" ? prefsRaw.rugSecrets : null;
        let him = normItem(rawMap?.him, "him", "rug");
        let her = normItem(rawMap?.her, "her", "rug");
        if (!him && !her && prefsRaw?.rugSecret) {
          const legacy = normItem(prefsRaw.rugSecret, "him", "rug");
          if (legacy) {
            if (legacy.by === "her") her = legacy;
            else him = legacy;
          }
        }
        return { him, her };
      })(),
      hidingSpots: (() => {
        const validSpots = ["rug", "frame1", "frame2", "left_art", "tapestry", "sofa", "turntable", "lamp", "vase", "fireplace", "mailbox", "olive"];
        const normSpotItem = (raw, fallbackBy, spotId) => {
          if (!raw || typeof raw !== "object" || !cleanStr(raw.id || "", 48)) return null;
          return {
            id: cleanStr(raw.id || "", 48),
            spotId,
            kind: ["stash_money", "love_note", "coupon", "candy"].includes(raw.kind) ? raw.kind : "stash_money",
            amount: Number.isFinite(Number(raw.amount))
              ? Math.max(0, Math.min(999999, Math.round(Number(raw.amount) * 100) / 100))
              : 0,
            stashCount: Math.max(1, Math.min(999, Math.floor(Number(raw.stashCount) || 1))),
            title: cleanStr(raw.title || "", 60),
            note: cleanStr(raw.note || "", 160),
            by: raw.by === "her" ? "her" : raw.by === "him" ? "him" : fallbackBy,
            createdAt: cleanStr(raw.createdAt || "", 40),
            status: ["hidden", "confiscated", "spared"].includes(raw.status) ? raw.status : "hidden",
            foundBy: raw.foundBy === "her" ? "her" : raw.foundBy === "him" ? "him" : "",
            foundAt: cleanStr(raw.foundAt || "", 40),
            replyNote: cleanStr(raw.replyNote || "", 160),
            peekedByPartner: Boolean(raw.peekedByPartner),
            peekedAt: cleanStr(raw.peekedAt || "", 40),
            updatedAtMs: Math.max(0, Math.floor(Number(raw.updatedAtMs) || 0))
          };
        };
        const out = { him: {}, her: {} };
        const rawHS = prefsRaw?.hidingSpots && typeof prefsRaw.hidingSpots === "object" ? prefsRaw.hidingSpots : null;
        for (const role of ["him", "her"]) {
          const roleObj = rawHS?.[role] && typeof rawHS[role] === "object" ? rawHS[role] : {};
          for (const sid of validSpots) {
            const item = normSpotItem(roleObj[sid], role, sid);
            if (item) out[role][sid] = item;
          }
          if (!out[role].rug) {
            const leg = prefsRaw?.rugSecrets?.[role] || (prefsRaw?.rugSecret && (prefsRaw.rugSecret.by || "him") === role ? prefsRaw.rugSecret : null);
            const migrated = normSpotItem(leg, role, "rug");
            if (migrated) out[role].rug = migrated;
          }
        }
        return out;
      })(),
      rugSecret:
        prefsRaw?.rugSecret && typeof prefsRaw.rugSecret === "object" && cleanStr(prefsRaw.rugSecret.id || "", 48)
          ? {
              id: cleanStr(prefsRaw.rugSecret.id || "", 48),
              kind: ["stash_money", "love_note", "coupon", "candy"].includes(prefsRaw.rugSecret.kind)
                ? prefsRaw.rugSecret.kind
                : "stash_money",
              amount: Number.isFinite(Number(prefsRaw.rugSecret.amount))
                ? Math.max(0, Math.min(999999, Math.round(Number(prefsRaw.rugSecret.amount) * 100) / 100))
                : 0,
              stashCount: Math.max(1, Math.min(999, Math.floor(Number(prefsRaw.rugSecret.stashCount) || 1))),
              title: cleanStr(prefsRaw.rugSecret.title || "", 60),
              note: cleanStr(prefsRaw.rugSecret.note || "", 160),
              by: prefsRaw.rugSecret.by === "her" ? "her" : "him",
              createdAt: cleanStr(prefsRaw.rugSecret.createdAt || "", 40),
              status: ["hidden", "confiscated", "spared"].includes(prefsRaw.rugSecret.status)
                ? prefsRaw.rugSecret.status
                : "hidden",
              foundBy: prefsRaw.rugSecret.foundBy === "her" ? "her" : prefsRaw.rugSecret.foundBy === "him" ? "him" : "",
              foundAt: cleanStr(prefsRaw.rugSecret.foundAt || "", 40),
              replyNote: cleanStr(prefsRaw.rugSecret.replyNote || "", 160),
              peekedByPartner: Boolean(prefsRaw.rugSecret.peekedByPartner),
              peekedAt: cleanStr(prefsRaw.rugSecret.peekedAt || "", 40),
              updatedAtMs: Math.max(0, Math.floor(Number(prefsRaw.rugSecret.updatedAtMs) || 0))
            }
          : null,
      rugFund: Math.max(0, Math.min(999999, Math.round((Number(prefsRaw?.rugFund) || 0) * 100) / 100)),
      rugHistory: (Array.isArray(prefsRaw?.rugHistory) ? prefsRaw.rugHistory : [])
        .slice(0, 16)
        .map((h) => ({
          id: cleanStr(h?.id || "", 48),
          kind: ["stash_money", "love_note", "coupon", "candy"].includes(h?.kind) ? h.kind : "stash_money",
          amount: Number.isFinite(Number(h?.amount)) ? Math.max(0, Math.min(99999, Number(h.amount))) : 0,
          title: cleanStr(h?.title || "", 60),
          note: cleanStr(h?.note || "", 160),
          by: h?.by === "her" ? "her" : "him",
          status: h?.status === "spared" ? "spared" : "confiscated",
          foundBy: h?.foundBy === "her" ? "her" : "him",
          foundAt: cleanStr(h?.foundAt || "", 40),
          replyNote: cleanStr(h?.replyNote || "", 160)
        }))
        .filter((h) => h.id && h.title),
      periodCare: normalizePeriodCare(prefsRaw?.periodCare),
      petBowls: (() => {
        const raw = prefsRaw?.petBowls && typeof prefsRaw.petBowls === "object" ? prefsRaw.petBowls : null;
        if (!raw) return null;
        return {
          food: Number.isFinite(Number(raw.food)) ? Math.max(0, Math.min(2, Math.round(Number(raw.food)))) : 1,
          water: Number.isFinite(Number(raw.water)) ? Math.max(0, Math.min(2, Math.round(Number(raw.water)))) : 2,
          lastAction: ["refill_both", "refill_food", "refill_water", "eat", "drink"].includes(raw.lastAction)
            ? raw.lastAction
            : "",
          by: raw.by === "her" ? "her" : raw.by === "him" ? "him" : "",
          updatedAtMs: Math.max(0, Math.floor(Number(raw.updatedAtMs) || 0))
        };
      })()
    },
    presence: deriveCottagePresence(prefsRaw, "", Date.now()),
    updatedAt: row?.updated_at || ""
  };
}

function getPetStageInfo(exp) {
  const e = Math.max(0, Number(exp) || 0);
  const level = Math.min(20, 1 + Math.floor(e / 35));
  const stage = level <= 3 ? "初遇奶团" : level <= 7 ? "调皮少年" : level <= 12 ? "粘人搭档" : "守屋小天使";
  const nextLevelExp = level >= 20 ? e : level * 35;
  const curBaseExp = (level - 1) * 35;
  const progressPct = level >= 20 ? 100 : Math.min(100, Math.round(((e - curBaseExp) / 35) * 100));
  return { level, stage, nextLevelExp, progressPct };
}

function getPlantStageInfo(plantExp) {
  const e = Math.max(0, Number(plantExp) || 0);
  if (e < 30) return { stage: 1, name: "破土嫩芽", nextAt: 30 };
  if (e < 75) return { stage: 2, name: "舒展双叶", nextAt: 75 };
  if (e < 140) return { stage: 3, name: "含苞待放", nextAt: 140 };
  if (e < 240) return { stage: 4, name: "初绽花影", nextAt: 240 };
  return { stage: 5, name: "满枝繁花", nextAt: 240 };
}

function hydrateHome(row) {
  const decorRaw = parseJsonSafe(row?.decor_json, DEFAULT_HOME_DECOR);
  const decor = { ...DEFAULT_HOME_DECOR, ...(decorRaw && typeof decorRaw === "object" ? decorRaw : {}) };
  const unlocked = Array.isArray(parseJsonSafe(row?.unlocked_json, [])) ? parseJsonSafe(row?.unlocked_json, []) : [];
  const goodnight = parseJsonSafe(row?.goodnight_json, { active: false, by: "", note: "", at: "" });
  const focusRaw = parseJsonSafe(row?.focus_json, {});
  const nowMs = Date.now();
  const cleanFocusSide = (side) => {
    const active = Boolean(side?.active) && (!side?.endsAt || Date.parse(side.endsAt) > nowMs);
    return {
      active,
      label: cleanStr(side?.label || "", 40),
      startedAt: side?.startedAt || "",
      endsAt: side?.endsAt || ""
    };
  };
  const vinyl = parseJsonSafe(row?.vinyl_json, { sound: "fireplace", trackTitle: "坂本龙一 · Aqua", sharedBy: "him", updatedAt: "" });
  const fortuneRaw = parseJsonSafe(row?.fortune_json, { customSlips: [], lastDrawn: null });
  const today = getBeijingToday();
  const isTodayCare = row?.co_care_date === today;
  const coCareHim = isTodayCare && Boolean(row?.co_care_him);
  const coCareHer = isTodayCare && Boolean(row?.co_care_her);
  const plantExp = Math.max(0, Number(row?.plant_exp) || 0);
  return {
    warmth: Math.max(0, Number(row?.warmth) || 0),
    totalWarmthEarned: Math.max(0, Number(row?.total_warmth_earned) || 0),
    plantExp,
    plantStage: getPlantStageInfo(plantExp),
    decor,
    unlocked,
    goodnight: {
      active: Boolean(goodnight?.active),
      by: goodnight?.by || "",
      note: goodnight?.note || "",
      at: goodnight?.at || ""
    },
    focus: {
      him: cleanFocusSide(focusRaw?.him),
      her: cleanFocusSide(focusRaw?.her)
    },
    vinyl: {
      sound: ["fireplace", "rain", "vinyl", "purr", "off"].includes(vinyl?.sound) ? vinyl.sound : "fireplace",
      trackTitle: cleanStr(vinyl?.trackTitle || "坂本龙一 · Aqua", 60),
      sharedBy: vinyl?.sharedBy || "him",
      updatedAt: vinyl?.updatedAt || ""
    },
    fortune: {
      customSlips: Array.isArray(fortuneRaw?.customSlips) ? fortuneRaw.customSlips : [],
      lastDrawn: fortuneRaw?.lastDrawn || null
    },
    coCareToday: {
      date: today,
      him: coCareHim,
      her: coCareHer,
      doubleWarmthActive: coCareHim && coCareHer
    },
    updatedAt: row?.updated_at || ""
  };
}

function hydratePet(row) {
  const visitRaw = parseJsonSafe(row?.visit_json, {});
  const postcards = Array.isArray(parseJsonSafe(row?.postcards_json, [])) ? parseJsonSafe(row?.postcards_json, []) : [];
  const lastFedMs = row?.last_fed_at ? Date.parse(row.last_fed_at) : 0;
  const hoursSinceFed = lastFedMs > 0 ? Math.max(0, (Date.now() - lastFedMs) / 3600000) : 0;
  // Zero-guilt gentle resting satiety: NEVER drops below 58, NEVER starves or gets sick!
  const effectiveSatiety = Math.max(58, Math.min(100, Math.round((Number(row?.satiety) || 84) - hoursSinceFed * 0.9)));
  const effectiveAffection = Math.max(65, Math.min(100, Number(row?.affection) || 74));
  const stageInfo = getPetStageInfo(row?.exp);
  const visit = visitRaw && visitRaw.active
    ? {
        active: true,
        fromRole: visitRaw.fromRole || "him",
        toRole: visitRaw.toRole || "her",
        fromCity: visitRaw.fromCity || "上海",
        toCity: visitRaw.toCity || "太原",
        message: visitRaw.message || "",
        gift: visitRaw.gift || "",
        departedAt: visitRaw.departedAt || "",
        postcardId: visitRaw.postcardId || ""
      }
    : { active: false };
  return {
    id: row.id,
    species: row.species,
    name: row.name,
    breed: row.breed,
    accessory: row.accessory || "none",
    exp: Number(row.exp) || 0,
    ...stageInfo,
    affection: effectiveAffection,
    satiety: effectiveSatiety,
    mood: visit.active ? "visiting" : hoursSinceFed > 30 ? "sleepy" : row.mood || "cozy",
    lastFedAt: row.last_fed_at || "",
    lastFedBy: row.last_fed_by || "",
    lastPetAt: row.last_pet_at || "",
    lastPetBy: row.last_pet_by || "",
    lastPlayAt: row.last_play_at || "",
    lastPlayBy: row.last_play_by || "",
    visit,
    postcards: postcards.slice(0, 24),
    updatedAt: row.updated_at || ""
  };
}

function hydratePetLog(row) {
  return {
    id: row.id,
    actor: row.actor,
    petId: row.pet_id || "",
    actionType: row.action_type || "care",
    message: row.message,
    warmthDelta: Number(row.warmth_delta) || 0,
    createdAt: row.created_at
  };
}

function deriveCitySouvenirs(reunions) {
  const seen = new Set();
  const out = [];
  for (const r of reunions || []) {
    if (r.status === "planned") continue;
    const city = cleanStr(r.city || r.toCity || "", 24);
    if (!city || seen.has(city)) continue;
    seen.add(city);
    const preset = CITY_SOUVENIR_MAP[city];
    out.push(
      preset || {
        id: `suv_${city}`,
        city,
        name: `${city}时光纪念玻璃球`,
        icon: "globe",
        desc: `跨越山海在${city}相聚的珍藏纪念`
      }
    );
  }
  return out.slice(0, 8);
}

async function loadHomeRaw(db) {
  await ensureSeedCoupleData(db);
  return await db.prepare("SELECT * FROM wn_home_state WHERE id = 'home_main'").first();
}

async function appendPetLog(db, { actor = "him", petId = "", actionType = "care", message = "", warmthDelta = 0 }) {
  if (!message) return;
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO wn_pet_logs (id, actor, pet_id, action_type, message, warmth_delta, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(genId("log"), actor, petId, actionType, cleanStr(message, 220), Math.round(Number(warmthDelta) || 0), now)
    .run();
  await db
    .prepare(
      `DELETE FROM wn_pet_logs WHERE id NOT IN (SELECT id FROM wn_pet_logs ORDER BY created_at DESC LIMIT 40)`
    )
    .run();
}

async function pushCoupleChatEvent(db, { fromRole = "him", msgType = "cottage_event", textContent = "", payload = {} } = {}) {
  try {
    const from = fromRole === "her" ? "her" : "him";
    const to = from === "her" ? "him" : "her";
    const now = new Date().toISOString();
    const id = genId("gms");
    await db
      .prepare(
        `INSERT INTO gym_messages (id, from_role, to_role, msg_type, text_content, payload_json, reply_to_id, read_at, recalled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, '', '', 0, ?, ?)`
      )
      .bind(id, from, to, msgType, cleanStr(textContent, 180), JSON.stringify({ ...payload, reactions: {} }), now, now)
      .run();
  } catch {
    // Non-blocking
  }
}

async function rewardCottage(db, { actor = "him", warmthDelta = 0, plantDelta = 0, actionType = "memory", logMessage = "", petId = "" }) {
  await ensureSeedCoupleData(db);
  const now = new Date().toISOString();
  const wDelta = Math.round(Number(warmthDelta) || 0);
  const totalDelta = Math.max(0, wDelta);
  const pDelta = Math.round(Number(plantDelta) || 0);
  const updated = await db
    .prepare(
      `UPDATE wn_home_state
       SET warmth = MAX(0, warmth + ?),
           total_warmth_earned = MAX(0, total_warmth_earned + ?),
           plant_exp = MAX(0, plant_exp + ?),
           updated_at = ?
       WHERE id = 'home_main'
       RETURNING *`
    )
    .bind(wDelta, totalDelta, pDelta, now)
    .first();
  if (logMessage) {
    await appendPetLog(db, { actor, petId, actionType, message: logMessage, warmthDelta: wDelta });
  }
  return hydrateHome(updated || (await loadHomeRaw(db)));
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
  const himLat = parseOptionalCoord(row.him_lat, -90, 90) ?? 31.2304;
  const himLon = parseOptionalCoord(row.him_lon, -180, 180) ?? 121.4737;
  const herLat = parseOptionalCoord(row.her_lat, -90, 90) ?? 37.8706;
  const herLon = parseOptionalCoord(row.her_lon, -180, 180) ?? 112.5489;
  const rawTitle = cleanStr(row.site_title || "", 40);
  const siteTitle = !rawTitle || rawTitle === "与娜娜 · With Nana" ? "千里暖居 · 栖光" : rawTitle;
  const rawSub = cleanStr(row.subtitle || "", 100);
  const subtitle = !rawSub || rawSub === "上海 ⇄ 太原 · 跨越山海的每一次奔赴" ? "上海 ⇄ 太原 · 千里共一盏暖灯" : rawSub;
  return {
    siteTitle,
    subtitle,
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

function buildPhotoThumbUrl(row) {
  const v = encodeURIComponent(row.updated_at || row.created_at || "1");
  return `/api/journal/withnana/photos/${encodeURIComponent(row.id)}/thumb?v=${v}`;
}

function hydratePhoto(row, includeFull = true) {
  const today = getBeijingToday();
  const unlockDate = row.seal_unlock_date || "";
  const isSealed = Boolean(unlockDate && unlockDate > today);
  const resolvedThumb = isSealed
    ? ""
    : row.thumb_data
      ? row.thumb_data
      : row.has_thumb
        ? buildPhotoThumbUrl(row)
        : "";
  return {
    id: row.id,
    reunionId: row.reunion_id || null,
    wishId: row.wish_id || null,
    thumbData: resolvedThumb,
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

function timingSafeEqualStr(a, b) {
  const s1 = String(a || "");
  const s2 = String(b || "");
  const len = Math.max(s1.length, s2.length);
  let diff = s1.length ^ s2.length;
  for (let i = 0; i < len; i++) {
    diff |= (s1.charCodeAt(i) || 0) ^ (s2.charCodeAt(i) || 0);
  }
  return diff === 0 && s1.length > 0;
}

function randomHex(byteLen = 16) {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function normalizeCnPhone(raw) {
  let digits = String(raw || "").replace(/[^\d]/g, "");
  if (digits.length === 13 && digits.startsWith("861")) digits = digits.slice(2);
  return /^1[3-9]\d{9}$/.test(digits) ? digits : "";
}

function matchWhitelistedPhoneRole(rawPhone, env) {
  const phone = normalizeCnPhone(rawPhone);
  if (!phone) return null;
  const himPhone = normalizeCnPhone(env?.WITHNANA_HIM_PHONE || "");
  const herPhone = normalizeCnPhone(env?.WITHNANA_HER_PHONE || "");
  if (himPhone && timingSafeEqualStr(phone, himPhone)) return "him";
  if (herPhone && timingSafeEqualStr(phone, herPhone)) return "her";
  return null;
}

function detectDeviceLabel(request) {
  const ua = String(request?.headers?.get("user-agent") || "");
  if (/MicroMessenger/i.test(ua)) {
    return /iPhone/i.test(ua) ? "iPhone 微信内置" : "微信内置浏览器";
  }
  if (/iPhone/i.test(ua)) {
    if (/CriOS/i.test(ua)) return "iPhone Chrome";
    if (/Safari/i.test(ua)) return "iPhone Safari";
    return "iPhone 主屏幕 App";
  }
  if (/iPad/i.test(ua)) return "iPad Safari";
  if (/Android/i.test(ua)) return "Android 手机";
  if (/Macintosh|Mac OS X/i.test(ua)) return /Chrome/i.test(ua) ? "Mac Chrome" : "Mac Safari";
  if (/Windows/i.test(ua)) return /Edg\//i.test(ua) ? "Windows Edge" : "Windows Chrome";
  return "常用设备";
}

function detectRequestCity(request) {
  const city = cleanStr(request?.cf?.city || "", 40);
  const region = cleanStr(request?.cf?.region || "", 40);
  if (city && region && city !== region) return `${region} · ${city}`;
  return city || region || "";
}

function resolveWebAuthnContext(request, env) {
  const reqUrl = new URL(request.url);
  const originHeader = cleanStr(request.headers.get("origin") || "", 200);
  const expectedOrigins = new Set([reqUrl.origin]);
  if (env?.ALLOWED_ORIGIN) {
    try {
      expectedOrigins.add(new URL(env.ALLOWED_ORIGIN).origin);
    } catch {}
  }
  let rpId = reqUrl.hostname;
  if (originHeader && expectedOrigins.has(originHeader)) {
    try {
      rpId = new URL(originHeader).hostname;
    } catch {}
  }
  return { rpId, expectedOrigins: [...expectedOrigins] };
}

async function getPasskeyStats(db, role = null) {
  await ensureSeedCoupleData(db);
  const allRow = await db.prepare("SELECT COUNT(*) AS cnt FROM wn_passkeys").first();
  const totalPasskeys = Number(allRow?.cnt || 0);
  let myPasskeys = 0;
  if (role === "him" || role === "her") {
    const myRow = await db.prepare("SELECT COUNT(*) AS cnt FROM wn_passkeys WHERE role = ?").bind(role).first();
    myPasskeys = Number(myRow?.cnt || 0);
  }
  return { totalPasskeys, myPasskeys };
}

async function checkPartnerAuth(request, env, helpers) {
  const cookies = helpers.parseCookies(request.headers.get("cookie"));
  const token = cookies[PARTNER_COOKIE];
  if (!token || !env.SESSION_SECRET) return null;

  let matchedRole = null;
  let payload = await helpers.verifySessionToken(token, env.SESSION_SECRET, "withnana:her");
  if (payload) {
    matchedRole = "her";
  } else {
    payload = await helpers.verifySessionToken(token, env.SESSION_SECRET, "withnana:him");
    if (payload) matchedRole = "him";
  }
  if (!payload || !matchedRole) return null;

  const profile = await loadProfileRaw(env.DB);
  const currentVer = Number(profile?.partner_token_version) || 1;
  // Partner revocation increments partner_token_version for her sessions without locking out owner sessions
  if (matchedRole === "her" && Number(payload.tv || 0) !== currentVer) return null;

  // Enforce server-side per-device revocation when session ID (`sid`) is embedded
  const sid = typeof payload.sid === "string" && payload.sid ? payload.sid : "";
  let authVia = typeof payload.av === "string" && payload.av ? payload.av : "token";
  if (sid) {
    const sessRow = await env.DB
      .prepare("SELECT id, role, auth_via, last_seen_at, expires_at, revoked_at FROM wn_sessions WHERE id = ?")
      .bind(sid)
      .first();
    const nowSec = Math.floor(Date.now() / 1000);
    if (!sessRow || sessRow.revoked_at || sessRow.role !== matchedRole || Number(sessRow.expires_at) <= nowSec) {
      return null;
    }
    if (sessRow.auth_via) authVia = sessRow.auth_via;
    // Throttled last_seen_at update (at most once per 10 minutes to minimize D1 writes)
    const lastMs = Date.parse(sessRow.last_seen_at || "") || 0;
    if (Date.now() - lastMs > 10 * 60 * 1000) {
      await env.DB
        .prepare("UPDATE wn_sessions SET last_seen_at = ? WHERE id = ?")
        .bind(new Date().toISOString(), sid)
        .run()
        .catch(() => {});
    }
  }

  return {
    role: matchedRole,
    isOwner: matchedRole === "him",
    authVia,
    sid,
    hasJournalSso: false,
    payload,
    profile
  };
}

async function resolveWithNanaAuth(request, env, helpers) {
  // Prioritize explicit /withnana/ role token cookie so switching roles works cleanly even on shared devices
  const coupleCookieAuth = await checkPartnerAuth(request, env, helpers);
  if (coupleCookieAuth) return coupleCookieAuth;

  const ownerSession = await helpers.checkOwnerAuth();
  if (ownerSession) {
    const profile = await loadProfileRaw(env.DB);
    return {
      role: "him",
      isOwner: true,
      authVia: "sso",
      sid: "",
      hasJournalSso: true,
      username: ownerSession.sub,
      profile
    };
  }
  return null;
}

async function createPartnerSessionToken(secret, tokenVersion, helpers, role = "her", sid = "", authVia = "token") {
  const normalizedRole = role === "him" ? "him" : "her";
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: `withnana:${normalizedRole}`,
    role: normalizedRole,
    tv: Number(tokenVersion) || 1,
    sid: sid || undefined,
    av: authVia || "token",
    iat: now,
    exp: now + PARTNER_SESSION_SECONDS,
    v: 2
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
    expiresAt: payload.exp * 1000,
    expSec: payload.exp
  };
}

async function issueTrackedSession(db, secret, tokenVersion, helpers, role, authVia, request, customDeviceLabel = "") {
  await ensureSeedCoupleData(db);
  const sid = genId("wns");
  const nowIso = new Date().toISOString();
  const issued = await createPartnerSessionToken(secret, tokenVersion, helpers, role, sid, authVia);
  const deviceLabel = cleanStr(customDeviceLabel || detectDeviceLabel(request), 64);
  const ipCity = detectRequestCity(request);
  const ua = cleanStr(request?.headers?.get("user-agent") || "", 200);
  await db
    .prepare(
      `INSERT INTO wn_sessions (id, role, auth_via, device_label, ip_city, user_agent, created_at, last_seen_at, expires_at, revoked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '')`
    )
    .bind(sid, role === "him" ? "him" : "her", authVia, deviceLabel, ipCity, ua, nowIso, nowIso, issued.expSec)
    .run();
  return { ...issued, sid, deviceLabel };
}

async function renewTrackedSessionIfNeeded(db, auth, secret, tokenVersion, helpers, isHttps, crossSubdomain) {
  if (!auth || !auth.payload || auth.authVia === "sso") return "";
  const remaining = Number(auth.payload.exp || 0) - Math.floor(Date.now() / 1000);
  if (remaining <= 0 || remaining >= PARTNER_RENEW_THRESHOLD_SECONDS) return "";
  const sid = auth.sid || "";
  const refreshed = await createPartnerSessionToken(secret, tokenVersion, helpers, auth.role, sid, auth.authVia || "token");
  if (sid) {
    await db
      .prepare("UPDATE wn_sessions SET expires_at = ?, last_seen_at = ? WHERE id = ? AND revoked_at = ''")
      .bind(refreshed.expSec, new Date().toISOString(), sid)
      .run()
      .catch(() => {});
  }
  return buildPartnerCookie(refreshed.token, PARTNER_SESSION_SECONDS, isHttps, crossSubdomain);
}

async function checkPartnerRateLimit(db, ipKey) {
  await ensureSeedCoupleData(db);
  const nowMs = Date.now();
  const [ipRow, globalRow] = await Promise.all([
    db.prepare("SELECT fail_count, locked_until, updated_at FROM login_attempts WHERE ip_key = ?").bind(ipKey).first(),
    db.prepare("SELECT fail_count, locked_until, updated_at FROM login_attempts WHERE ip_key = 'wn_partner:GLOBAL'").first()
  ]);
  if (globalRow && Number(globalRow.locked_until) > nowMs) {
    const mins = Math.max(1, Math.ceil((Number(globalRow.locked_until) - nowMs) / 60000));
    return { locked: true, globalLocked: true, mins };
  }
  if (ipRow && Number(ipRow.locked_until) > nowMs) {
    const mins = Math.max(1, Math.ceil((Number(ipRow.locked_until) - nowMs) / 60000));
    return { locked: true, globalLocked: false, mins };
  }
  const ipExpired = Boolean(ipRow && Number(ipRow.locked_until) > 0 && Number(ipRow.locked_until) <= nowMs);
  const globalExpired = Boolean(globalRow && Number(globalRow.locked_until) > 0 && Number(globalRow.locked_until) <= nowMs);
  const decayedGlobal =
    globalExpired || (globalRow && nowMs - Number(globalRow.updated_at || 0) > WITHNANA_CONSTRAINTS.GLOBAL_DECAY_MS)
      ? 0
      : Number(globalRow?.fail_count || 0);
  return { locked: false, failCount: ipExpired ? 0 : Number(ipRow?.fail_count || 0), globalFailCount: decayedGlobal };
}

async function recordPartnerLoginFailure(db, ipKey) {
  await ensureSeedCoupleData(db);
  const nowMs = Date.now();
  const ipLockCandidate = nowMs + LOCKOUT_MS;
  const gDecayCutoff = nowMs - WITHNANA_CONSTRAINTS.GLOBAL_DECAY_MS;
  const gL1 = WITHNANA_CONSTRAINTS.GLOBAL_MAX_FAILS_L1;
  const gL2 = WITHNANA_CONSTRAINTS.GLOBAL_MAX_FAILS_L2;
  const gLock1 = nowMs + WITHNANA_CONSTRAINTS.GLOBAL_LOCK_L1_MS;
  const gLock2 = nowMs + WITHNANA_CONSTRAINTS.GLOBAL_LOCK_L2_MS;

  const [ipAfter, globalAfter] = await Promise.all([
    db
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
      .bind(ipKey, nowMs, nowMs, nowMs, MAX_LOGIN_FAILS, ipLockCandidate, nowMs)
      .first(),
    db
      .prepare(
        `INSERT INTO login_attempts (ip_key, fail_count, locked_until, updated_at)
         VALUES ('wn_partner:GLOBAL', 1, 0, ?)
         ON CONFLICT(ip_key) DO UPDATE SET
           fail_count = CASE
             WHEN (login_attempts.locked_until > 0 AND login_attempts.locked_until <= ?) OR login_attempts.updated_at < ? THEN 1
             ELSE login_attempts.fail_count + 1
           END,
           locked_until = CASE
             WHEN (CASE WHEN (login_attempts.locked_until > 0 AND login_attempts.locked_until <= ?) OR login_attempts.updated_at < ? THEN 1 ELSE login_attempts.fail_count + 1 END) >= ? THEN ?
             WHEN (CASE WHEN (login_attempts.locked_until > 0 AND login_attempts.locked_until <= ?) OR login_attempts.updated_at < ? THEN 1 ELSE login_attempts.fail_count + 1 END) >= ? THEN ?
             WHEN (login_attempts.locked_until > 0 AND login_attempts.locked_until <= ?) OR login_attempts.updated_at < ? THEN 0
             ELSE login_attempts.locked_until
           END,
           updated_at = excluded.updated_at
         RETURNING fail_count, locked_until`
      )
      .bind(nowMs, nowMs, gDecayCutoff, nowMs, gDecayCutoff, gL2, gLock2, nowMs, gDecayCutoff, gL1, gLock1, nowMs, gDecayCutoff)
      .first()
  ]);

  const nextCount = Number(ipAfter?.fail_count || 1);
  const lockedUntil = Number(ipAfter?.locked_until || 0) > nowMs ? Number(ipAfter.locked_until) : 0;
  const nextGlobal = Number(globalAfter?.fail_count || 1);
  const globalLockedUntil = Number(globalAfter?.locked_until || 0) > nowMs ? Number(globalAfter.locked_until) : 0;
  return { nextCount, lockedUntil, nextGlobal, globalLockedUntil };
}

async function checkAndTouchPasskeyIpLimit(db, ipKey, maxAttempts, windowMs, { incrementAlways = false } = {}) {
  await ensureSeedCoupleData(db);
  const nowMs = Date.now();
  const row = await db
    .prepare("SELECT fail_count, locked_until, updated_at FROM login_attempts WHERE ip_key = ?")
    .bind(ipKey)
    .first();
  if (row && Number(row.locked_until) > nowMs) {
    const mins = Math.max(1, Math.ceil((Number(row.locked_until) - nowMs) / 60000));
    return { locked: true, mins };
  }
  if (!incrementAlways) return { locked: false };
  const decayCutoff = nowMs - windowMs;
  const lockCandidate = nowMs + windowMs;
  const after = await db
    .prepare(
      `INSERT INTO login_attempts (ip_key, fail_count, locked_until, updated_at)
       VALUES (?, 1, 0, ?)
       ON CONFLICT(ip_key) DO UPDATE SET
         fail_count = CASE
           WHEN (login_attempts.locked_until > 0 AND login_attempts.locked_until <= ?) OR login_attempts.updated_at < ? THEN 1
           ELSE login_attempts.fail_count + 1
         END,
         locked_until = CASE
           WHEN (CASE WHEN (login_attempts.locked_until > 0 AND login_attempts.locked_until <= ?) OR login_attempts.updated_at < ? THEN 1 ELSE login_attempts.fail_count + 1 END) > ? THEN ?
           WHEN (login_attempts.locked_until > 0 AND login_attempts.locked_until <= ?) OR login_attempts.updated_at < ? THEN 0
           ELSE login_attempts.locked_until
         END,
         updated_at = excluded.updated_at
       RETURNING fail_count, locked_until`
    )
    .bind(ipKey, nowMs, nowMs, decayCutoff, nowMs, decayCutoff, maxAttempts, lockCandidate, nowMs, decayCutoff)
    .first();
  if (Number(after?.locked_until || 0) > nowMs) {
    const mins = Math.max(1, Math.ceil((Number(after.locked_until) - nowMs) / 60000));
    return { locked: true, mins };
  }
  return { locked: false };
}

async function clearPartnerLoginFailures(db, ipKey) {
  await db.prepare("DELETE FROM login_attempts WHERE ip_key = ?").bind(ipKey).run();
}

export async function handleWithNanaRequest(request, env, path, method, helpers) {
  const { jsonResponse, readJsonBody, derivePasswordHash, isRequestHttps, securityHeaders, corsHeaders } = helpers;
  const scheduleBg = typeof helpers.scheduleBackground === "function" ? helpers.scheduleBackground : () => {};
  const subPath = path.replace(/^\/api\/journal\/withnana/, "") || "/";
  const isHttps = isRequestHttps(request);
  const originHeader = request.headers.get("origin");
  let crossSubdomain = false;
  if (env?.ALLOWED_ORIGIN && originHeader === env.ALLOWED_ORIGIN) {
    try {
      crossSubdomain = new URL(originHeader).host !== new URL(request.url).host;
    } catch {}
  }

  if (!env || !env.DB || !env.SESSION_SECRET) {
    return jsonResponse({ error: "服务端密钥尚未配置" }, 503);
  }

  /* ==================== 1. PUBLIC AUTH & SESSION ENDPOINTS ==================== */
  if (subPath === "/health" && method === "GET") {
    const auth = await resolveWithNanaAuth(request, env, helpers);
    const [profile, v2Row, pkStats] = await Promise.all([
      auth?.profile ? Promise.resolve(auth.profile) : loadProfileRaw(env.DB),
      loadCottageV2Raw(env.DB),
      getPasskeyStats(env.DB, auth?.role || null)
    ]);
    const renewedCookie = await renewTrackedSessionIfNeeded(
      env.DB,
      auth,
      env.SESSION_SECRET,
      profile.partner_token_version,
      helpers,
      isHttps,
      crossSubdomain
    );
    const v2Prefs = parseJsonSafe(v2Row?.prefs_json, {});
    const pinPublicDisabled = Boolean(v2Prefs?.pinPublicDisabled);
    const himCodeConfigured = Boolean(cleanStr(env.WITHNANA_HIM_CODE || "", 64) || v2Prefs?.himCodeHash);
    const herCodeConfigured = Boolean(profile?.partner_pass_hash || cleanStr(env.WITHNANA_HER_CODE || "", 64));
    const phoneAuthEnabled = Boolean(normalizeCnPhone(env.WITHNANA_HIM_PHONE) || normalizeCnPhone(env.WITHNANA_HER_PHONE));
    const hydratedTitle = hydrateProfile(profile, false).siteTitle;
    const googleQuickLoginEnabled = typeof helpers.isGoogleQuickLoginEnabled === "function"
      ? await helpers.isGoogleQuickLoginEnabled().catch(() => false)
      : false;
    return jsonResponse(
      {
        ok: true,
        authenticated: Boolean(auth),
        role: auth ? auth.role : null,
        isOwner: Boolean(auth?.isOwner),
        authVia: auth?.authVia || null,
        passkeyEnabled: pkStats.totalPasskeys > 0,
        passkeyCount: pkStats.totalPasskeys,
        myPasskeyCount: pkStats.myPasskeys,
        googleQuickLoginEnabled,
        unifiedAuth: true,
        sessionDays: WITHNANA_CONSTRAINTS.SESSION_DAYS,
        siteTitle: hydratedTitle
      },
      200,
      renewedCookie ? { "Set-Cookie": renewedCookie } : {}
    );
  }

  // Passkey (Face ID / Touch ID) Public Login — Step 1: Challenge Options
  if (subPath === "/auth/passkey/login/options" && method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || "unknown";
    const optRl = await checkAndTouchPasskeyIpLimit(env.DB, `wn_pk_opt:${ip}`, 20, 5 * 60 * 1000, { incrementAlways: true });
    if (optRl.locked) {
      return jsonResponse({ error: `面容登录请求过于频繁，请 ${optRl.mins} 分钟后再试` }, 429);
    }
    const { rpId } = resolveWebAuthnContext(request, env);
    const nowSec = Math.floor(Date.now() / 1000);
    await env.DB.prepare("DELETE FROM wn_webauthn_challenges WHERE expires_at <= ?").bind(nowSec).run();
    const challengeId = genId("wac");
    const challenge = randomB64Url(32);
    const expiresAt = nowSec + WITHNANA_CONSTRAINTS.CHALLENGE_TTL_SECONDS;
    await env.DB
      .prepare(
        `INSERT INTO wn_webauthn_challenges (id, challenge, purpose, role, expires_at, created_at)
         VALUES (?, ?, 'login', '', ?, ?)`
      )
      .bind(challengeId, challenge, expiresAt, new Date().toISOString())
      .run();
    return jsonResponse({
      ok: true,
      challengeId,
      challenge,
      rpId,
      timeout: 60000,
      userVerification: "required"
    });
  }

  // Passkey (Face ID / Touch ID) Public Login — Step 2: Verify ECDSA P-256 Assertion & Issue 30-Day Session
  if (subPath === "/auth/passkey/login/verify" && method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || "unknown";
    const verIpKey = `wn_pk_ver:${ip}`;
    const verRl = await checkAndTouchPasskeyIpLimit(env.DB, verIpKey, 10, LOCKOUT_MS);
    if (verRl.locked) {
      return jsonResponse({ error: `面容验证失败次数过多，请 ${verRl.mins} 分钟后再试` }, 429);
    }
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const challengeId = cleanStr(d.challengeId || "", 64);
    const credentialId = cleanStr(d.credentialId || "", 512);
    if (!challengeId || !credentialId) {
      return jsonResponse({ error: "缺少面容验证凭据，请重试" }, 400);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    // Atomic single-use DELETE ... RETURNING defeats concurrent WebAuthn challenge replay!
    const chalRow = await consumeWebAuthnChallenge(env.DB, challengeId);
    if (!chalRow || chalRow.purpose !== "login" || Number(chalRow.expires_at) <= nowSec) {
      await checkAndTouchPasskeyIpLimit(env.DB, verIpKey, 10, LOCKOUT_MS, { incrementAlways: true });
      return jsonResponse({ error: "面容验证已超时，请再轻触一次" }, 400);
    }

    const pkRow = await env.DB
      .prepare("SELECT id, role, device_name, public_key_jwk, sign_count FROM wn_passkeys WHERE id = ?")
      .bind(credentialId)
      .first();
    if (!pkRow) {
      await checkAndTouchPasskeyIpLimit(env.DB, verIpKey, 10, LOCKOUT_MS, { incrementAlways: true });
      return jsonResponse({ error: "该设备面容密钥未绑定或已被移除，请用密语或授权链接重新绑定" }, 401);
    }

    const { rpId, expectedOrigins } = resolveWebAuthnContext(request, env);
    const verified = await verifyAuthenticationResponse({
      clientDataJSON: d.clientDataJSON,
      authenticatorData: d.authenticatorData,
      signature: d.signature,
      publicKeyJwk: pkRow.public_key_jwk,
      storedSignCount: pkRow.sign_count,
      expectedChallenge: chalRow.challenge,
      expectedOrigins,
      expectedRpId: rpId
    });
    if (!verified.ok) {
      const afterFail = await checkAndTouchPasskeyIpLimit(env.DB, verIpKey, 10, LOCKOUT_MS, { incrementAlways: true });
      return jsonResponse({ error: verified.error || "面容验证失败" }, afterFail.locked ? 429 : 401);
    }
    await clearPartnerLoginFailures(env.DB, verIpKey).catch(() => {});

    const nowIso = new Date().toISOString();
    await env.DB
      .prepare("UPDATE wn_passkeys SET sign_count = ?, last_used_at = ? WHERE id = ?")
      .bind(verified.newSignCount, nowIso, pkRow.id)
      .run();

    const profile = await loadProfileRaw(env.DB);
    const matchedRole = pkRow.role === "him" ? "him" : "her";
    const issued = await issueTrackedSession(
      env.DB,
      env.SESSION_SECRET,
      profile.partner_token_version,
      helpers,
      matchedRole,
      "passkey",
      request,
      pkRow.device_name
    );
    const rawName = matchedRole === "him" ? profile.him_name || "振国" : profile.her_name || "娜娜";
    const displayName = matchedRole === "him" && rawName === "振国" ? "王振国" : rawName;
    const pkResp = jsonResponse(
      {
        ok: true,
        role: matchedRole,
        isOwner: matchedRole === "him",
        authVia: "passkey",
        hasJournalSso: matchedRole === "him",
        name: rawName,
        displayName,
        sessionDays: WITHNANA_CONSTRAINTS.SESSION_DAYS,
        expiresAt: issued.expiresAt
      },
      200,
      { "Set-Cookie": buildPartnerCookie(issued.token, PARTNER_SESSION_SECONDS, isHttps, crossSubdomain) }
    );
    return appendOwnerJournalSso(pkResp, matchedRole === "him", helpers);
  }

  // ==================== UNIFIED STANDARD ACCOUNT + PASSWORD LOGIN (BIG-TECH RBAC) ====================
  // Single standard login endpoint with strict OWASP anti-enumeration & role isolation:
  // - Owner ("him"): issues 30-day withnana_session + 30-day journal_session SSO across all private spaces.
  // - Partner ("her", Nana): issues ONLY 30-day withnana_session strictly scoped to /withnana/ & /gym/.
  if (subPath === "/auth/login" && method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || "unknown";
    const ipKey = `wn_login:${ip}`;
    const rl = await checkPartnerRateLimit(env.DB, ipKey);
    if (rl.locked) {
      return jsonResponse(
        {
          error: rl.globalLocked
            ? `安全防护已激活，请 ${rl.mins} 分钟后再试（已绑定设备仍可用面容 ID 解锁）`
            : `尝试次数过多，请 ${rl.mins} 分钟后再试。`
        },
        429
      );
    }
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const rawAccount = String(parsed.data?.account || parsed.data?.username || "").trim();
    const rawPassword = typeof parsed.data?.password === "string" ? parsed.data.password : "";
    if (!rawAccount || !rawPassword) {
      return jsonResponse({ error: "请输入账号和密码" }, 400);
    }

    const [profile, v2Row] = await Promise.all([loadProfileRaw(env.DB), loadCottageV2Raw(env.DB)]);
    const v2Prefs = parseJsonSafe(v2Row?.prefs_json, {});
    const accLower = rawAccount.toLowerCase();
    const ownerUser = String(env.JOURNAL_USERNAME || "").trim().toLowerCase();
    const phoneDigits = normalizeCnPhone(rawAccount);
    const phoneRole = phoneDigits ? matchWhitelistedPhoneRole(phoneDigits, env) : "";

    let candidateRole = "";
    if (
      (ownerUser && accLower === ownerUser) ||
      accLower === "him" ||
      accLower === "振国" ||
      accLower === "王振国" ||
      phoneRole === "him"
    ) {
      candidateRole = "him";
    } else if (
      accLower === "nana" ||
      accLower === "her" ||
      accLower === "娜娜" ||
      phoneRole === "her"
    ) {
      candidateRole = "her";
    }

    let verified = false;
    let ranKdf = false;
    const iterations = Math.min(100000, Math.max(10000, Number(env.PBKDF2_ITERATIONS || 100000)));
    if (candidateRole === "him") {
      if (env.JOURNAL_PASSWORD_HASH && env.JOURNAL_PASSWORD_SALT) {
        ranKdf = true;
        const computed = await derivePasswordHash(rawPassword, env.JOURNAL_PASSWORD_SALT, iterations);
        if (timingSafeEqualStr(computed.toLowerCase(), String(env.JOURNAL_PASSWORD_HASH).toLowerCase())) {
          verified = true;
        }
      }
      const himRec = v2Prefs?.phoneAuth?.him;
      if (!verified && himRec?.hash && himRec?.salt) {
        ranKdf = true;
        const computed2 = await derivePasswordHash(rawPassword.trim(), himRec.salt, iterations);
        if (timingSafeEqualStr(computed2.toLowerCase(), String(himRec.hash).toLowerCase())) {
          verified = true;
        }
      }
    } else if (candidateRole === "her") {
      const herRec = v2Prefs?.phoneAuth?.her;
      if (herRec?.hash && herRec?.salt) {
        ranKdf = true;
        const computed = await derivePasswordHash(rawPassword.trim(), herRec.salt, iterations);
        if (timingSafeEqualStr(computed.toLowerCase(), String(herRec.hash).toLowerCase())) {
          verified = true;
        }
      }
      if (!verified && profile?.partner_pass_hash && profile?.partner_pass_salt) {
        ranKdf = true;
        const computed2 = await derivePasswordHash(rawPassword.trim(), profile.partner_pass_salt, iterations);
        if (timingSafeEqualStr(computed2.toLowerCase(), String(profile.partner_pass_hash).toLowerCase())) {
          verified = true;
        }
      }
    }
    if (!candidateRole || !ranKdf) {
      // Constant-time dummy PBKDF2 hash eliminates username/phone timing enumeration
      await derivePasswordHash(rawPassword, "00112233445566778899aabbccddeeff", iterations);
    }

    if (!verified || !candidateRole) {
      const fail = await recordPartnerLoginFailure(env.DB, ipKey);
      const remain = Math.max(0, MAX_LOGIN_FAILS - fail.nextCount);
      return jsonResponse(
        {
          error: fail.globalLockedUntil
            ? "安全防护已触发全站冷却，请稍后再试或使用面容 ID 解锁。"
            : remain > 0
              ? `账号或密码不正确（还可尝试 ${remain} 次）`
              : "尝试次数过多，请 15 分钟后再试。"
        },
        fail.lockedUntil || fail.globalLockedUntil ? 429 : 401
      );
    }

    await clearPartnerLoginFailures(env.DB, ipKey);
    const issued = await issueTrackedSession(
      env.DB,
      env.SESSION_SECRET,
      profile.partner_token_version,
      helpers,
      candidateRole,
      "password",
      request
    );
    const rawName = candidateRole === "him" ? profile.him_name || "振国" : profile.her_name || "娜娜";
    const displayName = candidateRole === "him" ? (/^王/.test(rawName) ? rawName : `王${rawName}`) : rawName;
    const resp = jsonResponse(
      {
        ok: true,
        role: candidateRole,
        isOwner: candidateRole === "him",
        authVia: "password",
        hasJournalSso: candidateRole === "him",
        name: rawName,
        displayName,
        sessionDays: WITHNANA_CONSTRAINTS.SESSION_DAYS,
        expiresAt: issued.expiresAt
      },
      200,
      { "Set-Cookie": buildPartnerCookie(issued.token, PARTNER_SESSION_SECONDS, isHttps, crossSubdomain) }
    );
    return appendOwnerJournalSso(resp, candidateRole === "him", helpers);
  }

  // Legacy cluttered auth endpoints retired immediately (410 Gone)
  if (
    (subPath === "/auth/phone-check" ||
      subPath === "/auth/phone-register" ||
      subPath === "/auth/phone-login" ||
      subPath === "/auth/token-login" ||
      subPath === "/auth/partner-login") &&
    method === "POST"
  ) {
    return jsonResponse(
      { error: "旧版登录方式已全面升级下线，请刷新页面使用「面容 ID / 标准账号密码」统一登录。" },
      410
    );
  }

  // ==================== RETIRED LEGACY AUTH BLOCK (NO-OP) ====================
  if (false && subPath === "/auth/phone-check" && method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || "unknown";
    const ipKey = `wn_phone:${ip}`;
    const rl = await checkPartnerRateLimit(env.DB, ipKey);
    if (rl.locked) {
      return jsonResponse(
        {
          error: rl.globalLocked
            ? `安全防护已激活，请 ${rl.mins} 分钟后再试（已绑定手机仍可用面容 ID 直接进入）`
            : `尝试次数过多，请 ${rl.mins} 分钟后再试。`
        },
        429
      );
    }
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const phone = normalizeCnPhone(parsed.data?.phone || "");
    if (!phone) {
      return jsonResponse({ error: "请输入正确的 11 位中国大陆手机号" }, 400);
    }
    const matchedRole = matchWhitelistedPhoneRole(phone, env);
    if (!matchedRole) {
      await recordPartnerLoginFailure(env.DB, ipKey, rl.failCount, rl.globalFailCount);
      return jsonResponse({ error: "仅限受邀双人手机号访问此私密空间" }, 403);
    }
    const [profile, v2Row] = await Promise.all([loadProfileRaw(env.DB), loadCottageV2Raw(env.DB)]);
    const v2Prefs = parseJsonSafe(v2Row?.prefs_json, {});
    const phoneAuth = v2Prefs?.phoneAuth && typeof v2Prefs.phoneAuth === "object" ? v2Prefs.phoneAuth : {};
    const hasPassword = Boolean(phoneAuth?.[matchedRole]?.hash && phoneAuth?.[matchedRole]?.salt);
    const displayName = matchedRole === "him" ? profile?.him_name || "振国" : profile?.her_name || "娜娜";
    return jsonResponse({
      ok: true,
      mode: hasPassword ? "login" : "register",
      role: matchedRole,
      displayName
    });
  }

  if (subPath === "/auth/phone-register" && method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || "unknown";
    const ipKey = `wn_phone:${ip}`;
    const rl = await checkPartnerRateLimit(env.DB, ipKey);
    if (rl.locked) {
      return jsonResponse({ error: `尝试次数过多，请 ${rl.mins} 分钟后再试。` }, 429);
    }
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const phone = normalizeCnPhone(parsed.data?.phone || "");
    const password = typeof parsed.data?.password === "string" ? parsed.data.password.trim() : "";
    if (!phone) return jsonResponse({ error: "请输入正确的 11 位手机号" }, 400);
    if (password.length < 6 || password.length > 64) {
      return jsonResponse({ error: "请设置 6–64 位专属密码（建议字母或数字组合）" }, 400);
    }
    const matchedRole = matchWhitelistedPhoneRole(phone, env);
    if (!matchedRole) {
      await recordPartnerLoginFailure(env.DB, ipKey, rl.failCount, rl.globalFailCount);
      return jsonResponse({ error: "仅限受邀双人手机号注册激活" }, 403);
    }
    const [profile, v2Row] = await Promise.all([loadProfileRaw(env.DB), loadCottageV2Raw(env.DB)]);
    const v2Prefs = parseJsonSafe(v2Row?.prefs_json, {});
    const phoneAuth = v2Prefs?.phoneAuth && typeof v2Prefs.phoneAuth === "object" ? { ...v2Prefs.phoneAuth } : {};
    if (phoneAuth?.[matchedRole]?.hash && phoneAuth?.[matchedRole]?.salt) {
      return jsonResponse({ error: "该手机号已完成注册，请直接输入密码登录" }, 409);
    }
    const iterations = Number(env.PBKDF2_ITERATIONS || 100000);
    const salt = randomHex(16);
    const hash = await derivePasswordHash(password, salt, iterations);
    const now = new Date().toISOString();
    phoneAuth[matchedRole] = { hash, salt, setAt: now };
    const nextPrefs = { ...v2Prefs, phoneAuth };
    await env.DB
      .prepare("UPDATE wn_cottage_v2 SET prefs_json = ?, updated_at = ? WHERE id = 'cottage_v2_main'")
      .bind(JSON.stringify(nextPrefs), now)
      .run();

    await clearPartnerLoginFailures(env.DB, ipKey);
    const issued = await issueTrackedSession(
      env.DB,
      env.SESSION_SECRET,
      profile.partner_token_version,
      helpers,
      matchedRole,
      "phone",
      request
    );
    const rawName = matchedRole === "him" ? profile.him_name || "振国" : profile.her_name || "娜娜";
    const displayName = matchedRole === "him" ? (/^王/.test(rawName) ? rawName : `王${rawName}`) : rawName;
    const regResp = jsonResponse(
      {
        ok: true,
        role: matchedRole,
        isOwner: matchedRole === "him",
        authVia: "phone",
        hasJournalSso: matchedRole === "him",
        name: rawName,
        displayName,
        sessionDays: WITHNANA_CONSTRAINTS.SESSION_DAYS,
        expiresAt: issued.expiresAt,
        justRegistered: true
      },
      200,
      { "Set-Cookie": buildPartnerCookie(issued.token, PARTNER_SESSION_SECONDS, isHttps, crossSubdomain) }
    );
    return appendOwnerJournalSso(regResp, matchedRole === "him", helpers);
  }

  if (subPath === "/auth/phone-login" && method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || "unknown";
    const ipKey = `wn_phone:${ip}`;
    const rl = await checkPartnerRateLimit(env.DB, ipKey);
    if (rl.locked) {
      return jsonResponse(
        {
          error: rl.globalLocked
            ? `安全防护已激活，请 ${rl.mins} 分钟后再试（已绑定手机仍可用面容 ID 直接进入）`
            : `尝试次数过多，请 ${rl.mins} 分钟后再试。`
        },
        429
      );
    }
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const phone = normalizeCnPhone(parsed.data?.phone || "");
    const password = typeof parsed.data?.password === "string" ? parsed.data.password.trim() : "";
    if (!phone || !password) {
      return jsonResponse({ error: "请输入手机号和密码" }, 400);
    }
    const matchedRole = matchWhitelistedPhoneRole(phone, env);
    if (!matchedRole) {
      await recordPartnerLoginFailure(env.DB, ipKey, rl.failCount, rl.globalFailCount);
      return jsonResponse({ error: "手机号或密码不正确" }, 401);
    }
    const [profile, v2Row] = await Promise.all([loadProfileRaw(env.DB), loadCottageV2Raw(env.DB)]);
    const v2Prefs = parseJsonSafe(v2Row?.prefs_json, {});
    const rec = v2Prefs?.phoneAuth?.[matchedRole];
    if (!rec?.hash || !rec?.salt) {
      return jsonResponse({ error: "该手机号尚未完成首次注册，请先设置专属密码", needsRegister: true }, 409);
    }
    const iterations = Number(env.PBKDF2_ITERATIONS || 100000);
    const candidate = await derivePasswordHash(password, rec.salt, iterations);
    if (!timingSafeEqualStr(candidate, rec.hash)) {
      const fail = await recordPartnerLoginFailure(env.DB, ipKey, rl.failCount, rl.globalFailCount);
      const remain = Math.max(0, MAX_LOGIN_FAILS - fail.nextCount);
      return jsonResponse(
        {
          error: fail.globalLockedUntil
            ? "安全防护已触发全站冷却，请稍后再试或使用面容 ID 解锁。"
            : remain > 0
              ? `手机号或密码不正确，还有 ${remain} 次机会`
              : "尝试次数过多，请 15 分钟后再试。"
        },
        fail.lockedUntil || fail.globalLockedUntil ? 429 : 401
      );
    }
    await clearPartnerLoginFailures(env.DB, ipKey);
    const issued = await issueTrackedSession(
      env.DB,
      env.SESSION_SECRET,
      profile.partner_token_version,
      helpers,
      matchedRole,
      "phone",
      request
    );
    const rawName = matchedRole === "him" ? profile.him_name || "振国" : profile.her_name || "娜娜";
    const displayName = matchedRole === "him" ? (/^王/.test(rawName) ? rawName : `王${rawName}`) : rawName;
    const phoneResp = jsonResponse(
      {
        ok: true,
        role: matchedRole,
        isOwner: matchedRole === "him",
        authVia: "phone",
        hasJournalSso: matchedRole === "him",
        name: rawName,
        displayName,
        sessionDays: WITHNANA_CONSTRAINTS.SESSION_DAYS,
        expiresAt: issued.expiresAt
      },
      200,
      { "Set-Cookie": buildPartnerCookie(issued.token, PARTNER_SESSION_SECONDS, isHttps, crossSubdomain) }
    );
    return appendOwnerJournalSso(phoneResp, matchedRole === "him", helpers);
  }

  // Unified Dual-Role Couple Keyhole Login (PIN / Passphrase -> 30-day tracked device cookie!)
  if ((subPath === "/auth/token-login" || subPath === "/auth/partner-login") && method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || "unknown";
    const ipKey = `wn_partner:${ip}`;
    const rl = await checkPartnerRateLimit(env.DB, ipKey);
    if (rl.locked) {
      return jsonResponse(
        {
          error: rl.globalLocked
            ? `安全防护已激活，口令登录暂时冷却 ${rl.mins} 分钟（已绑定手机仍可用面容 ID 直接进入）`
            : `尝试次数过多，请 ${rl.mins} 分钟后再试。`
        },
        429
      );
    }

    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const rawInput =
      typeof parsed.data?.token === "string"
        ? parsed.data.token.trim()
        : typeof parsed.data?.code === "string"
          ? parsed.data.code.trim()
          : typeof parsed.data?.passphrase === "string"
            ? parsed.data.passphrase.trim()
            : "";

    if (!rawInput) {
      return jsonResponse({ error: "请输入你们约定的专属时光信物" }, 400);
    }

    const [profile, v2Row] = await Promise.all([loadProfileRaw(env.DB), loadCottageV2Raw(env.DB)]);
    const v2Prefs = parseJsonSafe(v2Row?.prefs_json, {});
    const pinPublicDisabled = Boolean(v2Prefs?.pinPublicDisabled);
    const isShortPin = /^\d{4}$/.test(rawInput);
    if (pinPublicDisabled && (subPath === "/auth/token-login" || isShortPin)) {
      return jsonResponse(
        { error: "已开启高安全模式并关闭公网 4 位数字码，请使用面容 ID、长密语或主理人账号登录。" },
        403
      );
    }

    const envHimCode = cleanStr(env.WITHNANA_HIM_CODE || "", 64);
    const envHerCode = cleanStr(env.WITHNANA_HER_CODE || "", 64);
    const iterations = Number(env.PBKDF2_ITERATIONS || 100000);

    let matchedRole = null;

    // 1. Check Nana ("her") — D1 PBKDF2 override first, then Cloudflare Worker Secret WITHNANA_HER_CODE
    if (profile?.partner_pass_hash && profile?.partner_pass_salt) {
      const candidateHer = await derivePasswordHash(rawInput, profile.partner_pass_salt, iterations);
      if (timingSafeEqualStr(candidateHer, profile.partner_pass_hash)) {
        matchedRole = "her";
      }
    }
    if (!matchedRole && !pinPublicDisabled && envHerCode && timingSafeEqualStr(rawInput, envHerCode)) {
      matchedRole = "her";
    }

    // 2. Check Wang Zhenguo ("him") — ONLY on /auth/token-login when public PIN is enabled
    if (!matchedRole && subPath === "/auth/token-login" && !pinPublicDisabled) {
      if (v2Prefs?.himCodeHash && v2Prefs?.himCodeSalt) {
        const candidateHim = await derivePasswordHash(rawInput, v2Prefs.himCodeSalt, iterations);
        if (timingSafeEqualStr(candidateHim, v2Prefs.himCodeHash)) {
          matchedRole = "him";
        }
      }
      if (!matchedRole && envHimCode && timingSafeEqualStr(rawInput, envHimCode)) {
        matchedRole = "him";
      }
    }

    if (!matchedRole) {
      const hasAnyConfigured = Boolean(profile?.partner_pass_hash || envHerCode || (subPath === "/auth/token-login" && (v2Prefs?.himCodeHash || envHimCode)));
      if (!hasAnyConfigured) {
        return jsonResponse({ error: "尚未配置专属时光令牌，请先由主理人登录后设置。" }, 400);
      }
      const fail = await recordPartnerLoginFailure(env.DB, ipKey, rl.failCount, rl.globalFailCount);
      const remain = Math.max(0, MAX_LOGIN_FAILS - fail.nextCount);
      return jsonResponse(
        {
          error: fail.globalLockedUntil
            ? "安全防护已触发全站口令冷却，请稍后再试或使用面容 ID 解锁。"
            : remain > 0
              ? `时光信物轻轻错了一位，还有 ${remain} 次机会`
              : "尝试次数过多，请 15 分钟后再试。"
        },
        fail.lockedUntil || fail.globalLockedUntil ? 429 : 401
      );
    }

    await clearPartnerLoginFailures(env.DB, ipKey);
    const via = subPath === "/auth/partner-login" ? "passphrase" : "pin";
    const issued = await issueTrackedSession(
      env.DB,
      env.SESSION_SECRET,
      profile.partner_token_version,
      helpers,
      matchedRole,
      via,
      request
    );
    const rawName = matchedRole === "him" ? profile.him_name || "振国" : profile.her_name || "娜娜";
    const displayName = matchedRole === "him" && rawName === "振国" ? "王振国" : rawName;
    const tokResp = jsonResponse(
      {
        ok: true,
        role: matchedRole,
        isOwner: matchedRole === "him",
        authVia: via,
        hasJournalSso: matchedRole === "him",
        name: rawName,
        displayName,
        sessionDays: WITHNANA_CONSTRAINTS.SESSION_DAYS,
        expiresAt: issued.expiresAt
      },
      200,
      { "Set-Cookie": buildPartnerCookie(issued.token, PARTNER_SESSION_SECONDS, isHttps, crossSubdomain) }
    );
    return appendOwnerJournalSso(tokResp, matchedRole === "him", helpers);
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
    if (!token) {
      await recordPartnerLoginFailure(env.DB, ipKey, rl.failCount, rl.globalFailCount);
      return jsonResponse({ error: "这份授权链接已失效，请重新生成" }, 401);
    }

    const hashed = await sha256Hex(token);
    const nowSec = Math.floor(Date.now() / 1000);
    let targetRole = "";
    let oneTimeUsed = false;

    // 1. Prefer 10-minute single-use device invite (atomic consume prevents reuse/race!)
    const invRow = await env.DB
      .prepare("SELECT id, target_role, expires_at, used_at FROM wn_device_invites WHERE token_hash = ?")
      .bind(hashed)
      .first();
    if (invRow) {
      if (invRow.used_at || Number(invRow.expires_at) <= nowSec) {
        await recordPartnerLoginFailure(env.DB, ipKey, rl.failCount, rl.globalFailCount);
        return jsonResponse({ error: "这条一次性授权链接已使用或已超过 10 分钟有效期，请让对方重新生成" }, 401);
      }
      const consume = await env.DB
        .prepare("UPDATE wn_device_invites SET used_at = ? WHERE id = ? AND used_at = ''")
        .bind(new Date().toISOString(), invRow.id)
        .run();
      if (!consume?.meta?.changes) {
        return jsonResponse({ error: "这条一次性授权链接已被使用" }, 401);
      }
      targetRole = invRow.target_role === "him" ? "him" : "her";
      oneTimeUsed = true;
    } else if (profile?.partner_invite_hash && timingSafeEqualStr(hashed, profile.partner_invite_hash)) {
      // 2. Legacy profile invite fallback
      targetRole = "her";
    }

    if (!targetRole) {
      await recordPartnerLoginFailure(env.DB, ipKey, rl.failCount, rl.globalFailCount);
      return jsonResponse({ error: "这份邀请卡已失效，请让对方重新发一张哦" }, 401);
    }

    await clearPartnerLoginFailures(env.DB, ipKey);
    const issued = await issueTrackedSession(
      env.DB,
      env.SESSION_SECRET,
      profile.partner_token_version,
      helpers,
      targetRole,
      "invite",
      request
    );
    const rawName = targetRole === "him" ? profile.him_name || "振国" : profile.her_name || "娜娜";
    const invResp = jsonResponse(
      {
        ok: true,
        role: targetRole,
        isOwner: targetRole === "him",
        hasJournalSso: targetRole === "him",
        name: rawName,
        oneTimeConsumed: oneTimeUsed,
        promptBindPasskey: true,
        sessionDays: WITHNANA_CONSTRAINTS.SESSION_DAYS,
        expiresAt: issued.expiresAt
      },
      200,
      { "Set-Cookie": buildPartnerCookie(issued.token, PARTNER_SESSION_SECONDS, isHttps, crossSubdomain) }
    );
    return appendOwnerJournalSso(invResp, targetRole === "him", helpers);
  }

  if (subPath === "/auth/logout" && method === "POST") {
    // Also revoke server-side tracked device session immediately so stolen cookies can't be replayed
    const curAuth = await checkPartnerAuth(request, env, helpers).catch(() => null);
    if (curAuth?.sid) {
      await env.DB
        .prepare("UPDATE wn_sessions SET revoked_at = ? WHERE id = ?")
        .bind(new Date().toISOString(), curAuth.sid)
        .run()
        .catch(() => {});
    }
    const isOwnerLogout = curAuth?.role === "him" || Boolean(await helpers.checkOwnerAuth().catch(() => null));
    const headers = new Headers(
      securityHeaders({
        "Content-Type": "application/json; charset=utf-8",
        ...corsHeaders(request, env)
      })
    );
    headers.append("Set-Cookie", buildClearPartnerCookie(isHttps, crossSubdomain));
    if (env.ALLOWED_ORIGIN) {
      try {
        const allowedHost = new URL(env.ALLOWED_ORIGIN).hostname;
        if (allowedHost && allowedHost !== "localhost" && allowedHost !== "127.0.0.1") {
          headers.append("Set-Cookie", `${buildClearPartnerCookie(isHttps, true)}; Domain=${allowedHost}`);
        }
      } catch {}
    }
    if (isOwnerLogout && typeof helpers.buildClearJournalCookies === "function") {
      for (const jc of helpers.buildClearJournalCookies()) {
        headers.append("Set-Cookie", jc);
      }
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }

  /* ==================== 1.9. SIGNED VIDEO STREAM FAST-PATH (iOS AVPlayer 0-D1-Query) ==================== */
  // iOS Safari AVPlayer / mediaserverd frequently omits SameSite=Strict HttpOnly cookies on Range subrequests.
  // Verifying a short-lived (4h) HMAC-SHA256 ticket bound strictly to (guideId, driveFileId) guarantees 100% iOS
  // playback reliability while keeping session cookies SameSite=Strict AND cutting video D1 queries from 4 -> 0!
  const gymVidFastMatch = (method === "GET" || method === "HEAD") ? subPath.match(/^\/gym\/guides\/([^/]+)\/video$/) : null;
  if (gymVidFastMatch) {
    const reqUrl = new URL(request.url);
    const gid = decodeURIComponent(gymVidFastMatch[1]);
    const vDrive = reqUrl.searchParams.get("v") || "";
    const st = reqUrl.searchParams.get("st") || "";
    if (vDrive && st && (await verifyGymVideoTicket(gid, vDrive, st, env.SESSION_SECRET))) {
      return streamGymGuideVideoFromDrive(request, env, vDrive, scheduleBg);
    }
  }

  /* ==================== 2. AUTHENTICATION BARRIER (HIM OR HER ONLY) ==================== */
  const auth = await resolveWithNanaAuth(request, env, helpers);
  if (!auth) {
    // On /bootstrap or /gym/bootstrap 401, include auth-gate discovery flags so the frontend boots in 1 RTT!
    if ((subPath === "/bootstrap" || subPath === "/gym/bootstrap") && method === "GET") {
      const [profile, v2Row, pkStats] = await Promise.all([
        loadProfileRaw(env.DB),
        loadCottageV2Raw(env.DB),
        getPasskeyStats(env.DB)
      ]);
      const v2Prefs = parseJsonSafe(v2Row?.prefs_json, {});
      const pinPublicDisabled = Boolean(v2Prefs?.pinPublicDisabled);
      const himCodeConfigured = Boolean(cleanStr(env.WITHNANA_HIM_CODE || "", 64) || v2Prefs?.himCodeHash);
      const herCodeConfigured = Boolean(profile?.partner_pass_hash || cleanStr(env.WITHNANA_HER_CODE || "", 64));
      const phoneAuthEnabled = Boolean(normalizeCnPhone(env.WITHNANA_HIM_PHONE) || normalizeCnPhone(env.WITHNANA_HER_PHONE));
      const googleQuickLoginEnabled = typeof helpers.isGoogleQuickLoginEnabled === "function"
        ? await helpers.isGoogleQuickLoginEnabled().catch(() => false)
        : false;
      return jsonResponse(
        {
          ok: false,
          authenticated: false,
          error:
            subPath === "/gym/bootstrap"
              ? "请先验证身份后再进入栖光运动间"
              : "请先验证身份后再进入千里暖居",
          passkeyEnabled: pkStats.totalPasskeys > 0,
          passkeyCount: pkStats.totalPasskeys,
          googleQuickLoginEnabled,
          unifiedAuth: true,
          sessionDays: WITHNANA_CONSTRAINTS.SESSION_DAYS,
          siteTitle: subPath === "/gym/bootstrap" ? "栖光运动间 · Kinetic Room" : hydrateProfile(profile, false).siteTitle
        },
        401
      );
    }
    return jsonResponse({ error: "请先验证你们的专属身份后再进入千里暖居" }, 401);
  }

  const viewerRole = auth.role; // "him" | "her"
  const isOwner = Boolean(auth.isOwner);

  /* ==================== 2.2. PASSKEY REGISTRATION & DEVICE SECURITY CENTER ==================== */
  if (subPath === "/auth/passkey/register/options" && method === "POST") {
    await ensureSeedCoupleData(env.DB);
    const { rpId } = resolveWebAuthnContext(request, env);
    const nowSec = Math.floor(Date.now() / 1000);
    await env.DB.prepare("DELETE FROM wn_webauthn_challenges WHERE expires_at <= ?").bind(nowSec).run();
    const challengeId = genId("war");
    const challenge = randomB64Url(32);
    const expiresAt = nowSec + WITHNANA_CONSTRAINTS.CHALLENGE_TTL_SECONDS;
    await env.DB
      .prepare(
        `INSERT INTO wn_webauthn_challenges (id, challenge, purpose, role, expires_at, created_at)
         VALUES (?, ?, 'register', ?, ?, ?)`
      )
      .bind(challengeId, challenge, viewerRole, expiresAt, new Date().toISOString())
      .run();

    const [profile, existingRes] = await Promise.all([
      loadProfileRaw(env.DB),
      env.DB.prepare("SELECT id FROM wn_passkeys WHERE role = ?").bind(viewerRole).all()
    ]);
    const displayName =
      viewerRole === "him" ? `${profile.him_name || "振国"} · 千里暖居` : `${profile.her_name || "娜娜"} · 千里暖居`;

    return jsonResponse({
      ok: true,
      challengeId,
      challenge,
      rp: { name: "千里暖居 · 栖光", id: rpId },
      user: {
        id: toB64Url(textEncoder.encode(`withnana_role_${viewerRole}`)),
        name: viewerRole === "him" ? "zhenguo@withnana" : "nana@withnana",
        displayName
      },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      timeout: 60000,
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        residentKey: "required",
        requireResidentKey: true,
        userVerification: "required"
      },
      excludeCredentials: (existingRes.results || []).map((r) => ({ id: r.id, type: "public-key" }))
    });
  }

  if (subPath === "/auth/passkey/register/verify" && method === "POST") {
    await ensureSeedCoupleData(env.DB);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const challengeId = cleanStr(d.challengeId || "", 64);
    if (!challengeId) return jsonResponse({ error: "缺少验证挑战 ID" }, 400);

    const nowSec = Math.floor(Date.now() / 1000);
    // Atomic single-use DELETE ... RETURNING defeats concurrent registration challenge replay!
    const chalRow = await consumeWebAuthnChallenge(env.DB, challengeId);
    if (!chalRow || chalRow.purpose !== "register" || chalRow.role !== viewerRole || Number(chalRow.expires_at) <= nowSec) {
      return jsonResponse({ error: "绑定挑战已超时，请重新点击绑定面容 ID" }, 400);
    }

    const { rpId, expectedOrigins } = resolveWebAuthnContext(request, env);
    const verified = await verifyRegistrationResponse({
      credentialId: d.credentialId,
      clientDataJSON: d.clientDataJSON,
      authenticatorData: d.authenticatorData,
      attestationObject: d.attestationObject,
      publicKeySpki: d.publicKeySpki,
      expectedChallenge: chalRow.challenge,
      expectedOrigins,
      expectedRpId: rpId
    });
    if (!verified.ok) {
      return jsonResponse({ error: verified.error || "面容密钥注册失败" }, 400);
    }

    // Prevent cross-role Passkey hijacking/overwrite by checking existing credential ownership first
    const existingPk = await env.DB
      .prepare("SELECT id, role FROM wn_passkeys WHERE id = ?")
      .bind(verified.credentialId)
      .first();
    if (existingPk && existingPk.role !== viewerRole) {
      return jsonResponse({ error: "该通行密钥已绑定到另一角色，无法重复绑定" }, 409);
    }

    const deviceName = cleanStr(d.deviceName || `${detectDeviceLabel(request)} · 面容 ID`, 64);
    const transports = Array.isArray(d.transports) ? d.transports.slice(0, 6).join(",") : "internal";
    const nowIso = new Date().toISOString();
    await env.DB
      .prepare(
        `INSERT INTO wn_passkeys (id, role, device_name, public_key_jwk, sign_count, transports, created_at, last_used_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, '')
         ON CONFLICT(id) DO UPDATE SET
           device_name = excluded.device_name,
           public_key_jwk = excluded.public_key_jwk,
           sign_count = excluded.sign_count
         WHERE wn_passkeys.role = excluded.role`
      )
      .bind(verified.credentialId, viewerRole, deviceName, JSON.stringify(verified.publicKeyJwk), verified.signCount, transports, nowIso)
      .run();

    const pkStats = await getPasskeyStats(env.DB, viewerRole);
    return jsonResponse({
      ok: true,
      credentialId: verified.credentialId,
      deviceName,
      myPasskeyCount: pkStats.myPasskeys,
      totalPasskeys: pkStats.totalPasskeys
    });
  }

  if (subPath === "/security/overview" && method === "GET") {
    const nowSec = Math.floor(Date.now() / 1000);
    const [profile, v2Row, pkRes, sessRes, invCountRow] = await Promise.all([
      loadProfileRaw(env.DB),
      loadCottageV2Raw(env.DB),
      isOwner
        ? env.DB.prepare("SELECT id, role, device_name, created_at, last_used_at FROM wn_passkeys ORDER BY created_at DESC").all()
        : env.DB.prepare("SELECT id, role, device_name, created_at, last_used_at FROM wn_passkeys WHERE role = ? ORDER BY created_at DESC").bind(viewerRole).all(),
      isOwner
        ? env.DB.prepare("SELECT id, role, auth_via, device_label, ip_city, created_at, last_seen_at, expires_at FROM wn_sessions WHERE revoked_at = '' AND expires_at > ? ORDER BY last_seen_at DESC LIMIT 30").bind(nowSec).all()
        : env.DB.prepare("SELECT id, role, auth_via, device_label, ip_city, created_at, last_seen_at, expires_at FROM wn_sessions WHERE role = ? AND revoked_at = '' AND expires_at > ? ORDER BY last_seen_at DESC LIMIT 20").bind(viewerRole, nowSec).all(),
      isOwner
        ? env.DB.prepare("SELECT COUNT(*) AS cnt FROM wn_device_invites WHERE used_at = '' AND expires_at > ?").bind(nowSec).first()
        : Promise.resolve({ cnt: 0 })
    ]);
    const v2Prefs = parseJsonSafe(v2Row?.prefs_json, {});
    return jsonResponse({
      ok: true,
      role: viewerRole,
      isOwner,
      currentSessionId: auth.sid || "",
      sessionDays: WITHNANA_CONSTRAINTS.SESSION_DAYS,
      pinPublicDisabled: Boolean(v2Prefs?.pinPublicDisabled),
      hasPartnerPassphrase: Boolean(profile?.partner_pass_hash),
      phoneAuth: {
        enabled: Boolean(normalizeCnPhone(env.WITHNANA_HIM_PHONE) || normalizeCnPhone(env.WITHNANA_HER_PHONE)),
        himRegistered: Boolean(v2Prefs?.phoneAuth?.him?.hash),
        herRegistered: Boolean(v2Prefs?.phoneAuth?.her?.hash)
      },
      activeInviteCount: Number(invCountRow?.cnt || 0),
      passkeys: (pkRes.results || []).map((r) => ({
        id: r.id,
        role: r.role,
        deviceName: r.device_name,
        createdAt: r.created_at,
        lastUsedAt: r.last_used_at || ""
      })),
      sessions: (sessRes.results || []).map((r) => ({
        id: r.id,
        role: r.role,
        authVia: r.auth_via,
        deviceLabel: r.device_label,
        ipCity: r.ip_city || "",
        createdAt: r.created_at,
        lastSeenAt: r.last_seen_at,
        expiresAt: Number(r.expires_at) * 1000,
        isCurrent: Boolean(auth.sid && auth.sid === r.id)
      }))
    });
  }

  if (subPath.startsWith("/security/passkeys/") && method === "DELETE") {
    const pkId = decodeURIComponent(subPath.slice("/security/passkeys/".length));
    const existing = await env.DB.prepare("SELECT id, role FROM wn_passkeys WHERE id = ?").bind(pkId).first();
    if (!existing) return jsonResponse({ error: "未找到该通行密钥" }, 404);
    if (!isOwner && existing.role !== viewerRole) return jsonResponse({ error: "无权移除对方设备的密钥" }, 403);
    await env.DB.prepare("DELETE FROM wn_passkeys WHERE id = ?").bind(pkId).run();
    return jsonResponse({ ok: true, deletedId: pkId });
  }

  if (subPath === "/security/sessions/revoke-others" && method === "POST") {
    const parsed = await readJsonBody(request).catch(() => ({ data: {} }));
    const scope = isOwner && parsed.data?.scope === "all" ? "all" : "self";
    const nowIso = new Date().toISOString();
    const curSid = auth.sid || "";
    if (scope === "all") {
      if (curSid) {
        await env.DB.prepare("UPDATE wn_sessions SET revoked_at = ? WHERE revoked_at = '' AND id != ?").bind(nowIso, curSid).run();
      } else {
        await env.DB.prepare("UPDATE wn_sessions SET revoked_at = ? WHERE revoked_at = ''").bind(nowIso).run();
      }
    } else {
      if (curSid) {
        await env.DB.prepare("UPDATE wn_sessions SET revoked_at = ? WHERE role = ? AND revoked_at = '' AND id != ?").bind(nowIso, viewerRole, curSid).run();
      } else {
        await env.DB.prepare("UPDATE wn_sessions SET revoked_at = ? WHERE role = ? AND revoked_at = ''").bind(nowIso, viewerRole).run();
      }
    }
    return jsonResponse({ ok: true });
  }

  if (subPath.startsWith("/security/sessions/") && method === "DELETE") {
    const sid = decodeURIComponent(subPath.slice("/security/sessions/".length));
    const existing = await env.DB.prepare("SELECT id, role FROM wn_sessions WHERE id = ?").bind(sid).first();
    if (!existing) return jsonResponse({ error: "未找到该登录设备" }, 404);
    if (!isOwner && existing.role !== viewerRole) return jsonResponse({ error: "无权下线对方的设备" }, 403);
    await env.DB.prepare("UPDATE wn_sessions SET revoked_at = ? WHERE id = ?").bind(new Date().toISOString(), sid).run();
    return jsonResponse({ ok: true, revokedId: sid });
  }

  if (subPath === "/security/invites" && method === "POST") {
    if (!isOwner) return jsonResponse({ error: "仅主理人可生成一次性设备授权链接" }, 403);
    const parsed = await readJsonBody(request).catch(() => ({ data: {} }));
    const targetRole = parsed.data?.targetRole === "him" ? "him" : "her";
    const label = cleanStr(parsed.data?.label || (targetRole === "him" ? "振国新设备" : "娜娜的新 iPhone"), 48);
    const rawToken = randomB64Url(24);
    const tokenHash = await sha256Hex(rawToken);
    const nowSec = Math.floor(Date.now() / 1000);
    const expiresAt = nowSec + WITHNANA_CONSTRAINTS.INVITE_TTL_SECONDS;
    const invId = genId("winv");
    await env.DB.prepare("DELETE FROM wn_device_invites WHERE expires_at <= ? OR used_at != ''").bind(nowSec - 3600).run();
    await env.DB
      .prepare(
        `INSERT INTO wn_device_invites (id, token_hash, target_role, label, expires_at, used_at, created_at)
         VALUES (?, ?, ?, ?, ?, '', ?)`
      )
      .bind(invId, tokenHash, targetRole, label, expiresAt, new Date().toISOString())
      .run();
    return jsonResponse({
      ok: true,
      id: invId,
      inviteToken: rawToken,
      targetRole,
      label,
      expiresInSeconds: WITHNANA_CONSTRAINTS.INVITE_TTL_SECONDS,
      expiresAt: expiresAt * 1000
    });
  }

  if (subPath === "/security/policy" && method === "PUT") {
    if (!isOwner) return jsonResponse({ error: "仅主理人可修改安全策略" }, 403);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const v2Row = await loadCottageV2Raw(env.DB);
    const curPrefs = parseJsonSafe(v2Row?.prefs_json, {});
    const nextPinDisabled = typeof d.pinPublicDisabled === "boolean" ? d.pinPublicDisabled : Boolean(curPrefs.pinPublicDisabled);
    await patchCottagePrefsKeys(env.DB, { pinPublicDisabled: nextPinDisabled }, new Date().toISOString());
    return jsonResponse({ ok: true, pinPublicDisabled: nextPinDisabled });
  }

  // Authenticated Password Management (Unified: Owner can set/update partner password; self can change password)
  if ((subPath === "/security/partner-password" || subPath === "/security/phone-password") && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const action = cleanStr(d.action || "change", 24);
    const v2Row = await loadCottageV2Raw(env.DB);
    const curPrefs = parseJsonSafe(v2Row?.prefs_json, {});
    const phoneAuth = curPrefs?.phoneAuth && typeof curPrefs.phoneAuth === "object" ? { ...curPrefs.phoneAuth } : {};
    const now = new Date().toISOString();

    if (action === "set-partner") {
      if (!isOwner) return jsonResponse({ error: "仅主理人可设置伴侣登录密码" }, 403);
      const nextPassword = typeof d.password === "string" ? d.password.trim() : "";
      if (nextPassword.length < 6 || nextPassword.length > 64) {
        return jsonResponse({ error: "密码需为 6–64 位字符" }, 400);
      }
      const iterations = Number(env.PBKDF2_ITERATIONS || 100000);
      const salt = randomHex(16);
      const hash = await derivePasswordHash(nextPassword, salt, iterations);
      phoneAuth.her = { hash, salt, setAt: now };
      await patchCottagePrefsKeys(env.DB, { phoneAuth }, now);
      return jsonResponse({ ok: true, herRegistered: true });
    }

    if (action === "reset-partner") {
      if (!isOwner) return jsonResponse({ error: "仅主理人可重置伴侣手机号密码" }, 403);
      delete phoneAuth.her;
      await patchCottagePrefsKeys(env.DB, { phoneAuth }, now);
      return jsonResponse({ ok: true, herRegistered: false });
    }

    const nextPassword = typeof d.password === "string" ? d.password.trim() : "";
    if (nextPassword.length < 6 || nextPassword.length > 64) {
      return jsonResponse({ error: "新密码需为 6–64 位字符" }, 400);
    }
    const existing = phoneAuth[viewerRole];
    if (existing?.hash && existing?.salt) {
      const currentPassword = typeof d.currentPassword === "string" ? d.currentPassword.trim() : "";
      const iterations = Number(env.PBKDF2_ITERATIONS || 100000);
      const check = await derivePasswordHash(currentPassword, existing.salt, iterations);
      if (!timingSafeEqualStr(check, existing.hash)) {
        return jsonResponse({ error: "当前密码不正确" }, 401);
      }
    }
    const iterations = Number(env.PBKDF2_ITERATIONS || 100000);
    const salt = randomHex(16);
    const hash = await derivePasswordHash(nextPassword, salt, iterations);
    phoneAuth[viewerRole] = { hash, salt, setAt: now };
    await patchCottagePrefsKeys(env.DB, { phoneAuth }, now);
    return jsonResponse({ ok: true, registered: true });
  }

  /* ==================== 2.5. KINETIC ROOM (/gym/) SUB-ROUTER ==================== */
  if (subPath === "/gym" || subPath.startsWith("/gym/")) {
    // Reuse auth.profile and ONLY load v2Row & passkey stats on GET /gym/bootstrap!
    const isGymBoot = subPath === "/gym/bootstrap" && method === "GET";
    const profileRow = auth.profile || (await loadProfileRaw(env.DB));
    let v2Prefs = {};
    let pkStats = { totalPasskeys: 0, myPasskeys: 0 };
    if (isGymBoot) {
      const [v2Row, stats] = await Promise.all([loadCottageV2Raw(env.DB), getPasskeyStats(env.DB, viewerRole)]);
      v2Prefs = parseJsonSafe(v2Row?.prefs_json, {});
      pkStats = stats;
    }
    const renewedCookie = isGymBoot
      ? await renewTrackedSessionIfNeeded(env.DB, auth, env.SESSION_SECRET, profileRow.partner_token_version, helpers, isHttps, crossSubdomain)
      : "";
    const gymResp = await handleGymRequest(request, env, subPath, method, {
      viewerRole,
      isOwner,
      auth: isOwner ? { ...auth, hasJournalSso: true } : auth,
      profileRow,
      renewedCookie,
      securityMeta: {
        sessionDays: WITHNANA_CONSTRAINTS.SESSION_DAYS,
        myPasskeyCount: pkStats.myPasskeys,
        totalPasskeys: pkStats.totalPasskeys,
        pinPublicDisabled: Boolean(v2Prefs?.pinPublicDisabled),
        currentSessionId: auth.sid || ""
      },
      readJsonBody,
      jsonResponse,
      securityHeaders,
      rewardCottage,
      scheduleBackground: scheduleBg
    });
    if (isGymBoot && isOwner && !auth.hasJournalSso) {
      return appendOwnerJournalSso(gymResp, true, helpers);
    }
    return gymResp;
  }

  /* ==================== 3. FULL BOOTSTRAP (SINGLE D1 BATCH + SLIDING 30-DAY RENEWAL) ==================== */
  if (subPath === "/bootstrap" && method === "GET") {
    await ensureSeedCoupleData(env.DB);
    const profileRow = auth.profile || (await loadProfileRaw(env.DB));
    const [batchResults, gymSummary, studySummary] = await Promise.all([
      d1BatchRead(env.DB, [
        env.DB.prepare("SELECT * FROM wn_reunions ORDER BY start_date DESC, episode_num DESC"),
        env.DB.prepare(
          `SELECT id, reunion_id, wish_id, (CASE WHEN LENGTH(thumb_data) > 0 THEN 1 ELSE 0 END) AS has_thumb,
                  width, height, dominant_color, taken_date, city, city_lat, city_lon,
                  title, caption, tags_json, frame_style, filter_style, tilt_deg, is_starred, is_moment,
                  back_note_him, back_note_him_at, back_note_her, back_note_her_at, seal_unlock_date,
                  uploaded_by, created_at, updated_at
           FROM wn_photos ORDER BY taken_date DESC, created_at DESC`
        ),
        env.DB.prepare("SELECT * FROM wn_letters ORDER BY created_at DESC"),
        env.DB.prepare("SELECT * FROM wn_prompts ORDER BY created_at DESC"),
        env.DB.prepare("SELECT * FROM wn_wishes ORDER BY status ASC, created_at DESC"),
        env.DB.prepare("SELECT * FROM wn_home_state WHERE id = 'home_main'"),
        env.DB.prepare("SELECT * FROM wn_pets ORDER BY id ASC"),
        env.DB.prepare("SELECT * FROM wn_pet_logs ORDER BY created_at DESC LIMIT 24"),
        env.DB.prepare("SELECT * FROM wn_cottage_v2 WHERE id = 'cottage_v2_main'"),
        env.DB.prepare("SELECT COUNT(*) AS total_cnt, SUM(CASE WHEN role = ? THEN 1 ELSE 0 END) AS my_cnt FROM wn_passkeys").bind(viewerRole)
      ]),
      getGymSummaryForCottage(env.DB, viewerRole).catch(() => null),
      isOwner ? getStudySummaryForOwner(env.DB) : Promise.resolve(null)
    ]);
    const [
      reunionsRes,
      photosRes,
      lettersRes,
      promptsRes,
      wishesRes,
      homeRes,
      petsRes,
      logsRes,
      v2Res,
      pkRes
    ] = batchResults;
    const homeRow = homeRes?.results?.[0] || null;
    const v2Row = v2Res?.results?.[0] || null;
    const pkRow = pkRes?.results?.[0] || {};
    const pkStats = {
      totalPasskeys: Number(pkRow.total_cnt || 0),
      myPasskeys: Number(pkRow.my_cnt || 0)
    };

    // Record couple visit into Cottage Visit Chronicle (debounced 10 min per partner; skip silent background prefetches)
    const bootUrl = new URL(request.url);
    const isSilentBoot = bootUrl.searchParams.get("silent") === "1";
    const bootSid = cleanStr(bootUrl.searchParams.get("sid") || "", 48);
    let effectiveV2Row = v2Row;
    let bootPresence = null;
    if (!isSilentBoot) {
      const viewerCity = viewerRole === "him" ? profileRow?.him_city || "上海" : profileRow?.her_city || "太原";
      const visitRes = await recordCottageVisit(env.DB, v2Row, viewerRole, viewerCity);
      effectiveV2Row = visitRes.v2Row;
      if (visitRes.recorded) {
        scheduleBg(mirrorWithNanaRecordsToDrive(env, "cottage"));
      }
      const presRes = await touchCottagePresence(env.DB, effectiveV2Row, viewerRole, {
        state: "enter",
        sessionId: bootSid,
        space: "cottage",
        isOwner
      });
      effectiveV2Row = presRes.v2Row;
      bootPresence = presRes.presence;
    } else {
      bootPresence = deriveCottagePresence(parseJsonSafe(effectiveV2Row?.prefs_json, {}), viewerRole, Date.now());
    }

    // Zero-touch background backfill: automatically archives any pre-existing D1 photos/records into owner's Google Drive
    scheduleBg(catchUpCoupleDriveInBackground(env, 12));

    // Sliding 30-day renewal directly on /bootstrap so 1-RTT boot never skips renewal!
    const renewedCookie = await renewTrackedSessionIfNeeded(
      env.DB,
      auth,
      env.SESSION_SECRET,
      profileRow.partner_token_version,
      helpers,
      isHttps,
      crossSubdomain
    );

    const hydratedReunions = (reunionsRes.results || []).map(hydrateReunion);
    const v2Prefs = parseJsonSafe(effectiveV2Row?.prefs_json, {});

    const bootResp = jsonResponse(
      {
        ok: true,
        serverNowMs: Date.now(),
        viewer: {
          role: viewerRole,
          isOwner,
          authVia: auth.authVia || "token",
          hasJournalSso: Boolean(auth.hasJournalSso || isOwner),
          sessionDays: WITHNANA_CONSTRAINTS.SESSION_DAYS,
          currentSessionId: auth.sid || "",
          myPasskeyCount: pkStats.myPasskeys,
          totalPasskeys: pkStats.totalPasskeys,
          pinPublicDisabled: Boolean(v2Prefs?.pinPublicDisabled),
          name: viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜",
          displayName:
            viewerRole === "him"
              ? (profileRow.him_name || "振国") === "振国"
                ? "王振国"
                : profileRow.him_name
              : profileRow.her_name || "娜娜"
        },
        profile: hydrateProfile(profileRow, isOwner),
        reunions: hydratedReunions,
        photos: (photosRes.results || []).map((r) => hydratePhoto(r, false)),
        letters: (lettersRes.results || []).map((r) => hydrateLetter(r, viewerRole)),
        prompts: (promptsRes.results || []).map((r) => hydratePrompt(r, viewerRole)),
        wishes: (wishesRes.results || []).map(hydrateWish),
        home: hydrateHome(homeRow),
        pets: (petsRes.results || []).map(hydratePet),
        petLogs: (logsRes.results || []).map(hydratePetLog),
        souvenirs: deriveCitySouvenirs(hydratedReunions),
        cottageV2: hydrateCottageV2(effectiveV2Row),
        presence: bootPresence,
        gymSummary,
        studySummary: isOwner ? studySummary : null
      },
      200,
      renewedCookie ? { "Set-Cookie": renewedCookie } : {}
    );
    if (isOwner && !auth.hasJournalSso) {
      return appendOwnerJournalSso(bootResp, true, helpers);
    }
    return bootResp;
  }

  /* ==================== 3.5. LIGHTWEIGHT 30S FOREGROUND LIVE PULSE (SINGLE D1 BATCH) ==================== */
  if (subPath === "/pulse" && method === "GET") {
    await ensureSeedCoupleData(env.DB);
    const today = getBeijingToday();
    const [profileRes, homeRes, petsRes, v2Res, unreadLtrRes] = await d1BatchRead(env.DB, [
      env.DB.prepare("SELECT him_heartbeat_at, her_heartbeat_at, him_city, her_city, updated_at FROM wn_profile WHERE id = 'couple_main'"),
      env.DB.prepare("SELECT * FROM wn_home_state WHERE id = 'home_main'"),
      env.DB.prepare("SELECT id, visit_json FROM wn_pets ORDER BY id ASC"),
      env.DB.prepare("SELECT * FROM wn_cottage_v2 WHERE id = 'cottage_v2_main'"),
      env.DB
        .prepare(
          `SELECT COUNT(*) AS cnt FROM wn_letters
           WHERE is_opened = 0 AND author != ?
             AND NOT (kind = 'capsule' AND unlock_date != '' AND unlock_date > ?)`
        )
        .bind(viewerRole, today)
    ]);
    const profileRow = profileRes?.results?.[0] || null;
    const homeRow = homeRes?.results?.[0] || null;
    const v2Row = v2Res?.results?.[0] || null;
    const unreadLtrRow = unreadLtrRes?.results?.[0] || null;
    let effectiveV2Row = v2Row;
    const pulseUrl = new URL(request.url);
    if (pulseUrl.searchParams.get("visit") === "1") {
      const viewerCity = viewerRole === "him" ? profileRow?.him_city || "上海" : profileRow?.her_city || "太原";
      const visitRes = await recordCottageVisit(env.DB, v2Row, viewerRole, viewerCity);
      effectiveV2Row = visitRes.v2Row;
      if (visitRes.recorded) {
        scheduleBg(mirrorWithNanaRecordsToDrive(env, "cottage"));
      }
    }
    let pulsePresence = null;
    if (pulseUrl.searchParams.get("inCottage") === "1") {
      const pSid = cleanStr(pulseUrl.searchParams.get("sid") || "", 48);
      const presRes = await touchCottagePresence(env.DB, effectiveV2Row, viewerRole, {
        state: "heartbeat",
        sessionId: pSid,
        space: "cottage",
        isOwner
      });
      effectiveV2Row = presRes.v2Row;
      pulsePresence = presRes.presence;
    } else {
      pulsePresence = deriveCottagePresence(parseJsonSafe(effectiveV2Row?.prefs_json, {}), viewerRole, Date.now());
    }
    const home = hydrateHome(homeRow);
    const v2 = hydrateCottageV2(effectiveV2Row);
    const unreadLetters = Number(unreadLtrRow?.cnt || 0);
    const incomingPet = (petsRes.results || []).find((p) => {
      const v = parseJsonSafe(p.visit_json, {});
      return Boolean(v?.active && v.toRole === viewerRole);
    });
    const unreadSignal = (v2.signals || []).find((s) => s.to === viewerRole && !s.readAt) || null;

    return jsonResponse({
      ok: true,
      himHeartbeatAt: profileRow?.him_heartbeat_at || "",
      herHeartbeatAt: profileRow?.her_heartbeat_at || "",
      warmth: home.warmth,
      doubleWarmthActive: home.coCareToday.doubleWarmthActive,
      goodnight: home.goodnight,
      focus: home.focus,
      cups: v2.cups,
      visitBook: v2.visitBook,
      presence: pulsePresence,
      lampState: v2.prefs.lampState || null,
      musicLive: v2.prefs.music?.liveSync || null,
      musicFavorites: v2.prefs.music?.favorites || [],
      rugSecrets: v2.prefs.rugSecrets || { him: null, her: null },
      hidingSpots: v2.prefs.hidingSpots || { him: {}, her: {} },
      rugSecret: v2.prefs.rugSecret || null,
      rugFund: v2.prefs.rugFund || 0,
      periodCare: v2.prefs.periodCare || null,
      petBowls: v2.prefs.petBowls || null,
      serverNowMs: Date.now(),
      notesCount: v2.notes.length,
      unreadMailCount: unreadLetters,
      unreadSignal,
      todaySignalsCount: v2.todaySignalsCount || 0,
      incomingVisitPetId: incomingPet ? incomingPet.id : "",
      updatedAt: [profileRow?.updated_at, home.updatedAt, v2.updatedAt].filter(Boolean).sort().pop() || ""
    });
  }

  /* ==================== 3.6. REAL-TIME TRI-SPACE PRESENCE (COTTAGE / GYM / STUDY) ==================== */
  if (subPath === "/presence" && method === "GET") {
    const v2Row = await loadCottageV2Raw(env.DB);
    return jsonResponse({
      ok: true,
      presence: deriveCottagePresence(parseJsonSafe(v2Row?.prefs_json, {}), viewerRole, Date.now()),
      serverNowMs: Date.now()
    });
  }

  if (subPath === "/presence" && method === "POST") {
    let payload = {};
    try {
      const txt = await request.text();
      if (txt) payload = JSON.parse(txt);
    } catch {
      payload = {};
    }
    const state = ["enter", "heartbeat", "leave", "wave"].includes(payload?.state) ? payload.state : "heartbeat";
    const sessionId = cleanStr(payload?.sessionId || "", 48);
    const rawSpace = String(payload?.space || "").trim().toLowerCase();
    const v2Row = await loadCottageV2Raw(env.DB);
    // Strict owner-only study space guard: non-owner cookies can never report or clobber "study" presence
    if (rawSpace === "study" && !isOwner) {
      return jsonResponse({
        ok: true,
        ignored: true,
        presence: deriveCottagePresence(parseJsonSafe(v2Row?.prefs_json, {}), viewerRole, Date.now()),
        serverNowMs: Date.now()
      });
    }
    const presRes = await touchCottagePresence(env.DB, v2Row, viewerRole, {
      state,
      sessionId,
      space: rawSpace || "cottage",
      isOwner
    });
    return jsonResponse({
      ok: true,
      presence: presRes.presence,
      serverNowMs: Date.now()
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
    const himLat = parseOptionalCoord(d.himLat, -90, 90) ?? (parseOptionalCoord(cur.him_lat, -90, 90) ?? 31.2304);
    const himLon = parseOptionalCoord(d.himLon, -180, 180) ?? (parseOptionalCoord(cur.him_lon, -180, 180) ?? 121.4737);
    const herName = d.herName !== undefined ? cleanStr(d.herName, 20) || cur.her_name : cur.her_name;
    const herCity = d.herCity !== undefined ? cleanStr(d.herCity, 24) || cur.her_city : cur.her_city;
    const herLat = parseOptionalCoord(d.herLat, -90, 90) ?? (parseOptionalCoord(cur.her_lat, -90, 90) ?? 37.8706);
    const herLon = parseOptionalCoord(d.herLon, -180, 180) ?? (parseOptionalCoord(cur.her_lon, -180, 180) ?? 112.5489);

    let milestonesJson = cur.milestones_json;
    if (Array.isArray(d.milestones)) {
      const cleaned = d.milestones
        .slice(0, 32)
        .map((m) => {
          const calendar = m?.calendar === "lunar" ? "lunar" : "solar";
          const rawLm = Math.round(Number(m?.lunarMonth));
          const rawLd = Math.round(Number(m?.lunarDay));
          const lunarMonth = calendar === "lunar" && rawLm >= 1 && rawLm <= 12 ? rawLm : null;
          const lunarDay = calendar === "lunar" && rawLd >= 1 && rawLd <= 30 ? rawLd : null;
          const birthYearRaw = Math.round(Number(m?.birthYear));
          const birthYear = birthYearRaw >= 1900 && birthYearRaw <= 2100 ? birthYearRaw : null;
          const date = cleanDate(m?.date || "");
          const category = ["birthday", "love", "festival", "custom"].includes(m?.category) ? m.category : "custom";
          const icon = cleanStr(m?.icon || "", 8) || (category === "birthday" ? "🎂" : "✦");
          const item = {
            id: cleanStr(m?.id || genId("ms"), 40),
            title: cleanStr(m?.title || "", 40),
            calendar,
            date,
            repeatYearly: m?.repeatYearly !== undefined ? Boolean(m.repeatYearly) : true,
            category,
            icon
          };
          if (lunarMonth && lunarDay) {
            item.lunarMonth = lunarMonth;
            item.lunarDay = lunarDay;
          }
          if (birthYear) item.birthYear = birthYear;
          return item;
        })
        .filter((m) => m.title && (m.calendar === "lunar" ? Boolean(m.lunarMonth && m.lunarDay) : Boolean(m.date)));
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

  /* ==================== 5.2. REAL-TIME GPS LOCATION SYNC (PER-ROLE) ==================== */
  if (subPath === "/location" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const lat = parseOptionalCoord(d.lat, -90, 90);
    const lon = parseOptionalCoord(d.lon, -180, 180);
    if (lat === null || lon === null) {
      return jsonResponse({ error: "坐标无效，无法更新定位" }, 400);
    }
    const safeLat = Math.round(lat * 10000) / 10000;
    const safeLon = Math.round(lon * 10000) / 10000;
    let city = cleanStr(d.city || "", 24);
    if (!city && typeof helpers.guessNearestCityLabel === "function") {
      city = cleanStr(helpers.guessNearestCityLabel(safeLat, safeLon, 0.55) || "", 24);
    }
    if (!city && typeof helpers.reverseGeocodeCity === "function") {
      try {
        city = cleanStr((await helpers.reverseGeocodeCity(safeLat, safeLon, env)) || "", 24);
      } catch {}
    }
    const cur = await loadProfileRaw(env.DB);
    if (!city) city = viewerRole === "him" ? cur.him_city || "上海" : cur.her_city || "太原";
    const now = new Date().toISOString();
    if (viewerRole === "him") {
      await env.DB
        .prepare("UPDATE wn_profile SET him_city = ?, him_lat = ?, him_lon = ?, updated_at = ? WHERE id = 'couple_main'")
        .bind(city, safeLat, safeLon, now)
        .run();
    } else {
      await env.DB
        .prepare("UPDATE wn_profile SET her_city = ?, her_lat = ?, her_lon = ?, updated_at = ? WHERE id = 'couple_main'")
        .bind(city, safeLat, safeLon, now)
        .run();
    }
    const updated = await loadProfileRaw(env.DB);
    const p = hydrateProfile(updated, isOwner);
    const [himW, herW] = await Promise.all([
      helpers.fetchWeatherAtCoords(p.him.lat, p.him.lon, p.him.city, env),
      helpers.fetchWeatherAtCoords(p.her.lat, p.her.lon, p.her.city, env)
    ]);
    return jsonResponse({
      ok: true,
      city,
      profile: p,
      twinWeather: {
        ok: true,
        distanceKm: p.distanceKm,
        him: himW,
        her: herW
      }
    });
  }

  /* ==================== 5.3. COUPLE INSTANT SIGNALS (KISS / MISS / HUG / NOTE) ==================== */
  if (subPath === "/signals" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const PRESETS = {
      kiss: { emoji: "😘", text: "给你发来一个亲亲" },
      miss: { emoji: "💭", text: "此刻很想你" },
      hug: { emoji: "🫂", text: "隔空抱抱你" },
      meal: { emoji: "🍚", text: "记得按时好好吃饭" },
      sleep: { emoji: "🌙", text: "早点休息，梦里见" },
      note: { emoji: "💌", text: "想对你说句话" },
      voice: { emoji: "🎙️", text: "给你发来一条语音悄悄话" }
    };
    const kind = Object.prototype.hasOwnProperty.call(PRESETS, d.kind) ? d.kind : "miss";
    const emoji = cleanStr(d.emoji || "", 8) || PRESETS[kind].emoji;
    const text = cleanStr(d.text || "", 80) || PRESETS[kind].text;
    const replyToId = cleanStr(d.replyToId || "", 40);
    let audioData = "";
    let audioDuration = 0;
    if (kind === "voice" && typeof d.audioData === "string") {
      const rawAudio = d.audioData.trim();
      if (rawAudio.length > 280000) {
        return jsonResponse({ error: "语音超过 15 秒体积限制，请录简短一点" }, 400);
      }
      if (!/^data:audio\/(webm|mp4|mpeg|ogg|aac|wav|x-m4a|mp3)[^,]*;base64,[A-Za-z0-9+/=]+$/i.test(rawAudio)) {
        return jsonResponse({ error: "不支持的语音格式" }, 400);
      }
      audioData = rawAudio;
      audioDuration = Math.max(1, Math.min(20, Math.round(Number(d.audioDuration) || 5)));
    }
    const otherRole = viewerRole === "him" ? "her" : "him";
    const now = new Date().toISOString();

    const [v2Row, profileRow] = await Promise.all([loadCottageV2Raw(env.DB), loadProfileRaw(env.DB)]);
    const prefsRaw = parseJsonSafe(v2Row?.prefs_json, {});
    const prevSignals = Array.isArray(prefsRaw.signals) ? prefsRaw.signals.slice(0, 24) : [];
    // If replying to partner's signal, auto-mark partner's unread signals as read
    const markedPrev = prevSignals.map((s) =>
      s && s.to === viewerRole && !s.readAt ? { ...s, readAt: now } : s
    );
    const newSig = {
      id: genId("sig"),
      from: viewerRole,
      to: otherRole,
      kind,
      emoji,
      text: kind === "voice" && audioDuration ? `发来一条 ${audioDuration}" 语音悄悄话` : text,
      audioData,
      audioDuration,
      replyToId,
      createdAt: now,
      readAt: ""
    };
    // Keep audioData on at most the 6 newest voice signals so D1 row stays ultra-fast!
    let voiceKept = 0;
    const nextSignals = [newSig, ...markedPrev].slice(0, 24).map((s) => {
      if (s && s.audioData) {
        voiceKept++;
        if (voiceKept > 6) return { ...s, audioData: "" };
      }
      return s;
    });
    await patchCottagePrefsKeys(env.DB, { signals: nextSignals }, now);

    const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
    const home = await rewardCottage(env.DB, {
      actor: viewerRole,
      warmthDelta: 5,
      plantDelta: 3,
      actionType: "signal",
      logMessage: `${actorName}悄悄传来心意：${emoji} ${text}`
    });
    const updatedV2 = hydrateCottageV2(await loadCottageV2Raw(env.DB), { includeAudio: false });
    return jsonResponse({
      ok: true,
      signal: { ...newSig, audioData: "" },
      todaySignalsCount: updatedV2.todaySignalsCount,
      home,
      cottageV2: updatedV2
    });
  }

  if (subPath === "/signals/ack" && method === "POST") {
    const now = new Date().toISOString();
    const v2Row = await loadCottageV2Raw(env.DB);
    const prefsRaw = parseJsonSafe(v2Row?.prefs_json, {});
    const prevSignals = Array.isArray(prefsRaw.signals) ? prefsRaw.signals : [];
    const nextSignals = prevSignals.map((s) =>
      s && s.to === viewerRole && !s.readAt ? { ...s, readAt: now } : s
    );
    const freshV2 = await patchCottagePrefsKeys(env.DB, { signals: nextSignals }, now);
    const updatedV2 = hydrateCottageV2(freshV2 || (await loadCottageV2Raw(env.DB)));
    return jsonResponse({ ok: true, signals: updatedV2.signals, cottageV2: updatedV2 });
  }

  /* ==================== 5.4. CUSTOM COUPLE DATE / FOOD POCKET (GACHA UPGRADE) ==================== */
  if (subPath === "/date-pocket" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const title = cleanStr(d.title || "", 60);
    if (!title) return jsonResponse({ error: "请输入想一起去的店、电影或地方" }, 400);
    const city = cleanStr(d.city || "", 24);
    const cat = ["food", "date", "movie", "trip"].includes(d.cat) ? d.cat : "date";
    const now = new Date().toISOString();
    const v2Row = await loadCottageV2Raw(env.DB);
    const prefsRaw = parseJsonSafe(v2Row?.prefs_json, {});
    const prev = Array.isArray(prefsRaw.datePocket) ? prefsRaw.datePocket.slice(0, 59) : [];
    const item = { id: genId("dp"), title, city, cat, addedBy: viewerRole, done: false, doneAt: "", createdAt: now };
    const freshV2 = await patchCottagePrefsKeys(env.DB, { datePocket: [item, ...prev] }, now);
    const updatedV2 = hydrateCottageV2(freshV2 || (await loadCottageV2Raw(env.DB)));
    return jsonResponse({ ok: true, item, datePocket: updatedV2.datePocket, cottageV2: updatedV2 });
  }

  if (subPath.startsWith("/date-pocket/") && (method === "PUT" || method === "DELETE")) {
    const itemId = decodeURIComponent(subPath.slice("/date-pocket/".length)).trim();
    if (!itemId) return jsonResponse({ error: "缺少条目 ID" }, 400);
    const v2Row = await loadCottageV2Raw(env.DB);
    const prefsRaw = parseJsonSafe(v2Row?.prefs_json, {});
    const prev = Array.isArray(prefsRaw.datePocket) ? prefsRaw.datePocket : [];
    const now = new Date().toISOString();
    let nextList = prev;
    if (method === "DELETE") {
      nextList = prev.filter((x) => x && x.id !== itemId);
    } else {
      const parsed = await readJsonBody(request);
      if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
      const done = Boolean(parsed.data?.done);
      nextList = prev.map((x) =>
        x && x.id === itemId ? { ...x, done, doneAt: done ? getBeijingToday() : "" } : x
      );
    }
    const freshV2 = await patchCottagePrefsKeys(env.DB, { datePocket: nextList }, now);
    const updatedV2 = hydrateCottageV2(freshV2 || (await loadCottageV2Raw(env.DB)));
    return jsonResponse({ ok: true, datePocket: updatedV2.datePocket, cottageV2: updatedV2 });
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
    const prevProfile = await loadProfileRaw(env.DB);
    const prevHb = viewerRole === "him" ? prevProfile.him_heartbeat_at : prevProfile.her_heartbeat_at;
    const withinCooldown = Boolean(prevHb) && Date.now() - Date.parse(prevHb) < 120 * 1000;
    const now = new Date().toISOString();
    if (viewerRole === "him") {
      await env.DB.prepare("UPDATE wn_profile SET him_heartbeat_at = ?, updated_at = ? WHERE id = 'couple_main'").bind(now, now).run();
    } else {
      await env.DB.prepare("UPDATE wn_profile SET her_heartbeat_at = ?, updated_at = ? WHERE id = 'couple_main'").bind(now, now).run();
    }
    const updated = await loadProfileRaw(env.DB);
    const actorName = viewerRole === "him" ? updated.him_name || "振国" : updated.her_name || "娜娜";
    const home = withinCooldown
      ? hydrateHome(await loadHomeRaw(env.DB))
      : await rewardCottage(env.DB, {
          actor: viewerRole,
          warmthDelta: 8,
          plantDelta: 5,
          actionType: "heartbeat",
          logMessage: `${actorName}递来一颗跨城思念星，豆包开心得摇着尾巴转了个圈 ✦`
        });
    return jsonResponse({ ok: true, profile: hydrateProfile(updated, isOwner), home });
  }

  // Daily Ritual Mood Check-In (SumOne / Widgetable inspired retention loop)
  if (subPath === "/home/checkin" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const mood = cleanStr(parsed.data?.mood || "", 8) || (viewerRole === "him" ? "☀️" : "🌷");
    const note = cleanStr(parsed.data?.note || "", 60);
    const [v2Row, profileRow] = await Promise.all([loadCottageV2Raw(env.DB), loadProfileRaw(env.DB)]);
    const prefsRaw = parseJsonSafe(v2Row?.prefs_json, {});
    const today = getBeijingToday();
    const yesterday = new Date(Date.now() + 8 * 3600 * 1000 - 86400000).toISOString().slice(0, 10);
    const now = new Date().toISOString();
    const ck = prefsRaw.dailyCheckin && typeof prefsRaw.dailyCheckin === "object" ? { ...prefsRaw.dailyCheckin } : {};
    const alreadyCheckedToday = (viewerRole === "him" ? ck.himDate : ck.herDate) === today;
    if (viewerRole === "him") {
      ck.himDate = today;
      ck.himMood = mood;
      ck.himNote = note;
      ck.himAt = now;
    } else {
      ck.herDate = today;
      ck.herMood = mood;
      ck.herNote = note;
      ck.herAt = now;
    }
    let justCompletedBoth = false;
    if (ck.himDate === today && ck.herDate === today && ck.lastBothDate !== today) {
      ck.streak = ck.lastBothDate === yesterday ? (Number(ck.streak) || 0) + 1 : 1;
      ck.lastBothDate = today;
      justCompletedBoth = true;
    }
    await patchCottagePrefsKeys(env.DB, { dailyCheckin: ck }, now);

    if (note) {
      if (viewerRole === "him") {
        await env.DB.prepare("UPDATE wn_profile SET him_status = ?, him_status_emoji = ?, him_status_at = ?, updated_at = ? WHERE id = 'couple_main'").bind(note, mood, now, now).run();
      } else {
        await env.DB.prepare("UPDATE wn_profile SET her_status = ?, her_status_emoji = ?, her_status_at = ?, updated_at = ? WHERE id = 'couple_main'").bind(note, mood, now, now).run();
      }
    }

    const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
    let home = hydrateHome(await loadHomeRaw(env.DB));
    if (!alreadyCheckedToday || justCompletedBoth) {
      home = await rewardCottage(env.DB, {
        actor: viewerRole,
        warmthDelta: justCompletedBoth ? 20 : 10,
        plantDelta: justCompletedBoth ? 10 : 5,
        actionType: "checkin",
        logMessage: justCompletedBoth
          ? `今日双城默契签到达成（连续 ${ck.streak} 天）✦ 屋里洒下一片暖金星光`
          : `${actorName}打卡了今日心情 ${mood}${note ? `「${note}」` : ""}`
      });
    }
    const [updatedV2, updatedProfile, logsRes] = await Promise.all([
      loadCottageV2Raw(env.DB),
      loadProfileRaw(env.DB),
      env.DB.prepare("SELECT * FROM wn_pet_logs ORDER BY created_at DESC LIMIT 24").all()
    ]);
    return jsonResponse({
      ok: true,
      justCompletedBoth,
      cottageV2: hydrateCottageV2(updatedV2),
      profile: hydrateProfile(updatedProfile, isOwner),
      home,
      petLogs: (logsRes.results || []).map(hydratePetLog)
    });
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
    const { startDate, endDate } = normalizeDateRange(d.startDate, d.endDate);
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
        parseOptionalCoord(d.cityLat, -90, 90),
        parseOptionalCoord(d.cityLon, -180, 180),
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

    const [row, allReunionsRes, profileRow] = await Promise.all([
      env.DB.prepare("SELECT * FROM wn_reunions WHERE id = ?").bind(id).first(),
      env.DB.prepare("SELECT status, city, to_city FROM wn_reunions").all(),
      loadProfileRaw(env.DB)
    ]);
    const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
    const home = await rewardCottage(env.DB, {
      actor: viewerRole,
      warmthDelta: status === "planned" ? 25 : 40,
      plantDelta: 16,
      actionType: "reunion",
      logMessage:
        status === "planned"
          ? `${actorName}预约了第 ${episodeNum} 次相聚「${title}」，豆包已经把小行李箱放到了门口`
          : `${actorName}珍藏了第 ${episodeNum} 次相聚「${title}」，壁炉架添了一件${cleanStr(d.city || "太原", 24)}纪念摆件`
    });
    await pushCoupleChatEvent(env.DB, {
      fromRole: viewerRole,
      textContent: `🚄 ${actorName}记录了新的相聚车票：《${title}》`,
      payload: {
        eventKind: "reunion",
        targetId: id,
        emoji: "🚄",
        title: `新的相聚车票：《${title}》`,
        subtitle: `${cleanStr(d.fromCity || "上海", 30)} → ${cleanStr(d.toCity || "太原", 30)} · ${startDate}`
      }
    });
    const souvenirs = deriveCitySouvenirs((allReunionsRes.results || []).map((r) => ({ status: r.status, city: r.city, toCity: r.to_city })));
    scheduleBg(mirrorWithNanaRecordsToDrive(env, "reunions"));
    return jsonResponse({ ok: true, reunion: hydrateReunion(row), home, souvenirs }, 201);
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

      const nextRange = normalizeDateRange(
        d.startDate !== undefined ? cleanDate(d.startDate) || existing.start_date : existing.start_date,
        d.endDate !== undefined ? cleanDate(d.endDate) || existing.end_date : existing.end_date
      );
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
          nextRange.startDate,
          nextRange.endDate,
          d.city !== undefined ? cleanStr(d.city, 30) : existing.city,
          d.cityLat !== undefined ? parseOptionalCoord(d.cityLat, -90, 90) : existing.city_lat,
          d.cityLon !== undefined ? parseOptionalCoord(d.cityLon, -180, 180) : existing.city_lon,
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

      const [updated, allReunionsRes] = await Promise.all([
        env.DB.prepare("SELECT * FROM wn_reunions WHERE id = ?").bind(rid).first(),
        env.DB.prepare("SELECT status, city, to_city FROM wn_reunions").all()
      ]);
      let home = null;
      if (existing.status === "planned" && updated.status !== "planned") {
        home = await rewardCottage(env.DB, {
          actor: viewerRole,
          warmthDelta: 30,
          plantDelta: 14,
          actionType: "reunion",
          logMessage: `相聚「${updated.title}」已检票启程，小屋收获了${updated.city || updated.to_city}纪念摆件 ✦`
        });
      }
      const souvenirs = deriveCitySouvenirs((allReunionsRes.results || []).map((r) => ({ status: r.status, city: r.city, toCity: r.to_city })));
      scheduleBg(mirrorWithNanaRecordsToDrive(env, "reunions"));
      return jsonResponse({ ok: true, reunion: hydrateReunion(updated), souvenirs, ...(home ? { home } : {}) });
    }
    if (method === "DELETE") {
      await env.DB.prepare("UPDATE wn_photos SET reunion_id = NULL WHERE reunion_id = ?").bind(rid).run();
      await env.DB.prepare("UPDATE wn_wishes SET reunion_id = NULL WHERE reunion_id = ?").bind(rid).run();
      await env.DB.prepare("DELETE FROM wn_reunions WHERE id = ?").bind(rid).run();
      const allReunionsRes = await env.DB.prepare("SELECT status, city, to_city FROM wn_reunions").all();
      const souvenirs = deriveCitySouvenirs((allReunionsRes.results || []).map((r) => ({ status: r.status, city: r.city, toCity: r.to_city })));
      scheduleBg(mirrorWithNanaRecordsToDrive(env, "reunions"));
      return jsonResponse({ ok: true, id: rid, souvenirs });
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
        parseOptionalCoord(d.cityLat, -90, 90),
        parseOptionalCoord(d.cityLon, -180, 180),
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

    const sealDate = cleanDate(d.sealUnlockDate || "");
    const isFutureSealed = Boolean(sealDate && sealDate > getBeijingToday());
    if (reunionId && !isFutureSealed) {
      await env.DB
        .prepare("UPDATE wn_reunions SET cover_photo_id = COALESCE(cover_photo_id, ?), updated_at = ? WHERE id = ?")
        .bind(id, now, reunionId)
        .run();
    }
    if (wishId && !isFutureSealed) {
      await env.DB
        .prepare("UPDATE wn_wishes SET status = 'done', completed_date = COALESCE(NULLIF(completed_date, ''), ?), photo_id = ?, reunion_id = COALESCE(reunion_id, ?), updated_at = ? WHERE id = ?")
        .bind(takenDate, id, reunionId, now, wishId)
        .run();
    }

    const [row, profileRow, updatedReuRow, updatedWishRow] = await Promise.all([
      env.DB.prepare("SELECT * FROM wn_photos WHERE id = ?").bind(id).first(),
      loadProfileRaw(env.DB),
      reunionId && !isFutureSealed ? env.DB.prepare("SELECT * FROM wn_reunions WHERE id = ?").bind(reunionId).first() : Promise.resolve(null),
      wishId && !isFutureSealed ? env.DB.prepare("SELECT * FROM wn_wishes WHERE id = ?").bind(wishId).first() : Promise.resolve(null)
    ]);
    const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
    const home = await rewardCottage(env.DB, {
      actor: viewerRole,
      warmthDelta: 25,
      plantDelta: 12,
      actionType: "photo",
      logMessage: `${actorName}往影壁挂上了一张新合影，小屋客厅画框也同步换上了温柔新光影`
    });
    // Automatically archive genuine full-res image + index to owner's Google Drive (non-blocking for BOTH him & her!)
    if (row) scheduleBg(mirrorWithNanaPhotoToDrive(env, row));
    // Invariant: NEVER echo back 780 KB full imageData on POST /photos (client already holds it in LRU cache!)
    return jsonResponse(
      {
        ok: true,
        photo: hydratePhoto(row, false),
        home,
        ...(updatedReuRow ? { updatedReunion: hydrateReunion(updatedReuRow) } : {}),
        ...(updatedWishRow ? { updatedWish: hydrateWish(updatedWishRow) } : {})
      },
      201
    );
  }

  // Single-RTT Batch Thumbnail Hydration (1 D1 query for up to 48 thumbnails — 100x faster Gallery & City Album loading!)
  if (subPath === "/photos/thumbs" && method === "GET") {
    const rawIds = new URL(request.url).searchParams.get("ids") || "";
    const ids = [...new Set(rawIds.split(",").map((s) => cleanStr(s, 60)).filter(Boolean))].slice(0, 48);
    if (!ids.length) {
      return jsonResponse({ ok: true, thumbs: {} }, 200, { "Cache-Control": "private, max-age=300", Vary: "Cookie" });
    }
    const placeholders = ids.map(() => "?").join(", ");
    const rowsRes = await env.DB
      .prepare(`SELECT id, thumb_data, seal_unlock_date, updated_at, created_at FROM wn_photos WHERE id IN (${placeholders})`)
      .bind(...ids)
      .all();
    const today = getBeijingToday();
    const thumbs = {};
    for (const r of rowsRes.results || []) {
      if (!r || !r.id) continue;
      if (r.seal_unlock_date && r.seal_unlock_date > today) continue;
      if (typeof r.thumb_data === "string" && r.thumb_data.startsWith("data:image/")) {
        thumbs[r.id] = {
          data: r.thumb_data,
          v: r.updated_at || r.created_at || "1"
        };
      }
    }
    return jsonResponse(
      { ok: true, thumbs },
      200,
      { "Cache-Control": "private, max-age=300", Vary: "Cookie" }
    );
  }

  // Atomic Batch Bind / Unbind Photos to a Reunion (Footprints City Album <-> Reunions <-> Gallery Linkage!)
  if (subPath === "/photos/batch-reunion" && method === "PUT") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const rawList = Array.isArray(d.photoIds) ? d.photoIds : [];
    const photoIds = [...new Set(rawList.map((x) => cleanStr(x, 60)).filter(Boolean))].slice(0, 200);
    if (!photoIds.length) {
      return jsonResponse({ error: "请先选择至少一张照片" }, 400);
    }
    const reunionId = cleanStr(d.reunionId || "", 60) || null;
    let targetReu = null;
    if (reunionId) {
      targetReu = await env.DB.prepare("SELECT * FROM wn_reunions WHERE id = ?").bind(reunionId).first();
      if (!targetReu) {
        return jsonResponse({ error: "未找到指定的相聚记录，请刷新后重试" }, 404);
      }
    }
    const now = new Date().toISOString();
    const placeholders = photoIds.map(() => "?").join(", ");
    const updRes = await env.DB
      .prepare(`UPDATE wn_photos SET reunion_id = ?, updated_at = ? WHERE id IN (${placeholders})`)
      .bind(reunionId, now, ...photoIds)
      .run();

    let updatedReunion = null;
    if (reunionId && targetReu) {
      if (!targetReu.cover_photo_id) {
        const today = getBeijingToday();
        const firstUnsealed = await env.DB
          .prepare(
            `SELECT id FROM wn_photos
             WHERE id IN (${placeholders}) AND (seal_unlock_date IS NULL OR seal_unlock_date = '' OR seal_unlock_date <= ?)
             ORDER BY taken_date DESC, created_at DESC LIMIT 1`
          )
          .bind(...photoIds, today)
          .first();
        if (firstUnsealed?.id) {
          await env.DB
            .prepare("UPDATE wn_reunions SET cover_photo_id = ?, updated_at = ? WHERE id = ? AND cover_photo_id IS NULL")
            .bind(firstUnsealed.id, now, reunionId)
            .run();
        }
      }
      const reuRow = await env.DB.prepare("SELECT * FROM wn_reunions WHERE id = ?").bind(reunionId).first();
      if (reuRow) updatedReunion = hydrateReunion(reuRow);
    }

    scheduleBg(
      mirrorWithNanaRecordsToDrive(env, "photos-index").then(() =>
        updatedReunion ? mirrorWithNanaRecordsToDrive(env, "reunions") : null
      )
    );

    return jsonResponse({
      ok: true,
      updatedCount: Number(updRes?.meta?.changes ?? photoIds.length),
      photoIds,
      reunionId,
      ...(updatedReunion ? { updatedReunion } : {})
    });
  }

  // Ultra-fast immutable binary thumbnail & full-media streaming endpoints (metadata-only 304!)
  const photoBinMatch = subPath.match(/^\/photos\/([^/]+)\/(thumb|media)$/);
  if (photoBinMatch && method === "GET") {
    const pid = decodeURIComponent(photoBinMatch[1]);
    const kind = photoBinMatch[2];
    const meta = await env.DB
      .prepare("SELECT id, seal_unlock_date, updated_at, created_at FROM wn_photos WHERE id = ?")
      .bind(pid)
      .first();
    if (!meta) return jsonResponse({ error: "未找到这张照片" }, 404);
    if (meta.seal_unlock_date && meta.seal_unlock_date > getBeijingToday()) {
      return jsonResponse({ error: "照片尚在时光封存中" }, 403, { "Cache-Control": "no-store" });
    }
    const etag = `"wn-${kind}-${meta.id}-${meta.updated_at || meta.created_at || "1"}"`;
    if (request.headers.get("if-none-match") === etag) {
      return new Response(null, {
        status: 304,
        headers: securityHeaders({
          ETag: etag,
          "Cache-Control": "private, max-age=31536000, immutable",
          Vary: "Cookie"
        })
      });
    }
    const col = kind === "media" ? "image_data, thumb_data" : "thumb_data";
    const row = await env.DB.prepare(`SELECT ${col} FROM wn_photos WHERE id = ?`).bind(pid).first();
    let bin = parseDataUrlToBinary(kind === "media" ? row?.image_data || row?.thumb_data : row?.thumb_data);
    if (!bin && kind === "media") {
      bin = await readDriveEntityBinary(env, `wn_photo:${meta.id}`);
    }
    if (!bin) return jsonResponse({ error: "图片数据不可用" }, 404);
    return new Response(bin.bytes, {
      status: 200,
      headers: securityHeaders({
        "Content-Type": bin.mimeType,
        ETag: etag,
        "Cache-Control": "private, max-age=31536000, immutable",
        Vary: "Cookie"
      })
    });
  }

  const photoMatch = subPath.match(/^\/photos\/([^/]+)$/);
  if (photoMatch) {
    const pid = decodeURIComponent(photoMatch[1]);
    if (method === "GET") {
      const meta = await env.DB
        .prepare("SELECT id, seal_unlock_date, updated_at, created_at FROM wn_photos WHERE id = ?")
        .bind(pid)
        .first();
      if (!meta) return jsonResponse({ error: "未找到这张照片" }, 404);
      const isSealed = Boolean(meta.seal_unlock_date && meta.seal_unlock_date > getBeijingToday());
      const etag = `"wn-photo-${meta.id}-${meta.updated_at || meta.created_at || "1"}"`;
      if (!isSealed && request.headers.get("if-none-match") === etag) {
        return new Response(null, {
          status: 304,
          headers: securityHeaders({ ETag: etag, "Cache-Control": "private, max-age=86400", Vary: "Cookie" })
        });
      }
      const row = isSealed
        ? await env.DB
            .prepare(
              `SELECT id, reunion_id, wish_id, '' AS thumb_data, '' AS image_data, width, height, dominant_color,
                      taken_date, city, city_lat, city_lon, title, caption, tags_json, frame_style, filter_style,
                      tilt_deg, is_starred, is_moment, back_note_him, back_note_him_at, back_note_her, back_note_her_at,
                      seal_unlock_date, uploaded_by, created_at, updated_at
               FROM wn_photos WHERE id = ?`
            )
            .bind(pid)
            .first()
        : await env.DB.prepare("SELECT * FROM wn_photos WHERE id = ?").bind(pid).first();
      if (!row) return jsonResponse({ error: "未找到这张照片" }, 404);
      if (isSealed) {
        return jsonResponse(
          { ok: true, photo: hydratePhoto(row, false) },
          200,
          { "Cache-Control": "no-store", Vary: "Cookie" }
        );
      }
      // Transparent Google Drive read-through if full image_data was offloaded from D1
      if (!row.image_data || row.image_data === "__gdrive__") {
        const driveUrl = await readDriveEntityDataUrl(env, `wn_photo:${row.id}`);
        if (driveUrl) row.image_data = driveUrl;
      }
      return jsonResponse(
        { ok: true, photo: hydratePhoto(row, true) },
        200,
        { ETag: etag, "Cache-Control": "private, max-age=86400", Vary: "Cookie" }
      );
    }
    if (method === "PUT") {
      // Project metadata-only columns so PUT never reads 780KB image_data from D1!
      const existing = await env.DB
        .prepare(
          `SELECT id, reunion_id, wish_id, width, height, dominant_color, taken_date, city, city_lat, city_lon,
                  title, caption, tags_json, frame_style, filter_style, tilt_deg, is_starred, is_moment,
                  back_note_him, back_note_him_at, back_note_her, back_note_her_at, seal_unlock_date,
                  uploaded_by, created_at, updated_at
           FROM wn_photos WHERE id = ?`
        )
        .bind(pid)
        .first();
      if (!existing) return jsonResponse({ error: "未找到这张照片" }, 404);
      const parsed = await readJsonBody(request);
      if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
      const d = parsed.data || {};
      const now = new Date().toISOString();

      let nextSealDate = existing.seal_unlock_date || "";
      if (d.sealUnlockDate !== undefined) {
        const requestedSeal = cleanDate(d.sealUnlockDate);
        if (requestedSeal !== (existing.seal_unlock_date || "")) {
          if (existing.uploaded_by !== viewerRole && !isOwner) {
            return jsonResponse({ error: "仅上传者或主理人可修改照片时光封存日期" }, 403);
          }
          nextSealDate = requestedSeal;
        }
      }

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
          d.cityLat !== undefined ? parseOptionalCoord(d.cityLat, -90, 90) : existing.city_lat,
          d.cityLon !== undefined ? parseOptionalCoord(d.cityLon, -180, 180) : existing.city_lon,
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
          nextSealDate,
          now,
          pid
        )
        .run();

      const updated = await env.DB
        .prepare(
          `SELECT id, reunion_id, wish_id, thumb_data, width, height, dominant_color, taken_date, city, city_lat, city_lon,
                  title, caption, tags_json, frame_style, filter_style, tilt_deg, is_starred, is_moment,
                  back_note_him, back_note_him_at, back_note_her, back_note_her_at, seal_unlock_date,
                  uploaded_by, created_at, updated_at
           FROM wn_photos WHERE id = ?`
        )
        .bind(pid)
        .first();
      let home = null;
      // Compare validated backHim/backHer (NOT raw payload) so unauthorized role fields cannot spoof warmth rewards!
      const wroteBackNote =
        (Boolean(backHim) && backHim !== (existing.back_note_him || "")) ||
        (Boolean(backHer) && backHer !== (existing.back_note_her || ""));
      if (wroteBackNote) {
        const profileRow = auth.profile || (await loadProfileRaw(env.DB));
        const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
        home = await rewardCottage(env.DB, {
          actor: viewerRole,
          warmthDelta: 12,
          plantDelta: 6,
          actionType: "note",
          logMessage: `${actorName}悄悄在照片背面写下了一段手记，窗台小花轻轻舒展了一片叶子`
        });
        await pushCoupleChatEvent(env.DB, {
          fromRole: viewerRole,
          textContent: `↺ ${actorName}在照片背面悄悄留了一段手记`,
          payload: {
            eventKind: "back_note",
            targetId: pid,
            emoji: "↺",
            title: `${actorName}在合影背面写了悄悄话`,
            subtitle: `${updated.city || "双城"} · ${updated.taken_date || ""} · 点此翻面偷看`
          }
        });
      }
      scheduleBg(mirrorWithNanaRecordsToDrive(env, "photos-index"));
      // Invariant: NEVER echo back 780 KB full imageData on metadata/back-note PUT (~100x smaller response!)
      return jsonResponse({ ok: true, photo: hydratePhoto(updated, false), ...(home ? { home } : {}) });
    }
    if (method === "DELETE") {
      await env.DB.prepare("UPDATE wn_reunions SET cover_photo_id = NULL WHERE cover_photo_id = ?").bind(pid).run();
      await env.DB.prepare("UPDATE wn_wishes SET photo_id = NULL WHERE photo_id = ?").bind(pid).run();
      await env.DB.prepare("DELETE FROM wn_photos WHERE id = ?").bind(pid).run();
      // Scrub deleted photo ID from cottage wallFrames & cityCovers so no dangling frame/cover refs remain
      try {
        const v2Row = await loadCottageV2Raw(env.DB);
        const prefsRaw = parseJsonSafe(v2Row?.prefs_json, {});
        const patch = {};
        if (prefsRaw.wallFrames && typeof prefsRaw.wallFrames === "object") {
          let wfChanged = false;
          const nextWf = { ...prefsRaw.wallFrames };
          for (const fk of ["frame1", "frame2", "frame3"]) {
            const entry = normalizeWallFrameEntry(nextWf[fk]);
            if (entry.id === pid) {
              nextWf[fk] = { id: "", x: 50, y: 26, zoom: 1 };
              wfChanged = true;
            }
          }
          if (wfChanged) patch.wallFrames = nextWf;
        }
        if (prefsRaw.cityCovers && typeof prefsRaw.cityCovers === "object" && !Array.isArray(prefsRaw.cityCovers)) {
          let ccChanged = false;
          const nextCc = { ...prefsRaw.cityCovers };
          for (const [ck, val] of Object.entries(nextCc)) {
            if (val === pid) {
              delete nextCc[ck];
              ccChanged = true;
            }
          }
          if (ccChanged) patch.cityCovers = nextCc;
        }
        if (Object.keys(patch).length) {
          await patchCottagePrefsKeys(env.DB, patch, new Date().toISOString());
        }
      } catch {}
      scheduleBg(
        trashDriveEntity(env, `wn_photo:${pid}`).then(() => mirrorWithNanaRecordsToDrive(env, "photos-index"))
      );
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
    const profileRow = await loadProfileRaw(env.DB);
    const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
    const unlockDt = cleanDate(d.unlockDate || "");
    await pushCoupleChatEvent(env.DB, {
      fromRole: viewerRole,
      textContent: `✉️ ${actorName}封存了一封火漆信笺《${title}》`,
      payload: {
        eventKind: "letter",
        targetId: id,
        emoji: "✉️",
        title: `${actorName}写了一封火漆信笺：《${title}》`,
        subtitle: unlockDt ? `时光胶囊 · 将于 ${unlockDt} 解封` : "点此前往火漆信笺拆阅 ✦"
      }
    });
    const home = await rewardCottage(env.DB, {
      actor: viewerRole,
      warmthDelta: 20,
      plantDelta: 8,
      actionType: "letter",
      logMessage: `${actorName}封缄了一封火漆信「${title}」，玄关小信箱亮起了温柔金光`
    });
    if (row) scheduleBg(mirrorWithNanaLetterToDrive(env, row));
    return jsonResponse({ ok: true, letter: hydrateLetter(row, viewerRole), home }, 201);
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
    // Only mark as opened when the recipient (not the author previewing their own draft) unseals the wax!
    if (!row.is_opened && row.author !== viewerRole) {
      await env.DB
        .prepare("UPDATE wn_letters SET is_opened = 1, opened_at = ?, updated_at = ? WHERE id = ?")
        .bind(now, now, lid)
        .run();
    }
    const updated = await env.DB.prepare("SELECT * FROM wn_letters WHERE id = ?").bind(lid).first();
    return jsonResponse({ ok: true, letter: hydrateLetter(updated, viewerRole) });
  }

  const letterMatch = subPath.match(/^\/letters\/([^/]+)$/);
  if (letterMatch) {
    const lid = decodeURIComponent(letterMatch[1]);
    if (method === "PUT") {
      const existing = await env.DB.prepare("SELECT * FROM wn_letters WHERE id = ?").bind(lid).first();
      if (!existing) return jsonResponse({ error: "未找到这封信" }, 404);
      if (existing.author !== viewerRole && !isOwner) {
        return jsonResponse({ error: "只能修改自己写下的信件哦" }, 403);
      }
      const parsed = await readJsonBody(request);
      if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
      const d = parsed.data || {};
      const title = d.title !== undefined ? cleanStr(d.title, 80) || existing.title : existing.title;
      const body = d.body !== undefined ? cleanStr(d.body, 6000) || existing.body : existing.body;
      const kind = ["open_when", "capsule", "love_note"].includes(d.kind) ? d.kind : existing.kind;
      const triggerLabel = d.triggerLabel !== undefined ? cleanStr(d.triggerLabel, 60) : existing.trigger_label;
      const unlockDate = d.unlockDate !== undefined ? cleanDate(d.unlockDate) : existing.unlock_date;
      const waxColor = ["cinnabar", "champagne", "rose", "pine"].includes(d.waxColor) ? d.waxColor : existing.wax_color;
      const now = new Date().toISOString();
      await env.DB
        .prepare(
          `UPDATE wn_letters
           SET kind = ?, trigger_label = ?, title = ?, body = ?, unlock_date = ?, wax_color = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(kind, triggerLabel, title, body, unlockDate, waxColor, now, lid)
        .run();
      const updated = await env.DB.prepare("SELECT * FROM wn_letters WHERE id = ?").bind(lid).first();
      if (updated) scheduleBg(mirrorWithNanaLetterToDrive(env, updated));
      return jsonResponse({ ok: true, letter: hydrateLetter(updated, viewerRole) });
    }
    if (method === "DELETE") {
      const existing = await env.DB.prepare("SELECT author FROM wn_letters WHERE id = ?").bind(lid).first();
      if (!existing) return jsonResponse({ error: "未找到这封信" }, 404);
      if (existing.author !== viewerRole && !isOwner) {
        return jsonResponse({ error: "仅写信人或主理人可以删除这封信" }, 403);
      }
      await env.DB.prepare("DELETE FROM wn_letters WHERE id = ?").bind(lid).run();
      scheduleBg(trashDriveEntity(env, `wn_letter:${lid}`));
      return jsonResponse({ ok: true, id: lid });
    }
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
    scheduleBg(mirrorWithNanaRecordsToDrive(env, "prompts"));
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
    const alreadyAnswered = Boolean(String(viewerRole === "him" ? existing.answer_him : existing.answer_her || "").trim());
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
    const hydrated = hydratePrompt(updated, viewerRole);
    const home = !alreadyAnswered
      ? await rewardCottage(env.DB, {
          actor: viewerRole,
          warmthDelta: hydrated.bothAnswered ? 25 : 15,
          plantDelta: hydrated.bothAnswered ? 12 : 6,
          actionType: "prompt",
          logMessage: hydrated.bothAnswered ? "你们同步揭晓了一道盲盒问答，小屋洒下了一片双倍星光 ✦" : "在盲盒慢问答里封存了一句真心话，等待另一半同步拆开"
        })
      : hydrateHome(await loadHomeRaw(env.DB));
    scheduleBg(mirrorWithNanaRecordsToDrive(env, "prompts"));
    return jsonResponse({ ok: true, prompt: hydrated, home });
  }

  const promptDelMatch = subPath.match(/^\/prompts\/([^/]+)$/);
  if (promptDelMatch && method === "DELETE") {
    const pid = decodeURIComponent(promptDelMatch[1]);
    await env.DB.prepare("DELETE FROM wn_prompts WHERE id = ?").bind(pid).run();
    scheduleBg(mirrorWithNanaRecordsToDrive(env, "prompts"));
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
    const wishActor = viewerRole === "him" ? "振国" : "娜娜";
    await pushCoupleChatEvent(env.DB, {
      fromRole: viewerRole,
      textContent: `🌠 ${wishActor}往愿望口袋投进新心愿：《${title}》`,
      payload: {
        eventKind: "wish",
        targetId: id,
        emoji: "🌠",
        title: `${wishActor}放进一个新心愿：《${title}》`,
        subtitle: "点此打开愿望口袋一起期待 ✦"
      }
    });
    scheduleBg(mirrorWithNanaRecordsToDrive(env, "wishes"));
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
      scheduleBg(mirrorWithNanaRecordsToDrive(env, "wishes"));
      return jsonResponse({ ok: true, wish: hydrateWish(updated) });
    }
    if (method === "DELETE") {
      await env.DB.prepare("DELETE FROM wn_wishes WHERE id = ?").bind(wid).run();
      scheduleBg(mirrorWithNanaRecordsToDrive(env, "wishes"));
      return jsonResponse({ ok: true, id: wid });
    }
  }

  /* ==================== 10.5. COZY COTTAGE & TWIN-PET SANCTUARY ==================== */
  const petInteractMatch = subPath.match(/^\/pets\/([^/]+)\/interact$/);
  if (petInteractMatch && method === "POST") {
    const petId = decodeURIComponent(petInteractMatch[1]);
    await ensureSeedCoupleData(env.DB);
    const petRow = await env.DB.prepare("SELECT * FROM wn_pets WHERE id = ?").bind(petId).first();
    if (!petRow) return jsonResponse({ error: "未找到这只小宠物" }, 404);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const action = ["pet", "feed", "play"].includes(parsed.data?.action) ? parsed.data.action : "pet";
    const now = new Date().toISOString();
    const today = getBeijingToday();

    const [profileRow, homeRow] = await Promise.all([loadProfileRaw(env.DB), loadHomeRaw(env.DB)]);
    const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";

    // Dual-care relay bonus: if both Him and Her care for pets on the same Beijing day!
    const sameDay = homeRow.co_care_date === today;
    const prevHim = sameDay && Boolean(homeRow.co_care_him);
    const prevHer = sameDay && Boolean(homeRow.co_care_her);
    const nextHim = viewerRole === "him" ? true : prevHim;
    const nextHer = viewerRole === "her" ? true : prevHer;
    const wasBoth = prevHim && prevHer;
    const nowBoth = nextHim && nextHer;
    const bonusTriggered = !wasBoth && nowBoth;

    const baseExp = action === "feed" ? 12 : action === "play" ? 14 : 9;
    const baseWarmth = action === "feed" ? 12 : action === "play" ? 14 : 8;
    const bonusWarmth = bonusTriggered ? 25 : 0;
    const bonusExp = bonusTriggered ? 10 : 0;

    const nextExp = (Number(petRow.exp) || 0) + baseExp + bonusExp;
    const nextAffection = Math.min(100, Math.max(65, (Number(petRow.affection) || 74) + (action === "pet" ? 6 : action === "play" ? 5 : 4)));
    const curSat = hydratePet(petRow).satiety;
    const nextSatiety = action === "feed" ? Math.min(100, curSat + 22) : Math.max(62, curSat - (action === "play" ? 2 : 0));
    const nextMood = action === "pet" ? "purring" : action === "play" ? "playful" : "excited";

    await env.DB
      .prepare(
        `UPDATE wn_pets
         SET exp = ?, affection = ?, satiety = ?, mood = ?,
             last_fed_at = CASE WHEN ? = 'feed' THEN ? ELSE last_fed_at END,
             last_fed_by = CASE WHEN ? = 'feed' THEN ? ELSE last_fed_by END,
             last_pet_at = CASE WHEN ? = 'pet' THEN ? ELSE last_pet_at END,
             last_pet_by = CASE WHEN ? = 'pet' THEN ? ELSE last_pet_by END,
             last_play_at = CASE WHEN ? = 'play' THEN ? ELSE last_play_at END,
             last_play_by = CASE WHEN ? = 'play' THEN ? ELSE last_play_by END,
             updated_at = ?
         WHERE id = ?`
      )
      .bind(
        nextExp, nextAffection, nextSatiety, nextMood,
        action, now, action, viewerRole,
        action, now, action, viewerRole,
        action, now, action, viewerRole,
        now, petId
      )
      .run();

    const nextWarmth = (Number(homeRow.warmth) || 0) + baseWarmth + bonusWarmth;
    const nextTotalWarmth = (Number(homeRow.total_warmth_earned) || 0) + baseWarmth + bonusWarmth;
    const nextPlantExp = (Number(homeRow.plant_exp) || 0) + (bonusTriggered ? 12 : 4);
    await env.DB
      .prepare(
        `UPDATE wn_home_state
         SET warmth = ?, total_warmth_earned = ?, plant_exp = ?,
             co_care_date = ?, co_care_him = ?, co_care_her = ?, updated_at = ?
         WHERE id = 'home_main'`
      )
      .bind(nextWarmth, nextTotalWarmth, nextPlantExp, today, nextHim ? 1 : 0, nextHer ? 1 : 0, now)
      .run();

    const treatName = petRow.species === "cat" ? "冻干小鱼干" : "奶香肉骨头";
    const toyName = petRow.species === "cat" ? "羽毛逗猫棒" : "弹力小网球";
    const baseMsg =
      action === "feed"
        ? `${actorName}给${petRow.name}添了满满一碗${treatName}，吃得直晃尾巴`
        : action === "play"
          ? `${actorName}拿${toyName}陪${petRow.name}在暖窝地毯上疯玩了一会儿`
          : `${actorName}温柔地摸了摸${petRow.name}的头，${petRow.species === "cat" ? "发出满足的呼噜声" : "开心得眯起眼睛蹭手心"}`;
    await appendPetLog(env.DB, {
      actor: viewerRole,
      petId,
      actionType: action,
      message: bonusTriggered ? `${baseMsg} · ✦ 触发双人接力「双倍暖意时刻」+25 暖意` : baseMsg,
      warmthDelta: baseWarmth + bonusWarmth
    });

    const [updatedPet, updatedHome, logsRes] = await Promise.all([
      env.DB.prepare("SELECT * FROM wn_pets WHERE id = ?").bind(petId).first(),
      loadHomeRaw(env.DB),
      env.DB.prepare("SELECT * FROM wn_pet_logs ORDER BY created_at DESC LIMIT 24").all()
    ]);

    return jsonResponse({
      ok: true,
      pet: hydratePet(updatedPet),
      home: hydrateHome(updatedHome),
      petLogs: (logsRes.results || []).map(hydratePetLog),
      bonusTriggered,
      warmthEarned: baseWarmth + bonusWarmth
    });
  }

  const petVisitMatch = subPath.match(/^\/pets\/([^/]+)\/visit$/);
  if (petVisitMatch && method === "POST") {
    const petId = decodeURIComponent(petVisitMatch[1]);
    await ensureSeedCoupleData(env.DB);
    const petRow = await env.DB.prepare("SELECT * FROM wn_pets WHERE id = ?").bind(petId).first();
    if (!petRow) return jsonResponse({ error: "未找到这只小宠物" }, 404);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const profileRow = await loadProfileRaw(env.DB);
    const fromCity = viewerRole === "him" ? profileRow.him_city || "上海" : profileRow.her_city || "太原";
    const toCity = viewerRole === "him" ? profileRow.her_city || "太原" : profileRow.him_city || "上海";
    const fromName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
    const toName = viewerRole === "him" ? profileRow.her_name || "娜娜" : profileRow.him_name || "振国";
    const defaultGift = viewerRole === "him" ? "热乎乎的上海蝴蝶酥" : "一罐甜甜的太原老陈醋软糖";
    const gift = cleanStr(d.gift || "", 40) || defaultGift;
    const message = cleanStr(d.message || "", 160) || `替${fromName}带去一份跨越千里的拥抱，好好照顾自己呀 ✦`;
    const now = new Date().toISOString();

    const visitObj = {
      active: true,
      fromRole: viewerRole,
      toRole: viewerRole === "him" ? "her" : "him",
      fromCity,
      toCity,
      message,
      gift,
      departedAt: now,
      postcardId: genId("pcv")
    };
    await env.DB
      .prepare("UPDATE wn_pets SET visit_json = ?, mood = 'visiting', updated_at = ? WHERE id = ?")
      .bind(JSON.stringify(visitObj), now, petId)
      .run();

    const home = await rewardCottage(env.DB, {
      actor: viewerRole,
      petId,
      warmthDelta: 15,
      plantDelta: 6,
      actionType: "visit_send",
      logMessage: `${fromName}给${petRow.name}背上小书包，带着「${gift}」从${fromCity}坐高铁去${toCity}看${toName}啦！`
    });

    const [updatedPet, logsRes] = await Promise.all([
      env.DB.prepare("SELECT * FROM wn_pets WHERE id = ?").bind(petId).first(),
      env.DB.prepare("SELECT * FROM wn_pet_logs ORDER BY created_at DESC LIMIT 24").all()
    ]);
    return jsonResponse({
      ok: true,
      pet: hydratePet(updatedPet),
      home,
      petLogs: (logsRes.results || []).map(hydratePetLog)
    });
  }

  const petVisitReceiveMatch = subPath.match(/^\/pets\/([^/]+)\/visit\/receive$/);
  if (petVisitReceiveMatch && method === "POST") {
    const petId = decodeURIComponent(petVisitReceiveMatch[1]);
    await ensureSeedCoupleData(env.DB);
    const petRow = await env.DB.prepare("SELECT * FROM wn_pets WHERE id = ?").bind(petId).first();
    if (!petRow) return jsonResponse({ error: "未找到这只小宠物" }, 404);
    const visit = parseJsonSafe(petRow.visit_json, {});
    if (!visit || !visit.active) {
      return jsonResponse({ error: "当前没有待签收的串门惊喜" }, 400);
    }
    if (visit.toRole && visit.toRole !== viewerRole) {
      return jsonResponse({ error: "正在奔赴另一半的城市，等待对方签收这份小惊喜哦" }, 403);
    }
    const now = new Date().toISOString();
    const postcards = Array.isArray(parseJsonSafe(petRow.postcards_json, [])) ? parseJsonSafe(petRow.postcards_json, []) : [];
    const newCard = {
      id: visit.postcardId || genId("pcv"),
      petName: petRow.name,
      species: petRow.species,
      fromCity: visit.fromCity || "上海",
      toCity: visit.toCity || "太原",
      fromRole: visit.fromRole || "him",
      gift: visit.gift || "一朵小花",
      message: visit.message || "",
      date: getBeijingToday(),
      receivedAt: now
    };
    postcards.unshift(newCard);
    const nextExp = (Number(petRow.exp) || 0) + 18;
    const nextAffection = Math.min(100, (Number(petRow.affection) || 76) + 8);
    await env.DB
      .prepare("UPDATE wn_pets SET visit_json = '{}', postcards_json = ?, exp = ?, affection = ?, mood = 'excited', updated_at = ? WHERE id = ?")
      .bind(JSON.stringify(postcards.slice(0, 24)), nextExp, nextAffection, now, petId)
      .run();

    const profileRow = await loadProfileRaw(env.DB);
    const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
    const home = await rewardCottage(env.DB, {
      actor: viewerRole,
      petId,
      warmthDelta: 25,
      plantDelta: 10,
      actionType: "visit_receive",
      logMessage: `${actorName}把风尘仆仆的${petRow.name}迎进屋，收下了来自${newCard.fromCity}的「${newCard.gift}」与旅行明信片 ✦`
    });
    const [updatedPet, logsRes] = await Promise.all([
      env.DB.prepare("SELECT * FROM wn_pets WHERE id = ?").bind(petId).first(),
      env.DB.prepare("SELECT * FROM wn_pet_logs ORDER BY created_at DESC LIMIT 24").all()
    ]);
    return jsonResponse({
      ok: true,
      postcard: newCard,
      pet: hydratePet(updatedPet),
      home,
      petLogs: (logsRes.results || []).map(hydratePetLog)
    });
  }

  const petUpdateMatch = subPath.match(/^\/pets\/([^/]+)$/);
  if (petUpdateMatch && method === "PUT") {
    const petId = decodeURIComponent(petUpdateMatch[1]);
    await ensureSeedCoupleData(env.DB);
    const petRow = await env.DB.prepare("SELECT * FROM wn_pets WHERE id = ?").bind(petId).first();
    if (!petRow) return jsonResponse({ error: "未找到这只小宠物" }, 404);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const now = new Date().toISOString();

    const nextName = d.name !== undefined ? cleanStr(d.name, 16) || petRow.name : petRow.name;
    const validBreeds = PET_BREEDS[petRow.species] || [];
    const nextBreed = validBreeds.includes(d.breed) ? d.breed : petRow.breed;
    let nextAcc = petRow.accessory || "none";
    const homeRow = await loadHomeRaw(env.DB);
    let nextWarmth = Number(homeRow.warmth) || 0;
    const unlocked = Array.isArray(parseJsonSafe(homeRow.unlocked_json, [])) ? parseJsonSafe(homeRow.unlocked_json, []) : [];

    if (d.accessory !== undefined && Object.prototype.hasOwnProperty.call(PET_ACCESSORIES, d.accessory)) {
      const accKey = `acc:${d.accessory}`;
      const accInfo = PET_ACCESSORIES[d.accessory];
      if (!unlocked.includes(accKey) && accInfo.cost > 0) {
        if (nextWarmth < accInfo.cost) {
          return jsonResponse({ error: `暖意值还差 ${accInfo.cost - nextWarmth} 点即可解锁「${accInfo.label}」` }, 400);
        }
        unlocked.push(accKey);
        // Atomic warmth deduction prevents concurrent double-spend races
        const spendRes = await env.DB
          .prepare("UPDATE wn_home_state SET warmth = warmth - ?, unlocked_json = ?, updated_at = ? WHERE id = 'home_main' AND warmth >= ?")
          .bind(accInfo.cost, JSON.stringify(unlocked), now, accInfo.cost)
          .run();
        if (!spendRes?.meta?.changes) {
          return jsonResponse({ error: `暖意值不足，无法解锁「${accInfo.label}」` }, 400);
        }
      }
      nextAcc = d.accessory;
    }

    await env.DB
      .prepare("UPDATE wn_pets SET name = ?, breed = ?, accessory = ?, updated_at = ? WHERE id = ?")
      .bind(nextName, nextBreed, nextAcc, now, petId)
      .run();

    const [updatedPet, updatedHome] = await Promise.all([
      env.DB.prepare("SELECT * FROM wn_pets WHERE id = ?").bind(petId).first(),
      loadHomeRaw(env.DB)
    ]);
    return jsonResponse({ ok: true, pet: hydratePet(updatedPet), home: hydrateHome(updatedHome) });
  }

  if (subPath === "/home/decor" && method === "PUT") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const slot = cleanStr(parsed.data?.slot || "", 24);
    const itemId = cleanStr(parsed.data?.itemId || "", 32);
    if (!Object.prototype.hasOwnProperty.call(DECOR_CATALOG, slot) || !Object.prototype.hasOwnProperty.call(DECOR_CATALOG[slot], itemId)) {
      return jsonResponse({ error: "未知的小屋软装选项" }, 400);
    }
    const homeRow = await loadHomeRaw(env.DB);
    const now = new Date().toISOString();
    const decor = { ...DEFAULT_HOME_DECOR, ...parseJsonSafe(homeRow.decor_json, {}) };
    const unlocked = Array.isArray(parseJsonSafe(homeRow.unlocked_json, [])) ? parseJsonSafe(homeRow.unlocked_json, []) : [];
    const unlockKey = `${slot}:${itemId}`;
    const item = DECOR_CATALOG[slot][itemId];
    const curWarmth = Number(homeRow.warmth) || 0;
    let newlyUnlocked = false;

    if (!unlocked.includes(unlockKey) && item.cost > 0) {
      if (curWarmth < item.cost) {
        return jsonResponse({ error: `暖意值还差 ${item.cost - curWarmth} 点即可解锁「${item.label}」` }, 400);
      }
      unlocked.push(unlockKey);
      newlyUnlocked = true;
    } else if (!unlocked.includes(unlockKey)) {
      unlocked.push(unlockKey);
    }
    decor[slot] = itemId;

    if (newlyUnlocked) {
      // Atomic warmth deduction prevents concurrent double-spend races
      const spendRes = await env.DB
        .prepare("UPDATE wn_home_state SET warmth = warmth - ?, decor_json = ?, unlocked_json = ?, updated_at = ? WHERE id = 'home_main' AND warmth >= ?")
        .bind(item.cost, JSON.stringify(decor), JSON.stringify(unlocked), now, item.cost)
        .run();
      if (!spendRes?.meta?.changes) {
        return jsonResponse({ error: `暖意值不足，无法解锁「${item.label}」` }, 400);
      }
    } else {
      await env.DB
        .prepare("UPDATE wn_home_state SET decor_json = ?, unlocked_json = ?, updated_at = ? WHERE id = 'home_main'")
        .bind(JSON.stringify(decor), JSON.stringify(unlocked), now)
        .run();
    }

    const profileRow = await loadProfileRaw(env.DB);
    const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
    if (newlyUnlocked) {
      await appendPetLog(env.DB, {
        actor: viewerRole,
        actionType: "decor",
        message: `${actorName}用暖意值为小屋添置了「${item.label}」，屋里更温馨了 ✦`,
        warmthDelta: -item.cost
      });
    }

    const [updatedHome, logsRes] = await Promise.all([
      loadHomeRaw(env.DB),
      env.DB.prepare("SELECT * FROM wn_pet_logs ORDER BY created_at DESC LIMIT 24").all()
    ]);
    return jsonResponse({
      ok: true,
      newlyUnlocked,
      home: hydrateHome(updatedHome),
      petLogs: (logsRes.results || []).map(hydratePetLog)
    });
  }

  if (subPath === "/home/goodnight" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const active = parsed.data?.active !== false;
    const note = cleanStr(parsed.data?.note || "", 100) || "替你留一盏小夜灯，晚安好梦 ✦";
    const now = new Date().toISOString();
    const homeRow = await loadHomeRaw(env.DB);
    const gn = active ? { active: true, by: viewerRole, note, at: now } : { active: false, by: "", note: "", at: "" };
    await env.DB
      .prepare("UPDATE wn_home_state SET goodnight_json = ?, updated_at = ? WHERE id = 'home_main'")
      .bind(JSON.stringify(gn), now)
      .run();

    let updatedHome;
    if (active) {
      const profileRow = await loadProfileRaw(env.DB);
      const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
      updatedHome = await rewardCottage(env.DB, {
        actor: viewerRole,
        warmthDelta: 10,
        plantDelta: 4,
        actionType: "goodnight",
        logMessage: `${actorName}替彼此留了一盏晚安灯：“${note}”`
      });
    } else {
      updatedHome = hydrateHome(await loadHomeRaw(env.DB));
    }
    const logsRes = await env.DB.prepare("SELECT * FROM wn_pet_logs ORDER BY created_at DESC LIMIT 24").all();
    return jsonResponse({ ok: true, home: updatedHome, petLogs: (logsRes.results || []).map(hydratePetLog) });
  }

  if (subPath === "/home/focus" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const active = Boolean(parsed.data?.active);
    const minutes = Math.max(5, Math.min(180, Math.round(Number(parsed.data?.minutes) || 25)));
    const label = cleanStr(parsed.data?.label || "", 40) || (viewerRole === "him" ? "在台灯下专注科研" : "在台灯下认真忙事情");
    const now = new Date().toISOString();
    const endsAt = new Date(Date.now() + minutes * 60000).toISOString();
    await ensureSeedCoupleData(env.DB);
    const roleFocus = active
      ? { active: true, label, startedAt: now, endsAt }
      : { active: false, label: "", startedAt: "", endsAt: "" };
    const focusPath = viewerRole === "her" ? "$.her" : "$.him";
    // Atomic per-role JSON patch so him/her concurrent focus toggles never overwrite each other
    await env.DB
      .prepare(
        `UPDATE wn_home_state
         SET focus_json = json_set(
           CASE WHEN json_valid(focus_json) AND json_type(focus_json) = 'object' THEN focus_json ELSE '{}' END,
           '${focusPath}',
           json(?)
         ),
         updated_at = ?
         WHERE id = 'home_main'`
      )
      .bind(JSON.stringify(roleFocus), now)
      .run();

    if (active) {
      const profileRow = await loadProfileRaw(env.DB);
      const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
      await rewardCottage(env.DB, {
        actor: viewerRole,
        warmthDelta: 6,
        plantDelta: 3,
        actionType: "focus",
        logMessage: `${actorName}点亮小屋台灯开始「${label}」（${minutes} 分钟），糯米正安静趴在手边陪伴`
      });
    }
    const [updatedHome, logsRes] = await Promise.all([
      loadHomeRaw(env.DB),
      env.DB.prepare("SELECT * FROM wn_pet_logs ORDER BY created_at DESC LIMIT 24").all()
    ]);
    return jsonResponse({ ok: true, home: hydrateHome(updatedHome), petLogs: (logsRes.results || []).map(hydratePetLog) });
  }

  if (subPath === "/home/vinyl" && method === "PUT") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const homeRow = await loadHomeRaw(env.DB);
    const prev = parseJsonSafe(homeRow.vinyl_json, { sound: "fireplace", trackTitle: "坂本龙一 · Aqua", sharedBy: "him" });
    const now = new Date().toISOString();
    const nextVinyl = {
      sound: ["fireplace", "rain", "vinyl", "purr", "off"].includes(parsed.data?.sound) ? parsed.data.sound : prev.sound || "fireplace",
      trackTitle: parsed.data?.trackTitle !== undefined ? cleanStr(parsed.data.trackTitle, 60) || prev.trackTitle : prev.trackTitle,
      sharedBy: parsed.data?.trackTitle !== undefined ? viewerRole : prev.sharedBy || viewerRole,
      updatedAt: now
    };
    await env.DB
      .prepare("UPDATE wn_home_state SET vinyl_json = ?, updated_at = ? WHERE id = 'home_main'")
      .bind(JSON.stringify(nextVinyl), now)
      .run();
    const updatedHome = await loadHomeRaw(env.DB);
    return jsonResponse({ ok: true, home: hydrateHome(updatedHome) });
  }

  if (subPath === "/home/fortune/draw" && method === "POST") {
    const homeRow = await loadHomeRaw(env.DB);
    const fortune = parseJsonSafe(homeRow.fortune_json, { customSlips: [], lastDrawn: null });
    const pool = [...DEFAULT_FORTUNE_SLIPS, ...(Array.isArray(fortune.customSlips) ? fortune.customSlips : [])];
    const lastText = fortune.lastDrawn?.text || "";
    const candidates = pool.length > 1 ? pool.filter((s) => s !== lastText) : pool;
    const picked = candidates[Math.floor(Math.random() * candidates.length)] || DEFAULT_FORTUNE_SLIPS[0];
    const now = new Date().toISOString();
    fortune.lastDrawn = { text: picked, by: viewerRole, at: now };
    await env.DB
      .prepare("UPDATE wn_home_state SET fortune_json = ?, updated_at = ? WHERE id = 'home_main'")
      .bind(JSON.stringify(fortune), now)
      .run();
    const updatedHome = await loadHomeRaw(env.DB);
    return jsonResponse({ ok: true, slip: fortune.lastDrawn, home: hydrateHome(updatedHome) });
  }

  if (subPath === "/home/fortune/add" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const text = cleanStr(parsed.data?.text || "", 80);
    if (!text) return jsonResponse({ error: "请写下想塞进签筒的小点子" }, 400);
    const homeRow = await loadHomeRaw(env.DB);
    const fortune = parseJsonSafe(homeRow.fortune_json, { customSlips: [], lastDrawn: null });
    const custom = Array.isArray(fortune.customSlips) ? fortune.customSlips : [];
    if (!custom.includes(text)) custom.unshift(text);
    fortune.customSlips = custom.slice(0, 40);
    const now = new Date().toISOString();
    await env.DB
      .prepare("UPDATE wn_home_state SET fortune_json = ?, updated_at = ? WHERE id = 'home_main'")
      .bind(JSON.stringify(fortune), now)
      .run();
    const updatedHome = await loadHomeRaw(env.DB);
    return jsonResponse({ ok: true, home: hydrateHome(updatedHome) }, 201);
  }

  /* ==================== 10.6. COTTAGE 2.0 RITUALS (CLOUD CLINK CUPS, CORKBOARD NOTES & PREFS) ==================== */
  if (subPath === "/home/cup" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const drink = cleanStr(parsed.data?.drink || "", 24);
    const emoji = cleanStr(parsed.data?.emoji || "", 6) || "☕";
    if (!drink) return jsonResponse({ error: "请挑一杯此刻想喝的饮品哦" }, 400);

    const [v2Row, profileRow] = await Promise.all([loadCottageV2Raw(env.DB), loadProfileRaw(env.DB)]);
    const cups = parseJsonSafe(v2Row.cups_json, { him: {}, her: {}, lastClinkAt: "" });
    const now = new Date().toISOString();
    cups[viewerRole] = { drink, emoji, at: now };

    const otherRole = viewerRole === "him" ? "her" : "him";
    const otherCup = cups[otherRole];
    const otherFresh = Boolean(otherCup?.drink) && Boolean(otherCup?.at) && Date.now() - Date.parse(otherCup.at) < 6 * 3600 * 1000;
    const clinked = otherFresh;
    if (clinked) cups.lastClinkAt = now;

    await env.DB
      .prepare("UPDATE wn_cottage_v2 SET cups_json = ?, updated_at = ? WHERE id = 'cottage_v2_main'")
      .bind(JSON.stringify(cups), now)
      .run();

    const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
    const home = await rewardCottage(env.DB, {
      actor: viewerRole,
      warmthDelta: clinked ? 18 : 6,
      plantDelta: clinked ? 8 : 3,
      actionType: "cup",
      logMessage: clinked
        ? `${actorName}端起「${drink}」与另一半的「${otherCup.drink}」跨越千里云干杯！叮 ✦ 暖意 +18`
        : `${actorName}在小屋茶几倒了一杯热气腾腾的「${drink}」，等另一半来碰杯`
    });
    const [updatedV2, logsRes] = await Promise.all([
      loadCottageV2Raw(env.DB),
      env.DB.prepare("SELECT * FROM wn_pet_logs ORDER BY created_at DESC LIMIT 24").all()
    ]);
    return jsonResponse({
      ok: true,
      clinked,
      cottageV2: hydrateCottageV2(updatedV2),
      home,
      petLogs: (logsRes.results || []).map(hydratePetLog)
    });
  }

  if (subPath === "/home/notes" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const text = cleanStr(parsed.data?.text || "", 72);
    if (!text) return jsonResponse({ error: "写一句想钉在软木板上的小叮嘱吧" }, 400);
    const color = ["butter", "blush", "sage", "sky"].includes(parsed.data?.color) ? parsed.data.color : "butter";
    const [v2Row, profileRow] = await Promise.all([loadCottageV2Raw(env.DB), loadProfileRaw(env.DB)]);
    const notes = Array.isArray(parseJsonSafe(v2Row.notes_json, [])) ? parseJsonSafe(v2Row.notes_json, []) : [];
    const now = new Date().toISOString();
    const newNote = {
      id: genId("nt"),
      author: viewerRole,
      text,
      color,
      tilt: Number(((Math.random() - 0.5) * 6).toFixed(1)),
      createdAt: now
    };
    notes.unshift(newNote);
    await env.DB
      .prepare("UPDATE wn_cottage_v2 SET notes_json = ?, updated_at = ? WHERE id = 'cottage_v2_main'")
      .bind(JSON.stringify(notes.slice(0, 4)), now)
      .run();

    const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
    const home = await rewardCottage(env.DB, {
      actor: viewerRole,
      warmthDelta: 8,
      plantDelta: 3,
      actionType: "sticky_note",
      logMessage: `${actorName}在玄关软木板上钉了一张新便利贴：“${text}”`
    });
    const [updatedV2, logsRes] = await Promise.all([
      loadCottageV2Raw(env.DB),
      env.DB.prepare("SELECT * FROM wn_pet_logs ORDER BY created_at DESC LIMIT 24").all()
    ]);
    scheduleBg(mirrorWithNanaRecordsToDrive(env, "cottage"));
    return jsonResponse({
      ok: true,
      note: newNote,
      cottageV2: hydrateCottageV2(updatedV2),
      home,
      petLogs: (logsRes.results || []).map(hydratePetLog)
    }, 201);
  }

  const noteDelMatch = subPath.match(/^\/home\/notes\/([^/]+)$/);
  if (noteDelMatch && method === "DELETE") {
    const nid = decodeURIComponent(noteDelMatch[1]);
    const v2Row = await loadCottageV2Raw(env.DB);
    const notes = Array.isArray(parseJsonSafe(v2Row.notes_json, [])) ? parseJsonSafe(v2Row.notes_json, []) : [];
    const nextNotes = notes.filter((n) => n.id !== nid);
    const now = new Date().toISOString();
    await env.DB
      .prepare("UPDATE wn_cottage_v2 SET notes_json = ?, updated_at = ? WHERE id = 'cottage_v2_main'")
      .bind(JSON.stringify(nextNotes), now)
      .run();
    const updatedV2 = await loadCottageV2Raw(env.DB);
    scheduleBg(mirrorWithNanaRecordsToDrive(env, "cottage"));
    return jsonResponse({ ok: true, cottageV2: hydrateCottageV2(updatedV2, { includeAudio: false }) });
  }

  if (subPath === "/home/prefs" && method === "PUT") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const v2Row = await loadCottageV2Raw(env.DB);
    const existingRaw = parseJsonSafe(v2Row?.prefs_json, {});
    const cur = hydrateCottageV2(v2Row).prefs;
    // Preserve internal fields (himCodeHash, himCodeSalt, footprints, dailyCheckin) intact!
    const nextWallFrames = {
      frame1: d.wallFrames?.frame1 !== undefined ? normalizeWallFrameEntry(d.wallFrames.frame1) : normalizeWallFrameEntry(cur.wallFrames?.frame1),
      frame2: d.wallFrames?.frame2 !== undefined ? normalizeWallFrameEntry(d.wallFrames.frame2) : normalizeWallFrameEntry(cur.wallFrames?.frame2),
      frame3: d.wallFrames?.frame3 !== undefined ? normalizeWallFrameEntry(d.wallFrames.frame3) : normalizeWallFrameEntry(cur.wallFrames?.frame3)
    };
    const now = new Date().toISOString();
    let nextLampState = cur.lampState || null;
    if (d.lampState && typeof d.lampState === "object") {
      const cyc = cleanDate(d.lampState.cycle || "");
      const lvl = Number(d.lampState.level);
      if (cyc && Number.isInteger(lvl) && lvl >= 0 && lvl <= 3) {
        nextLampState = { cycle: cyc, level: lvl, by: viewerRole, updatedAt: now };
      }
    }
    const nextCityCovers =
      d.cityCovers && typeof d.cityCovers === "object" && !Array.isArray(d.cityCovers)
        ? (() => {
            const merged = { ...(cur.cityCovers || {}) };
            for (const [k, v] of Object.entries(d.cityCovers)) {
              const ck = cleanStr(k, 32);
              if (!ck) continue;
              const pid = cleanStr(v || "", 60);
              if (pid) merged[ck] = pid;
              else delete merged[ck];
            }
            return normalizeCityCovers(merged);
          })()
        : (cur.cityCovers || {});
    const nextPrefs = {
      ...existingRaw,
      curtainsOpen: d.curtainsOpen !== undefined ? Boolean(d.curtainsOpen) : cur.curtainsOpen,
      windowMode: ["split", "him", "her"].includes(d.windowMode) ? d.windowMode : cur.windowMode,
      festivalTheme: VALID_FESTIVAL_THEMES.includes(d.festivalTheme) ? d.festivalTheme : (cur.festivalTheme || "auto"),
      lampState: nextLampState,
      wallFrames: nextWallFrames,
      cityCovers: nextCityCovers,
      mixer: {
        fireplace: Number.isFinite(Number(d.mixer?.fireplace)) ? Math.max(0, Math.min(1, Number(d.mixer.fireplace))) : cur.mixer.fireplace,
        rain: Number.isFinite(Number(d.mixer?.rain)) ? Math.max(0, Math.min(1, Number(d.mixer.rain))) : cur.mixer.rain,
        purr: Number.isFinite(Number(d.mixer?.purr)) ? Math.max(0, Math.min(1, Number(d.mixer.purr))) : cur.mixer.purr,
        piano: Number.isFinite(Number(d.mixer?.piano)) ? Math.max(0, Math.min(1, Number(d.mixer.piano))) : cur.mixer.piano
      },
      music: {
        trackId: d.music?.trackId !== undefined ? cleanStr(d.music.trackId, 96) : (cur.music?.trackId || ""),
        trackTitle: d.music?.trackTitle !== undefined ? cleanStr(d.music.trackTitle, 80) : (cur.music?.trackTitle || ""),
        loopMode: ["list", "single", "shuffle"].includes(d.music?.loopMode) ? d.music.loopMode : (cur.music?.loopMode || "shuffle"),
        volume: Number.isFinite(Number(d.music?.volume)) ? Math.max(0, Math.min(1, Number(d.music.volume))) : (cur.music?.volume ?? 0.28),
        backgroundPlay: d.music?.backgroundPlay !== undefined ? Boolean(d.music.backgroundPlay) : (cur.music?.backgroundPlay !== false),
        autoPlayDaily: d.music?.autoPlayDaily !== undefined ? Boolean(d.music.autoPlayDaily) : (cur.music?.autoPlayDaily === true),
        favorites: Array.isArray(d.music?.favorites)
          ? [...new Set(d.music.favorites.map((id) => cleanStr(id || "", 96)).filter(Boolean))].slice(0, 500)
          : (cur.music?.favorites || []),
        favoritesOnly: d.music?.favoritesOnly !== undefined ? Boolean(d.music.favoritesOnly) : (cur.music?.favoritesOnly === true),
        liveSync:
          d.music?.liveSync && typeof d.music.liveSync === "object"
            ? {
                playing: Boolean(d.music.liveSync.playing),
                trackId: cleanStr(d.music.liveSync.trackId || "", 96),
                trackTitle: cleanStr(d.music.liveSync.trackTitle || "", 80),
                trackArtist: cleanStr(d.music.liveSync.trackArtist || "", 60),
                positionSec: Math.max(0, Math.min(7200, Number(d.music.liveSync.positionSec) || 0)),
                by: viewerRole,
                source: d.music.liveSync.source === "study" ? "study" : "cottage",
                updatedAtMs: Date.now()
              }
            : (cur.music?.liveSync || null)
      },
      songNotes: Array.isArray(cur.songNotes) ? cur.songNotes : [],
      rugSecrets: {
        him: cur.rugSecrets?.him || null,
        her: cur.rugSecrets?.her || null
      },
      hidingSpots: {
        him: cur.hidingSpots?.him && typeof cur.hidingSpots.him === "object" ? { ...cur.hidingSpots.him } : {},
        her: cur.hidingSpots?.her && typeof cur.hidingSpots.her === "object" ? { ...cur.hidingSpots.her } : {}
      },
      rugSecret: cur.rugSecret || null,
      rugFund: cur.rugFund || 0,
      rugHistory: Array.isArray(cur.rugHistory) ? cur.rugHistory : [],
      periodCare: normalizePeriodCare(cur.periodCare),
      petBowls: (() => {
        if (!d.petBowls || typeof d.petBowls !== "object") return cur.petBowls || null;
        const act = ["refill_both", "refill_food", "refill_water", "eat", "drink"].includes(d.petBowls.lastAction)
          ? d.petBowls.lastAction
          : "";
        const isConsume = act === "eat" || act === "drink";
        const nowTs = Date.now();
        // Guard against a stale consume event from one device overwriting a refill from the partner just seconds ago
        if (isConsume && cur.petBowls && cur.petBowls.updatedAtMs && nowTs - cur.petBowls.updatedAtMs < 4000) {
          return cur.petBowls;
        }
        return {
          food: Number.isFinite(Number(d.petBowls.food))
            ? Math.max(0, Math.min(2, Math.round(Number(d.petBowls.food))))
            : (cur.petBowls?.food ?? 1),
          water: Number.isFinite(Number(d.petBowls.water))
            ? Math.max(0, Math.min(2, Math.round(Number(d.petBowls.water))))
            : (cur.petBowls?.water ?? 2),
          lastAction: act || (cur.petBowls?.lastAction || ""),
          by: viewerRole,
          updatedAtMs: nowTs
        };
      })()
    };
    // Whole-House 12-Spot Hiding System (dual-side him & her, unified total stash_money accumulation / silent put_back / confiscate)
    let confiscateGuard = null;
    let pendingConfiscateChatEvent = null;
    if (d.rugSecret !== undefined) {
      const VALID_SPOTS = new Set(["rug", "frame1", "frame2", "left_art", "tapestry", "sofa", "turntable", "lamp", "vase", "fireplace", "mailbox", "olive"]);
      const SPOT_LABELS = {
        rug: "羊绒地毯下",
        frame1: "右墙左相框背面",
        frame2: "右墙右相框背面",
        left_art: "左侧壁画背面",
        tapestry: "编织挂毯背面",
        sofa: "沙发靠垫后面",
        turntable: "黑胶唱片机底座",
        lamp: "晚安台灯底座下",
        vase: "壁炉花瓶底座下",
        fireplace: "壁炉边小铁盒",
        mailbox: "黄铜信盘底部暗格",
        olive: "橄榄树花盆鹅卵石下"
      };
      const otherRole = viewerRole === "her" ? "him" : "her";
      const hs = {
        him: { ...(nextPrefs.hidingSpots.him || {}) },
        her: { ...(nextPrefs.hidingSpots.her || {}) }
      };
      if (!hs.him.rug && cur.rugSecrets?.him) hs.him.rug = { ...cur.rugSecrets.him, spotId: "rug" };
      if (!hs.her.rug && cur.rugSecrets?.her) hs.her.rug = { ...cur.rugSecrets.her, spotId: "rug" };

      const getUnifiedMoney = (role) => {
        const entries = Object.values(hs[role] || {}).filter((x) => x && x.status === "hidden" && x.kind === "stash_money");
        if (!entries.length) return { amount: 0, stashCount: 0, hasHidden: false };
        let maxAmt = 0;
        let maxCnt = 0;
        for (const e of entries) {
          if ((Number(e.amount) || 0) > maxAmt) maxAmt = Number(e.amount) || 0;
          if ((Number(e.stashCount) || 1) > maxCnt) maxCnt = Number(e.stashCount) || 1;
        }
        return { amount: maxAmt, stashCount: maxCnt, hasHidden: true };
      };

      if (d.rugSecret === null) {
        delete hs[viewerRole].rug;
      } else if (typeof d.rugSecret === "object") {
        const rs = d.rugSecret;
        const spotId = VALID_SPOTS.has(rs.spotId) ? rs.spotId : "rug";
        const spotLabel = SPOT_LABELS[spotId] || "羊绒地毯下";
        const action = cleanStr(rs.action || "hide", 24);

        if (action === "retrieve") {
          const curItem = hs[viewerRole][spotId];
          delete hs[viewerRole][spotId];
          if (curItem && curItem.kind === "stash_money") {
            for (const k of Object.keys(hs[viewerRole])) {
              if (hs[viewerRole][k]?.kind === "stash_money" && hs[viewerRole][k]?.status === "hidden") {
                delete hs[viewerRole][k];
              }
            }
          }
        } else if (action === "hide") {
          const kind = ["stash_money", "love_note", "coupon", "candy"].includes(rs.kind) ? rs.kind : "stash_money";
          const addAmt = Number.isFinite(Number(rs.amount))
            ? Math.max(0, Math.min(99999, Math.round(Number(rs.amount) * 100) / 100))
            : 0;
          if (kind === "stash_money") {
            const unified = getUnifiedMoney(viewerRole);
            const totalAmt = Math.min(999999, Math.round((unified.amount + addAmt) * 100) / 100);
            const nextCount = Math.min(999, unified.stashCount + 1);
            const prevSpot = hs[viewerRole][spotId];
            const nextNote = cleanStr(rs.note || "", 160) || (prevSpot?.kind === "stash_money" ? prevSpot.note : "") || "";
            const updatedEntry = {
              id: (prevSpot && prevSpot.status === "hidden" && prevSpot.kind === "stash_money" && prevSpot.id) || cleanStr(rs.id || genId("hide"), 48),
              spotId,
              kind: "stash_money",
              amount: totalAmt,
              stashCount: nextCount,
              title: `偷藏的私房钱 ¥${totalAmt}`,
              note: nextNote,
              by: viewerRole,
              createdAt: prevSpot?.createdAt || now,
              status: "hidden",
              foundBy: "",
              foundAt: "",
              replyNote: "",
              peekedByPartner: false,
              peekedAt: "",
              updatedAtMs: Date.now()
            };
            hs[viewerRole][spotId] = updatedEntry;
            for (const k of Object.keys(hs[viewerRole])) {
              if (k !== spotId && hs[viewerRole][k]?.kind === "stash_money" && hs[viewerRole][k]?.status === "hidden") {
                hs[viewerRole][k] = {
                  ...hs[viewerRole][k],
                  amount: totalAmt,
                  stashCount: nextCount,
                  title: `偷藏的私房钱 ¥${totalAmt}`,
                  updatedAtMs: updatedEntry.updatedAtMs
                };
              }
            }
          } else {
            hs[viewerRole][spotId] = {
              id: cleanStr(rs.id || genId("hide"), 48),
              spotId,
              kind,
              amount: 0,
              stashCount: 1,
              title: cleanStr(rs.title || `藏在${spotLabel}的小秘密`, 60),
              note: cleanStr(rs.note || "", 160),
              by: viewerRole,
              createdAt: now,
              status: "hidden",
              foundBy: "",
              foundAt: "",
              replyNote: "",
              peekedByPartner: false,
              peekedAt: "",
              updatedAtMs: Date.now()
            };
          }
        } else if (action === "put_back" || action === "spare") {
          const targetRole = rs.targetRole === "him" || rs.targetRole === "her" ? rs.targetRole : otherRole;
          const target = hs[targetRole]?.[spotId];
          if (target && target.status === "hidden" && target.by !== viewerRole) {
            hs[targetRole][spotId] = {
              ...target,
              peekedByPartner: true,
              peekedAt: now
            };
          }
        } else if (action === "confiscate") {
          const targetRole = rs.targetRole === "him" || rs.targetRole === "her" ? rs.targetRole : otherRole;
          const target = hs[targetRole]?.[spotId];
          if (target && target.status === "hidden" && target.by !== viewerRole) {
            const unifiedAmt = target.kind === "stash_money" ? Math.max(target.amount || 0, getUnifiedMoney(targetRole).amount) : 0;
            const updatedSecret = {
              ...target,
              amount: unifiedAmt,
              title: target.kind === "stash_money" ? `偷藏的私房钱 ¥${unifiedAmt}` : target.title,
              status: "confiscated",
              foundBy: viewerRole,
              foundAt: now,
              replyNote: cleanStr(rs.replyNote || "", 160),
              peekedByPartner: false,
              updatedAtMs: Date.now()
            };
            hs[targetRole][spotId] = updatedSecret;
            if (target.kind === "stash_money") {
              if (unifiedAmt > 0) {
                nextPrefs.rugFund = Math.round(((cur.rugFund || 0) + unifiedAmt) * 100) / 100;
              }
              for (const k of Object.keys(hs[targetRole])) {
                if (k !== spotId && hs[targetRole][k]?.kind === "stash_money" && hs[targetRole][k]?.status === "hidden") {
                  delete hs[targetRole][k];
                }
              }
            }
            nextPrefs.rugHistory = [
              {
                id: updatedSecret.id,
                spotId,
                kind: updatedSecret.kind,
                amount: updatedSecret.amount,
                title: `${updatedSecret.title}（${spotLabel}）`,
                note: updatedSecret.note,
                by: updatedSecret.by,
                status: "confiscated",
                foundBy: viewerRole,
                foundAt: now,
                replyNote: updatedSecret.replyNote
              },
              ...(cur.rugHistory || []).filter((h) => h.id !== updatedSecret.id)
            ].slice(0, 20);
            const finderName = viewerRole === "him" ? "振国" : "娜娜";
            confiscateGuard = { targetRole, spotId };
            pendingConfiscateChatEvent = {
              fromRole: viewerRole,
              textContent: `💰 ${finderName}在【${spotLabel}】抓包成功，${target.kind === "stash_money" ? "没收了" : "收下了"}「${updatedSecret.title}」`,
              payload: {
                eventKind: "rug_confiscate",
                targetId: updatedSecret.id,
                emoji: target.kind === "stash_money" ? "💰" : "🎁",
                title: `${spotLabel}充公收据：${updatedSecret.title}`,
                subtitle: updatedSecret.replyNote
                  ? `${finderName}留言：“${updatedSecret.replyNote}”`
                  : target.kind === "stash_money"
                    ? `${finderName}已将其光荣转入双人甜蜜基金 ✦`
                    : `${finderName}开心收下了这份藏在${spotLabel}的惊喜 ✦`
              }
            };
          }
        }
      }
      nextPrefs.hidingSpots = hs;
      nextPrefs.rugSecrets = { him: hs.him.rug || null, her: hs.her.rug || null };
      nextPrefs.rugSecret = hs[otherRole].rug || hs[viewerRole].rug || null;
    }
    // Period Care & Warm Tea Calendar Updates (start/end/log/sos/tea_card/templates)
    let updatedCupsJson = null;
    if (d.periodCare && typeof d.periodCare === "object") {
      const pcReq = d.periodCare;
      const pc = normalizePeriodCare(cur.periodCare);
      const act = cleanStr(pcReq.action || "", 28);
      const todayStr = getBeijingToday();
      const pushSignal = (toRole, emoji, text) => {
        const list = Array.isArray(nextPrefs.signals) ? [...nextPrefs.signals] : [];
        list.unshift({
          id: genId("sig"),
          from: viewerRole,
          to: toRole,
          kind: "note",
          emoji: cleanStr(emoji || "🫖", 8),
          text: cleanStr(text || "", 80),
          audioData: "",
          audioDuration: 0,
          replyToId: "",
          createdAt: now,
          readAt: ""
        });
        nextPrefs.signals = list.slice(0, 24);
      };

      if (act === "start_period") {
        const sd = cleanDate(pcReq.startDate || "") || todayStr;
        const existingIdx = pc.cycles.findIndex((c) => c.startDate === sd);
        const entry = {
          id: existingIdx !== -1 ? pc.cycles[existingIdx].id : genId("cyc"),
          startDate: sd,
          endDate: cleanDate(pcReq.endDate || ""),
          pain: Number.isFinite(Number(pcReq.pain)) ? Math.max(0, Math.min(3, Math.round(Number(pcReq.pain)))) : 1,
          mood: cleanStr(pcReq.mood || "", 24),
          note: cleanStr(pcReq.note || "", 120)
        };
        if (existingIdx !== -1) pc.cycles[existingIdx] = entry;
        else pc.cycles.unshift(entry);
      } else if (act === "end_period") {
        const ed = cleanDate(pcReq.endDate || "") || todayStr;
        const targetId = cleanStr(pcReq.cycleId || "", 40);
        let idx = targetId
          ? pc.cycles.findIndex((c) => c.id === targetId)
          : pc.cycles.findIndex((c) => !c.endDate && c.startDate <= ed);
        if (idx === -1) {
          // Also allow setting/updating endDate for a past period whose startDate is within 12 days before ed!
          idx = pc.cycles.findIndex((c) => {
            if (!c.startDate || c.startDate > ed) return false;
            const [y1, m1, d1] = c.startDate.split("-").map(Number);
            const [y2, m2, d2] = ed.split("-").map(Number);
            const diff = Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
            return diff >= 0 && diff <= 12;
          });
        }
        if (idx !== -1) {
          pc.cycles[idx] = { ...pc.cycles[idx], endDate: ed >= pc.cycles[idx].startDate ? ed : pc.cycles[idx].startDate };
        }
        if (pc.sos?.active) {
          pc.sos = { ...pc.sos, active: false, updatedAtMs: Date.now() };
        }
      } else if (act === "upsert_cycle") {
        const sd = cleanDate(pcReq.startDate || "");
        if (sd) {
          const edRaw = cleanDate(pcReq.endDate || "");
          const ed = edRaw && edRaw >= sd ? edRaw : "";
          const cid = cleanStr(pcReq.id || "", 40);
          const idx = cid ? pc.cycles.findIndex((c) => c.id === cid) : pc.cycles.findIndex((c) => c.startDate === sd);
          const entry = {
            id: idx !== -1 ? pc.cycles[idx].id : genId("cyc"),
            startDate: sd,
            endDate: ed,
            pain: Number.isFinite(Number(pcReq.pain)) ? Math.max(0, Math.min(3, Math.round(Number(pcReq.pain)))) : 0,
            mood: cleanStr(pcReq.mood || "", 24),
            note: cleanStr(pcReq.note || "", 120)
          };
          if (idx !== -1) pc.cycles[idx] = entry;
          else pc.cycles.unshift(entry);
        }
      } else if (act === "delete_cycle") {
        const cid = cleanStr(pcReq.id || "", 40);
        if (cid) pc.cycles = pc.cycles.filter((c) => c.id !== cid);
      } else if (act === "set_cycles" && Array.isArray(pcReq.cycles)) {
        // Atomic batch sync from Apple-Health-style direct calendar tap-to-mark mode!
        pc.cycles = pcReq.cycles
          .map((c) => {
            const sd = cleanDate(c?.startDate || "");
            if (!sd) return null;
            const edRaw = cleanDate(c?.endDate || "");
            const ed = edRaw && edRaw >= sd ? edRaw : "";
            return {
              id: cleanStr(c?.id || genId("cyc"), 40),
              startDate: sd,
              endDate: ed,
              pain: Number.isFinite(Number(c?.pain)) ? Math.max(0, Math.min(3, Math.round(Number(c.pain)))) : 0,
              mood: cleanStr(c?.mood || "", 24),
              note: cleanStr(c?.note || "", 120)
            };
          })
          .filter(Boolean)
          .sort((a, b) => b.startDate.localeCompare(a.startDate))
          .slice(0, 36);
      } else if (act === "toggle_cramp") {
        const cd = cleanDate(pcReq.date || "") || todayStr;
        const idx = pc.crampLogs.findIndex((x) => x.date === cd);
        if (idx !== -1) {
          pc.crampLogs.splice(idx, 1);
        } else {
          pc.crampLogs.unshift({ id: genId("crmp"), date: cd, note: cleanStr(pcReq.note || "", 120) });
          pc.crampCheckSnoozeUntil = "";
          if (viewerRole === "her") {
            await pushCoupleChatEvent(env.DB, {
              fromRole: "her",
              textContent: `🫖 娜娜记录了 ${cd} 肚子有点不舒服，快来关心哄哄她吧`,
              payload: {
                eventKind: "cramp_care",
                targetId: cd,
                emoji: "🫖",
                title: "娜娜今天有点肚子疼 · 暖茶关怀提醒",
                subtitle: cleanStr(pcReq.note || "", 120) || "点下方快捷按钮发句暖心哄哄，或送一张按摩券吧 💛"
              }
            });
          }
        }
      } else if (act === "mark_cramp") {
        const cd = cleanDate(pcReq.date || "") || todayStr;
        const note = cleanStr(pcReq.note || "", 120);
        const existingIdx = pc.crampLogs.findIndex((x) => x.date === cd);
        const entry = {
          id: existingIdx !== -1 ? pc.crampLogs[existingIdx].id : genId("crmp"),
          date: cd,
          note
        };
        if (existingIdx !== -1) pc.crampLogs[existingIdx] = entry;
        else pc.crampLogs.unshift(entry);
        pc.crampCheckSnoozeUntil = "";
      } else if (act === "delete_cramp") {
        const cid = cleanStr(pcReq.id || "", 40);
        if (cid) pc.crampLogs = pc.crampLogs.filter((x) => x.id !== cid);
      } else if (act === "snooze_cramp_check") {
        const days = Math.max(1, Math.min(10, Math.round(Number(pcReq.days) || 3)));
        const dt = new Date(Date.now() + (8 * 3600 + days * 86400) * 1000);
        pc.crampCheckSnoozeUntil = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
      } else if (act === "set_config") {
        if (Number.isFinite(Number(pcReq.periodLength))) {
          pc.periodLength = Math.max(2, Math.min(10, Math.round(Number(pcReq.periodLength))));
        }
      } else if (act === "log_day") {
        const dk = cleanDate(pcReq.date || "") || todayStr;
        pc.dailyLogs[dk] = {
          pain: Number.isFinite(Number(pcReq.pain)) ? Math.max(0, Math.min(3, Math.round(Number(pcReq.pain)))) : 0,
          mood: cleanStr(pcReq.mood || "", 24),
          symptoms: Array.isArray(pcReq.symptoms)
            ? [...new Set(pcReq.symptoms.map((s) => cleanStr(s || "", 18)).filter(Boolean))].slice(0, 8)
            : [],
          note: cleanStr(pcReq.note || "", 120),
          updatedAt: now
        };
      } else if (act === "sos_on") {
        const symptoms = Array.isArray(pcReq.symptoms)
          ? [...new Set(pcReq.symptoms.map((s) => cleanStr(s || "", 18)).filter(Boolean))].slice(0, 8)
          : [];
        const pain = Number.isFinite(Number(pcReq.pain)) ? Math.max(1, Math.min(3, Math.round(Number(pcReq.pain)))) : 2;
        const mood = cleanStr(pcReq.mood || "", 24);
        const note = cleanStr(pcReq.note || "", 140);
        pc.sos = {
          id: genId("sos"),
          active: true,
          at: now,
          pain,
          mood,
          symptoms,
          note,
          respondedAt: "",
          responseDrink: "",
          responseEmoji: "",
          responseText: "",
          updatedAtMs: Date.now()
        };
        pc.dailyLogs[todayStr] = {
          pain,
          mood: mood || pc.dailyLogs[todayStr]?.mood || "",
          symptoms: symptoms.length ? symptoms : (pc.dailyLogs[todayStr]?.symptoms || []),
          note: note || pc.dailyLogs[todayStr]?.note || "",
          updatedAt: now
        };
        if (pcReq.alsoMarkCramp) {
          const existingIdx = pc.crampLogs.findIndex((x) => x.date === todayStr);
          const entry = {
            id: existingIdx !== -1 ? pc.crampLogs[existingIdx].id : genId("crmp"),
            date: todayStr,
            note
          };
          if (existingIdx !== -1) pc.crampLogs[existingIdx] = entry;
          else pc.crampLogs.unshift(entry);
          pc.crampCheckSnoozeUntil = "";
        }
        pushSignal("him", "❤️‍🩹", note ? `肚子有点不舒服：${note}` : "肚子有点不舒服，茶杯亮起暖红光等你泡热茶～");
      } else if (act === "sos_off") {
        if (pc.sos) {
          pc.sos = { ...pc.sos, active: false, updatedAtMs: Date.now() };
        }
      } else if (act === "send_tea_card") {
        const drink = cleanStr(pcReq.drink || "红糖姜茶", 32);
        const emoji = cleanStr(pcReq.emoji || "🫖", 8);
        const message = cleanStr(pcReq.message || `给你递来一杯滚烫的${drink}，乖乖捂好肚子哦 ♡`, 140);
        const type = ["tea_card", "takeout", "hug"].includes(pcReq.type) ? pcReq.type : "tea_card";
        pc.careHistory = [
          { id: genId("care"), at: now, by: viewerRole, type, drink, emoji, message },
          ...pc.careHistory
        ].slice(0, 20);
        if (pc.sos) {
          pc.sos = {
            ...pc.sos,
            active: false,
            respondedAt: now,
            responseDrink: drink,
            responseEmoji: emoji,
            responseText: message,
            updatedAtMs: Date.now()
          };
        }
        // Automatically pour the steaming warm drink into her ceramic mug on the coffee table!
        const cups = parseJsonSafe(v2Row?.cups_json, { him: {}, her: {}, lastClinkAt: "" });
        cups.her = { drink, emoji, at: now };
        updatedCupsJson = JSON.stringify(cups);
        pushSignal("her", emoji, message);
      } else if (act === "save_templates" && Array.isArray(pcReq.templates)) {
        pc.takeoutTemplates = pcReq.templates;
      }

      pc.updatedAtMs = Date.now();
      nextPrefs.periodCare = normalizePeriodCare(pc);
    }
    // Atomic per-key json_set patch: ONLY touch the keys actually modified in this PUT so concurrent
    // presence/visitBook/periodCare/music/hidingSpots/phoneAuth/signals writers NEVER clobber each other!
    const prefsPatch = {};
    if (d.curtainsOpen !== undefined) prefsPatch.curtainsOpen = nextPrefs.curtainsOpen;
    if (d.windowMode !== undefined) prefsPatch.windowMode = nextPrefs.windowMode;
    if (d.festivalTheme !== undefined) prefsPatch.festivalTheme = nextPrefs.festivalTheme;
    if (d.lampState !== undefined) prefsPatch.lampState = nextPrefs.lampState;
    if (d.wallFrames !== undefined) prefsPatch.wallFrames = nextPrefs.wallFrames;
    if (d.cityCovers !== undefined) prefsPatch.cityCovers = nextPrefs.cityCovers;
    if (d.mixer !== undefined) prefsPatch.mixer = nextPrefs.mixer;
    if (d.music !== undefined) prefsPatch.music = nextPrefs.music;
    if (d.petBowls !== undefined) prefsPatch.petBowls = nextPrefs.petBowls;
    if (d.rugSecret !== undefined) {
      prefsPatch.hidingSpots = nextPrefs.hidingSpots;
      prefsPatch.rugSecrets = nextPrefs.rugSecrets;
      prefsPatch.rugSecret = nextPrefs.rugSecret;
      prefsPatch.rugFund = nextPrefs.rugFund;
      prefsPatch.rugHistory = nextPrefs.rugHistory;
    }
    if (d.periodCare !== undefined) {
      prefsPatch.periodCare = nextPrefs.periodCare;
      if (nextPrefs.signals !== existingRaw.signals) {
        prefsPatch.signals = nextPrefs.signals;
      }
    }
    let extraWhereSql = "";
    if (confiscateGuard) {
      const tr = confiscateGuard.targetRole === "her" ? "her" : "him";
      const sp = confiscateGuard.spotId;
      // Atomic SQL guard prevents concurrent double-confiscate from double-crediting rugFund!
      extraWhereSql =
        sp === "rug"
          ? `json_extract(prefs_json, '$.hidingSpots.${tr}.rug.status') = 'hidden' OR json_extract(prefs_json, '$.rugSecrets.${tr}.status') = 'hidden'`
          : `json_extract(prefs_json, '$.hidingSpots.${tr}.${sp}.status') = 'hidden'`;
    }
    const updatedV2 = Object.keys(prefsPatch).length || updatedCupsJson !== null
      ? await patchCottagePrefsKeys(
          env.DB,
          prefsPatch,
          now,
          updatedCupsJson !== null ? "cups_json = ?" : "",
          updatedCupsJson !== null ? [updatedCupsJson] : [],
          extraWhereSql
        )
      : v2Row;
    if (confiscateGuard && !updatedV2) {
      return jsonResponse({ error: "这个小秘密已经被抢先发现啦" }, 409);
    }
    if (pendingConfiscateChatEvent) {
      await pushCoupleChatEvent(env.DB, pendingConfiscateChatEvent);
    }
    return jsonResponse({ ok: true, cottageV2: hydrateCottageV2(updatedV2 || (await loadCottageV2Raw(env.DB)), { includeAudio: false }) });
  }

  /* ==================== COTTAGE VINYL TURNTABLE CLOUD MP3 MUSIC API ==================== */
  if (subPath === "/music" && method === "GET") {
    const force = new URL(request.url).searchParams.get("refresh") === "1";
    const [musicRes, v2Row] = await Promise.all([listWithNanaDriveMusic(env, { force }), loadCottageV2Raw(env.DB)]);
    const v2 = hydrateCottageV2(v2Row, { includeAudio: false });
    return jsonResponse({
      ...musicRes,
      prefs: v2.prefs?.music || { trackId: "", trackTitle: "", loopMode: "shuffle", volume: 0.28, backgroundPlay: true, autoPlayDaily: false, favorites: [], favoritesOnly: false, liveSync: null },
      serverNowMs: Date.now(),
      songNotes: v2.prefs?.songNotes || []
    });
  }

  if (subPath === "/music/notes" && method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const song = cleanStr(parsed.data?.song || "", 72);
    const artist = cleanStr(parsed.data?.artist || "", 48);
    const message = cleanStr(parsed.data?.message || "", 160);
    if (!song) return jsonResponse({ error: "请写下想听的歌名" }, 400);
    const v2Row = await loadCottageV2Raw(env.DB);
    const cur = hydrateCottageV2(v2Row, { includeAudio: false }).prefs;
    const nowIso = new Date().toISOString();
    const note = {
      id: genId("snote"),
      song,
      artist,
      message,
      by: viewerRole,
      status: "wish",
      createdAt: nowIso,
      playedAt: ""
    };
    const nextNotes = [note, ...(Array.isArray(cur.songNotes) ? cur.songNotes : [])].slice(0, 60);
    const updatedV2 = await patchCottagePrefsKeys(env.DB, { songNotes: nextNotes }, nowIso);
    return jsonResponse({ ok: true, note, songNotes: nextNotes, cottageV2: hydrateCottageV2(updatedV2 || (await loadCottageV2Raw(env.DB)), { includeAudio: false }) }, 201);
  }

  const songNoteMatch = subPath.match(/^\/music\/notes\/([^/]+)$/);
  if (songNoteMatch && (method === "PUT" || method === "DELETE")) {
    const nid = decodeURIComponent(songNoteMatch[1]);
    const v2Row = await loadCottageV2Raw(env.DB);
    const cur = hydrateCottageV2(v2Row, { includeAudio: false }).prefs;
    const list = Array.isArray(cur.songNotes) ? cur.songNotes : [];
    const nowIso = new Date().toISOString();
    let nextNotes = list;
    if (method === "DELETE") {
      nextNotes = list.filter((n) => n.id !== nid);
    } else {
      const parsed = await readJsonBody(request);
      if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
      const nextStatus = parsed.data?.status === "played" ? "played" : "wish";
      nextNotes = list.map((n) =>
        n.id === nid ? { ...n, status: nextStatus, playedAt: nextStatus === "played" ? nowIso : "" } : n
      );
    }
    const updatedV2 = await patchCottagePrefsKeys(env.DB, { songNotes: nextNotes }, nowIso);
    return jsonResponse({ ok: true, songNotes: nextNotes, cottageV2: hydrateCottageV2(updatedV2 || (await loadCottageV2Raw(env.DB)), { includeAudio: false }) });
  }

  if (subPath === "/music/upload" && method === "POST") {
    return uploadWithNanaDriveMusic(request, env);
  }

  const musicStreamMatch = subPath.match(/^\/music\/([^/]+)\/stream$/);
  if (musicStreamMatch && (method === "GET" || method === "HEAD")) {
    return streamWithNanaDriveMusic(request, env, decodeURIComponent(musicStreamMatch[1]), scheduleBg);
  }

  const musicItemMatch = subPath.match(/^\/music\/([^/]+)$/);
  if (musicItemMatch && method === "DELETE") {
    if (!isOwner) {
      return jsonResponse({ error: "仅主理人可删除云盘唱片曲库中的音频文件" }, 403);
    }
    return deleteWithNanaDriveMusic(env, decodeURIComponent(musicItemMatch[1]));
  }

  // Real Geographic Footprints — Light up visited cities, pin wishlist cities & save per-city notes!
  if (subPath === "/footprints" && method === "PUT") {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status);
    const d = parsed.data || {};
    const action = cleanStr(d.action || "upsert", 16);
    const city = cleanStr(d.city || "", 32);
    if (!city) return jsonResponse({ error: "请先选择或输入城市名称" }, 400);

    const [v2Row, profileRow] = await Promise.all([loadCottageV2Raw(env.DB), loadProfileRaw(env.DB)]);
    const existingRaw = parseJsonSafe(v2Row?.prefs_json, {});
    const list = Array.isArray(existingRaw.footprints) ? [...existingRaw.footprints] : [];
    const norm = (s) => String(s || "").trim().replace(/[市省]$/, "");
    const idx = list.findIndex((item) => norm(item.city) === norm(city));
    const now = new Date().toISOString();
    let newlyLit = false;

    if (action === "delete") {
      if (idx !== -1) list.splice(idx, 1);
    } else {
      const lat = parseOptionalCoord(d.lat, -90, 90);
      const lon = parseOptionalCoord(d.lon, -180, 180);
      if (lat === null || lon === null) {
        return jsonResponse({ error: "缺少该城市的经纬度坐标，请从城市列表选择或在地图上点选" }, 400);
      }
      const status = d.status === "want" ? "want" : "visited";
      const entry = {
        id: idx !== -1 ? list[idx].id : genId("fp"),
        city,
        province: cleanStr(d.province || (idx !== -1 ? list[idx].province : ""), 32),
        lat,
        lon,
        status,
        date: cleanDate(d.date || "") || (idx !== -1 ? list[idx].date || "" : status === "visited" ? getBeijingToday() : ""),
        note: d.note !== undefined ? cleanStr(d.note, 240) : idx !== -1 ? list[idx].note || "" : "",
        addedBy: idx !== -1 ? list[idx].addedBy || viewerRole : viewerRole,
        updatedAt: now
      };
      if (idx !== -1) {
        if (list[idx].status === "want" && status === "visited") newlyLit = true;
        list[idx] = entry;
      } else {
        list.unshift(entry);
        if (status === "visited") newlyLit = true;
      }
    }

    const freshV2 = await patchCottagePrefsKeys(env.DB, { footprints: list.slice(0, 120) }, now);

    let home = null;
    if (newlyLit) {
      const actorName = viewerRole === "him" ? profileRow.him_name || "振国" : profileRow.her_name || "娜娜";
      home = await rewardCottage(env.DB, {
        actor: viewerRole,
        warmthDelta: 15,
        plantDelta: 8,
        actionType: "footprint",
        logMessage: `${actorName}在真实地图上点亮了新足迹「${city}」✦ 你们的世界版图又扩大了一角`
      });
    }
    const [updatedV2, logsRes] = await Promise.all([
      freshV2 ? Promise.resolve(freshV2) : loadCottageV2Raw(env.DB),
      env.DB.prepare("SELECT * FROM wn_pet_logs ORDER BY created_at DESC LIMIT 24").all()
    ]);
    return jsonResponse({
      ok: true,
      newlyLit,
      cottageV2: hydrateCottageV2(updatedV2),
      ...(home ? { home, petLogs: (logsRes.results || []).map(hydratePetLog) } : {})
    });
  }

  /* ==================== 11. FULL PORTABLE ARCHIVE EXPORT ==================== */
  if (subPath === "/export" && method === "GET") {
    const [profileRow, reunionsRes, photosRes, lettersRes, promptsRes, wishesRes, homeRow, petsRes, logsRes, v2Row] = await Promise.all([
      loadProfileRaw(env.DB),
      env.DB.prepare("SELECT * FROM wn_reunions ORDER BY start_date DESC").all(),
      env.DB.prepare("SELECT * FROM wn_photos ORDER BY taken_date DESC").all(),
      env.DB.prepare("SELECT * FROM wn_letters ORDER BY created_at DESC").all(),
      env.DB.prepare("SELECT * FROM wn_prompts ORDER BY created_at DESC").all(),
      env.DB.prepare("SELECT * FROM wn_wishes ORDER BY created_at DESC").all(),
      loadHomeRaw(env.DB),
      env.DB.prepare("SELECT * FROM wn_pets ORDER BY id ASC").all(),
      env.DB.prepare("SELECT * FROM wn_pet_logs ORDER BY created_at DESC LIMIT 40").all(),
      loadCottageV2Raw(env.DB)
    ]);
    const payload = {
      schema: "withnana-archive-v2",
      exportedAt: new Date().toISOString(),
      profile: hydrateProfile(profileRow, false),
      home: hydrateHome(homeRow),
      cottageV2: hydrateCottageV2(v2Row),
      pets: (petsRes.results || []).map(hydratePet),
      petLogs: (logsRes.results || []).map(hydratePetLog),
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
