import { Gpu } from './gpu.js';
import { Scene } from './scene.js';
import { grade } from './palette.js';
import { sunDirection } from './env.js';
import { generate, HALF } from './world.js';
import { createSky, forecast, WEATHER } from './weather.js';
import { fingerprint, walkable } from './walk.js';
import { player } from './objects/player.js';
import { guest } from './objects/guest.js';
import { cleanLook, randomLook } from './look.js';
import { builder } from './builder.js';
import { minimap } from './minimap.js';
import { connect, createIsland } from './net.js';
import { party } from './party.js';
import { sound } from './sound.js';
import { hoursAt, ISLAND, WORLD } from './protocol.js';

const $ = (id) => document.getElementById(id);
const canvas = $('world'), g = new Gpu(canvas);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Blickrichtung je Stufe (die Kamera steht jeweils gegenüber)
const VIEWS = ['Nordwest', 'Südwest', 'Südost', 'Nordost'];
const FRAME = 1000 / 60; // solange sich die Kamera bewegt
const FRAME_IDLE = 1000 / 30; // für Wind und Rauch reicht weniger, das schont den Akku
const TURN_MS = 420;
// Obergrenze beim Herauszoomen, auf Geräten mit Touchbedienung vorsichtiger
const MAX_PIXELS = matchMedia('(pointer: coarse)').matches ? 1.3e6 : 2.4e6;
const STORE = 'funamisland.seed', LOOK = 'funamisland.figur', NEWER = 'funamisland.neu', TON = 'funamisland.ton';
const recall = (key) => { try { return localStorage.getItem(key); } catch { return null; } }; // kein Speicher: nichts gemerkt
const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* dann eben nicht */ } };

const state = { turn: 0, hour: 15.5, wind: calm.matches ? 0 : 0.6, zoom: 0, x: 0, y: 0, seed: 0, day: 0, follow: true, look: null, me: null, running: !calm.matches, weather: 'auto' };
const HOURS = 24 / (8 * 60); // Stunden pro Sekunde, ein Tag dauert acht Minuten
const sky = createSky();
let kind = 'klar', shone = {}, force = 0; // aktuelle Wetterlage, zuletzt gesetztes Licht, tatsächliche Windstärke
let angle = 0, from = 0, turnStart = -1; // in Vierteldrehungen
let scale = 1, midX = 0, midY = 0;
let world = [], land, scene, lamps = [], relit = true;
let time = 0, travel = 0, last = 0, moved = 0;
let me, map, drift = [0, 0, 0], rise = 0; // eigene Figur, Lauffläche, Rückstand der Kamera hinter der Figur, Höhe der Bildmitte
const drawMap = minimap($('map'), (x, y) => { roam(); moveTo(x, y); });
const studio = builder($('studio'), () => calm.matches, { onChange: (look) => me.dress(look), onDone: (look) => { me.dress(look); state.look = look; remember(LOOK, JSON.stringify(look)); canvas.focus(); if (shared) shared.inside ? shared.net.look(look) : enter(); roster(); } });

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
  g.resize(w, h);
  moved = performance.now();
}

function relight() {
  shone = { hour: state.hour, cover: sky.cover };
  g.relight(grade(state.hour, sky.cover), sunDirection(state.hour), state.hour);
  relit = true;
}

/** keep: diese Welt beim nächsten Besuch wieder zeigen. */
function build(seed, keep = true) {
  state.seed = seed;
  const made = generate(seed);
  land = made.land;
  map = walkable(made.objects, land, made.gate);
  me = player(state.look, map, state.me ?? made.gate);
  world = [...made.objects, me];
  scene = new Scene(made.fields);
  g.load(scene, land);
  audio?.load(world, land, map);
  relit = true;
  if (keep) remember(STORE, seed);
}

function rotate(step) {
  from = angle;
  state.turn += step;
  if (calm.matches) angle = state.turn; else turnStart = performance.now();
  showState();
}

const clamp = (v) => Math.max(-HALF, Math.min(HALF, v));
function moveTo(x, y) { state.x = clamp(x); state.y = clamp(y); moved = performance.now(); }
/** Löst die Kamera von der Figur, um sich umzusehen. */
function roam() { if (state.follow) { state.follow = false; showState(); } }
/** Kamera wieder zur Figur, sie gleitet dorthin. */
function follow() { if (state.follow) return; drift = [state.x - me.x, state.y - me.y, rise - me.z]; state.follow = true; showState(); }
function moveCamera(dt) {
  const k = calm.matches ? 0 : Math.exp(-dt * 7);
  if (!state.follow) { rise *= k; return; }
  drift = drift.map((v) => (Math.abs(v * k) < 0.02 ? 0 : v * k));
  state.x = me.x + drift[0]; state.y = me.y + drift[1]; rise = me.z + drift[2];
}
/** Verschiebt den Ausschnitt um Bildpixel. */
function pan(dx, dy) {
  const [x, y] = g.ground(dx, dy);
  moveTo(state.x + x, state.y + y);
}

function draw(now) {
  if (turnStart >= 0) {
    const t = Math.min(1, (now - turnStart) / TURN_MS);
    angle = t < 1 ? from + (state.turn - from) * (t * t * (3 - 2 * t)) : state.turn;
    if (t === 1) turnStart = -1;
  }
  const env = { time, travel, wind: force, hour: state.hour, day: state.day, calm: calm.matches, sky, shared: !!shared };
  const others = [...guests.values()];
  if (relit) { lamps = world.flatMap((o) => o.lamps?.(env) ?? []); relit = false; }
  for (const o of world) o.update?.(env);
  const night = state.hour > 19 || state.hour < 6;
  if (g.angle !== angle * Math.PI / 2) g.setAngle(angle * Math.PI / 2);
  g.aim(state.x, state.y, midX, midY + rise * RISE);
  const here = map.roomAt(me.x, me.y), fresh = here !== g.room;
  if (fresh) { here?.clear(); g.enter(here); $('place').textContent = here?.name ?? ''; }
  if (here) here.fresh = fresh;
  g.begin();
  for (const l of lamps) g.lamp(l);
  if (here) { here.lamps(env).forEach((l) => g.lamp(l)); here.live(g, env); }
  const near = others.filter((o) => { const room = map.roomAt(o.x, o.y); return !room || room === here; }); // in anderen Häusern sieht man niemanden
  for (const o of [...world, ...near]) {
    if (o.shadow && g.sees(o, true)) o.shadow(g, env);
    if (!(o.live || (night && o.lampsLive)) || !g.sees(o)) continue;
    if (o !== here?.owner || o.open) o.live?.(g, env);
    if (night) o.lampsLive?.(env).forEach((l) => g.lamp(l));
  }
  here?.sweep();
  g.render(env);
  drawMap(g, world, land, midX, midY, state, me, others);
  const placed = [];
  for (const o of [me, ...others]) nameTag(o, placed);
}

/** Namensschild über dem Kopf; stehen mehrere beisammen, stapeln sich die Schilder. */
function nameTag(o, placed) {
  g.project(o.x, o.y, o.z);
  const k = scale / (devicePixelRatio || 1), tag = o === me ? $('tag') : o.tag, x = Math.round(g.px) * k, wide = o.look.name.length * 5 + 7;
  let y = (Math.round(g.py) - (sky.rain > 0.3 ? 23 : 20)) * k;
  if (o.look.name) {
    for (const p of placed) if (Math.abs(p.x - x) < p.wide + wide && Math.abs(p.y - y) < 22) y = p.y - 22;
    placed.push({ x, y, wide });
    placed.sort((a, b) => b.y - a.y);
  }
  tag.style.translate = `calc(${x}px - 50%) calc(${y}px - 100%)`;
  if (tag.textContent !== o.look.name) tag.textContent = o.look.name;
}

/** Führt den Himmel an die gewählte oder vorhergesagte Lage heran; Sturm frischt den Wind auf. */
function setWeather(dt) {
  kind = state.weather === 'auto' ? forecast(state.day * 24 + state.hour, state.seed) : state.weather;
  sky.step(kind, dt, time, calm.matches);
  force = calm.matches ? state.wind : state.wind + (1 - state.wind) * sky.storm * 0.9;
}

const RISE = g.S * Math.sqrt(3) / 2; // Bildpixel je Höheneinheit
const held = new Set();
function loop(now) {
  requestAnimationFrame(loop);
  const busy = me.moving || [...guests.values()].some((o) => o.moving) || held.size || turnStart >= 0 || now - moved < 300;
  if (lost || now - last < (busy ? FRAME : FRAME_IDLE) - 2) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (shared) sharedClock();
  else if (!calm.matches) time += dt;
  if (!shared && state.running && !dragging) {
    state.hour += dt * HOURS;
    if (state.hour >= 24) { state.hour -= 24; state.day++; }
  }
  setWeather(dt);
  if (!shared) travel += dt * (0.4 + force * 3.2) * (force > 0 ? 1 : 0);
  if (Math.abs(state.hour - shone.hour) > 0.03 || Math.abs(sky.cover - shone.cover) > 0.015) relight();
  if (label() !== shownLabel) showState();
  const x = held.has('right') - held.has('left'), y = held.has('down') - held.has('up');
  if (x || y) { // Richtung im Bild, schräg entlang der Kachelkanten
    const d = g.ground(x, y / 2), len = Math.hypot(...d);
    me.go([d[0] / len, d[1] / len]); follow();
  } else me.go(null);
  me.step(dt);
  for (const o of guests.values()) o.follow(now, dt);
  shared?.net.move(me.x, me.y);
  moveCamera(dt);
  draw(now);
  // Gehört wird, wo die Kamera ist; wer sich vom Haus aus umsieht, hört draußen
  audio?.update({ ear: [state.x, state.y], me: [me.x, me.y], moving: me.moving, room: state.follow ? g.room : null, hour: state.hour, sky, force, jumped: dragging });
}

// --- Gemeinsame Insel ----------------------------------------------------------

let shared = null; // {net, epoch, offset, inside}, null beim Alleinspielen
const guests = new Map(); // Nummer -> Figur
const friends = party($('party'), { share: async () => { const id = await createIsland(state.seed); history.pushState(null, '', `?insel=${id}`); join(id); friends.here(); } });
const note = (text) => { $('note').textContent = text; };
const WRAP = 14400; // nach so vielen Sekunden beginnen Wellen und Wolken von vorn, sonst wird die Zeit für die Grafikkarte zu ungenau

/** Uhrzeit, Wellen und Wolken folgen der Uhr des Servers, damit alle dasselbe sehen. */
function sharedClock() {
  const total = hoursAt(Date.now() + shared.offset, shared.epoch);
  state.day = Math.floor(total / 24); state.hour = total - state.day * 24;
  if (calm.matches) return;
  time = (Date.now() + shared.offset - shared.epoch) / 1000 % WRAP; travel = time * 2.3;
}
function welcome(msg) {
  if (msg.world !== WORLD && recall(NEWER) !== String(msg.world)) { // Seite ist älter als der Server: einmal neu laden
    try { localStorage.setItem(NEWER, msg.world); location.reload(); return; } catch { /* kein Speicher: so weiterspielen */ }
  }
  shared.epoch = msg.epoch; shared.offset = msg.now - Date.now();
  if (shared.ready) return enter(); // nach einem Funkloch
  shared.ready = true;
  document.body.classList.add('shared');
  Object.assign(state, { weather: 'auto', wind: calm.matches ? 0 : 0.6, running: true });
  const arrived = !me;
  if (arrived || state.seed !== msg.seed) {
    state.me = null; build(msg.seed, false);
    me.put(...map.nearest(me.x + Math.random() * 3 - 1.5, me.y + Math.random() * 3 - 1.5)); // nicht alle auf denselben Fleck
  }
  if (msg.sum !== undefined && msg.sum !== fingerprint(world.slice(0, -1), map.bits())) console.warn('Diese Insel ist hier anders gebaut als auf dem Server.');
  sharedClock(); setWeather(Infinity); relight();
  if (arrived) open(); else enter();
}
function enter() { note('Verbinde ...'); shared.net.enter(state.look, me.x, me.y); }
function arrive({ id, look, x, y }) {
  look = cleanLook(look);
  const known = guests.get(id);
  if (known) { known.dress(look); return; }
  const o = guest(look, map, x, y);
  o.tag = Object.assign(document.createElement('div'), { className: 'tag', ariaHidden: 'true' });
  $('tag').before(o.tag);
  guests.set(id, o);
}
function depart(id) { guests.get(id)?.tag.remove(); guests.delete(id); }
/** Wer ist da? */
function roster() {
  friends.names([state.look.name, ...[...guests.values()].map((o) => o.look.name)]);
  $('together').textContent = shared ? `Mitspieler: ${guests.size}` : 'Zusammen';
}
function join(id) {
  note('Verbinde ...');
  shared = { epoch: 0, offset: 0, inside: false, ready: false };
  shared.net = connect(id, {
    insel: welcome,
    da(msg) { [...guests.keys()].forEach(depart); msg.others.forEach(arrive); shared.inside = true; note(''); roster(); },
    neu(msg) { arrive(msg); roster(); },
    geh({ id, x, y }) { guests.get(id)?.heard(x, y, performance.now()); },
    weg({ id }) { depart(id); roster(); },
    halt({ x, y }) { me.put(x, y); shared.net.settled(x, y); },
    lost() { shared.inside = false; note('Verbindung weg, neuer Versuch läuft ...'); },
    end(reason) { shared.inside = false; note(''); friends.end(reason); },
  });
}
$('together').hidden = !!window.claude; // in der Vorschau auf claude.ai gibt es keinen Server
$('together').onclick = () => { held.clear(); if (shared) friends.here(); else friends.invite(); };
addEventListener('popstate', () => location.reload());

// --- Bedienung ---------------------------------------------------------------

let shownLabel = '', dragging = false;
/** Uhrzeit in Schritten von fünf Minuten, dazu Wind und Wetter. */
function label() {
  const m = Math.floor(state.hour * 12 + 0.01) * 5, wind = force === 0 ? 'still' : force < 0.4 ? 'Brise' : force < 0.8 ? 'frisch' : 'stürmisch';
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} Uhr|${wind}|${state.weather === 'auto' && !shared ? 'Auto: ' : ''}${WEATHER[kind].name}`;
}
function showState() {
  const i = ((state.turn % 4) + 4) % 4;
  shownLabel = label();
  const [clock, wind, weather] = shownLabel.split('|');
  $('view').textContent = `Blick nach ${VIEWS[i]}`;
  [...$('steps').children].forEach((el, k) => el.classList.toggle('on', k === i));
  $('hourOut').textContent = clock; $('windOut').textContent = wind; $('weather').textContent = weather;
  $('clock').setAttribute('aria-pressed', state.running); $('clock').firstElementChild.toggleAttribute('hidden', !state.running); $('clock').lastElementChild.toggleAttribute('hidden', state.running);
  $('me').hidden = state.follow;
  $('hour').value = state.hour; $('wind').value = state.wind; $('weather').disabled = !!shared;
}
function zoom(step) { state.zoom += step; resize(); }

$('left').onclick = () => rotate(-1);
$('right').onclick = () => rotate(1);
$('in').onclick = () => zoom(1);
$('out').onclick = () => zoom(-1);
$('dice').onclick = () => { state.me = null; build(1 + Math.floor(Math.random() * 999999)); drift = [0, 0, 0]; state.follow = true; showState(); };
$('me').onclick = follow;

// Ton: aus, bis man ihn einschaltet. Browser erlauben ihn erst nach einer Eingabe.
let audio = null;
function setSound(on) {
  if (on && !audio) {
    audio = sound((x, y) => g.sideways(x - state.x, y - state.y) / (g.w / 2 + 60));
    if (map) audio.load(world, land, map);
  }
  audio?.toggle(on);
  $('sound').setAttribute('aria-pressed', on); $('sound').firstElementChild.toggleAttribute('hidden', !on); $('sound').lastElementChild.toggleAttribute('hidden', on);
}
$('sound').onclick = () => { const on = !audio?.on; setSound(on); remember(TON, on ? 'an' : 'aus'); };
if (!window.AudioContext) $('sound').hidden = true;
else if (recall(TON) === 'an') {
  const wake = (e) => { for (const type of ['pointerup', 'keydown']) removeEventListener(type, wake, true); if (!e.target.closest?.('#sound')) setSound(true); };
  for (const type of ['pointerup', 'keydown']) addEventListener(type, wake, true);
}
document.addEventListener('visibilitychange', () => { if (audio?.on) document.hidden ? audio.ctx.suspend() : audio.ctx.resume(); });

$('figure').onclick = () => studio.show(me.look);
$('hour').oninput = (e) => { state.hour = +e.target.value; relight(); showState(); };
for (const type of ['pointerdown', 'pointerup', 'pointercancel']) $('hour').addEventListener(type, () => { dragging = type === 'pointerdown'; });
$('clock').onclick = () => { state.running = !state.running; showState(); };
const CHOICES = ['auto', ...Object.keys(WEATHER)];
$('weather').onclick = () => { state.weather = CHOICES[(CHOICES.indexOf(state.weather) + 1) % CHOICES.length]; setWeather(0); showState(); };
$('wind').oninput = (e) => { state.wind = +e.target.value; setWeather(0); showState(); };
addEventListener('resize', resize);

const MOVES = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down' };
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || !me || document.querySelector('dialog[open]')) return;
  const key = e.key.toLowerCase(), move = MOVES[key];
  if (move) {
    if (key.startsWith('arrow') && e.target.matches?.('input')) return; // Pfeile gehören dort dem Regler
    held.add(move);
    e.preventDefault();
  } else if (e.repeat) return;
  else if (key === 'q') rotate(-1);
  else if (key === 'e') rotate(1);
  else if (key === 'm') $('sound').click();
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
let spread = 0, tap = null; // tap: Finger liegt noch still, das könnte ein Antippen werden
const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  tap = fingers.size === 1 ? { x: e.clientX, y: e.clientY } : null;
  if (fingers.size === 2) spread = gap();
});
canvas.addEventListener('pointermove', (e) => {
  const p = fingers.get(e.pointerId);
  if (!p) return;
  if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8) return;
  tap = null;
  const dx = e.clientX - p.x, dy = e.clientY - p.y, k = (devicePixelRatio || 1) / scale;
  p.x = e.clientX; p.y = e.clientY;
  if (fingers.size === 1) roam(), pan(-dx * k, -dy * k);
  else if (fingers.size === 2) {
    const ratio = gap() / spread;
    if (ratio > 1.3 || ratio < 0.77) { zoom(ratio > 1 ? 1 : -1); spread = gap(); }
  }
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => {
  fingers.delete(e.pointerId);
  if (!tap || !me || type === 'pointercancel') { tap = null; return; }
  tap = null; // Antippen schickt die Figur los
  const k = (devicePixelRatio || 1) / scale;
  g.project(state.x, state.y, 0);
  const [x, y] = g.ground(e.clientX * k - g.px, e.clientY * k - g.py);
  me.walkTo(map.pick([state.x + x, state.y + y], g.F, g.room));
  follow();
});

let known; // gespeicherte Figur, falls es eine gibt
function start(saved) {
  Object.assign(state, saved);
  angle = state.turn;
  const seed = state.seed || +recall(STORE);
  let look = state.look;
  if (!look) try { look = JSON.parse(recall(LOOK)); } catch { /* unlesbar: neue Figur */ }
  known = cleanLook(look);
  state.look = known ?? randomLook();
  const invited = new URLSearchParams(location.search).get('insel');
  if (invited !== null) { ISLAND.test(invited) ? join(invited) : friends.end('unknown'); return; }
  build(seed || 1 + Math.floor(Math.random() * 999999));
  open();
}
/** Zeigt die fertige Welt; beim ersten Besuch zuerst den Baukasten. */
function open() {
  document.body.classList.remove('waiting');
  if (state.follow) moveCamera(0);
  resize();
  setWeather(Infinity);
  relight();
  showState(); roster();
  requestAnimationFrame(loop);
  if (!known) studio.show(state.look, true); else if (shared) enter();
}
// Nimmt der Browser die Grafikkarte weg (Ruhezustand, viele Tabs), wird danach alles neu geladen
let lost = false;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
canvas.addEventListener('webglcontextrestored', () => {
  g.gFrame = g.glowFrame = g.enabled = undefined;
  g.setup(); g.load(scene, land); resize(); relight();
  lost = false;
});

// Auf claude.ai bleibt die Ansicht beim Aktualisieren der Seite erhalten, sonst normaler Start.
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ ...state, me: me && [me.x, me.y] }));
if (!g.gl) $('nogl').hidden = false;
else if (hot?.ready) hot.ready(start); else start(hot?.data);
