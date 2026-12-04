# 16-bit Pixel-Art Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the visual layer of BOO DAYS as a cohesive 16-bit pixel-art interface, preserving every existing feature.

**Architecture:** One palette replaces the two-theme toggle, which is deleted across client, API and schema. Characters come from sprite sheets rendered by a new `Sprite` component over a shared frame-math module; panels stay resizable `View`s. Sheets ship in `public/sprites/`, which `expo export` copies to `dist/`.

**Tech Stack:** React Native + react-native-web, Expo SDK 56 (pinned), `@expo-google-fonts/press-start-2p` + `@expo-google-fonts/pixelify-sans`, Express + SQLite server, plain-Node test suites.

**Spec:** `docs/superpowers/specs/2026-12-02-pixel-art-redesign-design.md`

## Global Constraints

- Expo SDK 56 is pinned. Do not introduce anything requiring an SDK bump.
- Every bundled asset must permit redistribution (public MIT repo). Fonts: SIL OFL only.
- Uniform **2x** sprite scale: one source pixel is always two screen pixels.
- Body type `fontSize` 10-13; display sizes unchanged.
- No database migration runner exists. `schema.sql` is `CREATE TABLE IF NOT EXISTS`.
- `server/smoke.sh` must not lose coverage. (As built: 37 `ck` checks — the
  plan's arithmetic here was wrong; see the addendum.)
- Assets reach `dist/` only via `public/`. Never `public/assets/` (reserved by Metro).
- Existing suites must stay green: 74 unit tests, `tsc --noEmit`, `smoke.sh`.

## Review Focus

Failure modes the spec implies that no task's happy path exercises. Each has a test added to the owning task.

1. An offline client running the old cached bundle `PUT`s `/api/settings` with a `palette` field. `public/sw.js` serves a stale shell, so this will happen. Must not 500. (Task 1)
2. A sprite sheet fails to load or 404s. The `Sprite` component must render empty, not crash the screen. (Task 3)
3. `prefers-reduced-motion: reduce` must hold frame 0 rather than animating. (Task 3)
4. Lifted body type must not overflow or cause horizontal scroll at 375px. (Task 2)
5. Any palette slot used as a *background* must contrast with the text drawn on it — the `border` slot inverts from bright violet to dark maroon. (Task 1)

---

## File Structure

| File | Responsibility |
|---|---|
| `constants/theme.ts` | modify — single `COLORS`, drop `PaletteName`/`PALETTE_LABELS`/`OCTOBER_COLORS` |
| `constants/palette.ts` | create — Palette A ramps, reference only |
| `context/ThemeContext.tsx` | modify — serve one palette, no toggle |
| `shared/spriteMath.js` + `.d.ts` | create — pure frame geometry, testable in Node |
| `shared/spriteMath.test.mjs` | create — frame math suite |
| `constants/sprites.ts` | create — sheet manifest |
| `server/sheets.test.mjs` | create — manifest vs real PNG integrity |
| `components/Sprite.tsx` | create — sheet renderer |
| `public/sprites/*.png` | create — processed sheets |
| `App.tsx` + 8 components | modify — fonts, scale, sprites, section borders |
| `server/{index.js,routes.js,db.js,schema.sql,smoke.sh}` | modify — caching, palette removal |

---

## Task 1: Single palette, toggle removed end to end

**Files:**
- Modify: `constants/theme.ts`, `context/ThemeContext.tsx`, `App.tsx`, `utils/api.ts`,
  `server/routes.js`, `server/db.js`, `server/schema.sql`, `server/smoke.sh`
- Create: `constants/palette.ts`, `server/palette.test.mjs`

**Interfaces:**
- Produces: `COLORS: ColorScheme` (default export shape unchanged, 17 slots) from `constants/theme.ts`;
  `useTheme(): { colors: ColorScheme }` — no `palette`, no `togglePalette`.
- Produces: `RAMPS: Record<string, string[]>` from `constants/palette.ts`.

- [ ] **Step 1: Write the failing palette test**

`server/palette.test.mjs`, plain Node, no deps. Parse `constants/theme.ts` with a regex for `slot: '#rrggbb'`.

```js
// assertions
'all 17 slots present'            -> slots.length === 17
'every value is 6-digit hex'      -> /^#[0-9a-f]{6}$/i on each
'bg differs from bgCard'          -> COLORS.bg !== COLORS.bgCard
// Review Focus 5: slots used as BACKGROUNDS must contrast with their text
'border vs white  >= 4.5:1'       -> contrast(border, white)  >= 4.5
'purple vs white  >= 4.5:1'       -> contrast(purple, white)  >= 4.5
'bgCard vs text   >= 4.5:1'       -> contrast(bgCard, text)   >= 4.5
'bg vs text       >= 4.5:1'       -> contrast(bg, text)       >= 4.5
```

Implement WCAG relative-luminance contrast inline (~10 lines).

- [ ] **Step 2: Run it, confirm it fails**

Run: `node server/palette.test.mjs`
Expected: FAIL — two `ColorScheme` objects still exported, 17-slot assertion ambiguous.

- [ ] **Step 3: Replace the palette**

In `constants/theme.ts`: delete `OCTOBER_COLORS`, `PaletteName`, `PALETTE_LABELS`. Export one `COLORS: ColorScheme` using the spec's Palette table verbatim. Keep `ColorScheme` and `PIXEL_FONT`.

Create `constants/palette.ts` exporting `RAMPS` — the spec's seven Palette A ramps, each `string[]` dark→light. Reference only; nothing imports it yet.

- [ ] **Step 4: Run the test, confirm it passes**

Run: `node server/palette.test.mjs` — Expected: PASS.
If a contrast assertion fails, adjust that slot within Palette B rather than weakening the threshold.

- [ ] **Step 5: Strip the toggle from the client**

`ThemeContext.tsx`: context value becomes `{ colors: COLORS }`; drop state, AsyncStorage, the settings fetch and `togglePalette`.
`App.tsx`: delete the palette button from `controlRow`, leaving username and SIGN OUT; delete `paletteBtnText` style.
`utils/api.ts`: drop `putSettings`; `getSettings` returns `{ tz }`.

Per Review Focus 5, re-point the three places using `border` as a background: `Itinerary.tsx` `tabActive`, `bannerBtn`, `bannerBtnText` → `colors.purple`.

- [ ] **Step 6: Strip it from the server, tolerantly**

`server/routes.js`: `PUT /api/settings` **stays** and accepts a body containing `palette`, ignoring it, returning 200 (Review Focus 1 — stale clients). `GET /api/settings` returns `{ tz }`.
`server/db.js`: `getSettings`/`setSettings` stop reading/writing `palette`; `seedDefaults` inserts a bare `user_id` settings row.
`server/schema.sql`: keep the `palette` column, add a comment marking it vestigial and explaining that no migration runner exists.

- [ ] **Step 7: Rewrite the three palette checks in `smoke.sh`**

Replace the october/purple assertions with equivalent per-account isolation coverage on `tz`, keeping the file at 34 `ck` calls (as built: 37):
```
ck "A tz is set"                -> /api/settings .tz == "America/New_York"
ck "B tz independent"           -> B unaffected by A
ck "stale palette PUT tolerated"-> PUT {"palette":"october"} returns 200
```

- [ ] **Step 8: Verify the suite**

Run: `node server/palette.test.mjs && npm test && npx tsc --noEmit`
Then `docker compose up -d --build` and `BASE=http://localhost:8080 SIGNUP_CODE=localtest ./server/smoke.sh`
Expected: palette PASS, unit PASS, tsc clean, smoke all-passed.

- [ ] **Step 9: Commit**

```bash
git add constants/ context/ App.tsx utils/api.ts server/ components/Itinerary.tsx
git commit -m "feat: single palette, remove the MYSTIC/OCTOBER toggle"
```

---

## Task 2: Typography

**Files:**
- Modify: `package.json`, `App.tsx`, all 9 files in `components/`, `constants/theme.ts`

**Interfaces:**
- Consumes: `COLORS` from Task 1.
- Produces: `PIXEL_FONT` (display, unchanged) and `BODY_FONT = 'PixelifySans_400Regular'` from `constants/theme.ts`.

- [ ] **Step 1: Add the dependency**

`npm install @expo-google-fonts/pixelify-sans` — SIL OFL, bundleable.

- [ ] **Step 2: Load both faces**

`App.tsx`: extend `useFonts` with `PixelifySans_400Regular`. Export `BODY_FONT` from `constants/theme.ts`.

- [ ] **Step 3: Apply the new scale**

Across all nine components: display text (title, section labels, clock) keeps `PIXEL_FONT` at current sizes. All other text moves to `BODY_FONT` with `fontSize` raised from 5-7 into the **10-13** range, and `letterSpacing` reduced where it was compensating for Press Start 2P.

- [ ] **Step 4: Verify no overflow at 375px** *(Review Focus 4)*

Run the container, then in the browser at 375px width confirm for every surface:
`document.documentElement.scrollWidth <= document.documentElement.clientWidth`
Expected: true. Also confirm schedule rows, habit buttons and the login form do not clip.

- [ ] **Step 5: Verify and commit**

Run: `npx tsc --noEmit && npm test`
```bash
git add package.json package-lock.json App.tsx components/ constants/theme.ts
git commit -m "feat: pair Press Start 2P with Pixelify Sans and lift the body scale"
```

---

## Task 3: Sprite infrastructure

**Files:**
- Create: `shared/spriteMath.js`, `shared/spriteMath.d.ts`, `shared/spriteMath.test.mjs`,
  `constants/sprites.ts`, `server/sheets.test.mjs`, `components/Sprite.tsx`, `public/sprites/*.png`
- Modify: `server/index.js`, `public/sw.js`, `package.json`, `Dockerfile`

**Interfaces:**
- Produces: `frameRect(frame, cols, cellW, cellH) -> { x, y }` from `shared/spriteMath.js`,
  where `x`/`y` are the **negative** offsets to apply to the sheet image.
- Produces: `shouldAnimate({ reducedMotion, playing, frames, failed }) -> boolean`
  from `shared/spriteMath.js` — the animation decision, pure so it is testable
  without a component test framework.
- Produces: `SHEETS: Record<SheetName, { src, cellW, cellH, cols, rows, frames }>` from `constants/sprites.ts`.
- Produces: `<Sprite name scale={2} fps playing frameIndex />` from `components/Sprite.tsx`.

- [ ] **Step 1: Write the frame-math test**

`shared/spriteMath.test.mjs`:
```js
frameRect(0, 8, 64, 64)   -> { x: 0,    y: 0 }
frameRect(7, 8, 64, 64)   -> { x: -448, y: 0 }
frameRect(8, 8, 64, 64)   -> { x: 0,    y: -64 }   // wraps to row 2
frameRect(31, 8, 64, 64)  -> { x: -448, y: -192 }
frameRect(34, 7, 32, 51)  -> { x: -192, y: -204 }  // lantern, row 5
// out of range wraps rather than throwing
frameRect(32, 8, 64, 64)  -> { x: 0,    y: 0 }

// Review Focus 3 + 2: the animation decision, as a pure function
shouldAnimate({reducedMotion:false, playing:true,  frames:13, failed:false}) -> true
shouldAnimate({reducedMotion:true,  playing:true,  frames:13, failed:false}) -> false
shouldAnimate({reducedMotion:false, playing:false, frames:13, failed:false}) -> false
shouldAnimate({reducedMotion:false, playing:true,  frames:1,  failed:false}) -> false
shouldAnimate({reducedMotion:false, playing:true,  frames:13, failed:true})  -> false
```

- [ ] **Step 2: Run it, confirm it fails** — `node shared/spriteMath.test.mjs`, module not found.

- [ ] **Step 3: Implement `frameRect` and `shouldAnimate`** in `shared/spriteMath.js`, plus `shared/spriteMath.d.ts`. Frame index wraps modulo `cols * rows`.

- [ ] **Step 4: Run it, confirm it passes.**

- [ ] **Step 5: Process the sheets into `public/sprites/`**

From `art/source/`, write a one-off script. The three lanterns are **cropped to their first 5 rows**, discarding the partial, offset row 6:

| source | output | crop | cell | grid |
|---|---|---|---|---|
| 10.png | `moon.png` | none | 64x64 | 8x4 |
| 11.png | `lantern-red.png` | y 4..258 | 32x51 | 7x5 |
| 12.png | `lantern-paper.png` | y 2..266 | 39x53 | 7x5 |
| 13.png | `lantern-house.png` | y 4..198 | 43x39 | 7x5 |
| 14.png | `flame.png` | none | 32x46 | 13x1 |
| 15.png | `smoke.png` | none | 33x106 | 14x1 |
| 16/17 | `critters-a.png` / `-b.png` | none | 14x6 / 14x8 | 6x1 / 4x1 |
| 18.png | `scarecrow.png` | none | 17x46 | 5x2 |
| 19.png | `pumpkin-small.png` | none | 17x23 | 4x1 |
| 20.png | `ghosts.png` | none | 13x15 | 4x4 |
| 21.png | `slimes.png` | none | 21x19 | 3x3 |
| 22.png | `pumpkins.png` | none | 17x16 | 3x4 |

- [ ] **Step 6: Write the manifest integrity test**

`server/sheets.test.mjs` — for every entry in `SHEETS`, read the real PNG's IHDR width/height (16 lines of Buffer reads, no deps) and assert:
```
cols * cellW === width
rows * cellH === height
frames <= cols * rows
file exists
```
This is the test that would have caught the lantern grid before it shipped.

- [ ] **Step 7: Run it, confirm it fails, then write `constants/sprites.ts` to the table above, and confirm it passes.**

- [ ] **Step 8: Write `components/Sprite.tsx`**

A `View` with `overflow: 'hidden'`, sized `cellW*scale` x `cellH*scale`, containing an `Image` of the full sheet sized `cols*cellW*scale` x `rows*cellH*scale`, offset by `frameRect` scaled.
- `frameIndex` prop, when supplied, overrides internal animation (used by the moon).
- Otherwise a `setInterval` at `fps` advances the frame while `playing`.
- *(Review Focus 3)* `useReducedMotion()` via `AccessibilityInfo.isReduceMotionEnabled()` — when true, hold frame 0 and start no timer.
- *(Review Focus 2)* `onError` on the `Image` sets local state that renders an empty `View` of the right size. A missing sheet must never crash a screen.

- [ ] **Step 9: Caching and crispness**

`server/index.js`: exclude `/sprites/` from the `immutable` header — serve `no-cache` so redrawn art reaches installed PWAs. Add `img { image-rendering: pixelated }` to `PWA_HEAD`, and duplicate the rule somewhere Metro also serves so `npm run web` is not blurry.
`public/sw.js`: bump `CACHE` to `boodays-v2`.
`Dockerfile`: no change needed — `public/` already reaches `dist/`.

- [ ] **Step 10: Verify and commit**

Run: `node shared/spriteMath.test.mjs && node server/sheets.test.mjs && npm test && npx tsc --noEmit`
Add both new suites to the `test` script in `package.json`.
```bash
git add shared/ constants/sprites.ts components/Sprite.tsx public/ server/ package.json
git commit -m "feat: sprite sheet renderer, manifest and asset pipeline"
```

---

## Task 4: Place the art

**Files:**
- Modify: `App.tsx`, `components/{MoonPhase,UpNext,DayProgress,Clock,PomodoroTimer,Itinerary,HabitTracker,LoginScreen}.tsx`
- Possibly delete: `components/PixelSprites.tsx`

**Interfaces:**
- Consumes: `<Sprite>` and `SHEETS` from Task 3, `COLORS` from Task 1, `BODY_FONT` from Task 2.

- [ ] **Step 1: Section borders**

`App.tsx`: per-card border colours per the spec — TIME `#7B99C8`, POMODORO `#BE7979`, Schedule `#76C379`, Habits `#DACB80`.

- [ ] **Step 2: Replace header and footer sprites**

Swap the `PixelSprites` ghost/cat/mushroom for sheet-backed sprites at `scale={2}`. If nothing still imports `PixelSprites.tsx`, delete it — `generate-icon.js` keeps its own copy of the ghost data, so the icon build is unaffected.

- [ ] **Step 3: Moon flourish**

`MoonPhase.tsx` keeps its procedural 8-phase sprite as the phase authority. Add the 32-frame `moon` sheet as a decorative element positioned so it cannot read as the phase indicator — per the spec, driven as ambient animation, not from `getMoonPhaseIndex()`.

- [ ] **Step 4: Ambient layer**

Place `flame` and one lantern per the motion policy: continuous, low fps, never behind text, never in the schedule list. Everything else is a static frame or appears on interaction.

- [ ] **Step 5: Panel corner accents**

Per the spec's Panel chrome section, add small absolutely-positioned corner
sprites to the card panels. If these read as noisy against the new borders,
drop them and record that in the spec — the spec names true CSS `border-image`
9-slice as the fallback, which is deliberately not the starting point.

- [ ] **Step 6: Login screen**

`LoginScreen.tsx` gets the same treatment: new palette, body font, and a sprite
in place of the current `PixelSprites` row. It is the first screen a new user
sees, so it must not be left on the old look.

- [ ] **Step 7: Verify the missing-sheet fallback** *(Review Focus 2)*

Temporarily rename one entry in `public/sprites/` inside the running container,
reload, and confirm the surface still renders with an empty gap rather than a
blank screen or a red error overlay. Restore the file.

- [ ] **Step 8: Visual verification**

Container up; check every surface at 375px and desktop. Confirm: no horizontal scroll, text legible, sprites crisp (not blurred — proves the `pixelated` rule reaches the browser), animation calm rather than busy.

- [ ] **Step 9: Commit**

```bash
git add App.tsx components/
git commit -m "feat: place pixel art across every surface"
```

---

## Task 5: Full verification

- [ ] **Step 1: Clean build** — `docker compose build --no-cache`, expect exit 0.
- [ ] **Step 2: Boot and health** — `docker compose up -d`, container reports healthy.
- [ ] **Step 3: Suites in the runtime image** — all unit suites pass inside the container.
- [ ] **Step 4: Smoke** — `BASE=http://localhost:8080 SIGNUP_CODE=localtest ./server/smoke.sh` → all passed, 0 failed.
- [ ] **Step 5: Types** — `npx tsc --noEmit`, real exit code, not through a pipe.
- [ ] **Step 6: Licence audit** — confirm no Demo/non-commercial font or art reached `public/` or `dist/`; `art/source/` stays gitignored.
- [ ] **Step 7: Commit and hand back for visual review.**

---

## Addendum — how the built branch differs from this plan

Recorded after execution so the plan is not read as a description of the code.

- **Smoke checks: 37, not 34.** The figure in this plan was arrived at by
  arithmetic that did not add up. Coverage was kept and the number corrected.
- **The moon sprite was dropped.** It was the only sheet not at uniform 2x pixel
  density, and photographic beside hand-pixelled art. The procedural 8-phase
  moon in `components/MoonPhase.tsx` is authoritative. An earlier claim in this
  plan's lineage that the sheet encoded lunar phases was wrong: all 32 frames
  are fully lit.
- **`image-rendering` had to move to the root element.** Targeting `img` did
  nothing, because react-native-web paints `<Image>` as a div with a
  `background-image` and keeps the `<img>` only for accessibility. The rule now
  sits on `html` and inherits.
- **The 16x16 Tiny Foes sheets run 8 frames, not 10 or 16.** Each row is a
  separate animation (idle / move / hit / death). At 10 the sprites played
  their hurt frames on every loop; at 16 they animated through blank cells.
- **Five sheets were deleted** as unused, three of which could not be traced to
  a licensed source. See `public/sprites/CREDITS.md`.
- **Sprites pause while the page is hidden**, and reduced-motion is now live
  rather than read once at mount.
- **The footer gained a lit verge.** The cat sprites are drawn for a light
  background and sat at 1.01:1 against the page; they now stand on `tealDark`
  at ~4:1, asserted in `server/palette.test.mjs`.
