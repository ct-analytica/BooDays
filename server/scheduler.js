import { db, getSchedule, getEventsWithReminders } from './db.js';
import { listUsers, purgeExpiredSessions } from './auth.js';
import { sendToUser, pushConfigured } from './push.js';
import { localDate, localHHMM, normalizeHHMM } from '../shared/time.js';
import { addDays, reminderMoment, reminderText, MAX_REMIND_DAYS } from '../shared/calendar.js';

const q = {
  markFired: db.prepare(
    'INSERT OR IGNORE INTO fired (user_id, entry_id, date, time) VALUES (?, ?, ?, ?)'
  ),
  purgeFired: db.prepare('DELETE FROM fired WHERE date < ?'),
};

/**
 * Sends one reminder, at most once. INSERT OR IGNORE returns 0 changes if this
 * slot was already claimed, so a tick that overruns a minute or a container
 * restart mid-send can never double-send.
 */
const dispatch = async (user, { firedId, date, time, body, tag }) => {
  if (q.markFired.run(user.id, firedId, date, time).changes === 0) return false;

  const result = await sendToUser(user.id, { title: '👻 BOO DAYS', body, tag });
  console.log(
    `[scheduler] ${user.username} ${time} "${body}" → ` +
      `sent=${result.sent} failed=${result.failed} pruned=${result.pruned}`
  );
  return true;
};

/**
 * One pass over every user's schedule and calendar. Exported so a test can drive
 * it directly instead of waiting for a real minute boundary.
 */
export const runTick = async (now = new Date()) => {
  let dispatched = 0;

  for (const user of listUsers()) {
    const tz = user.tz || 'America/New_York';
    let today;
    let hhmm;
    try {
      today = localDate(tz, now);
      hhmm = localHHMM(tz, now);
    } catch (err) {
      console.warn(`[scheduler] skipping ${user.username}: bad tz "${tz}" (${err.message})`);
      continue;
    }

    const dayType = today.isWeekend ? 'weekend' : 'weekday';
    const entries = getSchedule(user.id)[dayType];

    for (const entry of entries) {
      const time = normalizeHHMM(entry.time);
      if (time !== hhmm) continue;

      const sent = await dispatch(user, {
        firedId: entry.id,
        date: today.date,
        time,
        body: `${entry.time} — ${entry.label}`,
        tag: `entry-${entry.id}-${today.date}`,
      });
      if (sent) dispatched += 1;
    }

    // Calendar events. The range covers the longest lead time on offer, so an
    // event with a "1 week before" reminder is already in view a week ahead.
    const events = getEventsWithReminders(user.id, today.date, addDays(today.date, MAX_REMIND_DAYS));

    for (const event of events) {
      const due = reminderMoment(event);
      if (due.date !== today.date || due.time !== hhmm) continue;

      const sent = await dispatch(user, {
        // Prefixed so an event can never share a slot with a schedule entry.
        firedId: `event:${event.id}`,
        date: today.date,
        time: hhmm,
        body: reminderText(event, today.date),
        tag: `event-${event.id}-${today.date}`,
      });
      if (sent) dispatched += 1;
    }
  }

  return dispatched;
};

/** Drops fired rows and dead sessions; cheap enough to run hourly. */
const housekeeping = () => {
  const cutoff = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
  q.purgeFired.run(cutoff);
  purgeExpiredSessions();
};

export const startScheduler = () => {
  if (!pushConfigured) {
    console.warn('[scheduler] not started: VAPID keys missing');
    return;
  }

  let hourCounter = 0;

  const loop = async () => {
    try {
      await runTick();
    } catch (err) {
      console.error('[scheduler] tick failed:', err);
    }
    if (++hourCounter % 60 === 0) {
      try {
        housekeeping();
      } catch (err) {
        console.error('[scheduler] housekeeping failed:', err);
      }
    }
    schedule();
  };

  // Re-align to the next wall-clock minute after every tick rather than using a
  // fixed 60s interval, so drift can't walk us off the minute over days of uptime.
  const schedule = () => {
    const delay = 60_000 - (Date.now() % 60_000);
    setTimeout(loop, delay + 250).unref?.();
  };

  console.log('[scheduler] started, aligning to the next minute');
  schedule();
};
