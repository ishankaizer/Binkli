/** Papers and tapes, generated at whatever resolution they are viewed or exported at. */
import type { Core, Tex } from './core';
import { hex } from './core';
import { HEAD, NOISE } from './glsl';

export interface Stock { pattern: number; c: [string, string, string]; seed: number }
export const PATTERNS = ['blend', 'marbled', 'gingham', 'stripe', 'spots', 'kraft', 'corrugated', 'sunset sky', 'terrazzo', 'foil'] as const;
export const PAPER_PRESETS: { name: string; stock: Stock }[] = [
  { name: 'peach fuzz', stock: { pattern: 0, c: ['#ffb199', '#ff5a7a', '#ffe9b0'], seed: 3 } }, { name: 'swimming pool', stock: { pattern: 0, c: ['#2f49d1', '#63d3e6', '#f4efe2'], seed: 8 } },
  { name: 'acid rain', stock: { pattern: 0, c: ['#d7ff3e', '#19a974', '#ff7db8'], seed: 14 } }, { name: 'bruise', stock: { pattern: 0, c: ['#23106b', '#c43a8d', '#ffb84d'], seed: 21 } },
  { name: 'endpaper', stock: { pattern: 1, c: ['#1f3f5f', '#e8d9b8', '#c8452d'], seed: 5 } }, { name: 'oil slick', stock: { pattern: 1, c: ['#1b1a22', '#7c5cd6', '#58e0b8'], seed: 11 } },
  { name: 'picnic', stock: { pattern: 2, c: ['#d92b2b', '#fdf8ee', '#d92b2b'], seed: 1 } }, { name: 'school dress', stock: { pattern: 2, c: ['#2f6fd1', '#fbfaf4', '#2f6fd1'], seed: 1 } },
  { name: 'deckchair', stock: { pattern: 3, c: ['#1f8f5f', '#f4efe2', '#ffc21f'], seed: 1 } }, { name: 'polka', stock: { pattern: 4, c: ['#ff9ccb', '#d92b2b', '#ff9ccb'], seed: 1 } },
  { name: 'kraft', stock: { pattern: 5, c: ['#c49a6c', '#8a5f35', '#e6cda5'], seed: 1 } }, { name: 'box card', stock: { pattern: 6, c: ['#c8a072', '#96703f', '#e2c498'], seed: 1 } },
  { name: 'evening', stock: { pattern: 7, c: ['#28336e', '#ff8a5c', '#ffe3b0'], seed: 4 } }, { name: 'terrazzo', stock: { pattern: 8, c: ['#f0e9dc', '#ff5a3c', '#2f49d1'], seed: 6 } }, { name: 'sweet wrapper', stock: { pattern: 9, c: ['#e9ecf5', '#ff7db8', '#63d3e6'], seed: 2 } },
];
export const TAPE_PRESETS: { name: string; stock: Stock }[] = [
  { name: 'masking', stock: { pattern: 5, c: ['#ead9ae', '#cbb27c', '#f7ecca'], seed: 2 } }, { name: 'gingham red', stock: { pattern: 2, c: ['#e0303a', '#fff6ee', '#e0303a'], seed: 1 } },
  { name: 'gingham green', stock: { pattern: 2, c: ['#5f9a2e', '#f6f7dc', '#5f9a2e'], seed: 1 } }, { name: 'candy stripe', stock: { pattern: 3, c: ['#ff7db8', '#fff3f7', '#ff7db8'], seed: 1 } },
  { name: 'hazard', stock: { pattern: 3, c: ['#1b1a22', '#ffc21f', '#1b1a22'], seed: 1 } }, { name: 'spotty', stock: { pattern: 4, c: ['#2f49d1', '#f4efe2', '#2f49d1'], seed: 1 } },
  { name: 'plain blue', stock: { pattern: 0, c: ['#6f8bf0', '#6f8bf0', '#8da4f5'], seed: 1 } }, { name: 'foil', stock: { pattern: 9, c: ['#e9ecf5', '#ffc21f', '#ff7db8'], seed: 3 } },
];

const FS = `${HEAD}${NOISE}
uniform sampler2D uTooth; uniform vec2 uRes; uniform vec2 uSize; uniform float uSeed; uniform int uPat; uniform bool uTape; uniform vec3 c1,c2,c3;
vec3 weave(vec3 c,vec2 u){ vec2 w=u*.55; float a=.5+.5*sin(w.x*TAU),b=.5+.5*sin(w.y*TAU); float ov=step(1.,mod(floor(w.x)+floor(w.y),2.)); return c*(.86+.2*mix(a,b,ov))*(.96+.08*vn(u*.7)); }
void main(){ vec2 u=v*uSize; vec4 t4=texture(uTooth,u*1.5/512.); vec2 t=t4.rg-.5; vec3 c; float al=1.; float S=uTape?.55:1.;
  if(uPat==0){ vec2 q=v*vec2(uSize.x/uSize.y,1.); vec2 w=vec2(fbm(q*1.3+uSeed),fbm(q*1.3+uSeed+8.)); vec2 w2=vec2(fbm(q*1.1+w*1.8+uSeed*2.),fbm(q*1.1+w*1.8+3.)); float a=smoothstep(.28,.72,w2.x+(v.y-.5)*.35),b=smoothstep(.35,.75,w2.y+(v.x-.5)*.3); c=mix(mix(c1,c2,a),c3,b*.85); c+=(h21(floor(v*uRes))-.5)*.06; }
  else if(uPat==1){ vec2 q=u*.0042+uSeed; for(int i=0;i<4;i++){ q+=vec2(sin(q.y*1.9+float(i)*2.1),cos(q.x*1.7-float(i)))*.55; q+=(vec2(vn(q*1.7),vn(q*1.7+20.))-.5)*.5; } float k=fract(q.x*1.6+q.y*.7); float e=smoothstep(.0,.06,k)*smoothstep(1.,.94,k); c=k<.38?c1:k<.62?c2:k<.72?c3:mix(c1,c2,.55); c=mix(c2*1.02,c,e); float vein=smoothstep(.05,.0,abs(fract(q.y*2.3)-.5)-.01); c=mix(c,c2,vein*.55); }
  else if(uPat==2){ float s=34.*S; vec2 g=step(.5,fract(u/s*.5)); c=mix(c2,c1,(g.x+g.y)*.5); c=weave(c,u*.9); }
  else if(uPat==3){ float s=uTape?22.:46.; float k=uTape?u.x+u.y:u.x; float f=fract(k/s*.5); float e=1.4/s; c=mix(c1,c2,smoothstep(.5-e,.5+e,f)-smoothstep(1.-e,1.,f)); if(!uTape){ float th=smoothstep(.03,.02,abs(f-.75)); c=mix(c,c3,th); } }
  else if(uPat==4){ float s=(uTape?26.:58.); vec2 q=u/s; q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q)-.5; c=mix(c1,c2,smoothstep(.29+1./s,.29-1./s,length(f))); }
  else if(uPat==5){ c=mix(c1,c2,smoothstep(.35,.8,fbm(u*vec2(.02,.012)))*.35); c+=(t4.b-.5)*.22*c; c=mix(c,c3,smoothstep(.68,.9,t4.b)*.6); float f=smoothstep(.985,1.,vn(u*vec2(.09,.9)))*.3; c=mix(c,c2,f); if(uTape){ c*=1.-.10*vn(u*vec2(.35,.02))*vn(u*.08); } }
  else if(uPat==6){ float f=sin(u.x/13.*TAU); c=c1*(.86+.17*cos(u.x/13.*TAU+.8)); c=mix(c,c2,smoothstep(.75,1.,-f)*.45); c+=(t4.b-.5)*.18; float cr=smoothstep(.62,.8,fbm(u*vec2(.012,.004)+uSeed)); c*=1.-cr*.10; }
  else if(uPat==7){ float y=v.y; c=mix(c1,c2,smoothstep(.1,.72,y)); c=mix(c,c3,smoothstep(.6,1.,y)); vec2 q=u*vec2(.0028,.0075)+uSeed; float n=fbm(q+vec2(fbm(q*2.),0.)); float k=smoothstep(.5,.78,n); c=mix(c,mix(c3,vec3(1),.35),k*.75*smoothstep(.0,.6,y+.25)); c+=(h21(floor(v*uRes))-.5)*.035; }
  else if(uPat==8){ c=c1*(.97+.06*vn(u*.6)); for(int k=0;k<3;k++){ float s=70./(1.+float(k)*.8); vec2 q=u/s+float(k)*7.+uSeed,i=floor(q),f=fract(q); vec3 h=h23(i); vec2 p=rot(h.z*6.)*(f-.3-.4*h.xy); float a=atan(p.y,p.x); float r=.16+.10*vn(vec2(floor(a*1.3)+h.x*9.,h.y*9.)); float e=max(abs(p.x)+abs(p.y)*.6,abs(p.y)*1.1); float m=smoothstep(r+.02,r,e)*step(.28,h.x); vec3 cc=h.y<.33?c2:h.y<.66?c3:mix(c2,vec3(.15),.75); c=mix(c,cc*(.93+.12*vn(u*.8)),m); } }
  else { vec2 g=vec2(fbm(u*.012+uSeed),fbm(u*.012+uSeed+4.))-.5; vec2 id=floor(u/38.+vn(u*.03)*2.); float n=fbm(u*.006+uSeed)*2.+h21(id)*.25+dot(g,vec2(1.)); vec3 ir=.5+.5*cos(TAU*(n+vec3(0,.33,.67))); c=c1*(.55+.45*pow(vn(u*.03+g*6.),2.))+ (mix(c2,c3,ir.x)-.45)*.6+pow(vn(u*.05+g*9.),7.)*.9; }
  c*=1.-dot(t,vec2(.5,.6))*(uTape?.25:.42);
  if(uTape){ float h=uSize.y; float z=abs(fract(u.y/9.)-.5)*7.; float n=(vn(vec2(u.y*.22,uSeed))-.5)*3.; float ex=min(u.x-z-n-1.,uSize.x-u.x-z+n-1.); al=smoothstep(-.4,.6,ex); float cr=vn(vec2(u.x*.11,u.y*.012)+uSeed); c*=.95+.10*cr; c+=smoothstep(.16,.0,abs(v.y-.2))*.06; c*=1.-.10*smoothstep(3.,0.,min(u.y,h-u.y)); al*=uPat==5?.80:.90; al*=.96+.04*cr; }
  c=clamp(c,0.,1.); o=vec4(c*al,al); }`;

export function drawStock(core: Core, s: Stock, w: number, h: number, sizeW: number, sizeH: number, tape: boolean, tooth: Tex | null): Tex {
  const t = core.target(w, h);
  core.draw(FS, { uTooth: tooth, uRes: [w, h], uSize: [sizeW, sizeH], uSeed: s.seed, uPat: s.pattern, uTape: tape, c1: hex(s.c[0]), c2: hex(s.c[1]), c3: hex(s.c[2]) }, t);
  return t;
}
