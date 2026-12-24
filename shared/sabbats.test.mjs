/**
 * Sabbat dates: node shared/sabbats.test.mjs
 *
 * Expected instants are the US National Weather Service's published table:
 * https://www.weather.gov/dvn/Climate_Astronomical_Seasons
 */
import { sabbatsForYear, solarEvent } from './sabbats.js';
import { getSticker } from './stickers.js';

let pass = 0;
let fail = 0;
const eq = (label, actual, expected) => {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label}\n         got      ${a}\n         expected ${e}`); }
};

const PUBLISHED = {
  2026: ['03-20T14:46', '06-21T08:24', '09-23T00:05', '12-21T20:50'],
  2027: ['03-20T20:25', '06-21T14:11', '09-23T06:02', '12-22T02:42'],
  2028: ['03-20T02:17', '06-20T20:02', '09-22T11:45', '12-21T08:19'],
  2029: ['03-20T08:02', '06-21T01:48', '09-22T17:38', '12-21T14:14'],
  2030: ['03-20T13:52', '06-21T07:31', '09-22T23:27', '12-21T20:09'],
};

console.log('\nsolstices and equinoxes land within 2 minutes of the published times');
for (const [year, times] of Object.entries(PUBLISHED)) {
  ['march', 'june', 'september', 'december'].forEach((which, i) => {
    const off = Math.abs(solarEvent(Number(year), which) - new Date(`${year}-${times[i]}:00Z`));
    eq(`${year} ${which}`, off <= 120_000, true);
  });
}

const dates = (year, tz) =>
  Object.fromEntries(sabbatsForYear(year, tz).map((s) => [s.key, s.date.slice(5)]));

console.log('\nthe wheel for 2027 in New York');
eq('all eight, in order', dates(2027, 'America/New_York'), {
  imbolc: '02-01', ostara: '03-20', beltane: '05-01', litha: '06-21',
  lughnasadh: '08-01', mabon: '09-23', samhain: '10-31', yule: '12-21',
});

console.log('\nthe same solstice falls on different days in different zones');
eq('Yule 2027 in London', dates(2027, 'Europe/London').yule, '12-22');
eq('Ostara 2028 in New York', dates(2028, 'America/New_York').ostara, '03-19');
eq('Ostara 2028 in London', dates(2028, 'Europe/London').ostara, '03-20');
eq('fixed days ignore the zone', dates(2027, 'Asia/Tokyo').samhain, '10-31');

console.log('\ndetails');
eq('every sabbat has a sticker that exists',
  sabbatsForYear(2027, 'UTC').filter((s) => !getSticker(s.sticker)).map((s) => s.key), []);
eq('solar sabbats carry a local time',
  sabbatsForYear(2026, 'America/New_York').find((s) => s.key === 'yule').time, '15:50');
eq('years outside the formula give nothing', sabbatsForYear(1999, 'UTC'), []);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
