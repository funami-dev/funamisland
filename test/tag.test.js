// Ein ganzer Tag im Leben der Bewohner.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { far, island, of, seeds } from './hilfe.js';

for (const seed of seeds(4)) test(`Insel ${seed}: ein Tag`, () => {
  const { objects, land, map } = island(seed), people = of(objects, 'villager'), boats = objects.filter((o) => o.row && o.berth), fleet = objects.filter((o) => o.type === 'ferry'), all = [...of(objects, 'clockwork'), ...people, ...boats];
  const farthest = boats.map(() => 0), sky = { rain: 0, storm: 0 };
  const riders = new Set(), landed = new Map(); // wer fährt mit, wer stieg wann aus
  let time = 0, sitting = 0;
  assert.ok(people.length > 30, `nur ${people.length} Bewohner`);
  for (let day = 0; day < 2; day++) for (let step = 0; step < 2400; step++) {
    const hour = step / 100, was = people.map((o) => [o.x, o.y, o.place.inside && !o.busy, o.ride]);
    time += 0.2;
    for (const f of fleet) f.sail(day * 24 + hour, time, 0);
    for (const o of all) o.update({ time, hour, day, sky, wind: 0.5 });
    if (time < 0.3) continue;
    people.forEach((o, i) => {
      const [x, y, inside, ride] = was[i], indoors = o.place.inside && !o.busy;
      if (o.ride) {
        riders.add(o);
        const f = fleet[o.ride.k];
        assert.ok(far([o.x, o.y], [f.x, f.y]) < (f.dock === null ? 3 : 6), `nicht an Bord um ${hour} Uhr`);
        assert.ok(!people.some((p) => p !== o && p.ride?.k === o.ride.k && p.ride.seat === o.ride.seat), 'zwei auf einem Platz');
        return;
      }
      if (ride) { landed.set(o, time); assert.ok(o.place.order !== undefined && fleet[ride.k].dock === o.place.shore, 'nicht am Steg ausgestiegen'); }
      if (inside || indoors) return;
      assert.ok(Math.hypot(o.x - x, o.y - y) < 0.55, `springt um ${hour} Uhr`);
      const near = Math.min(...fleet.map((f) => (f.dock === null ? Infinity : far([o.x, o.y], [f.x, f.y]))));
      if (time - landed.get(o) < 3 && near < 2) return; // ein paar Schritte vom Sitz über die Bordwand auf den Steg
      if (map.height(o.x, o.y) <= land.height(o.x, o.y) + 0.01) assert.ok(land.water(o.x, o.y) > -0.2 && land.coast(o.x, o.y) > -0.2, `nasse Füße um ${hour} Uhr`);
    });
    boats.forEach((b, i) => { farthest[i] = Math.max(farthest[i], b.away); if (b.away > 0) assert.ok(land.coast(b.x, b.y) < -0.6, 'Boot auf Grund'); });
    if (day && step === 300) assert.equal(people.filter((o) => o.busy || !o.place.inside).length, 0, 'um 3 Uhr sind nicht alle zu Hause');
    if (day && step === 2000) sitting = people.filter((o) => o.place.act === 'sit' && !o.busy).length;
  }
  assert.ok(riders.size >= 6 && landed.size === riders.size, `${riders.size} fahren mit der Fähre, ${landed.size} kommen an`);
  for (const d of farthest) assert.ok(d > 8, `ein Fischerboot kam nur ${d.toFixed(1)} Kacheln weit`);
  assert.ok(sitting > 3, `abends sitzen nur ${sitting} Leute zusammen`);
});
