// Fahrplan der Fähren. Reine Rechnung aus Strecke und Uhr, damit Spiel und Server jede Fähre an derselben Stelle sehen.
import { hypot } from './exact.js';

export const FLEET = 2, SEATS = 12; // Fähren auf der Strecke, Plätze je Fähre
export const BOARD = 3.5; // Kacheln um den Einstieg, in denen man ein- und aussteigt
export const STAY = 1; // Spielstunden Halt an jedem Steg
const PERIOD = 12, RAMP = 0.3; // Spielstunden: eine Runde, Anfahren und Bremsen

/**
 * @param {object} o
 * @param {number[][]} o.points  geschlossene Strecke rund um die Insel
 * @param {number[][]} o.berths  Liegeplätze der beiden Stege, Punkte auf der Strecke
 */
export function timetable({ points, berths }) {
  let total = 0;
  const marks = points.map((p, i) => { const at = total, q = points[(i + 1) % points.length]; total += hypot(q[0] - p[0], q[1] - p[1]); return at; });
  const near = (b) => points.reduce((a, p, i) => { const d = hypot(p[0] - b[0], p[1] - b[1]); return d < a[0] ? [d, marks[i]] : a; }, [Infinity, 0])[1];
  const stops = berths.map(near), legs = stops.map((s, i) => { const d = stops[(i + 1) % 2] - s; return d > 0 ? d : d + total; });
  const speed = total / (PERIOD - 2 * STAY - 2 * RAMP), times = legs.map((l) => l / speed + RAMP); // Kacheln je Stunde

  /** Punkt der Strecke nach s Kacheln. */
  function along(s) {
    s = ((s % total) + total) % total;
    let lo = 0, hi = marks.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (marks[m] <= s) lo = m; else hi = m - 1; }
    const p = points[lo], q = points[(lo + 1) % points.length], t = (s - marks[lo]) / (((lo + 1 < marks.length ? marks[lo + 1] : total) - marks[lo]) || 1);
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  }
  /**
   * Wo ist Fähre k zu dieser Stunde?
   * dock: Nummer des Stegs, an dem sie liegt, sonst null; next: der nächste Steg; left: Stunden bis zur Abfahrt oder Ankunft
   */
  function where(hours, k) {
    let t = (((hours - k * PERIOD / FLEET) % PERIOD) + PERIOD) % PERIOD;
    for (let i = 0; ; i = 1 - i) {
      if (t < STAY) return { s: stops[i], dock: i, next: 1 - i, left: STAY - t };
      t -= STAY;
      const T = times[i];
      if (t < T || i) {
        t = Math.min(t, T);
        const gone = t < RAMP ? speed * t * t / (2 * RAMP) : t < T - RAMP ? speed * (t - RAMP / 2) : legs[i] - speed * (T - t) * (T - t) / (2 * RAMP);
        return { s: stops[i] + gone, dock: null, next: 1 - i, left: T - t };
      }
      t -= T;
    }
  }
  /** Position [x, y] einer Fähre. */
  const at = (hours, k) => along(where(hours, k).s);
  /** An welchem Steg liegt sie, mit etwas Nachsicht für die Leitung? null: unterwegs. */
  const docked = (hours, k, slack = 0) => [0, -slack, slack].map((d) => where(hours + d, k).dock).find((d) => d !== null) ?? null;
  /** Stunden, bis am Steg wieder eine Fähre anlegt; 0, wenn eine da ist. */
  function wait(hours, dock) {
    let least = PERIOD;
    for (let k = 0; k < FLEET; k++) {
      const w = where(hours, k);
      if (w.dock === dock) return 0;
      least = Math.min(least, w.next === dock ? w.left + (w.dock === null ? 0 : times[w.dock]) : w.left + STAY + times[w.next]);
    }
    return least;
  }
  /** Abfahrten eines Stegs in Stunden, nach je PERIOD / FLEET Stunden kommt die nächste; dazu die Fahrzeit bis zum anderen. */
  const sailings = (dock) => ({ first: (dock ? STAY + times[0] : 0) + STAY, every: PERIOD / FLEET, takes: times[dock] });
  return { along, where, at, docked, wait, sailings, total };
}
