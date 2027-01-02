// Der Hof des Guts: Maschinenhalle, Silo, Wassertank, Misthaufen, Schotter und die Böden der drei Felder.
import { RAMP } from '../palette.js';
import { box, boards, disc, frame, PX, PZ, quad, recorder, round } from '../kit.js';
import { hash } from '../noise.js';
import { hypot } from '../exact.js';
import { BAY, bayAt, BAYS, D, DUNG, fieldBox, FIELDS, HALL, SILO, TANK, W } from '../estate.js';

const HIGH = 2.9, BACK = 2.2; // Traufe vorn und hinten

/** Alles Feste auf dem Gut mit Mitte (x, y). */
export function estate({ x, y, gate }) {
  const out = [];
  for (let i = 0; i < BAYS; i++) out.push(bay({ x: x + bayAt(i), y: y + HALL.y, i, last: i === BAYS - 1 }));
  out.push(silo({ x: x + SILO.x, y: y + SILO.y }), tank({ x: x + TANK.x, y: y + TANK.y }), dung({ x: x + DUNG.x, y: y + DUNG.y }));
  const from = -10.8, deep = 4;
  for (let i = 0; i < 4; i++) out.push(gravel({ x: x - W / 2 + 5 + i * 10, y: y + from + deep / 2, w: 10, d: deep, left: i === 0, right: i === 3 }));
  if (gate.out[1]) out.push(gravel({ x: gate.door[0], y: y - D / 2 + 2, w: 2.6, d: 4.6, left: true, right: true }));
  for (let f = 0; f < FIELDS; f++) { const b = fieldBox(f); out.push({ kind: 'field', no: f, x: x + b.x, y: y + b.y, w: b.w, d: b.d, r: hypot(b.w, b.d) / 2, h: 0, bare: true }); }
  return out;
}

/** Ein Abteil der offenen Halle. Die Front zeigt nach Süden zu den Feldern. */
function bay({ x, y, i, last }) {
  const w = BAY, d = HALL.d, l = -w / 2, b0 = -d / 2;
  return {
    kind: 'bay', bare: true, x, y, w, d, r: hypot(w, d) / 2, h: HIGH,
    rails: [[x + l, y + b0, x - l, y + b0], ...(i === 0 ? [[x + l, y + b0, x + l, y - b0]] : []), ...(last ? [[x - l, y + b0, x - l, y - b0]] : [[x - l, y - b0 - 0.1, x - l, y - b0 - 0.1]])], thick: 0.18,
    build(b) {
      const f = frame(x, y), wood = boards(RAMP.timber, 0.3, i + 5), slope = (HIGH - BACK) / d;
      const wall = (U, V, c) => { if (V < 4) { c.ramp = RAMP.stone; c.amb = U % 9 ? 0.26 : 0.18; } else wood(U, V, c); };
      const sheet = (o, e1, n, len, high) => quad(b, f, o, e1, [0, 0, high], n, (u, v, c) => wall(Math.floor(u * len * PX), Math.floor(v * high * PZ), c), [len * PX, high * PZ]);
      sheet([l, b0, 0], [w, 0, 0], [0, -1, 0], w, BACK); sheet([l, b0 + 0.06, 0], [w, 0, 0], [0, 1, 0], w, BACK);
      for (const [px, on, n] of [[l, i === 0, -1], [-l, last, 1]]) if (on) for (const [k, s] of [[0, n], [-n * 0.06, -n]]) {
        quad(b, f, [px + k, b0, 0], [0, d, 0], [0, 0, HIGH], [s, 0, 0], (u, v, c) => { if (v * HIGH > BACK + u * d * slope) return false; wall(Math.floor(u * d * PX), Math.floor(v * HIGH * PZ), c); }, [d * PX, HIGH * PZ]);
      }
      quad(b, f, [l, b0, 0.011], [w, 0, 0], [0, d, 0], [0, 0, 1], (u, v, c) => { const X = Math.floor(u * w * PX), Y = Math.floor(v * d * PX); c.ramp = RAMP.soil; c.amb = 0.34 + (hash(X >> 1, Y >> 1, i) - 0.5) * 0.12; if (hash(X, Y, 7 + i) > 0.965) { c.ramp = RAMP.straw; c.amb = 0.4; } }, [w * PX, d * PX]);
      for (const px of i === 0 ? [l, -l] : [-l]) box(b, f, [px - 0.09, -b0 - 0.2, 0], [0.18, 0.18, HIGH - 0.05], [RAMP.bark, 0.36]);
      box(b, f, [l, -b0 - 0.18, HIGH - 0.24], [w, 0.14, 0.2], [RAMP.bark, 0.3]);
      const e = 0.35, rise = [0, d + 2 * e, slope * (d + 2 * e)], low = [l - (i === 0 ? e : 0), b0 - e, BACK - slope * e + 0.06], wide = w + (i === 0 ? e : 0) + (last ? e : 0), nl = hypot(1, slope);
      quad(b, f, low, [wide, 0, 0], rise, [0, -slope / nl, 1 / nl], (u, v, c) => { // Wellblech
        const X = Math.floor(u * wide * PX), Y = Math.floor(v * 74); c.ramp = RAMP.slate; c.amb = (X % 4 < 2 ? 0.3 : 0.22) - (Y % 25 === 0 ? 0.08 : 0) + (hash(X >> 3, Y >> 4, i) - 0.5) * 0.05;
        if (hash(X >> 2, Y >> 3, 31 + i) > 0.97) c.ramp = RAMP.rust;
      }, [wide * PX, 74]);
      quad(b, f, [low[0], low[1], low[2] - 0.05], [wide, 0, 0], rise, [0, slope / nl, -1 / nl], [RAMP.bark, 0.1]);
      for (const [yy, z, n] of [[-b0 + e, low[2] + rise[2], 1], [b0 - e, low[2], -1]]) quad(b, f, [low[0], yy, z], [wide, 0, 0], [0, 0, -0.12], [0, n, 0], [RAMP.slate, 0.34]);
      for (const [px, on, n] of [[low[0], i === 0, -1], [low[0] + wide, last, 1]]) if (on) quad(b, f, [px, low[1], low[2]], rise, [0, 0, -0.12], [n, 0, 0], [RAMP.slate, 0.3]);
      // Was sich in einer Halle sammelt
      if (i === 4) for (const [px, py, z] of [[-1.1, -1.35, 0], [-0.1, -1.4, 0], [-0.6, -1.35, 0.5]]) box(b, f, [px - 0.45, py - 0.3, z], [0.9, 0.55, 0.48], (U, V, c) => { c.ramp = V === 3 || V === 6 ? RAMP.bark : RAMP.straw; c.amb = 0.3 + hash(U, V, 3) * 0.16; }, [RAMP.straw, 0.44]);
      if (i === 5) { for (const [px, py] of [[-1, -1.3], [-0.45, -1.45]]) round(b, f, [px, py], 0, 0.7, () => 0.24, (a, z, c) => { c.ramp = z > 0.3 && z < 0.4 ? RAMP.white : RAMP.paint; c.amb = 0.3; }, { sides: 8, cap: [RAMP.paint, 0.2] }); box(b, f, [0.3, -1.75, 0], [1.2, 0.45, 0.7], [RAMP.bark, 0.34]); box(b, f, [0.5, -1.65, 0.7], [0.4, 0.25, 0.22], [RAMP.tile, 0.36]); }
    },
    lamp: [x, y - b0 + 0.05, HIGH - 0.35],
    lampsLive() { return i % 2 ? [] : [{ p: this.lamp, n: [0, 0.6, -0.8], r: 4 }]; },
  };
}

/** Hoher Blechsilo. Der Streifen vorn und hinten zeigt, wie voll er ist. */
function silo({ x, y }) {
  const R = 1.55, top = 4.6;
  const f = frame(x, y);
  let gauge, level;
  return {
    kind: 'silo', x, y, r: 2, h: 6, solid: R + 0.25, full: 0, // full: 0 bis 1
    build(b) {
      round(b, f, [0, 0], 0, top, () => R, (a, z, c) => {
        const V = Math.floor(z * PZ);
        c.ramp = V < 4 ? RAMP.stone : RAMP.white; c.amb = (V % 6 < 3 ? 0.3 : 0.23) + (Math.floor(a * 48) % 6 === 0 ? -0.05 : 0);
        if (V >= 4 && hash(Math.floor(a * 60), V >> 3, 2) > 0.985) c.ramp = RAMP.rust;
      }, { sides: 16, step: 1.55, cap: [RAMP.slate, 0.3] });
      for (let k = 0; k < 4; k++) round(b, f, [0, 0], top + k * 0.25, top + (k + 1) * 0.25, () => R * (1 - (k + 0.3) / 4.2) + 0.08, (a, z, c) => { c.ramp = RAMP.slate; c.amb = 0.32 - (Math.floor(a * 32) % 4 === 0 ? 0.07 : 0); }, { sides: 12, step: 0.25, cap: [RAMP.slate, 0.34] });
      for (const s of [-0.16, 0.12]) box(b, f, [R * 0.72 + s * 0.5, R * 0.72 - s * 0.5, 0.3], [0.05, 0.05, top], [RAMP.bark, 0.3]);
      for (let z = 0.5; z < top; z += 0.32) box(b, f, [R * 0.72 - 0.06, R * 0.72 - 0.04, z], [0.16, 0.05, 0.05], [RAMP.bark, 0.36]);
      // Trichter, in den abgeladen wird
      box(b, f, [-0.75, R - 0.05, 0], [1.5, 1.1, 0.5], (U, V, c) => { c.ramp = V > 7 ? RAMP.yellow : RAMP.stone; c.amb = V > 7 && (U + V) % 6 < 3 ? 0.1 : 0.34; }, (u, v, c) => { const e = Math.min(u, v, 1 - u, 1 - v) < 0.12; c.ramp = e ? RAMP.stone : RAMP.bark; c.amb = e ? 0.4 : 0.06; });
      const o = frame(0, 0);
      quad(gauge = recorder(b), o, [-0.17, 0, 0], [0.34, 0, 0], [0, 0, 1], [0, 1, 0], [RAMP.bark, 0.12]);
      quad(level = recorder(b), o, [-0.11, 0.02, 0], [0.22, 0, 0], [0, 0, 1], [0, 1, 0], [RAMP.gold, 0.62]);
    },
    live(g) { // Füllanzeige auf allen vier Seiten
      for (const d of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const at = frame(x + d[0] * (R + 0.03), y + d[1] * (R + 0.03), d, 0.9);
        for (const [part, k] of [[gauge, 3.1], [level, 3.1 * Math.max(0.015, this.full)]]) part.play(g, { at: at.at, dir: ([a, c, e]) => at.dir([a, c, e * k]) });
      }
    },
  };
}

function tank({ x, y }) {
  return {
    kind: 'tank', x, y, r: 1.5, h: 2.4, solid: 1.45,
    build(b) {
      const f = frame(x, y);
      round(b, f, [0, 0], 0, 1.7, () => 1.2, (a, z, c) => { const V = Math.floor(z * PZ); c.ramp = V === 6 || V === 24 ? RAMP.slate : RAMP.bark; c.amb = V === 6 || V === 24 ? 0.24 : Math.floor(a * 64) % 2 ? 0.34 : 0.27; }, { sides: 14, step: 1.7, cap: [RAMP.bark, 0.3] });
      disc(b, f, [0, 0, 1.72], 1.05, [RAMP.water, 0.5]);
      box(b, f, [-0.05, 1.15, 0.25], [0.1, 0.35, 0.1], [RAMP.slate, 0.3]); box(b, f, [-0.25, 1.45, 0], [0.5, 0.4, 0.2], [RAMP.stone, 0.3]);
    },
  };
}
function dung({ x, y }) {
  const w = 3.2, d = 2.4;
  return {
    kind: 'dung', x, y, r: 2, h: 1.3, solid: 1.5,
    build(b) {
      const f = frame(x, y), stone = (U, V, c) => { c.ramp = RAMP.stone; c.amb = (U + (V >> 2) * 3) % 7 === 0 || V % 4 === 0 ? 0.18 : 0.3; };
      box(b, f, [-w / 2, -d / 2, 0], [w, 0.2, 0.7], stone, [RAMP.stone, 0.4]);
      for (const s of [-w / 2, w / 2 - 0.2]) box(b, f, [s, -d / 2, 0], [0.2, d, 0.7], stone, [RAMP.stone, 0.4]);
      for (const [px, py, r, h] of [[-0.45, -0.2, 0.95, 0.95], [0.55, 0, 0.8, 0.7]]) round(b, f, [px, py], 0, h, (z) => r * Math.sqrt(Math.max(0.1, 1 - (z / h) ** 2)), (a, z, c) => { const v = hash(Math.floor(a * 40), Math.floor(z * 18), 5); c.ramp = v > 0.8 ? RAMP.straw : RAMP.umber; c.amb = 0.2 + v * 0.2; }, { sides: 10, step: 0.18, cap: [RAMP.umber, 0.36] });
    },
  };
}
/** Festgefahrener Schotter mit ausgefranstem Rand. */
function gravel({ x, y, w, d, left, right }) {
  return {
    kind: 'gravel', x, y, w, d, r: hypot(w, d) / 2, h: 0, bare: true,
    build(b) {
      quad(b, frame(x, y), [-w / 2, -d / 2, 0.01], [w, 0, 0], [0, d, 0], [0, 0, 1], (u, v, c) => {
        const X = Math.floor(u * w * PX), Y = Math.floor(v * d * PX), edge = Math.min(Y, d * PX - 1 - Y, left ? X : 99, right ? w * PX - 1 - X : 99);
        if (edge < 1 + hash(X >> 2, Y >> 2, 9) * 6) return false;
        const gx = X + Math.floor(x * PX), gy = Y + Math.floor(y * PX), n = hash(gx, gy, 4);
        c.ramp = RAMP.path; c.amb = 0.33 + (hash(gx >> 3, gy >> 2, 5) - 0.5) * 0.1 + (n > 0.9 ? 0.12 : n < 0.08 ? -0.12 : 0);
      }, [w * PX, d * PX]);
    },
  };
}
