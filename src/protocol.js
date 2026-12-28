// Was Spiel und Server gemeinsam haben: Regeln, Uhr und Nachrichten.
// Alle Nachrichten sind JSON mit dem Feld t. Positionen sind Kacheln, auf Hundertstel gerundet.
//
// Server -> Spiel   insel {seed, epoch, now, sum, world}  gleich nach dem Verbinden
//                   da    {id, x, y, others}           man ist auf der Insel, others: [{id, look, x, y}]
//                   neu   {id, look, x, y}             jemand kommt dazu oder ändert sein Aussehen
//                   geh   {id, x, y}                   jemand ist gelaufen
//                   weg   {id}                         jemand geht
//                   halt  {x, y}                       Schritt abgelehnt, zurück an diese Stelle
// Spiel -> Server   rein  {key, look, x, y}            Figur betritt die Insel, key ist geheim und je Seite neu
//                   geh   {x, y}                       höchstens alle SEND_MS
//                   look  {look}

/** Fassung der Weltgestaltung. Erhöhen, sobald derselbe Startwert eine andere Insel oder andere begehbare Stellen ergibt: Der Server vermisst dann neu. */
export const WORLD = 3;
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
