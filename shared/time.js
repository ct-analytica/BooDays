/**
 * Day and time math, shared by the web client and the reminder scheduler.
 *
 * This is deliberately one module used by both sides. The server decides when a
 * reminder fires from the account's timezone; if the UI computed "today" or
 * "is it the weekend" in a different zone, the schedule a user sees would not be
 * the schedule that actually fires.
 *
 * Everything goes through Intl rather than Date's local-time methods, so the
 * result depends on the passed `tz` and never on the host's TZ setting.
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

const part = (parts, type) => parts.find((p) => p.type === type).value;

/** Returns { date: 'YYYY-MM-DD', weekday: 'Mon', isWeekend: boolean } in `tz`. */
export const localDate = (tz, when = new Date()) => {
  const parts = dateFormatter(tz).formatToParts(when);
  const weekday = part(parts, 'weekday');
  return {
    date: `${part(parts, 'year')}-${part(parts, 'month')}-${part(parts, 'day')}`,
    weekday,
    isWeekend: weekday === 'Sat' || weekday === 'Sun',
  };
};

/**
 * Wall-clock time in `tz` as 'HH:MM'. Some ICU versions render midnight as '24'
 * under hour12:false, so it is normalised back to '00' to match the 'HH:MM'
 * strings users type into the schedule.
 */
export const localHHMM = (tz, when = new Date()) => {
  const parts = timeFormatter(tz).formatToParts(when);
  const hour = part(parts, 'hour') === '24' ? '00' : part(parts, 'hour');
  return `${hour}:${part(parts, 'minute')}`;
};

/** Minutes since midnight in `tz`. Drives the day-progress bar and up-next. */
export const minutesOfDay = (tz, when = new Date()) => {
  const [h, m] = localHHMM(tz, when).split(':');
  return Number(h) * 60 + Number(m);
};

/**
 * Canonicalises a user-typed time to 'HH:MM', or null if it isn't a time.
 * The entry form accepts free text, so '7:30' and '7.30' must survive and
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
