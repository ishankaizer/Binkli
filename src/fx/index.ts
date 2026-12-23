import type { Core, Tex, Uniforms } from '../gl/core';
import { hex } from '../gl/core';
import { HEAD, KIT, NOISE } from '../gl/glsl';
import { CRAFT } from './craft';
import { PRINT } from './print';
import { ABOUT } from './about';
import { BLUR, GRADMAP } from './blur';
import { rampCanvas } from './ramp';
import { BEND, COLOUR, DEVELOP, GLITCH, LIGHT, WEAR } from './rest';
import type { Effect, GroupId, Params } from './types';
import { ODD, SIGNAL, SPACE, TEXT } from './wild';

export * from './types';

/** Every effect that can run, retired ones included. First definition of an id wins. */
const ALL: Effect[] = [GRADMAP, ...DEVELOP, ...BLUR, ...COLOUR, ...PRINT, ...ODD, ...CRAFT, ...TEXT, ...LIGHT, ...SIGNAL, ...BEND, ...SPACE, ...GLITCH, ...WEAR].filter((e, i, l) => l.findIndex((x) => x.id === e.id) === i)
  .map((e) => { const a = ABOUT[e.id]; return a ? { ...e, name: a[0], group: a[1], what: a[2], tags: `${e.tags ?? ''} ${a[3] ?? ''}`, also: a[4] } : { ...e, hidden: true }; });
export const FX = new Map(ALL.map((e) => [e.id, e]));
/** The ones on offer, in the order the descriptions list them. */
export const EFFECTS: Effect[] = Object.keys(ABOUT).map((id) => FX.get(id)).filter((e): e is Effect => !!e);
export const GROUPS: { id: GroupId; name: string }[] = [
  { id: 'basics', name: 'basics' }, { id: 'blur', name: 'blur' }, { id: 'colour', name: 'colour' }, { id: 'print', name: 'print' }, { id: 'craft', name: 'handmade' }, { id: 'text', name: 'text' },
  { id: 'glitch', name: 'screen & glitch' }, { id: 'bend', name: 'bend' }, { id: 'light', name: 'light' }, { id: 'wear', name: 'worn' },
];
/** Words people type that don't appear in our names. */
const SAME: [RegExp, string][] = [[/^bokeh/, 'lens'], [/^(defocus|depth)/, 'lens blur'], [/^gradient ?map/, 'gradient map'], [/^(b&w|bw|grey|gray)/, 'black & white'], [/^noise/, 'grain'], [/^chromatic|^aberration/, 'rgb split'], [/^saturat|^vibran/, 'hue'], [/^bright|^exposure|^warm|^temperature|^fade/, 'light & contrast'], [/^lego/, 'bricks'], [/^matrix/, 'code rain'], [/^filter/, 'soft'], [/^3d/, '3d']];
export function findEffects(q: string): Effect[] {
  const s = q.trim().toLowerCase(); if (!s) return EFFECTS; const alt = SAME.find(([r]) => r.test(s))?.[1], w = s.split(/\s+/);
  const score = (e: Effect) => { const n = e.name.toLowerCase(), all = `${n} ${e.group} ${e.what ?? ''} ${e.tags ?? ''}`.toLowerCase(); if (n === s) return 100; if (n.startsWith(s)) return 90; if (alt && n.includes(alt)) return 80; if (n.split(/[\s-]+/).some((x) => x.startsWith(s))) return 70; if (w.every((x) => n.includes(x))) return 60; if (w.every((x) => all.split(/[^a-z0-9&]+/).some((y) => y.startsWith(x)))) return 40; return s.length > 3 && w.every((x) => all.includes(x)) ? 20 : 0; };
  return EFFECTS.map((e) => ({ e, k: score(e) })).filter((x) => x.k > 0).sort((a, b) => b.k - a.k).map((x) => x.e);
}

export const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'soft light', 'difference', 'colour', 'light only', 'add'] as const;

/** Which part of the picture a layer touches. */
export const PLACES = ['everywhere', 'a spot', 'a band', 'one side', 'the subject', 'the background', 'bright parts', 'dark parts'] as const;
export interface Where { on: number; x: number; y: number; size: number; soft: number; angle: number; inv: boolean }
export const somewhere = (on: number): Where => ({ on, x: 50, y: 50, size: 45, soft: 60, angle: 0, inv: false });
export interface Layer { id: string; fx: string; on: boolean; mix: number; blend: number; params: Params; where?: Where }
export interface Subject { tex: Tex; crop: number[] }

export const defaults = (e: Effect): Params => Object.fromEntries(Object.entries(e.params).map(([k, d]) => [k, d.def]));
export const newLayer = (fxId: string, params: Params = {}, more: Partial<Layer> = {}): Layer =>
  ({ id: crypto.randomUUID(), fx: fxId, on: true, mix: 100, blend: 0, params: { ...defaults(FX.get(fxId)!), ...params }, ...more });

const sources = new Map<string, string>();
function source(e: Effect, i: number): string {
  const key = `${e.id}/${i}`;
  let s = sources.get(key);
  if (!s) {
    const decl = Object.entries(e.params).filter(([, d]) => d.t !== 'words').map(([k, d]) => `uniform ${d.t === 'ink' ? 'vec3' : d.t === 'ramp' ? 'sampler2D' : 'float'} p_${k};`).join('');
    s = `${HEAD}${NOISE}${KIT}${decl}\n${e.passes[i].body}\nvoid main(){ vec4 c=fx(v); c.a=clamp(c.a,0.,1.); o=vec4(clamp(c.rgb,0.,1.)*c.a,c.a); }`;
    sources.set(key, s);
  }
  return s;
}

const MIX = `${HEAD}${NOISE}
uniform sampler2D uA,uB,uS; uniform float uMix,uSoft,uAng,uSize; uniform int uBlend,uW; uniform bool uInv; uniform vec2 uRes,uAt; uniform vec4 uCrop;
float where(vec4 a){ if(uW==0) return 1.; float f=max(.004,uSoft),m=1.; vec2 A=uRes/min(uRes.x,uRes.y),d=(v-uAt)*A; if(uW==1) m=1.-smoothstep(1.-f*.95,1.+f*.35,length(d)/max(.01,uSize)); else if(uW==2){ float y=abs((rot(uAng)*d).y)/max(.01,uSize*.6); m=1.-smoothstep(1.-f*.95,1.+f*.35,y); } else if(uW==3) m=smoothstep(-f*.6,f*.6,(rot(uAng)*d).y); else if(uW<6){ float s=texture(uS,uCrop.xy+v*uCrop.zw).a; m=uW==4?s:1.-s; } else { float l=a.a>.002?lum(a.rgb/a.a):0.; m=smoothstep(uSize-f*.5,uSize+f*.5,l); if(uW==7) m=1.-m; } return uInv?1.-m:m; }
vec3 setl(vec3 c,float l){ c+=l-lum(c); float n=min(c.r,min(c.g,c.b)),x=max(c.r,max(c.g,c.b)),k=lum(c); if(n<0.) c=k+(c-k)*k/(k-n+1e-5); if(x>1.) c=k+(c-k)*(1.-k)/(x-k+1e-5); return c; }
void main(){ vec4 a=texture(uA,v),b=texture(uB,v); vec3 A=a.a>.002?a.rgb/a.a:vec3(0),B=b.a>.002?b.rgb/b.a:vec3(0),r=B;
  if(uBlend==1) r=A*B; else if(uBlend==2) r=1.-(1.-A)*(1.-B); else if(uBlend==3) r=mix(2.*A*B,1.-2.*(1.-A)*(1.-B),step(.5,A)); else if(uBlend==4) r=mix(A-(1.-2.*B)*A*(1.-A),A+(2.*B-1.)*(sqrt(A)-A),step(.5,B));
  else if(uBlend==5) r=abs(A-B); else if(uBlend==6) r=setl(B,lum(A)); else if(uBlend==7) r=setl(A,lum(B)); else if(uBlend==8) r=min(A+B,1.);
  float k=uMix*where(a),al=mix(a.a,b.a,k); vec3 pm=mix(a.rgb,r*b.a,k); o=vec4(pm,al); }`;

/** Runs ordered layers over a source. The caller owns `src`; the returned texture must be released (unless it IS src). */
export class FxRunner {
  private extras = new Map<string, Tex>();
  private core: Core;
  tooth: Tex | null = null;
  crumple: Tex | null = null;
  constructor(core: Core) { this.core = core; }

  /** Thumbnails coarsen effect detail so a dot screen still reads as dots at postage-stamp size. */
  coarse = 1;

  private helper(key: string, draw: () => HTMLCanvasElement, mip: boolean): Tex {
    let t = this.extras.get(key);
    if (t) { this.extras.delete(key); this.extras.set(key, t); return t; }                 // most recently used last
    const c = draw(); t = this.core.upload(c, c.width, c.height, { mip });
    if (this.extras.size > 30) { const k0 = this.extras.keys().next().value as string; this.core.destroy(this.extras.get(k0)); this.extras.delete(k0); }
    this.extras.set(key, t); return t;
  }

  one(e: Effect, params: Params, src: Tex, seed = 1): Tex {
    const { core } = this;
    const u: Uniforms = { uOrig: src, uTooth: this.tooth, uCrumple: this.crumple, uSeed: seed, uSmall: this.coarse };
    for (const [k, d] of Object.entries(e.params)) {
      const val = params[k] ?? d.def;
      if (d.t === 'ink') u[`p_${k}`] = hex(String(val)); else if (d.t === 'ramp') u[`p_${k}`] = this.helper(`ramp|${val}`, () => rampCanvas(String(val)), false); else if (d.t !== 'words') u[`p_${k}`] = Number(val);
    }
    if (e.extra) {
      const x = e.extra; u.uExtra = this.helper(`${x.key(params)}@${src.w}x${src.h}`, () => x.draw(params, src.w, src.h), true);
    }
    let cur = src;
    e.passes.forEach((p, i) => {
      const s = p.scale ?? 1;
      const out = core.target(src.w * s, src.h * s);
      core.draw(source(e, i), { ...u, uSrc: cur, uRes: [out.w, out.h] }, out);
      if (cur !== src) core.release(cur);
      cur = out;
    });
    return cur;
  }

  stack(layers: Layer[], src: Tex, seed = 1, subject: Subject | null = null): Tex {
    let cur = src;
    for (const l of layers) {
      const e = FX.get(l.fx);
      if (!l.on || !e || l.mix <= 0) continue;
      let out = this.one(e, l.params, cur, seed);
      const w = l.where, sub = w && (w.on === 4 || w.on === 5), on = w && !(sub && !subject) ? w.on : 0;
      if (l.mix < 100 || l.blend || on) {
        const m = this.core.target(src.w, src.h);
        this.core.draw(MIX, { uA: cur, uB: out, uMix: l.mix / 100, uBlend: l.blend, uW: on, uRes: [src.w, src.h], uAt: [(w?.x ?? 50) / 100, (w?.y ?? 50) / 100], uSize: (w?.size ?? 50) / 100, uSoft: (w?.soft ?? 50) / 100, uAng: ((w?.angle ?? 0) * Math.PI) / 180, uInv: !!w?.inv, uS: subject?.tex ?? null, uCrop: subject?.crop ?? [0, 0, 1, 1] }, m);
        this.core.release(out);
        out = m;
      }
      if (cur !== src) this.core.release(cur);
      cur = out;
    }
    return cur;
  }
}
