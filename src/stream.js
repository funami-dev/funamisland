// Wachsender Puffer für Instanzdaten. Ein Eintrag beschreibt ein Element, das die Grafikkarte
// als Rechteck zeichnet. layout: [Name, Anzahl, 'f32' | 'u8' | 'i8' | 'u8n' | 'i8n'] (n = auf 0..1 oder -1..1 skaliert).

const SIZE = { f32: 4, u8: 1, i8: 1, u8n: 1, i8n: 1 };

export class Stream {
  constructor(layout) {
    this.fields = [];
    this.stride = 0;
    for (const [name, count, type] of layout) {
      this.fields.push({ name, count, type, offset: this.stride });
      this.stride += count * SIZE[type];
    }
    this.kinds = this.fields.flatMap((f) => Array(f.count).fill(['f32', 'i8n', 'u8n'].indexOf(f.type)));
    this.count = 0;
    this.grow(256);
  }
  grow(capacity) {
    const bytes = new Uint8Array(capacity * this.stride);
    if (this.bytes) bytes.set(this.bytes);
    this.capacity = capacity;
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer);
  }
  clear() { this.count = 0; }
  /** Werte in der Reihenfolge des Layouts anhängen. */
  push(...values) {
    if (this.count === this.capacity) this.grow(this.capacity * 2);
    let at = this.count++ * this.stride;
    const { view, kinds } = this;
    for (let i = 0; i < kinds.length; i++) {
      const v = values[i], kind = kinds[i];
      if (kind === 0) { view.setFloat32(at, v, true); at += 4; }
      else if (kind === 1) view.setInt8(at++, Math.round(Math.max(-1, Math.min(1, v)) * 127));
      else view.setUint8(at++, kind === 2 ? Math.round(Math.max(0, Math.min(1, v)) * 255) : v);
    }
  }
  get data() { return this.bytes.subarray(0, this.count * this.stride); }
}
