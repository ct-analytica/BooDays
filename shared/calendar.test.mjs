/** Calendar dates and reminder timing: node shared/calendar.test.mjs */
import {
  addDays, isValidDate, MAX_REMIND_DAYS, monthGrid, REMIND_OPTIONS, reminderMoment, reminderText,
} from './calendar.js';

let pass = 0;
let fail = 0;
const eq = (label, actual, expected) => {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label}\n         got      ${a}\n         expected ${e}`); }
};

console.log('\nisValidDate');
eq('a real date', isValidDate('2027-02-28'), true);
eq('Feb 29 in a leap year', isValidDate('2028-02-29'), true);
eq('Feb 29 otherwise', isValidDate('2027-02-29'), false);
eq('month 13', isValidDate('2027-13-01'), false);
eq('unpadded', isValidDate('2027-2-1'), false);
eq('undefined', isValidDate(undefined), false);

console.log('\naddDays');
eq('over new year', addDays('2026-12-31', 1), '2027-01-01');
eq('across a DST change', addDays('2027-03-13', 2), '2027-03-15');

console.log('\nmonthGrid');
const feb = monthGrid(2027, 2); // starts on a Monday
eq('weeks start on Sunday', feb[0], [null, '2027-02-01', '2027-02-02', '2027-02-03',
  '2027-02-04', '2027-02-05', '2027-02-06']);
eq('leap February has 29 days', monthGrid(2028, 2).flat().filter(Boolean).length, 29);
eq('every week has seven cells', monthGrid(2027, 5).every((w) => w.length === 7), true);

console.log('\nreminderMoment');
const at = (date, time, remind) => reminderMoment({ date, time, remind });
eq('none', at('2027-02-01', '14:00', null), null);
eq('at the time', at('2027-02-01', '14:00', 0), { date: '2027-02-01', time: '14:00' });
eq('10 minutes before midnight rolls back a day',
  at('2027-01-01', '00:05', 10), { date: '2026-12-31', time: '23:55' });
eq('a day before', at('2027-03-01', '08:00', 1440), { date: '2027-02-28', time: '08:00' });
eq('a day before keeps the clock time when the clocks change',
  at('2027-03-14', '09:00', 1440), { date: '2027-03-13', time: '09:00' });
eq('all-day counts from 09:00', at('2027-02-01', null, 0), { date: '2027-02-01', time: '09:00' });
eq('the scheduler looks far enough ahead',
  Math.max(...REMIND_OPTIONS) <= MAX_REMIND_DAYS * 1440, true);

console.log('\nreminderText');
const text = (date, time) => reminderText({ date, time, title: 'tea' }, '2027-02-01');
eq('today, timed', text('2027-02-01', '14:00'), '14:00 — tea');
eq('today, all day', text('2027-02-01', null), 'Today — tea');
eq('tomorrow', text('2027-02-02', '14:00'), 'Tomorrow 14:00 — tea');
eq('next week', text('2027-02-08', null), 'Mon, Feb 8 — tea');

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
