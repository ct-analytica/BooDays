/**
 * Calendar date math and reminder timing, shared by the client and scheduler.
 *
 * Dates are plain 'YYYY-MM-DD' strings with no timezone attached: an event on
 * the 24th is on the 24th wherever its owner is. Date.UTC is used purely as a
 * calculator here, so the host's TZ setting never matters.
 */

const DAY_MIN = 1440;

const parse = (date) => date.split('-').map(Number);
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

/** True for a real calendar date in 'YYYY-MM-DD' form; '2027-02-30' is false. */
export const isValidDate = (raw) => {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = parse(raw);
  // Date.UTC reads years 0-99 as 1900-1999, and nobody plans for the year 40.
  if (y < 1000) return false;
  return iso(Date.UTC(y, m - 1, d)) === raw;
};

export const addDays = (date, n) => {
  const [y, m, d] = parse(date);
  return iso(Date.UTC(y, m - 1, d + n));
};

/**
 * The days of a month laid out in weeks, Sunday first. Days outside the month
 * are null. `month` is 1-12.
 */
export const monthGrid = (year, month) => {
  const lead = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = Array(lead).fill(null);
  for (let d = 1; d <= count; d += 1) {
    cells.push(`${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
};

// ─── reminders ───────────────────────────────────────────────────────────────

/** An event with no time is reminded about as if it began at this hour. */
export const ALL_DAY_REMINDER_TIME = '09:00';

/** Allowed lead times in minutes. The scheduler looks ahead by the largest. */
export const REMIND_OPTIONS = [0, 10, 60, DAY_MIN, 7 * DAY_MIN];
export const MAX_REMIND_DAYS = 7;

/**
 * The local date and 'HH:MM' an event's reminder is due, or null if it has
 * none. This subtracts on the wall clock, so "1 day before" a 09:00 event is
 * 09:00 the day before, even when the clocks change in between.
 */
export const reminderMoment = ({ date, time, remind }) => {
  if (remind === null || remind === undefined) return null;
  const [y, mo, d] = parse(date);
  const [h, mi] = (time ?? ALL_DAY_REMINDER_TIME).split(':').map(Number);
  const at = new Date(Date.UTC(y, mo - 1, d, h, mi - remind)).toISOString();
  return { date: at.slice(0, 10), time: at.slice(11, 16) };
};

/** Notification text, worded relative to the local day it is sent on. */
export const reminderText = ({ date, time, title }, today) => {
  let day = '';
  if (date === addDays(today, 1)) day = 'Tomorrow';
  else if (date !== today) {
    const [y, m, d] = parse(date);
    day = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric',
    }).format(Date.UTC(y, m - 1, d));
  }
  const when = [day, time].filter(Boolean).join(' ') || 'Today';
  return `${when} — ${title}`;
};
