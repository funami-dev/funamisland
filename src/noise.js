// Deterministischer Zufall und eine kachelbare Rauschtextur.

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fester Zufallswert 0..1 für ganzzahlige Koordinaten, etwa für einzelne Ziegel. */
export function hash(a, b = 0, c = 0) {
  let t = Math.imul(a + 101, 374761393) ^ Math.imul(b + 57, 668265263) ^ Math.imul(c + 13, 2147483647);
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

export const NOISE_N = 512;
const N = NOISE_N; // Kantenlänge der Textur
const TEXELS = 16; // Texel pro Welt-Kachel, die Textur wiederholt sich alle 32 Kacheln

const tex = (() => {
  const out = new Float32Array(N * N);
  const rand = rng(7);
  let min = Infinity, max = -Infinity;
  for (const [cells, amp] of [[8, 1], [16, 0.5], [32, 0.25], [64, 0.12]]) {
    const grid = Float32Array.from({ length: cells * cells }, rand);
    const step = N / cells;
    for (let y = 0; y < N; y++) {
      const gy = Math.floor(y / step), fy = smooth(y / step - gy), gy1 = (gy + 1) % cells;
      for (let x = 0; x < N; x++) {
        const gx = Math.floor(x / step), fx = smooth(x / step - gx), gx1 = (gx + 1) % cells;
        const a = grid[gy * cells + gx], b = grid[gy * cells + gx1];
        const c = grid[gy1 * cells + gx], d = grid[gy1 * cells + gx1];
        out[y * N + x] += amp * (a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy);
      }
    }
  }
  for (const v of out) { if (v < min) min = v; if (v > max) max = v; }
  return out.map((v) => (v - min) / (max - min));
})();

function smooth(t) { return t * t * (3 - 2 * t); }

/** Dieselbe Textur für die Grafikkarte, ein Byte pro Texel. */
export function noiseData() { return Uint8Array.from(tex, (v) => Math.round(v * 255)); }

/** Weiches Rauschen 0..1 an einer Weltposition (in Kacheln). */
export function noise(x, y) {
  return tex[(Math.floor(y * TEXELS) & (N - 1)) * N + (Math.floor(x * TEXELS) & (N - 1))];
}

export function smoothstep(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return smooth(t);
}
