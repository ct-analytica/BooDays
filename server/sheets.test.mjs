/**
 * Sprite manifest integrity: node server/sheets.test.mjs
 *
 * Asserts every entry in constants/sprites.ts against the real PNG on disk.
 * This exists because a wrong cell size does not fail loudly — it ships as a
 * sprite that visibly jitters, which is how the lantern sheets nearly got in.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok  = (m) => { pass++; console.log(`  ok   ${m}`); };
const bad = (m) => { fail++; console.log(`  FAIL ${m}`); };

/** PNG dimensions straight from the IHDR chunk — no image library needed. */
const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });

const src = readFileSync(join(root, 'constants', 'sprites.ts'), 'utf8');
const entries = [...src.matchAll(
  /(\w+):\s*\{\s*src:\s*'([^']+)',\s*cellW:\s*(\d+),\s*cellH:\s*(\d+),\s*cols:\s*(\d+),\s*rows:\s*(\d+),\s*frames:\s*(\d+)/g
)].map((m) => ({ name: m[1], src: m[2], cellW: +m[3], cellH: +m[4], cols: +m[5], rows: +m[6], frames: +m[7] }));

console.log(`\nparsed ${entries.length} sheet entries`);
if (!entries.length) bad('no entries parsed from constants/sprites.ts');

for (const e of entries) {
  let buf;
  try { buf = readFileSync(join(root, 'public', e.src.replace(/^\//, ''))); }
  catch { bad(`${e.name}: file missing at public${e.src}`); continue; }

  const { w, h } = pngSize(buf);
  if (e.cols * e.cellW === w) ok(`${e.name}: cols*cellW = ${w}`);
  else bad(`${e.name}: cols*cellW = ${e.cols * e.cellW} but PNG is ${w} wide`);

  if (e.rows * e.cellH === h) ok(`${e.name}: rows*cellH = ${h}`);
  else bad(`${e.name}: rows*cellH = ${e.rows * e.cellH} but PNG is ${h} tall`);

  if (e.frames <= e.cols * e.rows) ok(`${e.name}: ${e.frames} frames fit in ${e.cols}x${e.rows}`);
  else bad(`${e.name}: ${e.frames} frames exceed the ${e.cols}x${e.rows} grid`);
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
