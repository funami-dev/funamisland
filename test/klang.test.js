// Was ist wo zu hören? Hier die Stimmen der wilden Tiere, ganz ohne Ton.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listen } from '../src/listen.js';
import { seasonOf } from '../src/season.js';
import { island } from './hilfe.js';

const { objects, land, map } = island(4242), hear = listen(objects, land, map), wild = objects.filter((o) => o.kind === 'wild');
const summer = seasonOf('sommer'), winter = seasonOf('winter'), calm = { rain: 0, storm: 0, flash: 0 };
/** Hört zu verschiedenen Zeiten am Ort des Tiers i: lautester Pegel. */
function loudest(voice, type, hour, season = summer, sky = calm) {
  let best = 0;
  for (const o of wild.filter((w) => w.members?.includes(type)).slice(0, 3)) for (let sail = 0; sail < 20; sail += 1.7) {
    const { p } = o.at(o.members.indexOf(type), sail);
    best = Math.max(best, hear({ ear: [p[0] + 1, p[1]], room: null, hour, sky, force: 0.3, season, sail }).spots[voice]?.level ?? 0);
  }
  return best;
}
test('Jedes Tier ist zu seiner Zeit zu hören', () => {
  for (const [voice, type, hour] of [['sparrow', 'sparrow', 10], ['tit', 'tit', 10], ['robin', 'robin', 10], ['blackbird', 'blackbird', 18], ['frog', 'frog', 23], ['hedgehog', 'hedgehog', 23], ['squirrel', 'squirrel', 10], ['boar', 'boar', 12], ['piglet', 'piglet', 12], ['deer', 'buck', 12]]) assert.ok(loudest(voice, type, hour) > 0.3, voice);
  assert.equal(loudest('sparrow', 'sparrow', 0.5), 0, 'Vögel schlafen nachts');
  assert.equal(loudest('hedgehog', 'hedgehog', 13), 0, 'Igel schlafen am Tag');
  assert.equal(loudest('frog', 'frog', 23, winter), 0, 'keine Frösche im Winter');
  assert.ok(loudest('frog', 'frog', 23) > loudest('frog', 'frog', 13), 'nachts quaken sie lauter');
});
test('Wölfe heulen nur nachts und verraten ihr Versteck nicht', () => {
  const pack = wild.find((o) => o.type === 'wolf'), at = (d, hour, sky = calm) => hear({ ear: [pack.x + d, pack.y], room: null, hour, sky, force: 0.3, season: summer, sail: 5 }).spots.wolf;
  assert.equal(at(0, 12), null); assert.equal(at(0, 23, { ...calm, rain: 1 }), null);
  assert.equal(at(0, 23).at, null, 'keine Richtung');
  assert.ok(at(30, 23).level > at(80, 23).level && at(500, 23).level > 0.05, 'überall leise zu hören');
});
test('Weit weg sind Tiere still', () => {
  const { spots } = hear({ ear: [900, 900], room: null, hour: 10, sky: calm, force: 0.3, season: summer, sail: 3 });
  for (const v of ['sparrow', 'frog', 'boar', 'deer', 'squirrel']) assert.equal(spots[v], null, v);
});
