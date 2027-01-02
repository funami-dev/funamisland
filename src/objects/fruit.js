// Was beim Schütteln vom Baum kommt, als kleine Pixelbilder, und das Laub, das mitfliegt.
import { RAMP } from '../palette.js';
import { BUGS } from '../bugs.js';
import { hash } from '../noise.js';
import { foliage } from '../season.js';
import { FRUIT, ownOf } from '../shake.js';
import { sprite } from '../sprite.js';
import { INSECTS } from './insects.js';

const k = [RAMP.bark, 0.2], g = [RAMP.leaf, 0.5];
const LOOKS = {
  apple: [['..kg.', '.aka.', 'aaaab', 'aaabb', '.abb.'], { a: [RAMP.tile, 0.46], b: [RAMP.tile, 0.26], k, g }],
  cherry: [['...kg', '..kk.', '.k..k', 'aa.aa', 'ab.ab'], { a: [RAMP.tile, 0.34], b: [RAMP.tile, 0.14], k, g }],
  nut: [['.gg.', 'aaab', 'aabb', '.ab.'], { a: [RAMP.umber, 0.5], b: [RAMP.umber, 0.3], g: [RAMP.straw, 0.4] }],
  twig: [['.......aa', '..a..aab.', '...aaab..', '.aaabb...', 'aabb.....'], { a: [RAMP.bark, 0.46], b: [RAMP.bark, 0.2] }],
};
const PULL = 9, HOP = 1.5; // Fallbeschleunigung und erster Hüpfer, in Kacheln

/** Höhe über dem Boden nach t Sekunden freiem Fall aus der Höhe high, mit zwei kleinen Hüpfern. */
export function dropped(high, t) {
  const land = Math.sqrt(2 * high / PULL);
  if (t < land) return high - PULL / 2 * t * t;
  let u = t - land;
  for (const v of [HOP, HOP / 2]) { if (u < 2 * v / PULL) return v * u - PULL / 2 * u * u; u -= 2 * v / PULL; }
  return 0;
}
/** Eine Frucht auf dem Weg nach unten, danach ein Fund im Gras. from: Stelle in der Krone, x, y, z: wo sie liegen bleibt, born: Spielsekunde. */
export function windfall({ k, x, y, z, from, born, i, tree }) {
  const [rows, colors] = LOOKS[k] ?? [INSECTS[k][0][0], INSECTS[k][1]], flip = hash(i, 5) < 0.5, high = Math.max(0.1, from[2] - z), long = Math.sqrt(2 * high / PULL);
  return {
    i, k, x, y, z, r: 1.5, h: high + 0.5, kind: 'find', tree, name: (FRUIT[k] ?? BUGS[k]).name, wide: rows[0].length / 2 + 1, high: rows.length + 2, down: born + long,
    live(g, { time }) {
      const t = time - born;
      if (t < 0) return;
      const u = Math.min(1, t / (long + 0.4));
      sprite(g, [from[0] + (x - from[0]) * u, from[1] + (y - from[1]) * u, z + 0.02 + dropped(high, t)], rows, colors, flip);
    },
  };
}

const LONG = 3.2;
/** Laub, Blüten oder Schnee, die beim Schütteln herabrieseln. season: Zustand der Natur beim Schütteln. */
export function flurry(tree, season, born) {
  const s = tree.r / 2.4, { color, bare, bloom } = foliage(ownOf(tree.x), season), snow = season.snow > 0.4, count = snow ? 46 : bare > 0.9 ? 0 : bloom > 0.3 ? 40 : season.turn > 0.4 ? 44 : 30;
  const ramp = snow ? RAMP.white : RAMP[bloom > 0.3 ? 'blossom' : color], bits = Array.from({ length: count }, (_, i) => {
    const a = hash(i, 11) * 6.283, d = Math.sqrt(hash(i, 12)) * 1.7 * s;
    return { x: tree.x + Math.cos(a) * d, y: tree.y + Math.sin(a) * d, z: (2.3 + hash(i, 13) * 2) * s, late: hash(i, 14) * 0.7, pace: snow ? 2.6 : 1.3 + hash(i, 15) * 0.9, w: hash(i, 16) * 6.283 };
  });
  return {
    x: tree.x, y: tree.y, r: 3.2 * s, h: 5 * s, kind: 'flurry', until: born + LONG,
    live(g, { time }) {
      for (const b of bits) {
        const t = time - born - b.late, z = b.z - t * b.pace;
        if (t < 0 || z < 0.03) continue;
        const q = snow ? 0 : Math.sin(t * 5 + b.w) * 0.16;
        g.project(b.x + q, b.y - q, z);
        const px = Math.round(g.px), py = Math.round(g.py), flat = snow || Math.sin(t * 9 + b.w) > 0;
        g.put(px, py, g.pc + 0.5, ramp, 0.62, g.sun[2]); g.put(px + (flat ? 1 : 0), py + (flat ? 0 : 1), g.pc + 0.5, ramp, 0.44, g.sun[2]);
      }
    },
  };
}
