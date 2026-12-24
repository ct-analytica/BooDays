import type { StickerId } from './stickers.js';

export interface Sabbat {
  key: string;
  name: string;
  /** 'YYYY-MM-DD' in the requested timezone. */
  date: string;
  blurb: string;
  sticker: StickerId;
  /** 'Spring equinox' and so on; null for the fixed-date sabbats. */
  event: string | null;
  /** Local 'HH:MM' of the solar event; null for the fixed-date sabbats. */
  time: string | null;
}

export function solarEvent(year: number, which: 'march' | 'june' | 'september' | 'december'): Date;
export function sabbatsForYear(year: number, tz: string): Sabbat[];
