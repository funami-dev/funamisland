// Hafen und Küste: Steg, Boote, Leuchtturm, Möwen, Treibholz.
import { RAMP } from '../palette.js';
import { hash, rng } from '../noise.js';
import { box, DIRS, frame, masonry, quad, recorder, round, shingles } from '../kit.js';
import { sprite } from '../sprite.js';
import { SEA } from '../terrain.js';
import { cos, hypot, sin } from '../exact.js';
import { SEATS } from '../ferry.js';

export const DECK = -SEA + 0.8; // Höhe des Stegs
const isNight = (hour) => hour > 18.4 || hour < 6;

/** Steg vom Strand ins Meer, am Ende quer verbreitert. out zeigt aufs Meer. */
export function pier({ x, y, out, length = 9.5, seed = 1 }) {
  const f = frame(x, y, out, DECK), head = 4.4, mid = f.at([0, length / 2, 0]);
  const decks = [[-0.65, 0, 1.3, length], [-head / 2, length, head, 1.5]];
  const lantern = [head / 2 - 0.2, length + 1.25];
  return {
    x: mid[0], y: mid[1], from: [x, y], to: f.at([0, length + 0.75, 0]).slice(0, 2), out, length, head, w: 1.3, r: length / 2 + 3, h: 1.6, low: SEA + 1.5, kind: 'pier',
    build(b) {
      for (const [px, py, w, d] of decks) {
        quad(b, f, [px, py, 0], [w, 0, 0], [0, d, 0], [0, 0, 1], (u, v, c) => {
          const P = Math.floor((w > d ? u * w : v * d) * 16);
          c.ramp = RAMP.bark; c.amb = P % 4 === 0 ? 0.17 : 0.35 + hash(P >> 2, seed) * 0.15;
        }, [w * 16, d * 16]);
        for (const [o, e, n] of [[[px, py + d], [w, 0], [0, 1]], [[px, py], [w, 0], [0, -1]], [[px, py], [0, d], [-1, 0]], [[px + w, py], [0, d], [1, 0]]]) quad(b, f, [...o, 0], [...e, 0], [0, 0, -0.16], [...n, 0], [RAMP.bark, 0.16]);
      }
      const posts = [];
      for (let t = 1; t < length; t += 1.7) posts.push([-0.68, t], [0.68, t]);
      for (const px of [-head / 2, 0, head / 2]) posts.push([px, length + 1.5], [px || 0.9, length]);
      for (const [px, py] of posts) box(b, f, [px - 0.08, py - 0.08, -1.3], [0.16, 0.16, 1.55], [RAMP.bark, 0.22], [RAMP.white, 0.3]);
      // Fracht: Kisten, Fässer, aufgerolltes Tau
      const crate = (U, V, c) => { const rim = U % 7 === 0 || V === 0 || V > 5; c.ramp = RAMP.bark; c.amb = rim ? 0.24 : 0.42; };
      box(b, f, [-head / 2 + 0.2, length + 0.75, 0], [0.45, 0.45, 0.38], crate, [RAMP.bark, 0.42]);
      box(b, f, [-head / 2 + 0.7, length + 0.9, 0], [0.45, 0.45, 0.38], crate, [RAMP.bark, 0.42]);
      box(b, f, [-head / 2 + 0.4, length + 0.85, 0.38], [0.45, 0.45, 0.38], crate, [RAMP.glass, 0.5]);
      const barrel = (a, z, c) => { c.ramp = z > 0.08 && z < 0.14 || z > 0.32 && z < 0.38 ? RAMP.stone : RAMP.bark; c.amb = Math.floor(a * 16) % 2 ? 0.3 : 0.22; };
      for (const [px, py] of [[1.35, length + 0.35], [1.75, length + 0.3]]) round(b, f, [px, py], 0, 0.46, () => 0.17, barrel, { sides: 8, step: 0.5, cap: [RAMP.bark, 0.36] });
      box(b, f, [lantern[0] - 0.04, lantern[1] - 0.04, 0], [0.08, 0.08, 1.15], [RAMP.bark, 0.18]);
      box(b, f, [lantern[0] - 0.12, lantern[1] - 0.12, 1.12], [0.24, 0.24, 0.24], (U, V, c) => { c.ramp = RAMP.yellow; c.amb = 0.25; c.on = 0; c.glow = 0.85; }, [RAMP.bark, 0.1]);
    },
    lamps: ({ hour }) => (hour > 17.6 || hour < 5.6 ? [{ p: f.at([...lantern, 1]), n: [0, 0, 1], r: 3.6 }] : []),
  };
}

/** Rumpf aus einem Umriss: außen und innen Planken, Boden, Sitzbänke. */
export function hull(b, f, long, wide, high, ramp, benches = [[-0.28 * long, wide * 0.44], [0.1 * long, wide * 0.44]], lift = high * 0.45) {
  const half = [[-0.5, 0.72], [-0.25, 1], [0.05, 1], [0.28, 0.74], [0.42, 0.38], [0.5, 0]].map(([t, w]) => [w * wide / 2, t * long]);
  const line = [...half, ...half.slice(0, -1).reverse().map(([a, t]) => [-a, t])];
  line.forEach((p, i) => {
    const q = line[(i + 1) % line.length], dx = q[0] - p[0], dy = q[1] - p[1], len = hypot(dx, dy), n = [dy / len, -dx / len, 0];
    const size = [Math.max(1, len * 16), high * 19.6];
    quad(b, f, [...p, -0.12], [dx, dy, 0], [0, 0, high + 0.12], n, (u, v, c) => { const V = Math.floor(v * size[1]); c.ramp = v > 0.82 ? RAMP.white : ramp; c.amb = v > 0.82 ? 0.36 : V % 3 === 0 ? 0.2 : 0.32; }, size);
    quad(b, f, [...p, 0.05], [dx, dy, 0], [0, 0, high - 0.05], n.map((v) => -v), [RAMP.bark, 0.3]);
  });
  const inside = (px, py) => line.reduce((odd, p, i) => { const q = line[(i + 1) % line.length]; return (p[1] > py) !== (q[1] > py) && px < (q[0] - p[0]) * (py - p[1]) / (q[1] - p[1]) + p[0] ? !odd : odd; }, false);
  quad(b, f, [-wide / 2, -long / 2, 0.06], [wide, 0, 0], [0, long, 0], [0, 0, 1], (u, v, c) => {
    if (!inside((u - 0.5) * wide, (v - 0.5) * long)) return false;
    c.ramp = RAMP.bark; c.amb = Math.floor(u * wide * 16) % 3 === 0 ? 0.18 : 0.28;
  }, [wide * 16, long * 16]);
  for (const [t, half] of benches) box(b, f, [-half, t, lift], [half * 2, 0.2, 0.06], [RAMP.bark, 0.36]); // Mitte und halbe Breite
}

const ROWER = ['..YYY..', '.YYYYY.', 'yyyyyyy', '.ssss..', '..sss..', '.TTTTT.', 'TTTTTTT', 'sTTTTTs'];
const SAILOR = { Y: [RAMP.yellow, 0.42], y: [RAMP.yellow, 0.26], s: [RAMP.skin, 0.4], T: [RAMP.glass, 0.34] };

/**
 * Boot. Ohne course liegt es fest und schaukelt, mit course (Punkte [x, y]) fährt es im Kreis darauf.
 * Mit route (Punkte vom Liegeplatz zum Fischgrund) rudert es hinaus, solange row() mit out = true gerufen wird.
 * @param {boolean} o.sail   mit Segel
 */
export function boat({ x = 0, y = 0, heading = [0, 1], course, route, speed = 0.9, sail = false, paint = 'timber', seed = 1 }) {
  const long = sail ? 3.4 : 2, wide = sail ? 1.3 : 0.95, phase = seed % 6.28;
  let done = 0, crew = false, rowing = false; // Strecke auf der route
  const legs = route && route.slice(1).map((q, i) => hypot(q[0] - route[i][0], q[1] - route[i][1])), reach = legs ? legs.reduce((a, b) => a + b) : 0;
  const onRoute = (s) => { let i = 0; while (i < legs.length - 1 && s > legs[i]) s -= legs[i++]; const p = route[i], q = route[i + 1], t = Math.max(0, Math.min(1, s / legs[i])); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
  let parts, spot = [x, y], ahead = heading, total = 0;
  const marks = course && course.map((p, i) => { const at = total, q = course[(i + 1) % course.length]; total += hypot(q[0] - p[0], q[1] - p[1]); return at; });
  const along = (s) => {
    s = ((s % total) + total) % total;
    let lo = 0, hi = marks.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (marks[m] <= s) lo = m; else hi = m - 1; }
    const p = course[lo], q = course[(lo + 1) % course.length], t = (s - marks[lo]) / (((lo + 1 < marks.length ? marks[lo + 1] : total) - marks[lo]) || 1);
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  };
  return {
    x, y, r: 3, h: sail ? 4 : 1, low: SEA + 1.5, kind: 'boat', sailing: !!course, mast: sail,
    /** Rudert dt Sekunden hinaus oder zurück; wahr, wenn es wieder am Liegeplatz ist. */
    row(dt, out) {
      const was = done;
      done = Math.max(0, Math.min(reach, done + (out ? dt : -dt) * 0.75));
      crew = out || done > 0; rowing = done !== was;
      return done === 0;
    },
    get away() { return done; },
    at: (time) => (course ? along(time * speed + seed * 13) : [x, y]),
    build(scene) {
      const b = (parts = recorder(scene)), f = frame(0, 0);
      hull(b, f, long, wide, sail ? 0.55 : 0.4, RAMP[paint]);
      if (!sail) { for (const s of [-1, 1]) box(b, f, [s * 0.2 - 0.03, -0.7, 0.4], [0.06, 1.4, 0.05], [RAMP.bark, 0.44]); return; } // Ruder
      box(b, f, [-0.05, 0.25, 0], [0.1, 0.1, 3.3], [RAMP.bark, 0.3]);
      const cloth = (front) => (u, v, c) => {
        if (front ? u > 1 - v : u > 1 - v * 0.92) return false;
        const seam = Math.floor(v * 40) % 10 === 0; c.ramp = front ? RAMP.white : seed % 2 ? RAMP.tile : RAMP.white; c.amb = seam ? 0.3 : 0.42;
      };
      for (const k of [1, -1]) {
        quad(b, f, [0, 0.22, 0.75], [0.25, -1.75, 0], [0, 0, 2.4], [k * 0.99, k * 0.14, 0], cloth(false), [28, 47]);
        quad(b, f, [0, 0.38, 0.7], [-0.1, 1.2, 0], [0, 0, 2.1], [k * 0.99, k * 0.08, 0], cloth(true), [19, 41]);
      }
      box(b, f, [-0.03, -1.5, 0.68], [0.06, 1.75, 0.06], [RAMP.bark, 0.26]);
      quad(b, f, [0, 0.3, 3.3], [0, -0.5, 0], [0, 0, 0.22], [1, 0, 0], [RAMP.yellow, 0.45]);
      quad(b, f, [0, 0.3, 3.3], [0, -0.5, 0], [0, 0, 0.22], [-1, 0, 0], [RAMP.yellow, 0.45]);
    },
    update({ time }) {
      if (route) { // Bug voraus; am Fischgrund dreht es sich langsam zurück
        spot = onRoute(done);
        const p = onRoute(done - 0.9), q = onRoute(done + 0.9), dx = q[0] - p[0], dy = q[1] - p[1], w = Math.max(0, 1 - done / 1.8), v = [dx + heading[0] * w * 3, dy + heading[1] * w * 3], len = hypot(...v) || 1;
        ahead = [v[0] / len, v[1] / len];
        [this.x, this.y] = spot;
      }
      if (!course) return;
      spot = this.at(time);
      const p = this.at(time + 1.2), q = this.at(time - 1.2), len = hypot(p[0] - q[0], p[1] - q[1]) || 1;
      ahead = [(p[0] - q[0]) / len, (p[1] - q[1]) / len];
      [this.x, this.y] = spot;
    },
    live(g, { time, sky }) {
      const bob = sin(time * 1.3 + phase) * (0.05 + sky.storm * 0.13), f = frame(...spot, ahead, -SEA + bob);
      parts.play(g, f);
      if (crew) { // Fischer an den Riemen
        sprite(g, f.at([0, -0.12, 0.2]), ROWER, SAILOR);
        const beat = rowing ? time * 2.6 : 0.6, swing = sin(beat) * 0.5, dip = rowing ? cos(beat) * 0.14 : 0.1;
        for (const s of [-1, 1]) for (let i = 0; i <= 14; i++) { const t = i / 14; g.project(...f.at([s * (0.2 + t * 1.25), swing * t, 0.42 - t * (0.3 - dip)])); g.put(Math.round(g.px), Math.round(g.py), g.pc + 0.05, RAMP.bark, 0.4, 0.4); }
      }
      const foam = (a, t) => { g.project(...f.at([a, t, 0.02 - bob])); g.put(Math.round(g.px), Math.round(g.py), g.pc, RAMP.white, 0.5, g.sun[2] * 0.6); };
      if (course) for (let k = 0; k < 26; k++) { // Bugwelle, die nach hinten auseinanderläuft
        const t = (k / 26 + time * 0.35) % 1, a = 0.1 + t * 1.3;
        if (hash(k, 4) > t * 0.8) for (const s of [-1, 1]) foam(s * a, long * 0.5 - t * 4.6);
      }
    },
    lampsLive() { return sail ? [{ p: [...spot, -SEA + 0.9], n: [0, 0, 1], r: 3 }] : []; },
  };
}

const BENCHES = [[-0.95, 0.96], [-0.1, 0.96], [0.75, 0.94], [1.55, 0.78]]; // Bänke der Fähre von hinten nach vorn
/**
 * Fähre auf dem Rundkurs. sail() setzt sie nach der Uhr auf ihre Stelle.
 * @param {object} o.table  Fahrplan aus ferry.js
 * @param {number} o.index  die wievielte Fähre
 */
export function ferryboat({ table, index }) {
  const long = 6.4, wide = 2.2, [x, y] = table.at(0, index), paint = index ? RAMP.leaf : RAMP.paint;
  let parts, f = frame(x, y), pace = 0;
  return {
    x, y, r: 4.5, h: 4, low: SEA + 1.5, kind: 'boat', type: 'ferry', index, dock: null, next: 0, heading: [0, 1],
    sail(hours, time, storm) {
      const { s, dock, next } = table.where(hours, index), p = table.along(s), a = table.along(s - 1.5), b = table.along(s + 1.5), len = hypot(b[0] - a[0], b[1] - a[1]) || 1;
      pace = dock === null ? Math.min(1, Math.abs(s - this.s) * 25 || pace) : 0;
      Object.assign(this, { x: p[0], y: p[1], s, dock, next, heading: [(b[0] - a[0]) / len, (b[1] - a[1]) / len] });
      f = frame(...p, this.heading, -SEA + sin(time * 1.1 + index * 2) * (0.03 + storm * 0.08));
    },
    /** Sitzplatz p in der Welt, drei auf jeder Bank. */
    seat(p) { const [t, half] = BENCHES[Math.floor(p % SEATS / 3)]; return f.at([(p % 3 - 1) * half * 0.66, t + 0.12, 0.5]); },
    /** Liegt ein Punkt im Umriss? */
    covers(px, py) { const dx = px - this.x, dy = py - this.y, [hx, hy] = this.heading; return Math.abs(dx * hx + dy * hy) < long / 2 && Math.abs(dx * hy - dy * hx) < wide / 2; },
    build(scene) {
      const b = (parts = recorder(scene)), o = frame(0, 0);
      hull(b, o, long, wide, 0.62, paint, BENCHES, 0.44);
      // Steuerhaus am Heck, Schornstein und Fahnenmast
      box(b, o, [-0.6, -2.75, 0.06], [1.2, 1.15, 1.25], (U, V, c) => {
        const pane = V > 10 && V < 20 && U % 9 > 1;
        c.ramp = pane ? RAMP.glass : V < 5 ? paint : RAMP.white; c.amb = pane ? 0.3 : U % 5 === 0 ? 0.34 : 0.42;
        if (pane) { c.on = 0; c.glow = 0.8; }
      }, [RAMP.white, 0.4]);
      box(b, o, [-0.72, -2.87, 1.31], [1.44, 1.39, 0.1], [paint, 0.3], [paint, 0.42]);
      round(b, o, [0.25, -2.45], 1.41, 2.05, () => 0.15, (a, z, c) => { c.ramp = z > 1.85 ? RAMP.bark : RAMP.yellow; c.amb = z > 1.85 ? 0.12 : 0.36; }, { sides: 8, step: 0.6, cap: [RAMP.bark, 0.05] });
      box(b, o, [-0.04, 2.35, 0.2], [0.08, 0.08, 1.7], [RAMP.bark, 0.26]);
      for (const k of [1, -1]) quad(b, o, [0, 2.35, 1.55], [0, -0.7, 0], [0, 0, 0.32], [k, 0, 0], (u, v, c) => { c.ramp = Math.floor(v * 3) === 1 ? RAMP.white : paint; c.amb = 0.42; }, [11, 6]);
    },
    live(g, { time }) {
      parts.play(g, f);
      sprite(g, f.at([0.3, -1.35, 0.3]), ROWER, SAILOR); // Fährmann
      if (pace > 0) for (let i = 0; i < 6; i++) { // Rauchwölkchen
        const t = (time * 0.5 + i / 6) % 1, p = f.at([0.25, -2.45 - t * 2.2 * pace, 2.15 + t * 0.9]);
        g.ball(...p, 0.1 + t * 0.16, RAMP.white, 0.42 - t * 0.12);
      }
      if (pace > 0) for (let k = 0; k < 70; k++) { // Bugwelle und Kielwasser
        const t = (k / 70 + time * 0.6) % 1, a = 0.2 + t * 2.2;
        if (hash(k, 4) < t * 0.8) continue;
        for (const s of [-1, 1]) { g.project(...f.at([s * a, long * 0.48 - t * 8.5, 0.03])); g.put(Math.round(g.px), Math.round(g.py), g.pc, RAMP.white, 0.5, g.sun[2] * 0.6); }
      }
    },
    lampsLive: () => [{ p: f.at([0, 2.3, 1.9]), n: [0, 0, 1], r: 3.2 }, { p: f.at([0, -1.4, 1]), n: [0, 0, 1], r: 2.6 }],
  };
}

/** Leuchtturm; nachts kreist sein Strahl über das Meer. */
export function lighthouse({ x = 0, y = 0, front = 'south', seed = 1 } = {}) {
  const f = frame(x, y, DIRS[front]), high = 6.4, radius = (z) => 1.2 - z * 0.07, stone = masonry(RAMP.stone, 0.3, seed), light = high + 0.5;
  const turn = (time) => time * 0.5 + seed;
  return {
    x, y, w: 2.6, d: 2.6, door: f.at([0, 1.2, 0]).slice(0, 2), out: DIRS[front], r: 26, h: 9, low: SEA, kind: 'house', type: 'lighthouse',
    build(b) {
      round(b, f, [0, 0], 0, high, radius, (a, z, out) => {
        const u = ((a + 0.5) % 1 - 0.5) * 6.28 * radius(z) * 16, V = Math.floor(z * 19.6), side = ((a + 0.125) % 0.25 - 0.125) * 6.28 * radius(z) * 16;
        if (Math.abs(u) < 5 && V < 24) { out.ramp = RAMP.paint; out.amb = Math.abs(u) > 4 || V > 22 ? 0.5 : 0.2; return; }
        if (V < 8) return stone(Math.floor(a * 120), V, out);
        if (Math.abs(side) < 2.6 && [38, 64, 90].some((v) => V >= v && V < v + 8)) { out.ramp = RAMP.glass; out.amb = 0.14; out.on = 0.3; out.glow = 0.5; return; }
        const red = Math.floor((z - 0.4) / 1.2) % 2 === 1;
        out.ramp = red ? RAMP.tile : RAMP.white; out.amb = (red ? 0.28 : 0.42) + (hash(Math.floor(a * 80), V >> 1, seed) - 0.5) * 0.07;
      }, { step: 0.4 });
      round(b, f, [0, 0], high, high + 0.14, () => 1.1, (a, z, out) => { out.ramp = RAMP.slate; out.amb = 0.2; }, { cap: [RAMP.stone, 0.32] });
      for (let i = 0; i < 16; i++) for (let k = 0; k < 4; k++) b.addBall(...f.at([sin(i * 0.3927) * 1.02, cos(i * 0.3927) * 1.02, high + 0.2 + k * 0.1]), 0.035, RAMP.bark, 0.2);
      for (let i = 0; i < 90; i++) b.addBall(...f.at([sin(i * 0.0698) * 1.02, cos(i * 0.0698) * 1.02, high + 0.55]), 0.04, RAMP.bark, 0.26);
      round(b, f, [0, 0], high + 0.14, high + 1, () => 0.55, (a, z, out) => { const bar = (a * 8) % 1 < 0.14; out.ramp = bar ? RAMP.bark : RAMP.glass; out.amb = bar ? 0.2 : 0.4; if (!bar) { out.on = 0; out.glow = 0.95; } }, { step: 1 });
      const tiles = shingles(RAMP.tile, seed);
      round(b, f, [0, 0], high + 1, high + 1.75, (z) => 0.74 * Math.sqrt(Math.max(0.02, 1 - (z - high - 1) / 0.78)), (a, z, out) => tiles(Math.floor(a * 64), Math.floor((high + 1.8 - z) * 20), out), { step: 0.1, cap: [RAMP.tile, 0.3] });
      b.addBall(...f.at([0, 0, high + 1.85]), 0.1, RAMP.yellow, 0.45);
    },
    lamps: ({ hour }) => (hour > 17.6 || hour < 5.6 ? [{ p: f.at([0, 1.5, 0.9]), n: f.dir([0, 1, 0]), r: 2.4 }] : []),
    live(g, { time, hour }) {
      if (!isNight(hour)) return;
      const a = turn(time), o = f.at([0, 0, light]);
      g.shine(o, [o[0] + cos(a) * 25, o[1] + sin(a) * 25, -SEA]);
    },
    lampsLive({ time }) {
      const a = turn(time), pool = (s, r) => ({ p: [x + cos(a) * s, y + sin(a) * s, -SEA], n: [0, 0, 1], r });
      return [{ p: f.at([0, 0, light]), n: [0, 0, 1], r: 1.6 }, pool(12, 2.5), pool(14.5, 3), pool(17, 3.5), pool(20, 4), pool(23, 4.5)];
    },
  };
}

const GLIDE = ['w.......w', '.ww...ww.', '...wbw...', '....b....'];
const FLAP = ['...wbw...', '.wwwbwww.', 'g.......g'];
/** Möwen, die über der Küste kreisen. */
export function gulls({ x = 0, y = 0, count = 4, seed = 1 } = {}) {
  const rand = rng(seed), birds = Array.from({ length: count }, () => ({ r: 2 + rand() * 5, z: 2.4 + rand() * 2.6, a: rand() * 6.28, v: (0.22 + rand() * 0.14) * (rand() < 0.5 ? -1 : 1), beat: rand() * 9 }));
  const colors = { w: [RAMP.white, 0.46], b: [RAMP.white, 0.34], g: [RAMP.stone, 0.3] };
  const at = (b, t) => { const a = b.a + b.v * t; return [x + cos(a) * b.r + sin(t * 0.13 + b.a) * 2, y + sin(a) * b.r, b.z + sin(t * 0.7 + b.a) * 0.4]; };
  return {
    x, y, r: 9, h: 6, low: SEA + 1, kind: 'gulls',
    shadow(g, { time, hour, sky }) { if (!isNight(hour) && sky.storm < 0.6) for (const b of birds) g.cast(...at(b, time), 0.11); },
    live(g, { time, hour, sky }) {
      if (isNight(hour) || sky.storm >= 0.6) return; // nachts und bei Sturm sitzen sie irgendwo im Trockenen
      for (const b of birds) sprite(g, at(b, time), (time + b.beat) % 9 < 2.4 && Math.floor(time * 7) & 1 ? FLAP : GLIDE, colors);
    },
  };
}

/** Treibholz: ein gebleichter Stamm am Strand. */
export function driftwood({ x = 0, y = 0, z = 0, seed = 1 } = {}) {
  const rand = rng(seed), a = rand() * 3.14, long = 0.7 + rand() * 0.8;
  return {
    x, y, r: 1.2, h: 0.6, low: SEA + 1, kind: 'driftwood',
    build(b) {
      const lay = (o, angle, len, r) => { for (let t = 0; t <= len; t += r * 0.6) b.addBall(o[0] + cos(angle) * t, o[1] + sin(angle) * t, z + r * 0.7 + (o[2] ?? 0) * t, r * (1 - t / len * 0.4), RAMP.path, 0.24, 1); };
      lay([x - cos(a) * long / 2, y - sin(a) * long / 2], a, long, 0.12);
      lay([x, y, 0.4], a + 0.9, 0.5, 0.06);
    },
  };
}
