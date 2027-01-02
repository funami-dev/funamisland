// Einkaufen in der Bäckerei: Geldbeutel, Waren und was der Bäcker sagt. Ohne Bild und Bedienung, die stehen in main.js.
// Taler muss man nicht verdienen: Jeden Spieltag ist der Beutel wieder voll.
import { hash } from './noise.js';

export const FULL = 10; // so viele Taler sind morgens im Beutel
export const MOST = 12; // so viele Happen kann man tragen
const DAY = 8 * 60e3; // ein Spieltag, in Millisekunden

/** Waren: Preis in Talern und wie oft man davon essen kann. Neue einfach anfügen, die Bilder stehen in look.js (HELD). */
export const GOODS = {
  roll: { name: 'Brötchen', price: 1, bites: 1, ask: 'Ein Brötchen, bitte.', eat: 'Brötchen essen' },
  bread: { name: 'Brot', price: 3, bites: 4, ask: 'Ein Brot, bitte.', eat: 'Scheibe Brot essen' },
  cake: { name: 'Kuchen', price: 2, bites: 2, ask: 'Ein Stück Kuchen, bitte!', eat: 'Kuchen essen' }, // nur, solange Mehl vom Gut da ist
};
const KINDS = Object.keys(GOODS), whole = (v, most) => Math.max(0, Math.min(most, Math.floor(Number(v)) || 0));

/** Macht aus Gespeichertem einen gültigen Beutel. {coins, since: seit wann der Tag läuft, bag: {Ware: Happen}} */
export function cleanPurse(data, now = Date.now()) {
  if (!data || typeof data !== 'object') return { coins: FULL, since: now, bag: Object.fromEntries(KINDS.map((k) => [k, 0])) };
  const bag = {};
  let room = MOST;
  for (const k of KINDS) room -= bag[k] = whole(data.bag?.[k], room);
  const since = Number(data.since);
  return { coins: whole(data.coins, FULL), since: since > 0 && since <= now ? since : now, bag };
}
/** Füllt den Beutel, wenn ein Spieltag um ist. Sagt, ob sich etwas geändert hat. */
export function refill(purse, now = Date.now()) {
  if (now - purse.since < DAY) return false;
  Object.assign(purse, { coins: FULL, since: now });
  return true;
}
const carried = (purse) => KINDS.reduce((n, k) => n + (purse.bag[k] ?? 0), 0);
/** Warum man etwas gerade nicht kaufen kann, sonst null. */
export function hurdle(purse, k) {
  if (purse.coins < GOODS[k].price) return 'Dafür reichen deine Taler nicht. Morgen hast du wieder welche.';
  return carried(purse) + GOODS[k].bites > MOST ? 'Mehr kannst du nicht tragen. Iss erst etwas.' : null;
}
/** Kauft eine Ware, wenn nichts im Weg steht. */
export function buy(purse, k) {
  if (hurdle(purse, k)) return false;
  purse.coins -= GOODS[k].price; purse.bag[k] += GOODS[k].bites;
  return true;
}
/** Was als Nächstes gegessen wird, null bei leeren Händen. */
export const holds = (purse) => KINDS.find((k) => purse.bag[k] > 0) ?? null;
/** Isst einen Happen und sagt, wovon. */
export function eat(purse) {
  const k = holds(purse);
  if (k) purse.bag[k]--;
  return k;
}

const SOLD = {
  roll: ['Bitte schön, ganz frisch!', 'Noch warm. Lass es dir schmecken!', 'Eins mit extra Kruste für dich.', 'Hier, das knusprigste von heute.'],
  bread: ['Vorsicht, noch heiß!', 'Ein gutes Roggenbrot. Das hält eine Weile.', 'Heute früh um vier gebacken.', 'Hör mal, wie die Kruste knackt!'],
  cake: ['Mit Mehl von unserem Gut!', 'Zwei Gabeln? Ist ja ein großes Stück.', 'Der geht heute weg wie nichts.', 'Mit Kirschen. Das beste Rezept der Insel.'],
};
/** Was der Bäcker beim Verkaufen sagt. level: wie gut man sich kennt, turn: der wievielte Kauf. */
export function serve(v, k, level, turn, name) {
  const list = SOLD[k], line = list[(turn + Math.floor(hash(v.id, 9, 77) * list.length)) % list.length];
  return level > 1 && name && turn % 3 === 0 ? `Für dich doch immer, ${name}!` : line;
}
