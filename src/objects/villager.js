import { RAMP } from '../palette.js';
import { rng } from '../noise.js';
import { sprite } from '../sprite.js';
import { hypot } from '../exact.js';
import { feastAt } from '../feast.js';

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
const FIDDLE = [['.....w.', '....w..', 'dkkwkkk', 'dkw....', '..w....'], ['w......', '.w.....', 'dkwkkkk', 'dkkw...', '....w..']]; // Geige und Bogen, zwei Bilder
const WAVE = [['..........s', '..........T', '.........T.'], ['.........s.', '.........T.', '.........T.']]; // erhobener Arm neben dem Kopf, zwei Bilder
const BOWL = ['.WNNNW.', '..WWW..'];
const TOOL = { k: [RAMP.bark, 0.36], w: [RAMP.white, 0.4], d: [RAMP.tile, 0.36] };

/** Ist gerade Musik angesagt? */
const jam = ({ day, hour, season }) => { if (!season) return false; const { feast, now } = feastAt({ day, hour, season }); return now && feast.id !== 'market'; };

/**
 * Bewohner mit Tagesablauf. day(hour, date, wet) nennt sein Ziel, er geht zu Fuß dorthin.
 * Wann er einen Schritt macht, bestimmt der Taktgeber in routine.js, dort stehen auch Orte und Rollen.
 * Gleiche Takte ergeben überall denselben Tag, deshalb zählt hier nur, was in advance() und reset() steht.
 * @param {object} o
 * @param {Place} o.home      hier schläft er und wartet Regen ab
 * @param {Place} o.tap       Stube im Gasthaus, falls draußen kein Platz ist
 * @param {object} o.groups   Name -> Orte, von denen einer frei sein muss
 * @param {Function} o.way    Weg zwischen zwei Orten
 * @param {Function} o.line   Weg aus Punkten
 * @param {object} o.beat     Takt: lag = Sekunden seit dem letzten Schritt, dt = seit dem letzten Bild, jump = Zeitsprung
 * @param {Function} o.bed   wo er am Morgen eines Tages aufwacht, sonst zu Hause
 * @param {object} o.crossing Fähren, falls er damit ins andere Dorf fährt (ferries in routine.js)
 */
export function villager({ home, tap, groups, way, line, step, beat, day, crossing, bed = () => home, lantern = false, straw, seed = 1 }) {
  let rand = rng(seed);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const speed = 0.8 + rand() * 0.3, dress = rand() < 0.45, bold = 0.2 + rand() * 0.25, shift = rand() * 9;
  straw ??= rand() < 0.25;
  const pack = rand() < 0.4, coat = pick([RAMP.tile, RAMP.slate, RAMP.leaf, RAMP.yellow, RAMP.blossom, RAMP.white, RAMP.glass]);
  const colors = {
    H: [pick([RAMP.bark, RAMP.bark, RAMP.soil, RAMP.yellow, RAMP.stone]), 0.2], s: [pick([RAMP.skin, RAMP.skin, RAMP.umber]), 0.4], e: [RAMP.bark, 0],
    T: [coat, 0.34], t: [coat, 0.2], P: [pick([RAMP.slate, RAMP.bark, RAMP.soil]), 0.2], B: [RAMP.bark, 0.05],
    Y: [RAMP.yellow, 0.42], y: [RAMP.yellow, 0.26], K: [RAMP.bark, 0.36], k: [RAMP.bark, 0.2], G: [RAMP.glow, 0.85], W: [RAMP.white, 0.46], N: [RAMP.amber, 0.4],
  };
  const shade = pick([RAMP.tile, RAMP.paint, RAMP.yellow, RAMP.leaf]), umbrella = { U: [shade, 0.42], u: [shade, 0.26], k: [RAMP.bark, 0.2] };
  const legs = dress ? SKIRT : TROUSERS;

  let place = home, target = home, wish = home; // wo er ist (oder herkommt), wohin er geht, was er sich vorgenommen hat
  let path = null, at = 0, local = false, wait = 0, turn = 0; // Weg, Stelle darauf, Weg innerhalb eines Orts
  let talk = null, rested = 0; // redet gerade mit {other, left}, ab diesem Takt wieder ansprechbar
  let stay = 0, called = false; // wie lange er schon an seinem Ort ist, ob er gerade einen Spieler besucht
  let bound = false, ride = null; // will er übers Wasser, sein Platz auf der Fähre {k, seat, order, from, slip}
  let waving = false; // winkt der Spielerin oder dem Spieler, nur auf diesem Bildschirm
  let performs = false; // spielt in der Gaststube auf
  let shown = false, visible = false, heading = [1, 0], z = 0, dark = false;

  const claim = (p) => { if (target.by === seed) target.by = undefined; target = p; if (p.shared) p.by = seed; };
  /** Freier Warteplatz auf einem Steg. */
  const berth = (shore) => { const list = crossing.quays[shore]; return list.find((p) => p.by === undefined || p.by === seed) ?? list.at(-1); };
  /** Macht aus dem Vorhaben einen Ort; in Gruppen den nächsten freien. */
  function resolve(goal) {
    if (goal === 'taproom') return tap;
    if (typeof goal !== 'string') return goal;
    const list = groups[goal], from = Math.floor(rand() * list.length) * (list.spare && goal !== 'away' ? 0 : 1);
    const mate = goal === 'pub' || goal === 'camp' || goal === 'feast' ? list.indexOf(self.who?.partner?.target) : -1; // Paare sitzen beieinander
    if (mate >= 0) for (const i of goal === 'pub' ? [(mate + 4) % 8] : [mate + 1, mate - 1]) if (list[i] && (list[i].by === undefined || list[i].by === seed)) { list[i].shared = true; return list[i]; }
    for (let i = 0; i < list.length; i++) { const p = list[(from + i) % list.length]; if (p.by === undefined || p.by === seed) { p.shared = true; return p; } }
    return list.spare ?? home;
  }
  /** Schlägt einen neuen Weg ein, notfalls mitten auf dem alten. */
  function head(to) {
    bound = !!crossing && to.shore !== undefined && place.shore !== undefined && to.shore !== place.shore;
    if (bound) to = target.order !== undefined && target.shore === place.shore ? target : berth(place.shore);
    if (to === target) return;
    claim(to);
    const next = way(place, to);
    if (!next) { claim(home); return; }
    if (!path) { if (to !== place) { path = next; at = 0; } return; }
    if (local) { path = line([place.leg.at(-1), [path[Math.round(at)][0], path[Math.round(at)][1]]]); at = path.length - 1; local = false; }
    // Zurück bis dorthin, wo alter und neuer Weg sich trennen. Das Gelaufene bleibt vorn stehen,
    // so findet er auch nach mehrmaligem Umplanen bis zum Ausgangspunkt zurück
    const here = Math.min(path.length - 1, Math.floor(at)), back = [];
    let join = 0;
    search: for (let i = here; i >= 0; i--) {
      back.push(path[i]);
      i = path.findIndex((p) => hypot(p[0] - path[i][0], p[1] - path[i][1]) < 0.2); // Schleifen nicht noch einmal gehen
      for (let j = next.length - 1; j >= 0; j--) if (hypot(next[j][0] - path[i][0], next[j][1] - path[i][1]) < 0.35) { join = j; break search; }
    }
    path = [...path.slice(0, here + 1), ...back, ...next.slice(join)]; at = here + 1;
  }
  function advance(dt, hour, date, wetness, cold = false, call = undefined) {
    stay = path ? 0 : stay + dt; called = !!call && place === call && !path;
    if (ride) {
      const shore = crossing.landed(ride.k, ride.from, ride.order);
      if (shore === null) return;
      crossing.leave(ride.k, ride.seat);
      ride = null; wish = null;
      claim(berth(shore)); place = target;
      return;
    }
    if (talk) { if ((talk.left -= dt) > 0) return; talk = null; }
    const goal = call ?? day(hour, date, wetness > bold, cold);
    if (goal !== wish) {
      const { vessel } = place;
      if (vessel && !path && !vessel.row(dt, false)) return; // erst wieder anlegen
      wish = goal; head(resolve(goal));
    } else if (place.vessel && !path) place.vessel.row(dt, true);
    if (bound && !path && place.order !== undefined) { // am Steg: warten, bis eine Fähre da ist
      const k = crossing.open(place.shore, place.order);
      if (k < 0) return;
      ride = { k, seat: crossing.board(k, seed), order: place.order, from: place.shore, slip: null };
      place.by = undefined;
      return;
    }
    if (path) {
      at += dt * speed / step;
      if (at < path.length - 1) return;
      if (!local) place = target;
      if (place.spots) { at = path.length - 1; local = true; wait += dt; if (wait > 4) { wait = 0; path = line([path.at(-1).slice(0, 2), place.spots[turn++ % place.spots.length]]); at = 0; } } else path = null;
    }
  }
  /** Früh am Morgen eines Tages: alle liegen im Bett. */
  function reset(date) {
    rand = rng(seed + date * 7919);
    place.vessel?.row(Infinity, false);
    if (ride) crossing.leave(ride.k, ride.seat);
    ride = talk = null; bound = false; rested = 0;
    path = null; local = called = false; at = wait = turn = stay = 0;
    wish = bed(date); claim(wish); place = wish;
  }

  /** Zeichnet ihn an einer Stelle; heading ist die Blickrichtung, doing die Tätigkeit im Stehen. */
  function pose(g, { time, sky }, x, y, z, heading, walking, doing, indoors = false) {
    if (doing === 'sleep') { sprite(g, [x, y, z], ['.HHH.', 'HHHHH', 'HsssH', '.sss.'], colors); return; }
    const toward = g.F[0] * heading[0] + g.F[1] * heading[1] > -0.05, left = g.sideways(...heading) < 0;
    const act = walking ? '' : doing, phase = walking ? Math.floor((time + shift) * speed * 7) & 3 : act === 'dance' ? Math.floor(time * 5 + shift) & 3 : 0;
    const p = [x, y, z], nod = !walking && act !== 'fish' && Math.floor(time * 1.1 + shift) % 7 === 0 ? 1 : 0;
    let face = toward ? FACE : NAPE;
    if (straw) face = [...STRAW, ...face.slice(3)];
    const body = [...face, ...(pack && !toward && act !== 'sit' ? PACK : CHEST), ...(act === 'sit' ? LAP : legs[phase])];
    sprite(g, p, body, colors, left, (phase & 1) + nod);
    if (act === 'hoe') sprite(g, p, HOE[Math.floor(time * 1.6 + shift) & 1].map((r) => `.....${r}`), TOOL, left, 1);
    if (self.sips) sprite(g, p, toward ? BOWL : BOWL.map((r) => r.slice(3)), colors, left, toward ? 4 : 5);
    if (act === 'play') sprite(g, p, FIDDLE[Math.floor(time * 3.4) & 1].map((r) => `....${r}`), TOOL, left, 5);
    if (act === 'fish') sprite(g, p, ROD.map((r) => `........${r}`), TOOL, left, 0);
    if (waving) sprite(g, p, WAVE[Math.floor(time * 5) & 1], colors, left, 6);
    if (sky.rain > 0.3 && !indoors && act !== 'hoe') sprite(g, p, UMBRELLA, umbrella, false, 11 + (phase & 1));
    if (dark && !indoors && (walking || lantern)) sprite(g, p, left ? ['G......', 'G......'] : ['......G', '......G'], colors, false, 4 + (phase & 1));
  }

  const self = {
    x: home.node[0], y: home.node[1], r: 0.5, h: 0.9, kind: 'villager',
    regard: null, // {x, y, wave}: sieht zu dieser Stelle hin, nur zum Zeichnen
    who: null, woman: dress, // Name und Beruf vergibt people.js
    /** Gespräch im Gehen: {other, left}, sonst null. */
    get talk() { return talk; },
    get stands() { return path[Math.min(path.length - 1, Math.floor(at))]; },
    /** Kann man ihn jetzt ansprechen? Nur unterwegs auf kurzen Wegen, wer zur Fähre oder weit nach Hause will, hat keine Zeit. */
    idle: (beats) => !!path && !local && !talk && !crossing && !ride && beats >= rested && at > 6 && at < path.length - 7 && (path.length - at) * step < 70,
    meet(other, left, until, key) { talk = { other, left, key }; rested = until; },
    spot: null, // hier war er im letzten Bild zu sehen
    shore: home.shore, get target() { return target; }, get bound() { return bound; },
    /** Ist er gerade bei einem Spieler zu Besuch, und seit wie vielen Sekunden? */
    get called() { return called; }, lodging: home,
    leads: null, // zeigt einem sein Zuhause und geht dazu an diese Stelle, nur zum Zeichnen
    get stay() { return stay; },
    sips: false, // isst Suppe, nur zum Zeichnen
    get place() { return place; }, get busy() { return !!path && !local; },
    /** Platz auf der Fähre: {k, seat}, null an Land. */
    get ride() { return ride; },

    reset, advance,

    /** Macht er gerade Musik? */
    get plays() { return !!self.musician && !path && !talk && (place.act === 'play' || performs); },

    update(env) {
      const { hour, time, shared } = env;
      performs = !!self.musician && place === tap && place !== home && jam(env);
      this.spot = null;
      const { lag, dt, jump } = beat;
      dark = hour > 19 || hour < 6;
      shown = !!ride || !!path || !place.inside;
      if (!shown) { visible = false; [this.x, this.y] = place.leg.at(-1) ?? place.node; return; }
      if (ride) { // sitzt an Bord; vom Steg zum Platz geht er in Schritten, während die Fähre noch liegt
        const [x, y, high] = crossing.seat(ride.k, ride.seat), was = ride.slip ??= jump || !visible ? [0, 0, 0] : [this.x - x, this.y - y, z - high];
        const far = hypot(was[0], was[1]), k = jump || far < 0.02 ? 0 : Math.max(0, 1 - dt * speed * 2 / far);
        ride.slip = was.map((v) => v * k);
        [this.x, this.y, z] = [x + ride.slip[0], y + ride.slip[1], high + ride.slip[2]];
        heading = crossing.heading(ride.k); visible = true;
        return;
      }
      let goal;
      if (path) {
        const s = Math.min(at + (talk ? 0 : lag * speed / step), path.length - 1), i = Math.max(0, Math.min(path.length - 2, Math.floor(s))), f = Math.min(1, s - i), a = path[i], b = path[i + 1] ?? a, len = hypot(b[0] - a[0], b[1] - a[1]);
        if (len > 0.01) heading = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
        // Rechts gehen, damit Entgegenkommende aneinander vorbeipassen; an den Enden mittig
        const lane = 0.16 * Math.max(0, Math.min(1, s / 4, (path.length - 1 - s) / 4));
        goal = [a[0] + (b[0] - a[0]) * f - heading[1] * lane, a[1] + (b[1] - a[1]) * f + heading[0] * lane];
        z = a[2] + (b[2] - a[2]) * f;
        if (talk) { const [ox, oy] = talk.other.stands ?? goal, ex = ox - a[0], ey = oy - a[1], l = hypot(ex, ey); if (l > 0.05) heading = [ex / l, ey / l]; }
      } else { const stand = place.leg.at(-1); goal = place.sway ? place.sway(shared ? hour * 20 : time) : stand; z = place.z ??= line([stand, stand]).at(-1)[2]; heading = place.face; }
      const dx = goal[0] - this.x, dy = goal[1] - this.y, far = hypot(dx, dy), most = dt * speed * 2;
      const k = jump || !visible || far <= most ? 1 : most / far; // Wechsel der Wegseite nicht springen lassen
      this.x += dx * k; this.y += dy * k;
      visible = true;
    },

    shadow(g) {
      if (shown) for (const [up, r] of [[0.35, 0.1], [0.5, 0.13], [0.7, 0.1]]) g.cast(this.x, this.y, z + up, r);
    },

    live(g, env) {
      const { room } = g, { regard } = this;
      waving = !!regard?.wave;
      const facing = (h, x, y) => { const dx = regard ? regard.x - x : 0, dy = regard ? regard.y - y : 0, l = hypot(dx, dy); return l > 0.05 ? [dx / l, dy / l] : h; };
      if (shown && ride) {
        const walking = Math.abs(ride.slip?.[0]) + Math.abs(ride.slip?.[1]) > 0.05, full = env.seats?.has(`${ride.k}:${ride.seat}`);
        // Sitzt dort ein Spieler, steht er daneben im Gang
        const at = full ? [this.x - heading[0] * 0.35, this.y - heading[1] * 0.35, z - 0.2] : [this.x, this.y, z];
        this.spot = at;
        return pose(g, env, ...at, walking ? heading : facing(heading, this.x, this.y), walking, full ? '' : 'sit');
      }
      if (shown) {
        const walking = !!path && !talk && at < path.length - 1, full = !walking && place.act === 'sit' && env.guests.some((q) => hypot(q[0] - this.x, q[1] - this.y) < 0.3);
        // Sitzt dort schon ein Spieler, bleibt er dahinter stehen
        this.spot = full ? [this.x - heading[0] * 0.5, this.y - heading[1] * 0.5, z] : [this.x, this.y, z];
        return pose(g, env, ...this.spot, walking ? heading : facing(heading, this.x, this.y), walking, full || talk ? '' : place.act);
      }
      if (!room || place.room !== room) return;
      const s = room.seat(this, place === home, place === home && (env.hour > room.bedtime || env.hour < 5.8), room.fresh ? null : beat.dt) ?? (called ? room.stood() : null); // kein Stuhl frei: bleibt er eben stehen
      if (!s) return;
      this.spot = [s.x, s.y, s.z]; this.asleep = s.act === 'sleep';
      pose(g, env, ...this.spot, s.walking || this.asleep ? s.face : facing(s.face, s.x, s.y), s.walking, performs && !s.walking ? 'play' : s.act, true);
    },

    lampsLive() { return shown && dark && (path || lantern) ? [{ p: [this.x, this.y, z + 0.3], n: [0, 0, 1], r: lantern ? 2.4 : 1.7 }] : []; },
  };
  return self;
}
