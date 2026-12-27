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
};

export const RAMP = {}; // Name -> Index
export const LEVELS = 8; // Plätze pro Rampe in der Nachschlagetabelle
export const LENGTHS = [];
const colors = [];
for (const [name, list] of Object.entries(RAMPS)) {
  RAMP[name] = LENGTHS.length;
  LENGTHS.push(list.length);
  colors.push(list.map(rgb));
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
  colors.forEach((ramp, r) => ramp.forEach((c, l) => {
    const tint = mix(dark, light, l / (ramp.length - 1));
    table[r * LEVELS + l] = pack(c.map((v, k) => v * tint[k]));
  }));
  return {
    table,
    top: mix(rgb(a.top), rgb(b.top), t),
    low: mix(rgb(a.low), rgb(b.low), t),
    sun: a.sun + (b.sun - a.sun) * t,
  };
}
