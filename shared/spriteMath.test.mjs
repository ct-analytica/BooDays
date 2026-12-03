/** Sprite frame geometry: node shared/spriteMath.test.mjs */
import { frameRect, shouldAnimate, initialFrame } from './spriteMath.js';

let pass = 0, fail = 0;
const eq = (label, a, b) => {
  if (JSON.stringify(a) === JSON.stringify(b)) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label}\n         got      ${JSON.stringify(a)}\n         expected ${JSON.stringify(b)}`); }
};

console.log('\nframeRect — offsets to slide the sheet behind a one-cell window');
eq('frame 0 is the origin',        frameRect(0, 8, 64, 64),  { x: 0, y: 0 });
eq('last cell of row 1',           frameRect(7, 8, 64, 64),  { x: -448, y: 0 });
eq('wraps to row 2',               frameRect(8, 8, 64, 64),  { x: 0, y: -64 });
eq('last cell of a 8x4 moon sheet',frameRect(31, 8, 64, 64), { x: -448, y: -192 });
eq('lantern, 7 cols, row 5',       frameRect(34, 7, 32, 51), { x: -192, y: -204 });

console.log('\nout-of-range wraps rather than throwing');
eq('one past the end wraps to 0',  frameRect(32, 8, 64, 64, 32), { x: 0, y: 0 });
eq('negative wraps',               frameRect(-1, 8, 64, 64, 32), { x: -448, y: -192 });

console.log('\ninitialFrame — lets identical sprites start out of phase');
eq('no offset starts at 0',   initialFrame(0, 35),   0);
eq('offset within range',     initialFrame(7, 35),   7);
eq('offset wraps',            initialFrame(40, 35),  5);
eq('negative offset wraps',   initialFrame(-3, 35),  32);
eq('zero frames is safe',     initialFrame(7, 0),    0);

console.log('\nshouldAnimate — the decision, kept pure so it is testable');
eq('plays when asked',       shouldAnimate({ reducedMotion: false, playing: true,  frames: 13, failed: false }), true);
eq('reduced motion holds',   shouldAnimate({ reducedMotion: true,  playing: true,  frames: 13, failed: false }), false);
eq('not playing',            shouldAnimate({ reducedMotion: false, playing: false, frames: 13, failed: false }), false);
eq('single frame never animates', shouldAnimate({ reducedMotion: false, playing: true, frames: 1, failed: false }), false);
eq('failed sheet never animates',  shouldAnimate({ reducedMotion: false, playing: true, frames: 13, failed: true }), false);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
