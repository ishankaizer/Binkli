import type { Core, Tex, Uniforms } from '../gl/core';
import { hex } from '../gl/core';
import { HEAD, KIT, NOISE } from '../gl/glsl';
import { CRAFT } from './craft';
import { PRINT } from './print';
import { BEND, COLOUR, DEVELOP, GLITCH, LIGHT, WEAR } from './rest';
import type { Effect, GroupId, Params } from './types';

export * from './types';

export const EFFECTS: Effect[] = [...PRINT, ...CRAFT, ...COLOUR, ...LIGHT, ...BEND, ...GLITCH, ...WEAR, ...DEVELOP];
export const FX = new Map(EFFECTS.map((e) => [e.id, e]));
export const GROUPS: { id: GroupId; name: string }[] = [
  { id: 'print', name: 'print' }, { id: 'craft', name: 'craft' }, { id: 'colour', name: 'colour' }, { id: 'light', name: 'light' },
  { id: 'bend', name: 'bend' }, { id: 'glitch', name: 'glitch' }, { id: 'wear', name: 'wear' }, { id: 'develop', name: 'darkroom' },
];

export const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'soft light', 'difference', 'colour', 'light only', 'add'] as const;

export interface Layer { id: string; fx: string; on: boolean; mix: number; blend: number; params: Params }

export const defaults = (e: Effect): Params => Object.fromEntries(Object.entries(e.params).map(([k, d]) => [k, d.def]));
export const newLayer = (fxId: string, params: Params = {}, more: Partial<Layer> = {}): Layer =>
  ({ id: crypto.randomUUID(), fx: fxId, on: true, mix: 100, blend: 0, params: { ...defaults(FX.get(fxId)!), ...params }, ...more });

const sources = new Map<string, string>();
function source(e: Effect, i: number): string {
  const key = `${e.id}/${i}`;
  let s = sources.get(key);
  if (!s) {
    const decl = Object.entries(e.params).filter(([, d]) => d.t !== 'words').map(([k, d]) => `uniform ${d.t === 'ink' ? 'vec3' : 'float'} p_${k};`).join('');
    s = `${HEAD}${NOISE}${KIT}${decl}\n${e.passes[i].body}\nvoid main(){ vec4 c=fx(v); c.a=clamp(c.a,0.,1.); o=vec4(clamp(c.rgb,0.,1.)*c.a,c.a); }`;
    sources.set(key, s);
  }
  return s;
}

const MIX = `${HEAD}${NOISE}
uniform sampler2D uA,uB; uniform float uMix; uniform int uBlend;
vec3 setl(vec3 c,float l){ c+=l-lum(c); float n=min(c.r,min(c.g,c.b)),x=max(c.r,max(c.g,c.b)),k=lum(c); if(n<0.) c=k+(c-k)*k/(k-n+1e-5); if(x>1.) c=k+(c-k)*(1.-k)/(x-k+1e-5); return c; }
void main(){ vec4 a=texture(uA,v),b=texture(uB,v); vec3 A=a.a>.002?a.rgb/a.a:vec3(0),B=b.a>.002?b.rgb/b.a:vec3(0),r=B;
  if(uBlend==1) r=A*B; else if(uBlend==2) r=1.-(1.-A)*(1.-B); else if(uBlend==3) r=mix(2.*A*B,1.-2.*(1.-A)*(1.-B),step(.5,A)); else if(uBlend==4) r=mix(A-(1.-2.*B)*A*(1.-A),A+(2.*B-1.)*(sqrt(A)-A),step(.5,B));
  else if(uBlend==5) r=abs(A-B); else if(uBlend==6) r=setl(B,lum(A)); else if(uBlend==7) r=setl(A,lum(B)); else if(uBlend==8) r=min(A+B,1.);
  float al=mix(a.a,b.a,uMix); vec3 pm=mix(a.rgb,r*b.a,uMix); o=vec4(pm,al); }`;

/** Runs ordered layers over a source. The caller owns `src`; the returned texture must be released (unless it IS src). */
export class FxRunner {
  private extras = new Map<string, Tex>();
  private core: Core;
  tooth: Tex | null = null;
  crumple: Tex | null = null;
  constructor(core: Core) { this.core = core; }

  /** Thumbnails coarsen effect detail so a dot screen still reads as dots at postage-stamp size. */
  coarse = 1;

  one(e: Effect, params: Params, src: Tex, seed = 1): Tex {
    const { core } = this;
    const u: Uniforms = { uOrig: src, uTooth: this.tooth, uCrumple: this.crumple, uSeed: seed, uSmall: this.coarse };
    for (const [k, d] of Object.entries(e.params)) {
      const val = params[k] ?? d.def;
      if (d.t === 'ink') u[`p_${k}`] = hex(String(val)); else if (d.t !== 'words') u[`p_${k}`] = Number(val);
    }
    if (e.extra) {
      const key = `${e.extra.key(params)}@${src.w}x${src.h}`;
      let t = this.extras.get(key);
      if (!t) {
        const c = e.extra.draw(params, src.w, src.h);
        t = core.upload(c, c.width, c.height, { mip: true });
        if (this.extras.size > 24) { const k0 = this.extras.keys().next().value as string; core.destroy(this.extras.get(k0)); this.extras.delete(k0); }
        this.extras.set(key, t);
      }
      u.uExtra = t;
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

  stack(layers: Layer[], src: Tex, seed = 1): Tex {
    let cur = src;
    for (const l of layers) {
      const e = FX.get(l.fx);
      if (!l.on || !e || l.mix <= 0) continue;
      let out = this.one(e, l.params, cur, seed);
      if (l.mix < 100 || l.blend) {
        const m = this.core.target(src.w, src.h);
        this.core.draw(MIX, { uA: cur, uB: out, uMix: l.mix / 100, uBlend: l.blend }, m);
        this.core.release(out);
        out = m;
      }
      if (cur !== src) this.core.release(cur);
      cur = out;
    }
    return cur;
  }
}
