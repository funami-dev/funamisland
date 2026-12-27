import { Raster, NONE, FAR } from './raster.js';
import { grade } from './palette.js';
import { sunDirection } from './env.js';
import { generate, HALF } from './world.js';
import { minimap } from './minimap.js';

const $ = (id) => document.getElementById(id);
const canvas = $('world'), ctx = canvas.getContext('2d', { alpha: false });
const g = new Raster();
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Blickrichtung je Stufe (die Kamera steht jeweils gegenüber)
const VIEWS = ['Nordwest', 'Südwest', 'Südost', 'Nordost'];
const FRAME = 1000 / 30; // solange sich die Kamera bewegt
const FRAME_IDLE = 1000 / 20; // für Wind und Rauch reicht weniger, das schont den Akku
const TURN_MS = 420;
const MAX_PIXELS = 550000; // Obergrenze beim Herauszoomen, hält die Rechenzeit im Rahmen
const KEY_SPEED = 260; // Bildpixel pro Sekunde
const STORE = 'funamisland.seed';

const state = { turn: 0, hour: 15.5, wind: calm.matches ? 0 : 0.6, zoom: 0, x: 0, y: 0, seed: 0 };
let angle = 0, from = 0, turnStart = -1; // in Vierteldrehungen
let image, pixels, colors, scale = 1, midX = 0, midY = 0;
let world = [], land, lamps = [], relit = true, stale = true;
let time = 0, travel = 0, last = 0, moved = 0, frames = 0;
const drawMap = minimap($('map'), (x, y) => { moveTo(x, y); });

function resize() {
  const dpr = devicePixelRatio || 1, dw = Math.round(innerWidth * dpr), dh = Math.round(innerHeight * dpr);
  const free = dh - (innerHeight - $('bar').getBoundingClientRect().top) * dpr; // Höhe über der Bedienleiste
  // Nur ganzzahlige Vergrößerung, damit jedes Pixel gleich groß bleibt
  const fit = Math.max(1, Math.floor(Math.min(dw / 386, free / 275)));
  const least = Math.max(1, Math.ceil(Math.sqrt(dw * dh / MAX_PIXELS)));
  scale = Math.max(least, Math.min(fit + 4, fit + state.zoom));
  $('out').disabled = scale === least; $('in').disabled = scale === fit + 4;
  state.zoom = scale - fit;
  const w = Math.ceil(dw / scale), h = Math.ceil(dh / scale);
  midX = Math.floor(w / 2); midY = Math.floor(free / scale / 2) + 20;
  canvas.width = w; canvas.height = h;
  canvas.style.width = `${w * scale / dpr}px`; canvas.style.height = `${h * scale / dpr}px`;
  image = ctx.createImageData(w, h);
  pixels = new Uint32Array(image.data.buffer);
  g.resize(w, h);
  relight();
}

function relight() {
  colors = grade(state.hour);
  g.setSun(sunDirection(state.hour));
  g.paintSky(colors);
  relit = stale = true;
}

function build(seed) {
  state.seed = seed;
  ({ objects: world, land } = generate(seed));
  relit = stale = true;
  try { localStorage.setItem(STORE, seed); } catch { /* ohne Speicher gibt es beim nächsten Besuch eine neue Welt */ }
}

function rotate(step) {
  from = angle;
  state.turn += step;
  if (calm.matches) angle = state.turn; else turnStart = performance.now();
  stale = true;
  showState();
}

const clamp = (v) => Math.max(-HALF, Math.min(HALF, v));
function moveTo(x, y) { state.x = clamp(x); state.y = clamp(y); }
/** Verschiebt den Ausschnitt um Bildpixel. */
function pan(dx, dy) {
  const [x, y] = g.ground(dx, dy);
  moveTo(state.x + x, state.y + y);
}

/** Unbewegtes neu zeichnen, beim Verschieben nur die hereingerückten Streifen. */
function drawStill(env) {
  if (stale) g.setAngle(angle * Math.PI / 2);
  const [cx, cy] = g.origin(state.x, state.y, midX, midY), dx = cx - g.cx, dy = cy - g.cy;
  if (!stale && !dx && !dy) return;
  moved = performance.now();
  g.cx = cx; g.cy = cy;
  const { w, h, still } = g;
  let strips = [[0, 0, w, h]];
  if (!stale && Math.abs(dx) < w && Math.abs(dy) < h) {
    still.scroll(dy * w + dx);
    strips = [];
    if (dx) strips.push(dx > 0 ? [0, 0, dx, h] : [w + dx, 0, w, h]);
    if (dy) strips.push(dy > 0 ? [0, 0, w, dy] : [0, h + dy, w, h]);
  }
  g.to(still);
  for (const [x0, y0, x1, y1] of strips) {
    for (let y = y0; y < y1; y++) { still.ramp.fill(NONE, y * w + x0, y * w + x1); still.dep.fill(FAR, y * w + x0, y * w + x1); }
    g.clip(x0, y0, x1, y1);
    for (const o of world) if (o.still && g.sees(o)) o.still(g, env);
  }
  g.clip();
  stale = false;
}

function draw(now) {
  if (turnStart >= 0) {
    const t = Math.min(1, (now - turnStart) / TURN_MS);
    angle = t < 1 ? from + (state.turn - from) * (t * t * (3 - 2 * t)) : state.turn;
    if (t === 1) turnStart = -1;
    stale = true;
  }
  const env = { time, travel, wind: state.wind, hour: state.hour, calm: calm.matches };
  if (relit) { lamps = world.flatMap((o) => o.lamps?.(env) ?? []); relit = false; }
  for (const o of world) o.update?.(env);
  const night = state.hour > 19 || state.hour < 6;
  g.lamps = night ? [...lamps, ...world.flatMap((o) => (o.lampsLive && g.sees(o) ? o.lampsLive(env) : []))] : lamps;
  drawStill(env);
  const aimed = g.aimShadow(state.x, state.y);
  if (aimed) for (const o of world) o.shadowStill?.(g);
  // Schwankende Schatten nur in jedem zweiten Bild, der Unterschied ist nicht zu sehen
  if (aimed || frames++ % 2 === 0) {
    g.beginLiveShadow();
    for (const o of world) if (o.shadow && g.sees(o, true)) o.shadow(g, env);
  }
  g.live.copy(g.still);
  g.to(g.live);
  for (const o of world) if (o.live && g.sees(o)) o.live(g, env);
  g.present(pixels, colors, { travel, time, flow: land.flow });
  ctx.putImageData(image, 0, 0);
  drawMap(g, world, land, midX, midY, state);
}

const held = new Set();
function loop(now) {
  requestAnimationFrame(loop);
  const busy = held.size || turnStart >= 0 || now - moved < 300;
  if (now - last < (busy ? FRAME : FRAME_IDLE) - 2) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!calm.matches) time += dt;
  travel += dt * (0.4 + state.wind * 3.2) * (state.wind > 0 ? 1 : 0);
  if (held.size) {
    const x = held.has('right') - held.has('left'), y = held.has('down') - held.has('up');
    pan(x * KEY_SPEED * dt, y * KEY_SPEED * dt * 0.7);
  }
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
$('in').onclick = () => zoom(1);
$('out').onclick = () => zoom(-1);
$('dice').onclick = () => { moveTo(0, 0); build(1 + Math.floor(Math.random() * 999999)); };
$('hour').oninput = (e) => { state.hour = +e.target.value; relight(); showState(); };
$('wind').oninput = (e) => { state.wind = +e.target.value; showState(); };
addEventListener('resize', resize);

const MOVES = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down' };
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase(), move = MOVES[key];
  if (move) {
    if (key.startsWith('arrow') && e.target.matches?.('input')) return; // Pfeile gehören dort dem Regler
    held.add(move);
    e.preventDefault();
  } else if (e.repeat) return;
  else if (key === 'q') rotate(-1);
  else if (key === 'e') rotate(1);
  else if (key === '+') zoom(1);
  else if (key === '-') zoom(-1);
});
addEventListener('keyup', (e) => held.delete(MOVES[e.key.toLowerCase()]));
addEventListener('blur', () => held.clear());

let wheel = 0;
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  wheel += e.deltaY;
  if (Math.abs(wheel) > 60) { zoom(wheel < 0 ? 1 : -1); wheel = 0; }
}, { passive: false });

// Ein Finger verschiebt, zwei Finger zoomen in ganzen Stufen
const fingers = new Map();
let spread = 0;
const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size === 2) spread = gap();
});
canvas.addEventListener('pointermove', (e) => {
  const p = fingers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y, k = (devicePixelRatio || 1) / scale;
  p.x = e.clientX; p.y = e.clientY;
  if (fingers.size === 1) pan(-dx * k, -dy * k);
  else if (fingers.size === 2) {
    const ratio = gap() / spread;
    if (ratio > 1.3 || ratio < 0.77) { zoom(ratio > 1 ? 1 : -1); spread = gap(); }
  }
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => fingers.delete(e.pointerId));

function start(saved) {
  Object.assign(state, saved);
  angle = state.turn;
  let seed = state.seed;
  if (!seed) try { seed = +localStorage.getItem(STORE); } catch { /* kein Speicher */ }
  build(seed || 1 + Math.floor(Math.random() * 999999));
  resize();
  showState();
  requestAnimationFrame(loop);
}
// Auf claude.ai bleibt die Ansicht beim Aktualisieren der Seite erhalten, sonst normaler Start.
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ ...state }));
if (hot?.ready) hot.ready(start); else start(hot?.data);
