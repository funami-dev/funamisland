// Fische als kleine Pixelbilder, alle schauen nach links.
import { RAMP } from '../palette.js';

const e = [RAMP.bark, 0], w = [RAMP.white, 0.5];
export const FISHES = {
  herring: [['..FFFF..F', '.FFFFFFFF', 'FeFFfffFF', '.wwwwww.F'], { F: [RAMP.glass, 0.5], f: [RAMP.glass, 0.32], e, w }],
  mackerel: [['..fFfFf...F', '.FfFfFfF.FF', 'FeFFFFFFFFF', '.wwwwwww..F'], { F: [RAMP.slate, 0.5], f: [RAMP.slate, 0.16], e, w }],
  plaice: [['...FFFF....', '.FFoFFoFF.F', 'FeFFFFFFFFF', '.FoFFFoFF.F', '...FFFF....'], { F: [RAMP.umber, 0.42], o: [RAMP.tile, 0.5], e }],
  cod: [['...FF.FF...F', '.FFfFFfFFFFF', 'FeFFFfFFfFF.', '.wwwwwwFFFFF', '.w..ww..w..F'], { F: [RAMP.leaf, 0.42], f: [RAMP.leaf, 0.24], e, w }],
  lumpfish: [['...FF....', '.FFfFfF.F', 'FeFFFFFFF', 'oFFfFfFFF', '.oooooo.F', '..o..o...'], { F: [RAMP.paint, 0.5], f: [RAMP.paint, 0.28], o: [RAMP.tile, 0.5], e }],
  roach: [['..FFFF..o', '.FFFFFFFo', 'FeFFffFo.', '.wowwo.oo'], { F: [RAMP.stone, 0.56], f: [RAMP.stone, 0.4], o: [RAMP.tile, 0.46], e, w }],
  perch: [['...ooo....', '..FfFfF..o', 'FeFfFfFFoo', '.FFfFfF..o', '...o..o...'], { F: [RAMP.leaf, 0.56], f: [RAMP.leaf, 0.14], o: [RAMP.tile, 0.42], e }],
  carp: [['...FFFF....', '.FFFFFFFF.F', 'FeFfFfFfFFF', '.FFFFFFFF.F', '..fw..f....'], { F: [RAMP.umber, 0.56], f: [RAMP.umber, 0.3], e, w }],
  pike: [['.........FF...', '.FFFFFFFFFF..F', 'FeFfFfFfFfFFFF', '.wwwwwwwwFF..F'], { F: [RAMP.leaf, 0.38], f: [RAMP.leaf, 0.66], e, w }],
  eel: [['.FF.......FFF.', 'FeFFF...FFFFFF', '.wwFFFFFFFww..', '....wwwww.....'], { F: [RAMP.slate, 0.3], e, w: [RAMP.stone, 0.5] }],
  goldfish: [['..FFFF..FF', '.FFFFFFFF.', 'FeFFFFFFF.', '..ffff..FF'], { F: [RAMP.amber, 0.66], f: [RAMP.amber, 0.44], e }],
};
