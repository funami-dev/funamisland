// Spuren im Schnee. Nur fürs Auge. Von Leuten sieht jeder die Spuren, die entstanden sind, seit er zuschaut.
// Die Wege wilder Tiere folgen aus der Uhr der Insel, deshalb liegen ihre Fährten schon da und sind für alle gleich.
import { RAMP } from './palette.js';
import { noise, smoothstep } from './noise.js';

const STRIDE = 0.42, FOOT = 0.11; // Kacheln je Schritt, Abstand der Füße von der Mitte
const LAST = 150, MOST = 6000; // so viele Sekunden hält ein Abdruck bei klarem Himmel, so viele gibt es höchstens
const WILD = 360; // Fährten wilder Tiere halten länger, damit man ihnen folgen kann
const REACH = 32; // weiter weg von der Bildmitte hinterlässt niemand Spuren

/** Ab welcher Schneedecke liegt hier Schnee? Gleiche Formel wie snowy() in shaders.js; Infinity: hier nie. */
export function cover(land, x, y) {
  if (land.inland(x, y) < 0 || land.water(x, y) < 0.3) return Infinity;
  const path = land.path(x, y), lay = path < 0 ? 0.44 + 0.4 * smoothstep(-0.4, 0, path) : 1;
  return (0.08 + noise(x * 0.8, y * 0.8) * 0.55 + noise(x * 3.1 + 7, y * 3.1 + 7) * 0.27) / lay;
}

/** Formen der Fährten in Bildpunkten: [zur Seite, voraus]. */
const SHAPES = {
  dot: [[0, 0]], hop: [[0, 0]], bird: [[0, 0], [-1, 1], [1, 1]], hoof: [[0, 0], [0, 1]],
  trotter: [[0, 0], [1, 0], [0, 1], [1, 1], [-1, -1], [2, -1]], // vorn die Schalen, hinten die Afterklauen
  paw: [[0, 0], [1, 0], [-1, 1], [2, 1], [0, 2], [1, 2]], // Ballen und vier Zehen
};

export function tracks() {
  const fallen = [0]; // je Sekunde: wie viel Schnee seit Beginn zusätzlich zugedeckt hat
  let watch = 0, marks = []; // marks: gerade gezeichnete Fährten, für das Kärtchen
  let prints = [], next = 0, clock = 0, walkers = new Map(); // Figur -> {x, y, gone, side}
  return {
    get count() { return prints.length; },
    clear() { prints = []; next = 0; walkers = new Map(); marks = []; },
    /** walkers sind alle, die gerade draußen sichtbar sind; eye ist die Bildmitte. */
    step(dt, figures, { snow, rain, land, map, eye }) {
      if (snow < 0.08) { if (prints.length || walkers.size || marks.length) this.clear(); return; }
      clock += dt * (1 + rain * 5); // fallender Schnee deckt sie schneller zu
      watch += dt;
      for (let s = fallen.length; s <= watch; s++) fallen[s] = clock - watch;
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
    /** Fährten der wilden Tiere, die im Bild sind. */
    beasts(g, snow, world, land, { sail, hour, season }) {
      const lit = g.sun[2], now = clock - watch;
      marks = [];
      for (const o of world) {
        if (o.kind !== 'wild' || !o.members || !g.sees(o)) continue;
        for (const { k, ago } of o.walks(sail, WILD)) o.members.forEach((_, i) => {
          if (!o.prints[i] || !o.out(i, ago, hour, season)) return;
          for (const p of o.footfalls(i, k)) {
            const old = ago - p.t;
            if (old < 0) break;
            if (old >= WILD) continue;
            p.from ??= cover(land, p.x, p.y);
            if (snow <= p.from) continue;
            const age = (old + now - (fallen[Math.max(0, Math.floor(watch - old))] ?? now)) / WILD;
            if (age >= 1) continue;
            g.project(p.x, p.y, 0.02);
            const x = Math.round(g.px), y = Math.round(g.py), c = g.pc + 0.14, deep = (1 - age) * 0.32;
            if (x < 2 || y < 2 || x > g.w - 2 || y > g.h - 2) continue;
            const shape = SHAPES[o.prints[i]];
            let a = 0, b = -1;
            if (shape.length > 1) { g.project(p.x + p.along[0], p.y + p.along[1], 0.02); const dx = g.px - x, dy = g.py - y; if (Math.abs(dx) > Math.abs(dy) * 1.3) { a = Math.sign(dx); b = 0; } else b = Math.sign(dy) || -1; }
            for (const [m, n] of shape) g.put(x - b * m + a * n, y + a * m + b * n, c, RAMP.snow, 0.27 - deep, lit * (0.4 + age * 0.6));
            marks.push({ x, y, c, name: o.names[i], p });
          }
        });
      }
    },
    /** Welche Fährte liegt an dieser Bildstelle? depth: Tiefe dessen, was sonst dort ist. */
    find(px, py, depth, margin = 2) {
      let best = null, near = 3 + margin;
      for (const m of marks) { const d = Math.hypot(m.x - px, m.y - py); if (d < near && m.c > depth - 0.8) { near = d; best = m; } }
      return best && { kind: 'track', x: best.p.x, y: best.p.y, name: best.name };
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
