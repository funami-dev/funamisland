// Wie Maschinen fahren: lenken, Hindernissen ausweichen, Zielen folgen und eine Bahn auf dem Feld ziehen. Ohne Bild.
import { atan2, cos, hypot, sin } from './exact.js';
import { cellAt, COLS, fieldBox, FIELDS, full as spent, gear, MACHINES, ready, ROWS, SLOW, under } from './estate.js';

const TURN = 2.6, PUSH = 6, BRAKE = 11; // Lenken in Bogenmaß je Sekunde, Anfahren und Bremsen in Kacheln je Sekunde²
const PERSON = 0.32;
const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

/** Wie tief steckt Maschine n bei (x, y, a) in Hindernissen? others: [{x, y, r}] sind Figuren und andere Maschinen. */
export function jam(n, x, y, a, map, others = []) {
  const c = cos(a), s = sin(a);
  let sum = 0;
  for (const [off, r] of MACHINES[n].circles) {
    const px = x + c * off, py = y + s * off;
    sum += Math.max(0, r - map.clear(px, py));
    for (const o of others) sum += Math.max(0, r + o.r - hypot(o.x - px, o.y - py));
  }
  return sum;
}
/** Umriss einer Maschine als Hindernis für andere. */
export const outline = (n, { x, y, a }) => MACHINES[n].circles.map(([off, r]) => ({ x: x + cos(a) * off, y: y + sin(a) * off, r }));
export const person = (o) => ({ x: o.x, y: o.y, r: PERSON });

/** Merkt sich die Stellung. War die Maschine hier schon einmal, fällt die Schleife dazwischen weg. */
function note(m) {
  const a = wrap(m.a), i = m.trail.findIndex((p) => Math.abs(p[0] - m.x) < 0.04 && Math.abs(p[1] - m.y) < 0.04 && Math.abs(wrap(p[2] - a)) < 0.06);
  if (i >= 0 && i < m.trail.length - 3) m.trail.length = i + 1;
  m.trail.push([m.x, m.y, a]);
  if (m.trail.length > 1200) m.trail.splice(0, 300);
}

/**
 * Setzt auf der eigenen Spur zurück. Wo die Maschine hineinkam, kommt sie so auch wieder heraus:
 * Die Spur besteht nur aus Stellungen, in denen sie frei stand.
 */
function withdraw(m, dt, map, others) {
  const from = [m.x, m.y];
  m.v = -1.5; m.stuck = 0; m.slack = (m.slack ?? 0) + 1.5 * dt;
  while (m.trail.length) {
    const [x, y, a] = m.trail.at(-1), far = Math.max(hypot(x - m.x, y - m.y), Math.abs(wrap(a - m.a)) * 0.7);
    if (far > m.slack) break;
    if (jam(m.n, x, y, a, map, others) > Math.max(1e-6, jam(m.n, m.x, m.y, m.a, map, others))) { m.trail.length = 0; break; } // da steht inzwischen etwas
    m.trail.pop(); m.slack -= far;
    [m.x, m.y, m.a] = [x, y, a];
  }
  if (!m.trail.length || hypot(m.x - m.retreat.x, m.y - m.retreat.y) > m.retreat.far) { m.retreat = null; m.v = m.slack = 0; m.lost = true; }
  return hypot(m.x - from[0], m.y - from[1]);
}

/**
 * Bewegt eine Maschine. m: {n, x, y, a, v}, want: {dir: [dx, dy], pace: 0 bis 1, back} oder null.
 * top: Höchsttempo. Setzt m.stuck, solange es nicht weitergeht.
 */
export function roll(m, want, dt, top, map, others) {
  const end = m.trail?.at(-1);
  if (!end || hypot(end[0] - m.x, end[1] - m.y) > 0.5) { m.trail = []; m.retreat = null; } // neu oder versetzt worden
  if (m.retreat) { if (want) return withdraw(m, dt, map, others); m.retreat = null; m.v = 0; }
  const goal = want ? atan2(want.dir[1], want.dir[0]) : m.a, off = want ? wrap(goal - m.a) : 0, bend = Math.abs(off);
  // Je enger die Kurve, desto langsamer
  const wish = !want ? 0 : want.back ? -1.3 * want.pace : top * want.pace * (bend > 1.2 ? 0.16 : 1 - 0.7 * bend);
  m.v += Math.max(-BRAKE * dt, Math.min((Math.abs(wish) < Math.abs(m.v) ? BRAKE : PUSH) * dt, wish - m.v));
  if (!want && Math.abs(m.v) < 0.05) m.v = 0;
  const from = [m.x, m.y, m.a];
  let left = dt;
  while (left > 1e-6) {
    const t = Math.min(left, 0.05 / Math.max(1, Math.abs(m.v)));
    left -= t;
    const turn = want ? Math.max(-TURN * t, Math.min(TURN * t, wrap(goal - m.a))) : 0, deep = jam(m.n, m.x, m.y, m.a, map, others);
    const tries = [[m.v, turn], [m.v, turn * 0.4], ...(want && !want.back ? [[0, turn], [-0.9, turn], [-0.9, 0], [-0.9, -turn], [m.v, -turn], [0.7, 0]] : [[m.v, 0]])];
    const go = tries.find(([v, w]) => {
      if (!v && !w) return false;
      const a = m.a + w, x = m.x + cos(a) * v * t, y = m.y + sin(a) * v * t, now = jam(m.n, x, y, a, map, others);
      if (now > 1e-6 && now >= deep - 1e-6) return false; // nur heraus, nie tiefer hinein
      m.x = x; m.y = y; m.a = a;
      return true;
    });
    if (!go) { m.v = 0; break; }
    const last = m.trail.at(-1);
    if (!last || hypot(m.x - last[0], m.y - last[1]) > 0.03 || Math.abs(wrap(m.a - last[2])) > 0.03) note(m);
    if (go[0] !== m.v) m.v = Math.max(-0.9, Math.min(go[0], m.v));
  }
  m.a = wrap(m.a);
  const moved = hypot(m.x - from[0], m.y - from[1]);
  // Eine gute Sekunde lang weder vom Fleck gekommen noch gedreht: auf der eigenen Spur zurück
  const w = m.wedge;
  if (!want || !w || hypot(m.x - w.x, m.y - w.y) > 0.3 || Math.abs(wrap(m.a - w.a)) > 0.35) m.wedge = { x: m.x, y: m.y, a: m.a, t: 0 };
  else if ((w.t += dt) > 1.2) {
    // Auf einem gesuchten Weg geht es an derselben Stelle jedes Mal ein Stück weiter zurück
    m.tries = m.sore && hypot(m.x - m.sore[0], m.y - m.sore[1]) < 6 ? m.tries + 1 : 1; m.sore = [m.x, m.y];
    m.retreat = { x: m.x, y: m.y, far: 2.2 * (want.route ? Math.min(4, m.tries) : 1) }; m.wedge = null; m.slack = 0;
  }
  m.stuck = want && (want.pace > 0) && moved < 0.15 * dt && Math.abs(wrap(m.a - from[2])) < 0.2 * dt ? (m.stuck ?? 0) + dt : 0;
  return moved;
}

/** So weit ist es noch entlang der Punkte in path. */
export const remains = (m, path) => path.reduce(([sum, x, y], [u, v]) => [sum + hypot(u - x, v - y), u, v], [0, m.x, m.y])[0];
/** Lenkt entlang der Punkte in path. Liefert want für roll(), null am Ziel. again() sucht den Weg neu, nachdem die Maschine zurückgesetzt hat. */
export function chase(m, path, again = null) {
  if (m.lost && !m.retreat) { m.lost = false; const next = again?.(); if (next?.length) path.splice(0, path.length, ...next); }
  while (path.length) {
    const [x, y] = path[0], d = hypot(x - m.x, y - m.y), last = path.length === 1;
    if (d < (last ? 0.3 : 0.9)) { path.shift(); continue; }
    return { route: true, dir: [x - m.x, y - m.y], pace: last ? Math.max(0.25, Math.min(1, d / 1.6)) : 1 };
  }
  return null;
}

// --- Bahn fahren ---

/** Mitten der Bahnen eines Felds ab Mitte des Guts. */
export const lanes = (f, width) => { const b = fieldBox(f), n = Math.ceil(COLS / width); return Array.from({ length: n }, (_, i) => b.x - COLS / 2 + (i + 0.5) * (COLS / n)); };
/** Wie viele Zellen sind in Bahn x des Felds f noch zu tun? Mit way nur die, die von y aus in dieser Richtung liegen. */
function todo(gut, f, x, tool, now, epoch, y = 0, way = 0) {
  let n = 0;
  for (let i = f * COLS * ROWS; i < (f + 1) * COLS * ROWS; i++) if (Math.abs(cellAt(i)[0] - x) < tool.width / 2 && (cellAt(i)[1] - y) * way >= 0 && ready(gut, i, tool.k, now, epoch)) n++;
  return n;
}
/**
 * Sucht die nächste Bahn für Maschine m {n, x, y, a} (Stelle ab Mitte des Guts). Liefert {f, x, way: 1 | -1, from, to} oder null.
 * except: diese Bahn nicht {f, x}; shut(x, y): Steht dort etwas im Weg? Dann beginnt die Bahn am anderen Ende oder fällt aus.
 */
export function nextLane(gut, m, now, epoch, except = null, shut = () => false) {
  const tool = gear(gut.machines[m.n], m.n);
  if (!tool?.width) return null;
  let best = null;
  for (let f = 0; f < FIELDS; f++) {
    const b = fieldBox(f), top = b.y - ROWS / 2, end = b.y + ROWS / 2;
    for (const x of lanes(f, tool.width)) {
      if (except && except.f === f && except.x === x) continue;
      if (shut(x, NaN)) continue; // die ganze Bahn
      const side = Math.abs(x - m.x), inner = m.y > top + 1 && m.y < end - 1 && side < 1, ahead = sin(m.a) < 0 ? -1 : 1;
      const d = side + (Math.abs(m.x - b.x) > COLS / 2 + 1 ? 12 : 0);
      if ((best && d >= best.d) || !todo(gut, f, x, tool, now, epoch)) continue;
      const within = inner && todo(gut, f, x, tool, now, epoch, m.y + ahead * tool.off, ahead) > 0; // sonst liegt der Rest hinter einem
      const start = (w) => (w > 0 ? top : end) - w * (tool.off > 0 ? tool.off - 0.9 : 0.3);
      const first = within ? ahead : m.y < b.y ? 1 : -1, way = within || !shut(x, start(first)) ? first : -first;
      if (way !== first && shut(x, start(way))) continue;
      // Die Mitte der Maschine steht am Anfang so, dass das Gerät gerade vor dem Feld ist, und am Ende so, dass es die letzte Zelle hatte
      const far = way > 0 ? end : top;
      best = { d, f, x, way, from: start(way), to: far - way * (tool.off - 0.35), within };
    }
  }
  return best;
}
/** Zieht eine Bahn: erst an den Anfang, dort ausrichten, dann gerade durch, danach vor die nächste. Ein Aufruf von step() je Bild liefert want oder null, wenn alles getan ist. route(to) sucht den Weg zu einer fernen Bahn. */
export function row(gut, m, at, clock, epoch, route = () => [], shut) {
  let lane = nextLane(gut, { ...m, x: m.x - at.x, y: m.y - at.y }, clock(), epoch, null, shut), phase = lane?.within ? 'zieht' : 'hin', turned = false, path = null;
  return {
    get lane() { return lane; },
    get phase() { return phase; },
    /** Wohin es gerade geht, in der Welt. */
    get left() { return path?.length && phase === 'hin' ? remains(m, path) : null; },
    get goal() { return lane && [at.x + lane.x, at.y + (phase === 'zieht' ? lane.to : lane.from)]; },
    step() {
      if (!lane) return null;
      const x = m.x - at.x, y = m.y - at.y, { way } = lane;
      if (phase === 'hin') {
        const dx = lane.x - x, dy = lane.from - y, d = hypot(dx, dy);
        path ??= d > 5 ? route([at.x + lane.x, at.y + lane.from]) : [];
        if (path.length && d > 2.5) { const want = chase(m, path, () => route([at.x + lane.x, at.y + lane.from])); if (want) return want; }
        if (d < 0.22 || (Math.abs(dx) < 0.2 && dy * way > 0 && dy * way < 1)) phase = 'stellt';
        // ist das Ziel gleich hinter einem, setzt man zurück statt zu wenden
        else if (d < 4.5 && Math.abs(dx) < 0.5 && dy * way < 0 && sin(m.a) * way > 0.8) return { dir: [-dx * 0.6, way * d], pace: Math.min(1, d / 0.8 + 0.2), back: true };
        else return { dir: [dx, dy], pace: Math.max(0.3, Math.min(1, d / 2)) };
      }
      if (phase === 'stellt') {
        if (Math.abs(wrap(atan2(way, 0) - m.a)) > 0.12) return { dir: [0, way], pace: 0 };
        if (turned) return lane = null;
        phase = 'zieht';
      }
      if ((lane.to - y) * way > 0) return { dir: [(lane.x - x) * 1.1, way * 1.4], pace: 1 };
      // Ende der Bahn: schon einmal vor die nächste stellen
      lane = nextLane(gut, { ...m, x, y }, clock(), epoch, lane, shut); phase = 'hin'; turned = true; path = null;
      return lane ? this.step() : null;
    },
  };
}
/** Höchsttempo gerade und die Zellen, die das Gerät eben überfährt. */
export function touch(gut, m, at, now, epoch) {
  const own = gut.machines[m.n], tool = gear(own, m.n), top = MACHINES[m.n].top;
  if (!tool?.width) return { top, cells: [], down: false };
  const cells = m.v > 0.2 || m.v === 0 ? under(m.x - at.x, m.y - at.y, cos(m.a), sin(m.a), tool).filter((i) => ready(gut, i, tool.k, now, epoch)) : [];
  const full = spent(gut, m.n);
  const ahead = cells.length || under(m.x - at.x + cos(m.a) * 0.8, m.y - at.y + sin(m.a) * 0.8, cos(m.a), sin(m.a), tool).some((i) => ready(gut, i, tool.k, now, epoch));
  return { top: ahead && !full ? SLOW : top, cells: m.v > 0.2 && !full ? cells : [], down: !!ahead && !full, full: full && cells.length > 0 };
}
