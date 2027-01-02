// Post: Bewohner schreiben Briefe, auf gemeinsamen Inseln werfen Mitspieler Zettel ein.
// Gelesenes und Ungelesenes liegt im Browser. Zettel bewahrt der Server nur auf, bis der Besitzer sie bekommen hat.
import { cleanText } from './protocol.js';

export const SLIP = 120; // Zeichen je Zettel
export const BOX = 8, EACH = 3; // so viele Zettel warten höchstens in einem Kasten, so viele davon von einem Absender
const KEEP = 20; // so viele Briefe hebt der Browser auf

// --- Im Browser: {met: Inseln, auf denen man schon begrüßt wurde, list: [{seed, from, text, at, seen, id}]}, at: ab wann er im Kasten liegt ---

const cleanLetter = (o) => (o && Number.isInteger(o.seed) && Number.isFinite(o.at) && cleanText(o.from, 60) && cleanText(o.text, 200)
  ? { seed: o.seed, from: cleanText(o.from, 60), text: cleanText(o.text, 200), at: o.at, seen: o.seen === true, ...(Number.isFinite(o.id) && { id: o.id }) } : null);
export const cleanLetters = (o) => ({ met: (Array.isArray(o?.met) ? o.met : []).filter(Number.isInteger).slice(-50), list: (Array.isArray(o?.list) ? o.list : []).map(cleanLetter).filter(Boolean).slice(-KEEP) });
/** Legt einen Brief dazu. Wird es zu viel, geht zuerst Gelesenes verloren. false: Er liegt schon da. */
export function drop(post, letter) {
  const l = cleanLetter({ seen: false, ...letter });
  if (!l || (l.id !== undefined && post.list.some((o) => o.id === l.id && o.from === l.from && o.text === l.text))) return false;
  post.list.push(l);
  while (post.list.length > KEEP) post.list.splice(Math.max(0, post.list.findIndex((o) => o.seen)), 1);
  return true;
}
/** Was auf dieser Insel im Kasten liegt, Ungelesenes zuerst, sonst Neues vor Altem. */
export const inBox = (post, seed, now) => post.list.filter((o) => o.seed === seed && o.at <= now).sort((a, b) => a.seen - b.seen || b.at - a.at);
/** Hat einem dieser Bewohner schon geschrieben, ohne dass man es gelesen hat? */
export const pending = (post, seed, from) => post.list.some((o) => o.seed === seed && o.from === from && !o.seen);

// --- Was Bewohner schreiben. r: Zufallszahl von 0 bis 1 ---

const pick = (list, r) => list[Math.floor(r * list.length)];
const WELCOME = ['Willkommen in der Nachbarschaft! Wenn du etwas brauchst, klopf einfach.', 'Schön, dass in dem Haus wieder Licht brennt. Auf gute Nachbarschaft!'];
const THANKS = ['Danke für die Blumen! Sie stehen am Fenster, und jeder fragt, von wem sie sind.', 'Deine Blumen duften durch das ganze Haus. Danke!', 'Mir hat lange keiner mehr Blumen geschenkt. Danke dir!'];
const FRUITS = ['Danke für das Obst! Es hat genau so lange gehalten, bis ich zu Hause war.', 'Frisch vom Baum schmeckt es doch am besten. Danke!'];
const VISIT = ['Es war schön bei dir. Ich habe zu Hause alles erzählt.', 'Danke, dass ich bleiben durfte. Beim nächsten Mal bringe ich mehr Zeit mit.'];
const SOUP = ['Deine Suppe war köstlich. Verrätst du mir, was drin war?', 'Von der Suppe träume ich noch. Danke für den Teller!'];
const FEAST = {
  market: ['Heute ist Markttag. Komm doch auf den Platz, alle sind da!'],
  music: ['Heute Abend wird Musik gemacht. Kommst du auch?', 'Vergiss den Musikabend heute nicht. Ich halte dir einen Platz frei.'],
  harvest: ['Heute feiern wir das Erntefest. Ohne dich ist es nur halb so schön!'],
  winter: ['Heute ist Winterfest. Zieh dich warm an und komm!'],
};
const RIPE = ['Ich bin an deinem Garten vorbeigekommen. Da ist etwas reif!', 'Bei dir im Beet steht alles prächtig. Zeit zum Ernten!'];
const CHAT = ['Ich habe heute an dich gedacht. Mehr wollte ich gar nicht sagen.', 'Wenn du mal wieder vorbeikommst, bleib auf ein Wort stehen.', 'Hast du die Möwen heute früh gehört? Was für ein Lärm!', 'Abends sitze ich gern draußen und schaue den Glühwürmchen zu. Probier das mal.', 'Bei mir knarrt seit gestern die Tür. Jetzt weiß jeder, wann ich heimkomme.'];
export const welcome = (r) => pick(WELCOME, r);
export const grateful = (why, r) => pick({ flowers: THANKS, fruit: FRUITS, visit: VISIT, soup: SOUP }[why], r);
/** Ein Brief ohne besonderen Anlass. feast: Kennung des Fests, das heute noch kommt; ripe: ist im Garten etwas reif? */
export const news = (r, feast, ripe) => pick(FEAST[feast] ?? (ripe ? RIPE : CHAT), r);

// --- Auf dem Server: Zettel [{own, name, text, at}] am Haus; own bleibt geheim ---

export const cleanSlips = (list) => (Array.isArray(list) ? list : []).slice(-BOX);
/** Wirft einen Zettel ein. false: Der Kasten ist voll. */
export function slip(home, { own, name, text }, now) {
  const list = cleanSlips(home.slips);
  if (list.length >= BOX || list.filter((o) => o.own === own).length >= EACH) return false;
  home.slips = [...list, { own, name, text, at: Math.max(now, (list.at(-1)?.at ?? 0) + 1) }];
  return true;
}
/** Der Besitzer hat alles bis zum Zeitpunkt at bekommen. */
export function collect(home, at) {
  const list = cleanSlips(home.slips), rest = list.filter((o) => !(o.at <= at));
  home.slips = rest;
  return rest.length < list.length;
}
