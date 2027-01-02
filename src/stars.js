// Sternschnuppen: In klaren Nächten zieht manchmal ein Lichtstreif durchs Bild. Wann, folgt aus der Uhr, auf gemeinsamen Inseln sehen also alle dieselben.
import { RAMP } from './palette.js';
import { hash } from './noise.js';

const SLOT = 0.25, FLIGHT = 0.075; // alle Viertelstunden kann eine kommen (fünf Sekunden), so lange fliegt sie (anderthalb)
const SHOWER = 0.2; // in so vielen Nächten fallen besonders viele
const dark = (hour) => hour >= 21 || hour < 4;
/** Die Nacht, zu der eine Stunde gehört; sie beginnt am Mittag davor. */
const nightOf = (hours) => Math.floor((hours - 12) / 24);
export const shower = (hours, seed) => hash(nightOf(hours), seed, 61) < SHOWER;

/** Sternschnuppe zur Zeit hours (Stunden seit dem ersten Tag): {id, t: 0 bis 1} oder null. cover: Bewölkung. */
export function meteor(hours, seed, cover = 0) {
  if (!dark(((hours % 24) + 24) % 24) || cover > 0.35) return null;
  const id = Math.floor(hours / SLOT), start = (id + hash(id, seed, 63) * (1 - FLIGHT / SLOT)) * SLOT, t = (hours - start) / FLIGHT;
  return t >= 0 && t < 1 && hash(id, seed, 62) < (shower(hours, seed) ? 0.5 : 0.15) ? { id, t } : null;
}

/** Zeichnet den Streif vor alles andere. front: Tiefe ganz vorn, still: ohne Bewegung, nur ein Aufleuchten. */
export function streak(g, { id, t }, seed, front, still = false) {
  const right = hash(id, seed, 65) < 0.5 ? 1 : -1, x0 = (right > 0 ? 0.05 + 0.5 * hash(id, seed, 64) : 0.95 - 0.5 * hash(id, seed, 64)) * g.w, y0 = (0.03 + 0.25 * hash(id, seed, 66)) * g.h;
  const way = Math.max(70, g.w * 0.42), at = still ? 0.6 : t, tail = 46 * Math.min(1, at * 3), fade = still ? Math.sin(Math.PI * t) : Math.min(1, (1 - t) * 3);
  for (let k = 0; k < tail; k++) {
    const q = way * at - k;
    if (q < 0) break;
    const x = Math.round(x0 + right * q), y = Math.round(y0 + q * 0.42), light = (1 - k / tail) * fade;
    if (light < 0.12 || (light < 0.55 && (k + Math.floor(t * 40)) % (light < 0.3 ? 3 : 2))) continue; // zum Ende hin löst er sich auf
    g.put(x, y, front, RAMP.glow, 0.45 + light * 0.55, 0);
    if (k < 5) g.put(x, y - 1, front, RAMP.glow, 0.5 + light * 0.4, 0);
  }
  const x = Math.round(x0 + right * way * at), y = Math.round(y0 + way * at * 0.42);
  for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (fade > (Math.abs(a) + Math.abs(b)) * 0.3) g.put(x + a, y + b, front, RAMP.glow, 1, 0);
}
