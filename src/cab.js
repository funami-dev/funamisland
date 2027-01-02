// Der Spieler auf dem Gut: einsteigen, fahren, arbeiten, abladen. Allein rechnet der Browser, auf gemeinsamen Inseln prüft der Server mit.
// Regeln: estate.js, Fahrverhalten: drive.js, Bilder: objects/machines.js und objects/crops.js.
import { atSilo, berth, cleanGut, cleanYard, COMBINE, CROPS, found, gear, growth, load, MACHINES, packGut, REACH, SLOW, SOWN, spot, stage, STUBBLE, TANKFUL, TILLED, toolNear, TOOLS, TRACTOR, W, D, work, yard } from './estate.js';
import { chase, outline, person, roll, row, touch } from './drive.js';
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
 * @param {() => object} o.net  Verbindung oder null; now: Uhr in Millisekunden; epoch: Beginn der gemeinsamen Insel
 */
export function cab({ at, world, map, me, saved, save, people, guests, net, now, epoch, hint, hop, free }) {
  const list = world.filter((o) => o.kind === 'machine'), field = world.find((o) => o.kind === 'crops'), silo = world.find((o) => o.kind === 'silo');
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

  /** Zeigt Zellen so, wie sie jetzt sind. */
  function show(cells) { for (const i of cells) field.show(i, gut.cells[i], gut.cells[i] < SOWN ? 0 : stage(growth(gut, i, now(), epoch()))); }
  /** Bauchige Hindernisse für die Wegsuche: die anderen Maschinen. */
  const bulks = () => list.filter((q) => q !== driving()).flatMap((q) => outline(q.no, q));
  const all = Array.from(gut.cells, (_, i) => i);
  /** Übernimmt Geräte, Ladung und Silo in die Bilder; place: auch die Standorte. */
  function dressed(place) {
    list.forEach((o, n) => {
      const m = gut.machines[n];
      o.tool = m.tool; o.tank = m.tank;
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
    hint(n === COMBINE ? 'Reife Felder mähst du beim Überfahren. Voll? Dann zum Silo.' : gut.machines[n].tool ? `${TOOLS[gut.machines[n].tool].name} hängt dran.` : 'Pflug und Sämaschine stehen nebenan in der Halle.');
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
    const before = load(m);
    if (!yard(gut, n, act, ...local(o))) return false;
    settled(act.a, n, before);
    return true;
  }
  /** Nach einer Handlung auf dem Hof: Bilder anpassen. */
  function settled(a, n, amount) {
    const o = list[n], own = driving() === o;
    if (a === 'heim') {
      const put = () => { Object.assign(o, spot(gut.machines[n], n, at), { v: 0, down: false }); o.z = map.height(o.x, o.y); trails[n].length = 0; };
      if (mine()?.ferry === o) hop(() => { put(); me.carry(); }); else put();
      if (own) { drive = { n, x: o.x, y: o.y, a: o.a, v: 0 }; path = []; auto = null; }
    }
    if (a === 'laden') { o.pouring = performance.now() + 2600; if (own) hint(`${amount} Körbe sind im Silo.`); }
    if (a === 'kuppeln' && own) hint(gut.machines[n].tool ? `${TOOLS[gut.machines[n].tool].name} angekuppelt.` : 'Abgestellt.');
    dressed(false); touched(); keep();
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
    tap([x, y]) { if (!drive) return; auto = null; path = map.haul([drive.x, drive.y], [x, y], MACHINES[drive.n].need, bulks()); near0 = Infinity; if (!path.length) hint('Da kommt die Maschine nicht hin.'); },
    get target() { return path.at(-1); },
    /** Knopf „Bahn fahren“. */
    lane() {
      if (!drive) return;
      if (auto) { auto = null; return; }
      path = []; auto = row(gut, drive, at, now, epoch(), (to) => map.haul([drive.x, drive.y], to, MACHINES[drive.n].need, bulks()), (x, y) => t0() < (skip.get(x) ?? 0) || bulks().some((c) => Math.hypot(c.x - at.x - x, c.y - at.y - y) < c.r + 0.9)); near0 = Infinity;
      if (!auto.lane) { auto = null; hint([...skip.values()].some((v) => v > t0()) ? 'Auf dem Rest steht etwas im Weg.' : { plough: 'Hier gibt es keine Stoppeln mehr.', drill: 'Zum Säen muss erst gepflügt sein.', reap: 'Gerade ist nichts reif.' }[gear(gut.machines[drive.n], drive.n)?.k] ?? 'Dafür braucht der Traktor ein Gerät.'); }
    },
    get busy() { return !!auto; },
    seed() { crop = (crop + 1) % CROPS.length; },
    hitch() { const near = toolNear(...local(drive)); deed({ a: 'kuppeln', w: near === gut.machines[TRACTOR].tool ? 0 : near }, TRACTOR); },
    pour() { deed({ a: 'laden' }, COMBINE); },
    home() { deed({ a: 'heim' }, drive ? drive.n : api.stray().no); },
    /** Eine verlassene Maschine weit weg von der Halle, neben der man steht. */
    stray() { const o = api.near(); return o && !riders(o).length && (Math.abs(o.x - at.x) > W / 2 || Math.abs(o.y - at.y) > D / 2) ? o : null; },

    /** Was die Knöpfe gerade anbieten: {text, lane, seed, hitch, pour, home}. */
    offer() {
      const o = mine()?.ferry;
      if (!o) return { home: !!api.stray() };
      const n = o.no, m = gut.machines[n], tool = gear(m, n), name = tool && n === TRACTOR ? `Traktor mit ${tool.name}` : o.name;
      const text = n === COMBINE ? `${name}, ${Math.round(load(m) / TANKFUL * 100)} % voll` : name;
      if (!drive) return { text };
      const [x, y] = local(drive), near = n === TRACTOR ? Math.max(0, toolNear(x, y)) : 0, out = Math.abs(x) > W / 2 || Math.abs(y) > D / 2;
      return {
        text, lane: tool && !out ? (auto ? 'Anhalten' : 'Bahn fahren') : '', seed: tool?.k === 'drill' ? `Saat: ${CROPS[crop].name}` : '',
        hitch: near ? (near === m.tool ? `${TOOLS[near].name} abstellen` : `${TOOLS[near].name} ankuppeln`) : '',
        pour: n === COMBINE && load(m) > 0 && atSilo(x, y), home: out || drive.stuck > 1.2,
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
        if (!want && path.length) want = chase(drive, path);
        const moved = roll(drive, want, dt, feel.top, map, others) * (drive.v < 0 ? -1 : 1);
        // Kommt man dem Ziel lange nicht näher, steht etwas im Weg
        const aim = path.at(-1) ?? (auto?.goal ?? null), gap = aim ? Math.hypot(aim[0] - drive.x, aim[1] - drive.y) : 0;
        if (!aim || gap < near0 - 0.3 || gap > near0 + 12 || auto?.lane !== lane0) { near0 = gap; late = 0; lane0 = auto?.lane; } else late += dt;
        if ((drive.stuck > 1.6 || late > 12) && (auto || path.length)) { if (auto?.lane) skip.set(auto.lane.x, t0() + 30000); auto = null; path = []; late = 0; hint('Da steht etwas im Weg.'); }
        const now2 = touch(gut, drive, at, ms, ep), done = now2.cells.length ? work(gut, drive.n, now2.cells, crop, ms, ep) : [];
        if (done.length) { show(done); batch.push(...done); touched(); }
        if (now2.full && warned !== 'voll') { warned = 'voll'; hint('Der Korntank ist voll. Lade am Silo ab.'); } else if (!now2.full && load(gut.machines[drive.n]) < TANKFUL) warned = '';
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
      if (key !== parked) { parked = key; map.park(list, 3.2); }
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
    all(msg) { const next = cleanGut(msg); if (!next) return; gut = next; dressed(true); show(all); parked = ''; },
    /** Jemand ist gefahren oder hat etwas bearbeitet. */
    moved({ m, x, y, a, w, k, at: when }) {
      const o = list[m];
      if (!o) return;
      Object.assign(gut.machines[m], { x, y, a });
      if (o !== driving()) { const tr = trails[m], t = performance.now(), last = tr.at(-1); if (!last || t - last.at > SEND_MS * 1.6) tr.push({ x: o.x, y: o.y, a: o.a, at: t - SEND_MS }); tr.push({ x, y, a, at: t }); if (w?.length) o.working = t + 900; }
      if (w?.length) { show(work(gut, m, w, k, Number.isFinite(when) ? when : now(), epoch())); o.tank = gut.machines[m].tank; }
    },
    /** Der Server weiß es besser: einzelne Zellen richtigstellen. */
    patch({ c }) { if (!Array.isArray(c)) return; for (const [i, s, t] of c) if (Number.isInteger(i) && i >= 0 && i < gut.cells.length && Number.isInteger(s) && s >= 0 && s < SOWN + CROPS.length) { gut.cells[i] = s; gut.sown[i] = t; show([i]); } },
    /** Auf dem Hof ist etwas geschehen. */
    done({ a, m, yard: state }) {
      const before = load(gut.machines[m] ?? { tank: [] }), next = cleanYard(state);
      if (drive) Object.assign(next.machines[drive.n], a === 'heim' && m === drive.n ? {} : { x: drive.x, y: drive.y, a: drive.a });
      const was = homed && a === 'heim'; if (was) homed = false;
      Object.assign(gut, next);
      if (MACHINES[m] && !was) settled(a, m, before); else dressed(false);
    },
    /** Der Server lehnt die Fahrt ab: zurück an seine Stelle. */
    halted({ x, y, a }) { if (drive) { Object.assign(drive, { x, y, a: Number.isFinite(a) ? a : drive.a, v: 0 }); batch = []; auto = null; path = []; } },

    /** Karteikarten für Felder, Silo, Halle und Maschinen. */
    describe(o) {
      if (o.kind === 'machine') { const m = gut.machines[o.no], who = o.driver, extra = gear(m, o.no); return { title: o.name, sub: who ? (who === me ? 'du fährst' : `${who.look.name || 'jemand'} fährt`) : 'frei, steig ein', lines: o.no === COMBINE ? [`Korntank ${Math.round(load(m) / TANKFUL * 100)} % voll`] : extra ? [`mit ${extra.name}`] : [] }; }
      if (o.kind === 'silo') { const rows = CROPS.map((c, i) => [c.name, gut.silo[i]]).filter((r) => r[1]); return { title: 'Silo', sub: 'gehört allen', lines: rows.length ? rows.map(([n, v]) => `${n}: ${v}`) : ['noch leer'] }; }
      if (o.kind === 'field') {
        const from = o.no * gut.cells.length / 3, count = new Map();
        for (let i = from; i < from + gut.cells.length / 3; i++) count.set(gut.cells[i], (count.get(gut.cells[i]) ?? 0) + 1);
        const [most] = [...count].sort((a, b) => b[1] - a[1])[0];
        if (most === STUBBLE) return { title: 'Stoppelfeld', sub: 'kann gepflügt werden', lines: [] };
        if (most === TILLED) return { title: 'Acker', sub: 'frisch gepflügt, bereit zur Saat', lines: [] };
        let i = from; while (gut.cells[i] !== most) i++;
        return { title: CROPS[most - SOWN].name, sub: ['gerade gesät', 'wächst', 'bald so weit', 'reif'][stage(growth(gut, i, now(), epoch()))], lines: [] };
      }
      return { title: { bay: 'Maschinenhalle', tank: 'Wassertank', dung: 'Misthaufen' }[o.kind], lines: [] };
    },
  };
  silo.full = Math.min(1, gut.silo.reduce((a, b) => a + b, 0) / 1500);
  dressed(true); show(all);
  return api;
}
export { berth, SLOW };
