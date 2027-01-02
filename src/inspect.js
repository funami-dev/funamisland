// Was liegt unter dem Zeiger? Bewohner werden im Bild gesucht, alles andere entlang des Blickstrahls.
import { treeName } from './shake.js';
import { onBridge } from './objects/bridge.js';
import { aboutPet } from './pets.js';
import { aboutHouse, aboutPerson } from './people.js';
import { DECK } from './objects/harbor.js';
import { aboutGarden } from './garden.js';
import { townAt } from './plan.js';
import { SEA } from './terrain.js';

const TOP = 12; // höher ist nichts gebaut
const CROPS = { wheat: 'Weizenfeld', cabbage: 'Kohlfeld', pumpkin: 'Kürbisfeld' };
const THINGS = { well: 'Brunnen', stall: 'Marktstand', table: 'Tisch vor dem Gasthaus', ruin: 'Ruine', hay: 'Heuhaufen', bench: 'Bank', rock: 'Felsen', driftwood: 'Treibholz', tree: 'Laubbaum' };
const MANOR = new Set(['machine', 'silo', 'bay', 'tank', 'dung', 'field', 'bales', 'rack']); // das Gut, Karten dazu in cab.js
const PLAIN = new Set(['tree', 'rock', 'driftwood', 'bridge', 'acre', 'field']); // davon gibt es viele, sie zeigen sich erst nach kurzem Verweilen
const pets = { cow: 'Kuh', sheep: 'Schaf' };

/** Baukörper: Wände bis 60 % der Höhe, darüber läuft das Dach zur Mitte zusammen. */
function walls(o, x, y, z) {
  const k = z < 0 ? 0 : z < o.h * 0.6 ? 1 : Math.max(0, 1 - (z - o.h * 0.6) / (o.h * 0.4));
  return Math.abs(x - o.x) < o.w / 2 * k && Math.abs(y - o.y) < o.d / 2 * k;
}

/**
 * Sucht das Vorderste am Bildpixel (px, py). ground ist der Punkt auf Höhe 0 darunter.
 * margin macht Figuren für den Finger größer. Liefert {o, plain} oder null.
 */
export function under({ g, world, land, map, guests, time, snow }, px, py, ground, margin = 0) {
  const { F } = g, at = (z) => [ground[0] + F[0] / F[2] * z, ground[1] + F[1] / F[2] * z], room = g.room;
  const near = world.filter((o) => { // Abstand vom Blickstrahl, von oben gesehen
    if (o.kind === 'house' ? o === room?.owner : !(o.kind in THINGS || o.kind === 'boat' || o.kind === 'herd' || o.kind === 'ducks' || o.kind === 'acre' || o.kind === 'garden' || MANOR.has(o.kind))) return false;
    const len = TOP / F[2] * Math.hypot(F[0], F[1]), [ux, uy] = [F[0], F[1]].map((v) => v / Math.hypot(F[0], F[1])), dx = o.x - ground[0], dy = o.y - ground[1];
    const along = Math.max(-6, Math.min(len, dx * ux + dy * uy));
    return Math.hypot(dx - ux * along, dy - uy * along) < o.r + 0.5;
  });
  const hits = ([x, y], z) => near.find((o) => {
    const d = Math.hypot(o.x - x, o.y - y);
    switch (o.kind) {
      case 'house': return walls(o, x, y, z);
      case 'tree': { const s = o.r / 2.4; return z < 1.9 * s ? d < 0.35 * s : Math.hypot(d, z - 3.5 * s) < 1.75 * s; }
      case 'boat': { return z > -SEA - 0.3 && z < 0.9 - SEA + (o.mast && d < 0.6 ? 2.6 : 0) && (o.covers ? o.covers(x, y) : d < 1.2); }
      case 'herd': case 'ducks': return false;
      case 'acre': return z < 0.12 && Math.abs(o.x - x) < o.w / 2 && Math.abs(o.y - y) < o.d / 2;
      case 'machine': return z < 1.9 && o.covers(x, y);
      case 'rack': return z < 1.4 && o.covers(x, y);
      case 'bales': return z < 1 && o.covers(x, y);
      case 'silo': return z < 5 && d < 1.6;
      case 'tank': case 'dung': return z < 1.6 && d < o.solid;
      case 'bay': return z < 2.9 && Math.abs(o.x - x) < o.w / 2 && Math.abs(o.y - y) < o.d / 2 && (z > 2 || y < o.y - o.d / 2 + 0.2);
      case 'field': return z < 0.5 && Math.abs(o.x - x) < o.w / 2 && Math.abs(o.y - y) < o.d / 2;
      case 'garden': return z < 0.35 && Math.abs(o.x - x) < o.w / 2 && Math.abs(o.y - y) < o.d / 2;
      case 'ruin': return z < 1.6 && Math.abs(o.x - x) < o.w / 2 + 0.2 && Math.abs(o.y - y) < o.d / 2 + 0.2;
      default: return z < o.h && d < Math.min(o.r, o.kind === 'rock' ? o.r * 0.8 : 0.9);
    }
  });
  let found = null, depth = -Infinity;
  for (let z = TOP; z > -SEA - 0.3; z -= 0.08) {
    const q = at(z), o = hits(q, z);
    if (o) { found = { o }; depth = F[0] * q[0] + F[1] * q[1] + F[2] * z; break; }
    const floor = map.height(...q);
    if (z > floor) continue;
    if (floor === DECK) found = { o: world.filter((p) => p.kind === 'pier').sort((a, b) => Math.hypot(a.x - q[0], a.y - q[1]) - Math.hypot(b.x - q[0], b.y - q[1]))[0] };
    else if (land.bridges.some((b) => { const s = onBridge(b, q); return s && Math.hypot(s[0] - q[0], s[1] - q[1]) < 0.6; })) found = { o: { kind: 'bridge' } };
    depth = F[0] * q[0] + F[1] * q[1] + F[2] * z;
    break;
  }
  // Figuren sind schmal, deshalb zählt ein Kasten um das Pixelbild. Was vor ihnen steht, verdeckt sie.
  let best = null, front = depth - 0.8;
  const figure = (o, p, wide = 6, high = 17) => {
    g.project(...p);
    if (Math.abs(g.px - px) > wide + margin || py > g.py + 2 + margin || py < g.py - high || g.pc < front) return;
    front = g.pc; best = o;
  };
  for (const o of world) {
    if (o.kind === 'villager') { if (o.spot) figure(o, o.spot); }
    else if (o.kind === 'pet') { if (o.spot) figure(o, o.spot, 7, 10); }
    else if (o.kind === 'find') figure(o, [o.x, o.y, o.z], o.wide, o.high);
    else if (o.kind === 'bug') { if (o.p) figure(o, o.p, o.wide, o.high); }
    else if (o.kind === 'wild') for (const { p, name, wide, high } of o.seen) figure({ kind: 'wild', x: p[0], y: p[1], name }, p, wide, high);
    else if (near.includes(o) && (o.kind === 'herd' || o.kind === 'ducks')) for (let i = 0; i < (o.count ?? 0); i++) figure(o, [...(o.kind === 'herd' ? o.at(i, time) : o.swim(i, time)), 0], o.kind === 'herd' ? 13 : 7, o.kind === 'herd' ? 18 : 9);
  }
  for (const c of room?.cards ?? []) if (c.back) { const was = front; figure({ kind: 'exhibit', card: c }, c.at(), c.wide, c.high); if (best?.card === c) front = was; } else figure({ kind: 'exhibit', card: c }, c.at(), c.wide, c.high);
  for (const o of guests) if (o.view) figure(o, o.view);
  best ??= snow?.find(px, py, found?.o.kind === 'tree' ? -Infinity : depth, margin); // Fährte im Schnee, auch unter kahlen Kronen
  if (best) return { o: best };
  return found && { ...found, plain: PLAIN.has(found.o.kind) };
}

/** Text zu einem Fund: {title, sub, lines, bond}. */
export function describe(o, { world, land, bond, level, manor }) {
  if (MANOR.has(o.kind)) return manor.describe(o);
  const people = world.filter((p) => p.kind === 'villager'), town = townAt(land.towns, o.x, o.y)?.name;
  if (o.look) return { title: o.look.name || 'Jemand', sub: 'spielt auch gerade hier', lines: [] };
  switch (o.kind) {
    case 'villager': return aboutPerson(o, land.towns, bond(o));
    case 'pet': return aboutPet(o, level?.(o) ?? 0);
    case 'house': return aboutHouse(o, people, town);
    case 'garden': return aboutGarden(o);
    case 'boat': {
      if (o.type === 'ferry') {
        const aboard = people.filter((p) => p.ride?.k === o.index).length;
        return { title: 'Fähre', sub: o.dock === null ? `nach ${land.towns[o.next].name}` : `liegt in ${land.towns[o.dock].name}`, lines: aboard ? [`${aboard} ${aboard === 1 ? 'Reisender' : 'Reisende'} an Bord`] : [] };
      }
      if (o.type === 'trader') return { title: 'Händlerboot', sub: `gehört ${o.name}`, lines: [o.state === 'da' ? 'tauscht Schätze gegen Strandfunde' : o.state === 'kommt' ? 'legt gleich an' : 'ist auf dem Weg aufs Meer'] };
      const crew = people.find((p) => p.place.vessel === o && !p.busy);
      return { title: o.mast ? 'Segelboot' : 'Fischerboot', sub: crew ? `${crew.who.first} ${crew.who.family} ist an Bord` : '', lines: [] };
    }
    case 'pier': return { title: `Steg ${land.towns.reduce((a, t) => (Math.hypot(t.x - o.x, t.y - o.y) < Math.hypot(a.x - o.x, a.y - o.y) ? t : a)).name}`, lines: [] };
    case 'herd': return { title: pets[o.type], lines: [] };
    case 'find':
    case 'bug':
    case 'wild': return { title: o.name, lines: [] };
    case 'exhibit': return { title: o.card.title, sub: o.card.sub, lines: [] };
    case 'track': return { title: `Fährte: ${o.name}`, lines: [] };
    case 'ducks': return { title: 'Ente', lines: [] };
    case 'bridge': return { title: 'Brücke', lines: [] };
    case 'acre': return { title: CROPS[o.crop] ?? 'Feld', lines: [] };
    case 'tree': return { title: treeName(o.x), lines: [] };
    default: return { title: THINGS[o.kind], lines: [] };
  }
}
