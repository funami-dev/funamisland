// Ausruhen: Bänke in der Landschaft, alle Sitz- und Liegeplätze der Insel und das Angeln.
import { RAMP } from '../palette.js';
import { hash } from '../noise.js';
import { box, DIRS, frame } from '../kit.js';
import { sprite } from '../sprite.js';
import { SEA, WATER_DEPTH } from '../terrain.js';
import { hypot } from '../exact.js';

/** Holzbank mit Lehne für zwei. out ist die Blickrichtung. */
export function bench({ x = 0, y = 0, out = [0, 1] } = {}) {
  const f = frame(x, y, out), plank = (U, V, c) => { c.ramp = RAMP.bark; c.amb = U % 9 === 0 ? 0.2 : 0.36; };
  return {
    x, y, out, r: 0.9, h: 0.7, kind: 'bench',
    build(b) {
      for (const s of [-0.62, 0.5]) box(b, f, [s, -0.18, 0], [0.12, 0.36, 0.18], [RAMP.stone, 0.26]);
      box(b, f, [-0.72, -0.2, 0.18], [1.44, 0.42, 0.06], plank, [RAMP.bark, 0.44]);
      for (const s of [-0.62, 0.54]) box(b, f, [s, -0.26, 0], [0.08, 0.07, 0.52], [RAMP.bark, 0.24]);
      box(b, f, [-0.72, -0.27, 0.36], [1.44, 0.06, 0.18], plank, [RAMP.bark, 0.42]);
    },
  };
}

/** Bänke dorthin, wo es etwas zu sehen gibt: an See, Fluss und Küste. r ist der Würfel der Welt. */
export function lookouts(r, land, objects, half, count = 9) {
  const list = [], solid = objects.filter((o) => !['grass', 'fireflies', 'ducks', 'gulls', 'lilies', 'villager', 'clockwork'].includes(o.kind));
  for (let tries = 0; list.length < count && tries < 24000; tries++) {
    const x = r.span(-half + 4, half - 4), y = r.span(-half + 4, half - 4), w = land.water(x, y), d = land.inland(x, y);
    const lake = w > 1 && w < 1.8 && d > 1.5, sea = d > 0.9 && d < 2 && w > 2;
    if (!(lake || sea) || land.path(x, y) < 0.9 || (lake && list.filter((o) => o.lake).length >= count / 2)) continue;
    const far = lake ? land.water : land.coast;
    const out = Object.values(DIRS).reduce((a, b) => (far(x + b[0] * 1.5, y + b[1] * 1.5) < far(x + a[0] * 1.5, y + a[1] * 1.5) ? b : a));
    if (far(x, y) - far(x + out[0] * 1.5, y + out[1] * 1.5) < 1.1) continue; // steht schräg zum Ufer
    if (solid.some((o) => hypot(o.x - x, o.y - y) < o.r + (o.kind === 'tree' ? 2.6 : 0.9)) || list.some((o) => hypot(o.x - x, o.y - y) < 14)) continue;
    list.push(Object.assign(bench({ x, y, out }), { lake }));
  }
  return list;
}

const OWN = 1000, PER = 50; // Nummern in den Häusern von Spielern
/**
 * Alle Plätze für Spielfiguren. no ist ihre Nummer, die überall dasselbe meint: Räumt jemand sein Haus um, ändern sich nur die Nummern darin.
 * @returns {{act: 'sit'|'sleep', x, y, z, face, room, no}[]}  z: Höhe über dem Boden
 */
export function places(objects) {
  const list = [], add = (f, p, face, more) => { const [x, y] = f.at([...p, 0]); list.push({ act: 'sit', x, y, z: 0.1, face: f.dir([...face, 0]).slice(0, 2), room: null, ...more }); };
  let common = 0, home = 0;
  for (const o of objects) {
    const from = list.length;
    if (o.kind === 'bench') for (const s of [-0.34, 0.34]) add(frame(o.x, o.y, o.out), [s, 0], [0, 1]);
    else if (o.kind === 'table') for (const t of [-0.45, 0.45]) for (const s of [-0.35, 0.35]) add(frame(o.x, o.y, o.out), [s, t], [0, -Math.sign(t)]);
    else if (o.type === 'ruin') for (const s of o.seats) list.push({ act: 'sit', x: s.way.at(-1)[0], y: s.way.at(-1)[1], z: 0.1, face: s.face, room: null });
    else if (o.room) for (const s of o.room.spots) if (!s.host && (s.bed || s.act === 'sit')) add(frame(...o.door, o.out), s.at, s.face, { room: o.room, ...(s.bed ? { act: 'sleep', z: 0.3 } : {}) });
    const base = o.type === 'home' ? OWN + PER * home++ : null;
    for (let i = from; i < list.length; i++) list[i].no = base === null ? common++ : base + i - from;
  }
  return list;
}

const HIGH = 1.7; // von höher aus reicht die Schnur nicht
/** Wo landet der Schwimmer, wenn man bei (x, y) in Richtung (tx, ty) auswirft? null: dort ist kein Wasser. */
export function cast(land, map, x, y, tx, ty) {
  const dx = tx - x, dy = ty - y, far = hypot(dx, dy);
  if (far < 0.3 || map.roomAt(x, y)) return null;
  const at = (s) => [x + dx / far * s, y + dy / far * s];
  const wet = (s) => { const [px, py] = at(s), sea = land.coast(px, py) < -0.5, lake = !sea && land.coast(px, py) > 0.5 && land.water(px, py) < -0.4; return (sea || lake) && map.height(px, py) <= land.height(px, py) + 0.02 ? (sea ? -SEA + 0.12 : -WATER_DEPTH) : null; };
  for (let s = 0.7; s < 3.2; s += 0.2) if (wet(s) !== null) {
    const reach = Math.max(s, Math.min(far, 3.4)), end = wet(reach) !== null ? reach : wet(s + 0.5) !== null ? s + 0.5 : s, z = wet(end);
    if (map.height(x, y) - z > HIGH) return null;
    const [px, py] = at(end);
    return { act: 'fish', x: px, y: py, z, face: [dx / far, dy / far] };
  }
  return null;
}

const ROUND = 26; // Sekunden von Biss zu Biss
/** Was tut der Fisch? tug 0 bis 1: zieht am Schwimmer; fish: die Figur hält ihn kurz hoch, bevor sie ihn freilässt. */
export function bite({ x, y }, time) {
  const own = hash(Math.round(x * 10), Math.round(y * 10)) * ROUND, t = (time + own) % ROUND, turn = Math.floor((time + own) / ROUND);
  return { tug: t > 21 && t < 23 ? 1 : 0, fish: t >= 23, kind: Math.floor(hash(turn, Math.round(own * 9)) * 3), away: t - 23 };
}

const FISH = [['..FFFF..F', '.FFFFFFFF', 'FeFFfffFF', '.ffffff.F'], ['.FFF.F', 'FeFFFF', '.fff.f'], ['..FFFFFFF.F', 'FeFFFFFFFFF', '.fffffff..F']];
const SCALES = [[RAMP.glass, 0.5], [RAMP.timber, 0.5], [RAMP.stone, 0.5]];
/** Rute, Schnur und Schwimmer einer Figur an der Stelle at. */
export function tackle(g, at, pose, time) {
  const { tug, fish, kind, away } = bite(pose, time), [fx, fy] = pose.face, lift = fish ? 0.35 : tug ? 0.12 : 0;
  const hand = [at[0] + fx * 0.2, at[1] + fy * 0.2, at[2] + 0.42], tip = [at[0] + fx * 0.95, at[1] + fy * 0.95, at[2] + 1.05 + lift];
  const bob = tug ? -0.07 + Math.sin(time * 17) * 0.04 : Math.sin(time * 2.1 + pose.x) * 0.025;
  const end = fish ? [at[0] + fx * 0.6, at[1] + fy * 0.6, at[2] + 0.62] : [pose.x, pose.y, pose.z + bob];
  const line = (a, b, sag, color, level) => {
    g.project(...a); const x0 = g.px, y0 = g.py; g.project(...b);
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(g.px - x0), Math.abs(g.py - y0))));
    for (let i = 0; i <= n; i++) { const k = i / n; g.project(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k - sag * 4 * k * (1 - k)); g.put(Math.round(g.px), Math.round(g.py), g.pc + 0.1, color, level, 0.4); }
  };
  line(hand, tip, -0.05, RAMP.bark, 0.36);
  line(tip, end, tug || fish ? 0 : 0.16, RAMP.white, 0.4);
  if (fish) {
    const wiggle = Math.floor(time * 7) & 1;
    sprite(g, [end[0], end[1], end[2] - 0.2], FISH[kind], { F: SCALES[kind], f: [SCALES[kind][0], SCALES[kind][1] - 0.18], e: [RAMP.bark, 0] }, !!wiggle && away < 2, wiggle);
  } else for (const [z, ramp] of [[0.1, RAMP.tile], [0.05, RAMP.tile], [0, RAMP.white]]) { g.project(end[0], end[1], end[2] + z); for (const d of [0, 1]) g.put(Math.round(g.px) + d, Math.round(g.py), g.pc + 0.05, ramp, 0.42, 0.5); }
  if (tug) for (let i = 0; i < 10; i++) { const a = i * 0.63, r = 0.14 + (time * 1.6 % 1) * 0.3; g.project(pose.x + Math.cos(a) * r, pose.y + Math.sin(a) * r, pose.z + 0.01); g.put(Math.round(g.px), Math.round(g.py), g.pc, RAMP.white, 0.45, 0.4); }
}
