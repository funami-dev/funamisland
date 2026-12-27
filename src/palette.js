// Farbrampen von dunkel nach hell. Schatten kippen ins Blaue, Lichter ins Gelbe
// ("hue shifting"). Objekte nennen nur die Rampe, die Stufe bestimmt das Licht.

const RAMPS = {
  grass:   ['#16303b', '#1b4641', '#266046', '#3f7f46', '#669f48', '#94bd52', '#c9d971'],
  meadow:  ['#1d3338', '#2a4a3c', '#456640', '#6b8543', '#94a34c', '#bcbf5d', '#e2da83'],
  leaf:    ['#10213a', '#143643', '#1b4f49', '#2a6d48', '#4a8c45', '#7cad48', '#b6cf5e'],
  bark:    ['#241a2e', '#3d2733', '#5b3a39', '#7d5543', '#a37a55', '#c9a673'],
  soil:    ['#241a30', '#402a38', '#63403f', '#865a48', '#a97c59', '#c8a274'],
  stone:   ['#2b2c42', '#454a5e', '#686f7d', '#8f969a', '#b9bdb4', '#dcdccb'],
  white:   ['#46507a', '#7884a6', '#aab4c6', '#dbe0dd', '#f6f3e2', '#fffdf2'],
  yellow:  ['#5c3d3a', '#8f5f3a', '#c48a38', '#e8b53f', '#f7d65c', '#fdeb95'],
  plaster: ['#4a3f5a', '#7b6872', '#ae9888', '#d6c29f', '#eddfbc', '#fbf4dc'],
  tile:    ['#381b33', '#5e2737', '#8c3a3b', '#b8543f', '#d87c50', '#eda873'],
  slate:   ['#1c2140', '#2c3658', '#435276', '#637795', '#8ea3b5', '#c0cfd2'],
  glass:   ['#1b2745', '#2b4468', '#46709a', '#7fb0cc', '#c4e6ea'],
  path:    ['#38283a', '#5c4746', '#876b54', '#ad8d66', '#cdb182', '#e6d4a6'],
  water:   ['#14284f', '#1d4470', '#2a6a92', '#3f92ad', '#6fbcc4', '#b4e2dc', '#f2fbf0'],
  fall:    ['#1d4470', '#2f7499', '#58a5bb', '#93cfd4', '#cdeee6', '#f6fdf4'],
  blossom: ['#5c2f55', '#8f4a75', '#c9729a', '#e9a3bd', '#f8d3dc', '#fff2f0'],
  skin:    ['#4a2a35', '#7d4a42', '#b57a5c', '#dda87e', '#f4cfa4', '#fde8c8'],
  umber:   ['#2a1a26', '#47292d', '#6b4037', '#8f5a45', '#b47c5c', '#d6a47e'],
  firefly: ['#5d7a2e', '#8fb03c', '#c6e04e', '#eaff7a', '#fbffc8', '#ffffff'],
  glow:    ['#8a3b2c', '#c9662f', '#f09b3e', '#fbc95c', '#ffe08a', '#fff3c4'],
};
const SELF_LIT = new Set(['glow', 'firefly']); // leuchten selbst, die Tageszeit färbt sie nicht
const LAMP_TINT = [1.08, 0.84, 0.58]; // Farbe des Lampenlichts

export const RAMP = {}; // Name -> Index
export const LEVELS = 8; // Plätze pro Rampe in der Nachschlagetabelle
export const LENGTHS = [];
const colors = [];
const selfLit = [];
for (const [name, list] of Object.entries(RAMPS)) {
  RAMP[name] = LENGTHS.length;
  LENGTHS.push(list.length);
  colors.push(list.map(rgb));
  selfLit.push(SELF_LIT.has(name));
}

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const pack = (c) => {
  const [r, g, b] = c.map((v) => Math.max(0, Math.min(255, Math.round(v))));
  return (255 << 24) | (b << 16) | (g << 8) | r;
};

// Tageszeiten: Tönung der Schatten und Lichter, Himmel oben/unten, Kraft der Lichtquelle.
const TIMES = [
  { h: 0,    dark: [.42, .5, .85],   light: [.5, .62, .95],   top: '#0d1230', low: '#26305c', sun: .7 },
  { h: 5,    dark: [.5, .52, .85],   light: [.62, .66, .95],  top: '#1a1f48', low: '#5b4a78', sun: .7 },
  { h: 7,    dark: [.85, .75, 1],    light: [1.1, .92, .8],   top: '#5a6ca6', low: '#f0b08e', sun: .95 },
  { h: 10,   dark: [.95, .97, 1.05], light: [1.02, 1, .95],   top: '#4f9ccb', low: '#b5e0dc', sun: 1 },
  { h: 15,   dark: [.95, .97, 1.05], light: [1.02, 1, .95],   top: '#4f9ccb', low: '#b5e0dc', sun: 1 },
  { h: 18,   dark: [.86, .7, .95],   light: [1.14, .88, .68], top: '#51558f', low: '#f29a72', sun: .98 },
  { h: 20.5, dark: [.5, .5, .85],    light: [.62, .64, .95],  top: '#1c1f4a', low: '#614a7c', sun: .7 },
  { h: 24,   dark: [.42, .5, .85],   light: [.5, .62, .95],   top: '#0d1230', low: '#26305c', sun: .7 },
];

/** Fertig getönte Farben für eine Uhrzeit. */
export function grade(hour) {
  const i = Math.max(1, TIMES.findIndex((k) => k.h >= hour));
  const a = TIMES[i - 1], b = TIMES[i], t = (hour - a.h) / (b.h - a.h);
  const dark = mix(a.dark, b.dark, t), light = mix(a.light, b.light, t);
  const table = new Uint32Array(colors.length * LEVELS);
  const warm = new Uint32Array(colors.length * LEVELS); // dieselben Farben im Lampenschein
  colors.forEach((ramp, r) => ramp.forEach((c, l) => {
    const tint = selfLit[r] ? [1, 1, 1] : mix(dark, light, l / (ramp.length - 1));
    table[r * LEVELS + l] = pack(c.map((v, k) => v * tint[k]));
    warm[r * LEVELS + l] = pack(c.map((v, k) => v * (selfLit[r] ? 1 : LAMP_TINT[k])));
  }));
  return {
    table,
    warm,
    top: mix(rgb(a.top), rgb(b.top), t),
    low: mix(rgb(a.low), rgb(b.low), t),
    sun: a.sun + (b.sun - a.sun) * t,
  };
}
