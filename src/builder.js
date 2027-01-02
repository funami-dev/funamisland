// Baukasten für die eigene Figur, in einem Dialog über der Welt.
import { cleanLook, figure, NAME_MAX, PARTS, portrait, randomLook } from './look.js';
import { tone, RAMP } from './palette.js';

const TURNS = [[true, false], [true, true], [false, true], [false, false]]; // vier Ansichten: zugewandt?, gespiegelt?

/** onChange bekommt jede Änderung sofort, onDone das fertige Aussehen. owns(Teil, Nummer): gehört es einem? */
export function builder(dialog, still, { onChange, onDone, owns = () => true }) {
  const $ = (name) => dialog.querySelector(`[data-${name}]`), canvas = $('preview'), rows = $('parts'), name = $('name');
  let look, before, art, turn = 0, beat = 0, timer = 0;
  name.maxLength = NAME_MAX;

  const draw = () => portrait(canvas, art, ...TURNS[turn], still() ? 0 : beat & 3);
  const change = (part) => { look = { ...look, ...part }; art = figure(look); refresh(); draw(); onChange(cleanLook(look)); };
  const refreshers = PARTS.map((p) => {
    const group = document.createElement('div'), label = document.createElement('span');
    group.className = 'part'; group.role = 'group';
    label.textContent = p.label; label.id = `part-${p.key}`; group.setAttribute('aria-labelledby', label.id);
    group.append(label);
    rows.append(group);
    if (p.colors) {
      const box = document.createElement('div'); box.className = 'swatches'; group.append(box);
      const buttons = p.colors.map(([title, ramp, amb], i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.title = title; b.setAttribute('aria-label', title);
        b.style.background = `rgb(${tone(RAMP[ramp], amb + 0.36).join()})`;
        b.onclick = () => change({ [p.key]: i });
        box.append(b);
        return b;
      });
      return () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === look[p.key]));
    }
    const value = document.createElement('output'), step = (d, text, title) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', `${p.label}: ${title}`);
      b.onclick = () => { let i = look[p.key]; do i = (i + d + p.names.length) % p.names.length; while (!owns(p.key, i)); change({ [p.key]: i }); }; // was man nicht hat, wird übersprungen
      return b;
    };
    const box = document.createElement('div'); box.className = 'stepper';
    box.append(step(-1, '<', 'vorherige Auswahl'), value, step(1, '>', 'nächste Auswahl'));
    group.append(box);
    return () => { value.textContent = p.names[look[p.key]]; };
  });
  const refresh = () => refreshers.forEach((f) => f());

  $('spin').onclick = () => { turn = (turn + 1) % 4; draw(); };
  $('random').onclick = () => change(randomLook(name.value));
  name.oninput = () => { look.name = name.value; onChange(cleanLook(look)); };
  dialog.querySelector('form').onsubmit = () => { before = null; };
  dialog.addEventListener('close', () => { // Abbrechen (Esc) stellt das alte Aussehen wieder her
    clearInterval(timer);
    onDone(cleanLook(before ?? look));
  });

  return {
    get open() { return dialog.open; },
    /** first: beim ersten Mal gibt es nichts, wohin man zurückkönnte. */
    show(current, first = false) {
      look = { ...current }; before = first ? null : { ...current }; art = figure(look); turn = 0;
      name.value = look.name;
      refresh(); draw();
      clearInterval(timer);
      timer = setInterval(() => { beat++; draw(); }, 170);
      dialog.showModal();
    },
  };
}
