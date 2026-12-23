# BOO DAYS

A pixel-art day planner — clock, pomodoro, weekday/weekend schedule, habit
tracker, moon phase, and a calendar that knows the witchy holidays — that you **self-host** and install to your phone's home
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

## The calendar

Tap a day to add events, with an optional time and reminder, or put a pixel-art
sticker on it. One sticker per day.

The eight sabbats of the Wheel of the Year are marked in gold, using Northern
Hemisphere dates. Yule, Ostara, Litha and Mabon are the solstices and equinoxes,
so they are worked out each year for the account's timezone. The other four are
fixed: Imbolc on February 1, Beltane on May 1, Lughnasadh on August 1 and Samhain
on October 31.

Calendar reminders use the same push setup as the schedule. An all-day event has
no time to count back from, so its reminder arrives at 09:00.

## Layout

| Path | What |
|---|---|
| `App.tsx`, `components/`, `context/` | the React Native UI, rendered on web via react-native-web |
| `shared/time.js` | day/time math used by **both** the client and the scheduler |
| `shared/calendar.js`, `shared/sabbats.js` | calendar dates, reminder timing, and the Wheel of the Year |
| `shared/stickers.js` | the sticker art, and the list of ids the server accepts |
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
- `shared/sabbats.test.mjs` — solstices and equinoxes against published times, in
  several timezones
- `shared/calendar.test.mjs` — month layout, and when each reminder is due
- `shared/stickers.test.mjs` — every sticker is a full 16x16 grid in palette colours
- `shared/spriteMath.test.mjs` — sprite frame geometry, and when a sprite is
  allowed to animate (reduced motion, hidden page, failed sheet)
- `server/password.test.mjs` — scrypt hashing round-trip
- `server/isolation.test.mjs` — per-user data isolation and reminder dedupe,
  run against the real `schema.sql`
- `server/palette.test.mjs` — every palette slot exists and clears WCAG AA
  contrast against the backgrounds it is actually drawn on
- `server/sheets.test.mjs` — each sprite sheet's declared grid against the real
  PNG, that no declared frame is a blank cell, and that every sheet that ships
  is credited in `public/sprites/CREDITS.md`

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

## Credits

Most of the calendar stickers are original to this project and are drawn in code,
in `shared/stickers.js`, so they are covered by the MIT license.

The rest of the pixel art is not mine. Every sheet in `public/sprites/` comes from a freely
licensed itch.io pack, and each one is credited to its author with a link to the
source in [public/sprites/CREDITS.md](public/sprites/CREDITS.md):

- **karsiori** — [FREE Pixel Art Lantern Pack](https://karsiori.itch.io/free-pixel-art-lantern-pack) (CC0)
- **PidrouDays** — [The Forest Series](https://pidroudays.itch.io) animal and character packs
- **zzfadi** — [Tiny Foes – Free Sample](https://zzfadi.itch.io/tiny-foes-free-sample)

Typefaces are [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P)
and [Pixelify Sans](https://fonts.google.com/specimen/Pixelify+Sans), both under
the SIL Open Font License.

## License

[MIT](LICENSE) — **for the code**.

The art is not MIT. The sprite sheets in `public/sprites/` are third-party work
under their authors' own terms, and most of those terms ask that the art not be
redistributed on its own. If you fork this, the code is yours to do as you like
with; for the sprites, go to the authors' pages linked above and take them on
the authors' terms. `public/sprites/CREDITS.md` has the detail, including how to
strip the non-CC0 art out of version control if you would rather not carry it.
