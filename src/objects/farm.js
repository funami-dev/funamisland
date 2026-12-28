// Bauernhof: Scheune, Windmühle, Äcker, Weiden, Strohballen und Vieh. Das Wohnhaus kommt aus house.js.
import { RAMP } from '../palette.js';
import { hash, rng } from '../noise.js';
import { boards, box, DIRS, disc, frame, hall, masonry, quad, round, shingles, thatch } from '../kit.js';
import { sprite } from '../sprite.js';
import { cos, hypot, sin } from '../exact.js';

/**
 * Bretterhalle mit Tor im Giebel: Scheune oder Fischerhütte.
 * @param {string} o.paint  Rampe der Bretter
 * @param {string} o.roof   Rampe des Dachs, 'straw' für Stroh
 * @param {boolean} o.barn  großes Tor mit Kreuzstreben und Heuluke statt Tür und Fenster
 */
export function shed({ x = 0, y = 0, w = 3.4, d = 4.6, h = 1.9, front = 'south', paint = 'timber', roof = 'slate', barn = true, seed = 1 } = {}) {
  const f = frame(x, y, DIRS[front]), wood = boards(RAMP[paint], 0.32, seed), across = DIRS[front][0] !== 0;
  const white = (out, amb = 0.36) => { out.ramp = RAMP.white; out.amb = amb; };
  return {
    x, y, w: across ? d : w, d: across ? w : d, door: f.at([0, d / 2, 0]).slice(0, 2), out: DIRS[front], r: hypot(w, d) / 2 + 0.4, h: h + w / 2 + 0.3, kind: 'house', type: barn ? 'barn' : 'hut',
    build(b) {
      hall(b, f, {
        w, d, h, rise: w * (barn ? 0.42 : 0.5), roof: roof === 'straw' ? thatch(seed) : shingles(RAMP[roof], seed),
        wall(side, U, V, out, W) {
          const c = W / 2, a = Math.abs(U + 0.5 - c);
          if (V < 3) { out.ramp = RAMP.stone; out.amb = 0.22; return; }
          if (U < 2 || U >= W - 2) return white(out);
          if (barn && side === 'front') {
            if (a < 14 && V < 30) { // Tor
              const u = a / 13, v = (V - 3) / 26;
              if (a > 12.4 || V > 28 || a < 1 || Math.abs(u - v) < 0.07 || Math.abs(1 - u - v) < 0.07) return white(out);
              out.ramp = RAMP[paint]; out.amb = U % 3 === 0 ? 0.1 : 0.2; return;
            }
            const luke = V - h * 19.6;
            if (a < 6 && luke > 1 && luke < 14) { if (a > 4.6 || luke < 3 || luke > 12) return white(out); out.ramp = RAMP.straw; out.amb = 0.15 + hash(U, V, seed) * 0.25; return; }
          } else if (!barn && side === 'front' && a < 5 && V < 23) {
            if (a > 4 || V > 21) return white(out);
            out.ramp = RAMP.bark; out.amb = U % 3 ? 0.24 : 0.12; return;
          } else if (side !== 'back') {
            const gap = W / Math.max(1, Math.round(W / 26)), m = Math.abs(U % gap - gap / 2 + 0.5);
            if (side !== 'front' && m < 5 && V > 13 && V < 25) {
              if (m > 4 || V === 14 || V === 24 || m < 0.6) return white(out);
              out.ramp = RAMP.glass; out.amb = 0.2; if (!barn) { out.on = 0.2; out.glow = 0.5; } return;
            }
          }
          wood(U, V, out);
        },
      });
    },
    lamps: ({ hour }) => (!barn && (hour > 17.6 || hour < 5.6) ? [{ p: f.at([0.4, d / 2 + 0.3, 0.8]), n: f.dir([0, 1, 0]), r: 2.4 }] : []),
  };
}

/** Windmühle; die Flügel drehen sich mit dem Wind. */
export function windmill({ x = 0, y = 0, front = 'south', seed = 1 } = {}) {
  const f = frame(x, y, DIRS[front]), high = 4.7, radius = (z) => 1.55 - z * 0.115, hub = [0, 1.45, high + 0.35], stone = masonry(RAMP.stone, 0.3, seed);
  let sails;
  return {
    x, y, w: 3.2, d: 3.2, door: f.at([0, 1.55, 0]).slice(0, 2), out: DIRS[front], r: 4, h: 8.6, kind: 'house', type: 'mill',
    build(b) {
      round(b, f, [0, 0], 0, high, radius, (a, z, out) => {
        const u = ((a + 0.5) % 1 - 0.5) * 6.28 * radius(z) * 16, V = Math.floor(z * 19.6), side = ((a + 0.25) % 0.5 - 0.25) * 6.28 * radius(z) * 16;
        if (Math.abs(u) < 5.5 && V < 25) { out.ramp = RAMP.bark; out.amb = Math.abs(u) > 4.5 || V > 23 ? 0.4 : Math.floor(u + 20) % 3 ? 0.22 : 0.12; return; }
        if (V < 14) return stone(Math.floor(a * 160), V, out);
        if (Math.abs(side) < 3.6 && [44, 70].some((v) => V >= v && V < v + 10)) {
          const rim = Math.abs(side) > 2.6; out.ramp = rim ? RAMP.white : RAMP.glass; out.amb = rim ? 0.4 : 0.2; if (!rim) { out.on = 0.4; out.glow = 0.5; } return;
        }
        out.ramp = RAMP.plaster; out.amb = 0.45 + (hash(Math.floor(a * 90), V >> 1, seed) - 0.5) * 0.1;
      }, { step: 0.4 });
      const tiles = shingles(RAMP.timber, seed);
      round(b, f, [0, 0], high, high + 1.15, (z) => 1.18 * Math.sqrt(Math.max(0.03, 1 - ((z - high) / 1.2) ** 2)), (a, z, out) => tiles(Math.floor(a * 100), Math.floor((high + 1.15 - z) * 20), out), { step: 0.12, cap: [RAMP.timber, 0.3] });
      box(b, f, [-0.09, 0.9, hub[2] - 0.09], [0.18, 0.6, 0.18], [RAMP.bark, 0.2]);
      // Ein Flügel: Holm mit Lattengitter, halb mit Tuch bespannt
      sails = b.image((u, v, out) => {
        const U = Math.floor(u * 13), V = Math.floor(v * 52);
        if (U === 3 || U === 4) { out.ramp = RAMP.bark; out.amb = 0.24; return; }
        if (V < 9 || U < 3) return false;
        const lath = U === 12 || V % 6 === 0;
        out.ramp = lath ? RAMP.bark : RAMP.white; out.amb = lath ? 0.34 : 0.4;
      }, [13, 52]);
    },
    live(g, { travel }) {
      const turn = travel * 0.42 + seed, n = f.dir([0, 1, 0]), o = f.at(hub);
      for (let i = 0; i < 4; i++) {
        const a = turn + i * Math.PI / 2, up = f.dir([sin(a), 0, cos(a)]), side = f.dir([cos(a), 0, -sin(a)]);
        const from = o.map((v, k) => v - side[k] * 0.2 + n[k] * 0.02), e1 = side.map((v) => v * 0.78), e2 = up.map((v) => v * 3);
        g.quad(from, e1, e2, n, sails); g.quad(from, e1, e2, n.map((v) => -v), sails);
      }
      g.ball(...o, 0.15, RAMP.bark, 0.3);
    },
  };
}

/** Acker mit Furchen. crop: 'wheat', 'cabbage' oder 'pumpkin'. */
export function acre({ x = 0, y = 0, w = 6, d = 5, crop = 'wheat', seed = 1 } = {}) {
  return {
    x, y, w, d, r: hypot(w, d) / 2, h: 0.7, kind: 'acre', crop,
    build(b) {
      const long = w >= d, rand = rng(seed), gap = crop === 'wheat' ? 0.34 : 0.62;
      quad(b, frame(x, y), [-w / 2, -d / 2, 0.012], [w, 0, 0], [0, d, 0], [0, 0, 1], (u, v, out) => {
        const X = Math.floor(u * w * 16), Y = Math.floor(v * d * 16), edge = Math.min(X, Y, w * 16 - 1 - X, d * 16 - 1 - Y);
        if (edge < hash(X >> 2, Y >> 2, seed) * 3) return false;
        const f = ((long ? v * d : u * w) / gap) % 1;
        out.ramp = RAMP.soil; out.amb = 0.24 + sin(f * 6.28) * 0.13 + (hash(X, Y, seed) - 0.5) * 0.1;
      }, [w * 16, d * 16]);
      const rows = Math.floor((long ? d : w) / gap - 0.4), len = (long ? w : d) - 0.5;
      for (let i = 0; i < rows; i++) for (let s = 0; s < len; s += crop === 'wheat' ? 0.075 : 0.5) {
        const across = (i + 0.7) * gap, a = -len / 2 + s + rand() * 0.06, c = -(long ? d : w) / 2 + across + (rand() - 0.5) * 0.1;
        const px = x + (long ? a : c), py = y + (long ? c : a);
        if (crop === 'wheat') b.addBlade(px, py, 9 + Math.floor(rand() * 4), RAMP.straw, 0.22 + rand() * 0.14, rand());
        else if (crop === 'cabbage') { b.addBall(px, py, 0.08, 0.17, RAMP.leaf, 0.3); b.addBall(px, py, 0.16, 0.11, RAMP.grass, 0.45); }
        else { if (rand() < 0.45) b.addBall(px, py, 0.12, 0.16 + rand() * 0.05, RAMP.tile, 0.36); b.addBlade(px + 0.1, py + 0.1, 4, RAMP.leaf, 0.35, rand()); b.addBlade(px - 0.12, py, 3, RAMP.leaf, 0.3, rand()); }
      }
    },
  };
}

/** Koppelzaun um ein Rechteck; gate ist die Seite mit der Lücke. */
export function fence({ x = 0, y = 0, w = 6, d = 5, gate = 'north' } = {}) {
  const f = frame(x, y);
  const sides = Object.entries(DIRS).map(([side, [ox, oy]]) => {
    const len = ox ? d : w, posts = Math.round(len / 0.95), dir = ox ? [0, 1] : [1, 0], o = [ox * w / 2 - dir[0] * len / 2, oy * d / 2 - dir[1] * len / 2];
    return { ox, oy, len, posts, dir, o, gap: side === gate ? posts >> 1 : -1 };
  });
  return {
    x, y, r: hypot(w, d) / 2, h: 0.9, kind: 'fence',
    /** Strecken [x1, y1, x2, y2] mit Latten, für die Lauffläche. */
    rails: sides.flatMap(({ len, posts, dir, o, gap }) => Array.from({ length: posts }, (_, i) => i).filter((i) => i !== gap).map((i) => [0, 1].flatMap((k) => { const t = (i + k) / posts * len; return [x + o[0] + dir[0] * t, y + o[1] + dir[1] * t]; }))),
    build(b) {
      for (const { ox, oy, len, posts, dir, o, gap } of sides) {
        for (let i = 0; i <= posts; i++) {
          const t = i / posts * len, p = [o[0] + dir[0] * t, o[1] + dir[1] * t];
          if (!(ox && (i === 0 || i === posts))) box(b, f, [p[0] - 0.05, p[1] - 0.05, 0], [0.1, 0.1, 0.62], [RAMP.bark, 0.3]);
          if (i === posts || i === gap) continue;
          for (const z of [0.22, 0.44]) for (const k of [1, -1]) quad(b, f, [...p, z], [dir[0] * len / posts, dir[1] * len / posts, 0], [0, 0, 0.09], [ox * k, oy * k, 0], [RAMP.bark, 0.38]);
        }
      }
    },
  };
}

/** Strohhaufen aus runden Ballen. */
export function hay({ x = 0, y = 0, seed = 1 } = {}) {
  return {
    x, y, r: 1.2, h: 1.4, kind: 'hay',
    build(b) {
      const f = frame(x, y), straw = (a, z, out) => { out.ramp = RAMP.straw; out.amb = 0.24 + hash(Math.floor(a * 50), Math.floor(z * 20), seed) * 0.22; };
      for (const [px, py, r, h] of [[0, 0, 0.62, 0.95], [0.95, 0.35, 0.42, 0.55], [-0.2, 0.95, 0.4, 0.5]]) {
        round(b, f, [px, py], 0, h, (z) => r * Math.sqrt(Math.max(0.08, 1 - (z / h) ** 2 * 0.9)), straw, { sides: 12, step: 0.12, cap: [RAMP.straw, 0.4] });
      }
      disc(b, f, [0.2, 0.3, 0.013], 1.2, [RAMP.straw, 0.22]);
    },
  };
}

const COW = ['..........h.h', '.wwwwwwwwwhhh', 'twwkkwwwwkhhe', 't.wkkkwwkkhnn', 't.wwkwwwkww..', '..wwwwwwwww..', '..w.w...w.w..', '..f.f...f.f..'];
const GRAZE = ['.wwwwwwwwww..', 'twwkkwwwwkww.', 't.wkkkwwkkwhh', 't.wwkwwwkwhhe', '..wwwwwwwwhnn', '..w.w...w.w..', '..f.f...f.f..'];
const SHEEP = ['..wwwww...', '.wwwwwwhh.', 'wwwwwwwhe.', 'wwwwwwwhh.', '.wwwwww...', '..f..f....'];
const SHEEP_LOW = ['..wwwww...', '.wwwwwww..', 'wwwwwwwwhh', 'wwwwwwwwhe', '.wwwwww.hh', '..f..f....'];

/** Vieh auf einer Weide: läuft ein Stück, grast, läuft weiter. kind: 'cow' oder 'sheep'. */
export function herd({ x = 0, y = 0, w = 5, d = 4, count = 3, kind = 'cow', seed = 1 } = {}) {
  const cow = kind === 'cow', beat = 16, spot = (i, k) => [x + (hash(i, k, seed) - 0.5) * (w - 1.4), y + (hash(k, i, seed + 9) - 0.5) * (d - 1.4)];
  const coat = (i) => ({ w: [RAMP.white, cow ? 0.4 : 0.46], k: [hash(i, seed) < 0.5 ? RAMP.bark : RAMP.umber, 0.16], h: [cow ? RAMP.white : RAMP.bark, cow ? 0.36 : 0.2], n: [RAMP.blossom, 0.36], e: [RAMP.bark, 0], f: [RAMP.bark, 0.1], t: [RAMP.bark, 0.2] });
  const animals = Array.from({ length: count }, (_, i) => ({ colors: coat(i), shift: hash(i, 3, seed) * beat }));
  const place = (a, i, time) => {
    const s = (time + a.shift) / beat, k = Math.floor(s), p = spot(i, k), q = spot(i, k + 1), len = hypot(q[0] - p[0], q[1] - p[1]);
    const part = Math.min(0.75, len / 0.45 / beat), t = Math.min(1, (s - k) / part); // gleichmäßig langsam
    return { p: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], to: [q[0] - p[0], q[1] - p[1]], walking: t < 1 };
  };
  return {
    x, y, r: hypot(w, d) / 2, h: 1, kind: 'herd', type: kind, count, at: (i, time) => place(animals[i], i, time).p,
    shadow(g, { time }) { animals.forEach((a, i) => { const { p } = place(a, i, time); for (const k of [-0.18, 0, 0.18]) g.cast(p[0] + k, p[1], 0.42, cow ? 0.2 : 0.15); }); },
    live(g, { time }) {
      animals.forEach((a, i) => {
        const { p, to, walking } = place(a, i, time), rows = walking ? (cow ? COW : SHEEP) : cow ? GRAZE : SHEEP_LOW;
        sprite(g, [...p, 0], rows, a.colors, g.sideways(...to) < 0, walking && Math.floor(time * 4 + i) & 1);
      });
    },
  };
}
