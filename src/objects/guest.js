import { SEND_MS } from '../protocol.js';
import { player } from './player.js';

const LAG = SEND_MS * 1.7; // so viel später zeigen wir andere, damit zwischen zwei Meldungen keine Lücke entsteht

/** Figur eines Mitspielers: gleitet zwischen den Positionen, die der Server meldet. */
export function guest(look, map, x, y) {
  const body = player(look, map, [x, y]);
  let trail = [{ at: 0, x, y }]; // gemeldete Positionen mit Ankunftszeit
  body.put(x, y);
  return Object.assign(body, {
    kind: 'guest',
    last: () => trail.at(-1), // zuletzt gemeldete Stelle
    heard(x, y, now) {
      const last = trail.at(-1);
      // Nach einer Pause beginnt der Schritt erst jetzt, nicht schon bei der letzten Meldung
      if (now - last.at > SEND_MS * 1.6) trail.push({ ...last, at: now - SEND_MS });
      trail.push({ at: now, x, y });
      if (trail.length > 30) trail = trail.slice(-30);
    },
    follow(now, dt) {
      if (body.ride) { body.carry(); return; }
      const t = now - LAG;
      while (trail.length > 1 && trail[1].at <= t) trail.shift();
      const [a, b] = trail, k = b ? Math.max(0, Math.min(1, (t - a.at) / (b.at - a.at))) : 0;
      if (b && Math.hypot(b.x - a.x, b.y - a.y) > 6) body.put(b.x, b.y);
      else body.glide(b ? a.x + (b.x - a.x) * k : a.x, b ? a.y + (b.y - a.y) * k : a.y, dt);
    },
  });
}
