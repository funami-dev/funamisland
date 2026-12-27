// Kleiner Software-Renderer in niedriger Auflösung.
//
// Objekte schreiben keine Farben, sondern pro Pixel Rampe, Grundhelligkeit,
// Lichtanteil und Tiefe (G-Buffer). Erst present() macht daraus Farbe:
// Schatten, Wolken, Konturen, Dithering, Palettenstufe.
import { LENGTHS, LEVELS, RAMP, pack } from './palette.js';
import { cloud, gust } from './env.js';
import { noise } from './noise.js';

export const TILE = 32; // Breite einer Kachel in Pixeln, Höhe ist 16 (2:1-Isometrie)
export const S = TILE / Math.SQRT2; // Pixel pro Welteinheit
export const NONE = 255;
export const FAR = -1e9;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

const SHADOW_T = 16; // Schattenkarte: Texel pro Kachel
const SHADOW_SLACK = 4; // so viele Kacheln darf die Kamera wandern, bevor die Karte nachrückt

class Layer {
  constructor(n) {
    this.ramp = new Uint8Array(n);
    this.amb = new Float32Array(n);
    this.lit = new Float32Array(n);
    this.dep = new Float32Array(n);
  }
  clear() { this.ramp.fill(NONE); this.dep.fill(FAR); }
  /** Verschiebt den Inhalt um ganze Pixel. Was hereinrückt, muss neu gezeichnet werden. */
  scroll(offset) {
    for (const a of [this.ramp, this.amb, this.lit, this.dep]) {
      if (offset > 0) a.copyWithin(offset, 0, a.length - offset); else a.copyWithin(0, -offset);
    }
  }
  copy(o) { this.ramp.set(o.ramp); this.amb.set(o.amb); this.lit.set(o.lit); this.dep.set(o.dep); }
}

export class Raster {
  S = S;
  sun = [0, 0, 1];
  lamps = []; // { p: Ort, n: Richtung, r: Reichweite }
  // Ergebnis von project()
  px = 0; py = 0; pc = 0;
  version = 0; // zählt hoch, wenn sich Blickwinkel oder Licht ändern
  cx = 0; cy = 0; angle = NaN;

  constructor() { this.setAngle(0); }

  resize(w, h) {
    this.w = w; this.h = h;
    this.still = new Layer(w * h); // ändert sich nur bei Drehung oder Tageszeit
    this.live = new Layer(w * h);
    this.sky = new Uint32Array(w * h);
    this.glow = new Float32Array(w * h);
    // Die Schattenkarte deckt in jeder Drehung den ganzen Bildausschnitt ab
    const reach = Math.hypot(w / 2 / S, h / S) + 6 + SHADOW_SLACK;
    this.sn = Math.ceil(reach * 2) * SHADOW_T;
    this.shadowStill = new Float32Array(this.sn * this.sn);
    this.shadow = new Float32Array(this.sn * this.sn);
    this.smx = NaN;
    this.angle = NaN;
    this.to(this.still);
    this.clip();
  }

  /** Zeichenbereich begrenzen, ohne Angabe das ganze Bild. */
  clip(x0 = 0, y0 = 0, x1 = this.w, y1 = this.h) { this.x0 = x0; this.y0 = y0; this.x1 = x1; this.y1 = y1; }

  /** Ziel aller folgenden Zeichenaufrufe. */
  to(layer) { this.t = layer; }

  /** Kamera: Drehwinkel um die Hochachse. */
  setAngle(angle) {
    this.angle = angle;
    const snap = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : v);
    const c = snap(Math.cos(angle)), s = snap(Math.sin(angle)), q = Math.SQRT1_2, e = Math.sqrt(3) / 2;
    this.R = [(c - s) * q, -(s + c) * q, 0]; // rechts im Bild
    this.U = [-(c + s) * q / 2, -(c - s) * q / 2, e]; // oben im Bild
    this.F = [(c + s) * q * e, (c - s) * q * e, 0.5]; // zur Kamera hin
    this.setSun(this.sun);
  }

  setSun(dir) {
    if (dir !== this.sun) this.smx = NaN; // Sonne gewandert: Schattenkarte neu aufbauen
    this.sun = dir;
    this.version++;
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

  /** Bildposition, an der der Weltpunkt (fx, fy) auf (mx, my) liegt, in ganzen Pixeln. */
  origin(fx, fy, mx, my) {
    return [Math.round(mx - S * (this.R[0] * fx + this.R[1] * fy)), Math.round(my + S * (this.U[0] * fx + this.U[1] * fy))];
  }

  /** Verschiebung auf dem Boden, die (dx, dy) Bildpixeln entspricht. */
  ground(dx, dy) {
    const { R, U, F } = this, a = dx / S, b = -dy / S, k = U[2] / F[2];
    return [a * R[0] + b * (U[0] - k * F[0]), a * R[1] + b * (U[1] - k * F[1])];
  }

  /** Liegt das Objekt (Mitte x, y, Radius r, Höhe h) im Zeichenbereich? Mit withShadow zählt auch sein Schatten. */
  sees({ x, y, r, h, low = 1.5 }, withShadow = false) {
    this.project(x, y, 0);
    const rp = r * S + 4;
    let left = this.px - rp, right = this.px + rp, up = this.py - h * 19.6 - rp / 2, down = this.py + rp / 2 + low * 19.6;
    if (withShadow) {
      const k = h / this.sun[2];
      this.project(x - this.sun[0] * k, y - this.sun[1] * k, 0);
      left = Math.min(left, this.px - rp); right = Math.max(right, this.px + rp);
      up = Math.min(up, this.py - rp / 2); down = Math.max(down, this.py + rp / 2);
    }
    return right > this.x0 && left < this.x1 && down > this.y0 && up < this.y1;
  }

  put(x, y, depth, ramp, amb, lit) {
    if (x < this.x0 || y < this.y0 || x >= this.x1 || y >= this.y1) return;
    const i = y * this.w + x, t = this.t;
    if (depth <= t.dep[i]) return;
    t.dep[i] = depth; t.ramp[i] = ramp; t.amb[i] = amb; t.lit[i] = lit;
  }

  /**
   * Ebene Fläche: Ursprung o, Kanten e1 und e2, Normale n.
   * tex(u, v, out) mit u, v in 0..1 füllt out.ramp und out.amb; false lässt ein Loch.
   * out.lit ersetzt auf Wunsch den Lichtanteil der Fläche.
   * out.sink schiebt das Pixel um diese Strecke von der Kamera weg (Vertiefungen).
   */
  quad(o, e1, e2, n, tex) {
    if (dot(this.F, n) <= 0.001) return; // Rückseite
    const { R, U, F, cx, cy } = this;
    const ox = cx + S * dot(R, o), oy = cy - S * dot(U, o), oc = dot(F, o);
    const ax = S * dot(R, e1), ay = -S * dot(U, e1), ac = dot(F, e1);
    const bx = S * dot(R, e2), by = -S * dot(U, e2), bc = dot(F, e2);
    const det = ax * by - ay * bx;
    if (Math.abs(det) < 1e-6) return;
    const x0 = Math.max(this.x0, Math.floor(ox + Math.min(0, ax, bx, ax + bx)));
    const x1 = Math.min(this.x1 - 1, Math.ceil(ox + Math.max(0, ax, bx, ax + bx)));
    const y0 = Math.max(this.y0, Math.floor(oy + Math.min(0, ay, by, ay + by)));
    const y1 = Math.min(this.y1 - 1, Math.ceil(oy + Math.max(0, ay, by, ay + by)));
    const lit = Math.max(0, dot(n, this.sun)), out = { ramp: 0, amb: 0, sink: 0, lit };
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - ox, dy = y + 0.5 - oy;
        const u = (dx * by - dy * bx) / det, v = (ax * dy - ay * dx) / det;
        if (u < 0 || v < 0 || u >= 1 || v >= 1 || tex(u, v, out) === false) continue;
        this.put(x, y, oc + u * ac + v * bc - out.sink, out.ramp, out.amb, out.lit);
      }
    }
  }

  /** Kugel mit Schattierung. tex(nx, ny, nz) liefert optional eine Helligkeitsänderung. */
  ball(x, y, z, r, ramp, amb, tex) {
    this.project(x, y, z);
    const { px, py, pc, sunView: L, R, U, F } = this, rp = r * S;
    if (px + rp < this.x0 || px - rp > this.x1 || py + rp < this.y0 || py - rp > this.y1) return;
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

  /** Rückt die Karte bei Bedarf unter die Kamera; true heißt: feste Schatten neu eintragen. */
  aimShadow(fx, fy) {
    if (Math.abs(fx - this.smx) < SHADOW_SLACK && Math.abs(fy - this.smy) < SHADOW_SLACK) return false;
    this.smx = Math.round(fx); this.smy = Math.round(fy);
    this.shadowStill.fill(FAR);
    this.map = this.shadowStill;
    return true;
  }

  /** Ab hier landen Schatten nur im aktuellen Bild, über den festen. */
  beginLiveShadow() { this.shadow.set(this.shadowStill); this.map = this.shadow; }

  /** Ein Punkt mit Radius r (Kacheln) wirft Schatten entlang der Sonnenrichtung. */
  cast(x, y, z, r) {
    const [lx, ly, lz] = this.sun, n = this.sn, half = n / 2, map = this.map;
    const u = (x - this.smx - z * lx / lz) * SHADOW_T + half, v = (y - this.smy - z * ly / lz) * SHADOW_T + half, q = r * SHADOW_T;
    const u0 = Math.max(0, Math.round(u - q)), u1 = Math.min(n, Math.round(u + q));
    const v0 = Math.max(0, Math.round(v - q)), v1 = Math.min(n, Math.round(v + q));
    for (let j = v0; j < v1; j++) for (let i = u0; i < u1; i++) {
      const k = j * n + i;
      if (z > map[k]) map[k] = z;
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

  /** Farbe eines Wasserpixels. In amb steht der Abstand zum Ufer. */
  water(pixels, i, x, y, px, py, bright, glow, table, { travel, time, flow }) {
    const { w } = this, { ramp, amb, dep } = this.live, shore = amb[i];
    const drift = time * 0.5;
    const swell = noise(px * 1.4 - flow[0] * drift, py * 1.4 - flow[1] * drift);
    const ripple = noise(px * 4.2 - flow[0] * drift * 3 + swell, py * 4.2 - flow[1] * drift * 3 + 7);
    const bayer = BAYER[(y & 3) * 4 + (x & 3)];
    // Flach ist hell, tief ist dunkel; Böen rauen die Fläche auf
    let value = 0.56 - Math.min(0.32, shore * 0.17) + (swell - 0.5) * 0.16 + (ripple - 0.5) * (0.2 + 0.25 * gust(px, py, travel));
    value = value * (0.62 + 0.38 * bright) + glow * 0.3;
    if (shore < 0.1 + 0.09 * Math.sin(time * 1.4 + swell * 14)) value = 0.62 + 0.24 * bright; // Schaum am Ufer
    else if (bright > 0.6 && ripple > 0.73) value += 0.27; // Glitzern
    const own = table[RAMP.water * LEVELS + Math.max(0, Math.min(6, Math.floor(value * 7 + bayer * 0.5)))];

    // Spiegelung: der gespiegelte Sehstrahl läuft im Bild senkrecht nach oben und verliert dabei Tiefe.
    // Die Zeilen darüber sind schon fertig gefärbt und werden einfach abgelesen.
    const sx = x + Math.round((ripple - 0.5) * 5);
    if (sx < 0 || sx >= w) return own;
    const c = dep[i];
    for (let k = 3; k < 120 && k <= y; k += 3) {
      const j = (y - k) * w + sx, over = dep[j] - (c - 0.577 * k / S);
      if (over > 0 && over < 1.8 && ramp[j] !== RAMP.water && ramp[j] !== NONE) return blend(own, pixels[j]);
    }
    return own;
  }

  /** Wasserfall am Weltrand; amb ist der Fallweg. */
  fall(px, py, wz, drop, light, x, y, time, table) {
    const streak = noise((px + py) * 11, wz * 0.5 + time * 1.5), fine = noise((px + py) * 23 + 3, wz * 0.9 + time * 2.4);
    const value = 0.46 + light * 0.25 + (streak - 0.5) * 0.55 + (fine - 0.5) * 0.4 + Math.max(0, 0.35 - drop) * 1.2;
    return table[RAMP.fall * LEVELS + Math.max(0, Math.min(5, Math.floor(value * 6 + BAYER[(y & 3) * 4 + (x & 3)] * 0.5)))];
  }

  paintSky({ top, low }) {
    const bands = 9;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const f = y / this.h * bands + BAYER[(y & 3) * 4 + (x & 3)] * 0.9;
      const t = Math.max(0, Math.min(bands, Math.round(f))) / bands;
      this.sky[y * this.w + x] = pack(top.map((v, k) => v + (low[k] - v) * t));
    }
  }

  /** Lampenschein pro Pixel, jede Lampe nur in ihrem Umkreis. */
  lampGlow() {
    const { w, h, R, U, F, cx, cy, glow } = this, { dep, ramp } = this.live;
    let any = false;
    for (const { p, n, r } of this.lamps) {
      this.project(p[0], p[1], p[2]);
      const { px, py } = this, rp = r * S;
      const x0 = Math.max(0, Math.floor(px - rp)), x1 = Math.min(w, Math.ceil(px + rp));
      const y0 = Math.max(0, Math.floor(py - rp)), y1 = Math.min(h, Math.ceil(py + rp));
      if (x0 >= x1 || y0 >= y1) continue;
      if (!any) { glow.fill(0); any = true; }
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = y * w + x;
        if (ramp[i] === NONE) continue;
        const a = (x + 0.5 - cx) / S, b = -(y + 0.5 - cy) / S, c = dep[i];
        const dx = a * R[0] + b * U[0] + c * F[0] - p[0], dy = a * R[1] + b * U[1] + c * F[1] - p[1], dz = b * U[2] + c * F[2] - p[2];
        const q = dx * dx + dy * dy + dz * dz;
        if (q >= r * r || dx * n[0] + dy * n[1] < -0.4) continue; // nur vor der eigenen Wand
        const g = 1 - Math.sqrt(q) / r;
        if (g > glow[i]) glow[i] = g;
      }
    }
    return any;
  }

  /** Beleuchtet den G-Buffer und schreibt fertige Pixel. */
  present(pixels, { table, warm, sun }, { travel, time, flow }) {
    const { w, h, R, U, F, cx, cy, shadow, sky, sn, smx, smy } = this;
    const lamps = this.lampGlow();
    const { ramp, amb, lit, dep } = this.live;
    const [lx, ly, lz] = this.sun, kx = lx / lz, ky = ly / lz, half = sn / 2;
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
          const su = Math.floor((u - smx) * SHADOW_T + half), sv = Math.floor((v - smy) * SHADOW_T + half);
          const inMap = su >= 0 && sv >= 0 && su < sn && sv < sn;
          if (inMap && shadow[sv * sn + su] > wz + 0.3) light *= 0.12;
          else light *= cloud(u, v, travel);
        }
        const glow = lamps ? this.glow[i] : 0;
        if (r === RAMP.water || r === RAMP.fall) {
          const px = u + wz * kx, py = v + wz * ky, bright = light / (sun * lz || 1), tint = glow > 0.24 ? warm : table;
          pixels[i] = r === RAMP.water
            ? this.water(pixels, i, x, y, px, py, bright, glow, tint, { travel, time, flow })
            : this.fall(px, py, wz, amb[i], light, x, y, time, tint);
          continue;
        }
        let value = amb[i] + light * 0.55;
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

/** Zwei Farben zu gleichen Teilen. */
function blend(a, b) { return (((a & 0xfefefe) >>> 1) + ((b & 0xfefefe) >>> 1)) | 0xff000000; }

function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
