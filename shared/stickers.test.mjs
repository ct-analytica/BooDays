/** Sticker art integrity: node shared/stickers.test.mjs */
import { readFileSync } from 'node:fs';
import { INKS, STICKERS, getSticker } from './stickers.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

let pass = 0;
let fail = 0;
const eq = (label, actual, expected) => {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label}\n         got      ${a}\n         expected ${e}`); }
};

const bad = (test) => STICKERS.filter(test).map((s) => s.id);

console.log('\nstickers');
eq('ids are unique', new Set(STICKERS.map((s) => s.id)).size, STICKERS.length);
eq('each has exactly one kind of art', bad((s) => Boolean(s.art) === Boolean(s.sheet)), []);
eq('drawn ones are 16x16', bad((s) => s.art && (s.art.length !== 16 || s.art.some((r) => r.length !== 16))), []);
eq('drawn ones use known inks', bad((s) => s.art?.some((r) => [...r].some((c) => c !== '.' && !INKS[c]))), []);
eq('unknown id is null', getSticker('nope'), null);

const palette = `${read('constants/theme.ts')}${read('constants/palette.ts')}`.toUpperCase();
eq('every ink is a palette colour', Object.values(INKS).filter((hex) => !palette.includes(hex)), []);

const sheets = read('constants/sprites.ts');
eq('sheet stickers exist and are 16x16 like the rest',
  bad((s) => s.sheet && !new RegExp(`${s.sheet}:.*cellW: 16, cellH: 16`).test(sheets)), []);

// The typed list is written by hand, so it could fall behind.
const typed = [...read('shared/stickers.d.ts').matchAll(/\| '([\w-]+)'/g)].map((m) => m[1]);
eq('StickerId lists every sticker', typed, STICKERS.map((s) => s.id));

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
