import { Router } from 'express';
import {
  getSchedule,
  setSchedule,
  getHabits,
  setHabits,
  getRecords,
  putRecord,
  getSettings,
  setSettings,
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
import { normalizeHHMM, localDate } from './time.js';

const MAX_ENTRIES = 100;
const MAX_HABITS = 100;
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

// ─── settings ────────────────────────────────────────────────────────────────

router.get('/settings', (req, res) => {
  res.json({ ...getSettings(req.user.id), tz: req.user.tz });
});

router.put('/settings', (req, res) => {
  const { palette } = req.body ?? {};
  if (palette !== 'purple' && palette !== 'october') {
    return res.status(400).json({ error: 'palette must be "purple" or "october"' });
  }
  setSettings(req.user.id, palette);
  res.json(getSettings(req.user.id));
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

// ─── one-time import of pre-existing localStorage data ───────────────────────

router.post('/import', (req, res) => {
  const { weekday, weekend, habits, records, palette } = req.body ?? {};
  try {
    if (weekday) setSchedule(req.user.id, 'weekday', cleanEntries(weekday));
    if (weekend) setSchedule(req.user.id, 'weekend', cleanEntries(weekend));
    if (habits) setHabits(req.user.id, cleanHabits(habits));
    if (Array.isArray(records)) {
      records.forEach((r) => putRecord(req.user.id, cleanRecord(r)));
    }
    if (palette === 'purple' || palette === 'october') setSettings(req.user.id, palette);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  res.json({ ok: true, schedule: getSchedule(req.user.id), habits: getHabits(req.user.id) });
});
