// Zeichnet die Welt mit WebGL 2.
import { Camera } from './camera.js';
import { Stream } from './stream.js';
import { ATLAS_W, LAYOUT, PLAIN } from './scene.js';
import { LEVELS } from './palette.js';
import { twilight } from './env.js';
import { NOISE_N, noiseData } from './noise.js';
import * as SHADERS from './shaders.js';

const TYPES = { f32: ['FLOAT', false], u8: ['UNSIGNED_BYTE', false], i8: ['BYTE', false], u8n: ['UNSIGNED_BYTE', true], i8n: ['BYTE', true] };
const LIVE = ['dot', 'ball', 'cast', 'lamp', 'quad']; // werden in jedem Bild neu gefüllt
const SPARE = 1 << 17; // Platz am Ende der Puffer für einen Raum, der sich ändert
const SHADE_REACH = SHADERS.SHADOW_N / SHADERS.SHADOW_T / 2; // so weit reicht die Schattenkarte um ihre Mitte, in Kacheln

export class Gpu extends Camera {
  live = Object.fromEntries(LIVE.map((name) => [name, new Stream(LAYOUT[name])]));

  constructor(canvas) {
    super();
    this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (this.gl) this.setup();
  }

  /** Alles, was nur einmal je Grafikkontext nötig ist. */
  setup() {
    const { gl } = this;
    this.programs = {};
    // Erst alle Übersetzungen anstoßen, dann prüfen: so arbeitet der Treiber parallel
    const jobs = Object.entries(SHADERS).filter(([, v]) => Array.isArray(v)).map(([name, [vs, fs]]) => {
      const program = gl.createProgram();
      const parts = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, source]) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
        return shader;
      });
      gl.linkProgram(program);
      return { name, program, parts };
    });
    for (const { name, program, parts } of jobs) {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
        throw new Error(`Shader ${name}: ${parts.map((s) => gl.getShaderInfoLog(s)).join('\n')}${gl.getProgramInfoLog(program)}`);
      }
      const uniforms = {}, attributes = {};
      for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
        const { name: u, type } = gl.getActiveUniform(program, i);
        uniforms[u] = { at: gl.getUniformLocation(program, u), type };
      }
      for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES); i++) {
        const a = gl.getActiveAttrib(program, i).name;
        if (!a.startsWith('gl_')) attributes[a] = gl.getAttribLocation(program, a);
      }
      this.programs[name] = { program, uniforms, attributes };
    }
    gl.bindVertexArray(gl.createVertexArray());
    this.textures = {};
    this.buffers = Object.fromEntries(Object.keys(LAYOUT).flatMap((n) => [[n, gl.createBuffer()], [`${n}Live`, gl.createBuffer()], [`${n}Bed`, gl.createBuffer()]]));
    this.texture('noiseTex', NOISE_N, NOISE_N, 'R8', 'RED', 'UNSIGNED_BYTE', noiseData());
    this.shadeStill = this.target({ depth: 'shadeStill' }, SHADERS.SHADOW_N, SHADERS.SHADOW_N);
    this.shadeLive = this.target({ depth: 'shadeLive' }, SHADERS.SHADOW_N, SHADERS.SHADOW_N);
    this.staleShade = true;
  }

  texture(name, w, h, internal, format, type, data = null) {
    const { gl } = this;
    const t = (this.textures[name] ??= gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl[internal], w, h, 0, gl[format], gl[type], data);
    for (const k of ['MIN', 'MAG']) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}_FILTER`], gl.NEAREST);
    for (const k of ['S', 'T']) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_WRAP_${k}`], gl.CLAMP_TO_EDGE);
    return t;
  }

  /** Zeichenziel aus Farb- und/oder Tiefentextur. */
  target({ color, internal, format, depth }, w, h, old) {
    const { gl } = this, frame = old ?? gl.createFramebuffer();
    if (color) this.texture(color, w, h, internal, format, 'UNSIGNED_BYTE');
    if (depth) this.texture(depth, w, h, 'DEPTH_COMPONENT24', 'DEPTH_COMPONENT', 'UNSIGNED_INT');
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    if (color) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.textures[color], 0);
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.textures[depth], 0);
    return frame;
  }

  resize(w, h) {
    this.w = w; this.h = h;
    this.gFrame = this.target({ color: 'gTex', internal: 'RGBA8', format: 'RGBA', depth: 'depthTex' }, w, h, this.gFrame);
    this.glowFrame = this.target({ color: 'glowTex', internal: 'R8', format: 'RED' }, w, h, this.glowFrame);
  }

  /** Farben und Sonnenstand für eine Uhrzeit. */
  relight(colors, sun, hour) {
    this.setSun(sun);
    this.colors = colors; this.hour = hour;
    this.texture('paletteTex', LEVELS * 2, colors.rows, 'RGBA8', 'RGBA', 'UNSIGNED_BYTE', colors.pixels);
    this.staleShade = true;
  }

  /** Lädt eine gebaute Welt in den Grafikspeicher. */
  load(scene, land) {
    const { gl } = this;
    this.groups = scene.groups;
    for (const name of ['quad', 'ball', 'leaf', 'blade']) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[name]);
      const { data } = scene[name];
      gl.bufferData(gl.ARRAY_BUFFER, data.byteLength + SPARE, gl.STATIC_DRAW);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    }
    this.beds = scene.beds;
    if (this.beds) for (const name of ['quad', 'blade']) { gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[`${name}Bed`]); gl.bufferData(gl.ARRAY_BUFFER, this.beds[name].data, gl.DYNAMIC_DRAW); }
    this.texture('atlasTex', ATLAS_W, scene.atlas.height, 'RGBA8', 'RGBA', 'UNSIGNED_BYTE', scene.atlas.data);
    this.loaded = { height: scene.atlas.height, ...Object.fromEntries(['quad', 'ball'].map((name) => [name, scene[name].data.byteLength + SPARE])) };
    this.texture('landTex', land.grid.n, land.grid.n, 'RGBA32F', 'RGBA', 'FLOAT', land.grid.data);
    this.landOff = land.grid.off;
    this.flow = land.flow;
    this.staleShade = true; this.room = null;
  }

  /** Lädt geänderte Zellen der Felder nach: je Zelle ein Boden und slots Halme, immer an derselben Stelle. */
  sow(beds, cells, slots) {
    const { gl } = this;
    for (const [name, per] of [['quad', 1], ['blade', slots]]) {
      const { stride, bytes, data } = beds[name], size = stride * per;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[`${name}Bed`]);
      if (cells.size > 80) gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); // viele auf einmal: alles in einem Rutsch
      else for (const i of cells) gl.bufferSubData(gl.ARRAY_BUFFER, i * size, bytes.subarray(i * size, (i + 1) * size));
    }
  }

  /** Lädt nur den Raum nach, den scene.refit() gerade erneuert hat. */
  refit(scene, land) {
    const { gl } = this, { atlas, base } = scene, { room } = this;
    if (atlas.height > this.loaded.height || ['quad', 'ball'].some((name) => scene[name].data.byteLength > this.loaded[name])) { this.load(scene, land); this.room = room; return; }
    for (const name of ['quad', 'ball']) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[name]);
      const from = base.counts[name] * scene[name].stride;
      gl.bufferSubData(gl.ARRAY_BUFFER, from, scene[name].data.subarray(from));
    }
    if (atlas.used > base.y) {
      gl.bindTexture(gl.TEXTURE_2D, this.textures.atlasTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, base.y, ATLAS_W, atlas.used - base.y, gl.RGBA, gl.UNSIGNED_BYTE, atlas.data.subarray(base.y * ATLAS_W * 4, atlas.used * ATLAS_W * 4));
    }
    this.staleShade = true;
  }

  // --- Von Objekten in live(g, env) und shadow(g, env) benutzt ---------------------

  /** Ein Bildpixel mit Tiefe. */
  put(x, y, depth, ramp, amb, lit) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.live.dot.push(x, y, depth, ramp, amb, lit);
  }
  ball(x, y, z, r, ramp, amb) { this.live.ball.push(x, y, z, r, ramp, amb, PLAIN, 0, 0); }
  /** Punkt mit Radius r, der einen Schatten wirft. */
  cast(x, y, z, r) { this.live.cast.push(x, y, z, r); }
  lamp({ p, n, r }) { this.live.lamp.push(...p, n[0], n[1], r); }

  /** Bewegte Fläche; rect kommt aus image() beim Bau der Welt. */
  quad(o, e1, e2, n, rect) { this.live.quad.push(...o, ...e1, ...e2, ...n, ...rect); }
  /** Lichtstrahl von Punkt a nach b, einer pro Bild. */
  shine(a, b) { this.beam = [a, b].map((p) => { this.project(...p); return [this.px, this.py, this.pc]; }); }

  /** Zeigt einen Innenraum statt seines Hauses, null zeigt wieder alles von außen. */
  enter(room) { if (room !== this.room) { this.room = room; this.staleShade = true; } }
  /** Felder, bei betretenem Haus ohne dessen Hülle und mit dem Raum. */
  shown(groups) {
    if (!this.room) return groups;
    const { shell, inner } = this.room;
    return [...groups.flatMap((f) => (f.start.quad <= shell.start.quad && f.end.quad >= shell.end.quad ? [{ start: f.start, end: shell.start }, { start: shell.end, end: f.end }] : [f])), inner];
  }

  /** Rückt die Schattenkarte nach, sobald der Bildausschnitt ihrem Rand nahe kommt. */
  follow() {
    const { w, h } = this, mid = this.ground(w / 2 - this.cx, h / 2 - this.cy), slack = Math.max(4, SHADE_REACH - 8 - (w / 2 + h) / this.S * Math.SQRT1_2);
    if (this.shade && mid.every((v, i) => Math.abs(v - this.shade[i]) < slack)) return;
    this.shade = mid.map(Math.round);
    this.staleShade = true;
  }
  /** Felder, deren Schatten auf die Karte fallen können. */
  shading() {
    return this.shown(this.groups.filter((f) => [f.x, f.y].every((v, i) => {
      const end = v - this.sun[i] / this.sun[2] * f.h, c = this.shade[i];
      return Math.min(v, end) - f.r < c + SHADE_REACH && Math.max(v, end) + f.r > c - SHADE_REACH;
    })));
  }

  begin() { this.beam = null; for (const name of LIVE) this.live[name].clear(); }

  // --- Zeichnen ----------------------------------------------------------------------

  use(name) {
    const { gl } = this, p = (this.current = this.programs[name]);
    gl.useProgram(p.program);
    let unit = 0;
    for (const [u, { at, type }] of Object.entries(p.uniforms)) {
      const v = this.values[u];
      if (type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, this.textures[u]);
        gl.uniform1i(at, unit++);
      } else if (type === gl.FLOAT) gl.uniform1f(at, v);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, v);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(at, v);
      else gl.uniform3fv(at, v);
    }
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Zeichnet count Rechtecke ab dem Eintrag first eines Puffers. */
  draw(buffer, kind, first, count) {
    if (!count) return;
    const { gl } = this, { attributes } = this.current, layout = (this.layouts ??= {})[kind] ??= new Stream(LAYOUT[kind]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[buffer]);
    const used = new Set();
    for (const { name, count: n, type, offset } of layout.fields) {
      const at = attributes[name];
      if (at === undefined) continue;
      used.add(at);
      const [glType, normalized] = TYPES[type];
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, n, gl[glType], normalized, layout.stride, first * layout.stride + offset);
      gl.vertexAttribDivisor(at, 1);
    }
    for (const at of this.enabled ?? []) if (!used.has(at)) gl.disableVertexAttribArray(at);
    this.enabled = used;
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }

  /** Zeichnet eine Sorte für alle angegebenen Felder, benachbarte in einem Rutsch. */
  drawGroups(program, kind, groups) {
    this.use(program);
    let first = 0, end = 0;
    for (const { start, end: stop } of groups) {
      if (start[kind] !== end) { this.draw(kind, kind, first, end - first); first = start[kind]; }
      end = stop[kind];
    }
    this.draw(kind, kind, first, end - first);
  }

  /** Lässt einen Shader über das ganze Bild laufen. */
  fill(program) {
    const { gl } = this;
    this.use(program);
    for (const at of this.enabled ?? []) gl.disableVertexAttribArray(at);
    this.enabled = null;
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  drawLive(program, kind) {
    const stream = this.live[kind];
    if (!stream.count) return;
    this.use(program);
    this.draw(`${kind}Live`, kind, 0, stream.count);
  }

  render({ time, travel, wind, sky, calm, season, jolt }) {
    const { gl, w, h } = this;
    this.follow();
    this.values = {
      shadeMid: this.shade.map((v) => v * SHADERS.SHADOW_T),
      R: this.R, U: this.U, F: this.F, sun: this.sun, origin: [this.cx, this.cy], size: [w, h], time, travel, wind, jolt: jolt?.at ?? [0, 0, 0, 0], joltWay: jolt?.way ?? [0, 0],
      hour: this.hour, landOff: this.landOff, flow: this.flow, power: this.colors.sun,
      sky: [sky.cover, calm ? 0 : sky.rain, sky.fog, sky.storm], year: [season.bloom, season.turn, season.bare, season.snow], wet: sky.wet, flash: sky.flash, haze: this.colors.haze, dusk: twilight(this.hour),
      room: this.room?.area ?? [0, 0, 0, 0], roomTop: this.room?.high ?? 0,
      beam: this.beam ? 1 : 0, beamFrom: this.beam?.[0] ?? [0, 0, 0], beamTo: this.beam?.[1] ?? [0, 0, 0],
    };
    for (const name of LIVE) {
      if (!this.live[name].count) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[`${name}Live`]);
      gl.bufferData(gl.ARRAY_BUFFER, this.live[name].data, gl.DYNAMIC_DRAW);
    }
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.clearDepth(1);

    // 1. Schatten: Festes nur bei neuem Sonnenstand, Laub und Figuren in jedem Bild
    gl.viewport(0, 0, SHADERS.SHADOW_N, SHADERS.SHADOW_N);
    if (this.staleShade) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadeStill);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const near = this.shading();
      this.drawGroups('SHADOW_QUAD', 'quad', near);
      this.drawGroups('SHADOW_BALL', 'ball', near);
      this.staleShade = false;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadeLive);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.drawGroups('SHADOW_LEAF', 'leaf', this.groups.filter((f) => this.sees(f, true)));
    this.drawLive('SHADOW_CAST', 'cast');
    this.drawLive('SHADOW_QUAD', 'quad');

    // 2. G-Buffer
    gl.viewport(0, 0, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.gFrame);
    gl.clearColor(1, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const seen = this.shown(this.groups.filter((f) => this.sees(f)));
    this.drawGroups('QUAD', 'quad', seen);
    const beds = this.beds?.groups.filter((f) => this.sees(f)) ?? [];
    for (const { start, end } of beds) this.draw('quadBed', 'quad', start.quad, end.quad - start.quad);
    this.drawGroups('BALL', 'ball', seen);
    this.drawGroups('LEAF', 'leaf', seen);
    this.fill('GROUND');
    this.drawGroups('BLADE', 'blade', seen);
    for (const { start, end } of beds) this.draw('bladeBed', 'blade', start.blade, end.blade - start.blade);
    this.drawLive('QUAD', 'quad');
    this.drawLive('BALL', 'ball');
    this.drawLive('DOT', 'dot');

    // 3. Lampenschein, der hellste gewinnt
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.glowFrame);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX);
    this.drawLive('LAMP', 'lamp');
    gl.disable(gl.BLEND);

    // 4. Farbe
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fill('COMPOSE');
  }
}
