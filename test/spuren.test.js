// Spuren im Schnee.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { island } from './hilfe.js';
import { seasonOf } from '../src/season.js';
import { cover, tracks } from '../src/tracks.js';

const { land, map, gate, towns } = island(4242);
const still = { snow: 1, rain: 0, land, map, eye: gate };
/** Läuft vom Hafen zum Marktplatz und liefert die Zahl der Abdrücke. */
function walk(set = {}, from = gate, to = [towns[0].x, towns[0].y]) {
  const t = tracks(), o = { x: from[0], y: from[1], ride: null, ...set.figure }, way = map.find(from, map.nearest(...to));
  assert.ok(way.length);
  for (const [x, y] of way) while (Math.hypot(x - o.x, y - o.y) > 0.01) {
    const d = Math.hypot(x - o.x, y - o.y), k = Math.min(1, 0.1 / d);
    o.x += (x - o.x) * k; o.y += (y - o.y) * k;
    t.step(0.03, [o], { ...still, eye: [o.x, o.y], ...set });
  }
  return { t, o };
}

test('Spuren gibt es nur im Schnee und nur zu Fuß', () => {
  assert.ok(walk().t.count > 20);
  assert.equal(walk({ snow: 0 }).t.count, 0);
  assert.equal(walk({ figure: { ride: {} } }).t.count, 0);
  assert.equal(walk({ eye: [9999, 9999] }).t.count, 0, 'weit weg vom Bild');
});
test('Springen hinterlässt keine Spur, Tauwetter löscht alle', () => {
  const { t, o } = walk(), n = t.count;
  o.x += 9; t.step(0.03, [o], { ...still, eye: [o.x, o.y] });
  assert.equal(t.count, n);
  t.step(0.03, [o], { ...still, snow: 0 });
  assert.equal(t.count, 0);
});
test('Abdrücke werden flacher und verschwinden, bei Schneefall schneller', () => {
  const shown = (t) => { let n = 0; t.draw({ sun: [0, 0, 1], w: 1e6, h: 1e6, project(x, y) { this.px = 5e5 + x * 20; this.py = 5e5 + y * 20; this.pc = 0; }, put() { n++; } }, 1); return n; };
  for (const [rain, wait] of [[0, 160], [1, 30]]) {
    const { t } = walk();
    assert.ok(shown(t) > 0);
    t.step(wait, [], { ...still, rain });
    assert.equal(shown(t), 0);
  }
  const { t } = walk(); t.step(60, [], still); assert.ok(shown(t) > 0, 'zu früh verschwunden');
});
test('Kein Schnee auf Strand und Wasser', () => {
  assert.equal(cover(land, 9999, 0), Infinity);
  assert.ok(cover(land, towns[0].x + 6, towns[0].y) < 1.2);
});

// --- Fährten wilder Tiere ---
const { objects } = island(4242), wild = objects.filter((o) => o.kind === 'wild'), winter = seasonOf('winter');
const screen = (o) => ({ sun: [0, 0, 1], w: 4e4, h: 4e4, n: 0, sees: (q) => q === o, project(x, y) { this.px = 2e4 + (x - o.x) * 20; this.py = 2e4 + (y - o.y) * 20; this.pc = 0; }, put() { this.n++; } });
const lay = (o, t, sail, hour = 12, snow = 1) => { const g = screen(o); t.beasts(g, snow, objects, land, { sail, hour, season: winter }); return g.n; };

test('Fährten führen genau dorthin, wo das Tier gelaufen ist', () => {
  for (const type of ['wolf', 'sow', 'doe', 'squirrel']) {
    const o = wild.find((w) => w.type === type), [now] = o.walks(77, 0), start = 77 - now.ago / 20;
    o.members.forEach((_, i) => {
      const list = o.footfalls(i, now.k);
      assert.ok(list.length > 3, type);
      for (const { t, x, y } of list) { const { p } = o.at(i, start + t / 20); assert.ok(Math.hypot(p[0] - x, p[1] - y) < 0.2, `${type} ${i} nach ${t}`); }
    });
  }
});
test('Vögel hinterlassen nur Abdrücke, wo sie am Boden hüpfen', () => {
  const o = wild.find((w) => w.type === 'sparrow'), [now] = o.walks(77, 0), start = 77 - now.ago / 20, list = o.footfalls(0, now.k);
  assert.ok(list.length > 3);
  for (const { t, x, y } of list) { const { p } = o.pose(0, { sail: start + (t + 0.05) / 20, hour: 12, season: winter }); assert.ok(p[2] < 0.05 && Math.hypot(p[0] - x, p[1] - y) < 0.1); }
});
test('Fährten liegen schon da, wenn man hinkommt, aber nur im Schnee', () => {
  const pack = wild.find((o) => o.type === 'wolf');
  for (let sail = 0; sail < 300; sail += 23) assert.ok(lay(pack, tracks(), sail) > 30, `keine Fährte um ${sail}`);
  assert.equal(lay(pack, tracks(), 50, 12, 0), 0);
  assert.equal(lay(wild.find((o) => o.type === 'hedgehog'), tracks(), 50, 0.5), 0, 'Igel schlafen im Winter');
  const t = tracks(), later = 50 + 3; // 60 Sekunden sind drei Stunden
  for (let k = 0; k < 300; k++) t.step(0.2, [], { ...still, rain: 1 });
  assert.ok(lay(pack, t, later) < lay(pack, tracks(), later) / 2, 'Schneefall deckt Fährten zu');
});
test('Die Fährte lässt sich am Bild finden', () => {
  const pack = wild.find((o) => o.type === 'wolf'), t = tracks(), g = screen(pack); lay(pack, t, 50);
  const p = pack.walks(50, 360).flatMap(({ k, ago }) => pack.footfalls(0, k).filter((q) => ago - q.t > 0 && ago - q.t < 200 && cover(land, q.x, q.y) < 1))[0];
  g.project(p.x, p.y);
  assert.equal(t.find(g.px, g.py, 0).name, 'Wolf'); assert.equal(t.find(g.px, g.py, 5), null, 'verdeckt'); assert.equal(t.find(0, 0, 0), null);
});
