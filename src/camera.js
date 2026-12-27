// Isometrische Kamera: Umrechnung zwischen Welt und Bild.
// Bildkoordinaten sind Pixel in der niedrigen Auflösung, y zeigt nach unten.

export const TILE = 32; // Breite einer Kachel in Pixeln, Höhe ist 16 (2:1-Isometrie)
export const S = TILE / Math.SQRT2; // Pixel pro Welteinheit

export class Camera {
  S = S;
  w = 0; h = 0;
  cx = 0; cy = 0; // Bildposition des Weltmittelpunkts
  sun = [0, 0, 1];
  // Ergebnis von project()
  px = 0; py = 0; pc = 0;

  constructor() { this.setAngle(0); }

  /** Drehwinkel um die Hochachse. */
  setAngle(angle) {
    this.angle = angle;
    const snap = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : v);
    const c = snap(Math.cos(angle)), s = snap(Math.sin(angle)), q = Math.SQRT1_2, e = Math.sqrt(3) / 2;
    this.R = [(c - s) * q, -(s + c) * q, 0]; // rechts im Bild
    this.U = [-(c + s) * q / 2, -(c - s) * q / 2, e]; // oben im Bild
    this.F = [(c + s) * q * e, (c - s) * q * e, 0.5]; // zur Kamera hin
    this.setSun(this.sun);
  }

  setSun(dir) {
    this.sun = dir;
    this.sunView = [dot(this.R, dir), dot(this.U, dir), dot(this.F, dir)];
  }

  project(x, y, z) {
    const { R, U, F } = this;
    this.px = this.cx + S * (R[0] * x + R[1] * y);
    this.py = this.cy - S * (U[0] * x + U[1] * y + U[2] * z);
    this.pc = F[0] * x + F[1] * y + F[2] * z;
  }

  /** Wie stark eine Bewegung (dx, dy) in der Welt das Bild seitlich verschiebt (Pixel). */
  sideways(dx, dy) { return S * (this.R[0] * dx + this.R[1] * dy); }

  /** Legt den Weltpunkt (fx, fy) auf die Bildposition (mx, my), in ganzen Pixeln. */
  aim(fx, fy, mx, my) {
    this.cx = Math.round(mx - S * (this.R[0] * fx + this.R[1] * fy));
    this.cy = Math.round(my + S * (this.U[0] * fx + this.U[1] * fy));
  }

  /** Verschiebung auf dem Boden, die (dx, dy) Bildpixeln entspricht. */
  ground(dx, dy) {
    const { R, U, F } = this, a = dx / S, b = -dy / S, k = U[2] / F[2];
    return [a * R[0] + b * (U[0] - k * F[0]), a * R[1] + b * (U[1] - k * F[1])];
  }

  /** Liegt das Objekt (Mitte x, y, Radius r, Höhe h) im Bild? Mit withShadow zählt auch sein Schatten. */
  sees({ x, y, r, h, low = 1.5 }, withShadow = false) {
    this.project(x, y, 0);
    const rp = r * S + 4;
    let left = this.px - rp, right = this.px + rp, up = this.py - h * 19.6 - rp / 2, down = this.py + rp / 2 + low * 19.6;
    if (withShadow) {
      const k = h / this.sun[2];
      this.project(x - this.sun[0] * k, y - this.sun[1] * k, 0);
      left = Math.min(left, this.px - rp); right = Math.max(right, this.px + rp);
      up = Math.min(up, this.py - rp / 2); down = Math.max(down, this.py + rp / 2);
    }
    return right > 0 && left < this.w && down > 0 && up < this.h;
  }
}

function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
