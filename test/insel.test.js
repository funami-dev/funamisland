// Ist jede Insel vollständig und alles erreichbar?
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fingerprint } from '../src/walk.js';
import { WORLD } from '../src/protocol.js';
import { far, island, of, seeds } from './hilfe.js';

const SUMS = { 14: 1037519176 }; // Prüfsumme der Insel 4242 je Fassung

test('Prüfsumme passt zur Fassung WORLD', () => {
  const { objects, map } = island(4242), sum = fingerprint(objects, map.bits());
  assert.equal(sum, SUMS[WORLD], `Die Insel hat sich geändert. WORLD in src/protocol.js um eins erhöhen und hier { ${WORLD + 1}: ${sum} } eintragen (WORLD ist jetzt ${WORLD}).`);
});

for (const seed of seeds(12)) test(`Insel ${seed}`, () => {
  const { objects, land, gate, ferry, towns, map } = island(seed), count = (type) => objects.filter((o) => o.type === type).length;
  assert.equal(towns.length, 2);
  for (const [type, least] of Object.entries({ church: 2, inn: 2, smithy: 1, townhall: 1, lighthouse: 1, hut: 2, mill: 1, home: 4, museum: 1 })) assert.ok(count(type) >= least, `${type}: ${count(type)} statt ${least}`);
  assert.ok(land.bridges.length >= 1, 'keine Brücke');
  assert.equal(objects.filter((o) => o.row && o.berth).length, 2, 'Fischerboote mit freier Fahrt');

  assert.ok(ferry, 'keine Fähre');
  assert.equal(of(objects, 'pier').length, 2);
  for (const dock of ferry.docks) assert.ok(far(map.nearest(...dock), dock) < 1 && map.find(gate, dock).length, 'Steg nicht erreichbar');
  for (const p of ferry.points) assert.ok(land.coast(...p) < -2.5, 'Fähre zu nah am Land');

  for (const o of of(objects, 'house')) {
    const front = [o.door[0] + o.out[0] * 0.8, o.door[1] + o.out[1] * 0.8];
    assert.ok(far(map.nearest(...front), front) < 0.6, `Tür versperrt: ${o.type}`);
  }
  for (const hut of objects.filter((o) => o.type === 'hut')) {
    const way = land.route(hut.door, gate) ?? [];
    const length = way.reduce((n, p, i) => n + (i ? far(p, way[i - 1]) : 0), 0);
    assert.ok(length > 0 && length < 50, `Weg der Fischerhütte zum Hafen: ${length.toFixed(0)}`);
  }
});
