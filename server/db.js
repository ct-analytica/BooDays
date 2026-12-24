import Database from 'better-sqlite3';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.DB_PATH || '/data/boodays.db';

mkdirSync(dirname(DB_PATH), { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Schema lives in schema.sql so the isolation tests can load the exact same
// definitions the server runs against.
export const SCHEMA_PATH = join(__dirname, 'schema.sql');

db.exec(readFileSync(SCHEMA_PATH, 'utf8'));

// ─── defaults seeded for a new account, mirroring the client constants in
// context/ScheduleContext.tsx and context/HabitContext.tsx ────────────────────

const DEFAULT_WEEKDAY = [
  { id: '1', time: '05:30', label: 'wake up' },
  { id: '2', time: '07:30', label: 'arrive at work' },
  { id: '3', time: '16:00', label: 'leave work' },
  { id: '4', time: '17:30', label: 'tend to the garden' },
  { id: '5', time: '18:30', label: 'eat dinner' },
  { id: '6', time: '19:00', label: 'study' },
  { id: '7', time: '20:00', label: 'read' },
];

const DEFAULT_WEEKEND = [
  { id: 'w1', time: '07:00', label: 'wake up' },
  { id: 'w2', time: '09:00', label: 'morning coffee' },
  { id: 'w3', time: '10:00', label: 'creative project' },
  { id: 'w4', time: '12:30', label: 'lunch' },
  { id: 'w5', time: '14:00', label: 'outdoor time' },
  { id: 'w6', time: '18:30', label: 'eat dinner' },
  { id: 'w7', time: '20:00', label: 'read' },
];

const DEFAULT_HABITS = [
  { id: 'h1', name: 'leatherworking' },
  { id: 'h2', name: 'woodworking' },
  { id: 'h3', name: 'flash cards' },
  { id: 'h4', name: 'read' },
  { id: 'h5', name: 'research interest' },
];

const q = {
  insertEntry: db.prepare(
    'INSERT INTO entries (user_id, day_type, id, time, label) VALUES (?, ?, ?, ?, ?)'
  ),
  deleteEntries: db.prepare('DELETE FROM entries WHERE user_id = ? AND day_type = ?'),
  selectEntries: db.prepare(
    'SELECT id, time, label FROM entries WHERE user_id = ? AND day_type = ? ORDER BY time'
  ),

  insertHabit: db.prepare('INSERT INTO habits (user_id, id, name, sort) VALUES (?, ?, ?, ?)'),
  deleteHabits: db.prepare('DELETE FROM habits WHERE user_id = ?'),
  selectHabits: db.prepare('SELECT id, name FROM habits WHERE user_id = ? ORDER BY sort, name'),

  upsertRecord: db.prepare(`
    INSERT INTO habit_records (user_id, date, selected_ids, completed_ids)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (user_id, date) DO UPDATE SET
      selected_ids = excluded.selected_ids,
      completed_ids = excluded.completed_ids
  `),
  selectRecords: db.prepare(
    'SELECT date, selected_ids, completed_ids FROM habit_records WHERE user_id = ? ORDER BY date DESC LIMIT ?'
  ),

  selectEvents: db.prepare(
    'SELECT id, date, time, title, remind FROM calendar_events WHERE user_id = ? ORDER BY date, time, title'
  ),
  selectEventsWithReminders: db.prepare(`
    SELECT id, date, time, title, remind FROM calendar_events
    WHERE user_id = ? AND date BETWEEN ? AND ? AND remind IS NOT NULL
  `),
  countOtherEvents: db.prepare(
    'SELECT COUNT(*) AS n FROM calendar_events WHERE user_id = ? AND id <> ?'
  ),
  upsertEvent: db.prepare(`
    INSERT INTO calendar_events (user_id, id, date, time, title, remind)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (user_id, id) DO UPDATE SET
      date = excluded.date, time = excluded.time,
      title = excluded.title, remind = excluded.remind
  `),
  deleteEvent: db.prepare('DELETE FROM calendar_events WHERE user_id = ? AND id = ?'),

  selectStickers: db.prepare('SELECT date, sticker FROM calendar_stickers WHERE user_id = ?'),
  upsertSticker: db.prepare(`
    INSERT INTO calendar_stickers (user_id, date, sticker) VALUES (?, ?, ?)
    ON CONFLICT (user_id, date) DO UPDATE SET sticker = excluded.sticker
  `),
  deleteSticker: db.prepare('DELETE FROM calendar_stickers WHERE user_id = ? AND date = ?'),

  // `palette` is vestigial (see schema.sql) but still NOT NULL on existing
  // databases, so inserts must still supply it. Nothing reads it.
  upsertSettings: db.prepare(`
    INSERT INTO settings (user_id, palette) VALUES (?, 'unused')
    ON CONFLICT (user_id) DO NOTHING
  `),
};

export const seedDefaults = (userId) => {
  const seed = db.transaction(() => {
    DEFAULT_WEEKDAY.forEach((e) => q.insertEntry.run(userId, 'weekday', e.id, e.time, e.label));
    DEFAULT_WEEKEND.forEach((e) => q.insertEntry.run(userId, 'weekend', e.id, e.time, e.label));
    DEFAULT_HABITS.forEach((h, i) => q.insertHabit.run(userId, h.id, h.name, i));
    q.upsertSettings.run(userId);
  });
  seed();
};

// ─── schedule ────────────────────────────────────────────────────────────────

export const getSchedule = (userId) => ({
  weekday: q.selectEntries.all(userId, 'weekday'),
  weekend: q.selectEntries.all(userId, 'weekend'),
});

/** Replaces one day-type wholesale, matching the client's save-the-array model. */
export const setSchedule = (userId, dayType, entries) => {
  const replace = db.transaction(() => {
    q.deleteEntries.run(userId, dayType);
    entries.forEach((e) => q.insertEntry.run(userId, dayType, e.id, e.time, e.label));
  });
  replace();
};

// ─── habits ──────────────────────────────────────────────────────────────────

export const getHabits = (userId) => q.selectHabits.all(userId);

export const setHabits = (userId, habits) => {
  const replace = db.transaction(() => {
    q.deleteHabits.run(userId);
    habits.forEach((h, i) => q.insertHabit.run(userId, h.id, h.name, i));
  });
  replace();
};

export const getRecords = (userId, limit = 90) =>
  q.selectRecords.all(userId, limit).map((r) => ({
    date: r.date,
    selectedIds: JSON.parse(r.selected_ids),
    completedIds: JSON.parse(r.completed_ids),
  }));

export const putRecord = (userId, record) =>
  q.upsertRecord.run(
    userId,
    record.date,
    JSON.stringify(record.selectedIds ?? []),
    JSON.stringify(record.completedIds ?? [])
  );

// ─── calendar ────────────────────────────────────────────────────────────────

export const getCalendar = (userId) => ({
  events: q.selectEvents.all(userId),
  stickers: Object.fromEntries(q.selectStickers.all(userId).map((r) => [r.date, r.sticker])),
});

/** Events in an inclusive date range that have a reminder set. */
export const getEventsWithReminders = (userId, from, to) =>
  q.selectEventsWithReminders.all(userId, from, to);

/** How many events the user has, not counting `id`, so an edit never hits the cap. */
export const countOtherEvents = (userId, id) => q.countOtherEvents.get(userId, id).n;

/**
 * Events and stickers are saved one at a time, unlike the schedule. A calendar
 * is edited from several devices, and replacing it wholesale would let a stale
 * phone wipe out something added on the laptop.
 */
export const putEvent = (userId, e) =>
  q.upsertEvent.run(userId, e.id, e.date, e.time, e.title, e.remind);

export const deleteEvent = (userId, id) => q.deleteEvent.run(userId, id);

export const putSticker = (userId, date, sticker) => q.upsertSticker.run(userId, date, sticker);

export const deleteSticker = (userId, date) => q.deleteSticker.run(userId, date);
