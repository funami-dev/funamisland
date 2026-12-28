import { RAMP } from '../palette.js';
import { rng } from '../noise.js';
import { sprite } from '../sprite.js';
import { WATER_DEPTH } from '../terrain.js';
import { cos, hypot, sin } from '../exact.js';

const DUCK = ['......hh.', '......heo', '.t....nn.', 'ttwwwwbb.', '.bwwwbbb.', '..bbbbb..'];
const DIVE = ['...t...', '..tt...', '..bbb..', '.bbbbb.']; // Köpfchen unter Wasser
const CHICK = ['..yy.', '..yeo', 'yyyy.', '.yyy.'];

/** Entenfamilie, die auf dem See ihre Runden dreht: vorneweg ein Altvogel, dahinter im Kielwasser der Rest. */
export function ducks({ x = 0, y = 0, radius = 3, adults = 2, chicks = 0, seed = 1 } = {}) {
  const rand = rng(seed), turn = rand() < 0.5 ? -1 : 1, start = rand() * 6.28, wave = rand() * 6.28;
  const birds = Array.from({ length: adults + chicks }, (_, i) => {
    const chick = i >= adults, drake = i % 2 === 0, body = drake ? RAMP.stone : RAMP.soil;
    return {
      chick, lag: chick ? adults * 2.4 + (i - adults) * 1.8 : i * 2.4, phase: rand() * 6.28, dives: rand() * 25,
      colors: {
        h: [drake ? RAMP.leaf : RAMP.soil, 0.3], e: [RAMP.bark, 0], o: [RAMP.yellow, 0.36], n: [drake ? RAMP.white : RAMP.soil, 0.32],
        w: [body, 0.52], b: [body, 0.36], t: [drake ? RAMP.white : RAMP.bark, 0.3], y: [RAMP.yellow, 0.4],
      },
    };
  });
  /** Bahn um die Mitte; mal schneller, mal fast im Stillstand. */
  const at = (time) => {
    const t = time + 2.2 * sin(time * 0.3 + wave), a = start + turn * t * 0.32 / radius;
    const r = radius * (0.85 + 0.15 * sin(a * 3 + wave));
    return [x + cos(a) * r, y + sin(a) * r];
  };

  return {
    x, y, r: radius + 0.6, h: 0.6, kind: 'ducks', at, count: birds.length, swim: (i, time) => at(time - birds[i].lag),
    live(g, { time }) {
      for (const b of birds) {
        const t = time - b.lag, p = at(t), q = at(t + 0.2), left = g.sideways(q[0] - p[0], q[1] - p[1]) < 0;
        const bob = sin(time * 2.2 + b.phase) > 0.4 ? 1 : 0, diving = !b.chick && (time + b.dives) % 25 < 2;
        const spot = [...p, -WATER_DEPTH];
        sprite(g, spot, b.chick ? CHICK : diving ? DIVE : DUCK, b.colors, left, diving ? 0 : bob);
        // Kielwasser: zwei auseinanderlaufende Spuren
        for (let k = 1; k <= (b.chick ? 1 : 3); k++) {
          const w = at(t - 0.5 * k - (b.chick ? 0.2 : 0.7)), dx = p[0] - w[0], dy = p[1] - w[1], len = hypot(dx, dy);
          if (len < 0.1 * k) continue; // steht fast, kein Kielwasser
          for (const s of [-0.09 * k, 0.09 * k]) {
            g.project(w[0] - dy / len * s, w[1] + dx / len * s, -WATER_DEPTH + 0.01);
            g.put(Math.round(g.px), Math.round(g.py), g.pc, RAMP.glass, 0.55 - k * 0.06, g.sun[2] * 0.6);
          }
        }
      }
    },
  };
}
