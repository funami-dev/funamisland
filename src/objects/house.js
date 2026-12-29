import { RAMP } from '../palette.js';
import { hash } from '../noise.js';
import { windowLit } from '../env.js';
import { smoke as puff, thatch } from '../kit.js';
import { hypot } from '../exact.js';
import { sprite } from '../sprite.js';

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
 * @param {'tile'|'slate'|'straw'} o.roof Dachdeckung
 * @param {'south'|'north'|'east'|'west'} o.front  Seite mit der Tür
 * @param {'x'|'y'} o.ridge      First läuft Ost-West ('x') oder Nord-Süd ('y')
 * @param {string} o.type       'house' oder 'inn' (Gasthaus, Licht bis nach Mitternacht)
 * @param {boolean} o.smoke      raucht der Schornstein?
 */
export function house({ x = 0, y = 0, w = 4, d = 3, floors = 1, roof = 'tile', front = 'south', ridge = 'x', smoke = true, type = 'house', seed = 1 } = {}) {
  const vacant = type === 'home'; // steht leer, bis ein Spieler einzieht: dann erst brennt Licht und raucht der Schornstein
  // Gebaut wird um den Nullpunkt mit First in x-Richtung, für 'y' werden die Achsen getauscht.
  const swap = ridge === 'y';
  if (swap) { [w, d] = [d, w]; front = { south: 'east', east: 'south', north: 'west', west: 'north' }[front]; }
  const dir = ([a, b, c]) => (swap ? [b, a, c] : [a, b, c]);
  const at = (p) => { const [a, b, c] = dir(p); return [a + x, b + y, c]; };
  const quad = (b, o, e1, e2, n, look, size) => b.addQuad(at(o), dir(e1), dir(e2), dir(n), look, size);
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
  // Jedes Fenster hat eigene Zeiten, abends gehen die Lichter nacheinander an und wieder aus.
  const evening = (s, bay, floor) => (type === 'inn' ? 0.01 + 0.08 * hash(s.id + 50, bay, floor) : 0.1 + 0.9 * hash(s.id + 50, bay, floor));

  /** Farbe eines Wandpixels: U von links, V vom Boden. */
  function wall(s, U, V, out, dark = vacant) {
    const set = (ramp, amb) => { out.ramp = ramp; out.amb = amb; };
    const lamp = (on, glow) => { if (!dark) { out.on = on; out.glow = glow; } }; // leuchtet abends mit Helligkeit glow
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
        if (V > 16 && a < 3) { lamp(evening(s, bay, 0), 0.5); return set(RAMP.glass, 0.25); }
        return set(RAMP.bark, dx % 2 ? 0.2 : 0.12);
      }
      if (dx === 6 && V > 16 && V < 20) { lamp(0, 0.85); return set(RAMP.yellow, 0.2); } // Laterne
    } else if (floor < floors && hasWindow(s, bay, floor)) {
      if (a < 5 && v > 8 && v < 20) {
        if (a > 4 || v === 9 || v === 19) return set(RAMP.white, 0.38);
        if (dx === 0 || v === 15) return set(RAMP.white, 0.28);
        lamp(evening(s, bay, floor), 0.42 + (v - 9) * 0.03);
        const shine = (dx + v) % 7 < 2; // schräge Spiegelung
        return set(RAMP.glass, shine ? 0.42 : 0.16);
      }
      // Fensterläden und Blumenkasten
      if (a > 5 && a < 8 && v > 8 && v < 20) return set(roof === 'slate' ? RAMP.tile : RAMP.leaf, v % 2 ? 0.3 : 0.2);
      if (a < 6 && s.name === front) {
        if (v === 7) return set(RAMP.bark, 0.2);
        if (v === 8) return hash(U, floor, s.id) < 0.45 ? set(hash(U, 3) < 0.5 ? RAMP.tile : RAMP.yellow, 0.45) : set(RAMP.grass, 0.25);
      }
    } else if (floor < floors && Math.abs(Math.abs(dx) - (FLOOR_PX - v) * bayW / 2 / FLOOR_PX) < 1.1) {
      return set(RAMP.bark, 0.1); // Streben im fensterlosen Feld
    }
    if (floor === floors && s.gable) { // Giebelfeld
      const gx = Math.floor(U - s.W / 2), r = hypot(gx + 0.5, v - 9);
      if (r < 3.2) { lamp(evening(s, 9, 9), 0.6); return set(RAMP.glass, 0.25); }
      if (r < 4.4) return set(RAMP.white, 0.32);
      if (Math.abs(Math.abs(gx + 0.5) - 9) < 1) return set(RAMP.bark, 0.1);
    }
    const post = U % bayW < 1 || U % bayW >= bayW - 1 || U < 2 || U >= s.W - 2;
    if (v < 2 || (post && floor < floors) || (floor === floors - 1 && v >= FLOOR_PX - 2)) return set(RAMP.bark, 0.12);
    const underEave = !s.gable && V > H * PZ - 7 ? 0.1 : 0;
    set(RAMP.plaster, 0.4 - underEave + (hash(U >> 1, V >> 1, s.id) - 0.5) * 0.09);
  }

  // --- Dach ---
  const run = d / 2 + EAVE, rx = x0 - EAVE, rw = w + 2 * EAVE, nl = hypot(1, slope);
  const pitches = [1, -1].map((k) => ({ k, o: [rx, 0, top + 0.06], e1: [rw, 0, 0], e2: [0, k * run, -run * slope], n: [0, k * slope / nl, 1 / nl] }));
  const rows = Math.round(run * nl * 5.5);
  const straw = thatch(seed);
  const shingle = (k) => (u, v, out) => {
    if (roof === 'straw') return straw(Math.floor(u * rw * PX), Math.floor(v * rows * 4), out);
    const U = Math.floor(u * rw * PX), row = Math.floor(v * rows), f = v * rows - row;
    if (U < 2 || U >= rw * PX - 2) { out.ramp = RAMP.bark; out.amb = 0.3; return; }
    if (v < 0.035) { out.ramp = RAMP[roof]; out.amb = 0.42; return; } // First
    const shift = U + (row % 2) * 3, col = Math.floor(shift / 6);
    out.ramp = RAMP[roof];
    out.amb = 0.24 + hash(col, row, seed + k) * 0.13 - (f > 0.72 ? 0.13 : 0) - (shift % 6 === 0 ? 0.08 : 0);
  };

  /** Quader aus vier Wänden und Deckel; tex bekommt Pixelkoordinaten. */
  function box(g, [bx, by, bz], [bw, bd, bh], ramp, tex) {
    const face = (len) => (u, v, out) => { out.ramp = ramp; out.amb = tex(Math.floor(u * len * PX), Math.floor(v * bh * PZ)); };
    const up = [0, 0, bh];
    quad(g, [bx, by + bd, bz], [bw, 0, 0], up, [0, 1, 0], face(bw), [bw * PX, bh * PZ]);
    quad(g, [bx, by, bz], [bw, 0, 0], up, [0, -1, 0], face(bw), [bw * PX, bh * PZ]);
    quad(g, [bx + bw, by, bz], [0, bd, 0], up, [1, 0, 0], face(bd), [bd * PX, bh * PZ]);
    quad(g, [bx, by, bz], [0, bd, 0], up, [-1, 0, 0], face(bd), [bd * PX, bh * PZ]);
    quad(g, [bx, by, bz + bh], [bw, 0, 0], [0, bd, 0], [0, 0, 1], [ramp, 0.34]);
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
  const face = (s, dark) => (u, v, out) => {
    const h = s.gable ? top : H, z = v * h;
    if (z > H && z > top - Math.abs(u - 0.5) * d * slope) return false; // Giebelschräge
    wall(s, Math.floor(u * s.W), Math.floor(z * PZ), out, dark);
  };
  const lively = [], sign = {}; // bewohnte Wände und Schilder als Bilder, nur beim leeren Haus
  // Schild neben der Tür: Haus auf gelbem Grund, solange es zu haben ist, sonst ein Herz
  const board = (rows) => (u, v, out) => { const c = rows[Math.min(rows.length - 1, Math.floor((1 - v) * rows.length))][Math.floor(u * rows[0].length)]; [out.ramp, out.amb] = { '#': [RAMP.bark, 0.2], o: [RAMP.yellow, 0.46], h: [RAMP.tile, 0.36], w: [RAMP.white, 0.44] }[c]; };
  const post = [doorX + outY * 1.05 + outX * 0.6, doorY - outX * 1.05 + outY * 0.6];

  return {
    x, y, w: swap ? d : w, d: swap ? w : d, door: [doorX, doorY], out: [outX, outY], r: hypot(w, d) / 2 + EAVE, h: top + 2, kind: 'house', type, floors, farm: roof === 'straw',

    postbox: null, mail: 0, // Stelle des Briefkastens (siehe gardens() in garden.js), ungelesene Briefe
    owned: null, yours: false, // Name des Spielers, der hier wohnt; ist man das selbst?

    build(g) {
      for (const s of sides) {
        const h = s.gable ? top : H;
        quad(g, s.o, s.e, [0, 0, h], s.n, face(s), [s.W, h * PZ]);
        if (vacant) lively.push({ s, rect: g.image(face(s, false), [s.W, h * PZ]) });
      }
      for (const { k, o, e1, e2, n } of pitches) {
        quad(g, o, e1, e2, n, shingle(k), [rw * PX, rows * 4]);
        quad(g, [o[0], o[1], o[2] - 0.05], e1, e2, n.map((v) => -v), [RAMP.bark, 0.08]); // Unterseite
        quad(g, [rx, k * run, o[2] + e2[2]], e1, [0, 0, -0.1], [0, k, 0], [RAMP.bark, 0.2]); // Traufe
        for (const [ex, nx] of [[rx, -1], [rx + rw, 1]]) quad(g, [ex, 0, o[2]], e2, [0, 0, -0.13], [nx, 0, 0], [RAMP.bark, 0.3]); // Ortgang
      }
      box(g, chimney.p, chimney.s, RAMP.tile, (U, V) => (V > 22 ? 0.4 : V % 3 === 0 || (U + (Math.floor(V / 3) % 2) * 2) % 4 === 0 ? 0.12 : 0.26));
      box(g, [...stepAt, 0], stepSize, RAMP.stone, () => 0.22);
      if (vacant) {
        g.addBall(...post, 0, 0.05, RAMP.bark, 0.3);
        for (const [ex, ey, nx, ny] of [[0.06, 0, 0, 1], [0.06, 0, 0, -1], [0, 0.06, 1, 0], [0, 0.06, -1, 0]]) g.addQuad([post[0] - ex / 2 + nx * 0.03, post[1] - ey / 2 + ny * 0.03, 0], [ex, ey, 0], [0, 0, 1], [nx, ny, 0], [RAMP.bark, 0.26]);
        sign.free = g.image(board(['########', '#ooooooo', '#ooohhoo', '#oohhhho', '#ohhhhhh', '#oowwwwo', '#oow##wo', '########'].map((r) => r.slice(0, 7) + '#')), [8, 8]);
        for (const [k, look] of Object.entries({ side: [RAMP.yellow, 0.34], lid: [RAMP.yellow, 0.5], pole: [RAMP.bark, 0.26], flag: [RAMP.tile, 0.5] })) sign[k] = g.image((u, v, out) => { [out.ramp, out.amb] = look; }, [1, 1]);
        sign.slot = g.image((u, v, out) => { const V = Math.floor(v * 6), U = Math.floor(u * 6); [out.ramp, out.amb] = V === 4 && U > 0 && U < 5 ? [RAMP.bark, 0.1] : V === 0 ? [RAMP.yellow, 0.3] : [RAMP.yellow, 0.46]; }, [6, 6]);
        sign.taken = g.image(board(['########', '#wwwwww#', '#whwwhw#', '#hhhhhh#', '#whhhhw#', '#wwhhww#', '#wwwwww#', '########']), [8, 8]);
      }
    },

    lamps({ hour }) {
      const list = [];
      if (vacant && !this.owned) return list;
      if (windowLit(0, hour)) {
        list.push({ p: doorAt.map((v, i) => v + along[i] * 0.4 + entry.n[i] * 0.3 + (i === 2 ? 0.75 : 0)), n: entry.n, r: 2.7 });
      }
      for (const s of sides) for (let b = 0; b < s.bays; b++) {
        if (!hasWindow(s, b, 0) || !windowLit(evening(s, b, 0), hour)) continue;
        const t = (b + 0.5) / s.bays;
        list.push({ p: s.o.map((v, i) => v + s.e[i] * t + s.n[i] * 0.45 + (i === 2 ? 0.45 : 0)), n: s.n, r: 1.5 });
      }
      return list.map((l) => ({ p: at(l.p), n: dir(l.n), r: l.r }));
    },

    live(g, env) {
      if (vacant) {
        const rect = this.owned ? sign.taken : sign.free, side = [outY * 0.72, -outX * 0.72];
        for (const k of [1, -1]) g.quad([post[0] - side[0] / 2 + outX * 0.035 * k, post[1] - side[1] / 2 + outY * 0.035 * k, 0.42], [...side, 0], [0, 0, 0.6], [outX * k, outY * k, 0], rect);
        if (!this.owned) return;
        if (this.postbox) mailbox(g, this.postbox, [outX, outY], sign, this.mail, env.calm ? 0 : env.time);
        for (const { s, rect: r } of lively) g.quad(at(s.o.map((v, i) => v + s.n[i] * 0.012)), dir(s.e), [0, 0, s.gable ? top : H], dir(s.n), r);
      }
      if (smoke) puff(g, at(flue), env, seed);
    },
  };
}

const ENVELOPE = ['ddddddddd', 'dwbbbbbwd', 'dbwbbbwbd', 'dbbwrwbbd', 'dbbbbbbbd', 'ddddddddd'], PAPER = { b: [RAMP.white, 0.58], w: [RAMP.stone, 0.3], d: [RAMP.bark, 0.12], r: [RAMP.tile, 0.5] };
/** Briefkasten auf einem Pfahl, Schlitz nach vorn. Liegt Post darin, steht das Fähnchen hoch und ein Umschlag schwebt darüber. */
function mailbox(g, [x, y], [ox, oy], art, mail, time) {
  const cuboid = (w, d, z, h, sides, lid) => { // w quer zur Tür, d nach vorn
    const [ex, ey] = ox ? [d, w] : [w, d], a = [x - ex / 2, y - ey / 2, z], up = [0, 0, h];
    for (const [o, e, n] of [[[a[0], a[1] + ey, z], [ex, 0, 0], [0, 1, 0]], [a, [ex, 0, 0], [0, -1, 0]], [[a[0] + ex, a[1], z], [0, ey, 0], [1, 0, 0]], [a, [0, ey, 0], [-1, 0, 0]]]) g.quad(o, e, up, n, n[0] === ox && n[1] === oy ? sides[0] : sides[1]);
    if (lid) g.quad([a[0], a[1], z + h], [ex, 0, 0], [0, ey, 0], [0, 0, 1], lid);
  };
  cuboid(0.08, 0.08, 0, 0.5, [art.pole, art.pole]);
  cuboid(0.36, 0.28, 0.48, 0.3, [art.slot, art.side], art.lid);
  if (!mail) return;
  const side = [oy * 0.21, -ox * 0.21];
  for (const k of [1, -1]) g.quad([x + side[0] - ox * 0.07, y + side[1] - oy * 0.07, 0.74], [ox * 0.16, oy * 0.16, 0], [0, 0, 0.22], [oy * k, -ox * k, 0], art.flag);
  sprite(g, [x, y, 1.12 + Math.sin(time * 2.4) * 0.05], ENVELOPE, PAPER);
}
