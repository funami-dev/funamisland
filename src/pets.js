// Haustiere: wem sie gehören, wie sie heißen, wo sie sich gern aufhalten und was auf ihrem Kärtchen steht.
import { pet } from './objects/pet.js';
import { VILLAGE } from './plan.js';
import { rng } from './noise.js';
import { hypot } from './exact.js';

const NAMES = {
  cat: [['Minka', 1], ['Mohrle', 0], ['Tiger', 0], ['Flocke', 1], ['Krümel', 0], ['Socke', 1], ['Mimi', 1], ['Pfote', 1], ['Schnurri', 0], ['Lakritz', 0], ['Mieze', 1], ['Kasimir', 0]],
  dog: [['Bello', 0], ['Hasso', 0], ['Wuschel', 0], ['Strolch', 0], ['Lumpi', 0], ['Bommel', 0], ['Senta', 1], ['Knuddel', 1], ['Racker', 0], ['Zottel', 1]],
};
const PACK = ['cat', 'dog', 'cat', 'dog', 'cat']; // so viele je Dorf
const RANGE = 26; // weiter vom Haus entfernt es sich nicht, in Kacheln Weg

/** Verteilt Hunde und Katzen auf die Häuser. Eigener Würfel, damit sich an der Insel sonst nichts verschiebt. */
export function pets(plan, land, stand, seed) {
  const rand = rng(seed * 23 + 11), pick = (list) => list.splice(Math.floor(rand() * list.length), 1)[0], names = { cat: [...NAMES.cat], dog: [...NAMES.dog] }, out = [];
  const shuffled = (list) => { const rest = [...list]; return list.map(() => pick(rest)); };
  const near = (a, b) => hypot(a.x - b.x, a.y - b.y);
  /** Platz neben einer Haustür. */
  const beside = (b, side) => {
    const away = 0.55 + (out.length % 3) * 0.3 + (b.type === 'shop' ? 0.75 : 0); // jedes in seiner Reihe, vor dem Laden steht die Auslage
    return { node: b.door, at: [b.door[0] + b.out[0] * away + b.out[1] * side, b.door[1] + b.out[1] * away - b.out[0] * side] };
  };
  const length = (road) => road.reduce((n, p, i) => (i ? n + hypot(p[0] - road[i - 1][0], p[1] - road[i - 1][1]) : 0), 0);
  /** Lieblingsplätze rund um ein Haus. */
  function around(house, others, side) {
    const spots = [beside(house, 0.75)];
    for (const b of others) {
      if (spots.length > 4) break;
      const road = b !== house && land.route(house.door, b.door);
      if (road && length(road) < RANGE) spots.push(beside(b, side() < 0.5 ? 0.75 : -0.75));
    }
    return spots;
  }
  function add(type, house, others) {
    const [name, female] = pick(names[type]), spots = around(house, others, rand);
    const way = (a, b) => (a === b ? [a.at] : [...(a.steps ?? [a.at]), ...(a.node === b.node ? [a.node] : land.route(a.node, b.node)), ...(b.steps ? [...b.steps].reverse() : [b.at])]).map(stand);
    const v = pet({ type, name, female: !!female, house, spots, way, seed: Math.floor(rand() * 1e6) });
    /** Zieht in das Haus eines Spielers. steps: Weg vom Körbchen bis zur Tür. */
    v.lodge = (home, steps) => {
      const next = plan.buildings.filter((b) => b !== home && b.type !== 'church' && near(b, home) < RANGE).sort((a, b) => near(a, home) - near(b, home));
      let n = 0;
      v.settle({ spots: around(home, next, () => ++n % 2), bed: { node: home.door, at: steps[0], steps } });
    };
    out.push(v);
  }
  for (const town of land.towns) {
    const homes = plan.buildings.filter((b) => near(b, town) < VILLAGE + 2 && b.type !== 'church'), free = homes.filter((b) => b.type === 'house');
    for (const type of PACK) if (free.length) add(type, pick(free), shuffled(homes));
  }
  for (const { house } of plan.posts.farms) add('dog', house, []); // Hofhunde bleiben am Hof
  return out;
}

const WORDS = { cat: ['Kater', 'Katze'], dog: ['Hund', 'Hündin'] };
const CLOSENESS = ['Kennt dich noch nicht', 'Hat dich schon beschnuppert', 'Mag dich', 'Hat dich sehr gern'];
/** Karteikarte. level: wie gut man sich kennt, 0 bis 3. */
export function aboutPet(v, level) {
  const { who, type } = v, doing = v.petted ? 'lässt sich streicheln' : v.abed ? 'schläft im Körbchen' : v.fetches ? 'holt das Stöckchen' : v.follows ? `läuft ${v.after || 'dir'} nach` : v.asleep ? 'macht ein Nickerchen' : v.moving ? 'streift umher' : type === 'cat' ? 'putzt sich' : 'schaut sich um';
  return { title: who.first, sub: WORDS[type][who.woman ? 1 : 0], lines: [doing, v.mine ? 'Wohnt bei dir' : v.host ? `Wohnt bei ${v.host.owned}` : `Gehört Familie ${who.family}`], bond: CLOSENESS[level] };
}
const SOUNDS = { cat: ['Miau!', 'Schnurrr ...', 'Mrrau?', 'Schnurr, schnurr.'], dog: ['Wuff!', 'Wuff, wuff!', 'Hechel, hechel.', 'Wau!'] };
/** Antwort auf eine Streicheleinheit. */
export const purr = (v, turn) => [v.asleep ? (v.type === 'cat' ? 'Schnurrr ...' : 'Zzz ... wuff ...') : SOUNDS[v.type][turn % 4]];
