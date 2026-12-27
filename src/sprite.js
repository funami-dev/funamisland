// Kleine Figuren als Pixelbilder: jedes Zeichen einer Zeile ist ein Pixel, Punkt ist leer.
// Sie stehen immer zur Kamera, bekommen aber Tiefe, Licht und Schatten wie alles andere.

import { RAMP } from './palette.js';

/**
 * @param {Raster} g
 * @param {number[]} at      Fußpunkt [x, y, z] in der Welt
 * @param {string[]} rows    Bildzeilen von oben nach unten
 * @param {object} colors    Zeichen -> [Rampe, Grundhelligkeit]
 * @param {boolean} flip     waagerecht spiegeln
 * @param {number} lift      Pixel über dem Fußpunkt
 * @param {boolean} ghost    als gerasterter Umriss vor allem anderen zeichnen
 */
export function sprite(g, [x, y, z], rows, colors, flip = false, lift = 0, ghost = false) {
  g.project(x, y, z);
  const w = rows[0].length, left = Math.round(g.px - w / 2), base = Math.round(g.py) - 1 - lift, c = g.pc + (ghost ? 40 : 0.06), L = g.sunView;
  for (let j = 0; j < rows.length; j++) {
    const up = rows.length - 1 - j;
    for (let i = 0; i < w; i++) {
      const color = colors[rows[j][i]];
      if (!color) continue;
      if (ghost) { if ((i + j) & 1) g.put(left + i, base - up, c, RAMP.white, 0.5, 0); continue; }
      const sx = flip ? w - 1 - i : i, a = (sx + 0.5) / w * 2 - 1; // zur Seite hin gewölbt
      const lit = Math.max(0, a * 0.75 * L[0] + 0.35 * L[1] + Math.sqrt(Math.max(0.1, 0.85 - a * a * 0.56)) * L[2]);
      g.put(left + sx, base - up, c + up * 0.0255, color[0], color[1], lit);
    }
  }
}
