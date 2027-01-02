// Strandgut: Jeden Morgen liegt am Strand etwas Neues. Jeder findet seins, gemerkt wird es nur im Browser.
// Ohne Bild, das malt objects/finds.js.
import { hash, rng } from './noise.js';

/** Was angespült wird. often: wie oft im Vergleich, n: für „1 Herzmuschel, 2 Herzmuscheln“. */
export const FINDS = {
  cockle: { name: 'Herzmuschel', n: 'Herzmuscheln', often: 7 }, snail: { name: 'Schneckenhaus', n: 'Schneckenhäuser', often: 5 }, scallop: { name: 'Jakobsmuschel', n: 'Jakobsmuscheln', often: 3 },
  starfish: { name: 'Seestern', n: 'Seesterne', often: 3 }, glass: { name: 'Meerglas', n: 'Meerglas', often: 3 }, wood: { name: 'Treibholz', n: 'Treibholz', often: 4 },
  bottle: { name: 'Flaschenpost', n: 'Flaschen', often: 0 }, star: { name: 'Sternsplitter', n: 'Sternsplitter', often: 0 },
};
const KINDS = Object.keys(FINDS), FULL = 20, COUNT = 26, APART = 3.5, MAIL = 0.45; // so viele Funde am Tag, ihr Abstand, und wie oft eine Flaschenpost dabei ist
export const WISHES = 3; // mehr Wünsche fliegen in einer Nacht nicht mit
const DAWN = 5, TIDE = 8 * 60e3; // um fünf spült die Flut Neues an

// --- Beutel: {Art: Anzahl} ---
export const cleanFinds = (data) => Object.fromEntries(KINDS.map((k) => [k, Math.max(0, Math.min(FULL, Math.floor(Number(data?.[k])) || 0))]));
export const room = (bag, k) => bag[k] < FULL;
export const listing = (bag) => KINDS.filter((k) => bag[k]).map((k) => `${bag[k]} ${bag[k] === 1 ? FINDS[k].name : FINDS[k].n}`).join(', ');

// --- Gezeiten: {isle, n: wievielter Morgen, day: Spieltag dazu, at, got: aufgehobene Nummern, wish: Wünsche der Nacht, stars: Splitter am Strand} ---
const whole = (v, most) => (Number.isInteger(v) && v >= 0 && v <= most ? v : 0);
export function cleanTide(o) {
  return { isle: typeof o?.isle === 'string' ? o.isle.slice(0, 80) : '', n: whole(o?.n, 1e9), day: Number.isInteger(o?.day) ? o.day : 0, at: Number.isFinite(o?.at) ? o.at : 0,
    got: (Array.isArray(o?.got) ? o.got : []).filter(Number.isInteger).slice(0, 60), wish: whole(o?.wish, WISHES), stars: whole(o?.stars, WISHES) };
}
/** Der wievielte Strandtag ist es? hours zählt Stunden seit dem ersten Tag der Insel. */
export const morning = (hours) => Math.floor((hours - DAWN) / 24);
/**
 * Spült Neues an, wenn es Morgen geworden ist. fixed: gemeinsame Insel, dort zählt deren Uhr. Allein beginnt jeder Besuch wieder am ersten Tag,
 * deshalb zählt dort der Browser mit, und nach einer Pause von einem Spieltag ist auch Morgen. Sagt, ob sich etwas geändert hat.
 */
export function turn(tide, { isle, hours, now, fixed }) {
  const day = morning(hours), same = tide.isle === isle, dawn = !same || (fixed ? day !== tide.n : day > tide.day || now - tide.at > TIDE);
  if (!dawn) { const moved = day !== tide.day || now - tide.at > 30e3; tide.day = day; tide.at = now; return moved ? 'kept' : false; }
  Object.assign(tide, { isle, n: fixed ? day : same ? tide.n + 1 : whole(Math.floor(now / TIDE) % 1e6, 1e9), day, at: now, got: [], stars: same ? tide.wish : 0, wish: same ? 0 : tide.wish }); // auf einer anderen Insel muss ein Wunsch erst die Nacht abwarten
  return 'new';
}

/** Kann hier etwas liegen? Flacher, begehbarer Strand, weder im Wasser noch auf der Wiese noch unter einem Steg. */
const sandy = (land, map, x, y) => land.steep(x, y) < 0.2 && land.coast(x, y) > 1 && land.inland(x, y) < -1 && map.free(x, y) && map.height(x, y) < land.height(x, y) + 0.02;
/** Alle Stellen, an denen etwas liegen kann; einmal je Insel. */
export function shore(land, map, half) {
  const out = [];
  for (let y = -half; y <= half; y += 1.25) for (let x = -half; x <= half; x += 1.25) if (sandy(land, map, x, y)) out.push([x, y]);
  return out;
}
/** Was an diesem Morgen daliegt: [{i, k, x, y}]. Gleiche Insel und gleicher Tag ergeben dasselbe. */
export function washed(places, seed, n, stars = 0) {
  const r = rng(Math.floor(hash(seed, n, 41) * 2 ** 31) + 1), out = [], sum = KINDS.reduce((a, k) => a + FINDS[k].often, 0);
  const kind = () => { let q = r() * sum; return KINDS.find((k) => (q -= FINDS[k].often) < 0) ?? 'cockle'; };
  const lay = (i, k) => {
    for (let tries = 0; tries < 30; tries++) {
      const p = places[Math.floor(r() * places.length)];
      if (!p || out.some((o) => Math.hypot(o.x - p[0], o.y - p[1]) < APART)) continue;
      out.push({ i, k, x: p[0], y: p[1] }); return;
    }
  };
  for (let i = 0; i < COUNT; i++) lay(i, kind());
  if (r() < MAIL) lay(COUNT, 'bottle');
  for (let i = 0; i < stars; i++) lay(COUNT + 1 + i, 'star');
  return out;
}

// --- Flaschenpost: Grüße von erfundenen Leuten auf erfundenen Inseln ---
const WHO = ['Jorun', 'Mattis', 'Elin', 'Oke', 'Svea', 'Till', 'Runa', 'Piet', 'Alma', 'Bosse', 'Ida', 'Fiete'], WHERE = ['Möwenstein', 'Kranichholm', 'Sanddorn', 'Silberriff', 'Nebelsund', 'Apfeleiland', 'Hohe Düne', 'Muschelgrund', 'Windhall', 'Klein Lummen'];
const LINES = [
  'Hallo, du da drüben! Bei uns riecht es heute nach Kuchen. Wonach riecht es bei dir?', 'Ich habe die Flasche von unserem höchsten Felsen geworfen. Hat sie weit geschafft, was?',
  'Falls du einen roten Ball findest: Der gehört meinem Hund. Er sagt, du darfst ihn behalten.', 'Heute Nacht habe ich elf Sternschnuppen gezählt. Bei der zwölften bin ich eingeschlafen.',
  'Meine Großmutter sagt, jede Flasche findet den Richtigen. Also hallo, du da!', 'Wenn du am Strand stehst und winkst, dann winke ich zurück. Vielleicht genau jetzt.',
  'Unser Leuchtturm ist frisch gestrichen. Blau-weiß! Alle streiten noch, ob das geht.', 'Es regnet seit drei Tagen. Ich habe Socken gestrickt. Sechs Stück, für eine Katze und mich.',
  'Hier ist es so still, dass man die Krebse laufen hört. Ich dachte, das sollte jemand wissen.', 'Ein Wal ist vorbeigeschwommen. Ich habe ihm deine Insel empfohlen.',
  'Das ist meine neunte Flasche. Auf die achte kam eine Antwort: ein Kiesel. Den habe ich noch.', 'Ich schicke dir ein bisschen Sonne von hier. Gut schütteln!',
  'Wirf die Flasche nicht weg, stell eine Blume hinein. So mache ich es auch.', 'Mein Boot heißt Trudel, weil es sich gern im Kreis dreht. Wie heißt deins?',
];
/** Der Zettel in der Flasche dieses Tages: {from, text}. */
export const message = (seed, n) => { const pick = (list, k) => list[Math.floor(hash(seed, n, k) * list.length)]; return { from: `${pick(WHO, 51)} von der Insel ${pick(WHERE, 52)}`, text: pick(LINES, 53) }; };
