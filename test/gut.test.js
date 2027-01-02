// Das Gut: Regeln der Zellen, Lage auf der Insel, Fahrverhalten.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { atHeap, atSilo, atTank, BALE, BALES, BARREL, bayAt, berth, CART, CARTFUL, cellAt, CELLS, chore, COATS, crop, FED, full, HOED, PRESS, PRICE, rack, REACH, SILO, SPREADER, STRAW, toolNear, weedy, WET, cellUnder, cleanGut, COLS, COMBINE, CROPS, D, found, growth, load, MACHINES, packGut, ROWS, SOWN, spot, stage, STUBBLE, TANKFUL, TILLED, TOOLS, TRACTOR, under, W, warm, work, yard } from '../src/estate.js';
import { chase, jam, nextLane, outline, roll, row, touch } from '../src/drive.js';
import { cleanAct } from '../src/protocol.js';
import { rng } from '../src/noise.js';
import { island, of, seeds } from './hilfe.js';

const NOW = 1.8e12, DAY = 48 * 20000, PLOUGH = 1, DRILL = 2, HOE = 3, FIELD = COLS * ROWS;
const count = (gut, s) => gut.cells.reduce((n, c) => n + (c === s), 0);

test('Zellen und Stellen passen zusammen', () => {
  for (let i = 0; i < CELLS; i++) assert.equal(cellUnder(...cellAt(i)), i);
  for (const p of [[-19.5, 0], [-6.5, 0], [0, -7], [0, 12], [19.5, 3]]) assert.equal(cellUnder(...p), -1);
});

test('Frisches Gut: eins reif, eins wächst, eins Stoppeln, zu jeder Jahreszeit', () => {
  for (let d = 0; d < 16; d++) {
    const now = NOW + d * 24 * 20000, gut = found(now, NOW);
    assert.equal(stage(growth(gut, 0, now, NOW)), 3);
    assert.ok([1, 2].includes(stage(growth(gut, FIELD, now, NOW))));
    assert.equal(gut.cells[2 * FIELD], STUBBLE);
  }
});

test('Jedes Gerät in jedem Zustand', () => {
  const states = { stoppeln: [STUBBLE, 0], gepflügt: [TILLED, 0], gesät: [SOWN, NOW], halb: [SOWN + 1, NOW - DAY / 2], reif: [SOWN + 2, NOW - DAY * 2] };
  const may = { plough: ['stoppeln'], drill: ['gepflügt'], reap: ['reif'] };
  for (const [name, [s, t]] of Object.entries(states)) for (const [n, tool, k] of [[TRACTOR, PLOUGH, 'plough'], [TRACTOR, DRILL, 'drill'], [COMBINE, 0, 'reap'], [TRACTOR, 0, '']]) {
    const gut = found(NOW); gut.cells[5] = s; gut.sown[5] = t; gut.machines[TRACTOR].tool = tool;
    const ok = !!may[k]?.includes(name);
    assert.deepEqual(work(gut, n, [5], 3, NOW), ok ? [5] : [], `${k || 'ohne Gerät'} auf ${name}`);
    assert.equal(gut.cells[5], !ok ? s : k === 'plough' ? TILLED : k === 'drill' ? SOWN + 3 : STUBBLE);
  }
});

test('Der ganze Kreislauf einer Zelle', () => {
  const gut = found(NOW), m = gut.machines[TRACTOR];
  gut.cells.fill(STUBBLE); m.tool = PLOUGH;
  assert.equal(work(gut, TRACTOR, [7, 7, 8], 0, NOW).length, 2);
  m.tool = DRILL; work(gut, TRACTOR, [7], 1, NOW);
  assert.equal(stage(growth(gut, 7, NOW)), 0);
  assert.equal(work(gut, COMBINE, [7], 0, NOW + DAY * 0.99).length, 0);
  assert.equal(work(gut, COMBINE, [7], 0, NOW + DAY).length, 1);
  assert.deepEqual(gut.machines[COMBINE].tank, [0, crop({ ...gut, cells: [SOWN + 1], sown: [NOW], care: [0] }, 0, NOW + DAY), 0, 0].map((v, k) => (k === 1 ? gut.machines[COMBINE].tank[1] : v))); assert.ok([1, 2].includes(gut.machines[COMBINE].tank[1]));
  assert.equal(gut.care[7], STRAW);
});

test('Im Winter ruht es, sonst geht es immer weiter', () => {
  let last = -1, still = 0;
  for (let h = -300; h < 500; h++) {
    const now = NOW + h * 20000, w = warm(now, NOW), at = (((h + 12) % 192) + 192) % 192;
    if (h > -300) { if (at > 96 && at <= 144) { assert.ok(Math.abs(w - last) < 1e-6, `Stunde ${at}`); still++; } else assert.ok(Math.abs(w - last - 1) < 1e-6, `Stunde ${at}`); }
    last = w;
  }
  assert.ok(still > 90);
});

test('Korntank und Silo', () => {
  const gut = found(NOW), m = gut.machines[COMBINE], all = Array.from({ length: CELLS }, (_, i) => i);
  gut.cells.fill(SOWN); gut.sown.fill(0); gut.care.fill(HOED);
  const cut = work(gut, COMBINE, all, 0, NOW).length;
  assert.ok(load(m) <= TANKFUL && load(m) > TANKFUL - 4, 'voll ist voll'); assert.equal(load(m), cut * 2); assert.ok(full(gut, COMBINE));
  const had = load(m); assert.equal(work(gut, COMBINE, all, 0, NOW).length, 0);
  assert.equal(yard(gut, COMBINE, { a: 'laden' }, 0, 0), false, 'nicht mitten im Feld');
  assert.equal(yard(gut, TRACTOR, { a: 'laden' }, 8, -9), false);
  assert.equal(yard(gut, COMBINE, { a: 'laden' }, 8, -9), true);
  assert.equal(gut.silo[0], had); assert.equal(load(m), 0); assert.equal(gut.coins, Math.round(had / 20));
  assert.equal(yard(gut, COMBINE, { a: 'laden' }, 8, -9), false, 'leer');
});

const AT = { x: 36, y: 49 }, place = { at: AT, mills: [[80, 20]], now: NOW };
test('Pflege: wässern spart Zeit, Mist bringt mehr, Unkraut kostet etwas', () => {
  const gut = found(NOW), m = gut.machines[TRACTOR], go = (tool, i, now = NOW, seed = 0) => { m.tool = tool; return work(gut, TRACTOR, [i], seed, now).length; };
  gut.cells.fill(STUBBLE); gut.care.fill(0); go(PLOUGH, 0); go(PLOUGH, 1);
  assert.equal(go(SPREADER, 0), 0, 'leerer Streuer'); m.fill[SPREADER] = 1; assert.equal(go(SPREADER, 0), 1); assert.equal(go(SPREADER, 1), 0, 'wieder leer');
  go(DRILL, 0); go(DRILL, 1); assert.equal(gut.care[0], FED);
  m.fill[BARREL] = 5; assert.equal(go(BARREL, 0), 1); assert.equal(go(BARREL, 0), 0, 'nur einmal'); assert.equal(m.fill[BARREL], 4); assert.equal(go(BARREL, 2), 0, 'auf Stoppeln');
  assert.ok(growth(gut, 0, NOW + DAY * 0.76) === 1 && growth(gut, 1, NOW + DAY * 0.76) < 1);
  for (let i = 0; i < CELLS; i++) { gut.cells[i] = SOWN; gut.sown[i] = NOW; gut.care[i] = i % 2 ? FED | HOED : 0; }
  const full2 = NOW + DAY, yields = Array.from({ length: CELLS }, (_, i) => crop(gut, i, full2));
  assert.ok(yields.every((v, i) => (i % 2 ? v === 3 : v === (weedy(gut, i, full2) ? 1 : 2)))); assert.ok(yields.includes(1));
  const mown = cleanGut(packGut(gut)); for (let i = 0; i < CELLS; i++) assert.equal(weedy(mown, i, full2), weedy(gut, i, full2), 'überall dasselbe Unkraut');
  for (const k of [0, 1, 2, 3]) { const g = found(NOW); g.cells.fill(SOWN + k); g.sown.fill(0); work(g, COMBINE, [4], 0, NOW); assert.equal(!!(g.care[4] & STRAW), k < 2, CROPS[k].name); }
});
test('Ballen: pressen, aufladen, abladen', () => {
  const gut = found(NOW), m = gut.machines[TRACTOR], list = Array.from({ length: FIELD }, (_, i) => 2 * FIELD + i);
  m.tool = PRESS; assert.equal(work(gut, TRACTOR, list, 0, NOW).length, FIELD); assert.equal(gut.bales.length, FIELD / BALE); assert.equal(work(gut, TRACTOR, list, 0, NOW).length, 0);
  m.tool = CART;
  const take = (w, p = cellAt(w)) => yard(gut, TRACTOR, { a: 'ballen', w }, ...p, place), first = gut.bales[0];
  assert.ok(!take(first, [0, 0]), 'zu weit'); assert.ok(!take(1), 'dort liegt keiner'); assert.ok(take(first)); assert.ok(!take(first), 'nur einmal');
  while (gut.bales.length && take(gut.bales[0])); assert.equal(m.fill[CART], TOOLS[CART].hold, 'acht passen drauf'); assert.ok(gut.bales.length);
  assert.ok(yard(gut, TRACTOR, { a: 'laden' }, 8, -9, place)); assert.equal(gut.hay, 8); assert.equal(gut.coins, 16); assert.equal(m.fill[CART], 0);
  gut.bales = Array.from({ length: BALES }, (_, i) => i); gut.care.fill(STRAW); gut.cells.fill(STUBBLE); m.tool = PRESS; work(gut, TRACTOR, list, 0, NOW); assert.equal(gut.bales.length, BALES);
});
test('Füllen, umladen, mahlen', () => {
  const gut = found(NOW), m = gut.machines[TRACTOR], q = gut.machines[COMBINE], act = (a, x, y) => yard(gut, TRACTOR, { a }, x, y, place);
  for (const [tool, here, near] of [[BARREL, [13, -9], atTank], [SPREADER, [17, -9], atHeap]]) { m.tool = tool; assert.ok(near(...here)); assert.ok(!act('fuellen', 0, 0)); assert.ok(act('fuellen', ...here)); assert.equal(m.fill[tool], 240); assert.ok(!act('fuellen', ...here), 'schon voll'); }
  m.tool = CART; Object.assign(q, { x: AT.x, y: AT.y, tank: [300, 0, 40, 0] });
  assert.ok(!act('umladen', 9, 0), 'zu weit'); assert.ok(act('umladen', 2.5, 0)); assert.deepEqual(m.tank, [300, 0, 40, 0]); assert.equal(load(q), 0);
  q.tank = [480, 0, 0, 0]; act('umladen', 2.5, 0); q.tank = [480, 0, 0, 0]; act('umladen', 2.5, 0); assert.equal(load(m), CARTFUL); assert.equal(load(q) + load(m), 340 + 960, 'nichts geht verloren');
  assert.ok(!act('mehl', 0, 0)); assert.ok(act('mehl', 80 - AT.x + 2, 20 - AT.y)); assert.ok(gut.flour > NOW); assert.equal(m.tank[0], 0); const coins = gut.coins; assert.ok(coins > 50);
  act('laden', 8, -9); const paid = gut.coins; gut.silo[0] = 500;
  for (let i = 0; i < 20; i++) { assert.ok(act('holen', 8, -9)); assert.ok(act('laden', 8, -9)); } assert.equal(gut.coins, paid, 'hin und her bringt keine Taler'); assert.equal(gut.silo[0], 500);
  for (const a of ['umladen', 'mehl', 'fuellen', 'holen', 'laden', 'quatsch', undefined, null, {}]) { m.tool = PLOUGH; assert.equal(act(a, 8, -9), false); }
  for (let y = -14; y < 14; y += 0.5) for (let x = -20; x < 20; x += 0.5) for (const tool of [0, 1, BARREL, CART]) { m.tool = tool; chore(gut, TRACTOR, x, y, { at: AT }); } // ohne Mühlen
});
test('Lack und Schmuck: einmal zahlen, dann gehört es allen', () => {
  const gut = found(NOW), put = (n, w) => yard(gut, n, { a: 'putz', w }, 0, 0, place);
  assert.ok(!put(0, 3), 'keine Taler'); assert.ok(put(0, 1), 'die Farben der Maschinen sind frei'); gut.coins = PRICE * 2;
  assert.ok(put(0, 3)); assert.equal(gut.coins, PRICE); assert.ok(put(1, 3)); assert.equal(gut.coins, PRICE); assert.ok(!put(1, 3)); assert.ok(put(0, 12)); assert.equal(gut.coins, 0); assert.ok(put(0, 10)); assert.ok(put(0, 12)); assert.ok(!put(0, 13));
  for (const w of [6, 14, -1, 1.5, '3', null, undefined, NaN]) assert.ok(!put(0, w));
  assert.equal(COATS.length, 6);
});
test('Jedes Gerät hat einen eigenen Platz', () => {
  for (let i = 1; i < TOOLS.length; i++) { const [x] = rack(i); assert.equal(toolNear(x, -8.8), i, TOOLS[i].name); const gut = found(NOW); assert.ok(yard(gut, TRACTOR, { a: 'kuppeln', w: i }, x, -8.8, place)); }
});
test('Kuppeln nur vor dem richtigen Abteil', () => {
  const gut = found(NOW), at = (t) => [bayAt(TOOLS[t].bay), -8.8];
  assert.equal(yard(gut, TRACTOR, { a: 'kuppeln', w: PLOUGH }, ...at(DRILL)), false);
  assert.equal(yard(gut, TRACTOR, { a: 'kuppeln', w: PLOUGH }, 0, 3), false);
  assert.equal(yard(gut, COMBINE, { a: 'kuppeln', w: PLOUGH }, ...at(PLOUGH)), false);
  assert.equal(yard(gut, TRACTOR, { a: 'kuppeln', w: PLOUGH }, ...at(PLOUGH)), true);
  assert.equal(yard(gut, TRACTOR, { a: 'kuppeln', w: 0 }, ...at(DRILL)), false, 'abstellen nur am eigenen Platz');
  assert.equal(yard(gut, TRACTOR, { a: 'kuppeln', w: DRILL }, ...at(DRILL)), true, 'tauschen geht');
  assert.equal(yard(gut, TRACTOR, { a: 'kuppeln', w: 0 }, ...at(DRILL)), true);
  for (const w of [99, -1, 'x', undefined, null]) assert.equal(yard(gut, TRACTOR, { a: 'kuppeln', w }, ...at(PLOUGH)), false);
});

test('Speichern, Laden und Kaputtes', () => {
  const gut = found(NOW), r = rng(3);
  for (let i = 0; i < CELLS; i++) { gut.cells[i] = Math.floor(r() * (SOWN + CROPS.length)); gut.sown[i] = gut.cells[i] < SOWN ? 0 : NOW - Math.floor(r() * 900) * 1000; gut.care[i] = Math.floor(r() * 16); }
  Object.assign(gut, { bales: [3, 99, 400], hay: 7, coins: 55, flour: NOW, owned: [0, 1, 10, 4, 12] });
  Object.assign(gut.machines[0], { x: 3, y: -4, a: 1, tool: 2 });
  const back = cleanGut(JSON.parse(JSON.stringify(packGut(gut))));
  assert.deepEqual(back, gut);
  const fresh = packGut(found(NOW));
  const older = { ...JSON.parse(JSON.stringify(fresh)), cells: fresh.cells.map((q) => q.slice(0, 3)) }; for (const k of ['bales', 'hay', 'coins', 'owned', 'flour']) delete older[k]; older.machines.forEach((m) => { delete m.fill; delete m.coat; delete m.deck; });
  const kept = cleanGut(older); assert.ok(kept, 'Stände von vor der Pflege gelten weiter'); assert.deepEqual(kept.cells, found(NOW).cells); assert.deepEqual(kept.machines.map((m) => m.coat), [0, 1]);
  assert.ok(JSON.stringify(fresh).length < 900, 'ein geordnetes Gut bleibt klein');
  for (const bad of [null, 5, {}, { cells: 'x' }, { cells: [] }, { cells: [[CELLS - 1, 0, 0]] }, { cells: [[CELLS + 1, 0, 0]] }, { cells: [[CELLS, 99, 0]] }, { cells: [[CELLS, 0.5, 0]] }, { cells: [[CELLS, 0, null]] }, { cells: [[CELLS, 0, 0, 16]] }, { cells: [[CELLS, 0, 0, -1]] }, { cells: [[0, 0, 0], [CELLS, 0, 0]] }]) assert.equal(cleanGut(bad), null, JSON.stringify(bad));
  const odd = cleanGut({ ...fresh, silo: [-5, 'x'], machines: [{ x: 'a', y: 2, tool: 77, tank: [1e9] }, { x: 1, y: 2, a: 0, tool: 2 }] });
  assert.deepEqual(odd.silo, [0, 0, 0, 0]); assert.equal(odd.machines[0].x, null); assert.equal(odd.machines[0].tool, 0); assert.equal(odd.machines[1].tool, 0); assert.equal(load(odd.machines[0]), 0);
});

test('Plätze auf Maschinen', () => {
  assert.deepEqual(cleanAct({ m: 0, p: 1 }, 0, 0), { m: 0, p: 1 });
  for (const act of [{ m: 9, p: 0 }, { m: -1, p: 0 }, { m: 0, p: 2 }, { m: 0 }, { m: 0, p: 'x' }]) assert.equal(cleanAct(act, 0, 0), null);
});

/** Fährt Bahnen, bis es nichts mehr gibt, und liefert [Aufrufe, Sekunden, schlimmste Berührung]. */
function till(gut, m, at, map, now, crop = 0) {
  let calls = 0, t = 0, worst = 0;
  for (; calls < 80; calls++) {
    const r = row(gut, m, at, () => now, undefined, (to) => map.haul([m.x, m.y], to, MACHINES[m.n].need));
    if (!r.lane) break;
    for (let k = 0; ; k++) {
      assert.ok(k < 3000, `hängt in Bahn ${JSON.stringify(r.lane)} bei ${(m.x - at.x).toFixed(1)}, ${(m.y - at.y).toFixed(1)}`);
      const want = r.step();
      if (!want) break;
      roll(m, want, 1 / 30, touch(gut, m, at, now).top, map, []);
      worst = Math.max(worst, jam(m.n, m.x, m.y, m.a, map));
      work(gut, m.n, touch(gut, m, at, now).cells, crop, now); t += 1 / 30;
      if (m.n === TRACTOR) gut.machines[TRACTOR].fill[BARREL] = gut.machines[TRACTOR].fill[SPREADER] = 240;
      if (load(gut.machines[COMBINE]) > 400) gut.machines[COMBINE].tank.fill(0);
    }
  }
  return [calls, t, worst];
}

for (const seed of seeds(8)) test(`Gut auf Insel ${seed}`, () => {
  const { objects, land, gate, gut: at, map } = island(seed);
  assert.ok(at, 'kein Platz gefunden');
  const inside = (o, m = 0) => Math.abs(o.x - at.x) < W / 2 + m && Math.abs(o.y - at.y) < D / 2 + m;
  // Frei, eben und trocken
  const own = ['grass', 'field', 'bay', 'gravel', 'silo', 'tank', 'dung', 'crops', 'machine', 'estate', 'bales', 'rack'];
  assert.deepEqual(objects.filter((o) => inside(o) && !own.includes(o.kind) && !['villager', 'wild', 'pet', 'boat', 'gulls'].includes(o.kind)).map((o) => o.kind), []);
  for (const h of of(objects, 'house')) assert.ok(Math.abs(h.x - at.x) > (h.w + W) / 2 - 0.01 || Math.abs(h.y - at.y) > (h.d + D) / 2 - 0.01, `${h.type} steht auf dem Gut`);
  for (let y = -D / 2; y <= D / 2; y++) for (let x = -W / 2; x <= W / 2; x++) {
    assert.ok(Math.abs(land.height(at.x + x, at.y + y)) < 0.02 && land.water(at.x + x, at.y + y) > 1, 'uneben oder nass');
    if (Math.abs(x) < W / 2 - 1 && y < D / 2 - 1 && y > -D / 2 + 1) assert.ok(land.path(at.x + x, at.y + y) > 0, `Weg über das Gut bei ${x}, ${y}`);
  }
  // Zu Fuß und auf dem Wegenetz erreichbar
  const front = [at.x - 14, at.y - 8.8];
  assert.ok(map.find(gate, front).length, 'Hof nicht erreichbar');
  const way = land.route(at.gate.door, gate);
  assert.ok(way?.length, 'kein Anschluss ans Wegenetz');
  // Jede Maschine steht frei, kommt heraus und überall hin, wo etwas zu tun ist
  MACHINES.forEach((spec, n) => {
    const s = spot({ x: null }, n, at);
    assert.equal(jam(n, s.x, s.y, s.a, map), 0, `${spec.name} klemmt in der Halle`);
    for (const to of [[bayAt(2), -8.5], [8, -9], [-13, 13.3], [13, 13.3]]) {
      const end = map.haul([s.x, s.y], [at.x + to[0], at.y + to[1]], spec.need).at(-1);
      assert.ok(end && Math.hypot(end[0] - at.x - to[0], end[1] - at.y - to[1]) < 1, `${spec.name} kommt nicht nach ${to}`);
    }
  });
});

test('Bahn fahren erwischt jede Zelle', () => {
  for (const seed of seeds(3)) {
    const { gut: at, map } = island(seed), gut = found(NOW);
    gut.cells.fill(SOWN); gut.sown.fill(0);
    const c = { n: COMBINE, ...spot(gut.machines[COMBINE], COMBINE, at), v: 0 };
    const [calls, , worst] = till(gut, c, at, map, NOW);
    assert.equal(count(gut, STUBBLE), CELLS); assert.ok(calls <= 14, `${calls} Bahnen`); assert.ok(worst < 1e-6, 'irgendwo angeeckt');
    const t = { n: TRACTOR, ...spot(gut.machines[TRACTOR], TRACTOR, at), v: 0 };
    gut.machines[TRACTOR].tool = PLOUGH; till(gut, t, at, map, NOW); assert.equal(count(gut, TILLED), CELLS);
    const m = gut.machines[TRACTOR], all = (bit) => gut.care.every((c) => c & bit);
    m.tool = SPREADER; till(gut, t, at, map, NOW); assert.ok(all(FED), 'gedüngt');
    m.tool = DRILL; till(gut, t, at, map, NOW, 0); assert.equal(count(gut, SOWN), CELLS); assert.ok(all(FED), 'Mist bleibt beim Säen');
    m.tool = BARREL; till(gut, t, at, map, NOW); assert.ok(all(WET), 'gewässert');
    const later = NOW + DAY / 2, weeds = gut.cells.reduce((k, _, i) => k + weedy(gut, i, later), 0); assert.ok(weeds > 100 && weeds < 260, `${weeds} mal Unkraut`);
    m.tool = HOE; till(gut, t, at, map, later); assert.equal(gut.cells.reduce((k, _, i) => k + weedy(gut, i, later), 0), 0);
    till(gut, c, at, map, NOW + DAY); assert.equal(count(gut, STUBBLE), CELLS); assert.ok(all(STRAW));
    m.tool = PRESS; till(gut, t, at, map, NOW + DAY); assert.ok(!gut.care.some((v) => v & STRAW)); assert.equal(gut.bales.length, CELLS / BALE);
  }
});
test('Auch halb fertige Felder werden fertig, egal wo man anfängt', () => {
  const { gut: at, map } = island(4242), r = rng(11);
  for (let k = 0; k < 6; k++) {
    const gut = found(NOW), n = k % 2;
    gut.machines[TRACTOR].tool = PLOUGH;
    for (let i = 0; i < CELLS; i++) { gut.cells[i] = n === COMBINE ? SOWN : STUBBLE; gut.sown[i] = 0; if (r() < 0.6) gut.cells[i] = TILLED; }
    const m = { n, x: at.x + r() * 30 - 15, y: at.y + r() * 14 - 4, a: r() * 6.28, v: 0 };
    till(gut, m, at, map, NOW);
    assert.equal(count(gut, n === COMBINE ? SOWN : STUBBLE), 0);
  }
});

for (const seed of seeds(4)) test(`Zur Mühle und zurück auf Insel ${seed}`, () => {
  const { gut: at, map, objects } = island(seed), need = MACHINES[TRACTOR].need, other = outline(COMBINE, spot({ x: null }, COMBINE, at)), from = spot({ x: null }, TRACTOR, at);
  let served = 0;
  for (const mill of objects.filter((o) => o.type === 'mill')) {
    const m = { n: TRACTOR, ...from, v: 0, tries: 0 };
    const trip = (to) => {
      const route = (goal) => map.haul([m.x, m.y], goal, need, other), path = route(to);
      if (!path.length) return Infinity;
      for (let i = 0; i < 4500; i++) {
        const want = chase(m, path, () => route(path.at(-1)));
        if (!want) break;
        roll(m, want, 1 / 30, MACHINES[TRACTOR].top, map, other);
        assert.ok(jam(TRACTOR, m.x, m.y, m.a, map, other) < 1e-6, 'irgendwo angeeckt');
        assert.ok(!(m.stuck > 1.6) && !(m.tries > 6), `bleibt hängen bei ${(m.x - at.x).toFixed(1)}, ${(m.y - at.y).toFixed(1)}`);
      }
      return Math.hypot(to[0] - m.x, to[1] - m.y);
    };
    if (trip(mill.door) > REACH) continue; // liegt jenseits des Flusses
    const gut = found(NOW); gut.machines[TRACTOR].tool = CART; gut.machines[TRACTOR].tank = [100, 0, 0, 0];
    assert.equal(chore(gut, TRACTOR, m.x - at.x, m.y - at.y, { at, mills: at.mills })?.a, 'mehl');
    assert.ok(trip([at.x + SILO.x, at.y - 8.9]) < 1, 'kommt nicht heim'); served++;
  }
  assert.ok(served > 0, 'keine Mühle zu erreichen');
});
for (const seed of seeds(5)) test(`Zufallsfahrt auf Insel ${seed}`, () => {
  const { gut: at, map } = island(seed), r = rng(seed + 1);
  for (let k = 0; k < 4; k++) {
    const n = k % 2, other = outline(1 - n, spot({ x: null }, 1 - n, at)), m = { n, ...spot({ x: null }, n, at), v: 0 }, seen = new Set();
    let dir = [0, 1], idle = 0;
    for (let i = 0; i < 9000; i++) {
      if (i === 90 || (i > 90 && r() < 0.012)) { const a = r() * 6.283; dir = [Math.cos(a), Math.sin(a)]; }
      const was = [m.x, m.y];
      roll(m, r() < 0.02 ? null : { dir, pace: 1 }, 1 / 30, MACHINES[n].top, map, other);
      assert.ok(jam(n, m.x, m.y, m.a, map, other) < 1e-6, `${MACHINES[n].name} steckt in etwas bei ${m.x.toFixed(1)}, ${m.y.toFixed(1)}`);
      assert.ok(Math.hypot(m.x - was[0], m.y - was[1]) < MACHINES[n].top / 30 + 1e-6, 'zu schnell');
      assert.ok(map.free(m.x, m.y), 'der Server würde diese Stelle ablehnen');
      seen.add(`${Math.round(m.x)},${Math.round(m.y)}`);
    }
    assert.ok(seen.size > 60, `${MACHINES[n].name} kam kaum vom Fleck: ${seen.size}`);
    // Nie gefangen: In irgendeine Richtung geht es immer weiter
    let far = 0;
    for (let j = 0; j < 8; j++) { const q = { ...m, trail: [...m.trail], v: 0 }, a = j * Math.PI / 4; for (let i = 0; i < 300; i++) { roll(q, { dir: [Math.cos(a), Math.sin(a)], pace: 1 }, 1 / 30, MACHINES[n].top, map, other); far = Math.max(far, Math.hypot(q.x - m.x, q.y - m.y)); } }
    assert.ok(far > 2, `${MACHINES[n].name} steckt fest bei ${m.x.toFixed(1)}, ${m.y.toFixed(1)}`);
    // Und von überall geht es zurück zum Hof
    const home = map.haul([m.x, m.y], [at.x - 10, at.y - 8.5], MACHINES[n].need);
    assert.ok(home.length, 'kein Weg zurück');
  }
});

test('Zu Fuß: Maschinen sind im Weg, aber niemand bleibt darin stecken', () => {
  const { gut: at, map } = island(4242), s = { x: at.x, y: at.y + 2 };
  const o = { ...s, covers: (x, y) => Math.hypot(x - s.x, y - s.y) < 1 };
  assert.ok(map.free(s.x, s.y));
  map.park([o], 3);
  assert.ok(!map.free(s.x, s.y)); assert.ok(map.pass(s.x, s.y, s.x + 0.1, s.y), 'kommt nicht heraus');
  const way = map.find([s.x - 3, s.y], [s.x + 3, s.y]);
  assert.ok(way.length > 1, 'läuft hindurch'); assert.ok(map.find([s.x, s.y], [s.x + 4, s.y]).length);
  assert.ok(Math.hypot(...map.nearest(s.x, s.y).map((v, i) => v - [s.x, s.y][i])) > 0.8);
  map.park([], 3); assert.ok(map.free(s.x, s.y));
});
test('Gerät greift nur unter sich', () => {
  const list = under(-13.5, 2, 0, 1, { width: 3, off: 1.75 });
  assert.equal(list.length, 3);
  for (const i of list) { const [x, y] = cellAt(i); assert.ok(Math.abs(x + 13.5) < 1.5 && Math.abs(y - 3.75) < 0.6); }
  assert.equal(under(0, -12, 0, 1, { width: 3, off: 1.75 }).length, 0);
  assert.ok(atSilo(8, -9)); assert.ok(berth(0).every(Number.isFinite)); assert.equal(nextLane(found(NOW), { n: TRACTOR, x: 0, y: 0, a: 0 }, NOW), null, 'ohne Gerät keine Bahn');
});
