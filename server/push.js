import webpush from 'web-push';
import { db } from './db.js';

const PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY;
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
const SUBJECT = process.env.VAPID_SUBJECT || 'mailto:admin@example.com';
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');

export const pushConfigured = Boolean(PUBLIC_KEY && PRIVATE_KEY);

if (pushConfigured) {
  webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY);
} else {
  console.warn(
    '[push] VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY are not set — reminders will not be sent.\n' +
      '[push] Generate a pair with: npx web-push generate-vapid-keys'
  );
}

export const vapidPublicKey = PUBLIC_KEY ?? null;

const q = {
  upsert: db.prepare(`
    INSERT INTO push_subscriptions
      (user_id, endpoint, p256dh, auth, user_agent, created_at, last_seen)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (endpoint) DO UPDATE SET
      user_id    = excluded.user_id,
      p256dh     = excluded.p256dh,
      auth       = excluded.auth,
      user_agent = excluded.user_agent,
      last_seen  = excluded.last_seen
  `),
  byUser: db.prepare('SELECT * FROM push_subscriptions WHERE user_id = ?'),
  deleteByEndpoint: db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?'),
  countByUser: db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?'),
};

export const saveSubscription = (userId, sub, userAgent) => {
  const now = new Date().toISOString();
  q.upsert.run(userId, sub.endpoint, sub.keys.p256dh, sub.keys.auth, userAgent ?? null, now, now);
};

export const deleteSubscription = (endpoint) => q.deleteByEndpoint.run(endpoint);

export const countSubscriptions = (userId) => q.countByUser.get(userId).n;

/**
 * Declarative Web Push payload. Safari 18.4+ (iOS 18.4+) renders this without
 * waking the service worker, which is materially more reliable on iOS; older
 * browsers fall through to the `push` handler in public/sw.js, which reads the
 * same `notification` object.
 */
const buildPayload = ({ title, body, tag }) =>
  JSON.stringify({
    web_push: 8030,
    notification: {
      title,
      body,
      navigate: PUBLIC_URL || '/',
      tag,
    },
  });

/** Sends to every device registered for a user. Prunes dead subscriptions. */
export const sendToUser = async (userId, message) => {
  if (!pushConfigured) return { sent: 0, failed: 0, pruned: 0 };

  const subs = q.byUser.all(userId);
  const payload = buildPayload(message);
  let sent = 0;
  let failed = 0;
  let pruned = 0;

  await Promise.all(
    subs.map(async (row) => {
      const subscription = {
        endpoint: row.endpoint,
        keys: { p256dh: row.p256dh, auth: row.auth },
      };
      try {
        await webpush.sendNotification(subscription, payload, {
          TTL: 600,
          urgency: 'high',
        });
        sent += 1;
      } catch (err) {
        // 404/410 mean the browser threw the subscription away; anything else is
        // transient and the next tick can retry.
        if (err.statusCode === 404 || err.statusCode === 410) {
          q.deleteByEndpoint.run(row.endpoint);
          pruned += 1;
        } else {
          failed += 1;
          console.warn(`[push] send failed (${err.statusCode ?? '?'}): ${err.body ?? err.message}`);
        }
      }
    })
  );

  return { sent, failed, pruned };
};
