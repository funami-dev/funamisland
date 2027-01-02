// Das Gut: Regeln der Zellen, Lage auf der Insel, Fahrverhalten.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { atSilo, bayAt, berth, cellAt, CELLS, cellUnder, cleanGut, COLS, COMBINE, CROPS, D, found, growth, load, MACHINES, packGut, ROWS, SOWN, spot, stage, STUBBLE, TANKFUL, TILLED, TOOLS, TRACTOR, under, W, warm, work, yard } from '../src/estate.js';
import { jam, nextLane, outline, roll, row, touch } from '../src/drive.js';
import { cleanAct } from '../src/protocol.js';
import { rng } from '../src/noise.js';
import { island, of, seeds } from './hilfe.js';

const NOW = 1.8e12, DAY = 48 * 20000, PLOUGH = 1, DRILL = 2, FIELD = COLS * ROWS;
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
  assert.deepEqual(gut.machines[COMBINE].tank, [0, 1, 0, 0]);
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
  gut.cells.fill(SOWN); gut.sown.fill(0);
  assert.equal(work(gut, COMBINE, all, 0, NOW).length, TANKFUL, 'voll ist voll');
  assert.equal(work(gut, COMBINE, all, 0, NOW).length, 0);
  assert.equal(yard(gut, COMBINE, { a: 'laden' }, 0, 0), false, 'nicht mitten im Feld');
  assert.equal(yard(gut, TRACTOR, { a: 'laden' }, 8, -9), false);
  assert.equal(yard(gut, COMBINE, { a: 'laden' }, 8, -9), true);
  assert.equal(gut.silo[0], TANKFUL); assert.equal(load(m), 0);
  assert.equal(yard(gut, COMBINE, { a: 'laden' }, 8, -9), false, 'leer');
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
  for (let i = 0; i < CELLS; i++) { gut.cells[i] = Math.floor(r() * (SOWN + CROPS.length)); gut.sown[i] = gut.cells[i] < SOWN ? 0 : NOW - Math.floor(r() * 900) * 1000; }
  Object.assign(gut.machines[0], { x: 3, y: -4, a: 1, tool: 2 });
  const back = cleanGut(JSON.parse(JSON.stringify(packGut(gut))));
  assert.deepEqual(back, gut);
  const fresh = packGut(found(NOW));
  assert.ok(JSON.stringify(fresh).length < 600, 'ein geordnetes Gut bleibt klein');
  for (const bad of [null, 5, {}, { cells: 'x' }, { cells: [] }, { cells: [[CELLS - 1, 0, 0]] }, { cells: [[CELLS + 1, 0, 0]] }, { cells: [[CELLS, 99, 0]] }, { cells: [[CELLS, 0.5, 0]] }, { cells: [[CELLS, 0, null]] }, { cells: [[0, 0, 0], [CELLS, 0, 0]] }]) assert.equal(cleanGut(bad), null, JSON.stringify(bad));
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
      if (load(gut.machines[COMBINE]) > 200) gut.machines[COMBINE].tank.fill(0);
    }
  }
  return [calls, t, worst];
}

for (const seed of seeds(8)) test(`Gut auf Insel ${seed}`, () => {
  const { objects, land, gate, gut: at, map } = island(seed);
  assert.ok(at, 'kein Platz gefunden');
  const inside = (o, m = 0) => Math.abs(o.x - at.x) < W / 2 + m && Math.abs(o.y - at.y) < D / 2 + m;
  // Frei, eben und trocken
  const own = ['grass', 'field', 'bay', 'gravel', 'silo', 'tank', 'dung', 'crops', 'machine', 'estate'];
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
    gut.machines[TRACTOR].tool = DRILL; till(gut, t, at, map, NOW, 2); assert.equal(count(gut, SOWN + 2), CELLS);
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
