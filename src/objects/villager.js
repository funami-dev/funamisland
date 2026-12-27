import { RAMP } from '../palette.js';
import { rng } from '../noise.js';
import { sprite } from '../sprite.js';

const FACE = ['..HHH..', '.HHHHH.', '.HsssH.', '.ssese.', '..sss..'];
const NAPE = ['..HHH..', '.HHHHH.', '.HHHHH.', '.HHHHH.', '..HHH..'];
const STRAW = ['..YYY..', '.YYYYY.', 'yyyyyyy']; // Strohhut ersetzt die oberen Zeilen
const CHEST = ['.TTTTT.', 'TTTTTTT', 'sTTTTTs', '.ttttt.'];
const PACK = ['.TKKKT.', 'TKKKKKT', 'sKKKKKs', '.tkkkt.'];
// Vier Schrittphasen
const TROUSERS = [
  ['.PP.PP.', '.PP.PP.', '.BB.BB.'],
  ['.PP.PP.', '.PP.BB.', '.BB....'],
  ['.PP.PP.', '.PP.PP.', '.BB.BB.'],
  ['.PP.PP.', '.BB.PP.', '....BB.'],
];
const SKIRT = [
  ['.TTTTT.', 'TTTTTTT', '..B.B..'],
  ['.TTTTT.', 'TTTTTTT', '..B....'],
  ['.TTTTT.', 'TTTTTTT', '..B.B..'],
  ['.TTTTT.', 'TTTTTTT', '....B..'],
];

const UMBRELLA = ['....u....', '..UUUUU..', '.UUUUUUU.', 'UuUUuUUuU', '....k....', '....k....'];

const LAP = ['.PPPPP.', '.B...B.'];
const HOE = [['.....w', '.....w', '....k.', '...k..', '..k...', '.k....'], ['......', '......', '......', '.kkk..', '....kk', '.....w']];
const ROD = ['......kk', '....kk.w', '..kk...w', 'kk.....w', '.......w', '.......w', '.......w', '.......w'];
const TOOL = { k: [RAMP.bark, 0.36], w: [RAMP.white, 0.4] };
const WARP = 1.5, WARP_STEP = 0.25, PACE = 20; // Stunden Vorlauf nach einem Zeitsprung, Schrittweite in s, Sekunden je Stunde

/**
 * Bewohner mit Tagesablauf. day(hour, date, wet) nennt sein Ziel, er geht zu Fuß dorthin.
 * Springt die Uhr, wird sein Tag ab anderthalb Stunden vorher nachgespielt. Orte und Rollen stehen in routine.js.
 * @param {object} o
 * @param {Place} o.home      hier schläft er und wartet Regen ab
 * @param {Place} o.tap       Stube im Gasthaus, falls draußen kein Platz ist
 * @param {object} o.groups   Name -> Orte, von denen einer frei sein muss
 * @param {Function} o.way    Weg zwischen zwei Orten
 * @param {Function} o.line   Weg aus Punkten
 */
export function villager({ home, tap, groups, way, line, step, day, lantern = false, straw, seed = 1 }) {
  const rand = rng(seed), pick = (list) => list[Math.floor(rand() * list.length)];
  const speed = 0.8 + rand() * 0.3, dress = rand() < 0.45, bold = 0.2 + rand() * 0.25, shift = rand() * 9;
  straw ??= rand() < 0.25;
  const pack = rand() < 0.4, coat = pick([RAMP.tile, RAMP.slate, RAMP.leaf, RAMP.yellow, RAMP.blossom, RAMP.white, RAMP.glass]);
  const colors = {
    H: [pick([RAMP.bark, RAMP.bark, RAMP.soil, RAMP.yellow, RAMP.stone]), 0.2], s: [pick([RAMP.skin, RAMP.skin, RAMP.umber]), 0.4], e: [RAMP.bark, 0],
    T: [coat, 0.34], t: [coat, 0.2], P: [pick([RAMP.slate, RAMP.bark, RAMP.soil]), 0.2], B: [RAMP.bark, 0.05],
    Y: [RAMP.yellow, 0.42], y: [RAMP.yellow, 0.26], K: [RAMP.bark, 0.36], k: [RAMP.bark, 0.2], G: [RAMP.glow, 0.85],
  };
  const shade = pick([RAMP.tile, RAMP.paint, RAMP.yellow, RAMP.leaf]), umbrella = { U: [shade, 0.42], u: [shade, 0.26], k: [RAMP.bark, 0.2] };
  const legs = dress ? SKIRT : TROUSERS;

  let place = home, target = home, wish = home; // wo er ist (oder herkommt), wohin er geht, was er sich vorgenommen hat
  let path = null, at = 0, local = false, wait = 0, turn = 0; // Weg, Stelle darauf, Weg innerhalb eines Orts
  let shown = false, visible = false, heading = [1, 0], z = 0, dark = false, clock, seen, skipped = 0;

  const claim = (p) => { if (target.by === seed) target.by = undefined; target = p; if (p.shared) p.by = seed; };
  /** Macht aus dem Vorhaben einen Ort; in Gruppen den nächsten freien. */
  function resolve(goal) {
    if (goal === 'taproom') return tap;
    if (typeof goal !== 'string') return goal;
    const list = groups[goal], from = Math.floor(rand() * list.length) * (goal === 'pub' ? 0 : 1);
    for (let i = 0; i < list.length; i++) { const p = list[(from + i) % list.length]; if (p.by === undefined || p.by === seed) { p.shared = true; return p; } }
    return goal === 'pub' ? tap : home;
  }
  /** Schlägt einen neuen Weg ein, notfalls mitten auf dem alten. */
  function head(to) {
    if (to === target) return;
    claim(to);
    const next = way(place, to);
    if (!next) { claim(home); return; }
    if (!path) { if (to !== place) { path = next; at = 0; } return; }
    if (local) { path = line([place.leg.at(-1), [path[Math.round(at)][0], path[Math.round(at)][1]]]); at = path.length - 1; local = false; }
    // Zurück bis dorthin, wo alter und neuer Weg sich trennen
    const back = [];
    for (let i = Math.min(path.length - 1, Math.floor(at)); i >= 0; i--) {
      back.push(path[i]);
      for (let j = next.length - 1; j >= 0; j--) if (Math.hypot(next[j][0] - path[i][0], next[j][1] - path[i][1]) < 0.35) { path = [...back, ...next.slice(j)]; at = 0; return; }
    }
    path = [...back, ...next]; at = 0;
  }
  function advance(dt, hour, date, wet) {
    const goal = day(hour, date, wet);
    if (goal !== wish) {
      const { vessel } = place;
      if (vessel && !path && !vessel.row(dt, false)) return; // erst wieder anlegen
      wish = goal; head(resolve(goal));
    } else if (place.vessel && !path) place.vessel.row(dt, true);
    if (path) {
      at += dt * speed / step;
      if (at < path.length - 1) return;
      if (!local) place = target;
      if (place.spots) { at = path.length - 1; local = true; wait += dt; if (wait > 4) { wait = 0; path = line([path.at(-1).slice(0, 2), place.spots[turn++ % place.spots.length]]); at = 0; } } else path = null;
    }
  }
  /** Spielt die letzten anderthalb Stunden nach. */
  function warp(hour, date, wet) {
    const start = hour - WARP, then = (h) => (h < 0 ? [h + 24, date - 1] : [h, date]);
    place.vessel?.row(Infinity, false);
    path = null; local = false; wait = 0; turn = 0;
    wish = day(...then(start), wet);
    const to = resolve(wish);
    claim(way(home, to) ? to : home); place = target;
    if (place.spots) { path = line([place.leg.at(-1), place.spots[0]]); at = path.length - 1; local = true; }
    for (let t = 0; t < WARP * PACE; t += WARP_STEP) advance(WARP_STEP, ...then(start + t / PACE), wet);
  }

  return {
    x: home.node[0], y: home.node[1], r: 0.5, h: 0.9, kind: 'villager',
    get place() { return place; }, get busy() { return !!path && !local; },

    update({ time, hour, day: date, sky }) {
      dark = hour > 19 || hour < 6;
      const wet = Math.max(sky.rain, sky.storm * 0.8) > bold, fresh = clock === undefined, dt = fresh ? 0 : time - clock;
      const gone = fresh ? 0 : Math.abs(((hour - seen + 36) % 24) - 12);
      skipped += Math.max(0, gone - dt * 0.06);
      clock = time; seen = hour;
      const jump = fresh || skipped > 0.3;
      if (jump) { skipped = 0; warp(hour, date, wet); } else advance(dt, hour, date, wet);

      shown = !!path || !place.inside;
      if (!shown) { visible = false; [this.x, this.y] = place.leg.at(-1) ?? place.node; return; }
      let goal;
      if (path) {
        const s = Math.min(at, path.length - 1), i = Math.max(0, Math.min(path.length - 2, Math.floor(s))), f = Math.min(1, s - i), a = path[i], b = path[i + 1] ?? a, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len > 0.01) heading = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
        // Rechts gehen, damit Entgegenkommende aneinander vorbeipassen; an den Enden mittig
        const lane = 0.16 * Math.max(0, Math.min(1, s / 4, (path.length - 1 - s) / 4));
        goal = [a[0] + (b[0] - a[0]) * f - heading[1] * lane, a[1] + (b[1] - a[1]) * f + heading[0] * lane];
        z = a[2] + (b[2] - a[2]) * f;
      } else { goal = place.leg.at(-1); z = place.z ??= line([goal, goal]).at(-1)[2]; heading = place.face; }
      const dx = goal[0] - this.x, dy = goal[1] - this.y, far = Math.hypot(dx, dy), most = dt * speed * 2;
      const k = jump || !visible || far <= most ? 1 : most / far; // Wechsel der Wegseite nicht springen lassen
      this.x += dx * k; this.y += dy * k;
      visible = true;
    },

    shadow(g) {
      if (shown) for (const [up, r] of [[0.35, 0.1], [0.5, 0.13], [0.7, 0.1]]) g.cast(this.x, this.y, z + up, r);
    },

    live(g, { time, sky }) {
      if (!shown) return;
      const toward = g.F[0] * heading[0] + g.F[1] * heading[1] > -0.05, left = g.sideways(...heading) < 0;
      const walking = path && at < path.length - 1, act = walking ? '' : place.act, phase = walking ? Math.floor((time + shift) * speed * 7) & 3 : 0;
      const p = [this.x, this.y, z], nod = !walking && act !== 'fish' && Math.floor(time * 1.1 + shift) % 7 === 0 ? 1 : 0;
      let face = toward ? FACE : NAPE;
      if (straw) face = [...STRAW, ...face.slice(3)];
      const body = [...face, ...(pack && !toward && act !== 'sit' ? PACK : CHEST), ...(act === 'sit' ? LAP : legs[phase])];
      sprite(g, p, body, colors, left, (phase & 1) + nod);
      if (act === 'hoe') sprite(g, p, HOE[Math.floor(time * 1.6 + shift) & 1].map((r) => (left ? `${r}.....` : `.....${r}`)), TOOL, left, 1);
      if (act === 'fish') sprite(g, p, ROD.map((r) => (left ? `${r}........` : `........${r}`)), TOOL, left, 0);
      if (sky.rain > 0.3 && act !== 'hoe') sprite(g, p, UMBRELLA, umbrella, false, 11 + (phase & 1));
      if (dark && (walking || lantern)) sprite(g, p, left ? ['G......', 'G......'] : ['......G', '......G'], colors, false, 4 + (phase & 1));
    },

    lampsLive() { return shown && dark && (path || lantern) ? [{ p: [this.x, this.y, z + 0.3], n: [0, 0, 1], r: lantern ? 2.4 : 1.7 }] : []; },
  };
}
