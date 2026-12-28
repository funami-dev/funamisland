// Festschmuck auf dem Marktplatz. Er hängt nur an Festtagen, deshalb wird er jedes Bild gezeichnet statt fest gebaut.
import { RAMP } from '../palette.js';
import { feastAt } from '../feast.js';
import { sprite } from '../sprite.js';
import { cos, sin } from '../exact.js';

const POLES = [0.06, 1.57, 2.94, 3.9, 4.84], REACH = 4.25, TALL = 2.05; // Winkel zwischen den Ständen, Abstand vom Brunnen
const CLOTH = [RAMP.tile, RAMP.yellow, RAMP.paint, RAMP.white, RAMP.leaf];
const COLORS = {
  S: [RAMP.straw, 0.5], s: [RAMP.straw, 0.32], r: [RAMP.tile, 0.4], O: [RAMP.glow, 0.36], o: [RAMP.glow, 0.22], l: [RAMP.leaf, 0.35], b: [RAMP.bark, 0.36], d: [RAMP.bark, 0.2],
  N: [RAMP.leaf, 0.24], n: [RAMP.leaf, 0.14], w: [RAMP.snow, 0.62], R: [RAMP.tile, 0.5], Y: [RAMP.glow, 0.9],
};
const SHEAF = ['S.S.S.S', '.SSSSS.', '..sSs..', '..rrr..', '..sSs..', '.sSsSs.', 'sSsSsSs'];
const PUMPKIN = ['...l...', '.OoOoO.', 'OOoOoOO', 'OOoOoOO', '.OoOoO.'];
const BASKET = ['.R.Y.R.', 'RYRlRYR', 'bdbdbdb', 'dbdbdbd', '.bdbdb.'];
const FIR = [
  '........Y........', '.......YYY.......', '........N........', '.......wNN.......', '......NNNnn......', '......NRNNn......', '.....wNNNNnn.....', '....NNNNYNnnn....',
  '......NNNnn......', '.....NYNNNnn.....', '....wNNNNRnnn....', '...NNNNNNNNnnn...', '..NRNNNYNNNnnnn..', '....NNNNNNnnn....', '...wNNYNNNNRnn...', '..NNNNNNNNNNnnn..',
  '.wNNNRNNNYNNnnnn.', 'NNYNNNNNNNNNNRnnn', '.......bbd.......', '.......bbd.......', '.....ddddddd.....',
];

/** Schmuck für einen Platz um (x, y). */
export function festoon({ x = 0, y = 0 } = {}) {
  const at = (a, r, z) => [x + cos(a) * r, y + sin(a) * r, z];
  const tops = POLES.map((a) => at(a, REACH, TALL)), hub = [x, y, 2];
  const lines = tops.flatMap((p, i) => (i === 0 ? [[hub, p]] : [[hub, p], ...(i > 1 ? [[tops[i - 1], p]] : [])]));
  /** Punkt auf einer durchhängenden Schnur. */
  const hang = ([a, b], t, sway) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - (0.42 + sway) * 4 * t * (1 - t)];
  /** Welcher Schmuck hängt gerade? */
  function style(env) {
    const { feast } = feastAt(env), h = env.hour;
    if (!feast.square) return null;
    return feast.id === 'market' ? (h > 7 && h < 16.5 ? 'market' : null) : h > 8 || h < 4 ? feast.id : null;
  }

  return {
    x, y, r: REACH + 0.5, h: 2.4, kind: 'festoon',
    live(g, env) {
      const kind = style(env);
      if (!kind) return;
      const sway = env.calm ? 0 : sin(env.time * 1.3) * 0.05 * (0.4 + env.wind), dot = (i, j, ramp, amb, lit) => g.put(Math.round(g.px) + i, Math.round(g.py) + j, g.pc + 0.02, ramp, amb, lit);
      for (const a of POLES) for (let k = 0; k <= 46; k++) { g.project(...at(a, REACH, TALL * k / 46)); dot(0, 0, RAMP.bark, 0.34, 0.3); dot(1, 0, RAMP.bark, 0.16, 0.2); }
      lines.forEach((line, n) => {
        for (let k = 0; k <= 96; k++) {
          g.project(...hang(line, k / 96, sway));
          dot(0, 0, kind === 'market' ? RAMP.white : kind === 'winter' ? RAMP.leaf : k % 5 < 3 ? RAMP.amber : RAMP.rust, kind === 'winter' ? 0.2 : 0.4, 0.3);
          if (kind === 'market') { if (k % 8 === 4) { const c = CLOTH[(k >> 3) % CLOTH.length]; for (const [i, j] of [[-1, 1], [0, 1], [1, 1], [-1, 2], [0, 2], [1, 2], [0, 3]]) dot(i, j, c, 0.4, 0.4); } }
          else if (kind === 'harvest') { if (k % 4 === 1) dot(k % 8 === 1 ? 1 : -1, 1, k % 3 ? RAMP.amber : RAMP.rust, 0.5, 0.4); if (k % 24 === 12) for (const [i, j] of [[0, 1], [-1, 2], [0, 2], [1, 2], [-1, 3], [0, 3], [1, 3]]) dot(i, j, RAMP.glow, j === 1 ? 0.3 : 0.85, 0); }
          else if (k % 8 === 4) { const m = (k >> 3) + n, on = env.calm || Math.floor(env.time * 0.8 + m) % 4 ? 0.95 : 0.6; dot(0, 1, RAMP.glow, on, 0); dot(0, 2, m % 3 ? RAMP.glow : RAMP.tile, on, 0); dot(-1, 1, RAMP.glow, on * 0.6, 0); dot(1, 1, RAMP.glow, on * 0.6, 0); }
        }
      });
      if (kind === 'winter') sprite(g, at(3.42, 4.15, 0), FIR, COLORS);
      else POLES.forEach((a, i) => { sprite(g, at(a + 0.07, REACH - 0.1, 0), kind === 'market' ? BASKET : SHEAF, COLORS); if (kind === 'harvest' || i % 2) sprite(g, at(a - 0.09, REACH - 0.15, 0), kind === 'market' ? BASKET : PUMPKIN, COLORS); });
    },
    lampsLive(env) {
      const kind = style(env);
      if (!kind || kind === 'market') return [];
      return [...tops.map((p) => ({ p: [p[0], p[1], 1.3], n: [0, 0, 1], r: 2.3 })), ...POLES.map((a) => ({ p: at(a, 2.4, 1.2), n: [0, 0, 1], r: 2.3 }))];
    },
  };
}
