// Wie Maschinen fahren: lenken, Hindernissen ausweichen, Zielen folgen und eine Bahn auf dem Feld ziehen. Ohne Bild.
import { atan2, cos, hypot, sin } from './exact.js';
import { cellAt, COLS, fieldBox, FIELDS, gear, MACHINES, ready, ROWS, SLOW, TANKFUL, load, under } from './estate.js';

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

/**
 * Bewegt eine Maschine. m: {n, x, y, a, v}, want: {dir: [dx, dy], pace: 0 bis 1, back} oder null.
 * top: Höchsttempo. Setzt m.stuck, solange es nicht weitergeht.
 */
export function roll(m, want, dt, top, map, others) {
  const goal = want ? atan2(want.dir[1], want.dir[0]) : m.a, off = want ? wrap(goal - m.a) : 0, bend = Math.abs(off);
  // Je enger die Kurve, desto langsamer
  const wish = !want ? 0 : want.back ? -1.3 * want.pace : top * want.pace * (bend > 1.2 ? 0.16 : 1 - 0.7 * bend);
  m.v += Math.max(-BRAKE * dt, Math.min((Math.abs(wish) < Math.abs(m.v) ? BRAKE : PUSH) * dt, wish - m.v));
  if (!want && Math.abs(m.v) < 0.05) m.v = 0;
  const from = [m.x, m.y, m.a];
  let left = dt;
  while (left > 1e-6) {
    const t = Math.min(left, 0.08 / Math.max(1, Math.abs(m.v)));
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
    if (go[0] !== m.v) m.v = Math.max(-0.9, Math.min(go[0], m.v));
  }
  m.a = wrap(m.a);
  const moved = hypot(m.x - from[0], m.y - from[1]);
  m.stuck = want && (want.pace > 0) && moved < 0.15 * dt && Math.abs(wrap(m.a - from[2])) < 0.2 * dt ? (m.stuck ?? 0) + dt : 0;
  return moved;
}

/** Lenkt entlang der Punkte in path. Liefert want für roll(), null am Ziel. */
export function chase(m, path) {
  while (path.length) {
    const [x, y] = path[0], d = hypot(x - m.x, y - m.y), last = path.length === 1;
    if (d < (last ? 0.3 : 0.9)) { path.shift(); continue; }
    return { dir: [x - m.x, y - m.y], pace: last ? Math.max(0.25, Math.min(1, d / 1.6)) : 1 };
  }
  return null;
}

// --- Bahn fahren ---

/** Mitten der Bahnen eines Felds ab Mitte des Guts. */
export const lanes = (f, width) => { const b = fieldBox(f), n = Math.ceil(COLS / width); return Array.from({ length: n }, (_, i) => b.x - COLS / 2 + (i + 0.5) * (COLS / n)); };
/** Wie viele Zellen sind in Bahn x des Felds f noch zu tun? */
function todo(gut, f, x, tool, now, epoch) {
  let n = 0;
  for (let i = f * COLS * ROWS; i < (f + 1) * COLS * ROWS; i++) if (Math.abs(cellAt(i)[0] - x) < tool.width / 2 && ready(gut, i, tool.k, now, epoch)) n++;
  return n;
}
/**
 * Sucht die nächste Bahn für Maschine m {n, x, y, a} (Stelle ab Mitte des Guts). Liefert {f, x, way: 1 | -1, from, to} oder null.
 * except: diese Bahn nicht {f, x}
 */
export function nextLane(gut, m, now, epoch, except = null) {
  const tool = gear(gut.machines[m.n], m.n);
  if (!tool) return null;
  let best = null;
  for (let f = 0; f < FIELDS; f++) {
    const b = fieldBox(f), top = b.y - ROWS / 2, end = b.y + ROWS / 2;
    for (const x of lanes(f, tool.width)) {
      if (except && except.f === f && except.x === x) continue;
      const side = Math.abs(x - m.x), within = m.y > top + 1 && m.y < end - 1 && side < 1;
      const d = side + (Math.abs(m.x - b.x) > COLS / 2 + 1 ? 12 : 0);
      if ((best && d >= best.d) || !todo(gut, f, x, tool, now, epoch)) continue;
      const way = within ? (sin(m.a) < 0 ? -1 : 1) : m.y < b.y ? 1 : -1;
      // Die Mitte der Maschine steht am Anfang so, dass das Gerät gerade vor dem Feld ist, und am Ende so, dass es die letzte Zelle hatte
      const edge = way > 0 ? top : end, far = way > 0 ? end : top, lead = tool.off > 0 ? 0.9 : 0.9 + Math.min(0, tool.off + 0.9);
      best = { d, f, x, way, from: edge - way * (tool.off > 0 ? tool.off - 0.9 : Math.max(lead, 0.3)), to: far - way * (tool.off - 0.35), within };
    }
  }
  return best;
}
/** Zieht eine Bahn: erst an den Anfang, dort ausrichten, dann gerade durch, danach vor die nächste. Ein Aufruf von step() je Bild liefert want oder null, wenn alles getan ist. */
export function row(gut, m, at, clock, epoch) {
  let lane = nextLane(gut, { ...m, x: m.x - at.x, y: m.y - at.y }, clock(), epoch), phase = lane?.within ? 'zieht' : 'hin', turned = false;
  return {
    get lane() { return lane; },
    get phase() { return phase; },
    step() {
      if (!lane) return null;
      const x = m.x - at.x, y = m.y - at.y, { way } = lane;
      if (phase === 'hin') {
        const dx = lane.x - x, dy = lane.from - y, d = hypot(dx, dy);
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
      lane = nextLane(gut, { ...m, x, y }, clock(), epoch, lane); phase = 'hin'; turned = true;
      return lane ? this.step() : null;
    },
  };
}
/** Höchsttempo gerade und die Zellen, die das Gerät eben überfährt. */
export function touch(gut, m, at, now, epoch) {
  const own = gut.machines[m.n], tool = gear(own, m.n), top = MACHINES[m.n].top;
  if (!tool) return { top, cells: [], down: false };
  const cells = m.v > 0.2 || m.v === 0 ? under(m.x - at.x, m.y - at.y, cos(m.a), sin(m.a), tool).filter((i) => ready(gut, i, tool.k, now, epoch)) : [];
  const full = tool.k === 'reap' && load(own) >= TANKFUL;
  const ahead = cells.length || under(m.x - at.x + cos(m.a) * 0.8, m.y - at.y + sin(m.a) * 0.8, cos(m.a), sin(m.a), tool).some((i) => ready(gut, i, tool.k, now, epoch));
  return { top: ahead && !full ? SLOW : top, cells: m.v > 0.2 && !full ? cells : [], down: !!ahead && !full, full: full && cells.length > 0 };
}
