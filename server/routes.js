import { Router } from 'express';
import {
  getSchedule,
  setSchedule,
  getHabits,
  setHabits,
  getRecords,
  putRecord,
  getCalendar,
  countOtherEvents,
  putEvent,
  deleteEvent,
  putSticker,
  deleteSticker,
} from './db.js';
import { requireAuth } from './auth.js';
import {
  vapidPublicKey,
  pushConfigured,
  saveSubscription,
  deleteSubscription,
  countSubscriptions,
  sendToUser,
} from './push.js';
import { normalizeHHMM, localDate } from '../shared/time.js';
import { isValidDate, REMIND_OPTIONS } from '../shared/calendar.js';
import { getSticker } from '../shared/stickers.js';

const MAX_ENTRIES = 100;
const MAX_HABITS = 100;
const MAX_EVENTS = 5000;
const MAX_LABEL = 80;

/** Validates and canonicalises an Entry[] coming from the client. */
const cleanEntries = (raw) => {
  if (!Array.isArray(raw)) throw new Error('entries must be an array');
  if (raw.length > MAX_ENTRIES) throw new Error(`too many entries (max ${MAX_ENTRIES})`);

  const seen = new Set();
  return raw.map((e, i) => {
    const id = String(e?.id ?? '').trim();
    const time = normalizeHHMM(e?.time);
    const label = String(e?.label ?? '').trim();

    if (!id) throw new Error(`entry ${i}: missing id`);
    if (seen.has(id)) throw new Error(`entry ${i}: duplicate id "${id}"`);
    seen.add(id);
    if (!time) throw new Error(`entry ${i}: "${e?.time}" is not a valid HH:MM time`);
    if (!label) throw new Error(`entry ${i}: missing label`);

    return { id, time, label: label.slice(0, MAX_LABEL) };
  });
};

const cleanHabits = (raw) => {
  if (!Array.isArray(raw)) throw new Error('habits must be an array');
  if (raw.length > MAX_HABITS) throw new Error(`too many habits (max ${MAX_HABITS})`);

  const seen = new Set();
  return raw.map((h, i) => {
    const id = String(h?.id ?? '').trim();
    const name = String(h?.name ?? '').trim();
    if (!id) throw new Error(`habit ${i}: missing id`);
    if (seen.has(id)) throw new Error(`habit ${i}: duplicate id "${id}"`);
    seen.add(id);
    if (!name) throw new Error(`habit ${i}: missing name`);
    return { id, name: name.slice(0, MAX_LABEL) };
  });
};

const cleanRecord = (raw) => {
  const date = String(raw?.date ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('record.date must be YYYY-MM-DD');
  const ids = (v) => (Array.isArray(v) ? v.map(String) : []);
  return {
    date,
    selectedIds: ids(raw?.selectedIds),
    completedIds: ids(raw?.completedIds),
  };
};

/** Validates one calendar event. The id comes from the URL, not the body. */
const cleanEvent = (id, raw) => {
  if (!/^[\w-]{1,64}$/.test(id)) throw new Error('invalid event id');
  if (!isValidDate(raw?.date)) throw new Error(`"${raw?.date}" is not a valid YYYY-MM-DD date`);

  const title = String(raw?.title ?? '').trim();
  if (!title) throw new Error('missing title');

  let time = null;
  if (raw?.time !== null && raw?.time !== undefined && raw?.time !== '') {
    time = normalizeHHMM(raw.time);
    if (!time) throw new Error(`"${raw.time}" is not a valid HH:MM time`);
  }

  const remind = raw?.remind ?? null;
  if (remind !== null && !REMIND_OPTIONS.includes(remind)) {
    throw new Error(`remind must be null or one of ${REMIND_OPTIONS.join(', ')}`);
  }

  return { id, date: raw.date, time, title: title.slice(0, MAX_LABEL), remind };
};

export const router = Router();

router.use(requireAuth);

// ─── schedule ────────────────────────────────────────────────────────────────

router.get('/schedule', (req, res) => {
  res.json(getSchedule(req.user.id));
});

router.put('/schedule', (req, res) => {
  const { dayType, entries } = req.body ?? {};
  if (dayType !== 'weekday' && dayType !== 'weekend') {
    return res.status(400).json({ error: 'dayType must be "weekday" or "weekend"' });
  }
  try {
    setSchedule(req.user.id, dayType, cleanEntries(entries));
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  res.json(getSchedule(req.user.id));
});

// ─── habits ──────────────────────────────────────────────────────────────────

router.get('/habits', (req, res) => {
  res.json({
    habits: getHabits(req.user.id),
    records: getRecords(req.user.id),
    today: localDate(req.user.tz).date,
  });
});

router.put('/habits', (req, res) => {
  try {
    setHabits(req.user.id, cleanHabits(req.body?.habits));
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  res.json({ habits: getHabits(req.user.id) });
});

router.put('/records', (req, res) => {
  try {
    putRecord(req.user.id, cleanRecord(req.body?.record));
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  res.json({ records: getRecords(req.user.id) });
});

// ─── calendar ────────────────────────────────────────────────────────────────

router.get('/calendar', (req, res) => {
  res.json(getCalendar(req.user.id));
});

router.put('/calendar/events/:id', (req, res) => {
  let event;
  try {
    event = cleanEvent(req.params.id, req.body?.event);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  if (countOtherEvents(req.user.id, event.id) >= MAX_EVENTS) {
    return res.status(400).json({ error: `too many events (max ${MAX_EVENTS})` });
  }
  putEvent(req.user.id, event);
  res.json({ event });
});

router.delete('/calendar/events/:id', (req, res) => {
  deleteEvent(req.user.id, req.params.id);
  res.json({ ok: true });
});

/** Sets the day's sticker. `sticker: null` peels it off. */
router.put('/calendar/stickers/:date', (req, res) => {
  const { date } = req.params;
  const sticker = req.body?.sticker;
  if (!isValidDate(date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });

  if (sticker === null) {
    deleteSticker(req.user.id, date);
  } else if (typeof sticker === 'string' && getSticker(sticker)) {
    putSticker(req.user.id, date, sticker);
  } else {
    return res.status(400).json({ error: 'unknown sticker' });
  }
  res.json({ date, sticker });
});

// ─── settings ────────────────────────────────────────────────────────────────

router.get('/settings', (req, res) => {
  res.json({ tz: req.user.tz });
});

/**
 * Kept deliberately, and deliberately tolerant.
 *
 * The theme toggle is gone, so there is nothing here to set. But public/sw.js
 * serves a cached app shell, so a phone that has not reloaded since the
 * redesign will still PUT { palette: 'october' } from the old bundle. Deleting
 * this route would turn that into a 404 in the user's face. It accepts any
 * body, stores nothing, and returns the current settings.
 */
router.put('/settings', (req, res) => {
  res.json({ tz: req.user.tz });
});

// ─── push ────────────────────────────────────────────────────────────────────

router.get('/push/key', (_req, res) => {
  res.json({ key: vapidPublicKey, configured: pushConfigured });
});

router.get('/push/status', (req, res) => {
  res.json({ configured: pushConfigured, devices: countSubscriptions(req.user.id) });
});

router.post('/push/subscribe', (req, res) => {
  const sub = req.body?.subscription;
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
    return res.status(400).json({ error: 'malformed subscription' });
  }
  saveSubscription(req.user.id, sub, req.headers['user-agent']);
  res.status(201).json({ devices: countSubscriptions(req.user.id) });
});

router.delete('/push/subscribe', (req, res) => {
  const endpoint = req.body?.endpoint;
  if (typeof endpoint !== 'string') {
    return res.status(400).json({ error: 'endpoint required' });
  }
  deleteSubscription(endpoint);
  res.json({ devices: countSubscriptions(req.user.id) });
});

router.post('/push/test', async (req, res) => {
  if (!pushConfigured) return res.status(503).json({ error: 'push_not_configured' });
  if (countSubscriptions(req.user.id) === 0) {
    return res.status(409).json({ error: 'no_subscriptions' });
  }
  const result = await sendToUser(req.user.id, {
    title: '👻 BOO DAYS',
    body: 'Reminders are working. ( ˶ˆ꒳ˆ˵ )',
    tag: `test-${Date.now()}`,
  });
  res.json(result);
});
