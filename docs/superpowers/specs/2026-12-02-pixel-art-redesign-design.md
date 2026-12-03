# BOO DAYS — 16-bit pixel-art redesign

Date: 2026-12-02
Status: ready for approval (reviewer pass complete)

## Intent

Rebuild the visual layer of BOO DAYS as a cohesive 16-bit pixel-art interface,
keeping every existing feature intact. The functionality is settled and in daily
use; this is purely about the app looking like the thing Boo pictured.

**Why now.** The app reached a stable, deployed, CI-guarded state. The current
look — flat cards with 3px borders and a few hand-coded 8x10 sprites — works but
reads as "programmer art with a pixel font". Boo has a library of real sprite
sheets and a palette direction, and wants the interface to match the whimsical,
witchy, nature feel he has in mind.

## Goals

- Every current feature survives untouched: clock, moon phase, day progress,
  pomodoro, weekday/weekend schedule, habit pool + focus selection + history,
  accounts, and server-sent reminders.
- One cohesive palette and one pixel grid across the whole interface.
- Boo's sprite sheets render and animate.
- Still legible as a *planner* — something glanceable at 05:30, not a game menu.

## Non-goals

- No change to the server, API, scheduler, or reminder behaviour, beyond the
  palette removal described below.
- No new planner features. The moon-precision improvement is the one exception,
  and only because it falls directly out of an asset.
- No native/iOS build work. This remains a self-hosted web PWA.
- **App icon, splash and manifest colours are out of scope.** Boo likes the
  current ghost icon. `generate-icon.js` and `public/manifest.json` are untouched,
  which means the icon keeps the old purple while the app itself does not. This
  is a deliberate, accepted inconsistency.

## Anti-goals

Things that would make this a failure even if it technically shipped:

- **Motion everywhere.** This is looked at every morning, often half-awake. If
  the whole screen shimmers it becomes tiring and harder to read, not charmier.
- **Mixed pixel scales.** Sprites at different native resolutions sitting
  together reads as muddy clipart rather than one world. This is the single
  most likely way to make it look worse than it does today.
- **Losing glanceability.** If the time, the next event, or today's habits take
  longer to find than they do now, the redesign failed.
- **Art that can't resize.** Panels must survive arbitrary content length.

## Constraints

- Web only, rendered through react-native-web. Components are React Native
  primitives (`View`, `Text`, `Image`), not DOM elements.
- `public/` is copied verbatim into `dist/` by `expo export`, so assets placed
  there get stable, unhashed URLs. Avoid `public/assets/` (reserved by Metro).
- Global CSS can be injected through `PWA_HEAD` in `server/index.js`, which
  already patches the Expo-generated `index.html` at boot.
- react-native-web maps the `dataSet` prop to `data-*` attributes, which is the
  supported way to target a component from injected CSS.
- Expo SDK 56 is pinned. Do not introduce anything requiring an SDK bump.
- The runtime image ships only `server/`, `shared/` and `dist/`. Assets must
  reach `dist/` via `public/`.
- **The repository is public under MIT.** Every bundled asset must carry a
  licence permitting redistribution and downstream reuse. This rules out
  demo/trial, non-commercial and share-alike licensed fonts and art.

## Approaches considered

**A — Extend the existing code-drawn sprite system.** `PixelSprites.tsx` already
renders sprites from a 2D array of colour strings into SVG rects. Add frame
arrays for animation and map colours through the palette.
*Rejected:* cannot use Boo's sprite sheets at all, and hand-authoring a detailed
32x32 sprite as a code array is impractical. Caps detail at roughly today's
8x10 ghost.

**B — Everything becomes sprite sheets.** One `<Sprite>` component, all art as
PNG sheets.
*Rejected:* UI chrome breaks. A card border must stretch to whatever width its
content needs, and a fixed-size image smears its corners when stretched.

**C — Sprite sheets for characters, drawn chrome for panels.** *Chosen.*
Characters, creatures and decoration come from Boo's sheets. Cards, borders,
progress bars and pomodoro blocks stay as styled `View`s so they resize cleanly.
*Trade-off:* two systems to understand instead of one. Accepted because this
interface is mostly panels that resize, and those are exactly what B cannot do.

## Decisions

### Pixel grid

**Base unit: 32px.** Boo's sheets cluster at 13–43px native; 32 sits at the
centre and divides the moon's 64px cells evenly. Every sprite is displayed at an
integer multiple of its native size, never a fractional one.

`image-rendering: pixelated` is applied globally via `PWA_HEAD`, so scaling keeps
hard edges instead of blurring.

### Palette

The MYSTIC/OCTOBER toggle is **removed**. One palette, drawn mostly from Boo's
16-colour set (Palette B) with the darkest values borrowed from his 64-colour
ramp set (Palette A), since B has no true near-black for backgrounds.

The existing `ColorScheme` keeps its 17 slot names so no component has to change
its style references:

| Slot | Colour | Source | Role |
|---|---|---|---|
| `bg` | `#24222E` | A | page background, near-black plum |
| `bgCard` | `#352B40` | B | panel fill |
| `bgCardLight` | `#4B4659` | A | inset fill, inputs |
| `border` | `#653D48` | B | panel border |
| `borderAccent` | `#CC925E` | B | warm highlight border |
| `text` | `#F0E9C9` | B | body text, warm cream |
| `textMuted` | `#C2B5A9` | B | secondary text |
| `white` | `#FCECD1` | A | brightest text |
| `gold` | `#DACB80` | B | accents, time |
| `teal` | `#76C379` | B | success, completion |
| `tealDark` | `#508D76` | B | deeper green |
| `pink` | `#BE7979` | B | warnings, delete |
| `pinkLight` | `#D8B1A1` | B | soft accent |
| `purple` | `#535C89` | B | primary action |
| `purpleLight` | `#7B99C8` | B | hover/active |
| `purplePale` | `#99D4E6` | B | pale sky accent |
| `black` | `#16002A` | A | shadows, text shadow |

Palette A's seven shading ramps are retained in `constants/palette.ts` as a
reference for any new sprite work, not as UI slots.

**Ripple from removing the toggle.** This is not cosmetic-only; it touches:
`App.tsx` (the toggle control disappears), `constants/theme.ts`,
`context/ThemeContext.tsx`, `utils/api.ts`, `server/routes.js`
(`GET/PUT /api/settings`), `server/db.js`, and the `settings` table in
`server/schema.sql`. All of it is deletion. The `settings` table is kept (it will
hold future per-user preferences) but loses its `palette` column.

### Sprite rendering

A new `components/Sprite.tsx`:

- A `View` with `overflow: hidden` sized to one cell, containing an `Image` of
  the full sheet offset by `-frame * cellWidth`.
- Frame stepping via `setInterval` + state. Chosen over CSS `steps()` because it
  stays inside the React Native primitives the rest of the app uses, needs no
  `dataSet`/CSS bridge, and the frame counts here are small.
- Props: `sheet`, `cellWidth`, `cellHeight`, `frames`, `fps`, `scale`,
  `playing`, `frameIndex` (for externally-driven sprites like the moon).
- Honours `prefers-reduced-motion` by holding frame 0.

Sheets live in `public/sprites/` and are referenced by stable URL.

### Asset inventory

Confirmed by analysis of the supplied sheets:

| Sheet | Cell | Grid | Frames | Note |
|---|---|---|---|---|
| moon | 64x64 | 8x4 | 32 | one lunar cycle |
| flame | 32x46 | 13x1 | 13 | |
| smoke | 33x106 | 14x1 | 14 | |
| ghosts | 13x15 | 4x4 | 16 | |
| slimes | 21x19 | 3x3 | 9 | |
| scarecrow | 17x46 | 5x2 | 10 | |
| pumpkin (small) | 17x23 | 4x1 | 4 | |
| critters A | 14x6 | 6x1 | 6 | |
| critters B | 14x8 | 4x1 | 4 | |
| lantern red | 32x51 | 7x5 | 35 | row 6 partial, skip |
| lantern paper | 39x53 | 7x5 | 35 | row 6 partial, skip |
| lantern house | 43x39 | 7x5 | 35 | row 6 partial, skip |

The three lantern sheets resisted both GCD and period detection because their
**sixth row is partial (3 sprites, not 7) and offset by 2-4px**. Any method
assuming even division across the full canvas height is poisoned by that row.
Measuring the gaps between rows instead gives an exact, uniform stride for rows
1-5. Use the first five rows only: 35 frames each, uniform stride. Ignore row 6.

### Moon

**A correction.** An earlier draft claimed the 32-frame moon sheet represented a
lunar cycle and could replace the 8-phase calculation. That was wrong. Analysis
of the sheet shows every frame is 100% lit (lit-fraction spread 0.00); mean
luminance drifts 165 -> 192 -> 164. It is a glow/rotation idle of a *full* moon,
not a phase sequence. Driving phase from it would show a full moon every night.

The existing `MoonPhase.tsx` builds all 8 phases procedurally as 8x8 pixel art
coloured from the theme. It is correct, it already recolours with the palette,
and it stays as the authority for phase. `utils/dateUtils.ts` is unchanged.

The 32-frame sheet is used as a decorative full-moon flourish in a position
where it cannot be mistaken for the phase indicator.

### Typography

Two faces, both SIL Open Font License so they can be bundled and redistributed:

- **Press Start 2P** (already present) for display: the BOO DAYS title, section
  labels, the clock. It is the app's identity.
- **Pixelify Sans** (`@expo-google-fonts/pixelify-sans`) for body and UI text.

Press Start 2P has no lowercase and no hinting, so at the current `fontSize` of
5-7 it is near-illegible and forces everything into capitals. That works against
the "glanceable at 05:30" goal. Pixelify Sans has real lowercase and stays
readable small, while keeping the whimsical feel.

**Body type scale lifts from 5-7px to roughly 10-13px.** Display sizes are
unchanged. Every `fontSize` and `letterSpacing` in the nine components is
re-checked, and each surface re-verified at 375px width.

**Rejected fonts.** Boo supplied CodeBang, CS Arcel Mono, Jollybe and Matrix
Code NFI. All are licensed Demo or Freeware/Non-Commercial and cannot be bundled
into a public MIT repository without granting rights we do not hold. Recorded
here so the question is not reopened. Pixelify Sans was chosen as the closest
licensed match to Jollybe's character.

### Motion policy

Driven by the anti-goal above:

- **Continuous, slow:** flame, lanterns (ambient, low fps).
- **Static stills:** any sheet may be used as a single frame rather than
  animated. Boo explicitly prefers this where motion would not add anything;
  several sheets are reference material rather than things that must move.
- **Externally driven, static per day:** moon.
- **On interaction or interval:** critters, ghosts, slimes — brief, occasional.
- **Never animated:** anything behind text, and anything in the schedule list.

### Section colour coding

Per-card border colours are **kept**, not unified. They are real wayfinding on a
long scroll, and losing them works against the glanceability anti-goal. Redrawn
from Palette B so they stay cohesive:

| Section | Border |
|---|---|
| TIME | `#7B99C8` |
| POMODORO | `#BE7979` |
| Schedule | `#76C379` |
| Habits | `#DACB80` |

**Slot inversion to fix.** The claim that "no component has to change its style
references" is syntactically true but misleading: `border` moves from bright
violet `#7c3aed` to dark maroon `#653D48`, and three places use it as a
*background* behind light text, where it would become nearly invisible against
`bgCard`. `Itinerary.tsx` `tabActive`, `bannerBtn` and `bannerBtnText` move to
`purple` `#535C89`. The builder re-checks every slot for the same class of
inversion rather than assuming the swap is one file.

### Panel chrome

Panels stay `View`s with hard borders in the new palette, gaining pixel-art
corner accents as small absolutely-positioned sprites. True 9-slice via CSS
`border-image` is available through `PWA_HEAD` + `dataSet` if the corner-accent
approach proves insufficient, but is not the starting point — it adds a CSS
bridge for something the simpler approach likely handles.

## Surfaces to rework

`App.tsx` (header, sprite row, control row — toggle removed, footer),
`LoginScreen.tsx`, `Clock.tsx`, `MoonPhase.tsx`, `DayProgress.tsx`,
`UpNext.tsx`, `PomodoroTimer.tsx`, `Itinerary.tsx`, `HabitTracker.tsx`.
`PixelSprites.tsx` is retained only if its ghost/cat/mushroom still earn a place
once the sheets are in; otherwise removed.

## What's left to the builder

- Exact placement and scale of each sprite per surface.
- Confirming the three lantern grids visually.
- Whether `PixelSprites.tsx` survives.
- Specific fps per ambient sprite, within the motion policy.
- Corner-accent treatment per panel type.

## Engineering decisions settled during review

These came out of a builder review of this document and are recorded so they are
not rediscovered mid-build.

- **Pixel scale.** An earlier draft asserted a 32px base unit, integer-only
  scaling, and no mixed scales — mutually impossible given sheets ranging 13-64px
  native. Resolved: **one uniform 2x scale** everywhere, so one source pixel is
  always two screen pixels. The 32px figure is layout rhythm, not a sprite size.
- **Asset cache-busting.** `server/index.js` serves `.png` with
  `Cache-Control: immutable, max-age=31536000`, and `public/sw.js` is cache-first
  for non-navigation GETs. Without intervention an installed PWA pins the first
  version of every sheet forever and art fixes never reach the device. Exclude
  `/sprites/` from the immutable header, and bump the service worker `CACHE`
  name whenever art changes.
- **Dev loop.** `PWA_HEAD` is injected by Express, which `npm run web` never
  goes through, so `image-rendering: pixelated` would be absent in the normal
  dev loop and every sprite would render blurred. Duplicate the rule somewhere
  Metro also serves it.
- **No database migration.** `server/db.js` runs `schema.sql` as
  `CREATE TABLE IF NOT EXISTS` on every boot and the project has no migration
  runner, so editing `schema.sql` cannot drop the live `palette` column. It is
  left in place and marked vestigial; the code stops reading and writing it.
  `GET/PUT /api/settings` both survive serving `tz`, because `public/sw.js`
  serves a cached shell and an offline client on an old bundle would otherwise
  PUT into a 404.
- **Smoke test stays at ~34 checks.** The three palette assertions in
  `server/smoke.sh` are currently the only coverage of per-account isolation on
  the `settings` table (`isolation.test.mjs` does not touch settings). They are
  rewritten against `tz` rather than deleted.
- **Lantern fallback.** Grids are now measured, but if any sheet proves
  non-uniform it ships as a static still rather than being hand-re-sliced.

## Verification

- All unit tests and the smoke test must still pass.
  (As built: 37 smoke checks and 152 unit assertions — see the plan's addendum.)
- `tsc --noEmit` clean.
- Container builds and boots; CI's three jobs green.
- Visual check of every surface at phone width and desktop width.
- Confirm no horizontal scroll at 375px.
