// Der Spieler auf dem Gut: einsteigen, fahren, arbeiten, abladen. Allein rechnet der Browser, auf gemeinsamen Inseln prüft der Server mit.
// Regeln: estate.js, Fahrverhalten: drive.js, Bilder: objects/machines.js und objects/crops.js.
import { BALES, BARREL, berth, CART, cellAt, chore, cleanGut, cleanYard, COATS, COMBINE, CROPS, DECKS, FED, found, full, gear, GRAB, growth, load, MACHINES, packGut, PRICE, REACH, SILO, SLOW, SOWN, SPREADER, spot, stage, STRAW, STUBBLE, TANKFUL, TILLED, toolNear, TOOLS, TRACTOR, W, D, weedy, WET, work, yard } from './estate.js';
import { WEEDS } from './objects/crops.js';
import { chase, remains, outline, person, roll, row, touch } from './drive.js';
import { SEND_MS } from './protocol.js';

const LAG = SEND_MS * 1.7, SHOW = 1000, SAVE = 2000; // Rückstand der anderen, Abstand zwischen zwei Blicken aufs Wachstum und zwischen zwei Sicherungen
const SHORT = 9; // so weit entfernte Figuren stören nicht
const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

/**
 * @param {object} o.at     Mitte des Guts {x, y}
 * @param {object[]} o.world  Objekte der Insel, darin Maschinen, Felder und Silo
 * @param {object} o.map    Lauffläche
 * @param {object} o.me     eigene Figur
 * @param {object} o.saved  gespeicherter Stand, null für ein frisches Gut
 * @param {(gut) => void} o.save  allein: merken
 * @param {() => object[]} o.people  Figuren, die man nicht überfährt
 * @param {(Körbe) => void} o.share  eigener Anteil, wenn man Ernte im Silo ablädt
 * @param {() => object} o.net  Verbindung oder null; now: Uhr in Millisekunden; epoch: Beginn der gemeinsamen Insel
 */
export function cab({ at, world, map, me, saved, save, people, guests, net, now, epoch, hint, hop, free, share = () => {} }) {
  const list = world.filter((o) => o.kind === 'machine'), field = world.find((o) => o.kind === 'crops'), silo = world.find((o) => o.kind === 'silo'), straw = world.find((o) => o.kind === 'bales');
  let gut = cleanGut(saved) ?? found(now(), epoch()), looked = -1e9, stored = 0, dirty = false, parked = '', crop = 0;
  let path = [], auto = null, sent = 0, batch = [], drive = null, warned = ''; // drive: {n, x, y, a, v}, solange man selbst am Steuer sitzt
  let near0 = Infinity, late = 0, lane0; // größte Annäherung ans Ziel und wie lange sie her ist
  const skip = new Map(), t0 = () => performance.now(); // Bahnen, auf denen gerade etwas steht, und bis wann man sie auslässt
  const trails = list.map(() => []);
  let homed = false; // selbst schon heimgestellt, die Antwort des Servers ändert dann nichts mehr

  const mine = () => (me.ride?.ferry.kind === 'machine' ? me.ride : null);
  const driving = () => (mine()?.seat === 0 ? mine().ferry : null);
  const local = (o) => [o.x - at.x, o.y - at.y];
  const riders = (o) => [me, ...guests()].filter((p) => p.ride?.ferry === o);

  const place = () => ({ at, mills: at.mills, now: now() });
  /** Zeigt Zellen so, wie sie jetzt sind. */
  function show(cells) { const t = now(), e = epoch(); for (const i of cells) field.show(i, gut.cells[i], gut.cells[i] < SOWN ? 0 : stage(growth(gut, i, t, e)), (gut.care[i] & (WET | FED | STRAW)) | (weedy(gut, i, t, e) ? WEEDS : 0)); }
  const lay = () => { straw.show(gut.bales); parked = ''; };
  /** Abgestellte Geräte im Freien, zu Fuß geht man darum herum. */
  const stood = () => TOOLS.flatMap((t, i) => (t?.at && gut.machines[TRACTOR].tool !== i ? [{ x: at.x + t.at[0], y: at.y + t.at[1], covers: (x, y) => Math.abs(x - at.x - t.at[0]) < 0.75 && Math.abs(y - at.y - t.at[1]) < 1.2 }] : []));
  const asked = new Map(); // Ballen, die man gerade auflädt
  /** Bauchige Hindernisse für die Wegsuche: die anderen Maschinen. */
  const bulks = () => list.filter((q) => q !== driving()).flatMap((q) => outline(q.no, q));
  const route = (to) => map.haul([drive.x, drive.y], to, MACHINES[drive.n].need, bulks());
  const all = Array.from(gut.cells, (_, i) => i);
  /** Übernimmt Geräte, Ladung und Silo in die Bilder; place: auch die Standorte. */
  function dressed(place) {
    list.forEach((o, n) => {
      const m = gut.machines[n];
      o.tool = m.tool; o.tank = m.tank; o.fill = m.fill; o.coat = m.coat; o.deck = m.deck;
      if (place && o !== driving()) { Object.assign(o, spot(m, n, at)); o.z = map.height(o.x, o.y); o.v = 0; trails[n].length = 0; }
    });
    silo.full = Math.min(1, silo.full || 0);
  }
  const keep = () => { if (!net() && dirty) { save(packGut(gut)); dirty = false; stored = now(); } };
  const touched = () => { dirty = true; };
  /** Merkt sich, wo die eigene Maschine steht. */
  function stand() { if (drive) Object.assign(gut.machines[drive.n], { x: drive.x, y: drive.y, a: drive.a }); }

  function start() {
    const n = mine().ferry.no, o = list[n];
    drive = { n, x: o.x, y: o.y, a: o.a, v: 0 }; path = []; auto = null; batch = []; warned = '';
    hint(n === COMBINE ? 'Reife Felder mähst du beim Überfahren. Voll? Dann zum Silo.' : gut.machines[n].tool ? `${TOOLS[gut.machines[n].tool].name} hängt dran.` : 'Die Geräte stehen in der Halle und neben dem Silo.');
  }
  function stop() { if (drive) { stand(); list[drive.n].v = 0; list[drive.n].down = false; touched(); flushSend(true); } drive = null; path = []; auto = null; keep(); }
  function flushSend(force = false) {
    const wire = net();
    if (!drive || !wire || (!force && performance.now() - sent < SEND_MS)) return;
    if (!force && !batch.length && drive.told === `${drive.x.toFixed(2)},${drive.y.toFixed(2)},${drive.a.toFixed(2)}`) return;
    sent = performance.now(); drive.told = `${drive.x.toFixed(2)},${drive.y.toFixed(2)},${drive.a.toFixed(2)}`;
    while (batch.length > 24) wire.drive(drive.x, drive.y, drive.a, batch.splice(0, 24), crop); // nach einem Ruckler
    wire.drive(drive.x, drive.y, drive.a, batch.splice(0), crop);
  }

  /** Was auf dem Hof getan wird; der Server wiederholt es für alle. */
  function deed(act, n) {
    const o = list[n], m = gut.machines[n];
    if (net()) { flushSend(true); net().yard({ ...act, m: n }); if (act.a !== 'heim') return true; homed = true; }
    const before = { ...m, tank: [...m.tank], fill: [...m.fill] };
    if (!yard(gut, n, act, ...local(o), place())) return false;
    settled(act.a, n, before);
    return true;
  }
  /** Nach einer Handlung auf dem Hof: Bilder anpassen. */
  function settled(a, n, was) {
    const o = list[n], own = driving() === o, amount = load(was), m = gut.machines[n];
    if (a === 'heim') {
      const put = () => { Object.assign(o, spot(gut.machines[n], n, at), { v: 0, down: false }); o.z = map.height(o.x, o.y); trails[n].length = 0; };
      if (mine()?.ferry === o) hop(() => { put(); me.carry(); }); else put();
      if (own) { drive = { n, x: o.x, y: o.y, a: o.a, v: 0 }; path = []; auto = null; }
    }
    if (a === 'laden') {
      if (n === COMBINE) o.pouring = performance.now() + 2600;
      const rolls = n === TRACTOR ? was.fill[CART] : 0;
      if (own) { hint(`${[amount && `${amount} Körbe`, rolls && `${rolls} Ballen`].filter(Boolean).join(' und ')} abgeladen. In der Hofkasse: ${gut.coins} Taler.`); if (amount > (was.fill[0] ?? 0)) share(was.tank); }
    }
    if (a === 'umladen') { list[COMBINE].pouring = performance.now() + 2600; if (own) hint(`Korn übernommen, ${load(m)} Körbe auf dem Anhänger.`); }
    if (a === 'fuellen' && own) hint(m.tool === BARREL ? 'Das Fass ist voll.' : 'Der Streuer ist voll.');
    if (a === 'holen' && own) hint(`${load(m)} Körbe Weizen aufgeladen. Ab zur Mühle!`);
    if (a === 'mehl' && own) hint('Der Müller mahlt dein Korn. Die Bäckerei backt jetzt Kuchen.');
    if (a === 'ballen') { lay(); if (own) hint(`Ballen ${m.fill[CART]} von ${TOOLS[CART].hold} aufgeladen.`); }
    if (a === 'kuppeln' && own) hint(gut.machines[n].tool ? `${TOOLS[gut.machines[n].tool].name} angekuppelt.` : 'Abgestellt.');
    dressed(false); touched(); keep();
  }

  /** Lädt Ballen auf, an denen der Anhänger vorbeikommt. */
  function grab() {
    const m = gut.machines[TRACTOR], t = performance.now();
    if (drive.n !== TRACTOR || m.tool !== CART || m.fill[CART] >= TOOLS[CART].hold) return;
    const [x, y] = local(drive), i = gut.bales.find((b) => { const [bx, by] = cellAt(b); return Math.hypot(bx - x, by - y) < GRAB && !(asked.get(b) > t); });
    if (i !== undefined) { asked.set(i, t + 2000); deed({ a: 'ballen', w: i }, TRACTOR); }
  }
  /** Fährt von Ballen zu Ballen und zum Schluss ans Silo. Sieht für tick() aus wie eine Bahn. */
  function fetch() {
    let goal = null, way = [], last = false;
    const next = () => {
      const m = gut.machines[TRACTOR], [x, y] = local(drive), far = (i) => { const [bx, by] = cellAt(i); return Math.hypot(bx - x, by - y); };
      const i = m.fill[CART] < TOOLS[CART].hold ? [...gut.bales].filter((b) => !(asked.get(b) > performance.now() + 2500)).sort((a, b) => far(a) - far(b))[0] : undefined;
      if (i === undefined) { if (last || !m.fill[CART]) return null; last = true; goal = null; way = route([at.x + SILO.x, at.y - 8.9]); return way.length ? way : null; }
      goal = i; const [bx, by] = cellAt(i); way = route([at.x + bx, at.y + by]); return way;
    };
    if (!gut.bales.length || !next()) return null;
    return {
      lane: null, get left() { return way.length ? remains(drive, way) : null; }, get goal() { return way.at(-1) ?? null; },
      step() {
        if (goal !== null && !gut.bales.includes(goal)) { if (!next()) return null; near0 = Infinity; }
        const want = chase(drive, way, () => route(way.at(-1)));
        if (want || goal === null) return want;
        if (asked.get(goal) > performance.now()) return { dir: [Math.cos(drive.a), Math.sin(drive.a)], pace: 0 }; // wartet auf den Server
        asked.set(goal, performance.now() + 60000); return next() ? this.step() : null; // nicht zu bekommen
      },
    };
  }

  /** Neben der Maschine aussteigen. */
  function beside(o) {
    const [c, s] = o.heading;
    for (const far of [1.5, 2, 2.6]) for (const side of [1, -1]) { const p = [o.x - s * side * far, o.y + c * side * far]; if (map.free(...p)) return p; }
    return map.nearest(o.x - c * 3, o.y - s * 3);
  }

  const api = {
    get gut() { return gut; }, machines: list, mine, driving,
    get crop() { return crop; },
    /** Die Maschine, in die man von hier aus steigen kann. */
    near() {
      if (me.ride || !free()) return null;
      const gap = (o) => Math.min(...outline(o.no, o).map((c) => Math.hypot(c.x - me.x, c.y - me.y) - c.r));
      return list.filter((o) => gap(o) < REACH && riders(o).length < o.seats.length).sort((a, b) => gap(a) - gap(b))[0] ?? null;
    },
    board(o) {
      const used = new Set(riders(o).map((p) => p.ride.seat)), seat = o.seats.findIndex((_, i) => !used.has(i));
      if (seat < 0) { hint('Hier sind beide Plätze besetzt.'); return false; }
      hop(() => me.board(o, seat));
      if (seat === 0) start(); else hint('Du fährst mit.');
      return true;
    },
    leave() { const o = mine().ferry; stop(); hop(() => me.put(...beside(o))); parked = ''; },
    /** Der Server hat das Einsteigen abgelehnt oder die Verbindung ist neu. */
    thrown() { drive = null; path = []; auto = null; parked = ''; },
    /** Ziel antippen. */
    tap([x, y]) { if (!drive) return; auto = null; path = route([x, y]); drive.tries = 0; near0 = Infinity; if (!path.length) hint('Da kommt die Maschine nicht hin.'); },
    get target() { return path.at(-1); },
    /** Knopf „Bahn fahren“. */
    lane() {
      if (!drive) return;
      if (auto) { auto = null; return; }
      if (gut.machines[drive.n].tool === CART && drive.n === TRACTOR) { auto = fetch(); near0 = Infinity; if (!auto) hint('Es liegen keine Ballen auf den Feldern.'); return; }
      path = []; auto = row(gut, drive, at, now, epoch(), route, (x, y) => t0() < (skip.get(x) ?? 0) || bulks().some((c) => Math.hypot(c.x - at.x - x, c.y - at.y - y) < c.r + 0.9)); near0 = Infinity;
      if (!auto.lane) { auto = null; hint([...skip.values()].some((v) => v > t0()) ? 'Auf dem Rest steht etwas im Weg.' : { plough: 'Hier gibt es keine Stoppeln mehr.', drill: 'Zum Säen muss erst gepflügt sein.', hoe: 'Gerade wächst kein Unkraut.', water: 'Gerade braucht nichts Wasser.', muck: 'Mist kommt auf gepflügte oder frisch gesäte Erde.', press: 'Hier liegt kein Stroh. Das lässt der Mähdrescher bei Weizen und Raps liegen.', reap: 'Gerade ist nichts reif.' }[gear(gut.machines[drive.n], drive.n)?.k] ?? 'Dafür braucht der Traktor ein Gerät.'); }
    },
    get busy() { return !!auto; },
    seed() { crop = (crop + 1) % CROPS.length; },
    /** Lack (0 bis 5) oder Schmuck (ab 10) für die Maschine, in der man sitzt. */
    adorn(w) { if (!drive) return; if (!gut.owned.includes(w) && gut.coins < PRICE) { hint(`Dafür fehlen noch ${PRICE - gut.coins} Taler in der Hofkasse.`); return; } deed({ a: 'putz', w }, drive.n); },
    /** Alles für die Auswahl am Hof: {coins, list: [{w, name, have, on}]} oder null, wenn man gerade nicht schmücken kann. */
    finery() {
      if (!drive || !api.offer().adorn) return null;
      const m = gut.machines[drive.n], item = (w, name, on) => ({ w, name, on, have: gut.owned.includes(w) });
      return { coins: gut.coins, name: list[drive.n].name, list: [...COATS.map(([name], i) => item(i, name, m.coat === i)), ...DECKS.map((name, i) => item(10 + i, name, m.deck === i))] };
    },
    /** Backt die Bäckerei gerade Kuchen? */
    get cake() { return gut.flour > now(); },
    hitch() { const near = toolNear(...local(drive)); deed({ a: 'kuppeln', w: near === gut.machines[TRACTOR].tool ? 0 : near }, TRACTOR); },
    pour() { if (!drive) return; const c = chore(gut, drive.n, ...local(drive), place()); if (c) deed({ a: c.a }, drive.n); },
    home() { deed({ a: 'heim' }, drive ? drive.n : api.stray().no); },
    /** Eine verlassene Maschine weit weg von der Halle, neben der man steht. */
    stray() { const o = api.near(); return o && !riders(o).length && (Math.abs(o.x - at.x) > W / 2 || Math.abs(o.y - at.y) > D / 2) ? o : null; },

    /** Was die Knöpfe gerade anbieten: {text, lane, seed, hitch, pour, home}. */
    offer() {
      const o = mine()?.ferry;
      if (!o) return { home: !!api.stray() };
      const n = o.no, m = gut.machines[n], tool = gear(m, n), name = tool && n === TRACTOR ? `Traktor mit ${tool.name}` : o.name;
      const part = (k) => Math.round(m.fill[k] / TOOLS[k].hold * 100), holds = [load(m) && `${load(m)} Körbe`, m.fill[CART] && `${m.fill[CART]} Ballen`].filter(Boolean).join(', ');
      const text = n === COMBINE ? `${name}, ${Math.round(load(m) / TANKFUL * 100)} % voll` : m.tool === BARREL || m.tool === SPREADER ? `${tool.name}, ${part(m.tool)} % voll` : m.tool === CART ? `Anhänger, ${holds || 'leer'}` : name;
      if (!drive) return { text };
      const [x, y] = local(drive), near = n === TRACTOR ? toolNear(x, y) : 0, out = Math.abs(x) > W / 2 || Math.abs(y) > D / 2;
      return {
        text, lane: tool && !out ? (auto ? 'Anhalten' : m.tool === CART ? (gut.bales.length && m.fill[CART] < tool.hold ? 'Ballen holen' : '') : 'Bahn fahren') : '', seed: tool?.k === 'drill' ? `Saat: ${CROPS[crop].name}` : '',
        hitch: near ? (near === m.tool ? `${TOOLS[near].name} abstellen` : `${TOOLS[near].name} ankuppeln`) : '',
        pour: chore(gut, n, x, y, place())?.text ?? '', adorn: !auto && !path.length && Math.abs(drive.v) < 0.1 && y < -6.4 && !out, home: out || drive.stuck > 1.2 || (drive.tries > 2 && Math.hypot(drive.x - drive.sore[0], drive.y - drive.sore[1]) < 3),
      };
    },

    /** Ein Bild weiter. dir: gedrückte Richtung in der Welt oder null. */
    tick(dt, dir, winter) {
      const t = performance.now(), ms = now(), ep = epoch();
      if (mine() && !drive && mine().seat === 0) start();
      if (drive && !driving()) stop();
      if (!net() && winter) for (let i = 0; i < gut.sown.length; i++) gut.sown[i] += dt * 1000; // allein ruht im Winter, was wächst
      if (drive && (!net() || net().inside)) {
        const o = list[drive.n], others = [...list.filter((q) => q !== o).flatMap((q) => outline(q.no, q)), ...people().filter((p) => !p.ride && Math.abs(p.x - drive.x) + Math.abs(p.y - drive.y) < SHORT).map(person)];
        if (dir) { auto = null; path = []; }
        const feel = touch(gut, drive, at, ms, ep), was = drive.a;
        let want = dir ? { dir, pace: 1 } : null;
        if (!want && auto) { want = auto.step(); if (!want) { auto = null; } }
        if (!want && path.length) want = chase(drive, path, () => route(path.at(-1)));
        const moved = roll(drive, want, dt, feel.top, map, others) * (drive.v < 0 ? -1 : 1);
        // Kommt man dem Ziel lange nicht näher, steht etwas im Weg
        const aim = path.at(-1) ?? (auto?.goal ?? null), gap = path.length ? remains(drive, path) : auto?.left ?? (aim ? Math.hypot(aim[0] - drive.x, aim[1] - drive.y) : 0);
        if (!aim || drive.retreat || gap < near0 - 0.3 || gap > near0 + 12 || auto?.lane !== lane0) { near0 = gap; late = 0; lane0 = auto?.lane; } else late += dt;
        if ((drive.stuck > 1.6 || late > 12 || drive.tries > 6) && (auto || path.length)) { if (auto?.lane) skip.set(auto.lane.x, t0() + 30000); auto = null; path = []; late = drive.tries = 0; hint('Da steht etwas im Weg.'); }
        const now2 = touch(gut, drive, at, ms, ep), done = now2.cells.length ? work(gut, drive.n, now2.cells, crop, ms, ep) : [];
        if (done.length) { show(done); batch.push(...done); touched(); }
        if (now2.full && warned !== 'voll') { warned = 'voll'; if (auto) auto = null; hint({ water: 'Das Fass ist leer. Am Wassertank füllst du es wieder.', muck: 'Der Streuer ist leer. Mist gibt es am Misthaufen.' }[gear(gut.machines[drive.n], drive.n).k] ?? 'Der Korntank ist voll. Lade am Silo ab oder gib das Korn einem Anhänger.'); } else if (!full(gut, drive.n)) warned = '';
        if (done.length && gut.bales.length !== straw.list.length) { lay(); hint(gut.bales.length >= BALES ? 'Hier liegen genug Ballen. Hol sie mit dem Anhänger.' : 'Ein Ballen ist fertig.'); }
        grab();
        o.down = now2.down && Math.abs(drive.v) > 0.05; o.x = drive.x; o.y = drive.y; o.a = drive.a; o.v = drive.v;
        o.z += (map.height(o.x, o.y) - o.z) * Math.min(1, dt * 10);
        o.trundle(moved, wrap(drive.a - was), dt);
        stand(); if (moved) touched();
        flushSend();
      }
      for (const o of list) {
        o.driver = riders(o).find((p) => p.ride.seat === 0) ?? null;
        if (o.pouring && t > o.pouring) o.pouring = 0;
        if (drive && o === list[drive.n]) continue;
        const tr = trails[o.no], was = [o.x, o.y, o.a];
        while (tr.length > 1 && tr[1].at <= t - LAG) tr.shift();
        if (tr.length) {
          const [a, b] = tr, k = b ? Math.max(0, Math.min(1, (t - LAG - a.at) / (b.at - a.at))) : 0;
          o.x = b ? a.x + (b.x - a.x) * k : a.x; o.y = b ? a.y + (b.y - a.y) * k : a.y; o.a = b ? a.a + wrap(b.a - a.a) * k : a.a;
          o.z += (map.height(o.x, o.y) - o.z) * Math.min(1, dt * 10);
        }
        const d = Math.hypot(o.x - was[0], o.y - was[1]), back = (o.x - was[0]) * Math.cos(o.a) + (o.y - was[1]) * Math.sin(o.a) < 0 ? -1 : 1;
        o.v = d > 3 ? 0 : d / Math.max(dt, 0.001) * back; o.down = o.working > t && o.v > 0;
        o.trundle(d > 3 ? 0 : d * back, wrap(o.a - was[2]), dt);
      }
      const key = list.map((o) => `${o.x.toFixed(1)},${o.y.toFixed(1)},${o.a.toFixed(1)}`).join();
      const rolled = list.some((o) => Math.abs(o.v) > 0.05) && straw.nudge(list.flatMap((o) => outline(o.no, o)));
      if (key !== parked || rolled) { parked = key; map.park([...list, ...straw.list, ...stood()], 3.2); }
      const goal = Math.min(1, gut.silo.reduce((a, b) => a + b, 0) / 1500);
      silo.full += (goal - silo.full) * Math.min(1, dt * 1.2);
      if (t - looked > SHOW) { looked = t; show(all); }
      if (!net() && dirty && Math.abs(ms - stored) > SAVE) keep();
    },
    /** Vor dem Zeichnen: geänderte Zellen in den Grafikspeicher. */
    flush(g) { field.flush(g); },
    keep() { stand(); touched(); keep(); },

    // --- Nachrichten vom Server ---
    /** Ganzer Stand nach dem Ankommen. */
    all(msg) { const next = cleanGut(msg); if (!next) return; gut = next; dressed(true); show(all); lay(); },
    /** Jemand ist gefahren oder hat etwas bearbeitet. */
    moved({ m, x, y, a, w, k, at: when }) {
      const o = list[m];
      if (!o) return;
      Object.assign(gut.machines[m], { x, y, a });
      if (o !== driving()) { const tr = trails[m], t = performance.now(), last = tr.at(-1); if (!last || t - last.at > SEND_MS * 1.6) tr.push({ x: o.x, y: o.y, a: o.a, at: t - SEND_MS }); tr.push({ x, y, a, at: t }); if (w?.length) o.working = t + 900; }
      if (w?.length) { show(work(gut, m, w, k, Number.isFinite(when) ? when : now(), epoch())); o.tank = gut.machines[m].tank; if (gut.bales.length !== straw.list.length) lay(); }
    },
    /** Der Server weiß es besser: einzelne Zellen richtigstellen. */
    patch({ c }) { if (!Array.isArray(c)) return; for (const [i, s, t, p = 0] of c) if (Number.isInteger(i) && i >= 0 && i < gut.cells.length && Number.isInteger(s) && s >= 0 && s < SOWN + CROPS.length) { gut.cells[i] = s; gut.sown[i] = t; gut.care[i] = p & 15; show([i]); } },
    /** Auf dem Hof ist etwas geschehen. */
    done({ a, m, w, yard: state }) {
      if (!MACHINES[m]) return;
      const before = gut.machines[m], next = cleanYard(state);
      // Was man selbst gerade fährt und lädt, weiß man besser als die Nachricht, die schon unterwegs war
      if (drive && m !== drive.n && a !== 'umladen') next.machines[drive.n] = gut.machines[drive.n];
      if (drive) Object.assign(next.machines[drive.n], a === 'heim' && m === drive.n ? {} : { x: drive.x, y: drive.y, a: drive.a });
      next.bales = a === 'ballen' ? gut.bales.filter((i) => i !== w) : gut.bales;
      const was = homed && a === 'heim'; if (was) homed = false;
      Object.assign(gut, next);
      if (!was) settled(a, m, before); else dressed(false);
    },
    /** Der Server lehnt die Fahrt ab: zurück an seine Stelle. */
    halted({ x, y, a }) { if (drive) { Object.assign(drive, { x, y, a: Number.isFinite(a) ? a : drive.a, v: 0 }); batch = []; auto = null; path = []; } },

    /** Karteikarten für Felder, Silo, Halle und Maschinen. */
    describe(o) {
      if (o.kind === 'machine') { const m = gut.machines[o.no], who = o.driver, extra = gear(m, o.no); return { title: o.name, sub: who ? (who === me ? 'du fährst' : `${who.look.name || 'jemand'} fährt`) : 'frei, steig ein', lines: o.no === COMBINE ? [`Korntank ${Math.round(load(m) / TANKFUL * 100)} % voll`] : extra ? [`mit ${extra.name}`] : [] }; }
      const cash = `Hofkasse: ${gut.coins} Taler`;
      if (o.kind === 'silo') { const rows = CROPS.map((c, i) => [c.name, gut.silo[i]]).filter((r) => r[1]); return { title: 'Silo', sub: 'gehört allen', lines: [...(rows.length ? rows.map(([n, v]) => `${n}: ${v}`) : ['noch leer']), ...(gut.hay ? [`Strohballen: ${gut.hay}`] : []), cash] }; }
      if (o.kind === 'bales') return { title: 'Strohballen', sub: 'der Anhänger holt sie ab', lines: [] };
      if (o.kind === 'rack') { const t = TOOLS[o.hit], left = Math.round(gut.machines[TRACTOR].fill[o.hit] ?? 0); return { title: t?.name ?? 'Gerät', sub: 'zum Ankuppeln an den Traktor', lines: o.hit === BARREL || o.hit === SPREADER ? [`${Math.round(left / t.hold * 100)} % voll`] : [] }; }
      if (o.kind === 'field') {
        const from = o.no * gut.cells.length / 3, count = new Map();
        for (let i = from; i < from + gut.cells.length / 3; i++) count.set(gut.cells[i], (count.get(gut.cells[i]) ?? 0) + 1);
        const [most] = [...count].sort((a, b) => b[1] - a[1])[0];
        const some = (test) => { let n = 0; for (let j = from; j < from + gut.cells.length / 3; j++) n += !!test(j); return n > 10; }, t = now(), e = epoch();
        if (most === STUBBLE) return { title: 'Stoppelfeld', sub: 'kann gepflügt werden', lines: some((j) => gut.care[j] & STRAW) ? ['Stroh liegt zum Pressen bereit'] : [] };
        if (most === TILLED) return { title: 'Acker', sub: 'frisch gepflügt, bereit zur Saat', lines: some((j) => gut.care[j] & FED) ? ['mit Mist gedüngt'] : [] };
        let i = from; while (gut.cells[i] !== most) i++;
        return { title: CROPS[most - SOWN].name, sub: ['gerade gesät', 'wächst', 'bald so weit', 'reif'][stage(growth(gut, i, t, e))], lines: [[some((j) => gut.care[j] & WET) && 'gewässert', some((j) => gut.care[j] & FED) && 'gedüngt'].filter(Boolean).join(', '), some((j) => weedy(gut, j, t, e)) && 'Hier wächst Unkraut'].filter(Boolean) };
      }
      return { title: { bay: 'Maschinenhalle', tank: 'Wassertank', dung: 'Misthaufen' }[o.kind], lines: { bay: [cash], tank: ['füllt das Wasserfass'], dung: ['gut für den Acker'] }[o.kind] };
    },
  };
  silo.full = Math.min(1, gut.silo.reduce((a, b) => a + b, 0) / 1500);
  dressed(true); show(all); lay();
  return api;
}
export { berth, SLOW };
