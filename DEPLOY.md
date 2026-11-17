# BOO DAYS — self-hosting guide

Runs as a single Docker container that serves the web app, owns the data, and
pushes schedule reminders to your phone. No Apple Developer account, no app
store, no inbound ports.

Replace the placeholders below with your own values:

| Placeholder | Meaning |
|---|---|
| `<SERVER>` | host running Docker (e.g. a home server or VM) |
| `<APP_HOST>` | public hostname you'll reach it at, e.g. `boodays.example.com` |
| `<STACK_DIR>` | where the stack lives on the server, e.g. `/opt/stacks/boodays` |

## How it works

```
phone ──(VPN or LAN)──> reverse proxy :443 ──> boodays container :8080
  ^                                              ├── static web build (dist/)
  │                                              ├── /api/*  auth + data
  └──APNs──  push service  <────outbound─────    └── scheduler: 60s → due pushes
```

Two consequences worth internalising:

- **Reminders are sent by the container, not the phone.** `<SERVER>` must be
  running at reminder time, with outbound internet to reach the push service.
- **The phone does not need your VPN to _receive_ a reminder.** Push is delivered
  through the OS push service over any internet connection. The VPN/LAN is only
  needed to _open_ the app.

## Requirements

- **HTTPS with a certificate your phone already trusts.** This is the one hard
  requirement: iOS refuses to register a service worker otherwise, and without a
  service worker there is no push. A self-signed cert will not do. A reverse proxy
  with a Let's Encrypt wildcard, or something like Tailscale Serve, both work.
- **iOS 16.4+** on the phone.
- Docker with the Compose plugin on `<SERVER>`.

## 1. Build and run

```bash
git clone <your-repo-url> <STACK_DIR>
cd <STACK_DIR>
cp .env.example .env

# Generate the VAPID keypair once. Changing it later invalidates every
# device's subscription and everyone has to re-enable reminders.
docker run --rm node:22-slim npx -y web-push generate-vapid-keys
```

Fill in `.env`:

| Key | Value |
|---|---|
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | from the command above |
| `VAPID_SUBJECT` | `mailto:` your address |
| `PUBLIC_URL` | `https://<APP_HOST>` — the notification tap target, so it must be the real external URL |
| `SIGNUP_CODE` | any phrase; required to create accounts |

Then:

```bash
docker compose up -d --build
docker compose logs -f          # expect: listening on :8080, scheduler started
curl -s localhost:8080/api/health
```

`{"ok":true,"push":true,...}` means the VAPID keys were read. **If `push` is
`false`, the keys are missing or malformed and no reminders will ever send.**

The container only publishes port 8080; put your reverse proxy in front of it on
443. Don't expose 8080 to the internet.

## 2. Reverse proxy

Point `<APP_HOST>` at `http://localhost:8080` over HTTPS on 443.

**Do not put a proxy-level login in front of this app.** It has its own accounts,
and an extra auth layer breaks the PWA install, the manifest fetch and the push
subscription.

## 3. Install on the phone

Order matters — iOS only grants push to home-screen installs.

1. Safari → `https://<APP_HOST>`
2. Share → **Add to Home Screen**
3. **Open it from the new icon**, not from Safari
4. Create your account using `SIGNUP_CODE`
5. In TODAY'S PLAN, tap **ENABLE**, then Allow
6. Tap **TEST** — a notification should arrive within seconds

If the banner reads "Add BOO DAYS to your home screen first", you're still in a
Safari tab and step 3 was skipped.

## Additional accounts

Share `SIGNUP_CODE`; each person repeats step 3 on their own phone. Every account
gets its own schedule, habits, palette and devices, and the first account created
is the admin. To close signups, blank `SIGNUP_CODE` and `docker compose up -d` —
registration then returns 503 and existing logins are unaffected.

A push subscription belongs to a browser profile, so if two people share one
browser, reminders follow whoever logged in last.

## Verifying reminders without waiting for tomorrow

Add an entry one or two minutes ahead, then watch:

```bash
docker compose logs -f | grep scheduler
```

You should see a single `[scheduler] <user> HH:MM "label" → sent=1`, and
critically **no second line** on the following minute — the `fired` table makes
delivery at-most-once even across a restart.

There's also a post-deploy smoke test covering auth, per-account isolation,
validation and the PWA head (it creates throwaway accounts, so point it at a
scratch instance):

```bash
BASE=http://localhost:8080 SIGNUP_CODE=<your-code> ./server/smoke.sh
```

## Backups

Data lives in the named Docker volume `boodays_boodays-data` — deliberately not a
bind mount, because Docker creates a missing bind-mount directory as root while
the container runs as non-root `node`, which yields `SQLITE_CANTOPEN`.

**Stop the container before copying.** SQLite runs in WAL mode, so most recent
writes sit in `boodays.db-wal` rather than `boodays.db`; copying the `.db` alone
can lose almost everything. Stopping checkpoints the WAL cleanly:

```bash
docker compose stop
docker run --rm -v boodays_boodays-data:/data -v "$PWD":/out alpine \
  sh -c 'cp /data/boodays.db /out/boodays-$(date +%F).db'
docker compose start
```

Restore by putting the file back the same way while stopped.

## Updating

```bash
git pull && docker compose up -d --build
```

The service worker is served `no-cache`, so clients pick up a new build on next
open. VAPID keys and the database are untouched by a rebuild.

## Troubleshooting

| Symptom | Cause |
|---|---|
| `/api/health` shows `push:false` | VAPID keys missing or malformed in `.env` |
| ENABLE does nothing on iPhone | Opened from Safari rather than the home-screen icon |
| Service worker won't register | Certificate isn't trusted by the phone |
| Reminders stop after months | Subscription expired; opening the app re-subscribes silently |
| Nothing fires at the expected time | Check the container `TZ` matches the account, and the entry is `HH:MM` |
| `SQLITE_CANTOPEN` at startup | A bind mount was used instead of the named volume |
| `docker-credential-desktop not found` | Leftover Docker Desktop config — remove `credsStore` from `~/.docker/config.json` |

## Known limits

- An entry at **02:00–02:59 on a spring-forward date** cannot fire in timezones
  that observe DST — that hour does not exist.
- iOS web push uses the **default notification sound**; custom sounds aren't
  available to web apps.
- Delivery is best-effort; the push service may coalesce by a few seconds.
