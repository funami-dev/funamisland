// Der Garten: Platz, Wachstum und wer was darf.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aboutGarden, cleanBeds, growth, PLANTS, PLOTS, plots, tend } from '../src/garden.js';
import { claim, cleanHome, HOMES } from '../src/home.js';
import { far, island, of, seeds } from './hilfe.js';

const DAY = 8 * 60e3, T = 1e12, never = () => false;
const sown = (k = 'tulip') => { const beds = cleanBeds(); assert.ok(tend(beds, { i: 0, a: 'saat', k }, T, true)); return beds; };

test('Jedes leere Haus hat einen Garten in der Nähe, der niemandem im Weg liegt', () => {
  for (const seed of seeds(8)) {
    const { objects, map, land } = island(seed), gardens = of(objects, 'garden');
    assert.equal(gardens.length, objects.filter((o) => o.type === 'home').length, `Insel ${seed}`);
    for (const o of gardens) {
      assert.ok(far([o.x, o.y], o.house.door) < 9, `Insel ${seed}: zu weit weg`);
      for (let i = 0; i < PLOTS; i++) { assert.ok(map.free(...o.cell(i)), `Insel ${seed}: Beet liegt in etwas`); assert.ok(land.path(...o.cell(i)) > 0, `Insel ${seed}: Beet auf dem Weg`); }
      assert.ok(map.free(o.house.door[0] + o.house.out[0] * 0.5, o.house.door[1] + o.house.out[1] * 0.5));
    }
  }
});
test('Wächst nur in feuchter Erde und verwelkt nie', () => {
  const beds = sown();
  assert.equal(growth(beds[0], T + 50 * DAY), 0);
  for (let d = 0; d < 3; d++) {
    assert.equal(plots(beds, T + d * DAY + 1, never)[0].stage, d);
    assert.ok(tend(beds, { i: -1, a: 'giess' }, T + d * DAY + 1, false));
    assert.ok(!tend(beds, { i: -1, a: 'giess' }, T + d * DAY + 1000, false), 'nasse Erde noch einmal gegossen');
  }
  assert.equal(plots(beds, T + 2.9 * DAY)[0].stage, 2);
  assert.equal(plots(beds, T + 3.1 * DAY)[0].stage, 3);
  assert.equal(plots(beds, T + 100 * DAY, never, T)[0].stage, 3);
});
test('Regen gießt mit, zählt aber nicht doppelt', () => {
  const beds = sown();
  assert.equal(growth(beds[0], T + 3 * DAY, () => true, T), 1);
  tend(beds, { i: 0, a: 'giess' }, T, false);
  const half = growth(beds[0], T + 1.5 * DAY, () => true, T);
  assert.ok(Math.abs(half - 0.5) < 1e-9, `${half}`);
  const mixed = growth(beds[0], T + 2 * DAY, (ms) => ms > T + DAY, T); // erst gegossen, dann Regen
  assert.ok(Math.abs(mixed - 2 / 3) < 1e-9, `${mixed}`);
  assert.equal(growth(beds[0], T + 2 * DAY, never, T), growth(beds[0], T + 2 * DAY));
});
test('Pflanzen und ernten darf nur der Besitzer, Unsinn fällt weg', () => {
  const beds = sown('carrot');
  for (const deed of [{ i: 1, a: 'saat', k: 'tulip' }, { i: 0, a: 'ernte' }]) assert.ok(!tend(beds, deed, T, false));
  for (const deed of [{ i: 0, a: 'saat', k: 'tulip' }, { i: 1, a: 'ernte' }, { i: 6, a: 'saat', k: 'tulip' }, { i: '1', a: 'saat', k: 'tulip' }, { i: 1, a: 'saat', k: 'toString' }, { i: 1, a: 'saat', k: ['tulip'] }, {}]) assert.ok(!tend(beds, deed, T, true), JSON.stringify(deed));
  const full = cleanBeds();
  for (let i = 0; i < PLOTS; i++) assert.ok(tend(full, { i: -1, a: 'saat', k: 'cabbage' }, T, true) && full[i]);
  assert.ok(!tend(full, { i: -1, a: 'saat', k: 'cabbage' }, T, true), 'mehr als Beete da sind');
  assert.ok(!tend(cleanBeds(), { i: -1, a: 'saat', k: 'cabbage' }, T, false));
  assert.ok(tend(beds, { i: 0, a: 'ernte' }, T, true)); assert.equal(beds[0], null);
  assert.deepEqual(cleanBeds([{ k: 'nix', p: 1, w: [] }, { k: 'tulip', p: 'x', w: [] }, 5, { k: 'tulip', p: 1 }]), Array(PLOTS).fill(null));
  assert.equal(cleanBeds([{ k: 'tulip', p: 1, w: Array(500).fill(3) }])[0].w.length, 8);
});
test('Der Garten bleibt beim Haus und zieht mit um', () => {
  const homes = Array(HOMES).fill(null), who = { own: 'a'.repeat(32), name: 'Ada', items: [] };
  claim(homes, { ...who, n: 0 }, T);
  tend(homes[0].beds, { i: 2, a: 'saat', k: 'pumpkin' }, T, true);
  claim(homes, { ...who, n: 0 }, T); assert.equal(homes[0].beds[2].k, 'pumpkin');
  claim(homes, { ...who, n: 3 }, T); assert.equal(homes[3].beds[2].k, 'pumpkin'); assert.equal(homes[0], null);
  assert.equal(cleanHome({ seed: 5, n: 1, items: [], beds: homes[3].beds }).beds[2].k, 'pumpkin');
  assert.deepEqual(cleanHome({ seed: 5, n: 1, items: [] }).beds, Array(PLOTS).fill(null), 'Haus von früher');
});
test('Kärtchen', () => {
  const beds = sown(), house = { owned: 'Ada', yours: false };
  assert.deepEqual(aboutGarden({ house, plots: plots(beds, T) }), { title: 'Garten von Ada', sub: '', lines: ['Tulpen: gerade gepflanzt, trocken'] });
  assert.equal(aboutGarden({ house: { owned: null }, plots: [] }).title, 'Beete');
  assert.equal(Object.keys(PLANTS).length, 7);
});
