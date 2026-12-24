/**
 * Multi-user isolation and dedupe tests.
 *
 * Runs the real schema.sql against Node's built-in SQLite, so the SQL contracts
 * the server depends on are verified without needing better-sqlite3 installed:
 *   node server/isolation.test.mjs
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

let pass = 0;
let fail = 0;
const eq = (label, actual, expected) => {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label}\n         got      ${a}\n         expected ${e}`); }
};

const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON');
db.exec(readFileSync(join(here, 'schema.sql'), 'utf8'));

const now = new Date().toISOString();
const mkUser = (name) =>
  Number(
    db
      .prepare('INSERT INTO users (username, password_hash, tz, is_admin, created_at) VALUES (?,?,?,?,?)')
      .run(name, 'hash', 'America/New_York', 0, now).lastInsertRowid
  );

const boo = mkUser('boo');
const kin = mkUser('family');

console.log('\nusers');
eq('two distinct ids', boo !== kin, true);
eq('username is case-insensitively unique', (() => {
  try { mkUser('BOO'); return 'inserted'; } catch { return 'rejected'; }
})(), 'rejected');

// ─── entries ─────────────────────────────────────────────────────────────────

const insEntry = db.prepare('INSERT INTO entries (user_id, day_type, id, time, label) VALUES (?,?,?,?,?)');
const selEntries = db.prepare('SELECT id, time, label FROM entries WHERE user_id = ? AND day_type = ? ORDER BY time');

insEntry.run(boo, 'weekday', '1', '05:30', 'wake up');
insEntry.run(boo, 'weekday', '2', '19:00', 'study');
insEntry.run(boo, 'weekend', 'w1', '07:00', 'wake up');
insEntry.run(kin, 'weekday', '1', '08:00', 'school');

console.log('\nentries are scoped per user');
eq("boo's weekday", selEntries.all(boo, 'weekday').map((e) => e.label), ['wake up', 'study']);
eq("family's weekday", selEntries.all(kin, 'weekday').map((e) => e.label), ['school']);
eq('same entry id in both accounts does not collide',
  selEntries.all(kin, 'weekday')[0].time, '08:00');
eq("boo's weekend is separate from weekday",
  selEntries.all(boo, 'weekend').map((e) => e.label), ['wake up']);

console.log('\nreplacing one day-type leaves everything else alone');
db.prepare('DELETE FROM entries WHERE user_id = ? AND day_type = ?').run(boo, 'weekday');
eq("boo's weekday cleared", selEntries.all(boo, 'weekday').length, 0);
eq("boo's weekend untouched", selEntries.all(boo, 'weekend').length, 1);
eq("family's weekday untouched", selEntries.all(kin, 'weekday').length, 1);

console.log('\nday_type is constrained');
eq('rejects a bogus day_type', (() => {
  try { insEntry.run(boo, 'someday', 'x', '01:00', 'nope'); return 'inserted'; } catch { return 'rejected'; }
})(), 'rejected');

// ─── habits and records ──────────────────────────────────────────────────────

db.prepare('INSERT INTO habits (user_id, id, name, sort) VALUES (?,?,?,?)').run(boo, 'h1', 'woodworking', 0);
db.prepare('INSERT INTO habits (user_id, id, name, sort) VALUES (?,?,?,?)').run(kin, 'h1', 'piano', 0);

const selHabits = db.prepare('SELECT id, name FROM habits WHERE user_id = ? ORDER BY sort, name');
console.log('\nhabits are scoped per user');
eq('boo', selHabits.all(boo).map((h) => h.name), ['woodworking']);
eq('family', selHabits.all(kin).map((h) => h.name), ['piano']);

const upsertRec = db.prepare(`
  INSERT INTO habit_records (user_id, date, selected_ids, completed_ids) VALUES (?,?,?,?)
  ON CONFLICT (user_id, date) DO UPDATE SET
    selected_ids = excluded.selected_ids, completed_ids = excluded.completed_ids
`);
upsertRec.run(boo, '2026-11-16', '["h1"]', '[]');
upsertRec.run(kin, '2026-11-16', '["h1"]', '["h1"]');
upsertRec.run(boo, '2026-11-16', '["h1"]', '["h1"]'); // same date upserts, not duplicates

const selRecs = db.prepare('SELECT date, completed_ids FROM habit_records WHERE user_id = ?');
console.log('\nhabit records upsert by (user, date)');
eq('one row per user per date', selRecs.all(boo).length, 1);
eq('boo completed after upsert', selRecs.all(boo)[0].completed_ids, '["h1"]');
eq("family's same-date row is independent", selRecs.all(kin).length, 1);

// ─── push subscriptions ──────────────────────────────────────────────────────

const upsertSub = db.prepare(`
  INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, created_at, last_seen)
  VALUES (?,?,?,?,?,?,?)
  ON CONFLICT (endpoint) DO UPDATE SET
    user_id = excluded.user_id, p256dh = excluded.p256dh,
    auth = excluded.auth, last_seen = excluded.last_seen
`);
const countSubs = db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?');

upsertSub.run(boo, 'https://web.push.apple.com/AAA', 'k1', 'a1', 'iPhone', now, now);
upsertSub.run(boo, 'https://web.push.apple.com/BBB', 'k2', 'a2', 'Desktop', now, now);
upsertSub.run(kin, 'https://web.push.apple.com/CCC', 'k3', 'a3', 'iPad', now, now);

console.log('\npush subscriptions are scoped per user');
eq('boo has two devices', countSubs.get(boo).n, 2);
eq('family has one', countSubs.get(kin).n, 1);

console.log('\na shared browser follows whoever logged in last');
upsertSub.run(kin, 'https://web.push.apple.com/AAA', 'k9', 'a9', 'iPhone', now, now);
eq('boo lost that endpoint', countSubs.get(boo).n, 1);
eq('family gained it', countSubs.get(kin).n, 2);
eq('no duplicate endpoint rows',
  db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions').get().n, 3);

// ─── fired dedupe ────────────────────────────────────────────────────────────

const markFired = db.prepare('INSERT OR IGNORE INTO fired (user_id, entry_id, date, time) VALUES (?,?,?,?)');

console.log('\nfired table makes delivery at-most-once');
eq('first claim wins', markFired.run(boo, '1', '2026-11-16', '05:30').changes, 1);
eq('second claim is a no-op (restart cannot double-send)',
  markFired.run(boo, '1', '2026-11-16', '05:30').changes, 0);
eq('same entry at a new time can fire again (user edited it)',
  markFired.run(boo, '1', '2026-11-16', '06:30').changes, 1);
eq('same entry fires again tomorrow',
  markFired.run(boo, '1', '2026-11-17', '05:30').changes, 1);
eq("another user's identical entry id is unaffected",
  markFired.run(kin, '1', '2026-11-16', '05:30').changes, 1);

// ─── calendar ────────────────────────────────────────────────────────────────

const insEvent = db.prepare(
  'INSERT INTO calendar_events (user_id, id, date, time, title, remind) VALUES (?,?,?,?,?,?)'
);
const selEvents = db.prepare('SELECT title FROM calendar_events WHERE user_id = ?');
const insSticker = db.prepare('INSERT INTO calendar_stickers (user_id, date, sticker) VALUES (?,?,?)');
const selStickers = db.prepare('SELECT sticker FROM calendar_stickers WHERE user_id = ? AND date = ?');

insEvent.run(boo, 'e1', '2027-02-01', null, 'candle making', null);
insEvent.run(kin, 'e1', '2027-02-01', '15:00', 'dentist', 60);
insSticker.run(boo, '2027-02-01', 'candle');
insSticker.run(kin, '2027-02-01', 'star');

console.log('\ncalendar events and stickers are scoped per user');
eq("boo's events", selEvents.all(boo).map((e) => e.title), ['candle making']);
eq("family's events, same id", selEvents.all(kin).map((e) => e.title), ['dentist']);
eq("family's sticker on the same day", selStickers.get(kin, '2027-02-01').sticker, 'star');
eq('one sticker per day', (() => {
  try { insSticker.run(boo, '2027-02-01', 'moon'); return 'inserted'; } catch { return 'rejected'; }
})(), 'rejected');

// ─── cascade ─────────────────────────────────────────────────────────────────

console.log('\ndeleting an account removes only its own data');
db.prepare('DELETE FROM users WHERE id = ?').run(boo);
eq('boo entries gone', db.prepare('SELECT COUNT(*) AS n FROM entries WHERE user_id = ?').get(boo).n, 0);
eq('boo habits gone', countSubs.get(boo).n, 0);
eq('boo fired rows gone', db.prepare('SELECT COUNT(*) AS n FROM fired WHERE user_id = ?').get(boo).n, 0);
eq('boo events gone', selEvents.all(boo).length, 0);
eq('boo stickers gone', selStickers.all(boo, '2027-02-01').length, 0);
eq('family events survive', selEvents.all(kin).length, 1);
eq('family entries survive', selEntries.all(kin, 'weekday').length, 1);
eq('family habits survive', selHabits.all(kin).length, 1);
eq('family subscriptions survive', countSubs.get(kin).n, 2);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
