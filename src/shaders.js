// Shader. Die Grafikkarte zeichnet in niedriger Auflösung und schreibt zuerst keine Farben,
// sondern pro Pixel Rampe, Grundhelligkeit, Lichtanteil und Tiefe (G-Buffer).
// Erst COMPOSE macht daraus Farbe: Schatten, Wolken, Lampen, Konturen, Wasser, Dithering.
import { LENGTHS, LEVELS, RAMP } from './palette.js';
import { WIND_DIR } from './env.js';
import { S } from './camera.js';
import { ATLAS_W } from './scene.js';
import { CUT, SILL } from './objects/room.js';
import { BEACH, CLIFF, FIELD_RES, SEA, WATER_DEPTH } from './terrain.js';

export const SHADOW_N = 2048; // Kante der Schattenkarte, sie folgt dem Bildausschnitt
export const SHADOW_T = 16; // Texel pro Kachel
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
uniform vec2 origin, size, shadeMid; // shadeMid: Mitte der Schattenkarte in Texeln
uniform float time, travel, wind;
uniform vec4 jolt; uniform vec2 joltWay; // geschüttelter Baum: Ort, Kennzahl, Ausschlag; und seine Richtung
uniform vec4 sky; // Bewölkung, Regen, Nebel, Sturm
uniform vec4 year; // Jahreszeit: Blüte, Herbstfärbung, kahle Bäume, Schnee (season.js)
uniform vec4 room; uniform float roomTop; // betretener Raum: Grundriss und Höhe, 0 heißt keiner
uniform sampler2D noiseTex;
${Object.entries(RAMP).map(([name, i]) => `const int ${name.toUpperCase()} = ${i};`).join('\n')}

float noise(vec2 p) { return texelFetch(noiseTex, ivec2(floor(p * 16.0)) & 511, 0).r; }
float gust(vec2 p) { return smoothstep(0.38, 0.72, noise(p - WIND * travel)); }
float nearest(float v) { return floor(v + 0.5); }
vec2 nearest(vec2 v) { return floor(v + 0.5); }
vec3 nearest(vec3 v) { return floor(v + 0.5); }
/** Fester Zufallswert für ganzzahlige Koordinaten, gleich wie hash() in noise.js. */
float hash(int a, int b, int c) {
  uint t = uint(a + 101) * 374761393u ^ uint(b + 57) * 668265263u ^ uint(c + 13) * 2147483647u;
  t = (t ^ (t >> 13)) * 1274126177u;
  return float(t ^ (t >> 16)) / 4294967296.0;
}
/** Bleibt hier Schnee liegen? lay: 1 auf der Wiese, weniger, wo er vertreten wird oder abrutscht. */
bool snowy(vec2 p, float lay) { return year.w * lay > 0.08 + noise(p * 0.8) * 0.55 + noise(p * 3.1 + 7.0) * 0.27; }
/** Laub eines Baums mit der Zufallszahl own: Rampe und wie kahl er ist. Gleich wie foliage() in season.js. */
int leafRamp(float own) { float mixed = fract(own * 7.31); return year.y > 0.15 + own * 0.6 ? (mixed < 0.4 ? AMBER : mixed < 0.75 ? RUST : GOLD) : LEAF; }
float leafLoss(float own) { return clamp(year.z * 1.5 - own * 0.5, 0.0, 1.0); }
`;

const LAND = `
uniform sampler2D landTex; uniform float landOff;
/** Gelände: Abstand zu Süßwasser (x), Weg (y) und Meer (z), Steilheit der Küste (w). Negativ heißt mittendrin. */
vec4 land(vec2 p) {
  vec2 e = vec2(textureSize(landTex, 0)) - 1.001, g = (p + landOff) * ${f(FIELD_RES)}, q = clamp(g, vec2(0.0), e);
  ivec2 i = ivec2(q); vec2 f = q - vec2(i);
  vec4 l = mix(mix(texelFetch(landTex, i, 0), texelFetch(landTex, i + ivec2(1, 0), 0), f.x),
               mix(texelFetch(landTex, i + ivec2(0, 1), 0), texelFetch(landTex, i + ivec2(1, 1), 0), f.x), f.y);
  l.z -= length(g - q) * ${f(1 / FIELD_RES)}; // offenes Meer jenseits des Feldes
  return l;
}
`;

/** Ein Dreieck über das ganze Bild. */
const SCREEN = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;

const VERTEX = `${HEAD}
vec2 corner() { return vec2(gl_VertexID & 1, gl_VertexID >> 1); }
vec2 screen(vec3 p) { return origin + S * vec2(dot(R, p), -dot(U, p)); }
vec4 clip(vec2 px, float c) { return vec4(px.x / size.x * 2.0 - 1.0, 1.0 - px.y / size.y * 2.0, -c / 200.0, 1.0); }
vec4 nowhere() { return vec4(2.0, 2.0, 2.0, 1.0); }
/** Position in der Schattenkarte: entlang der Sonne auf den Boden projiziert, die Höhe wird zur Tiefe. */
vec2 shadowUV(vec3 p) { return (p.xy - p.z * sun.xy / sun.z) * ${f(SHADOW_T)}; }
vec4 shadowClip(vec2 uv, float z) { return vec4((uv - shadeMid) / ${f(SHADOW_N / 2)}, -z / 16.0, 1.0); }
/** Ausschlag, wenn jemand genau diesen Baum schüttelt. */
vec3 jolted(vec3 p, float idle) { return jolt.w != 0.0 && abs(idle - jolt.z) < 0.012 && distance(p.xy, jolt.xy) < 4.5 ? vec3(joltWay * jolt.w * min(p.z * 0.25, 1.4), 0.0) : vec3(0.0); }
float sway(vec2 p, float k, float idle) { return (gust(p) * 0.2 + sin(time * 1.3 + idle) * 0.035) * wind * k; }
`;

const FRAGMENT = `${HEAD}
layout(location = 0) out vec4 g0;
float toDepth(float c) { return 0.5 - c / 400.0; }
/** Bildpixel, y nach unten. */
vec2 pixel() { return vec2(floor(gl_FragCoord.x), size.y - 1.0 - floor(gl_FragCoord.y)); }
/** Liegt die Stelle im betretenen Raum? */
bool inRoom(vec3 w) { return roomTop > 0.0 && w.z < roomTop + 0.05 && all(greaterThan(w.xy, room.xy - 0.12)) && all(lessThan(w.xy, room.zw + 0.12)); }
/** Verdeckt ein Pixel mit der Tiefe c den Raum dahinter? Ein Sockel bleibt stehen. */
bool covers(float c) {
  if (roomTop <= 0.0) return false;
  vec2 a = (pixel() + 0.5 - origin) / S;
  vec3 p = a.x * R - a.y * U + c * F, d = -F + vec3(1e-5, 1e-5, 0.0);
  vec3 s = (vec3(room.xy, ${f(SILL)}) - p) / d, t = (vec3(room.zw, roomTop) - p) / d, lo = min(s, t), hi = max(s, t);
  float from = max(lo.x, max(lo.y, lo.z)), to = min(hi.x, min(hi.y, hi.z));
  if (from > -0.015) return to > from + 0.03;
  // Hohe Möbel an den vorderen Wänden auf halber Höhe abschneiden
  vec2 edge = mix(p.xy - room.xy, room.zw - p.xy, step(0.0, F.xy));
  return p.z > ${f(CUT)} && min(edge.x, edge.y) < 0.5 && all(greaterThan(p.xy, room.xy)) && all(lessThan(p.xy, room.zw)) && p.z < roomTop;
}
float fromDepth(float z) { return (0.5 - z) * 400.0; }
/** Rampe, Licht und Helligkeit (16 Bit, -1..9) verpacken. */
void emit(int ramp, float amb, float lit) {
  float a = clamp((amb + 1.0) / 10.0, 0.0, 1.0) * 65535.0, hi = floor(a / 256.0);
  g0 = vec4(float(ramp) / 255.0, lit, hi / 255.0, floor(a - hi * 256.0) / 255.0);
}
`;

// Der Boden braucht keine Geometrie: Für jedes Bildpixel läuft der Sehstrahl von der Ebene der Wiese
// nach unten, bis er auf Fluss, Strand, Klippe oder Meer trifft.
export const GROUND = [SCREEN, `${FRAGMENT}${LAND}
#define DEEP ${f(WATER_DEPTH)}
#define SEA_DEEP ${f(SEA)}
int ramp; float amb, lit, sink;
float widthOf(vec4 l) { return mix(${f(BEACH)}, ${f(CLIFF)}, l.w); }
/** Höhe der Küste, gleich wie coastHeight() in terrain.js. */
float heightOf(vec4 l) {
  float t = clamp(l.z / widthOf(l), 0.0, 1.0);
  float ledge = t < 0.35 ? t * 1.3 : t < 0.65 ? 0.455 + (t - 0.35) * 0.3 : 0.545 + (t - 0.65) * 1.3;
  return -SEA_DEEP * (1.0 - mix(t * t * (3.0 - 2.0 * t), ledge, l.w));
}
float surface(vec4 l) { float h = heightOf(l); return l.x < 0.0 ? min(h, -DEEP) : h; }

void bank(vec2 p, float t) { // Böschung am Fluss, t = 0 oben bis 1 am Wasser
  ramp = t < 0.5 ? GRASS : SOIL;
  amb = 0.42 - t * 0.2 + (noise(p * 5.0) - 0.5) * 0.2;
  if (t < 0.6 && snowy(p, 0.9)) { ramp = SNOW; amb = 0.3; }
}
/** Blick ins Flussbett: trifft der Sehstrahl unten Wasser oder vorher die Böschung? */
void basin(vec2 p) {
  float drop = DEEP / F.z, shore = -land(p - F.xy * drop).x;
  if (shore > 0.0) { ramp = WATER; amb = shore; sink = drop; return; }
  float t = 0.25;
  for (int i = 0; i < 3; i++) { if (land(p - F.xy * drop * t).x >= 0.0) break; t += 0.25; }
  sink = drop * t;
  bank(p, t);
}
void meadow(vec2 p, vec4 l) {
  if (l.y < 0.0) {
    float pebble = hash(int(floor(p.x * 9.0)), int(floor(p.y * 9.0)), 4);
    ramp = PATH;
    amb = 0.25 + (noise(p * 3.0) - 0.5) * 0.22 + (pebble > 0.93 ? 0.13 : pebble < 0.05 ? -0.1 : 0.0) - (l.y > -0.09 ? 0.12 : 0.0);
    if (snowy(p, 0.44 + 0.4 * smoothstep(-0.4, 0.0, l.y))) { ramp = SNOW; amb = 0.2 + (pebble > 0.85 ? -0.07 : 0.0); } // festgetreten, in der Mitte schaut der Weg heraus
    return;
  }
  // Farbflecken hängen an der Weltposition, dieselben Formeln nutzt grass.js für die Halme
  ramp = noise(p * 0.9 + vec2(17.0, 5.0)) > 0.64 ? MEADOW : GRASS;
  amb = 0.27 + (noise(p * 1.7 + vec2(3.0, 0.0)) - 0.5) * 0.24 + (l.x < 0.12 ? 0.08 : 0.0);
  float litter = hash(int(floor(p.x * 8.0)), int(floor(p.y * 8.0)), 6);
  if (litter < year.y * 0.07 * noise(p * 0.5 + 3.0)) { ramp = litter < 0.012 ? RUST : AMBER; amb = 0.36; } // gefallenes Laub
  if (snowy(p, 1.0)) { ramp = SNOW; amb = 0.29 + (noise(p * 0.7 + 2.0) - 0.5) * 0.26 + (noise(p * vec2(1.6, 3.4)) - 0.5) * 0.1 + (litter > 0.988 ? 0.2 : 0.0); } // Wehen, einzelne Kristalle glitzern
}
void sand(vec2 p, vec4 l) {
  if (l.y < 0.0) { meadow(p, l); return; } // Weg über den Strand
  float d = l.z;
  float grain = hash(int(floor(p.x * 11.0)), int(floor(p.y * 11.0)), 9);
  ramp = SAND;
  amb = 0.4 + (noise(p * 1.1 + 4.0) - 0.5) * 0.16 + (noise(p * vec2(2.0, 5.0)) - 0.5) * 0.1 + (grain > 0.985 ? 0.2 : grain < 0.02 ? -0.16 : 0.0);
  amb -= 0.2 * (1.0 - smoothstep(0.5, 1.1, d + (noise(p * 2.0) - 0.5) * 0.4)); // nasser Sand
  if (d > 1.2 && snowy(p, 0.9 * smoothstep(1.2, 2.4, d))) { ramp = SNOW; amb = 0.27 + (noise(p * 0.9) - 0.5) * 0.2; }
}
void rockface(vec2 p, float z) {
  float lip = 0.12 + noise(p * 3.0) * 0.22;
  if (-z < lip) { ramp = year.w > 0.5 ? SNOW : GRASS; amb = 0.34; return; } // überhängende Grasnarbe
  if (-z < lip + 0.3) { ramp = SOIL; amb = 0.24 + (noise(p * 5.0) - 0.5) * 0.25; return; }
  float layer = noise(vec2((p.x + p.y) * 0.5, z * 3.4)), crack = noise(vec2((p.x - p.y) * 2.6 + 5.0, z * 0.8)), crack2 = noise(vec2((p.x + p.y) * 2.6, z * 0.8 + 9.0));
  ramp = CLIFF;
  amb = 0.4 + (layer - 0.5) * 0.46 - (min(crack, crack2) < 0.24 ? 0.16 : 0.0) - 0.18 * smoothstep(-SEA_DEEP + 0.5, -SEA_DEEP, z);
}
/** Liegt der Punkt im Schatten der Küste? */
bool shaded(vec3 q) {
  for (int i = 1; i <= 10; i++) {
    vec3 s = q + sun / sun.z * (-q.z * float(i) / 10.0);
    if (heightOf(land(s.xy)) > s.z + 0.12) return true;
  }
  return false;
}
void coast(vec2 p) {
  float far = SEA_DEEP / F.z, a = 0.0, b = far;
  vec4 l;
  for (int i = 0; i <= 36; i++) {
    b = far * float(i) / 36.0;
    l = land(p - F.xy * b);
    if (-b * F.z <= surface(l)) break;
    a = b;
  }
  if (b > 0.0) for (int i = 0; i < 5; i++) {
    float m = (a + b) * 0.5;
    if (-m * F.z <= surface(land(p - F.xy * m))) b = m; else a = m;
  }
  vec2 q = p - F.xy * b;
  float z = -b * F.z, h;
  l = land(q); h = heightOf(l); sink = b;
  // Auslaufende Wellen lecken den Strand hinauf
  float run = (1.0 - l.w) * (0.3 + sky.w * 0.5 + (0.26 + sky.w * 0.2) * sin(time * 0.8 + noise(q * 0.4) * 9.0));
  if (l.z <= run) { ramp = SEA; amb = 0.0; }
  else if (l.x < 0.0 && h < -DEEP - 0.03) { ramp = FALL; amb = -z - DEEP; lit = 0.7; return; }
  else if (l.x < 0.0) { ramp = WATER; amb = -l.x; }
  else if (z < h - 0.08) { bank(q, 0.8); return; }
  else if (h > -0.02) { meadow(q, l); return; }
  else {
    const vec2 e = vec2(0.13, 0.0);
    vec3 n = normalize(vec3(heightOf(land(q - e.xy)) - heightOf(land(q + e.xy)), heightOf(land(q - e.yx)) - heightOf(land(q + e.yx)), 2.0 * e.x));
    lit = max(0.0, dot(n, sun));
    if (n.z < 0.75) rockface(q, z);
    else if (l.w > 0.6) { meadow(q, l); if (noise(q * 2.2) > 0.5) { ramp = CLIFF; amb = 0.34; } } // bewachsener Absatz
    else if (z > -0.16 - noise(q * 1.7) * 0.4) meadow(q, l);
    else sand(q, l);
  }
  if (shaded(vec3(q, z))) lit *= 0.15;
}
void main() {
  vec2 a = (pixel() + 0.5 - origin) / S;
  float c = a.y * U.z / F.z;
  vec2 p = (a.x * R - a.y * U + c * F).xy; // hier schneidet der Sehstrahl die Ebene z = 0
  vec4 l = land(p);
  lit = sun.z; sink = 0.0;
  if (l.z - widthOf(l) > 0.8) { if (l.x < 0.0) basin(p); else meadow(p, l); }
  else if (l.z < -10.0) { ramp = SEA; amb = 0.0; sink = SEA_DEEP / F.z; }
  else coast(p);
  emit(ramp, amb, lit);
  gl_FragDepth = toDepth(c - sink);
}`];

const ATLAS = `uniform sampler2D atlasTex;
in vec2 uv; flat in vec4 area;
vec4 texel() { return texelFetch(atlasTex, ivec2(area.xy + min(floor(uv * area.zw), area.zw - 1.0)), 0); }
`;
export const QUAD = [`${VERTEX}
in vec3 o, e1, e2, n; in vec4 rect;
out vec2 uv; flat out vec4 area; flat out float light; flat out float level; out vec3 at;
void main() {
  uv = corner(); area = rect; light = max(0.0, dot(n, sun));
  vec3 p = o + e1 * uv.x + e2 * uv.y;
  at = p; level = n.z;
  gl_Position = dot(F, n) <= 0.001 ? nowhere() : clip(screen(p), dot(F, p));
}`, `${FRAGMENT}${ATLAS}
flat in float light; flat in float level; in vec3 at; uniform float hour;
bool windowLit(float on) { // wie windowLit in env.js
  if (on < 0.002) return hour > 17.6 || hour < 5.6;
  if (on < 0.1) return hour > 17.6 || hour < 0.6;
  float own = fract(on * 7.3);
  return (hour > 17.6 + on * 1.8 && hour < 20.8 + own * 3.0) || (hour > 4.6 + own && hour < 5.8 + on);
}
void main() {
  vec4 t = texel();
  int ramp = int(t.r * 255.0 + 0.5);
  if (ramp == 255 || covers(fromDepth(gl_FragCoord.z))) discard;
  float amb = t.g, on = (t.b * 255.0 - 1.0) / 254.0;
  // Fenster haben eigene Zeiten, abends gehen die Lichter nacheinander an (wie isLit in house.js)
  if (on > -0.001 && windowLit(on)) { ramp = GLOW; amb = t.a; }
  amb = (amb - 0.2) / 0.8;
  if (year.w > 0.0 && level > 0.3 && ramp != WATER && ramp != GLOW && ramp != GLASS && !inRoom(at) && snowy(at.xy + at.z * 0.7, 0.75 + 0.25 * level)) { ramp = SNOW; amb = 0.24 + amb * 0.2 + (noise(at.xy * 2.0 + at.z) - 0.5) * 0.14; }
  emit(ramp, amb, light);
}`];

const BALL_IN = 'in vec4 ball; in vec3 paint; in vec2 move;';
export const BALL = [`${VERTEX}${BALL_IN}
flat out vec4 disc; flat out vec4 look; flat out vec3 mid;
void main() {
  vec3 p = ball.xyz;
  if (paint.z > 2.5 && paint.z < 3.5) p.xy += WIND * sway(p.xy, move.x, move.y);
  if (paint.z > 2.5) p += jolted(ball.xyz, move.y);
  vec2 c = screen(p); float r = ball.w * S;
  look = vec4(paint, move.y); mid = p;
  if (paint.z > 3.5) { if (leafLoss(move.y / 6.2832) < 0.25) { gl_Position = nowhere(); return; } }
  else if (paint.z > 2.5) { // Kern einer Baumkrone
    float own = move.y / 6.2832, left = 1.0 - leafLoss(own);
    if (left < 0.12) { gl_Position = nowhere(); return; }
    r *= sqrt(left); look.x = float(leafRamp(own));
  }
  disc = vec4(c, r, dot(F, p));
  gl_Position = clip(mix(floor(c - r), ceil(c + r) + 1.0, corner()), 0.0);
}`, `${FRAGMENT}
flat in vec4 disc; flat in vec4 look; flat in vec3 mid;
void main() {
  vec2 a = (pixel() + 0.5 - disc.xy) / disc.z * vec2(1.0, -1.0);
  float d = 1.0 - dot(a, a);
  if (d < 0.0) discard;
  float c = sqrt(d), amb = look.y;
  if (covers(disc.w + c * disc.z / S)) discard;
  vec3 n = a.x * R + a.y * U + c * F;
  if (look.z > 0.5 && look.z < 1.5) amb += (noise(vec2(atan(n.y, n.x) * 1.6 + 6.0, mid.z * 0.7)) - 0.5) * 0.42; // Rinde
  else if (look.z > 1.5 && look.z < 2.5) { // Fels: gerundete Richtungen ergeben ebene, kantige Flächen
    vec3 turn = fract(vec3(look.w * 0.37, look.w * 0.61, disc.z * 0.23 + look.w * 0.17));
    n = normalize(nearest(n * 1.6 + turn - 0.5) - turn + 0.5);
    amb += (hash(int(n.x * 40.0), int(n.y * 40.0), int(look.w)) - 0.5) * 0.16 + (n.z > 0.75 ? 0.08 : 0.0);
  }
  int ramp = int(look.x);
  if (year.w > 0.0 && (look.z < 2.5 || look.z > 3.5) && ramp != GLOW && ramp != FALL && n.z > 1.35 - year.w * 0.85 && !inRoom(mid)) { ramp = SNOW; amb = 0.3; }
  emit(ramp, amb, max(0.0, dot(n, sun)));
  gl_FragDepth = toDepth(disc.w + c * disc.z / S);
}`];

const LEAF_IN = `in vec3 pos, normal, move; in float amb, stamp;
#define OWN move.z
#define LOST (fract(move.x * 3.7) < leafLoss(OWN))
#define PHASE (move.x * 6.2832)
#define IDLE (move.z * 6.2832)
#define RISE (move.y * ${f(SWAY_MAX)})
`;
export const LEAF = [`${VERTEX}${LEAF_IN}
flat out vec2 base; flat out int bits; flat out vec2 light; flat out int hue;
const int STAMP[${STAMP_COUNT}] = int[](${stampBits});
void main() {
  if (LOST || dot(normal, F) < -0.25) { gl_Position = nowhere(); return; } // Rückseite der Krone
  float blow = gust(pos.xy), s = (blow * 0.2 + sin(time * 1.3 + IDLE) * 0.035) * wind * RISE;
  float flutter = sin(time * 5.0 + PHASE) * blow * wind;
  vec3 p = pos + vec3(WIND * s, 0.0);
  base = nearest(screen(p) - vec2(0.0, flutter * 0.6)) + vec2(-2.0, -1.0);
  bits = STAMP[int(stamp)];
  light = vec2(amb + flutter * 0.045, max(0.0, dot(normalize(normal), sun)));
  hue = leafRamp(OWN);
  if (fract(OWN * 7.31) < 0.3 && fract(move.x * 5.3) < year.x * 0.75) { hue = BLOSSOM; light.x += 0.12; } // Obstbäume
  gl_Position = clip(base + corner() * vec2(4.0, 3.0), dot(F, p));
}`, `${FRAGMENT}
flat in vec2 base; flat in int bits; flat in vec2 light; flat in int hue;
void main() {
  ivec2 q = ivec2(pixel() - base);
  int v = (bits >> ((q.y * 4 + q.x) * 2)) & 3;
  if (v == 0 || covers(fromDepth(gl_FragCoord.z))) discard;
  emit(hue, light.x + (v == 3 ? 0.07 : v == 1 ? -0.09 : 0.0), light.y);
}`];

export const BLADE = [`${VERTEX}
in vec2 pos; in vec4 look; in vec2 shade; in float drop, early;
flat out vec3 base; flat out vec3 form; flat out vec4 tint;
void main() {
  if (roomTop > 0.0 && all(greaterThan(pos, room.xy - 0.15)) && all(lessThan(pos, room.zw + 0.15))) { gl_Position = nowhere(); return; } // kein Gras in der Stube
  if (look.x < 0.5) { gl_Position = nowhere(); return; }
  vec3 p = vec3(pos, drop * -4.0);
  float h = look.x, bloom = look.z > 0.5 ? 1.0 : 0.0, kind = look.y, cold = max(year.z, year.w);
  bool sown = look.w > 0.5; // Feldfrüchte des Guts: wie weit sie sind, steht schon in der Höhe, look.w ist die Neigung
  if (sown) h = max(1.0, floor(h * (1.0 - 0.35 * year.w)));
  else if (bloom > 0.5 ? (early > 0.5 ? shade.y >= year.x : shade.y < max(year.y * 0.8, cold)) : shade.y < year.w * 0.8) { gl_Position = nowhere(); return; } // Blumen haben ihre Zeit, unter Schnee schaut wenig Gras heraus
  if (sown) { } else if (int(kind) == STRAW && drop == 0.0) { // Weizen: im Frühling grün und kurz, im Herbst geerntet
    h = max(1.0, floor(h * mix(1.0, 0.25, max(year.y, cold)) * mix(1.0, 0.55, year.x)));
    if (year.x > 0.4) kind = float(GRASS);
  } else if (bloom < 0.5) h = max(1.0, floor(h * (1.0 - 0.6 * year.w)));
  float s = gust(pos) * wind;
  float lean = S * dot(R.xy, WIND) / 23.0;
  float bow = lean * s * (bloom > 0.5 ? 4.0 : h * 0.85) + sin(time * 2.6 + shade.y * 6.2832) * 0.55 * min(1.0, wind * 1.5) + (sown ? (look.w - 128.0) / 8.0 : 0.0);
  base = vec3(floor(screen(p)), dot(F, p));
  form = vec3(h, bow, bloom); tint = vec4(kind, look.z, shade.x, 0.1 + (bloom > 0.5 ? 0.0 : 0.13 * s)); // Böen lassen die Spitzen aufleuchten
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
  gl_Position = (paint.z > 2.5 && paint.z < 3.5) || (paint.z > 3.5 && leafLoss(move.y / 6.2832) < 0.25) ? nowhere() : shadowClip(mix(nearest(uv - q), nearest(uv + q), corner()), ball.z);
}`, NOTHING];
export const SHADOW_LEAF = [`${VERTEX}${LEAF_IN}
void main() {
  if (LOST) { gl_Position = nowhere(); return; }
  vec3 p = pos + vec3(WIND * sway(pos.xy, RISE, IDLE), 0.0) + jolted(pos, IDLE);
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
float depthAt(ivec2 p) { return (0.5 - texelFetch(depthTex, tx(p), 0).r) * 400.0; }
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

export const COMPOSE = [SCREEN, `${HEAD}${READ}${LAND}
uniform sampler2D paletteTex, glowTex, shadeStill, shadeLive;
uniform vec2 flow; uniform float power, beam, wet, flash, dusk; uniform vec3 haze; uniform vec3 beamFrom, beamTo;
out vec4 color;
const int LENGTH[${LENGTHS.length}] = int[](${LENGTHS});
const float BAYER[16] = float[](${[0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => f((v + 0.5) / 16 - 0.5))});

float bayer(ivec2 p) { return BAYER[(p.y & 3) * 4 + (p.x & 3)]; }
int rampAt(ivec2 p) { return int(texelFetch(gTex, tx(p), 0).r * 255.0 + 0.5); }
vec3 shadeOf(int ramp, float level, bool warm) {
  int l = clamp(int(floor(level)), 0, LENGTH[ramp] - 1);
  return texelFetch(paletteTex, ivec2(l + (warm ? ${LEVELS} : 0), ramp), 0).rgb;
}
float cloud(vec2 p) {
  return 1.0 - 0.55 * smoothstep(0.58 - sky.x * 0.3, 0.66 - sky.x * 0.3, noise(p * 0.6 - travel * vec2(0.22, 0.11) + vec2(9.0, 21.0)));
}
/** Direktes Licht, das nach Schatten und Wolken übrig bleibt. */
float direct(vec3 w, float lit) {
  if (lit <= 0.0) return 0.0;
  vec2 q = w.xy - w.z * sun.xy / sun.z;
  ivec2 t = ivec2(floor(q * ${f(SHADOW_T)}) - shadeMid) + ${SHADOW_N / 2};
  if (all(greaterThanEqual(t, ivec2(0))) && all(lessThan(t, ivec2(${SHADOW_N})))) {
    float top = (0.5 - min(texelFetch(shadeStill, t, 0).r, texelFetch(shadeLive, t, 0).r)) * 32.0;
    if (top > w.z + 0.3) return lit * power * 0.12;
  }
  return lit * power * cloud(q);
}
/** Unter Wolken und in der Dämmerung kommt das Licht weich von überall. */
float sunlight(vec3 w, float lit) {
  float soft = power * mix(0.24 + 0.36 * lit, 0.45, dusk);
  return mix(direct(w, lit), soft, max(dusk, sky.x * 0.85));
}
/** Ringe von Regentropfen auf Wasser. */
float rings(vec2 w) {
  if (sky.y < 0.02 || year.w > 0.5) return 0.0;
  vec2 g = w * 2.6, cell = floor(g);
  float own = hash(int(cell.x), int(cell.y), 21), beat = time * 1.2 + own;
  int turn = int(floor(beat));
  if (hash(int(cell.x), int(cell.y), turn) > sky.y * 0.8) return 0.0;
  float t = fract(beat), d = length(g - cell - 0.35 - 0.3 * vec2(own, hash(int(cell.y), turn, 5)));
  return abs(d - t * 0.4) < 0.075 ? 1.0 - t : 0.0;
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
  float along = dot(w.xy, vec2(-flow.y, flow.x)) * 1.4;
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
  if (q.ramp == FALL) return waterfall(p, q.w, q.amb, q.light, q.glow > 0.24);
  return solid(p, q.ramp, q.amb, q.light, q.glow, q.c);
}
/** Fluss und See: amb ist der Abstand zum Ufer. */
vec3 river(ivec2 p, Point q) {
  float shore = q.amb, bright = q.light / (power * sun.z), drift = time * 0.5;
  float swell = noise(q.w.xy * 1.4 - flow * drift);
  float ripple = noise(q.w.xy * 4.2 - flow * drift * 3.0 + vec2(swell, 7.0));
  // Flach ist hell, tief ist dunkel; Böen rauen die Fläche auf
  float value = 0.56 - min(0.32, shore * 0.17) + (swell - 0.5) * 0.16 + (ripple - 0.5) * (0.2 + 0.25 * gust(q.w.xy));
  value = value * (0.62 + 0.38 * bright) + q.glow * 0.3;
  if (shore < 0.1 + 0.09 * sin(time * 1.4 + swell * 14.0)) value = 0.62 + 0.24 * bright; // Schaum am Ufer
  else if (bright > 0.6 && ripple > 0.73) value += 0.27; // Glitzern
  value += rings(q.w.xy) * 0.3;
  if (shore < year.w * (0.12 + 0.75 * noise(q.w.xy * 0.9 + 5.0))) return shadeOf(SNOW, (0.42 + 0.22 * bright + (swell - 0.5) * 0.3 + q.glow * 0.2) * 7.0 + bayer(p) * 0.5, q.glow > 0.24); // Eis am Ufer
  return shadeOf(WATER, value * 7.0 + bayer(p) * 0.5, q.glow > 0.24);
}
/** Spiegelung: der gespiegelte Sehstrahl läuft im Bild senkrecht nach oben und verliert dabei Tiefe. */
vec3 mirror(ivec2 p, Point q, vec3 own, float strength) {
  float ripple = noise(q.w.xy * 4.2 - flow * time * 1.5);
  int x = p.x + int(nearest((ripple - 0.5) * 5.0));
  if (x < 0 || x >= int(size.x)) return own;
  for (int k = 3; k < 120 && k <= p.y; k += 3) {
    ivec2 j = ivec2(x, p.y - k);
    float over = depthAt(j) - (q.c - 0.577 * float(k) / S);
    if (over <= 0.0 || over >= 1.8) continue;
    int ramp = rampAt(j);
    if (ramp != WATER && ramp != SEA) return mix(own, paint(j, read(j)), strength);
  }
  return own;
}
/** Meer: türkis über Sand, dunkel vor Klippen, Brandung läuft auf den Strand zu. */
vec3 sea(ivec2 p, Point q) {
  vec2 w = q.w.xy;
  vec4 l = land(w);
  float off = max(0.0, -l.z), bright = q.light / (power * sun.z);
  float swell = noise(w * 0.37 - WIND * time * 0.12), chop = noise(w * vec2(1.3, 1.1) + vec2(time * 0.22, swell * 2.0)), fine = noise(w * 3.4 - WIND * time * 0.5);
  float value = 0.66 - 0.44 * smoothstep(0.0, 1.0, off / mix(11.0, 3.5, l.w)) + (swell - 0.5) * 0.2 + (chop - 0.5) * 0.16 + (fine - 0.5) * (0.08 + 0.14 * gust(w) * wind);
  value = value * (0.6 + 0.4 * bright) + q.glow * 0.34;
  float foam = 0.56 + 0.34 * bright, storm = sky.w, reach = 4.5 + storm * 4.0;
  value += storm * ((swell - 0.5) * 0.3 + (chop - 0.5) * 0.22 - 0.05) + rings(w) * 0.22;
  if (l.w < 0.6 && off < reach) { // Wellenkämme, die zum Ufer hin breiter werden
    float crest = fract(off / 1.7 + time * 0.16 + swell * 0.9);
    if (crest < (0.16 + storm * 0.16) * (1.0 - off / reach) && chop > 0.36 - storm * 0.1) value = foam;
  }
  if (storm > 0.15 && off > 4.0) { // Seegang: Kämme laufen mit dem Wind, ihre Spitzen brechen weiß
    float patchy = noise(w * 0.62 + vec2(5.0, time * 0.1)), roll = fract(dot(w, WIND) * 0.24 - time * 0.26 + swell * 1.1 + patchy * 0.9);
    value += (0.5 - abs(roll - 0.5)) * 0.24 * storm;
    if (roll > 0.44 && roll < 0.44 + storm * 0.36 * (patchy - 0.5) && fine > 0.34) value = foam;
  }
  if (off < 0.1 + l.w * (0.12 + (0.5 + storm * 1.6) * chop * chop) + 0.07 * sin(time * 1.3 + swell * 16.0)) value = foam;
  else if (l.x < 0.5 && off < 1.8 && fine + chop > 0.75 + off * 0.3) value = foam; // Gischt unter dem Wasserfall
  else if (bright > 0.6 && fine > 0.8 && chop > 0.55) value += 0.2; // Glitzern
  vec3 own = shadeOf(SEA, value * 7.0 + bayer(p) * 0.5, false);
  return off > 9.0 || value == foam ? own : mirror(p, q, own, 0.28);
}
/** Strahl des Leuchtturms: ein Kegel im Bild, vor allem, was weiter hinten liegt. */
float beamAt(ivec2 p, float c) {
  vec2 a = vec2(p) + 0.5 - beamFrom.xy, b = beamTo.xy - beamFrom.xy;
  float t = dot(a, b) / dot(b, b);
  if (t < 0.0 || t > 1.0 || mix(beamFrom.z, beamTo.z, t) < c - 0.3) return 0.0;
  return (1.0 - t) * max(0.0, 1.0 - length(a - b * t) / (4.0 + 44.0 * t));
}
/** Fallender Regen in zwei Ebenen, an der Welt verankert, vom Wind schräg gestellt. */
float streaks(ivec2 p) {
  vec2 s = vec2(p) - floor(origin);
  float slant = clamp(dot(R.xy, WIND) * (0.1 + 0.45 * wind), -0.6, 0.6);
  for (int i = 0; i < 2; i++) {
    int col = int(floor(s.x - s.y * slant)) + i * 531;
    float own = hash(col, i, 7), y = s.y - time * (210.0 + 90.0 * float(i)) * (0.85 + 0.3 * own) + own * 500.0, cell = floor(y / 56.0);
    if (y - cell * 56.0 < 6.0 + 4.0 * float(i) && hash(col, int(cell), i) < sky.y * 0.17) return 0.26 + 0.14 * float(i);
  }
  return 0.0;
}
/** Schneeflocken in drei Ebenen, sie treiben mit dem Wind. */
float flakes(ivec2 p) {
  vec2 s = vec2(p) - floor(origin);
  for (int i = 0; i < 3; i++) {
    float k = float(i), size = 15.0 - 3.0 * k, row = s.y - time * (34.0 - 8.0 * k);
    float x = s.x - dot(R.xy, WIND) * travel * (9.0 - 2.0 * k) + sin(time * 0.8 + k * 2.0 + floor(row / size) * 1.7) * 3.0;
    vec2 cell = floor(vec2(x, row) / size), q = floor(vec2(x, row) - cell * size);
    float own = hash(int(cell.x), int(cell.y), 40 + i);
    if (own > sky.y * 0.75) continue;
    vec2 at = floor(vec2(hash(int(cell.x), int(cell.y), 50 + i), hash(int(cell.x), int(cell.y), 60 + i)) * (size - 3.0)), d = q - at;
    float wide = i == 0 ? 2.0 : 1.0;
    if (d.x >= 0.0 && d.y >= 0.0 && d.x < wide && d.y < wide) return 0.9 - 0.2 * k;
  }
  return 0.0;
}
/** Liegt die Stelle im betretenen Raum? Dort bleibt es trocken. */
bool indoors(vec3 w) { return roomTop > 0.0 && w.z < roomTop + 0.05 && all(greaterThan(w.xy, room.xy - 0.12)) && all(lessThan(w.xy, room.zw + 0.12)); }
/** Nebel, Regen und Wetterleuchten über dem fertigen Bild. */
void weather(ivec2 p, Point q) {
  if (indoors(q.w)) return;
  if (sky.z > 0.02) { // Nebel liegt tief und zieht in Schwaden
    float bank = noise(q.w.xy * 0.21 - WIND * time * 0.035) * 0.75 + noise(q.w.xy * 0.63 - WIND * time * 0.06 + 11.0) * 0.35;
    float dense = sky.z * clamp(1.05 - q.w.z * 0.24, 0.12, 1.3) * (0.12 + bank);
    dense = clamp(floor(dense * 7.0 + bayer(p) + 0.5) / 7.0, 0.0, 0.84);
    color.rgb = mix(color.rgb, haze + q.glow * vec3(0.4, 0.26, 0.08), dense);
  }
  if (sky.y > 0.02 && year.w > 0.5) color.rgb = mix(color.rgb, min(vec3(1.0), haze * 1.35), flakes(p));
  else if (sky.y > 0.02) {
    ivec3 cell = ivec3(floor(q.w * 7.0));
    if (q.lit > 0.2 && hash(cell.x + cell.z * 31, cell.y, int(time * 9.0)) < 0.012 * sky.y) color.rgb = mix(color.rgb, haze, 0.45); // Aufspritzen
    color.rgb = mix(color.rgb, haze * 1.1, streaks(p));
  }
  color.rgb += flash * vec3(0.16, 0.18, 0.25);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  Point q;
  q = read(p);
  bool level = q.lit > 0.0 && abs(q.lit - sun.z) < 0.006 && abs(q.w.z - 0.02) < 0.04;
  if (level && wet > 0.12 && (q.ramp == PATH || q.ramp == STONE) && !indoors(q.w)) { // nasse Wege: dunkler, in Senken Pfützen
    q.amb -= 0.07 * wet;
    if (noise(q.w.xy * 0.9 + 3.0) > 0.86 - 0.24 * wet) {
      Point pool = q;
      pool.amb = 0.5;
      color = vec4(mirror(p, pool, river(p, pool), 0.55), 1.0);
      weather(p, q);
      return;
    }
  }
  color = vec4(q.ramp == WATER ? mirror(p, q, river(p, q), 0.5) : q.ramp == SEA ? sea(p, q) : paint(p, q), 1.0);
  weather(p, q);
  if (beam > 0.5) color.rgb += vec3(0.42, 0.36, 0.2) * floor(beamAt(p, q.c) * 4.0 + bayer(p) + 0.5) * 0.25;
}`];
