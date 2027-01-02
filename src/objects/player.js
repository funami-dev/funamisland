import { RAMP } from '../palette.js';
import { figure, LANTERN } from '../look.js';
import { SPEED } from '../protocol.js';
import { sprite } from '../sprite.js';
import { tackle } from './rest.js';
import { cos, hypot, sin } from '../exact.js';

const UMBRELLA = ['.....u.....', '...UUUUU...', '.UUUUUUUUU.', 'UUuUUUUUuUU', 'u....k....u', '.....k.....', '.....k.....'];

const DREAM = ['zzz', '.z.', 'zzz'];
const SETTLE = 4; // so schnell setzt man sich, in Anteilen je Sekunde

/**
 * Spielfigur. Sie wird von außen gesteuert: go() setzt eine Laufrichtung, walkTo() ein Ziel.
 * pose sagt, was sie im Stehen tut: ein Platz aus places() oder ein Schwimmer aus cast(). Ihre Position x, y
 * bleibt dabei die begehbare Stelle davor, nur gezeichnet wird sie auf dem Platz (view).
 */
export function player(look, map, [sx, sy]) {
  let art = figure(look), heading = [1, 0], dir = null, path = [], gone = 0, moving = false, retries = 0;
  let plan = null, seat = null, there = 0; // was sie am Ziel tun will, Platz und wie weit sie schon sitzt (0 bis 1)
  const [x0, y0] = map.nearest(sx, sy);

  return {
    x: x0, y: y0, z: map.height(x0, y0), r: 1, h: 2, kind: 'player', look, pose: null,
    held: '', // was sie in der Hand hat: 'roll', 'bread' oder beim Essen 'eat'
    kneel: null, // [x, y] eines Tieres, das sie im Knien streichelt
    /** Dreht sie im Stehen zu einer Stelle. */
    face(x, y) { const l = hypot(x - this.x, y - this.y); if (l > 0.01) heading = [(x - this.x) / l, (y - this.y) / l]; },
    ride: null, // {ferry, seat, shore}: Platz auf einer Fähre und die Stelle am Steg, von der aus sie eingestiegen ist
    /** Wo sie zu sehen ist: beim Sitzen und Liegen auf dem Platz. */
    get view() { if (this.ride) return this.ride.ferry.seat(this.ride.seat); const k = seat ? there : 0; return k ? [this.x + (seat.x - this.x) * k, this.y + (seat.y - this.y) * k, this.z + (map.height(this.x, this.y) + seat.z - this.z) * k] : [this.x, this.y, this.z]; },
    get moving() { return moving; },
    get target() { return path.at(-1); },
    dress(next) { this.look = look = next; art = figure(next); },
    /** Läuft in Richtung (dx, dy) der Welt, null bleibt stehen. */
    go(d) { dir = d; if (d) { path = []; this.pose = plan = null; } },
    /** then: Pose, die sie am Ziel einnimmt. */
    walkTo(p, then = null) { path = map.find([this.x, this.y], p); retries = 3; this.pose = null; plan = then && path.length ? { pose: then, at: path.at(-1) } : null; },

    board(ferry, seat) { this.ride = { ferry, seat, shore: this.ride?.shore ?? [this.x, this.y] }; path = []; this.pose = plan = null; this.carry(); },
    /** Auf der Fähre bestimmt die, wo man ist. */
    carry() { [this.x, this.y, this.z] = this.view; heading = this.ride.ferry.heading; moving = false; gone = there = 0; seat = null; return false; },

    step(dt) {
      if (this.ride) return this.carry();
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
      if (plan && !path.length) { if (hypot(this.x - plan.at[0], this.y - plan.at[1]) < 0.15) this.pose = plan.pose; plan = null; }
      return this.settle(from, dt);
    },
    /** Setzt die Figur an eine Stelle, ohne dass sie dorthin läuft. */
    put(x, y) { this.x = x; this.y = y; this.z = map.height(x, y); path = []; moving = false; this.pose = this.ride = plan = seat = null; },
    /** Bewegt eine Figur, die woanders gesteuert wird. */
    glide(x, y, dt) { const from = [this.x, this.y]; this.x = x; this.y = y; return this.settle(from, dt); },

    /** Blickrichtung, Schritte und Höhe nach einer Bewegung. */
    settle(from, dt) {
      const dx = this.x - from[0], dy = this.y - from[1], far = hypot(dx, dy);
      moving = far > 0.001;
      if (moving) { heading = [dx / far, dy / far]; gone += far; } else { gone = 0; if (dir) heading = dir; }
      const z = map.height(this.x, this.y); // kleine Stufen weich nehmen
      const now = this.pose && !moving ? this.pose : null;
      if (now) { heading = now.face; if (now.act !== 'fish') seat = now; }
      there = Math.max(0, Math.min(1, there + (now && now === seat ? SETTLE : -SETTLE * 1.5) * dt));
      if (!there && now !== seat) seat = null;
      this.z += (z - this.z) * Math.min(1, dt * 14);
      return moving;
    },

    shadow(g) { for (const [up, r] of [[0.25, 0.12], [0.5, 0.17], [0.85, 0.16]]) { const [x, y, z] = this.view; g.cast(x, y, z + up, r); } },

    live(g, { time, sky, hour }) {
      const kneels = !!this.kneel && !moving && !this.pose && !this.ride;
      if (kneels) this.face(...this.kneel);
      const toward = g.F[0] * heading[0] + g.F[1] * heading[1] > -0.05, left = g.sideways(...heading) < 0;
      const phase = moving ? Math.floor(gone * 3.2) & 3 : kneels ? Math.floor(time * 2.6) & 1 : 0, lift = moving ? phase & 1 : 0, p = this.view;
      const doing = kneels ? 'stroke' : this.ride ? 'sit' : !this.pose || moving ? '' : this.pose.act === 'fish' ? 'fish' : there === 1 && this.pose === seat ? seat.act : '', rows = art.rows(toward || doing === 'sleep', phase, doing, doing === 'fish' || kneels ? '' : this.held);
      sprite(g, p, rows, art.colors, left, lift);
      if (doing === 'fish') tackle(g, p, this.pose, time, hour);
      if (doing === 'sleep') for (const s of [0, 0.5]) { const t = (time * 0.35 + s) % 1; sprite(g, [p[0], p[1], p[2] + 0.6 + t * 0.7], DREAM, { z: [RAMP.white, 0.5 - t * 0.3] }, false, 0); }
      const rain = sky.rain > 0.3 && !map.roomAt(this.x, this.y);
      if (rain) sprite(g, p, UMBRELLA, { U: art.colors.T, u: art.colors.t, k: [RAMP.bark, 0.2] }, false, 14 + lift);
      if (map.hidden([p[0], p[1], p[2] + 0.5], g.F, g.room)) sprite(g, p, rows, art.colors, left, lift, true); // hinter Häusern als Schattenriss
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
