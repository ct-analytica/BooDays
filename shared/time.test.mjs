/**
 * Day/time math shared by the client and the reminder scheduler.
 *
 * These two MUST agree: the server decides when a reminder fires from the
 * account's timezone, so if the UI computes "today" or "is it the weekend" in a
 * different zone, the schedule a user sees is not the schedule that fires.
 *
 *   node shared/time.test.mjs
 */
import { localDate, localHHMM, minutesOfDay, normalizeHHMM, isValidTz } from './time.js';

let pass = 0;
let fail = 0;
const eq = (label, actual, expected) => {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label}\n         got      ${a}\n         expected ${e}`); }
};

const NY = 'America/New_York';
const TOKYO = 'Asia/Tokyo';

// One instant that lands on different calendar days, and different sides of the
// weekend boundary, depending on the zone. 2026-11-21 is a Saturday.
const INSTANT = new Date('2026-11-21T02:00:00Z');

console.log('\nthe same instant resolves per timezone, not to one hardcoded zone');
eq('New York: still Friday the 20th',
  localDate(NY, INSTANT), { date: '2026-11-20', weekday: 'Fri', isWeekend: false });
eq('Tokyo: already Saturday the 21st',
  localDate(TOKYO, INSTANT), { date: '2026-11-21', weekday: 'Sat', isWeekend: true });

console.log('\nweekend detection follows the zone');
eq('New York is on a weekday', localDate(NY, INSTANT).isWeekend, false);
eq('Tokyo is on a weekend',    localDate(TOKYO, INSTANT).isWeekend, true);

console.log('\nwall clock follows the zone');
eq('New York reads 21:00', localHHMM(NY, INSTANT), '21:00');
eq('Tokyo reads 11:00',    localHHMM(TOKYO, INSTANT), '11:00');

console.log('\nminutesOfDay drives the day-progress bar and up-next ordering');
eq('New York: 21*60',  minutesOfDay(NY, INSTANT), 1260);
eq('Tokyo: 11*60',     minutesOfDay(TOKYO, INSTANT), 660);
eq('midnight is 0',    minutesOfDay(NY, new Date('2026-11-21T05:00:00Z')), 0);
eq('23:59 is 1439',    minutesOfDay(NY, new Date('2026-11-21T04:59:00Z')), 1439);

console.log('\nDST — America/New_York springs forward 2026-03-08 at 02:00');
// 06:30Z = 01:30 EST (before the jump); 07:00Z = 03:00 EDT (after).
eq('01:30 before the jump', localHHMM(NY, new Date('2026-03-08T06:30:00Z')), '01:30');
eq('03:00 right after',     localHHMM(NY, new Date('2026-03-08T07:00:00Z')), '03:00');
eq('minutesOfDay tracks the jump', minutesOfDay(NY, new Date('2026-03-08T07:00:00Z')), 180);
console.log('  note: 02:00-02:59 does not exist on 2026-03-08, so an entry at 02:30');
console.log('        cannot fire that day. Documented in DEPLOY.md.');

console.log('\nday boundaries land on the right side of midnight');
eq('23:00 Fri EST stays Friday',
  localDate(NY, new Date('2026-01-03T04:00:00Z')),
  { date: '2026-01-02', weekday: 'Fri', isWeekend: false });
eq('00:00 Sat EST rolls over',
  localDate(NY, new Date('2026-01-03T05:00:00Z')),
  { date: '2026-01-03', weekday: 'Sat', isWeekend: true });
eq('Sunday is a weekend', localDate(NY, new Date('2026-01-04T17:00:00Z')).isWeekend, true);
eq('Monday is not',       localDate(NY, new Date('2026-01-05T17:00:00Z')).isWeekend, false);

console.log('\nUTC is handled too (not every user is in a DST zone)');
eq('UTC date',  localDate('UTC', INSTANT).date, '2026-11-21');
eq('UTC clock', localHHMM('UTC', INSTANT), '02:00');

console.log('\nnormalizeHHMM: the entry form accepts free text');
eq("'7:30' zero-pads", normalizeHHMM('7:30'), '07:30');
eq("'730' no separator", normalizeHHMM('730'), '07:30');
eq("'00:00' midnight", normalizeHHMM('00:00'), '00:00');
eq("'24:00' rejected", normalizeHHMM('24:00'), null);
eq("'12:60' rejected", normalizeHHMM('12:60'), null);
eq("'abc' rejected", normalizeHHMM('abc'), null);
eq('undefined rejected', normalizeHHMM(undefined), null);

console.log('\nisValidTz guards against a bad stored value');
eq('America/New_York', isValidTz(NY), true);
eq('Asia/Tokyo', isValidTz(TOKYO), true);
eq('Not/AZone', isValidTz('Not/AZone'), false);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
