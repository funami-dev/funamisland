import { RAMP } from '../palette.js';
import { hash } from '../noise.js';
import { sprite } from '../sprite.js';
import { hypot } from '../exact.js';

const SHAPES = {
  cat: {
    walk: [['C.......C.C', 'C.......CCC', '.C......eCe', '.CCCCCCCCCn', '..CCCCCCCw.', '..cCCCCCc..'], [['..c.c..c.c.'], ['...cc...cc.']]],
    sit: ['...C.C.', '...CCC.', '...eCe.', '..CCCn.', '.CCCww.', 'CCCCw..', 'cCCcc..'],
    roll: ['..c...c....', '..C.c.C.c..', '.CwwwwwwCCC', 'CCwwwwwwCcC', 'cCCCCCCCCCn', 'C.cccccc.C.'],
    nap: ['.......C.C', '..CCCC.CCC', '.CCCCCCCCC', 'cCCCCCCcw.', '.cccccccc.'],
  },
  dog: {
    walk: [['...........CC..', 'C.........cCCC.', 'C.........cCeCC', '.C.......CcCCCn', '.CCCCCCCCCCCw..', '..CCCCCCCCCw...', '..CCCCCCCCC....'], [['..cc.c...cc.c..', '..c..c...c..c..'], ['...cc.....cc...', '...cc.....cc...']]],
    sit: ['.....CC...', '....cCCC..', '....cCeCC.', '....cCCCn.', '...CCCww..', '..CCCCw...', '.CCCCCw...', '.CCCcCC...', 'CCCCcCcC..'],
    nap: ['.........CC..', '..CCCCC.cCCC.', '.CCCCCCCcCCCn', 'CCCCCCCCcCww.', '.ccccccccccc.'],
  },
};
const HEART = ['.h.h.', 'hhhhh', '.hhh.', '..h..'];
const COATS = {
  cat: [[RAMP.bark, 0.08], [RAMP.amber, 0.34], [RAMP.stone, 0.12], [RAMP.white, 0.46], [RAMP.umber, 0.06]],
  dog: [[RAMP.umber, 0.08], [RAMP.amber, 0.26], [RAMP.bark, 0.1], [RAMP.white, 0.46], [RAMP.tile, 0.16]],
};
const SPELL = 2.4; // so viele Stunden nimmt es sich je Platz: erst hinlaufen, dann ausruhen
const BED = 15; // Platznummer des Körbchens
const PACE = { cat: 1.5, dog: 2 }, CLOSE = 1.25; // Kacheln je Sekunde; so nah bleibt es beim Mitlaufen

/**
 * Hund oder Katze. Wo ein Tier ist, folgt allein aus der Uhr, alle sehen es also am selben Ort.
 * Läuft es jemandem nach, sieht das nur derjenige selbst (stroll); danach kehrt es an die gemeinsame Stelle zurück.
 * @param {number[][]} spots  Lieblingsplätze, der erste liegt vor der eigenen Tür
 * @param {Function} way      Weg zwischen zwei Plätzen als Punktfolge [x, y, z]
 */
export function pet({ type, name, female, house, spots: own, way, seed = 1 }) {
  const shape = SHAPES[type], coat = COATS[type][Math.floor(hash(seed, 1) * COATS[type].length)], phase = hash(seed, 2) * SPELL, ways = new Map();
  const colors = { C: coat, c: [coat[0], coat[1] - 0.24], w: [RAMP.white, 0.5], e: [coat[0] === RAMP.bark ? RAMP.yellow : RAMP.bark, coat[0] === RAMP.bark ? 0.5 : 0], K: [RAMP.umber, 0.62], k: [RAMP.umber, 0.3], n: [type === 'cat' ? RAMP.blossom : RAMP.bark, type === 'cat' ? 0.4 : 0] };
  let spots = own, bed = null; // bed: Körbchen im Haus des Spielers
  let heading = [1, 0], moving = false, act = 'sit', gone = 0, spell = 0;
  let stray = null, asked = -1; // {x, y, until, path, next, still, hold, fetch}: läuft gerade jemandem nach, wartet bis hold oder holt ein Stöckchen; Zeitabschnitt, in dem es das schon einmal tat

  const asleepAt = (hour) => (type === 'dog' ? hour >= 21 || hour < 6.5 : hour >= 1 && hour < 6);
  const nights = new Map(); // Abschnitt -> ist es Schlafenszeit? Nur beim Alleinspielen, wo man die Uhr anhalten und stellen kann
  function resting(n, hour, together) {
    if (together) return asleepAt(hour);
    if (nights.size > 50) nights.clear();
    if (!nights.has(n)) nights.set(n, asleepAt(hour));
    return nights.get(n);
  }
  /** Welchen Platz sucht es sich in einem Abschnitt aus? */
  const choice = (n, hour, together) => (resting(n, hour, together) ? (bed ? BED : 0) : Math.floor(hash(seed, n, 4) * spots.length));
  function track(a, b) {
    const id = a * 16 + b;
    if (!ways.has(id)) {
      const points = way(spots[a] ?? bed, spots[b] ?? bed), far = [0];
      for (let i = 1; i < points.length; i++) far.push(far[i - 1] + hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
      ways.set(id, { points, far });
    }
    return ways.get(id);
  }
  /** Gemeinsamer Ort zu einer Zeit in Stunden; hour ist die Tageszeit dazu. */
  function at(total, hour) {
    const n = Math.floor((total + phase) / SPELL), since = total + phase - n * SPELL, day = (h) => ((h % 24) + 24) % 24;
    const together = Math.abs(day(total - hour + 12) - 12) < 0.01, now = day(hour - since), a = choice(n - 1, day(hour - since - SPELL), together), b = choice(n, now, together), { points, far } = track(a, b), s = since * 20 * PACE[type];
    spell = n;
    if (a === b || s >= far.at(-1)) return { p: points.at(-1), act: resting(n, now, together) ? (bed ? 'bed' : 'in') : hash(seed, n, 5) < (type === 'cat' ? 0.55 : 0.35) ? 'nap' : 'sit' };
    let i = 1;
    while (far[i] < s) i++;
    const k = (s - far[i - 1]) / Math.max(1e-6, far[i] - far[i - 1]), p = points[i - 1], q = points[i];
    return { p: p.map((v, j) => v + (q[j] - v) * k), act: 'walk', step: s };
  }
  const [x0, y0] = spots[0].at;
  return {
    x: x0, y: y0, z: 0, r: 0.4, h: 0.6, kind: 'pet', type, small: true, spot: null, regard: null, base: null,
    who: { first: name, woman: female, house, get family() { return house.family; } },
    /** In der Form der Bewohner, damit Antippen und Kärtchen gleich gehen. */
    get place() { return { inside: !stray && act === 'in' }; },
    get asleep() { return !stray && (act === 'nap' || act === 'bed'); },
    get abed() { return !stray && act === 'bed'; },
    host: null, // Haus eines Spielers, bei dem es wohnt; gesetzt von lodge() in main.js
    /** Wohnt es bei einem selbst? */
    get mine() { return !!this.host?.yours; },
    glad: false, // freut sich, dass man nach Hause kommt
    /** Zieht bei einem Spieler ein: {spots, bed} aus lodge() in pets.js. null: zurück zur Familie. */
    settle(home) { spots = home?.spots ?? own; bed = home?.bed ?? null; ways.clear(); },
    /** Stellt es an eine Stelle, an der es niemand kommen sieht. */
    appear(x, y) { if (stray) Object.assign(stray, { x, y, path: [], next: 0 }); this.x = x; this.y = y; },
    claim: null, holder: null, after: '', // wem es nachläuft, wer beim Spielen das Stöckchen bekommt, Name eines Mitspielers fürs Kärtchen; gesetzt von main.js
    petted: null, // 'sit' oder 'roll', solange es gestreichelt wird
    /** Holt es gerade ein Stöckchen, und hat es das schon im Maul? */
    get fetches() { return !!stray?.fetch; },
    get carries() { return !!stray?.fetch?.got; },
    get follows() { return !!stray && !stray.home; },
    get moving() { return moving; },

    update({ time, hour, day, sail }) {
      const b = this.base = at(sail ?? day * 24 + hour, hour);
      act = b.act;
      if (!stray) {
        const dx = b.p[0] - this.x, dy = b.p[1] - this.y, l = hypot(dx, dy);
        moving = act === 'walk';
        if (moving && l > 1e-4) heading = [dx / l, dy / l];
        [this.x, this.y, this.z] = b.p;
        gone = moving ? b.step : 0;
      }
      this.spot = this.place.inside ? null : [this.x, this.y, this.z];
    },

    /** Lädt es ein, eine Weile mitzukommen. hold: so viele Sekunden bleibt es erst einmal stehen. */
    invite(now, seconds, hold = 0) { if (this.place.inside) return; stray = { ...stray, hold: now + hold * 1000, x: this.x, y: this.y, until: now + seconds * 1000, path: stray?.path ?? [], next: 0, still: 0, home: false }; },
    /** Rückt es dorthin, wo andere es gerade sehen. */
    shift(x, y) { if (stray && hypot(x - stray.x, y - stray.y) > 0.4) Object.assign(stray, { x, y, path: [], next: 0 }); },
    /** Schickt es zurück auf seinen eigenen Weg. */
    release() { if (stray) Object.assign(stray, { until: 0, fetch: null, hold: 0 }); },
    /** Verlängert das Mitlaufen. */
    keep(now, seconds) { if (stray) stray.until = now + seconds * 1000; },
    /** Schickt es zu einem Stöckchen, das zur Zeit land bei p aufkommt. */
    fetch(p, land, now) { this.invite(now, 30); if (stray) stray.fetch = { at: p, land, got: false }; },
    /** Einmal je Bild vor update(): jemandem nach (me) oder zurück auf den eigenen Weg. seen: ist es im Bild? */
    stroll(dt, now, me, map, seen) {
      const apart = hypot(me.x - this.x, me.y - this.y);
      if (!stray) {
        if (act === 'in' || this.asleep || !this.spot || !me.moving || me.ride || asked === spell || apart > 1.8) return;
        asked = spell;
        if (hash(seed, spell, 6) < (type === 'dog' ? 0.6 : 0.3)) this.invite(now, 14 + hash(seed, spell, 7) * 16);
        return;
      }
      const s = stray, goal = this.base?.p, f = s.fetch, seeks = !!f && !f.got;
      if (f) s.until = Math.max(s.until, now + 20e3);
      if (!s.home && (now > s.until || me.ride || apart > 14)) { s.home = true; s.next = 0; }
      if (s.home) s.fetch = null;
      const to = s.home ? goal : seeks ? f.at : [me.x, me.y], left = hypot(to[0] - s.x, to[1] - s.y);
      if (s.home && (left < 0.35 || !seen)) { stray = null; return; } // wieder auf dem eigenen Weg
      if (now > s.next) { s.next = now + 450; s.path = left > (s.home ? 0 : seeks ? 0.15 : CLOSE) && now > s.hold ? map.find([s.x, s.y], to) : []; if (s.home && !s.path.length) s.path = [to]; }
      let way = (f ? 4.4 : left > 3 ? 3.6 : left > 1.9 || s.home ? 2.8 : 1.7) * dt;
      moving = false;
      while (way > 0 && s.path.length && (s.home || seeks || hypot(me.x - s.x, me.y - s.y) > CLOSE * 0.8)) {
        const [q] = s.path, dx = q[0] - s.x, dy = q[1] - s.y, l = hypot(dx, dy), k = Math.min(1, way / Math.max(l, 1e-6));
        if (l > 0.02) { heading = [dx / l, dy / l]; moving = true; }
        s.x += dx * k; s.y += dy * k; way -= l; gone += l * k;
        if (k === 1) s.path.shift();
      }
      if (seeks && now >= f.land && hypot(f.at[0] - s.x, f.at[1] - s.y) < 0.35) { f.got = true; s.next = 0; }
      else if (f && ((f.got && hypot(me.x - s.x, me.y - s.y) < CLOSE * 1.15) || now > f.land + 15e3)) s.fetch = null; // abgegeben oder verloren
      s.still = moving ? 0 : s.still + dt;
      if (!moving && apart > 0.05) heading = [(me.x - s.x) / apart, (me.y - s.y) / apart];
      this.x = s.x; this.y = s.y; this.z = map.height(s.x, s.y);
    },

    shadow(g) { if (this.spot) g.cast(this.x, this.y, this.z + 0.2, 0.12); },
    live(g, { time }) {
      if (!this.spot) return;
      const left = g.sideways(...heading) < 0, [body, legs] = shape.walk;
      const stands = moving || (stray && stray.still < 1.5 && !this.petted), rest = this.asleep ? shape.nap : shape[this.petted] ?? shape.sit;
      const wag = type === 'dog' && !moving && !this.asleep && (stray || this.petted ? Math.floor(time * 7) & 1 : Math.floor(time * 2) % 5 === 0);
      let rows = stands ? [...body, ...legs[moving ? Math.floor(gone * 3.4) & 1 : 0]] : rest;
      if (wag) rows = stands ? ['.C' + rows[0].slice(2), ...rows.slice(1)] : [...rows.slice(0, -1), 'C.' + rows.at(-1).slice(2)];
      if (this.petted) rows = rows.map((r) => r.replaceAll('e', 'c')); // Augen zu
      if (this.carries) { const j = stands ? 4 : 3; rows = rows.map((r, i) => (i === j ? r.slice(0, -5) + 'KKKKK' : i === j + 1 ? r.slice(0, -5) + 'kkkkk' : r)); }
      if (this.petted || this.glad) for (const s of [0, 0.5]) { const t = (time * 0.45 + s) % 1; sprite(g, [this.x, this.y, this.z + 0.35 + t * 0.55], HEART, { h: [RAMP.blossom, 0.5 - t * 0.2] }, false, 0); }
      sprite(g, this.abed ? [this.x, this.y, this.z + 0.06] : this.spot, rows, colors, left, moving ? Math.floor(gone * 3.4) & 1 : 0);
    },
  };
}
