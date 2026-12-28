// Spuren im Schnee.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { island } from './hilfe.js';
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
