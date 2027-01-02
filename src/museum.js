// Museum: Bewohner der Insel und Spieler tragen zusammen, was Strand und Wasser hergeben. Von jeder Art steht ein Stück da.
// Allein merkt es sich der Browser je Insel, auf gemeinsamen Inseln der Server für alle.
import { FINDS } from './beach.js';
import { FISH } from './fish.js';
import { NAME_MAX } from './look.js';
import { cleanText } from './protocol.js';

export const EXHIBITS = [...Object.keys(FINDS), ...Object.keys(FISH)];
export const exhibitName = (k) => (FINDS[k] ?? FISH[k]).name;
const KEEP = 20; // so viele Inseln merkt sich der Browser

/** Bestand: {Art: Name dessen, der es geschenkt hat}. */
export const cleanMuseum = (data) => Object.fromEntries(EXHIBITS.filter((k) => data && Object.hasOwn(data, k) && typeof data[k] === 'string').map((k) => [k, cleanText(data[k], NAME_MAX) || 'Unbekannt']));
/** Nimmt ein Geschenk an. false: unbekannt oder schon vorhanden. */
export function accept(museum, k, name) {
  if (!EXHIBITS.includes(k) || Object.hasOwn(museum, k)) return false;
  museum[k] = cleanText(name, NAME_MAX) || 'Unbekannt';
  return true;
}
/** Was man aus Fundbeutel und Eimer noch schenken könnte. */
export const offers = (museum, found, pail) => EXHIBITS.filter((k) => !museum[k] && (found[k] || pail[k]));

/** Alle Museen im Browser: [{seed, got}], das zuletzt benutzte am Ende. */
export const cleanShelf = (list) => (Array.isArray(list) ? list : []).filter((o) => Number.isInteger(o?.seed)).slice(-KEEP).map((o) => ({ seed: o.seed, got: cleanMuseum(o.got) }));
export function museumOf(shelf, seed) {
  const i = shelf.findIndex((o) => o.seed === seed), own = i < 0 ? { seed, got: {} } : shelf.splice(i, 1)[0];
  shelf.push(own); if (shelf.length > KEEP) shelf.shift();
  return own.got;
}

const DANKE = ['Oh, wie schön! Das bekommt einen Ehrenplatz.', 'Das hat uns noch gefehlt. Danke!', 'Ich schreibe gleich das Schild dazu.', 'So eins habe ich lange nicht gesehen!'];
export const thankful = (k) => (k === 'star' ? 'Ein echter Sternsplitter! Schau nur, wie er leuchtet.' : FISH[k] ? `${FISH[k].one}! Der zieht gleich ins Aquarium.`.replace(/^(Eine .*)! Der/, '$1! Die') : DANKE[EXHIBITS.indexOf(k) % DANKE.length]);
