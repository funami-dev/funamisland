// Winkel- und Wurzelfunktionen, die in jedem Browser auf das letzte Bit dasselbe liefern.
// Math.sin und Verwandte dürfen je nach Browser minimal abweichen. Bei einer gewürfelten Welt kann daraus
// ein anderer Baum oder Weg werden. Erlaubt sind hier nur +, -, *, / und Math.sqrt, die sind genau festgelegt.

const HALF_PI_HI = 1.5707963267341256, HALF_PI_LO = 6.077100506506192e-11; // Pi/2 in zwei Teilen, damit beim Abziehen nichts verloren geht

const sinCore = (r) => { const q = r * r; return r + r * q * (-1.66666666666666324348e-1 + q * (8.33333333332248946124e-3 + q * (-1.98412698298579493134e-4 + q * (2.75573137070700676789e-6 + q * (-2.50507602534068634195e-8 + q * 1.58969099521155010221e-10))))); };
const cosCore = (r) => { const q = r * r; return 1 - q * 0.5 + q * q * (4.16666666666666019037e-2 + q * (-1.38888888888741095749e-3 + q * (2.48015872894767294178e-5 + q * (-2.75573143513906633035e-7 + q * (2.08757232129817482790e-9 + q * -1.13596475577881948265e-11))))); };
function wave(a, quarter) {
  const k = Math.round(a / (HALF_PI_HI + HALF_PI_LO)), r = a - k * HALF_PI_HI - k * HALF_PI_LO, n = (((k + quarter) % 4) + 4) % 4;
  const v = n % 2 ? cosCore(r) : sinCore(r);
  return n > 1 ? -v : v;
}
export const sin = (a) => wave(a, 0);
export const cos = (a) => wave(a, 1);

function atan(v) { // zweimal den Winkel halbieren, dann reicht eine kurze Reihe
  let t = v, sum = 0;
  t /= 1 + Math.sqrt(1 + t * t); t /= 1 + Math.sqrt(1 + t * t);
  const q = t * t;
  for (let n = 23; n > 0; n -= 2) sum = 1 / n - q * sum;
  return 4 * t * sum;
}
export function atan2(y, x) {
  if (x === 0 && y === 0) return 0;
  const steep = Math.abs(y) > Math.abs(x);
  let a = steep ? Math.PI / 2 - atan(Math.abs(x / y)) : atan(Math.abs(y / x));
  if (x < 0) a = Math.PI - a;
  return y < 0 ? -a : a;
}

export const hypot = (x, y = 0, z = 0) => Math.sqrt(x * x + y * y + z * z);

export function cbrt(v) { // Newton-Verfahren
  if (v === 0) return 0;
  let r = Math.sqrt(Math.sqrt(v));
  for (let i = 0; i < 9; i++) r -= (r - v / (r * r)) / 3;
  return r;
}

export function exp(x) {
  if (x < -700) return 0;
  const k = Math.round(x / Math.LN2), r = x - k * Math.LN2;
  let sum = 1;
  for (let n = 14; n > 0; n--) sum = 1 + r * sum / n;
  for (let i = Math.abs(k); i > 0; i--) sum *= k > 0 ? 2 : 0.5;
  return sum;
}
