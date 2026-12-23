/** What letters and drawn strokes are made of. Input: a white mask. Every material is lit from the same top-left window. */
import type { Core, Tex } from './core';
import { hex } from './core';
import { distance } from './finish';
import { HEAD, NOISE } from './glsl';

export interface MaterialDef { id: string; name: string; inks: [string, string]; labels?: [string, string?] }
export const MATERIALS: MaterialDef[] = [
  { id: 'ink', name: 'printed ink', inks: ['#1b1a22', '#1b1a22'], labels: ['ink'] },
  { id: 'puffy', name: 'puffy vinyl', inks: ['#ff4a30', '#ff4a30'], labels: ['vinyl'] },
  { id: 'chrome', name: 'liquid chrome', inks: ['#dfe6f2', '#27304d'], labels: ['tint', 'reflection'] },
  { id: 'balloon', name: 'foil balloon', inks: ['#f2b632', '#f2b632'], labels: ['foil'] },
  { id: 'stitched', name: 'stitched patch', inks: ['#ffc21f', '#2f49d1'], labels: ['thread', 'border'] },
  { id: 'cut', name: 'cut paper', inks: ['#2f49d1', '#f4efe2'], labels: ['paper', 'backing'] },
  { id: 'crayon', name: 'wax crayon', inks: ['#1f8f5f', '#1f8f5f'], labels: ['wax'] },
  { id: 'marker', name: 'fat marker', inks: ['#ff7db8', '#ff7db8'], labels: ['ink'] },
  { id: 'spray', name: 'spray paint', inks: ['#1b1a22', '#ff4a30'], labels: ['paint', 'overspray'] },
  { id: 'neon', name: 'neon tube', inks: ['#ff3d8b', '#ffe3ef'], labels: ['gas', 'core'] },
  { id: 'label', name: 'label maker', inks: ['#e8412a', '#fbfaf5'], labels: ['tape', 'letters'] },
  { id: 'jelly', name: 'jelly', inks: ['#ff5a3c', '#ffd0a8'], labels: ['jelly', 'light through'] },
  { id: 'clay', name: 'plasticine', inks: ['#58b88b', '#58b88b'], labels: ['clay'] },
  { id: 'block', name: 'wood block', inks: ['#ffc21f', '#8a4b12'], labels: ['face', 'side'] },
  { id: 'fur', name: 'fun fur', inks: ['#ff8ac0', '#d1337f'], labels: ['tips', 'roots'] },
  { id: 'hollow', name: 'outline', inks: ['#1b1a22', '#f4efe2'], labels: ['line', 'fill'] },
];
export const MAT = new Map(MATERIALS.map((m) => [m.id, m]));

const FS = `${HEAD}${NOISE}
uniform sampler2D uM,uD,uTooth; uniform vec2 uRes; uniform float uE,uSeed; uniform int uMat; uniform vec3 c1,c2;
#define P (q*uRes)
float D(vec2 q){ return texture(uD,q).r*uRes.x; }                       /* <0 inside, px */
float A(vec2 q){ return texture(uM,q).a; }
float tooth(vec2 px){ return texture(uTooth,px/512.).b; }
float dome(vec2 q,float R){ float t=clamp(-D(q)/R,0.,1.); return sqrt(max(0.,1.-(1.-t)*(1.-t)))*R; }
vec3 N(vec2 q,float R,float k){ vec2 e=vec2(max(1.,uE*.012))/uRes; float x=0.,y=0.; for(int i=1;i<=3;i++){ vec2 s=e*float(i); x+=(dome(q+vec2(s.x,0),R)-dome(q-vec2(s.x,0),R))/(2.*s.x*uRes.x); y+=(dome(q+vec2(0,s.y),R)-dome(q-vec2(0,s.y),R))/(2.*s.y*uRes.y); } return normalize(vec3(-vec2(x,y)/3.*k,1.)); }
/* a photo studio: big window top-left, strip light right, warm floor */
vec3 studio(vec3 r){ vec3 c=mix(vec3(.10,.11,.16),vec3(.62,.68,.80),smoothstep(-.2,.9,-r.y)); c=mix(c,vec3(.45,.33,.26),smoothstep(.15,.9,r.y)*.8); float w=smoothstep(.34,.26,abs(r.x+.45))*smoothstep(.36,.28,abs(r.y+.5)); w*=1.-.8*smoothstep(.02,.0,abs(r.x+.45)-.005)-.8*smoothstep(.02,.0,abs(r.y+.5)-.005); c+=w*1.6; c+=smoothstep(.10,.04,abs(r.x-.72))*.9; c-=smoothstep(.10,.0,abs(r.y-.08))*.28; return c; }
vec4 over(vec4 a,vec4 b){ return b+a*(1.-b.a); }                        /* premultiplied */
vec4 pm(vec3 c,float a){ return vec4(clamp(c,0.,1.)*a,a); }
void main(){ vec2 q=v; float d=D(q),a=clamp(.5-d*1.0,0.,1.),E=uE; a=max(a*.0+smoothstep(.25,.75,A(q)),0.); vec2 u=P/E*100.; vec3 L=normalize(vec3(-.5,-.65,.62)); vec4 r=vec4(0);
  if(uMat==0){ float t=tooth(u*2.2); a*=1.-.55*smoothstep(.56,.78,t); r=pm(c1,a); }
  else if(uMat==1){ vec3 n=N(q,E*.17,1.15); float df=dot(n,L); vec3 R=reflect(vec3(0,0,-1),n); vec3 c=c1*(.48+.62*max(df,0.))+c1*pow(1.-n.z,2.)*.25; c+=smoothstep(.72,.95,dot(R,normalize(vec3(-.5,-.55,.6))))*.75; c+=smoothstep(.10,.03,abs(R.x-.62))*smoothstep(.6,.1,abs(R.y))*.22; r=pm(c,a); }
  else if(uMat==2){ vec3 n=N(q,E*.15,1.7); n=normalize(n+vec3((vec2(fbm(u*.03),fbm(u*.03+9.))-.5)*.35,0)); vec3 R=reflect(vec3(0,0,-1),n); vec3 s=studio(R); float l=lum(s); vec3 c=mix(c2,c1,smoothstep(.08,.62,l))*(.4+.75*l)+smoothstep(.8,1.5,l)*.6; c=mix(c,c*c2*2.4,smoothstep(.12,.0,abs(R.y-.1))*.6); r=pm(c,a); }
  else if(uMat==3){ vec3 n=N(q,E*.2,1.35); float ed=smoothstep(E*.09,0.,-d); float wr=(vn(vec2(atan(n.y,n.x)*9.,-d/E*8.))-.5)*ed; n=normalize(n+vec3(wr*.9,wr*.7,0)); vec3 R=reflect(vec3(0,0,-1),n); vec3 s=studio(R); vec3 c=c1*(.46+.95*s)+pow(max(0.,lum(s)-.7),1.5)*vec3(1.,.97,.85)*.8; float seam=smoothstep(E*.012,E*.004,abs(d+E*.018)); c*=1.-seam*.35; r=pm(c,a); }
  else if(uMat==4){ float b=E*.075; float ob=clamp(.5-(d-b),0.,1.); vec2 g=vec2(D(q+vec2(2./uRes.x,0))-D(q-vec2(2./uRes.x,0)),D(q+vec2(0,2./uRes.y))-D(q-vec2(0,2./uRes.y))); g=normalize(g+1e-4); float along=dot(P,vec2(-g.y,g.x)); float s=E*.022; float f=abs(fract(along/s)-.5)*2.; float round_=sqrt(max(0.,1.-pow((d-b*.5)/(b*.55),2.))); vec3 bc=c2*(.45+.6*sqrt(1.-f*f))*(.6+.5*round_)+pow(max(0.,1.-f),4.)*round_*.16; r=pm(bc,ob); vec2 w=rot(.5)*P; float row=floor(w.y/(s*.8)); float len=E*.2; float x=(w.x+h11(row)*len)/len; float fy=abs(fract(w.y/(s*.8))-.5)*2.; float en=smoothstep(0.,.06,fract(x))*smoothstep(1.,.94,fract(x)); vec3 tc=c1*(.5+.6*sqrt(1.-fy*fy))*(.7+.3*en)*(.92+.16*h21(vec2(row,floor(x))))+pow(1.-fy,5.)*.2*en; tc*=1.-.3*smoothstep(E*.03,0.,-d); r=over(r,pm(tc,a)); }
  else if(uMat==5){ vec2 o=vec2(-.018,-.028)*E/uRes; float b=E*.055; float ob=clamp(.5-(d-b+(vn(u*.12)-.5)*b*.7),0.,1.); vec2 t=texture(uTooth,u*2./512.).rg-.5; vec3 back=c2*(1.-dot(t,vec2(.5,.6))*.35); float sh=smoothstep(E*.035,-E*.02,D(q+o)); r=pm(back*(1.-sh*.42*(1.-a)),ob); vec2 t2=texture(uTooth,u*1.6/512.+.3).rg-.5; float ed=smoothstep(E*.016,0.,-d); r=over(r,pm(c1*(1.-dot(t2,vec2(.5,.6))*.55)*(1.+ed*.16),a)); }
  else if(uMat==6){ vec2 w=rot(.65)*u; float s=9.; float f=abs(fract((w.y+sin(w.x*.05)*3.)/s)-.5)*2.; float t=tooth(u*2.1)*.7+tooth(u*5.)*.45; float p=(1.-f*.5)*(.7+.5*vn(vec2(w.x*.03,floor(w.y/s))))+smoothstep(E*.06,0.,-d)*.35; float k=smoothstep(0.,.32,p*.95-t*.78); r=pm(c1*(.93+.14*(1.-t)),smoothstep(.2,.8,A(q))*k); }
  else if(uMat==7){ vec2 w=u; float s=26.; float st=vn(vec2(w.x*.012,w.y/s*5.))*.10+smoothstep(.75,1.,abs(fract(w.y/s)-.5)*2.)*.13; float al=.84+st; float ed=smoothstep(E*.022,0.,-d)*.14; r=pm(c1*(1.-st*.5-ed),a*min(1.,al+ed)); }
  else if(uMat==8){ float n=h21(floor(P/max(1.,E*.006))); float k=smoothstep(E*.05,-E*.07,d+(n-.5)*E*.08); float sp=smoothstep(E*.24,0.,d); float dots=step(1.-sp*sp*.30,h21(floor(P/max(1.,E*.011))+7.)); float dr=0.; for(float i=0.;i<4.;i++){ float x=(floor(q.x*7.)+.5+(h21(vec2(floor(q.x*7.),uSeed+1.))-.5)*.7)/7.; float w=smoothstep(E*.014,E*.007,abs(P.x-x*uRes.x)); float up=A(vec2(x,q.y-(i*.03+.004)*(E/uRes.y)*3.)); dr=max(dr,w*step(.5,up)*step(i*.25,h21(vec2(floor(q.x*7.),9.)))); } r=pm(c2,dots*.7); r=over(r,pm(c1*(.94+.1*n),max(k,dr*.95))); }
  else if(uMat==9){ float t=E*.045; float tube=smoothstep(t,t*.5,abs(d+t*1.3)); float core_=smoothstep(t*.65,0.,abs(d+t*1.3)); float g=exp(-max(0.,abs(d+t*1.3)-t*.4)/(E*.085)); float g2=exp(-abs(d+t)/(E*.03)); vec3 c=c1*g*.75+c1*g2*.4; r=vec4(c*.85,clamp(g*.42+g2*.2,0.,1.)); r=over(r,pm(mix(c1,c2,smoothstep(.1,.8,core_))*1.08,tube)); vec3 n=vec3(0,0,1); r.rgb+=c2*pow(core_,6.)*.25; r=clamp(r,0.,1.); r.a=max(r.a,max(r.r,max(r.g,r.b))*.6); }
  else if(uMat==10){ vec2 b=abs(q-.5)*uRes-uRes*.5+E*.16; float e=max(b.x+ (vn(vec2(P.y/E*14.,2.))-.5)*E*.02,b.y); float ta=clamp(.5-e,0.,1.); float sh=(q.y-.5)*2.; vec3 t=c1*(.92-sh*.10+.10*fbm(u*.012)); t+=smoothstep(.22,.0,abs(q.y-.27-.02*vn(vec2(u.x*.01,1.))))*.17; t*=1.-smoothstep(.0,E*.05,E*.05+b.y)*.25; float halo=smoothstep(E*.055,0.,d); t=mix(t,mix(c1,vec3(1),.42),halo*.55*(.7+.3*vn(u*.3))); vec3 n=N(q,E*.05,1.); float df=dot(n,L); vec3 lt=c2*(.72+.42*df)*(.94+.10*vn(u*.5)); r=pm(t,ta); r=over(r,pm(lt,a*.96)); }
  else if(uMat==11){ vec3 n=N(q,E*.18,1.2); float df=dot(n,L); vec3 R=reflect(vec3(0,0,-1),n); float th=clamp(-d/(E*.14),0.,1.); vec3 c=mix(c1*1.05,c1*.72,th); c=mix(c,c2,smoothstep(-.35,.85,dot(n.xy,vec2(.5,.68)))*.75*(1.-th*.4)); c+=smoothstep(.74,.86,dot(R,normalize(vec3(-.5,-.55,.6))))*.8; vec2 bi=floor(u/9.),bf=fract(u/9.)-.5; vec3 h=h23(bi); float bb=length(bf-(h.xy-.5)*.6); c+=step(.86,h.z)*(smoothstep(.16,.12,bb)-smoothstep(.12,.06,bb))*.3; r=pm(c,a*mix(.86,.95,th)); }
  else if(uMat==12){ vec3 n=N(q,E*.13,1.); vec2 fp=vec2(fbm(u*.045),fbm(u*.045+50.))-.5; vec2 g=h22(floor(u/34.)); float pr=sin(length(fract(u/34.)-g)*42.+vn(u*.2)*2.)*smoothstep(.42,.1,length(fract(u/34.)-.5))*step(.5,h21(floor(u/34.)+3.)); n=normalize(n+vec3(fp*1.1+pr*.05,0)); float df=dot(n,L); r=pm(c1*(.38+.78*max(0.,df))+pow(max(0.,df),14.)*.07,a); }
  else if(uMat==13){ float dep=0.; for(int i=1;i<=24;i++){ vec2 o=vec2(.62,.78)*float(i)/24.*E*.15/uRes; dep=max(dep,smoothstep(.3,.7,A(q-o))*(1.-float(i)/60.)); } float g=vn(vec2(u.x*.35+u.y*.35,(u.x-u.y)*.04)); r=pm(c2*(.55+.5*dep)*(.8+.35*g),smoothstep(.0,.35,dep)); float gr=vn(vec2(u.x*.025,u.y*.55+vn(u*.03)*7.)); float w=smoothstep(.62,.9,vn(u*.16)*.6+tooth(u*1.4)*.5); vec3 f=c1*(.90+.16*gr); f=mix(f,mix(c2,vec3(.86,.68,.45),.6),w*.6); float ed=smoothstep(E*.014,0.,-d); r=over(r,pm(f*(1.+ed*.13),a)); }
  else if(uMat==14){ vec3 acc=vec3(0); float w=0.,al=0.; float fl=fbm(u*.018)*8.; for(int i=0;i<22;i++){ float t=float(i)/21.; float an=fl+(vn(u*.12+t)-.5)*2.4; vec2 o=vec2(cos(an),sin(an)*.8+.35)*E*.13*t; vec2 s=q-o/uRes; float f=vn((P-o)/E*150.); float k=smoothstep(.1,.6,A(s))*smoothstep(t*.82,t*.82+.22,f); acc+=mix(c2*.8,c1*1.25,t)*(.85+.4*f)*k; w+=k; al=max(al,k); } vec3 n=N(q,E*.2,.8); r=pm(acc/max(w,.01)*(.72+.4*dot(n,L)),al); }
  else { float t=E*.045; float l=clamp(.5-(abs(d+t*.5)-t*.5+(vn(u*.25)-.5)*t*.35),0.,1.); r=pm(c2,a); r=over(r,pm(c1,l*(1.-.4*smoothstep(.6,.8,tooth(u*2.2))))); }
  o=r; }`;

/** em = letter height in px, so detail scales with the type and not the box. */
export function applyMaterial(core: Core, mask: Tex, id: string, c1: string, c2: string, em: number, tooth: Tex | null, seed: number): Tex {
  const d = distance(core, mask, 900);
  const out = core.target(mask.w, mask.h);
  core.draw(FS, { uM: mask, uD: d, uTooth: tooth, uRes: [mask.w, mask.h], uE: em, uSeed: seed % 50, uMat: Math.max(0, MATERIALS.findIndex((m) => m.id === id)), c1: hex(c1), c2: hex(c2) }, out);
  core.release(d);
  return out;
}
