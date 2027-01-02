// Übersichtskarte: dieselbe Projektion wie die Welt, nur winzig.
import { noise } from './noise.js';
import { HALF } from './world.js';

const COLORS = { grass: [102, 159, 72], meadow: [148, 163, 76], tree: [27, 79, 73], house: [216, 124, 80], ruin: [143, 150, 154], sea: [32, 106, 151], shallow: [70, 170, 185], sand: [234, 210, 154], cliff: [143, 122, 108], water: [63, 146, 173], path: [205, 177, 130], acre: [210, 166, 72], pier: [125, 85, 67], bridge: [125, 85, 67] };

const AUTUMN = { grass: [155, 146, 68], meadow: [188, 160, 76], tree: [180, 90, 50] };
const SPRING = { grass: [108, 180, 71], meadow: [150, 190, 80], tree: [70, 130, 72] };
const WINTER = { grass: [219, 224, 221], meadow: [205, 213, 220], tree: [110, 95, 100], acre: [170, 170, 180], house: [190, 110, 90], path: [176, 160, 140] };

const REACH = 0.82; // so weit reicht die Insel höchstens in die Ecken der Welt, mit etwas Meer

export function minimap(canvas, onPick) {
  const ctx = canvas.getContext('2d'), { width: w, height: h } = canvas;
  const k = w / (HALF * 2 * Math.SQRT2 * REACH); // Pixel pro Kachel
  let base, version, world, view, worn;

  function paint(g, objects, land, look) {
    const colors = { ...COLORS, ...look };
    const img = ctx.createImageData(w, h);
    const dot = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) img.data.set([...c, 255], (y * w + x) * 4); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [wx, wy] = toWorld(g, x + 0.5, y + 0.5);
      const d = Math.max(Math.abs(wx), Math.abs(wy)) > HALF + 6 ? -9 : land.coast(wx, wy);
      if (d < 0) { dot(x, y, d > -2.5 ? colors.shallow : colors.sea); continue; }
      if (land.inland(wx, wy) < 0) { dot(x, y, land.steep(wx, wy) > 0.5 ? colors.cliff : colors.sand); continue; }
      if (land.water(wx, wy) < 0) { dot(x, y, colors.water); continue; }
      if (land.path(wx, wy) < 0.25) { dot(x, y, colors.path); continue; }
      dot(x, y, noise(wx * 0.9 + 17, wy * 0.9 + 5) > 0.64 ? colors.meadow : colors.grass);
    }
    for (const o of objects) if (o.kind === 'acre' || o.kind === 'field') for (let i = -o.w / 2; i <= o.w / 2; i += 0.5) for (let j = -o.d / 2; j <= o.d / 2; j += 0.5) {
      dot(Math.round(w / 2 + k * (g.R[0] * (o.x + i) + g.R[1] * (o.y + j))), Math.round(h / 2 - k * (g.U[0] * (o.x + i) + g.U[1] * (o.y + j))), colors.acre);
    }
    for (const o of objects) if (o.kind === 'tree') dot(Math.round(w / 2 + k * (g.R[0] * o.x + g.R[1] * o.y)), Math.round(h / 2 - k * (g.U[0] * o.x + g.U[1] * o.y)), colors.tree);
    for (const kind of ['bridge', 'pier', 'ruin', 'house', 'bay', 'silo']) for (const o of objects) {
      if (o.kind !== kind) continue;
      const x = Math.round(w / 2 + k * (g.R[0] * o.x + g.R[1] * o.y)), y = Math.round(h / 2 - k * (g.U[0] * o.x + g.U[1] * o.y));
      for (const [i, j] of [[-1, 0], [0, 0], [-1, -1], [0, -1]]) dot(x + i, y + j, colors[kind] ?? colors.house);
    }
    base = img;
  }

  // Die Umrechnung Bildpixel -> Boden übernimmt der Renderer, hier nur der Maßstab.
  const toWorld = (g, x, y) => g.ground((x - w / 2) / k * g.S, (y - h / 2) / k * g.S);

  let grip = false;
  const pick = (e) => {
    const r = canvas.getBoundingClientRect();
    onPick(...toWorld(view, (e.clientX - r.left) / r.width * w, (e.clientY - r.top) / r.height * h));
  };
  canvas.addEventListener('pointerdown', (e) => { grip = true; canvas.setPointerCapture(e.pointerId); pick(e); });
  canvas.addEventListener('pointermove', (e) => { if (grip) pick(e); });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { grip = false; });

  /** Karte und Bildausschnitt zeichnen. */
  return (g, objects, land, midX, midY, focus, me, others) => {
    view = g;
    const { season } = focus, look = season.snow > 0.5 ? WINTER : season.turn > 0.5 || season.bare > 0.5 ? AUTUMN : season.bloom > 0.5 ? SPRING : null;
    if (version !== g.angle || world !== objects || worn !== look) { paint(g, objects, land, look); version = g.angle; world = objects; worn = look; }
    ctx.putImageData(base, 0, 0);
    const s = k / g.S, fx = w / 2 + k * (g.R[0] * focus.x + g.R[1] * focus.y), fy = h / 2 - k * (g.U[0] * focus.x + g.U[1] * focus.y);
    for (const o of objects) if (o.type === 'ferry' || (o.type === 'trader' && o.state)) {
      ctx.fillStyle = o.type === 'trader' ? '#e0523f' : '#f6f3e2';
      ctx.fillRect(Math.round(w / 2 + k * (g.R[0] * o.x + g.R[1] * o.y)) - 1, Math.round(h / 2 - k * (g.U[0] * o.x + g.U[1] * o.y)), 3, 2);
    }
    for (const o of objects) if (o.type === 'home') { // gelb: zu haben, rot: dein Haus, blau: hier wohnt ein Mitspieler
      ctx.fillStyle = o.yours ? '#e0523f' : o.owned ? '#7fb2e5' : '#f7d65c';
      ctx.fillRect(Math.round(w / 2 + k * (g.R[0] * o.x + g.R[1] * o.y)) - 1, Math.round(h / 2 - k * (g.U[0] * o.x + g.U[1] * o.y)) - 1, 2, 2);
    }
    if (focus.goal) { // hierhin ist man eingeladen
      const px = Math.round(w / 2 + k * (g.R[0] * focus.goal.x + g.R[1] * focus.goal.y)), py = Math.round(h / 2 - k * (g.U[0] * focus.goal.x + g.U[1] * focus.goal.y));
      ctx.fillStyle = '#241a30'; ctx.fillRect(px - 3, py - 1, 7, 3); ctx.fillRect(px - 1, py - 3, 3, 7); ctx.fillRect(px - 2, py - 2, 5, 5);
      ctx.fillStyle = '#f59ac0'; ctx.fillRect(px - 2, py, 5, 1); ctx.fillRect(px, py - 2, 1, 5); ctx.fillRect(px - 1, py - 1, 3, 3);
    }
    for (const o of [...others, me]) {
      const px = Math.round(w / 2 + k * (g.R[0] * o.x + g.R[1] * o.y)), py = Math.round(h / 2 - k * (g.U[0] * o.x + g.U[1] * o.y));
      ctx.fillStyle = '#241a30'; ctx.fillRect(px - 2, py - 2, 5, 5);
      ctx.fillStyle = o === me ? '#f7d65c' : '#f6f3e2'; ctx.fillRect(px - 1, py - 1, 3, 3);
    }
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(fx - midX * s) + 0.5, Math.round(fy - midY * s) + 0.5, Math.round(g.w * s), Math.round(g.h * s));
  };
}
