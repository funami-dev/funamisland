// Worüber die Bewohner reden. Feste Sätze, die sich auf das beziehen, was auf der Insel wirklich los ist.
import { hash } from './noise.js';
import { LINE } from './social.js';
import { feastOn } from './feast.js';
import { seasonAt } from './season.js';
import { forecast } from './weather.js';

const SLOT = 17; // Sekunden, dann redet am selben Platz vielleicht jemand anderes
const WET = new Set(['regen', 'sturm']);

const WEATHER_TALK = {
  klar: [['Was für ein Himmel heute!', 'Da bleibt keiner gern drinnen.'], ['Heute sieht man bis zum Horizont.', 'Ja, richtig klare Luft.']],
  wolken: [['Ganz schön grau heute.', 'Hauptsache, es bleibt trocken.'], ['Meinst du, das zieht vorbei?', 'Die Möwen sind ganz ruhig. Bestimmt.']],
  regen: [['So ein Schietwetter!', 'Der Garten freut sich.'], ['Du bist ja ganz nass!', 'Ach, das trocknet wieder.']],
  sturm: [['Halt bloß deinen Hut fest!', 'Den hab ich schon zweimal gefangen.'], ['Das pfeift ja heute!', 'Und die Wellen erst!']],
  nebel: [['Ich hätte dich fast nicht erkannt.', 'Bei dem Nebel kein Wunder.'], ['Man sieht die Hand vor Augen nicht.', 'Das gibt sich bis Mittag.']],
  schnee: [['Schau mal, wie das schneit!', 'Ich hab schon ganz kalte Nasenspitzen.'], ['Hast du schon Holz gestapelt?', 'Reicht bis zum Frühling.']],
};
const SEASON_TALK = {
  sommer: [['Warst du schon im Wasser?', 'Nur bis zu den Knien. Kalt!'], ['Die Abende sind jetzt so schön lang.', 'Da sitzt man gern noch draußen.']],
  herbst: [['Die Bäume sind ganz rot geworden.', 'Und ich darf das Laub fegen.'], ['Die Ernte ist drin.', 'Dann kann der Winter kommen.']],
  winter: [['Kalt ist das geworden!', 'Komm rein, der Ofen ist warm.'], ['Am Ufer liegt schon Eis.', 'Geh da bloß nicht drauf!']],
  fruehling: [['Hast du die Krokusse gesehen?', 'Überall! Endlich Frühling.'], ['Die Obstbäume blühen.', 'Das riecht bis in meine Stube.']],
};
const WORK = {
  Markthänd: [['Wie läuft es am Stand?', 'Die Äpfel sind schon fast weg.']], Fernhänd: [['Was bringst du von drüben mit?', 'Neuigkeiten und kalte Füße.']], Nachtwäch: [['Ruhige Nacht gehabt?', 'Nur eine Eule und ich.']],
  Bau: [['Was macht das Feld?', 'Es wächst schneller, als ich hacken kann.']], Bäu: [['Was macht das Feld?', 'Es wächst schneller, als ich hacken kann.']], Fischer: [['Haben sie gebissen?', 'Einer. Aber der war sooo groß!']],
  Wirt: [['Was gibt es heute zu essen?', 'Fischsuppe. Wie gestern.']], Kräm: [['Hast du noch Garn?', 'Blau oder rot, such dir was aus.']], Bäck: [['Das riecht ja herrlich bei dir!', 'Das Brot ist gerade raus.']],
  Schmied: [['Man hört dich durchs ganze Dorf.', 'Dann wisst ihr, dass ich fleißig bin.']], Holz: [['Viel zu tun im Wald?', 'Die Bäume laufen ja nicht weg.']], Bürgerm: [['Wann wird der Weg geflickt?', 'Steht ganz oben auf der Liste.']],
  Pfarr: [['Schönes Läuten heute.', 'Danke, ich übe noch.']], Müller: [['Dreht sie sich?', 'Immer rundherum.']], Leucht: [['Brennt oben das Licht?', 'Jede Nacht. Versprochen.']],
  Schneider: [['Kannst du mir die Hose flicken?', 'Schon wieder das Knie?']], Tischler: [['Mein Stuhl wackelt.', 'Bring ihn vorbei, dann schau ich.']], Weber: [['Neue Wolle da?', 'Ganz weiche, von den Schafen hier.']], Lehrer: [['Und, sind sie brav gewesen?', 'Heute hat nur einer aus dem Fenster geguckt.']],
  Töpfer: [['Ist die Kanne fertig?', 'Morgen. Sie muss noch abkühlen.']], Imker: [['Wie geht es den Bienen?', 'Die arbeiten mehr als wir alle.']], Schuster: [['Die Sohle ist durch.', 'Du läufst ja auch die halbe Insel ab.']], Korb: [['Hast du noch einen Korb?', 'Einen großen, mit Henkel.']],
  Arzt: [['Mich zwickt es im Rücken.', 'Dann setz dich öfter mal hin.']], Ärzt: [['Mich zwickt es im Rücken.', 'Dann setz dich öfter mal hin.']], Gärtner: [['Was blüht denn bei dir?', 'Alles, was die Schnecken übrig lassen.']], Musiker: [['Spielst du heute Abend?', 'Wenn die Saite hält.']],
  Netz: [['Wieder ein Loch im Netz?', 'Eins? Das ist nur noch Loch!']], Boots: [['Schwimmt es schon?', 'Fast. Es fehlt noch der Boden.']], Maler: [['Was malst du gerade?', 'Das Meer. Es hält nie still.']], Kerzen: [['Hast du noch Kerzen?', 'Genug für jeden dunklen Abend.']], Kräuter: [['Was hilft gegen Schnupfen?', 'Thymian. Und Geduld.']],
};
const SMALL = [['Na, alles gut bei dir?', 'Muss ja. Und selbst?', 'Kann nicht klagen.'], ['Hast du kurz Zeit?', 'Für dich immer.', 'Ach, ich wollte nur mal schnacken.'], ['Hast du gut geschlafen?', 'Wie ein Stein.'], ['Wohin so eilig?', 'Nirgends. Ich gehe immer so.']];

const has = (p, act) => p.place.act === act && !p.busy;

/** Alles, was gerade zum Gespräch passt: Nummer des Themas -> [Satz, Antwort, …]. */
function topics(a, b, { people, kind, season, total, seed, towns, ferry }, pick) {
  const out = {}, A = a.who, B = b.who, hour = total % 24, cold = season.snow > 0.5, town = towns[a.shore].name, there = towns[1 - a.shore]?.name;
  const add = (n, list) => { if (list) out[n] = list[Math.floor(pick(n) * list.length)]; };
  const mine = (p) => p === a || p === b;
  add(0, WEATHER_TALK[cold && WET.has(kind) ? 'schnee' : kind]);
  add(1, SEASON_TALK[season.kind]);
  add(2, cold && B.job.startsWith('Bau') || cold && B.job === 'Bäuerin' ? [['Was macht das Feld?', 'Es schläft unter dem Schnee.']] : Object.entries(WORK).find(([start]) => B.job.startsWith(start))?.[1]);
  add(3, a.talk ? SMALL : SMALL.slice(0, -1)); // der letzte passt nur im Gehen
  // Die Vorhersage stimmt, es ist ja dieselbe wie für den Himmel
  const soon = forecast(total + 5, seed);
  if (soon !== kind && WET.has(soon) !== WET.has(kind)) out[4] = WET.has(soon) ? [cold ? 'Das riecht nach Schnee.' : 'Mein Knie sagt, es gibt Regen.', 'Dann hol ich lieber die Wäsche rein.'] : ['Bald klart es auf.', 'Woher weißt du das immer?'];
  const known = people.filter((p) => p !== a && p !== b && p.shore === a.shore), one = known[Math.floor(pick(20) * known.length)];
  const sails = known.filter((p) => p.ride);
  if (ferry && sails.length) { const p = sails[Math.floor(pick(21) * sails.length)]; out[5] = [`${p.who.first} ist mit der Fähre unterwegs.`, `Nach ${towns[1 - p.ride.from].name}? Schöne Fahrt!`]; }
  const away = ferry && known.find((p) => p.who.job.startsWith('Fernhänd') && !p.ride && p.place.shore === 1 - a.shore);
  if (away) out[6] = [`Weißt du, wo ${away.who.first} steckt?`, `Drüben in ${there}.`];
  if (one?.who.rival && !mine(one.who.rival)) out[7] = [`${one.who.first} und ${one.who.rival.who.first} reden wieder nicht miteinander.`, 'Worum ging es noch mal?', 'Das weiß keiner mehr.'];
  if (one?.who.partner && !mine(one.who.partner)) out[8] = [`${one.who.first} und ${one.who.partner.who.first} sind so ein nettes Paar.`, 'Die streiten sich nur ums Fenster.'];
  if (one?.who.friends.length && !mine(one.who.friends[0])) out[9] = [`${one.who.first} hockt ständig mit ${one.who.friends[0].who.first} zusammen.`, 'Die kennen sich seit der Schule.'];
  const at = known.find((p) => has(p, 'fish'));
  if (at) out[10] = [`${at.who.first} steht am Steg und angelt.`, 'Und, beißt was?', 'Bisher nur die Mücken.'];
  if (A.friends.includes(b)) { out[11] = ['Komm doch bald mal vorbei!', 'Gern, ich bring Kuchen mit.']; if (hour > 13 && hour < 19) out[12] = ['Heute Abend im Gasthaus?', cold ? 'Klar, drinnen am Ofen.' : 'Klar, halt mir einen Platz frei!']; }
  if (A.partner === b) add(30, [['Hast du die Tür zugemacht?', 'Ich dachte, du!'], ['Was essen wir heute?', 'Was du kochst, mein Schatz.']]);
  if (A.sibling === b) add(31, [['Du hast noch meinen Schirm.', 'Welchen Schirm?'], ['Mutter hätte das anders gemacht.', 'Mutter hätte gar nichts gesagt.']]);
  const day = Math.floor(total / 24), today = feastOn(day, season.kind), next = feastOn(day + 1, seasonAt((day + 1) * 24 + 12).kind), title = today.title;
  if (hour >= today.from && hour < today.to) out[14] = today.id === 'market' ? ['Heute ist ja was los auf dem Markt!', 'Und alles frisch vom Feld.'] : today.id === 'music' ? ['Hörst du die Geige?', 'Da kribbelt es in den Füßen.'] : [`So ein schönes ${title}!`, 'Tanzt du nachher mit mir?', 'Wenn du mir nicht auf die Füße trittst.'];
  else if (hour > 6 && hour < today.from) out[15] = [`Heute ist ${title}. Kommst du auch?`, today.id === 'music' ? 'Klar, ins Gasthaus immer.' : 'Das lasse ich mir nicht entgehen.'];
  else if (hour > 12 && season.kind === seasonAt(total).kind) out[15] = [`Morgen ist ${next.title}.`, 'Schon wieder? Wie die Zeit vergeht.'];
  if (hour > 19) out[13] = [`Schön ruhig in ${town} heute Abend.`, 'So mag ich das.'];
  return out;
}

/** Etwas Neues von der Insel, das v einem Spieler erzählt. turn wechselt das Thema. */
export function news(v, turn, env) {
  const list = topics(v, v, env, (n) => hash(v.id, turn, 40 + n));
  const fit = [0, 1, 4, 5, 7, 8, 9, 10, 14, 15].filter((n) => list[n]); // die übrigen Themen passen nur unter Bewohnern
  return list[fit[(turn + v.id) % fit.length]][0];
}

/** Ein Gespräch als Sätze, abwechselnd a und b. key macht es zu diesem einen Gespräch, greet beginnt mit einem Gruß. */
export function exchange(a, b, key, env, greet) {
  const pick = (n) => hash(a.id * 131 + b.id, key, 40 + n), list = topics(a, b, env, pick), hour = env.total % 24;
  // Jedes Thema hat sein eigenes Los. Fällt eines weg, bleiben die anderen, wie sie sind: So hört auch dasselbe, wer später dazukommt
  const [, lines] = Object.entries(list).map(([n, l]) => [pick(100 + +n) + (+n === 14 ? 0.1 : 0), l]).reduce((x, y) => (y[0] > x[0] ? y : x));
  const hello = hour < 10 ? 'Moin' : hour > 18 ? 'Guten Abend' : pick(34) < 0.5 ? 'Moin' : 'Hallo';
  return greet ? [`${hello}, ${b.who.first}!`, ...lines].slice(0, 4) : lines;
}

/**
 * Was wird gerade gesagt? Liefert [{who, text, key}]. clock sind Sekunden, für alle gleich.
 * Wer sich unterwegs trifft, redet nach dem Takt aus social.js, wer beisammen sitzt oder steht, in festen Abschnitten.
 */
export function chatter(env, clock) {
  const { people, room } = env, out = [];
  for (const a of people) if (a.talk && a.id < a.talk.other.id && a.talk.other.talk) {
    const b = a.talk.other, n = Math.floor((LINE * 4 - a.talk.left) / LINE), key = a.talk.key;
    a.talk.lines ??= exchange(a, b, key, env, true);
    // Der Gruß und der erste Satz kommen von a, danach geht es hin und her
    const line = a.talk.lines[n];
    if (line) out.push({ who: n < 2 || n % 2 ? a : b, text: line, key: `${a.id}-${key}-${n}` });
  }
  const slot = Math.floor(clock / SLOT), n = Math.floor((clock - slot * SLOT) / LINE), used = new Set();
  const calm = people.filter((p) => !p.busy && !p.talk && (p.ride || !p.place.inside || (room && p.place.room === room && p.spot && !p.asleep)));
  const close = (a, q) => !!q.ride === !!a.ride && q.place.inside === a.place.inside && Math.abs(where(q)[0] - where(a)[0]) + Math.abs(where(q)[1] - where(a)[1]) < 2.3;
  // Erst laufende Gespräche: Die Paare bleiben fest; geht einer weg, verstummt es
  const going = calm.filter((a) => a.small?.slot === slot);
  for (const a of going) used.add(a).add(a.small.b);
  if (n === 0) for (const a of calm) {
    if (used.has(a) || hash(a.id, slot, 71) > 0.55) continue;
    const b = calm.find((q) => q !== a && !used.has(q) && a.who.rival !== q && close(a, q));
    if (!b) continue;
    used.add(a).add(b); going.push(a);
    a.small = { slot, b, lines: exchange(a, b, slot, env, false) };
  }
  for (const a of going) {
    const { b, lines } = a.small;
    if (!lines[n] || !calm.includes(b) || !close(a, b)) continue;
    out.push({ who: n % 2 ? b : a, text: lines[n], key: `${a.id}-${slot}-${n}` });
  }
  return out;
}
const where = (p) => (p.place.inside && p.spot ? p.spot : [p.x, p.y]);
