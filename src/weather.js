// Wetter: fünf Lagen, zwischen denen weich überblendet wird.
import { hash } from './noise.js';

/** cover = Bewölkung, rain = Regen, fog = Nebel, storm = Wellengang und Sturmwind, alles 0 bis 1. */
export const WEATHER = {
  klar: { name: 'Klar', cover: 0, rain: 0, fog: 0, storm: 0 },
  wolken: { name: 'Wolken', cover: 0.65, rain: 0, fog: 0, storm: 0.1 },
  regen: { name: 'Regen', cover: 0.85, rain: 0.6, fog: 0.12, storm: 0.25 },
  sturm: { name: 'Sturm', cover: 1, rain: 1, fog: 0.16, storm: 1 },
  nebel: { name: 'Nebel', cover: 0.4, rain: 0, fog: 1, storm: 0 },
};
/** So heißen die Lagen, wenn es schneit statt regnet. */
export const FROZEN = { regen: 'Schnee', sturm: 'Schneesturm' };
const PARTS = ['cover', 'rain', 'fog', 'storm'];
const BLOCK = 4; // so viele Stunden hält eine Lage

/** Wie sehr es einen ins Haus treibt, 0 bis 1. */
export const wetness = ({ rain, storm }) => Math.max(rain, storm * 0.8);

/** Wetterlage zu einer Zeit in Stunden seit dem ersten Tag, für jede Insel anders. */
export function forecast(total, seed) {
  const day = Math.floor(total / 24), hour = total - day * 24, block = Math.floor(total / BLOCK);
  if (day === 0 && hour >= 12 && hour < 20) return 'klar'; // der erste Eindruck ist freundlich
  if (hour >= 4 && hour < 8 && hash(day, seed, 3) < 0.6) return 'nebel'; // Morgennebel
  const r = hash(block, seed, 5);
  return r < 0.42 ? 'klar' : r < 0.64 ? 'wolken' : r < 0.86 ? 'regen' : 'sturm';
}

/** Der aktuelle Himmel; step() nähert ihn der gewünschten Lage an. */
export function createSky() {
  const sky = { cover: 0, rain: 0, fog: 0, storm: 0, wet: 0, flash: 0 };
  return Object.assign(sky, {
    /** @param {string} kind  Lage aus WEATHER; dt in Sekunden, Infinity springt sofort; snow: Schneedecke. */
    step(kind, dt, time, calm, snow = 0) {
      const damp = snow > 0.5 ? 0 : sky.rain > 0.1 || snow > 0.02 ? 1 : 0; // Schnee nässt erst, wenn er taut
      const k = 1 - Math.exp(-dt / 2.5);
      for (const p of PARTS) sky[p] += (WEATHER[kind][p] - sky[p]) * k;
      // Der Boden wird schnell nass und trocknet langsam
      sky.wet += (damp - sky.wet) * (1 - Math.exp(-dt / (damp ? 5 : 18)));
      // Wetterleuchten: ein einzelnes, sanftes Aufhellen, höchstens alle neun Sekunden
      const slot = Math.floor(time / 9), r = hash(slot, 77), t = time - slot * 9 - r * 6;
      sky.flash = !calm && snow < 0.5 && sky.storm > 0.7 && r < 0.75 && t > 0 ? Math.min(1, t * 8) * Math.exp(-t * 2.5) : 0;
    },
  });
}
