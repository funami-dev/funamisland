// Beziehungen, Besuche und Gespräche.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { far, island, of, seeds } from './hilfe.js';
import { seasonAt } from '../src/season.js';
import { chatter } from '../src/talk.js';
import { forecast } from '../src/weather.js';

for (const seed of seeds(4)) test(`Insel ${seed}: Freunde, Besuche, Gespräche`, () => {
  const { objects, land } = island(seed), people = of(objects, 'villager'), boats = objects.filter((o) => o.type === 'ferry');
  for (const p of people) {
    const { partner, sibling, friends, rival } = p.who;
    assert.ok(!(partner && sibling));
    for (const [q, back] of [[partner, partner?.who.partner], [sibling, sibling?.who.sibling], [rival, rival?.who.rival]]) if (q) assert.equal(back, p, 'gilt nur in eine Richtung');
    assert.ok(friends.length <= 3 && friends.every((f) => f.who.friends.includes(p) && f !== p && f.who.house !== p.who.house && f !== rival));
  }
  assert.ok(people.some((p) => p.who.partner) && people.some((p) => p.who.rival) && people.filter((p) => p.who.friends.length).length > people.length * 0.8);

  let talks = 0, visits = 0, missed = 0;
  const heard = new Map(), before = new Map();
  for (let step = 0; step < 24 * 80; step++) {
    const total = 52 + step / 80, env = { time: step / 4, hour: total % 24, day: Math.floor(total / 24), shared: true, sky: { rain: 0, storm: 0 }, wind: 0.5 };
    for (const o of boats) o.sail(total, step / 4, 0);
    for (const o of [...of(objects, 'clockwork'), ...people]) o.update(env);
    for (const p of people) {
      if (p.talk) {
        const o = p.talk.other;
        assert.equal(o.talk?.other, p); assert.ok(o !== p.who.rival, 'Rivalen reden nicht');
        assert.ok(far([p.x, p.y], [o.x, o.y]) < 2.2, 'reden über die Straße hinweg');
        if (!before.get(p) && p.id < o.id) talks++;
      }
      before.set(p, !!p.talk);
      const { of: house } = p.place;
      if (step % 40 === 0 && !p.busy && house?.type === 'house' && house !== p.who.house) { visits++; if (!people.some((q) => q.who.house === house && q.place.of === house && !q.busy)) missed++; }
    }
    const lines = chatter({ people, room: null, kind: forecast(total, seed), season: seasonAt(total), total, seed, towns: land.towns, ferry: boats.length > 0 }, total * 20);
    assert.equal(new Set(lines.map((l) => l.who)).size, lines.length, 'redet doppelt');
    for (const { who, text, key } of lines) {
      assert.ok(text.length <= 60 && !/undefined|null/.test(text), text);
      assert.ok(!heard.has(key) || heard.get(key) === `${who.id}${text}`, 'Satz wechselt mittendrin');
      heard.set(key, `${who.id}${text}`);
    }
  }
  assert.ok(talks >= 5, `nur ${talks} Gespräche unterwegs`);
  assert.ok(heard.size > 40, `nur ${heard.size} Sätze am Tag`);
  assert.ok(missed <= 1 + visits * 0.3, `${missed} von ${visits} Besuchen vor verschlossener Tür`);
});
