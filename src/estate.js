// Das Gut: Lageplan, Felder aus Zellen, Maschinen und Silo. Nur Regeln, kein Bild: Spiel und Server rechnen damit dasselbe.
// Zeiten sind Millisekunden. Wie weit eine Zelle gewachsen ist, rechnet jeder selbst aus dem Zeitpunkt der Saat aus.
import { hypot } from './exact.js';
import { hash } from './noise.js';

export const W = 40, D = 30; // Kacheln, die Mitte ist (x, y) des Guts
export const FIELDS = 3, COLS = 12, ROWS = 18, CELLS = FIELDS * COLS * ROWS;
const LEFT = [-19, -6, 7], TOP = -6.5; // Ecken der Felder ab Mitte
export const BAYS = 6, BAY = 3.6, HALL = { x: -19.6, y: -12.8, d: 4 }; // Maschinenhalle: linke Ecke, Mitte und Tiefe
export const bayAt = (i) => HALL.x + (i + 0.5) * BAY;
export const SILO = { x: 8, y: -12.2 }, TANK = { x: 13, y: -13.3 }, DUNG = { x: 17, y: -13.6 };
const DROP = [8, -9], TAP = [13, -9], HEAP = [17, -9]; // hier hält man zum Abladen, Wasserholen und Mistladen
/** Wo ein Weg anschließen kann: im Osten, Westen oder zwischen Halle und Silo. */
export const GATES = [[20, -8.6, 1, 0], [-20, -8.6, -1, 0], [4.4, -15, 0, -1]];

// --- Felder ---

/** Was man säen kann. Neue hinten anfügen, ihre Nummer wird gespeichert. */
export const CROPS = [{ name: 'Weizen', k: 'wheat' }, { name: 'Raps', k: 'rape' }, { name: 'Mais', k: 'corn' }, { name: 'Kartoffeln', k: 'potato' }];
export const STUBBLE = 0, TILLED = 1, SOWN = 2; // Zustand einer Zelle, ab SOWN kommt die Sorte dazu
export const WET = 1, FED = 2, HOED = 4, STRAW = 8; // Pflege einer Zelle: gewässert, gedüngt, gehackt; STRAW: Stroh liegt auf den Stoppeln
const STALKS = [1, 1, 0, 0]; // welche Sorte Stroh liefert
export const HOUR = 20000;
const GROW = 48, SPRINT = 12; // Stunden bis zur Reife, zwei Spieltage; so viele davon spart das Wässern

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
export const growth = (gut, i, now, epoch) => (gut.cells[i] < SOWN ? 0 : Math.max(0, Math.min(1, (warm(now, epoch) - warm(gut.sown[i], epoch) + (gut.care[i] & WET ? SPRINT : 0)) / GROW)));
/** Wächst hier Unkraut? Nur in manchen Zellen, erst wenn die Saat ein Stück hoch ist, und nicht mehr nach dem Hacken. */
export const weedy = (gut, i, now, epoch) => !(gut.care[i] & HOED) && gut.cells[i] >= SOWN && hash(i, Math.round(gut.sown[i] / 1000) % 99991, 41) < 0.28 && growth(gut, i, now, epoch) >= 1 / 3;
/** Körbe aus einer reifen Zelle: zwei, Mist bringt einen dazu, Unkraut kostet einen. */
export const crop = (gut, i, now, epoch) => 2 + (gut.care[i] & FED ? 1 : 0) - (weedy(gut, i, now, epoch) ? 1 : 0);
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
  { name: 'Hacke', k: 'hoe', bay: 4, width: 3, off: -1.5 },
  { name: 'Wasserfass', k: 'water', at: [13, -11.2], width: 3, off: -2.1, rear: -3, tow: true, hold: 240 },
  { name: 'Miststreuer', k: 'muck', at: [17, -11.3], width: 3, off: -2.1, rear: -3, tow: true, hold: 240 },
  { name: 'Anhänger', k: 'cart', at: [10.65, -11.6], width: 0, off: 0, tow: true, hold: 8 },
  { name: 'Ballenpresse', k: 'press', bay: 5, width: 3, off: -2.1, tow: true },
]; // tow: wird gezogen und schwenkt nach; hold: so viel passt hinein (Zellen, beim Anhänger Ballen); rear: wo es hinten herauskommt
export const BARREL = 4, SPREADER = 5, CART = 6, PRESS = 7;
/** Wo ein Gerät steht, das nicht am Traktor hängt, ab Mitte des Guts. */
export const rack = (t) => TOOLS[t].at ?? [bayAt(TOOLS[t].bay), HALL.y];
export const SLOW = 2.5; // mit Gerät im Boden
export const TANKFUL = 480, CARTFUL = 960; // Körbe, die in Korntank und Anhänger passen
export const BALE = 18, BALES = 60; // Zellen Stroh je Ballen; so viele Ballen liegen höchstens herum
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
  const old = [back(1.05), back(0.45), 0], cells = new Uint8Array(CELLS), sown = new Float64Array(CELLS), care = new Uint8Array(CELLS);
  for (let i = 0; i < CELLS; i++) { const f = Math.floor(i / (COLS * ROWS)); cells[i] = [SOWN, SOWN + 1, STUBBLE][f]; sown[i] = old[f]; care[i] = [HOED, 0, STRAW][f]; }
  return { cells, sown, care, ...cleanYard(null) };
}
export const load = (m) => m.tank.reduce((a, b) => a + b, 0);

/** Kann man diese Zelle mit dem Gerät gerade bearbeiten? */
export function ready(gut, i, k, now, epoch) {
  const c = gut.cells[i];
  return k === 'plough' ? c === STUBBLE : k === 'drill' ? c === TILLED : k === 'reap' ? c >= SOWN && growth(gut, i, now, epoch) >= 1
    : k === 'hoe' ? weedy(gut, i, now, epoch) : k === 'press' ? c === STUBBLE && !!(gut.care[i] & STRAW)
    : k === 'water' ? c >= SOWN && !(gut.care[i] & WET) && growth(gut, i, now, epoch) < 1
    : k === 'muck' ? !(gut.care[i] & FED) && (c === TILLED || (c >= SOWN && growth(gut, i, now, epoch) < 1 / 3)) : false;
}
/** Geht es mit Maschine n gerade nicht weiter? Korntank voll, Fass oder Streuer leer. */
export function full(gut, n) { const m = gut.machines[n], k = gear(m, n)?.k; return k === 'reap' ? load(m) > TANKFUL - 3 : k === 'water' || k === 'muck' ? m.fill[m.tool] < 1 : false; }
/** Bearbeitet Zellen mit Maschine n und liefert, welche sich geändert haben. seed: Sorte in der Sämaschine. */
export function work(gut, n, list, seed, now, epoch) {
  const m = gut.machines[n], tool = gear(m, n), done = [];
  if (!tool || (tool.k === 'drill' && !CROPS[seed])) return done;
  for (const i of list) {
    if (!Number.isInteger(i) || i < 0 || i >= CELLS || !ready(gut, i, tool.k, now, epoch)) continue;
    if (tool.k === 'reap') {
      if (full(gut, n)) break;
      const c = gut.cells[i] - SOWN;
      m.tank[c] += crop(gut, i, now, epoch); gut.cells[i] = STUBBLE; gut.care[i] = STALKS[c] ? STRAW : 0;
    } else if (tool.k === 'plough') { gut.cells[i] = TILLED; gut.care[i] = 0; }
    else if (tool.k === 'drill') { gut.cells[i] = SOWN + seed; gut.sown[i] = now; gut.care[i] &= FED; }
    else if (tool.k === 'hoe') gut.care[i] |= HOED;
    else if (tool.k === 'press') {
      gut.care[i] &= ~STRAW;
      if (++m.fill[PRESS] >= BALE) { m.fill[PRESS] = 0; if (gut.bales.length < BALES && !gut.bales.includes(i)) gut.bales.push(i); }
    } else {
      if (full(gut, n)) break;
      m.fill[m.tool]--; gut.care[i] |= tool.k === 'water' ? WET : FED;
    }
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
export const toolNear = (x, y) => Math.max(0, TOOLS.findIndex((t, i) => t && Math.abs(rack(i)[0] - x) < (t.at ? 1.15 : 1.75) && y > -11.2 && y < -6.4));
const close = ([px, py]) => (x, y) => hypot(x - px, y - py) < 2.9;
export const atSilo = close(DROP), atTank = close(TAP), atHeap = close(HEAP);

// --- Hofkasse, Lack und Schmuck ---

export const PRICE = 20; // alles kostet gleich viel
export const COATS = [['Rot', 'tile'], ['Grün', 'leaf'], ['Blau', 'paint'], ['Gelb', 'yellow'], ['Rosa', 'blossom'], ['Weiß', 'white']];
export const DECKS = ['ohne Schmuck', 'Wimpel', 'Blumen', 'Lichter'];
/** Was schon allen gehört, als Nummern: 0 bis 5 Lack, ab 10 Schmuck. */
const FREE = [0, 1, 10], ALL = [...COATS.keys(), ...DECKS.map((_, i) => 10 + i)];
const PAY = { korn: 1 / 20, mehl: 1 / 10, ballen: 2 }; // Taler je Korb und Ballen
const FLOUR = 3 * 24 * HOUR, LEAST = 20; // so lange backt die Bäckerei nach einer Lieferung Kuchen; so viel Weizen muss es sein
const beside = (m, q, far) => m.x !== null && hypot(m.x - q[0], m.y - q[1]) < far;

/** Was der Knopf „Abladen“ gerade täte: {a, text} oder null. x, y ab Mitte des Guts; at: Mitte; mills: Türen der Mühlen in der Welt. */
export function chore(gut, n, x, y, { at, mills = [] }) {
  const m = gut.machines[n];
  if (n === COMBINE) return load(m) && atSilo(x, y) ? { a: 'laden', text: 'Abladen' } : null;
  const t = TOOLS[m.tool];
  if (t?.k === 'water') return m.fill[BARREL] < t.hold && atTank(x, y) ? { a: 'fuellen', text: 'Wasser füllen' } : null;
  if (t?.k === 'muck') return m.fill[SPREADER] < t.hold && atHeap(x, y) ? { a: 'fuellen', text: 'Mist laden' } : null;
  if (t?.k !== 'cart') return null;
  if (m.tank[0] >= LEAST && mills.some(([mx, my]) => hypot(at.x + x - mx, at.y + y - my) < 4.5)) return { a: 'mehl', text: 'Weizen mahlen' };
  if (atSilo(x, y)) return load(m) || m.fill[CART] ? { a: 'laden', text: 'Abladen' } : gut.silo[0] >= LEAST ? { a: 'holen', text: 'Weizen aufladen' } : null;
  const q = gut.machines[COMBINE];
  return load(q) && load(m) < CARTFUL && beside(q, [at.x + x, at.y + y], 6) ? { a: 'umladen', text: 'Korn übernehmen' } : null;
}

/**
 * Was man mit Maschine n tun kann: 'kuppeln' (w: Gerät, 0 stellt es ab), 'heim' (zurück in die Halle), 'ballen' (w: Zelle, in der er liegt),
 * 'putz' (w: Lack oder Schmuck, wird beim ersten Mal aus der Hofkasse bezahlt) und alles aus chore().
 * x, y ist der Standort ab Mitte des Guts, place: {at, mills, now}. Sagt, ob sich etwas geändert hat.
 */
export function yard(gut, n, { a, w }, x, y, place = { at: { x: 0, y: 0 } }) {
  const m = gut.machines[n];
  if (!m) return false;
  if (a === 'heim') { if (m.x === null) return false; m.x = m.y = null; m.a = 0; return true; }
  if (a === 'kuppeln' && n === TRACTOR) {
    const near = toolNear(x, y);
    if (!near || (w !== 0 && w !== near) || (w === 0 && near !== m.tool) || w === m.tool) return false;
    m.tool = w; return true;
  }
  if (a === 'putz') {
    if (!ALL.includes(w) || (w >= 10 ? m.deck === w - 10 : m.coat === w)) return false;
    if (!gut.owned.includes(w)) { if (gut.coins < PRICE) return false; gut.coins -= PRICE; gut.owned.push(w); }
    if (w >= 10) m.deck = w - 10; else m.coat = w;
    return true;
  }
  if (a === 'ballen') {
    const i = gut.bales.indexOf(w);
    if (n !== TRACTOR || m.tool !== CART || i < 0 || m.fill[CART] >= TOOLS[CART].hold) return false;
    const [bx, by] = cellAt(w);
    if (hypot(bx - x, by - y) > GRAB + 1) return false;
    gut.bales.splice(i, 1); m.fill[CART]++; return true;
  }
  if (!a || chore(gut, n, x, y, place)?.a !== a) return false;
  const earn = (v) => { gut.coins = Math.min(RICH, gut.coins + Math.round(v)); };
  if (a === 'fuellen') m.fill[m.tool] = TOOLS[m.tool].hold;
  if (a === 'laden') {
    earn(Math.max(0, load(m) - m.fill[0]) * PAY.korn + (n === TRACTOR ? m.fill[CART] * PAY.ballen : 0)); // was aus dem Silo kam, bringt nicht noch einmal Taler
    m.tank.forEach((v, k) => { gut.silo[k] += v; m.tank[k] = 0; });
    if (n === TRACTOR) { gut.hay += m.fill[CART]; m.fill[CART] = m.fill[0] = 0; }
  }
  if (a === 'holen') { const v = Math.min(CARTFUL / 4, gut.silo[0]); gut.silo[0] -= v; m.tank[0] += v; m.fill[0] = v; }
  if (a === 'umladen') { const q = gut.machines[COMBINE]; q.tank.forEach((v, k) => { const some = Math.min(v, CARTFUL - load(m)); q.tank[k] -= some; m.tank[k] += some; }); }
  if (a === 'mehl') { const { now } = place; earn(m.tank[0] * PAY.mehl); gut.flour = Math.max(now, gut.flour) + FLOUR; gut.flour = Math.min(gut.flour, now + 2 * FLOUR); m.tank[0] = m.fill[0] = 0; }
  return true;
}

// --- Speichern und Verschicken ---

const int = (v, most) => (Number.isInteger(v) && v >= 0 && v <= most ? v : 0);
export const GRAB = 2.4; // so nah kommt ein Ballen von selbst auf den Anhänger
const RICH = 9999;
/** Gleiche Nachbarn zusammengefasst: [Anzahl, Zustand, Sekunde der Saat, Pflege]. */
export function packCells(gut) {
  const out = [];
  for (let i = 0; i < CELLS; i++) {
    const s = gut.cells[i], t = s < SOWN ? 0 : Math.round(gut.sown[i] / 1000), k = gut.care[i], last = out.at(-1);
    if (last && last[1] === s && last[2] === t && last[3] === k) last[0]++; else out.push([1, s, t, k]);
  }
  return out;
}
/** Alles außer den Zellen. */
export const packYard = ({ silo, machines, bales, hay, coins, owned, flour }) => ({ silo, machines, bales, hay, coins, owned, flour });
export const packGut = (gut) => ({ cells: packCells(gut), ...packYard(gut) });
/** Macht aus Gespeichertem oder Empfangenem ein gültiges Gut, null wenn die Felder nicht stimmen. */
export function cleanGut(o) {
  if (!o || !Array.isArray(o.cells)) return null;
  const cells = new Uint8Array(CELLS), sown = new Float64Array(CELLS), care = new Uint8Array(CELLS);
  let i = 0;
  for (const run of o.cells) {
    if (!Array.isArray(run) || !run.every(Number.isFinite) || run.length < 3 || run.length > 4) return null;
    const [n, s, t, k = 0] = run; // vor der Pflege waren es drei Angaben
    if (!Number.isInteger(n) || n < 1 || i + n > CELLS || !Number.isInteger(s) || s < 0 || s >= SOWN + CROPS.length || !Number.isInteger(k) || k < 0 || k > 15) return null;
    cells.fill(s, i, i + n); sown.fill(t * 1000, i, i + n); care.fill(k, i, i + n); i += n;
  }
  return i === CELLS ? { cells, sown, care, ...cleanYard(o) } : null;
}
/** Alles außer den Zellen. Ohne Angaben kommt ein frischer Hof heraus. */
export function cleanYard(o) {
  return {
    silo: CROPS.map((_, k) => int(o?.silo?.[k], 1e9)), hay: int(o?.hay, 1e6), coins: int(o?.coins, RICH),
    bales: Array.isArray(o?.bales) ? [...new Set(o.bales)].filter((i) => Number.isInteger(i) && i >= 0 && i < CELLS).slice(0, BALES) : [],
    owned: [...new Set([...FREE, ...(Array.isArray(o?.owned) ? o.owned.filter((w) => ALL.includes(w)) : [])])],
    flour: Number.isFinite(o?.flour) && o.flour > 0 ? o.flour : 0,
    machines: MACHINES.map((spec, n) => {
      const m = o?.machines?.[n], placed = m && m.x !== null && [m.x, m.y, m.a].every(Number.isFinite);
      return { x: placed ? m.x : null, y: placed ? m.y : null, a: placed ? m.a : 0, tool: spec.tool ? 0 : int(m?.tool, TOOLS.length - 1), tank: CROPS.map((_, k) => int(m?.tank?.[k], CARTFUL)), fill: TOOLS.map((_, k) => int(m?.fill?.[k], CARTFUL)), coat: m?.coat === undefined ? n : int(m.coat, COATS.length - 1), deck: int(m?.deck, DECKS.length - 1) };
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
