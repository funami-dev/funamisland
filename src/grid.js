// Raster der Lauffläche. Steht für sich, damit der Server es ohne die ganze Welt laden kann.
export const CELL = 0.2, HALF = 117, N = Math.round(HALF * 2 / CELL); // Zellgröße, halbe Kante in Kacheln, Zellen je Kante

/** Liest, was bits() geschrieben hat: ist die Stelle oder eine direkt daneben begehbar? */
export function onBits(bits, x, y) {
  const i = Math.floor((x + HALF) / CELL), j = Math.floor((y + HALF) / CELL);
  if (i < 1 || j < 1 || i > N - 2 || j > N - 2) return false;
  for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = (j + b) * N + i + a; if (bits[c >> 3] & (1 << (c & 7))) return true; }
  return false;
}
