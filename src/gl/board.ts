import { FxRunner, type Layer, type Subject } from '../fx';
import { fontsReady, hasFont, loadFont } from '../fonts';
import { dropPic, loadPic, small } from '../state/assets';
import { DESKS, PAGE_H, PAGE_W, PAPERS, TONE, type Doc, type Item, type Page } from '../state/doc';
import { rowsFor, sag } from '../state/line';
import { Core, type Tex, type Uniforms } from './core';
import { COATS, makeSkin, type Skin } from './finish';
import { HEAD } from './glsl';
import { FAT, applyMaterial } from './materials';
import { BLIT, FADE, FLIP, ITEM, ITEM_VS, PANEL, RING, SHADOW, STRING, SURFACE } from './scene.glsl';
import { drawStock } from './stock';
import { layoutText, strokeMask, textMask } from './type';

const COPY = `${HEAD} uniform sampler2D uA,uM; uniform vec4 uCrop; uniform bool uHasM; void main(){ vec2 q=uCrop.xy+v*uCrop.zw; vec4 c=texture(uA,q); if(uHasM) c*=texture(uM,q).a; o=c; }`;

interface Spring { x: number; v: number }
const sp = (x: number): Spring => ({ x, v: 0 });
/** Semi-implicit spring; returns true while still moving. */
function step(s: Spring, to: number, k: number, c: number, dt: number, eps: number): boolean {
  s.v += ((to - s.x) * k - s.v * c) * dt; s.x += s.v * dt;
  if (Math.abs(to - s.x) < eps && Math.abs(s.v) < eps * 12) { s.x = to; s.v = 0; return false; }
  return true;
}

interface Live {
  base: Tex | null; baseKey: string; pending: string;
  skin: Skin | null; skinKey: string;
  x: Spring; y: Spring; rot: Spring; s: Spring; lift: Spring; vx: Spring; vy: Spring;
  seen: number; w: number; h: number;
}
export interface Cam { x: number; y: number; z: number }
export interface Hold { id: string; gx: number; gy: number }

/** Quantise render sizes to half-octaves so zooming doesn't rebuild on every frame. */
const bucket = (px: number) => Math.min(1500, Math.max(96, Math.round(2 ** (Math.ceil(Math.log2(px) * 2) / 2))));

export class Board {
  readonly core: Core;
  readonly fx: FxRunner;
  cam: Cam = { x: PAGE_W / 2, y: PAGE_H / 2, z: 1 };
  private camS = { x: sp(PAGE_W / 2), y: sp(PAGE_H / 2), z: sp(0.6) };
  private lamp = { x: sp(0), y: sp(0), on: sp(0) };
  private lampTo = { x: 0, y: 0, on: 0 };
  private darkS = sp(0);
  private panelS = sp(0);
  private live = new Map<string, Live>();
  private tex = new Map<string, Tex>();
  private texLoading = new Map<string, Promise<Tex>>();
  private ring: Tex | null = null; private peg: Tex | null = null; private fadeT = -1; private wantFade = false;
  /** Set while exporting: photos on the line are used at full size instead of their small copies. */
  full = false;
  /** Asked for when a layer needs to know where the subject is and nobody has worked it out yet. */
  onSubject: ((it: Item) => void) | null = null;
  private flipT = -1; private flipDir: 1 | -1 = 1; private flipOld: Tex | null = null; private flipBox = [0, 0, 0, 0]; private wantFlip: 0 | 1 | -1 = 0;
  private busy = false;
  private raf = 0; private last = 0; private frame = 0; private lost = false;
  dpr = 1;
  /** How much the desk picture must grow to cover the whole window around the page. */
  deskK = 1;
  doc: Doc | null = null;
  dark = false;
  hold: Hold | null = null;
  hover: string | null = null;
  preview: { ids: string[]; stack: Layer[] } | null = null;
  /** css px: where the tools paper starts (side panel) or, on phones, its top edge */
  panel = { at: 0, sheet: false };
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  onSettle: (() => void) | null = null;
  /** Called when frames keep arriving late; the owner lowers the resolution. */
  onSlow: (() => void) | null = null;
  private slow = 0;
  onFrame: ((cam: Cam) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.core = new Core(canvas);
    this.fx = new FxRunner(this.core);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => location.reload());   // the document is autosaved
  }

  async init() {
    const grab = async (src: string, repeat = false) => { const p = await loadPic(src); return this.core.upload(p.img, p.w, p.h, { repeat, mip: true }); };
    const [tooth, crumple, ring, peg] = await Promise.all([grab('/art/paper/fibre.webp', true), grab('/art/paper/crumple.webp', true), grab('/art/props/ring.webp'), grab('/art/props/peg.webp').catch(() => null), fontsReady()]);
    this.fx.tooth = tooth; this.fx.crumple = crumple; this.ring = ring; this.peg = peg;
    this.invalidate();
  }

  /* ---------- sources ---------- */
  texture(src: string): Promise<Tex> {
    let p = this.texLoading.get(src);
    if (!p) {
      p = loadPic(src).then((pic) => { const t = this.core.upload(pic.img, pic.w, pic.h, { mip: true }); this.tex.set(src, t); this.invalidate(); return t; });
      p.catch(() => this.texLoading.delete(src));
      this.texLoading.set(src, p);
    }
    return p;
  }
  /** Which copy of its photo an item draws from. Only things on the line know their natural size, and only they use small copies. */
  private pic(it: Item) { return it.src && it.nat && !this.full ? small(it.src) : it.src; }
  private subjectKey(it: Item, stack: Layer[]): string | null | undefined { return it.src && stack.some((l) => l.on && (l.where?.on === 4 || l.where?.on === 5)) ? it.mask ?? it.subject ?? null : undefined; }
  subject(it: Item, stack: Layer[]): Subject | null {
    const k = this.subjectKey(it, stack); if (k === undefined) return null; if (!k) { this.onSubject?.(it); return null; }
    const tex = this.tex.get(k); if (!tex) { void this.texture(k).catch(() => null); return null; } const c = it.crop ?? { x: 0, y: 0, w: 1, h: 1 }; return { tex, crop: [c.x, c.y, c.w, c.h] };
  }
  /** Forget a photo's pixels, on the GPU and off it. */
  drop(src: string) { const t = this.tex.get(src); if (t) this.core.destroy(t); this.tex.delete(src); this.texLoading.delete(src); dropPic(src); }
  private ready(it: Item, stack = it.stack): boolean {
    let ok = true;
    if (it.text && !hasFont(it.text.font)) { void loadFont(it.text.font).then(() => { this.onFont?.(it.text!.font); this.invalidate(); }); ok = false; }
    for (const s of [this.pic(it), it.mask, this.subjectKey(it, stack) || undefined]) if (s && !this.tex.has(s)) { void this.texture(s).catch(() => null); ok = false; }
    return ok;
  }
  /** A face has just arrived, so anything set in it has to be measured again. */
  onFont: ((id: string) => void) | null = null;
  async load(items: Item[]) { await Promise.all([fontsReady(), ...items.flatMap((i) => [...[this.pic(i), i.mask, this.subjectKey(i, i.stack) || undefined].filter(Boolean).map((s) => this.texture(s as string).catch(() => null)), ...(i.text ? [loadFont(i.text.font)] : [])])]); }

  /** The un-effected pixels of an item at `w`×`h`. Caller releases. */
  content(it: Item, w: number, h: number): Tex {
    const { core } = this, tooth = this.fx.tooth;
    if (it.kind === 'text' && it.text) {
      const l = layoutText(it.text), m = core.upload(textMask(l, w, h), w, h);
      const out = applyMaterial(core, m, it.text.mat, it.text.c1, it.text.c2, w / l.w, tooth, it.seed); core.destroy(m); return out;
    }
    if (it.kind === 'drawing' && it.drawing) {
      const g = it.drawing, m = core.upload(strokeMask(g.strokes, w, h, g.smooth), w, h);
      const fat = Math.max(...g.strokes.map((s) => s.w), 0.001) * w;
      const out = applyMaterial(core, m, g.mat, g.c1, g.c2, fat * 4.2, tooth, it.seed); core.destroy(m); return out;
    }
    if (it.stock) return drawStock(core, it.stock, w, h, it.w, it.h, it.kind === 'tape', tooth);
    const out = core.target(w, h), c = it.crop ?? { x: 0, y: 0, w: 1, h: 1 };
    const pk = this.pic(it), src = pk ? this.tex.get(pk) : null;
    if (src) core.draw(COPY, { uA: src, uM: it.mask ? this.tex.get(it.mask) ?? null : null, uHasM: !!it.mask, uCrop: [c.x, c.y, c.w, c.h] }, out);
    return out;
  }
  baseKey(it: Item, w: number, h: number) { return JSON.stringify([w, h, it.src, it.mask, it.crop, it.text, it.drawing, it.stock, it.stock ? [Math.round(it.w), Math.round(it.h)] : 0]); }

  /** content → effects → physical finish, for one item at a pixel size. */
  build(it: Item, stack: Layer[], px: number): Skin {
    const k = px / Math.max(it.w, it.h), w = Math.max(8, Math.round(it.w * k)), h = Math.max(8, Math.round(it.h * k));
    const base = this.content(it, w, h), out = this.fx.stack(stack, base, it.seed, this.subject(it, stack));
    const skin = makeSkin(this.core, out, it.finish, it.seed, this.fx.tooth);
    if (out !== base) this.core.release(out);
    this.core.release(base);
    return skin;
  }

  private refresh(it: Item, L: Live, budget: { n: number }) {
    const stack = this.preview?.ids.includes(it.id) ? this.preview.stack : it.stack;
    const px = bucket(Math.max(it.w, it.h) * this.camS.z.x);
    const k = px / Math.max(it.w, it.h), w = Math.max(8, Math.round(it.w * k)), h = Math.max(8, Math.round(it.h * k));
    const bk = this.baseKey(it, w, h), sk = `${bk}|${JSON.stringify([stack, it.finish, it.seed, this.subjectKey(it, stack)])}`;
    if (sk === L.skinKey) return;
    if (!this.ready(it, stack)) return;
    if (L.skin && budget.n <= 0) { this.invalidate(); return; }
    budget.n--;
    if (L.baseKey !== bk) { this.core.release(L.base); L.base = this.content(it, w, h); L.baseKey = bk; }
    const out = this.fx.stack(stack, L.base!, it.seed, this.subject(it, stack));
    const skin = makeSkin(this.core, out, it.finish, it.seed, this.fx.tooth);
    if (out !== L.base) this.core.release(out);
    if (L.skin) this.core.release(L.skin.skin, L.skin.form);
    else { L.s.x = 1.18; L.lift.x = 1; }                       // first time on the page: it gets slapped down
    L.skin = skin; L.skinKey = sk;
  }

  /* ---------- frame ---------- */
  invalidate() { if (!this.raf && !this.lost) this.raf = requestAnimationFrame(this.tick); }
  setLamp(x: number, y: number, on: number) { this.lampTo = { x: x * this.dpr, y: y * this.dpr, on }; if (this.lamp.on.x < 0.02) { this.lamp.x.x = this.lampTo.x; this.lamp.y.x = this.lampTo.y; } this.invalidate(); }
  jumpCam() { this.camS.x.x = this.cam.x; this.camS.y.x = this.cam.y; this.camS.z.x = this.cam.z; this.camS.x.v = this.camS.y.v = this.camS.z.v = 0; this.invalidate(); }
  jumpPanel() { this.panelS.x = this.panel.at; this.panelS.v = 0; this.invalidate(); }
  get view(): Cam { return { x: this.camS.x.x, y: this.camS.y.x, z: this.camS.z.x / this.dpr }; }
  startFlip(dir: 1 | -1) { if (!this.reduced) { this.wantFlip = dir; this.flipDir = dir; if (this.flipT < 0) this.snapshot(); } }

  startFade() { if (!this.reduced) { this.wantFade = true; if (this.flipT < 0) this.snapshot(); } }

  private snapshot() {
    // Keep what the page looks like right now; the document changes underneath it on the next line of the caller.
    if (!this.doc) return;
    this.core.release(this.flipOld);
    this.flipOld = this.core.target(this.core.canvas.width, this.core.canvas.height);
    this.paintPage(this.flipOld, this.doc.pages[this.doc.at], this.common(this.flipOld));
  }

  private common(out: Tex): Uniforms {
    const c = this.camS;
    return {
      uRes: [out.w, out.h], uCam: [c.x.x, c.y.x, c.z.x], uDpr: this.dpr, uDark: this.darkS.x, uLamp: [this.lamp.x.x, this.lamp.y.x], uLampOn: this.lamp.on.x,
      uLampR: Math.min(out.w, out.h) * 0.36, uTooth: this.fx.tooth, uCr: this.fx.crumple,
    };
  }

  private surface(out: Tex, page: Page, u: Uniforms, bare = false) {
    const d = this.doc!; const src = d.desk === 'meadow' ? '/textures/scene-meadow.jpg' : d.desk === 'collage' ? '/textures/paper-torn-collage.jpg' : d.desk === 'custom' ? d.deskSrc : undefined;
    let t: Tex | null = null; if (src) { t = this.tex.get(src) ?? null; if (!t) void this.texture(src).catch(() => null); }
    let k = DESKS.findIndex((x) => x.id === d.desk); if (src && !t) k = 4;
    this.core.draw(SURFACE, { ...u, uPage: [PAGE_W, PAGE_H], uDeskK: this.deskK, uDesk: k, uDeskTex: t, uDeskAspect: t ? t.w / t.h : 1, uTone: TONE[page.paper] ?? TONE.grid, uPaper: Math.max(0, PAPERS.findIndex((x) => x.id === page.paper)), uCrumple: page.crumple / 100, uSeed: page.id.charCodeAt(0) % 2, uBare: page.kind === 'line' ? 2 : bare ? 1 : 0 }, out);
    if (page.kind === 'line') this.core.draw(STRING, { ...u, uPage: [PAGE_W, PAGE_H], uRows: rowsFor(Math.max(1, page.items.length)) }, out, { blend: true });
  }

  private drawItem(out: Tex, it: Item, s: Skin, g: { x: number; y: number; rot: number; s: number; lift: number; vx: number; vy: number; gx: number; gy: number }, u: Uniforms, glow = 0) {
    const half = [(it.w * s.sx) / 2, (it.h * s.sy) / 2]; const off = s.oy * it.h;
    const cx = -Math.sin(g.rot) * off, cy = Math.cos(g.rot) * off;
    const coat = COATS.findIndex((q) => q.id === it.finish.coat);
    const q: Uniforms = { ...u, uPos: [g.x + cx, g.y + cy], uHalf: half, uGrab: [g.gx, g.gy], uVel: [g.vx, g.vy], uRot: g.rot, uRot2: g.rot, uScale: g.s, uLift: g.lift, uFlip: it.flip, uFlip2: it.flip, uCurl: it.kind === 'photo' ? 0.6 : 1, uForm: s.form, uSkin: s.skin, uAlpha: 1, uCoat: coat, uSize: [half[0] * 2, half[1] * 2], uGlow: glow, uUnit: 1, uThin: it.kind === 'tape' ? 0.45 : it.finish.cut === 'bare' && it.kind !== 'sticker' && !FAT.has(it.text?.mat ?? it.drawing?.mat ?? '') && it.kind !== 'photo' ? 0 : 1 };
    this.core.draw(SHADOW, { ...q, uShadow: 1 }, out, { vs: ITEM_VS, mesh: 14, blend: true });
    this.core.draw(ITEM, { ...q, uShadow: 0 }, out, { vs: ITEM_VS, mesh: 14, blend: true });
  }

  private rings(out: Tex, u: Uniforms) {
    if (!this.ring) return;
    for (let y = 56.5; y < PAGE_H - 24; y += 53) this.core.draw(RING, { ...u, uPos: [2, y], uHalf: [37, 9], uGrab: [0, 0], uVel: [0, 0], uRot: 0, uScale: 1, uLift: 0, uFlip: false, uCurl: 0, uShadow: 0, uSkin: this.ring, uAlpha: 1 }, out, { vs: ITEM_VS, mesh: 1, blend: true });
  }

  /** Clothes pegs, one or two to a photo, standing on the string. */
  private pegs(out: Tex, page: Page, u: Uniforms) {
    if (!this.peg) return; const n = page.items.length, rows = rowsFor(Math.max(1, n)), cols = Math.ceil(n / rows), k = Math.min(1, Math.max(0.42, PAGE_H / rows / 430));
    page.items.forEach((it, i) => {
      const L = this.live.get(it.id), s = L?.skin ?? null; if (!L || !s) return; const row = Math.floor(i / cols), hh = (it.h * s.sy) / 2, wide = it.w * s.sx > it.h * 1.15 && it.w > 260, held = this.hold?.id === it.id;
      for (const dx of it.mask ? [((it.peg ?? 0.5) - 0.5) * (it.flip ? -1 : 1)] : wide ? [-0.34, 0.34] : [0]) { const a = L.rot.x, lx = dx * it.w, ly = -hh + 14 * k, x = L.x.x + lx * Math.cos(a) - ly * Math.sin(a); const y = held ? L.y.x + lx * Math.sin(a) + ly * Math.cos(a) : Math.min(L.y.x + lx * Math.sin(a) + ly * Math.cos(a), sag(x, row, rows) + 16 * k);
        this.core.draw(RING, { ...u, uPos: [x, y], uHalf: [15 * k, 34 * k], uGrab: [0, 0], uVel: [0, 0], uRot: a + (((it.seed * 13 + (dx > 0 ? 5 : 0)) % 10) / 10 - 0.45) * 0.22, uScale: 1, uLift: 0, uFlip: false, uCurl: 0, uShadow: 0, uSkin: this.peg, uAlpha: 1 }, out, { vs: ITEM_VS, mesh: 1, blend: true }); }
    });
  }

  private paintPage(out: Tex, page: Page, u: Uniforms) {
    this.surface(out, page, u);
    for (const it of page.items) {
      const L = this.live.get(it.id); if (!L?.skin) continue;
      const h = this.hold?.id === it.id ? this.hold : null;
      const cr = Math.cos(-L.rot.x), sr = Math.sin(-L.rot.x); const vx = L.vx.x / 900, vy = L.vy.x / 900;
      this.drawItem(out, it, L.skin, { x: L.x.x, y: L.y.x, rot: L.rot.x, s: L.s.x, lift: Math.max(0, L.lift.x), vx: vx * cr - vy * sr, vy: vx * sr + vy * cr, gx: h?.gx ?? 0, gy: h?.gy ?? 0 }, u);
    }
    if (page.kind) this.pegs(out, page, u); else this.rings(out, u);
  }

  private tick = (now: number) => {
    this.raf = 0;
    const { core, doc } = this; if (!doc || this.lost || !this.fx.tooth) return;
    const dt = Math.min(0.034, (now - this.last) / 1000 || 0.016); if (this.busy && now - this.last > 25 && now - this.last < 400) { if (++this.slow > 14) { this.slow = 0; this.onSlow?.(); } } else this.slow = Math.max(0, this.slow - 0.5);
    this.last = now; this.frame++;
    const W = core.canvas.width, H = core.canvas.height; if (W < 2 || H < 2) return;
    let busy = false; const r = this.reduced;
    const go = (s: Spring, to: number, k: number, c: number, e: number) => { if (r) { s.x = to; s.v = 0; return; } if (step(s, to, k, c, dt / 2, e) && step(s, to, k, c, dt / 2, e)) busy = true; };
    go(this.camS.x, this.cam.x, 210, 29, 0.05); go(this.camS.y, this.cam.y, 210, 29, 0.05); go(this.camS.z, this.cam.z, 210, 29, 0.0005);
    go(this.lamp.x, this.lampTo.x, 420, 36, 0.3); go(this.lamp.y, this.lampTo.y, 420, 36, 0.3); go(this.lamp.on, this.lampTo.on, 60, 15, 0.004);
    go(this.darkS, this.dark ? 1 : 0, 46, 13, 0.003); this.darkS.x = Math.max(0, Math.min(1, this.darkS.x));
    go(this.panelS, this.panel.at, 190, 25, 0.3);

    const page = doc.pages[doc.at] ?? doc.pages[0]; const budget = { n: 3 }, line = page.kind === 'line';
    for (const it of page.items) {
      let L = this.live.get(it.id);
      if (!L) { L = { base: null, baseKey: '', pending: '', skin: null, skinKey: '', x: sp(it.x), y: sp(it.y), rot: sp(it.rot * Math.PI / 180), s: sp(1), lift: sp(0), vx: sp(0), vy: sp(0), seen: 0, w: it.w, h: it.h }; this.live.set(it.id, L); }
      L.seen = this.frame; this.refresh(it, L, budget);
      const held = this.hold?.id === it.id; const px = L.x.x, py = L.y.x;
      go(L.x, it.x, held ? 620 : 330, held ? 42 : 30, 0.04); go(L.y, it.y, held ? 620 : 330, held ? 42 : 30, 0.04);
      go(L.rot, (it.rot * Math.PI) / 180, 360, 27, 0.0005);
      go(L.lift, held ? 1 : (this.hover === it.id ? 0.16 : 0) + (line ? 0.22 : 0), held ? 260 : 330, held ? 20 : 24, 0.002);
      go(L.s, held ? 1.03 : 1, 380, 23, 0.0005);
      go(L.vx, held ? (L.x.x - px) / dt : 0, 150, 17, 1); go(L.vy, held ? (L.y.x - py) / dt : 0, 150, 17, 1);
    }
    if (this.frame % 40 === 0) for (const [id, L] of this.live) if (this.frame - L.seen > 240) { core.release(L.base, L.skin?.skin, L.skin?.form); this.live.delete(id); }

    const scene = core.target(W, H), u = this.common(scene);
    this.paintPage(scene, page, u);
    let shown = scene, extra: Tex | null = null;
    if (this.wantFlip) { this.flipT = 0; this.wantFlip = 0; }
    if (this.flipT >= 0 && this.flipOld) {
      this.flipT += dt / 0.95; busy = true; const c = this.camS, z = c.z.x;
      this.flipBox = [(0 - c.x.x) * z + W / 2, (0 - c.y.x) * z + H / 2, PAGE_W * z, PAGE_H * z];
      const e = Math.min(1, this.flipT), t = e < 0.5 ? 4 * e ** 3 : 1 - (-2 * e + 2) ** 3 / 2; const back = this.flipDir < 0;
      extra = core.target(W, H); const pk = page.paper;
      core.draw(FLIP, { uNew: back ? this.flipOld : scene, uOld: back ? scene : this.flipOld, uRes: [W, H], uBox: this.flipBox, uT: back ? 1 - t : t, uDark: this.darkS.x, uBack: (TONE[pk] ?? TONE.grid).map((v) => v * 0.955 + (pk === 'black' ? 0.035 : 0)) }, extra);
      shown = extra;
      this.rings(extra, u);
      if (this.flipT >= 1) { this.flipT = -1; core.release(this.flipOld); this.flipOld = null; }
    }
    if (this.wantFade) { this.fadeT = 0; this.wantFade = false; }
    if (this.fadeT >= 0 && this.flipOld && this.flipT < 0) {
      this.fadeT += dt / 0.42; busy = true; const f = core.target(W, H); core.draw(FADE, { uA: this.flipOld, uB: shown, uT: 1 - (1 - Math.min(1, this.fadeT)) ** 2 }, f); core.release(extra); extra = f; shown = f;
      if (this.fadeT >= 1) { this.fadeT = -1; core.release(this.flipOld); this.flipOld = null; }
    }
    const at = this.panelS.x * this.dpr;
    if (this.panel.sheet ? at < H + 60 * this.dpr : at < W + 60 * this.dpr) core.draw(PANEL, { ...u, uP: this.panel.sheet ? [0, at, W, H] : [at, 0, W, H], uSheet: this.panel.sheet }, shown, { blend: true });
    core.draw(BLIT, { uA: shown, uRes: [W, H], uDark: this.darkS.x }, null);
    core.release(scene, extra);
    this.onFrame?.(this.view);
    this.busy = busy; if (busy) this.invalidate(); else this.onSettle?.();
  };

  /* ---------- queries ---------- */
  /** Topmost item whose visible pixels are under a page-space point. */
  hit(x: number, y: number): Item | null {
    const items = this.doc?.pages[this.doc.at]?.items ?? [];
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i], L = this.live.get(it.id), s = L?.skin; if (!s) continue;
      const a = (-it.rot * Math.PI) / 180, dx = x - it.x, dy = y - it.y; let lx = dx * Math.cos(a) - dy * Math.sin(a); const ly = dx * Math.sin(a) + dy * Math.cos(a) - s.oy * it.h;
      if (it.flip) lx = -lx;
      const u = lx / (it.w * s.sx) + 0.5, v = ly / (it.h * s.sy) + 0.5; if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
      const mx = Math.floor(u * s.mw), my = Math.floor(v * s.mh); let m = 0; const rr = it.kind === 'text' || it.kind === 'drawing' ? 2 : 1;
      for (let p = -rr; p <= rr; p++) for (let q = -rr; q <= rr; q++) m = Math.max(m, s.mask[Math.min(s.mh - 1, Math.max(0, my + p)) * s.mw + Math.min(s.mw - 1, Math.max(0, mx + q))]);
      if (m > 40) return it;
    }
    return null;
  }
  /** Where an item is on screen this frame (page units), spring included. */
  pose(id: string) { const L = this.live.get(id); return L ? { x: L.x.x, y: L.y.x, rot: L.rot.x, s: L.s.x } : null; }
  skinOf(id: string) { return this.live.get(id)?.skin ?? null; }

  /* ---------- offline renders ---------- */
  /** One item on its own, transparent around it, lit but level. */
  flat(it: Item, px: number, opts: { stack?: Layer[]; shadow?: boolean } = {}): Tex {
    const s = this.build(it, opts.stack ?? it.stack, px);
    const out = this.core.target(s.skin.w, s.skin.h), z = s.skin.w / (it.w * s.sx);
    const u: Uniforms = { ...this.common(out), uRes: [out.w, out.h], uCam: [0, s.oy * it.h, z], uDpr: 1, uDark: 0, uLampOn: 0 };
    this.core.draw(COPY, { uA: null, uCrop: [0, 0, 1, 1], uHasM: false }, out);
    this.drawItem(out, { ...it, flip: false, kind: opts.shadow === false ? 'drawing' : it.kind }, s, { x: 0, y: 0, rot: 0, s: 1, lift: 0, vx: 0, vy: 0, gx: 0, gy: 0 }, u);
    this.core.release(s.skin, s.form);
    return out;
  }
  /** A little sample of a paper or a desk for the pickers. */
  swatch(page: Page, desk: Doc['desk'], deskSrc: string | undefined, kind: 'paper' | 'desk', w: number, h: number): Tex {
    const save = { d: this.doc, c: [this.camS.x.x, this.camS.y.x, this.camS.z.x], k: this.darkS.x };
    this.doc = { pages: [page], at: 0, desk, deskSrc }; this.darkS.x = 0;
    const wide = ['newsprint', 'planner', 'storyboard', 'starmap', 'blueprint', 'ledger', 'aged', 'music'].includes(page.paper), pic = desk === 'meadow' || desk === 'collage' || desk === 'custom' || desk === 'gingham';
    const cam = kind === 'paper' ? (wide ? [460, 330, 0.19] : [250, 190, 0.42]) : [desk === 'meadow' ? 520 : 0, desk === 'meadow' ? -190 : 0, desk === 'meadow' ? 0.13 : pic ? 0.11 : 0.24];
    this.camS.x.x = cam[0]; this.camS.y.x = cam[1]; this.camS.z.x = (cam[2] * w) / 150;
    const out = this.core.target(w, h); this.surface(out, page, { ...this.common(out), uDpr: 1, uLampOn: 0, uPage: [0, 0] });
    if (kind === 'desk') this.core.draw(SURFACE, { ...this.common(out), uDpr: 1, uLampOn: 0, uPage: [1, 1], uTone: TONE.plain, uDesk: DESKS.findIndex((d) => d.id === desk && !(d.id === 'custom' && !deskSrc)) , uDeskTex: this.tex.get(desk === 'meadow' ? '/textures/scene-meadow.jpg' : desk === 'collage' ? '/textures/paper-torn-collage.jpg' : deskSrc ?? '') ?? null, uDeskAspect: 1.5, uPaper: 3, uCrumple: 0, uSeed: 0, uBare: 2 }, out);
    this.doc = save.d; [this.camS.x.x, this.camS.y.x, this.camS.z.x] = save.c; this.darkS.x = save.k;
    return out;
  }
  /** Paint a page at any size. `cam.z` is output px per page unit. */
  renderPage(page: Page, w: number, h: number, cam: Cam, opts: { dark?: boolean; bare?: boolean; lamp?: [number, number] } = {}): Tex {
    const save = { c: [this.camS.x.x, this.camS.y.x, this.camS.z.x], d: this.darkS.x, k: this.deskK };
    this.deskK = Math.max(w / cam.z / 2400, h / cam.z / 1680, 1); this.camS.x.x = cam.x; this.camS.y.x = cam.y; this.camS.z.x = cam.z; this.darkS.x = opts.dark ? 1 : 0;
    const out = this.core.target(w, h), u = { ...this.common(out), uDpr: 1, uLamp: opts.lamp ?? [w * 0.4, h * 0.35], uLampOn: opts.dark || opts.lamp ? 1 : 0, uLampR: Math.min(w, h) * 0.45 };
    this.surface(out, page, u);
    for (const it of page.items) {
      if (!this.ready(it)) continue;
      const s = this.build(it, it.stack, Math.min(this.core.maxTex * 0.7, 4096, Math.max(64, Math.max(it.w, it.h) * cam.z)));
      this.drawItem(out, it, s, { x: it.x, y: it.y, rot: (it.rot * Math.PI) / 180, s: 1, lift: 0, vx: 0, vy: 0, gx: 0, gy: 0 }, u);
      this.core.release(s.skin, s.form);
    }
    if (!opts.bare) this.rings(out, u);
    this.camS.x.x = save.c[0]; this.camS.y.x = save.c[1]; this.camS.z.x = save.c[2]; this.darkS.x = save.d; this.deskK = save.k;
    return out;
  }
}
