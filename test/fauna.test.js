// Wilde Tiere: Wer lebt wo, läuft niemand durch Wände, und sehen alle dasselbe?
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generate } from '../src/world.js';
import { seasonOf } from '../src/season.js';
import { veiled } from '../src/fauna.js';
import { far, island, seeds } from './hilfe.js';

const summer = seasonOf('sommer'), winter = seasonOf('winter');
const having = (objects, type) => objects.filter((o) => o.kind === 'wild' && (o.members?.includes(type) || o.type === type));

for (const seed of seeds(8)) test(`Tiere auf Insel ${seed}`, () => {
  const { objects, land, map } = island(seed), wild = objects.filter((o) => o.kind === 'wild'), trees = objects.filter((o) => o.kind === 'tree'), houses = objects.filter((o) => o.kind === 'house');
  const packs = having(objects, 'wolf'), herds = having(objects, 'sow'), roe = having(objects, 'doe');
  assert.equal(packs.length, 1); assert.deepEqual(packs[0].members, ['wolf', 'wolf', 'wolf']);
  assert.ok(herds.length >= 1 && herds.length <= 2, `${herds.length} Rotten`);
  for (const { members } of herds) assert.deepEqual(['boar', 'sow', 'piglet'].map((k) => members.filter((m) => m === k).length), [1, 4, 7]);
  assert.ok(roe.length >= 1 && roe.length <= 2, 'Rehe sind selten');
  for (const [type, least] of Object.entries({ squirrel: 12, hedgehog: 4, frog: 5, mole: 4, sparrow: 2 })) assert.ok(having(objects, type).length >= least, `${type}: ${having(objects, type).length}`);
  for (const o of wild) {
    if (o.hills) { for (const [x, y] of o.hills) assert.ok(land.path(x, y) > 0.5 && land.water(x, y) > 0.5, 'Hügel auf Weg oder im Wasser'); continue; }
    const flies = o.h > 5;
    for (let i = 0; i < o.members.length; i++) {
      let last = null;
      for (let k = 0; k < 600; k++) {
        const { p, done } = o.at(i, 100 + k * 0.02); // alle 0.4 Sekunden
        if (last) assert.ok(far(p, last) < (flies ? 1.9 : 1), `${o.members[i]} springt`);
        last = p;
        if (flies && done < 1) continue;
        assert.ok(land.inland(...p) > 0.4 && (o.type === 'frog' || land.water(...p) > 0.3), `${o.members[i]} im Wasser`);
        assert.ok(houses.every((h) => Math.abs(h.x - p[0]) > h.w / 2 || Math.abs(h.y - p[1]) > h.d / 2), `${o.members[i]} im Haus`);
        assert.ok(trees.every((t) => Math.hypot(t.x - p[0], t.y - p[1]) > 0.2), `${o.members[i]} im Baum`);
      }
    }
  }
  // Wölfe sind schwer zu sehen: über alle Zeiten und Blickrichtungen höchstens in jedem siebten Fall
  let open = 0;
  for (let k = 0; k < 900; k++) for (let i = 0; i < 3; i++) open += 4 - veiled(trees, packs[0].at(i, k * 0.31).p);
  assert.ok(open / (900 * 12) < 0.15, `Wölfe zu ${(open / 108).toFixed(0)} % frei zu sehen`);
  for (const p of packs[0].stops.flat()) { assert.ok(houses.every((h) => Math.hypot(h.x - p[0], h.y - p[1]) > 6)); }
  assert.ok(map.free(...map.nearest(packs[0].x, packs[0].y)));
});
test('Zeiten: Igel nur nachts, Vögel und Eichhörnchen am Tag, im Winter schlafen manche', () => {
  const { objects } = island(4242), out = (type, hour, season) => having(objects, type).some((o) => Array.from({ length: 300 }, (_, k) => o.pose(0, { sail: k * 0.1, hour, season })).some(Boolean));
  for (const [type, atDay, atNight, cold] of [['hedgehog', false, true, false], ['sparrow', true, false, true], ['squirrel', true, false, true], ['frog', true, true, false], ['wolf', true, true, true], ['sow', true, true, true]]) {
    assert.equal(out(type, 13, summer), atDay, `${type} am Tag`); assert.equal(out(type, 0.5, summer), atNight, `${type} nachts`);
    assert.equal(out(type, atDay ? 13 : 0.5, winter), cold, `${type} im Winter`);
  }
});
test('Alle sehen dieselben Tiere', () => {
  const [a, b] = [island(4242), generate(4242)].map(({ objects }) => objects.filter((o) => o.kind === 'wild').map((o) => (o.hills ? o.at(321.5) : o.members.map((_, i) => o.pose(i, { sail: 321.5, hour: 11, season: summer })))));
  assert.deepEqual(a, b);
});
