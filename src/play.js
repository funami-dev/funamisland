// Apportieren: Stöckchen werfen, der Hund bringt es zurück. Wie der Hund läuft, steht in objects/pet.js.
import { RAMP } from './palette.js';
import { sprite } from './sprite.js';
import { hypot } from './exact.js';
import { THROW } from './protocol.js';

const SWING = 350; // so lange bleibt der Arm oben, in Millisekunden

/** Wo landet das Stöckchen, wenn man nach to wirft? null: Dort kommt kein Hund hin. */
export function aim(map, { x, y }, to) {
  const dx = to[0] - x, dy = to[1] - y, far = hypot(dx, dy);
  for (let s = Math.min(far, THROW); s >= 1; s -= 0.4) {
    const p = [x + dx / far * s, y + dy / far * s];
    if (!map.free(...p) || map.roomAt(...p)) continue;
    const way = map.find([x, y], p), long = way.reduce((n, q, i) => n + hypot(q[0] - (way[i - 1]?.[0] ?? x), q[1] - (way[i - 1]?.[1] ?? y)), 0);
    if (way.length && long < s * 1.6 + 2) return p; // nicht hinter ein Haus oder über den Fluss
  }
  return null;
}

const TURNS = [['.......', 'KKKKKKK', 'kkkkkkk'], ['KK.....', '.kKKKk.', '.....KK'], ['..Kk.', '..Kk.', '..Kk.', '..Kk.', '..Kk.'], ['.....KK', '.kKKKk.', 'KK.....']];
const WOOD = { K: [RAMP.umber, 0.62], k: [RAMP.umber, 0.3] };

/** Das Stöckchen eines Hundes. Bei Mitspielern dasselbe, es fliegt dort, sobald ihre Nachricht ankommt. */
export function fetching(dog, map) {
  let flight = null, thrown = -SWING, by = null; // {from, to, start, land}
  return {
    dog, count: 0,
    /** Ist das Stöckchen zurück? */
    get ready() { return !flight; },
    /** Was eine Figur dabei hält, siehe HELD in look.js. turn: Ist sie an der Reihe? */
    held: (o, turn, now) => (by === o && now - thrown < SWING ? 'throw' : turn && !flight ? 'stick' : ''),
    throw(me, p, now) {
      const far = hypot(p[0] - me.x, p[1] - me.y);
      thrown = now; by = me;
      flight = { from: [me.x, me.y, me.z + 0.6], to: [...p, map.height(...p) + 0.03], start: now, land: now + 350 + far * 90, high: 0.5 + far * 0.16 };
      dog.fetch(p, flight.land, now);
      this.count++;
    },
    /** Einmal je Bild. Sagt true, wenn der Hund es gerade zurückgebracht hat. */
    step() { if (!flight || dog.fetches) return false; flight = null; return true; },
    draw(g, now) {
      if (!flight || dog.carries) return;
      const { from, to, start, land, high } = flight, k = Math.min(1, (now - start) / (land - start)), at = from.map((v, i) => v + (to[i] - v) * k);
      at[2] += high * 4 * k * (1 - k);
      sprite(g, at, TURNS[k < 1 ? Math.floor((now - start) / 70) & 3 : 0], WOOD);
    },
  };
}
