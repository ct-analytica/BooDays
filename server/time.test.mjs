import { localDate, localHHMM, normalizeHHMM, isValidTz } from './time.js';

let pass = 0;
let fail = 0;
const eq = (label, actual, expected) => {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label}\n         got      ${a}\n         expected ${e}`); }
};

const TZ = 'America/New_York';

console.log('\nnormalizeHHMM — the entry form accepts free text');
eq("'07:30'", normalizeHHMM('07:30'), '07:30');
eq("'7:30'  zero-pads", normalizeHHMM('7:30'), '07:30');
eq("'7.30'  dot separator", normalizeHHMM('7.30'), '07:30');
eq("'730'   no separator", normalizeHHMM('730'), '07:30');
eq("' 7:30 ' trims", normalizeHHMM(' 7:30 '), '07:30');
eq("'00:00' midnight", normalizeHHMM('00:00'), '00:00');
eq("'23:59'", normalizeHHMM('23:59'), '23:59');
eq("'24:00' rejected", normalizeHHMM('24:00'), null);
eq("'12:60' rejected", normalizeHHMM('12:60'), null);
eq("'abc'   rejected", normalizeHHMM('abc'), null);
eq("''      rejected", normalizeHHMM(''), null);
eq("'5'     rejected", normalizeHHMM('5'), null);
eq('undefined rejected', normalizeHHMM(undefined), null);

console.log('\nlocalDate — day boundaries in EST, not UTC');
// 2026-01-02 is a Friday. 04:00Z on the 3rd is still 23:00 Fri the 2nd in New York.
eq('23:00 Fri EST stays Friday the 2nd',
  localDate(TZ, new Date('2026-01-03T04:00:00Z')),
  { date: '2026-01-02', weekday: 'Fri', isWeekend: false });
// 05:00Z on the 3rd is 00:00 Sat the 3rd in New York.
eq('00:00 Sat EST rolls to Saturday the 3rd',
  localDate(TZ, new Date('2026-01-03T05:00:00Z')),
  { date: '2026-01-03', weekday: 'Sat', isWeekend: true });
eq('Sunday is a weekend',
  localDate(TZ, new Date('2026-01-04T17:00:00Z')).isWeekend, true);
eq('Monday is not',
  localDate(TZ, new Date('2026-01-05T17:00:00Z')).isWeekend, false);

console.log('\nlocalHHMM — midnight must read 00:00, not 24:00');
eq('midnight EST', localHHMM(TZ, new Date('2026-01-03T05:00:00Z')), '00:00');
eq('00:30 EST',    localHHMM(TZ, new Date('2026-01-03T05:30:00Z')), '00:30');
eq('05:30 EST (the wake-up entry)', localHHMM(TZ, new Date('2026-01-03T10:30:00Z')), '05:30');
eq('20:00 EST (the read entry)',    localHHMM(TZ, new Date('2026-01-04T01:00:00Z')), '20:00');
eq('noon EST',     localHHMM(TZ, new Date('2026-01-03T17:00:00Z')), '12:00');

console.log('\nDST — America/New_York springs forward 2026-03-08 at 02:00');
// 06:30Z = 01:30 EST (before the jump); 07:00Z = 03:00 EDT (after).
eq('01:30 before the jump', localHHMM(TZ, new Date('2026-03-08T06:30:00Z')), '01:30');
eq('03:00 right after the jump', localHHMM(TZ, new Date('2026-03-08T07:00:00Z')), '03:00');
console.log('  note: 02:00–02:59 does not exist on 2026-03-08, so an entry at 02:30');
console.log('        cannot fire that day. Acceptable, but worth knowing.');

console.log('\nisValidTz');
eq('America/New_York', isValidTz('America/New_York'), true);
eq('UTC', isValidTz('UTC'), true);
eq('Not/AZone', isValidTz('Not/AZone'), false);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
