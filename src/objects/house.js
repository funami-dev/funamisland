import { RAMP } from '../palette.js';
import { hash } from '../noise.js';
import { WIND_DIR } from '../env.js';

// Wandtexturen rechnen in Bildpixeln: 16 pro Kachel waagerecht, 19.6 pro Einheit Höhe.
const PX = 16, PZ = 19.6;
const FLOOR = 1.38; // Stockwerkshöhe
const FLOOR_PX = Math.round(FLOOR * PZ);
const EAVE = 0.28; // Dachüberstand

/**
 * Fachwerkhaus mit Satteldach.
 * @param {object} o
 * @param {number} o.x, o.y      Mitte in Kacheln
 * @param {number} o.w, o.d      Breite (x) und Tiefe (y) in Kacheln
 * @param {number} o.floors      Stockwerke
 * @param {'tile'|'slate'} o.roof Dachdeckung
 * @param {'south'|'north'|'east'|'west'} o.front  Seite mit der Tür
 * @param {'x'|'y'} o.ridge      First läuft Ost-West ('x') oder Nord-Süd ('y')
 * @param {boolean} o.smoke      raucht der Schornstein?
 */
export function house({ x = 0, y = 0, w = 4, d = 3, floors = 1, roof = 'tile', front = 'south', ridge = 'x', smoke = true, seed = 1 } = {}) {
  // Gebaut wird um den Nullpunkt mit First in x-Richtung, für 'y' werden die Achsen getauscht.
  const swap = ridge === 'y';
  if (swap) { [w, d] = [d, w]; front = { south: 'east', east: 'south', north: 'west', west: 'north' }[front]; }
  const dir = ([a, b, c]) => (swap ? [b, a, c] : [a, b, c]);
  const at = (p) => { const [a, b, c] = dir(p); return [a + x, b + y, c]; };
  const quad = (g, o, e1, e2, n, tex) => g.quad(at(o), dir(e1), dir(e2), dir(n), tex);
  const x0 = -w / 2, x1 = w / 2, y0 = -d / 2, y1 = d / 2;
  const H = floors * FLOOR, rise = d * 0.46, slope = rise / (d / 2), top = H + rise;

  const sides = [
    { name: 'south', o: [x0, y1, 0], e: [w, 0, 0], n: [0, 1, 0], len: w },
    { name: 'north', o: [x0, y0, 0], e: [w, 0, 0], n: [0, -1, 0], len: w },
    { name: 'east', o: [x1, y0, 0], e: [0, d, 0], n: [1, 0, 0], len: d, gable: true },
    { name: 'west', o: [x0, y0, 0], e: [0, d, 0], n: [-1, 0, 0], len: d, gable: true },
  ];
  sides.forEach((s, i) => {
    s.id = i + seed * 10;
    s.W = Math.round(s.len * PX);
    s.bays = Math.max(1, Math.round(s.W / 17));
    s.door = s.name === front ? s.bays >> 1 : -1;
  });
  const hasWindow = (s, bay, floor) => !(floor === 0 && bay === s.door) && (s.name === front || hash(s.id, bay, floor) < 0.68);
  // Jedes Fenster hat eigene Zeiten, abends gehen die Lichter nacheinander an.
  const isLit = (s, bay, floor, hour) => {
    const r = hash(s.id + 50, bay, floor);
    return hour > 17.6 + r * 1.8 || hour < 5.6 + r * 1.2;
  };

  /** Farbe eines Wandpixels: U von links, V vom Boden. */
  function wall(s, U, V, hour, out) {
    const set = (ramp, amb) => { out.ramp = ramp; out.amb = amb; };
    if (V < 5) { // Steinsockel
      const row = V < 2 ? 0 : 1, col = Math.floor((U + row * 4) / 8);
      const joint = V === 2 || (U + row * 4) % 8 === 0;
      return set(RAMP.stone, joint ? 0.12 : 0.24 + hash(s.id, col, row) * 0.14);
    }
    const bayW = s.W / s.bays, bay = Math.min(s.bays - 1, Math.floor(U / bayW));
    const dx = Math.floor(U - (bay + 0.5) * bayW), a = Math.abs(dx + 0.5); // Abstand zur Feldmitte
    const floor = Math.min(floors, Math.floor(V / FLOOR_PX)), v = V - floor * FLOOR_PX;

    if (floor === 0 && bay === s.door) {
      if (a < 5 && V < 23) {
        if (a > 4 || V === 22) return set(RAMP.bark, 0.42);
        if (dx === 2 && V === 13) return set(RAMP.yellow, 0.5);
        if (V > 16 && a < 3) return isLit(s, bay, 0, hour) ? set(RAMP.glow, 0.5) : set(RAMP.glass, 0.25);
        return set(RAMP.bark, dx % 2 ? 0.2 : 0.12);
      }
      if (dx === 6 && V > 16 && V < 20) return hour > 17.6 || hour < 6.8 ? set(RAMP.glow, 0.85) : set(RAMP.yellow, 0.2); // Laterne
    } else if (floor < floors && hasWindow(s, bay, floor)) {
      if (a < 5 && v > 8 && v < 20) {
        if (a > 4 || v === 9 || v === 19) return set(RAMP.white, 0.38);
        if (dx === 0 || v === 15) return set(RAMP.white, 0.28);
        if (isLit(s, bay, floor, hour)) return set(RAMP.glow, 0.42 + (v - 9) * 0.03);
        const shine = (dx + v) % 7 < 2; // schräge Spiegelung
        return set(RAMP.glass, shine ? 0.42 : 0.16);
      }
      // Fensterläden und Blumenkasten
      if (a > 5 && a < 8 && v > 8 && v < 20) return set(roof === 'tile' ? RAMP.leaf : RAMP.tile, v % 2 ? 0.3 : 0.2);
      if (a < 6 && s.name === front) {
        if (v === 7) return set(RAMP.bark, 0.2);
        if (v === 8) return hash(U, floor, s.id) < 0.45 ? set(hash(U, 3) < 0.5 ? RAMP.tile : RAMP.yellow, 0.45) : set(RAMP.grass, 0.25);
      }
    } else if (floor < floors && Math.abs(Math.abs(dx) - (FLOOR_PX - v) * bayW / 2 / FLOOR_PX) < 1.1) {
      return set(RAMP.bark, 0.1); // Streben im fensterlosen Feld
    }
    if (floor === floors && s.gable) { // Giebelfeld
      const gx = Math.floor(U - s.W / 2), r = Math.hypot(gx + 0.5, v - 9);
      if (r < 3.2) return isLit(s, 9, 9, hour) ? set(RAMP.glow, 0.6) : set(RAMP.glass, 0.25);
      if (r < 4.4) return set(RAMP.white, 0.32);
      if (Math.abs(Math.abs(gx + 0.5) - 9) < 1) return set(RAMP.bark, 0.1);
    }
    const post = U % bayW < 1 || U % bayW >= bayW - 1 || U < 2 || U >= s.W - 2;
    if (v < 2 || (post && floor < floors) || (floor === floors - 1 && v >= FLOOR_PX - 2)) return set(RAMP.bark, 0.12);
    const underEave = !s.gable && V > H * PZ - 7 ? 0.1 : 0;
    set(RAMP.plaster, 0.4 - underEave + (hash(U >> 1, V >> 1, s.id) - 0.5) * 0.09);
  }

  // --- Dach ---
  const run = d / 2 + EAVE, rx = x0 - EAVE, rw = w + 2 * EAVE, nl = Math.hypot(1, slope);
  const pitches = [1, -1].map((k) => ({ k, o: [rx, 0, top + 0.06], e1: [rw, 0, 0], e2: [0, k * run, -run * slope], n: [0, k * slope / nl, 1 / nl] }));
  const rows = Math.round(run * nl * 5.5);
  const shingle = (k) => (u, v, out) => {
    const U = Math.floor(u * rw * PX), row = Math.floor(v * rows), f = v * rows - row;
    if (U < 2 || U >= rw * PX - 2) { out.ramp = RAMP.bark; out.amb = 0.3; return; }
    if (v < 0.035) { out.ramp = RAMP[roof]; out.amb = 0.42; return; } // First
    const shift = U + (row % 2) * 3, col = Math.floor(shift / 6);
    out.ramp = RAMP[roof];
    out.amb = 0.24 + hash(col, row, seed + k) * 0.13 - (f > 0.72 ? 0.13 : 0) - (shift % 6 === 0 ? 0.08 : 0);
  };
  const plain = (ramp, amb) => (u, v, out) => { out.ramp = ramp; out.amb = amb; };

  /** Quader aus vier Wänden und Deckel; tex bekommt Pixelkoordinaten. */
  function box(g, [bx, by, bz], [bw, bd, bh], ramp, tex) {
    const face = (len) => (u, v, out) => { out.ramp = ramp; out.amb = tex(Math.floor(u * len * PX), Math.floor(v * bh * PZ)); };
    const up = [0, 0, bh];
    quad(g, [bx, by + bd, bz], [bw, 0, 0], up, [0, 1, 0], face(bw));
    quad(g, [bx, by, bz], [bw, 0, 0], up, [0, -1, 0], face(bw));
    quad(g, [bx + bw, by, bz], [0, bd, 0], up, [1, 0, 0], face(bd));
    quad(g, [bx, by, bz], [0, bd, 0], up, [-1, 0, 0], face(bd));
    quad(g, [bx, by, bz + bh], [bw, 0, 0], [0, bd, 0], [0, 0, 1], plain(ramp, 0.34));
  }
  const chimney = { p: [x1 - w * 0.27, -0.62, top - 0.9], s: [0.44, 0.44, 1.35] };
  const flue = [chimney.p[0] + 0.22, chimney.p[1] + 0.22, chimney.p[2] + 1.4];

  // Trittstein vor der Tür
  const entry = sides.find((s) => s.name === front);
  const mid = (entry.door + 0.5) / entry.bays;
  const doorAt = entry.o.map((v, i) => v + entry.e[i] * mid);
  const along = entry.e.map((v) => v / entry.len);
  const stepSize = [0.8 * along[0] + 0.36 * Math.abs(entry.n[0]), 0.8 * along[1] + 0.36 * Math.abs(entry.n[1]), 0.13];
  const stepAt = [0, 1].map((i) => doorAt[i] + entry.n[i] * 0.18 - stepSize[i] / 2);

  const [doorX, doorY] = at(doorAt), [outX, outY] = dir(entry.n);

  return {
    x, y, w: swap ? d : w, d: swap ? w : d, door: [doorX, doorY], out: [outX, outY], r: Math.hypot(w, d) / 2 + EAVE, h: top + 2, kind: 'house',

    still(g, { hour }) {
      for (const s of sides) {
        const h = s.gable ? top : H;
        quad(g, s.o, s.e, [0, 0, h], s.n, (u, v, out) => {
          const z = v * h;
          if (z > H && z > top - Math.abs(u - 0.5) * d * slope) return false; // Giebelschräge
          wall(s, Math.floor(u * s.W), Math.floor(z * PZ), hour, out);
        });
      }
      for (const { k, o, e1, e2, n } of pitches) {
        quad(g, o, e1, e2, n, shingle(k));
        quad(g, [o[0], o[1], o[2] - 0.05], e1, e2, n.map((v) => -v), plain(RAMP.bark, 0.08)); // Unterseite
        quad(g, [rx, k * run, o[2] + e2[2]], e1, [0, 0, -0.1], [0, k, 0], plain(RAMP.bark, 0.2)); // Traufe
        for (const [ex, nx] of [[rx, -1], [rx + rw, 1]]) quad(g, [ex, 0, o[2]], e2, [0, 0, -0.13], [nx, 0, 0], plain(RAMP.bark, 0.3)); // Ortgang
      }
      box(g, chimney.p, chimney.s, RAMP.tile, (U, V) => (V > 22 ? 0.4 : V % 3 === 0 || (U + (Math.floor(V / 3) % 2) * 2) % 4 === 0 ? 0.12 : 0.26));
      box(g, [...stepAt, 0], stepSize, RAMP.stone, () => 0.22);
    },

    shadowStill(g) {
      for (const s of sides) g.castQuad(at(s.o), dir(s.e), [0, 0, H]);
      for (const { o, e1, e2 } of pitches) g.castQuad(at(o), dir(e1), dir(e2));
      const [cx, cy, cz] = chimney.p, [cw, cd, ch] = chimney.s;
      g.castQuad(at([cx, cy + cd / 2, cz]), dir([cw, 0, 0]), [0, 0, ch]);
      g.castQuad(at([cx + cw / 2, cy, cz]), dir([0, cd, 0]), [0, 0, ch]);
    },

    lamps({ hour }) {
      const list = [];
      if (hour > 17.6 || hour < 6.8) {
        list.push({ p: doorAt.map((v, i) => v + along[i] * 0.4 + entry.n[i] * 0.3 + (i === 2 ? 0.75 : 0)), n: entry.n, r: 2.7 });
      }
      for (const s of sides) for (let b = 0; b < s.bays; b++) {
        if (!hasWindow(s, b, 0) || !isLit(s, b, 0, hour)) continue;
        const t = (b + 0.5) / s.bays;
        list.push({ p: s.o.map((v, i) => v + s.e[i] * t + s.n[i] * 0.45 + (i === 2 ? 0.45 : 0)), n: s.n, r: 1.5 });
      }
      return list.map((l) => ({ p: at(l.p), n: dir(l.n), r: l.r }));
    },

    live(g, { time, wind, calm }) {
      if (calm || !smoke) return;
      const [fx, fy, fz] = at(flue);
      for (let i = 0; i < 20; i++) { // Rauch: steigt auf und wird vom Wind mitgenommen
        const t = (time * 0.16 + i / 20) % 1, drift = t * t * (0.35 + wind * 2.6);
        const curl = Math.sin(t * 9 + i * 2) * 0.2 * t;
        const r = (0.07 + 0.2 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05))) * (0.6 + 0.6 * hash(i, seed));
        g.ball(fx + WIND_DIR[0] * drift + curl, fy + WIND_DIR[1] * drift - curl, fz + t * (1.5 - wind * 0.5) + curl * 0.5, r, RAMP.white, 0.34);
      }
    },
  };
}
