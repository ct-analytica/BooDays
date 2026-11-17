/**
 * Timezone helpers. These mirror the client-side logic in ../utils/dateUtils.ts
 * but take an explicit tz so each user can have their own, and so the scheduler
 * and the UI always agree on where a day starts and ends.
 */

const DATE_FMT = new Map();
const TIME_FMT = new Map();

const dateFormatter = (tz) => {
  let f = DATE_FMT.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
    });
    DATE_FMT.set(tz, f);
  }
  return f;
};

const timeFormatter = (tz) => {
  let f = TIME_FMT.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    TIME_FMT.set(tz, f);
  }
  return f;
};

/** Returns { date: 'YYYY-MM-DD', weekday: 'Mon', isWeekend: bool } for `tz`. */
export const localDate = (tz, when = new Date()) => {
  const parts = dateFormatter(tz).formatToParts(when);
  const get = (type) => parts.find((p) => p.type === type).value;
  const weekday = get('weekday');
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    weekday,
    isWeekend: weekday === 'Sat' || weekday === 'Sun',
  };
};

/**
 * Returns the wall-clock time in `tz` as 'HH:MM'.
 * Intl renders midnight as '24' under hour12:false in some ICU versions, so it
 * is normalised back to '00' to match the 'HH:MM' strings users type in.
 */
export const localHHMM = (tz, when = new Date()) => {
  const parts = timeFormatter(tz).formatToParts(when);
  const get = (type) => parts.find((p) => p.type === type).value;
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${hour}:${get('minute')}`;
};

/**
 * Canonicalises a user-typed time to 'HH:MM', or returns null if it isn't a time.
 * The entry form accepts free text, so '7:30' and '7.30' need to survive and
 * compare equal to the zero-padded value localHHMM produces.
 */
export const normalizeHHMM = (raw) => {
  if (typeof raw !== 'string') return null;
  const m = raw.trim().match(/^(\d{1,2})[:.\s]?(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
};

/** True if `tz` is a timezone this runtime understands. */
export const isValidTz = (tz) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};
