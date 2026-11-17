/* BOO DAYS service worker — push delivery and an offline app shell. */

const CACHE = 'boodays-v1';
const SHELL = '/';

// ─── lifecycle ───────────────────────────────────────────────────────────────

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(SHELL, { cache: 'reload' })))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// ─── push ────────────────────────────────────────────────────────────────────

/**
 * On Safari 18.4+ / iOS 18.4+ the server's Declarative Web Push payload is
 * rendered by the browser and this handler never runs. It stays as the fallback
 * for older iOS and for other browsers, and reads the same `notification`
 * object the declarative format uses.
 */
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { notification: { title: '👻 BOO DAYS', body: event.data?.text() ?? '' } };
  }

  const n = payload.notification ?? payload;
  const title = n.title || '👻 BOO DAYS';

  event.waitUntil(
    self.registration.showNotification(title, {
      body: n.body || '',
      tag: n.tag,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: n.navigate || '/' },
      renotify: Boolean(n.tag),
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      return self.clients.openWindow(target);
    })
  );
});

/**
 * Browsers rotate subscriptions on their own schedule. Tell the server about the
 * new one immediately; the app also re-subscribes on next open as a backstop.
 */
self.addEventListener('pushsubscriptionchange', (event) => {
  const sub = event.newSubscription;
  if (!sub) return;
  event.waitUntil(
    fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ subscription: sub }),
    }).catch(() => {})
  );
});

// ─── fetch: offline shell ────────────────────────────────────────────────────

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache the API: a stale schedule is worse than no schedule. The app
  // keeps its own last-known copy in localStorage for offline rendering.
  if (url.pathname.startsWith('/api/')) return;

  // Navigations: network first so a new build is picked up, cache as fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          caches.open(CACHE).then((c) => c.put(SHELL, res.clone()));
          return res;
        })
        .catch(() => caches.match(SHELL).then((hit) => hit ?? Response.error()))
    );
    return;
  }

  // Hashed bundles and icons: cache first, they never change in place.
  event.respondWith(
    caches.match(request).then((hit) => {
      if (hit) return hit;
      return fetch(request).then((res) => {
        if (res.ok && res.type === 'basic') {
          caches.open(CACHE).then((c) => c.put(request, res.clone()));
        }
        return res;
      });
    })
  );
});
