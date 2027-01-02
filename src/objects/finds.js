// Was am Strand liegt, als kleine Pixelbilder.
import { RAMP } from '../palette.js';
import { hash } from '../noise.js';
import { sprite } from '../sprite.js';
import { FINDS } from '../beach.js';

const c = (ramp, a, b) => ({ a: [ramp, a], b: [ramp, b] });
const LOOKS = {
  cockle: [['.aaa.', 'abaab', 'babab', '.bab.'], c(RAMP.blossom, 0.4, 0.12)],
  snail: [['.aaa..', 'abbba.', 'abab.a', 'aabaaa', '.aaab.'], c(RAMP.umber, 0.42, 0.1)],
  scallop: [['..a.a..', '.ababa.', 'ababab.', '.ababa.', '..bbb..'], c(RAMP.white, 0.5, 0.1)],
  starfish: [['...a...', '...a...', 'aababaa', '.aabaa.', '.aa.aa.', 'aa...aa'], c(RAMP.tile, 0.3, 0.5)],
  glass: [['.ab.', 'aaab', '.aa.'], c(RAMP.leaf, 0.3, 0.62)],
  wood: [['.........a', '..a....aab', 'aaaaaaaab.', 'abbaabbb..', '.b........'], c(RAMP.bark, 0.42, 0.14)],
  bottle: [['.......kk', '.aaaapaa.', 'awwwwpaa.', 'awwwwwa..', '.bbbbb...'], { ...c(RAMP.leaf, 0.42, 0.2), w: [RAMP.white, 0.6], p: [RAMP.leaf, 0.7], k: [RAMP.umber, 0.4] }],
  star: [['...w...', '...w...', '.wwaww.', 'wwaaaww', '.waaaw.', '.ww.ww.', 'ww...ww'], { w: [RAMP.glow, 0.72], a: [RAMP.glow, 0.98] }],
};
/** Ein Fund am Strand. i: Nummer am heutigen Tag. */
export function find({ i, k, x, y, z }) {
  const [rows, colors] = LOOKS[k], flip = hash(i, 3) < 0.5;
  return {
    i, k, x, y, z, r: 0.4, h: 0.5, kind: 'find', name: FINDS[k].name, wide: rows[0].length / 2 + 1, high: rows.length + 2, glows: k === 'star',
    live(g, { time }) {
      sprite(g, [x, y, z + 0.02], rows, colors, flip);
      // ab und zu blinkt es, damit man es bemerkt
      const t = (time * 0.4 + hash(i, 7)) % 1;
      if (t > (k === 'star' ? 0.3 : 0.1)) return;
      g.project(x, y, z);
      const a = Math.round(g.px) + (flip ? 2 : -2), b = Math.round(g.py) - rows.length;
      for (const [m, n] of t > 0.03 && t < 0.07 ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]) g.put(a + m, b + n, g.pc + 0.3, k === 'star' ? RAMP.glow : RAMP.white, 1, 1);
    },
    lampsLive: k === 'star' ? () => [{ p: [x, y, z + 0.3], n: [0, 0, 1], r: 0.9 }] : undefined,
  };
}
