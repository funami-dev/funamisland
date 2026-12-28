import { RAMP } from '../palette.js';
import { figure, LANTERN } from '../look.js';
import { SPEED } from '../protocol.js';
import { sprite } from '../sprite.js';
import { cos, hypot, sin } from '../exact.js';

const UMBRELLA = ['.....u.....', '...UUUUU...', '.UUUUUUUUU.', 'UUuUUUUUuUU', 'u....k....u', '.....k.....', '.....k.....'];

/** Spielfigur. Sie wird von außen gesteuert: go() setzt eine Laufrichtung, walkTo() ein Ziel. */
export function player(look, map, [sx, sy]) {
  let art = figure(look), heading = [1, 0], dir = null, path = [], gone = 0, moving = false, retries = 0;
  const [x0, y0] = map.nearest(sx, sy);

  return {
    x: x0, y: y0, z: map.height(x0, y0), r: 1, h: 2, kind: 'player', look,
    get moving() { return moving; },
    get target() { return path.at(-1); },
    dress(next) { this.look = look = next; art = figure(next); },
    /** Läuft in Richtung (dx, dy) der Welt, null bleibt stehen. */
    go(d) { dir = d; if (d) path = []; },
    walkTo(p) { path = map.find([this.x, this.y], p); retries = 3; },

    step(dt) {
      const from = [this.x, this.y];
      let left = SPEED * dt;
      while (left > 1e-6) { // in kleinen Schritten, damit nichts übersprungen wird
        let d = dir, len = Math.min(left, 0.1);
        if (!d) {
          while (path.length && hypot(path[0][0] - this.x, path[0][1] - this.y) < 0.02) path.shift();
          if (!path.length) break;
          const dx = path[0][0] - this.x, dy = path[0][1] - this.y, far = hypot(dx, dy);
          d = [dx / far, dy / far]; len = Math.min(len, far);
        }
        left -= len;
        // An Hindernissen entlanggleiten: immer schräger versuchen
        const turned = [0, 0.5, -0.5, 1, -1, 1.35, -1.35].find((a) => {
          const c = cos(a), s = sin(a), k = len * c, nx = this.x + (d[0] * c - d[1] * s) * k, ny = this.y + (d[0] * s + d[1] * c) * k;
          if (!map.pass(this.x, this.y, nx, ny)) return false;
          this.x = nx; this.y = ny;
          return true;
        });
        if (turned === undefined) { // hängt an einer Kante: von der Zellmitte aus neu suchen
          const goal = path.at(-1);
          path = !dir && goal && retries-- > 0 ? [map.middle(this.x, this.y), ...map.find(map.middle(this.x, this.y), goal)] : [];
          if (!path.length) break;
          [this.x, this.y] = path[0];
        }
      }
      return this.settle(from, dt);
    },
    /** Setzt die Figur an eine Stelle, ohne dass sie dorthin läuft. */
    put(x, y) { this.x = x; this.y = y; this.z = map.height(x, y); path = []; moving = false; },
    /** Bewegt eine Figur, die woanders gesteuert wird. */
    glide(x, y, dt) { const from = [this.x, this.y]; this.x = x; this.y = y; return this.settle(from, dt); },

    /** Blickrichtung, Schritte und Höhe nach einer Bewegung. */
    settle(from, dt) {
      const dx = this.x - from[0], dy = this.y - from[1], far = hypot(dx, dy);
      moving = far > 0.001;
      if (moving) { heading = [dx / far, dy / far]; gone += far; } else { gone = 0; if (dir) heading = dir; }
      const z = map.height(this.x, this.y); // kleine Stufen weich nehmen
      this.z += (z - this.z) * Math.min(1, dt * 14);
      return moving;
    },

    shadow(g) { for (const [up, r] of [[0.25, 0.12], [0.5, 0.17], [0.85, 0.16]]) g.cast(this.x, this.y, this.z + up, r); },

    live(g, { time, sky }) {
      const toward = g.F[0] * heading[0] + g.F[1] * heading[1] > -0.05, left = g.sideways(...heading) < 0;
      const phase = moving ? Math.floor(gone * 3.2) & 3 : 0, lift = moving ? phase & 1 : 0, p = [this.x, this.y, this.z], rows = art.rows(toward, phase);
      sprite(g, p, rows, art.colors, left, lift);
      const rain = sky.rain > 0.3 && !map.roomAt(this.x, this.y);
      if (rain) sprite(g, p, UMBRELLA, { U: art.colors.T, u: art.colors.t, k: [RAMP.bark, 0.2] }, false, 14 + lift);
      if (map.hidden([this.x, this.y, this.z + 0.5], g.F, g.room)) sprite(g, p, rows, art.colors, left, lift, true); // hinter Häusern als Schattenriss
      const goal = path.at(-1);
      if (goal) for (let i = 0; i < 16; i++) { // Ring am Ziel
        if ((i + Math.floor(time * 6)) % 4 === 0) continue;
        const a = i * Math.PI / 8;
        g.project(goal[0] + cos(a) * 0.32, goal[1] + sin(a) * 0.32, map.height(...goal) + 0.03);
        g.put(Math.round(g.px), Math.round(g.py), g.pc + 0.1, RAMP.glow, 0.75, 0);
      }
    },
    lampsLive() { return look.item === LANTERN ? [{ p: [this.x, this.y, this.z + 0.4], n: [0, 0, 1], r: 3 }] : []; },
  };
}
