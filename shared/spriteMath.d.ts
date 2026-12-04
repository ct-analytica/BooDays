export interface FrameOffset {
  /** Negative x offset to apply to the sheet image. */
  x: number;
  /** Negative y offset to apply to the sheet image. */
  y: number;
}

export function frameRect(
  frame: number, cols: number, cellW: number, cellH: number, total?: number
): FrameOffset;

export function shouldAnimate(state: {
  reducedMotion: boolean;
  playing: boolean;
  frames: number;
  failed: boolean;
  /** Page Visibility state. Omitted means visible. */
  visible?: boolean;
}): boolean;

export function initialFrame(offset: number, frames: number): number;
