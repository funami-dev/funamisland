// Kommt die Figur überall hin, ohne durch Wände oder Wasser zu gehen?
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cast, places } from '../src/objects/rest.js';
import { player } from '../src/objects/player.js';
import { far, island, LOOK, of, seeds } from './hilfe.js';

const DT = 1 / 30;
for (const seed of seeds(3)) {
  const { objects, land, gate, map } = island(seed), me = player(LOOK, map, gate);
  const run = (goal, then) => {
    me.walkTo(goal, then);
    const end = me.target;
    for (let i = 0; i < 9000 && me.target; i++) { me.step(DT); assert.ok(map.free(me.x, me.y), `steht im Hindernis bei ${me.x}, ${me.y}`); }
    if (end) assert.ok(far([me.x, me.y], end) < 0.1, 'Ziel verfehlt');
  };

  /** Zuerst prüfen: In einem abgesperrten Raum sucht map.nearest() die ganze Insel ab und braucht ewig. */
  const roomsOpen = () => { for (const o of objects) if (o.room) assert.ok(map.free(...o.room.entry), `${o.type}: Raum nicht begehbar`); };

  test(`Insel ${seed}: zu jeder Tür`, () => {
    for (const o of of(objects, 'house')) run([o.door[0] + o.out[0] * 0.8, o.door[1] + o.out[1] * 0.8]);
  });
  test(`Insel ${seed}: in jedes Haus und wieder heraus`, () => {
    roomsOpen();
    for (const o of objects) if (o.room) {
      const front = [o.door[0] + o.out[0] * 1.5, o.door[1] + o.out[1] * 1.5];
      me.put(...map.nearest(...front));
      run(o.room.entry); assert.ok(map.roomAt(me.x, me.y) === o.room, `${o.type}: nicht hineingekommen`);
      run(front); assert.ok(!map.roomAt(me.x, me.y), `${o.type}: nicht herausgekommen`);
    }
  });
  test(`Insel ${seed}: Sitzen, Liegen, Angeln`, () => {
    roomsOpen();
    const spots = places(objects), reach = spots.filter((p) => far(map.nearest(p.x, p.y), [p.x, p.y]) < 1.7);
    assert.ok(reach.length > spots.length * 0.95, `nur ${reach.length} von ${spots.length} Plätzen erreichbar`);
    reach.forEach((p, i) => {
      if (i % 6) return;
      me.put(...(p.room ? p.room.entry : map.nearest(p.x + 2, p.y + 2)));
      run(map.nearest(p.x, p.y), p);
      for (let k = 0; k < 40; k++) me.step(DT);
      assert.ok(me.pose === p, 'Platz nicht eingenommen');
    });
    const { lake } = land, shore = map.nearest(lake.x, lake.y);
    assert.ok(cast(land, map, ...shore, lake.x, lake.y), 'am See lässt sich nicht angeln');
  });
  test(`Insel ${seed}: mit den Tasten kreuz und quer`, () => {
    me.put(...map.nearest(...gate));
    for (let i = 0; i < 12000; i++) {
      if (i % 60 === 0) { const a = Math.sin(i * 7.3) * 6; me.go([Math.cos(a), Math.sin(a)]); }
      me.step(DT);
      assert.ok(map.free(me.x, me.y), 'steht im Hindernis');
    }
    me.go(null);
  });
}
