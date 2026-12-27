import { RAMP } from '../palette.js';
import { hash, noise, rng } from '../noise.js';
import { gust, WIND_DIR } from '../env.js';
import { WATER_DEPTH } from '../terrain.js';

// Farbflecken der Wiese hängen an der Weltposition, deshalb gehen Felder nahtlos ineinander über.
const tone = (x, y) => 0.27 + (noise(x * 1.7 + 3, y * 1.7) - 0.5) * 0.24;
const kindAt = (x, y) => (noise(x * 0.9 + 17, y * 0.9 + 5) > 0.64 ? RAMP.meadow : RAMP.grass);

/**
 * Grasfläche, an offenen Kanten als Erdscholle.
 * @param {object} o
 * @param {number} o.x, o.y      Mitte in Kacheln
 * @param {number} o.w, o.d      Breite (x) und Tiefe (y) in Kacheln
 * @param {number} o.density     Halme pro Kachel
 * @param {number} o.flowers     Blumen pro Kachel
 * @param {number} o.thickness   Dicke der Erdschicht
 * @param {object} o.land       Gelände mit Wasser und Wegen (siehe terrain.js), ohne gibt es nur Wiese
 * @param {string[]} o.edges     Seiten, an denen die Welt endet und Erde zu sehen ist
 */
export function grass({ x = 0, y = 0, w = 12, d = 12, density = 24, flowers = 0.35, thickness = 1.3, land = null, edges = ['south', 'north', 'east', 'west'], seed = 1 } = {}) {
  const x0 = x - w / 2, y0 = y - d / 2;
  // Was kommt in diesem Feld überhaupt vor? Spart das Nachschlagen auf reinen Wiesen.
  let wet = false, trodden = false;
  if (land) for (let j = -1; j <= d * 2 + 1; j++) for (let i = -1; i <= w * 2 + 1; i++) {
    const px = x0 + i / 2, py = y0 + j / 2;
    wet ||= land.water(px, py) < 0.8; trodden ||= land.path(px, py) < 0.8;
  }
  let blades, blooms; // entstehen erst, wenn das Feld ins Bild kommt

  function grow() {
    const rand = rng(seed), all = Math.round(w * d * density), n = all;
    blades = { n, x: new Float32Array(n), y: new Float32Array(n), h: new Uint8Array(n), ramp: new Uint8Array(n), tone: new Float32Array(n), phase: new Float32Array(n) };
    let i = 0;
    for (let k = 0; k < all; k++) {
      const bx = x0 + rand() * w, by = y0 + rand() * d;
      const shore = wet ? land.water(bx, by) : 9, verge = trodden ? land.path(bx, by) : 9;
      if (shore < 0.06 || verge < 0.02 + rand() * 0.12) continue;
      blades.x[i] = bx; blades.y[i] = by;
      blades.h[i] = 2 + Math.floor(rand() * 2.4 + noise(bx * 1.3 + 8, by * 1.3 + 2) * 2.6) + (shore < 0.5 ? 2 + Math.floor(rand() * 4) : 0); // am Ufer wächst Schilf
      blades.ramp[i] = kindAt(bx, by);
      blades.tone[i] = tone(bx, by) + (rand() - 0.5) * 0.08 - 0.03;
      blades.phase[i] = rand() * 6.28;
      i++;
    }
    blades.n = i;
    blooms = Array.from({ length: Math.round(w * d * flowers) }, () => ({
      x: x0 + 0.3 + rand() * (w - 0.6), y: y0 + 0.3 + rand() * (d - 0.6),
      h: 5 + Math.floor(rand() * 3), ramp: rand() < 0.65 ? RAMP.white : RAMP.yellow, phase: rand() * 6.28,
    })).filter((o) => !(wet && land.water(o.x, o.y) < 0.2) && !(trodden && land.path(o.x, o.y) < 0.15));
  }

  /** Blick in eine Vertiefung: trifft der Sehstrahl unten Wasser oder vorher die Böschung? */
  function basin(g, px, py, deep, out) {
    const { F } = g, drop = (WATER_DEPTH - deep) / F[2], wx = px - F[0] * drop, wy = py - F[1] * drop, shore = -land.water(wx, wy);
    if (shore > 0) { out.ramp = RAMP.water; out.amb = shore; out.sink = drop; out.lit = g.sun[2]; return; }
    let t = 0.25;
    while (t < 1 && land.water(px - F[0] * drop * t, py - F[1] * drop * t) < 0) t += 0.25;
    out.ramp = t < 0.5 ? RAMP.grass : RAMP.soil; out.sink = drop * t;
    out.amb = 0.42 - t * 0.2 + (noise(px * 5, py * 5) - 0.5) * 0.2;
  }

  function ground(g, lit, px, py, out) {
    out.sink = 0; out.lit = lit;
    const shore = wet ? land.water(px, py) : 9;
    if (shore < 0) return basin(g, px, py, 0, out);
    if (trodden && land.path(px, py) < 0) {
      const edge = land.path(px, py), pebble = hash(Math.floor(px * 9), Math.floor(py * 9), 4);
      out.ramp = RAMP.path;
      out.amb = 0.25 + (noise(px * 3, py * 3) - 0.5) * 0.22 + (pebble > 0.93 ? 0.13 : pebble < 0.05 ? -0.1 : 0) - (edge > -0.09 ? 0.12 : 0);
      return;
    }
    out.ramp = kindAt(px, py); out.amb = tone(px, py);
    if (shore < 0.12) out.amb += 0.08; // helle Uferkante
  }

  function side(g, lit, along, px, py, v, out) {
    const deep = v * thickness;
    out.sink = 0; out.lit = lit;
    if (wet && land.water(px, py) < 0) return deep < WATER_DEPTH ? basin(g, px, py, deep, out) : false; // dahinter fällt das Wasser
    const lip = 0.13 + noise(along * 3.1, 4) * 0.2; // überhängende Grasnarbe
    if (deep < lip) { out.ramp = RAMP.grass; out.amb = 0.36 - deep * 0.7; return; }
    if (deep > thickness * (0.62 + noise(along * 1.9 + 5, 11) * 0.4)) return false; // ausgefranste Unterkante
    const isStone = noise(along * 4.3 + 2, deep * 6 + 13) > 0.74;
    out.ramp = isStone ? RAMP.stone : RAMP.soil;
    out.amb = 0.4 - deep * 0.17 + (noise(along * 4, deep * 7) - 0.5) * 0.25 - (deep < lip + 0.08 ? 0.12 : 0);
  }

  /** Ein Halm wächst Pixel für Pixel nach oben, die Biegung nimmt quadratisch zu. */
  function stalk(g, px, py, pc, h, bow, ramp, base, gain, lit) {
    for (let k = 0; k < h; k++) {
      const f = (k + 1) / h;
      g.put(px + Math.round(bow * f * f), py - k, pc + 0.02 + k * 0.0255, ramp, base + gain * f, lit);
    }
  }

  return {
    x, y, r: Math.hypot(w, d) / 2, h: 0.5, kind: 'grass', low: wet && edges.length ? 5 : 1.5,

    still(g) {
      // Zu Nachbarfeldern minimal überlappen, damit keine Lücke in der Naht entsteht
      const pad = (name) => (edges.includes(name) ? 0 : 0.02);
      const l = x0 - pad('west'), t = y0 - pad('north'), tw = x0 + w + pad('east') - l, td = y0 + d + pad('south') - t;
      g.quad([l, t, 0], [tw, 0, 0], [0, td, 0], [0, 0, 1], (u, v, out) => {
        ground(g, g.sun[2], l + u * tw, t + v * td, out);
      });
      const down = [0, 0, -thickness];
      const walls = {
        south: [[x0, y0 + d], [w, 0], [0, 1], 0], north: [[x0, y0], [w, 0], [0, -1], 7],
        east: [[x0 + w, y0], [0, d], [1, 0], 13], west: [[x0, y0], [0, d], [-1, 0], 19],
      };
      for (const name of edges) {
        const [[ox, oy], [ex, ey], [nx, ny], shift] = walls[name], from = ex ? ox : oy;
        g.quad([ox, oy, 0], [ex, ey, 0], down, [nx, ny, 0], (u, v, out) => side(g, Math.max(0, nx * g.sun[0] + ny * g.sun[1]), from + u * (ex || ey) + shift, ox + u * ex, oy + u * ey, v, out));
        if (!wet) continue;
        const long = 4.4; // Wasserfall über die Kante der Welt, unten zerfranst
        g.quad([ox, oy, -WATER_DEPTH], [ex, ey, 0], [0, 0, -long], [nx, ny, 0], (u, v, out) => {
          const px = ox + u * ex, py = oy + u * ey, along = from + u * (ex || ey), drop = v * long;
          if (land.water(px, py) > -0.02 || drop > 1.6 + noise(along * 3, 3) * 2.4 + hash(Math.floor(along * 16), Math.floor(drop * 7)) * 0.8) return false;
          out.ramp = RAMP.fall; out.amb = drop;
        });
      }
    },

    live(g, { travel, time, wind }) {
      if (!blades) grow();
      const lean = g.sideways(...WIND_DIR) / 23, lit = g.sun[2], tremble = 0.55 * Math.min(1, wind * 1.5);
      const b = blades;
      for (let i = 0; i < b.n; i++) {
        g.project(b.x[i], b.y[i], 0);
        const px = Math.floor(g.px), py = Math.floor(g.py);
        if (px < -6 || px > g.w + 6 || py < 0 || py > g.h + 8) continue;
        const s = gust(b.x[i], b.y[i], travel) * wind, h = b.h[i];
        const bow = lean * s * h * 0.85 + Math.sin(time * 2.6 + b.phase[i]) * tremble;
        stalk(g, px, py, g.pc, h, bow, b.ramp[i], b.tone[i], 0.1 + 0.13 * s, lit); // Böen lassen die Spitzen aufleuchten
      }
      for (const o of blooms) {
        g.project(o.x, o.y, 0);
        const s = gust(o.x, o.y, travel) * wind, bow = lean * s * 4 + Math.sin(time * 2 + o.phase) * tremble;
        const x0 = Math.floor(g.px), y0 = Math.floor(g.py), px = x0 + Math.round(bow), py = y0 - o.h, c = g.pc + 0.05 + o.h * 0.0255;
        stalk(g, x0, y0, g.pc, o.h, bow, RAMP.grass, 0.2, 0.1, lit);
        for (const [i, j] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) g.put(px + i, py + j, c, o.ramp, 0.42 - j * 0.08, lit);
        g.put(px, py, c + 0.01, o.ramp === RAMP.white ? RAMP.yellow : RAMP.bark, 0.35, lit);
      }
    },
  };
}
