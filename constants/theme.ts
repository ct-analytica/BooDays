export interface ColorScheme {
  bg: string;
  bgCard: string;
  bgCardLight: string;
  border: string;
  borderAccent: string;
  purple: string;
  purpleLight: string;
  purplePale: string;
  pink: string;
  pinkLight: string;
  teal: string;
  tealDark: string;
  white: string;
  text: string;
  textMuted: string;
  black: string;
  gold: string;
}

/**
 * The one palette. Mostly Boo's 16-colour set, with the near-blacks borrowed
 * from his 64-colour ramps, which the 16-set has no true dark for.
 *
 * Several of these are used as BACKGROUNDS behind light text, not just as
 * borders — see server/palette.test.mjs, which fails the build if any of them
 * drops below WCAG AA contrast against the text drawn on it.
 */
export const COLORS: ColorScheme = {
  bg:           '#24222E',
  bgCard:       '#352B40',
  bgCardLight:  '#4B4659',
  border:       '#653D48',
  borderAccent: '#CC925E',
  purple:       '#535C89',
  purpleLight:  '#7B99C8',
  purplePale:   '#99D4E6',
  pink:         '#F09884',
  pinkLight:    '#D8B1A1',
  teal:         '#76C379',
  tealDark:     '#508D76',
  white:        '#FCECD1',
  text:         '#F0E9C9',
  textMuted:    '#C2B5A9',
  black:        '#16002A',
  gold:         '#DACB80',
};

/**
 * Per-section card borders. Kept distinct: real wayfinding on a long scroll.
 *
 * These reference COLORS rather than repeating hexes. They used to be literals,
 * and `pomodoro` was still '#BE7979' — the old pink, left behind when that slot
 * was lightened for contrast. A palette the theme can drift away from is not a
 * palette.
 */
export const SECTION_COLORS = {
  time:     COLORS.purpleLight,
  pomodoro: COLORS.pink,
  schedule: COLORS.teal,
  calendar: COLORS.purplePale,
  habits:   COLORS.gold,
} as const;

/** Display face: title, section labels, the clock. No lowercase, no hinting. */
export const PIXEL_FONT = 'PressStart2P_400Regular';

/**
 * Body face. Press Start 2P has no lowercase and is unreadable below ~10px,
 * which is why every label in this app used to SHOUT at fontSize 5-7. Pixelify
 * Sans has real lowercase and stays legible small, so body copy can be sentence
 * case at a size you can actually read at 05:30.
 */
export const BODY_FONT = 'PixelifySans_400Regular';
