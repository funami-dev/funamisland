// Tagesablauf: wer auf der Insel wohnt, was er wann tut und wo die Orte dafür liegen.
import { villager } from './objects/villager.js';
import { introduce } from './people.js';
import { date as meeting, mingle, relate } from './social.js';
import { VILLAGE } from './plan.js';
import { forecast, wetness, WEATHER } from './weather.js';
import { hash, rng } from './noise.js';
import { cos, hypot, sin } from './exact.js';
import { SEATS, STAY, timetable } from './ferry.js';
import { feastOn } from './feast.js';
import { seasonAt } from './season.js';
import { FAR, HOME } from './calls.js';

const STEP = 0.25; // Punktabstand der Wege in Kacheln
const TICK = 0.25, PER_HOUR = 80; // Schrittweite in Sekunden, Schritte je Spielstunde
const PACE = 15; // Kacheln je Spielstunde, die auch der Langsamste schafft
const MARKET = ['auf dem Markt', 'auf dem Weg zum Markt'];
const HOSTS = ['inn', 'shop', 'bakery', 'townhall', 'church', 'watermill', 'museum']; // dort ist tagsüber immer jemand
const STUCK = ['inn', 'traveller', 'watch', 'fisher']; // haben nie Zeit für Besuche bei Spielern
const TRAVELLERS = 5; // so viele je Dorf sind mit der Fähre unterwegs
const DAWN = 4; // um diese Stunde schlafen alle, hier beginnt jeder Tag neu

/**
 * Ein Ort, an dem man sich aufhält.
 * @typedef {object} Place
 * @property {number[]} node    Anschluss ans Wegenetz, meist eine Haustür
 * @property {number[][]} leg   Punkte vom Anschluss bis zum Standplatz
 * @property {boolean} inside   dort ist man unsichtbar, etwa im Haus
 * @property {string} act       Tätigkeit: 'sit', 'hoe', 'fish' oder nichts
 * @property {number[]} face    Blickrichtung
 * @property {number[][]} spots zwischen diesen Punkten geht man hin und her
 * @property {object} vessel    Boot, das man hier besteigt
 * @property {string[]} say    Worte dafür: wenn man dort ist, wenn man dorthin geht
 * @property {object} of       das Gebäude, in dem der Ort liegt
 * @property {number} shore     Dorf, zu dem der Ort gehört; Reisende nehmen zwischen zwei Dörfern die Fähre
 */

/** Bevölkert die Insel. stand stellt einen Punkt auf Boden, Brücke oder Steg. */
export function populate(plan, land, stand, seed) {
  const rand = rng(seed * 13 + 5), { buildings, posts, harbor } = plan, people = [], cards = [], ways = new Map();
  const off = (p, dir, s) => [p[0] + dir[0] * s, p[1] + dir[1] * s];
  const beat = { lag: 0, dt: 0, jump: true, sail: 0, shift: 0, kind: 'sommer' }; // sail: Uhr der Fähren, shift: so weit geht sie der Tageszeit voraus
  let count = 0;
  const place = (o) => ({ leg: [], id: count++, ...o });

  const shoreOf = (b) => land.towns.reduce((a, t, i) => (hypot(t.x - b.x, t.y - b.y) < hypot(land.towns[a].x - b.x, land.towns[a].y - b.y) ? i : a), 0);
  const indoors = new Map(buildings.map((b) => [b, place({ node: b.door, inside: true, room: b.room, shore: shoreOf(b), of: b })]));
  const doorsteps = new Map(buildings.map((b) => [b, place({ node: b.door, leg: [off(b.door, b.out, 1.1)], face: b.out, say: ['auf Nachtwache', 'auf Nachtwache'] })]));

  // --- Jedes Dorf hat seinen Markt und sein Gasthaus ---
  const parts = posts.towns.map((post, n) => {
    const town = land.towns[n];
    // Markt: vor und hinter den Ständen, am Brunnen ---
    const ring = (a) => { const i = Math.round(a / (Math.PI / 6) + 12) % 12; return town.ring[i]; }, polar = (a, q) => [town.x + cos(a) * q, town.y + sin(a) * q], look = (a, s) => [cos(a) * s, sin(a) * s];
    const counters = post.stalls.map((a) => place({ node: ring(a + 0.55), leg: [polar(a + 0.44, 3.2), polar(a + 0.32, 4.05), polar(a, 3.85)], face: look(a, -1), say: ['verkauft am Marktstand', 'auf dem Weg zum Marktstand'] }));
    const market = [
      ...post.stalls.flatMap((a) => [-0.17, 0.17].map((k) => place({ node: ring(a), leg: [polar(a + k, 2.6)], face: look(a, 1), shore: n, say: MARKET }))),
      ...[0.2, 1.6, 3.6, 4.7].map((a) => place({ node: ring(a), leg: [polar(a, 1.2)], face: look(a, -1), shore: n, say: MARKET })),
    ];
    // Fest: im Kreis tanzen, zwischen den Ständen zusehen, am Brunnen spielt die Musik ---
    const gaps = [1.3, 1.57, 1.84, 2.86, 3.1, 3.34, 3.58, 3.82, 4.06, 4.3, 4.54, 4.78, -0.26, 0, 0.26];
    const edge = (say) => gaps.map((a) => place({ node: ring(a), leg: [polar(a, 3.1)], face: look(a, -1), shore: n, say }));
    const feast = [
      ...Array.from({ length: 8 }, (_, i) => i * Math.PI / 4 + 0.2).map((a) => place({ node: ring(a), leg: [polar(a, 2.15)], act: 'dance', face: look(a, -1), shore: n, say: ['tanzt auf dem Fest', 'auf dem Weg zum Fest'], sway: (t) => polar(a + sin(t * 1.5) * 0.34, 2.15) })),
      ...edge(['feiert auf dem Marktplatz', 'auf dem Weg zum Fest']),
    ];
    const stage = place({ node: ring(2.6), leg: [polar(2.6, 1.2)], act: 'play', face: look(2.6, 1), shore: n, say: ['spielt zum Tanz auf', 'geht zum Fest aufspielen'] });
    // --- Gasthaus: Bänke vor der Tür, sonst die Stube ---
    const { inn } = post, across = [inn.out[1], -inn.out[0]], front = (s, t) => off(off(inn.door, across, s), inn.out, t);
    const seats = [];
    for (const k of [0.35, -0.35]) for (const s of [1.75, -1.75]) for (const t of [1.25, 0.35]) {
      const way = t > 1 ? [front(0, 1.1), front(s + k, 1.75)] : [front(0, 1.1), front(Math.sign(s) * 0.85, 0.4)];
      seats.push(place({ node: inn.door, leg: [...way, front(s + k, t)], act: 'sit', face: inn.out.map((v) => (t > 1 ? -v : v)), shore: n, say: ['sitzt vor dem Gasthaus', 'auf dem Weg ins Gasthaus'] }));
    }
    const nearby = buildings.filter((b) => hypot(b.x - town.x, b.y - town.y) < VILLAGE + 2);
    seats.spare = feast.spare = indoors.get(inn); // sind alle Bänke besetzt, geht man hinein
    const podium = place({ node: inn.door, leg: [front(0, 1.1), front(0.8, 1.95)], act: 'play', face: [-inn.out[0], -inn.out[1]], shore: n, say: ['spielt vor dem Gasthaus auf', 'geht ins Gasthaus aufspielen'] });
    return { inn, counters, market, pub: seats, nearby, feast, stage, podium, bazaar: [...market, ...edge(MARKET)] };
  });
  /** Zu welchem Dorf gehört ein Haus? */
  const partOf = (b) => parts[shoreOf(b)];

  // --- Steg: Angeln ---
  const deck = (s, t) => off(off(harbor.from, [harbor.out[1], -harbor.out[0]], s), harbor.out, t), L = harbor.length;
  const anglers = [[-1, 8.9], [1, 8.9], [1, 7.7]].map(([k, t]) => place({ node: plan.gate.door, leg: [deck(0, L * 0.5), deck(0, t), deck(k * 0.45, t)], act: 'fish', face: [harbor.out[1] * k, -harbor.out[0] * k], say: ['angelt am Steg', 'geht angeln'] })); // zur Seite, vorn legt die Fähre an

  // --- Ruine: Abende am Lagerfeuer ---
  const camp = posts.camp ? posts.camp.seats.map(({ way, face }) => place({ node: posts.camp.door, leg: way, act: 'sit', face, say: ['sitzt am Lagerfeuer', 'auf dem Weg zum Lagerfeuer'] })) : [];

  parts.forEach((p, n) => {
    const { market, pub } = parts[1 - n] ?? p;
    p.groups = { market: p.market, pub: p.pub, pier: anglers, camp, away: Object.assign([...market], { spare: pub.spare }), awayPub: pub, feast: p.feast, bazaar: p.bazaar };
  });
  const crossing = plan.ferry && ferries(plan, place, beat);

  /** Weg zwischen zwei Orten als dichte Punktfolge, null ohne Verbindung. */
  function way(a, b) {
    const id = `${a.id}>${b.id}`;
    if (!ways.has(id)) {
      const road = a.node === b.node ? [a.node] : land.route(a.node, b.node);
      const start = road && road.length > 1 && a.leg.length ? 1 : 0, end = road && road.length - start > 1 && b.leg.length ? -1 : undefined; // nicht erst in die Tür und wieder heraus
      ways.set(id, road && line([...[...a.leg].reverse(), ...road.slice(start, end), ...b.leg]));
    }
    return ways.get(id);
  }
  function line(points) {
    const out = [];
    let rest = 0;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], len = hypot(b[0] - a[0], b[1] - a[1]);
      let s = rest;
      for (; s < len; s += STEP) out.push([a[0] + (b[0] - a[0]) * s / len, a[1] + (b[1] - a[1]) * s / len]);
      rest = s - len;
    }
    out.push(points.at(-1));
    return out.map(stand);
  }

  /** Zieht jemanden ein. day(hour, day, wet) nennt das Ziel: einen Ort oder den Namen einer Gruppe. */
  function settle(home, day, more) {
    const inside = indoors.get(home);
    const { market, pub, groups } = partOf(home);
    if (!way(inside, market[0])) return;
    const card = { house: home, job: more?.job };
    people.push(card.person = villager({ home: inside, tap: pub.spare, groups, way, line, step: STEP, beat, seed: Math.floor(rand() * 1e6), day: festive(day(inside, card), inside, card), ...more }));
    cards.push(card);
  }

  /**
   * Legt die Feste über den gewöhnlichen Tag. Wer nah genug am Marktplatz wohnt, macht mit.
   * Eigene Lose statt rand(), damit sich am übrigen Tagesablauf nichts verschiebt.
   */
  function festive(usual, home, card) {
    const { job } = card, part = partOf(card.house), own = seed * 3 + cards.length, busy = job === 'trader';
    const near = !['inn', 'watch', 'traveller'].includes(job) && way(home, part.feast[0])?.length * STEP < 60, stroller = [undefined, 'mill', 'lighthouse'].includes(job);
    return (hour, date, wet, cold) => {
      const feast = near && hour >= 8 && feastOn(date, beat.kind);
      if (!feast) return usual(hour, date, wet, cold);
      const r = hash(own, date, 31), late = hash(own, date, 32), inside = wet && !cold; // im Schnee feiert man weiter
      let goal = null;
      if (feast.id === 'market') {
        const here = stroller ? hash(own, date * 16 + Math.floor((hour + r) / 1.5), 33) < 0.65 : job === 'farmer' && hour > 10 + r * 2 && hour < 12 + r * 2;
        if (here && !wet && hour > feast.from + r * 0.8 && hour < feast.to - late * 0.8) goal = 'bazaar';
      } else if (card.musician) {
        if (hour > feast.from - 0.7 && hour < feast.to) goal = feast.id === 'music' ? (wet || cold ? 'taproom' : part.podium) : inside ? 'taproom' : part.stage;
      } else if (feast.id === 'music') {
        if (job !== 'fisher' && r < 0.75 && hour > feast.from - 0.6 + r && hour < feast.to - late) goal = wet || cold || late > 0.5 ? 'taproom' : 'pub';
      } else if (hour > feast.from - 0.6 + r * 1.2 + (busy ? 0.9 : 0) && hour < feast.to - late * 1.2) goal = inside ? 'taproom' : 'feast';
      return goal ?? usual(hour, date, wet, cold);
    };
  }

  const span = (a, b) => a + rand() * (b - a), wake = () => span(5.6, 7), sleep = () => span(20.6, 23.4);
  const houses = buildings.filter((b) => b.type === 'house' && !posts.farms.some((f) => f.house === b));
  /** Spätestens dann muss er heim; wer weit draußen wohnt, bricht früher auf. */
  const curfew = (home) => 26.4 - (way(home, partOf({ x: home.node[0], y: home.node[1] }).market[0])?.length ?? 0) * STEP / PACE;
  const evening = (home, pub, bed, card) => {
    const camper = pub && camp.length && rand() < 0.3 && way(home, camp[0])?.length * STEP < 60;
    bed = Math.min(bed, curfew(home));
    card.eve = { pub, camper }; // Paare gehen zusammen aus
    return (hour, wet, cold) => (hour > bed ? home : card.eve.camper && !wet && hour < 21.5 ? 'camp' : card.eve.pub && hour > 18 ? (wet || cold || hour > 22 ? 'taproom' : 'pub') : home);
  };

  /** Dorfleute: Besorgungen in Etappen von gut zwei Stunden, abends ins Gasthaus. */
  const townsfolk = (house) => (home, card) => {
    const up = wake(), bed = sleep(), shift = rand() * 2.2, own = Math.floor(rand() * 1e5), hardy = rand() < 0.2, late = evening(home, rand() < 0.6, bed, card), start = Math.min(span(17.6, 19), curfew(home));
    const errands = partOf(house).nearby.filter((b) => b !== house && HOSTS.includes(b.type)).map((b) => indoors.get(b)); // Laden, Bäcker, Kirche
    const far = hypot(house.x - harbor.x, house.y - harbor.y), angler = far < 40 ? 0.16 : far < 62 ? 0.05 : 0; // aus dem anderen Dorf ist es zu weit
    return (hour, date, wet, cold) => {
      if (hour < up) return home;
      if (hour > start) return late(hour, wet, cold);
      if (wet && !hardy) return home;
      const host = meeting(card.person, date, hour);
      if (host && card.reach(host)) return indoors.get(host.who.house);
      const slot = Math.floor((hour + shift) / 2.2), r = hash(own, date, slot);
      return r < 0.45 ? 'market' : r < 0.45 + angler ? 'pier' : r < 0.84 ? errands[Math.floor(hash(slot, own, date) * errands.length)] ?? 'market' : home;
    };
  };
  /** Wirt, Händler und andere, die tagsüber in ihrem Haus arbeiten. */
  const keeper = (pub) => (home, card) => {
    const stroll = span(16.6, 17.6), late = evening(home, pub, sleep(), card);
    return (hour, date, wet, cold) => (hour < stroll ? home : hour < stroll + 1 ? (wet ? home : 'market') : late(hour, wet, cold));
  };
  const trader = (counter) => (home, card) => {
    const open = span(7.4, 8.4), close = span(17, 18), late = evening(home, rand() < 0.7, sleep(), card);
    return (hour, date, wet, cold) => (hour < open ? home : hour < close ? (wet ? home : counter) : late(hour, wet, cold));
  };
  /** outside: im Winter gibt es dort nichts zu tun. */
  const farmer = (field, later = field, outside = false) => (home) => {
    const up = wake(), noon = span(11.4, 12), back = noon + span(0.8, 1.4), end = span(17.4, 18.6);
    return (hour, date, wet, cold) => (wet || hour < up || hour > end || (hour > noon && hour < back) ? home : cold && outside ? (hour > back && hour < back + 2.5 ? 'market' : later === field ? home : later) : hour < back ? field : later);
  };
  const fisher = (berth) => (home, card) => {
    const out = span(4.8, 5.4), back = span(10.6, 11.6), start = span(17.5, 18.3), late = evening(home, true, span(20.4, 21.4), card);
    return (hour, date, wet, cold) => (hour < out ? home : hour < back ? (wet ? home : berth) : hour > start ? late(hour, wet, cold) : wet || hour < 13.5 ? home : 'pier');
  };
  /** Reisende: einen Tag mit der Fähre ins andere Dorf, dort im Gasthaus schlafen, am nächsten Tag zurück. */
  const traveller = (house) => {
    const home = indoors.get(house), n = home.shore, inn = parts[1 - n].pub.spare, own = Math.floor(rand() * 1e5), up = wake();
    const walk = (a, m) => (way(a, crossing.quays[m][0])?.length ?? Infinity) * STEP / PACE, far = [walk(home, n), walk(inn, 1 - n)];
    const bed = (date) => ((date + own) & 1 ? inn : home), out = crossing.trip(n, ...far), back = crossing.trip(1 - n, far[1], far[0]);
    const day = () => (hour, date, wet, cold) => {
      const late = hour < DAWN, h = late ? hour + 24 : hour, d = late ? date - 1 : date, to = bed(d + 1), away = bed(d) === inn;
      const start = (away ? back : out)(beat.shift, hash(own, d, 9));
      if (start === null || h < Math.min(up, start)) return bed(d); // für die frühe Fähre steht er früher auf
      if (h < start) return wet || start - up < 2 || h > start - 0.8 ? bed(d) : away ? 'away' : 'market';
      return h > 22 || wet || cold ? to : away ? 'pub' : 'awayPub';
    };
    settle(house, day, { crossing, bed, job: 'traveller' });
  };
  /** Der Nachtwächter dreht mit der Laterne seine Runden. */
  const watchman = (home, nearby) => (hour, date) => (hour > 20.5 || hour < 0.3 ? doorsteps.get(nearby[Math.floor(hash(Math.floor(hour * 1.3), date, seed) * nearby.length)]) : hour > 14 && hour < 17 ? 'market' : home);

  for (const part of parts) {
    const own = houses.filter((b) => partOf(b) === part), dock = crossing && crossing.quays[parts.indexOf(part)][0];
    const near = crossing ? own.filter((_, i) => i !== part.counters.length).map((b) => [way(indoors.get(b), dock)?.length ?? Infinity, b]).sort((a, b) => a[0] - b[0]).slice(0, TRAVELLERS).map(([, b]) => b) : [];
    own.forEach((house, i) => {
      settle(house, i < part.counters.length ? trader(part.counters[i]) : townsfolk(house), i < part.counters.length ? { job: 'trader' } : undefined);
      if (i === part.counters.length) settle(house, () => watchman(indoors.get(house), part.nearby), { lantern: true, job: 'watch' });
      else if (near.includes(house)) traveller(house);
      else if (rand() < 0.6) settle(house, townsfolk(house));
    });
  }
  for (const { house, fields, glass } of posts.farms) for (const [i, f] of fields.entries()) {
    const shelter = i === 0 && glass && land.route(house.door, glass.door) ? indoors.get(glass) : undefined; // nachmittags ins Gewächshaus
    const px = Math.max(f.x - f.w / 2, Math.min(f.x + f.w / 2, house.door[0])), py = Math.max(f.y - f.d / 2, Math.min(f.y + f.d / 2, house.door[1]));
    // Im hohen Weizen sähe man sie nicht, dort arbeiten sie am Rand
    const rim = f.crop === 'wheat', spots = Array.from({ length: 9 }, (_, i) => {
      const u = span(-0.42, 0.42), v = rim ? (i % 4 < 2 ? 0.5 : -0.5) : span(-0.4, 0.4), k = rim ? Math.sign(v) * 0.25 : 0;
      return i % 2 ? [f.x + u * f.w, f.y + v * f.d + k] : [f.x + v * f.w + k, f.y + u * f.d];
    });
    settle(house, farmer(place({ node: house.door, leg: [off(house.door, house.out, 1.1), [px, py]], act: 'hoe', spots, face: [1, 0], say: ['arbeitet auf dem Feld', 'auf dem Weg aufs Feld'] }), shelter, true), { straw: true, job: 'farmer' });
  }
  buildings.filter((b) => b.type === 'hut').forEach((hut, i) => {
    const boat = posts.boats[i];
    if (boat) settle(hut, fisher(place({ node: plan.gate.door, leg: [deck(0, boat.berth[1]), deck(Math.sign(boat.berth[0]) * 0.5, boat.berth[1])], inside: true, vessel: boat, face: harbor.out, say: ['fischt vor der Küste', 'auf dem Weg zum Boot'] })), { job: 'fisher' });
  });
  for (const b of buildings) {
    if (b.work) settle(b, farmer(place({ node: b.door, leg: b.work.way, act: 'hoe', face: b.work.face, of: b, say: ['bei der Arbeit', 'geht an die Arbeit'] })), { job: b.type }); // Schmied, Holzfäller
    else if (['lighthouse', 'mill'].includes(b.type)) settle(b, townsfolk(b), { job: b.type });
    else if (['watermill', 'bakery', 'shop', 'townhall', 'church', 'museum'].includes(b.type)) settle(b, keeper(rand() < 0.6), { job: b.type });
    else if (b.type === 'inn') settle(b, (home) => () => home, { job: 'inn' });
  }
  introduce(cards, seed); relate(cards, seed);
  for (const c of cards) {
    c.person.roams = c.person.who.friends.length > 0 && (c.job === undefined || c.job === 'mill' || c.job === 'lighthouse');
    c.person.homely = HOSTS.includes(c.job);
    c.reach = (host) => host === c.person || (way(indoors.get(c.house), indoors.get(host.who.house))?.length ?? Infinity) * STEP < 45;
    const mate = cards.find((o) => o.person === c.person.who.partner);
    if (mate?.eve && c.eve && mate.person.id < c.person.id) c.eve = mate.eve;
  }
  // Jedes Dorf braucht jemanden, der aufspielt
  parts.forEach((part, n) => {
    const list = cards.filter((c) => c.job === undefined && c.person.shore === n && way(indoors.get(c.house), part.stage)?.length * STEP < 60), c = list.find((o) => o.person.who.job.startsWith('Musik')) ?? list[0];
    if (!c) return;
    c.musician = c.person.musician = true;
    c.person.who.job = c.person.who.woman ? 'Musikerin' : 'Musiker';
  });
  // Besuche bei Spielern: wer hat gerade Zeit und wie weit ist es zu Haus n?
  const lairs = buildings.filter((b) => b.type === 'home').map((b) => indoors.get(b));
  const visitors = (n, hour) => cards.flatMap(({ person: p, job }) => {
    const { place: at, shore } = p, to = lairs[n];
    if (!to || STUCK.includes(job) || (hour < 18 && (HOSTS.includes(job) || job === 'trader')) || p.busy || p.ride || p.talk || p.bound || at.vessel || shore !== to.shore) return [];
    const road = (way(at, to)?.length ?? Infinity) * STEP / PACE;
    return road <= FAR ? [{ v: p.id, person: p, way: road }] : [];
  });
  /** Wie viele Stunden braucht v nach Hause? null: Er kann gerade nicht kommen. */
  function homecoming(v) {
    const own = v.lodging, at = v.place;
    if (v.ride || v.bound || at.vessel || v.target.vessel || (at.shore ?? own.shore) !== own.shore) return null;
    const road = Math.max(0, ...[at, v.target].filter((p) => p !== own).map((p) => (way(p, own)?.length ?? Infinity) * STEP / PACE));
    return road <= FAR ? road : null;
  }
  return [Object.assign(clockwork(people, beat, seed, lairs), { visitors, homecoming }), ...people];
}

/** Fähren aus Sicht der Bewohner: Warteplätze auf beiden Stegen, Fahrten und Plätze an Bord. */
function ferries({ ferry, piers, things, gates }, place, beat) {
  const table = timetable(ferry), boats = things.filter((o) => o.type === 'ferry'), cabins = boats.map(() => []);
  const quays = piers.map(({ from, out, length }, n) => [[0, 1], [0.55, 1.05], [-0.55, 1.05], [1.05, 0.95], [0.3, 0.55], [-0.3, 0.5], [0.8, 0.45], [-0.85, 0.5]].map(([s, t], order) => {
    const at = (a, b) => [from[0] + out[1] * a + out[0] * b, from[1] - out[0] * a + out[1] * b];
    return place({ node: gates[n].door, leg: [at(0, length * 0.5), at(0, length - 0.2), at(s, length + t)], face: out, shore: n, shared: true, order, say: ['wartet auf die Fähre', 'auf dem Weg zur Fähre'] });
  }));
  /**
   * Wann muss man los, um mit der Fähre von Steg n vor Tagesende im anderen Dorf zu sein?
   * walk und across sind Gehzeiten in Stunden: bis zum Steg und drüben weiter. Das Ergebnis nimmt die Verschiebung der Fährenuhr
   * und eine Zufallszahl, die unter den möglichen Fahrten wählt; null heißt: nicht zu schaffen.
   */
  function trip(n, walk, across) {
    const { first, every, takes } = table.sailings(n);
    return (shift, luck) => {
      const starts = [], least = DAWN + 0.5 + walk;
      let leaves = first - shift;
      leaves += Math.ceil((least - leaves) / every) * every;
      for (; leaves + takes + across < DAWN + 21.8; leaves += every) starts.push(leaves - walk - STAY * 0.5);
      return starts[Math.floor(luck * starts.length)] ?? null;
    };
  }
  return {
    quays, trip,
    /** Fähre, in die man jetzt an diesem Steg steigen kann, sonst -1; order staffelt die Wartenden. */
    open: (shore, order) => boats.findIndex((_, k) => { const { dock, left } = table.where(beat.sail, k); return dock === shore && left > 0.15 && left < STAY - 0.03 - order * 0.05; }),
    /** Der Steg, an dem man von Bord gehen kann, sonst null. */
    landed(k, from, order) { const { dock, left } = table.where(beat.sail, k); return dock !== null && dock !== from && left < STAY - 0.03 - order * 0.05 ? dock : null; },
    board(k, who) { const seat = BERTHS.find((s) => cabins[k][s] === undefined) ?? 0; cabins[k][seat] = who; return seat; },
    leave(k, seat) { cabins[k][seat] = undefined; },
    seat: (k, seat) => boats[k].seat(seat),
    heading: (k) => boats[k].heading,
  };
}
const BERTHS = Array.from({ length: SEATS }, (_, i) => [2, 0, 11, 9, 1, 10, 5, 3, 8, 6, 4, 7][i]); // außen und an den Enden zuerst, die Mitte bleibt den Spielern

/**
 * Taktgeber: führt alle Bewohner in festen Schritten durch den Tag.
 * Mit gemeinsamer Uhr (env.shared) hängt jeder Schritt nur von Startwert, Tag und Schrittnummer ab.
 * Wer später dazukommt, spielt den Tag ab DAWN nach und sieht jeden am selben Ort wie die anderen.
 */
function clockwork(people, beat, seed, lairs) {
  let calls = [], stale = false; // Besuche bei Spielern, siehe calls.js; stale: einer davon hätte schon beginnen sollen
  /** Wohin ihn ein Besuch gerade führt. */
  const called = (p, total) => { for (const c of calls) if (c.v === p.id && total >= c.from && total < c.to) return c.n === HOME ? p.lodging : lairs[c.n]; };
  let chosen = null; // allein kann man die Jahreszeit selbst einstellen
  let date, n = 0, beats = 0, clock, seen, skipped = 0, together = false;
  function begin(d) { date = d; n = beats = 0; for (const p of people) p.reset(d); }
  function tick(wet, cold, sail) {
    const h = DAWN + n++ / PER_HOUR, late = h >= 24;
    const total = date * 24 + h;
    beat.sail = sail ?? total;
    beat.kind = chosen ?? seasonAt(total).kind;
    cold ??= seasonAt(total).snow > 0.5;
    for (const p of people) p.advance(TICK, late ? h - 24 : h, late ? date + 1 : date, wet ?? wetness(WEATHER[forecast(total - 0.15, seed)]), cold, called(p, total));
    if (++beats % 4 === 0) mingle(people, beats, date, h);
  }
  return {
    x: 0, y: 0, r: 0, h: 0, kind: 'clockwork',
    get calls() { return calls; },
    /** Neue Liste von Besuchen. Hat einer davon schon begonnen, wird der Tag noch einmal nachgespielt. */
    set calls(list) {
      const known = (c) => calls.some((o) => o.v === c.v && o.from === c.from);
      if (list.some((c) => !known(c) && seen !== undefined && c.from < seen + DAWN)) stale = true;
      calls = list;
    },
    update({ time, hour, day, sky, shared, sail, season }) {
      const total = day * 24 + hour - DAWN, d = Math.floor(total / 24), want = (total - d * 24) * PER_HOUR, fresh = clock === undefined || together !== !!shared;
      if (!shared) stale = false; // allein beginnt jeder Besuch erst nach der Einladung
      together = !!shared; chosen = shared ? null : season?.kind ?? null;
      beat.jump = fresh;
      if (shared) {
        beat.dt = fresh ? 0 : Math.max(0, total - seen) * PER_HOUR * TICK;
        const missed = want - n;
        if (fresh || stale || d !== date || missed < -1) { beat.jump = true; stale = false; begin(d); } else if (missed > 8) beat.jump = true;
        beat.shift = 0;
        while (n < Math.floor(want)) tick();
        beat.lag = Math.max(0, want - n) * TICK;
      } else {
        const dt = beat.dt = fresh ? 0 : time - clock, now = sail ?? day * 24 + hour, cold = (season?.snow ?? 0) > 0.5;
        skipped += fresh ? 1 : Math.max(0, Math.abs(((total - seen + 36) % 24) - 12) - dt * 0.06);
        if (skipped > 0.3) { // Uhr verstellt: den Tag bis hierher nachspielen, als wäre das Wetter so geblieben
          skipped = 0; beat.jump = true; beat.lag = 0; begin(d);
          const ahead = now - day * 24 - hour;
          beat.shift = ((ahead % 6) + 6) % 6;
          for (const wet = wetness(sky); n < want;) tick(wet, cold, d * 24 + DAWN + n / PER_HOUR + ahead);
        } else for (beat.lag += dt; beat.lag >= TICK; beat.lag -= TICK) {
          beat.sail = now - (beat.lag - TICK) / TICK / PER_HOUR;
          beat.kind = chosen ?? seasonAt(day * 24 + hour).kind;
          for (const p of people) p.advance(TICK, hour, day, wetness(sky), cold, called(p, day * 24 + hour));
          if (++beats % 4 === 0) mingle(people, beats, day, hour);
        }
      }
      clock = time; seen = total;
    },
  };
}
