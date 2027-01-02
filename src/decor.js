// Einrichten: Möbel im eigenen Haus aussuchen, verschieben, drehen, umfärben und wegräumen.
import { RAMP } from './palette.js';
import { COLORS, FURNITURE, KINDS } from './objects/furniture.js';
import { carries, fits, lift, MOST, nearest, size, snap, SPACE } from './home.js';

const source = (k) => FURNITURE[k].bloom ?? FURNITURE[k].find ?? FURNITURE[k].ware; // davon braucht man eins, um es hinzustellen
const CUT = 0.5; // an den vorderen Wänden sind Möbel in dieser Höhe abgeschnitten (room.js)

/**
 * bar: Leiste aus index.html. apply(items): neue Einrichtung zeigen, save(items): merken, hint(text): Hinweis.
 * stock: Sträuße im Korb Funde vom Strand und Tauschware, count(Art), take(Art) und give(Art). done() wird nach dem Schließen gerufen.
 */
export function decorator(bar, { apply, save, hint, stock, done }) {
  const $ = (name) => bar.querySelector(`[data-${name}]`), list = $('list');
  let room = null, items = [], chosen = null, drag = null;

  const entries = KINDS.map((k) => [k, Object.assign(document.createElement('button'), { type: 'button', textContent: FURNITURE[k].name, onclick: () => add(k) })]);
  list.append(...entries.map(([, b]) => b));
  const open = (on) => {
    for (const [k, b] of entries) { const from = source(k); if (from) { b.className = 'long'; b.hidden = !stock.count(from); b.textContent = `${FURNITURE[k].name.replace('Vase mit ', '').replace(/^(Herz|Schnecken|Jakobs|Meer|Treib|Flaschen|Stern|Sonnen|Hänge|Buddel|Korallen|Orient)(?=\p{Ll}{4})/u, '$1\u00AD')} (${stock.count(from)})`; } }
    list.hidden = !on; $('new').setAttribute('aria-expanded', on);
  };
  function show() {
    $('what').textContent = chosen ? `${FURNITURE[chosen.k].name}, ${COLORS[chosen.c][0]}` : items.length ? 'Möbel antippen oder ziehen' : 'Such dir etwas aus';
    for (const name of ['turn', 'paint', 'away']) $(name).disabled = !chosen;
  }
  /** Übernimmt eine Änderung. */
  function change() { apply(items); save(items); show(); }
  function add(k) {
    if (items.length >= MOST) { hint(`Mehr als ${MOST} Möbel passen nicht hinein.`); return; }
    const { small, wall } = FURNITURE[k], from = source(k), it = { k, x: 0, y: 0, r: 0, c: from && !FURNITURE[k].ware ? COLORS.findIndex(([n]) => n === 'Weiß') : chosen?.c ?? 0 };
    const table = small && items.find((o) => FURNITURE[o.k].top), at = table ? nearest(items, it, table.x, table.y) : nearest(items, it, 0, wall ? SPACE.B : -1.7); // Vasen auf den Tisch, Regal und Ofen gleich an die Wand
    if (!at) { hint('Dafür ist kein Platz mehr.'); return; }
    if (from && !stock.take(from)) return;
    items.push(Object.assign(it, at)); chosen = it; open(false); change();
  }
  function turn() {
    const next = { ...chosen, r: (chosen.r + 1) % 4 }, at = nearest(items.filter((o) => o !== chosen), next, chosen.x, chosen.y);
    if (!at) { hint('So passt es nirgends hin.'); return; }
    Object.assign(chosen, next, at); change();
  }
  function paint() { chosen.c = (chosen.c + 1) % COLORS.length; change(); }
  function away() { const from = source(chosen.k); if (from) stock.give(from); items = items.filter((o) => o !== chosen); chosen = null; change(); $('new').focus(); }
  /** Rückt das gewählte Möbel in die Nähe von (x, y), sofern dort Platz ist. */
  function move(x, y) {
    const at = snap(chosen, x, y);
    if (at.x === chosen.x && at.y === chosen.y) return false;
    // Was auf dem Tisch steht, kommt mit
    const load = items.filter((o) => o !== chosen && carries(chosen, o)), rest = items.filter((o) => o !== chosen && !load.includes(o)), dx = at.x - chosen.x, dy = at.y - chosen.y;
    const next = { ...chosen, ...at }, moved = load.map((o) => ({ ...o, x: Math.round((o.x + dx) * 1000) / 1000, y: Math.round((o.y + dy) * 1000) / 1000 }));
    if (!fits(rest, next) || moved.some((o) => !fits([...rest, next], o))) return false;
    Object.assign(chosen, at); load.forEach((o, i) => Object.assign(o, moved[i])); apply(items);
    return true;
  }
  $('new').onclick = () => open(list.hidden);
  $('turn').onclick = turn; $('paint').onclick = paint; $('away').onclick = away;
  $('done').onclick = () => close();
  function close() {
    if (!room) return;
    room = chosen = drag = null; bar.hidden = true; open(false); done();
  }

  /** Möbel unter dem Sehstrahl: p ist sein Punkt auf Bodenhöhe, F die Richtung zur Kamera. */
  function under(p, F) {
    const at = (z) => room.local(p[0] + F[0] / F[2] * z, p[1] + F[1] / F[2] * z), [x0, y0, x1, y1] = room.area;
    for (let z = 1.15; z >= 0; z -= 0.03) {
      const [x, y] = at(z), w = [p[0] + F[0] / F[2] * z, p[1] + F[1] / F[2] * z];
      if (z > CUT && Math.min(F[0] > 0 ? x1 - w[0] : w[0] - x0, F[1] > 0 ? y1 - w[1] : w[1] - y0) < 0.5) continue;
      const hit = items.find((o) => { const [a, b] = size(o), up = lift(items, o); return z >= up && z <= up + Math.max(0.05, FURNITURE[o.k].h) && !(FURNITURE[o.k].flat && z > 0.05) && Math.abs(o.x - x) < a / 2 + 0.02 && Math.abs(o.y - y) < b / 2 + 0.02 && (!FURNITURE[o.k].flat || !items.some((q) => q !== o && !FURNITURE[q.k].flat && Math.abs(q.x - x) < size(q)[0] / 2 && Math.abs(q.y - y) < size(q)[1] / 2)); });
      if (hit) return hit;
    }
    return null;
  }

  return {
    get on() { return !!room; },
    open(where, list) { room = where; items = list.map((o) => ({ ...o })); chosen = null; bar.hidden = false; open(!items.length); show(); $('new').focus(); },
    close,
    /** Finger setzt auf: true, wenn er ein Möbel greift. */
    press(p, F) {
      open(false);
      const hit = under(p, F);
      if (!hit) return false;
      const [x, y] = room.local(...p);
      chosen = hit; drag = { dx: hit.x - x, dy: hit.y - y, moved: false }; show();
      return true;
    },
    pull(p) { if (!drag) return; const [x, y] = room.local(...p); if (move(x + drag.dx, y + drag.dy)) drag.moved = true; },
    drop() { if (drag?.moved) save(items); drag = null; },
    /** Freie Stelle angetippt: das gewählte Möbel dorthin. */
    tap(p) { if (!chosen) return; if (move(...room.local(...p))) save(items); else hint('Hier passt es nicht hin.'); chosen = chosen && items.includes(chosen) ? chosen : null; },
    /** Taste: true, wenn sie hier etwas bedeutet. (dx, dy) ist die Pfeilrichtung in der Welt. */
    key(key, dir) {
      if (key === 'escape') { if (!list.hidden) open(false); else close(); return true; }
      if (key === 'n' && items.length) { chosen = items[(items.indexOf(chosen) + 1) % items.length]; show(); return true; }
      if (!chosen) return false;
      if (dir) {
        const [a, b] = room.local(...room.world(0, 0).map((v, i) => v + dir[i])), along = Math.abs(a) > Math.abs(b) ? [Math.sign(a), 0] : [0, Math.sign(b)];
        if (move(chosen.x + along[0] * 0.125, chosen.y + along[1] * 0.125)) save(items);
        return true;
      }
      const act = { r: turn, c: paint, delete: away, backspace: away }[key];
      act?.();
      return !!act;
    },
    /** Rahmen um das gewählte Möbel. */
    draw(g) {
      if (!chosen) return;
      const [w, d] = size(chosen), z = 0.05 + lift(items, chosen), c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => room.world(chosen.x + a * (w / 2 + 0.03), chosen.y + b * (d / 2 + 0.03)));
      c.forEach((p, i) => {
        const q = c[(i + 1) % 4], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * 26);
        for (let k = 0; k <= n; k++) { g.project(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n, z); g.put(Math.round(g.px), Math.round(g.py), g.pc + 0.25, RAMP.yellow, 0.6, 0.6); }
      });
    },
  };
}
