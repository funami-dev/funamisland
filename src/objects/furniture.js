// Möbel fürs eigene Haus. Jedes steht um den Nullpunkt seines eigenen Koordinatensystems, die Vorderseite zeigt nach +y.
import { RAMP } from '../palette.js';
import { hash } from '../noise.js';
import { boards, box, quad, round } from '../kit.js';
import { cos, sin } from '../exact.js';

/** Farben zur Auswahl, gespeichert wird die Nummer: neue nur ans Ende setzen. */
export const COLORS = [['Rot', RAMP.tile], ['Blau', RAMP.paint], ['Grün', RAMP.leaf], ['Rosa', RAMP.blossom], ['Gelb', RAMP.yellow], ['Grau', RAMP.stone], ['Weiß', RAMP.white]];
const CUT = 0.5; // so hoch bleiben Möbel an Wänden stehen, die den Blick verdecken (wie in room.js)
const set = (out, ramp, amb) => { out.ramp = ramp; out.amb = amb; };
const wood = boards(RAMP.bark, 0.34, 7), dull = [RAMP.bark, 0.42];
const feet = (b, f, w, d, h) => { for (const x of [-w / 2 + 0.02, w / 2 - 0.09]) for (const y of [-d / 2 + 0.02, d / 2 - 0.09]) box(b, f, [x, y, 0], [0.07, 0.07, h], [RAMP.bark, 0.2]); };
const lid = (b, f, w, d) => quad(b, f, [-w / 2, -d / 2, CUT - 0.005], [w, 0, 0], [0, d, 0], [0, 0, 1], [RAMP.bark, 0.3]);

/**
 * w, d: Stellfläche; h: Höhe; flat: man kann darauf stehen und etwas darüberstellen; soft: man kann hindurchgehen.
 * top: so hoch liegt die Platte, darauf passt, was small ist; bloom: braucht einen Strauß dieser Art aus dem Garten, find: einen Fund vom Strand, ware: ein Stück vom Händler.
 * spot: Platz zum Sitzen oder Liegen; lights, candles, fires: [x, y, ...] wie in room.js.
 */
export const FURNITURE = {
  bed: {
    name: 'Bett', w: 0.75, d: 1.3, h: 0.48, spot: { at: [0, -0.36], bed: true },
    draw(b, f, c) {
      box(b, f, [-0.36, -0.64, 0], [0.72, 1.28, 0.2], wood);
      box(b, f, [-0.36, -0.64, 0], [0.72, 0.07, 0.48], wood, dull);
      box(b, f, [-0.32, -0.57, 0.2], [0.64, 1.17, 0.09], [c, 0.34], (u, v, out) => (v < 0.3 ? set(out, RAMP.white, u > 0.15 && u < 0.85 && v > 0.04 && v < 0.24 ? 0.5 : 0.4) : set(out, c, Math.floor(v * 18) % 4 === 0 ? 0.46 : 0.34)));
    },
  },
  table: {
    name: 'Tisch', w: 0.85, d: 0.6, h: 0.45, top: 0.41, candles: [[0, 0, 0.42]], lights: [[0, 0, 2]],
    draw(b, f, c) {
      feet(b, f, 0.8, 0.55, 0.36);
      box(b, f, [-0.41, -0.28, 0.36], [0.82, 0.56, 0.05], wood, (u, v, out) => (u > 0.3 && u < 0.7 ? set(out, c, Math.abs(u - 0.5) > 0.15 ? 0.48 : 0.36) : set(out, RAMP.bark, 0.46)));
      box(b, f, [-0.32, -0.1, 0.41], [0.09, 0.09, 0.08], [RAMP.white, 0.42]);
    },
  },
  chair: {
    name: 'Stuhl', w: 0.45, d: 0.45, h: 0.5, soft: true, spot: { at: [0, 0.04], act: 'sit' },
    draw(b, f, c) {
      feet(b, f, 0.38, 0.38, 0.13);
      box(b, f, [-0.18, -0.18, 0.1], [0.36, 0.36, 0.04], wood, (u, v, out) => set(out, c, Math.min(u, v, 1 - u, 1 - v) < 0.15 ? 0.3 : 0.42));
      box(b, f, [-0.18, -0.21, 0.1], [0.36, 0.05, 0.38], (U, V, out) => (V > 1 && V < 5 && U % 2 ? false : set(out, RAMP.bark, 0.36)), dull);
    },
  },
  armchair: {
    name: 'Sessel', w: 0.7, d: 0.65, h: 0.55, soft: true, spot: { at: [0, 0.1], act: 'sit' },
    draw(b, f, c) {
      box(b, f, [-0.33, -0.3, 0], [0.66, 0.6, 0.12], [c, 0.24], [c, 0.42]);
      box(b, f, [-0.33, -0.3, 0], [0.66, 0.14, 0.52], (U, V, out) => set(out, c, U % 4 === 2 && V % 4 === 2 ? 0.16 : 0.34), [c, 0.44]);
      for (const x of [-0.33, 0.22]) box(b, f, [x, -0.3, 0], [0.11, 0.58, 0.27], [c, 0.3], [c, 0.42]);
    },
  },
  shelf: {
    name: 'Regal', wall: true, w: 1, d: 0.3, h: 1.1,
    draw(b, f, c, seed) {
      lid(b, f, 0.98, 0.28);
      box(b, f, [-0.49, -0.14, 0], [0.98, 0.28, 1.1], (U, V, out, side) => {
        if (side !== 'front') return wood(U, V, out);
        const row = Math.floor(V / 7), v = V % 7, i = Math.floor(U / 2);
        if (v === 0 || U === 0 || U >= 15) return set(out, RAMP.bark, 0.36);
        if (hash(i, row, seed) < 0.86 && v <= 3 + Math.floor(hash(i, row, 3) * 3)) return set(out, [c, c, RAMP.umber, RAMP.white][Math.floor(hash(i, row, 5) * 4)], 0.26 + (U % 2) * 0.1);
        set(out, RAMP.bark, 0.1);
      }, [RAMP.bark, 0.4]);
    },
  },
  chest: {
    name: 'Truhe', wall: true, w: 0.65, d: 0.42, h: 0.32,
    draw(b, f, c) { box(b, f, [-0.31, -0.19, 0], [0.62, 0.38, 0.3], (U, V, out) => (V === 3 || U === 1 || U === 8 ? set(out, RAMP.yellow, 0.3) : set(out, c, 0.26)), (u, v, out) => set(out, u < 0.2 && u > 0.1 || u > 0.8 && u < 0.9 ? RAMP.yellow : c, 0.38)); },
  },
  rug: {
    name: 'Teppich', w: 1.5, d: 1, h: 0.03, flat: true,
    draw(b, f, c) {
      quad(b, f, [-0.75, -0.5, 0.03], [1.5, 0, 0], [0, 1, 0], [0, 0, 1], (u, v, out) => {
        const X = Math.floor(u * 24), Y = Math.floor(v * 16), e = Math.min(X, Y, 23 - X, 15 - Y);
        set(out, e === 1 || (e > 3 && (X + Y) % 6 === 0) ? (c === RAMP.yellow ? RAMP.umber : RAMP.yellow) : c, e === 1 ? 0.4 : 0.32);
      }, [24, 16]);
    },
  },
  plant: {
    name: 'Pflanze', wall: true, w: 0.4, d: 0.4, h: 0.75,
    draw(b, f, c, seed) {
      round(b, f, [0, 0], 0, 0.2, (z) => 0.11 + z * 0.25, (a, z, out) => set(out, RAMP.tile, z > 0.15 ? 0.4 : 0.28), { sides: 8, cap: [RAMP.soil, 0.2] });
      for (let i = 0; i < 7; i++) b.addBall(...f.at([cos(i * 2.4) * 0.12, sin(i * 2.4) * 0.12, 0.3 + i * 0.06]), 0.13 - i * 0.008, RAMP.leaf, 0.3 + hash(i, seed) * 0.16);
      for (let i = 0; i < 5; i++) b.addBall(...f.at([cos(i * 1.3 + 0.5) * 0.2, sin(i * 1.3 + 0.5) * 0.2, 0.36 + i * 0.075]), 0.045, c, 0.46);
    },
  },
  lamp: {
    name: 'Lampe', wall: true, w: 0.35, d: 0.35, h: 0.95, lights: [[0, 0, 3.4]],
    draw(b, f, c) {
      round(b, f, [0, 0], 0, 0.05, () => 0.13, (a, z, out) => set(out, RAMP.slate, 0.3), { sides: 8, cap: [RAMP.slate, 0.4] });
      box(b, f, [-0.025, -0.025, 0.05], [0.05, 0.05, 0.65], [RAMP.slate, 0.34]);
      round(b, f, [0, 0], 0.66, 0.92, (z) => 0.19 - (z - 0.66) * 0.35, (a, z, out) => { set(out, c, z < 0.71 ? 0.5 : 0.4); out.on = 0; out.glow = 0.75; }, { sides: 8, cap: [RAMP.glow, 0.6] });
    },
  },
  stove: {
    name: 'Ofen', wall: true, w: 0.7, d: 0.6, h: 1.15, fires: [[0, 0.3, 0.09]],
    draw(b, f, c) {
      lid(b, f, 0.62, 0.42);
      box(b, f, [-0.33, -0.28, 0], [0.66, 0.52, 0.1], [RAMP.stone, 0.26]);
      box(b, f, [-0.31, -0.26, 0.1], [0.62, 0.44, 0.75], (U, V, out, side) => {
        if (side === 'front' && Math.abs(U - 4.5) < 3 && V > 0 && V < 6) return set(out, RAMP.bark, 0.04);
        set(out, c, U % 5 === 0 || V % 5 === 0 ? 0.2 : 0.38 + hash(Math.floor(U / 5), Math.floor(V / 5), 3) * 0.08);
      }, [RAMP.stone, 0.4]);
      box(b, f, [-0.09, -0.2, 0.85], [0.18, 0.18, 0.5], [RAMP.slate, 0.3]);
    },
  },
};
// Darin schläft das eigene Tier, siehe lodge() in main.js
FURNITURE.basket = {
  name: 'Körbchen', w: 0.625, d: 0.5, h: 0.16, soft: true,
  draw(b, f, c) {
    const weave = (U, V, out) => set(out, RAMP.straw, (U + V) % 2 ? 0.2 : 0.32), rim = [RAMP.straw, 0.42];
    quad(b, f, [-0.26, -0.2, 0.05], [0.52, 0, 0], [0, 0.4, 0], [0, 0, 1], (u, v, out) => set(out, c, Math.min(u, v, 1 - u, 1 - v) < 0.12 ? 0.26 : 0.4), [13, 10]);
    box(b, f, [-0.31, -0.25, 0], [0.62, 0.06, 0.16], weave, rim); box(b, f, [-0.31, 0.19, 0], [0.62, 0.06, 0.09], weave, rim);
    for (const x of [-0.31, 0.25]) box(b, f, [x, -0.19, 0], [0.06, 0.38, 0.13], weave, rim);
  },
};
// Sträuße aus dem Garten; die Farbe ist die der Vase
const BLOOMS = {
  tulips: ['tulip', 'Tulpen', (b, p) => { b.addBall(...p, 0.05, RAMP.tile, 0.5); }],
  sunflowers: ['sunflower', 'Sonnenblumen', (b, [x, y, z]) => { b.addBall(x, y, z, 0.068, RAMP.yellow, 0.5); b.addBall(x + 0.012, y + 0.012, z + 0.045, 0.036, RAMP.bark, 0.22); }],
  lavenders: ['lavender', 'Lavendel', (b, [x, y, z]) => { for (const up of [-0.05, 0, 0.05]) b.addBall(x, y, z + up, 0.032 - up * 0.15, RAMP.paint, 0.5 + up); }],
  moonflowers: ['moonflower', 'Mondblumen', (b, [x, y, z]) => { b.addBall(x, y, z, 0.062, RAMP.glass, 0.8); b.addBall(x + 0.012, y + 0.012, z + 0.042, 0.03, RAMP.white, 0.6); }],
};
for (const [k, [bloom, name, flower]] of Object.entries(BLOOMS)) FURNITURE[k] = {
  name: `Vase mit ${name}`, bloom, small: true, w: 0.25, d: 0.25, h: 0.45, ...(k === 'moonflowers' && { lights: [[0, 0, 1.6]] }),
  draw(b, f, c) {
    round(b, f, [0, 0], 0, 0.17, (z) => (z < 0.09 ? 0.06 + z * 0.35 : 0.0915 - (z - 0.09) * 0.4), (a, z, out) => set(out, c, z > 0.07 && z < 0.1 ? 0.52 : 0.38), { sides: 8, cap: [c, 0.2] });
    for (let i = 0; i < 6; i++) {
      const r = i ? 0.095 : 0, x = cos(i * 1.257) * r, y = sin(i * 1.257) * r, z = i ? 0.31 + (i % 2) * 0.03 : 0.38;
      for (const t of [0.35, 0.7]) b.addBall(...f.at([x * t, y * t, 0.16 + (z - 0.16) * t]), 0.026, RAMP.leaf, 0.4);
      flower(b, f.at([x, y, z]));
    }
  },
};
// Fundstücke vom Strand, jedes auf einer kleinen Schale; die Farbe ist die der Schale
const ray = (b, f, n, reach, z, ramp, amb) => { for (let i = 0; i < n; i++) for (const t of [0.2, 0.45, 0.7, 1]) b.addBall(...f.at([cos(i * 6.2832 / n + 0.3) * reach * t, sin(i * 6.2832 / n + 0.3) * reach * t, z]), 0.036 - t * 0.016, ramp, amb + t * 0.12); };
const BEACH = {
  cockle: ['cockle', 'Herzmuschel', 0.16, (b, f) => { for (let i = -2; i <= 2; i++) for (const t of [0, 0.05, 0.1]) b.addBall(...f.at([i * (0.014 + t * 0.16), 0.05 - t, 0.075 + t * 0.35]), 0.03, RAMP.blossom, i % 2 ? 0.36 : 0.58); }],
  snail: ['snail', 'Schneckenhaus', 0.2, (b, f) => { for (let i = 0; i < 16; i++) { const a = i * 0.62, r = 0.075 - i * 0.0045; b.addBall(...f.at([cos(a) * r, 0, 0.12 + sin(a) * r]), 0.045 - i * 0.0018, RAMP.sand, i % 3 ? 0.62 : 0.3); } }],
  scallop: ['scallop', 'Jakobsmuschel', 0.2, (b, f) => { for (let i = -3; i <= 3; i++) for (const t of [0.03, 0.08, 0.13]) b.addBall(...f.at([sin(i * 0.28) * t, 0, 0.055 + cos(i * 0.28) * t]), 0.014 + t * 0.1, RAMP.tile, i % 2 ? 0.34 : 0.58); }],
  starfish: ['starfish', 'Seestern', 0.12, (b, f) => { b.addBall(...f.at([0, 0, 0.065]), 0.045, RAMP.tile, 0.5); ray(b, f, 5, 0.11, 0.06, RAMP.tile, 0.36); }],
  seaglass: ['glass', 'Meerglas', 0.14, (b, f) => { for (const [x, y, z, r, ramp] of [[-0.04, 0, 0.065, 0.045, RAMP.glass], [0.045, 0.03, 0.06, 0.038, RAMP.leaf], [0.02, -0.05, 0.06, 0.04, RAMP.paint], [0.01, 0, 0.1, 0.036, RAMP.glass]]) b.addBall(...f.at([x, y, z]), r, ramp, 0.62); }],
  flotsam: ['wood', 'Treibholz', 0.24, (b, f) => { for (let i = 0; i <= 12; i++) { const t = i / 12; b.addBall(...f.at([-0.1 + t * 0.2, 0.03 - t * 0.05, 0.07 + t * 0.09]), 0.034 - t * 0.014, RAMP.path, i % 4 ? 0.42 : 0.24); } for (const t of [0, 0.5, 1]) b.addBall(...f.at([0.01 - t * 0.04, 0, 0.12 + t * 0.09]), 0.02 - t * 0.008, RAMP.path, 0.36); }],
  flask: ['bottle', 'Flaschenpost', 0.3, (b, f) => { round(b, f, [0, 0], 0.03, 0.26, (z) => (z < 0.17 ? 0.065 : 0.028), (a, z, out) => set(out, z > 0.07 && z < 0.15 ? RAMP.white : RAMP.leaf, z > 0.07 && z < 0.15 ? 0.5 : 0.34), { sides: 8, cap: [RAMP.leaf, 0.3] }); b.addBall(...f.at([0, 0, 0.27]), 0.026, RAMP.umber, 0.4); }],
  starlight: ['star', 'Sternsplitter', 0.28, (b, f) => { b.addBall(...f.at([0, 0, 0.15]), 0.05, RAMP.glow, 0.95); for (let i = 0; i < 5; i++) for (const t of [0.5, 0.8, 1.1]) b.addBall(...f.at([sin(i * 1.2566) * 0.1 * t, 0, 0.15 + cos(i * 1.2566) * 0.1 * t]), 0.036 - t * 0.02, RAMP.glow, 0.9 - t * 0.2); }],
};
/** Malt ein Fundstück ohne Schale, für die Sockel im Museum. */
export const relic = (find) => Object.values(BEACH).find((o) => o[0] === find)[3];
for (const [k, [find, name, h, draw]] of Object.entries(BEACH)) FURNITURE[k] = {
  name, find, small: true, w: 0.25, d: 0.25, h, ...(k === 'starlight' && { lights: [[0, 0, 2.2]] }),
  draw(b, f, c) { round(b, f, [0, 0], 0, 0.035, (z) => 0.1 + z, (a, z, out) => set(out, c, 0.36), { sides: 10, cap: [c, 0.46] }); draw(b, f); },
};
// Schätze vom Händlerboot, siehe trader.js
const line = (b, f, p, q, r, ramp, amb, n = 12) => { for (let i = 0; i <= n; i++) b.addBall(...f.at(p.map((v, j) => v + (q[j] - v) * i / n)), r, ramp, amb); };
const TREASURE = {
  hammock: { name: 'Hängematte', w: 0.75, d: 1.625, h: 0.75, spot: { at: [0, -0.36], bed: true },
    draw(b, f, c) {
      const sag = (t) => 0.2 + 0.34 * (2 * t - 1) ** 2, STEPS = 8;
      for (const y of [-0.78, 0.72]) { box(b, f, [-0.04, y, 0], [0.08, 0.08, 0.74], wood); box(b, f, [-0.3, y, 0], [0.6, 0.08, 0.06], wood); }
      for (let i = 0; i < STEPS; i++) {
        const t = i / STEPS, z = sag(t), z1 = sag(t + 1 / STEPS);
        quad(b, f, [-0.31, -0.68 + t * 1.36, z], [0.62, 0, 0], [0, 1.36 / STEPS, z1 - z], [0, 0, 1], (u, v, out) => { const k = Math.floor(u * 5) % 2; set(out, k ? RAMP.white : c, k ? 0.3 : 0.2); }, [10, 3]);
        for (const x of [-0.31, 0.31]) line(b, f, [x, -0.68 + t * 1.36, z], [x, -0.68 + (t + 1 / STEPS) * 1.36, z1], 0.025, RAMP.white, 0.4, 3);
      }
      for (const s of [-1, 1]) for (const x of [-0.31, 0, 0.31]) line(b, f, [x, s * 0.68, 0.54], [0, s * 0.74, 0.7], 0.018, RAMP.straw, 0.44, 6);
    } },
  clock: { name: 'Standuhr', wall: true, w: 0.5, d: 0.35, h: 1.3,
    draw(b, f, c) {
      lid(b, f, 0.42, 0.28);
      box(b, f, [-0.22, -0.15, 0], [0.44, 0.3, 0.22], wood); box(b, f, [-0.17, -0.13, 0.22], [0.34, 0.26, 0.56], (U, V, out, side) => (side === 'front' && U > 1 && U < 4 && V > 1 && V < 10 ? set(out, V < 5 ? RAMP.yellow : RAMP.bark, V < 5 ? 0.46 : 0.08) : wood(U, V, out)));
      box(b, f, [-0.22, -0.15, 0.78], [0.44, 0.3, 0.42], (U, V, out, side) => { if (side !== 'front') return wood(U, V, out); const r = Math.hypot(U - 3, V - 4); if (r > 3.2) return set(out, c, 0.34); set(out, (U === 3 && V >= 4) || (V === 4 && U > 3 && U < 5) ? RAMP.bark : RAMP.white, (U === 3 && V >= 4) || (V === 4 && U > 3 && U < 5) ? 0 : 0.6); }, [RAMP.bark, 0.42]);
      for (const x of [-0.16, 0, 0.16]) b.addBall(...f.at([x, 0, x ? 1.22 : 1.27]), 0.045, RAMP.yellow, 0.46);
    } },
  globe: { name: 'Globus', w: 0.4, d: 0.4, h: 0.68,
    draw(b, f, c) {
      for (let i = 0; i < 3; i++) line(b, f, [cos(i * 2.094) * 0.16, sin(i * 2.094) * 0.16, 0.02], [0, 0, 0.22], 0.03, RAMP.bark, 0.34, 8);
      for (let i = 0; i <= 14; i++) { const a = -1.4 + i * 0.2; b.addBall(...f.at([cos(a) * 0.2, 0, 0.44 + sin(a) * 0.2]), 0.018, RAMP.yellow, 0.44); }
      b.addBall(...f.at([0, 0, 0.44]), 0.17, RAMP.glass, 0.44);
      for (let i = 0; i < 26; i++) { const z = -0.8 + hash(i >> 2, 5) * 1.6, a = hash(i >> 2, 6) * 6.28 + (i % 4) * 0.28, r = Math.sqrt(1 - z * z); b.addBall(...f.at([cos(a) * r * 0.15, sin(a) * r * 0.15, 0.44 + z * 0.15]), 0.036, c, 0.46); }
    } },
  ship: { name: 'Buddelschiff', small: true, w: 0.375, d: 0.25, h: 0.24,
    draw(b, f, c) {
      for (const x of [-0.09, 0.07]) box(b, f, [x, -0.06, 0], [0.03, 0.12, 0.05], [RAMP.bark, 0.34]);
      line(b, f, [-0.08, 0, 0.09], [0.06, 0, 0.09], 0.036, RAMP.paint, 0.5, 7); line(b, f, [-0.05, 0.02, 0.12], [0.04, 0.02, 0.12], 0.02, RAMP.bark, 0.3, 5);
      for (const x of [-0.03, 0.025]) for (const z of [0.15, 0.18, 0.205]) b.addBall(...f.at([x, 0.02, z]), 0.022, z > 0.2 ? c : RAMP.white, 0.62);
      line(b, f, [0.11, 0, 0.13], [0.15, 0, 0.13], 0.026, RAMP.glass, 0.56, 4); b.addBall(...f.at([0.17, 0, 0.13]), 0.026, RAMP.umber, 0.5);
      for (let i = 0; i < 16; i++) b.addBall(...f.at([-0.03 + cos(i * 0.3927) * 0.14, -0.02, 0.13 + sin(i * 0.3927) * 0.095]), 0.011, RAMP.glass, 0.72);
    } },
  coral: { name: 'Korallenlampe', small: true, w: 0.25, d: 0.25, h: 0.42, lights: [[0, 0, 2.6]],
    draw(b, f, c) {
      round(b, f, [0, 0], 0, 0.05, () => 0.1, (a, z, out) => set(out, RAMP.stone, 0.36), { sides: 8, cap: [RAMP.stone, 0.46] });
      b.addBall(...f.at([0, 0, 0.15]), 0.045, RAMP.glow, 0.7);
      for (let i = 0; i < 6; i++) { const a = i * 1.047, x = cos(a), y = sin(a), up = 0.3 + (i % 2) * 0.08; line(b, f, [x * 0.05, y * 0.05, 0.05], [x * 0.1, y * 0.1, up - 0.1], 0.026, c, 0.24, 6); line(b, f, [x * 0.1, y * 0.1, up - 0.1], [x * 0.07, y * 0.12, up], 0.02, c, 0.36, 4); }
    } },
  carpet: { name: 'Orientteppich', w: 2, d: 1.25, h: 0.03, flat: true,
    draw(b, f, c) {
      const other = c === RAMP.paint ? RAMP.tile : RAMP.paint;
      quad(b, f, [-1, -0.625, 0.03], [2, 0, 0], [0, 1.25, 0], [0, 0, 1], (u, v, out) => {
        const X = Math.floor(u * 32), Y = Math.floor(v * 20), e = Math.min(X, Y, 31 - X, 19 - Y), m = Math.abs(X - 15.5) * 0.62 + Math.abs(Y - 9.5);
        if (X === 0 || X === 31) return Y % 2 ? set(out, RAMP.white, 0.5) : false;
        if (e === 1 || e === 4) return set(out, RAMP.yellow, 0.44);
        if (e < 4) return set(out, (X + Y) % 4 < 2 ? other : RAMP.white, (X + Y) % 4 < 2 ? 0.3 : 0.46);
        set(out, m < 1.6 ? RAMP.yellow : m < 3.4 ? other : m < 4.4 ? RAMP.white : c, m < 1.6 ? 0.5 : m < 3.4 ? 0.3 : m < 4.4 ? 0.48 : (X * 3 + Y * 5) % 11 === 0 ? 0.48 : 0.3);
      }, [32, 20]);
    } },
  parrot: { name: 'Papagei', w: 0.4, d: 0.4, h: 1,
    draw(b, f, c) {
      round(b, f, [0, 0], 0, 0.05, () => 0.16, (a, z, out) => set(out, RAMP.bark, 0.3), { sides: 8, cap: [RAMP.bark, 0.42] });
      box(b, f, [-0.025, -0.025, 0.05], [0.05, 0.05, 0.6], wood); line(b, f, [-0.18, 0, 0.66], [0.18, 0, 0.66], 0.025, RAMP.timber, 0.42);
      line(b, f, [0.01, -0.04, 0.5], [0.01, -0.02, 0.68], 0.03, RAMP.paint, 0.42, 6); // Schwanz
      for (const [z, r] of [[0.74, 0.07], [0.8, 0.075], [0.9, 0.062]]) b.addBall(...f.at([0, 0, z]), r, c, 0.44);
      for (const s of [-1, 1]) { line(b, f, [s * 0.07, -0.01, 0.72], [s * 0.065, 0, 0.82], 0.032, RAMP.leaf, 0.46, 4); b.addBall(...f.at([s * 0.035, 0.05, 0.915]), 0.016, RAMP.white, 0.7); b.addBall(...f.at([s * 0.037, 0.062, 0.915]), 0.009, RAMP.bark, 0); }
      b.addBall(...f.at([0, 0.07, 0.885]), 0.026, RAMP.yellow, 0.5);
    } },
  gong: { name: 'Gong', w: 0.75, d: 0.25, h: 0.85,
    draw(b, f, c) {
      for (const x of [-0.34, 0.27]) { box(b, f, [x, -0.03, 0], [0.07, 0.07, 0.8], [c, 0.34]); box(b, f, [x - 0.01, -0.12, 0], [0.09, 0.24, 0.05], [c, 0.26]); }
      box(b, f, [-0.37, -0.03, 0.78], [0.74, 0.07, 0.07], [c, 0.36], [c, 0.46]);
      for (let q = 0.04; q <= 0.22; q += 0.045) for (let i = 0; i < 26; i++) b.addBall(...f.at([cos(i * 0.2417) * q, 0, 0.46 + sin(i * 0.2417) * q]), 0.032, RAMP.yellow, q < 0.1 ? 0.6 : q > 0.2 ? 0.26 : 0.42);
      for (const x of [-0.12, 0.12]) line(b, f, [x, 0, 0.64], [x, 0, 0.78], 0.014, RAMP.straw, 0.5, 5);
    } },
};
for (const [k, o] of Object.entries(TREASURE)) FURNITURE[k] = { ...o, ware: k };
export const KINDS = Object.keys(FURNITURE);
