import React, { useEffect, useRef, useState } from 'react';
import { View, Image, AccessibilityInfo } from 'react-native';
import { SHEETS, SheetName } from '../constants/sprites';
import { frameRect, shouldAnimate, initialFrame } from '../shared/spriteMath.js';

interface Props {
  name: SheetName;
  /** Integer multiplier. 2 is the project default: one source pixel, two screen pixels. */
  scale?: number;
  /** Overrides fps from the manifest. */
  fps?: number;
  playing?: boolean;
  /** Drives the frame externally; when set, no timer runs. */
  frameIndex?: number;
  /** Starting frame, so two copies of one sheet do not pulse in lockstep. */
  offset?: number;
}

/**
 * Renders one frame of a sprite sheet by sliding the whole sheet behind a
 * window the size of a single cell.
 *
 * Scaling is always integer, and the sheet is rendered with
 * `image-rendering: pixelated` (set globally in server/index.js), so pixels
 * stay hard-edged instead of being smoothed into mush.
 */
export const Sprite: React.FC<Props> = ({ name, scale = 2, fps, playing = true, frameIndex, offset = 0 }) => {
  const sheet = SHEETS[name];
  const [frame, setFrame] = useState(() => initialFrame(offset, SHEETS[name].frames));
  const [failed, setFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => mounted.current && setReducedMotion(!!v))
      .catch(() => {});
    return () => { mounted.current = false; };
  }, []);

  const driven = typeof frameIndex === 'number';
  const animate = !driven && shouldAnimate({
    reducedMotion, playing, frames: sheet.frames, failed,
  });

  useEffect(() => {
    if (!animate) return;
    const id = setInterval(
      () => setFrame((f) => (f + 1) % sheet.frames),
      1000 / (fps ?? sheet.fps)
    );
    return () => clearInterval(id);
  }, [animate, fps, sheet.fps, sheet.frames]);

  const w = sheet.cellW * scale;
  const h = sheet.cellH * scale;

  // A sheet that 404s renders as empty space of the right size rather than
  // taking the screen down with it. Layout stays put either way.
  if (failed) return <View style={{ width: w, height: h }} />;

  const { x, y } = frameRect(
    driven ? (frameIndex as number) : frame,
    sheet.cols, sheet.cellW, sheet.cellH, sheet.frames
  );

  return (
    <View style={{ width: w, height: h, overflow: 'hidden' }}>
      <Image
        source={{ uri: sheet.src }}
        onError={() => setFailed(true)}
        style={{
          width: sheet.cols * sheet.cellW * scale,
          height: sheet.rows * sheet.cellH * scale,
          transform: [{ translateX: x * scale }, { translateY: y * scale }],
        }}
      />
    </View>
  );
};
