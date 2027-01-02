// Schmetterlinge, Käfer und Libellen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUGS, flutter, haunts, it, one, shift, visitor } from '../src/bugs.js';
import { INSECTS } from '../src/objects/insects.js';
import { HALF } from '../src/world.js';
import { far, island, seeds } from './hilfe.js';

const KINDS = Object.keys(BUGS), fair = { rain: 0 };
for (const seed of seeds(6)) test(`Insekten auf Insel ${seed}`, () => {
  const { objects, land, map } = island(seed), list = haunts(objects, land, map, HALF, seed);
  assert.deepEqual(haunts(objects, land, map, HALF, seed), list);
  for (const [at, least] of [['flower', 120], ['tree', 40], ['water', 15]]) assert.ok(list.filter((o) => o.at === at).length >= least, `${at}: ${list.filter((o) => o.at === at).length}`);
  for (const o of list) { const near = map.nearest(o.x, o.y); assert.ok(far(near, [o.x, o.y]) < 1.2, `${o.at} nicht erreichbar`); }
  // Im Lauf eines Sommertags kommt jede Art vor, die es dann gibt
  const seen = new Set();
  for (let hour = 0; hour < 24; hour += 0.5) list.forEach((o, i) => { const k = visitor(o, i, seed, { time: hour * 20, hour, kind: 'sommer', ...fair }); if (k) { seen.add(k); assert.equal(BUGS[k].at, o.at); } });
  for (const k of KINDS) assert.equal(seen.has(k), BUGS[k].in.includes('sommer'), k);
});
test('Uhrzeit, Jahreszeit und Wetter', () => {
  const at = (hour, kind, rain = 0) => new Set(Array.from({ length: 900 }, (_, i) => visitor({ at: ['flower', 'tree', 'water'][i % 3] }, i, 4242, { time: 500, hour, kind, rain })).filter(Boolean));
  assert.equal(at(12, 'winter').size, 0); assert.equal(at(12, 'sommer', 0.8).size, 0);
  const noon = at(12, 'sommer'), night = at(23, 'sommer'), autumn = at(14, 'herbst');
  assert.ok(noon.has('brimstone') && noon.has('dragonfly') && !noon.has('moth') && !noon.has('stagbeetle'));
  assert.ok(night.has('moth') && night.has('stagbeetle') && !night.has('brimstone')); assert.ok(at(1, 'sommer').has('moth'));
  assert.ok(autumn.has('admiral') && !autumn.has('blue'));
});
test('Flug ist stetig und bleibt in Reichweite, Wechsel stimmen', () => {
  for (const k of KINDS) for (let i = 0; i < 5; i++) {
    let last = flutter(k, i, 0);
    for (let t = 0.02; t < 60; t += 0.02) { const p = flutter(k, i, t); assert.ok(Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) < 0.08, `${k} springt bei ${t}`); assert.ok(Math.hypot(p[0], p[1]) < 1.7 && p[2] > 0.05 && p[2] < 1.6, k); last = p; }
  }
  assert.equal(shift(3, 1000 + 90), shift(3, 1000) + 1);
});
test('Jede Art hat Bilder, Namen und Fürwort', () => {
  for (const k of KINDS) {
    const [frames, colors] = INSECTS[k]; assert.equal(frames.length, BUGS[k].flies ? 2 : 1, k);
    for (const rows of frames) assert.ok(rows.every((r) => r.length === frames[0][0].length && [...r].every((c) => c === '.' || colors[c])), k);
    assert.ok(['ihn', 'es', 'sie'].includes(it(k))); assert.match(one(k), /^Eine? /);
  }
});
