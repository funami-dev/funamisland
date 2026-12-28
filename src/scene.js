// Sammelt alles Unbewegte der Welt in Puffern für die Grafikkarte.
// Objekte rufen in build(b) diese Methoden auf, einmal pro Welt.
import { Stream } from './stream.js';

export const LAYOUT = {
  quad: [['o', 3, 'f32'], ['e1', 3, 'f32'], ['e2', 3, 'f32'], ['n', 3, 'f32'], ['rect', 4, 'f32']],
  ball: [['ball', 4, 'f32'], ['paint', 3, 'f32'], ['move', 2, 'f32']],
  leaf: [['pos', 3, 'f32'], ['normal', 3, 'i8n'], ['amb', 1, 'u8n'], ['stamp', 1, 'u8'], ['move', 3, 'u8n']],
  blade: [['pos', 2, 'f32'], ['look', 4, 'u8'], ['shade', 2, 'u8n'], ['drop', 1, 'u8n'], ['early', 1, 'u8']],
  dot: [['pos', 3, 'f32'], ['paint', 3, 'f32']],
  cast: [['ball', 4, 'f32']],
  lamp: [['pos', 3, 'f32'], ['aim', 3, 'f32']],
};
/** Oberflächen von Kugeln. */
export const PLAIN = 0, BARK = 1, ROCK = 2, CORE = 3, TWIG = 4;

export const ATLAS_W = 2048;

/** Alle Wandbilder in einer großen Textur, zeilenweise gepackt. */
class Atlas {
  data = new Uint8Array(ATLAS_W * 256 * 4);
  height = 256;
  x = 0; y = 0; row = 0;
  plain = new Map();

  /** So viele Zeilen sind belegt, nur die braucht die Grafikkarte. */
  get used() { return this.y + this.row; }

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
    for (const name of ['quad', 'ball', 'leaf', 'blade']) this[name] = new Stream(LAYOUT[name]);
    this.atlas = new Atlas();
    this.groups = fields.map((field) => {
      const start = this.counts();
      for (const o of field.objects) {
        const from = this.counts();
        o.build?.(this);
        if (o.room) o.room.shell = { start: from, end: this.counts() }; // die Hülle verschwindet, wenn man drinnen ist
      }
      return { ...field, start, end: this.counts() };
    });
    for (const { room } of fields.flatMap((field) => field.objects)) if (room) {
      const start = this.counts();
      room.build(this);
      room.inner = room.bare = { start, end: this.counts() }; // bare: so, wie das Haus gebaut wurde
    }
    const { atlas } = this;
    this.base = { counts: this.counts(), y: atlas.used, plain: new Map(atlas.plain) }; // dahinter liegt der Raum, der sich ändern kann
  }
  /** Baut einen Raum neu, immer an dieselbe Stelle am Ende der Puffer. Deshalb kann das nur einer je Welt sein. */
  refit(room) {
    const { atlas, base } = this;
    for (const name of ['quad', 'ball', 'leaf', 'blade']) this[name].count = base.counts[name];
    Object.assign(atlas, { x: 0, y: base.y, row: 0, plain: new Map(base.plain) });
    room.build(this);
    room.inner = { start: base.counts, end: this.counts() };
  }
  counts() { return { quad: this.quad.count, ball: this.ball.count, leaf: this.leaf.count, blade: this.blade.count }; }

  /**
   * Ebene Fläche mit Ursprung o, Kanten e1 und e2 und Normale n.
   * look: entweder [Rampe, Helligkeit] oder eine Funktion tex(u, v, out) mit Bildgröße [Breite, Höhe].
   * out.on (0..1) macht ein Pixel zum Fenster, das abends mit Helligkeit out.glow leuchtet.
   */
  addQuad(o, e1, e2, n, look, size) {
    this.quad.push(...o, ...e1, ...e2, ...n, ...this.image(look, size));
  }
  /** Legt ein Bild in der Textur ab; das Ergebnis nimmt g.quad() für bewegte Flächen. */
  image(look, size) {
    return Array.isArray(look) ? this.atlas.solid(...look) : this.atlas.paint(look, ...size.map((v) => Math.max(1, Math.round(v))));
  }

  /** Kugel. skin ist die Oberfläche, k und phase bestimmen das Schwanken im Wind (nur CORE; bei TWIG ist phase der Baum). */
  addBall(x, y, z, r, ramp, amb, skin = PLAIN, k = 0, phase = 0) { this.ball.push(x, y, z, r, ramp, amb, skin, k, phase); }

  /** Laubbüschel; k ist die relative Höhe im Baum, phase und idle versetzen die Bewegung (0..1). */
  addLeaf(x, y, z, nx, ny, nz, amb, stamp, phase, k, idle) { this.leaf.push(x, y, z, nx, ny, nz, amb, stamp, phase, k, idle); }

  /** Halm mit h Pixeln Höhe; bloom ist die Rampe der Blüte oder 0, z die Höhe des Bodens (0 bis -4), early: blüht nur im Frühling. */
  addBlade(x, y, h, ramp, tone, phase, bloom = 0, z = 0, early = false) { this.blade.push(x, y, h, ramp, bloom, 0, tone, phase, -z / 4, early ? 1 : 0); }
}
