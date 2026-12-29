// Besuche: Bewohner, die einen gut kennen, kommen vorbei, setzen sich, essen Suppe mit und reden über die Einrichtung.
// Ein Besuch ist {v: Nummer des Bewohners, n: Nummer des Hauses oder HOME, from, to} mit Stunden seit dem ersten Tag.
// Der Taktgeber in routine.js schickt den Gast los; auf gemeinsamen Inseln merkt sich der Server die Besuche, damit alle denselben Weg sehen.
import { hash } from './noise.js';
import { soupName } from './harvest.js';

const DAWN = 4; // hier beginnt jeder Tag neu, wie in routine.js
const NOTICE = 0.2; // Vorlauf in Stunden, damit alle rechtzeitig davon wissen
export const FAR = 3;
const STAY = 3.6; // so lange bleibt ein Gast mindestens, FAR: so lang darf der Weg sein (Stunden)
const PAUSE = 12; // Stunden, bis zum selben Haus wieder jemand kommt
export const FIRST = 8.5, LAST = 19; // nur dazwischen macht sich jemand auf den Weg
export const HOME = -1; // statt der Hausnummer: Er bleibt daheim, weil ein Spieler ihn besucht, siehe invited.js
const PEOPLE = 400, WORDS = 12, SAID = 5.5; // Sekunden je Bemerkung samt Pause, davon so lange zu lesen

export const cleanCall = (c) => (c && Number.isInteger(c.v) && c.v >= 0 && c.v < PEOPLE && Number.isInteger(c.n) && c.n >= HOME && Number.isFinite(c.from) && c.to > c.from ? { v: c.v, n: c.n, from: c.from, to: c.to } : null);
export const cleanCalls = (list) => (Array.isArray(list) ? list.map(cleanCall).filter(Boolean) : []);
/** Darf zu Haus n jetzt jemand kommen? total sind Stunden seit dem ersten Tag. */
export const welcome = (calls, n, total) => total % 24 >= FIRST && total % 24 <= LAST && !calls.some((c) => c.n === n && total < c.to + PAUSE);
/** Trägt einen Besuch ein, way ist der Weg in Stunden. Liefert die neue Liste ohne alte Besuche oder null. */
export function invite(calls, { v, n, way }, total) {
  return n >= 0 && way >= 0 && way <= FAR && welcome(calls, n, total) ? enter(calls, v, n, way, total) : null;
}
/** Ein Spieler klopft bei Bewohner v: Der kommt heim und bleibt etwas länger da, als ein Gast es täte. Ergebnis wie bei invite(). */
export const host = (calls, { v, way }, total) => (way >= 0 && way <= FAR && total % 24 >= FIRST && total % 24 <= LAST ? enter(calls, v, HOME, way + 1.6, total) : null);
function enter(calls, v, n, way, total) {
  if (calls.some((c) => c.v === v && total < c.to)) return null;
  const call = cleanCall({ v, n, from: total + NOTICE, to: total + NOTICE + way + STAY }), dawn = Math.floor((total - DAWN) / 24) * 24 + DAWN;
  return call && [...calls.filter((c) => c.to > dawn - PAUSE), call];
}

const PRAISE = {
  bed: ['Ein weiches Bett hast du da.', 'In dem Bett schläft man sicher gut.'], table: ['Der Tisch ist schön. Selbst gezimmert?', 'An so einem Tisch sitzt man gern.'], chair: ['Der Stuhl wackelt ja gar nicht!'], armchair: ['Der Sessel! Aus dem stehe ich nicht wieder auf.'],
  shelf: ['So viele Bücher! Hast du die alle gelesen?'], chest: ['Was hast du denn in der Truhe? Schätze?'], rug: ['Der Teppich macht es gleich gemütlich.'], plant: ['Deine Pflanze gedeiht ja prächtig.'],
  lamp: ['Die Lampe macht ein schönes Licht.'], stove: ['Herrlich warm ist es an deinem Ofen.'],
  tulips: ['Frische Tulpen, das gefällt mir.'], sunflowers: ['Die Sonnenblumen leuchten richtig!'], lavenders: ['Hier duftet es nach Lavendel.'], moonflowers: ['Mondblumen! Die leuchten ja wirklich.'],
};
const PRAISED = Object.keys(PRAISE);
const HELLO = ['Schön hast du es hier{du}!', 'Ich war gerade in der Nähe{du}.', 'Darf ich mich kurz setzen{du}?'], BARE = ['Noch etwas leer hier, aber das wird schon.', 'Hier hallt es ja noch!'];
const KNOCK = ['Klopf, klopf! Jemand da?', 'Hallo? Ich bin es!', 'Klopf, klopf!'], BYE = ['Ich muss dann mal. Bis bald!', 'Schön war es. Bis zum nächsten Mal!'], ASK = ['Danke dir! Komm mich doch auch mal besuchen.', 'Nächstes Mal kommst du zu mir, ja?', 'Schön war es. Besuch mich doch auch mal!'];
const TASTY = ['Mmh, deine {suppe}! Das Rezept brauche ich.', 'Genau das Richtige, so eine {suppe}.', 'So gut kocht nicht mal der Wirt.'];
export const PARTING = 5.5; // Sekunden vor dem Aufbruch verabschiedet er sich
const pick = (list, call, k) => list[Math.floor(hash(call.v, Math.floor(call.from * 5), k) * list.length)];

export const knock = (call) => pick(KNOCK, call, 1);
export const tasty = (call, soup) => pick(TASTY, call, 2).replace('{suppe}', soupName(soup));
/** Alles, was dem Gast zu diesem Haus {items, owned, tenant} einfällt, in fester Reihenfolge. */
export function remarks(call, { items, owned, tenant }) {
  const luck = (k) => hash(call.v, Math.floor(call.from * 5), 20 + PRAISED.indexOf(k)), kinds = PRAISED.filter((k) => items.some((o) => o.k === k)).sort((a, b) => luck(a) - luck(b)).slice(0, 3);
  return [pick(HELLO, call, 3).replace('{du}', owned && owned !== 'dir' ? `, ${owned}` : ''), ...kinds.map((k) => pick(PRAISE[k], call, 4)), ...(kinds.length < 3 ? [pick(BARE, call, 4)] : []), ...(tenant ? [`Und ${tenant} wohnt jetzt bei dir? Wie schön!`] : [])];
}
/** Was der Gast gerade sagt: here sind die Sekunden seit seiner Ankunft, left die bis zum Aufbruch, asks: lädt er zu sich ein? null: nichts. */
export function murmur(call, home, here, left, asks) {
  if (left < PARTING) return { text: pick(asks ? ASK : BYE, call, 5), key: `b${call.from}` };
  const n = Math.floor((here - 2) / WORDS), text = here >= 2 && (here - 2) % WORDS < SAID && left > SAID * 2 ? remarks(call, home)[n] : undefined;
  return text ? { text, key: `b${call.from}-${n}` } : null;
}
