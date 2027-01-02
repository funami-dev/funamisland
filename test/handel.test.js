// Händlerboot: Fahrplan, Liegeplatz, Angebote und Tausch.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanFinds, FINDS } from '../src/beach.js';
import { timetable } from '../src/ferry.js';
import { cleanLook, figure, PARTS, randomLook } from '../src/look.js';
import { FURNITURE } from '../src/objects/furniture.js';
import { cleanTrade, costs, hurdle, LONG, offers, REACH, swap, TRIP, WARES, WIDE, wears } from '../src/trader.js';
import { far, island, seeds } from './hilfe.js';

for (const seed of seeds(6)) test(`Händlerboot auf Insel ${seed}`, () => {
  const { objects, land, map, ferry } = island(seed), ship = objects.find((o) => o.type === 'trader'), { plan } = ship, piers = objects.filter((o) => o.kind === 'pier');
  assert.ok(far(map.nearest(...plan.spot), plan.spot) < 0.7, 'der Händler ist erreichbar');
  assert.ok(map.find([...map.nearest(...piers.at(-1).from)], plan.spot).length, 'Weg zum Händler');
  // Am Steg: im Wasser, nicht im Steg, nicht in anderen Booten
  ship.sail(12, 0, 0); assert.equal(ship.state, 'da');
  const [hx, hy] = ship.heading, others = objects.filter((o) => o.kind === 'boat' && !o.sailing && !['ferry', 'trader'].includes(o.type));
  for (let a = -LONG / 2; a <= LONG / 2; a += 0.3) for (let b = -WIDE / 2; b <= WIDE / 2; b += 0.3) {
    const p = [ship.x + hx * a - hy * b, ship.y + hy * a + hx * b];
    assert.ok(land.coast(...p) < -0.5, `läuft auf Grund: ${land.coast(...p)}`); assert.ok(!map.free(...p), 'steckt im Steg');
    for (const o of others) assert.ok(far([o.x, o.y], p) > 0.5, 'liegt in einem anderen Boot');
  }
  // Unterwegs: stetig, im Tiefen, nie durch eine Fähre
  const table = ferry && timetable(ferry); let last = null;
  for (let h = plan.lands - TRIP; h < plan.leaves + TRIP; h += 0.01) {
    ship.sail(h, 0, 0);
    if (last && ship.state === last.state) { assert.ok(far([ship.x, ship.y], last.p) < 1.3, 'springt'); assert.ok(ship.heading[0] * last.v[0] + ship.heading[1] * last.v[1] > 0.9, `dreht ruckartig bei ${h}`); }
    last = { p: [ship.x, ship.y], v: [...ship.heading], state: ship.state };
    if (ship.state !== 'da') assert.ok(land.coast(ship.x, ship.y) < -0.8, 'fährt über Land');
    if (table) for (const k of [0, 1]) assert.ok(far(table.at(h, k), [ship.x, ship.y]) > 3.6, `zu nah an der Fähre: ${far(table.at(h, k), [ship.x, ship.y])} bei ${h}`);
  }
  assert.equal(plan.where(plan.lands - TRIP - 0.1), null); assert.equal(plan.where(36), null); assert.equal(plan.where(60).state, 'da');
  assert.ok(Math.abs(plan.where(plan.lands - TRIP + 1e-6).d - REACH) < 0.1);
});
test('Angebote und Tausch', () => {
  for (let n = 0; n < 200; n++) {
    const trade = cleanTrade(null), list = offers(4242, n, trade), found = cleanFinds(null);
    assert.equal(new Set(list.map((o) => o.k)).size, 4); assert.equal(list.filter((o) => WARES[o.k].wear).length, 1); assert.deepEqual(offers(4242, n, cleanTrade(null)), list);
    for (const o of list) {
      const worth = Object.keys(o.price); assert.equal(worth.length, 2); assert.ok(Object.values(o.price).every((v) => v >= 1 && v <= 7)); assert.equal(costs(o.price).length, 2);
      assert.match(hurdle(o, found, trade), /^Dir fehlen noch /); assert.equal(swap(o, found, trade), false);
      for (const k of Object.keys(FINDS)) found[k] = 20;
      assert.ok(swap(o, found, trade)); assert.equal(trade.own[o.k], 1); for (const [k, v] of Object.entries(o.price)) assert.equal(found[k], 20 - v);
      assert.equal(swap(o, found, trade), false, 'nur eins je Besuch'); assert.deepEqual(offers(4242, n, trade), list, 'das Angebot bleibt stehen');
      for (const k of Object.keys(FINDS)) found[k] = 0;
    }
  }
  const all = cleanTrade({ own: Object.fromEntries(Object.keys(WARES).map((k) => [k, 1])) });
  assert.ok(offers(1, 1, all).every((o) => !WARES[o.k].wear)); assert.equal(offers(1, 1, all).length, 4);
});
test('Ware passt zu Möbeln und Kleidung', () => {
  assert.deepEqual(Object.values(FURNITURE).flatMap((o) => o.ware ?? []).sort(), Object.keys(WARES).filter((k) => !WARES[k].wear).sort());
  const none = cleanTrade(null), sold = PARTS.flatMap((p) => (p.sold ? p.names.slice(p.sold).map((name, i) => [p.key, p.sold + i, name]) : []));
  assert.equal(sold.length, Object.values(WARES).filter((w) => w.wear).length);
  for (const [part, i, name] of sold) {
    const k = Object.keys(WARES).find((w) => WARES[w].name === name);
    assert.deepEqual(WARES[k].wear, [part, i]); assert.equal(wears(none, part, i), false); assert.equal(wears(cleanTrade({ own: { [k]: 1 } }), part, i), true);
    const look = cleanLook({ [part]: i }); assert.equal(look[part], i);
    for (const side of [true, false]) assert.ok(figure(look).rows(side, 0).every((row) => row.length === 13));
  }
  for (let i = 0; i < 300; i++) { const look = randomLook(); for (const p of PARTS) assert.ok(wears(none, p.key, look[p.key]), 'nicht zufällig geschenkt'); }
});
test('Gespeichertes wird geprüft', () => {
  const t = cleanTrade({ own: { globe: 99, captain: 7, quatsch: 3, ship: -2, gong: 'x' }, when: 5, got: ['globe', 'quatsch', 'toString'] });
  assert.equal(t.own.globe, 20); assert.equal(t.own.captain, 1); assert.equal(t.own.ship, 0); assert.equal(t.own.gong, 0); assert.ok(!('quatsch' in t.own)); assert.deepEqual(t.got, ['globe']); assert.equal(t.when, '');
  assert.deepEqual(cleanTrade(JSON.parse(JSON.stringify(t))), t);
});
