// Festkalender: was an welchem Tag auf der Insel los ist. Folgt nur aus Tag und Jahreszeit, also für alle gleich.
import { DAYS } from './season.js';

/** from und to in Stunden, title fürs Namensschild, at: Dativ. square: findet auf dem Marktplatz statt. */
export const FEASTS = {
  market: { title: 'Markttag', at: 'am Markttag', from: 9, to: 15, square: true },
  music: { title: 'Musikabend', at: 'beim Musikabend', from: 19, to: 22.3 },
  harvest: { title: 'Erntefest', at: 'auf dem Erntefest', from: 16.5, to: 21.5, square: true },
  winter: { title: 'Winterfest', at: 'auf dem Winterfest', from: 16.5, to: 21.5, square: true },
};
for (const [id, f] of Object.entries(FEASTS)) f.id = id;
/** Je Jahreszeit ihre Tage der Reihe nach. */
const CALENDAR = { sommer: ['music', 'market'], herbst: ['music', 'harvest'], winter: ['music', 'winter'], fruehling: ['market', 'music'] };

/** Was ist an diesem Tag los? */
export const feastOn = (day, kind) => FEASTS[CALENDAR[kind][((day % DAYS) + DAYS) % DAYS]];
/** Dasselbe für einen Augenblick; bis vier Uhr früh gehört die Nacht zum Vortag. Liefert {feast, hour, now}. */
export function feastAt({ day, hour, season }) {
  const feast = feastOn(hour < 4 ? day - 1 : day, season.kind);
  return { feast, now: hour >= feast.from && hour < feast.to };
}
