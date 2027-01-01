-- Private Daily Reflection & Knowledge Vault Schema (Cloudflare D1 / SQLite)
-- Run locally:  npx wrangler d1 execute journal-db --local --file=./worker/schema.sql
-- Run remotely: npx wrangler d1 execute journal-db --remote --file=./worker/schema.sql

CREATE TABLE IF NOT EXISTS entries (
  id TEXT PRIMARY KEY,
  entry_date TEXT NOT NULL,
  template_type TEXT NOT NULL DEFAULT 'daily',
  title TEXT NOT NULL DEFAULT '',
  mood INTEGER NOT NULL DEFAULT 0,
  energy INTEGER NOT NULL DEFAULT 0,
  tags_json TEXT NOT NULL DEFAULT '[]',
  grids_json TEXT NOT NULL DEFAULT '[]',
  book_meta_json TEXT DEFAULT NULL,
  is_starred INTEGER NOT NULL DEFAULT 0,
  word_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_entries_date ON entries(entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_entries_type ON entries(template_type);
CREATE INDEX IF NOT EXISTS idx_entries_starred ON entries(is_starred);

CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '✦',
  color TEXT NOT NULL DEFAULT '#2f6f8f',
  sort_order INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS habit_logs (
  habit_id TEXT NOT NULL,
  log_date TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (habit_id, log_date),
  FOREIGN KEY (habit_id) REFERENCES habits(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_habit_logs_date ON habit_logs(log_date DESC);

CREATE TABLE IF NOT EXISTS insights (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'principle',
  mastery TEXT NOT NULL DEFAULT 'seed',
  source_entry_id TEXT DEFAULT NULL,
  source_date TEXT DEFAULT NULL,
  source_label TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',
  is_pinned INTEGER NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_insights_category ON insights(category);
CREATE INDEX IF NOT EXISTS idx_insights_mastery ON insights(mastery);
CREATE INDEX IF NOT EXISTS idx_insights_pinned ON insights(is_pinned DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_insights_source_entry ON insights(source_entry_id);

CREATE TABLE IF NOT EXISTS preferences (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  ip_key TEXT PRIMARY KEY,
  fail_count INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS annotations (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_annotations_entry ON annotations(entry_id, created_at);

CREATE TABLE IF NOT EXISTS time_capsules (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  unlock_date TEXT NOT NULL,
  sealed_at TEXT NOT NULL,
  opened_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_capsules_unlock ON time_capsules(unlock_date ASC);

-- First-Party Privacy-Friendly Homepage Analytics (Cloudflare Edge + D1)
CREATE TABLE IF NOT EXISTS site_visits (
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
);

CREATE INDEX IF NOT EXISTS idx_site_visits_date ON site_visits(visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_site_visits_session ON site_visits(session_id);
CREATE INDEX IF NOT EXISTS idx_site_visits_visitor ON site_visits(visitor_hash, visit_date);
CREATE INDEX IF NOT EXISTS idx_site_visits_country ON site_visits(country);
CREATE INDEX IF NOT EXISTS idx_site_visits_created ON site_visits(created_at DESC);

CREATE TABLE IF NOT EXISTS site_events (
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
);

CREATE INDEX IF NOT EXISTS idx_site_events_date ON site_events(event_date DESC);
CREATE INDEX IF NOT EXISTS idx_site_events_type ON site_events(event_type, target_key);
CREATE INDEX IF NOT EXISTS idx_site_events_session ON site_events(session_id);

-- Freeform Literary Diary (with Polaroid WebP Photos, Mood Tapestry & Optional Client-Side E2EE Lock)
CREATE TABLE IF NOT EXISTS diaries (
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
);

CREATE INDEX IF NOT EXISTS idx_diaries_date ON diaries(diary_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_diaries_mood ON diaries(mood_color);

-- Private Multi-Version Resume Studio Vault (Authenticated D1 Storage)
CREATE TABLE IF NOT EXISTS resume_workspaces (
  id TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Dedicated Private Long-Distance Couple Space (/withnana/)
CREATE TABLE IF NOT EXISTS wn_profile (
  id TEXT PRIMARY KEY,
  site_title TEXT NOT NULL DEFAULT '与娜娜 · With Nana',
  subtitle TEXT NOT NULL DEFAULT '上海 ⇄ 太原 · 跨越山海的每一次奔赴',
  start_date TEXT NOT NULL DEFAULT '',
  him_name TEXT NOT NULL DEFAULT '振国',
  him_city TEXT NOT NULL DEFAULT '上海',
  him_lat REAL NOT NULL DEFAULT 31.2304,
  him_lon REAL NOT NULL DEFAULT 121.4737,
  him_status TEXT NOT NULL DEFAULT '',
  him_status_emoji TEXT NOT NULL DEFAULT '☕',
  him_status_at TEXT NOT NULL DEFAULT '',
  her_name TEXT NOT NULL DEFAULT '娜娜',
  her_city TEXT NOT NULL DEFAULT '太原',
  her_lat REAL NOT NULL DEFAULT 37.8706,
  her_lon REAL NOT NULL DEFAULT 112.5489,
  her_status TEXT NOT NULL DEFAULT '',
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
);

CREATE TABLE IF NOT EXISTS wn_reunions (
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
);

CREATE INDEX IF NOT EXISTS idx_wn_reunions_date ON wn_reunions(start_date DESC, episode_num DESC);

CREATE TABLE IF NOT EXISTS wn_photos (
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
);

CREATE INDEX IF NOT EXISTS idx_wn_photos_date ON wn_photos(taken_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wn_photos_reunion ON wn_photos(reunion_id);
CREATE INDEX IF NOT EXISTS idx_wn_photos_wish ON wn_photos(wish_id);

CREATE TABLE IF NOT EXISTS wn_letters (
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
);

CREATE INDEX IF NOT EXISTS idx_wn_letters_created ON wn_letters(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wn_letters_recipient_open ON wn_letters(recipient, is_opened, unlock_date);

CREATE TABLE IF NOT EXISTS wn_prompts (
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
);

CREATE INDEX IF NOT EXISTS idx_wn_prompts_created ON wn_prompts(created_at DESC);

CREATE TABLE IF NOT EXISTS wn_wishes (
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
);

CREATE INDEX IF NOT EXISTS idx_wn_wishes_status ON wn_wishes(status, created_at DESC);

CREATE TABLE IF NOT EXISTS wn_home_state (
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
);

CREATE TABLE IF NOT EXISTS wn_pets (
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
);

CREATE TABLE IF NOT EXISTS wn_pet_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL DEFAULT 'him',
  pet_id TEXT NOT NULL DEFAULT '',
  action_type TEXT NOT NULL DEFAULT 'care',
  message TEXT NOT NULL,
  warmth_delta INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_wn_pet_logs_created ON wn_pet_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS wn_cottage_v2 (
  id TEXT PRIMARY KEY,
  cups_json TEXT NOT NULL DEFAULT '{}',
  notes_json TEXT NOT NULL DEFAULT '[]',
  prefs_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT ''
);

-- Daily Expression Studio (表达日课 · Private D1 Storage)
CREATE TABLE IF NOT EXISTS expression_issues (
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
);

CREATE INDEX IF NOT EXISTS idx_expression_issues_num ON expression_issues(issue_num DESC);
CREATE INDEX IF NOT EXISTS idx_expression_issues_date ON expression_issues(issue_date DESC);

CREATE TABLE IF NOT EXISTS expression_ingest_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- WithNana Passkeys, Sessions, Challenges & Device Invites
CREATE TABLE IF NOT EXISTS wn_sessions (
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
);
CREATE INDEX IF NOT EXISTS idx_wn_sessions_role ON wn_sessions(role, revoked_at, expires_at);

CREATE TABLE IF NOT EXISTS wn_passkeys (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  device_name TEXT NOT NULL DEFAULT 'iPhone 面容 ID',
  public_key_jwk TEXT NOT NULL,
  sign_count INTEGER NOT NULL DEFAULT 0,
  transports TEXT NOT NULL DEFAULT 'internal',
  created_at TEXT NOT NULL,
  last_used_at TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_wn_passkeys_role ON wn_passkeys(role);

CREATE TABLE IF NOT EXISTS wn_webauthn_challenges (
  id TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  purpose TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wn_challenges_expires ON wn_webauthn_challenges(expires_at);

CREATE TABLE IF NOT EXISTS wn_device_invites (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  target_role TEXT NOT NULL DEFAULT 'her',
  label TEXT NOT NULL DEFAULT '',
  expires_at INTEGER NOT NULL,
  used_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wn_device_invites_expires ON wn_device_invites(expires_at);

-- Controllable Resume Share Links
CREATE TABLE IF NOT EXISTS resume_shares (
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
);
CREATE INDEX IF NOT EXISTS idx_resume_shares_created ON resume_shares(created_at DESC);

-- Google Drive Sync Mapping
CREATE TABLE IF NOT EXISTS google_drive_map (
  entity_key TEXT PRIMARY KEY,
  drive_file_id TEXT NOT NULL,
  folder_name TEXT NOT NULL,
  file_name TEXT NOT NULL,
  local_updated_at TEXT NOT NULL,
  drive_modified_time TEXT DEFAULT NULL,
  synced_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_google_drive_file_id ON google_drive_map(drive_file_id);
CREATE INDEX IF NOT EXISTS idx_google_drive_folder_name ON google_drive_map(folder_name, file_name);

-- Kinetic Room (/gym/) Core Tables & Performance Indexes
CREATE TABLE IF NOT EXISTS gym_workouts (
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
  joined_from_id TEXT NOT NULL DEFAULT '',
  cheered_by_partner INTEGER NOT NULL DEFAULT 0,
  cheer_note TEXT NOT NULL DEFAULT '',
  cheered_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gym_workouts_date ON gym_workouts(workout_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gym_workouts_owner_date ON gym_workouts(owner_role, workout_date DESC);
CREATE INDEX IF NOT EXISTS idx_gym_workouts_joined_from ON gym_workouts(owner_role, joined_from_id);

CREATE TABLE IF NOT EXISTS gym_photos (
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
);
CREATE INDEX IF NOT EXISTS idx_gym_photos_owner_date ON gym_photos(owner_role, taken_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gym_photos_vis_date ON gym_photos(visibility, taken_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS gym_messages (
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
);
CREATE INDEX IF NOT EXISTS idx_gym_messages_created ON gym_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gym_messages_updated ON gym_messages(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_gym_messages_unread ON gym_messages(from_role, read_at, recalled);
CREATE INDEX IF NOT EXISTS idx_gym_messages_type_recalled ON gym_messages(msg_type, recalled, created_at DESC);
