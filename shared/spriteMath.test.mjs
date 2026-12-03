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
const live = { reducedMotion: false, playing: true, frames: 13, failed: false, visible: true };
eq('plays when asked',            shouldAnimate(live), true);
eq('reduced motion holds',        shouldAnimate({ ...live, reducedMotion: true }),  false);
eq('not playing',                 shouldAnimate({ ...live, playing: false }),      false);
eq('single frame never animates', shouldAnimate({ ...live, frames: 1 }),           false);
eq('failed sheet never animates', shouldAnimate({ ...live, failed: true }),        false);

console.log('\n  …and stops while the page is hidden, so a backgrounded tab costs no battery');
eq('hidden tab holds',            shouldAnimate({ ...live, visible: false }),      false);
eq('hidden beats playing',        shouldAnimate({ ...live, visible: false, playing: true }), false);
eq('visible again resumes',       shouldAnimate({ ...live, visible: true }),       true);
// A caller that predates the visibility flag must not silently freeze: an
// absent `visible` has to read as "assume visible", not as "hidden".
eq('absent visible means visible', shouldAnimate({ reducedMotion: false, playing: true, frames: 13, failed: false }), true);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
