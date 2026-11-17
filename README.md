The first time I've let an AI model build something from the ground up with a generalized idea. Is it slop? oh yeah. Is it cute tho? Also yeah. 

---

## What it is now

A pixel-art day planner — clock, pomodoro, weekday/weekend schedule, habit
tracker, moon phase — self-hosted as a PWA instead of shipped through the App
Store, with per-user accounts so the family can each keep their own.

Reminders are sent **by the server**, not the phone, so they arrive even when the
app has never been opened. No Apple Developer account involved.

## Layout

| Path | What |
|---|---|
| `App.tsx`, `components/`, `context/` | the React Native UI, rendered on web via react-native-web |
| `server/` | Express + SQLite API, auth, and the reminder scheduler |
| `server/schema.sql` | database schema (loaded by both the app and the tests) |
| `public/` | PWA manifest and service worker, copied verbatim into `dist/` |
| `Dockerfile`, `compose.yaml` | the container; Expo runs only at build time |
| `DEPLOY.md` | **start here to deploy** — homelab runbook |

## Tests

No dependencies needed; they run on plain Node 22+.

```bash
npm test
```

- `server/time.test.mjs` — EST day boundaries, midnight handling, DST, time parsing
- `server/password.test.mjs` — scrypt hashing round-trip
- `server/isolation.test.mjs` — per-user data isolation and reminder dedupe,
  against the real `schema.sql`

And against a **running** instance, as a post-deploy smoke test (creates two
throwaway accounts, so use a scratch instance):

```bash
BASE=http://localhost:8080 SIGNUP_CODE=localtest ./server/smoke.sh
```

## Local development

```bash
npm install
npm run icons        # generate PWA icons into public/
npm run web          # Expo dev server, UI only

# full stack, the way it runs in production:
docker compose up --build
```

The API expects a `.env` — see `.env.example`.
