// Fische: wo welcher beißt und was man davon behält. Ohne Bild, das malt objects/fishes.js.
import { hash } from './noise.js';

/** sea: im Meer, sonst in See und Fluss. often: wie oft im Vergleich. night: beißt nur nachts. */
export const FISH = {
  herring: { name: 'Hering', one: 'Ein Hering', sea: true, often: 6 }, mackerel: { name: 'Makrele', one: 'Eine Makrele', sea: true, often: 4 }, plaice: { name: 'Scholle', one: 'Eine Scholle', sea: true, often: 3 },
  cod: { name: 'Dorsch', one: 'Ein Dorsch', sea: true, often: 5, night: true }, lumpfish: { name: 'Seehase', one: 'Ein Seehase', sea: true, often: 1 },
  roach: { name: 'Rotfeder', one: 'Eine Rotfeder', often: 6 }, perch: { name: 'Barsch', one: 'Ein Barsch', often: 4 }, carp: { name: 'Karpfen', one: 'Ein Karpfen', often: 3 }, pike: { name: 'Hecht', one: 'Ein Hecht', often: 2 },
  eel: { name: 'Aal', one: 'Ein Aal', often: 5, night: true }, goldfish: { name: 'Goldfisch', one: 'Ein Goldfisch', often: 1 },
};
const KINDS = Object.keys(FISH), ROUND = 26; // Sekunden von Biss zu Biss
const dusky = (hour) => hour >= 21 || hour < 5;

/**
 * Was tut der Fisch an diesem Schwimmer? tug: zieht daran; fish: die Figur hält ihn kurz hoch; kind: welcher es ist; away: Sekunden seit dem Fang.
 * Hängt nur von Stelle und Uhr ab, damit Mitspieler denselben Fisch sehen.
 */
export function bite({ x, y, z }, time, hour = 12) {
  const own = hash(Math.round(x * 10), Math.round(y * 10)) * ROUND, t = (time + own) % ROUND, turn = Math.floor((time + own) / ROUND), away = t - 23;
  const night = dusky((hour - Math.max(0, away) / 20 + 24) % 24), list = KINDS.filter((k) => !!FISH[k].sea === z < -1 && (!FISH[k].night || night));
  let q = hash(turn, Math.round(own * 9)) * list.reduce((a, k) => a + FISH[k].often, 0);
  return { tug: t > 21 && t < 23 ? 1 : 0, fish: t >= 23, kind: list.find((k) => (q -= FISH[k].often) < 0) ?? list[0], away };
}

/** Eimer: {Art: 1}. Von jeder Art kommt höchstens einer mit, für das Museum. */
export const cleanPail = (data) => Object.fromEntries(KINDS.filter((k) => data?.[k] === 1).map((k) => [k, 1]));
