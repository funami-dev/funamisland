// Gegenbesuch: Wer bei einem war, lädt einen zu sich ein, zeigt sein Zuhause und schenkt einem manchmal Samen.
// Die Einladung und die Samen merkt sich der Browser; dass der Gastgeber dafür heimgeht, regelt host() in calls.js.
import { hash } from './noise.js';
import { PLANTS } from './garden.js';

export const RARE = Object.keys(PLANTS).find((k) => PLANTS[k].rare), GIFT = 3; // seltene Blume, so viele Samen gibt es auf einmal
const MOST = 30;
export const cleanSeeds = (n) => Math.max(0, Math.min(MOST, Math.floor(Number(n)) || 0));
/** Offene Einladung {seed, name: voller Name} oder null. */
export const cleanInvitation = (o) => (o && Number.isInteger(o.seed) && typeof o.name === 'string' && o.name.length < 60 ? { seed: o.seed, name: o.name } : null);
export const fullName = ({ who }) => `${who.first} ${who.family}`;

const COME = ['Komm rein{du}! Schön, dass du da bist.', 'Da bist du ja{du}! Ich zeig dir alles.', 'Willkommen{du}! Schuhe kannst du anlassen.'];
const SIGHTS = {
  fire: ['Hier am Feuer sitze ich abends am liebsten.', 'Das Feuer geht bei mir nie aus. Fast nie.', 'Hier koche ich. Meistens brennt nichts an.'],
  bed: ['Da schlafe ich. Schau nicht so genau hin!', 'Das Bett hat schon meinen Großeltern gehört.', 'Unter dem Bett wohnt eine Maus. Wir vertragen uns.'],
  seat: ['Das ist mein Lieblingsplatz.', 'Hier sitze ich und denke nach. Oder auch nicht.', 'Der Stuhl knarrt, aber er hält.'],
};
const ALONE = ['Ich wohne allein hier. Abends ist es ganz schön still.', 'Allein zu wohnen hat Vorteile: Keiner nascht mir was weg.'];
const NOFRIENDS = ['So viel Besuch bekomme ich sonst nicht.'];
const SEEDS = ['Warte, die sind für dich: Samen von meiner Oma. Die Blumen leuchten nachts!', 'Nimm die Samen mit. Mondblumen, die gibt es in keinem Laden.'];
const BYE = ['Schön, dass du da warst. Komm bald wieder!', 'Danke für den Besuch! Die Tür steht dir offen.'];

/** Rundgang als Liste [{sight, text}], sight: wohin der Gastgeber dazu geht. sights sind die Stellen seines Raums, seeds: schenkt er Samen? */
export function tour(v, sights, name, turn, seeds) {
  const { who } = v, pick = (list, k) => list[Math.floor(hash(v.id, turn, 60 + k) * list.length)], out = [{ text: pick(COME, 0).replace('{du}', name ? `, ${name}` : '') }];
  for (const [i, k] of ['fire', 'bed', 'seat'].filter((q) => sights.some((o) => o.k === q)).entries()) out.push({ sight: sights.find((o) => o.k === k), text: pick(SIGHTS[k], i + 1) });
  const kin = who.partner ?? who.sibling, friends = who.friends ?? [];
  out.push({ text: who.partner ? `Mit ${kin.who.first} wohne ich hier. Ohne ${kin.who.woman ? 'sie' : 'ihn'} wäre es nur halb so schön.` : kin ? `Hier wohne ich mit ${kin.who.first}. Wir sind zusammen aufgewachsen.` : pick(ALONE, 5) });
  out.push({ text: friends.length ? `${friends[0].who.first} kommt oft vorbei. Wir kennen uns schon ewig.` : pick(NOFRIENDS, 6) });
  if (seeds) out.push({ text: pick(SEEDS, 7), seeds: true });
  out.push({ text: pick(BYE, 8) });
  return out;
}
