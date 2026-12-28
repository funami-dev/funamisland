// Soziales Leben: wer zu wem gehört, wer wen besucht und wer unterwegs stehen bleibt, um zu reden.
// Alles folgt aus Startwert und Uhr. Hier gelten dieselben Regeln wie in routine.js: kein Math.random, keine ungenauen Funktionen.
import { hash, rng } from './noise.js';
import { hypot } from './exact.js';

export const LINE = 3.25; // so lange steht ein Satz, in Sekunden
const TALK = LINE * 4, REST = 60 * 4; // Dauer eines Gesprächs in Sekunden, danach so viele Takte Pause
const SLOT = 2.2; // Stunden, in die Besuche eingeteilt sind

/** Stiftet Beziehungen. cards wie in introduce(); danach kennt person.who: partner, sibling, friends, rival (alles Bewohner). */
export function relate(cards, seed) {
  const rand = rng(seed * 11 + 9), all = cards.map((c) => c.person), away = (a, b) => hypot(a.who.house.x - b.who.house.x, a.who.house.y - b.who.house.y);
  all.forEach((p, i) => { p.id = i; Object.assign(p.who, { partner: null, sibling: null, friends: [], rival: null }); });
  for (const a of all) for (const b of all) if (a.id < b.id && a.who.house === b.who.house && !a.who.partner && !b.who.partner && !a.who.sibling && !b.who.sibling) {
    const tie = rand() < (a.woman === b.woman ? 0.2 : 0.8) ? 'partner' : 'sibling';
    a.who[tie] = b; b.who[tie] = a;
  }
  const strangers = (a, b) => a !== b && a.shore === b.shore && a.who.house !== b.who.house && !a.who.friends.includes(b) && a.who.rival !== b;
  // Rivalen: in jedem Dorf zwei vom Markt und noch ein Paar
  for (const shore of new Set(all.map((p) => p.shore))) for (const list of [cards.filter((c) => c.job === 'trader').map((c) => c.person), all]) {
    const free = list.filter((p) => p.shore === shore && !p.who.rival), a = free[Math.floor(rand() * free.length)], others = a ? free.filter((b) => strangers(a, b)) : [];
    const b = others[Math.floor(rand() * others.length)];
    if (b) { a.who.rival = b; b.who.rival = a; }
  }
  for (const a of all) {
    const want = 1 + Math.floor(rand() * 2), near = all.map((b) => [away(a, b) + rand() * 25, b]).sort((p, q) => p[0] - q[0]);
    for (const [, b] of near) if (a.who.friends.length < want && b.who.friends.length < 3 && strangers(a, b)) { a.who.friends.push(b); b.who.friends.push(a); }
  }
}

/** Lust zweier Freunde auf einen Besuch, kleiner heißt mehr; 1, wenn keiner den anderen besuchen kann. */
const urge = (a, b, key) => ((a.roams && (b.roams || b.homely)) || (b.roams && a.homely) ? hash(Math.min(a.id, b.id), Math.max(a.id, b.id), key) : 1);
const keenest = (p, key) => p.who.friends.reduce((best, f) => { const r = urge(p, f, key); return r < best[0] ? [r, f] : best; }, [0.5, null]);
/** Ist er mit einem Freund verabredet? Liefert den Gastgeber (auch sich selbst) oder null. Beide Freunde kommen zum selben Ergebnis. */
export function date(me, day, hour) {
  const key = day * 16 + Math.floor(hour / SLOT), [r, f] = keenest(me, key);
  if (!f || keenest(f, key)[1] !== me) return null; // der andere hat Besseres vor
  const first = me.id < f.id ? me : f, second = first === me ? f : me;
  return !first.roams ? first : !second.roams ? second : r < 0.25 ? first : second; // wer im Laden steht, bekommt Besuch
}

/** Mögen die beiden gerade reden? */
const willing = (a, b, day, hour) => a.who.rival !== b && hash(Math.min(a.id, b.id), Math.max(a.id, b.id) + 500, day * 12 + Math.floor(hour / 2)) < (a.who.friends.includes(b) ? 0.9 : a.who.partner === b || a.who.sibling === b ? 0.5 : 0.4);

/** Wer sich auf dem Weg begegnet, bleibt vielleicht stehen. Einmal je Sekunde, beats zählt die Takte des Tages. */
export function mingle(people, beats, day, hour) {
  if (hour > 19.5 || hour < 6) return;
  const free = people.filter((p) => p.idle(beats));
  for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) {
    const a = free[i], b = free[j], p = a.stands, q = b.stands;
    if (Math.abs(p[0] - q[0]) > 0.95 || Math.abs(p[1] - q[1]) > 0.95 || !a.idle(beats) || !b.idle(beats) || !willing(a, b, day, hour)) continue;
    a.meet(b, TALK, beats + REST, day * 2000 + beats); b.meet(a, TALK, beats + REST, day * 2000 + beats);
  }
}

/** Worte für das Kärtchen. */
export function ties({ who }) {
  const name = (p) => `${p.who.first} ${p.who.family}`, out = [];
  if (who.friends?.length) out.push(`Befreundet mit ${who.friends.map(name).join(' und ').replace(/ und (?=.* und )/g, ', ')}`);
  if (who.rival) out.push(`Geht ${name(who.rival)} aus dem Weg`);
  return out;
}
/** 'mit seiner Frau Svea' oder null. */
export function household({ who }) {
  const p = who.partner ?? who.sibling, its = who.woman ? 'ihr' : 'sein';
  if (!p) return null;
  return `mit ${its}${p.who.woman ? 'er' : 'em'} ${who.partner ? (p.who.woman ? 'Frau' : 'Mann') : p.who.woman ? 'Schwester' : 'Bruder'} ${p.who.first}`;
}
