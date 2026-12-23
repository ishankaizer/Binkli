/** Turns flat pixels into a physical thing: a print with a border, a die-cut vinyl sticker, a torn scrap…
 *  Output is a pair of textures the desk can light: `skin` (colour) and `form` (distance-to-edge, normal, gloss). */
import type { Core, Tex } from './core';
import { hex } from './core';
import { HEAD, NOISE } from './glsl';

export type Cut = 'print' | 'instant' | 'sticker' | 'torn' | 'scissors' | 'stamp' | 'bare';
export type Coat = 'paper' | 'gloss' | 'puffy' | 'holo' | 'glitter';
export interface Finish { cut: Cut; coat: Coat; border: number; colour: string; round: number }

export const CUTS: { id: Cut; name: string }[] = [
  { id: 'print', name: 'photo print' }, { id: 'instant', name: 'instant film' }, { id: 'sticker', name: 'die-cut sticker' }, { id: 'torn', name: 'torn out' },
  { id: 'scissors', name: 'scissor cut' }, { id: 'stamp', name: 'postage stamp' }, { id: 'bare', name: 'no edge' },
];
export const COATS: { id: Coat; name: string }[] = [
  { id: 'paper', name: 'matte' }, { id: 'gloss', name: 'glossy' }, { id: 'puffy', name: 'puffy' }, { id: 'holo', name: 'holo foil' }, { id: 'glitter', name: 'glitter' },
];

export interface Skin { skin: Tex; form: Tex; /** padded size / content size */ sx: number; sy: number; /** content centre offset, in content units */ oy: number; /** px of one distance unit */ range: number; mask: Uint8Array; mw: number; mh: number }

const SEED = `${HEAD} uniform sampler2D uA; uniform vec2 uRes; uniform float uT;
void main(){ vec2 e=1./uRes; float a=texture(uA,v).a; float n=max(max(texture(uA,v+vec2(e.x,0)).a,texture(uA,v-vec2(e.x,0)).a),max(texture(uA,v+vec2(0,e.y)).a,texture(uA,v-vec2(0,e.y)).a)); float m=min(min(texture(uA,v+vec2(e.x,0)).a,texture(uA,v-vec2(e.x,0)).a),min(texture(uA,v+vec2(0,e.y)).a,texture(uA,v-vec2(0,e.y)).a));
  bool in_=a>uT; bool edge=(in_&&m<=uT)||(!in_&&n>uT); float k=clamp((a-uT)/max(.05,n-m)*1.,-.5,.5); o=vec4(edge?v:vec2(-9),in_?1.:0.,k); }`;
const JUMP = `${HEAD} uniform sampler2D uA; uniform vec2 uRes; uniform float uStep;
void main(){ vec4 me=texture(uA,v); vec2 b=vec2(-9); float d=1e9; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 q=v+vec2(x,y)*uStep/uRes; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) continue; vec2 s=texture(uA,q).xy; if(s.x<-1.) continue; float k=length((s-v)*uRes); if(k<d){ d=k; b=s; } } o=vec4(b,me.zw); }`;
const DIST = `${HEAD} uniform sampler2D uA; uniform vec2 uRes; void main(){ vec4 s=texture(uA,v); float d=s.x<-1.?1e3:length((s.xy-v)*uRes); d=max(0.,d-.5); o=vec4((s.z>.5?-d:d)/uRes.x,0.,0.,1.); }`;

/** Signed distance (negative inside) to the alpha edge, in units of texture width. */
export function distance(core: Core, src: Tex, max = 640, thr = 0.5): Tex {
  const k = Math.min(1, max / Math.max(src.w, src.h));
  const w = Math.max(8, Math.round(src.w * k)), h = Math.max(8, Math.round(src.h * k));
  let a = core.target(w, h, true), b = core.target(w, h, true);
  core.draw(SEED, { uA: src, uRes: [w, h], uT: thr }, a);
  for (let s = 2 ** Math.ceil(Math.log2(Math.max(w, h) / 2)); s >= 1; s /= 2) {
    core.draw(JUMP, { uA: a, uRes: [w, h], uStep: s }, b);
    [a, b] = [b, a];
  }
  core.draw(DIST, { uA: a, uRes: [w, h] }, b);
  core.release(a);
  return b;
}

const PAD = `${HEAD} uniform sampler2D uA; uniform vec4 uBox; void main(){ vec2 q=(v-uBox.xy)/uBox.zw; vec2 b=step(vec2(0),q)*step(q,vec2(1)); o=texture(uA,q)*b.x*b.y; }`;

const SKIN = `${HEAD}${NOISE}
uniform sampler2D uA,uD,uTooth; uniform vec2 uRes; uniform vec4 uBox; uniform int uCut; uniform float uB,uRound,uSeed,uK; uniform vec3 uC;
float box(vec2 p,vec2 c,vec2 h,float r){ vec2 q=abs(p-c)-h+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
void main(){ vec2 p=v*uRes; vec4 c=texture(uA,v); float d=texture(uD,v).r*uRes.x; vec2 bc=(uBox.xy+uBox.zw*.5)*uRes,bh=uBox.zw*.5*uRes; float a; vec3 paper=uC; vec2 tp=p/uK; float t=texture(uTooth,tp/512.*1.6).b;
  vec4 r;
  if(uCut==6){ o=c; return; }
  if(uCut==0||uCut==1){ float R=uRound; vec2 hh=bh+uB, cc=bc; if(uCut==1){ hh=vec2(bh.x+uB,bh.y+uB*2.6); cc.y+=uB*1.6; } float e=box(p,cc,hh,R+uK*2.); a=clamp(.5-e,0.,1.); float in_=box(p,bc,bh,R); float k=clamp(.5-in_,0.,1.); vec3 q=paper*(1.-(t-.5)*.05); if(uCut==1){ q*=1.-.035*fbm(tp*.01); float ed=smoothstep(2.6*uK,0.,abs(in_)); q*=1.-ed*.16; } r=vec4(q,1.); vec4 cc2=vec4(c.rgb+paper*(1.-c.a),1.); r=mix(r,cc2,k); if(uCut==1){ r.rgb*=1.-.22*k*smoothstep(9.*uK,0.,-in_); } o=r*a; return; }
  if(uCut==2){ a=clamp(.5-(d-uB),0.,1.); r=vec4(paper,1.); r=mix(r,vec4(c.rgb+paper*(1.-c.a),1.),1.); o=r*a; return; }
  if(uCut==3){ float n=(fbm(tp*.035+uSeed)-.5)*26.*uK+(fbm(tp*.16+uSeed)-.5)*9.*uK+(t-.5)*5.*uK; float n2=(fbm(tp*.05+uSeed+30.)-.5)*22.*uK+(vn(tp*.5+uSeed)-.5)*4.*uK; float O=d-uB*.55+n; float I=d+uB*.05+n+abs(n2)+uK*2.; a=smoothstep(.9,-.9,O+(t-.5)*3.*uK); float k=smoothstep(1.4*uK,-1.4*uK,I+(t-.5)*7.*uK); vec3 core_=vec3(.965,.95,.915)*(1.-(t-.5)*.34)*(.90+.10*smoothstep(0.,-7.*uK,O)); vec4 pr=vec4(c.rgb+paper*(1.-c.a),1.); r=mix(vec4(core_,1.),pr,k); o=r*a; return; }
  if(uCut==4){ vec2 g=tp/52.; vec2 i=floor(g),f=fract(g); f=f*f*(3.-2.*f); float j=mix(mix(h21(i+uSeed),h21(i+vec2(1,0)+uSeed),f.x),mix(h21(i+vec2(0,1)+uSeed),h21(i+1.+uSeed),f.x),f.y); float e=d-uB*(.55+j*.9)-(step(.5,h21(floor(tp/23.)+uSeed))-.5)*1.2*uK; a=clamp(.5-e,0.,1.); r=vec4(c.rgb+paper*(1.-c.a),1.); o=r*a; return; }
  { vec2 hh=bh+uB; float e=box(p,bc,hh,0.); float P=13.*uK; vec2 n=max(vec2(1.),floor(hh*2./P/1.75)); vec2 st=hh*2./n; vec2 q=p-(bc-hh); vec2 near=vec2((floor(q.x/st.x)+.5)*st.x,(floor(q.y/st.y)+.5)*st.y); float hole=min(min(length(vec2(q.x-near.x,q.y)),length(vec2(q.x-near.x,q.y-hh.y*2.))),min(length(vec2(q.x,q.y-near.y)),length(vec2(q.x-hh.x*2.,q.y-near.y)))); a=clamp(.5-max(e,P*.46-hole+(t-.5)*1.5*uK),0.,1.); float in_=box(p,bc,bh,0.); float k=clamp(.5-in_,0.,1.); r=vec4(paper*(1.-(t-.5)*.09),1.); r=mix(r,vec4(c.rgb+paper*(1.-c.a),1.),k); o=r*a; } }`;

const FORM = `${HEAD}${NOISE}
uniform sampler2D uA,uD,uTooth; uniform vec2 uRes; uniform float uK,uRange,uPuff; uniform int uCut,uCoat;
float H(vec2 q){ float d=max(0.,-texture(uD,q).r*uRes.x); if(uPuff>0.){ float R=uPuff; float t=clamp(d/R,0.,1.); return sqrt(max(0.,1.-(1.-t)*(1.-t)))*R*.55; } return smoothstep(0.,2.6*uK,d)*1.5*uK; }
void main(){ float d=texture(uD,v).r*uRes.x; vec2 e=(uPuff>0.?2.5*uK:1.2*uK)/uRes; vec2 g=vec2(H(v+vec2(e.x,0))-H(v-vec2(e.x,0)),H(v+vec2(0,e.y))-H(v-vec2(0,e.y)))/(2.*e*uRes); vec4 c=texture(uA,v); vec2 t=texture(uTooth,v*uRes/uK/512.*1.3).rg-.5; if(uCoat==0||uCut==3) g+=t*(uCut==3?.5:.22); 
  float gloss=uCoat==0?.10:1.; if(uCut==1&&uCoat<2) gloss=.5; o=vec4(d/uRange,clamp(g,-2.,2.),gloss*step(.01,c.a)); }`;

export function makeSkin(core: Core, content: Tex, fin: Finish, seed: number, tooth: Tex | null): Skin {
  const short = Math.min(content.w, content.h);
  const k = short / 460;                     // physical scale: 1 unit ≈ one paper-detail pixel
  const b = fin.cut === 'bare' ? 0 : fin.border * 0.01 * short * (fin.cut === 'instant' ? 0.75 : 1);
  const extra = 26 * k + 4;
  const px = b + extra, py = (fin.cut === 'instant' ? b * 3 : b) + extra;
  const top = b + extra;
  const W = Math.round(content.w + px * 2), H = Math.round(content.h + top + Math.max(py, top) + (fin.cut === 'instant' ? b * 1.3 : 0));
  const boxv = [px / W, top / H, content.w / W, content.h / H];
  const padded = core.target(W, H);
  core.draw(PAD, { uA: content, uBox: boxv }, padded);
  const d0 = distance(core, padded);
  const skin = core.target(W, H);
  const idx = CUTS.findIndex((c) => c.id === fin.cut);
  core.draw(SKIN, { uA: padded, uD: d0, uTooth: tooth, uRes: [W, H], uBox: boxv, uCut: idx, uB: b, uRound: (fin.round / 100) * short * 0.5, uSeed: seed % 97, uK: k, uC: hex(fin.colour) }, skin);
  core.release(padded, d0);
  const d1 = distance(core, skin, 720);
  const form = core.target(Math.max(8, W / 1.5), Math.max(8, H / 1.5), true);
  const range = extra * 2;
  core.draw(FORM, { uA: skin, uD: d1, uTooth: tooth, uRes: [W, H], uK: k, uRange: range, uCut: idx, uCoat: COATS.findIndex((c) => c.id === fin.coat), uPuff: fin.coat === 'puffy' ? short * 0.11 : 0 }, form);
  core.release(d1);
  const mw = 48, mh = Math.max(4, Math.round((48 * H) / W));
  const m = core.target(mw, mh);
  core.draw(`${HEAD} uniform sampler2D uA; void main(){ o=texture(uA,v); }`, { uA: skin }, m);
  const px4 = core.read(m).data, mask = new Uint8Array(mw * mh);
  for (let i = 0; i < mask.length; i++) mask[i] = px4[i * 4 + 3];
  core.release(m);
  return { skin, form, sx: W / content.w, sy: H / content.h, oy: (0.5 - (boxv[1] + boxv[3] / 2)) * (H / content.h), range: range / W, mask, mw, mh };
}
