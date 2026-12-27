import { Raster } from './raster.js';
import { grade } from './palette.js';
import { sunDirection } from './env.js';
import { world } from './world.js';

const $ = (id) => document.getElementById(id);
const canvas = $('world'), ctx = canvas.getContext('2d', { alpha: false });
const g = new Raster();
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Blickrichtung je Stufe (die Kamera steht jeweils gegenüber)
const VIEWS = ['Nordwest', 'Südwest', 'Südost', 'Nordost'];
const FRAME = 1000 / 30; // 30 Bilder pro Sekunde reichen für Pixelbewegung
const TURN_MS = 420;

const state = { turn: 0, hour: 15.5, wind: calm.matches ? 0 : 0.6, zoom: 0 };
let angle = 0, from = 0, turnStart = -1; // in Vierteldrehungen
let image, pixels, colors, scale = 1, midY = 0, stale = true;
let time = 0, travel = 0, last = 0;

function resize() {
  const dpr = devicePixelRatio || 1, dw = Math.round(innerWidth * dpr), dh = Math.round(innerHeight * dpr);
  const free = dh - (innerHeight - $('bar').getBoundingClientRect().top) * dpr; // Höhe über der Bedienleiste
  // Nur ganzzahlige Vergrößerung, damit jedes Pixel gleich groß bleibt
  const fit = Math.max(1, Math.floor(Math.min(dw / 386, free / 275)));
  state.zoom = Math.max(1 - fit, Math.min(4, state.zoom));
  scale = fit + state.zoom;
  const w = Math.ceil(dw / scale), h = Math.ceil(dh / scale);
  midY = Math.floor(free / scale / 2) + 20;
  canvas.width = w; canvas.height = h;
  canvas.style.width = `${w * scale / dpr}px`; canvas.style.height = `${h * scale / dpr}px`;
  image = ctx.createImageData(w, h);
  pixels = new Uint32Array(image.data.buffer);
  g.resize(w, h);
  relight();
}

function relight() {
  colors = grade(state.hour);
  g.sun = sunDirection(state.hour);
  g.paintSky(colors);
  stale = true;
}

function rotate(step) {
  from = angle;
  state.turn += step;
  turnStart = calm.matches ? -1 : performance.now();
  if (calm.matches) angle = state.turn;
  stale = true;
  showState();
}

function draw(now) {
  if (turnStart >= 0) {
    const t = Math.min(1, (now - turnStart) / TURN_MS);
    angle = t < 1 ? from + (state.turn - from) * (t * t * (3 - 2 * t)) : state.turn;
    if (t === 1) turnStart = -1;
    stale = true;
  }
  const env = { time, travel, wind: state.wind, hour: state.hour, calm: calm.matches };
  if (stale) {
    g.setView(angle * Math.PI / 2, Math.floor(g.w / 2), midY);
    g.to(g.still);
    g.still.clear();
    for (const o of world) o.still?.(g, env);
    g.lamps = world.flatMap((o) => o.lamps?.(env) ?? []);
    stale = false;
  }
  g.clearShadow();
  for (const o of world) o.shadow?.(g, env);
  g.live.copy(g.still);
  g.to(g.live);
  for (const o of world) o.live?.(g, env);
  g.present(pixels, colors, travel);
  ctx.putImageData(image, 0, 0);
}

function loop(now) {
  requestAnimationFrame(loop);
  if (now - last < FRAME - 2) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;
  travel += dt * (0.4 + state.wind * 3.2) * (state.wind > 0 ? 1 : 0);
  draw(now);
}

// --- Bedienung ---------------------------------------------------------------

function showState() {
  const i = ((state.turn % 4) + 4) % 4, h = Math.floor(state.hour), m = Math.round((state.hour - h) * 60);
  $('view').textContent = `Blick nach ${VIEWS[i]}`;
  [...$('steps').children].forEach((el, k) => el.classList.toggle('on', k === i));
  $('hourOut').textContent = `${h}:${String(m).padStart(2, '0')} Uhr`;
  $('windOut').textContent = state.wind === 0 ? 'still' : state.wind < 0.4 ? 'Brise' : state.wind < 0.8 ? 'frisch' : 'stürmisch';
  $('hour').value = state.hour; $('wind').value = state.wind;
}
function zoom(step) { state.zoom += step; resize(); }

$('left').onclick = () => rotate(-1);
$('right').onclick = () => rotate(1);
$('hour').oninput = (e) => { state.hour = +e.target.value; relight(); showState(); };
$('wind').oninput = (e) => { state.wind = +e.target.value; showState(); };
addEventListener('resize', resize);
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const slider = e.target.matches?.('input');
  if (e.key === 'q' || (e.key === 'ArrowLeft' && !slider)) rotate(-1);
  else if (e.key === 'e' || (e.key === 'ArrowRight' && !slider)) rotate(1);
  else if (e.key === '+') zoom(1);
  else if (e.key === '-') zoom(-1);
});

let wheel = 0;
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  wheel += e.deltaY;
  if (Math.abs(wheel) > 60) { zoom(wheel < 0 ? 1 : -1); wheel = 0; }
}, { passive: false });

let grip = null; // Wischen dreht um eine Stufe
canvas.addEventListener('pointerdown', (e) => { grip = e.isPrimary ? e.clientX : null; });
addEventListener('pointerup', (e) => {
  if (grip === null || !e.isPrimary) return;
  const dx = e.clientX - grip;
  if (Math.abs(dx) > 40) rotate(dx < 0 ? 1 : -1);
  grip = null;
});
addEventListener('pointercancel', () => { grip = null; });

function start(saved) {
  Object.assign(state, saved);
  angle = state.turn;
  resize();
  showState();
  requestAnimationFrame(loop);
}
// Auf claude.ai bleibt die Ansicht beim Aktualisieren der Seite erhalten, sonst normaler Start.
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ ...state }));
if (hot?.ready) hot.ready(start); else start(hot?.data);
