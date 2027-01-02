// Was Spiel und Server gemeinsam haben: Regeln, Uhr und Nachrichten.
// Alle Nachrichten sind JSON mit dem Feld t. Positionen sind Kacheln, auf Hundertstel gerundet.
//
// Server -> Spiel   insel {seed, epoch, now, sum, world}  gleich nach dem Verbinden
//                   da    {id, x, y, others, homes}    man ist auf der Insel, others: [{id, look, x, y, act, h, tier}], homes: alle bewohnten Häuser wie bei haus
//                   neu   {id, look, x, y, act, h, tier}  jemand kommt dazu oder ändert sein Aussehen
//                   geh   {id, x, y}                   jemand ist gelaufen
//                   tut   {id, act}                    jemand setzt sich, legt sich hin, angelt, fährt Fähre (act siehe cleanAct) oder steht auf (null)
//                   sag   {id, text}                   jemand in der Nähe sagt etwas, auch man selbst: erst dann erscheint die Sprechblase
//                   hat   {id, h}                      jemand hat etwas in der Hand (siehe HELD)
//                   tier  {id, n, m, ...}              jemand beschäftigt sich mit einem Tier (siehe cleanPet); geht auch an den Absender, damit alle dieselbe Reihenfolge sehen
//                   haus  {n, name, items, pet, beds, soup, mine}  wer im leeren Haus Nummer n wohnt und wie es eingerichtet ist (pack in home.js), pet: Name des Tiers dort; name leer: wieder frei; mine: es ist das eigene. Wer nicht einziehen darf, bekommt so den wahren Stand
//                   beet  {n, beds, id}               Stand der Beete bei Haus n (siehe garden.js), id: wer dort gerade etwas getan hat
//                   topf  {n, soup, a, id, v}        Suppentopf in Haus n (siehe harvest.js), id und a: wer was getan hat, v: Nummer des Bewohners, der zu Gast isst
//                   besuch {calls}                   welche Bewohner wann wen besuchen (siehe calls.js), steht auch in da
//                   museum {got, id, k}              Bestand des Museums (siehe museum.js), id und k: wer gerade was geschenkt hat; der Bestand steht auch in da
//                   post  {slips} oder {n, ok}         Zettel für das eigene Haus [{name, text, at}], oder ob der eigene Zettel in den Kasten von Haus n gepasst hat (siehe post.js)
//                   gut   {cells, silo, machines}       Stand des Guts nach dem Ankommen (packGut in estate.js)
//                   fahr  {m, x, y, a, w, k, at}    Maschine m ist gefahren, w: dabei bearbeitete Zellen, k: Sorte, at: Zeitpunkt
//                   feld  {c}                       Zellen richtiggestellt: [[Nummer, Zustand, Zeitpunkt der Saat]]
//                   hof   {a, m, yard}              jemand hat auf dem Hof gehandelt: kuppeln, füllen, laden, Ballen, mahlen, schmücken (yard in estate.js)
//                   weg   {id}                         jemand geht
//                   halt  {x, y}                       Schritt abgelehnt, zurück an diese Stelle
// Spiel -> Server   rein  {key, own, look, x, y, act}  Figur betritt die Insel, key ist geheim und je Seite neu, own ist geheim und bleibt im Browser: damit gehört einem ein Haus; act nur, wenn sie nach einem Funkloch noch auf der Fähre sitzt
//                   geh   {x, y}                       höchstens alle SEND_MS; von der Fähre aus: aussteigen
//                   tut   {act}
//                   sag   {text}
//                   hat   {h}
//                   tier  {n, m, x, y, r, an}
//                   haus  {n, items, pet}           in Haus n einziehen oder umziehen, das eigene umräumen oder ein Tier aufnehmen
//                   beet  {n, i, a, k}               am Beet i von Haus n arbeiten (tend in garden.js): gießen darf jeder, pflanzen und ernten nur der Besitzer
//                   topf  {n, a, v}                 in Haus n Suppe kochen (nur der Besitzer) oder essen (stew in harvest.js); beim Essen ist v die Nummer eines Bewohners, dem der Besitzer aufträgt
//                   besuch {v, way}                 Bewohner v kommt ins eigene Haus, way: Weg in Stunden (invite in calls.js); heim: stattdessen klopft man bei ihm und er kommt nach Hause (host)
//                   museum {k}                      dem Museum etwas schenken, von jeder Art nur einmal
//                   zettel {n, text}                in den Briefkasten von Haus n werfen
//                   post  {at}                      Zettel bis zum Zeitpunkt at sind angekommen, der Server vergisst sie
//                   look  {look}
//                   fahr  {x, y, a, w, k}           am Steuer: Standort, Winkel, bearbeitete Zellen und Sorte; höchstens alle SEND_MS
//                   hof   {a, m, w}                 auf dem Hof handeln (yard in estate.js)

import { FLEET, SEATS } from './ferry.js';
import { MACHINES } from './estate.js';

/** Fassung der Weltgestaltung. Erhöhen, sobald derselbe Startwert eine andere Insel oder andere begehbare Stellen ergibt: Der Server vermisst dann neu. */
export const WORLD = 14;
/** Server bei Cloudflare und die einfache Adresse bei Vercel, die nur die Seite durchreicht (vercel.json). */
export const SERVER = 'https://funamisland.dw-a6b.workers.dev', HOME = 'https://funamisland.vercel.app';
export const MAX_PLAYERS = 20;
export const SPEED = 3; // Kacheln pro Sekunde
export const SEND_MS = 200;
export const PING = 'ping', PONG = 'pong';

/** Gründe, aus denen der Server die Verbindung beendet; diese Fälle versucht das Spiel nicht erneut. */
export const CLOSED = { unknown: 4004, full: 4001, replaced: 4002, refused: 4008 };

const START = 12; // Uhrzeit, zu der eine gemeinsame Insel beginnt
const MS_PER_HOUR = 20000; // ein Tag dauert acht Minuten
/** Spielstunden seit dem ersten Tag einer gemeinsamen Insel. */
export const hoursAt = (now, epoch) => START + Math.max(0, now - epoch) / MS_PER_HOUR;

export const round = (v) => Math.round(v * 100) / 100;
export const ISLAND = /^[a-z2-9]{12}$/; // Kennung im Einladungslink

export const SAY_MAX = 80; // Zeichen je Sprechblase
export const HEAR = 30; // Kacheln, so weit hört man einander
/** Text einer Sprechblase: eine Zeile ohne Steuerzeichen und Zeichentürme, leer wenn nichts übrig bleibt. */
export function cleanText(text, most = SAY_MAX) {
  if (typeof text !== 'string') return '';
  const line = text.replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cs}\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, '').replace(/(\p{Mn}{2})\p{Mn}+/gu, '$1');
  return [...line.trim()].slice(0, most).join('').trim();
}

/** Was eine Figur im Stehen tut: {s} ist die Nummer eines Platzes aus places(), {x, y} ein Schwimmer in der Nähe,
 * {f, p} Platz p auf der Fähre f, {m, p} Platz p auf der Maschine m, sonst null. */
export function cleanAct(act, x, y) {
  if (!act || typeof act !== 'object') return null;
  if (Number.isInteger(act.s)) return act.s >= 0 && act.s < 2000 ? { s: act.s } : null;
  if (Number.isInteger(act.f)) return act.f >= 0 && act.f < FLEET && Number.isInteger(act.p) && act.p >= 0 && act.p < SEATS ? { f: act.f, p: act.p } : null;
  if (Number.isInteger(act.m)) return MACHINES[act.m] && Number.isInteger(act.p) && act.p >= 0 && act.p < MACHINES[act.m].seats.length ? { m: act.m, p: act.p } : null;
  const to = { x: round(Number(act.x)), y: round(Number(act.y)) };
  return Math.hypot(to.x - x, to.y - y) < 5 ? to : null;
}

/** Was andere in der Hand sehen: Brot, Brötchen, einen Happen, Gießkanne, Strauß, Suppenteller oder Kescher (net erhoben, swoop im Schwung). Das Stöckchen folgt aus dem Spiel mit dem Hund. */
export const HELD = ['roll', 'bread', 'cake', 'eat', 'can', 'posy', 'bowl', 'net', 'swoop', 'shake', 'fruit'];
export const cleanHeld = (h) => (HELD.includes(h) ? h : '');

export const THROW = 7; // so weit fliegt ein Stöckchen, in Kacheln
const PETS = 100;
/** Umgang mit Tier Nummer n: 'knie' streicheln (r: es rollt sich auf den Rücken), 'mit' läuft mir nach, 'spiel' ich spiele Apportieren,
 * 'wurf' Stöckchen nach x, y, der Hund bringt es Spieler an, 'weg' es gehört mir nicht mehr. x, y ist sonst die Stelle des Tiers. */
export function cleanPet(msg, x, y) {
  if (!msg || typeof msg !== 'object' || !Number.isInteger(msg.n) || msg.n < 0 || msg.n >= PETS || !['knie', 'mit', 'spiel', 'wurf', 'weg'].includes(msg.m)) return null;
  const { n, m } = msg;
  if (m === 'weg') return { n, m };
  const to = { n, m, x: round(Number(msg.x)), y: round(Number(msg.y)) };
  if (!(Math.hypot(to.x - x, to.y - y) < (m === 'wurf' ? THROW + 1 : 15))) return null;
  if (m === 'knie') to.r = msg.r === true;
  if (m === 'wurf') to.an = Number.isInteger(msg.an) ? msg.an : 0;
  return to;
}
