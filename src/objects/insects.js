// Insekten als kleine Pixelbilder. Von Faltern gibt es eines mit offenen und eines mit halb geschlossenen Flügeln.
import { RAMP } from '../palette.js';
import { sprite } from '../sprite.js';
import { BUGS, flutter, visitor } from '../bugs.js';

const b = [RAMP.bark, 0.04], w = [RAMP.white, 0.56];
const wings = (...rows) => [rows]; // das zweite Bild entsteht unten: zugeklappt fehlen die Ränder
const INSECTS = {
  brimstone: [wings('aa.b.aa', 'aaabaaa', 'aoabaoa', '.aabaa.', '.a...a.'), { a: [RAMP.yellow, 0.66], o: [RAMP.amber, 0.5], b }],
  peacock: [wings('oa.b.ao', 'aaabaaa', 'aaabaaa', '.oabao.', '.a...a.'), { a: [RAMP.rust, 0.44], o: [RAMP.paint, 0.66], b }],
  blue: [wings('aa.b.aa', 'waabaaw', '.aabaa.', '..a.a..'), { a: [RAMP.paint, 0.62], w, b }],
  admiral: [wings('wb.b.bw', 'baobbab', 'bbabaab', '.bbbbb.', '.o...o.'), { a: [RAMP.tile, 0.5], o: [RAMP.tile, 0.6], w, b }],
  swallowtail: [wings('aba.aba', 'baababa', 'aabbbaa', '.abbba.', '.p...p.', '.b...b.'), { a: [RAMP.yellow, 0.72], p: [RAMP.paint, 0.5], b }],
  moth: [wings('aa.b.aa', 'aaabaaa', '.aabaa.', '.oa.ao.'), { a: [RAMP.stone, 0.56], o: [RAMP.straw, 0.6], b: [RAMP.umber, 0.3] }],
  ladybird: [[['.b.b.', '.aaa.', 'abaab', 'aabaa', '.aba.']], { a: [RAMP.tile, 0.44], b }],
  rosechafer: [[['.b.b.', '.aoa.', 'aaaoa', 'aoaaa', '.aaa.']], { a: [RAMP.leaf, 0.5], o: [RAMP.leaf, 0.8], b }],
  dungbeetle: [[['b...b', '.aaa.', 'baoab', '.aaa.', 'b.a.b']], { a: [RAMP.slate, 0.06], o: [RAMP.paint, 0.36], b }],
  stagbeetle: [[['a...a', 'aa.aa', '.a.a.', 'baaab', '.aoa.', 'boaab', '.aaa.']], { a: [RAMP.rust, 0.42], o: [RAMP.rust, 0.64], b }],
  dragonfly: [[['www.www', '...a...', 'www.www', '...a...', '...p...', '...a...', '...p...'], ['.ww.ww.', '...a...', '.ww.ww.', '...a...', '...p...', '...a...', '...p...']], { a: [RAMP.glass, 0.5], p: [RAMP.paint, 0.36], w }],
};
for (const [k, [frames]] of Object.entries(INSECTS)) if (BUGS[k].flies && k !== 'dragonfly') frames[1] = frames[0].map((r) => `.${r[1]}${r[2]}${r[3]}${r[4]}${r[5]}.`);
export { INSECTS };

/** Eine Stelle, an der sich Insekten ablösen. gone merkt sich je Browser, welches dort schon gefangen oder verscheucht wurde. */
export function haunt({ x, y, z, at, size }, i, seed) {
  return {
    x, y, r: 1.6, h: 2.2, kind: 'bug', i, at, z, k: null, gone: null, p: null, wide: 5, high: 8,
    get name() { return BUGS[this.k]?.name; },
    /** Nach jedem Bild: wer ist da, und wo? */
    settle(g, { time, hour, season, sky }, turn) {
      this.k = this.gone === turn ? null : visitor({ at }, i, seed, { time, hour, kind: season.kind, rain: sky.rain });
      if (!this.k) { this.p = null; return; }
      const [dx, dy, up, sits, hx, hy] = flutter(this.k, i, time), l = Math.hypot(g.F[0], g.F[1]), s = at === 'tree' ? 0.34 * size + 0.12 : 0; // am Stamm sitzt es auf der Seite, die man sieht
      this.p = at === 'tree' && sits ? [x + g.F[0] / l * s, y + g.F[1] / l * s, z + up] : [x + g.F[0] / l * s + dx, y + g.F[1] / l * s + dy, z + up];
      this.sits = sits; this.left = g.sideways(hx, hy) < 0;
    },
    live(g, { time }) {
      if (!this.p) return;
      const [frames, colors] = INSECTS[this.k], n = frames.length < 2 ? 0 : this.sits ? +(Math.sin(time * 2 + i) > 0.5) : Math.floor(time * 11 + i) & 1;
      sprite(g, this.p, frames[n], colors, this.left);
    },
  };
}
