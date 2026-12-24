CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  tz            TEXT NOT NULL DEFAULT 'America/New_York',
  is_admin      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS entries (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day_type TEXT NOT NULL CHECK (day_type IN ('weekday', 'weekend')),
  id       TEXT NOT NULL,
  time     TEXT NOT NULL,
  label    TEXT NOT NULL,
  PRIMARY KEY (user_id, day_type, id)
);

CREATE TABLE IF NOT EXISTS habits (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id      TEXT NOT NULL,
  name    TEXT NOT NULL,
  sort    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS habit_records (
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date          TEXT NOT NULL,
  selected_ids  TEXT NOT NULL,
  completed_ids TEXT NOT NULL,
  PRIMARY KEY (user_id, date)
);

-- `palette` is VESTIGIAL. The theme toggle was removed in the pixel-art
-- redesign and nothing reads this column.
--
-- It is still declared because this project has no migration runner: db.js runs
-- this file as CREATE TABLE IF NOT EXISTS on every boot, so deleting the column
-- here would NOT drop it from any existing /data/boodays.db, and the table would
-- silently diverge from this schema. It stays until a migration runner exists.
CREATE TABLE IF NOT EXISTS settings (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  palette TEXT NOT NULL DEFAULT 'unused'
);

-- endpoint is globally unique: one browser profile maps to exactly one
-- subscription, so a shared device follows whoever logged in last.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint   TEXT NOT NULL UNIQUE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  user_agent TEXT,
  created_at TEXT NOT NULL,
  last_seen  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subs_user ON push_subscriptions(user_id);

-- Keyed on time as well as date so editing an entry's time lets it fire again
-- the same day, while a container restart can never double-send.
CREATE TABLE IF NOT EXISTS fired (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_id TEXT NOT NULL,
  date     TEXT NOT NULL,
  time     TEXT NOT NULL,
  PRIMARY KEY (user_id, entry_id, date, time)
);

-- Dated calendar events, as opposed to `entries`, which repeat every day.
-- `time` is NULL for an all-day event. `remind` is minutes before the event,
-- or NULL for no reminder.
CREATE TABLE IF NOT EXISTS calendar_events (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id      TEXT NOT NULL,
  date    TEXT NOT NULL,
  time    TEXT,
  title   TEXT NOT NULL,
  remind  INTEGER,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS idx_calendar_date ON calendar_events(user_id, date);

-- One sticker per day. `sticker` is an id from shared/stickers.js.
CREATE TABLE IF NOT EXISTS calendar_stickers (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date    TEXT NOT NULL,
  sticker TEXT NOT NULL,
  PRIMARY KEY (user_id, date)
);
