// Shader. Die Grafikkarte zeichnet in niedriger Auflösung und schreibt zuerst keine Farben,
// sondern pro Pixel Rampe, Grundhelligkeit, Lichtanteil und Tiefe (G-Buffer).
// Erst COMPOSE macht daraus Farbe: Schatten, Wolken, Lampen, Konturen, Wasser, Dithering.
import { LENGTHS, LEVELS, RAMP } from './palette.js';
import { WIND_DIR } from './env.js';
import { S } from './camera.js';
import { ATLAS_W } from './scene.js';
import { WATER_DEPTH, FIELD_RES } from './terrain.js';

export const SHADOW_N = 2048; // Schattenkarte über die ganze Welt
const SHADOW_T = 16; // Texel pro Kachel
const f = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`);

// Laubbüschel: Zeichen = Helligkeit des Pixels innerhalb des Büschels
const STAMPS = [
  [' ++ ', '+oo-', ' o- '],
  ['++  ', 'ooo-', ' -- '],
  [' +o ', '+oo ', ' o--'],
  ['+o  ', 'o-  ', '    '],
];
export const STAMP_COUNT = STAMPS.length;
export const SWAY_MAX = 1.6; // größte relative Höhe im Baum, passt so in ein Byte
const stampBits = STAMPS.map((rows) => rows.join('').split('').reduce((bits, c, i) => bits | (' -o+'.indexOf(c) << (i * 2)), 0));

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define S ${f(S)}
#define WIND vec2(${WIND_DIR.map(f)})
uniform vec3 R, U, F, sun;
uniform vec2 origin, size;
uniform float time, travel, wind;
uniform sampler2D noiseTex;
${Object.entries(RAMP).map(([name, i]) => `const int ${name.toUpperCase()} = ${i};`).join('\n')}

float noise(vec2 p) { return texelFetch(noiseTex, ivec2(floor(p * 16.0)) & 511, 0).r; }
float gust(vec2 p) { return smoothstep(0.38, 0.72, noise(p - WIND * travel)); }
float nearest(float v) { return floor(v + 0.5); }
vec2 nearest(vec2 v) { return floor(v + 0.5); }
/** Fester Zufallswert für ganzzahlige Koordinaten, gleich wie hash() in noise.js. */
float hash(int a, int b, int c) {
  uint t = uint(a + 101) * 374761393u ^ uint(b + 57) * 668265263u ^ uint(c + 13) * 2147483647u;
  t = (t ^ (t >> 13)) * 1274126177u;
  return float(t ^ (t >> 16)) / 4294967296.0;
}
`;

const VERTEX = `${HEAD}
vec2 corner() { return vec2(gl_VertexID & 1, gl_VertexID >> 1); }
vec2 screen(vec3 p) { return origin + S * vec2(dot(R, p), -dot(U, p)); }
vec4 clip(vec2 px, float c) { return vec4(px.x / size.x * 2.0 - 1.0, 1.0 - px.y / size.y * 2.0, -c / 100.0, 1.0); }
vec4 nowhere() { return vec4(2.0, 2.0, 2.0, 1.0); }
/** Position in der Schattenkarte: entlang der Sonne auf den Boden projiziert, die Höhe wird zur Tiefe. */
vec2 shadowUV(vec3 p) { return (p.xy - p.z * sun.xy / sun.z) * ${f(SHADOW_T)}; }
vec4 shadowClip(vec2 uv, float z) { return vec4(uv / ${f(SHADOW_N / 2)}, -z / 16.0, 1.0); }
float sway(vec2 p, float k, float idle) { return (gust(p) * 0.2 + sin(time * 1.3 + idle) * 0.035) * wind * k; }
`;

const FRAGMENT = `${HEAD}
layout(location = 0) out vec4 g0;
float toDepth(float c) { return 0.5 - c / 200.0; }
/** Bildpixel, y nach unten. */
vec2 pixel() { return vec2(floor(gl_FragCoord.x), size.y - 1.0 - floor(gl_FragCoord.y)); }
/** Rampe, Licht und Helligkeit (16 Bit, -1..9) verpacken. */
void emit(int ramp, float amb, float lit) {
  float a = clamp((amb + 1.0) / 10.0, 0.0, 1.0) * 65535.0, hi = floor(a / 256.0);
  g0 = vec4(float(ramp) / 255.0, lit, hi / 255.0, floor(a - hi * 256.0) / 255.0);
}
`;

export const GROUND = [`${VERTEX}
in vec3 o, e1, e2, n; in vec2 kind;
out vec3 at; out vec2 uv; flat out vec3 normal; flat out vec2 type; flat out vec2 along;
void main() {
  uv = corner(); at = o + e1 * uv.x + e2 * uv.y; normal = n; type = kind;
  along = vec2(e1.x != 0.0 ? 0.0 : 1.0, -e2.z);
  gl_Position = dot(F, n) <= 0.001 ? nowhere() : clip(screen(at), dot(F, at));
}`, `${FRAGMENT}
in vec3 at; in vec2 uv; flat in vec3 normal; flat in vec2 type; flat in vec2 along;
uniform sampler2D landTex; uniform float landOff;
#define DEEP ${f(WATER_DEPTH)}
/** Abstand zu Wasser (x) und Weg (y), negativ heißt mittendrin. */
vec2 land(vec2 p) {
  vec2 q = clamp((p + landOff) * ${f(FIELD_RES)}, vec2(0.0), vec2(textureSize(landTex, 0)) - 1.001);
  ivec2 i = ivec2(q); vec2 f = q - vec2(i);
  return mix(mix(texelFetch(landTex, i, 0).rg, texelFetch(landTex, i + ivec2(1, 0), 0).rg, f.x),
             mix(texelFetch(landTex, i + ivec2(0, 1), 0).rg, texelFetch(landTex, i + ivec2(1, 1), 0).rg, f.x), f.y);
}
int ramp; float amb, lit, sink;
/** Blick in eine Vertiefung: trifft der Sehstrahl unten Wasser oder vorher die Böschung? */
void basin(vec2 p, float deep) {
  float drop = (DEEP - deep) / F.z, shore = -land(p - F.xy * drop).x;
  if (shore > 0.0) { ramp = WATER; amb = shore; sink = drop; lit = sun.z; return; }
  float t = 0.25;
  for (int i = 0; i < 3; i++) { if (land(p - F.xy * drop * t).x >= 0.0) break; t += 0.25; }
  ramp = t < 0.5 ? GRASS : SOIL; sink = drop * t;
  amb = 0.42 - t * 0.2 + (noise(p * 5.0) - 0.5) * 0.2;
}
void meadow(vec2 p) {
  vec2 l = land(p);
  if (l.x < 0.0) { basin(p, 0.0); return; }
  if (l.y < 0.0) {
    float pebble = hash(int(floor(p.x * 9.0)), int(floor(p.y * 9.0)), 4);
    ramp = PATH;
    amb = 0.25 + (noise(p * 3.0) - 0.5) * 0.22 + (pebble > 0.93 ? 0.13 : pebble < 0.05 ? -0.1 : 0.0) - (l.y > -0.09 ? 0.12 : 0.0);
    return;
  }
  // Farbflecken hängen an der Weltposition, dieselben Formeln nutzt grass.js für die Halme
  ramp = noise(p * 0.9 + vec2(17.0, 5.0)) > 0.64 ? MEADOW : GRASS;
  amb = 0.27 + (noise(p * 1.7 + vec2(3.0, 0.0)) - 0.5) * 0.24 + (l.x < 0.12 ? 0.08 : 0.0);
}
void cliff(vec2 p) {
  float x = (along.x > 0.5 ? p.y : p.x) + type.y, thick = along.y, deep = uv.y * thick;
  if (land(p).x < 0.0) { if (deep >= DEEP) discard; basin(p, deep); return; } // dahinter fällt das Wasser
  float lip = 0.13 + noise(vec2(x * 3.1, 4.0)) * 0.2; // überhängende Grasnarbe
  if (deep < lip) { ramp = GRASS; amb = 0.36 - deep * 0.7; return; }
  if (deep > thick * (0.62 + noise(vec2(x * 1.9 + 5.0, 11.0)) * 0.4)) discard; // ausgefranste Unterkante
  ramp = noise(vec2(x * 4.3 + 2.0, deep * 6.0 + 13.0)) > 0.74 ? STONE : SOIL;
  amb = 0.4 - deep * 0.17 + (noise(vec2(x * 4.0, deep * 7.0)) - 0.5) * 0.25 - (deep < lip + 0.08 ? 0.12 : 0.0);
}
void waterfall(vec2 p) {
  float x = along.x > 0.5 ? p.y : p.x, drop = uv.y * along.y;
  if (land(p).x > -0.02 || drop > 1.6 + noise(vec2(x * 3.0, 3.0)) * 2.4 + hash(int(floor(x * 16.0)), int(floor(drop * 7.0)), 0) * 0.8) discard;
  ramp = FALL; amb = drop;
}
void main() {
  lit = max(0.0, dot(normal, sun)); sink = 0.0;
  if (type.x < 0.5) meadow(at.xy); else if (type.x < 1.5) cliff(at.xy); else waterfall(at.xy);
  emit(ramp, amb, lit);
  gl_FragDepth = toDepth(dot(F, at) - sink);
}`];

const ATLAS = `uniform sampler2D atlasTex;
in vec2 uv; flat in vec4 area;
vec4 texel() { return texelFetch(atlasTex, ivec2(area.xy + min(floor(uv * area.zw), area.zw - 1.0)), 0); }
`;
export const QUAD = [`${VERTEX}
in vec3 o, e1, e2, n; in vec4 rect;
out vec2 uv; flat out vec4 area; flat out float light;
void main() {
  uv = corner(); area = rect; light = max(0.0, dot(n, sun));
  vec3 p = o + e1 * uv.x + e2 * uv.y;
  gl_Position = dot(F, n) <= 0.001 ? nowhere() : clip(screen(p), dot(F, p));
}`, `${FRAGMENT}${ATLAS}
flat in float light; uniform float hour;
void main() {
  vec4 t = texel();
  int ramp = int(t.r * 255.0 + 0.5);
  if (ramp == 255) discard;
  float amb = t.g, on = (t.b * 255.0 - 1.0) / 254.0;
  // Fenster haben eigene Zeiten, abends gehen die Lichter nacheinander an (wie isLit in house.js)
  if (on > -0.001 && (hour > 17.6 + on * 1.8 || hour < 5.6 + on * 1.2)) { ramp = GLOW; amb = t.a; }
  emit(ramp, (amb - 0.2) / 0.8, light);
}`];

const BALL_IN = 'in vec4 ball; in vec3 paint; in vec2 move;';
export const BALL = [`${VERTEX}${BALL_IN}
flat out vec4 disc; flat out vec4 look; flat out float height;
void main() {
  vec3 p = ball.xyz;
  if (paint.z > 2.5) p.xy += WIND * sway(p.xy, move.x, move.y);
  vec2 c = screen(p); float r = ball.w * S;
  disc = vec4(c, r, dot(F, p)); look = vec4(paint, move.y); height = p.z;
  gl_Position = clip(mix(floor(c - r), ceil(c + r) + 1.0, corner()), 0.0);
}`, `${FRAGMENT}
flat in vec4 disc; flat in vec4 look; flat in float height;
void main() {
  vec2 a = (pixel() + 0.5 - disc.xy) / disc.z * vec2(1.0, -1.0);
  float d = 1.0 - dot(a, a);
  if (d < 0.0) discard;
  float c = sqrt(d), amb = look.y;
  vec3 n = a.x * R + a.y * U + c * F;
  if (look.z > 0.5 && look.z < 1.5) amb += (noise(vec2(atan(n.y, n.x) * 1.6 + 6.0, height * 0.7)) - 0.5) * 0.42; // Rinde
  else if (look.z > 1.5 && look.z < 2.5) amb += (noise(vec2(n.x * 2.0 + look.w, n.y * 2.0 + n.z)) - 0.5) * 0.35 + (n.z > 0.75 ? 0.08 : 0.0); // Fels
  emit(int(look.x), amb, max(0.0, dot(n, sun)));
  gl_FragDepth = toDepth(disc.w + c * disc.z / S);
}`];

const LEAF_IN = `in vec3 pos, normal, move; in float amb, stamp;
#define PHASE (move.x * 6.2832)
#define IDLE (move.z * 6.2832)
#define RISE (move.y * ${f(SWAY_MAX)})
`;
export const LEAF = [`${VERTEX}${LEAF_IN}
flat out vec2 base; flat out int bits; flat out vec2 light;
const int STAMP[${STAMP_COUNT}] = int[](${stampBits});
void main() {
  if (dot(normal, F) < -0.25) { gl_Position = nowhere(); return; } // Rückseite der Krone
  float blow = gust(pos.xy), s = (blow * 0.2 + sin(time * 1.3 + IDLE) * 0.035) * wind * RISE;
  float flutter = sin(time * 5.0 + PHASE) * blow * wind;
  vec3 p = pos + vec3(WIND * s, 0.0);
  base = nearest(screen(p) - vec2(0.0, flutter * 0.6)) + vec2(-2.0, -1.0);
  bits = STAMP[int(stamp)];
  light = vec2(amb + flutter * 0.045, max(0.0, dot(normalize(normal), sun)));
  gl_Position = clip(base + corner() * vec2(4.0, 3.0), dot(F, p));
}`, `${FRAGMENT}
flat in vec2 base; flat in int bits; flat in vec2 light;
void main() {
  ivec2 q = ivec2(pixel() - base);
  int v = (bits >> ((q.y * 4 + q.x) * 2)) & 3;
  if (v == 0) discard;
  emit(LEAF, light.x + (v == 3 ? 0.07 : v == 1 ? -0.09 : 0.0), light.y);
}`];

export const BLADE = [`${VERTEX}
in vec2 pos; in vec4 look; in vec2 shade;
flat out vec3 base; flat out vec3 form; flat out vec4 tint;
void main() {
  vec3 p = vec3(pos, 0.0);
  float h = look.x, bloom = look.z > 0.5 ? 1.0 : 0.0, s = gust(pos) * wind;
  float lean = S * dot(R.xy, WIND) / 23.0;
  float bow = lean * s * (bloom > 0.5 ? 4.0 : h * 0.85) + sin(time * 2.6 + shade.y * 6.2832) * 0.55 * min(1.0, wind * 1.5);
  base = vec3(floor(screen(p)), dot(F, p));
  form = vec3(h, bow, bloom); tint = vec4(look.y, look.z, shade.x, 0.1 + (bloom > 0.5 ? 0.0 : 0.13 * s)); // Böen lassen die Spitzen aufleuchten
  float tip = nearest(bow);
  vec2 lo = vec2(base.x + min(0.0, tip) - bloom, base.y - h + 1.0 - bloom * 2.0), hi = vec2(base.x + max(0.0, tip) + 1.0 + bloom, base.y + 1.0);
  vec2 px = mix(lo, hi, corner());
  gl_Position = clip(px, base.z + 0.02 + (base.y + 0.5 - px.y) * 0.0255);
}`, `${FRAGMENT}
flat in vec3 base; flat in vec3 form; flat in vec4 tint;
void main() {
  vec2 q = pixel() - base.xy;
  float k = -q.y;
  if (form.z > 0.5) { // Blütenkopf: vier Blätter um die Mitte
    vec2 b = q - vec2(nearest(form.y), -form.x);
    float d = abs(b.x) + abs(b.y);
    if (d < 0.5) { emit(int(tint.y) == WHITE ? YELLOW : BARK, 0.35, sun.z); return; }
    if (d < 1.5) { emit(int(tint.y), 0.42 - b.y * 0.08, sun.z); return; }
  }
  if (k >= form.x) discard;
  float t = (k + 1.0) / form.x;
  if (q.x != nearest(form.y * t * t)) discard; // Biegung nimmt quadratisch zu
  emit(int(tint.x), tint.z + tint.w * t, sun.z);
}`];

/** Einzelne Bildpixel, für Figuren und alles, was JavaScript selbst platziert. */
export const DOT = [`${VERTEX}
in vec3 pos, paint;
flat out vec3 look;
void main() { look = paint; gl_Position = clip(pos.xy + corner(), pos.z); }`, `${FRAGMENT}
flat in vec3 look;
void main() { emit(int(look.x), look.y, look.z); }`];

// --- Schattenkarte: nur Tiefe, je höher desto näher -------------------------------

const NOTHING = `${HEAD}
void main() {}`;
export const SHADOW_CAST = [`${VERTEX}in vec4 ball;
void main() {
  vec2 uv = shadowUV(ball.xyz); float q = ball.w * ${f(SHADOW_T)};
  gl_Position = shadowClip(mix(nearest(uv - q), nearest(uv + q), corner()), ball.z);
}`, NOTHING];
export const SHADOW_BALL = [`${VERTEX}${BALL_IN}
void main() {
  vec2 uv = shadowUV(ball.xyz); float q = ball.w * ${f(SHADOW_T)};
  gl_Position = paint.z > 2.5 ? nowhere() : shadowClip(mix(nearest(uv - q), nearest(uv + q), corner()), ball.z);
}`, NOTHING];
export const SHADOW_LEAF = [`${VERTEX}${LEAF_IN}
void main() {
  vec3 p = pos + vec3(WIND * sway(pos.xy, RISE, IDLE), 0.0);
  vec2 uv = shadowUV(p);
  gl_Position = shadowClip(mix(nearest(uv - 1.6), nearest(uv + 1.6), corner()), p.z);
}`, NOTHING];
export const SHADOW_QUAD = [`${VERTEX}
in vec3 o, e1, e2; in vec4 rect;
out vec2 uv; flat out vec4 area;
void main() {
  uv = corner(); area = rect;
  vec3 p = o + e1 * uv.x + e2 * uv.y;
  gl_Position = shadowClip(shadowUV(p), p.z);
}`, `${HEAD}${ATLAS}
void main() { if (texel().r > 0.999) discard; }`];

// --- Auswertung -------------------------------------------------------------------

const READ = `
uniform sampler2D gTex, depthTex;
ivec2 tx(ivec2 p) { return ivec2(p.x, int(size.y) - 1 - p.y); }
float depthAt(ivec2 p) { return (0.5 - texelFetch(depthTex, tx(p), 0).r) * 200.0; }
/** Weltposition aus Bildposition und Tiefe. */
vec3 worldAt(ivec2 p, float c) {
  vec2 a = (vec2(p) + 0.5 - origin) / S;
  return a.x * R - a.y * U + c * F;
}
`;
export const LAMP = [`${VERTEX}
in vec3 pos, aim;
flat out vec3 center, dir;
void main() {
  center = pos; dir = aim;
  gl_Position = clip(screen(pos) + (corner() * 2.0 - 1.0) * aim.z * S, 0.0);
}`, `${HEAD}${READ}
flat in vec3 center, dir; out vec4 glow;
void main() {
  ivec2 p = ivec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec3 d = worldAt(p, depthAt(p)) - center;
  float g = 1.0 - length(d) / dir.z;
  if (g <= 0.0 || dot(d.xy, dir.xy) < -0.4) discard; // nur vor der eigenen Wand
  glow = vec4(g);
}`];

export const COMPOSE = [`#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`, `${HEAD}${READ}
uniform sampler2D paletteTex, glowTex, shadeStill, shadeLive;
uniform vec3 skyTop, skyLow; uniform vec2 flow; uniform float power;
out vec4 color;
const int LENGTH[${LENGTHS.length}] = int[](${LENGTHS});
const float BAYER[16] = float[](${[0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => f((v + 0.5) / 16 - 0.5))});
#define NONE 255

float bayer(ivec2 p) { return BAYER[(p.y & 3) * 4 + (p.x & 3)]; }
int rampAt(ivec2 p) { return int(texelFetch(gTex, tx(p), 0).r * 255.0 + 0.5); }
vec3 shadeOf(int ramp, float level, bool warm) {
  int l = clamp(int(floor(level)), 0, LENGTH[ramp] - 1);
  return texelFetch(paletteTex, ivec2(l + (warm ? ${LEVELS} : 0), ramp), 0).rgb;
}
float cloud(vec2 p) {
  return 1.0 - 0.55 * smoothstep(0.58, 0.66, noise(p * 0.6 - travel * vec2(0.22, 0.11) + vec2(9.0, 21.0)));
}
/** Licht, das nach Schatten und Wolken übrig bleibt. */
float sunlight(vec3 w, float lit) {
  if (lit <= 0.0) return 0.0;
  vec2 q = w.xy - w.z * sun.xy / sun.z;
  ivec2 t = ivec2(floor(q * ${f(SHADOW_T)})) + ${SHADOW_N / 2};
  if (all(greaterThanEqual(t, ivec2(0))) && all(lessThan(t, ivec2(${SHADOW_N})))) {
    float top = (0.5 - min(texelFetch(shadeStill, t, 0).r, texelFetch(shadeLive, t, 0).r)) * 32.0;
    if (top > w.z + 0.3) return lit * power * 0.12;
  }
  return lit * power * cloud(q);
}
vec3 sky(ivec2 p) {
  float t = clamp(floor(float(p.y) / size.y * 9.0 + bayer(p) * 0.9 + 0.5), 0.0, 9.0) / 9.0;
  return mix(skyTop, skyLow, t);
}
vec3 solid(ivec2 p, int ramp, float amb, float light, float glow, float c) {
  float value = amb + light * 0.55 + glow * 0.26;
  // Kontur: liegt ein Nachbar deutlich weiter vorn, dunkelt er dieses Pixel ab
  float near = c + 0.55;
  if ((p.x > 0 && depthAt(p - ivec2(1, 0)) > near) || (p.x < int(size.x) - 1 && depthAt(p + ivec2(1, 0)) > near) ||
      (p.y > 0 && depthAt(p - ivec2(0, 1)) > near) || (p.y < int(size.y) - 1 && depthAt(p + ivec2(0, 1)) > near)) value -= 0.13;
  return shadeOf(ramp, value * float(LENGTH[ramp]) + bayer(p) * 0.45, glow > 0.24 + bayer(p) * 0.3);
}
vec3 waterfall(ivec2 p, vec3 w, float drop, float light, bool warm) {
  float along = w.x + w.y;
  float streak = noise(vec2(along * 11.0, w.z * 0.5 + time * 1.5)), fine = noise(vec2(along * 23.0 + 3.0, w.z * 0.9 + time * 2.4));
  float value = 0.46 + light * 0.25 + (streak - 0.5) * 0.55 + (fine - 0.5) * 0.4 + max(0.0, 0.35 - drop) * 1.2;
  return shadeOf(FALL, value * 6.0 + bayer(p) * 0.5, warm);
}
struct Point { int ramp; float amb, light, lit, glow, c; vec3 w; };
Point read(ivec2 p) {
  vec4 g = texelFetch(gTex, tx(p), 0);
  Point q;
  q.ramp = int(g.r * 255.0 + 0.5);
  q.lit = g.g; q.amb = (floor(g.b * 255.0 + 0.5) * 256.0 + floor(g.a * 255.0 + 0.5)) / 65535.0 * 10.0 - 1.0;
  q.c = depthAt(p); q.w = worldAt(p, q.c);
  q.light = sunlight(q.w, q.lit);
  q.glow = texelFetch(glowTex, tx(p), 0).r;
  return q;
}
/** Farbe eines Pixels ohne Spiegelung. */
vec3 paint(ivec2 p, Point q) {
  if (q.ramp == NONE) return sky(p);
  if (q.ramp == FALL) return waterfall(p, q.w, q.amb, q.light, q.glow > 0.24);
  return solid(p, q.ramp, q.amb, q.light, q.glow, q.c);
}
/** Wasser: amb ist der Abstand zum Ufer. */
vec3 water(ivec2 p, Point q) {
  float shore = q.amb, bright = q.light / (power * sun.z), drift = time * 0.5;
  float swell = noise(q.w.xy * 1.4 - flow * drift);
  float ripple = noise(q.w.xy * 4.2 - flow * drift * 3.0 + vec2(swell, 7.0));
  // Flach ist hell, tief ist dunkel; Böen rauen die Fläche auf
  float value = 0.56 - min(0.32, shore * 0.17) + (swell - 0.5) * 0.16 + (ripple - 0.5) * (0.2 + 0.25 * gust(q.w.xy));
  value = value * (0.62 + 0.38 * bright) + q.glow * 0.3;
  if (shore < 0.1 + 0.09 * sin(time * 1.4 + swell * 14.0)) value = 0.62 + 0.24 * bright; // Schaum am Ufer
  else if (bright > 0.6 && ripple > 0.73) value += 0.27; // Glitzern
  vec3 own = shadeOf(WATER, value * 7.0 + bayer(p) * 0.5, q.glow > 0.24);

  // Spiegelung: der gespiegelte Sehstrahl läuft im Bild senkrecht nach oben und verliert dabei Tiefe
  int x = p.x + int(nearest((ripple - 0.5) * 5.0));
  if (x < 0 || x >= int(size.x)) return own;
  for (int k = 3; k < 120 && k <= p.y; k += 3) {
    ivec2 j = ivec2(x, p.y - k);
    float over = depthAt(j) - (q.c - 0.577 * float(k) / S);
    if (over <= 0.0 || over >= 1.8) continue;
    int ramp = rampAt(j);
    if (ramp != WATER && ramp != NONE) return mix(own, paint(j, read(j)), 0.5);
  }
  return own;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  Point q;
  if (rampAt(p) == NONE) { color = vec4(sky(p), 1.0); return; }
  q = read(p);
  color = vec4(q.ramp == WATER ? water(p, q) : paint(p, q), 1.0);
}`];
