/**
 * The Wheel of the Year: the eight witchcraft sabbats, Northern Hemisphere.
 *
 * Four are fixed calendar dates. The other four ARE the solstices and
 * equinoxes, which drift by up to two days between years and land on different
 * calendar days in different timezones: the 2028 spring equinox is 20 March in
 * London and 19 March in New York. So those are computed, not hardcoded.
 *
 * The maths is Jean Meeus, "Astronomical Algorithms", chapter 27: a polynomial
 * for the mean instant plus 24 periodic corrections. It is good to about a
 * minute for years 2000-3000. sabbats.test.mjs checks it against published
 * times from the US National Weather Service.
 */
import { localDate, localHHMM } from './time.js';

/** Mean instant, as coefficients of ((year - 2000) / 1000) ** n. */
const MEAN_INSTANT = {
  march:     [2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057],
  june:      [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003],
  september: [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078],
  december:  [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032],
};

/** Periodic corrections: [amplitude, phase in degrees, rate in degrees per century]. */
const PERIODIC = [
  [485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186],
  [182, 27.85, 445267.112], [156, 73.14, 45036.886], [136, 171.52, 22518.443],
  [77, 222.54, 65928.934], [74, 296.72, 3034.906], [70, 243.58, 9037.513],
  [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226],
  [45, 247.54, 29929.562], [44, 325.15, 31555.956], [29, 60.93, 4443.417],
  [18, 155.12, 67555.328], [17, 288.79, 4562.452], [16, 198.04, 62894.029],
  [14, 199.76, 31436.921], [12, 95.39, 14577.848], [12, 287.11, 31931.756],
  [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074],
];

/**
 * Meeus works in Terrestrial Time, which runs ahead of UTC by this much. It has
 * barely moved from 69s for years, and drifting a few seconds is harmless here.
 */
const TT_MINUS_UTC_MS = 69_000;
const UNIX_EPOCH_JD = 2440587.5;
const DAY_MS = 86_400_000;

const cosDeg = (deg) => Math.cos((deg * Math.PI) / 180);

/** The instant of an equinox or solstice, as a Date. */
export const solarEvent = (year, which) => {
  const y = (year - 2000) / 1000;
  const mean = MEAN_INSTANT[which].reduce((sum, c, n) => sum + c * y ** n, 0);
  const t = (mean - 2451545) / 36525;
  const w = 35999.373 * t - 2.47;
  const lambda = 1 + 0.0334 * cosDeg(w) + 0.0007 * cosDeg(2 * w);
  const s = PERIODIC.reduce((sum, [a, b, c]) => sum + a * cosDeg(b + c * t), 0);
  const jd = mean + (0.00001 * s) / lambda;
  return new Date((jd - UNIX_EPOCH_JD) * DAY_MS - TT_MINUS_UTC_MS);
};

/** `solar` sabbats are computed; `day` ones are the same 'MM-DD' every year. */
const WHEEL = [
  { key: 'imbolc', name: 'Imbolc', day: '02-01', sticker: 'candle',
    blurb: 'First stirrings of spring. Candles, cleansing and Brigid.' },
  { key: 'ostara', name: 'Ostara', solar: 'march', event: 'Spring equinox', sticker: 'egg',
    blurb: 'Day and night in balance, with the light growing.' },
  { key: 'beltane', name: 'Beltane', day: '05-01', sticker: 'bonfire',
    blurb: 'Bonfires and blossom for the start of summer.' },
  { key: 'litha', name: 'Litha', solar: 'june', event: 'Summer solstice', sticker: 'sun',
    blurb: 'Midsummer. The longest day of the year.' },
  { key: 'lughnasadh', name: 'Lughnasadh', day: '08-01', sticker: 'wheat',
    blurb: 'Also called Lammas. First grain, first bread.' },
  { key: 'mabon', name: 'Mabon', solar: 'september', event: 'Autumn equinox', sticker: 'apple',
    blurb: 'Second harvest. Balance again, with the dark growing.' },
  { key: 'samhain', name: 'Samhain', day: '10-31', sticker: 'pumpkin',
    blurb: 'The veil is thin. A night for honouring the dead.' },
  { key: 'yule', name: 'Yule', solar: 'december', event: 'Winter solstice', sticker: 'evergreen',
    blurb: 'The longest night, and the return of the sun.' },
];

/**
 * The eight sabbats of `year` in date order, each on the calendar day it falls
 * in `tz`. Solar ones also carry `event` and the local `time` it happens.
 */
export const sabbatsForYear = (year, tz) => {
  // The coefficients above are only valid for this range.
  if (year < 2000 || year > 2999) return [];
  return WHEEL.map(({ solar, day, event, ...rest }) => {
    if (!solar) return { ...rest, date: `${year}-${day}`, event: null, time: null };
    const at = solarEvent(year, solar);
    return { ...rest, date: localDate(tz, at).date, event, time: localHHMM(tz, at) };
  });
};
