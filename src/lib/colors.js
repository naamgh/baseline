// One hue per metric area. Each has a solid, a soft tint and a gradient pair.
export const C = {
  run: { c: '#FF8A3D', g: ['#FFB547', '#FF5E3A'] },
  ride: { c: '#4D9BFF', g: ['#5CE1FF', '#4D6BFF'] },
  swim: { c: '#2EE6D6', g: ['#7CFFE4', '#16B8D8'] },
  strength: { c: '#FF4FA3', g: ['#FF8AD0', '#E0338A'] },
  walk: { c: '#B6F04A', g: ['#DFFF7A', '#7FD12E'] },
  other: { c: '#A6B0C8', g: ['#D3DAEA', '#8691AD'] },
  sleep: { c: '#A07CFF', g: ['#C9A8FF', '#7A5CFF'] },
  recovery: { c: '#36E39A', g: ['#8CFFC9', '#18C27A'] },
  heart: { c: '#FF5C7A', g: ['#FF9AAE', '#F0365C'] },
  load: { c: '#FFC247', g: ['#FFE07A', '#FF9F1C'] },
  goal: { c: '#FFD84D', g: ['#FFF09A', '#FFB020'] },
  health: { c: '#5AD8FF', g: ['#A6F0FF', '#2CA8F0'] },
};
export const sportColor = (s) => (C[s] || C.other).c;
export const SPORTS = ['run', 'ride', 'swim', 'strength', 'walk', 'other'];
export const SPORT_LABEL = { run: 'Run', ride: 'Ride', swim: 'Swim', strength: 'Strength', walk: 'Walk', other: 'Other' };
export const grad = (k) => `linear-gradient(135deg, ${(C[k] || C.other).g[0]}, ${(C[k] || C.other).g[1]})`;
