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
