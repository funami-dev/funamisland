// Das eigene Haus: was darin steht, wo etwas hinpasst und wie es gespeichert wird. Ohne Bild und Bedienung, damit es sich testen lässt.
// Ein Möbel ist {k: Art, x, y: Mitte im Raum, r: Vierteldrehungen, c: Farbe}. Der Raum liegt wie in room.js: y = 0 ist die Türwand, x = 0 die Tür.
import { COLORS, FURNITURE } from './objects/furniture.js';
import { cleanBeds } from './garden.js';
import { cleanSlips } from './post.js';
import { cleanSoup } from './harvest.js';

export const MOST = 24; // so viele Möbel passen hinein
export const SPACE = { L: -2.3, R: 2.3, B: -3.3, F: -0.1 }; // Innenmaß; alle leeren Häuser sind gleich groß, so zieht die Einrichtung mit um
const GRID = 0.125, EPS = 1e-3;
const DOOR = { x: 0.45, y: -1.05 }; // hier bleibt es frei
const round = (v) => Math.round(v * 1000) / 1000;

/** Die erste Einrichtung nach dem Einzug. */
export const STARTER = [{ k: 'bed', x: -1.925, y: -2.65, r: 0, c: 1 }, { k: 'rug', x: 0, y: -1.8, r: 0, c: 0 }, { k: 'table', x: 1.375, y: -2.25, r: 0, c: 6 }, { k: 'chair', x: 1.375, y: -1.7, r: 2, c: 0 }];

/** Stellfläche nach der Drehung. */
export const size = ({ k, r }) => { const { w, d } = FURNITURE[k]; return r % 2 ? [d, w] : [w, d]; };
const within = (it) => { const [w, d] = size(it); return it.x - w / 2 > SPACE.L - EPS && it.x + w / 2 < SPACE.R + EPS && it.y - d / 2 > SPACE.B - EPS && it.y + d / 2 < SPACE.F + EPS; };
const overlap = (a, b) => { const [w, d] = size(a), [v, e] = size(b); return Math.abs(a.x - b.x) < (w + v) / 2 - EPS && Math.abs(a.y - b.y) < (d + e) / 2 - EPS; };
/** Steht b auf der Tischplatte von a? */
export function carries(a, b) {
  if (!FURNITURE[a.k].top || !FURNITURE[b.k].small) return false;
  const [w, d] = size(a), [v, e] = size(b);
  return Math.abs(a.x - b.x) < (w - v) / 2 + EPS && Math.abs(a.y - b.y) < (d - e) / 2 + EPS;
}
/** Höhe, auf der es steht. */
export const lift = (items, it) => { const under = items.find((o) => o !== it && carries(o, it)); return under ? FURNITURE[under.k].top : 0; };
/** Darf es dort stehen? Teppiche liegen unter allem anderen, aber nicht aufeinander. Vasen dürfen auf den Tisch. */
export function fits(items, it) {
  if (!within(it)) return false;
  const flat = !!FURNITURE[it.k].flat, [w, d] = size(it);
  if (!flat && Math.abs(it.x) - w / 2 < DOOR.x && it.y + d / 2 > DOOR.y) return false;
  return !items.some((o) => o !== it && !!FURNITURE[o.k].flat === flat && overlap(o, it) && !carries(o, it) && !carries(it, o));
}
/** Rückt die Mitte ins Raster, von den Wänden aus gemessen, damit Möbel bündig stehen. */
export function snap(it, x, y) {
  const [w, d] = size(it), along = (v, a, b, s) => {
    const first = a + s / 2, last = b - s / 2, grid = Math.max(first, Math.min(last, first + Math.round((v - first) / GRID) * GRID));
    return round(Math.abs(v - last) < Math.abs(v - grid) ? last : grid); // an der hinteren Wand geht das Raster nicht auf
  };
  return { x: along(x, SPACE.L, SPACE.R, w), y: along(y, SPACE.B, SPACE.F, d) };
}
/** Nächste freie Stelle zu (x, y), null wenn alles voll ist. */
export function nearest(items, it, x, y) {
  let best = null, least = Infinity;
  const [w, d] = size(it), rest = items.filter((o) => o !== it);
  for (let a = SPACE.L + w / 2; a < SPACE.R; a += GRID) for (let b = SPACE.B + d / 2; b < SPACE.F; b += GRID) {
    const at = snap(it, a, b), far = Math.hypot(at.x - x, at.y - y);
    if (far < least && fits(rest, { ...it, ...at })) { best = at; least = far; }
  }
  return best;
}

/** Macht aus Gespeichertem eine gültige Einrichtung; was nicht passt, fällt weg. */
export function cleanItems(list) {
  const out = [];
  for (const o of Array.isArray(list) ? list.slice(0, MOST) : []) {
    if (!o || !Object.hasOwn(FURNITURE, o.k)) continue;
    const it = { k: o.k, x: round(Number(o.x)), y: round(Number(o.y)), r: ((Math.floor(Number(o.r)) % 4) + 4) % 4 || 0, c: COLORS[o.c] ? Number(o.c) : 0 };
    if (Number.isFinite(it.x) && Number.isFinite(it.y) && fits(out, it)) out.push(it);
  }
  return out;
}
/** Gespeichertes Haus: {seed, n: welches der leeren Häuser, items, beds: Beete, soup: Topf, pet: {seed, name} falls ein Tier eingezogen ist} oder null. */
export function cleanHome(o) {
  if (!o || typeof o !== 'object' || !Number.isInteger(o.seed) || o.seed < 1 || !Number.isInteger(o.n) || o.n < 0) return null;
  const { pet } = o, tame = pet && Number.isInteger(pet.seed) && typeof pet.name === 'string' && pet.name.length < 20;
  return { seed: o.seed, n: o.n, items: cleanItems(o.items), beds: cleanBeds(o.beds), soup: cleanSoup(o.soup), ...(tame && { pet: { seed: pet.seed, name: pet.name } }) };
}

// --- Häuser auf gemeinsamen Inseln. Der Server führt die Liste, je Haus {own, name, items, pet, beds, soup, slips, seen} oder null; pet ist der Name des Tiers, das im Körbchen schläft -----------

export const HOMES = 4; // so viele leere Häuser hat jede Insel
export const AWAY_DAYS = 30; // so lange bleibt ein Haus stehen, ohne dass sein Besitzer vorbeikommt
export const OWNER = /^[0-9a-f]{32}$/; // geheime Kennung des Besitzers

/** Kurzform eines Möbels für die Leitung, 24 davon müssen in eine Nachricht passen. */
export const pack = (items) => items.map(({ k, x, y, r, c }) => [k, x, y, r, c]);
export const unpack = (list) => cleanItems(Array.isArray(list) ? list.map((o) => (Array.isArray(o) ? { k: o[0], x: o[1], y: o[2], r: o[3], c: o[4] } : null)) : []);

/** Räumt Häuser, deren Besitzer zu lange weg waren. here: Kennungen, die gerade auf der Insel sind. Liefert die Nummern. */
export function vacate(homes, here, now) {
  const free = homes.flatMap((h, n) => (h && !here.has(h.own) && now - h.seen > AWAY_DAYS * 864e5 ? [n] : []));
  for (const n of free) homes[n] = null;
  return free;
}
const basket = (items) => items.some((o) => o.k === 'basket');
/** Zieht in Haus n ein, zieht dorthin um oder räumt es um. Liefert die geänderten Nummern, leer wenn dort schon jemand wohnt.
 * pet: Name eines Tiers, sonst bleibt es beim bisherigen. Wohnt es schon anderswo, bekommt man es nicht. */
export function claim(homes, { own, name, n, items, pet }, now) {
  if (!Number.isInteger(n) || n < 0 || n >= HOMES || (homes[n] && homes[n].own !== own)) return [];
  const old = homes.findIndex((h) => h?.own === own);
  const tame = typeof pet === 'string' && pet && pet.length < 20 ? pet : homes[old]?.pet ?? null, taken = basket(items) && homes.some((h) => h && h.own !== own && h.pet === tame && basket(h.items));
  homes[n] = { own, name, items, pet: taken ? null : tame, beds: cleanBeds(homes[old]?.beds), soup: cleanSoup(homes[old]?.soup), slips: cleanSlips(homes[old]?.slips), seen: now }; // Garten, Topf und Post ziehen mit um
  if (old < 0 || old === n) return [n];
  homes[old] = null;
  return [old, n];
}
