/**
 * Sprite sheet manifest.
 *
 * Every entry is checked against the real PNG by server/sheets.test.mjs:
 * cols * cellW must equal the image width, rows * cellH its height. A wrong
 * cell size does not fail loudly — it ships as a sprite that jitters — so the
 * test is the only thing standing between a typo here and a visible defect.
 *
 * Sheets live in public/, which `expo export` copies verbatim into dist/, so
 * these paths are stable and unhashed.
 *
 * The three lanterns are cropped to their first five rows. Their sixth row is
 * partial (3 sprites, not 7) and offset by 2-4px, which is what defeated every
 * automated attempt to detect their grid.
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
  moon:         { src: '/sprites/moon.png',          cellW: 64, cellH: 64,  cols: 8,  rows: 4, frames: 32, fps: 6 },
  lanternRed:   { src: '/sprites/lantern-red.png',   cellW: 32, cellH: 51,  cols: 7,  rows: 5, frames: 35, fps: 8 },
  lanternPaper: { src: '/sprites/lantern-paper.png', cellW: 39, cellH: 53,  cols: 7,  rows: 5, frames: 35, fps: 8 },
  lanternHouse: { src: '/sprites/lantern-house.png', cellW: 43, cellH: 39,  cols: 7,  rows: 5, frames: 35, fps: 8 },
  flame:        { src: '/sprites/flame.png',         cellW: 32, cellH: 48,  cols: 14, rows: 1, frames: 14, fps: 10 },
  smoke:        { src: '/sprites/smoke.png',         cellW: 48, cellH: 112, cols: 14, rows: 1, frames: 14, fps: 8 },
  crittersA:    { src: '/sprites/critters-a.png',    cellW: 18, cellH: 12,  cols: 6,  rows: 1, frames: 6,  fps: 6 },
  crittersB:    { src: '/sprites/critters-b.png',    cellW: 18, cellH: 12,  cols: 4,  rows: 1, frames: 4,  fps: 6 },
  scarecrow:    { src: '/sprites/scarecrow.png',     cellW: 28, cellH: 49,  cols: 5,  rows: 2, frames: 10, fps: 5 },
  pumpkinSmall: { src: '/sprites/pumpkin-small.png', cellW: 28, cellH: 30,  cols: 4,  rows: 1, frames: 4,  fps: 5 },
  ghosts:       { src: '/sprites/ghosts.png',        cellW: 16, cellH: 16,  cols: 4,  rows: 4, frames: 10, fps: 4 },
  slimes:       { src: '/sprites/slimes.png',        cellW: 16, cellH: 16,  cols: 4,  rows: 4, frames: 10, fps: 5 },
  pumpkins:     { src: '/sprites/pumpkins.png',      cellW: 16, cellH: 16,  cols: 4,  rows: 4, frames: 10, fps: 5 },
} as const satisfies Record<string, Sheet>;

export type SheetName = keyof typeof SHEETS;
