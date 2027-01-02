// Traktor mit Anbaugeräten und Mähdrescher. Wie sie fahren, steht in drive.js, was sie tun, in estate.js.
import { RAMP } from '../palette.js';
import { box, frame, quad, recorder } from '../kit.js';
import { hash } from '../noise.js';
import { cos, hypot, sin } from '../exact.js';
import { bayAt, COMBINE, gear, HALL, load, MACHINES, spot, TANKFUL, TOOLS, TRACTOR } from '../estate.js';

const PHASES = 3, LUG = Math.PI / 9; // Räder sehen nach je 20 Grad wieder gleich aus, dazwischen liegen Zwischenbilder
/** Rad um die x-Achse, Mitte im Ursprung. */
function wheel(b, r, w, hub, phase) {
  const f = frame(0, 0), N = 10, spin = phase / PHASES * LUG;
  for (const s of [-1, 1]) quad(b, f, [s * w / 2, -r, -r], [0, 2 * r, 0], [0, 0, 2 * r], [s, 0, 0], (u, v, c) => {
    const x = (u - 0.5) * 2, y = (v - 0.5) * 2, d = Math.hypot(x, y), a = Math.atan2(y, x) - spin * s;
    if (d > 1) return false;
    const lug = Math.floor(a / LUG * 2 + 99) % 2;
    if (d > 0.62) { if (d > 0.9 && lug) return false; c.ramp = RAMP.slate; c.amb = d > 0.84 ? 0.14 : 0.04 + lug * 0.06; } else { c.ramp = hub; c.amb = d < 0.18 ? 0.2 : Math.cos(a * 6) > 0.2 ? 0.44 : 0.28; }
  }, [2 * r * 20, 2 * r * 20]);
  for (let i = 0; i < N; i++) {
    const at = (k) => [-w / 2, cos(k / N * 2 * Math.PI) * r * 0.97, sin(k / N * 2 * Math.PI) * r * 0.97], p = at(i), q = at(i + 1), m = (i + 0.5) / N * 2 * Math.PI;
    quad(b, f, p, [w, 0, 0], q.map((v, j) => v - p[j]), [0, cos(m), sin(m)], (u, v, c) => { const l = ((i + v) / N * 18 + phase / PHASES + Math.abs(u - 0.5)) % 1; c.ramp = RAMP.slate; c.amb = l < 0.45 ? 0.16 : 0.03; }, [w * 16, 2 * Math.PI * r / N * 18]);
  }
}
/** Verschobener Teilrahmen, um a gedreht. */
const sub = (f, [x, y, z], a = 0) => { const c = cos(a), s = sin(a), dir = ([p, q, r]) => f.dir([p * c - q * s, p * s + q * c, r]); return { dir, at: ([p, q, r]) => f.at([p * c - q * s + x, p * s + q * c + y, r + z]) }; };
const flat = (ramp, amb) => [RAMP[ramp], amb];
/** Lackiertes Blech mit hellem Streifen in Höhe line (Bildpixel). */
const sheet = (ramp, line = -1, stripe = 'white') => (U, V, c) => { c.ramp = RAMP[V === line ? stripe : ramp]; c.amb = V === line ? 0.4 : 0.38 + (V === 0 ? -0.12 : 0) + (hash(U, V, 3) - 0.5) * 0.03; };

const both = (b, draw) => { for (const s of [-1, 1]) draw(s); };

function tractor(b) {
  const o = frame(0, 0);
  box(b, o, [-0.18, -0.75, 0.32], [0.36, 1.75, 0.22], flat('slate', 0.2)); // Rahmen
  box(b, o, [-0.28, 0.1, 0.52], [0.56, 1, 0.42], (U, V, c, side) => {
    if (side === 'front') { const lamp = (U < 3 || U > 5) && V > 3 && V < 7; c.ramp = lamp ? RAMP.yellow : RAMP.slate; c.amb = lamp ? 0.6 : V % 2 ? 0.1 : 0.2; if (lamp) { c.on = 0.1; c.glow = 0.9; } return; }
    c.ramp = V === 5 ? RAMP.white : V < 4 && U > 2 && U < 12 && U % 2 ? RAMP.slate : RAMP.tile; c.amb = c.ramp === RAMP.slate ? 0.1 : 0.42;
  }, (u, v, c) => { c.ramp = RAMP.tile; c.amb = Math.abs(u - 0.5) < 0.08 ? 0.66 : 0.52; });
  box(b, o, [0.14, 0.62, 0.94], [0.07, 0.07, 0.5], flat('slate', 0.34)); // Auspuff
  box(b, o, [-0.5, -0.85, 0.5], [1, 0.95, 0.14], flat('slate', 0.24)); // Bühne
  both(b, (s) => { // Kotflügel
    box(b, o, [s * 0.62 - 0.17, -0.95, 0.94], [0.34, 0.92, 0.07], flat('tile', 0.46));
    box(b, o, [s * 0.62 - 0.17, -0.03, 0.66], [0.34, 0.07, 0.35], flat('tile', 0.38));
  });
  box(b, o, [-0.46, -0.82, 0.64], [0.44, 0.1, 0.42], flat('bark', 0.26)); box(b, o, [0.08, -0.82, 0.64], [0.44, 0.1, 0.42], flat('bark', 0.26)); // Lehnen
  box(b, o, [-0.3, 0.02, 0.94], [0.14, 0.05, 0.12], flat('slate', 0.3)); // Lenkrad
  both(b, (s) => { for (const y of [-0.86, 0.04]) box(b, o, [s * 0.5 - 0.03, y, 0.64], [0.06, 0.06, 1.12], flat('slate', 0.3)); });
  box(b, o, [-0.62, -0.98, 1.76], [1.24, 1.14, 0.1], flat('white', 0.4), flat('white', 0.52));
}
const TRUCK = [[0.66, -0.45, 0.54, 0, 'r'], [-0.66, -0.45, 0.54, 0, 'r'], [0.5, 0.78, 0.34, 1, 'f'], [-0.5, 0.78, 0.34, 1, 'f']]; // Räder: x, y, Höhe der Achse, gelenkt, Sorte

function plough(b) {
  const o = frame(0, 0);
  box(b, o, [-0.07, -1.2, 0.42], [0.14, 0.5, 0.12], flat('paint', 0.3));
  for (let i = 0; i < 4; i++) box(b, o, [-0.95 + i * 0.46, -1.35 - i * 0.2, 0.42], [0.5, 0.14, 0.13], flat('paint', 0.42)); // schräger Balken
  for (let i = 0; i < 4; i++) {
    const x = -0.75 + i * 0.5, y = -1.35 - i * 0.2;
    box(b, o, [x - 0.03, y, 0.1], [0.07, 0.1, 0.36], flat('paint', 0.3));
    for (const k of [1, -1]) quad(b, o, [x - 0.2, y + 0.12, 0], [0.38, -0.26, 0], [0.05, 0.04, 0.3], [0.55 * k, 0.8 * k, 0.2], flat('stone', k > 0 ? 0.62 : 0.4)); // Schar
  }
}
function drill(b) {
  const o = frame(0, 0);
  box(b, o, [-0.07, -1.2, 0.42], [0.14, 0.4, 0.12], flat('slate', 0.3));
  box(b, o, [-1.45, -1.75, 0.42], [2.9, 0.5, 0.4], (U, V, c, side) => { c.ramp = V < 2 ? RAMP.slate : side !== 'left' && side !== 'right' && U % 23 < 2 ? RAMP.white : RAMP.leaf; c.amb = V < 2 ? 0.2 : 0.5; }, (u, v, c) => { const e = v < 0.16 || v > 0.84 || u < 0.03 || u > 0.97 || Math.abs(u - 0.5) < 0.012; c.ramp = e ? RAMP.leaf : RAMP.straw; c.amb = e ? 0.62 : 0.36 + hash(Math.floor(u * 46), Math.floor(v * 8), 2) * 0.24; });
  for (let i = 0; i < 9; i++) box(b, o, [-1.33 + i * 0.32, -1.72, 0.04], [0.05, 0.16, 0.4], flat('slate', 0.3));
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) quad(b, o, [-1.3 + i * 0.32 + s * 0.02, -1.95, 0], [0, 0.34, 0], [0, 0, 0.34], [s, 0, 0], (u, v, c) => { if (Math.hypot(u - 0.5, v - 0.5) > 0.5) return false; c.ramp = RAMP.stone; c.amb = 0.44; }, [7, 7]);
}

function combine(b) {
  const o = frame(0, 0);
  box(b, o, [-0.7, -1.75, 0.5], [1.4, 2.15, 0.95], (U, V, c, side) => {
    sheet('leaf', 11, 'yellow')(U, V, c); c.amb += c.ramp === RAMP.leaf ? 0.12 : 0.1;
    if (side === 'back' && V < 8 && U > 4 && U < 18) { c.ramp = RAMP.slate; c.amb = V % 2 ? 0.05 : 0.14; }
    if ((side === 'left' || side === 'right') && U > 6 && U < 15 && V > 2 && V < 9) { c.ramp = RAMP.slate; c.amb = (U + V) % 2 ? 0.1 : 0.22; }
  }, flat('leaf', 0.6));
  for (const [p, s] of [[[-0.66, -1.55, 1.45], [1.32, 0.08, 0.34]], [[-0.66, -0.18, 1.45], [1.32, 0.08, 0.34]], [[-0.66, -1.55, 1.45], [0.08, 1.45, 0.34]], [[0.58, -1.55, 1.45], [0.08, 1.45, 0.34]]]) box(b, o, p, s, flat('leaf', 0.46), flat('leaf', 0.64)); // Rand des Korntanks
  box(b, o, [-0.6, -1.5, 1.45], [1.2, 1.3, 0.02], flat('bark', 0.06), flat('bark', 0.08));
  box(b, o, [-0.62, 0.4, 0.55], [1.24, 0.8, 0.38], flat('leaf', 0.48), flat('slate', 0.24)); // Fahrerstand
  box(b, o, [-0.46, 0.4, 0.93], [0.44, 0.1, 0.42], flat('bark', 0.26)); box(b, o, [0.08, 0.4, 0.93], [0.44, 0.1, 0.42], flat('bark', 0.26));
  box(b, o, [-0.32, 1.1, 0.93], [0.16, 0.05, 0.3], flat('slate', 0.3));
  for (const s of [-1, 1]) for (const y of [0.4, 1.14]) box(b, o, [s * 0.59 - 0.03, y, 0.93], [0.06, 0.06, 1.13], flat('slate', 0.3));
  box(b, o, [-0.7, 0.3, 2.06], [1.4, 1.02, 0.1], flat('white', 0.4), flat('white', 0.52));
  for (const s of [-1, 1]) box(b, o, [s * 0.5 - 0.09, 1.16, 0.66], [0.18, 0.06, 0.16], (U, V, c) => { c.ramp = RAMP.yellow; c.amb = 0.6; c.on = 0.1; c.glow = 0.9; });
  quad(b, o, [-0.35, 1.02, 0.62], [0.7, 0, 0], [0, 0.55, -0.34], [0, 0.5, 0.86], flat('leaf', 0.4)); // Schrägförderer
  for (const s of [-1, 1]) quad(b, o, [s * 0.35, 1.02, 0.2], [0, 0.55, 0], [0, 0, 0.3], [s, 0, 0], flat('leaf', 0.3));
  box(b, o, [0.72, -1.2, 0.2], [0.06, 0.8, 0.06], flat('slate', 0.3));
}
function header(b) { // Schneidwerk, hebt sich auf der Straße
  const o = frame(0, 0), L = 1.5;
  box(b, o, [-L, 1.5, 0.1], [2 * L, 0.08, 0.5], flat('yellow', 0.4), flat('yellow', 0.62));
  quad(b, o, [-L, 1.58, 0.1], [2 * L, 0, 0], [0, 0.5, -0.04], [0, 0, 1], (u, v, c) => { c.ramp = RAMP.slate; c.amb = Math.floor(u * 48 + v * 5) % 4 < 2 ? 0.34 : 0.14; }, [48, 8]);
  for (const s of [-1, 1]) box(b, o, [s * L - (s > 0 ? 0.08 : 0), 1.5, 0.04], [0.08, 0.95, 0.42], flat('yellow', 0.44), flat('yellow', 0.62));
}

/** Maschine Nummer n. Wo sie steht, sagen x, y und a (Winkel der Fahrtrichtung); tool, tank, raised und v kommen von außen. */
export function machine(n, at, seed = 1) {
  const spec = MACHINES[n], home = spot({ x: null }, n, at);
  let body, wheels, tools, head, bar, pipe, grain, f = null, gone = 0, steer = 0, lift = 1;
  const lay = (o, a, z) => frame(o.x, o.y, [cos(a), sin(a)], z);
  return {
    kind: 'machine', no: n, type: spec.k, name: spec.name, ...home, home, z: 0, v: 0, r: 3, h: 3, low: 3, tool: 0, tank: [], down: false, pouring: 0, driver: null,
    seats: spec.seats, get heading() { return [cos(this.a), sin(this.a)]; },
    get far() { return gone; },
    /** Sitzplatz in der Welt. */
    seat(i) { return lay(this, this.a, this.z).at(spec.seats[i] ?? spec.seats[0]); },
    /** Liegt ein Punkt unter der Maschine? */
    covers(px, py) { const [c, s] = this.heading; return spec.circles.some(([off, r]) => hypot(this.x + c * off - px, this.y + s * off - py) < r - 0.12); },
    /** Nach einer Bewegung um step Kacheln: Räder und Lenkung. */
    trundle(step, turn, dt) { gone += step; steer += (Math.max(-0.6, Math.min(0.6, turn * 6)) - steer) * Math.min(1, dt * 9); lift += ((this.down ? 0 : 1) - lift) * Math.min(1, dt * 6); },
    build(scene) {
      const rec = (make) => { const r = recorder(scene); make(r); return r; };
      const rims = (r, w, hub) => Array.from({ length: PHASES }, (_, i) => rec((b) => wheel(b, r, w, RAMP[hub], i)));
      if (n === TRACTOR) {
        body = rec(tractor); wheels = { r: rims(0.54, 0.3, 'white'), f: rims(0.34, 0.2, 'white') }; tools = [null, rec(plough), rec(drill)];
      } else {
        body = rec(combine); head = rec(header); wheels = { r: rims(0.52, 0.34, 'yellow'), f: rims(0.34, 0.24, 'yellow') };
        bar = rec((b) => { const o = frame(0, 0); for (const k of [1, -1]) quad(b, o, [-1.4, 0, -0.05], [2.8, 0, 0], [0, 0, 0.11], [0, k, 0.3], (u, v, c) => { if (v < 0.5 && Math.floor(u * 46) % 3) return false; c.ramp = RAMP.timber; c.amb = 0.5; }, [46, 3]); });
        pipe = rec((b) => box(b, frame(0, 0), [-0.1, -2, -0.1], [0.2, 2, 0.2], flat('yellow', 0.44), flat('yellow', 0.6)));
        grain = rec((b) => quad(b, frame(0, 0), [-0.58, -1.47, 0], [1.16, 0, 0], [0, 1.28, 0], [0, 0, 1], (u, v, c) => { c.ramp = RAMP.gold; c.amb = 0.5 + hash(Math.floor(u * 19), Math.floor(v * 21), 4) * 0.3; }, [19, 21]));
      }
    },
    live(g, { time, calm }) {
      const on = this.driver !== null, shake = on && !calm ? sin(time * 34) * 0.012 : 0;
      f = lay(this, this.a, this.z); const fb = sub(f, [0, 0, shake]);
      const phase = (k) => { const p = Math.floor(gone / (k * LUG) * PHASES) % PHASES; return p < 0 ? p + PHASES : p; };
      body.play(g, fb);
      for (const [x, y, r, turns, kind] of n === TRACTOR ? TRUCK : [[0.86, 0.3, 0.52, 0, 'r'], [-0.86, 0.3, 0.52, 0, 'r'], [0.6, -1.25, 0.34, -1, 'f'], [-0.6, -1.25, 0.34, -1, 'f']]) wheels[kind][phase(r)].play(g, sub(f, [x, y, r], steer * turns));
      if (n === TRACTOR) {
        // Geräte, die nicht dran sind, stehen an ihrem Platz in der Halle
        TOOLS.forEach((t, i) => { if (t) tools[i].play(g, i === this.tool ? sub(f, [0, 0, 0.3 * lift]) : frame(at.x + bayAt(t.bay), at.y + HALL.y - 1.5, [0, 1])); });
        if (on && !calm) for (let i = 0; i < 5; i++) { const t = (time * 0.9 + i / 5) % 1, p = f.at([0.17, 0.65, 1.45 + t * 1.1]); g.ball(p[0] - cos(this.a) * t * this.v * 0.25 + sin(i * 9) * 0.1 * t, p[1] - sin(this.a) * t * this.v * 0.25, p[2], 0.05 + t * 0.1, RAMP.stone, 0.34 - t * 0.1); }
      } else {
        const up = 0.42 * lift, spin = (this.down ? time * 5 : gone * 0.8), full = load(this) / TANKFUL;
        head.play(g, sub(f, [0, 0, up]));
        for (let i = 0; i < 5; i++) { const a = spin + i * 1.2566; bar.play(g, sub(f, [0, 2.08 + cos(a) * 0.33, 0.5 - sin(a) * 0.33 + up])); }
        if (full > 0.01) grain.play(g, sub(fb, [0, 0, 1.5 + full * 0.3]));
        pipe.play(g, sub(f, [0.6, -0.3, 1.66], this.pouring ? Math.PI * 0.5 : 0));
        if (this.pouring) for (let i = 0; i < 14; i++) { const t = (time * 1.6 + i / 14) % 1, p = f.at([2.6, -0.3, 1.6 - t * 1.2]); g.ball(p[0] + sin(i * 7) * 0.06, p[1] + cos(i * 5) * 0.06, p[2], 0.06, RAMP.gold, 0.6); }
      }
      // Erde hinter dem Gerät, Spreu hinter dem Mähdrescher
      const t = gear(this, n);
      if (this.down && Math.abs(this.v) > 0.3 && !calm) for (let i = 0; i < 16; i++) {
        const q = (time * 1.5 + i / 16) % 1, side = (hash(i, Math.floor(time * 1.5 + i / 16)) - 0.5) * (t.k === 'reap' ? 1.1 : t.width), back = t.k === 'reap' ? -1.8 : t.off - 0.2, p = f.at([side, back - q * 0.9, 0.1 + (t.k === 'reap' ? 0.5 * (1 - q) : 0.35 * q * (1 - q) * 4)]);
        if (t.k === 'reap') { g.project(...p); for (const dx of [0, 1]) g.put(Math.round(g.px) + dx, Math.round(g.py), g.pc, RAMP.straw, 0.66, 0.4); } else g.ball(...p, 0.05 + 0.05 * hash(i, 3), RAMP.soil, 0.4);
      }
    },
    /** Scheinwerfer. */
    lampsLive() { if (this.driver === null || !f) return []; return [{ p: f.at([0, n === TRACTOR ? 1.3 : 1.4, 0.8]), n: [...this.heading, 0].map((v) => v * 0.9), r: 5 }]; },
  };
}
export const machines = (at) => MACHINES.map((_, n) => machine(n, at));
export { COMBINE };
