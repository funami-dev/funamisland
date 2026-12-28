import { RAMP } from '../palette.js';
import { rng } from '../noise.js';
import { cos, sin } from '../exact.js';

/** Glühwürmchenschwarm, nur im Frühling und Sommer in der Dämmerung und nachts zu sehen. */
export function fireflies({ x = 0, y = 0, count = 7, spread = 1.8, seed = 1 } = {}) {
  const rand = rng(seed);
  const flies = Array.from({ length: count }, () => ({
    x: x + (rand() - 0.5) * 2 * spread, y: y + (rand() - 0.5) * 2 * spread, z: 0.35 + rand() * 1.1,
    a: rand() * 6.28, b: rand() * 6.28, pace: 0.5 + rand() * 0.6, blink: 0.9 + rand() * 0.8, from: 19.8 + rand() * 1.4, to: 4 + rand() * 1.2,
  }));
  const place = (f, time) => [
    f.x + 0.5 * sin(time * f.pace + f.a) + 0.2 * sin(time * f.pace * 2.3 + f.b),
    f.y + 0.5 * cos(time * f.pace * 0.8 + f.b), f.z + 0.22 * sin(time * f.pace * 1.7 + f.a),
  ];
  /** Leuchtkraft 0..1: langsames Aufglimmen mit dunklen Pausen. */
  const power = (f, { time, hour, sky, season }) => (sky.rain < 0.3 && season.turn < 0.5 && season.bare < 0.3 && (hour > f.from || hour < f.to) ? Math.max(0, sin(time * f.blink + f.b * 3) * 1.3 - 0.2) : 0);

  return {
    x, y, r: spread + 1, h: 2, kind: 'fireflies',
    live(g, env) {
      for (const f of flies) {
        const s = power(f, env);
        if (s <= 0) continue;
        g.project(...place(f, env.time));
        const px = Math.round(g.px), py = Math.round(g.py), c = g.pc;
        g.put(px, py, c, RAMP.firefly, 0.35 + s * 0.6, 0);
        if (s > 0.55) for (const [i, j] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) g.put(px + i, py + j, c - 0.01, RAMP.firefly, s * 0.28, 0);
      }
    },
    lampsLive(env) {
      return flies.flatMap((f) => {
        const s = power(f, env);
        return s > 0.25 ? [{ p: place(f, env.time), n: [0, 0, 1], r: 0.4 + f.z * 0.75 + s * 0.35 }] : [];
      });
    },
  };
}
