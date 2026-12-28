// Spuren im Schnee. Nur fürs Auge: Jeder sieht die Spuren, die entstanden sind, seit er zuschaut.
import { RAMP } from './palette.js';
import { noise, smoothstep } from './noise.js';

const STRIDE = 0.42, FOOT = 0.11; // Kacheln je Schritt, Abstand der Füße von der Mitte
const LAST = 150, MOST = 6000; // so viele Sekunden hält ein Abdruck bei klarem Himmel, so viele gibt es höchstens
const REACH = 32; // weiter weg von der Bildmitte hinterlässt niemand Spuren

/** Ab welcher Schneedecke liegt hier Schnee? Gleiche Formel wie snowy() in shaders.js; Infinity: hier nie. */
export function cover(land, x, y) {
  if (land.inland(x, y) < 0 || land.water(x, y) < 0.3) return Infinity;
  const path = land.path(x, y), lay = path < 0 ? 0.44 + 0.4 * smoothstep(-0.4, 0, path) : 1;
  return (0.08 + noise(x * 0.8, y * 0.8) * 0.55 + noise(x * 3.1 + 7, y * 3.1 + 7) * 0.27) / lay;
}

export function tracks() {
  let prints = [], next = 0, clock = 0, walkers = new Map(); // Figur -> {x, y, gone, side}
  return {
    get count() { return prints.length; },
    clear() { prints = []; next = 0; walkers = new Map(); },
    /** walkers sind alle, die gerade draußen sichtbar sind; eye ist die Bildmitte. */
    step(dt, figures, { snow, rain, land, map, eye }) {
      if (snow < 0.08) { if (prints.length || walkers.size) this.clear(); return; }
      clock += dt * (1 + rain * 5); // fallender Schnee deckt sie schneller zu
      for (const o of figures) {
        const w = walkers.get(o), dx = w ? o.x - w.x : 0, dy = w ? o.y - w.y : 0, far = Math.hypot(dx, dy);
        if (o.ride || o.place?.inside && !o.busy || Math.hypot(o.x - eye[0], o.y - eye[1]) > REACH) { walkers.delete(o); continue; }
        if (!w || far > 1.5) { walkers.set(o, { x: o.x, y: o.y, gone: 0, side: 1 }); continue; } // neu hier oder gesprungen
        if (far < 0.004) continue;
        w.x = o.x; w.y = o.y; w.gone += far;
        const stride = o.small ? 0.24 : STRIDE, foot = o.small ? 0.06 : FOOT;
        if (w.gone < stride) continue;
        w.gone %= stride; w.side = -w.side;
        const x = o.x - dy / far * foot * w.side, y = o.y + dx / far * foot * w.side;
        if (map.roomAt(x, y) || map.height(x, y) > land.height(x, y) + 0.02) continue; // Haus, Brücke, Steg
        const from = cover(land, x, y);
        if (from > 1) continue;
        prints[next] = { x, y, z: land.height(x, y) + 0.02, born: clock, from, small: !!o.small, along: [dx / far * 0.05, dy / far * 0.05] };
        next = (next + 1) % MOST;
      }
    },
    draw(g, snow) {
      const lit = g.sun[2];
      for (const p of prints) {
        const age = (clock - p.born) / LAST;
        if (age >= 1 || snow <= p.from) continue;
        g.project(p.x, p.y, p.z);
        const x = Math.round(g.px), y = Math.round(g.py), c = g.pc + 0.14, deep = (1 - age) * 0.32; // wird immer flacher
        if (x < 0 || y < 0 || x > g.w || y > g.h) continue;
        g.project(p.x + p.along[0], p.y + p.along[1], p.z);
        const i = Math.sign(Math.round(g.px * 2) - x * 2), j = Math.sign(Math.round(g.py * 2) - y * 2);
        const a = i || (j ? 0 : 1), b = a ? 0 : j, sole = (m, n) => g.put(x + m, y + n, c, RAMP.snow, 0.27 - deep, lit * (0.4 + age * 0.6));
        sole(0, 0);
        if (p.small) continue; // Pfoten
        sole(1, 0); sole(0, -1); sole(1, -1); sole(a > 0 ? 2 : a, b > 0 ? 1 : b < 0 ? -2 : 0); // Ballen und Spitze in Laufrichtung
        if (age < 0.6) for (const m of [0, 1]) g.put(x + m, y + (b > 0 ? 2 : 1), c, RAMP.snow, 0.5, lit); // aufgeworfener Rand
      }
    },
  };
}
