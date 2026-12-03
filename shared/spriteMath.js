/**
 * Sprite sheet geometry, shared by the client renderer and its tests.
 *
 * A sprite sheet holds every frame in one image. You show one frame by placing
 * the whole sheet behind a window the size of a single cell, and sliding it.
 * These are the offsets for that slide — always negative or zero, because the
 * sheet moves left and up behind a fixed window.
 */

/**
 * @param {number} frame  frame index, row-major, left to right then top to bottom
 * @param {number} cols   cells per row
 * @param {number} cellW  cell width in source pixels
 * @param {number} cellH  cell height in source pixels
 * @param {number} [total] total usable frames; when given, the index wraps into range
 * @returns {{x: number, y: number}} offsets to apply to the sheet image
 */
export const frameRect = (frame, cols, cellW, cellH, total) => {
  // Wrapping rather than throwing: a frame index usually comes from a timer or
  // a computed value, and a planner that crashes because a counter overran is
  // worse than one that shows the first frame again.
  const n = total && total > 0 ? ((frame % total) + total) % total : frame;
  return { x: -(n % cols) * cellW, y: -Math.floor(n / cols) * cellH };
};

/**
 * Whether a sprite should be running its timer.
 *
 * Pure on purpose: this project has no component test framework, so keeping the
 * decision out of the component is the only way the reduced-motion, hidden-page
 * and failed-sheet behaviours get automated coverage.
 *
 * `visible` is the Page Visibility state. A dozen sprite timers ticking in a
 * backgrounded tab burn phone battery for nothing, and this app is meant to sit
 * open on a home screen all day, so sprites hold still until the page comes
 * back. It defaults to true: a caller that does not know about the flag must
 * keep animating rather than freeze.
 *
 * @param {{reducedMotion: boolean, playing: boolean, frames: number, failed: boolean, visible?: boolean}} s
 * @returns {boolean}
 */
export const shouldAnimate = ({ reducedMotion, playing, frames, failed, visible = true }) =>
  !reducedMotion && !!playing && !failed && visible && frames > 1;

/**
 * Starting frame for a sprite, so two copies of the same sheet can run out of
 * phase. Without this, identical sprites placed side by side pulse in perfect
 * sync, which reads as mechanical rather than alive.
 *
 * @param {number} offset  desired starting frame; wraps into range
 * @param {number} frames  total frames in the sheet
 * @returns {number}
 */
export const initialFrame = (offset, frames) =>
  frames > 0 ? ((offset % frames) + frames) % frames : 0;
