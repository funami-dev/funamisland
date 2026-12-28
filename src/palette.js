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
  sea:     ['#12305c', '#18497a', '#206a97', '#2e92b0', '#52b9bf', '#9adccf', '#f2fbf0'],
  sand:    ['#4a3a4e', '#7a5f5c', '#a98868', '#d0b07c', '#ead29a', '#f8ebc0'],
  cliff:   ['#2a2438', '#463a4a', '#6a5859', '#8f7a6c', '#b59f86', '#d8c6a4'],
  straw:   ['#4a3230', '#7a5436', '#aa7c3c', '#d2a648', '#ecca66', '#f8e79c'],
  timber:  ['#2c1a26', '#4f2630', '#7a3435', '#a04a3e', '#c26a50', '#e09a74'],
  paint:   ['#1c2748', '#2b4268', '#3f6488', '#5f8aa6', '#90b4c0', '#cfe2de'],
  fall:    ['#1d4470', '#2f7499', '#58a5bb', '#93cfd4', '#cdeee6', '#f6fdf4'],
  blossom: ['#5c2f55', '#8f4a75', '#c9729a', '#e9a3bd', '#f8d3dc', '#fff2f0'],
  skin:    ['#4a2a35', '#7d4a42', '#b57a5c', '#dda87e', '#f4cfa4', '#fde8c8'],
  umber:   ['#2a1a26', '#47292d', '#6b4037', '#8f5a45', '#b47c5c', '#d6a47e'],
  firefly: ['#5d7a2e', '#8fb03c', '#c6e04e', '#eaff7a', '#fbffc8', '#ffffff'],
  glow:    ['#8a3b2c', '#c9662f', '#f09b3e', '#fbc95c', '#ffe08a', '#fff3c4'],
  amber:   ['#2e1a2e', '#5a3030', '#8e4f30', '#c27a34', '#e3a53f', '#f3cd5e', '#fbe894'],
  rust:    ['#2c1530', '#561f35', '#862f35', '#b44a36', '#d36b3c', '#e8934e', '#f5bf78'],
  gold:    ['#2a2334', '#4f4134', '#7d6a33', '#ab9237', '#cfb544', '#e8d463', '#f7ec9c'],
  snow:    ['#39406c', '#5f6c9a', '#8b9cc0', '#b0c1d8', '#cddbe8', '#e3edf3', '#f8fbf8'],
};
/** Wiesenfarben der anderen Jahreszeiten, gras und meadow im Sommer stehen oben. */
const GREENS = {
  spring: ['#15333a', '#19503f', '#257645', '#3f9445', '#6cb447', '#a0cf52', '#d6ea74'],
  autumn: ['#1f2c36', '#304038', '#50593c', '#75763f', '#9b9244', '#bdac52', '#dfce74'],
  winter: ['#1c2b3b', '#2c4044', '#4a5c4c', '#6a7756', '#8b9362', '#abae76', '#d0cf99'],
};
const SELF_LIT = new Set(['glow', 'firefly']); // leuchten selbst, die Tageszeit färbt sie nicht
const GREY = [0.9, 1, 1.12]; // Farbstich unter Wolken
const HAZE = [0.8, 0.86, 0.9];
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
const TINTS = Object.fromEntries(Object.entries(GREENS).map(([name, list]) => [name, list.map(rgb)]));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Farbe [r, g, b] einer Rampe bei gegebener Helligkeit (0 bis 1), ohne Tageszeit. */
export function tone(ramp, value) { return colors[ramp][Math.max(0, Math.min(LENGTHS[ramp] - 1, Math.floor(value * LENGTHS[ramp])))]; }

// Tageszeiten: Tönung der Schatten und Lichter, Kraft der Lichtquelle.
const TIMES = [
  { h: 0,    dark: [.42, .5, .85],   light: [.5, .62, .95], sun: .7 },
  { h: 5,    dark: [.5, .52, .85],   light: [.62, .66, .95], sun: .7 },
  { h: 7,    dark: [.85, .75, 1],    light: [1.1, .92, .8], sun: .95 },
  { h: 10,   dark: [.95, .97, 1.05], light: [1.02, 1, .95], sun: 1 },
  { h: 15,   dark: [.95, .97, 1.05], light: [1.02, 1, .95], sun: 1 },
  { h: 18,   dark: [.86, .7, .95],   light: [1.14, .88, .68], sun: .98 },
  { h: 20.5, dark: [.5, .5, .85],    light: [.62, .64, .95], sun: .7 },
  { h: 24,   dark: [.42, .5, .85],   light: [.5, .62, .95], sun: .7 },
];

/** Fertig getönte Farben für eine Uhrzeit, Bewölkung (0 bis 1) und Jahreszeit: pro Rampe eine Zeile, links normal, rechts im Lampenschein. */
export function grade(hour, cover = 0, { bloom, turn, bare, snow } = { bloom: 0, turn: 0, bare: 0, snow: 0 }) {
  const winter = Math.max(bare, snow), greens = [['spring', bloom * 0.6], ['autumn', turn * 0.85], ['winter', winter * 0.8]];
  const seasonal = (c, l) => greens.reduce((v, [name, k]) => mix(v, TINTS[name][l], k), c);
  const i = Math.max(1, TIMES.findIndex((k) => k.h >= hour));
  const a = TIMES[i - 1], b = TIMES[i], t = (hour - a.h) / (b.h - a.h);
  const dark = mix(a.dark, b.dark, t), light = mix(a.light, b.light, t);
  const pixels = new Uint8Array(colors.length * LEVELS * 2 * 4);
  const set = (row, col, c) => pixels.set([...c.map((v) => Math.max(0, Math.min(255, Math.round(v)))), 255], (row * LEVELS * 2 + col) * 4);
  colors.forEach((ramp, r) => ramp.forEach((c, l) => {
    if (r === RAMP.grass || r === RAMP.meadow) c = seasonal(c, l);
    const tint = selfLit[r] ? [1, 1, 1] : mix(dark, light, l / (ramp.length - 1));
    const own = c.map((v, k) => v * tint[k]), grey = own[0] * 0.3 + own[1] * 0.55 + own[2] * 0.15, dull = selfLit[r] ? 0 : cover;
    set(r, l, own.map((v, k) => (v + (grey * GREY[k] - v) * dull * 0.42) * (1 - dull * 0.12)));
    set(r, l + LEVELS, c.map((v, k) => v * (selfLit[r] ? 1 : LAMP_TINT[k])));
  }));
  return {
    pixels, rows: colors.length,
    haze: HAZE.map((v, k) => v * Math.min(1, light[k]) ** 1.6), // Farbe von Nebel und Regen
    sun: a.sun + (b.sun - a.sun) * t,
  };
}
