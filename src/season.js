// Jahreszeiten. Reine Rechnung aus der Uhr, damit auf einer gemeinsamen Insel alle dieselbe sehen.
import { smoothstep } from './noise.js';

export const DAYS = 2; // Spieltage je Jahreszeit, das sind sechzehn Minuten
/** Reihenfolge im Jahr; jede Insel beginnt im Sommer. */
export const SEASONS = { sommer: 'Sommer', herbst: 'Herbst', winter: 'Winter', fruehling: 'Frühling' };
const ORDER = Object.keys(SEASONS);
const PARTS = ['bloom', 'turn', 'bare', 'snow'];

/**
 * Zustand der Natur, alles 0 bis 1. t zählt die Jahreszeiten seit Beginn, 1.5 ist also Mitte Herbst.
 * bloom: Blüten, turn: Herbstfärbung, bare: kahle Bäume, snow: Schneedecke; ab 0.5 fällt Schnee statt Regen.
 */
function nature(t) {
  t = ((t % 4) + 4) % 4;
  return {
    bloom: smoothstep(3.1, 3.35, t) * (1 - smoothstep(3.75, 4, t)),
    turn: t < 2.5 ? smoothstep(0.9, 1.35, t) : 0,
    bare: smoothstep(1.6, 2, t) * (1 - smoothstep(2.95, 3.25, t)),
    snow: smoothstep(1.98, 2.15, t) * (1 - smoothstep(2.85, 3.05, t)),
    kind: ORDER[Math.floor(t)],
  };
}
/** Jahreszeit zu einer Zeit in Stunden seit dem ersten Tag. */
export const seasonAt = (hours) => nature(hours / 24 / DAYS);
/** Eine Jahreszeit auf ihrem Höhepunkt. */
export const seasonOf = (kind) => nature(ORDER.indexOf(kind) + 0.5);

/** Nähert die Natur weich einem Zustand an; dt in Sekunden, Infinity springt. */
export function approach(now, goal, dt) {
  const k = 1 - Math.exp(-dt / 0.7);
  for (const p of PARTS) now[p] = Math.abs(goal[p] - now[p]) < 0.004 ? goal[p] : now[p] + (goal[p] - now[p]) * k;
  now.kind = goal.kind;
  return now;
}

/** Laub eines Baums; own ist seine feste Zufallszahl. Jeder Baum färbt sich und verliert sein Laub zu seiner Zeit. Gleich wie foliage() in shaders.js. */
export function foliage(own, { bloom, turn, bare }) {
  const mix = (own * 7.31) % 1;
  return {
    color: turn > 0.15 + own * 0.6 ? (mix < 0.4 ? 'amber' : mix < 0.75 ? 'rust' : 'gold') : 'leaf',
    bare: Math.max(0, Math.min(1, bare * 1.5 - own * 0.5)),
    bloom: mix < 0.3 ? bloom : 0,
  };
}
