import { RAMP } from '../palette.js';
import { hash } from '../noise.js';

/** Bogenhöhe: Enden knapp über dem Boden, t läuft von 0 bis 1. */
const arch = (len, t) => 0.04 + Math.min(0.55, len * 0.09) * Math.sin(Math.PI * t);

/** Stellt einen Punkt [x, y], der über Wasser läge, auf die Brückenmitte und liefert [x, y, z]. */
export function onBridge({ a, b }, [x, y]) {
  const dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy, t = ((x - a[0]) * dx + (y - a[1]) * dy) / q;
  const px = a[0] + dx * t, py = a[1] + dy * t;
  if (t < 0 || t > 1 || Math.hypot(x - px, y - py) > 1.5) return null;
  return [px, py, arch(Math.sqrt(q), t)];
}

/**
 * Holzbrücke mit leichtem Bogen und Geländer.
 * @param {object} o
 * @param {number[]} o.a, o.b   Anfang und Ende [x, y]
 * @param {number} o.width      Breite in Kacheln
 */
export function bridge({ a, b, width = 1.15 }) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), dir = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], across = [-dir[1], dir[0]];
  const parts = Math.max(6, Math.ceil(len * 2));
  const at = (t, s, z) => [a[0] + dir[0] * len * t + across[0] * s, a[1] + dir[1] * len * t + across[1] * s, arch(len, t) + z];
  const minus = (p, q) => p.map((v, i) => v - q[i]);
  const deck = Array.from({ length: parts }, (_, i) => {
    const t = i / parts, o = at(t, -width / 2, 0), e1 = minus(at((i + 1) / parts + 0.004, -width / 2, 0), o);
    return { t, o, e1, e2: [across[0] * width, across[1] * width, 0] };
  });
  // Geländer als Punktketten: Handlauf und Pfosten
  const rail = [];
  for (const s of [-width / 2, width / 2]) {
    const steps = Math.ceil(len * 14), posts = Math.max(2, Math.round(len / 0.9));
    for (let i = 0; i <= steps; i++) rail.push([...at(i / steps, s, 0.5), 0.05, 0.36]);
    for (let p = 0; p <= posts; p++) for (let k = 0; k < 9; k++) rail.push([...at(p / posts, s, k * 0.07), 0.065, 0.24]);
  }

  return {
    x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, r: len / 2 + 0.8, h: 1.3, kind: 'bridge',
    still(g) {
      for (const { t, o, e1, e2 } of deck) {
        const plank = (u, v, out) => {
          const U = Math.floor((t + u / parts) * len * 16);
          out.ramp = RAMP.bark;
          out.amb = U % 4 === 0 ? 0.16 : 0.32 + hash(U >> 2, 7) * 0.14 - (v < 0.08 || v > 0.92 ? 0.1 : 0);
        };
        const beam = (u, v, out) => { out.ramp = RAMP.bark; out.amb = 0.14; };
        g.quad(o, e1, e2, [0, 0, 1], plank);
        g.quad(o, e1, [0, 0, -0.14], [-across[0], -across[1], 0], beam);
        g.quad(o.map((v, i) => v + e2[i]), e1, [0, 0, -0.14], [across[0], across[1], 0], beam);
      }
      for (const [x, y, z, r, amb] of rail) g.ball(x, y, z, r, RAMP.bark, amb);
    },
    shadowStill(g) {
      for (const { o, e1, e2 } of deck) g.castQuad(o, e1, e2);
      for (const [x, y, z, r] of rail) g.cast(x, y, z, r);
    },
  };
}
