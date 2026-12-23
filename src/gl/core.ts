/** Thin WebGL2 layer: cached programs, pooled render targets, one `draw` call.
 *  Convention everywhere: textures are premultiplied, uv (0,0) is the TOP-left. */

export interface Tex {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer | null;
  w: number;
  h: number;
  half: boolean;
}

export type UniformValue = number | boolean | number[] | Float32Array | Tex | null;
export type Uniforms = Record<string, UniformValue>;

interface Program {
  prog: WebGLProgram;
  locs: Map<string, { loc: WebGLUniformLocation; type: number; size: number }>;
}

const QUAD_VS = `#version 300 es
precision highp float;
in vec2 a; out vec2 v;
void main(){ v = a; gl_Position = vec4(a*2.-1., 0., 1.); }`;

export class Core {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  readonly maxTex: number;
  private progs = new Map<string, Program>();
  private pool = new Map<string, Tex[]>();
  private tri: WebGLVertexArrayObject;
  private grids = new Map<number, { vao: WebGLVertexArrayObject; n: number }>();
  private blank: Tex;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('webgl2-unavailable');
    this.gl = gl;
    this.canvas = canvas;
    gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('EXT_color_buffer_half_float');
    this.maxTex = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    this.tri = this.makeVao(new Float32Array([0, 0, 2, 0, 0, 2]));
    this.blank = this.alloc(1, 1, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }

  private makeVao(data: Float32Array) {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return vao;
  }

  private grid(n: number) {
    let g = this.grids.get(n);
    if (!g) {
      const d: number[] = [];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const a = x / n, b = y / n, c = (x + 1) / n, e = (y + 1) / n;
        d.push(a, b, c, b, a, e, a, e, c, b, c, e);
      }
      g = { vao: this.makeVao(new Float32Array(d)), n: d.length / 2 };
      this.grids.set(n, g);
    }
    return g;
  }

  private compile(fs: string, vs: string): Program {
    const key = vs === QUAD_VS ? fs : vs + fs;
    const hit = this.progs.get(key);
    if (hit) return hit;
    const gl = this.gl;
    const make = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const v = make(gl.VERTEX_SHADER, vs), f = make(gl.FRAGMENT_SHADER, fs);
    const prog = gl.createProgram();
    gl.attachShader(prog, v);
    gl.attachShader(prog, f);
    gl.bindAttribLocation(prog, 0, 'a');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getShaderInfoLog(f) || gl.getShaderInfoLog(v) || gl.getProgramInfoLog(prog);
      if (!gl.isContextLost()) throw new Error(`shader: ${log}`);
    }
    gl.deleteShader(v);
    gl.deleteShader(f);
    const locs: Program['locs'] = new Map();
    const n = (gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number) || 0;
    for (let i = 0; i < n; i++) {
      const u = gl.getActiveUniform(prog, i)!;
      const name = u.name.replace(/\[0\]$/, '');
      locs.set(name, { loc: gl.getUniformLocation(prog, u.name)!, type: u.type, size: u.size });
    }
    const p = { prog, locs };
    this.progs.set(key, p);
    return p;
  }

  private alloc(w: number, h: number, half: boolean): Tex {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, half ? gl.RGBA16F : gl.RGBA8, w, h);
    this.sampling(gl.LINEAR, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo, w, h, half };
  }

  private sampling(filter: number, wrap: number) {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  }

  /** Borrow a render target; give it back with `release`. */
  target(w: number, h: number, half = false): Tex {
    w = Math.max(1, Math.min(this.maxTex, Math.round(w)));
    h = Math.max(1, Math.min(this.maxTex, Math.round(h)));
    return this.pool.get(`${w}x${h}${half}`)?.pop() ?? this.alloc(w, h, half);
  }

  release(...list: (Tex | null | undefined)[]) {
    for (const t of list) {
      if (!t || !t.fbo) continue;
      const k = `${t.w}x${t.h}${t.half}`;
      const slot = this.pool.get(k) ?? [];
      if (slot.length >= 4) this.destroy(t);
      else { slot.push(t); this.pool.set(k, slot); }
    }
    let total = 0;
    for (const s of this.pool.values()) total += s.length;
    if (total > 48) {
      const first = this.pool.keys().next().value as string;
      this.pool.get(first)!.forEach((t) => this.destroy(t));
      this.pool.delete(first);
    }
  }

  destroy(t: Tex | null | undefined) {
    if (!t) return;
    if (t.fbo) this.gl.deleteFramebuffer(t.fbo);
    this.gl.deleteTexture(t.tex);
  }

  /** Upload an image / canvas / bitmap. */
  upload(src: TexImageSource, w: number, h: number, opts: { repeat?: boolean; mip?: boolean } = {}): Tex {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    if (opts.mip) gl.generateMipmap(gl.TEXTURE_2D);
    this.sampling(opts.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, opts.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return { tex, fbo: null, w, h, half: false };
  }

  /** Run a fragment shader into `out` (null = the screen). `mesh` swaps the fullscreen triangle for an n×n grid. */
  draw(fs: string, u: Uniforms, out: Tex | null, opts: { vs?: string; mesh?: number; blend?: boolean; clear?: boolean } = {}) {
    const gl = this.gl;
    const p = this.compile(fs, opts.vs ?? QUAD_VS);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fbo : null);
    gl.viewport(0, 0, out ? out.w : this.canvas.width, out ? out.h : this.canvas.height);
    if (opts.clear) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    if (opts.blend) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
    gl.useProgram(p.prog);
    let unit = 0;
    for (const [name, { loc, type, size }] of p.locs) {
      const val = u[name];
      if (type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, ((val as Tex | null | undefined) ?? this.blank).tex);
        gl.uniform1i(loc, unit++);
        continue;
      }
      if (val === undefined || val === null) continue;
      if (type === gl.FLOAT) { if (size > 1) gl.uniform1fv(loc, val as number[]); else gl.uniform1f(loc, Number(val)); }
      else if (type === gl.INT || type === gl.BOOL) gl.uniform1i(loc, Number(val));
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, val as number[]);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, val as number[]);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(loc, val as number[]);
    }
    if (opts.mesh) {
      const g = this.grid(opts.mesh);
      gl.bindVertexArray(g.vao);
      gl.drawArrays(gl.TRIANGLES, 0, g.n);
    } else {
      gl.bindVertexArray(this.tri);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindVertexArray(null);
  }

  /** Read a target back as straight-alpha pixels, top row first. */
  read(t: Tex): ImageData {
    const gl = this.gl;
    const px = new Uint8Array(t.w * t.h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.readPixels(0, 0, t.w, t.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const out = new Uint8ClampedArray(px.length);
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3];
      const k = a === 0 ? 0 : 255 / a;
      out[i] = px[i] * k; out[i + 1] = px[i + 1] * k; out[i + 2] = px[i + 2] * k; out[i + 3] = a;
    }
    return new ImageData(out, t.w, t.h);
  }
}

export function hex(c: string): number[] {
  const n = parseInt(c.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
