// Klänge. Alles entsteht im Browser aus Rauschen und Schwingungen, es gibt keine Tondateien.
// Dauerklänge (Meer, Wind, Regen ...) laufen in Schleifen und ändern nur ihre Lautstärke,
// einzelne Laute (Vögel, Schritte, Glocke ...) werden kurz vorher eingeplant.
import { ground, listen } from './listen.js';

const STEP = 0.1; // so oft wird neu gehört, in Sekunden
const STRIDE = 0.62; // Kacheln je Schritt
const rnd = (a, b) => a + Math.random() * (b - a), pick = (list) => list[Math.floor(Math.random() * list.length)];

/** Der Klang einer Insel. pan(dx, dy) sagt, wie weit rechts eine Stelle liegt (-1 bis 1). ctx nur für Tests. */
export function sound(pan, ctx = new AudioContext()) {
  // --- Mischpult: draußen -> Wand -> Summe, drinnen direkt zur Summe ---
  const node = (kind, set = {}, to) => { const n = ctx[`create${kind}`](); for (const [k, v] of Object.entries(set)) n[k] instanceof AudioParam ? (n[k].value = v) : (n[k] = v); if (to) n.connect(to); return n; };
  const limit = node('DynamicsCompressor', { threshold: -10, ratio: 12, attack: 0.003, release: 0.25 }, node('Gain', { gain: 0.8 }, ctx.destination));
  const master = node('Gain', { gain: 0 }, limit), wall = node('BiquadFilter', { type: 'lowpass', frequency: 18000, Q: 0.4 }, master);
  const outside = node('Gain', {}, wall), inside = node('Gain', {}, master);

  // --- Rauschen ---
  const noise = (seconds, next) => { const b = ctx.createBuffer(1, seconds * ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = next(); return b; };
  let red = 0;
  const white = noise(2.7, () => Math.random() * 2 - 1), brown = noise(5.3, () => (red = (red + 0.05 * (Math.random() * 2 - 1)) / 1.02) * 6);
  // Anfang und Ende der Schleifen überblenden, sonst knackt es
  for (const b of [white, brown]) { const d = b.getChannelData(0), n = 2000; for (let i = 0; i < n; i++) { const k = i / n; d[d.length - n + i] = d[d.length - n + i] * (1 - k) + d[i] * k; } }
  const loops = {};
  /** Dauerklang aus Rauschen: Filter als [Art, Frequenz, Güte], volume ist die Lautstärke bei Pegel 1. */
  function loop(name, buffer, filters, volume, to = outside) {
    const level = node('Gain', { gain: 0 }, to), swell = node('Gain', {}, level);
    let into = swell;
    const chain = filters.map(([type, frequency, Q = 0.7]) => (into = node('BiquadFilter', { type, frequency, Q }, into)));
    const src = node('BufferSource', { buffer, loop: true, loopStart: 2000 / ctx.sampleRate }, into);
    src.start(0, rnd(0.1, 2));
    return loops[name] = { level, volume, chain, swell, was: 0 };
  }
  const wave = (param, frequency, depth) => node('Oscillator', { frequency }, node('Gain', { gain: depth }, param)).start();
  const sea = loop('sea', brown, [['lowpass', 620], ['highpass', 60]], 0.2), foam = loop('foam', white, [['bandpass', 2600, 0.5]], 0.05);
  for (const l of [sea, foam]) { l.swell.gain.value = 0.55; wave(l.swell.gain, 0.115, 0.28); wave(l.swell.gain, 0.073, 0.17); }
  const wind = loop('wind', brown, [['bandpass', 420, 0.8]], 0.12);
  wave(wind.chain[0].frequency, 0.09, 130); wave(wind.swell.gain, 0.14, 0.35);
  const leaves = loop('leaves', white, [['highpass', 2400], ['lowpass', 7000]], 0.05);
  wave(leaves.swell.gain, 0.21, 0.4); wave(leaves.swell.gain, 0.34, 0.25);
  const brook = loop('brook', white, [['bandpass', 1100, 1.1]], 0.18);
  wave(brook.chain[0].frequency, 3.1, 260); wave(brook.chain[0].frequency, 5.3, 190); wave(brook.swell.gain, 1.7, 0.2);
  loop('rain', white, [['highpass', 900], ['lowpass', 8500]], 0.11);
  loop('roof', brown, [['bandpass', 520, 0.6]], 0.16, inside); // derselbe Regen, von drinnen
  loop('fire', brown, [['lowpass', 260]], 0.04, inside);

  // --- Einzelne Laute ---
  /** Ausgang eines Lauts: Lautstärke, Richtung, drinnen oder draußen. */
  function out(level, at, to = outside) {
    const p = node('StereoPanner', { pan: at ? Math.max(-0.8, Math.min(0.8, pan(at[0], at[1]))) : 0 }, to);
    return node('Gain', { gain: level }, p);
  }
  /** Hüllkurve: in rise auf peak, danach in fall fast auf null. */
  function shape(t, rise, fall, peak, to) {
    const g = node('Gain', { gain: 0 }, to);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + rise); g.gain.exponentialRampToValueAtTime(peak * 0.001, t + rise + fall);
    return g;
  }
  /** Ton, der über die Frequenzen in hz gleitet. */
  function tone(t, hz, rise, fall, peak, to, type = 'sine') {
    const o = node('Oscillator', { type }, shape(t, rise, fall, peak, to)), len = rise + fall;
    o.frequency.setValueAtTime(hz[0], t);
    hz.slice(1).forEach((f, i) => o.frequency.exponentialRampToValueAtTime(f, t + len * (i + 1) / (hz.length - 1)));
    o.start(t); o.stop(t + len);
    return o;
  }
  /** Lang gehaltener Ton: schwillt an, bleibt stehen, klingt aus. Dazu ein leises Zittern der Stimme. */
  function sing(t, hz, len, peak, to) {
    const g = node('Gain', { gain: 0 }, to), o = node('Oscillator', {}, g), w = node('Oscillator', { frequency: 5 }, node('Gain', { gain: hz[0] * 0.012 }, o.frequency));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + len * 0.25); g.gain.setValueAtTime(peak, t + len * 0.65); g.gain.linearRampToValueAtTime(0, t + len);
    o.frequency.setValueAtTime(hz[0], t); hz.slice(1).forEach((f, i) => o.frequency.exponentialRampToValueAtTime(f, t + len * [0.16, 0.4, 0.7, 1][i]));
    for (const n of [o, w]) { n.start(t); n.stop(t + len); }
  }
  /** Kurzes gefiltertes Rauschen. */
  function puff(t, type, frequency, Q, rise, fall, peak, to) {
    const src = node('BufferSource', { buffer: white, loop: true }, node('BiquadFilter', { type, frequency, Q }, shape(t, rise, fall, peak, to)));
    src.start(t, rnd(0, 2)); src.stop(t + rise + fall);
  }

  const BIRDS = [
    (t, o) => { const f = rnd(3200, 4300); for (let i = 0, n = Math.floor(rnd(3, 8)); i < n; i++) tone(t + i * 0.11, [f, f * 1.25, f * 0.95], 0.01, 0.07, 0.11, o); }, // Zilpen
    (t, o) => { const f = rnd(2300, 2900); [1, 1.19, 0.89].forEach((k, i) => tone(t + i * 0.21, [f * k, f * k * 0.97], 0.03, 0.17, 0.09, o)); }, // Dreiklang
    (t, o) => { const f = rnd(4200, 5200); for (let i = 0; i < 12; i++) tone(t + i * 0.055, [f * (1 - i * 0.018), f * 0.86], 0.006, 0.04, 0.09, o); }, // Triller abwärts
    (t, o) => { for (const d of [0, 0.42]) tone(t + d, d ? [590, 575] : [745, 730], 0.05, 0.28, 0.05, o); }, // Kuckuck
  ];
  const CALLS = {
    bird: { every: 2.6, call: (t, o) => pick(BIRDS)(t, o) },
    owl: { every: 19, call: (t, o) => [[0, 0.3], [0.75, 0.16], [1.02, 0.6]].forEach(([d, len]) => tone(t + d, [350, 385, 345], 0.06, len, 0.09, o)) },
    gull: { every: 7, call: (t, o) => { for (let i = 0, n = Math.floor(rnd(2, 5)); i < n; i++) { const f = rnd(1150, 1350) * (1 - i * 0.03); tone(t + i * 0.34, [f, f * 1.35, f * 0.8], 0.04, 0.24, 0.075, o, 'triangle'); tone(t + i * 0.34, [f * 2, f * 2.7, f * 1.6], 0.04, 0.2, 0.025, o); } } },
    duck: { every: 8, call: (t, o) => { const f = node('BiquadFilter', { type: 'bandpass', frequency: 1300, Q: 2.5 }, o); for (let i = 0, n = Math.floor(rnd(2, 6)); i < n; i++) tone(t + i * 0.19, [330, 245], 0.015, 0.13, 0.42, f, 'sawtooth'); } },
    cow: { every: 16, call: (t, o) => { const f = node('BiquadFilter', { type: 'lowpass', frequency: 480, Q: 2 }, o), k = rnd(0.9, 1.1); tone(t, [105 * k, 150 * k, 142 * k, 98 * k], 0.25, 1.3, 0.13, f, 'sawtooth'); } },
    cat: { every: 22, call: (t, o) => { const f = node('BiquadFilter', { type: 'bandpass', frequency: 1500, Q: 1.2 }, o), k = rnd(0.9, 1.15); tone(t, [520 * k, 760 * k, 700 * k, 470 * k], 0.09, 0.42, 0.2, f, 'sawtooth'); } },
    dog: { every: 26, call: (t, o) => { const f = node('BiquadFilter', { type: 'lowpass', frequency: 1100, Q: 1.5 }, o), k = rnd(0.85, 1.2); for (let i = 0, n = Math.floor(rnd(1, 4)); i < n; i++) { tone(t + i * 0.27, [250 * k, 340 * k, 170 * k], 0.012, 0.12, 0.3, f, 'sawtooth'); puff(t + i * 0.27, 'bandpass', 800, 1, 0.005, 0.07, 0.12, f); } } },
    sheep: { every: 12, call: (t, o) => { const f = node('BiquadFilter', { type: 'bandpass', frequency: 950, Q: 1.4 }, o), k = rnd(0.9, 1.15), v = tone(t, [390 * k, 410 * k, 340 * k], 0.05, 0.75, 0.25, f, 'sawtooth'), wobble = node('Oscillator', { frequency: 11 }, node('Gain', { gain: 28 }, v.frequency)); wobble.start(t); wobble.stop(t + 0.8); } },
    // wilde Tiere
    sparrow: { every: 1.6, call: (t, o) => { for (let i = 0, n = Math.floor(rnd(1, 5)); i < n; i++) { const f = rnd(3000, 3700); tone(t + i * rnd(0.13, 0.19), [f, f * 1.3, f * 0.9], 0.006, 0.06, 0.1, o, 'triangle'); } } }, // Tschilpen
    tit: { every: 4, call: (t, o) => { const f = rnd(5600, 6200); for (const d of [0, 0.13]) tone(t + d, [f, f * 0.98], 0.01, 0.09, 0.07, o); for (let i = 0; i < 9; i++) tone(t + 0.3 + i * 0.05, [f * 0.78, f * 0.74], 0.005, 0.035, 0.07, o); } }, // zwei hohe Töne, dann ein Triller
    robin: { every: 6, call: (t, o) => { let d = 0; for (let i = 0; i < 9; i++) { const f = rnd(3000, 6400), len = rnd(0.05, 0.16); tone(t + d, [f, f * rnd(0.7, 1.3), f * rnd(0.8, 1.15)], 0.012, len, 0.07, o); d += len + rnd(0.02, 0.07); } } }, // perlende Kette
    blackbird: { every: 7, call: (t, o) => { const f = rnd(1700, 2100); let d = 0; for (let i = 0, n = Math.floor(rnd(4, 7)); i < n; i++) { const k = pick([1, 1.12, 1.26, 1.5, 0.84]), len = rnd(0.12, 0.28); tone(t + d, [f * k, f * k * rnd(0.88, 1.14), f * k], 0.03, len, 0.1, o); d += len + 0.04; } for (let i = 0; i < 5; i++) tone(t + d + i * 0.045, [rnd(4200, 5600), rnd(3600, 5000)], 0.005, 0.035, 0.035, o); } }, // Flöten mit Schnörkel
    frog: { every: 3.2, call: (t, o) => { const f = node('BiquadFilter', { type: 'bandpass', frequency: rnd(900, 1300), Q: 2.2 }, o), k = rnd(0.85, 1.2); for (let i = 0, n = Math.floor(rnd(2, 6)); i < n; i++) for (let j = 0; j < 6; j++) tone(t + i * 0.36 + j * 0.026, [190 * k, 215 * k], 0.004, 0.024, 0.25 + 0.11 * j, f, 'sawtooth'); } }, // jedes Quaken aus schnellen Stößen
    hedgehog: { every: 5, call: (t, o) => { for (let i = 0, n = Math.floor(rnd(3, 8)); i < n; i++) puff(t + i * 0.16, 'bandpass', i % 2 ? 1300 : 1900, 1.6, 0.03, 0.09, 0.3, o); } }, // Schnaufen
    squirrel: { every: 14, call: (t, o) => { for (let i = 0, n = Math.floor(rnd(3, 7)); i < n; i++) { tone(t + i * 0.17, [1900, 2600, 1500], 0.004, 0.045, 0.12, o, 'triangle'); puff(t + i * 0.17, 'bandpass', 2600, 2, 0.002, 0.03, 0.12, o); } } }, // Tjuk, tjuk
    boar: { every: 6, call: (t, o) => { const f = node('BiquadFilter', { type: 'lowpass', frequency: 620, Q: 2 }, o); for (let i = 0, n = Math.floor(rnd(1, 4)); i < n; i++) { const k = rnd(0.85, 1.15); tone(t + i * 0.3, [82 * k, 96 * k, 70 * k], 0.03, 0.17, 0.28, f, 'sawtooth'); puff(t + i * 0.3, 'bandpass', 420, 1.2, 0.02, 0.15, 0.4, f); } } }, // Grunzen
    piglet: { every: 9, call: (t, o) => { const f = node('BiquadFilter', { type: 'bandpass', frequency: 1700, Q: 1.3 }, o); for (let i = 0, n = Math.floor(rnd(1, 4)); i < n; i++) { const k = rnd(0.85, 1.2); tone(t + i * 0.21, [620 * k, 940 * k, 700 * k], 0.015, 0.12, 0.24, f, 'sawtooth'); } } }, // Quieken
    deer: { every: 80, call: (t, o) => { const f = node('BiquadFilter', { type: 'bandpass', frequency: 620, Q: 1.1 }, o); for (let i = 0, n = Math.floor(rnd(1, 4)); i < n; i++) { tone(t + i * 0.75, [230, 330, 180], 0.015, 0.2, 0.4, f, 'sawtooth'); puff(t + i * 0.75, 'bandpass', 700, 0.8, 0.01, 0.16, 0.3, f); } } }, // Schrecken, fast wie Bellen
    wolf: { every: 260, call: howl },
  };
  /** Fernes Heulen: ein Wolf fängt an, die anderen beiden fallen ein. Der Wald nimmt die Höhen weg und wirft ein Echo zurück. */
  function howl(t, o) {
    const far = node('BiquadFilter', { type: 'lowpass', frequency: 1100, Q: 0.5 }, o);
    far.connect(node('Delay', { delayTime: 0.62 }, node('Gain', { gain: 0.35 }, o)));
    [[0, 1, 4.2], [1.7, 1.19, 3.6], [2.9, 0.89, 4.4]].forEach(([d, k, len]) => {
      const f = 365 * k * rnd(0.97, 1.03);
      for (const [m, peak] of [[1, 0.08], [2, 0.02], [3, 0.008]]) sing(t + d, [f * 0.62 * m, f * m, f * 1.04 * m, f * m, f * 0.7 * m], len, peak, far);
    });
  }
  const strike = (t, o) => { for (const [f, a, d] of [[1870, 0.075, 0.5], [2710, 0.05, 0.35], [4130, 0.03, 0.2]]) tone(t, [f, f * 0.998], 0.002, d, a, o); puff(t, 'bandpass', 3000, 1, 0.001, 0.03, 0.08, o); };
  const chop = (t, o) => { puff(t, 'lowpass', 900, 1, 0.002, 0.09, 0.4, o); tone(t, [190, 110], 0.002, 0.08, 0.14, o); };
  function bell(t, o) { for (const [k, a, d] of [[0.5, 0.05, 5], [1, 0.07, 3.6], [1.19, 0.04, 2.6], [1.5, 0.025, 2], [2, 0.04, 1.5], [2.74, 0.015, 0.8]]) tone(t, [392 * k, 391.6 * k], 0.005, d, a, o); }
  function thunder(t) { const o = out(2.2); puff(t, 'lowpass', 160, 0.6, 0.12, 2.6, 0.9, o); puff(t + 0.25, 'lowpass', 90, 0.6, 0.4, 3.4, 1.1, o); puff(t, 'lowpass', 500, 0.5, 0.03, 0.5, 0.16, o); }
  function plop(t, o) { tone(t, [420, 180, 640], 0.006, 0.13, 0.16, o); puff(t + 0.02, 'bandpass', 1500, 0.8, 0.01, 0.16, 0.08, o); }
  function door(t) { tone(t, [310, 420, 360], 0.05, 0.22, 0.02, inside, 'sawtooth'); puff(t + 0.26, 'lowpass', 320, 1, 0.003, 0.13, 0.5, inside); }
  const FEET = { grass: ['bandpass', 2100, 0.5, 0.07, 0.16], earth: ['bandpass', 900, 0.8, 0.06, 0.36], sand: ['bandpass', 1500, 0.4, 0.1, 0.17], stone: ['bandpass', 1900, 1.6, 0.035, 0.5], wood: ['lowpass', 420, 1.8, 0.07, 0.5] };
  function foot(t, on, o) { const [type, f, Q, fall, peak] = FEET[on]; puff(t, type, f * rnd(0.85, 1.15), Q, 0.004, fall, peak * rnd(0.7, 1), o); if (on === 'wood') tone(t, [150, 95], 0.003, 0.06, 0.09, o); }
  /** Eine Silbe Gemurmel: Stimme durch zwei Vokalfilter, bewusst ohne Worte. */
  function syllable(t, hz, len, peak, o) {
    const [a, b] = pick([[700, 1150], [450, 1750], [360, 800], [530, 1500]]), voice = node('Gain');
    voice.connect(node('BiquadFilter', { type: 'bandpass', frequency: a, Q: 4 }, o)); voice.connect(node('BiquadFilter', { type: 'bandpass', frequency: b, Q: 7 }, o));
    tone(t, [hz, hz * rnd(0.9, 1.12)], len * 0.3, len * 0.7, peak, voice, 'sawtooth');
  }
  const speakers = [115, 138, 196, 224].map((hz) => ({ hz, next: 0, left: 0 }));

  // --- Musik: eigene kleine Weisen, Stufen der Dur-Tonleiter mit Längen in Achteln; null ist eine Pause ---
  const SCALE = [0, 2, 4, 5, 7, 9, 11], TUNES = {
    reel: { beat: 0.17, root: 293.7, bars: [[4, 1], [5, 1], [4, 1], [2, 1], [0, 2], [2, 2], [4, 1], [4, 1], [5, 1], [4, 1], [2, 4], [1, 1], [2, 1], [3, 1], [1, 1], [4, 2], [2, 2], [3, 1], [2, 1], [1, 1], [-1, 1], [0, 4]] },
    jig: { beat: 0.19, root: 261.6, bars: [[0, 2], [2, 1], [4, 2], [2, 1], [5, 2], [4, 1], [2, 3], [3, 2], [1, 1], [4, 2], [2, 1], [1, 1], [2, 1], [1, 1], [-1, 3], [0, 2], [2, 1], [4, 2], [7, 1], [6, 2], [5, 1], [4, 3], [3, 1], [2, 1], [1, 1], [2, 2], [-1, 1], [0, 6]] },
    slow: { beat: 0.29, root: 220, bars: [[4, 3], [5, 1], [4, 2], [2, 4], [1, 2], [0, 6], [2, 3], [3, 1], [4, 2], [5, 4], [4, 2], [2, 6], [7, 3], [6, 1], [5, 2], [4, 4], [2, 2], [3, 3], [2, 1], [1, 2], [0, 6], [null, 2]] },
  };
  const pitch = (root, n) => root * 2 ** ((SCALE[((n % 7) + 7) % 7] + 12 * Math.floor(n / 7)) / 12);
  const score = { tune: null, n: 0, at: 0, rounds: 0 };
  /** Spielt die nächsten Noten; wird alle paar Zehntelsekunden gerufen und plant ein kurzes Stück voraus. */
  function fiddle(t, s, names) {
    if (!score.tune || !names.includes(score.tune) || t > score.at + 1) Object.assign(score, { tune: pick(names), n: 0, rounds: 0, at: t + 0.05 });
    if (score.at > t + STEP * 3) return;
    const o = out(s.level, s.at, s.inside ? inside : outside), body = node('BiquadFilter', { type: 'lowpass', frequency: 2100, Q: 0.8 }, o);
    while (score.at < t + STEP * 3) {
      const { beat, root, bars } = TUNES[score.tune], [n, len] = bars[score.n], long = len * beat;
      if (n !== null) {
        const f = pitch(root, n) * 2, v = tone(score.at, [f, f], Math.min(0.05, long * 0.3), long * 1.05, 0.055, body, 'sawtooth');
        if (long > 0.35) { const w = node('Oscillator', { frequency: 5.6 }, node('Gain', { gain: f * 0.006 }, v.frequency)); w.start(score.at + 0.1); w.stop(score.at + long * 1.1); }
        if (score.n % 2 === 0) tone(score.at, [pitch(root, n - 7), pitch(root, n - 7)], 0.005, 0.4, 0.05, o, 'triangle'); // Zupfen dazu
      }
      score.at += long;
      if (++score.n >= bars.length) { score.n = 0; if (++score.rounds >= 3) { score.at += 2.5; Object.assign(score, { tune: pick(names), rounds: 0 }); } }
    }
  }

  // --- Ablauf ---
  let hear = null, place = null, last = -1, lastFeet = null, walked = 0, room = null, hour = null, flash = 0, on = false, drop = 0, tick = 0;
  const due = {};
  const often = (rate) => Math.random() < rate * STEP; // rate: Ereignisse je Sekunde
  function set(name, level, soon = 0.5) {
    const l = loops[name], v = level * l.volume;
    if (Math.abs(v - l.was) < 0.0005 && v !== 0) return;
    l.was = v; l.level.gain.setTargetAtTime(v, ctx.currentTime, soon);
  }

  return {
    ctx,
    get on() { return on; },
    /** Neue Insel. */
    load(objects, land, map) { hear = listen(objects, land, map); place = { land, map }; lastFeet = room = hour = null; },
    toggle(value = !on) {
      on = value;
      master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(on ? 1.6 : 0, ctx.currentTime, 0.12);
      return on ? ctx.resume() : new Promise((done) => setTimeout(() => done(on || ctx.suspend()), 700));
    },
    /** Jemand sagt etwas. */
    chirp(at) { if (on) { const t = ctx.currentTime + 0.02, o = out(1, at); tone(t, [520, 660], 0.004, 0.06, 0.07, o); tone(t + 0.08, [700, 780], 0.004, 0.07, 0.06, o); } },
    /** Ein Tier meldet sich: 'cat' oder 'dog'. */
    cry(type, at) { if (on) CALLS[type].call(ctx.currentTime + 0.02, out(1, at)); },
    /** Kleines Glitzern: etwas gefunden oder eine Sternschnuppe. high: höher und länger. */
    glint(at, high = false) { if (on) { const t = ctx.currentTime + 0.02, o = out(1, at); (high ? [1319, 1568, 1976, 2637, 3136] : [784, 988, 1319]).forEach((f, i) => tone(t + i * (high ? 0.09 : 0.07), [f, f], 0.006, high ? 0.7 : 0.3, high ? 0.035 : 0.06, o)); } },
    /** Der Kescher saust durch die Luft. */
    /** Jemand schüttelt einen Baum: Laub raschelt, Holz knarrt. */
    rustle(at) { if (on) { const t = ctx.currentTime + 0.01, o = out(1, at); for (let i = 0; i < 12; i++) puff(t + i * 0.07 + rnd(0, 0.03), 'bandpass', rnd(2200, 5200), 0.8, 0.015, 0.09, 0.16, o); tone(t + 0.1, [120, 95, 130], 0.05, 0.3, 0.03, o, 'sawtooth'); } },
    /** Etwas fällt ins Gras. */
    thud(at) { if (on) puff(ctx.currentTime + 0.01, 'lowpass', 380, 1.2, 0.003, 0.09, 0.5, out(1, at)); },
    swish(at) { if (on) { const t = ctx.currentTime + 0.01, o = out(1, at); for (let i = 0; i < 5; i++) puff(t + i * 0.035, 'bandpass', 900 + i * 380, 1.2, 0.02, 0.07, 0.12, o); } },
    /** Schnurren aus nächster Nähe. */
    purr(at) { if (on) { const t = ctx.currentTime + 0.02, o = out(1, at); for (let i = 0; i < 30; i++) puff(t + i * 0.042, 'lowpass', i < 16 ? 210 : 170, 1.5, 0.006, 0.03, 0.3 * Math.sin((i + 1) / 31 * Math.PI), o); } },
    /** Schwimmer fällt ins Wasser oder ein Fisch beißt. */
    plop(at) { if (on) plop(ctx.currentTime + 0.02, out(1, at)); },
    /** Es klopft an der Tür. */
    knock(at) { if (on) { const o = out(1, at); for (const s of [0, 0.17, 0.34]) { const t = ctx.currentTime + 0.02 + s; puff(t, 'lowpass', 520, 2, 0.002, 0.07, 0.7, o); tone(t, [190, 120], 0.002, 0.07, 0.14, o); } } },
    /** Je Bild aufrufen: ear und me als [x, y], room ist der betretene Raum, jumped: Uhrzeit von Hand verstellt. */
    update({ ear, me, moving, room: now, hour: h, sky, force, season, sail, jumped }) {
      const t = ctx.currentTime;
      if (!on || !hear || (t - last < STEP && last >= 0)) return;
      last = t;
      const { levels, spots } = hear({ ear, room: now, hour: h, sky, force, season, sail }), soon = t + 0.02;

      if (now !== room) { if (hour !== null) door(soon); room = now; }
      wall.frequency.setTargetAtTime(room ? 480 : 18000, t, 0.08); outside.gain.setTargetAtTime(room ? 0.55 : 1, t, 0.08);
      set('sea', levels.sea); set('foam', levels.sea); set('wind', levels.wind); set('leaves', levels.leaves); set('brook', levels.brook);
      set('rain', levels.rain); set('roof', room ? levels.rain : 0, 0.1); set('fire', levels.fire, 0.15);

      // Feuer knackt, Tropfen fallen vom Dach
      if (levels.fire > 0.02) for (let i = 0; i < 3; i++) if (often(3)) puff(soon + rnd(0, STEP), 'bandpass', rnd(1200, 4200), 3, 0.001, rnd(0.01, 0.05), rnd(0.1, 0.5) * levels.fire, inside);
      if (levels.rain > 0.1 && soon > drop) { drop = soon + rnd(0.05, 0.3); const f = rnd(700, 1500); tone(soon, [f, f * 1.5], 0.003, 0.05, 0.018 * levels.rain, room ? inside : outside); }
      // Grillen zirpen in kurzen Stößen
      if (levels.crickets > 0.02 && soon > tick) { tick = soon + rnd(0.5, 1.1); const o = out(levels.crickets, [ear[0] + rnd(-9, 9), ear[1] + rnd(-9, 9)]), f = rnd(4100, 4700); for (let i = 0; i < 4; i++) tone(soon + i * 0.045, [f, f], 0.008, 0.028, 0.08, o); }

      for (const [name, { every, call }] of Object.entries(CALLS)) {
        const s = spots[name];
        if (s && often(1 / every)) call(soon + rnd(0, STEP), out(s.level, s.at ?? [ear[0] + rnd(-12, 12), ear[1] + rnd(-12, 12)]));
      }
      for (const [name, call, pause] of [['hammer', strike, 1.25], ['axe', chop, 1.25]]) {
        const s = spots[name];
        if (s && soon > (due[name] ?? 0)) { due[name] = soon + pause * rnd(0.96, 1.04) + (Math.random() < 0.1 ? 2.5 : 0); call(soon, out(s.level, s.at)); }
      }

      if (spots.music) fiddle(soon, spots.music, season.kind === 'winter' ? ['slow', 'jig'] : ['reel', 'jig', 'slow']);

      // Kirchturmuhr: zur vollen Stunde ein Schlag, um 6, 12 und 18 Uhr drei
      if (hour !== null && !jumped && Math.floor(h) === (Math.floor(hour) + 1) % 24 && spots.bell && h >= 6 && h < 22) {
        const o = out(spots.bell.level, spots.bell.at);
        for (let i = 0; i < (Math.floor(h) % 6 ? 1 : 3); i++) bell(soon + i * 1.9, o);
      }
      hour = h;
      if (sky.flash > 0.25 && flash <= 0.25) thunder(soon + rnd(0.6, 2.2));
      flash = sky.flash;

      if (levels.talk > 0.02) {
        let o = null; const many = Math.ceil(levels.talk * speakers.length);
        for (const s of speakers.slice(0, many)) while (s.next < t + STEP * 2) {
          if (s.next < t) s.next = t + rnd(0.02, 0.6);
          if (s.left-- <= 0) { s.left = Math.floor(rnd(3, 10)); s.next += rnd(0.4, 2.2); continue; }
          const len = rnd(0.09, 0.2);
          syllable(s.next, s.hz * rnd(0.88, 1.2), len, 0.3, o ??= out(levels.talk, null, room ? inside : outside));
          s.next += len + rnd(0.01, 0.06);
        }
      }

      if (lastFeet) {
        const d = Math.hypot(me[0] - lastFeet[0], me[1] - lastFeet[1]), off = Math.hypot(me[0] - ear[0], me[1] - ear[1]);
        walked = d > 2 || !moving ? STRIDE * 0.7 : walked + d;
        if (walked > STRIDE && off < 12) { walked %= STRIDE; foot(soon, ground(place.land, place.map, ...me, season.snow > 0.5), out(1 - off / 12, me, inside)); }
      }
      lastFeet = me;
    },
  };
}
