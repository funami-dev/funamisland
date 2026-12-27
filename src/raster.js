// Kleiner Software-Renderer in niedriger Auflösung.
//
// Objekte schreiben keine Farben, sondern pro Pixel Rampe, Grundhelligkeit,
// Lichtanteil und Tiefe (G-Buffer). Erst present() macht daraus Farbe:
// Schatten, Wolken, Konturen, Dithering, Palettenstufe.
import { LENGTHS, LEVELS, pack } from './palette.js';
import { cloud } from './env.js';

export const TILE = 32; // Breite einer Kachel in Pixeln, Höhe ist 16 (2:1-Isometrie)
const S = TILE / Math.SQRT2; // Pixel pro Welteinheit
const NONE = 255;
const FAR = -1e9;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

const SHADOW_N = 384; // Schattenkarte: Texel je Kante
const SHADOW_T = 16; // Texel pro Kachel

class Layer {
  constructor(n) {
    this.ramp = new Uint8Array(n);
    this.amb = new Float32Array(n);
    this.lit = new Float32Array(n);
    this.dep = new Float32Array(n);
  }
  clear() { this.ramp.fill(NONE); this.dep.fill(FAR); }
  copy(o) { this.ramp.set(o.ramp); this.amb.set(o.amb); this.lit.set(o.lit); this.dep.set(o.dep); }
}

export class Raster {
  shadow = new Float32Array(SHADOW_N * SHADOW_N);
  sun = [0, 0, 1];
  lamps = []; // { p: Ort, n: Richtung, r: Reichweite }
  // Ergebnis von project()
  px = 0; py = 0; pc = 0;

  resize(w, h) {
    this.w = w; this.h = h;
    this.still = new Layer(w * h); // ändert sich nur bei Drehung oder Tageszeit
    this.live = new Layer(w * h);
    this.sky = new Uint32Array(w * h);
    this.to(this.still);
  }

  /** Ziel aller folgenden Zeichenaufrufe. */
  to(layer) { this.t = layer; }

  /** Kamera: Drehwinkel um die Hochachse und Bildmitte. */
  setView(angle, cx, cy) {
    const snap = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : v);
    const c = snap(Math.cos(angle)), s = snap(Math.sin(angle)), q = Math.SQRT1_2, e = Math.sqrt(3) / 2;
    this.cx = cx; this.cy = cy;
    this.R = [(c - s) * q, -(s + c) * q, 0]; // rechts im Bild
    this.U = [-(c + s) * q / 2, -(c - s) * q / 2, e]; // oben im Bild
    this.F = [(c + s) * q * e, (c - s) * q * e, 0.5]; // zur Kamera hin
    this.setSun(this.sun);
  }

  setSun(dir) {
    this.sun = dir;
    this.sunView = [dot(this.R, dir), dot(this.U, dir), dot(this.F, dir)];
  }

  project(x, y, z) {
    const { R, U, F } = this;
    this.px = this.cx + S * (R[0] * x + R[1] * y);
    this.py = this.cy - S * (U[0] * x + U[1] * y + U[2] * z);
    this.pc = F[0] * x + F[1] * y + F[2] * z;
  }

  /** Wie stark eine Bewegung (dx, dy) in der Welt das Bild seitlich verschiebt (Pixel). */
  sideways(dx, dy) { return S * (this.R[0] * dx + this.R[1] * dy); }

  put(x, y, depth, ramp, amb, lit) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x, t = this.t;
    if (depth <= t.dep[i]) return;
    t.dep[i] = depth; t.ramp[i] = ramp; t.amb[i] = amb; t.lit[i] = lit;
  }

  /**
   * Ebene Fläche: Ursprung o, Kanten e1 und e2, Normale n.
   * tex(u, v, out) mit u, v in 0..1 füllt out.ramp und out.amb; false lässt ein Loch.
   */
  quad(o, e1, e2, n, tex) {
    if (dot(this.F, n) <= 0.001) return; // Rückseite
    const { R, U, F, cx, cy } = this;
    const ox = cx + S * dot(R, o), oy = cy - S * dot(U, o), oc = dot(F, o);
    const ax = S * dot(R, e1), ay = -S * dot(U, e1), ac = dot(F, e1);
    const bx = S * dot(R, e2), by = -S * dot(U, e2), bc = dot(F, e2);
    const det = ax * by - ay * bx;
    if (Math.abs(det) < 1e-6) return;
    const x0 = Math.max(0, Math.floor(ox + Math.min(0, ax, bx, ax + bx)));
    const x1 = Math.min(this.w - 1, Math.ceil(ox + Math.max(0, ax, bx, ax + bx)));
    const y0 = Math.max(0, Math.floor(oy + Math.min(0, ay, by, ay + by)));
    const y1 = Math.min(this.h - 1, Math.ceil(oy + Math.max(0, ay, by, ay + by)));
    const lit = Math.max(0, dot(n, this.sun)), out = { ramp: 0, amb: 0 };
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - ox, dy = y + 0.5 - oy;
        const u = (dx * by - dy * bx) / det, v = (ax * dy - ay * dx) / det;
        if (u < 0 || v < 0 || u >= 1 || v >= 1 || tex(u, v, out) === false) continue;
        this.put(x, y, oc + u * ac + v * bc, out.ramp, out.amb, lit);
      }
    }
  }

  /** Kugel mit Schattierung. tex(nx, ny, nz) liefert optional eine Helligkeitsänderung. */
  ball(x, y, z, r, ramp, amb, tex) {
    this.project(x, y, z);
    const { px, py, pc, sunView: L, R, U, F } = this, rp = r * S;
    for (let j = Math.floor(py - rp); j <= py + rp; j++) {
      for (let i = Math.floor(px - rp); i <= px + rp; i++) {
        const a = (i + 0.5 - px) / rp, b = -(j + 0.5 - py) / rp, d = 1 - a * a - b * b;
        if (d < 0) continue;
        const c = Math.sqrt(d);
        const lit = Math.max(0, a * L[0] + b * L[1] + c * L[2]);
        const extra = tex ? tex(a * R[0] + b * U[0] + c * F[0], a * R[1] + b * U[1] + c * F[1], a * R[2] + b * U[2] + c * F[2]) : 0;
        this.put(i, j, pc + c * r, ramp, amb + extra, lit);
      }
    }
  }

  // --- Schatten -------------------------------------------------------------

  clearShadow() { this.shadow.fill(FAR); }

  /** Ein Punkt mit Radius r (Kacheln) wirft Schatten entlang der Sonnenrichtung. */
  cast(x, y, z, r) {
    const [lx, ly, lz] = this.sun, half = SHADOW_N / 2;
    const u = (x - z * lx / lz) * SHADOW_T + half, v = (y - z * ly / lz) * SHADOW_T + half, q = r * SHADOW_T;
    const u0 = Math.max(0, Math.round(u - q)), u1 = Math.min(SHADOW_N, Math.round(u + q));
    const v0 = Math.max(0, Math.round(v - q)), v1 = Math.min(SHADOW_N, Math.round(v + q));
    for (let j = v0; j < v1; j++) for (let i = u0; i < u1; i++) {
      const k = j * SHADOW_N + i;
      if (z > this.shadow[k]) this.shadow[k] = z;
    }
  }

  /** Eine ganze Fläche (wie bei quad) wirft Schatten. */
  castQuad(o, e1, e2) {
    const nu = Math.ceil(Math.hypot(...e1) * SHADOW_T * 0.8), nv = Math.ceil(Math.hypot(...e2) * SHADOW_T * 0.8);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv;
      this.cast(o[0] + e1[0] * u + e2[0] * v, o[1] + e1[1] * u + e2[1] * v, o[2] + e1[2] * u + e2[2] * v, 0.063);
    }
  }

  // --- Ausgabe --------------------------------------------------------------

  paintSky({ top, low }) {
    const bands = 9;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const f = y / this.h * bands + BAYER[(y & 3) * 4 + (x & 3)] * 0.9;
      const t = Math.max(0, Math.min(bands, Math.round(f))) / bands;
      this.sky[y * this.w + x] = pack(top.map((v, k) => v + (low[k] - v) * t));
    }
  }

  /** Beleuchtet den G-Buffer und schreibt fertige Pixel. */
  present(pixels, { table, warm, sun }, travel) {
    const { w, h, R, U, F, cx, cy, shadow, sky, lamps } = this;
    const { ramp, amb, lit, dep } = this.live;
    const [lx, ly, lz] = this.sun, kx = lx / lz, ky = ly / lz, half = SHADOW_N / 2;
    for (let y = 0; y < h; y++) {
      const b = -(y + 0.5 - cy) / S;
      for (let x = 0; x < w; x++) {
        const i = y * w + x, r = ramp[i];
        if (r === NONE) { pixels[i] = sky[i]; continue; }
        // Weltposition aus Bildposition und Tiefe zurückrechnen
        const a = (x + 0.5 - cx) / S, c = dep[i];
        const wz = b * U[2] + c * F[2];
        const u = a * R[0] + b * U[0] + c * F[0] - wz * kx;
        const v = a * R[1] + b * U[1] + c * F[1] - wz * ky;
        let light = lit[i] * sun;
        if (light > 0) {
          const su = Math.floor(u * SHADOW_T + half), sv = Math.floor(v * SHADOW_T + half);
          const inMap = su >= 0 && sv >= 0 && su < SHADOW_N && sv < SHADOW_N;
          if (inMap && shadow[sv * SHADOW_N + su] > wz + 0.3) light *= 0.12;
          else light *= cloud(u, v, travel);
        }
        let value = amb[i] + light * 0.55;
        // Lampen erhellen nur, was vor ihrer Wand liegt
        let glow = 0;
        for (const { p, n, r: reach } of lamps) {
          const dx = u + wz * kx - p[0], dy = v + wz * ky - p[1], dz = wz - p[2];
          const q = dx * dx + dy * dy + dz * dz;
          if (q < reach * reach && dx * n[0] + dy * n[1] > -0.4) glow = Math.max(glow, 1 - Math.sqrt(q) / reach);
        }
        value += glow * 0.26;
        // Kontur: liegt ein Nachbar deutlich weiter vorn, dunkelt er dieses Pixel ab
        const near = c + 0.55;
        if ((x > 0 && dep[i - 1] > near) || (x < w - 1 && dep[i + 1] > near) ||
            (y > 0 && dep[i - w] > near) || (y < h - 1 && dep[i + w] > near)) value -= 0.13;
        const n = LENGTHS[r];
        const bayer = BAYER[(y & 3) * 4 + (x & 3)];
        const level = Math.floor(value * n + bayer * 0.45);
        pixels[i] = (glow > 0.24 + bayer * 0.3 ? warm : table)[r * LEVELS + (level < 0 ? 0 : level >= n ? n - 1 : level)];
      }
    }
  }
}

function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
