// Wer ist wer: Namen und Berufe der Bewohner und was man über sie und die Gebäude sagen kann.
import { rng } from './noise.js';
import { townAt } from './plan.js';
import { household, ties } from './social.js';

const WOMEN = 'Ada Alma Anneke Antje Beke Berta Carla Clara Dörte Edda Elke Elsa Emma Femke Frieda Gesa Grete Hanna Hedda Helene Hilke Ida Ilse Imke Inga Jette Johanna Karla Katrin Lene Lina Lotte Maike Marta Mathilda Meta Mina Nele Nora Paula Rieke Rosa Selma Silke Stine Svea Tilda Tomma Ulla Wiebke'.split(' ');
const MEN = 'Albert Anton Arne Bendix Bruno Carl Detlef Eike Emil Enno Erik Fiete Focko Frerk Fritz Georg Gustav Hannes Hauke Henrik Hinnerk Ingo Jakob Jan Jasper Joris Jost Karl Keno Klaas Konrad Lars Leif Lorenz Ludwig Malte Mats Momme Nils Ole Oskar Otto Paul Piet Rasmus Ruben Sönke Theo Thies Wilko'.split(' ');
const FAMILIES = 'Ahlers Albers Asmussen Behrens Boysen Brandt Brodersen Carstens Claasen Dirksen Ebeling Feddersen Fock Friedrichs Gerdes Hansen Harms Hinrichs Ibsen Jacobs Jansen Jessen Ketelsen Kröger Kruse Lorenzen Lüders Martens Matthiesen Meinert Nissen Ohlsen Paulsen Petersen Quast Reimers Rickmers Sievers Steffens Storm Tamm Thomsen Tiedemann Uhl Voss Wessel Wulf Zander'.split(' ');

/** Berufe als [Mann, Frau]. */
export const JOBS = {
  trader: ['Markthändler', 'Markthändlerin'], traveller: ['Fernhändler', 'Fernhändlerin'], watch: ['Nachtwächter', 'Nachtwächterin'],
  farmer: ['Bauer', 'Bäuerin'], fisher: ['Fischer', 'Fischerin'], inn: ['Wirt', 'Wirtin'], shop: ['Krämer', 'Krämerin'], bakery: ['Bäcker', 'Bäckerin'],
  smithy: ['Schmied', 'Schmiedin'], cabin: ['Holzfäller', 'Holzfällerin'], townhall: ['Bürgermeister', 'Bürgermeisterin'], church: ['Pfarrer', 'Pfarrerin'],
  museum: ['Museumsleiter', 'Museumsleiterin'],
  watermill: ['Müller', 'Müllerin'], mill: ['Müller', 'Müllerin'], lighthouse: ['Leuchtturmwärter', 'Leuchtturmwärterin'],
};
/** Berufe der übrigen Dorfleute. Sie arbeiten daheim und sind dazwischen viel unterwegs. */
const CRAFTS = [['Schneider', 'Schneiderin'], ['Tischler', 'Tischlerin'], ['Weber', 'Weberin'], ['Lehrer', 'Lehrerin'], ['Töpfer', 'Töpferin'], ['Imker', 'Imkerin'], ['Schuster', 'Schusterin'], ['Korbflechter', 'Korbflechterin'], ['Arzt', 'Ärztin'], ['Gärtner', 'Gärtnerin'], ['Musiker', 'Musikerin'], ['Netzflicker', 'Netzflickerin'], ['Bootsbauer', 'Bootsbauerin'], ['Maler', 'Malerin'], ['Kerzenzieher', 'Kerzenzieherin'], ['Kräuterkundiger', 'Kräuterkundige']];

/** Name, wo man drin ist, wohin man geht. */
const HOUSES = {
  house: ['Wohnhaus'], inn: ['Gasthaus', 'im Gasthaus', 'ins Gasthaus'], shop: ['Laden', 'im Laden', 'in den Laden'], bakery: ['Bäckerei', 'in der Bäckerei', 'in die Bäckerei'],
  smithy: ['Schmiede', 'in der Schmiede', 'in die Schmiede'], townhall: ['Rathaus', 'im Rathaus', 'ins Rathaus'], church: ['Kirche', 'in der Kirche', 'in die Kirche'],
  watermill: ['Wassermühle', 'in der Wassermühle', 'zur Wassermühle'], mill: ['Windmühle', 'in der Windmühle', 'zur Windmühle'], lighthouse: ['Leuchtturm', 'im Leuchtturm', 'zum Leuchtturm'],
  hut: ['Fischerhütte', 'in der Fischerhütte', 'zur Fischerhütte'], cabin: ['Blockhaus', 'im Blockhaus', 'zum Blockhaus'], barn: ['Scheune', 'in der Scheune', 'in die Scheune'],
  museum: ['Museum', 'im Museum', 'ins Museum'],
  home: ['Leeres Haus', 'im leeren Haus', 'zum leeren Haus'],
  greenhouse: ['Gewächshaus', 'im Gewächshaus', 'ins Gewächshaus'],
};

/** Gibt jedem Bewohner Namen und Beruf. list: [{person, house, job}]; ein Haus, ein Familienname. Eigener Würfel, damit sich an der Insel nichts verschiebt. */
export function introduce(list, seed) {
  const rand = rng(seed * 7 + 3), deck = (cards) => { const c = [...cards]; for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; } let n = 0; return () => c[n++ % c.length]; };
  const names = [deck(MEN), deck(WOMEN)], family = deck(FAMILIES), craft = deck(CRAFTS), families = new Map();
  for (const { person, house, job } of list) {
    if (!families.has(house)) families.set(house, house.family = family());
    const w = person.woman ? 1 : 0;
    person.who = { first: names[w](), family: families.get(house), job: (JOBS[job] ?? craft())[w], woman: !!w, house };
  }
}

const full = ({ first, family }) => `${first} ${family}`;
const visit = (house) => (house.family ? `Familie ${house.family}` : 'Bekannten');
/** Was tut er gerade? */
export function doing(v, towns) {
  const { place, target, ride, bound, who } = v, home = (p) => p.of === who.house;
  if (ride) return `fährt mit der Fähre nach ${towns[1 - ride.from].name}`;
  if (v.talk) return `unterhält sich mit ${v.talk.other.who.first} ${v.talk.other.who.family}`;
  if (v.busy) {
    if (target.say) return target.say[1];
    if (home(target)) return 'auf dem Heimweg';
    return target.of ? `auf dem Weg ${target.of.type === 'home' && target.of.owned ? `zu ${target.of.owned}` : target.of.type === 'house' ? `zu ${visit(target.of)}` : HOUSES[target.of.type][2]}` : 'unterwegs';
  }
  if (bound) return 'wartet auf die Fähre';
  if (place.say) return place.say[0];
  if (!place.of) return '';
  const { type } = place.of;
  return home(place) && ['house', 'hut', 'cabin'].includes(type) ? 'zu Hause' : type === 'home' && place.of.owned ? `zu Besuch bei ${place.of.owned}` : type === 'house' ? `zu Besuch bei ${visit(place.of)}` : HOUSES[type][1];
}

/** Karteikarte eines Bewohners: {title, lines}. bond: Satz dazu, wie man zueinander steht. */
export function aboutPerson(v, towns, bond) {
  const { who } = v, { type } = who.house, town = towns[v.shore]?.name;
  const where = ['house', 'hut', 'cabin'].includes(type) ? '' : ` ${HOUSES[type][1]}`;
  return { title: full(who), sub: who.job, lines: [doing(v, towns), `Wohnt${where} ${townAt(towns, who.house.x, who.house.y) ? 'in' : 'bei'} ${town}${household(v) ? ` ${household(v)}` : ''}`, ...ties(v)], bond };
}

/** Karteikarte eines Gebäudes. */
export function aboutHouse(o, people, town) {
  const tenant = o.tenant ? [`${o.tenant} wohnt auch hier`] : [];
  if (o.type === 'home') return { title: o.owned ? `Haus von ${o.owned}` : 'Leeres Haus', sub: town ?? '', lines: o.owned && !o.yours ? ['Hier wohnt ein Mitspieler', ...tenant] : o.owned ? ['Dein Zuhause', ...tenant] : ['Zu haben'] };
  const own = people.filter((p) => p.who.house === o), inside = people.filter((p) => p.place.of === o && !p.busy && !p.ride), guests = inside.filter((p) => !own.includes(p)).length;
  const title = o.type === 'house' && own.length ? `${o.farm ? 'Hof' : 'Haus'} der Familie ${own[0].who.family}` : HOUSES[o.type]?.[0] ?? 'Gebäude';
  const lines = own.map((p) => `${o.type === 'house' ? p.who.first : full(p.who)}, ${p.who.job}`);
  if (own.length || inside.length) {
    const here = own.filter((p) => inside.includes(p)).length;
    lines.push([here === 0 ? 'Gerade niemand da' : own.length === 1 ? 'Ist gerade da' : here === own.length ? 'Alle sind da' : `${own.find((p) => inside.includes(p)).who.first} ist da`, guests && `${guests} ${guests === 1 ? 'Gast' : 'Gäste'}`].filter(Boolean).join(', '));
    if (!here && guests) lines[lines.length - 1] = `${guests} ${guests === 1 ? 'Gast' : 'Gäste'}`;
  }
  return { title, sub: town ?? '', lines };
}

// --- Bekanntschaft --------------------------------------------------------------

const KEY = 'funamisland.bekannte', PAUSE = 8 * 60e3, NEAR = 2.2; // eine Begegnung zählt höchstens einmal je Spieltag
/** Wem man schon begegnet ist. Bleibt auf diesem Gerät, je Insel getrennt. */
export function acquaintances() {
  let all = {};
  try { all = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* kein Speicher: gilt bis zum Neuladen */ }
  const id = (v) => `${v.who.first} ${v.who.family}`;
  return {
    /** Zählt alle, an denen man gerade vorbeigeht. */
    pass(seed, me, people, now = Date.now()) {
      let news = false;
      for (const v of people) {
        if (!v.spot || Math.hypot(v.spot[0] - me.x, v.spot[1] - me.y) > NEAR) continue;
        const known = (all[seed] ??= {}), [met, last] = known[id(v)] ?? [0, -Infinity];
        if (now - last < PAUSE) continue;
        known[id(v)] = [met + 1, now, known[id(v)]?.[2] ?? 0, known[id(v)]?.[3] ?? 0]; news = true;
      }
      if (news) this.save();
    },
    /** Ein Gruß zählt mehr als bloßes Vorbeigehen, aber auch nur einmal je Spieltag. */
    greet(seed, v, now = Date.now()) {
      const known = (all[seed] ??= {}), [met, last, hailed = 0, given = 0] = known[id(v)] ?? [0, 0];
      if (now - hailed < PAUSE) return;
      known[id(v)] = [met + 2, last, now, given];
      this.save();
    },
    /** Ein Geschenk zählt am meisten, auch einmal je Spieltag. false: heute gab es schon eins. */
    gift(seed, v, now = Date.now()) {
      const known = (all[seed] ??= {}), [met, last, hailed = 0, given = 0] = known[id(v)] ?? [0, 0];
      if (now - given < PAUSE) return false;
      known[id(v)] = [met + 3, last, hailed, now];
      this.save();
      return true;
    },
    save() {
      all = Object.fromEntries(Object.entries(all).sort((a, b) => latest(a[1]) - latest(b[1])).slice(-20)); // nur die letzten Inseln behalten
      try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* dann eben nicht */ }
    },
    /** 0 fremd, 1 vom Sehen, 2 bekannt, 3 gut bekannt. */
    level(seed, v) { const met = all[seed]?.[id(v)]?.[0] ?? 0; return met === 0 ? 0 : met < 4 ? 1 : met < 10 ? 2 : 3; },
    bond(seed, v) {
      const them = v.who.woman ? 'sie' : 'ihn';
      return ['Ihr kennt euch noch nicht', `Du kennst ${them} vom Sehen`, 'Ihr kennt euch', 'Ihr seid gute Bekannte'][this.level(seed, v)];
    },
  };
}
const latest = (known) => Math.max(0, ...Object.values(known).map(([, last, hailed = 0]) => Math.max(last, hailed)));
