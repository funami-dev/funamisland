// Baukasten für Gebäude und Boote: Quader, Satteldach-Hallen, runde Türme, Pyramidendächer.
// Gebaut wird in eigenen Koordinaten: die Front zeigt nach +y, frame() dreht alles an seinen Platz.
import { RAMP } from './palette.js';
import { hash } from './noise.js';
import { WIND_DIR } from './env.js';

export const PX = 16, PZ = 19.6; // Bildpixel pro Kachel waagerecht und pro Einheit Höhe
export const DIRS = { south: [0, 1], north: [0, -1], east: [1, 0], west: [-1, 0] };

/** Lokales Koordinatensystem an der Stelle (x, y, z), Front in Richtung [ox, oy]. */
export function frame(x, y, [ox, oy] = [0, 1], z = 0) {
  const dir = ([a, b, c]) => [a * oy + b * ox, b * oy - a * ox, c];
  return { dir, at: (p) => { const [a, b, c] = dir(p); return [a + x, b + y, c + z]; } };
}
export const quad = (b, f, o, e1, e2, n, look, size) => b.addQuad(f.at(o), f.dir(e1), f.dir(e2), f.dir(n), look, size);

/** Himmelsrichtung von (x, y) zum Ziel, für Haustüren. */
export function facing(x, y, tx = 0, ty = 0) {
  const dx = tx - x, dy = ty - y;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');
}

/** Quader. look ist [Rampe, Helligkeit] oder tex(U, V, out, Seite) in Bildpixeln; top färbt den Deckel: [Rampe, Helligkeit] oder tex(u, v, out). */
export function box(b, f, [x, y, z], [w, d, h], look, top = Array.isArray(look) ? [look[0], look[1] + 0.08] : [RAMP.bark, 0.3]) {
  const up = [0, 0, h];
  for (const [side, o, e, n, len] of [
    ['front', [x, y + d, z], [w, 0, 0], [0, 1, 0], w], ['back', [x, y, z], [w, 0, 0], [0, -1, 0], w],
    ['right', [x + w, y, z], [0, d, 0], [1, 0, 0], d], ['left', [x, y, z], [0, d, 0], [-1, 0, 0], d],
  ]) {
    const tex = (u, v, out) => look(Math.floor(u * len * PX), Math.floor(v * h * PZ), out, side);
    quad(b, f, o, e, up, n, Array.isArray(look) ? look : tex, [len * PX, h * PZ]);
  }
  quad(b, f, [x, y, z + h], [w, 0, 0], [0, d, 0], [0, 0, 1], top, [w * PX, d * PX]);
}

/** Waagerechte Scheibe. */
export function disc(b, f, [x, y, z], r, look) {
  quad(b, f, [x - r, y - r, z], [2 * r, 0, 0], [0, 2 * r, 0], [0, 0, 1], (u, v, out) => {
    if (Math.hypot(u - 0.5, v - 0.5) > 0.5) return false;
    if (Array.isArray(look)) [out.ramp, out.amb] = look; else look(u, v, out);
  }, [2 * r * PX, 2 * r * PX]);
}

/** Runder Turm aus gestapelten Ringen. radius(z) gibt die Form, tex(Winkel 0..1, z, out) die Oberfläche. */
export function round(b, f, [x, y], z0, z1, radius, tex, { sides = 16, step = 0.5, cap = [RAMP.stone, 0.3] } = {}) {
  const rings = Math.max(1, Math.round((z1 - z0) / step)), h = (z1 - z0) / rings;
  for (let k = 0; k < rings; k++) {
    const z = z0 + k * h, r = radius(z + h / 2), at = (i) => [x + Math.sin(i / sides * 2 * Math.PI) * r, y + Math.cos(i / sides * 2 * Math.PI) * r, z];
    for (let i = 0; i < sides; i++) { // Winkel 0 ist die Mitte der Front
      const p = at(i - 0.5), q = at(i + 0.5), m = i / sides * 2 * Math.PI;
      quad(b, f, p, q.map((v, j) => v - p[j]), [0, 0, h], [Math.sin(m), Math.cos(m), 0],
        (u, v, out) => tex(((i - 0.5 + u) / sides + 1) % 1, z + v * h, out), [Math.max(2, 2 * Math.PI * r / sides * PX), h * PZ]);
    }
    disc(b, f, [x, y, z + h], r, cap);
  }
}

/** Dachdeckung in Reihen, U und V in Bildpixeln vom First aus. */
export function shingles(ramp, seed, row = 4) {
  return (U, V, out) => {
    const k = Math.floor(V / row), s = U + (k % 2) * 3;
    out.ramp = ramp;
    out.amb = V < 2 ? 0.42 : 0.25 + hash(Math.floor(s / 6), k, seed) * 0.13 - (V % row === row - 1 ? 0.13 : 0) - (s % 6 === 0 ? 0.07 : 0);
  };
}
/** Strohdach: feine senkrechte Halme, ausgefranste Traufe. */
export function thatch(seed) {
  return (U, V, out) => { out.ramp = RAMP.straw; out.amb = 0.2 + hash(U, V >> 3, seed) * 0.16 - (V % 11 > 8 ? 0.1 : 0) + (V < 3 ? 0.12 : 0); };
}

/**
 * Halle mit Satteldach, der Giebel zeigt nach vorn.
 * wall(Seite, U, V, out, Breite in Pixeln) färbt die Wände, roof(U, V, out) das Dach.
 */
export function hall(b, f, { x = 0, y = 0, z = 0, w, d, h, rise, eave = 0.25, wall, roof }) {
  const top = h + rise, slope = rise / (w / 2), run = w / 2 + eave, nl = Math.hypot(1, slope), long = d + 2 * eave;
  for (const [side, o, e, n, len] of [
    ['front', [x - w / 2, y + d / 2, z], [w, 0, 0], [0, 1, 0], w], ['back', [x - w / 2, y - d / 2, z], [w, 0, 0], [0, -1, 0], w],
    ['right', [x + w / 2, y - d / 2, z], [0, d, 0], [1, 0, 0], d], ['left', [x - w / 2, y - d / 2, z], [0, d, 0], [-1, 0, 0], d],
  ]) {
    const gable = len === w && n[1] !== 0, high = gable ? top : h, W = Math.round(len * PX);
    quad(b, f, o, e, [0, 0, high], n, (u, v, out) => {
      const t = v * high;
      if (t > h && t > top - Math.abs(u - 0.5) * w * slope) return false;
      return wall(side, Math.floor(u * W), Math.floor(t * PZ), out, W);
    }, [W, high * PZ]);
  }
  for (const k of [1, -1]) {
    const o = [x, y - long / 2, z + top + 0.06], e1 = [0, long, 0], e2 = [k * run, 0, -run * slope], n = [k * slope / nl, 0, 1 / nl];
    const size = [long * PX, run * nl * 21];
    quad(b, f, o, e1, e2, n, (u, v, out) => roof(Math.floor(u * size[0]), Math.floor(v * size[1]), out), size);
    quad(b, f, [o[0], o[1], o[2] - 0.05], e1, e2, n.map((v) => -v), [RAMP.bark, 0.08]);
    quad(b, f, [x + k * run, o[1], o[2] + e2[2]], e1, [0, 0, -0.1], [k, 0, 0], [RAMP.bark, 0.2]);
    for (const [ey, ny] of [[o[1], -1], [o[1] + long, 1]]) quad(b, f, [x, ey, o[2]], e2, [0, 0, -0.13], [0, ny, 0], [RAMP.bark, 0.3]);
  }
}

/** Pyramidendach über einem Quadrat mit Seite s. */
export function spire(b, f, [x, y, z], s, h, roof) {
  const nl = Math.hypot(h, s / 2);
  for (const [ox, oy] of Object.values(DIRS)) {
    const px = Math.abs(oy), py = Math.abs(ox); // Richtung der Traufe
    quad(b, f, [x + ox * s / 2 - px * s / 2, y + oy * s / 2 - py * s / 2, z], [px * s, py * s, 0], [-ox * s / 2, -oy * s / 2, h], [ox * h / nl, oy * h / nl, s / 2 / nl], (u, v, out) => {
      if (Math.abs(u - 0.5) > 0.5 * (1 - v) + 0.04) return false;
      return roof(Math.floor(u * s * PX), Math.floor((1 - v) * nl * 20), out);
    }, [s * PX, nl * 20]);
  }
}

/** Steinmauer. */
export const masonry = (ramp, base, seed) => (U, V, out) => {
  const row = Math.floor(V / 4), s = U + (row % 2) * 4;
  out.ramp = ramp; out.amb = V % 4 === 0 || s % 8 === 0 ? base - 0.1 : base + (hash(s >> 3, row, seed) - 0.5) * 0.14;
};
/** Senkrechte Bretter. */
export const boards = (ramp, base, seed, width = 4) => (U, V, out) => {
  out.ramp = ramp; out.amb = U % width === 0 ? base - 0.13 : base + (hash(Math.floor(U / width), 1, seed) - 0.5) * 0.12 + (hash(U, V >> 2, seed) - 0.5) * 0.05;
};
/** Rundbogenfenster um die Mitte cx mit Unterkante v0; true, wenn das Pixel dazugehört. */
export function arched(U, V, cx, v0, half, high, out, on = 0.3) {
  const a = Math.abs(U + 0.5 - cx), v = V - v0, edge = Math.max(0, v - (high - half));
  if (v < 0 || Math.hypot(a, edge) > half + 1 || v > high + 1) return false;
  if (Math.hypot(a, edge) > half || v < 1) { out.ramp = RAMP.stone; out.amb = 0.36; return true; }
  out.ramp = RAMP.glass; out.amb = a < 0.6 || v % 5 === 0 ? 0.1 : 0.24; out.on = on; out.glow = a < 0.6 || v % 5 === 0 ? 0.25 : 0.6;
  return true;
}

/** Nimmt Flächen auf, statt sie fest zu verbauen, für bewegte Teile: play(g, frame) zeichnet sie. */
export function recorder(scene) {
  const parts = [];
  return {
    addQuad(o, e1, e2, n, look, size) { parts.push([o, e1, e2, n, scene.image(look, size)]); },
    play(g, f) { for (const [o, e1, e2, n, rect] of parts) g.quad(f.at(o), f.dir(e1), f.dir(e2), f.dir(n), rect); },
  };
}

const paint = (out, ramp, amb) => { out.ramp = ramp; out.amb = amb; return true; };
/** Brettertür mit Rahmen; a ist der Abstand zur Türmitte. true, wenn das Pixel dazugehört. */
export function door(a, U, V, out, half = 4, high = 22, frame = RAMP.white) {
  if (a > half + 1 || V > high) return false;
  if (a > half || V === high) return paint(out, frame, 0.38);
  return paint(out, RAMP.bark, U % 3 ? 0.22 : 0.12);
}
/** Sprossenfenster um die Mitte m mit Unterkante v0. goods(x, v) legt Auslagen hinein: [Rampe, Helligkeit] oder nichts. */
export function pane(U, V, m, v0, half, high, out, on = 0.3, goods) {
  const x = Math.floor(U - m), a = Math.abs(x + 0.5), v = V - v0;
  if (a > half + 1 || v < 0 || v > high) return false;
  if (a > half || v === 0 || v === high) return paint(out, RAMP.white, 0.38);
  if ((half < 6 && x === 0) || v === Math.round(high * 0.62)) return paint(out, RAMP.white, 0.3);
  out.on = on; out.glow = 0.55;
  const g = goods?.(x, v);
  return g ? paint(out, ...g) : paint(out, RAMP.glass, (x + v + 99) % 7 < 2 ? 0.4 : 0.16);
}
/** Gestreiftes Vordach an der Front: Oberkante bei z, reicht out Kacheln vor die Wand. */
export function awning(b, f, [x, y, z], w, out, ramp) {
  const drop = out * 0.42, nl = Math.hypot(out, drop), n = [0, drop / nl, out / nl], strips = Math.round(w / 0.3) | 1;
  quad(b, f, [x - w / 2, y, z], [w, 0, 0], [0, out, -drop], n, (u, v, c) => {
    const s = u * strips;
    if (v > 0.86 && Math.abs(s % 1 - 0.5) > 0.34) return false;
    const pale = Math.floor(s) % 2;
    paint(c, pale ? RAMP.white : ramp, pale ? 0.42 : 0.32);
  }, [w * PX, nl * 20]);
  quad(b, f, [x - w / 2, y, z - 0.02], [w, 0, 0], [0, out, -drop], n.map((v) => -v), [RAMP.bark, 0.14]);
}

/** Rauch: steigt von p auf und wird vom Wind mitgenommen. */
export function smoke(g, [fx, fy, fz], { time, wind, calm }, seed) {
  if (calm) return;
  for (let i = 0; i < 20; i++) {
    const t = (time * 0.16 + i / 20) % 1, drift = t * t * (0.35 + wind * 2.6);
    const curl = Math.sin(t * 9 + i * 2) * 0.2 * t;
    const r = (0.07 + 0.2 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05))) * (0.6 + 0.6 * hash(i, seed));
    g.ball(fx + WIND_DIR[0] * drift + curl, fy + WIND_DIR[1] * drift - curl, fz + t * (1.5 - wind * 0.5) + curl * 0.5, r, RAMP.white, 0.34);
  }
}
