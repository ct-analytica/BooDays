/**
 * Sprite manifest integrity: node server/sheets.test.mjs
 *
 * Asserts every entry in constants/sprites.ts against the real PNG on disk.
 * This exists because a wrong cell size does not fail loudly — it ships as a
 * sprite that visibly jitters, which is how the lantern sheets nearly got in.
 */
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok  = (m) => { pass++; console.log(`  ok   ${m}`); };
const bad = (m) => { fail++; console.log(`  FAIL ${m}`); };

/** PNG dimensions straight from the IHDR chunk — no image library needed. */
const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });

/**
 * Indices of cells with (almost) no opaque pixels, decoded straight from the
 * PNG. No image library: inflate the IDAT, undo the per-row filters, and read
 * the alpha channel.
 */
const emptyCells = (file, e) => {
  const buf = readFileSync(file);
  let idat = Buffer.alloc(0), pos = 8, depth = 8, color = 6;
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    if (type === 'IHDR') { depth = buf[pos + 16]; color = buf[pos + 17]; }
    if (type === 'IDAT') idat = Buffer.concat([idat, buf.subarray(pos + 8, pos + 8 + len)]);
    pos += len + 12;
  }
  if (depth !== 8 || color !== 6) return []; // only 8-bit RGBA sheets are checked
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const raw = inflateSync(idat), bpp = 4, stride = w * bpp;
  const out = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const cur = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      let v = cur;
      if (f === 1) v = cur + a; else if (f === 2) v = cur + b;
      else if (f === 3) v = cur + ((a + b) >> 1);
      else if (f === 4) {
        const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
        v = cur + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      out[y * stride + x] = v & 0xff;
    }
  }
  const blanks = [];
  for (let i = 0; i < e.cols * e.rows; i++) {
    const r = Math.floor(i / e.cols), c = i % e.cols;
    let n = 0;
    for (let y = r * e.cellH; y < (r + 1) * e.cellH; y++)
      for (let x = c * e.cellW; x < (c + 1) * e.cellW; x++)
        if (out[y * stride + x * bpp + 3] > 8) n++;
    if (n < 10) blanks.push(i);
  }
  return blanks;
};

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

  // Every declared frame must contain art. `frames <= cols*rows` is not enough:
  // a sheet can have blank cells inside its grid, and animating through one
  // makes the sprite vanish mid-cycle.
  const blanks = emptyCells(join(root, 'public', e.src.replace(/^\//, '')), e)
    .filter((i) => i < e.frames);
  if (blanks.length === 0) ok(`${e.name}: all ${e.frames} declared frames contain art`);
  else bad(`${e.name}: declared frames ${blanks.join(',')} are blank`);
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
