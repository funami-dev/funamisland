// Tagesablauf: wer auf der Insel wohnt, was er wann tut und wo die Orte dafür liegen.
import { villager } from './objects/villager.js';
import { VILLAGE } from './plan.js';
import { forecast, wetness, WEATHER } from './weather.js';
import { hash, rng } from './noise.js';
import { cos, hypot, sin } from './exact.js';

const STEP = 0.25; // Punktabstand der Wege in Kacheln
const TICK = 0.25, PER_HOUR = 80; // Schrittweite in Sekunden, Schritte je Spielstunde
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
 */

/** Bevölkert die Insel. stand stellt einen Punkt auf Boden, Brücke oder Steg. */
export function populate(plan, land, stand, seed) {
  const rand = rng(seed * 13 + 5), { buildings, posts, harbor } = plan, people = [], ways = new Map();
  const off = (p, dir, s) => [p[0] + dir[0] * s, p[1] + dir[1] * s];
  const beat = { lag: 0, dt: 0, jump: true };
  let count = 0;
  const place = (o) => ({ leg: [], id: count++, ...o });

  const indoors = new Map(buildings.map((b) => [b, place({ node: b.door, inside: true, room: b.room })]));
  const doorsteps = new Map(buildings.map((b) => [b, place({ node: b.door, leg: [off(b.door, b.out, 1.1)], face: b.out })]));

  // --- Jedes Dorf hat seinen Markt und sein Gasthaus ---
  const parts = posts.towns.map((post, n) => {
    const town = land.towns[n];
    // Markt: vor und hinter den Ständen, am Brunnen ---
    const ring = (a) => { const i = Math.round(a / (Math.PI / 6) + 12) % 12; return town.ring[i]; }, polar = (a, q) => [town.x + cos(a) * q, town.y + sin(a) * q], look = (a, s) => [cos(a) * s, sin(a) * s];
    const counters = post.stalls.map((a) => place({ node: ring(a + 0.55), leg: [polar(a + 0.44, 3.2), polar(a + 0.32, 4.05), polar(a, 3.85)], face: look(a, -1) }));
    const market = [
      ...post.stalls.flatMap((a) => [-0.17, 0.17].map((k) => place({ node: ring(a), leg: [polar(a + k, 2.6)], face: look(a, 1) }))),
      ...[0.2, 1.6, 3.6, 4.7].map((a) => place({ node: ring(a), leg: [polar(a, 1.2)], face: look(a, -1) })),
    ];
    // --- Gasthaus: Bänke vor der Tür, sonst die Stube ---
    const { inn } = post, across = [inn.out[1], -inn.out[0]], front = (s, t) => off(off(inn.door, across, s), inn.out, t);
    const seats = [];
    for (const k of [0.35, -0.35]) for (const s of [1.75, -1.75]) for (const t of [1.25, 0.35]) {
      const way = t > 1 ? [front(0, 1.1), front(s + k, 1.75)] : [front(0, 1.1), front(Math.sign(s) * 0.85, 0.4)];
      seats.push(place({ node: inn.door, leg: [...way, front(s + k, t)], act: 'sit', face: inn.out.map((v) => (t > 1 ? -v : v)) }));
    }
    const nearby = buildings.filter((b) => hypot(b.x - town.x, b.y - town.y) < VILLAGE + 2);
    return { inn, counters, market, pub: seats, nearby };
  });
  /** Zu welchem Dorf gehört ein Haus? */
  const partOf = (b) => parts[land.towns.reduce((a, t, i) => (hypot(t.x - b.x, t.y - b.y) < hypot(land.towns[a].x - b.x, land.towns[a].y - b.y) ? i : a), 0)];

  // --- Steg: Angeln ---
  const deck = (s, t) => off(off(harbor.from, [harbor.out[1], -harbor.out[0]], s), harbor.out, t), L = harbor.length;
  const anglers = [[-1, 8.9], [1, 8.9], [1, 7.7]].map(([k, t]) => place({ node: plan.gate.door, leg: [deck(0, L * 0.5), deck(0, t), deck(k * 0.45, t)], act: 'fish', face: [harbor.out[1] * k, -harbor.out[0] * k] })); // zur Seite, vorn legt die Fähre an

  // --- Ruine: Abende am Lagerfeuer ---
  const camp = posts.camp ? posts.camp.seats.map(({ way, face }) => place({ node: posts.camp.door, leg: way, act: 'sit', face })) : [];

  for (const p of parts) p.groups = { market: p.market, pub: p.pub, pier: anglers, camp };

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
  function settle(home, day, look) {
    const inside = indoors.get(home);
    const { inn, market, groups } = partOf(home);
    if (!way(inside, market[0])) return;
    people.push(villager({ home: inside, tap: indoors.get(inn), groups, way, line, step: STEP, beat, seed: Math.floor(rand() * 1e6), day: day(inside), ...look }));
  }

  const span = (a, b) => a + rand() * (b - a), wake = () => span(5.6, 7), sleep = () => span(20.6, 23.4);
  const houses = buildings.filter((b) => b.type === 'house' && !posts.farms.some((f) => f.house === b));
  const evening = (home, pub, bed) => {
    const { market } = partOf({ x: home.node[0], y: home.node[1] });
    const camper = pub && camp.length && rand() < 0.3 && way(home, camp[0])?.length * STEP < 60;
    bed = Math.min(bed, 25 - (way(home, market[0])?.length ?? 0) * STEP / 25); // wer weit draußen wohnt, bricht früher auf
    return (hour, wet) => (hour > bed ? home : camper && !wet && hour < 21.5 ? 'camp' : pub && hour > 18 ? (wet || hour > 22 ? 'taproom' : 'pub') : home);
  };

  /** Dorfleute: Besorgungen in Etappen von gut zwei Stunden, abends ins Gasthaus. */
  const townsfolk = (house) => (home) => {
    const up = wake(), bed = sleep(), shift = rand() * 2.2, own = Math.floor(rand() * 1e5), hardy = rand() < 0.2, late = evening(home, rand() < 0.6, bed), start = span(17.6, 19);
    const friends = partOf(house).nearby.filter((b) => b !== house).sort((a, b) => hypot(a.x - house.x, a.y - house.y) - hypot(b.x - house.x, b.y - house.y)).slice(0, 8).map((b) => indoors.get(b));
    const far = hypot(house.x - harbor.x, house.y - harbor.y), angler = far < 40 ? 0.16 : far < 62 ? 0.05 : 0; // aus dem anderen Dorf ist es zu weit
    return (hour, date, wet) => {
      if (hour < up) return home;
      if (hour > start) return late(hour, wet);
      if (wet && !hardy) return home;
      const slot = Math.floor((hour + shift) / 2.2), r = hash(own, date, slot);
      return r < 0.45 ? 'market' : r < 0.45 + angler ? 'pier' : r < 0.84 ? friends[Math.floor(hash(slot, own, date) * friends.length)] : home;
    };
  };
  /** Wirt, Händler und andere, die tagsüber in ihrem Haus arbeiten. */
  const keeper = (pub) => (home) => {
    const stroll = span(16.6, 17.6), late = evening(home, pub, sleep());
    return (hour, date, wet) => (hour < stroll ? home : hour < stroll + 1 ? (wet ? home : 'market') : late(hour, wet));
  };
  const trader = (counter) => (home) => {
    const open = span(7.4, 8.4), close = span(17, 18), late = evening(home, rand() < 0.7, sleep());
    return (hour, date, wet) => (hour < open ? home : hour < close ? (wet ? home : counter) : late(hour, wet));
  };
  const farmer = (field, later = field) => (home) => {
    const up = wake(), noon = span(11.4, 12), back = noon + span(0.8, 1.4), end = span(17.4, 18.6);
    return (hour, date, wet) => (wet || hour < up || hour > end || (hour > noon && hour < back) ? home : hour < back ? field : later);
  };
  const fisher = (berth) => (home) => {
    const out = span(4.8, 5.4), back = span(10.6, 11.6), start = span(17.5, 18.3), late = evening(home, true, span(20.4, 21.4));
    return (hour, date, wet) => (hour < out ? home : hour < back ? (wet ? home : berth) : hour > start ? late(hour, wet) : wet || hour < 13.5 ? home : 'pier');
  };
  /** Der Nachtwächter dreht mit der Laterne seine Runden. */
  const watchman = (home, nearby) => (hour, date) => (hour > 20.5 || hour < 1 ? doorsteps.get(nearby[Math.floor(hash(Math.floor(hour * 1.3), date, seed) * nearby.length)]) : hour > 14 && hour < 17 ? 'market' : home);

  for (const part of parts) houses.filter((b) => partOf(b) === part).forEach((house, i) => {
    settle(house, i < part.counters.length ? trader(part.counters[i]) : townsfolk(house));
    if (i === part.counters.length) settle(house, () => watchman(indoors.get(house), part.nearby), { lantern: true });
    else if (rand() < 0.6) settle(house, townsfolk(house));
  });
  for (const { house, fields, glass } of posts.farms) for (const [i, f] of fields.entries()) {
    const shelter = i === 0 && glass && land.route(house.door, glass.door) ? indoors.get(glass) : undefined; // nachmittags ins Gewächshaus
    const px = Math.max(f.x - f.w / 2, Math.min(f.x + f.w / 2, house.door[0])), py = Math.max(f.y - f.d / 2, Math.min(f.y + f.d / 2, house.door[1]));
    // Im hohen Weizen sähe man sie nicht, dort arbeiten sie am Rand
    const rim = f.crop === 'wheat', spots = Array.from({ length: 9 }, (_, i) => {
      const u = span(-0.42, 0.42), v = rim ? (i % 4 < 2 ? 0.5 : -0.5) : span(-0.4, 0.4), k = rim ? Math.sign(v) * 0.25 : 0;
      return i % 2 ? [f.x + u * f.w, f.y + v * f.d + k] : [f.x + v * f.w + k, f.y + u * f.d];
    });
    settle(house, farmer(place({ node: house.door, leg: [off(house.door, house.out, 1.1), [px, py]], act: 'hoe', spots, face: [1, 0] }), shelter), { straw: true });
  }
  buildings.filter((b) => b.type === 'hut').forEach((hut, i) => {
    const boat = posts.boats[i];
    if (boat) settle(hut, fisher(place({ node: plan.gate.door, leg: [deck(0, boat.berth[1]), deck(Math.sign(boat.berth[0]) * 0.5, boat.berth[1])], inside: true, vessel: boat, face: harbor.out })));
  });
  for (const b of buildings) {
    if (b.work) settle(b, farmer(place({ node: b.door, leg: b.work.way, act: 'hoe', face: b.work.face }))); // Schmied, Holzfäller
    else if (['lighthouse', 'mill'].includes(b.type)) settle(b, townsfolk(b));
    else if (['watermill', 'bakery', 'shop', 'townhall', 'church'].includes(b.type)) settle(b, keeper(rand() < 0.6));
    else if (b.type === 'inn') settle(b, (home) => () => home);
  }
  return [clockwork(people, beat, seed), ...people];
}

/**
 * Taktgeber: führt alle Bewohner in festen Schritten durch den Tag.
 * Mit gemeinsamer Uhr (env.shared) hängt jeder Schritt nur von Startwert, Tag und Schrittnummer ab.
 * Wer später dazukommt, spielt den Tag ab DAWN nach und sieht jeden am selben Ort wie die anderen.
 */
function clockwork(people, beat, seed) {
  let date, n = 0, clock, seen, skipped = 0, together = false;
  function begin(d) { date = d; n = 0; for (const p of people) p.reset(d); }
  function tick(wet) {
    const h = DAWN + n++ / PER_HOUR, late = h >= 24;
    for (const p of people) p.advance(TICK, late ? h - 24 : h, late ? date + 1 : date, wet ?? wetness(WEATHER[forecast(date * 24 + h - 0.15, seed)]));
  }
  return {
    x: 0, y: 0, r: 0, h: 0, kind: 'clockwork',
    update({ time, hour, day, sky, shared }) {
      const total = day * 24 + hour - DAWN, d = Math.floor(total / 24), want = (total - d * 24) * PER_HOUR, fresh = clock === undefined || together !== !!shared;
      together = !!shared;
      beat.jump = fresh;
      if (shared) {
        beat.dt = fresh ? 0 : Math.max(0, total - seen) * PER_HOUR * TICK;
        const missed = want - n;
        if (fresh || d !== date || missed < -1) { beat.jump = true; begin(d); } else if (missed > 8) beat.jump = true;
        while (n < Math.floor(want)) tick();
        beat.lag = Math.max(0, want - n) * TICK;
      } else {
        const dt = beat.dt = fresh ? 0 : time - clock;
        skipped += fresh ? 1 : Math.max(0, Math.abs(((total - seen + 36) % 24) - 12) - dt * 0.06);
        if (skipped > 0.3) { // Uhr verstellt: den Tag bis hierher nachspielen, als wäre das Wetter so geblieben
          skipped = 0; beat.jump = true; beat.lag = 0; begin(d);
          for (const wet = wetness(sky); n < want;) tick(wet);
        } else for (beat.lag += dt; beat.lag >= TICK; beat.lag -= TICK) for (const p of people) p.advance(TICK, hour, day, wetness(sky));
      }
      clock = time; seen = total;
    },
  };
}
