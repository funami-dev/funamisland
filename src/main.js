import { Gpu } from './gpu.js';
import { Scene } from './scene.js';
import { grade } from './palette.js';
import { sunDirection } from './env.js';
import { generate, HALF } from './world.js';
import { townAt } from './plan.js';
import { SEA } from './terrain.js';
import { acquaintances } from './people.js';
import { chatter } from './talk.js';
import { feastAt } from './feast.js';
import { purr } from './pets.js';
import { aim, fetching } from './play.js';
import { hello, reply } from './greet.js';
import { tracks } from './tracks.js';
import { cleanFinds, cleanTide, FINDS, listing, message, room as spare, shore, turn as tideTurn, washed, WISHES } from './beach.js';
import { accept, cleanMuseum, cleanPail, cleanShelf, exhibitName, EXHIBITS, museumOf, offers, thankful } from './museum.js';
import { bite, FISH } from './fish.js';
import { BUGS, haunts, it, one, shift } from './bugs.js';
import { haunt } from './objects/insects.js';
import { cleanTrade, costs, hello as cry, hurdle as snag, offers as bargains, swap, WARES, wears } from './trader.js';
import { meteor, streak } from './stars.js';
import { find as findObject } from './objects/finds.js';
import { describe, under } from './inspect.js';
import { createSky, forecast, FROZEN, WEATHER } from './weather.js';
import { approach, seasonAt, seasonOf, SEASONS } from './season.js';
import { fingerprint, walkable } from './walk.js';
import { player } from './objects/player.js';
import { BOARD, timetable } from './ferry.js';
import { DECK } from './objects/harbor.js';
import { cast, places } from './objects/rest.js';
import { guest } from './objects/guest.js';
import { cleanLook, randomLook } from './look.js';
import { builder } from './builder.js';
import { minimap } from './minimap.js';
import { connect, createIsland } from './net.js';
import { party } from './party.js';
import { cleanHome, MOST, nearest, OWNER, SPACE, STARTER, unpack } from './home.js';
import { cleanBeds, PLANTS, PLOTS, plots, tend } from './garden.js';
import { cleanBasket, cleanSoup, contents, FLOWERS, put, ready, recipe, soupName, stew, take, thanks } from './harvest.js';
import { cleanCalls, HOME as OWN_HOME, host as awaitHome, invite as announce, knock, murmur, PARTING, tasty, welcome as awaits } from './calls.js';
import { cleanInvitation, cleanSeeds, fullName, GIFT, RARE, tour } from './invited.js';
import { cleanLetters, drop, grateful, inBox, news as gossip, pending, SLIP, welcome as greeting } from './post.js';
import { decorator } from './decor.js';
import { amount, barter, bears, cleanFruit, cleanOrchard, DEAL, falls, fits, FRUIT, ownOf, relish, renew, treat } from './shake.js';
import { flurry, windfall } from './objects/fruit.js';
import { buy, cleanPurse, eat, GOODS, holds, hurdle, refill, serve } from './bakery.js';
import { sound } from './sound.js';
import { cab } from './cab.js';
import { PRICE } from './estate.js';
import { cleanAct, cleanHeld, cleanPet, cleanText, HEAR, hoursAt, ISLAND, SAY_MAX, WORLD } from './protocol.js';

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
const STORE = 'funamisland.seed', MANOR = 'funamisland.gut', FRUITS = 'funamisland.obst', ORCHARD = 'funamisland.baeume', LOOK = 'funamisland.figur', NEWER = 'funamisland.neu', TON = 'funamisland.ton', HOME = 'funamisland.haus', PURSE = 'funamisland.beutel', OWN = 'funamisland.kennung', BASKET = 'funamisland.korb', POST = 'funamisland.post', INVITED = 'funamisland.einladung', SEEDS = 'funamisland.samen', FOUND = 'funamisland.fund', TIDES = 'funamisland.strand', MUSEUM = 'funamisland.museum', PAIL = 'funamisland.eimer', TRADE = 'funamisland.handel';
const recall = (key) => { try { return localStorage.getItem(key); } catch { return null; } }; // kein Speicher: nichts gemerkt
const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* dann eben nicht */ } };

const state = { turn: 0, hour: 15.5, wind: calm.matches ? 0 : 0.6, zoom: 0, x: 0, y: 0, seed: 0, day: 0, follow: true, look: null, me: null, running: !calm.matches, weather: 'auto', season: 'auto', sail: 15.5 }; // sail: beginnt wie hour, damit das Händlerboot den Fähren ausweicht; Uhr der Fähren beim Alleinspielen, läuft auch bei angehaltener Tageszeit
const HOURS = 24 / (8 * 60); // Stunden pro Sekunde, ein Tag dauert acht Minuten
const sky = createSky(), year = seasonOf('sommer'); // Himmel und Natur, wie sie gerade zu sehen sind
let kind = 'klar', shone = {}, force = 0; // aktuelle Wetterlage, zuletzt gesetztes Licht, tatsächliche Windstärke
let angle = 0, from = 0, turnStart = -1; // in Vierteldrehungen
let scale = 1, midX = 0, midY = 0;
let world = [], land, scene, lamps = [], relit = true;
let time = 0, travel = 0, last = 0, moved = 0;
let ferries = [], line = null, boarding = null; // Fähren, ihre Strecke samt Fahrplan, und auf welche die eigene Figur gerade zugeht
let patches = [], grown = 0; // Gärten bei den Häusern, wann ihr Bild wieder nachgesehen wird
let me, map, spots = [], drift = [0, 0, 0], rise = 0; // eigene Figur, Lauffläche, Rückstand der Kamera hinter der Figur, Höhe der Bildmitte
const drawMap = minimap($('map'), (x, y) => { roam(); moveTo(x, y); });
const studio = builder($('studio'), () => calm.matches, { onChange: (look) => me.dress(look), onDone: (look) => { me.dress(look); state.look = look; remember(LOOK, JSON.stringify(look)); const house = ownHouse(); if (house) house.owned = look.name || 'dir'; canvas.focus(); if (shared) shared.inside ? shared.net.look(look) : enter(); roster(); }, owns: (part, i) => wears(trade, part, i) });

function resize() {
  const dpr = devicePixelRatio || 1, dw = Math.round(innerWidth * dpr), dh = Math.round(innerHeight * dpr);
  // Nur ganzzahlige Vergrößerung, damit jedes Pixel gleich groß bleibt
  const fit = Math.max(1, Math.floor(Math.min(dw / 386, dh / 300)));
  const least = Math.max(1, Math.ceil(Math.sqrt(dw * dh / MAX_PIXELS))), most = decor.on ? Math.max(fit, Math.floor(Math.min(dw / 170, dh / 150))) : fit + 4;
  scale = Math.max(least, Math.min(most, fit + state.zoom));
  $('out').disabled = scale === least; $('in').disabled = scale === fit + 4;
  state.zoom = scale - fit;
  const w = Math.ceil(dw / scale), h = Math.ceil(dh / scale);
  midX = Math.floor(w / 2); midY = decor.on ? Math.floor(h * 0.42) : document.body.classList.contains('trading') ? Math.floor(h * 0.27) : Math.floor(h / 2) + 14; // unten liegt die Leiste
  canvas.width = w; canvas.height = h;
  canvas.style.width = `${w * scale / dpr}px`; canvas.style.height = `${h * scale / dpr}px`;
  g.resize(w, h);
  moved = performance.now();
}

function relight() {
  shone = { hour: state.hour, cover: sky.cover, ...year };
  g.relight(grade(state.hour, sky.cover, year), sunDirection(state.hour), state.hour);
  relit = true;
}

/** keep: diese Welt beim nächsten Besuch wieder zeigen. */
function build(seed, keep = true) {
  state.seed = seed;
  for (const v of [...voices.values(), ...answers.values()]) v.bubble?.el.remove();
  voices.clear(); answers.clear(); snow.clear(); hailed.clear(); waved.clear(); visit = guided = null;
  const made = generate(seed);
  land = made.land;
  map = walkable(made.objects, land, made.gate);
  me = player(state.look, map, state.me ?? made.gate);
  spots = places(made.objects);
  world = [...made.objects, me]; sands = null; heading = null; star = null; swarm = null; quarry = swing = null;
  grove = made.objects.filter((o) => o.kind === 'tree'); shaking = jolt = climb = null; shaken = ''; orchardAt = 0;
  folk = made.objects.filter((o) => o.kind === 'villager'); beasts = made.objects.filter((o) => o.kind === 'pet'); patches = made.objects.filter((o) => o.kind === 'garden'); callers = made.objects.find((o) => o.kind === 'clockwork'); grown = 0; stroke = visit = null; toys.clear();
  ferries = world.filter((o) => o.type === 'ferry'); boarding = fitted = null; merchant = world.find((o) => o.type === 'trader'); bound = false; horizon = performance.now() + 9000; harbored = null;
  line = made.ferry && { ...made.ferry, ...timetable(made.ferry) };
  sailOn();
  scene = new Scene(made.fields);
  g.load(scene, land);
  farm = made.gut && tenant(made.gut, seed);
  audio?.load(world, land, map);
  relit = true;
  settleIn();
  if (keep) remember(STORE, seed);
}

let farm = null; // das Gut, siehe cab.js
/** Das Gut dieser Insel aus Sicht des Spielers. Allein merkt sich der Browser den Stand der letzten Insel. */
function tenant(at, seed) {
  let saved = null;
  if (!shared) try { saved = JSON.parse(recall(MANOR)); if (saved?.seed !== seed) saved = null; } catch { /* unlesbar: frisches Gut */ }
  const out = (o) => o.spot && !o.place?.inside && !o.abed;
  return cab({
    at, world, map, me, saved, hint: (text) => hint(text), hop, share: gleaned,
    save: (gut) => remember(MANOR, JSON.stringify({ seed, ...gut })),
    people: () => [...guests.values(), ...[...folk, ...beasts].filter(out).map((o) => ({ x: o.spot[0], y: o.spot[1], ride: o.ride }))], guests: () => guests.values(),
    net: () => shared?.net ?? null, now: () => Date.now() + (shared?.offset ?? 0), epoch: () => (shared?.ready ? shared.epoch : undefined),
    free: () => !g.room && !decor.on && !(shared && !shared.inside),
  });
}
addEventListener('pagehide', () => { if (!shared) farm?.keep(); });
let boardTo = null; // Maschine, zu der man gerade läuft
/** Knöpfe am Steuer. */
function farmNote() {
  const o = farm?.offer() ?? {};
  for (const [id, text] of [['lane', o.lane], ['seed', o.seed], ['hitch', o.hitch]]) { $(id).hidden = !text; if (text) setText($(id), text); }
  $('pour').hidden = !o.pour; if (o.pour) setText($('pour'), o.pour); $('garage').hidden = !o.home; $('adorn').hidden = !o.adorn || !finery.hidden;
  if (!finery.hidden) { if (o.adorn) showFinery(); else leaveFinery(); }
  return o.text;
}
const finery = $('finery'), finest = [];
function leaveFinery() { if (finery.hidden) return; finery.hidden = true; document.body.classList.remove('buying'); if (finery.contains(document.activeElement)) canvas.focus(); }
/** Auswahl für Lack und Schmuck. Bezahlt wird einmal aus der Hofkasse, dann gehört es allen. */
function showFinery() {
  const o = farm.finery();
  if (!o) { leaveFinery(); return; }
  const tools = finery.querySelector('.tools');
  if (!finest.length) {
    for (const { w } of o.list) { const b = Object.assign(document.createElement('button'), { type: 'button', onclick: () => farm.adorn(w) }); finest.push(b); tools.append(b); }
    tools.append(Object.assign(document.createElement('button'), { type: 'button', className: 'quiet', title: 'Esc', textContent: 'Fertig', onclick: leaveFinery }));
  }
  setText(finery.querySelector('p'), `${o.name} schmücken. In der Hofkasse: ${o.coins} Taler`);
  o.list.forEach(({ name, have, on }, i) => { const b = finest[i]; setText(b, have ? name : `${name}\n${PRICE} Taler`); b.classList.toggle('on', on); b.classList.toggle('dear', !have && o.coins < PRICE); b.setAttribute('aria-pressed', on); });
}
$('adorn').onclick = () => { showBox(null); held.clear(); finery.hidden = false; document.body.classList.add('buying'); showFinery(); finest[0]?.focus({ preventScroll: true }); };
addEventListener('keydown', (e) => { if (e.key === 'Escape') leaveFinery(); });
/** Mais und Kartoffeln kommen beim Abladen auch in den eigenen Korb, je zwanzig Körbe ein Stück. */
function gleaned(tank) {
  let some = 0;
  for (const [i, k] of [[2, 'corn'], [3, 'potato']]) for (let n = Math.min(5, Math.floor(tank[i] / 20)); n > 0; n--) { put(basket, k); some++; }
  if (some) { keepBasket(); hint(`Ein Teil ist für dich. Im Korb: ${contents(basket)}`); }
}

// --- Häuser: Allein hat man eines für alle Inseln, gemerkt im Browser. Auf gemeinsamen Inseln merkt sie sich der Server ---

let nest = null, wide = 0, fitted = null; // {seed, n, items}; Zoomstufe vor dem Einrichten; Haus, dessen Einrichtung gerade in den Puffern liegt
try { nest = cleanHome(JSON.parse(recall(HOME))); } catch { /* unlesbar: noch kein Haus */ }
/** Das Haus, um das es hier geht: {n, items}. */
const lair = () => (shared ? shared.nest : nest);
let basket = cleanBasket(null); // die Ernte, siehe harvest.js
try { basket = cleanBasket(JSON.parse(recall(BASKET))); } catch { /* unlesbar: leerer Korb */ }
const keepBasket = () => remember(BASKET, JSON.stringify(basket));
let found = cleanFinds(null), tide = cleanTide(null); // Funde vom Strand und was heute daliegt, siehe beach.js
try { found = cleanFinds(JSON.parse(recall(FOUND))); tide = cleanTide(JSON.parse(recall(TIDES))); } catch { /* unlesbar: von vorn */ }
const keepFound = () => remember(FOUND, JSON.stringify(found)), keepTide = () => remember(TIDES, JSON.stringify(tide));
let trade = cleanTrade(null); // was man beim Händler getauscht hat, siehe trader.js
try { trade = cleanTrade(JSON.parse(recall(TRADE))); } catch { /* unlesbar: noch nichts */ }
const keepTrade = () => remember(TRADE, JSON.stringify(trade));
const decor = decorator($('decor'), {
  apply: (items) => { furnish(ownHouse(), items); lodge(); }, hint: (text) => hint(text),
  save: (items) => { lair().items = items.map((o) => ({ ...o })); if (shared) report(400); else remember(HOME, JSON.stringify(nest)); },
  stock: {
    count: (k) => basket[k] ?? found[k] ?? trade.own[k],
    take: (k) => { if (k in trade.own) { if (!trade.own[k]) return false; trade.own[k]--; keepTrade(); return true; } if (k in found) { if (!found[k]) return false; found[k]--; keepFound(); return true; } const ok = take(basket, [k]); keepBasket(); return ok; },
    give: (k) => { if (k in trade.own) { trade.own[k]++; keepTrade(); } else if (k in found) { if (spare(found, k)) found[k]++; keepFound(); } else { put(basket, k); keepBasket(); } },
  },
  done: () => { if (shared?.late) report(0); document.body.classList.remove('decor'); state.zoom = wide; resize(); follow(); canvas.focus(); },
});
const vacant = () => world.filter((o) => o.type === 'home');
const ownHouse = () => world.find((o) => o.type === 'home' && o.yours);
/** Stellt Möbel in ein leeres Haus und misst es neu aus. */
function furnish(house, items) {
  for (const o of bodies()) if (o.pose?.room === house.room) o.pose = null;
  house.room.arrange(items); map.refit(house);
  house.items = items; house.stale = true; house.steps = null;
  if (g.room === house.room) fit(house);
  spots = places(world);
  if (!map.free(me.x, me.y)) hop(() => me.put(...map.nearest(me.x, me.y)));
}
/** Bringt die Einrichtung auf die Grafikkarte. Dort ist nur Platz für einen Raum, deshalb erst beim Betreten. */
function fit(house) {
  if (!house.stale) return;
  if (fitted && fitted !== house) fitted.stale = true;
  house.stale = false;
  if (!house.items.length) { house.room.inner = house.room.bare; g.staleShade = true; return; }
  fitted = house; scene.refit(house.room); g.refit(scene, land);
}
/** Wer wohnt hier? name leer: niemand. */
function inhabit(house, name, yours, items, pet = null) {
  if (house.owned !== name || house.yours !== yours) relit = true;
  house.owned = name || null; house.yours = yours; house.pet = pet; house.items ??= [];
  if (JSON.stringify(house.items ?? []) !== JSON.stringify(items)) furnish(house, items);
}
/** Richtet das eigene Haus ein, wenn es auf dieser Insel steht. Auf gemeinsamen Inseln kommen die Häuser vom Server, siehe lived(). */
function settleIn() {
  decor.close();
  display(shared ? {} : museumOf(shelf, state.seed));
  const list = vacant(), house = !shared && nest?.seed === state.seed ? list[nest.n % list.length] : null;
  for (const o of list) if (o !== house) inhabit(o, null, false, []);
  for (const o of list) { o.beds = o === house ? nest.beds : null; o.soup = o === house ? nest.soup : null; }
  if (house) inhabit(house, state.look.name || 'dir', true, nest.items, nest.pet?.seed === state.seed ? nest.pet.name : null);
  lodge(); missed = true;
}
function moveIn(house) {
  const items = (lair() ?? nest)?.items ?? STARTER, n = vacant().indexOf(house);
  if (shared) { if (shared.net.home(n, items)) shared.wants = n; else hint('Gerade keine Verbindung.'); return; }
  nest = { seed: state.seed, n, items: items.map((o) => ({ ...o })), beds: cleanBeds(nest?.beds), soup: cleanSoup(nest?.soup), ...(nest?.pet && { pet: nest.pet }) };
  remember(HOME, JSON.stringify(nest));
  settleIn();
  hint(nest.pet && nest.pet.seed !== state.seed ? `Willkommen zu Hause! ${nest.pet.name} ist auf der alten Insel geblieben.` : 'Willkommen zu Hause! Draußen am Haus liegen deine Beete.');
}
/** Meldet die eigene Einrichtung, gesammelt nach einer kurzen Pause. Ohne Verbindung holt das da() nach. */
function report(ms) {
  const here = shared;
  clearTimeout(here.late);
  here.late = setTimeout(() => { if (here.nest && here.net.home(here.nest.n, here.nest.items, here.nest.pet)) { here.late = null; here.sent++; } }, ms);
}
/** Stand eines Hauses vom Server. */
function lived({ n, name, items, pet, beds, soup, mine: yours }) {
  const house = vacant()[n], asked = shared.wants === n;
  if (!house) return;
  house.beds = cleanBeds(beds); house.soup = cleanSoup(soup); grown = 0;
  if (asked) shared.wants = null;
  if (yours) {
    if (shared.nest?.n === n) { // Antwort auf eigenes Umräumen: hier ist es schon so oder gar neuer
      if (shared.sent > 0) shared.sent--;
      if (shared.sent > 0 || shared.late || decor.on) return;
    }
    if (shared.nest?.pet && !pet) hint(`${shared.nest.pet} wohnt inzwischen bei jemand anderem.`);
    shared.nest = { n, items: unpack(items), pet: pet || undefined };
  } else if (shared.nest?.n === n) { if (decor.on) decor.close(); shared.nest = null; }
  inhabit(house, cleanText(name), !!yours, unpack(items), pet || null); lodge();
  if (asked) hint(yours ? 'Willkommen zu Hause! Draußen am Haus liegen deine Beete.' : `Hier wohnt schon ${house.owned ?? 'jemand'}.`);
}
/** Alle Häuser, gleich nach dem Verbinden. */
function neighbourhood(homes = []) {
  const { late } = shared;
  shared.sent = 0; shared.wants = null;
  vacant().forEach((o, n) => { const h = homes.find((q) => q.n === n) ?? { n, name: '', items: [], mine: false }; if (!(late && h.mine)) lived(h); });
  if (late) report(0);
}
/** Geheime Kennung dieses Browsers: Damit gehört einem das Haus auch beim nächsten Besuch. */
function owner() {
  let key = recall(OWN);
  if (!OWNER.test(key ?? '')) { key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''); remember(OWN, key); }
  return key;
}

// --- Das eigene Tier: schläft im Körbchen und begrüßt einen ------------------------------------

let missed = true, glad = 0; // war man weg? Bis wann freut es sich?
const mine = () => beasts.find((v) => v.mine);
/** Wo wohnen welche Tiere? Bei einem Spieler nur, solange ein Körbchen in seinem Haus steht; sonst schlafen sie bei ihrer Familie. */
function lodge() {
  const was = mine();
  for (const o of vacant()) o.tenant = null;
  for (const v of beasts) {
    const house = vacant().find((o) => o.owned && o.pet === v.who.first && o.items.some((q) => q.k === 'basket'));
    if (!house) { if (v.host) { v.host = v.steps = null; v.settle(null); } continue; }
    const { room, door, items } = house, basket = items.find((q) => q.k === 'basket');
    house.tenant = v.who.first; v.host = house;
    if (!house.steps) { const bed = room.world(basket.x, basket.y); house.steps = [bed, ...map.find(bed, room.entry), door]; }
    if (v.steps !== house.steps) v.lodge(house, v.steps = house.steps);
  }
  if (was && !was.host && decor.on) hint(`${was.who.first} schläft wieder bei Familie ${was.who.family}. Mit einem neuen Körbchen kommt ${was.who.woman ? 'sie' : 'er'} zurück.`);
}
/** Ein Tier, das bei einem einziehen möchte. */
const suitor = () => (decor.on || !ownHouse() || mine() || (shared && !shared.inside) ? undefined : beasts.find((v) => v.follows && !v.host && leader(v) === me && !v.fetches && apart(v, me) < 2.5 && bonds.level(state.seed, v) === 3));
function adopt(v) {
  const house = ownHouse(), home = lair(), { items } = home, it = { k: 'basket', x: 0, y: 0, r: 0, c: 0 };
  if (!items.some((o) => o.k === 'basket')) {
    const at = items.length < MOST && nearest(items, it, -0.5, SPACE.B);
    if (!at) { hint('In deinem Haus ist kein Platz für ein Körbchen. Räum erst etwas weg.'); return; }
    items.push(Object.assign(it, at));
  }
  home.pet = shared ? v.who.first : { seed: state.seed, name: v.who.first };
  if (shared) report(0); else remember(HOME, JSON.stringify(nest));
  house.pet = v.who.first; furnish(house, items); lodge(); missed = false;
  const now = performance.now();
  glad = now + 5000; v.keep(now, 20);
  if (shared) withPet(v, 'mit');
  say(me, `Magst du bei mir wohnen, ${v.who.first}?`, true); respond(v, [v.type === 'dog' ? 'Wuff! Wuff!' : 'Miau!'], now);
  hint(`${v.who.first} wohnt jetzt bei dir. Das Körbchen steht schon im Haus.`);
}
$('adopt').onclick = () => { const v = suitor(); if (v) adopt(v); canvas.focus(); };
/** Knopf zum Aufnehmen und die Begrüßung, wenn man nach Hause kommt. */
function petNote(now) {
  const v = mine(), house = v && ownHouse(), asks = suitor();
  $('adopt').hidden = !asks;
  if (asks) setText($('adopt'), `${asks.who.first} aufnehmen`);
  if (!v) return;
  const far = Math.hypot(house.door[0] - me.x, house.door[1] - me.y);
  v.glad = now < glad;
  if (far > 12) missed = true;
  if (!missed || far > 4 || me.ride || v.abed || v.follows || stroke) return; // nachts schläft es weiter und begrüßt einen am Morgen
  missed = false; glad = now + 5000;
  v.invite(now, 25);
  if (!g.sees(v) || apart(v, me) > 10) v.appear(...house.room.entry); // es hat drinnen an der Tür gewartet
  if (shared) withPet(v, 'mit'); // die anderen sollen es auch sehen
  if (v.type === 'dog') audio?.cry('dog', house.door);
  respond(v, [v.type === 'dog' ? 'Wuff! Wuff!' : 'Miau!'], now);
}
/** Knopf unten links, sobald man in einem leeren oder im eigenen Haus steht. */
function homeNote(here) {
  const house = here?.owner.type === 'home' && !decor.on && (!here.owner.owned || here.owner.yours) && (!shared || shared.inside) ? here.owner : null, word = !house ? '' : house.yours ? 'Einrichten' : lair() ? 'Hierher umziehen' : 'Hier einziehen';
  $('home').hidden = !house;
  if (house && $('home').textContent !== word) $('home').textContent = word;
  if (decor.on && here?.owner !== ownHouse()) decor.close();
  if ($('homeward').hidden === !!nest) $('homeward').hidden = !nest;
}
$('home').onclick = () => {
  const house = map.roomAt(me.x, me.y)?.owner;
  if (house?.type !== 'home') return;
  if (!house.yours) { if (!house.owned) moveIn(house); return; }
  showBox(null); held.clear(); me.walkTo([me.x, me.y]);
  document.body.classList.add('decor'); decor.open(house.room, lair().items);
  wide = state.zoom; state.follow = false; moveTo(house.x, house.y); state.zoom = 99; resize(); // der Raum füllt das Bild
};
$('homeward').onclick = () => {
  showBox(null);
  if (state.seed !== nest.seed) { state.me = null; build(nest.seed); }
  const { door, out } = ownHouse();
  me.put(...map.nearest(door[0] + out[0] * 0.8, door[1] + out[1] * 0.8)); boarding = visit = null;
  drift = [0, 0, 0]; state.follow = true; showState(); canvas.focus();
};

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
// --- Fähre ---------------------------------------------------------------------

const ferryClock = () => (shared ? state.day * 24 + state.hour : state.sail);
function sailOn() { for (const f of ferries) f.sail(ferryClock(), time, sky.storm ?? 0); merchant?.sail(now24(), time, sky.storm ?? 0); }
/** Der Steg, auf dem die eigene Figur steht, sonst -1. */
const pierHere = () => (!line || me.ride || map.height(me.x, me.y) !== DECK ? -1 : line.docks.findIndex(([x, y]) => Math.hypot(x - me.x, y - me.y) < 11));
/** Die Fähre, in die man von hier aus steigen kann. */
const ferryHere = () => (me.ride ? null : ferries.find((f) => f.dock !== null && Math.hypot(line.docks[f.dock][0] - me.x, line.docks[f.dock][1] - me.y) < BOARD - 0.3) ?? null);
/** Ändert die Position der Figur, ohne dass die Kamera springt. */
function hop(change) { const [x, y, z] = [me.x, me.y, me.z]; change(); if (state.follow) drift = [drift[0] + x - me.x, drift[1] + y - me.y, drift[2] + z - me.z]; }
const SEATING = [7, 4, 6, 8, 3, 5, 10, 1, 9, 11, 0, 2]; // die mittleren Plätze zuerst
function board(f) {
  const taken = (list) => new Set(list.map((o) => o.seat)), used = taken([...guests.values()].map((o) => o.ride).filter((o) => o?.ferry === f));
  const locals = taken(world.filter((o) => o.kind === 'villager' && o.ride?.k === f.index).map((o) => o.ride));
  const seat = SEATING.find((i) => !used.has(i) && !locals.has(i)) ?? SEATING.find((i) => !used.has(i)); // zur Not macht ein Bewohner Platz
  boarding = null;
  if (seat === undefined) { hint('Diese Fähre ist voll.'); return; }
  hop(() => me.board(f, seat)); held.clear(); follow();
}
/** Steigt aus, sofern die Fähre an einem Steg liegt. */
function ashore() {
  if (farm?.mine()) { farm.leave(); return true; }
  const { dock } = me.ride.ferry;
  if (dock === null) { hint('Aussteigen geht erst am nächsten Steg.'); return false; }
  hop(() => me.put(...map.nearest(...line.docks[dock])));
  return true;
}
/** Fährt vor oder auf dem Steg: Text unten links und der Knopf dazu. */
function ferryNote() {
  const seat = farmNote(), engine = farm?.near();
  const at = pierHere(), here = ferryHere() ?? engine, button = $('ride'), dock = me.ride?.ferry.dock;
  button.hidden = !(here || (me.ride && dock !== null));
  const word = me.ride ? 'Aussteigen' : 'Einsteigen';
  if (button.textContent !== word) button.textContent = word;
  if (seat) return seat;
  if (me.ride) return dock === null ? `Fähre nach ${land.towns[me.ride.ferry.next].name}` : `Steg ${land.towns[dock].name}`;
  if (at < 0) return null;
  const minutes = line.wait(ferryClock(), at) * 20 / 60;
  return minutes === 0 ? 'Fähre ist da' : minutes < 0.8 ? 'Fähre kommt gleich' : `Fähre in ${Math.round(minutes)} Min.`;
}

// --- Was ist das? Ein Kärtchen am Mauszeiger oder beim langen Drücken ----------------

const bonds = acquaintances();
let point = null, asked = 0, counted = 0, shown = ''; // point: Stelle unter Maus oder Finger {x, y, since, touch}
/** Wem man über den Weg läuft, den kennt man irgendwann. */
function friendsNear(now) {
  if (now - counted < 1000 || known === undefined || document.querySelector('dialog[open]')) return;
  counted = now; bonds.pass(state.seed, me, world.filter((o) => o.kind === 'villager'));
}
function inform(now) {
  if (point && now - asked < 120) return;
  asked = now;
  const card = $('info'), off = !point || me.play || stroke || turnStart >= 0 || (fingers.size && !point.touch) || document.querySelector('dialog[open]');
  const k = (devicePixelRatio || 1) / scale;
  let find = null;
  if (!off) {
    g.project(state.x, state.y, 0);
    const [x, y] = g.ground(point.x * k - g.px, point.y * k - g.py);
    find = under({ g, world, land, map, guests: guests.values(), time, snow }, point.x * k, point.y * k, [state.x + x, state.y + y]);
    if (find?.plain && !point.touch && now - point.since < 500) find = null;
  }
  card.hidden = !find;
  if (!find) { shown = ''; return; }
  const { title, sub, lines: facts, bond } = describe(find.o, { world, land, bond: (v) => bonds.bond(state.seed, v), level: (v) => bonds.level(state.seed, v), manor: farm }), host = inviter(), lines = host && (find.o === host || find.o === host.who.house) ? [...facts, find.o === host ? 'Hat dich zu sich eingeladen' : 'Hier bist du eingeladen'] : facts, text = JSON.stringify([title, sub, lines, bond]);
  if (text !== shown) {
    shown = text;
    const row = (tag, value) => Object.assign(document.createElement(tag), { textContent: value });
    card.replaceChildren(row('b', title), ...[sub, ...lines].filter(Boolean).map((l) => row('span', l)), ...(bond ? [row('i', bond)] : []));
  }
  // Neben dem Zeiger, beim Finger darüber, immer ganz im Bild
  const w = card.offsetWidth, h = card.offsetHeight, right = point.x + 16 + w > innerWidth - 6;
  const x = point.touch ? point.x - w / 2 : right ? point.x - w - 12 : point.x + 16, y = point.touch ? (point.y - h - 40 > 6 ? point.y - h - 40 : point.y + 40) : point.y + 18 + h > innerHeight - 6 ? point.y - h - 10 : point.y + 18;
  card.style.translate = `${Math.round(Math.max(6, Math.min(innerWidth - w - 6, x)))}px ${Math.round(Math.max(6, y))}px`;
}

// --- Garten: Beete neben dem Haus, siehe garden.js. Allein im Browser gemerkt, auf gemeinsamen Inseln beim Haus auf dem Server ---

let pouring = 0; // bis wann die Gießkanne zu sehen ist
const patch = $('patch'), seeds = Object.entries(PLANTS).map(([k, { name }]) => Object.assign(document.createElement('button'), { type: 'button', textContent: name, onclick: () => garden('saat', k) }));
seeds.forEach((b, i) => { b.dataset.k = Object.keys(PLANTS)[i]; });
patch.querySelector('.tools').prepend(...seeds);
const wetSky = (lage) => lage === 'regen' || lage === 'sturm';
const clock = () => Date.now() + (shared?.offset ?? 0);
const dry = (o) => o.plots.some((p) => p && !p.wet && p.stage < 3), ripe = (o) => o.plots.some((p) => p?.stage === 3);
/** Der bewohnte Garten, neben dem man steht. */
const patchHere = () => (decor.on || me.ride || g.room || (shared && !shared.inside) ? undefined
  : patches.find((o) => o.house.owned && Math.hypot(Math.max(0, Math.abs(me.x - o.x) - o.w / 2), Math.max(0, Math.abs(me.y - o.y) - o.d / 2)) < 1.2));
/** Rechnet aus, wie weit alles gewachsen ist. Allein gießt der Regen, solange das Spiel offen ist; auf gemeinsamen Inseln folgt er aus der Uhr. */
function sprout() {
  const now = clock(), house = !shared && wetSky(kind) && ownHouse();
  if (house && tend(house.beds, { i: -1, a: 'giess' }, now)) remember(HOME, JSON.stringify(nest));
  const rain = shared ? (ms) => wetSky(forecast(hoursAt(ms, shared.epoch), state.seed)) : undefined;
  for (const o of patches) o.plots = o.house.owned && o.house.beds ? plots(o.house.beds, now, rain, shared?.epoch) : Array(PLOTS).fill(null);
}
/** Geerntetes kommt in den Korb. */
function gather(list) {
  if (!list.length) return;
  for (const { k } of list) put(basket, k);
  keepBasket(); hint(`Im Korb: ${contents(basket)}`);
}
/** Eine Handlung am Garten, neben dem man steht: a und k wie bei tend(). */
function garden(a, k) {
  const o = patchHere();
  if (!o) return;
  const list = a === 'saat' || a === 'giess' ? [-1] : o.plots.flatMap((p, i) => (p?.stage === 3 ? [i] : []));
  if (a === 'saat' && !o.plots.includes(null)) { hint('Alle Beete sind bepflanzt.'); return; }
  if (a === 'saat' && k === RARE) {
    if (seedsLeft() < 1) return;
    if (shared) { sown = performance.now() < sowed + 4000 ? sown + 1 : 1; sowed = performance.now(); } else keepSeeds(seedbag - 1);
  }
  if (a === 'ernte' && !shared) gather(list.map((i) => o.house.beds[i]));
  for (const i of list) {
    if (!shared) tend(o.house.beds, { i, a, k }, clock(), true);
    else if (!shared.net.tend(vacant().indexOf(o.house), { i, a, k })) { hint('Gerade keine Verbindung.'); return; }
  }
  if (!shared) { remember(HOME, JSON.stringify(nest)); grown = 0; }
  if (a === 'giess') { pouring = performance.now() + 1600; me.walkTo([me.x, me.y]); audio?.plop([o.x, o.y]); }
}
function leavePatch() { if (patch.hidden) return; patch.hidden = true; document.body.classList.remove('buying'); if (patch.contains(document.activeElement)) canvas.focus(); }
/** Knopf unten links und die Leiste, einmal je Bild. */
function gardenNote(here, now) {
  if (now > grown) { sprout(); grown = now + 500; }
  const o = here ? undefined : patchHere(), word = !o ? '' : o.house.yours ? 'Garten' : dry(o) ? 'Gießen' : '';
  $('garden').hidden = !word;
  if (word) setText($('garden'), word);
  if (patch.hidden) return;
  if (!o?.house.yours) { leavePatch(); return; }
  const free = o.plots.filter((p) => !p).length, thirsty = dry(o);
  setText(patch.querySelector('[data-beds]'), `${free ? `${free} von ${PLOTS} Beeten frei` : 'Alle Beete bepflanzt'}${thirsty ? ', die Erde ist trocken' : ripe(o) ? ', etwas ist reif' : ''}${contents(basket) ? `. Im Korb: ${contents(basket)}` : ''}`);
  for (const b of seeds) { const rare = b.dataset.k === RARE; b.disabled = !free || (rare && seedsLeft() < 1); if (rare) { b.hidden = seedbag < 1; setText(b, `${PLANTS[RARE].name} (${Math.max(0, seedsLeft())})`); } }
  patch.classList.toggle('rare', seedbag > 0);
  patch.querySelector('[data-water]').disabled = !thirsty; patch.querySelector('[data-pick]').disabled = !ripe(o);
}
$('garden').onclick = () => {
  const o = patchHere();
  if (!o) return;
  if (!o.house.yours) { garden('giess'); canvas.focus(); return; }
  showBox(null); held.clear(); patch.hidden = false; document.body.classList.add('buying'); follow();
  patch.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
};
patch.querySelector('[data-water]').onclick = () => garden('giess');
patch.querySelector('[data-pick]').onclick = () => garden('ernte');
patch.querySelector('[data-leave-patch]').onclick = leavePatch;
addEventListener('keydown', (e) => { if (e.key === 'Escape') leavePatch(); });

// --- Suppe kochen am eigenen Ofen und Blumen verschenken, siehe harvest.js ----

// --- Strandgut und Sternschnuppen, siehe beach.js und stars.js ----

let merchant = null, bound = false, harbored = null, horizon = 0; // Händlerboot; geht man gerade hin; letzter Stand und ab wann davon erzählt wird
let sands = null, strand = 0, heading = null, star = null; // Stellen am Strand; wann wieder nach der Flut gesehen wird; Fund, zu dem man gerade geht; letzte Sternschnuppe {id, until, wished}
const bottle = $('bottle');
/** Legt den Strand neu aus. */
function strew() {
  sands ??= shore(land, map, HALF);
  world = world.filter((o) => o.kind !== 'find');
  for (const o of washed(sands, state.seed, tide.n, tide.stars)) if (!tide.got.includes(o.i)) world.push(findObject({ ...o, z: land.height(o.x, o.y) }));
}
function beachNote(here, now) {
  if (now > strand) {
    strand = now + 1000;
    const was = tide.stars, news = tideTurn(tide, { isle: `${shared ? shared.epoch : 'allein'}:${state.seed}`, hours: now24(), now: Date.now(), fixed: !!shared });
    if (news) keepTide();
    if (news === 'new' || !sands) strew();
    if (news === 'new' && tide.stars) hint(tide.stars === 1 ? 'Irgendwo am Strand glitzert etwas.' : 'Irgendwo am Strand glitzert es.');
  }
  const o = here || me.ride || decor.on ? null : findHere();
  $('lift').hidden = !o;
  if (o) setText($('lift'), o.tree && world.some((q) => q !== o && q.tree === o.tree) ? 'Alles aufheben' : `${o.name} aufheben`);
  if (heading && (!world.includes(heading) || (!me.target && !me.moving && o !== heading))) heading = null;
  if (heading && o === heading && !me.moving) pickUp(o);
  if (!bottle.hidden && me.moving) leaveBottle();

  const fall = here ? null : meteor(now24(), state.seed + (shared ? 0 : tide.n), sky.cover);
  if (fall) {
    if (fall.id !== star?.id) { star = { id: fall.id, until: now + 8000, wished: false }; audio?.glint(null, true); }
    g.project(state.x, state.y, 0);
    streak(g, fall, state.seed, g.pc + 40, calm.matches);
  }
  $('wish').hidden = !star || star.wished || now > star.until || !!here || !!me.ride || tide.wish >= WISHES;
}
/** Fund, neben dem man steht. */
function findHere() {
  let best = null, least = 0.9;
  for (const o of world) if (o.kind === 'find' && (!o.tree || o.landed)) { const d = Math.hypot(o.x - me.x, o.y - me.y) * (o.tree ? 0.5 : 1); if (d < least) { least = d; best = o; } }
  return best;
}
function pickUp(o) {
  heading = null;
  if (o.tree) { gatherUp(o.tree); return; }
  if (!spare(found, o.k)) { hint(`Mehr ${FINDS[o.k].n} kannst du nicht tragen.`); return; }
  found[o.k]++; tide.got.push(o.i); keepFound(); keepTide();
  world = world.filter((q) => q !== o); audio?.glint([o.x, o.y], o.k === 'star');
  if (o.k === 'bottle') {
    const { from, text } = message(state.seed, tide.n);
    setText(bottle.querySelector('[data-from]'), `Flaschenpost von ${from}`); setText(bottle.querySelector('[data-text]'), text);
    showBox(null); held.clear(); bottle.hidden = false; document.body.classList.add('buying'); follow(); me.walkTo([me.x, me.y]);
    bottle.querySelector('button').focus({ preventScroll: true });
  } else hint(o.k === 'star' ? 'Ein Sternsplitter! Er leuchtet auch bei dir zu Hause.' : `Gesammelt: ${listing(found)}`);
}
function leaveBottle() { if (bottle.hidden) return; bottle.hidden = true; document.body.classList.remove('buying'); if (bottle.contains(document.activeElement)) canvas.focus(); }
bottle.querySelector('button').onclick = leaveBottle;
addEventListener('keydown', (e) => { if (e.key === 'Escape') leaveBottle(); });
$('lift').onclick = () => { const o = findHere(); if (o) pickUp(o); if (bottle.hidden) canvas.focus(); };
$('wish').onclick = () => {
  if (!star || star.wished || tide.wish >= WISHES) return;
  star.wished = true; tide.wish++; keepTide(); me.walkTo([me.x, me.y]);
  say(me, 'Ich wünsche mir … ach, das verrate ich nicht.', true); audio?.glint([me.x, me.y], true);
  hint('Dein Wunsch ist unterwegs. Schau morgen früh am Strand nach.'); canvas.focus();
};

// --- Museum, siehe museum.js. Fische für das Museum kommen in den Eimer, siehe fish.js ----

let shelf = [], pail = {}, museum = {}, handing = 0; // alle Museen im Browser, Eimer, Bestand dieser Insel; bis wann eine Antwort vom Server aussteht
try { shelf = cleanShelf(JSON.parse(recall(MUSEUM))); } catch { /* unlesbar: leere Museen */ }
try { pail = cleanPail(JSON.parse(recall(PAIL))); } catch { /* unlesbar: leerer Eimer */ }
const gallery = () => world.find((o) => o.type === 'museum');
/** Stellt den Bestand aus. */
function display(got) {
  museum = got;
  const house = gallery(), items = Object.entries(got).map(([k, by]) => ({ k, by }));
  if (!house || JSON.stringify(house.items ?? []) === JSON.stringify(items)) return;
  house.room.show(items); house.items = items; house.stale = true;
  if (g.room === house.room) fit(house);
}
function museumNote(here, now) {
  const k = here?.owner.type === 'museum' && !me.ride ? offers(museum, found, pail)[0] : undefined;
  $('donate').hidden = !k; $('donate').disabled = now < handing;
  if (k) { setText($('donate'), `${exhibitName(k)} schenken`); $('donate').dataset.k = k; }
}
$('donate').onclick = () => {
  const { k } = $('donate').dataset;
  if (!offers(museum, found, pail).includes(k)) return;
  if (shared) { if (shared.net.donate(k)) handing = performance.now() + 2000; else hint('Gerade keine Verbindung.'); }
  else { const got = { ...museum }; accept(got, k, state.look.name); museumOf(shelf, state.seed); shelf.at(-1).got = got; remember(MUSEUM, JSON.stringify(shelf)); donated(got, k, me); }
  canvas.focus();
};
/** Jemand hat dem Museum etwas geschenkt. */
function donated(got, k, who) {
  display(got); handing = 0;
  if (!who || !EXHIBITS.includes(k)) return;
  if (who !== me) { hint(`${who.look.name || 'Jemand'} hat dem Museum etwas geschenkt: ${exhibitName(k)}`); return; }
  if (pail[k]) { delete pail[k]; remember(PAIL, JSON.stringify(pail)); } else if (found[k]) { found[k]--; keepFound(); }
  audio?.glint([me.x, me.y], true); hint(`${exhibitName(k)} steht jetzt im Museum, mit deinem Namen auf dem Schild.`.replace(/steht/, FISH[k] ? 'schwimmt' : BUGS[k] ? 'sitzt' : 'steht'));
  const host = folk.find((v) => v.who.house === gallery() && v.place.of === gallery() && !v.busy);
  if (host) respond(host, [thankful(k)], performance.now() - 600);
}
/** Ein Fisch ist an Land. Was dem Museum fehlt, kommt mit, alles andere darf wieder schwimmen. */
function landed(k) {
  if (museum[k] || pail[k]) { hint(`${FISH[k].one}! Du lässt ${/^Eine /.test(FISH[k].one) ? 'sie' : 'ihn'} wieder schwimmen.`); return; }
  pail[k] = 1; remember(PAIL, JSON.stringify(pail));
  hint(`${FISH[k].one}! So etwas hat das Museum noch nicht, ab in den Eimer.`);
}

// --- Insekten und Kescher, siehe bugs.js ----

let swarm = null, quarry = null, swing = null; // Stellen auf dieser Insel; Insekt, dem man nachgeht {o, k, next}; Schwung {o, k, turn, at, until}
const REACH = 1.5, SWING = 480; // so weit reicht der Kescher, so lange dauert es in Millisekunden
function hatch() {
  swarm = haunts(world, land, map, HALF, state.seed).map((o, i) => haunt({ ...o, z: land.height(o.x, o.y) }, i, state.seed));
  world.push(...swarm);
}
const reaches = (o) => !!o.p && Math.hypot(o.p[0] - me.x, o.p[1] - me.y) < REACH;
function bugNote(here, now, env) {
  if (!swarm) hatch();
  for (const o of swarm) if (g.sees(o) || o === quarry?.o || o === swing?.o) o.settle(g, env, shift(o.i, time)); else o.p = null;
  const idle = !here && !me.ride && !decor.on && !me.pose;
  let near = null, least = REACH;
  if (idle) for (const o of swarm) if (o.p) { const d = Math.hypot(o.p[0] - me.x, o.p[1] - me.y); if (d < least) { least = d; near = o; } }
  $('catch').hidden = !near && !swing; $('catch').disabled = !!swing;
  if (near) setText($('catch'), `${near.name} fangen`);
  if (quarry) { // dem Insekt nach, es fliegt ja weiter
    const { o, k } = quarry;
    if (o.k !== k || !idle) quarry = null;
    else if (reaches(o)) { quarry = null; swoop(o, now); }
    else if (now > quarry.next) { quarry.next = now + 600; me.walkTo(map.nearest(o.p[0], o.p[1])); }
  }
  if (swing && now > swing.until) { const { o, k, turn } = swing; swing = null; if (idle) netted(o, k, turn); }
}
function swoop(o, now) {
  if (swing) return;
  me.walkTo([me.x, me.y]); me.face(o.p[0], o.p[1]);
  swing = { o, k: o.k, turn: shift(o.i, time), at: now, until: now + SWING }; audio?.swish([me.x, me.y]);
}
/** Der Kescher ist unten: Ist etwas darin? Was fliegt, entwischt manchmal. */
function netted(o, k, turn) {
  const there = o.k === k && reaches(o);
  o.gone = turn;
  if (!there || (BUGS[k].flies && Math.random() < 0.22)) { hint(`Daneben! Schon ist ${it(k) === 'ihn' ? 'er' : it(k)} weg.`); return; }
  audio?.glint([me.x, me.y]);
  if (museum[k] || pail[k]) { hint(`${one(k)}! Du schaust ${it(k)} dir an und lässt ${it(k)} wieder frei.`); return; }
  pail[k] = 1; remember(PAIL, JSON.stringify(pail));
  hint(`${one(k)}! So etwas hat das Museum noch nicht, ab ins Glas.`);
}
$('catch').onclick = () => {
  const list = (swarm ?? []).filter(reaches).sort((a, b) => Math.hypot(a.p[0] - me.x, a.p[1] - me.y) - Math.hypot(b.p[0] - me.x, b.p[1] - me.y));
  if (list[0]) { quarry = null; swoop(list[0], performance.now()); }
  canvas.focus();
};

// --- Bäume schütteln, siehe shake.js ----

let grove = [], shaken = '', orchardAt = 0; // alle Bäume in fester Reihenfolge; Tag, für den picked stimmt; wann wieder nachgesehen wird
let climb = null, shaking = null, jolt = null; // Baum, zu dem man geht; eigenes Schütteln {o, until, drops}; welcher Baum gerade wackelt {o, at}
let fruit = cleanFruit(null), orchard = cleanOrchard(null);
try { fruit = cleanFruit(JSON.parse(recall(FRUITS))); } catch { /* unlesbar: leere Taschen */ }
try { orchard = cleanOrchard(JSON.parse(recall(ORCHARD))); } catch { /* unlesbar: alles hängt wieder */ }
const keepFruit = () => remember(FRUITS, JSON.stringify(fruit)), keepOrchard = () => remember(ORCHARD, JSON.stringify(orchard));
const RATTLE = 950, trunk = (o) => 0.1 + o.r * 0.15; // so lange wird geschüttelt, in Millisekunden; so dick ist der Stamm
/** Baum, an dessen Stamm man steht. */
function treeHere() {
  let best = null, least = Infinity;
  for (const o of grove) { const d = Math.hypot(o.x - me.x, o.y - me.y) - trunk(o); if (d < 0.75 && d < least) { least = d; best = o; } }
  return best;
}
/** Steht der getippte Punkt p für den Stamm von o, oder hängt Obst daran? */
const meant = (o, p) => (!o.picked && bears(o.x, year.kind)) || [0.2, 0.6, 1, 1.4, 1.8].some((up) => Math.hypot(p[0] + g.F[0] / g.F[2] * up - o.x, p[1] + g.F[1] / g.F[2] * up - o.y) < trunk(o) + 0.15);
function rattle(o, now) { jolt = { o, at: now }; world.push(flurry(o, { ...year }, time)); audio?.rustle([o.x, o.y]); }
function shakeTree(o) {
  const now = performance.now(), first = !o.picked;
  climb = null; if (shaking) return;
  me.walkTo([me.x, me.y]); me.face(o.x, o.y); rattle(o, now);
  const drops = first ? falls(o.x, grove.indexOf(o), state.seed, tide.n, year.kind) : [], toward = Math.atan2(g.F[1], g.F[0]), s = o.r / 2.4;
  drops.forEach((k, i) => { // auf die Seite, die man sieht, sonst liegt es hinter dem Stamm
    for (let tries = 0; tries < 12; tries++) {
      const a = toward + (Math.random() - 0.5) * 2.6, d = trunk(o) + 0.45 + Math.random() * 0.9, x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d;
      if (!map.free(x, y) && tries < 11) continue;
      const [px, py] = map.nearest(x, y);
      world.push(windfall({ k, i, x: px, y: py, z: land.height(px, py), from: [o.x + Math.cos(a) * 1.3 * s, o.y + Math.sin(a) * 1.3 * s, 2.5 * s], born: time + 0.25 + i * 0.16, tree: o })); break;
    }
  });
  o.picked = true;
  if (first) { orchard.got.push(grove.indexOf(o)); keepOrchard(); }
  shaking = { o, until: now + RATTLE, first, drops };
}
function shakeNote(here, now) {
  if (now > orchardAt && tide.isle) { // ein neuer Morgen: Es hängt wieder etwas
    orchardAt = now + 1000;
    if (renew(orchard, tide)) keepOrchard();
    const day = `${orchard.isle}:${orchard.n}`;
    if (day !== shaken) { shaken = day; const got = new Set(orchard.got); grove.forEach((o, i) => { o.picked = got.has(i); }); }
  }
  world = world.some((o) => o.kind === 'flurry' && o.until < time) ? world.filter((o) => o.kind !== 'flurry' || o.until >= time) : world;
  for (const o of world) if (o.tree && !o.landed && time > o.down) { o.landed = true; audio?.thud([o.x, o.y]); }
  for (const o of guests.values()) { // Mitspieler schütteln auch; ihr Obst sehen nur sie
    if (!o.shakes || o.moving) continue; // erst ankommen lassen
    o.shakes = false;
    const t = grove.reduce((a, t) => (!a || Math.hypot(t.x - o.x, t.y - o.y) < Math.hypot(a.x - o.x, a.y - o.y) ? t : a), null); if (t && Math.hypot(t.x - o.x, t.y - o.y) < 3) { o.face(t.x, t.y); rattle(t, now); }
  }
  const idle = !here && !me.ride && !decor.on && !me.pose, o = idle && !me.moving ? treeHere() : null;
  $('shake').hidden = !o && !shaking; $('shake').disabled = !!shaking;
  if (climb) { if (!idle || (!me.target && !me.moving && o !== climb)) climb = null; else if (o === climb) shakeTree(o); }
  if (shaking && now > shaking.until) {
    const { first, drops } = shaking; shaking = null;
    if (!drops.length) hint(first ? 'Nur ein wenig Geraschel. Hier fällt nichts herunter.' : 'Hier fällt heute nichts mehr herunter. Morgen wieder.');
  }
}
/** Ausschlag für die Grafikkarte; schwingt von selbst aus. */
function joltNow(now) {
  const t = jolt ? (now - jolt.at) / 1000 : 9;
  if (t > 1.6 || calm.matches) { if (t > 1.6) jolt = null; return undefined; }
  const l = Math.hypot(g.R[0], g.R[1]);
  return { at: [jolt.o.x, jolt.o.y, ownOf(jolt.o.x) * 6.2832, Math.sin(t * 30) * 0.24 * Math.min(1, t * 8) * (t < 0.8 ? 1 : Math.max(0, 1.6 - t) / 0.8)], way: [g.R[0] / l, g.R[1] / l] };
}
/** Hebt alles auf, was unter diesem Baum liegt. */
function gatherUp(tree) {
  heading = null;
  const got = {}, full = new Set();
  let bug = null;
  for (const o of world) if (o.tree === tree && o.landed) {
    if (BUGS[o.k]) bug = o.k; else if (fits(fruit, o.k)) { fruit[o.k]++; got[o.k] = (got[o.k] ?? 0) + 1; } else { full.add(o.k); continue; }
    o.taken = true;
  }
  world = world.filter((o) => !o.taken); keepFruit();
  const list = Object.entries(got).map(([k, n]) => amount(k, n));
  if (list.length || bug) audio?.glint([me.x, me.y]);
  const words = [list.length ? `Eingesteckt: ${list.join(', ')}.` : '', full.size ? `Mehr ${[...full].map((k) => FRUIT[k].n).join(' und ')} kannst du nicht tragen.` : ''];
  if (bug) {
    if (museum[bug] || pail[bug]) words.push(`${one(bug)} war auch dabei und krabbelt davon.`);
    else { pail[bug] = 1; remember(PAIL, JSON.stringify(pail)); words.push(`${one(bug)} war auch dabei! So etwas hat das Museum noch nicht, ab ins Glas.`); }
  }
  hint(words.filter(Boolean).join(' '));
}
$('shake').onclick = () => { const o = treeHere(); if (o) shakeTree(o); canvas.focus(); };

// --- Händlerboot, siehe trader.js ----

const stand = $('trade'), lots = [...stand.querySelectorAll('[data-offer]')];
/** Nah genug am Händler, um zu tauschen? */
const atTrader = (here) => merchant?.state === 'da' && !here && !me.ride && !decor.on && Math.hypot(merchant.plan.spot[0] - me.x, merchant.plan.spot[1] - me.y) < 2.8;
const lotsHere = () => bargains(state.seed, tide.n, trade);
function leaveTrade() { if (stand.hidden) return; stand.hidden = true; document.body.classList.remove('buying', 'trading'); resize(); if (stand.contains(document.activeElement)) canvas.focus(); }
function showLots() {
  const list = lotsHere(), asked = list.flatMap((o) => Object.keys(o.price)), have = listing(Object.fromEntries(Object.entries(found).filter(([k]) => asked.includes(k)))); // nur, was gerade gefragt ist
  setText(stand.querySelector('[data-purse]'), have ? `Du hast ${have}.` : 'Passendes findest du am Strand, jeden Morgen neu.');
  const k = barter(fruit), b = stand.querySelector('[data-barter]');
  b.hidden = !k; if (k) setText(b, `${amount(k, DEAL)} gegen 1 ${FINDS[FRUIT[k].swap].name}`);
  list.forEach((o, i) => { const gone = trade.got.includes(o.k); setText(lots[i], gone ? `${WARES[o.k].name}\ngehört jetzt dir` : `${WARES[o.k].name}\n${costs(o.price).join('\n')}`); lots[i].classList.toggle('short', !!snag(o, found, trade)); });
}
function openTrade() {
  const visit = `${tide.isle}:${tide.n}`;
  if (trade.when !== visit) { trade.when = visit; trade.got = []; keepTrade(); }
  bound = false; me.walkTo([me.x, me.y]); me.face(merchant.x, merchant.y); showBox(null); held.clear();
  setText(stand.querySelector('[data-line]'), `${merchant.name}: ${cry(state.seed, tide.n)}`);
  showLots(); stand.hidden = false; document.body.classList.add('buying', 'trading'); resize(); follow(); lots[0].focus({ preventScroll: true });
}
function tradeNote(here, now) {
  const near = atTrader(here);
  $('deal').hidden = !near;
  if (!stand.hidden && (!near || me.moving)) { if (!near && merchant.state === 'geht') hint('Das Händlerboot legt ab. Übermorgen kommt es wieder.'); leaveTrade(); }
  if (bound && near && !me.moving) openTrade();
  if (bound && !me.target && !me.moving) bound = false;
  if (now < horizon || !merchant || (shared && !shared.inside)) return;
  const was = harbored; harbored = merchant.state ?? 'weg';
  if (harbored === was || harbored === 'geht' || harbored === 'weg' || (was === 'kommt' && harbored === 'da')) return;
  const { x, y } = world.filter((o) => o.kind === 'pier').at(-1), town = land.towns.reduce((a, t) => (Math.hypot(t.x - x, t.y - y) < Math.hypot(a.x - x, a.y - y) ? t : a)).name;
  hint(harbored === 'kommt' ? `Das Händlerboot kommt! Es legt am Steg von ${town} an.` : `Heute liegt das Händlerboot am Steg von ${town}.`);
}
for (const b of lots) b.onclick = () => {
  const o = lotsHere()[b.dataset.offer], why = snag(o, found, trade), say = stand.querySelector('[data-line]');
  if (why) { setText(say, `${merchant.name}: ${why}`); return; }
  swap(o, found, trade); keepFound(); keepTrade(); audio?.glint([me.x, me.y], true); showLots();
  const { wear, name } = WARES[o.k];
  if (wear) { // gleich anziehen
    const look = cleanLook({ ...state.look, [wear[0]]: wear[1] });
    me.dress(look); state.look = look; remember(LOOK, JSON.stringify(look)); if (shared?.inside) shared.net.look(look);
  }
  setText(say, `${merchant.name}: ${wear ? `${name}, steht dir gut! Wechseln kannst du bei deiner Figur.` : ownHouse() ? `${name}, gute Wahl! Liegt zu Hause beim Einrichten bereit.` : `${name}, gute Wahl! Zum Hinstellen brauchst du nur noch ein Haus.`}`);
};
stand.querySelector('[data-barter]').onclick = () => {
  const k = barter(fruit), to = k && FRUIT[k].swap, say = stand.querySelector('[data-line]');
  if (!k) return;
  if (!spare(found, to)) { setText(say, `${merchant.name}: Mehr ${FINDS[to].n} kannst du doch gar nicht tragen!`); return; }
  fruit[k] -= DEAL; found[to]++; keepFruit(); keepFound(); audio?.glint([me.x, me.y]); showLots();
  setText(say, `${merchant.name}: ${k === 'twig' ? 'Brennholz kann man an Bord immer brauchen.' : 'Frisches Obst auf See, wunderbar!'}`);
};
$('deal').onclick = openTrade;
stand.querySelector('[data-leave-trade]').onclick = leaveTrade;
addEventListener('keydown', (e) => { if (e.key === 'Escape') leaveTrade(); });

let sipping = 0, giving = 0, handed = 0, near = null, gifts = 0; // bis wann Teller und Strauß zu sehen sind; wen man gerade gegrüßt hat
/** Ofen, vor dem man in einem bewohnten Haus steht. */
function stoveHere(here) {
  const house = here?.owner, stove = !decor.on && house?.type === 'home' && house.owned && (!shared || shared.inside) && house.items.find((o) => o.k === 'stove');
  if (!stove) return null;
  const [x, y] = here.world(stove.x, stove.y);
  return Math.hypot(x - me.x, y - me.y) < 1.6 ? house : null;
}
function kitchenNote(here, now) {
  const house = stoveHere(here), hot = house && ready(house.soup, clock());
  const word = !house ? '' : house.soup ? (hot ? `${soupName(house.soup)} essen (${house.soup.n})` : 'Die Suppe kocht ...') : house.yours && recipe(basket) ? 'Suppe kochen' : '';
  $('cook').hidden = !word; $('cook').disabled = !!house?.soup && (!hot || now < sipping);
  if (word) setText($('cook'), word);
}
$('cook').onclick = () => {
  const house = stoveHere(map.roomAt(me.x, me.y)), deed = house && (house.soup ? { a: 'iss' } : { a: 'koch', v: recipe(basket) });
  if (!house) return;
  if (shared) { if (!shared.net.stew(vacant().indexOf(house), deed)) hint('Gerade keine Verbindung.'); }
  else if (stew(nest, deed, clock(), true)) { remember(HOME, JSON.stringify(nest)); served(house, nest.soup, deed.a, me); }
  canvas.focus();
};
/** Jemand hat gekocht oder gegessen; folks: ein Bewohner, der zu Gast ist. */
function served(house, soup, a, who, folks) {
  const was = house.soup;
  house.soup = soup;
  if (folks) { folks.sips = performance.now() + 7000; respond(folks, [tasty({ v: folks.id, from: folks.id }, was ?? soup)], performance.now() + 1500); return; }
  if (who === me && a === 'koch') { take(basket, soup.v); keepBasket(); hint(`${soupName(soup)} für vier, gleich ist sie fertig.`); }
  else if (who === me) { sipping = performance.now() + 5000; me.walkTo([me.x, me.y]); hint(soup ? 'Mmh, schön heiß!' : 'Mmh! Jetzt ist der Topf leer.'); }
  else if (house.yours && who && was && a === 'iss') hint(`${who.look.name || 'Jemand'} isst einen Teller ${soupName(was)} mit.`);
}
/** Nach einem Gruß kann man etwas verschenken: erst Blumen, sonst Obst. */
const present = () => FLOWERS.find((q) => basket[q]) ?? treat(fruit);
function giftNote(now) {
  const k = present();
  if (near && (now > near.until || !reachable(near.v) || near.v.asleep)) near = null;
  $('gift').hidden = !near || !k;
  if (near && k) setText($('gift'), `${(PLANTS[k] ?? FRUIT[k]).name} schenken`);
}
$('gift').onclick = () => {
  const k = present(), now = performance.now();
  if (!near || !k || (!FRUIT[k] && !take(basket, [k]))) return;
  const { v } = near;
  if (FRUIT[k]) { fruit[k]--; keepFruit(); handed = now + 2200; } else { keepBasket(); giving = now + 2200; }
  near = null;
  say(me, `Für dich, ${v.who.first}!`, true);
  thank(v, FRUIT[k] ? 'fruit' : 'flowers');
  respond(v, (FRUIT[k] ? relish : thanks)(v, k, gifts++, state.look.name, !bonds.gift(state.seed, v)), now);
  canvas.focus();
};

// --- Besuch: gute Bekannte kommen vorbei, während man zu Hause ist, siehe calls.js ----

const PATIENCE = 8 * 60e3, TARDY = 20; // so lange kommt nach einem Besuch keiner mehr, im Mittel vergehen so viele Sekunden, bis jemand aufbricht
let callers = null, wondered = 0, lonely = 0; // Taktgeber der Insel; wann zuletzt überlegt wurde; ab wann wieder jemand kommen darf
const now24 = () => state.day * 24 + state.hour;
const callNow = () => (callers?.calls ?? []).filter((c) => now24() >= c.from && now24() < c.to).map((c) => ({ ...c, call: c, guest: folk.find((v) => v.id === c.v), house: vacant()[c.n] })).filter((c) => c.guest && c.house);
/** Lädt ab und zu jemanden ein und lässt Gäste klopfen und essen, einmal je Bild. */
function callNote(here, now) {
  for (const { call, guest: v, house } of callNow()) {
    const near = v.busy && Math.hypot(v.x - house.door[0], v.y - house.door[1]) < 2.2;
    if (near && v.target.of === house && v.knocked !== call.from) { v.knocked = call.from; respond(v, [knock(call)], now - 1100); if (house.yours) { hint(`${v.who.first} kommt dich besuchen.`); bonds.greet(state.seed, v); audio?.knock(house.door); } }
    if (v.called && house.yours && v.stay > 14 && v.fed !== call.from && ready(house.soup, clock())) {
      v.fed = call.from;
      if (shared) shared.net.stew(call.n, { a: 'iss', v: v.id }); else if (stew(nest, { a: 'iss' }, clock(), true)) { remember(HOME, JSON.stringify(nest)); served(house, nest.soup, 'iss', null, v); }
    }
  }
  for (const { call, guest: v, house } of callNow()) if (v.called && house.yours && here === house.room && v.lodging.room && v.asked !== call.from && (call.to - now24()) * 20 < PARTING) {
    v.asked = call.from; thank(v, v.fed === call.from ? 'soup' : 'visit'); invitation = { seed: state.seed, name: fullName(v) }; remember(INVITED, JSON.stringify(invitation));
    hint(`${v.who.first} lädt dich ein. Das Haus ist auf der Karte rosa markiert.`);
  }
  for (const v of folk) if (v.sips && now > v.sips) v.sips = 0;
  if (now - wondered < 1000) return;
  wondered = now;
  const house = here?.owner, { feast, now: party } = feastAt({ day: state.day, hour: state.hour, season: year });
  if (!house?.yours || decor.on || now < lonely || (party && feast.id !== 'market') || (shared && !shared.inside) || document.hidden || Math.random() > 1 / TARDY) return;
  const n = vacant().indexOf(house);
  if (!awaits(callers.calls, n, now24())) return;
  const list = callers.visitors(n, state.hour).filter(({ person }) => bonds.level(state.seed, person) === 3), one = list[Math.floor(Math.random() * list.length)];
  if (!one) return;
  lonely = now + PATIENCE;
  if (shared) shared.net.call(one.v, one.way); else callers.calls = announce(callers.calls, { v: one.v, n, way: one.way }, now24()) ?? callers.calls;
}
/** Was Gäste im Raum gerade sagen, für overhear(). */
const smalltalk = () => callNow().flatMap(({ call, guest: who, house }) => { const line = who.called && house.room === g.room && !who.sips && murmur(call, house, who.stay, (call.to - now24()) * 20, !!who.lodging.room); return line ? [{ who, ...line }] : []; });

// --- Gegenbesuch: anklopfen und sich das Zuhause zeigen lassen, siehe invited.js. Den Rundgang sieht nur, wer eingeladen ist ----

let invitation = null, guided = null, turns = 0, seedbag = cleanSeeds(recall(SEEDS)), sown = 0, sowed = 0; // guided: Rundgang {v, steps, i, next}; sown: gesäte seltene Blumen, die der Server noch nicht bestätigt hat
try { invitation = cleanInvitation(JSON.parse(recall(INVITED))); } catch { /* unlesbar: keine */ }
/** Wer einen auf dieser Insel eingeladen hat. */
const inviter = () => (invitation?.seed === state.seed ? folk.find((v) => fullName(v) === invitation.name) : undefined);
const seedsLeft = () => seedbag - (performance.now() < sowed + 4000 ? sown : 0);
function keepSeeds(n) { seedbag = cleanSeeds(n); remember(SEEDS, seedbag); }
const expected = (v) => (callers?.calls ?? []).find((c) => c.v === v.id && c.n === OWN_HOME && now24() < c.to);
function endTour(done) {
  const { v } = guided;
  v.leads = null; guided = null;
  if (done) { invitation = null; try { localStorage.removeItem(INVITED); } catch { /* ohne Speicher auch gut */ } }
}
function tourNote(here, now) {
  const v = inviter(), house = v?.who.house, inside = !!v && here === house.room, call = v && expected(v);
  $('knock').hidden = !v || !!guided || !!call || decor.on || !!me.ride || (shared && !shared.inside) || !(inside || (!here && Math.hypot(house.door[0] - me.x, house.door[1] - me.y) < 1.8));
  if (!$('knock').hidden) setText($('knock'), inside ? 'Hallo rufen' : 'Anklopfen');
  if (guided && (guided.v !== v || !inside || !v.called)) endTour(guided.given);
  if (v?.called && call && !inside && !guided && v.opened !== call.from && Math.hypot(house.door[0] - me.x, house.door[1] - me.y) < 8) { v.opened = call.from; hint(`${v.who.first}: Komm rein, die Tür ist offen!`); }
  if (!guided && inside && v.called && call) {
    const seeds = !seedbag || Math.random() < 0.5;
    guided = { v, steps: tour(v, here.sights, state.look.name, turns++, seeds), i: 0, next: now + 600 };
  }
  if (!guided || now < guided.next) return;
  const step = guided.steps[guided.i++];
  if (!step) { bonds.greet(state.seed, v); endTour(true); return; }
  v.leads = step.sight ? map.nearest(...step.sight.at) : v.leads;
  respond(v, [step.text], now);
  guided.next = now + 3600 + step.text.length * 55;
  if (step.seeds) { guided.given = true; keepSeeds(seedbag + GIFT); hint(`${GIFT} Samen für ${PLANTS[RARE].name}! Pflanz sie in deinem Garten.`); }
}
$('knock').onclick = () => {
  const v = inviter(), way = v && callers.homecoming(v);
  if (!v) return;
  say(me, map.roomAt(me.x, me.y) ? `Hallo, ${v.who.first}!` : 'Klopf, klopf!', true); audio?.knock(v.who.house.door);
  const list = way === null ? null : awaitHome(callers.calls, { v: v.id, way }, now24());
  if (!list) hint(state.hour > 19 || state.hour < 8.5 ? 'Zu spät für einen Besuch. Komm am Tag wieder.' : `${v.who.first} ist gerade nicht da. Versuch es später noch einmal.`);
  else {
    if (!shared) callers.calls = list; else if (!shared.net.knock(v.id, way)) { hint('Gerade keine Verbindung.'); return; }
    if (v.place !== v.lodging || v.busy) hint(`${v.who.first} ist unterwegs und kommt gleich heim.`);
  }
  canvas.focus();
};

// --- Post: Briefe der Bewohner und Zettel der Mitspieler, siehe post.js. Gelesen wird am Briefkasten neben der eigenen Tür ----

const LULL = 6 * 60e3; // so lange schreibt nach einem Brief ohne Anlass keiner mehr
const letters = $('letters');
let post = cleanLetters(null), sorted = 0, chatty = Date.now() + LULL / 3, rung = 0, reading = null; // sorted: wann zuletzt nachgesehen; chatty: ab wann wieder geplaudert wird; rung: so viel Ungelesenes ist schon gemeldet; reading: Brief, den man liest
try { post = cleanLetters(JSON.parse(recall(POST))); } catch { /* unlesbar: leerer Kasten */ }
const keepPost = () => remember(POST, JSON.stringify(post));
function write(v, text, wait) { if (drop(post, { seed: state.seed, from: fullName(v), text, at: Date.now() + wait })) keepPost(); }
/** Ein Bewohner bedankt sich, der Brief kommt etwas später. */
function thank(v, why) { if (ownHouse() && !pending(post, state.seed, fullName(v))) write(v, grateful(why, Math.random()), 9e4); }
/** Zettel vom Server: gut aufheben, dann darf er sie vergessen. */
function slipsCame(slips) {
  for (const { name, text, at } of slips) drop(post, { seed: state.seed, from: cleanText(name) || 'Unbekannt', text, at: Date.now(), id: at });
  keepPost(); sorted = 0; shared.net.received(slips.at(-1).at);
}
/** Briefkasten eines bewohnten Hauses, neben dem man steht. */
const boxHere = (here) => (here || decor.on || me.ride || (shared && !shared.inside) ? undefined : vacant().find((o) => o.owned && o.postbox && (o.yours || shared) && Math.hypot(o.postbox[0] - me.x, o.postbox[1] - me.y) < 1.3));
/** Schreibt heute jemand ohne Anlass? */
function gossipNote(house) {
  const now = Date.now();
  if (!post.met.includes(state.seed)) { // zum Einzug grüßt, wer am nächsten wohnt
    const far = (v) => Math.hypot(v.who.house.x - house.x, v.who.house.y - house.y), v = folk.reduce((a, b) => (far(b) < far(a) ? b : a));
    post.met.push(state.seed); write(v, greeting(Math.random()), 2e4); keepPost();
    return;
  }
  if (now < chatty) return;
  chatty = now + LULL;
  const list = folk.filter((v) => bonds.level(state.seed, v) >= 2 && !pending(post, state.seed, fullName(v))), v = list[Math.floor(Math.random() * list.length)];
  if (!v) return;
  const { feast, now: party } = feastAt({ day: state.day, hour: state.hour, season: year }), soon = !party && state.hour >= 6 && state.hour < feast.from, plot = patches.find((o) => o.house === house);
  write(v, gossip(Math.random(), soon ? feast.id : null, !!plot && ripe(plot)), 0);
}
function leaveLetters() { if (letters.hidden) return; letters.hidden = true; reading = null; document.body.classList.remove('buying'); if (letters.contains(document.activeElement)) canvas.focus(); }
/** Zeigt den nächsten Brief, Ungelesenes zuerst. */
function read(next) {
  const list = inBox(post, state.seed, Date.now());
  reading = next ?? list[0];
  if (!reading) { leaveLetters(); return; }
  reading.seen = true; keepPost(); sorted = 0;
  setText(letters.querySelector('[data-from]'), `Von ${reading.from}`); setText(letters.querySelector('[data-text]'), reading.text);
  letters.querySelector('[data-next]').disabled = list.length < 2;
}
function postNote(here, now) {
  const house = ownHouse(), at = boxHere(here);
  if (now > sorted) {
    sorted = now + 1000;
    if (house) gossipNote(house);
    const mail = house ? inBox(post, state.seed, Date.now()).filter((o) => !o.seen).length : 0;
    for (const o of vacant()) o.mail = o === house ? mail : 0;
    if (mail > rung) hint(mail === 1 ? 'Du hast Post! Sie liegt im Briefkasten an deinem Haus.' : `Du hast Post! ${mail} Briefe liegen im Briefkasten.`);
    rung = mail;
  }
  if (!letters.hidden && !at?.yours) leaveLetters();
  const any = at?.yours && inBox(post, state.seed, Date.now()).length, word = !at ? '' : !at.yours ? 'Zettel einwerfen' : at.mail ? `Post lesen (${at.mail})` : any ? 'Briefkasten' : '';
  $('mail').hidden = !word;
  if (word) setText($('mail'), word);
}
$('mail').onclick = () => {
  const at = boxHere(map.roomAt(me.x, me.y));
  if (!at) return;
  if (!at.yours) { talk(true, at); return; }
  showBox(null); held.clear(); letters.hidden = false; document.body.classList.add('buying'); follow(); me.walkTo([me.x, me.y]);
  read();
  letters.querySelector('[data-leave-post]').focus({ preventScroll: true });
};
letters.querySelector('[data-next]').onclick = () => { const list = inBox(post, state.seed, Date.now()), i = list.indexOf(reading); read(list.find((o) => !o.seen) ?? list[(i + 1) % list.length]); };
letters.querySelector('[data-toss]').onclick = () => { post.list = post.list.filter((o) => o !== reading); keepPost(); read(); };
letters.querySelector('[data-leave-post]').onclick = leaveLetters;
addEventListener('keydown', (e) => { if (e.key === 'Escape') leaveLetters(); });

// --- Einkaufen: in der Bäckerei, siehe bakery.js. Beutel und Brot merkt sich der Browser ----

let shownHeld = ''; // was Mitspieler gerade in der Hand sehen
let purse = cleanPurse(null), bought = 0, chewing = 0, biting = 0; // bis wann an Brot und an Obst gekaut wird
try { purse = cleanPurse(JSON.parse(recall(PURSE))); } catch { /* unlesbar: neuer Beutel */ }
const counter = $('counter'), wares = [...counter.querySelectorAll('[data-buy]')];
const keepPurse = () => remember(PURSE, JSON.stringify(purse));
/** Wer in dieser Bäckerei gerade verkauft. */
const seller = (here) => world.find((v) => v.kind === 'villager' && v.who.house === here.owner && v.place.room === here && !v.busy && v.spot && !v.asleep);
const taler = (n) => `${n} Taler`;
function setText(el, text) { if (el.textContent !== text) el.textContent = text; }
function leaveShop() { if (counter.hidden) return; counter.hidden = true; document.body.classList.remove('buying'); if (counter.contains(document.activeElement)) canvas.focus(); }
/** Knöpfe unten links und der Ladentisch, einmal je Bild. */
function shopNote(here, now) {
  const shop = here?.owner.type === 'bakery', open = shop && !!seller(here);
  if (refill(purse)) keepPurse();
  if (!open && !counter.hidden) { leaveShop(); if (shop) hint('Feierabend! Morgen früh gibt es wieder Brot.'); }
  $('shop').hidden = !shop; $('shop').disabled = !open;
  setText($('shop'), open ? 'Einkaufen' : 'Gerade geschlossen');
  const k = holds(purse);
  const juicy = k ? null : treat(fruit);
  const own = shaking ? 'shake' : swing ? (now < swing.at + SWING * 0.4 ? 'net' : 'swoop') : quarry ? 'net' : now < pouring ? 'can' : now < giving ? 'posy' : now < sipping ? 'bowl' : now < chewing ? 'eat' : now < biting || now < handed ? 'fruit' : k ?? '';
  if (own !== shownHeld && shared?.inside) { shownHeld = own; shared.net.hold(own); }
  me.held = toyHeld(me, now) ?? own;
  $('eat').hidden = !k && !juicy;
  if (k) setText($('eat'), `${GOODS[k].eat} (${purse.bag[k]})`); else if (juicy) setText($('eat'), `${FRUIT[juicy].eat} (${fruit[juicy]})`);
  if (counter.hidden) return;
  setText(counter.querySelector('[data-purse]'), `Im Beutel: ${taler(purse.coins)}`);
  for (const b of wares) { const { name, price } = GOODS[b.dataset.buy]; setText(b, `${name}\n${taler(price)}`); if (b.dataset.buy === 'cake') b.hidden = !farm?.cake; }
  counter.classList.toggle('baked', !!farm?.cake);
}
$('shop').onclick = () => {
  const here = map.roomAt(me.x, me.y), host = here?.spots.find((s) => s.host);
  if (here?.owner.type !== 'bakery' || !seller(here)) return;
  showBox(null); held.clear(); counter.hidden = false; document.body.classList.add('buying');
  if (host) me.walkTo(map.nearest(...here.world(host.at[0], host.at[1] + 1.25))); // vor den Tisch
  follow(); wares[0].focus({ preventScroll: true });
};
for (const b of wares) b.onclick = () => {
  const here = map.roomAt(me.x, me.y), v = here && seller(here), k = b.dataset.buy, why = hurdle(purse, k);
  if (!v) return;
  if (why) { hint(why); return; }
  buy(purse, k); keepPurse();
  say(me, GOODS[k].ask, true);
  respond(v, [serve(v, k, bonds.level(state.seed, v), bought++, state.look.name)], performance.now());
  bonds.greet(state.seed, v);
};
counter.querySelector('[data-leave-shop]').onclick = leaveShop;
addEventListener('keydown', (e) => { if (e.key === 'Escape') leaveShop(); });
$('eat').onclick = () => {
  const now = performance.now(), k = treat(fruit);
  if (now < chewing || now < biting) return;
  if (eat(purse)) { chewing = now + 1800; keepPurse(); } else if (k) { fruit[k]--; biting = now + 1800; keepFruit(); }
  if (!holds(purse) && !treat(fruit)) canvas.focus();
};

// --- Grüßen: Bewohner antippen. Das sieht nur, wer grüßt; ihr Tagesablauf bleibt für alle gleich ----

const TALKING = 2.4, WAVING = 6; // so nah muss man zum Reden, so weit winken gute Bekannte (Kacheln)
let visit = null; // auf dem Weg zu {v, until, next}
const answers = new Map(), hailed = new Map(), waved = new Map(); // Bewohner -> laufende Antwort, wie oft gegrüßt, wann gewinkt
const reachable = (v) => v.spot && Math.hypot(v.spot[0] - me.x, v.spot[1] - me.y) < TALKING;
const mood = () => ({ people: world.filter((o) => o.kind === 'villager'), kind, season: year, total: state.day * 24 + state.hour, seed: state.seed, towns: land.towns, ferry: ferries.length > 0 });
function approachTo(v) {
  if (v.kind === 'pet') stopStroke();
  if (v.kind !== 'pet' && reachable(v)) { greet(v); return; }
  if (me.ride && !ashore()) return;
  boarding = null; visit = { v, until: performance.now() + 25000, next: 0 }; follow();
}
function greet(v) {
  const now = performance.now(), level = bonds.level(state.seed, v), turn = hailed.get(v) ?? 0;
  visit = null; hailed.set(v, turn + 1);
  const animal = v.kind === 'pet';
  say(me, animal ? `Na, ${v.who.first}!` : hello(v, level, state.hour), true);
  if (animal) { if (v.type === 'dog') audio?.cry('dog', [v.x, v.y]); petIt(v, level, now); }
  respond(v, animal ? purr(v, turn) : reply(v, level, turn, state.look.name, mood()), now);
  bonds.greet(state.seed, v);
  if (!animal) near = { v, until: now + 15000 };
  if (animal && level === 3 && !turn && !v.host && !ownHouse()) hint(`${v.who.first} würde gern bei dir wohnen. Dafür brauchst du auf dieser Insel ein eigenes Haus.`);
}
/** Lässt einen Bewohner gleich etwas antworten, Satz für Satz. */
function respond(v, texts, now) {
  let at = now + 1100;
  answers.get(v)?.bubble?.el.remove();
  answers.set(v, { shown: null, bubble: null, lines: texts.map((text) => { const from = at; at += 1600 + text.length * 55; return { text, from, until: at }; }) });
}
/** Streicheln: hinknien, das Tier genießt es und läuft danach eine Weile mit. */
let stroke = null; // {v, until, next}, nur das eigene; gezeigt wird strokes an jeder Figur
function petIt(v, level, now) {
  stroke = { v, until: now + (5 + level) * 1000, next: now + 500 };
  withPet(v, 'knie', { r: v.type === 'cat' && level > 1 });
}
function stopStroke() { if (!stroke) return; const { v } = stroke; stroke = null; withPet(v, v.follows ? 'mit' : 'weg'); }
/** Platz neben einem Tier, im Bild links oder rechts davon, damit man die Hand sieht. */
function beside(v) {
  const l = Math.hypot(g.R[0], g.R[1]), away = v.type === 'cat' ? 0.56 : 0.62, sides = [1, -1].map((s) => [v.x + g.R[0] / l * away * s, v.y + g.R[1] / l * away * s]);
  const far = (p) => Math.hypot(p[0] - me.x, p[1] - me.y);
  sides.sort((a, b) => far(a) - far(b));
  const room = map.roomAt(v.x, v.y), fits = (p) => map.free(...p) && map.roomAt(...p) === room;
  const round = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [v.x + Math.cos(i * Math.PI / 4) * away, v.y + Math.sin(i * Math.PI / 4) * away]).sort((a, b) => far(a) - far(b)); // zur Not von oben oder unten
  return sides.find((p) => fits(p) && !map.hidden([...p, v.z + 0.5], g.F, g.room)) ?? sides.find(fits) ?? round.find(fits) ?? map.nearest(v.x, v.y);
}
/** Geht zu einem Tier. Es wartet, sobald man nah ist. */
function crouch(v, now) {
  const near = Math.hypot(v.x - me.x, v.y - me.y);
  if (now > visit.until) { hint(`${v.who.first} mag gerade nicht.`); visit = null; return; }
  if (near < TALKING && !v.asleep) v.invite(now, 25, 2);
  if (near < 1.3 && visit.next && !me.target && !me.moving) { greet(v); return; }
  if (now > visit.next) { visit.next = now + 500; me.walkTo(beside(v)); }
}

// --- Tiere und Apportieren, siehe play.js. Auf gemeinsamen Inseln sehen es alle ---------------
// Jede Figur o trägt o.strokes {v, roll} und o.play (Hund, mit dem sie spielt), jedes Tier claim und holder.

const toys = new Map(); // Hund -> sein Stöckchen
const toyOf = (v) => toys.get(v) ?? toys.set(v, fetching(v, map)).get(v);
const bodies = () => [me, ...guests.values()], apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** Wer mit diesem Hund spielt, überall in derselben Reihenfolge. */
const team = (v) => bodies().filter((o) => o.play === v).sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
/** Wem ein Tier nachläuft; beim Spielen dem, der an der Reihe ist. */
function leader(v) { const t = team(v); return t.length ? (t.includes(v.holder) ? v.holder : t[0]) : v.claim ?? me; }

/** Eigener Umgang mit einem Tier. Auf gemeinsamen Inseln geht er erst zum Server und gilt, wenn er zurückkommt. */
function withPet(v, m, more) {
  const msg = { n: beasts.indexOf(v), m, x: v.x, y: v.y, ...more };
  if (shared?.inside) shared.net.pet(msg, me.x, me.y); else petEvent(me, msg);
}
/** Was o mit einem Tier tut, gleich ob man selbst oder ein Mitspieler. Meldungen siehe cleanPet in protocol.js. */
function petEvent(o, { n, m, x, y, r, an, d }) {
  const v = beasts[n], now = performance.now();
  if (!v) return;
  if (m === 'wurf') {
    if (o.play !== v) return;
    v.holder = team(v).find((q) => q.id === an) ?? o;
    if (o === me) me.walkTo([me.x, me.y]);
    o.face(x, y); toyOf(v).throw(o, [x, y], now);
    return;
  }
  o.strokes = null; o.play = null;
  if (m === 'weg') { if (v.claim === o) letGo(v); return; }
  for (const other of beasts) if (other !== v && other.claim === o) { if (o === me) other.claim = null; else letGo(other); }
  const others = team(v).length;
  if (!others) v.claim = o;
  if (m === 'knie') o.strokes = { v, roll: r };
  if (m === 'spiel') { o.play = v; if (!others || d) v.holder = o; }
  if (!v.asleep) v.invite(now, 40, m === 'knie' ? 9 : 0);
  if (o !== me && !others) v.shift(x, y);
}
function letGo(v) { v.claim = null; if (!team(v).length) v.release(); }

const playmate = () => (g.room || me.ride ? undefined : beasts.filter((o) => o.type === 'dog' && o.follows && !o.petted && apart(o, me) < 5).sort((a, b) => apart(a, me) - apart(b, me))[0]);
function quit() { const v = me.play; me.play = null; withPet(v, team(v).length ? 'weg' : 'mit'); }
/** Was eine Figur beim Spielen hält, null: spielt nicht. */
const toyHeld = (o, now) => (o.play ? toyOf(o.play).held(o, leader(o.play) === o, now) : null);
function playNote(now) {
  if (stroke && (now > stroke.until || me.moving || me.ride || !stroke.v.spot || apart(stroke.v, me) > 1.6)) stopStroke();
  if (stroke?.v.type === 'cat' && now > stroke.next) { stroke.next = now + 1500; audio?.purr([stroke.v.x, stroke.v.y]); }
  if (me.play && (!me.play.follows || g.room || me.ride)) quit();
  for (const v of beasts) {
    const o = leader(v);
    if (o !== me || me.play === v) v.keep(now, 30); // so lange gespielt wird oder ein Mitspieler es sagt
    v.after = o === me ? '' : o.look.name || 'jemandem';
    v.petted = null;
    if (v.claim === me && !v.follows && !stroke && !me.play) { v.claim = null; withPet(v, 'weg'); } // ist wieder nach Hause gelaufen
  }
  for (const o of bodies()) { o.kneel = o.strokes ? [o.strokes.v.x, o.strokes.v.y] : null; if (o.strokes) o.strokes.v.petted = o.strokes.roll ? 'roll' : 'sit'; }
  for (const [v, toy] of toys) if (toy.step()) { audio?.cry('dog', [v.x, v.y]); if (me.play === v) bonds.greet(state.seed, v); }
  for (const o of guests.values()) o.held = toyHeld(o, now) ?? o.h;
  const mate = me.play ? null : playmate(), word = me.play ? 'Genug gespielt' : !mate ? '' : team(mate).length ? 'Mitspielen' : 'Stöckchen werfen';
  $('play').hidden = !word;
  if (word) setText($('play'), word);
}
$('play').onclick = () => {
  if (me.play) { quit(); return; }
  const dog = playmate();
  if (!dog) return;
  const [other] = team(dog);
  stopStroke(); visit = null; me.walkTo([me.x, me.y]); withPet(dog, 'spiel');
  hint(other ? `Du spielst mit. ${dog.who.first} bringt das Stöckchen reihum.` : 'Tippe, wohin das Stöckchen fliegen soll.');
};
/** Liegt der nächste Wurf bei mir? Sonst läuft man beim Antippen ganz normal. */
const myTurn = () => !!me.play && leader(me.play) === me;
function toss(p) {
  const v = me.play;
  if (!toyOf(v).ready) { hint(`${v.who.first} ist noch unterwegs.`); return; }
  const to = aim(map, me, p);
  if (!to) { hint('Dort kann das Stöckchen nicht landen.'); return; }
  const near = team(v).filter((o) => o === me || apart(o, me) < 12), next = near[(near.indexOf(me) + 1) % near.length];
  withPet(v, 'wurf', { x: to[0], y: to[1], an: next.id ?? 0 });
}
/** Taste T: anfangen, danach in Blickrichtung des Bildes nach vorn werfen. */
function playKey() { if (!me.play) $('play').click(); else if (myTurn()) { const d = g.ground(0, -1), l = Math.hypot(...d); toss([me.x + d[0] / l * 5, me.y + d[1] / l * 5]); } }

/** Führt Besuche, Antworten und Winken weiter, einmal je Bild vor dem Zeichnen. */
function neighbourly(now) {
  if (visit) {
    const { v } = visit;
    if (v.kind === 'pet' && v.spot) crouch(v, now);
    else if (reachable(v)) { me.walkTo([me.x, me.y]); greet(v); }
    else if (now > visit.until || (v.place.inside && !v.busy && v.place.room !== map.roomAt(me.x, me.y))) { hint(`${v.who.first} ist schon weg.`); visit = null; }
    else if (now > visit.next) { visit.next = now + 500; me.walkTo(map.nearest(v.x, v.y)); }
  }
  for (const [v, a] of answers) {
    const line = a.lines.find((l) => now < l.until);
    if (!line) { a.bubble?.el.remove(); answers.delete(v); v.regard = null; continue; }
    v.regard = { x: me.x, y: me.y };
    if (now < line.from || a.shown === line) continue;
    a.shown = line; a.bubble?.el.remove();
    const el = Object.assign(document.createElement('div'), { className: 'say folk', textContent: line.text, ariaHidden: 'true' });
    $('tag').before(el); a.bubble = { el, until: line.until };
    $('heard').textContent = `${v.who.first}: ${line.text}`;
  }
  for (const v of world) if (v.kind === 'villager' && !answers.has(v)) {
    const last = waved.get(v) ?? -Infinity;
    if (now - last > 180e3 && v.spot && !v.asleep && !v.talk && Math.hypot(v.x - me.x, v.y - me.y) < WAVING && bonds.level(state.seed, v) === 3 && map.roomAt(me.x, me.y) === (v.place.inside && !v.busy ? v.place.room : null)) waved.set(v, now);
    v.regard = now - (waved.get(v) ?? -Infinity) < 2600 ? { x: me.x, y: me.y, wave: true } : null;
  }
}
/** Sprechblasen der Antworten. */
function answer(placed, now) {
  for (const [v, a] of answers) {
    if (!a.bubble) continue;
    a.bubble.el.hidden = !v.spot;
    if (!v.spot) continue;
    a.head = headOf(v); speech(a, placed, now);
  }
}
/** Bildstelle über dem Kopf eines Bewohners. */
function headOf(v) {
  g.project(...v.spot);
  const k = scale / (devicePixelRatio || 1);
  return { x: Math.round(g.px) * k, y: (Math.round(g.py) - (sky.rain > 0.3 && !v.place.inside ? 21 : 16)) * k };
}

/** Verschiebt den Ausschnitt um Bildpixel. */
function pan(dx, dy) {
  const [x, y] = g.ground(dx, dy);
  moveTo(state.x + x, state.y + y);
}

const snow = tracks(); // Spuren im Schnee
let folk = [], beasts = [], trod;
function draw(now) {
  if (turnStart >= 0) {
    const t = Math.min(1, (now - turnStart) / TURN_MS);
    angle = t < 1 ? from + (state.turn - from) * (t * t * (3 - 2 * t)) : state.turn;
    if (t === 1) turnStart = -1;
  }
  const env = { time, travel, wind: force, hour: state.hour, day: state.day, calm: calm.matches, sky, season: year, sail: ferryClock(), shared: !!shared, seats: new Set([me, ...guests.values()].filter((o) => o.ride).map((o) => `${o.ride.ferry.index}:${o.ride.seat}`)), guests: [me, ...guests.values()].filter((o) => o.pose && o.pose.act !== 'fish').map((o) => [o.pose.x, o.pose.y]) };
  const others = [...guests.values()];
  if (relit) { lamps = world.flatMap((o) => o.lamps?.(env) ?? []); relit = false; }
  neighbourly(now); giftNote(now); // vor update(), danach weiß bis zum Zeichnen niemand, wo die Bewohner stehen
  const dt = Math.min(0.2, (now - (trod ?? now)) / 1000); trod = now;
  for (const o of beasts) o.stroll(dt, now, leader(o), map, g.sees(o));
  for (const o of world) o.update?.(env);
  const night = state.hour > 19 || state.hour < 6;
  if (g.angle !== angle * Math.PI / 2) g.setAngle(angle * Math.PI / 2);
  g.aim(state.x, state.y, midX, midY + rise * RISE);
  const here = map.roomAt(me.x, me.y), fresh = here !== g.room;
  if (fresh) { here?.clear(); if (here) fit(here.owner); g.enter(here); }
  homeNote(here); petNote(now); gardenNote(here, now); kitchenNote(here, now); callNote(here, now); tourNote(here, now); postNote(here, now); museumNote(here, now);
  const { feast, now: party } = feastAt(env), town = townAt(land.towns, me.x, me.y)?.name;
  const where = ferryNote() ?? here?.name ?? (town && party ? `${town}: ${feast.title}` : town) ?? '';
  const news = `Heute ${feast.title}, ${Math.floor(feast.from)}${feast.from % 1 ? ':30' : ''} Uhr`;
  if ($('today').textContent !== news) $('today').textContent = news;
  if ($('place').textContent !== where) $('place').textContent = where;
  if (here) Object.assign(here, { fresh, guests: env.guests });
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
  here?.sweep(); playNote(now); shopNote(here, now); for (const toy of toys.values()) toy.draw(g, now); // erst jetzt steht fest, wer im Raum ist
  snow.step(dt, [me, ...others, ...folk, ...beasts], { snow: year.snow, rain: sky.rain, land, map, eye: [state.x, state.y] });
  if (year.snow > 0) { snow.beasts(g, year.snow, world, land, env); snow.draw(g, year.snow); }
  decor.draw(g); beachNote(here, now); bugNote(here, now, env); tradeNote(here, now); shakeNote(here, now);
  env.jolt = joltNow(now);
  farm?.flush(g);
  g.render(env);
  if (!$('chartBox').hidden) drawMap(g, world, land, midX, midY, { x: state.x, y: state.y, season: year, goal: inviter()?.who.house }, me, others);
  friendsNear(now); inform(now);
  const placed = [];
  for (const o of [me, ...others]) nameTag(o, placed);
  for (const o of [me, ...others]) if (o.bubble) speech(o, placed, now);
  answer(placed, now);
  overhear(placed, now);
}

/** Namensschild über dem Kopf; stehen mehrere beisammen, stapeln sich die Schilder. */
function nameTag(o, placed) {
  g.project(...o.view);
  const k = scale / (devicePixelRatio || 1), tag = o === me ? $('tag') : o.tag, x = Math.round(g.px) * k, wide = o.look.name.length * 5 + 7;
  let y = (Math.round(g.py) - (sky.rain > 0.3 ? 23 : 20)) * k;
  o.head = { x, y };
  if (o.look.name) {
    for (const p of placed) if (Math.abs(p.x - x) < p.wide + wide && Math.abs(p.y - y) < 22) y = p.y - 22;
    placed.push({ x, y, wide, high: 22 }); o.head.y = y - 22;
    placed.sort((a, b) => b.y - a.y);
  }
  tag.style.translate = `calc(${x}px - 50%) calc(${y}px - 100%)`;
  if (tag.textContent !== o.look.name) tag.textContent = o.look.name;
}

/** Sprechblase über dem Namensschild. Sie weicht anderen nach oben oder zur Seite aus und bleibt im Bild, solange man die Figur sieht. */
function speech(o, placed, now) {
  const b = o.bubble;
  if (now > b.until) { b.el.remove(); o.bubble = null; return; }
  const wide = b.el.offsetWidth / 2, high = b.el.offsetHeight + 8, seen = o.head.x > 0 && o.head.x < innerWidth && o.head.y > -30 && o.head.y < innerHeight;
  const above = (dx) => { // tiefste freie Stelle über dem Kopf, um dx zur Seite gerückt
    const x = seen ? Math.max(wide + 6, Math.min(innerWidth - wide - 6, o.head.x + dx)) : o.head.x;
    let y = o.head.y - 6;
    for (const p of placed) if (Math.abs(p.x - x) < p.wide + wide + 4 && y > p.y - p.high - 4 && y - high < p.y) y = p.y - p.high - 4; // placed ist von unten nach oben sortiert
    return { x, y };
  };
  let { x, y } = above(0);
  if (seen && y < high) { // oben ist kein Platz mehr
    ({ x, y } = [-1, 1, -2, 2].map((side) => above(side * wide)).find((q) => q.y >= high) ?? { x, y: high });
  }
  placed.push({ x, y, wide, high });
  placed.sort((a, b) => b.y - a.y);
  b.el.style.translate = `calc(${Math.round(x)}px - 50%) calc(${Math.round(y)}px - 100%)`;
  b.el.style.setProperty('--tail', `${Math.round(Math.max(10, Math.min(wide * 2 - 10, o.head.x - x + wide)))}px`);
}
function say(o, text, quiet = false) {
  o.bubble?.el.remove();
  const el = Object.assign(document.createElement('div'), { className: 'say', textContent: text, ariaHidden: 'true' });
  if (o.look.name) el.prepend(Object.assign(document.createElement('b'), { textContent: o.look.name }), ' ');
  $('tag').before(el);
  o.bubble = { el, until: performance.now() + 3500 + text.length * 70 };
  if (!quiet) $('heard').textContent = `${o === me ? 'Du' : o.look.name || 'Jemand'}: ${text}`; // für Vorleseprogramme
}

const HEARD = 11, VOICES = 3; // so weit hört man Bewohner (Kacheln von der Bildmitte), so viele zugleich
const voices = new Map(); // Bewohner -> {bubble, head, key}
/** Sprechblasen der Bewohner in der Nähe. */
function overhear(placed, now) {
  const { feast, now: party } = feastAt({ day: state.day, hour: state.hour, season: year }), crowded = party && feast.square && !g.room; // auf dem Fest soll man etwas sehen
  const total = state.day * 24 + state.hour, far = (o) => Math.hypot(o.x - state.x, o.y - state.y);
  const lines = [...smalltalk(), ...chatter({ ...mood(), room: g.room }, shared ? total * 20 : time)]
    .filter(({ who }) => who.spot && !answers.has(who) && far(who) < HEARD).sort((a, b) => far(a.who) - far(b.who)).filter((l, i, list) => list.findIndex((o) => o.text === l.text) === i).slice(0, crowded ? 1 : VOICES);
  for (const [who, v] of voices) if (!lines.some((l) => l.who === who && l.key === v.key)) { v.bubble?.el.remove(); voices.delete(who); }
  for (const { who, text, key } of lines) {
    let v = voices.get(who);
    if (!v) {
      const el = Object.assign(document.createElement('div'), { className: 'say folk', textContent: text, ariaHidden: 'true' });
      $('tag').before(el);
      voices.set(who, v = { key, bubble: { el } });
    }
    v.head = headOf(who);
    v.bubble.until = now + 1000;
    speech(v, placed, now);
  }
}

/** Führt den Himmel an die gewählte oder vorhergesagte Lage heran; Sturm frischt den Wind auf. */
function setWeather(dt) {
  kind = state.weather === 'auto' ? forecast(state.day * 24 + state.hour, state.seed) : state.weather;
  approach(year, state.season === 'auto' ? seasonAt(state.day * 24 + state.hour) : seasonOf(state.season), dt);
  sky.step(kind, dt, time, calm.matches, year.snow);
  force = calm.matches ? state.wind : state.wind + (1 - state.wind) * sky.storm * 0.9;
}

const RISE = g.S * Math.sqrt(3) / 2; // Bildpixel je Höheneinheit
const held = new Set();
let told = null, tugs = false; // zuletzt gemeldete Pose, zieht gerade ein Fisch?
function loop(now) {
  requestAnimationFrame(loop);
  const busy = me.moving || farm?.driving()?.v || (me.ride && me.ride.ferry.dock !== undefined && me.ride.ferry.dock === null) || farm?.machines.some((o) => o.v) || [...guests.values()].some((o) => o.moving) || held.size || turnStart >= 0 || now - moved < 300;
  if (lost || now - last < (busy ? FRAME : FRAME_IDLE) - 2) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (shared) sharedClock();
  else if (!calm.matches) time += dt;
  if (!shared && state.running && !dragging) {
    state.hour += dt * HOURS;
    if (state.hour >= 24) { state.hour -= 24; state.day++; }
  }
  if (!shared) state.sail += dt * HOURS;
  setWeather(dt);
  sailOn();
  if (!shared) travel += dt * (0.4 + force * 3.2) * (force > 0 ? 1 : 0);
  if (Math.abs(state.hour - shone.hour) > 0.03 || Math.abs(sky.cover - shone.cover) > 0.015 || ['bloom', 'turn', 'bare', 'snow'].some((k) => Math.abs(year[k] - shone[k]) > 0.02)) relight();
  if (label() !== shownLabel) showState();
  const x = held.has('right') - held.has('left'), y = held.has('down') - held.has('up');
  const pull = (x || y) && g.ground(x, y / 2), wheel = farm?.driving();
  farm?.tick(dt, wheel && pull ? pull : null, year.kind === 'winter');
  if (wheel) { if (pull) follow(); }
  else if ((x || y) && me.ride && !ashore()) held.clear();
  else if (x || y) { // Richtung im Bild, schräg entlang der Kachelkanten
    const d = g.ground(x, y / 2), len = Math.hypot(...d);
    me.go([d[0] / len, d[1] / len]); boarding = boardTo = visit = quarry = null; bound = false; follow();
  } else me.go(null);
  me.step(dt);
  if (boardTo) { if (farm.near() === boardTo) { const o = boardTo; boardTo = null; farm.board(o); } else if (!me.target) boardTo = null; }
  if (boarding) { // auf dem Weg zur Fähre: einsteigen, sobald sie erreicht ist
    const f = ferryHere();
    if (f === boarding && !me.target) board(f); else if (!me.target) boarding = null;
  }
  for (const o of guests.values()) o.follow(now, dt);
  if (!me.ride) shared?.net.move(me.x, me.y);
  if ((me.ride ?? me.pose) !== told) {
    told = me.ride ?? me.pose;
    shared?.net.act(told && (told.ferry ? aboard() : told.act === 'fish' ? { x: told.x, y: told.y } : { s: told.no }), ...(me.ride?.shore ?? [me.x, me.y]));
    if (told?.act === 'fish') audio?.plop([told.x, told.y]);
  }
  const catching = told?.act === 'fish' ? bite(told, time, state.hour) : null, tug = !!catching?.tug;
  if (tugs && catching?.fish) landed(catching.kind);
  if (tug && !tugs) audio?.plop([told.x, told.y]);
  tugs = tug;
  moveCamera(dt);
  draw(now);
  // Gehört wird, wo die Kamera ist; wer sich vom Haus aus umsieht, hört draußen
  audio?.update({ ear: [state.x, state.y], me: [me.x, me.y], moving: me.moving, room: state.follow ? g.room : null, hour: state.hour, sky, force, season: year, sail: ferryClock(), jumped: dragging });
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
  Object.assign(state, { weather: 'auto', season: 'auto', wind: calm.matches ? 0 : 0.6, running: true });
  const arrived = !me;
  if (!arrived) settleIn(); // erst alle leeren, dann schickt der Server, wer hier wohnt
  if (arrived || state.seed !== msg.seed) {
    state.me = null; build(msg.seed, false);
    me.put(...map.nearest(me.x + Math.random() * 3 - 1.5, me.y + Math.random() * 3 - 1.5)); // nicht alle auf denselben Fleck
  }
  if (msg.sum !== undefined && msg.sum !== fingerprint(world.slice(0, -1), map.bits())) console.warn('Diese Insel ist hier anders gebaut als auf dem Server.');
  sharedClock(); setWeather(Infinity); relight();
  if (arrived) open(); else enter();
}
const aboard = () => (farm?.mine() ? { m: farm.mine().ferry.no, p: me.ride.seat } : me.ride ? { f: me.ride.ferry.index, p: me.ride.seat } : undefined);
function enter() { note('Verbinde ...'); shared.net.enter(state.look, ...((!farm?.mine() && me.ride?.shore) || [me.x, me.y]), aboard()); }
/** Ein Mitspieler setzt sich, legt sich hin, angelt oder steht auf. */
function perform(o, act) {
  const { x, y } = o.last();
  act = cleanAct(act, x, y);
  if (act?.f !== undefined && ferries[act.f]) { o.pose = null; o.board(ferries[act.f], act.p); return; }
  if (act?.m !== undefined && farm?.machines[act.m]) { o.pose = null; o.board(farm.machines[act.m], act.p); return; }
  if (o.ride) o.put(x, y);
  const spot = !act ? null : act.s === undefined ? cast(land, map, x, y, act.x, act.y) : spots.find((s) => s.no === act.s) ?? null;
  o.pose = spot && Math.hypot(spot.x - x, spot.y - y) < 5 ? spot : null;
}
function arrive({ id, look, x, y, act, h }) {
  look = cleanLook(look);
  const known = guests.get(id);
  if (known) { known.dress(look); perform(known, act); return; }
  const o = Object.assign(guest(look, map, x, y), { id, h: cleanHeld(h), play: null, strokes: null });
  perform(o, act);
  o.tag = Object.assign(document.createElement('div'), { className: 'tag', ariaHidden: 'true' });
  $('tag').before(o.tag);
  guests.set(id, o);
}
function depart(id) { const o = guests.get(id); if (!o) return; o?.tag.remove(); o?.bubble?.el.remove(); guests.delete(id); for (const v of beasts) if (v.claim === o) letGo(v); }
/** Wer ist da? */
function roster() {
  friends.names([state.look.name, ...[...guests.values()].map((o) => o.look.name)]);
  $('together').textContent = shared ? `Mitspieler: ${guests.size}` : 'Zusammen spielen';
  $('crowd').textContent = guests.size || '';
}
/** Was jemand beim Ankommen gerade mit einem Tier tut. */
function animal({ id, x, y, tier }) { const o = guests.get(id), msg = o && cleanPet({ x, y, ...tier }, x, y); if (msg) petEvent(o, { ...msg, d: tier.d === true }); }
/** Nach dem (Neu-)Verbinden: eigenen Stand noch einmal melden. */
function again() {
  shownHeld = '';
  const v = me.play ?? beasts.find((o) => o.claim === me && o.follows);
  if (v) withPet(v, me.play ? 'spiel' : 'mit');
}
function join(id) {
  note('Verbinde ...');
  shared = { epoch: 0, offset: 0, inside: false, ready: false, nest: null, sent: 0 }; // nest: eigenes Haus {n, items}, sent: noch nicht bestätigtes Umräumen
  shared.net = connect(id, owner(), {
    insel: welcome,
    da(msg) { if (farm?.mine() && !msg.act) { farm.thrown(); me.put(...map.nearest(msg.x, msg.y)); } [...guests.keys()].forEach(depart); callers.calls = cleanCalls(msg.calls); neighbourhood(msg.homes); display(cleanMuseum(msg.museum)); msg.others.forEach(arrive); shared.inside = true; shared.id = me.id = msg.id; for (const o of msg.others) animal(o); again(); told = me.ride; note(''); roster(); },
    neu(msg) { const fresh = !guests.has(msg.id); arrive(msg); if (fresh) animal(msg); roster(); },
    hat({ id, h }) { const o = guests.get(id); if (o) { o.h = cleanHeld(h); if (o.h === 'shake') o.shakes = true; } }, // gemerkt, denn bis zum nächsten Bild kann es schon vorbei sein
    tier(msg) { const o = msg.id === shared.id ? me : guests.get(msg.id); if (o) petEvent(o, msg); },
    geh({ id, x, y }) { guests.get(id)?.heard(x, y, performance.now()); },
    tut({ id, act }) { const o = guests.get(id); if (o) perform(o, act); },
    sag({ id, text }) {
      const o = id === shared.id ? me : guests.get(id);
      text = cleanText(text);
      if (!o || !text) return;
      say(o, text);
      if (o !== me) audio?.chirp([o.x, o.y]);
    },
    haus: lived,
    beet({ n, beds, id }) {
      const house = vacant()[n];
      if (!house) return;
      const was = house.beds;
      house.beds = cleanBeds(beds); grown = 0;
      if (house.yours && id === shared.id) {
        gather(was.filter((b, i) => b && !house.beds[i]));
        const n = house.beds.filter((b, i) => b?.k === RARE && !was[i]).length;
        if (n) { keepSeeds(seedbag - n); sown = Math.max(0, sown - n); }
      }
      if (house.yours && guests.has(id)) hint(`${guests.get(id).look.name || 'Jemand'} hat deine Beete gegossen.`);
    },
    besuch({ calls }) { callers.calls = cleanCalls(calls); },
    post({ slips, n, ok }) { if (slips) slipsCame(slips); else { const house = vacant()[n]; hint(ok ? `Dein Zettel liegt im Briefkasten von ${house?.owned ?? 'nebenan'}.` : 'In den Briefkasten passt gerade nichts mehr von dir.'); } },
    museum({ got, id, k }) { donated(cleanMuseum(got), k, id === undefined ? null : id === shared.id ? me : guests.get(id)); },
    topf({ n, soup, a, id, v }) { const house = vacant()[n]; if (house) served(house, cleanSoup(soup), a, id === shared.id ? me : guests.get(id), folk.find((o) => o.id === v)); },
    gut(msg) { farm?.all(msg); },
    fahr(msg) { farm?.moved(msg); },
    feld(msg) { farm?.patch(msg); },
    hof(msg) { farm?.done(msg); },
    weg({ id }) { depart(id); roster(); },
    halt({ x, y, m, a }) { if (m !== undefined) { farm?.halted({ x, y, a }); return; } farm?.thrown(); me.put(x, y); shared.net.settled(x, y); },
    lost() { shared.inside = false; note('Verbindung weg, neuer Versuch läuft ...'); },
    end(reason) { shared.inside = false; note(''); friends.end(reason); },
  });
}
/** Kurzer Hinweis, der von selbst verschwindet. */
function hint(text) { note(text); setTimeout(() => { if ($('note').textContent === text) note(''); }, 3000); }
// Sprechen: Knopf oder Eingabetaste öffnet die Zeile, Absenden schließt sie wieder
function talk(open, to = null) { // to: Haus, in dessen Briefkasten der Text als Zettel kommt
  held.clear(); showBox(null);
  if (slipTo !== to) $('words').value = '';
  slipTo = to;
  const word = slipTo ? `Zettel an ${slipTo.owned}` : 'Was möchtest du sagen?';
  $('words').maxLength = slipTo ? SLIP : SAY_MAX; $('words').placeholder = slipTo ? `${word} ...` : 'Sag etwas ...'; $('words').setAttribute('aria-label', word);
  setText($('talk').querySelector('button'), slipTo ? 'Einwerfen' : 'Sagen');
  $('talk').hidden = !open; $('speak').setAttribute('aria-expanded', open);
  if (open) $('words').focus(); else canvas.focus();
}
let slipTo = null;
$('speak').onclick = () => talk($('talk').hidden);
$('talk').onsubmit = (e) => {
  e.preventDefault();
  const text = cleanText($('words').value, slipTo ? SLIP : SAY_MAX);
  if (slipTo) {
    if (text && !shared.net.slip(vacant().indexOf(slipTo), text)) { hint('Gerade keine Verbindung.'); return; }
    talk(false); return;
  }
  if (text && !shared.net.say(text)) { hint('Gerade keine Verbindung.'); return; } // der Text bleibt stehen
  if (text && ![...guests.values()].some((o) => Math.hypot(o.x - me.x, o.y - me.y) <= HEAR)) hint('Hier hört dich gerade niemand.');
  $('words').value = '';
  talk(false);
};
$('words').onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); talk(false); } };
$('together').hidden = !!window.claude; // in der Vorschau auf claude.ai gibt es keinen Server
$('together').onclick = () => { showBox(null); held.clear(); if (shared) friends.here(); else friends.invite(); };
addEventListener('popstate', () => location.reload());

// --- Bedienung ---------------------------------------------------------------

let shownLabel = '', dragging = false;
/** Uhrzeit in Schritten von fünf Minuten, dazu Wind und Wetter. */
function label() {
  const m = Math.floor(state.hour * 12 + 0.01) * 5, wind = force === 0 ? 'still' : force < 0.4 ? 'Brise' : force < 0.8 ? 'frisch' : 'stürmisch';
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} Uhr|${wind}|${state.weather === 'auto' && !shared ? 'Auto: ' : ''}${(year.snow > 0.5 && FROZEN[kind]) || WEATHER[kind].name}|${state.season === 'auto' && !shared ? 'Auto: ' : ''}${SEASONS[year.kind]}`;
}
function showState() {
  shownLabel = label();
  const [clock, wind, weather, season] = shownLabel.split('|');
  $('view').textContent = `Blick nach ${VIEWS[((state.turn % 4) + 4) % 4]}`;
  $('hourOut').textContent = clock.replace(' Uhr', ''); $('windOut').textContent = wind; $('weather').textContent = weather; $('season').textContent = season;
  $('clock').setAttribute('aria-pressed', state.running); $('clock').firstElementChild.toggleAttribute('hidden', !state.running); $('clock').lastElementChild.toggleAttribute('hidden', state.running);
  $('me').hidden = state.follow;
  $('hour').value = state.hour; $('wind').value = state.wind; $('weather').disabled = $('season').disabled = !!shared;
}
function zoom(step) { state.zoom += step; resize(); }

$('left').onclick = () => rotate(-1);
$('right').onclick = () => rotate(1);
$('in').onclick = () => zoom(1);
$('out').onclick = () => zoom(-1);
$('dice').onclick = () => { showBox(null); state.me = null; build(1 + Math.floor(Math.random() * 999999)); drift = [0, 0, 0]; state.follow = true; showState(); };
$('me').onclick = follow;
function rideClick() { if (me.ride) ashore(); else { const f = ferryHere(), o = farm?.near(); if (f) board(f); else if (o) { held.clear(); farm.board(o); follow(); } } }
for (const [id, act] of [['lane', 'lane'], ['seed', 'seed'], ['hitch', 'hitch'], ['pour', 'pour'], ['garage', 'home']]) $(id).addEventListener('click', () => { farm?.[act](); follow(); canvas.focus(); });
$('ride').onclick = () => { rideClick(); canvas.focus(); };

// Ton: aus, bis man ihn einschaltet. Browser erlauben ihn erst nach einer Eingabe.
let audio = null;
function setSound(on) {
  if (on && !audio) {
    audio = sound((x, y) => g.sideways(x - state.x, y - state.y) / (g.w / 2 + 60));
    if (map) audio.load(world, land, map);
  }
  audio?.toggle(on);
  $('sound').setAttribute('aria-pressed', on); $('sound').children[0].toggleAttribute('hidden', !on); $('sound').children[1].toggleAttribute('hidden', on); $('sound').children[2].textContent = on ? 'Ton an' : 'Ton aus';
}
$('sound').onclick = () => { const on = !audio?.on; setSound(on); remember(TON, on ? 'an' : 'aus'); };
if (!window.AudioContext) $('sound').hidden = true;
else if (recall(TON) === 'an') {
  const wake = (e) => { for (const type of ['pointerup', 'keydown']) removeEventListener(type, wake, true); if (!e.target.closest?.('#sound')) setSound(true); };
  for (const type of ['pointerup', 'keydown']) addEventListener(type, wake, true);
}
document.addEventListener('visibilitychange', () => { if (audio?.on) document.hidden ? audio.ctx.suspend() : audio.ctx.resume(); });

$('figure').onclick = () => { showBox(null); studio.show(me.look); };
$('hour').oninput = (e) => { state.hour = +e.target.value; relight(); showState(); };
for (const type of ['pointerdown', 'pointerup', 'pointercancel']) $('hour').addEventListener(type, () => { dragging = type === 'pointerdown'; });
$('clock').onclick = () => { state.running = !state.running; showState(); };
// Menüs in den Ecken: Knopf und Kasten gehören zusammen, es ist höchstens einer offen
let openBox = null;
function showBox(id) {
  openBox = id === openBox ? null : id;
  for (const k of ['menu', 'chart', 'sky']) { $(`${k}Box`).hidden = k !== openBox; $(k).setAttribute('aria-expanded', k === openBox); }
}
for (const k of ['menu', 'chart', 'sky']) $(k).onclick = () => showBox(k);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && openBox && !document.querySelector('dialog[open]')) { $(openBox).focus(); showBox(null); } });
const CHOICES = ['auto', ...Object.keys(WEATHER)];
$('weather').onclick = () => { state.weather = CHOICES[(CHOICES.indexOf(state.weather) + 1) % CHOICES.length]; setWeather(0); showState(); };
const TIMES = ['auto', ...Object.keys(SEASONS)];
$('season').onclick = () => { state.season = TIMES[(TIMES.indexOf(state.season) + 1) % TIMES.length]; setWeather(0); showState(); };
$('wind').oninput = (e) => { state.wind = +e.target.value; setWeather(0); showState(); };
addEventListener('resize', resize);

const MOVES = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down' };
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || !me || document.querySelector('dialog[open]') || e.target.matches?.('input:not([type=range])')) return;
  const key = e.key.toLowerCase(), move = MOVES[key];
  if (decor.on) {
    const v = key.startsWith('arrow') && { left: [-2, -1], right: [2, 1], up: [2, -1], down: [-2, 1] }[move], d = v && g.ground(...v); // entlang der Wände
    if (!(e.target.closest?.('button') && key === 'enter') && decor.key(key, d || null)) { e.preventDefault(); return; }
  }
  if (move) {
    if (key.startsWith('arrow') && e.target.matches?.('input')) return; // Pfeile gehören dort dem Regler
    held.add(move);
    e.preventDefault();
  } else if (e.repeat) return;
  else if (key === 'q') rotate(-1);
  else if (key === 'e') rotate(1);
  else if (key === 'enter' && shared?.ready && !e.target.closest?.('button, input')) { e.preventDefault(); talk(true); }
  else if (key === 'f') rideClick();
  else if (key === 'b') farm?.lane();
  else if (key === 't') playKey();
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
let spread = 0, press = 0, tap = null; // tap: Finger liegt noch still, das könnte ein Antippen werden
let carrying = null; // Finger, der gerade ein Möbel zieht
/** Punkt auf Bodenhöhe unter dem Finger. */
function groundAt(e) {
  const k = (devicePixelRatio || 1) / scale;
  g.project(state.x, state.y, 0);
  const [x, y] = g.ground(e.clientX * k - g.px, e.clientY * k - g.py);
  return [state.x + x, state.y + y];
}
const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (decor.on && fingers.size === 1 && decor.press(groundAt(e), g.F)) { fingers.clear(); carrying = e.pointerId; tap = null; point = null; return; }
  tap = fingers.size === 1 ? { x: e.clientX, y: e.clientY } : null;
  clearTimeout(press);
  if (e.pointerType !== 'mouse') {
    point = null;
    if (tap) press = setTimeout(() => { if (tap) { point = { ...tap, since: performance.now(), touch: true }; tap = null; } }, 420); // langes Drücken: Kärtchen statt Loslaufen
  }
  if (fingers.size === 2) spread = gap();
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId === carrying) { decor.pull(groundAt(e)); return; }
  const p = fingers.get(e.pointerId);
  if (e.pointerType === 'mouse') point = { x: e.clientX, y: e.clientY, since: performance.now() };
  if (!p || point?.touch) return; // beim langen Drücken wackelt der Finger, die Karte bleibt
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
  if (e.pointerId === carrying) { carrying = null; decor.drop(); return; }
  fingers.delete(e.pointerId); clearTimeout(press);
  if (!tap || !me || type === 'pointercancel') { tap = null; return; }
  tap = null;
  if (!$('talk').hidden) { talk(false); return; }
  if (openBox && openBox !== 'chart') { showBox(null); return; } // Antippen daneben schließt nur das Menü
  // Antippen schickt die Figur los
  const k = (devicePixelRatio || 1) / scale;
  g.project(state.x, state.y, 0);
  const [x, y] = g.ground(e.clientX * k - g.px, e.clientY * k - g.py);
  const p = [state.x + x, state.y + y];
  if (decor.on) { decor.tap(p); return; }
  if (myTurn()) { toss(map.pick(p, g.F, g.room)); return; }
  visit = null;
  if (farm?.driving()) { farm.tap(map.pick(p, g.F)); follow(); return; }
  const person = under({ g, world, land, map, guests: guests.values(), time }, e.clientX * k, e.clientY * k, p, e.pointerType === 'mouse' ? 1 : 4)?.o;
  if (person?.kind === 'garden' && !me.ride) { // daneben stehen bleiben statt hineinlaufen
    const { x, y, w, d } = person, by = (v, c, s) => Math.max(c - s / 2 - 0.35, Math.min(c + s / 2 + 0.35, v));
    boarding = null; me.walkTo(map.nearest(by(me.x, x, w), by(me.y, y, d))); follow(); return;
  }
  if (person?.kind === 'villager' || person?.kind === 'pet') { approachTo(person); return; }
  if (me.ride && !ashore()) return;
  boardTo = null;
  if (person?.kind === 'machine') { boarding = null; boardTo = person; if (farm.near() !== person) { const [c, s] = person.heading, side = (me.x - person.x) * -s + (me.y - person.y) * c < 0 ? -1 : 1; me.walkTo(map.nearest(person.x - s * side * 1.7, person.y + c * side * 1.7)); } follow(); return; }
  heading = quarry = climb = null; bound = false;
  if (person?.kind === 'bug') { boarding = null; quarry = { o: person, k: person.k, next: 0 }; follow(); return; }
  if (person?.kind === 'find') { boarding = null; me.walkTo(map.nearest(person.x, person.y)); heading = person; follow(); return; }
  if (person?.kind === 'tree' && meant(person, p)) { boarding = null; climb = person; const l = Math.hypot(g.F[0], g.F[1]), d = trunk(person) + 0.4; me.walkTo(map.nearest(person.x + g.F[0] / l * d, person.y + g.F[1] / l * d)); follow(); return; }
  if (merchant?.state === 'da' && [0.3, 0.8, 1.4].some((up) => merchant.covers(...[0, 1].map((i) => p[i] + g.F[i] / g.F[2] * (up - SEA))))) { boarding = null; bound = true; me.walkTo(map.nearest(...merchant.plan.spot)); follow(); return; }
  const ferry = ferries.find((f) => f.dock !== null && [0.2, 0.6, 1].some((up) => f.covers(...[0, 1].map((i) => p[i] + g.F[i] / g.F[2] * (up - SEA)))));
  boarding = ferry ?? null;
  if (ferry) { me.walkTo(map.nearest(...line.docks[ferry.dock])); follow(); return; }
  const sit = seatAt(e.clientX * k, e.clientY * k);
  if (sit) me.walkTo(map.nearest(sit.x, sit.y), sit);
  else {
    const to = map.pick(p, g.F, g.room), from = map.nearest(...to);
    me.walkTo(to, map.free(...to) ? null : cast(land, map, ...from, ...to)); // aufs Wasser getippt: angeln
  }
  follow();
});

canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') point = null; });
canvas.addEventListener('contextmenu', (e) => { if (point?.touch || fingers.size) e.preventDefault(); });

/** Freier Platz zum Sitzen oder Liegen unter dem Finger. */
function seatAt(px, py) {
  const here = g.room, reach = Math.max(9, 16 * (devicePixelRatio || 1) / scale);
  let best = null, least = reach;
  for (const s of spots) {
    if (s.room !== here || Math.abs(s.x - state.x) + Math.abs(s.y - state.y) > 60) continue;
    g.project(s.x, s.y, map.height(s.x, s.y) + s.z + 0.12);
    const d = Math.hypot(g.px - px, g.py - py);
    if (d >= least || (s.no !== me.pose?.no && [...guests.values()].some((o) => o.pose?.no === s.no))) continue;
    if (here ? here.taken(s.x, s.y) : world.some((o) => o.kind === 'villager' && !o.busy && !o.place.inside && Math.hypot(o.x - s.x, o.y - s.y) < 0.3) || map.hidden([s.x, s.y, map.height(s.x, s.y) + 0.4], g.F)) continue;
    const [nx, ny] = map.nearest(s.x, s.y);
    if (Math.hypot(nx - s.x, ny - s.y) < 1.7) { best = s; least = d; }
  }
  return best;
}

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
hot?.snapshot?.(() => ({ ...state, me: me && (me.ride?.shore ?? [me.x, me.y]) }));
if (!g.gl) $('nogl').hidden = false;
else if (hot?.ready) hot.ready(start); else start(hot?.data);
