/**
 * Palette integrity: run `node server/palette.test.mjs`
 *
 * The app ships one palette now. These assertions exist because a palette swap
 * is not a cosmetic change: several slots are used as BACKGROUNDS behind light
 * text, so a slot that merely "looks nice" can still render text unreadable.
 * The contrast checks are WCAG AA for normal text (4.5:1).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, '..', 'constants', 'theme.ts'), 'utf8');

let pass = 0, fail = 0;
const eq = (label, actual, expected) => {
  if (JSON.stringify(actual) === JSON.stringify(expected)) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label}\n         got      ${JSON.stringify(actual)}\n         expected ${JSON.stringify(expected)}`); }
};
const ge = (label, actual, min) => {
  if (actual >= min) { pass++; console.log(`  ok   ${label} (${actual.toFixed(2)}:1)`); }
  else { fail++; console.log(`  FAIL ${label} — ${actual.toFixed(2)}:1, need ${min}:1`); }
};

// --- parse the single exported COLORS object -------------------------------
const block = src.match(/export const COLORS[^=]*=\s*\{([\s\S]*?)\n\};/);
if (!block) {
  console.log('  FAIL no single `export const COLORS` object found in constants/theme.ts');
  console.log('\n0 passed, 1 failed\n');
  process.exit(1);
}
const COLORS = {};
for (const m of block[1].matchAll(/^\s*([a-zA-Z]+):\s*'(#[0-9a-fA-F]{3,8})'/gm)) COLORS[m[1]] = m[2];

// --- WCAG relative luminance + contrast ------------------------------------
const chan = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
};
const contrast = (a, b) => {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

const SLOTS = ['bg','bgCard','bgCardLight','border','borderAccent','purple','purpleLight',
  'purplePale','pink','pinkLight','teal','tealDark','white','text','textMuted','black','gold'];

console.log('\nstructure');
eq('all 17 slots present', SLOTS.filter((s) => !COLORS[s]), []);
eq('no extra slots', Object.keys(COLORS).filter((k) => !SLOTS.includes(k)), []);
eq('every value is 6-digit hex',
   Object.entries(COLORS).filter(([, v]) => !/^#[0-9a-f]{6}$/i.test(v)).map(([k]) => k), []);
eq('bg differs from bgCard', COLORS.bg !== COLORS.bgCard, true);
eq('only one palette exported', /export const (OCTOBER_COLORS|PURPLE_COLORS)/.test(src), false);
eq('PaletteName removed', /PaletteName/.test(src), false);
eq('PALETTE_LABELS removed', /PALETTE_LABELS/.test(src), false);
eq('PIXEL_FONT kept', /export const PIXEL_FONT/.test(src), true);

console.log('\ncontrast — slots used as backgrounds, vs the text drawn on them');
ge('border  vs white', contrast(COLORS.border, COLORS.white), 4.5);
ge('purple  vs white', contrast(COLORS.purple, COLORS.white), 4.5);
ge('bgCard  vs text',  contrast(COLORS.bgCard, COLORS.text),  4.5);
ge('bg      vs text',  contrast(COLORS.bg, COLORS.text),      4.5);

console.log('\ncontrast — foreground slots against the surfaces they sit on');
// The background pairs above passed while the schedule TIMES sat at 3.95:1.
// Foreground slots need checking too, or the suite gives false comfort.
ge('pink      on bgCard (schedule times)', contrast(COLORS.pink, COLORS.bgCard), 4.5);
ge('gold      on bgCard', contrast(COLORS.gold, COLORS.bgCard), 4.5);
ge('teal      on bgCard', contrast(COLORS.teal, COLORS.bgCard), 4.5);
ge('textMuted on bgCard', contrast(COLORS.textMuted, COLORS.bgCard), 4.5);
ge('pinkLight on bgCard', contrast(COLORS.pinkLight, COLORS.bgCard), 4.5);
// The calendar: its title and arrows, and a selected day.
ge('purplePale on bgCard (calendar title)', contrast(COLORS.purplePale, COLORS.bgCard), 4.5);
ge('text      on bgCardLight (selected day)', contrast(COLORS.text, COLORS.bgCardLight), 4.5);
// pinkLight is used as a BUTTON FILL with text on it (pomodoro PAUSE).
ge('black     on pinkLight (pause label)', contrast(COLORS.black, COLORS.pinkLight), 4.5);

// tealDark is the footer verge: a band that exists purely to give the near-black
// cat sprites something to read against. Its job IS contrast, so assert it.
// The kaomoji sits on it as text; the sprites' darkest body colour is #252316,
// which is decorative art and so held to the 3:1 non-text threshold.
ge('black     on tealDark (footer kaomoji)', contrast(COLORS.black, COLORS.tealDark), 4.5);
ge('critter body #252316 on tealDark',       contrast('#252316', COLORS.tealDark),    3);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
