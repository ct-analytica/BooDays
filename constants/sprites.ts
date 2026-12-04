/**
 * Sprite sheet manifest.
 *
 * Every entry is checked against the real PNG by server/sheets.test.mjs:
 * cols * cellW must equal the image width, rows * cellH its height, and every
 * declared frame must land on a cell that actually has pixels in it. A wrong
 * cell size does not fail loudly — it ships as a sprite that jitters — so the
 * test is the only thing standing between a typo here and a visible defect.
 *
 * Sheets live in public/, which `expo export` copies verbatim into dist/, so
 * these paths are stable and unhashed.
 *
 * Provenance and licence for every sheet here: public/sprites/CREDITS.md.
 * Nothing goes in this manifest without a line in that file.
 *
 * ── Two things the geometry alone will not tell you ──
 *
 * The lanterns are 7 x 5 grids of one lantern, not seven lanterns side by side.
 * Every cell in those sheets has a byte-identical silhouette; only the flame
 * inside changes. So all 35 cells are frames of one animation and stepping
 * through them row-major is correct. They are cropped to five rows because the
 * sixth is partial (3 cells, not 7) and offset 2-4px, which is what defeated
 * every automated attempt to detect their grid.
 *
 * The three 16x16 sheets are the opposite: each ROW is a separate animation —
 * row 0 idle, row 1 move, row 2 hit, row 3 death. Row-major stepping therefore
 * walks out of idle and into the next animation, so `frames` deliberately stops
 * at 8, the end of `move`. At 10 these critters played their hurt frames on
 * every loop; a day planner should not have a ghost flinching at you all day.
 */
export interface Sheet {
  src: string;
  cellW: number;
  cellH: number;
  cols: number;
  rows: number;
  frames: number;
  /** Suggested idle rate. Low by default: this is a planner, not a game. */
  fps: number;
}

export const SHEETS = {
  lanternPaper: { src: '/sprites/lantern-paper.png', cellW: 39, cellH: 53, cols: 7, rows: 5, frames: 35, fps: 8 },
  lanternHouse: { src: '/sprites/lantern-house.png', cellW: 43, cellH: 39, cols: 7, rows: 5, frames: 35, fps: 8 },
  crittersA:    { src: '/sprites/critters-a.png',    cellW: 18, cellH: 12, cols: 6, rows: 1, frames: 6,  fps: 6 },
  crittersB:    { src: '/sprites/critters-b.png',    cellW: 18, cellH: 12, cols: 4, rows: 1, frames: 4,  fps: 6 },
  scarecrow:    { src: '/sprites/scarecrow.png',     cellW: 28, cellH: 49, cols: 5, rows: 2, frames: 10, fps: 5 },
  ghosts:       { src: '/sprites/ghosts.png',        cellW: 16, cellH: 16, cols: 4, rows: 4, frames: 8,  fps: 4 },
  slimes:       { src: '/sprites/slimes.png',        cellW: 16, cellH: 16, cols: 4, rows: 4, frames: 8,  fps: 5 },
  pumpkins:     { src: '/sprites/pumpkins.png',      cellW: 16, cellH: 16, cols: 4, rows: 4, frames: 8,  fps: 5 },
} as const satisfies Record<string, Sheet>;

export type SheetName = keyof typeof SHEETS;
