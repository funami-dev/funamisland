// Händlerboot mit gestreiftem Segel und Sonnendach. Wann es wo ist, steht in trader.js.
import { RAMP } from '../palette.js';
import { box, frame, quad, recorder, round } from '../kit.js';
import { sprite } from '../sprite.js';
import { SEA } from '../terrain.js';
import { sin } from '../exact.js';
import { hash } from '../noise.js';
import { figure } from '../look.js';
import { LONG, trader, WIDE } from '../trader.js';
import { hull } from './harbor.js';

const stripes = (a, b) => (u, v, c) => { const on = Math.floor(u * 8) % 2; c.ramp = on ? a : b; c.amb = on ? 0.38 : 0.46; };

/** @param {object} o.plan  Fahrplan aus voyage() */
export function tradeship({ plan, seed }) {
  const art = figure({ skin: 1 + seed % 3, hair: seed % 5, hairColor: seed % 5, hat: 7, hatColor: 6, top: 2, topColor: 0, bottom: 0, bottomColor: 9, item: 0 });
  let body, sail, furled, f = frame(...plan.berth);
  return {
    x: plan.berth[0], y: plan.berth[1], r: 4.5, h: 5, low: SEA + 1.5, kind: 'boat', type: 'trader', name: trader(seed), plan, state: null, heading: [0, 1],
    sail(hours, time, storm) {
      const at = plan.where(hours);
      this.state = at?.state ?? null;
      if (!at) return;
      Object.assign(this, plan.pose(at));
      f = frame(this.x, this.y, this.heading, -SEA + sin(time * 1.05 + seed) * (0.03 + storm * 0.08));
    },
    /** Liegt ein Punkt im Umriss? */
    covers(px, py) { const dx = px - this.x, dy = py - this.y, [hx, hy] = this.heading; return !!this.state && Math.abs(dx * hx + dy * hy) < LONG / 2 && Math.abs(dx * hy - dy * hx) < WIDE / 2; },
    build(scene) {
      const b = (body = recorder(scene)), o = frame(0, 0);
      hull(b, o, LONG, WIDE, 0.7, RAMP.tile, [[1.35, 0.6]], 0.4);
      box(b, o, [-0.07, 0.72, 0], [0.14, 0.14, 3.7], [RAMP.bark, 0.3]);
      for (const k of [1, -1]) quad(b, o, [0, 0.79, 3.45], [0, -0.7, 0], [0, 0, 0.3], [k, 0, 0], (u, v, c) => { c.ramp = Math.abs(u - 0.5) + Math.abs(v - 0.5) < 0.3 ? RAMP.white : RAMP.paint; c.amb = 0.42; }, [11, 6]);
      // Sonnendach über den Waren
      for (const x of [-0.72, 0.66]) for (const y of [-2.05, -0.62]) box(b, o, [x, y, 0.1], [0.06, 0.06, 1.5], [RAMP.bark, 0.34]);
      const cloth = stripes(RAMP.leaf, RAMP.white);
      for (const k of [1, -1]) {
        quad(b, o, [0, -2.15, 1.85], [0, 1.65, 0], [k * 0.86, 0, -0.3], [k * 0.33, 0, 0.94], cloth, [27, 16]);
        quad(b, o, [k * 0.86, -2.15, 1.55], [0, 1.65, 0], [0, 0, -0.14], [k, 0, 0], (u, v, c) => (v > 0.5 && Math.floor(u * 26) % 3 === 0 ? false : cloth(u, v, c)), [27, 3]);
      }
      // Waren: Kisten, Teppichrolle, Krug und Muschelkorb
      const crate = (U, V, c) => { c.ramp = RAMP.bark; c.amb = U % 7 === 0 || V === 0 || V > 6 ? 0.24 : 0.42; };
      box(b, o, [-0.62, -1.95, 0.06], [0.5, 0.5, 0.4], crate, [RAMP.yellow, 0.42]);
      box(b, o, [0.08, -1.95, 0.06], [0.5, 0.45, 0.55], crate, [RAMP.blossom, 0.4]);
      box(b, o, [-0.6, -1.3, 0.06], [0.4, 0.5, 0.5], crate, [RAMP.paint, 0.4]);
      for (let i = 0; i < 9; i++) box(b, o, [-0.56 + (i % 3) * 0.14, -1.9 + Math.floor(i / 3) * 0.14, 0.46], [0.11, 0.11, 0.08], [[RAMP.tile, RAMP.leaf, RAMP.yellow][i % 3], 0.4]);
      box(b, o, [0.36, -1.3, 0.2], [0.24, 0.95, 0.22], (U, V, c, side) => { c.ramp = (side === 'left' || side === 'right') && U % 5 === 1 ? RAMP.yellow : RAMP.tile; c.amb = 0.36; }, [RAMP.tile, 0.46]);
      round(b, o, [0.45, 1.75], 0.06, 0.55, () => 0.19, (a, z, c) => { c.ramp = z > 0.12 && z < 0.2 || z > 0.4 && z < 0.47 ? RAMP.stone : RAMP.bark; c.amb = Math.floor(a * 16) % 2 ? 0.32 : 0.24; }, { sides: 8, cap: [RAMP.bark, 0.38] });
      box(b, o, [-0.04, -2.5, 0.5], [0.08, 0.08, 1], [RAMP.bark, 0.26]);
      box(b, o, [-0.1, -2.56, 1.5], [0.2, 0.2, 0.22], (U, V, c) => { c.ramp = RAMP.yellow; c.amb = 0.25; c.on = 0; c.glow = 0.85; }, [RAMP.bark, 0.1]);
      // Rahsegel: unter Fahrt gebläht, am Steg aufgerollt
      const s = (sail = recorder(scene)), wide = 2.3, STEPS = 6;
      for (let i = 0; i < STEPS; i++) {
        const t = i / STEPS, bulge = (v) => 0.5 * sin(v * Math.PI), y0 = 0.9 + bulge(t), y1 = 0.9 + bulge(t + 1 / STEPS);
        for (const k of [1, -1]) quad(s, o, [-wide / 2, y0, 3.15 - t * 2], [wide, 0, 0], [0, y1 - y0, -2 / STEPS], [0, k, 0.2], stripes(RAMP.tile, RAMP.white), [37, 7]);
      }
      box(s, o, [-wide / 2 - 0.1, 0.84, 3.12], [wide + 0.2, 0.08, 0.08], [RAMP.bark, 0.3]);
      const r = (furled = recorder(scene));
      box(r, o, [-wide / 2 - 0.1, 0.84, 3.12], [wide + 0.2, 0.08, 0.08], [RAMP.bark, 0.3]);
      for (let i = 0; i < 9; i++) box(r, o, [-wide / 2 + i * wide / 9, 0.8, 2.92], [wide / 9, 0.2, 0.2], [i % 2 ? RAMP.tile : RAMP.white, 0.4]);
    },
    live(g, { time }) {
      if (!this.state) return;
      body.play(g, f); (this.state === 'da' ? furled : sail).play(g, f);
      const at = f.at([0, 0.15, 0.26]);
      sprite(g, at, art.rows(true, 0), art.colors, g.sideways(...this.heading) > 0);
      if (this.state !== 'da') for (let k = 0; k < 60; k++) { // Bugwelle und Kielwasser
        const t = (k / 60 + time * 0.5) % 1, a = 0.15 + t * 1.9;
        if (hash(k, 4) < t * 0.8) continue;
        for (const s of [-1, 1]) { g.project(...f.at([s * a, LONG * 0.48 - t * 7.5, 0.03])); g.put(Math.round(g.px), Math.round(g.py), g.pc, RAMP.white, 0.5, g.sun[2] * 0.6); }
      }
    },
    lampsLive() { return this.state ? [{ p: f.at([0, -2.46, 1.5]), n: [0, 0, 1], r: 3 }] : []; },
  };
}
