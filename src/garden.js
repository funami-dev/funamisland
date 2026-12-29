// Der Garten beim eigenen Haus: was man pflanzen kann, wie es wächst und wer was darf. Ohne Bild, die Pflanzen malt objects/garden.js.
// Ein Beet ist null oder {k: Art, p: gepflanzt, w: [wann gegossen]}, Zeiten in Millisekunden. Wie weit etwas ist, rechnet jeder daraus selbst aus.

export const PLOTS = 6;
const DAY = 8 * 60e3; // ein Spieltag; so lange bleibt ein gegossenes Beet feucht
const RIPE = 3 * DAY; // so lange muss die Erde insgesamt feucht gewesen sein
const BLOCK = 80e3, CANS = 8; // so lange hält eine Wetterlage; öfter muss niemand gießen

/** Arten. Neue einfach anfügen, das Bild dazu steht in objects/garden.js. eat: Gemüse, wird geerntet statt gepflückt. rare: Dafür braucht man geschenkte Samen, siehe invited.js. */
export const PLANTS = {
  tulip: { name: 'Tulpen' }, sunflower: { name: 'Sonnenblumen' }, lavender: { name: 'Lavendel' },
  moonflower: { name: 'Mondblumen', rare: true },
  carrot: { name: 'Möhren', eat: true }, cabbage: { name: 'Kohl', eat: true }, pumpkin: { name: 'Kürbis', eat: true },
};

/** Macht aus Gespeichertem oder Empfangenem gültige Beete. */
export function cleanBeds(list) {
  return Array.from({ length: PLOTS }, (_, i) => {
    const o = Array.isArray(list) ? list[i] : null;
    if (!o || !Object.hasOwn(PLANTS, o.k) || !Number.isFinite(o.p) || !Array.isArray(o.w)) return null;
    return { k: o.k, p: o.p, w: o.w.filter(Number.isFinite).sort((a, b) => a - b).slice(0, CANS) };
  });
}
/** Eine Handlung am Beet i: a ist 'saat' (k: Art), 'ernte' oder 'giess' (i = -1: alle). Beim Säen heißt i = -1: ins nächste freie Beet. Pflanzen und ernten darf nur der Besitzer. Sagt, ob sich etwas geändert hat. */
export function tend(beds, { i, a, k }, now, own) {
  if (a === 'giess') {
    const dry = beds.filter((b, j) => b && (i === -1 || i === j) && b.w.length < CANS && !(b.w.at(-1) > now - DAY));
    for (const b of dry) b.w.push(now);
    return dry.length > 0;
  }
  if (a === 'saat' && i === -1) i = beds.indexOf(null); // wer schnell klickt, kennt den neuen Stand noch nicht
  if (!own || !Number.isInteger(i) || i < 0 || i >= PLOTS) return false;
  if (a === 'saat' && !beds[i] && typeof k === 'string' && Object.hasOwn(PLANTS, k)) { beds[i] = { k, p: now, w: [] }; return true; }
  if (a === 'ernte' && beds[i]) { beds[i] = null; return true; }
  return false;
}
const never = () => false;
/** Wie weit ist es, 0 bis 1? rain(ms): regnet es da? start: Zeit, ab der die Wetterlagen zählen. */
export function growth({ p, w }, now, rain = never, start = 0) {
  let sum = 0;
  if (rain === never) for (const t of w) sum += Math.max(0, Math.min(now, t + DAY) - t);
  else for (let a = p; a < now && sum < RIPE;) {
    const b = Math.min(now, start + (Math.floor((a - start) / BLOCK) + 1) * BLOCK);
    if (rain((a + b) / 2)) sum += b - a; else for (const t of w) sum += Math.max(0, Math.min(b, t + DAY) - Math.max(a, t));
    a = b;
  }
  return Math.min(1, sum / RIPE);
}
/** Was gerade zu sehen ist: {k, stage 0 bis 3 (reif), wet, fresh: eben gegossen}, null: leer. */
export const plots = (beds, now, rain, start) => beds.map((b) => {
  if (!b) return null;
  const last = b.w.at(-1) ?? -Infinity;
  return { k: b.k, stage: Math.floor(growth(b, now, rain, start) * 3 + 1e-6), wet: last > now - DAY || !!rain?.(now), fresh: now - last < 1600 };
});

const STAGES = ['gerade gepflanzt', 'wächst', 'bald so weit'];
/** Ein Beet in Worten. */
export const state = (o) => (!o ? 'leer' : o.stage < 3 ? `${STAGES[o.stage]}${o.wet ? '' : ', trocken'}` : PLANTS[o.k].eat ? 'reif' : 'blüht');
/** Karteikarte. */
export function aboutGarden({ house, plots: list }) {
  if (!house.owned) return { title: 'Beete', sub: 'Gehören zum leeren Haus', lines: [] };
  const lines = [...new Set(list.filter(Boolean).map((o) => `${PLANTS[o.k].name}: ${state(o)}`))];
  return { title: house.yours ? 'Dein Garten' : `Garten von ${house.owned}`, sub: '', lines: lines.length ? lines : ['Noch nichts gepflanzt'] };
}
