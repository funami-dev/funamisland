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

/**
 * Bewohner, der zwischen zwei Haustüren pendelt. Seine Position folgt allein aus der Zeit.
 * @param {object} o
 * @param {number[][]} o.route  Weg als Punkte [x, y, z] in gleichmäßigem Abstand
 * @param {number} o.step       dieser Abstand in Kacheln
 */
export function villager({ route, step, seed = 1 }) {
  const rand = rng(seed), pick = (list) => list[Math.floor(rand() * list.length)];
  const speed = 0.75 + rand() * 0.35, walk = (route.length - 1) * step / speed; // Sekunden je Richtung
  const inside = [4 + rand() * 9, 4 + rand() * 9], cycle = 2 * walk + inside[0] + inside[1], shift = rand() * cycle;
  const nightOwl = rand() < 0.35, dress = rand() < 0.45, straw = rand() < 0.35, pack = rand() < 0.4;
  const bed = 19.5 + rand() * 2, up = 5.5 + rand() * 1.5;
  const coat = pick([RAMP.tile, RAMP.slate, RAMP.leaf, RAMP.yellow, RAMP.blossom, RAMP.white, RAMP.glass]);
  const colors = {
    H: [pick([RAMP.bark, RAMP.bark, RAMP.soil, RAMP.yellow, RAMP.stone]), 0.2], s: [pick([RAMP.skin, RAMP.skin, RAMP.umber]), 0.4], e: [RAMP.bark, 0],
    T: [coat, 0.34], t: [coat, 0.2], P: [pick([RAMP.slate, RAMP.bark, RAMP.soil]), 0.2], B: [RAMP.bark, 0.05],
    Y: [RAMP.yellow, 0.42], y: [RAMP.yellow, 0.26], K: [RAMP.bark, 0.36], k: [RAMP.bark, 0.2], G: [RAMP.glow, 0.85],
  };
  const shade = pick([RAMP.tile, RAMP.paint, RAMP.yellow, RAMP.leaf]), umbrella = { U: [shade, 0.42], u: [shade, 0.26], k: [RAMP.bark, 0.2] };
  const legs = dress ? SKIRT : TROUSERS;
  let shown = false, heading = [1, 0], z = 0, dark = false;

  return {
    x: route[0][0], y: route[0][1], r: 0.5, h: 0.9, kind: 'villager',

    update({ time, hour }) {
      dark = hour > 19 || hour < 6;
      const asleep = hour > bed || hour < up;
      let t = (time + shift) % cycle, back = false;
      shown = false;
      if (asleep && !nightOwl) return;
      if (t > walk) { t -= walk + inside[0]; back = true; if (t < 0 || t > walk) return; } // gerade im Haus
      const at = (back ? walk - t : t) * speed / step, i = Math.min(route.length - 2, Math.floor(at)), f = at - i;
      const a = route[i], b = route[i + 1], sign = back ? -1 : 1, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      heading = [(b[0] - a[0]) / len * sign, (b[1] - a[1]) / len * sign];
      // Rechts gehen, damit Entgegenkommende aneinander vorbeipassen; an den Türen mittig
      const lane = 0.16 * Math.min(1, at / 4, (route.length - 1 - at) / 4);
      this.x = a[0] + (b[0] - a[0]) * f - heading[1] * lane;
      this.y = a[1] + (b[1] - a[1]) * f + heading[0] * lane;
      z = a[2] + (b[2] - a[2]) * f;
      shown = true;
    },

    shadow(g) {
      if (shown) for (const [up, r] of [[0.35, 0.1], [0.5, 0.13], [0.7, 0.1]]) g.cast(this.x, this.y, z + up, r);
    },

    live(g, { time, sky }) {
      if (!shown) return;
      const toward = g.F[0] * heading[0] + g.F[1] * heading[1] > -0.05, left = g.sideways(...heading) < 0;
      const phase = Math.floor((time + shift) * speed * 7) & 3;
      let head = toward ? FACE : NAPE;
      if (straw) head = [...STRAW, ...head.slice(3)];
      sprite(g, [this.x, this.y, z], [...head, ...(pack && !toward ? PACK : CHEST), ...legs[phase]], colors, left, phase & 1);
      if (sky.rain > 0.3) sprite(g, [this.x, this.y, z], UMBRELLA, umbrella, false, 11 + (phase & 1));
      if (dark) sprite(g, [this.x, this.y, z], left ? ['G......', 'G......'] : ['......G', '......G'], colors, false, 4 + (phase & 1)); // Laterne
    },

    lampsLive() { return shown && dark ? [{ p: [this.x, this.y, z + 0.3], n: [0, 0, 1], r: 1.7 }] : []; },
  };
}
