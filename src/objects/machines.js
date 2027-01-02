// Traktor mit Anbaugeräten und Mähdrescher. Wie sie fahren, steht in drive.js, was sie tun, in estate.js.
import { RAMP } from '../palette.js';
import { box, disc, frame, quad, recorder, round } from '../kit.js';
import { hash } from '../noise.js';
import { cos, hypot, sin } from '../exact.js';
import { BARREL, CART, CARTFUL, cellAt, COATS, COMBINE, DECKS, gear, load, MACHINES, PRESS, rack, SPREADER, spot, TANKFUL, TOOLS, TRACTOR, BALE } from '../estate.js';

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

function tractor(b, coat) {
  const o = frame(0, 0);
  box(b, o, [-0.18, -0.75, 0.32], [0.36, 1.75, 0.22], flat('slate', 0.2)); // Rahmen
  box(b, o, [-0.28, 0.1, 0.52], [0.56, 1, 0.42], (U, V, c, side) => {
    if (side === 'front') { const lamp = (U < 3 || U > 5) && V > 3 && V < 7; c.ramp = lamp ? RAMP.yellow : RAMP.slate; c.amb = lamp ? 0.6 : V % 2 ? 0.1 : 0.2; if (lamp) { c.on = 0.1; c.glow = 0.9; } return; }
    c.ramp = V === 5 ? RAMP.white : V < 4 && U > 2 && U < 12 && U % 2 ? RAMP.slate : RAMP[coat]; c.amb = c.ramp === RAMP.slate ? 0.1 : 0.42;
  }, (u, v, c) => { c.ramp = RAMP[coat]; c.amb = Math.abs(u - 0.5) < 0.08 ? 0.66 : 0.52; });
  box(b, o, [0.14, 0.62, 0.94], [0.07, 0.07, 0.5], flat('slate', 0.34)); // Auspuff
  box(b, o, [-0.5, -0.85, 0.5], [1, 0.95, 0.14], flat('slate', 0.24)); // Bühne
  both(b, (s) => { // Kotflügel
    box(b, o, [s * 0.62 - 0.17, -0.95, 0.94], [0.34, 0.92, 0.07], flat(coat, 0.46));
    box(b, o, [s * 0.62 - 0.17, -0.03, 0.66], [0.34, 0.07, 0.35], flat(coat, 0.38));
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

// Gezogene Geräte: Der Ursprung ist die Kupplung, nach hinten geht es mit negativem y
const shaft = (b, o, len) => box(b, o, [-0.06, -len, 0.36], [0.12, len, 0.1], flat('slate', 0.26));
function hoe(b) {
  const o = frame(0, 0);
  box(b, o, [-0.07, -1.3, 0.42], [0.14, 0.5, 0.12], flat('yellow', 0.36));
  for (const y of [-1.4, -1.75]) box(b, o, [-1.45, y, 0.44], [2.9, 0.11, 0.11], flat('yellow', 0.44), flat('yellow', 0.6));
  for (const x of [-0.9, 0.8]) box(b, o, [x, -1.75, 0.45], [0.1, 0.4, 0.1], flat('yellow', 0.4));
  for (let i = 0; i < 12; i++) { const x = -1.38 + i * 0.24, y = i % 2 ? -1.36 : -1.71; box(b, o, [x, y, 0.06], [0.05, 0.06, 0.4], flat('slate', 0.32)); quad(b, o, [x - 0.06, y + 0.1, 0.01], [0.17, 0, 0], [0, -0.06, 0.13], [0, 0.9, 0.4], flat('stone', 0.6)); }
}
/** Lässt etwas Rundes liegen: aus der Hochachse wird die Querachse (along 'x') oder die Längsachse ('y'). k streckt. */
function lying(f, [x, y, z], along, k = 1) {
  const turn = along === 'x' ? ([p, q, r]) => [r * k, p * k, q * k] : ([p, q, r]) => [p * k, r * k, q * k];
  return { dir: (v) => f.dir(turn(v)), at: (v) => { const [p, q, r] = turn(v); return f.at([p + x, q + y, r + z]); } };
}
/** Derselbe Rahmen von unten, für den zweiten Deckel. */
const under = (f) => ({ dir: ([p, q, r]) => f.dir([p, q, -r]), at: ([p, q, r]) => f.at([p, q, -r]) });
function barrel(b) {
  const o = frame(0, 0), L = 2, f = lying(o, [0, -2.7, 0.98], 'y');
  shaft(b, o, 2.5);
  box(b, o, [-0.42, -2.6, 0.34], [0.84, 1.9, 0.12], flat('slate', 0.22));
  round(b, f, [0, 0], 0, L, (z) => 0.56 + 0.05 * Math.min(1, z * 4, (L - z) * 4), (a, z, c) => { const V = Math.floor(z * 16); c.ramp = V % 10 === 3 ? RAMP.slate : RAMP.paint; c.amb = V % 10 === 3 ? 0.3 : 0.44 + (hash(Math.floor(a * 40), V, 3) - 0.5) * 0.04; }, { sides: 12, step: 0.25, cap: [RAMP.paint, 0.5] });
  disc(b, under(lying(o, [0, -2.7, 0.98], 'y')), [0, 0, 0.01], 0.55, [RAMP.paint, 0.36]);
  box(b, o, [-0.14, -1.8, 1.5], [0.28, 0.28, 0.14], flat('slate', 0.3));
  box(b, o, [-1.4, -2.95, 0.42], [2.8, 0.07, 0.07], flat('slate', 0.3), flat('slate', 0.44));
  for (let i = 0; i < 8; i++) box(b, o, [-1.33 + i * 0.37, -2.96, 0.3], [0.07, 0.08, 0.12], flat('stone', 0.5));
  box(b, o, [-0.05, -2.9, 0.42], [0.1, 0.3, 0.2], flat('slate', 0.3));
}
function spreader(b) {
  const o = frame(0, 0);
  shaft(b, o, 1);
  const wood = (U, V, c) => { c.ramp = RAMP.timber; c.amb = V % 4 === 0 ? 0.16 : 0.36 + (hash(U >> 3, V >> 2, 7) - 0.5) * 0.08; };
  box(b, o, [-0.62, -2.7, 0.46], [1.24, 2, 0.1], flat('slate', 0.2), flat('umber', 0.1));
  for (const s of [-1, 1]) box(b, o, [s * 0.62 - 0.04, -2.7, 0.5], [0.08, 2, 0.56], wood, flat('timber', 0.5));
  box(b, o, [-0.62, -0.78, 0.5], [1.24, 0.08, 0.56], wood, flat('timber', 0.5));
  for (const z of [0.58, 0.84]) { box(b, o, [-0.62, -2.82, z], [1.24, 0.08, 0.08], flat('stone', 0.5)); for (let i = 0; i < 6; i++) box(b, o, [-0.56 + i * 0.2, -2.9, z - 0.05], [0.05, 0.22, 0.16], flat('slate', 0.34)); }
}
function cart(b) {
  const o = frame(0, 0);
  shaft(b, o, 0.9);
  const wood = (U, V, c) => { c.ramp = V === 0 ? RAMP.slate : RAMP.leaf; c.amb = V === 0 ? 0.2 : V % 4 === 0 ? 0.26 : 0.46; };
  box(b, o, [-0.74, -3.2, 0.54], [1.48, 2.5, 0.1], flat('slate', 0.2), (u, v, c) => { c.ramp = RAMP.timber; c.amb = Math.floor(u * 10) % 2 ? 0.34 : 0.42; });
  for (const s of [-1, 1]) box(b, o, [s * 0.74 - 0.03, -3.2, 0.6], [0.06, 2.5, 0.38], wood, flat('leaf', 0.62));
  for (const y of [-3.2, -0.76]) box(b, o, [-0.74, y, 0.6], [1.48, 0.06, 0.38], wood, flat('leaf', 0.62));
}
function press(b) {
  const o = frame(0, 0);
  shaft(b, o, 0.7);
  box(b, o, [-0.66, -1.85, 0.4], [1.32, 1.1, 1.0], (U, V, c, side) => { c.ramp = RAMP.tile; c.amb = V === 0 ? 0.24 : 0.42; if ((side === 'left' || side === 'right') && Math.abs(Math.hypot(U - 9, V - 9) - 6) < 0.8) { c.ramp = RAMP.white; c.amb = 0.42; } if (V === 12) { c.ramp = RAMP.white; c.amb = 0.4; } }, flat('tile', 0.56));
  box(b, o, [-0.6, -2.1, 0.5], [1.2, 0.26, 0.8], (U, V, c) => { c.ramp = RAMP.slate; c.amb = V % 3 ? 0.16 : 0.3; }, flat('slate', 0.36));
  box(b, o, [-1.3, -0.86, 0.14], [2.6, 0.1, 0.26], flat('yellow', 0.42), flat('yellow', 0.6));
  for (let i = 0; i < 14; i++) box(b, o, [-1.26 + i * 0.19, -0.78, 0.02], [0.03, 0.18, 0.2], flat('slate', 0.34));
}
/** Runder Strohballen um die Hochachse; lying() legt ihn hin. */
const BALED = 0.9;
function baled(b) {
  const f = frame(0, 0), end = (u, v, c) => { const x = (u - 0.5) * 2, y = (v - 0.5) * 2, d = Math.hypot(x, y), swirl = (d * 4 + Math.atan2(y, x) / (2 * Math.PI) + 9) % 1; c.ramp = d > 0.88 ? RAMP.bark : RAMP.straw; c.amb = d > 0.88 ? 0.24 : swirl < 0.4 ? 0.1 : 0.42; };
  round(b, f, [0, 0], 0, BALED, () => 0.5, (a, z, c) => { const V = Math.floor(z * 16), U = Math.floor(a * 50); c.ramp = RAMP.straw; c.amb = V === 0 || V === 13 ? 0.06 : V === 4 || V === 9 ? 0.1 : 0.3 + (hash(U, V, 9) - 0.5) * 0.24; }, { sides: 12, step: BALED, cap: end });
  disc(b, under(f), [0, 0, 0], 0.5, end);
}

/** Schmuck am Dach: Ecke (x, y), Maße und Oberkante. */
function finery(b, kind, x, y, w, d, z) {
  const o = frame(0, 0), edge = []; // Punkte rund ums Dach
  for (let i = 0; i <= 5; i++) edge.push([x + i / 5 * w, y - 0.03, 0, -1], [x + i / 5 * w, y + d + 0.03, 0, 1]);
  for (let i = 1; i < 5; i++) edge.push([x - 0.03, y + i / 5 * d, -1, 0], [x + w + 0.03, y + i / 5 * d, 1, 0]);
  const gay = ['tile', 'yellow', 'paint', 'white', 'blossom'];
  edge.forEach(([px, py, nx, ny], i) => {
    if (kind === 1) { const e = nx ? [0, 0.19, 0] : [0.19, 0, 0]; for (const k of [1, -1]) quad(b, o, [px - e[0] / 2, py - e[1] / 2, z - 0.25], e, [0, 0, 0.22], [nx * k, ny * k, 0], (u, v, c) => { if (Math.abs(u - 0.5) > v * 0.55) return false; c.ramp = RAMP[gay[i % 5]]; c.amb = 0.46; }, [4, 4]); }
    if (kind === 2) { box(b, o, [px - 0.07, py - 0.07, z - 0.1], [0.14, 0.14, 0.13], flat(i % 2 ? 'leaf' : ['blossom', 'yellow', 'white'][(i >> 1) % 3], i % 2 ? 0.5 : 0.62)); }
    if (kind === 3) box(b, o, [px - 0.045, py - 0.045, z - 0.16], [0.09, 0.09, 0.1], (U, V, c) => { c.ramp = RAMP.yellow; c.amb = 0.7; c.on = 0.05; c.glow = 1; }, (u, v, c) => { c.ramp = RAMP.yellow; c.amb = 0.8; c.on = 0.05; c.glow = 1; });
  });
}

function combine(b, coat) {
  const o = frame(0, 0);
  box(b, o, [-0.7, -1.75, 0.5], [1.4, 2.15, 0.95], (U, V, c, side) => {
    sheet(coat, 11, coat === 'yellow' ? 'white' : 'yellow')(U, V, c); c.amb += c.ramp === RAMP[coat] ? 0.12 : 0.1;
    if (side === 'back' && V < 8 && U > 4 && U < 18) { c.ramp = RAMP.slate; c.amb = V % 2 ? 0.05 : 0.14; }
    if ((side === 'left' || side === 'right') && U > 6 && U < 15 && V > 2 && V < 9) { c.ramp = RAMP.slate; c.amb = (U + V) % 2 ? 0.1 : 0.22; }
  }, flat(coat, 0.6));
  for (const [p, s] of [[[-0.66, -1.55, 1.45], [1.32, 0.08, 0.34]], [[-0.66, -0.18, 1.45], [1.32, 0.08, 0.34]], [[-0.66, -1.55, 1.45], [0.08, 1.45, 0.34]], [[0.58, -1.55, 1.45], [0.08, 1.45, 0.34]]]) box(b, o, p, s, flat(coat, 0.46), flat(coat, 0.64)); // Rand des Korntanks
  box(b, o, [-0.6, -1.5, 1.45], [1.2, 1.3, 0.02], flat('bark', 0.06), flat('bark', 0.08));
  box(b, o, [-0.62, 0.4, 0.55], [1.24, 0.8, 0.38], flat(coat, 0.48), flat('slate', 0.24)); // Fahrerstand
  box(b, o, [-0.46, 0.4, 0.93], [0.44, 0.1, 0.42], flat('bark', 0.26)); box(b, o, [0.08, 0.4, 0.93], [0.44, 0.1, 0.42], flat('bark', 0.26));
  box(b, o, [-0.32, 1.1, 0.93], [0.16, 0.05, 0.3], flat('slate', 0.3));
  for (const s of [-1, 1]) for (const y of [0.4, 1.14]) box(b, o, [s * 0.59 - 0.03, y, 0.93], [0.06, 0.06, 1.13], flat('slate', 0.3));
  box(b, o, [-0.7, 0.3, 2.06], [1.4, 1.02, 0.1], flat('white', 0.4), flat('white', 0.52));
  for (const s of [-1, 1]) box(b, o, [s * 0.5 - 0.09, 1.16, 0.66], [0.18, 0.06, 0.16], (U, V, c) => { c.ramp = RAMP.yellow; c.amb = 0.6; c.on = 0.1; c.glow = 0.9; });
  quad(b, o, [-0.35, 1.02, 0.62], [0.7, 0, 0], [0, 0.55, -0.34], [0, 0.5, 0.86], flat(coat, 0.4)); // Schrägförderer
  for (const s of [-1, 1]) quad(b, o, [s * 0.35, 1.02, 0.2], [0, 0.55, 0], [0, 0, 0.3], [s, 0, 0], flat(coat, 0.3));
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
  let body, decks, wheels, tools, head, bar, pipe, grain, heap, straw, f = null, gone = 0, steer = 0, lift = 1, swing = 0; // swing: so weit schwenkt das Gezogene aus
  const spun = (k) => { const p = Math.floor(gone / (k * LUG) * PHASES) % PHASES; return p < 0 ? p + PHASES : p; }; // wie weit sich ein Rad gedreht hat
  const lay = (o, a, z) => frame(o.x, o.y, [cos(a), sin(a)], z);
  return {
    kind: 'machine', no: n, type: spec.k, name: spec.name, ...home, home, z: 0, v: 0, r: 3, h: 3, low: 3, tool: 0, tank: [], fill: [], coat: n, deck: 0, down: false, pouring: 0, driver: null,
    seats: spec.seats, get heading() { return [cos(this.a), sin(this.a)]; },
    get far() { return gone; },
    /** Sitzplatz in der Welt. */
    seat(i) { return lay(this, this.a, this.z).at(spec.seats[i] ?? spec.seats[0]); },
    /** Liegt ein Punkt unter der Maschine? */
    covers(px, py) { const [c, s] = this.heading; return spec.circles.some(([off, r]) => hypot(this.x + c * off - px, this.y + s * off - py) < r - 0.12); },
    /** Nach einer Bewegung um step Kacheln: Räder und Lenkung. */
    trundle(step, turn, dt) { gone += step; swing = Math.max(-1, Math.min(1, swing + turn - step * sin(swing + turn) / 2.1)); steer += (Math.max(-0.6, Math.min(0.6, turn * 6)) - steer) * Math.min(1, dt * 9); lift += ((this.down ? 0 : 1) - lift) * Math.min(1, dt * 6); },
    build(scene) {
      const rec = (make) => { const r = recorder(scene); make(r); return r; };
      const rims = (r, w, hub) => Array.from({ length: PHASES }, (_, i) => rec((b) => wheel(b, r, w, RAMP[hub], i)));
      if (n === TRACTOR) {
        body = COATS.map(([, ramp]) => rec((b) => tractor(b, ramp))); decks = DECKS.map((_, k) => rec((b) => finery(b, k, -0.62, -0.98, 1.24, 1.14, 1.86)));
        wheels = { r: rims(0.54, 0.3, 'white'), f: rims(0.34, 0.2, 'white') }; tools = [null, plough, drill, hoe, barrel, spreader, cart, press].map((draw) => draw && rec(draw)); straw = rec(baled);
        const pile = (ramp, y, d, w) => rec((b) => quad(b, frame(0, 0), [-w / 2, y, 0], [w, 0, 0], [0, d, 0], [0, 0, 1], (u, v, c) => { c.ramp = RAMP[ramp]; c.amb = (ramp === 'gold' ? 0.5 : 0.2) + hash(Math.floor(u * w * 16), Math.floor(v * d * 16), 4) * 0.3; }, [w * 16, d * 16]));
        grain = pile('gold', -3.14, 2.38, 1.42); heap = pile('umber', -2.68, 1.9, 1.16);
      } else {
        body = COATS.map(([, ramp]) => rec((b) => combine(b, ramp))); decks = DECKS.map((_, k) => rec((b) => finery(b, k, -0.7, 0.3, 1.4, 1.02, 2.16))); head = rec(header); wheels = { r: rims(0.52, 0.34, 'yellow'), f: rims(0.34, 0.24, 'yellow') };
        bar = rec((b) => { const o = frame(0, 0); for (const k of [1, -1]) quad(b, o, [-1.4, 0, -0.05], [2.8, 0, 0], [0, 0, 0.11], [0, k, 0.3], (u, v, c) => { if (v < 0.5 && Math.floor(u * 46) % 3) return false; c.ramp = RAMP.timber; c.amb = 0.5; }, [46, 3]); });
        pipe = rec((b) => box(b, frame(0, 0), [-0.1, -2, -0.1], [0.2, 2, 0.2], flat('yellow', 0.44), flat('yellow', 0.6)));
        grain = rec((b) => quad(b, frame(0, 0), [-0.58, -1.47, 0], [1.16, 0, 0], [0, 1.28, 0], [0, 0, 1], (u, v, c) => { c.ramp = RAMP.gold; c.amb = 0.5 + hash(Math.floor(u * 19), Math.floor(v * 21), 4) * 0.3; }, [19, 21]));
      }
    },
    /** Zeichnet Gerät i: am Traktor oder an seinem Platz auf dem Hof. */
    tow(g, i) {
      const t = TOOLS[i], on = i === this.tool, [rx, ry] = rack(i), o = on ? sub(f, t.tow ? [0, -1, 0] : [0, 0, 0.3 * lift], t.tow ? -swing : 0) : frame(at.x + rx, at.y + ry + (t.tow ? 1.6 : 1.5), [0, 1]);
      tools[i].play(g, o);
      if (!t.tow) return;
      for (const s of [-1, 1]) wheels.f[on ? spun(0.34) : 0].play(g, sub(o, [s * (i === CART || i === PRESS ? 0.82 : 0.74), i === CART ? -2.3 : i === PRESS ? -1.35 : -1.9, 0.34]));
      if (i === SPREADER && this.fill[i]) heap.play(g, sub(o, [0, 0, 0.6 + 0.4 * this.fill[i] / t.hold]));
      if (i === CART) {
        if (load(this)) grain.play(g, sub(o, [0, 0, 0.66 + 0.3 * Math.min(1, load(this) / CARTFUL)]));
        for (let k = 0; k < (this.fill[CART] ?? 0); k++) straw.play(g, lying(o, k < 6 ? [(k % 2) * 0.72 - 0.72, -1.18 - (k >> 1) * 0.8, 1.04] : [-0.36, -1.58 - (k - 6) * 0.8, 1.72], 'x', 0.8));
      }
      if (i === PRESS && on && this.fill[i] > 2) straw.play(g, lying(o, [-0.45, -2.05, 0.9], 'x', 0.35 + 0.5 * this.fill[i] / BALE));
    },
    live(g, { time, calm }) {
      const on = this.driver !== null, shake = on && !calm ? sin(time * 34) * 0.012 : 0;
      f = lay(this, this.a, this.z); const fb = sub(f, [0, 0, shake]);
      body[this.coat].play(g, fb); if (this.deck) decks[this.deck].play(g, fb);
      for (const [x, y, r, turns, kind] of n === TRACTOR ? TRUCK : [[0.86, 0.3, 0.52, 0, 'r'], [-0.86, 0.3, 0.52, 0, 'r'], [0.6, -1.25, 0.34, -1, 'f'], [-0.6, -1.25, 0.34, -1, 'f']]) wheels[kind][spun(r)].play(g, sub(f, [x, y, r], steer * turns));
      if (n === TRACTOR) {
        // Geräte, die nicht dran sind, stehen an ihrem Platz in der Halle
        if (this.tool) this.tow(g, this.tool);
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
        const q = (time * 1.5 + i / 16) % 1, side = (hash(i, Math.floor(time * 1.5 + i / 16)) - 0.5) * (t.k === 'reap' ? 1.1 : t.width), back = t.k === 'reap' ? -1.8 : (t.rear ?? t.off) - 0.2, p = (t.tow ? sub(f, [0, -1, 0], -swing) : f).at([side, back - q * 0.9 + (t.tow ? 1 : 0), 0.1 + (t.k === 'reap' ? 0.5 * (1 - q) : 0.35 * q * (1 - q) * 4)]);
        if (t.k === 'reap') { g.project(...p); for (const dx of [0, 1]) g.put(Math.round(g.px) + dx, Math.round(g.py), g.pc, RAMP.straw, 0.66, 0.4); } else if (t.k === 'water') g.ball(p[0], p[1], 0.36 * (1 - q * q), 0.035, RAMP.water, 0.7); else g.ball(...p, 0.05 + 0.05 * hash(i, 3), { muck: RAMP.umber, press: RAMP.straw }[t.k] ?? RAMP.soil, t.k === 'press' ? 0.55 : 0.4);
      }
    },
    /** Scheinwerfer. */
    lampsLive() { if (this.driver === null || !f) return []; return [{ p: f.at([0, n === TRACTOR ? 1.3 : 1.4, 0.8]), n: [...this.heading, 0].map((v) => v * 0.9), r: 5 }]; },
  };
}
/** Ballen auf den Feldern. show(Zellen) legt sie hin; Maschinen schieben sie beim Vorbeifahren sichtbar beiseite. */
export function bales(at) {
  let straw, list = [];
  return {
    kind: 'bales', x: at.x, y: at.y + 2.5, r: 22, h: 1, low: 1, get list() { return list; },
    build(scene) { baled(straw = recorder(scene)); },
    show(cells) {
      const old = new Map(list.map((o) => [o.i, o]));
      list = cells.map((i) => { if (old.has(i)) return old.get(i); const [x, y] = cellAt(i), o = { i, x: at.x + x, y: at.y + y, a: hash(i, 5) * 3, covers: (px, py) => hypot(px - o.x, py - o.y) < 0.5 }; return o; });
    },
    covers: (x, y) => list.some((o) => o.covers(x, y)),
    /** circles: Umrisse der Maschinen. Weiter als anderthalb Kacheln rollt keiner. Sagt, ob sich einer bewegt hat. */
    nudge(circles) {
      let moved = false;
      for (const o of list) for (const c of circles) {
        const dx = o.x - c.x, dy = o.y - c.y, d = hypot(dx, dy), deep = c.r + 0.5 - d;
        if (deep <= 0 || d < 1e-6) continue;
        const [hx, hy] = cellAt(o.i), x = o.x + dx / d * deep, y = o.y + dy / d * deep;
        if (hypot(x - at.x - hx, y - at.y - hy) < 1.5) { o.x = x; o.y = y; o.a += deep; moved = true; }
      }
      return moved;
    },
    live(g) { for (const o of list) straw.play(g, lying(frame(o.x, o.y, [cos(o.a), sin(o.a)]), [-BALED / 2, 0, 0.5], 'x')); },
  };
}
/** Abgestellte Geräte, getrennt vom Traktor: Sie stehen auch da, wenn er weit weg ist. */
const racks = (at, tractor) => [TOOLS.flatMap((t, i) => (t?.bay ? [i] : [])), TOOLS.flatMap((t, i) => (t?.at ? [i] : []))].map((list, k) => ({
  kind: 'rack', x: at.x + [-5.5, 13.5][k], y: at.y - 12, r: [8, 6][k], h: 2, low: 1, hit: 0, build() {},
  /** Steht hier ein Gerät? Merkt sich in hit, welches. */
  covers(px, py) { this.hit = list.find((i) => { const t = TOOLS[i], [x, y] = rack(i); return i !== tractor.tool && Math.abs(px - at.x - x) < (t.tow && t.at ? 0.75 : 1.4) && Math.abs(py - at.y - y - (t.at ? 0 : 1.5)) < (t.at ? 1.5 : 0.6); }) ?? 0; return !!this.hit; },
  live(g) { for (const i of list) if (TOOLS[i] && i !== tractor.tool) tractor.tow(g, i); },
}));
export const machines = (at) => { const list = MACHINES.map((_, n) => machine(n, at)); return [...list, ...racks(at, list[TRACTOR])]; };
export { COMBINE };
