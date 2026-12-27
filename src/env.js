// Umwelt: Windrichtung und Sonne. Böen und Wolken berechnen die Shader (gust, cloud in shaders.js),
// für Gras, Laub und Wasser gemeinsam, deshalb läuft eine Böe sichtbar durch alles hindurch.

import { smoothstep } from './noise.js';

/** Windrichtung in der Welt (x = Osten, y = Süden). */
export const WIND_DIR = [0.89, 0.45];

/**
 * Brennt das Licht hinter einem Fenster? on (0 bis 1) legt seine Zeiten fest: 0 brennt die ganze Nacht,
 * bis 0.1 bis nach Mitternacht (Gasthaus), sonst abends nach und nach an und wieder aus.
 */
export function windowLit(on, hour) {
  on = Math.round(on * 254) / 254; // so genau wie die Textur
  if (on === 0) return hour > 17.6 || hour < 5.6;
  if (on < 0.1) return hour > 17.6 || hour < 0.6;
  const own = (on * 7.3) % 1;
  return (hour > 17.6 + on * 1.8 && hour < 20.8 + own * 3) || (hour > 4.6 + own && hour < 5.8 + on);
}

/** Dämmerung 0..1: beim Wechsel von Sonne zu Mond verschwinden die Schatten kurz, damit sie nicht springen. */
export function twilight(hour) { return 1 - smoothstep(0.05, 0.8, Math.min(Math.abs(hour - 5.5), Math.abs(hour - 19.5))); }

/** Richtung zur Lichtquelle (Einheitsvektor). Nachts übernimmt der Mond. */
export function sunDirection(hour) {
  const day = hour >= 5.5 && hour < 19.5;
  const t = day ? (hour - 5.5) / 14 : ((hour + 4.5) % 24) / 10; // 0 = Aufgang, 1 = Untergang
  // Nie tiefer als 30 Grad, sonst werden die Schatten länger als die Welt.
  const elev = (30 + 32 * Math.sin(Math.PI * t)) * Math.PI / 180;
  const azim = Math.PI * t; // Ost -> Süd -> West
  return [Math.cos(azim) * Math.cos(elev), Math.sin(azim) * Math.cos(elev), Math.sin(elev)];
}
