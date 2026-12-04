/**
 * Palette A — the 64-colour set, split into its seven shading ramps.
 *
 * Reference material for sprite work, not UI slots: pixel artists shade along a
 * ramp (a dark-to-light ladder for one material) rather than picking unrelated
 * colours. Nothing imports this yet; it exists so new art matches the set.
 */
export const RAMPS: Record<string, string[]> = {
  // dusk: deep plum through to warm peach
  dusk:   ['#16002A', '#401B34', '#542439', '#752E37', '#A25845', '#D29465', '#E4C996', '#EAE4CC'],
  // wine: purple-reds for highlights and blush
  wine:   ['#4A004B', '#661453', '#811350', '#B43E5A', '#DB6B6B', '#F09884'],
  // stone: blue-greys, cold surfaces
  stone:  ['#0D171F', '#2E4659', '#435D73', '#5E788C', '#7A95A7', '#99B0BF', '#B4C5D1'],
  // wood: browns and tans
  wood:   ['#5C1E1C', '#78362A', '#915237', '#AD7044', '#C78C58', '#E0AB72', '#EBC48A'],
  // ash: warm neutral greys to cream
  ash:    ['#241F20', '#332727', '#452E3F', '#5D4550', '#7B6268', '#9C807E', '#C3A79C', '#DBC9B4', '#FCECD1'],
  // slate: cool neutrals
  slate:  ['#1F1C1A', '#302B28', '#463F3A', '#57504B', '#68605B', '#8A817C', '#A39D97',
           '#40414F', '#525562', '#777F8C', '#959EA6', '#B0BEC5', '#C5CDD0', '#EEF2F3'],
  // fire: near-black through to flame orange
  fire:   ['#03071E', '#370617', '#6A040F', '#9D0208', '#D00000', '#DC2F02', '#E85D04', '#F48C06'],
};
