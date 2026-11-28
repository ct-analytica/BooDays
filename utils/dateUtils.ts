/**
 * Client-side date helpers.
 *
 * Every function takes an explicit `tz` and delegates to shared/time.js — the
 * same module the reminder scheduler uses on the server. That is deliberate: if
 * the UI decided "today" or "is it the weekend" in a different zone than the
 * server, the schedule you see would not be the schedule that fires.
 *
 * Use the `useTz()` hook from context/AuthContext to get the signed-in
 * account's timezone.
 */

import { localDate, minutesOfDay } from '../shared/time.js';

export { localDate, localHHMM, minutesOfDay, normalizeHHMM, isValidTz } from '../shared/time.js';

/** 'YYYY-MM-DD' in the account's timezone. */
export const getToday = (tz: string): string => localDate(tz).date;

/** Minutes since midnight in the account's timezone. */
export const getMinutesOfDay = (tz: string): number => minutesOfDay(tz);

/** True if today is Saturday or Sunday in the account's timezone. */
export const isWeekend = (tz: string): boolean => localDate(tz).isWeekend;

/**
 * 0=New Moon … 4=Full Moon … 7=Waning Crescent.
 * Timezone-independent: the lunar phase is a property of the instant, not of
 * where the observer happens to be.
 */
export const getMoonPhaseIndex = (): number => {
  const knownNew = new Date('2000-01-06T18:14:00Z').getTime();
  const lunarCycle = 29.530588853 * 24 * 60 * 60 * 1000;
  const elapsed = (Date.now() - knownNew) % lunarCycle;
  const phase = elapsed / lunarCycle; // 0–1
  return Math.floor(phase * 8) % 8;
};

export const MOON_PHASE_NAMES = [
  'NEW MOON', 'WAXING CRESCENT', 'FIRST QUARTER', 'WAXING GIBBOUS',
  'FULL MOON', 'WANING GIBBOUS', 'LAST QUARTER', 'WANING CRESCENT',
];
