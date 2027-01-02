// Das Gut: Lageplan, Felder aus Zellen, Maschinen und Silo. Nur Regeln, kein Bild: Spiel und Server rechnen damit dasselbe.
// Zeiten sind Millisekunden. Wie weit eine Zelle gewachsen ist, rechnet jeder selbst aus dem Zeitpunkt der Saat aus.
import { hypot } from './exact.js';

export const W = 40, D = 30; // Kacheln, die Mitte ist (x, y) des Guts
export const FIELDS = 3, COLS = 12, ROWS = 18, CELLS = FIELDS * COLS * ROWS;
const LEFT = [-19, -6, 7], TOP = -6.5; // Ecken der Felder ab Mitte
export const BAYS = 6, BAY = 3.6, HALL = { x: -19.6, y: -12.8, d: 4 }; // Maschinenhalle: linke Ecke, Mitte und Tiefe
export const bayAt = (i) => HALL.x + (i + 0.5) * BAY;
export const SILO = { x: 8, y: -12.2 }, TANK = { x: 13, y: -12.4 }, DUNG = { x: 17, y: -12.5 };
const DROP = [8, -9]; // hier lädt man ab
/** Wo ein Weg anschließen kann: im Osten, Westen oder zwischen Halle und Silo. */
export const GATES = [[20, -8.6, 1, 0], [-20, -8.6, -1, 0], [4.4, -15, 0, -1]];

// --- Felder ---

/** Was man säen kann. Neue hinten anfügen, ihre Nummer wird gespeichert. */
export const CROPS = [{ name: 'Weizen', k: 'wheat' }, { name: 'Raps', k: 'rape' }, { name: 'Mais', k: 'corn' }, { name: 'Kartoffeln', k: 'potato' }];
export const STUBBLE = 0, TILLED = 1, SOWN = 2; // Zustand einer Zelle, ab SOWN kommt die Sorte dazu
const HOUR = 20000, GROW = 48; // Millisekunden je Spielstunde; Stunden bis zur Reife, zwei Spieltage

/** Mitte einer Zelle, ab Mitte des Guts. */
export const cellAt = (i) => { const n = i % (COLS * ROWS); return [LEFT[(i - n) / (COLS * ROWS)] + n % COLS + 0.5, TOP + Math.floor(n / COLS) + 0.5]; };
export const fieldBox = (f) => ({ x: LEFT[f] + COLS / 2, y: TOP + ROWS / 2, w: COLS, d: ROWS });
/** Nummer der Zelle unter einer Stelle, sonst -1. */
export function cellUnder(x, y) {
  const r = Math.floor(y - TOP), f = LEFT.findIndex((l) => x >= l && x < l + COLS);
  return f < 0 || r < 0 || r >= ROWS ? -1 : (f * ROWS + r) * COLS + Math.floor(x - LEFT[f]);
}

/** Stunden, in denen etwas wachsen konnte. Auf gemeinsamen Inseln (epoch) ruht es im Winter, dem dritten Viertel des Jahrs. */
export function warm(ms, epoch) {
  if (epoch === undefined) return ms / HOUR;
  const h = 12 + (ms - epoch) / HOUR, year = Math.floor(h / 192), rest = h - year * 192;
  return year * 144 + Math.min(rest, 96) + Math.max(0, rest - 144);
}
/** Wie weit ist eine Zelle, 0 bis 1? */
export const growth = (gut, i, now, epoch) => (gut.cells[i] < SOWN ? 0 : Math.max(0, Math.min(1, (warm(now, epoch) - warm(gut.sown[i], epoch)) / GROW)));
/** Sichtbare Stufe: 0 Keimlinge, 1 und 2 wachsend, 3 reif. */
export const stage = (g) => (g >= 1 ? 3 : Math.floor(g * 3));

// --- Maschinen ---

/** Abstände nach vorn (along) ab Mitte der Maschine. circles: Umriss aus Kreisen [vorn, Radius]. */
export const MACHINES = [
  { name: 'Traktor', k: 'tractor', bay: 1, y: -12.6, top: 5, seats: [[-0.24, -0.42, 0.68], [0.3, -0.42, 0.68]], circles: [[-0.35, 0.75], [0.6, 0.6]], need: 1 },
  { name: 'Mähdrescher', k: 'combine', bay: 0, y: -12.5, top: 3.6, seats: [[-0.24, 0.72, 0.98], [0.3, 0.72, 0.98]], circles: [[-1.1, 0.85], [0.2, 0.95], [1.65, 1.15]], need: 1.35, tool: { k: 'reap', width: 3, off: 1.75 } },
];
export const TRACTOR = 0, COMBINE = 1;
/** Geräte für den Traktor, 0 heißt keins. */
export const TOOLS = [null,
  { name: 'Pflug', k: 'plough', bay: 2, width: 2, off: -1.55 },
  { name: 'Sämaschine', k: 'drill', bay: 3, width: 3, off: -1.5 },
];
export const SLOW = 2.5; // mit Gerät im Boden
export const TANKFUL = 240; // Zellen, die in den Korntank passen
export const REACH = 2; // so nah am Umriss steigt man ein

export const gear = (m, i) => MACHINES[i].tool ?? TOOLS[m.tool];
/** Stellplatz in der Halle, ab Mitte des Guts. */
export const berth = (i) => [bayAt(MACHINES[i].bay), MACHINES[i].y];
/** Standort in der Welt. Ohne Stelle steht die Maschine in der Halle, mit der Front nach Süden. */
export function spot(m, i, at) {
  if (m.x !== null) return { x: m.x, y: m.y, a: m.a };
  const [x, y] = berth(i);
  return { x: at.x + x, y: at.y + y, a: Math.PI / 2 };
}

/** Ein frisches Gut: ein Feld reif, eins wächst, eins liegt in Stoppeln. So passt jede Maschine sofort. */
export function found(now, epoch) {
  const back = (share) => { let t = now; while ((warm(now, epoch) - warm(t, epoch)) / GROW < share) t -= HOUR; return t; };
  const old = [back(1.05), back(0.45), 0], cells = new Uint8Array(CELLS), sown = new Float64Array(CELLS);
  for (let i = 0; i < CELLS; i++) { const f = Math.floor(i / (COLS * ROWS)); cells[i] = [SOWN, SOWN + 1, STUBBLE][f]; sown[i] = old[f]; }
  return { cells, sown, silo: CROPS.map(() => 0), machines: MACHINES.map(() => idle()) };
}
const idle = () => ({ x: null, y: null, a: 0, tool: 0, tank: CROPS.map(() => 0) });
export const load = (m) => m.tank.reduce((a, b) => a + b, 0);

/** Kann man diese Zelle mit dem Gerät gerade bearbeiten? */
export function ready(gut, i, k, now, epoch) {
  const c = gut.cells[i];
  return k === 'plough' ? c === STUBBLE : k === 'drill' ? c === TILLED : k === 'reap' ? c >= SOWN && growth(gut, i, now, epoch) >= 1 : false;
}
/** Bearbeitet Zellen mit Maschine n und liefert, welche sich geändert haben. crop: Sorte in der Sämaschine. */
export function work(gut, n, list, crop, now, epoch) {
  const m = gut.machines[n], tool = gear(m, n), done = [];
  if (!tool || (tool.k === 'drill' && !CROPS[crop])) return done;
  for (const i of list) {
    if (!Number.isInteger(i) || i < 0 || i >= CELLS || !ready(gut, i, tool.k, now, epoch)) continue;
    if (tool.k === 'reap') {
      if (load(m) >= TANKFUL) break;
      m.tank[gut.cells[i] - SOWN]++; gut.cells[i] = STUBBLE;
    } else if (tool.k === 'plough') gut.cells[i] = TILLED;
    else { gut.cells[i] = SOWN + crop; gut.sown[i] = now; }
    done.push(i);
  }
  return done;
}
/** Zellen unter dem Gerät. x, y ab Mitte des Guts, (c, s) ist die Fahrtrichtung. */
export function under(x, y, c, s, { width, off }) {
  const gx = x + c * off, gy = y + s * off, out = [], r = width / 2 + 1;
  if (Math.abs(gx) > W / 2 + 1 || gy < TOP - 2 || gy > TOP + ROWS + 2) return out;
  for (let py = Math.floor(gy - r) + 0.5; py < gy + r; py++) for (let px = Math.floor(gx - r) + 0.5; px < gx + r; px++) {
    const dx = px - gx, dy = py - gy;
    if (Math.abs(dx * c + dy * s) > 0.55 || Math.abs(dx * s - dy * c) > width / 2 + 0.2) continue;
    const i = cellUnder(px, py);
    if (i >= 0) out.push(i);
  }
  return out;
}

/** Vor welchem Gerät steht der Traktor? Nummer in TOOLS oder 0. */
export const toolNear = (x, y) => TOOLS.findIndex((t) => t && Math.abs(bayAt(t.bay) - x) < 1.75 && y > -11.2 && y < -6.4) + 0 || 0;
export const atSilo = (x, y) => hypot(x - DROP[0], y - DROP[1]) < 2.9;

/**
 * Was man auf dem Hof mit Maschine n tun kann: 'kuppeln' (w: Gerät, 0 stellt es ab), 'laden' (Korntank ins Silo) oder 'heim' (zurück in die Halle).
 * x, y ist der Standort ab Mitte des Guts. Sagt, ob sich etwas geändert hat.
 */
export function yard(gut, n, { a, w }, x, y) {
  const m = gut.machines[n];
  if (!m) return false;
  if (a === 'heim') { if (m.x === null) return false; m.x = m.y = null; m.a = 0; return true; }
  if (a === 'kuppeln' && n === TRACTOR) {
    const near = Math.max(0, toolNear(x, y));
    if (!near || (w !== 0 && w !== near) || (w === 0 && near !== m.tool) || w === m.tool) return false;
    m.tool = w; return true;
  }
  if (a === 'laden' && n === COMBINE && load(m) && atSilo(x, y)) { m.tank.forEach((v, k) => { gut.silo[k] += v; m.tank[k] = 0; }); return true; }
  return false;
}

// --- Speichern und Verschicken ---

const int = (v, most) => (Number.isInteger(v) && v >= 0 && v <= most ? v : 0);
/** Gleiche Nachbarn zusammengefasst: [Anzahl, Zustand, Sekunde der Saat]. */
export function packCells(gut) {
  const out = [];
  for (let i = 0; i < CELLS; i++) {
    const s = gut.cells[i], t = s < SOWN ? 0 : Math.round(gut.sown[i] / 1000), last = out.at(-1);
    if (last && last[1] === s && last[2] === t) last[0]++; else out.push([1, s, t]);
  }
  return out;
}
export const packGut = (gut) => ({ cells: packCells(gut), silo: gut.silo, machines: gut.machines });
/** Macht aus Gespeichertem oder Empfangenem ein gültiges Gut, null wenn die Felder nicht stimmen. */
export function cleanGut(o) {
  if (!o || !Array.isArray(o.cells)) return null;
  const cells = new Uint8Array(CELLS), sown = new Float64Array(CELLS);
  let i = 0;
  for (const run of o.cells) {
    if (!Array.isArray(run) || !run.every(Number.isFinite) || run.length !== 3) return null;
    const [n, s, t] = run;
    if (!Number.isInteger(n) || n < 1 || i + n > CELLS || !Number.isInteger(s) || s < 0 || s >= SOWN + CROPS.length) return null;
    cells.fill(s, i, i + n); sown.fill(t * 1000, i, i + n); i += n;
  }
  return i === CELLS ? { cells, sown, ...cleanYard(o) } : null;
}
/** Silo und Maschinen allein. */
export function cleanYard(o) {
  return {
    silo: CROPS.map((_, k) => int(o?.silo?.[k], 1e9)),
    machines: MACHINES.map((spec, n) => {
      const m = o?.machines?.[n], placed = m && m.x !== null && [m.x, m.y, m.a].every(Number.isFinite);
      return { x: placed ? m.x : null, y: placed ? m.y : null, a: placed ? m.a : 0, tool: spec.tool ? 0 : int(m?.tool, TOOLS.length - 1), tank: CROPS.map((_, k) => int(m?.tank?.[k], TANKFUL)) };
    }),
  };
}

// --- Lage auf der Insel ---

/**
 * Sucht den Bauplatz: eben, trocken, frei und mit kurzem Weg zum Wegenetz. Liefert {x, y, gate: {door, out}} oder null.
 * taken: belegte Rechtecke {x, y, w, d}
 */
export function locate(land, taken, half) {
  const lim = half - 6;
  for (const gap of [1.2, 0.5, 0.1]) {
    let best = null;
    for (let y = -lim + D / 2; y <= lim - D / 2; y += 2) for (let x = -lim + W / 2; x <= lim - W / 2; x += 2) {
      const gates = GATES.map(([gx, gy, ox, oy]) => ({ door: [x + gx, y + gy], out: [ox, oy], way: land.path(x + gx + ox * 2, y + gy + oy * 2) }));
      const town = Math.min(...land.towns.map((t) => hypot(Math.max(0, Math.abs(t.x - x) - W / 2), Math.max(0, Math.abs(t.y - y) - D / 2))));
      const gate = gates.reduce((a, b) => (b.way < a.way ? b : a)), score = gate.way + town * 0.25;
      if ((best && score >= best.score) || taken.some((t) => Math.abs(t.x - x) < (t.w + W) / 2 + gap && Math.abs(t.y - y) < (t.d + D) / 2 + gap)) continue;
      if (dry(land, x, y, gap)) best = { x, y, gate: { door: gate.door, out: gate.out }, score };
    }
    if (best) return best;
  }
  return null;
}
function dry(land, x, y, gap) {
  for (const step of [5, 1]) for (let b = -D / 2 - 1; b <= D / 2 + 1; b += step) for (let a = -W / 2 - 1; a <= W / 2 + 1; a += step) {
    const px = x + a, py = y + b;
    if (land.water(px, py) < 1.3 || land.inland(px, py) < 1.2 || land.path(px, py) < gap + 0.3) return false;
  }
  return true;
}
