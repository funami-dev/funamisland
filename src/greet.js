// Was Bewohner antworten, wenn man sie grüßt. Je besser man sich kennt, desto mehr erzählen sie.
import { hash } from './noise.js';
import { doing } from './people.js';
import { news } from './talk.js';

const SHY = ['Moin.', 'Hm? Ach so, hallo.', 'Tag auch.', 'Moin. Neu hier?'];
const SEEN = ['Ach, du wieder! Moin.', 'Hallo! Dich hab ich doch schon gesehen.', 'Na, gefällt dir unsere Insel?', 'Moin moin!'];
const WARM = ['Schön, dich zu sehen{du}!', 'Moin{du}! Alles gut?', 'Da bist du ja{du}!'];
const DREAMS = ['Als Kind wollte ich Pirat werden.', 'Einmal will ich ganz um die Welt segeln.', 'Ich schreibe heimlich Gedichte.', 'Irgendwann baue ich mir ein eigenes Boot.', 'Ich würde so gern Geige spielen können.', 'Ich zähle abends die Sterne. Bis ich einschlafe.', 'Ich habe mal eine Flaschenpost gefunden.', 'Am liebsten hätte ich einen Hund.'];
const FEARS = ['Sag es keinem: Ich kann nicht schwimmen.', 'Bei Gewitter ziehe ich die Decke über den Kopf.', 'Ich habe Angst vor Möwen. Lach nicht!', 'Im Dunkeln gehe ich ungern am Wald vorbei.', 'Auf der Fähre wird mir immer schlecht.', 'Ich verliere ständig meine Schlüssel.'];
const PLACES = ['Am schönsten ist es früh am Steg, ganz allein.', 'Kennst du die Ruine? Da ist es abends so still.', 'Ich sitze gern am See und schaue den Enten zu.', 'Vom Strand aus sieht man die schönsten Wolken.', 'Im Gasthaus am Fenster, das ist mein Platz.'];

/** Persönliches, für jeden etwas anderes. */
function secrets({ who, id }) {
  const mine = (list, k) => list[Math.floor(hash(id, k, 77) * list.length)], out = [mine(DREAMS, 1), mine(PLACES, 2), mine(FEARS, 3)];
  if (who.partner) out.push(`Ohne ${who.partner.who.first} wäre ich verloren.`);
  if (who.sibling) out.push(`${who.sibling.who.first} und ich, wir zanken uns seit der Wiege.`);
  if (who.friends.length) out.push(`Auf ${who.friends[0].who.first} kann ich mich immer verlassen.`);
  if (who.rival) out.push(`Mit ${who.rival.who.first} rede ich nicht. Frag nicht, warum.`);
  return out;
}

/** Eigener Gruß. */
export const hello = (v, level, hour) => `${hour < 10 ? 'Guten Morgen' : hour > 18 ? 'Guten Abend' : 'Moin'}${level ? `, ${v.who.first}` : ''}!`;

/**
 * Antworten auf einen Gruß, nacheinander gesprochen. level: 0 fremd, 1 vom Sehen, 2 bekannt, 3 gut bekannt.
 * turn zählt, wie oft man ihn schon gegrüßt hat, damit er nicht jedes Mal dasselbe sagt. name ist der Name des Spielers.
 */
export function reply(v, level, turn, name, env) {
  const { who } = v, from = (list) => list[(turn + Math.floor(hash(v.id, 5, 77) * list.length)) % list.length], du = name ? `, ${name}` : '';
  if (v.asleep && v.place.inside) return ['Zzz ...'];
  if (level === 0) return [from(SHY), `Ich bin ${who.first}, ${who.job}.`];
  if (level === 1) return [from(SEEN), news(v, turn, env)];
  const now = doing(v, env.towns), first = from(WARM).replace('{du}', du);
  if (level === 2) return [first, turn % 2 ? news(v, turn, env) : now.startsWith('auf dem') || now.startsWith('wartet') ? `Ich bin gerade ${now.startsWith('wartet') ? 'am Warten auf die Fähre' : now}.` : 'Setz dich doch einen Moment dazu.'];
  return [first, from(secrets(v))];
}
