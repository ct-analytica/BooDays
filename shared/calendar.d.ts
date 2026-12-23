import type { CalendarEvent } from '../types';

export function isValidDate(raw: unknown): boolean;
export function addDays(date: string, n: number): string;
/** Weeks of 'YYYY-MM-DD' cells, Sunday first; null outside the month. */
export function monthGrid(year: number, month: number): (string | null)[][];

export const ALL_DAY_REMINDER_TIME: string;
export const REMIND_OPTIONS: number[];
export const MAX_REMIND_DAYS: number;
export function reminderMoment(
  event: Pick<CalendarEvent, 'date' | 'time' | 'remind'>
): { date: string; time: string } | null;
export function reminderText(
  event: Pick<CalendarEvent, 'date' | 'time' | 'title'>,
  today: string
): string;
