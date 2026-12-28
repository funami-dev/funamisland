// Feste: Kalender, Tänzer und Musik.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { far, island, of, seeds } from './hilfe.js';
import { feastAt, FEASTS, feastOn } from '../src/feast.js';
import { seasonAt, SEASONS } from '../src/season.js';

test('Jeder Tag im Jahr hat seinen Anlass', () => {
  const year = Array.from({ length: 8 }, (_, d) => feastOn(d, seasonAt(d * 24 + 12).kind).id);
  assert.deepEqual(new Set(year), new Set(Object.keys(FEASTS)));
  assert.equal(year.filter((id) => id === 'harvest').length, 1);
  assert.equal(year.filter((id) => id === 'winter').length, 1);
  for (const kind of Object.keys(SEASONS)) for (const day of [-1, 0, 1, 7]) assert.ok(feastOn(day, kind).title);
  assert.equal(feastAt({ day: 4, hour: 2, season: { kind: 'herbst' } }).feast.id, 'harvest', 'nach Mitternacht gilt noch der Vortag');
});

for (const seed of seeds(4)) test(`Insel ${seed}: Feste`, () => {
  const { objects, towns } = island(seed), people = of(objects, 'villager'), boats = objects.filter((o) => o.type === 'ferry'), clock = of(objects, 'clockwork');
  assert.equal(of(objects, 'festoon').length, 2);
  assert.deepEqual(people.filter((p) => p.musician).map((p) => p.shore).sort(), [0, 1], 'je Dorf spielt einer auf');
  const seen = {};
  for (const day of [3, 4, 5, 6]) for (let step = 0; step < 24 * 40; step++) {
    const total = day * 24 + 4 + step / 40, env = { time: total * 20, hour: total % 24, day: Math.floor(total / 24), shared: true, sky: { rain: 0, storm: 0 }, wind: 0.5, season: seasonAt(total) };
    for (const o of boats) o.sail(total, env.time, 0);
    for (const o of [...clock, ...people]) o.update(env);
    const { feast, now } = feastAt(env), still = people.filter((p) => !p.busy && !p.ride);
    const dancing = still.filter((p) => p.place.act === 'dance');
    assert.ok(!dancing.length || (feast.square && env.hour > feast.from - 1 && env.hour < feast.to + 0.1), 'tanzt ohne Fest');
    for (const p of dancing) for (const q of dancing) if (p.id < q.id) assert.ok(far([p.x, p.y], [q.x, q.y]) > 0.6, 'Tänzer stehen ineinander');
    if (now) towns.forEach((t, n) => {
      const s = (seen[feast.id] ??= [{ most: 0, dance: 0, plays: 0 }, { most: 0, dance: 0, plays: 0 }])[n];
      s.most = Math.max(s.most, still.filter((p) => !p.place.inside && far([p.x, p.y], [t.x, t.y]) < 4.4).length);
      s.dance = Math.max(s.dance, dancing.filter((p) => far([p.x, p.y], [t.x, t.y]) < 4).length);
      s.plays = Math.max(s.plays, people.filter((p) => p.shore === n && p.plays).length);
    });
    if (step === 23 * 40) assert.equal(people.filter((p) => p.busy || !p.place.inside).length, 0, 'um 3 Uhr sind nicht alle zu Hause');
  }
  for (const n of [0, 1]) {
    assert.ok(seen.winter[n].dance >= 6 && seen.winter[n].most >= 10, `Winterfest: ${JSON.stringify(seen.winter[n])}`);
    for (const id of ['winter', 'harvest', 'music']) assert.equal(seen[id][n].plays, 1, `${id}: keine Musik in ${towns[n].name}`);
  }
});
