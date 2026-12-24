import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { getSticker, INKS } from '../shared/stickers.js';
import { Sprite } from './Sprite';

const CELLS = 16;

/**
 * One SVG path per ink, with each horizontal run of pixels as one rectangle. A
 * month can show dozens of stickers, and a <Rect> per pixel would be thousands
 * of nodes. Cached because the art never changes.
 */
const cache = new Map<string, { ink: string; d: string }[]>();

const pathsFor = (id: string, art: string[]) => {
  const hit = cache.get(id);
  if (hit) return hit;

  const byInk = new Map<string, string>();
  art.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const ink = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === ink) end += 1;
      if (ink !== '.') {
        byInk.set(ink, `${byInk.get(ink) ?? ''}M${x} ${y}h${end - x}v1h${x - end}z`);
      }
      x = end;
    }
  });

  const paths = [...byInk].map(([ink, d]) => ({ ink: INKS[ink], d }));
  cache.set(id, paths);
  return paths;
};

/** A calendar sticker at an integer scale. Unknown ids draw nothing. */
export const Sticker: React.FC<{ id: string; scale?: number }> = ({ id, scale = 2 }) => {
  const sticker = getSticker(id);
  const size = CELLS * scale;

  if (sticker?.sheet) return <Sprite name={sticker.sheet} scale={scale} playing={false} frameIndex={0} />;
  if (!sticker?.art) return <View style={{ width: size, height: size }} />;

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${CELLS} ${CELLS}`}>
      {pathsFor(id, sticker.art).map(({ ink, d }) => <Path key={ink} d={d} fill={ink} />)}
    </Svg>
  );
};
