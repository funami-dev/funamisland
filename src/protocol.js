// Was Spiel und Server gemeinsam haben: Regeln, Uhr und Nachrichten.
// Alle Nachrichten sind JSON mit dem Feld t. Positionen sind Kacheln, auf Hundertstel gerundet.
//
// Server -> Spiel   insel {seed, epoch, now, sum, world}  gleich nach dem Verbinden
//                   da    {id, x, y, others}           man ist auf der Insel, others: [{id, look, x, y, act}]
//                   neu   {id, look, x, y, act}        jemand kommt dazu oder ändert sein Aussehen
//                   geh   {id, x, y}                   jemand ist gelaufen
//                   tut   {id, act}                    jemand setzt sich, legt sich hin, angelt, fährt Fähre (act siehe cleanAct) oder steht auf (null)
//                   sag   {id, text}                   jemand in der Nähe sagt etwas, auch man selbst: erst dann erscheint die Sprechblase
//                   weg   {id}                         jemand geht
//                   halt  {x, y}                       Schritt abgelehnt, zurück an diese Stelle
// Spiel -> Server   rein  {key, look, x, y, act}       Figur betritt die Insel, key ist geheim und je Seite neu; act nur, wenn sie nach einem Funkloch noch auf der Fähre sitzt
//                   geh   {x, y}                       höchstens alle SEND_MS; von der Fähre aus: aussteigen
//                   tut   {act}
//                   sag   {text}
//                   look  {look}

import { FLEET, SEATS } from './ferry.js';

/** Fassung der Weltgestaltung. Erhöhen, sobald derselbe Startwert eine andere Insel oder andere begehbare Stellen ergibt: Der Server vermisst dann neu. */
export const WORLD = 10;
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
export function cleanText(text) {
  if (typeof text !== 'string') return '';
  const line = text.replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cs}\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, '').replace(/(\p{Mn}{2})\p{Mn}+/gu, '$1');
  return [...line.trim()].slice(0, SAY_MAX).join('').trim();
}

/** Was eine Figur im Stehen tut: {s} ist die Nummer eines Platzes aus places(), {x, y} ein Schwimmer in der Nähe,
 * {f, p} Platz p auf der Fähre f, sonst null. */
export function cleanAct(act, x, y) {
  if (!act || typeof act !== 'object') return null;
  if (Number.isInteger(act.s)) return act.s >= 0 && act.s < 2000 ? { s: act.s } : null;
  if (Number.isInteger(act.f)) return act.f >= 0 && act.f < FLEET && Number.isInteger(act.p) && act.p >= 0 && act.p < SEATS ? { f: act.f, p: act.p } : null;
  const to = { x: round(Number(act.x)), y: round(Number(act.y)) };
  return Math.hypot(to.x - x, to.y - y) < 5 ? to : null;
}
