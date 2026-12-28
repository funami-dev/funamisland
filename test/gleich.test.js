// Sehen alle dasselbe? Die Welt darf nur von Startwert und Uhr abhängen.
import assert from 'node:assert/strict';
import { test } from 'node:test';

// Diese Funktionen runden je Browser anders oder würfeln: Hier wirft jeder Aufruf einen Fehler
for (const name of ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'hypot', 'pow', 'exp', 'log', 'log2', 'log10', 'cbrt', 'random']) Math[name] = () => { throw new Error(`Math.${name} in Weltdateien verboten, src/exact.js oder rng() nehmen`); };

// Erst danach laden, damit sich kein Modul die Originale sichern kann
const { generate } = await import('../src/world.js'), { fingerprint, walkable } = await import('../src/walk.js'), { of, seeds } = await import('./hilfe.js');

const env = (t) => ({ shared: true, time: t * 20, hour: t % 24, day: Math.floor(t / 24), sky: { rain: 0, storm: 0 }, wind: 0.5 });
const alive = ({ objects }) => [...objects.filter((o) => o.type === 'ferry'), ...of(objects, 'clockwork'), ...of(objects, 'villager'), ...objects.filter((o) => o.row && o.berth)];
const move = (o, t) => (o.sail ? o.sail(t, t * 20, 0) : o.update(env(t)));

for (const seed of seeds(4)) test(`Insel ${seed}`, () => {
  const a = generate(seed), b = generate(seed), sum = (w) => fingerprint(w.objects, walkable(w.objects, w.land, w.gate).bits());
  assert.equal(sum(a), sum(b), 'zweimal erzeugt, zwei verschiedene Inseln');

  // Einer ist von Anfang an da, ein anderer schaut nur ab und zu vorbei
  const here = alive(a), late = alive(b);
  let n = 0;
  for (let t = 12; t < 60; t += 0.0061) {
    for (const o of here) move(o, t);
    if (++n % 900) continue;
    for (const o of late) move(o, t);
    here.forEach((o, i) => {
      if (o.kind === 'clockwork') return;
      assert.equal(!!o.busy, !!late[i].busy); assert.equal(o.place?.id, late[i].place?.id); assert.equal(o.ride?.seat, late[i].ride?.seat); assert.equal(o.talk?.key, late[i].talk?.key);
      // Wer gerade ein- oder aussteigt, geht noch ein paar Schritte; wer eben erst hinschaut, sieht ihn schon am Platz
      if (o.kind === 'villager' && here.some((f) => f.sail && f.dock !== null && (f.x - o.x) ** 2 + (f.y - o.y) ** 2 < 6)) return;
      const dx = o.x - late[i].x, dy = o.y - late[i].y;
      assert.ok(Math.sqrt(dx * dx + dy * dy) < 0.4, `Stunde ${t.toFixed(2)}: ${o.kind} steht woanders`);
    });
  }
});
