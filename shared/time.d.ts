/**
 * Types for shared/time.js, so the TypeScript client gets checking on the same
 * module the Node server imports at runtime.
 */

export interface LocalDate {
  /** 'YYYY-MM-DD' in the given timezone. */
  date: string;
  /** Abbreviated weekday, e.g. 'Mon'. */
  weekday: string;
  isWeekend: boolean;
}

export function localDate(tz: string, when?: Date): LocalDate;
export function localHHMM(tz: string, when?: Date): string;
export function minutesOfDay(tz: string, when?: Date): number;
/** Canonicalises user-typed input to 'HH:MM', or null if it isn't a time. */
export function normalizeHHMM(raw: unknown): string | null;
export function isValidTz(tz: string): boolean;
