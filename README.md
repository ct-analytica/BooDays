# BOO DAYS

A pixel-art day planner — clock, pomodoro, weekday/weekend schedule, habit
tracker, moon phase — that you **self-host** and install to your phone's home
screen as a PWA, instead of shipping it through an app store.

Reminders are sent **by the server**, not the phone, so they arrive even if the
app has never been opened. No Apple Developer account, no app store, no inbound
ports. Accounts are per-user, so a household can share one instance and each
keep their own schedule.

> Originally built as an Expo app. Expo is now only a build-time bundler —
> nothing Expo-related runs on the server.

## How reminders work

```
phone ──(VPN or LAN)──> reverse proxy :443 ──> boodays container :8080
  ^                                              ├── static web build (dist/)
  │                                              ├── /api/*  auth + data
  └──APNs──  push service  <────outbound─────    └── scheduler: 60s → due pushes
```

The container must be running at reminder time. The phone does *not* need your
VPN to receive a reminder — push goes via the OS push service over any internet
connection — only to open the app.

**iOS needs:** 16.4+, HTTPS with a certificate the phone already trusts, and the
app **added to the home screen** (push is unavailable in a plain Safari tab).
See [DEPLOY.md](DEPLOY.md).

## Layout

| Path | What |
|---|---|
| `App.tsx`, `components/`, `context/` | the React Native UI, rendered on web via react-native-web |
| `shared/time.js` | day/time math used by **both** the client and the scheduler |
| `server/` | Express + SQLite API, auth, and the reminder scheduler |
| `server/schema.sql` | database schema, loaded by the server and the tests alike |
| `public/` | PWA manifest and service worker, copied verbatim into `dist/` |
| `Dockerfile`, `compose.yaml` | the container |
| `DEPLOY.md` | **start here to deploy** |

`shared/time.js` is deliberately one module for both sides. The server decides
when a reminder fires from the account's timezone; if the UI computed "today" or
"is it the weekend" in a different zone, the schedule you see wouldn't be the
schedule that fires.

## Tests

No dependencies needed — they run on plain Node 22+.

```bash
npm test
```

- `shared/time.test.mjs` — timezone correctness across zones, day boundaries,
  DST, midnight, and free-text time parsing
- `server/password.test.mjs` — scrypt hashing round-trip
- `server/isolation.test.mjs` — per-user data isolation and reminder dedupe,
  run against the real `schema.sql`

Plus a smoke test against a **running** instance. It creates two throwaway
accounts, so point it at a scratch instance:

```bash
BASE=http://localhost:8080 SIGNUP_CODE=localtest ./server/smoke.sh
```

## Local development

```bash
npm install
npm run icons        # generate PWA icons into public/
npm run web          # Expo dev server, UI only

# full stack, the way it runs in production:
cp .env.example .env
docker compose up --build
```

Push notifications need VAPID keys in `.env` — see `.env.example`. Without them
the app runs fine and the scheduler simply stays off.

## Known limitations

- An entry at **02:00–02:59 on a spring-forward date** can't fire in zones that
  observe DST; that hour doesn't exist.
- iOS web push uses the **default notification sound**; custom sounds aren't
  available to web apps.
- Delivery is best-effort — the push service may coalesce by a few seconds.

## Origin

> The first time I've let an AI model build something from the ground up with a
> generalized idea. Is it slop? oh yeah. Is it cute tho? Also yeah.

It has since grown a server, accounts, and push notifications, but the pixel
ghosts are unchanged.

## License

[MIT](LICENSE).
