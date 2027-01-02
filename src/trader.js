// Das Händlerboot: wann es kommt, wo es anlegt und was es gegen Strandfunde tauscht. Ohne Bild, das malt objects/trader.js.
// Fahrplan und Angebot folgen aus Startwert und Uhr, damit alle auf einer Insel dasselbe Boot sehen. Tauschen kann jeder für sich.
import { FINDS } from './beach.js';
import { cos, hypot, sin } from './exact.js';
import { hash, rng } from './noise.js';

export const EVERY = 2; // jeden wievielten Inseltag es kommt
export const TRIP = 1.3; // Spielstunden vom Horizont bis zum Steg
export const LONG = 5.2, WIDE = 1.8, REACH = 46; // Maße in Kacheln; so weit draußen taucht es auf
const SIDE = 3.3, BACK = 8.2, RAMP = 0.3; // Liegeplatz seitlich und entlang des Stegs, Anteil der Fahrt zum Anfahren

/** Tauschware: worth ist der Wert in Herzmuscheln. Möbel stehen in objects/furniture.js (ware), Kleidung in look.js (sold). */
export const WARES = {
  hammock: { name: 'Hängematte', worth: 9 }, clock: { name: 'Standuhr', worth: 12 }, globe: { name: 'Globus', worth: 9 }, ship: { name: 'Buddelschiff', worth: 7 },
  coral: { name: 'Korallenlampe', worth: 10 }, carpet: { name: 'Orientteppich', worth: 11 }, parrot: { name: 'Papagei', worth: 12 }, gong: { name: 'Gong', worth: 8 },
  captain: { name: 'Kapitänsmütze', worth: 8, wear: ['hat', 6] }, tricorn: { name: 'Dreispitz', worth: 10, wear: ['hat', 7] }, shells: { name: 'Muschelkranz', worth: 7, wear: ['hat', 8] },
  sailor: { name: 'Matrosenhemd', worth: 9, wear: ['top', 5] },
};
const KINDS = Object.keys(WARES), HOUSE = KINDS.filter((k) => !WARES[k].wear), CLOTHES = KINDS.filter((k) => WARES[k].wear), MOST = 20;
const COINS = { cockle: 1, snail: 1, wood: 1, glass: 2, scallop: 2, starfish: 2 }; // Flaschenpost und Sternsplitter behält man lieber

// --- Gespeichertes: {own: {Ware: Anzahl}, when: bei welchem Besuch, got: was man da schon getauscht hat} ---
export function cleanTrade(o) {
  const count = (k) => Math.max(0, Math.min(WARES[k].wear ? 1 : MOST, Math.floor(Number(o?.own?.[k])) || 0));
  return { own: Object.fromEntries(KINDS.map((k) => [k, count(k)])), when: typeof o?.when === 'string' ? o.when.slice(0, 90) : '', got: (Array.isArray(o?.got) ? o.got : []).filter((k) => Object.hasOwn(WARES, k)).slice(0, 8) };
}
/** Gehört einem dieses Kleidungsstück? Was nicht vom Händler stammt, gehört allen. */
export const wears = (trade, part, i) => { const k = CLOTHES.find((c) => WARES[c].wear[0] === part && WARES[c].wear[1] === i); return !k || trade.own[k] > 0; };

/** Die vier Angebote eines Besuchs: [{k, price: {Fund: Anzahl}}]. Kleidung, die man schon hat, wird gegen ein Möbel ausgewechselt. */
export function offers(seed, n, trade) {
  const r = rng(Math.floor(hash(seed, n, 71) * 2 ** 31) + 1), mix = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const house = mix(HOUSE), clothes = mix(CLOTHES), fund = Object.keys(COINS), price = {};
  for (const k of KINDS) { // der Preis hängt nicht davon ab, was man schon hat
    const [a, b] = mix(fund), v = WARES[k].worth;
    price[k] = { [a]: Math.max(1, Math.round(v * 0.55 / COINS[a])), [b]: Math.max(1, Math.round(v * 0.45 / COINS[b])) };
  }
  const cloth = clothes.filter((k) => !trade.own[k] || trade.got.includes(k)).slice(0, 1);
  return [...house.slice(0, 4 - cloth.length), ...cloth].map((k) => ({ k, price: price[k] }));
}
export const costs = (price) => Object.entries(price).map(([k, n]) => `${n} ${n === 1 ? FINDS[k].name : FINDS[k].n}`);
/** Warum man gerade nicht tauschen kann, sonst null. */
export function hurdle({ k, price }, found, trade) {
  if (trade.got.includes(k)) return 'Davon hatte ich nur eins dabei.';
  if (trade.own[k] >= MOST) return 'Davon hast du wirklich genug.';
  const lack = Object.entries(price).filter(([f, n]) => found[f] < n).map(([f, n]) => costs({ [f]: n - found[f] })[0]);
  return lack.length ? `Dir fehlen noch ${lack.join(' und ')}.` : null;
}
/** Tauscht, wenn nichts im Weg steht. */
export function swap(offer, found, trade) {
  if (hurdle(offer, found, trade)) return false;
  for (const [f, n] of Object.entries(offer.price)) found[f] -= n;
  trade.own[offer.k]++; trade.got.push(offer.k);
  return true;
}

const WHO = ['Jorinde', 'Hinnerk', 'Smilla', 'Ruben', 'Philippa', 'Knut'];
export const trader = (seed) => WHO[Math.floor(hash(seed, 72) * WHO.length)];
const HELLO = ['Muscheln gegen Schätze! Sieh dich um.', 'Von weit her, und nur heute hier!', 'Geld? Nein danke. Aber schöne Muscheln nehme ich gern.', 'Alles echt, alles fast gar nicht nass geworden!', 'Meine Tante sammelt Seesterne. Hast du welche?'];
export const hello = (seed, n) => HELLO[Math.floor(hash(seed, n, 73) * HELLO.length)];

/**
 * Liegeplatz und Fahrplan.
 * @param {object[]} piers   Stege; am zweiten ist mehr Platz, am ersten liegen die Fischerboote
 * @param {object|null} line Fahrplan der Fähren (timetable), das Boot weicht ihnen aus
 */
export function voyage(piers, land, line) {
  const pier = piers.at(-1), { from, out } = pier, beside = (s, t) => [from[0] + out[1] * s + out[0] * t, from[1] - out[0] * s + out[1] * t];
  const deep = (s) => Math.max(...[BACK - LONG / 2, BACK, BACK + LONG / 2].map((t) => land.coast(...beside(s, t))));
  const side = piers.length > 1 ? (deep(SIDE) < deep(-SIDE) ? SIDE : -SIDE) : 0, head = pier.length + 2.8; // ohne Fähren liegt es vor Kopf
  const berth = side ? beside(side, BACK) : beside(0, head), spot = side ? beside(Math.sign(side) * 1.9, pier.length + 0.5) : beside(0.9, pier.length + 1);
  // Erst geradeaus vom Steg weg, dann dorthin, wo am meisten Wasser ist
  const turn = (a) => [out[0] * cos(a) - out[1] * sin(a), out[1] * cos(a) + out[0] * sin(a)];
  const point = (a, d) => { const u = Math.min(d, 9), v = Math.max(0, d - 9), w = turn(a); return [berth[0] + out[0] * u + w[0] * v, berth[1] + out[1] * u + w[1] * v]; };
  const worst = (a) => { let m = -Infinity; for (let d = 5; d <= REACH; d++) m = Math.max(m, land.coast(...point(a, d))); return m; };
  const course = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2].map((a) => [worst(a) < -3.5 ? 0 : worst(a) + 99, a]).sort((a, b) => a[0] - b[0])[0][1];
  const at = (d) => { let x = 0, y = 0; for (const e of [-2, -1, 0, 1, 2]) { const p = point(course, Math.max(0, d + e)); x += p[0] / 5; y += p[1] / 5; } return d < 2 ? point(course, d) : [x, y]; };
  const ease = (u) => REACH * (u < RAMP ? u * u / (2 * RAMP) : u - RAMP / 2) / (1 - RAMP / 2);

  /** Kleinster Abstand zu einer Fähre, wenn es zu dieser Stunde ab- oder anlegt. */
  const clear = (hour, sign) => {
    let least = Infinity;
    for (let u = 0.1; line && u <= 1; u += 0.02) { const p = at(ease(u)); for (const k of [0, 1]) { const q = line.at(hour + sign * u * TRIP, k); least = Math.min(least, hypot(p[0] - q[0], p[1] - q[1])); } }
    return least;
  };
  const best = (a, b, sign) => { let hour = a, most = -1; for (let h = a; h <= b; h += 0.1) { const c = Math.min(clear(h, sign), 9); if (c > most + 1e-9) { most = c; hour = h; } } return hour; };
  const lands = best(7.5, 10.5, -1), leaves = best(18, 20.5, 1);

  /** Wo ist es zu dieser Stunde seit dem ersten Tag? null: auf See, sonst {d: Entfernung vom Liegeplatz, state: 'kommt', 'da' oder 'geht'}. */
  function where(hours) {
    const day = Math.floor(hours / 24), t = hours - day * 24;
    if (((day % EVERY) + EVERY) % EVERY || t < lands - TRIP || t > leaves + TRIP) return null;
    return t < lands ? { d: ease((lands - t) / TRIP), state: 'kommt' } : t <= leaves ? { d: 0, state: 'da' } : { d: ease((t - leaves) / TRIP), state: 'geht' };
  }
  /** Stelle und Bug: Es legt mit dem Bug zum Land an, setzt beim Ablegen zurück und dreht dann. */
  function pose({ d, state }) {
    const p = at(d), a = at(Math.max(0, d - 2)), b = at(d + 2), l = hypot(b[0] - a[0], b[1] - a[1]) || 1, back = [(a[0] - b[0]) / l, (a[1] - b[1]) / l];
    const k = state === 'geht' ? Math.max(0, Math.min(1, (d - 6) / 9)) : side ? 0 : Math.max(0, 1 - d / 8) / 2, w = k * k * (3 - 2 * k) * Math.PI;
    return { x: p[0], y: p[1], heading: side || state !== 'geht' ? [back[0] * cos(w) - back[1] * sin(w), back[0] * sin(w) + back[1] * cos(w)] : [-back[0], -back[1]] };
  }
  return { where, pose, spot, berth, lands, leaves, clear, pier: piers.length - 1 };
}
