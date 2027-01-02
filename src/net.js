// Verbindung zu einer gemeinsamen Insel. Bricht sie ab, wird sie von selbst neu aufgebaut.
import { pack } from './home.js';
import { CLOSED, PING, PONG, round, SEND_MS, SERVER } from './protocol.js';

// Über Vercel laufen weder WebSockets noch die Begrenzung je Besucher, von dort geht es direkt zum Server
const base = location.hostname.endsWith('.vercel.app') ? SERVER : location.origin;

/** Legt eine gemeinsame Insel an und liefert ihre Kennung. */
export async function createIsland(seed) {
  let answer;
  try { answer = await fetch(`${base}/api/insel?seed=${seed}`, { method: 'POST' }); } catch { throw new Error('Der Server ist gerade nicht zu erreichen.'); }
  if (answer.status === 429) throw new Error('Das waren viele Inseln auf einmal. Bitte warte eine Minute.');
  if (!answer.ok) throw new Error('Hier läuft kein Server für gemeinsame Inseln.');
  return (await answer.json()).id;
}

/**
 * @param {string} id  Kennung aus dem Einladungslink
 * @param {string} own  geheime Kennung dieses Browsers, zu ihr gehört das eigene Haus
 * @param {object} on  insel, da, neu, geh, tut, sag, hat, tier, haus, beet, topf, besuch, museum, post, weg, halt: Nachrichten (siehe protocol.js); lost(): Verbindung weg, neuer Versuch läuft; end(grund): endgültig vorbei
 */
export function connect(id, own, on) {
  // Weist diese Seite beim Neuverbinden aus. Bleibt geheim, andere sehen nur eine Nummer.
  const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  let ws, tries = 0, heard = 0, inside = false, sentAt = 0, sx, sy, timer;

  function open() {
    const mine = ws = new WebSocket(`${base.replace(/^http/, 'ws')}/api/insel/${id}`);
    heard = Date.now();
    mine.onmessage = ({ data }) => {
      if (mine !== ws) return;
      heard = Date.now();
      if (data === PONG) return;
      const msg = JSON.parse(data);
      if (msg.t === 'da') { inside = true; tries = 0; }
      on[msg.t]?.(msg);
    };
    mine.onclose = ({ code }) => { if (mine === ws) dropped(code); };
  }
  function dropped(code) {
    ws = null; inside = false;
    const reason = Object.keys(CLOSED).find((k) => CLOSED[k] === code);
    if (reason) { clearInterval(beat); on.end(reason); return; }
    on.lost();
    clearTimeout(timer);
    timer = setTimeout(open, Math.min(15000, 800 * 2 ** tries++) * (0.7 + Math.random() * 0.6));
  }
  const send = (msg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); };
  // Lebenszeichen; bleibt die Antwort aus, ist die Leitung tot, auch wenn der Browser es noch nicht weiß
  const beat = setInterval(() => {
    if (!ws) return;
    if (Date.now() - heard > 130000) { const dead = ws; dropped(); dead.close(); } // Hintergrund-Tabs melden sich nur jede Minute
    else if (ws.readyState === WebSocket.OPEN) ws.send(PING);
  }, 20000);
  addEventListener('online', () => { if (!ws) { clearTimeout(timer); tries = 0; open(); } });
  open();

  return {
    enter(look, x, y, act) { [sx, sy] = [round(x), round(y)]; send({ t: 'rein', key, own, look, x: sx, y: sy, act }); },
    /** Meldet die Position, aber nicht öfter als nötig. */
    move(x, y) {
      x = round(x); y = round(y);
      const now = performance.now();
      if (!inside || (x === sx && y === sy) || now - sentAt < SEND_MS) return;
      sentAt = now; sx = x; sy = y;
      send({ t: 'geh', x, y });
    },
    /** Meldet, was die Figur im Stehen tut, vorher ihre genaue Stelle: Mitspieler rechnen von dort aus. */
    act(act, x, y) {
      if (!inside) return;
      sentAt = 0; this.move(x, y);
      send({ t: 'tut', act });
    },
    get inside() { return inside; },
    /** Am Steuer: Standort und bearbeitete Zellen. Wie oft, entscheidet cab.js. */
    drive(x, y, a, w, k) { if (!inside) return; sx = sy = NaN; send({ t: 'fahr', x: round(x), y: round(y), a: Math.round(a * 1000) / 1000, ...(w.length ? { w, k } : {}) }); },
    /** Kuppeln, abladen oder in die Halle stellen, siehe yard() in estate.js. */
    yard(deed) { if (inside) send({ t: 'hof', ...deed }); },
    hold(h) { if (inside) send({ t: 'hat', h }); },
    /** Umgang mit einem Tier, siehe cleanPet. Vorher die eigene Stelle, wie bei act(). */
    pet(msg, x, y) { if (!inside) return; sentAt = 0; this.move(x, y); send({ t: 'tier', ...msg }); },
    /** Einziehen oder Umräumen. false: gerade keine Verbindung. */
    home(n, items, pet) { if (inside) send({ t: 'haus', n, items: pack(items), pet }); return inside; },
    /** Am Garten von Haus n arbeiten, siehe tend() in garden.js. false: gerade keine Verbindung. */
    tend(n, deed) { if (inside) send({ t: 'beet', n, ...deed }); return inside; },
    /** Suppe kochen oder essen, siehe stew() in harvest.js. */
    stew(n, deed) { if (inside) send({ t: 'topf', n, ...deed }); return inside; },
    /** Bewohner v kommt zu Besuch, siehe invite() in calls.js. */
    call(v, way) { if (inside) send({ t: 'besuch', v, way }); },
    /** Bei Bewohner v anklopfen, siehe host() in calls.js. false: gerade keine Verbindung. */
    knock(v, way) { if (inside) send({ t: 'besuch', v, way, heim: true }); return inside; },
    /** Dem Museum etwas schenken, siehe museum.js. false: gerade keine Verbindung. */
    donate(k) { if (inside) send({ t: 'museum', k }); return inside; },
    /** Zettel in den Briefkasten von Haus n, siehe post.js. false: gerade keine Verbindung. */
    slip(n, text) { if (inside) send({ t: 'zettel', n, text }); return inside; },
    /** Zettel bis zum Zeitpunkt at sind angekommen. */
    received(at) { send({ t: 'post', at }); },
    /** false: gerade keine Verbindung. */
    say(text) { if (inside) send({ t: 'sag', text }); return inside; },
    look(look) { send({ t: 'look', look }); },
    /** Der Server hat einen Schritt abgelehnt und die Figur steht nun hier. */
    settled(x, y) { sx = x; sy = y; },
  };
}
