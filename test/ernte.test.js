// Ernte: Korb, Suppe, Blumen verschenken und Vasen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLANTS } from '../src/garden.js';
import { cleanBasket, cleanSoup, contents, FLOWERS, GREENS, PLATES, put, ready, recipe, soupName, stew, take, thanks } from '../src/harvest.js';
import { carries, claim, cleanItems, fits, HOMES, lift, nearest, pack, unpack } from '../src/home.js';
import { FURNITURE } from '../src/objects/furniture.js';
import { acquaintances } from '../src/people.js';
import { cleanHeld } from '../src/protocol.js';

const T = 1e12, table = { k: 'table', x: 1.375, y: -2.25, r: 0, c: 0 }, vase = { k: 'tulips', x: 1.375, y: -2.25, r: 0, c: 1 };

test('Korb', () => {
  const basket = cleanBasket({ tulip: 2, carrot: -3, kohl: 9, cabbage: 'x', pumpkin: 1e9 });
  assert.deepEqual(basket, { tulip: 2, sunflower: 0, lavender: 0, moonflower: 0, carrot: 0, cabbage: 0, pumpkin: 20, corn: 0, potato: 0 });
  assert.ok(!take(basket, ['tulip', 'tulip', 'tulip'])); assert.ok(!take(basket, ['toString'])); assert.equal(basket.tulip, 2);
  assert.ok(take(basket, ['tulip', 'tulip'])); put(basket, 'carrot'); put(basket, 'unsinn');
  assert.equal(contents(basket), 'Möhren (1), Kürbis (20)'); assert.equal(contents(cleanBasket(null)), '');
});
test('Suppe: nur mit Ofen und Gemüse, nach vier Tellern ist sie alle', () => {
  assert.equal(recipe(cleanBasket({ carrot: 1, tulip: 5 })), null);
  assert.deepEqual(recipe(cleanBasket({ carrot: 2 })), ['carrot', 'carrot']);
  assert.equal(new Set(recipe(cleanBasket({ carrot: 5, cabbage: 1 }))).size, 2);
  for (const k of GREENS) assert.ok(soupName({ v: [k, k] }).endsWith('suppe'));
  const home = { items: [{ k: 'stove' }], soup: null }, v = ['carrot', 'pumpkin'];
  for (const [deed, own] of [[{ a: 'koch', v }, false], [{ a: 'koch', v: ['tulip', 'carrot'] }, true], [{ a: 'koch', v: ['carrot'] }, true], [{ a: 'koch' }, true], [{ a: 'iss' }, true], [{}, true]]) assert.ok(!stew(home, deed, T, own), JSON.stringify(deed));
  assert.ok(!stew({ items: [], soup: null }, { a: 'koch', v }, T, true), 'ohne Ofen');
  assert.ok(stew(home, { a: 'koch', v }, T, true)); assert.equal(soupName(home.soup), 'Gemüsesuppe');
  assert.ok(!stew(home, { a: 'iss' }, T + 1000, false), 'noch nicht fertig'); assert.ok(!stew(home, { a: 'koch', v }, T, true), 'zwei Töpfe');
  for (let i = 0; i < PLATES; i++) { assert.ok(ready(home.soup, T + 11e3)); assert.ok(stew(home, { a: 'iss' }, T + 11e3, false)); assert.deepEqual(cleanSoup(home.soup), home.soup); }
  assert.equal(home.soup, null); assert.ok(!stew(home, { a: 'iss' }, T + 11e3, true));
  for (const o of [5, {}, { v, t: 'x', n: 1 }, { v, t: 1, n: 9 }, { v: ['tulip', 'tulip'], t: 1, n: 1 }]) assert.equal(cleanSoup(o), null);
});
test('Der Topf zieht mit um', () => {
  const homes = Array(HOMES).fill(null), who = { own: 'a'.repeat(32), name: 'Ada', items: [{ k: 'stove' }] };
  claim(homes, { ...who, n: 0 }, T); stew(homes[0], { a: 'koch', v: ['carrot', 'carrot'] }, T, true);
  claim(homes, { ...who, n: 2 }, T); assert.equal(homes[2].soup.n, PLATES);
});
test('Vasen stehen auf dem Tisch oder am Boden', () => {
  assert.ok(fits([table], vase)); assert.ok(carries(table, vase)); assert.ok(!carries(vase, table));
  assert.equal(lift([table, vase], vase), FURNITURE.table.top); assert.equal(lift([vase], vase), 0); assert.equal(lift([table, vase], table), 0);
  assert.ok(!fits([table], { ...vase, x: 1.375 - 0.4 }), 'halb über der Kante');
  assert.ok(!fits([table, vase], { ...vase, k: 'lavenders' }), 'zwei am selben Fleck');
  assert.ok(!fits([table], { k: 'lamp', x: 1.375, y: -2.25, r: 0, c: 0 }), 'Lampe auf dem Tisch');
  const at = nearest([table], { ...vase }, table.x, table.y); assert.ok(carries(table, { ...vase, ...at }));
  for (const list of [[table, vase], [vase, table]]) assert.equal(cleanItems(list).length, 2, 'Reihenfolge');
  assert.deepEqual(unpack(pack([table, vase])), [table, vase]);
  assert.deepEqual(Object.values(FURNITURE).flatMap((o) => o.bloom ?? []).sort(), [...FLOWERS].sort());
});
test('Blumen verschenken zählt einmal je Tag und viel', () => {
  const v = { id: 3, who: { first: 'Janne', family: 'Storm' } }, bonds = acquaintances();
  assert.ok(bonds.gift(1, v, T)); assert.equal(bonds.level(1, v), 1); assert.ok(!bonds.gift(1, v, T + 1000));
  bonds.greet(1, v, T); assert.ok(!bonds.gift(1, v, T + 2000), 'Gruß vergisst das Geschenk');
  bonds.pass(1, { x: 0, y: 0 }, [{ ...v, spot: [0, 0] }], T + 1); assert.ok(!bonds.gift(1, v, T + 2000), 'Begegnung vergisst das Geschenk');
  assert.equal(bonds.level(1, v), 2); assert.ok(bonds.gift(1, v, T + 9 * 60e3));
  for (const k of FLOWERS) for (let i = 0; i < 8; i++) for (const line of thanks(v, k, i, i % 2 ? 'Ada' : '', false)) assert.ok(line && !line.includes('{'));
  for (const h of ['posy', 'bowl', 'can']) assert.equal(cleanHeld(h), h);
  assert.ok(PLANTS.tulip);
});
