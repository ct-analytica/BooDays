import express from 'express';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { attachUser, register, login, logout, me } from './auth.js';
import { router as apiRouter } from './routes.js';
import { startScheduler } from './scheduler.js';
import { pushConfigured } from './push.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = process.env.DIST_DIR || join(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 8080);

const app = express();

// The reverse proxy terminates TLS and forwards over plain HTTP, so trust its headers.
app.set('trust proxy', true);
app.disable('x-powered-by');

app.use(express.json({ limit: '1mb' }));
app.use(attachUser);

// ─── api ─────────────────────────────────────────────────────────────────────

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, push: pushConfigured, uptime: Math.round(process.uptime()) });
});

app.post('/api/auth/register', register);
app.post('/api/auth/login', login);
app.post('/api/auth/logout', logout);
app.get('/api/auth/me', me);

app.use('/api', apiRouter);

app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));

// ─── static web build ────────────────────────────────────────────────────────

/**
 * Expo generates its own index.html and there is no supported hook to add tags
 * to it for a non-Router app, so the PWA head is injected here at boot instead.
 * This keeps the manifest link, iOS meta tags and service-worker registration
 * entirely under our control and immune to template changes across SDK bumps.
 */
const PWA_HEAD = `
    <link rel="manifest" href="/manifest.json" />
    <meta name="theme-color" content="#1a0a2e" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="BOO DAYS" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="icon" href="/icon-192.png" />
    <style>
      /* Pixel art must scale with hard edges. Set on the root because
         image-rendering inherits, and react-native-web paints <Image> as a DIV
         with background-image, so a rule targeting the img selector hits only
         the hidden accessibility element and sprites stay bilinear-smoothed.
         crisp-edges first as fallback, pixelated last so it wins. */
      html { image-rendering: crisp-edges; image-rendering: pixelated; }
    </style>
    <script>
      if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
          navigator.serviceWorker.register('/sw.js').catch(function (err) {
            console.warn('[boodays] service worker registration failed:', err);
          });
        });
      }
    </script>
`;

const buildHtml = () => {
  const indexPath = join(DIST, 'index.html');
  if (!existsSync(indexPath)) {
    console.warn(`[server] no web build at ${indexPath} — serving a placeholder`);
    return '<!doctype html><title>BOO DAYS</title><p>Web build missing. Run: npx expo export -p web';
  }

  let html = readFileSync(indexPath, 'utf8');

  // viewport-fit=cover lets the layout reach under the notch in standalone mode.
  if (/<meta[^>]+name=["']viewport["'][^>]*>/i.test(html)) {
    html = html.replace(
      /<meta[^>]+name=["']viewport["'][^>]*>/i,
      '<meta name="viewport" content="width=device-width,initial-scale=1,shrink-to-fit=no,viewport-fit=cover" />'
    );
  }

  return html.includes('</head>')
    ? html.replace('</head>', `${PWA_HEAD}  </head>`)
    : PWA_HEAD + html;
};

const INDEX_HTML = buildHtml();

app.use(
  express.static(DIST, {
    index: false,
    setHeaders: (res, filePath) => {
      // The service worker must never be cached, or clients get stuck on an old
      // push handler. Hashed Metro bundles are safe to cache hard.
      if (filePath.endsWith('sw.js')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      } else if (filePath.includes('/sprites/')) {
        // Sprite sheets keep stable filenames, so `immutable` would pin the
        // first version an installed PWA ever saw and redrawn art would never
        // reach the device. Revalidate instead.
        res.setHeader('Cache-Control', 'no-cache');
      } else if (/\.(js|css|png|jpg|svg|woff2?|ttf)$/.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  })
);

/**
 * SPA fallback — this app has no server-side routes, so everything else is the
 * shell. Asset-shaped paths are excluded deliberately: without this, a request
 * for a bundle that no longer exists returns index.html with a 200, and the
 * browser tries to execute HTML as JavaScript. That is precisely what a client
 * holding a stale service-worker cache asks for after a redeploy, and it fails
 * silently. A 404 makes it loud.
 *
 * Deliberately an allowlist of real asset extensions, not "the path has a dot
 * in it": a username route like /u/boo.hag would otherwise 404 instead of
 * reaching the app.
 */
const ASSET_LIKE =
  /\.(js|mjs|cjs|css|map|png|jpe?g|gif|svg|webp|avif|ico|json|webmanifest|txt|md|xml|wasm|woff2?|ttf|otf|eot|mp3|wav)$/i;

app.get('*', (req, res) => {
  if (ASSET_LIKE.test(req.path)) {
    return res.status(404).type('txt').send('Not found');
  }
  res.setHeader('Cache-Control', 'no-cache');
  res.type('html').send(INDEX_HTML);
});

// ─── boot ────────────────────────────────────────────────────────────────────

const server = app.listen(PORT, () => {
  console.log(`[server] BOO DAYS listening on :${PORT}`);
  console.log(`[server] serving web build from ${DIST}`);
  if (!process.env.SIGNUP_CODE) {
    console.warn('[server] SIGNUP_CODE is not set — new accounts cannot be created.');
  }
  startScheduler();
});

const shutdown = (signal) => () => {
  console.log(`[server] ${signal} received, shutting down`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
};

process.on('SIGTERM', shutdown('SIGTERM'));
process.on('SIGINT', shutdown('SIGINT'));
