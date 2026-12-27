// Die Welt ist eine Liste von Funktionsaufrufen.
// x wächst nach Osten, y nach Süden, eine Einheit ist eine Kachel, (0, 0) ist die Mitte.
import { grass } from './objects/grass.js';
import { tree } from './objects/tree.js';

export const world = [
  grass({ w: 12, d: 12, seed: 4 }),
  tree({ x: -0.8, y: -0.6, size: 1.15, seed: 11 }),
];
