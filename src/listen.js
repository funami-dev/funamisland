// Was ist an einer Stelle der Insel zu hören? Reine Rechnung ohne Ton, den macht sound.js.
import { smoothstep } from './noise.js';

const near = (d, reach) => (1 - smoothstep(0, 1, Math.min(1, Math.max(0, d) / reach))) ** 1.5; // 1 direkt daneben, 0 ab reach
const night = (hour) => hour > 20.5 || hour < 4.8;

/**
 * Sortiert, was in einer Welt klingt. Die Rückgabe wird für jeden Moment aufgerufen:
 * @param {object} s  ear: Ort des Ohrs, room: Raum, in dem man steht, oder null, hour, sky, season, force: Wind, sail: Uhr der Insel
 * @returns {{levels: object, spots: object}}  levels: Lautstärken 0 bis 1 der Dauerklänge.
 *   spots: Quellen einzelner Laute, je {level, at}, null wenn keine in der Nähe ist.
 */
export function listen(objects, land, map) {
  const of = (...kinds) => objects.filter((o) => kinds.includes(o.kind)), type = (t) => objects.filter((o) => o.type === t);
  const trees = of('tree'), people = of('villager'), gulls = of('gulls'), animals = of('pet'), ducks = of('ducks'), herds = of('herd'), wild = of('wild').filter((o) => o.members);
  const all = Object.fromEntries(['inn', 'church', 'smithy', 'cabin', 'ruin', 'watermill'].map((t) => [t, type(t)]));

  return function hear({ ear: [x, y], room, hour, sky, force, season, sail = 0 }) {
    const far = (o) => (o ? Math.hypot(o.x - x, o.y - y) : Infinity);
    const next = (list) => list.reduce((a, o) => (far(o) < far(a) ? o : a), null);
    const [inn, church, smithy, cabin, ruin, mill] = Object.values(all).map(next); // jeweils das nächste
    const spot = (o, reach, loud = 1) => { const level = near(far(o), reach) * loud; return level > 0.01 ? { level, at: [o.x, o.y] } : null; };
    const closest = (list, reach, loud) => spot(next(list), reach, loud);
    const at = (o, act) => people.some((v) => !v.busy && v.place.act === act && Math.hypot(v.x - o.x, v.y - o.y) < 5);
    const wood = Math.min(1, trees.reduce((n, o) => n + near(far(o), 11), 0) / 3), dry = 1 - sky.rain, dark = night(hour);
    const coast = land.coast(x, y), stream = near(land.water(x, y), 8) * (coast > 0 ? 1 : 0), fire = (hour > 17.6 || hour < 0.5) && sky.rain <= 0.3 ? ruin : null;

    // Stimmen: im Raum die Leute dort, draußen Gruppen in der Nähe und gedämpft das Gasthaus
    let talk = 0;
    if (room) talk = room.company();
    else for (const v of people) {
      if (v.busy) continue;
      if (!v.place.inside) talk += near(far(v), 9) * (v.place.act === 'play' ? 0 : v.place.act === 'sit' || v.place.act === 'dance' ? 1 : v.place.act ? 0 : 0.6);
      else if (inn && v.place.room === inn.room) talk += near(far(inn), 9) * 0.35;
    }

    // Musik: im selben Raum laut, durch die Wand des Gasthauses leise
    const player = people.filter((v) => v.plays && (!room || !v.place.inside || v.place.room === room)).sort((a, b) => far(a) - far(b))[0];
    const music = !player ? null : room && player.place.room === room ? { level: 0.8, at: null, inside: true } : spot(player, 22, player.place.inside ? 0.35 : 1);

    /** Das nächste wache Tier dieser Arten. Wer im Baum oder im Bau steckt, ist still. */
    function beast(reach, loud, ...types) {
      const list = wild.filter((o) => far(o) < reach + o.r && o.members.some((m) => types.includes(m)));
      return closest(list.flatMap((o) => o.members.map((m, i) => types.includes(m) && o.pose(i, { sail, hour, season })).filter(Boolean).map(({ p }) => ({ x: p[0], y: p[1] }))), reach, loud);
    }
    const pack = wild.find((o) => o.type === 'wolf'), late = hour > 17 || hour < 7;

    return {
      levels: {
        sea: near(coast, 20) * (0.55 + 0.45 * sky.storm),
        wind: force * 0.7 * (0.5 + 0.5 * force),
        leaves: wood * force * 0.8 * (1 - season.bare),
        brook: Math.max(stream * 0.7, near(far(mill), 9)),
        rain: season.snow > 0.5 ? 0 : sky.rain, // Schnee fällt lautlos
        fire: room ? (room.fire ? 1 : 0) : near(far(fire), 8) * 0.9,
        crickets: dark && season.turn < 0.5 && season.bare < 0.3 && season.snow === 0 ? dry * (1 - force * 0.6) * near(14 - coast, 14) * 0.8 : 0,
        talk: talk >= (room ? 2 : 0.8) ? Math.min(1, 0.35 + talk * 0.13) : 0,
      },
      spots: {
        bird: !dark && dry > 0.6 && wood > 0.05 ? { level: wood * dry * (hour < 9 ? 1 : 0.6) * (1 - season.bare * 0.75), at: null } : null,
        owl: dark && wood > 0.2 && dry > 0.6 ? { level: wood * 0.7, at: null } : null,
        gull: !dark && sky.storm < 0.6 ? closest(gulls, 24) : null,
        duck: !dark ? closest(ducks, 13) : null,
        cow: !dark ? closest(herds.filter((h) => h.type === 'cow'), 16) : null,
        sheep: !dark ? closest(herds.filter((h) => h.type === 'sheep'), 16) : null,
        cat: closest(animals.filter((p) => p.type === 'cat' && p.spot && !p.asleep), 9),
        dog: closest(animals.filter((p) => p.type === 'dog' && p.spot && !p.asleep), 18),
        sparrow: beast(12, 0.8, 'sparrow'),
        tit: beast(12, 0.8, 'tit'),
        robin: beast(14, 0.8, 'robin'),
        blackbird: beast(20, late ? 1 : 0.5, 'blackbird'), // singt vor allem morgens und abends
        frog: beast(15, dark ? 1 : late || sky.rain > 0.3 ? 0.7 : 0.35, 'frog'),
        hedgehog: beast(6, 0.8, 'hedgehog'),
        squirrel: beast(8, 0.7, 'squirrel'),
        boar: beast(12, 0.9, 'boar', 'sow'),
        piglet: beast(9, 0.7, 'piglet'),
        deer: beast(22, 0.7, 'buck'),
        wolf: dark && pack && dry > 0.6 ? { level: 0.12 + 0.5 * near(far(pack), 110), at: null } : null, // ohne Richtung, das Versteck bleibt geheim
        hammer: smithy && at(smithy, 'hoe') ? spot(smithy, 18) : null,
        axe: cabin && at(cabin, 'hoe') ? spot(cabin, 16) : null,
        bell: spot(church, 60),
        music,
      },
    };
  };
}

/** Worauf tritt man? 'wood', 'stone', 'sand', 'grass' oder 'earth'. */
export function ground(land, map, x, y, snow = false) {
  const room = map.roomAt(x, y);
  if (room) return room.ground === 'planks' ? 'wood' : room.ground;
  if (map.height(x, y) > land.height(x, y) + 0.02) return 'wood'; // Brücke oder Steg
  if (!snow && land.path(x, y) < 0.25) return 'earth';
  return snow || land.inland(x, y) < 0 ? 'sand' : 'grass';
}
