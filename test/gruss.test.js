// Grüßen: Bewohner erzählen mehr, je besser man sich kennt.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { island, of } from './hilfe.js';
import { hello, reply } from '../src/greet.js';
import { acquaintances } from '../src/people.js';
import { seasonAt } from '../src/season.js';
import { WEATHER } from '../src/weather.js';

test('Jeder antwortet auf jeder Stufe, bei jedem Wetter und zu jeder Jahreszeit', () => {
  const { objects, land } = island(4242), people = of(objects, 'villager');
  for (const v of people) for (let level = 0; level < 4; level++) for (let turn = 0; turn < 12; turn++) for (const total of [12, 60, 120, 170]) {
    const kind = Object.keys(WEATHER)[turn % Object.keys(WEATHER).length], lines = reply(v, level, turn, turn % 2 ? 'Ada' : '', { people, kind, season: seasonAt(total), total, seed: 4242, towns: land.towns, ferry: true });
    assert.ok(lines.length > 0 && lines.every((l) => l && l.length <= 80 && !/undefined|null|\{/.test(l)), lines.join(' | '));
    assert.ok(!/undefined/.test(hello(v, level, total % 24)));
  }
  const env = { people, kind: 'klar', season: seasonAt(12), total: 12, seed: 4242, towns: land.towns, ferry: true };
  assert.match(reply(people[0], 0, 0, 'Ada', env)[1], new RegExp(people[0].who.first), 'Fremde stellen sich vor');
  assert.match(reply(people[0], 3, 0, 'Ada', env)[0], /Ada/, 'gute Bekannte kennen den Namen');
  assert.ok(new Set(Array.from({ length: 12 }, (_, i) => reply(people[0], 3, i, '', env)[1])).size >= 3, 'erzählt immer dasselbe');
});
test('Grüße zählen einmal je Spieltag und überstehen alte Speicherstände', () => {
  const a = acquaintances(), v = { who: { first: 'Ada', family: 'Voss' }, spot: [0, 0, 0] }, day = 9 * 60e3;
  a.greet(1, v, day); a.greet(1, v, day + 1000);
  assert.equal(a.level(1, v), 1);
  a.pass(1, { x: 0, y: 0 }, [v], day + 2000); // Vorbeigehen vergisst den Gruß nicht
  a.greet(1, v, day + 3000);
  assert.equal(a.level(1, v), 1);
  for (let i = 2; i < 7; i++) a.greet(1, v, i * day);
  assert.equal(a.level(1, v), 3);
});
