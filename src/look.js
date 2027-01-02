// Aussehen einer Spielfigur: Auswahl, Pixelbilder und Vorschau.
// Ein Aussehen ist ein kleines Objekt aus Zahlen, so lässt es sich leicht speichern und verschicken.
import { RAMP, tone } from './palette.js';

const CLOTH = [['Rot', 'tile', 0.34], ['Orange', 'timber', 0.5], ['Gelb', 'yellow', 0.38], ['Grün', 'leaf', 0.4], ['Türkis', 'sea', 0.42], ['Blau', 'glass', 0.3], ['Nachtblau', 'slate', 0.16], ['Rosa', 'blossom', 0.36], ['Weiß', 'white', 0.42], ['Braun', 'bark', 0.3]];
const HAIR = [['Schwarz', 'bark', 0.02], ['Braun', 'soil', 0.18], ['Rotbraun', 'timber', 0.28], ['Blond', 'straw', 0.4], ['Grau', 'stone', 0.4], ['Weiß', 'white', 0.4], ['Rosa', 'blossom', 0.3], ['Blau', 'glass', 0.3]];
const SKIN = [['Hell', 'skin', 0.5], ['Warm', 'skin', 0.36], ['Gebräunt', 'umber', 0.5], ['Braun', 'umber', 0.32], ['Dunkel', 'umber', 0.16]];

/** Was man einstellen kann: Auswahl mit Namen oder Farbfelder. Ab Nummer sold bekommt man es nur beim Händler (WARES in trader.js). */
export const PARTS = [
  { key: 'skin', label: 'Haut', colors: SKIN },
  { key: 'hair', label: 'Frisur', names: ['Kurz', 'Lang', 'Dutt', 'Locken', 'Zopf', 'Glatze'] },
  { key: 'hairColor', label: 'Haarfarbe', colors: HAIR },
  { key: 'hat', label: 'Kopf', names: ['Nichts', 'Strohhut', 'Mütze', 'Zylinder', 'Kopftuch', 'Blumenkranz', 'Kapitänsmütze', 'Dreispitz', 'Muschelkranz'], sold: 6 },
  { key: 'hatColor', label: 'Hutfarbe', colors: CLOTH },
  { key: 'top', label: 'Oberteil', names: ['Hemd', 'Ringelshirt', 'Weste', 'Latzhose', 'Umhang', 'Matrosenhemd'], sold: 5 },
  { key: 'topColor', label: 'Farbe oben', colors: CLOTH },
  { key: 'bottom', label: 'Unterteil', names: ['Hose', 'Kurze Hose', 'Rock'] },
  { key: 'bottomColor', label: 'Farbe unten', colors: CLOTH },
  { key: 'item', label: 'Dabei', names: ['Nichts', 'Rucksack', 'Laterne', 'Angel', 'Blumen'] },
];
const sizeOf = (p) => (p.names ?? p.colors).length;
export const NAME_MAX = 16;
export const LANTERN = 2; // Nummer der Laterne in item

export function randomLook(name = '') {
  return { name, ...Object.fromEntries(PARTS.map((p) => [p.key, Math.floor(Math.random() * (p.sold ?? sizeOf(p)))])) };
}
/** Macht aus beliebigen Daten ein gültiges Aussehen, null wenn nichts Brauchbares dabei ist. */
export function cleanLook(data) {
  if (!data || typeof data !== 'object') return null;
  const look = { name: String(data.name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) };
  for (const p of PARTS) { const v = Math.floor(data[p.key]); look[p.key] = v >= 0 && v < sizeOf(p) ? v : 0; }
  return look;
}

// --- Pixelbilder: 9 breit, Kopf in Zeile 0 bis 6, Rumpf ab 7, Beine ab 12. Von vorn blickt die Figur nach rechts. ---
const HEAD = [['..sssss..', '.sssssss.', '.sssssss.', '.sssssss.', '.ssesses.', '..ssssss.', '...ssss..'], ['..sssss..', '.sssssss.', '.sssssss.', '.sssssss.', '.sssssss.', '..sssss..', '...sss...']];
const SHORT = [['..HHHHH..', '.HHHHHHH.', '.HHHHHHH.', '.HHh.....', '.Hh......', '..h......'], ['..HHHHH..', '.HHHHHHH.', '.HHHHHHH.', '.HHHHHHH.', '.hHHHHHh.', '..hhhhh..']];
const HAIRS = [
  SHORT,
  [['..HHHHH..', '.HHHHHHH.', 'HHHHHHHH.', 'HHHh.....', 'HHh......', 'HHh......', 'HHh......', 'HHh......', 'hh.......'], ['..HHHHH..', '.HHHHHHH.', 'HHHHHHHHH', 'HHHHHHHHH', 'HHHHHHHHH', 'HHHHHHHHH', 'HHHHHHHHH', 'hHHHHHHHh', '.hhhhhhh.']],
  SHORT,
  [['.HHHHHHH.', 'HHHHHHHHH', 'HHHHHHHHH', 'HHHH.H.H.', 'HHH......', 'hHh......', '.h.......'], ['.HHHHHHH.', 'HHHHHHHHH', 'HHHHHHHHH', 'HHHHHHHHH', 'HHHHHHHHH', 'hHHHHHHHh', '.hhhhhhh.']],
  SHORT, null,
];
const HATS = [
  null,
  [-2, ['...YYY...', '..YYYYY..', '..yyyyy..', 'YYYYYYYYY']],
  [-1, ['....u....', '..UUUUU..', '.UUUUUUU.', '.uuuuuuu.']],
  [-4, ['..UUUUU..', '..UUUUU..', '..UUUUU..', '..uuuuu..', '.UUUUUUU.']],
  [0, ['..UUUUU..', '.UUUUUUU.', '.UUUUUUU.', 'UUu......', 'Uu.......', 'u........'], ['..UUUUU..', '.UUUUUUU.', '.UUUUUUU.', '.UUUUUUU.', '.uUUUUUu.', '..uuuuu..']],
  [0, ['..FgFgF..', '.gFgFgFg.']],
  [-2, ['..WWWWW..', '.WWWWWWW.', '.UUUUYUU.', '....uuuu.'], ['..WWWWW..', '.WWWWWWW.', '.UUUUUUU.']],
  [-2, ['...UUU...', 'Y.UUUUU.Y', 'YUUUUUUUY', '.YYYYYYY.']],
  [-1, ['..F.W.F..', '.WFWFWFW.']],
];
const TOPS = [
  [['..TTTTT..', '.TTTTTTT.', '.TTTTTTT.', '.sTTTTTs.', '..ttttt..']],
  [['..TTTTT..', '.WWWWWWW.', '.TTTTTTT.', '.sWWWWWs.', '..ttttt..']],
  [['..TWWWT..', '.WTTWTTW.', '.WTTWTTW.', '.sTTWTTs.', '..ttwtt..'], ['..TTTTT..', '.WTTTTTW.', '.WTTTTTW.', '.sTTTTTs.', '..ttttt..']],
  [['..TPTPT..', '.TTPPPTT.', '.TTPPPTT.', '.sPPPPPs.', '..PPPPP..'], ['..TPTPT..', '.TTPTPTT.', '.TTTPTTT.', '.sPPPPPs.', '..PPPPP..']],
  [['.TTTTTT..', 'TTTWWWWW.', 'TTTWWWWW.', 'TTtWWWWs.', 'TTtwwww..', 'TTt......', 'tt.......'], ['..TTTTT..', '.TTTTTTT.', '.TTTTTTT.', 'TTTTTTTTT', 'TTTTTTTTT', 'TTtTTTtTT', 'ttttttttt']],
  [['..TTTTT..', '.WTWWWTW.', '.WWTWTWW.', '.sWWTWWs.', '..wwwww..'], ['..TTTTT..', '.WTTTTTW.', '.WTTTTTW.', '.sWWWWWs.', '..wwwww..']],
];
// Je vier Schrittphasen
const BOTTOMS = [
  [['..PP.PP..', '..PP.PP..', '..BB.BB..'], ['..PP.PP..', '..PP.BB..', '..BB.....'], ['..PP.PP..', '..PP.PP..', '..BB.BB..'], ['..PP.PP..', '..BB.PP..', '.....BB..']],
  [['..PP.PP..', '..ss.ss..', '..BB.BB..'], ['..PP.PP..', '..ss.BB..', '..BB.....'], ['..PP.PP..', '..ss.ss..', '..BB.BB..'], ['..PP.PP..', '..BB.ss..', '.....BB..']],
  [['..PPPPP..', '.PPPPPPP.', '..BB.BB..'], ['..PPPPP..', '.PPPPPPP.', '..BB.....'], ['..PPPPP..', '.PPPPPPP.', '..BB.BB..'], ['..PPPPP..', '.PPPPPPP.', '.....BB..']],
];
// Was man in der Hand hat, von vorn und von hinten: Bild, Zeile, Spalte. eat ist der Happen vor dem Mund.
const HELD = {
  roll: [[['.NN.', 'NnNN', '.nn.'], 9, 4], [['NN', 'nN', 'nn'], 9, 0]],
  bread: [[['.NNNNN.', 'NNnNnNN', 'nnnnnnn'], 9, 2], [['NN', 'nN', 'NN', 'nn'], 8, -1]],
  cake: [[['..F..', 'WWWWW', 'nFnFn', 'NNNNN'], 9, 3], [['.F', 'WW', 'nF', 'NN'], 8, -1]],
  stick: [[['...qQ', '..qQ.', '.qQ..', 'qQ...'], 6, 6], [['...qQ', '..qQ.', '.qQ..', 'qQ...'], 6, 6]],
  throw: [[['..s', '.T.', 'T..'], 4, 7], [['..s', '.T.', 'T..'], 4, 7]],
  can: [[['.kk....', 'k..k..K', 'kKKKkKK', '.KKKKK.', '.KKKKk.'], 8, 4], [['.kk.', 'KKKK', 'KKKk'], 9, -1]],
  posy: [[['F.Y.F', '.FYF.', '.gFg.', '..g..', '..g..'], 5, 5], [['FYF', '.g.'], 7, -1]],
  bowl: [[['WNNNW', '.WWW.'], 9, 3], [['WN', '.W'], 9, 0]],
  net: [[['.QQQ.', 'QWwWQ', 'QwWwQ', 'QWwWQ', '.QQQ.', '...q.', '...Q.', '...q.', '...Q.', '...q.', '...Q.', '...q.'], -3, 6], [['.QQQ.', 'QWwWQ', 'QwWwQ', 'QWwWQ', '.QQQ.', '...q.', '...Q.', '...q.', '...Q.', '...q.', '...Q.', '...q.'], -3, 6]],
  swoop: [[['qQq....', '...QQQ.', '..QWwWQ', '..QwWwQ', '...QQQ.'], 9, 4], [['qQq....', '...QQQ.', '..QWwWQ', '..QwWwQ', '...QQQ.'], 9, 4]],
  eat: [[['NN', 'nN'], 5, 7], [null, 0, 0]],
  fruit: [[['.g', 'yy', 'yy'], 4, 7], [null, 0, 0]],
  shake: [[['TTs', 'TTs'], 7, 7], [['TTs', 'TTs'], 7, 7]],
};
const W = 13, H = 19, LEFT = 2, TOP = 4;

/** Setzt die Bilder zusammen; rows(toward, phase) liefert Zeilen für sprite(). pose: 'sit' ohne Beine, 'fish' ohne geschulterte Angel, 'sleep' nur der Kopf. */
export function figure(look) {
  const cache = new Map(), color = (list, i, d = 0) => [RAMP[list[i][1]], list[i][2] + d];
  const colors = {
    s: color(SKIN, look.skin), e: [RAMP.bark, -0.3], H: color(HAIR, look.hairColor), h: color(HAIR, look.hairColor, -0.1),
    U: color(CLOTH, look.hatColor), u: color(CLOTH, look.hatColor, -0.14), Y: [RAMP.straw, 0.42], y: [RAMP.tile, 0.26], F: [RAMP.blossom, 0.42], g: [RAMP.leaf, 0.4],
    T: color(CLOTH, look.topColor), t: color(CLOTH, look.topColor, -0.13), W: [RAMP.white, 0.44], w: [RAMP.white, 0.3], P: color(CLOTH, look.bottomColor, -0.05), B: [RAMP.bark, 0.05],
    x: color(SKIN, look.skin, -0.2), N: [RAMP.straw, 0.5], n: [RAMP.timber, 0.36], Q: [RAMP.umber, 0.62], q: [RAMP.umber, 0.36], K: [RAMP.bark, 0.4], k: [RAMP.bark, 0.22], G: [RAMP.glow, 0.85],
  };
  /** held: was sie trägt, siehe HELD. */
  function rows(toward, phase, pose = '', held = '') {
    const id = `${pose}${phase}${toward}${held}`, sit = pose === 'sit' || pose === 'stroke', sleep = pose === 'sleep';
    if (cache.has(id)) return cache.get(id);
    const grid = Array.from({ length: H }, () => Array(W).fill('.')), side = toward ? 0 : 1;
    const stamp = (list, y, x = 0) => list?.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.' && grid[y + j + TOP]?.[x + i + LEFT]) grid[y + j + TOP][x + i + LEFT] = c; }));
    const of = (pair) => pair && (pair[side] ?? pair[0]);
    if (sit) stamp(toward ? ['..PPPPPP.', '......BB.'] : ['..PPPPP..'], 12); else stamp(BOTTOMS[look.bottom][phase], 12);
    if (toward && look.item === 1) stamp(['KK', 'KK', 'Kk', 'kk'], 8, -1); // Rucksack lugt hervor
    stamp(HEAD[side], 0);
    stamp(of(TOPS[look.top]), 7);
    stamp(of(HAIRS[look.hair]), 0);
    if (look.hair === 2 && !look.hat) stamp(['.HHH', '.HHh'], -2, toward ? 0 : 2);
    if (look.hair === 4) stamp(toward ? ['HH', 'HH', 'Hh', 'Hh', 'h.'] : ['.HHH.', '.HHH.', '.hHh.', '..H..', '..h..'], toward ? 3 : 5, toward ? -1 : 2);
    const hat = !sleep && HATS[look.hat];
    if (hat) stamp(hat[side + 1] ?? hat[1], hat[0]);
    if (look.item === 1 && !toward) stamp(['.KKKKK.', 'KKKKKKK', 'KkkkkkK', 'KKKKKKK', '.kkkkk.'], 7, 1);
    if (look.item === 2) stamp(['kk', 'GG', 'GG', 'kk'], 10, 8);
    if (look.item === 3 && !pose) stamp(['.........k', '........k.', '.......k..', '......k...', '.....k....', '....k.....', '...k......', '..k.......'], 1, 1);
    if (look.item === 4) stamp(['FGF', 'gFg', '.g.'], 8, 7);
    if (pose === 'stroke') stamp(['tTs'], 9 + (phase & 1), 7); // die Hand streicht auf und ab
    if (HELD[held] && !sleep) stamp(...HELD[held][side]);
    let out = grid.map((r) => r.join(''));
    if (sit) out = out.slice(0, -1);
    if (sleep) out = out.slice(0, TOP + 7).map((r) => r.replaceAll('e', 'x'));
    cache.set(id, out);
    return out;
  }
  return { rows, colors };
}

/** Malt die Figur ohne Welt drumherum, für den Baukasten. */
export function portrait(canvas, { rows, colors }, toward, flip, phase) {
  const ctx = canvas.getContext('2d'), img = ctx.createImageData(W, H);
  canvas.width = W; canvas.height = H;
  rows(toward, phase).forEach((row, j) => [...row].forEach((c, i) => {
    if (!colors[c]) return;
    const x = flip ? W - 1 - i : i, a = (i + 0.5) / W * 2 - 1;
    img.data.set([...tone(colors[c][0], colors[c][1] + 0.38 - a * a * 0.12 + (flip ? a : -a) * 0.08), 255], (j * W + x) * 4);
  }));
  ctx.putImageData(img, 0, 0);
}
