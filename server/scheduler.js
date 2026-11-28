import { db, getSchedule } from './db.js';
import { listUsers, purgeExpiredSessions } from './auth.js';
import { sendToUser, pushConfigured } from './push.js';
import { localDate, localHHMM, normalizeHHMM } from '../shared/time.js';

const q = {
  markFired: db.prepare(
    'INSERT OR IGNORE INTO fired (user_id, entry_id, date, time) VALUES (?, ?, ?, ?)'
  ),
  purgeFired: db.prepare('DELETE FROM fired WHERE date < ?'),
};

/**
 * One pass over every user's schedule. Exported so a test can drive it directly
 * instead of waiting for a real minute boundary.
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

      // Claim the slot before sending. INSERT OR IGNORE returns 0 changes if this
      // entry already fired, which makes delivery at-most-once even if a tick
      // overruns a minute or the container restarts mid-send.
      const claim = q.markFired.run(user.id, entry.id, today.date, time);
      if (claim.changes === 0) continue;

      const result = await sendToUser(user.id, {
        title: '👻 BOO DAYS',
        body: `${entry.time} — ${entry.label}`,
        tag: `entry-${entry.id}-${today.date}`,
      });
      dispatched += 1;
      console.log(
        `[scheduler] ${user.username} ${time} "${entry.label}" → ` +
          `sent=${result.sent} failed=${result.failed} pruned=${result.pruned}`
      );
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
