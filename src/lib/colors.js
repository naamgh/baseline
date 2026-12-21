// Monotone palette: everything is white at different strengths, like iOS widgets.
// Sports are told apart by shade, not hue. Colour is kept only for small good/bad cues.
const W = (a) => `rgba(255,255,255,${a})`;
const tone = (c) => ({ c, g: [c, c] });
export const C = {
  run: tone('#FFFFFF'),
  ride: tone('#9EA3AE'),
  swim: tone('#C9CCD3'),
  strength: tone('#70757F'),
  walk: tone('#5B606A'),
  other: tone('#474B53'),
  sleep: tone('#FFFFFF'),
  recovery: tone('#FFFFFF'),
  heart: tone('#FFFFFF'),
  load: tone('#FFFFFF'),
  goal: tone('#FFFFFF'),
  health: tone('#FFFFFF'),
  muted: tone('#8E939C'),
};
export const SHADE = { strong: '#FFFFFF', mid: '#A9AEB8', soft: '#6C717B', faint: W(0.16) };
export const GOOD = '#30D158';
export const BAD = '#FF453A';
export const sportColor = (s) => (C[s] || C.other).c;
export const SPORTS = ['run', 'ride', 'swim', 'strength', 'walk', 'other'];
export const SPORT_LABEL = { run: 'Run', ride: 'Ride', swim: 'Swim', strength: 'Strength', walk: 'Walk', other: 'Other' };
export const grad = () => 'linear-gradient(135deg, rgba(255,255,255,0.18), rgba(255,255,255,0.04))';
export const SLEEP_STAGES = [
  { key: 'deep', label: 'Deep', color: '#FFFFFF' },
  { key: 'rem', label: 'REM', color: '#B9BDC6' },
  { key: 'light', label: 'Light', color: '#6C717B' },
  { key: 'awake', label: 'Awake', color: '#3A3E46' },
];
export const ZONE_SHADES = ['#4A4E57', '#6C717B', '#9EA3AE', '#D0D3D9', '#FFFFFF'];
