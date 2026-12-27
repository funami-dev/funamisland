// Umwelt: Wind und Sonne. Alle Objekte fragen dieselben Funktionen ab,
// deshalb läuft eine Böe sichtbar durch Gras und Baumkrone.
import { noise, smoothstep } from './noise.js';

/** Windrichtung in der Welt (x = Osten, y = Süden). */
export const WIND_DIR = [0.89, 0.45];

/** Böenstärke 0..1 an einem Ort. `travel` ist der bisher zurückgelegte Weg des Windes. */
export function gust(x, y, travel) {
  return smoothstep(0.38, 0.72, noise(x - WIND_DIR[0] * travel, y - WIND_DIR[1] * travel));
}

/** Wolkenschatten: 1 = freie Sonne, kleiner = Wolke davor. */
export function cloud(x, y, travel) {
  const s = noise(x * 0.6 - travel * 0.22 + 9, y * 0.6 - travel * 0.11 + 21);
  return 1 - 0.55 * smoothstep(0.58, 0.66, s);
}

/** Richtung zur Lichtquelle (Einheitsvektor). Nachts übernimmt der Mond. */
export function sunDirection(hour) {
  const day = hour >= 5.5 && hour < 19.5;
  const t = day ? (hour - 5.5) / 14 : ((hour + 4.5) % 24) / 10; // 0 = Aufgang, 1 = Untergang
  // Nie tiefer als 30 Grad, sonst werden die Schatten länger als die Welt.
  const elev = (30 + 32 * Math.sin(Math.PI * t)) * Math.PI / 180;
  const azim = Math.PI * t; // Ost -> Süd -> West
  return [Math.cos(azim) * Math.cos(elev), Math.sin(azim) * Math.cos(elev), Math.sin(elev)];
}
