// Sammelt alles Unbewegte der Welt in Puffern für die Grafikkarte.
// Objekte rufen in build(b) diese Methoden auf, einmal pro Welt.
import { Stream } from './stream.js';

export const LAYOUT = {
  ground: [['o', 3, 'f32'], ['e1', 3, 'f32'], ['e2', 3, 'f32'], ['n', 3, 'f32'], ['kind', 2, 'f32']],
  quad: [['o', 3, 'f32'], ['e1', 3, 'f32'], ['e2', 3, 'f32'], ['n', 3, 'f32'], ['rect', 4, 'f32']],
  ball: [['ball', 4, 'f32'], ['paint', 3, 'f32'], ['move', 2, 'f32']],
  leaf: [['pos', 3, 'f32'], ['normal', 3, 'i8n'], ['amb', 1, 'u8n'], ['stamp', 1, 'u8'], ['move', 3, 'u8n']],
  blade: [['pos', 2, 'f32'], ['look', 4, 'u8'], ['shade', 2, 'u8n'], ['pad', 2, 'u8']],
  dot: [['pos', 3, 'f32'], ['paint', 3, 'f32']],
  cast: [['ball', 4, 'f32']],
  lamp: [['pos', 3, 'f32'], ['aim', 3, 'f32']],
};
/** Oberflächen von Kugeln. */
export const PLAIN = 0, BARK = 1, ROCK = 2, CORE = 3;
/** Arten von Bodenflächen. */
export const TOP = 0, SIDE = 1, FALL = 2;

export const ATLAS_W = 2048;

/** Alle Wandbilder in einer großen Textur, zeilenweise gepackt. */
class Atlas {
  data = new Uint8Array(ATLAS_W * 256 * 4);
  height = 256;
  x = 0; y = 0; row = 0;
  plain = new Map();

  place(w, h) {
    if (this.x + w > ATLAS_W) { this.x = 0; this.y += this.row; this.row = 0; }
    while (this.y + h > this.height) {
      this.height *= 2;
      const bigger = new Uint8Array(ATLAS_W * this.height * 4);
      bigger.set(this.data);
      this.data = bigger;
    }
    const rect = [this.x, this.y, w, h];
    this.x += w; this.row = Math.max(this.row, h);
    return rect;
  }
  set(x, y, { ramp, amb, on, glow }) {
    this.data.set([ramp, level(amb), on < 0 ? 0 : 1 + Math.round(on * 254), level(glow)], (y * ATLAS_W + x) * 4);
  }
  /** Bild aus einer Funktion tex(u, v, out) mit u, v in 0..1; false lässt ein Loch. */
  paint(tex, w, h) {
    const rect = this.place(w, h), out = {};
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      out.ramp = 0; out.amb = 0; out.on = -1; out.glow = 0;
      if (tex((i + 0.5) / w, (j + 0.5) / h, out) === false) out.ramp = 255;
      this.set(rect[0] + i, rect[1] + j, out);
    }
    return rect;
  }
  solid(ramp, amb) {
    const key = `${ramp}|${amb}`;
    if (!this.plain.has(key)) {
      const rect = this.place(1, 1);
      this.set(rect[0], rect[1], { ramp, amb, on: -1, glow: 0 });
      this.plain.set(key, rect);
    }
    return this.plain.get(key);
  }
}
const level = (v) => Math.round(Math.max(0, Math.min(1, v * 0.8 + 0.2)) * 255);

export class Scene {
  /** fields: Felder als { x, y, r, h, low, objects }. Jedes Feld lässt sich einzeln ausblenden. */
  constructor(fields) {
    for (const name of ['ground', 'quad', 'ball', 'leaf', 'blade']) this[name] = new Stream(LAYOUT[name]);
    this.atlas = new Atlas();
    this.groups = fields.map((field) => {
      const start = this.counts();
      for (const o of field.objects) o.build?.(this);
      return { ...field, start, end: this.counts() };
    });
  }
  counts() { return { ground: this.ground.count, quad: this.quad.count, ball: this.ball.count, leaf: this.leaf.count, blade: this.blade.count }; }

  /** Bodenfläche: Ursprung, zwei Kanten, Normale; die Farbe berechnet der Shader aus dem Gelände. */
  addGround(o, e1, e2, n, kind, shift = 0) { this.ground.push(...o, ...e1, ...e2, ...n, kind, shift); }

  /**
   * Ebene Fläche mit Ursprung o, Kanten e1 und e2 und Normale n.
   * look: entweder [Rampe, Helligkeit] oder eine Funktion tex(u, v, out) mit Bildgröße [Breite, Höhe].
   * out.on (0..1) macht ein Pixel zum Fenster, das abends mit Helligkeit out.glow leuchtet.
   */
  addQuad(o, e1, e2, n, look, size) {
    const rect = Array.isArray(look) ? this.atlas.solid(...look) : this.atlas.paint(look, ...size.map((v) => Math.max(1, Math.round(v))));
    this.quad.push(...o, ...e1, ...e2, ...n, ...rect);
  }

  /** Kugel. skin ist die Oberfläche, k und phase bestimmen das Schwanken im Wind (nur CORE). */
  addBall(x, y, z, r, ramp, amb, skin = PLAIN, k = 0, phase = 0) { this.ball.push(x, y, z, r, ramp, amb, skin, k, phase); }

  /** Laubbüschel; k ist die relative Höhe im Baum, phase und idle versetzen die Bewegung (0..1). */
  addLeaf(x, y, z, nx, ny, nz, amb, stamp, phase, k, idle) { this.leaf.push(x, y, z, nx, ny, nz, amb, stamp, phase, k, idle); }

  /** Halm mit h Pixeln Höhe; bloom ist die Rampe der Blüte oder 0. */
  addBlade(x, y, h, ramp, tone, phase, bloom = 0) { this.blade.push(x, y, h, ramp, bloom, 0, tone, phase, 0, 0); }
}
