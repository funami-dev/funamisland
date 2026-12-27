// Die Welt ist eine Liste von Funktionsaufrufen.
// x wächst nach Osten, y nach Süden, eine Einheit ist eine Kachel, (0, 0) ist die Mitte.
import { grass } from './objects/grass.js';
import { tree } from './objects/tree.js';
import { house } from './objects/house.js';

export const world = [
  grass({ w: 12, d: 12, seed: 4 }),
  tree({ x: -3.3, y: -0.6, size: 1.1, seed: 11 }),
  house({ x: 2.1, y: -1.5, w: 4.2, d: 3.2, floors: 2, roof: 'tile', front: 'south', seed: 3 }),
];
