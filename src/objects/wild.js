// Wilde Tiere. Sie reagieren auf niemanden: Wo eines ist, folgt allein aus der Uhr der Insel, alle sehen es also am selben Ort.
// Wo welche leben, legt fauna.js fest.
import { RAMP } from '../palette.js';
import { hash } from '../noise.js';
import { sprite } from '../sprite.js';
import { hypot } from '../exact.js';

const art = (...rows) => { const w = Math.max(...rows.map((r) => r.length)); return rows.map((r) => r.padEnd(w, '.')); };
const DEER = ['w.cccccccc', 'wccccccccc', '.cccccccCc', '.cCCCCCCcc'], DOE = ['.........c.c', '.........ccc', '.........cecn', '.........cc'], ANTLERS = ['........r..r', '........rr.rr', '.........r.r'];
const LEGS = [['.c.c...c.c', '.c.c...c.c', '.c.c...c.c'], ['.c..c.c..c', 'c...c.c...c', 'c..c...c..c']];
const HOG = ['....mmmmmm', '..bbbbbbbbbm', 't.bbbbbbbbbbbb', 'tbbbbbbbbbbbebb', '.bbbbbbbbbbbbbbn'], TROT = [['..bb.....bb', '..bb.....bb'], ['.bb.b...b.bb', '.b..b...b..b']];
const WOLF = ['...........w.w', '..........wwww', '..........wewwwn', 'tt.wwwwwwwwwwl', '.twwwwwwwwwwl', '..WWWWWWWWWl'], PAWS = [['..w.w....w.w', '..w.w....w.w'], ['.w...w..w..w', '.w...w.w....w']];
const deer = (head) => ({ go: LEGS.map((l) => art(...head, ...DEER, ...l)), idle: art(...head, ...DEER, ...LEGS[0]), eat: art(...DEER.slice(0, 2), '.ccccccccccc', '.cCCCCCCc.ccc', '.c.c...c.c.cec', '.c.c...c.c..cn', '.c.c...c.c'), lie: art(...head.map((r) => r.slice(2)), '.cccccccc', 'wcccccccCc', '.CCCCCCCCcc') });
const hog = (jaw) => ({ go: TROT.map((l) => art(...HOG, `.BBBBBBBBBBB${jaw}bn`, '..BBBBBBBBB', ...l)), idle: art(...HOG, `.BBBBBBBBBBB${jaw}bn`, '..BBBBBBBBB', ...TROT[0]), eat: art('....mmmmm', '..bbbbbbbbm', 't.bbbbbbbbbbb', 'tbbbbbbbbbbbbb', '.bbbbbbbbbbbebb', '.BBBBBBBBBbbbbbb', `..BBBBBBB..bb${jaw}bn`, ...TROT[0].slice(1)), lie: art('...mmmmmm', '.bbbbbbbbbbb', 'bbbbbbbbbbbbebb', 'BBBBBBBBBBBBBbbn') });
const bird = { go: [art('.c.c', '..cc', 'tccceo', '..bb'), art('', 'tccceo', '.cbbc', '.c..c')], idle: art('..cc', '..ceo', 'tccb', '.cbb', '..l'), eat: art('t', '.ccc', '.cbbc', '..l.eo') };

/** Bilder je Art, alle schauen nach rechts: go zwei Schritte, idle stehen, eat Kopf unten, lie liegen. */
const SHAPES = {
  squirrel: { go: [art('.tt.....c', 'tttt...cec', '.tttccccc', '..tcccccw', '..c....c'), art('........c', '.tttt..cec', 'tttttcccc', '...cccccw', '....cc')], idle: art('tt...c', 'ttt.cec', 'ttt.ccn', '.ttccw', '.tcccw', '..cc.c'), eat: art('.t...c', 'ttt.cec', 'ttt.cco', '.ttcco', '.tcccw', '..cc.c'), climb: art('.c', 'cec', 'ccc', '.c', '.tt', 'ttt', 'tt') },
  sparrow: bird, blackbird: bird, tit: bird, robin: bird,
  hedgehog: { go: [art('..s.s.s', '.sSsSsSs', 'sSsSsSsff', 'SsSsSsfefn', '.f.f..f.f'), art('..s.s.s', '.sSsSsSs', 'sSsSsSsff', 'SsSsSsfefn', '..f.ff.f')], idle: art('..s.s.s', '.sSsSsSs', 'sSsSsSsff', 'SsSsSsfefn', '.f.f..f.f'), eat: art('..s.s.s', '.sSsSsSs', 'sSsSsSss', 'SsSsSsSfe', '.f.f..ffn') },
  frog: { go: [art('....ee', '.ggggg', 'gggww', 'g')], idle: art('...ee', '.ggGgg', 'ggggw', 'g.gg.g'), eat: art('...ee', '.ggGgg', 'gggwww', 'g.gwwg'), swim: art('.ee', 'gggg') },
  buck: deer([...ANTLERS, ...DOE]), doe: deer(DOE),
  fawn: { go: [art('......c.c', '......cec', '......ccn', '.ccccccc', 'wcscscsc', '.ccccccc', '.c.c..c.c', '.c.c..c.c'), art('......c.c', '......cec', '......ccn', '.ccccccc', 'wcscscsc', '.ccccccc', '.c..cc..c', 'c...cc..c')], idle: art('......c.c', '......cec', '......ccn', '.ccccccc', 'wcscscsc', '.ccccccc', '.c.c..c.c', '.c.c..c.c'), lie: art('.....c.c', '.....cec', '.ccccccn', 'wcscscsc', '.CCCCCCC') },
  boar: hog('w'), sow: hog('b'),
  piglet: { go: [art('.sssssc', 'tcccccecn', '.sssssc', '.c.c.c.c'), art('.sssssc', 'tcccccecn', '.sssssc', '..cc..cc')], idle: art('.sssssc', 'tcccccecn', '.sssssc', '.c.c.c.c'), lie: art('.sssssc', 'cccccceccn', 'csssssc') },
  wolf: { go: PAWS.map((l) => art(...WOLF, ...l)), idle: art(...WOLF, ...PAWS[0]), lie: art('..........w.w', '..........wwww', '.wwwwwwwwwwewwn', 'twwwwwwwwwwwl', 'tWWWWWWWWWWWW') },
};
const eye = [RAMP.bark, 0], beak = [RAMP.yellow, 0.38], coat = (ramp, amb, more) => ({ c: [ramp, amb], C: [ramp, amb - 0.14], e: eye, n: eye, ...more });
const COLORS = {
  squirrel: coat(RAMP.rust, 0.2, { t: [RAMP.rust, 0.32], w: [RAMP.white, 0.5], o: [RAMP.umber, 0.3] }),
  sparrow: coat(RAMP.umber, 0.44, { b: [RAMP.plaster, 0.44], t: [RAMP.umber, 0.24], o: [RAMP.stone, 0.2], l: [RAMP.bark, 0.2] }),
  blackbird: coat(RAMP.slate, -0.12, { b: [RAMP.slate, -0.18], t: [RAMP.slate, -0.18], e: [RAMP.yellow, 0.4], o: beak, l: beak }),
  tit: coat(RAMP.paint, 0.5, { b: [RAMP.yellow, 0.48], t: [RAMP.paint, 0.3], o: eye, l: [RAMP.bark, 0.2] }),
  robin: coat(RAMP.umber, 0.36, { b: [RAMP.rust, 0.56], t: [RAMP.umber, 0.22], o: eye, l: [RAMP.bark, 0.2] }),
  hedgehog: { s: [RAMP.umber, 0.34], S: [RAMP.bark, 0.14], f: [RAMP.path, 0.5], e: eye, n: eye },
  frog: { g: [RAMP.leaf, 0.16], G: [RAMP.leaf, -0.08], w: [RAMP.meadow, 0.5], e: [RAMP.yellow, 0.46] },
  buck: coat(RAMP.umber, 0.26, { w: [RAMP.white, 0.5], r: [RAMP.path, 0.4] }), doe: coat(RAMP.umber, 0.32, { w: [RAMP.white, 0.5] }), fawn: coat(RAMP.umber, 0.36, { w: [RAMP.white, 0.5], s: [RAMP.white, 0.46] }),
  boar: { b: [RAMP.cliff, 0], B: [RAMP.cliff, -0.1], m: [RAMP.cliff, -0.15], t: [RAMP.cliff, -0.1], w: [RAMP.white, 0.56], e: [RAMP.yellow, 0.2], n: [RAMP.umber, 0.42] },
  sow: { b: [RAMP.cliff, 0.12], B: [RAMP.cliff, 0], m: [RAMP.cliff, -0.06], t: [RAMP.cliff, -0.04], e: eye, n: [RAMP.umber, 0.46] },
  piglet: coat(RAMP.umber, 0.38, { s: [RAMP.sand, 0.5], t: [RAMP.umber, 0.2] }),
  wolf: { w: [RAMP.stone, 0.02], W: [RAMP.stone, -0.08], t: [RAMP.stone, -0.08], l: [RAMP.stone, 0.16], e: [RAMP.yellow, 0.4], n: eye },
};
const NIGHT_EYES = { ...COLORS.wolf, e: [RAMP.glow, 0.55] };
/** name: Kärtchen, size: Schattenradius, gait: Schritte je Kachel, hop: Sprunghöhe, fly: Flughöhe, print: Spur im Schnee als [Form, Schrittlänge, Abstand von der Mitte]. */
const KINDS = {
  squirrel: { name: 'Eichhörnchen', size: 0.09, gait: 2.4, hop: 0.12, print: ['hop', 0.83, 0] }, hedgehog: { name: 'Igel', size: 0.1, gait: 7 }, frog: { name: 'Frosch', size: 0.07, gait: 2, hop: 0.3 },
  sparrow: { name: 'Spatz', size: 0.05, fly: 4.5, print: ['bird'] }, blackbird: { name: 'Amsel', size: 0.06, fly: 4, print: ['bird'] }, tit: { name: 'Blaumeise', size: 0.05, fly: 4.5, print: ['bird'] }, robin: { name: 'Rotkehlchen', size: 0.05, fly: 3.5, print: ['bird'] },
  buck: { name: 'Rehbock', size: 0.2, gait: 1.8, print: ['hoof', 0.34, 0.06] }, doe: { name: 'Reh', size: 0.2, gait: 1.8, print: ['hoof', 0.34, 0.06] }, fawn: { name: 'Rehkitz', size: 0.13, gait: 2.6, print: ['dot', 0.24, 0.05] },
  boar: { name: 'Keiler', size: 0.24, gait: 2.2, print: ['trotter', 0.32, 0.09] }, sow: { name: 'Bache', size: 0.22, gait: 2.4, print: ['trotter', 0.3, 0.08] }, piglet: { name: 'Frischling', size: 0.1, gait: 4, print: ['dot', 0.18, 0.05] },
  wolf: { name: 'Wolf', size: 0.2, gait: 1.7, print: ['paw', 0.42, 0.02] },
};
const HOUR = 20; // Sekunden je Spielstunde

/**
 * Ein Tier oder eine Gruppe auf einem Rundweg. Am Ende des Wegs geht es denselben zurück.
 * @param {string[]} members   Art je Tier
 * @param {number[][][]} stops  Rastplätze: je Halt eine Stelle [x, y] für jedes Tier
 * @param {number} speed       Kacheln je Sekunde
 * @param {number[]} rest      kürzeste und längste Rast in Sekunden
 * @param {number} lag         so viele Sekunden später bricht jeder Nächste auf
 * @param {Function} awake     (Stunde, Jahreszeit) -> ist es zu dieser Zeit draußen? Entschieden wird es bei jedem Aufbruch
 * @param {Function} level     Höhe des Bodens an einer Stelle, 0 wenn nichts angegeben ist
 */
export function wild({ members, stops, speed, rest, lag = 0, awake = () => true, level = () => 0, seed = 1 }) {
  const tour = [...stops, ...stops.slice(1, -1).reverse()], n = tour.length, late = lag * (members.length - 1);
  const legs = tour.map((from, k) => {
    const to = tour[(k + 1) % n], len = members.map((_, i) => hypot(to[i][0] - from[i][0], to[i][1] - from[i][1]));
    return { from, to, len, lasts: late + Math.max(...len) / speed + rest[0] + hash(seed, k, 1) * (rest[1] - rest[0]) };
  });
  let total = 0;
  for (const l of legs) { l.start = total; total += l.lasts; }
  const shift = hash(seed, 2) * total, points = stops.flat(), mid = [0, 1].map((a) => (Math.min(...points.map((p) => p[a])) + Math.max(...points.map((p) => p[a]))) / 2);

  /** Wo ist Tier i? sail zählt die Stunden der Insel. u: Sekunden seit dem Aufbruch, still: seit der Ankunft, left: bis zum nächsten Aufbruch, done: Anteil des Wegs. */
  function at(i, sail) {
    const t = (((sail * HOUR + shift) % total) + total) % total;
    let k = legs.length - 1;
    while (legs[k].start > t) k--;
    let u = t - legs[k].start - lag * i;
    if (u < 0) { k = (k + n - 1) % n; u += legs[k].lasts; }
    const { from, to, len, lasts } = legs[k], done = len[i] < 0.01 ? 1 : Math.min(1, u * speed / len[i]), a = from[i], b = to[i];
    return { p: [a[0] + (b[0] - a[0]) * done, a[1] + (b[1] - a[1]) * done], to: [b[0] - a[0], b[1] - a[1]], k, u, done, gone: done * len[i], still: u - len[i] / speed, left: lasts - u };
  }
  /** War Tier i auf dem Weg draußen, der vor ago Sekunden begann? */
  const out = (i, ago, hour, season) => awake((((hour - (ago - lag * i) / HOUR) % 24) + 24) % 24, season);
  /** Beim Picken hüpft ein Vogel von Stelle zu Stelle, so weit liegt die j-te vom Halt entfernt. */
  const peck = (id, j) => [(hash(id, j, 5) - 0.5) * 0.8, (hash(id, j, 6) - 0.5) * 0.8];

  /** Wege der letzten Sekunden: {k: Nummer, ago: vor so vielen Sekunden begonnen}. */
  function walks(sail, seconds) {
    const list = [];
    let ago = (((sail * HOUR + shift) % total) + total) % total, k = legs.length - 1;
    while (legs[k].start > ago) k--;
    for (ago -= legs[k].start; list.length < 60; ago += legs[k].lasts) { list.push({ k, ago }); if (ago > seconds) break; k = (k + n - 1) % n; }
    return list;
  }
  const steps = new Map();
  /** Alle Abdrücke von Tier i auf Weg k: {t: Sekunden nach Beginn, x, y, along: Laufrichtung}. Sie hängen nur vom Weg ab und werden einmal gerechnet. */
  function footfalls(i, k) {
    const key = i * 1000 + k;
    if (steps.has(key)) return steps.get(key);
    const { print, fly } = KINDS[members[i]], { from, to, len, lasts } = legs[k], [a, b, l] = [from[i], to[i], len[i]], list = [], id = seed + i * 7;
    steps.set(key, list);
    if (!print || l < 0.01) return list;
    const dir = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], here = lag * i + l / speed;
    if (fly) {
      const phase = hash(id) * 5;
      let last = [0, 0];
      for (let s = Math.floor(phase); ; s++) {
        const still = Math.max(0, (s + 0.2 - phase) * 1.7);
        if (here + still > lasts + lag * i) break;
        const p = lasts + lag * i - here - still < 1.8 ? [0, 0] : peck(id, s), d = [p[0] - last[0], p[1] - last[1]], far = hypot(...d);
        if (far > 0.05) for (const side of [-0.045, 0.045]) list.push({ t: here + still, x: b[0] + p[0] - d[1] / far * side, y: b[1] + p[1] + d[0] / far * side, along: [d[0] / far, d[1] / far] });
        last = p;
      }
    } else for (let m = 0; m * print[1] <= l; m++) {
      const gone = m * print[1], t = lag * i + gone / speed, x = a[0] + dir[0] * gone, y = a[1] + dir[1] * gone, put = (side, ahead) => list.push({ t, x: x - dir[1] * side + dir[0] * ahead, y: y + dir[0] * side + dir[1] * ahead, along: dir });
      if (print[0] === 'hop') { put(-0.1, 0.08); put(0.1, 0.08); put(-0.045, -0.06); put(0.045, -0.06); } // Hinterfüße landen vor den Vorderfüßen
      else put(m % 2 ? print[2] : -print[2], (hash(id, k, m) - 0.5) * 0.06);
    }
    return list;
  }
  /** Was zu sehen ist: {p: [x, y, z], rows, left} oder null. */
  function pose(i, { sail, hour, season }) {
    const type = members[i], { gait, hop = 0, fly } = KINDS[type], shape = SHAPES[type], o = at(i, sail), id = seed + i * 7;
    if (!awake((((hour - o.u / HOUR) % 24) + 24) % 24, season)) return null;
    let [x, y] = o.p, z = level(x, y), rows, to = o.to;
    if (fly && o.done < 1) { z += Math.sin(Math.PI * o.done) * Math.min(fly, o.gone / o.done / 2.5 || 0); rows = shape.go[Math.floor(o.u * 9 + i) & 1]; }
    else if (o.done < 1) { const step = Math.abs(Math.sin(Math.PI * o.gone * gait / 2)); z += hop * step; rows = hop && step < 0.35 && type === 'frog' ? shape.idle : shape.go[(Math.floor(o.gone * gait) & 1) % shape.go.length]; }
    else if (type === 'squirrel' && hash(seed, o.k, 3) < 0.6) { // den Stamm hinauf, oben im Laub ist es nicht zu sehen
      z = Math.max(0, Math.min((o.still - 1) * 1.3, (o.left - 0.4) * 1.3));
      if (z > 2) return null;
      rows = z > 0 ? shape.climb : shape.idle;
    } else {
      const s = Math.floor(o.still / 1.7 + hash(id) * 5), what = hash(id, s, o.k); // alle paar Sekunden etwas anderes
      if (fly) { // hüpft beim Picken umher
        const f = o.still / 1.7 + hash(id) * 5 - s, q = Math.min(1, f * 5), a = o.still < 1.7 ? [0, 0] : peck(id, s - 1), b = o.left < 1.8 ? [0, 0] : peck(id, s);
        x += a[0] + (b[0] - a[0]) * q; y += a[1] + (b[1] - a[1]) * q; z += q < 1 ? 0.1 * Math.sin(Math.PI * q) : 0; to = [b[0] - a[0], b[1] - a[1]];
      }
      const lies = shape.lie && o.still > 3 && o.left > 3 && (type === 'wolf' || hash(seed, o.k, 4) < (hour > 9 && hour < 17 ? 0.75 : 0.2));
      rows = lies ? shape.lie : what < 0.6 && shape.eat ? shape.eat : shape.idle;
      if (!lies && hash(id, o.k, 8) < 0.4) to = [-to[0], -to[1]]; // nicht alle schauen in dieselbe Richtung
    }
    if (z < 0 && shape.swim) { rows = shape.swim; z += 0.12; } // Kopf und Rücken schauen heraus
    return { p: [x, y, z], rows, to, type };
  }

  return {
    x: mid[0], y: mid[1], r: Math.max(...points.map((p) => hypot(p[0] - mid[0], p[1] - mid[1]))) + 1, h: KINDS[members[0]].fly ? 6 : 2, kind: 'wild', type: members[0], members, stops, at, pose, walks, footfalls, out, prints: members.map((m) => KINDS[m].print?.[0]), names: members.map((m) => KINDS[m].name),
    seen: [], // was gerade gezeichnet ist: {p, name, wide, high}, für das Kärtchen
    shadow(g, env) { members.forEach((type, i) => { const o = this.pose(i, env), { size } = KINDS[type]; if (o && o.p[2] >= 0) for (const k of size > 0.15 ? [-0.2, 0.2] : [0]) g.cast(o.p[0] + k, o.p[1], o.p[2] + size + 0.08, size); }); },
    live(g, env) {
      const dark = env.hour > 20 || env.hour < 5;
      this.seen = [];
      members.forEach((type, i) => {
        const o = this.pose(i, env);
        if (!o) return;
        sprite(g, o.p, o.rows, dark && type === 'wolf' ? NIGHT_EYES : COLORS[type], g.sideways(...o.to) < 0);
        this.seen.push({ p: o.p, name: KINDS[type].name, wide: o.rows[0].length / 2, high: o.rows.length + 1 });
      });
    },
  };
}

const MOLE = art('.mmm', 'mmmmm', 'memem', 'mmpmm', 'wmmmw', '.mmm'), FUR = { m: [RAMP.bark, 0.16], e: [RAMP.bark, 0], p: [RAMP.blossom, 0.44], w: [RAMP.blossom, 0.5] };
const TURN = 13; // so lange bleibt ein Maulwurf bei einem Hügel, in Sekunden
/** Maulwurfshügel, aus denen ab und zu einer schaut. hills: [x, y, Größe]. */
export function molehills({ hills, seed = 1 }) {
  const mid = [0, 1].map((a) => hills.reduce((n, h) => n + h[a], 0) / hills.length);
  /** {j: Hügel, up: 0 bis 1, wie weit er herausschaut} oder null. */
  function at(sail) {
    const t = sail * HOUR + hash(seed) * 100, k = Math.floor(t / TURN), u = t - k * TURN;
    if (hash(seed, k, 1) > 0.55) return null;
    const up = Math.min(1, (u - 2) * 1.5, (TURN - 2 - u) * 3); // langsam heraus, schnell wieder weg
    return { j: Math.floor(hash(seed, k, 2) * hills.length), up, digs: u < 3 };
  }
  return {
    x: mid[0], y: mid[1], r: Math.max(...hills.map((h) => hypot(h[0] - mid[0], h[1] - mid[1]))) + 0.6, h: 0.8, kind: 'wild', type: 'mole', hills, at, seen: [],
    build(b) {
      hills.forEach(([x, y, s], i) => {
        b.addBall(x, y, -s * 0.35, s * 0.82, RAMP.soil, 0.4);
        for (let k = 0; k < 7; k++) { const a = k * 0.9 + hash(i, k, seed), d = s * (0.55 + 0.4 * hash(k, i, seed)); b.addBall(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.02, s * (0.16 + 0.12 * hash(i, seed, k)), RAMP.soil, 0.32 + 0.14 * hash(k, seed, i)); }
      });
    },
    live(g, { sail }) {
      const o = at(sail);
      this.seen = [];
      if (!o) return;
      const [x, y, s] = hills[o.j], top = s * 0.42;
      if (o.digs) for (let k = 0; k < 4; k++) { const t = (sail * HOUR * 1.6 + k / 4) % 1; g.ball(x + (hash(k, o.j) - 0.5) * s * 1.6 * t, y + (hash(o.j, k) - 0.5) * s * 1.6 * t, top + 0.35 * t * (1 - t) * 4 * 0.6, 0.035, RAMP.soil, 0.34); }
      if (o.up <= 0) return;
      sprite(g, [x, y, top], MOLE.slice(0, Math.max(1, Math.round(o.up * MOLE.length))), FUR);
      this.seen.push({ p: [x, y, top], name: 'Maulwurf', wide: 3, high: 6 });
    },
  };
}
