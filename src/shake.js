// Bäume schütteln: Was hängt woran, was fällt herunter, und was macht man damit? Ohne Bild, das malen objects/tree.js und objects/fruit.js.
// Jeder Baum gibt an jedem Inseltag einmal etwas her. Jeder erntet für sich, gemerkt wird es nur im Browser.
import { BUGS } from './bugs.js';
import { hash } from './noise.js';

/** Was von Bäumen fällt. swap: wogegen der Händler DEAL Stück davon tauscht, eat: Beschriftung, wenn man es essen kann. */
export const FRUIT = {
  apple: { name: 'Apfel', n: 'Äpfel', eat: 'Apfel essen', swap: 'scallop' }, cherry: { name: 'Kirsche', n: 'Kirschen', eat: 'Kirsche essen', swap: 'cockle' },
  nut: { name: 'Nuss', n: 'Nüsse', eat: 'Nuss essen', swap: 'glass' }, twig: { name: 'Ast', n: 'Äste', swap: 'wood' },
};
const KINDS = Object.keys(FRUIT), FULL = 20;
export const DEAL = 4;
/** Wann welcher Baum trägt und wie er heißt. */
const TREES = { apple: { name: 'Apfelbaum', in: ['sommer', 'herbst'] }, cherry: { name: 'Kirschbaum', in: ['sommer'] }, nut: { name: 'Nussbaum', in: ['herbst'] } };

/** Feste Zufallszahl eines Baums, genau wie im Puffer der Grafikkarte. */
export const ownOf = (x) => Math.round(((x / 6.2832) % 1 + 1) % 1 * 255) / 255;
/** Sorte eines Baums oder null. Wer im Frühling blüht (season.js), ist ein Obstbaum. */
export function sort(x) {
  const mix = (ownOf(x) * 7.31) % 1;
  return mix < 0.17 ? 'apple' : mix < 0.3 ? 'cherry' : mix > 0.72 ? 'nut' : null;
}
export const treeName = (x) => TREES[sort(x)]?.name ?? 'Laubbaum';
/** Was gerade an ihm hängt: Art oder null. */
export const bears = (x, kind) => { const k = sort(x); return k && TREES[k].in.includes(kind) ? k : null; };

/** Was heute herunterfällt: Liste von Früchten, Ästen und selten einem Käfer. no: Nummer des Baums, n: wievielter Inseltag. */
export function falls(x, no, seed, n, kind) {
  const r = (i) => hash(no * 17 + i, n, seed % 9973), k = bears(x, kind), out = k ? Array(2 + Math.floor(r(1) * 3)).fill(k) : [];
  if (r(2) < (k ? 0.12 : 0.34)) out.push('twig');
  const bugs = Object.keys(BUGS).filter((b) => BUGS[b].at === 'tree' && !BUGS[b].flies && BUGS[b].in.includes(kind));
  if (bugs.length && r(3) < 0.07) out.push(bugs[Math.floor(r(4) * bugs.length)]);
  return out;
}

// --- Was man bei sich hat: {Art: Anzahl} ---
export const cleanFruit = (data) => Object.fromEntries(KINDS.map((k) => [k, Math.max(0, Math.min(FULL, Math.floor(Number(data?.[k])) || 0))]));
export const fits = (bag, k) => bag[k] < FULL;
export const amount = (k, n) => `${n} ${n === 1 ? FRUIT[k].name : FRUIT[k].n}`;
export const stock = (bag) => KINDS.filter((k) => bag[k]).map((k) => amount(k, bag[k])).join(', ');
/** Was man als Nächstes essen oder verschenken würde, sonst null. */
export const treat = (bag) => KINDS.find((k) => FRUIT[k].eat && bag[k]) ?? null;
/** Was der Händler gerade nähme: das, wovon man am meisten hat. */
export const barter = (bag) => KINDS.filter((k) => bag[k] >= DEAL).sort((a, b) => bag[b] - bag[a])[0] ?? null;

// --- Geschüttelte Bäume: {isle, n, got: Nummern} ---
export const cleanOrchard = (o) => ({ isle: typeof o?.isle === 'string' ? o.isle.slice(0, 80) : '', n: Number.isInteger(o?.n) ? o.n : 0, got: [...new Set((Array.isArray(o?.got) ? o.got : []).filter((i) => Number.isInteger(i) && i >= 0))].slice(0, 2000) });
/** Beginnt einen neuen Tag, wenn es einer ist. Sagt, ob. */
export function renew(orchard, { isle, n }) {
  if (orchard.isle === isle && orchard.n === n) return false;
  Object.assign(orchard, { isle, n, got: [] });
  return true;
}

const THANKS = {
  apple: ['Ein Apfel! Der kommt heute noch in den Kuchen.', 'Mmh, der knackt ja richtig!'], cherry: ['Kirschen! Wer am weitesten spuckt, gewinnt.', 'So süß! Hast du noch den Baum im Kopf? Da muss ich auch hin.'],
  nut: ['Eine Nuss! Die teile ich mir mit dem Eichhörnchen.', 'Die hebe ich mir für den Winter auf.'],
};
const TOUCHED = ['Für mich? Frisch vom Baum?', 'Oh, wie lieb von dir{du}!', 'Da sage ich nicht Nein.'];
/** Was jemand zu Obst sagt. again: Hat er heute schon etwas bekommen? */
export function relish(v, k, turn, name, again) {
  const first = TOUCHED[(turn + Math.floor(hash(v.id, 10, 77) * TOUCHED.length)) % TOUCHED.length].replace('{du}', name ? `, ${name}` : '');
  return [again ? 'Noch etwas? Du verwöhnst mich ja!' : first, THANKS[k][turn % THANKS[k].length]];
}
