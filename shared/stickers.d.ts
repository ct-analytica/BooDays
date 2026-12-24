import type { SheetName } from '../constants/sprites';

export type StickerId =
  | 'pumpkin'
  | 'ghost'
  | 'slime'
  | 'witch-hat'
  | 'black-cat'
  | 'cauldron'
  | 'potion'
  | 'crystal-ball'
  | 'candle'
  | 'moon'
  | 'star'
  | 'sun'
  | 'mushroom'
  | 'bat'
  | 'snowflake'
  | 'flower'
  | 'leaf'
  | 'heart'
  | 'cake'
  | 'wheat'
  | 'evergreen'
  | 'apple'
  | 'bonfire'
  | 'egg';

/** Drawn from `art` when present, otherwise frame 0 of `sheet`. */
export interface Sticker {
  id: StickerId;
  label: string;
  art?: string[];
  sheet?: SheetName;
}

export const INKS: Record<string, string>;
export const STICKERS: Sticker[];
export function getSticker(id: string): Sticker | null;
