// Was man mit der Ernte macht: Korb, Blumen verschenken, Suppe kochen. Ohne Bild und Bedienung, die stehen in main.js.
// Den Korb merkt sich der Browser, der Topf gehört zum Haus und steht auf gemeinsamen Inseln beim Server.
import { PLANTS } from './garden.js';
import { hash } from './noise.js';

/** Was es nur auf den Feldern des Guts gibt, dazu. */
export const CRATE = { corn: { name: 'Mais', eat: true }, potato: { name: 'Kartoffeln', eat: true } };
const ALL = { ...PLANTS, ...CRATE }, FULL = 20, KINDS = Object.keys(ALL);
export const FLOWERS = KINDS.filter((k) => !ALL[k].eat), GREENS = KINDS.filter((k) => ALL[k].eat);

/** Korb: {Art: Anzahl}. */
export const cleanBasket = (data) => Object.fromEntries(KINDS.map((k) => [k, Math.max(0, Math.min(FULL, Math.floor(Number(data?.[k])) || 0))]));
export function put(basket, k) { if (KINDS.includes(k)) basket[k] = Math.min(FULL, basket[k] + 1); }
/** Nimmt alles auf der Liste heraus, oder nichts, wenn etwas fehlt. */
export function take(basket, list) {
  if (list.some((k) => !KINDS.includes(k) || basket[k] < list.filter((q) => q === k).length)) return false;
  for (const k of list) basket[k]--;
  return true;
}
/** 'Tulpen (2), Kohl (1)', leer bei leerem Korb. */
export const contents = (basket) => KINDS.filter((k) => basket[k]).map((k) => `${ALL[k].name} (${basket[k]})`).join(', ');

// --- Suppe: {v: Gemüse, t: aufgesetzt, n: Teller} oder null ----------------------

export const PLATES = 4, NEEDS = 2;
const SIMMER = 10e3; // so lange kocht sie
const SOUPS = { carrot: 'Möhrensuppe', cabbage: 'Kohlsuppe', pumpkin: 'Kürbissuppe', corn: 'Maissuppe', potato: 'Kartoffelsuppe' };
const greens = (v) => Array.isArray(v) && v.length === NEEDS && v.every((k) => GREENS.includes(k));

export const cleanSoup = (o) => (o && greens(o.v) && Number.isFinite(o.t) && Number.isInteger(o.n) && o.n > 0 && o.n <= PLATES ? { v: [...o.v], t: o.t, n: o.n } : null);
/** Was man als Nächstes kochen würde: möglichst Verschiedenes, null wenn es nicht reicht. */
export function recipe(basket) {
  const list = GREENS.filter((k) => basket[k]).sort((a, b) => basket[b] - basket[a]);
  while (list.length && list.length < NEEDS && basket[list[0]] >= NEEDS) list.push(list[0]);
  return list.length < NEEDS ? null : list.slice(0, NEEDS);
}
export const soupName = ({ v }) => (v.every((k) => k === v[0]) ? SOUPS[v[0]] : 'Gemüsesuppe');
export const ready = (soup, now) => !!soup && now >= soup.t + SIMMER;
/** Eine Handlung am Topf eines Hauses {items, soup}: a ist 'koch' (v: Gemüse), das darf nur der Besitzer, oder 'iss'. Sagt, ob sich etwas geändert hat. */
export function stew(home, { a, v }, now, own) {
  if (a === 'koch' && own && !home.soup && greens(v) && home.items.some((o) => o.k === 'stove')) { home.soup = { v: [...v], t: now, n: PLATES }; return true; }
  if (a === 'iss' && ready(home.soup, now)) { home.soup = home.soup.n > 1 ? { ...home.soup, n: home.soup.n - 1 } : null; return true; }
  return false;
}

// --- Blumen verschenken --------------------------------------------------------

const THANKS = {
  tulip: ['Tulpen! Die stelle ich gleich ans Fenster.', 'So ein schönes Rot!'], sunflower: ['Sonnenblumen! Da geht ja die Sonne auf.', 'Die sind ja größer als mein Kopf!'],
  lavender: ['Mmh, wie das duftet!', 'Lavendel! Der kommt unters Kopfkissen.'], moonflower: ['Mondblumen! Wo hast du die denn her?', 'Die leuchten ja! So etwas Schönes.'],
};
const TOUCHED = ['Für mich? Mir hat lange keiner Blumen geschenkt.', 'Oh! Jetzt werde ich ganz rot.', 'Das ist aber lieb von dir{du}.', 'Womit hab ich das verdient?'];
/** Was jemand zu einem Strauß sagt. again: Hat er heute schon einen bekommen? */
export function thanks(v, k, turn, name, again) {
  const first = TOUCHED[(turn + Math.floor(hash(v.id, 8, 77) * TOUCHED.length)) % TOUCHED.length].replace('{du}', name ? `, ${name}` : '');
  return [again ? 'Noch einer? Du verwöhnst mich ja!' : first, THANKS[k][turn % THANKS[k].length]];
}
