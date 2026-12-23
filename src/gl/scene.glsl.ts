import { HEAD, NOISE } from './glsl';

/** Light model shared by desk, page, items and panel. `key` is the window light, `lamp` follows the cursor. */
const LIGHT = `
uniform vec2 uLamp; uniform float uLampR,uDark,uLampOn; uniform float uDpr;
const vec3 KEY=vec3(-.52,-.66,.54);
/* returns multiplier; flat paper in daylight == 1 so photo colours stay honest */
vec3 light(vec2 px,vec3 n,float h){ vec2 d=(uLamp-px)/uLampR; float r2=dot(d,d)+.02; float f=uLampOn/(1.+r2*2.2+r2*r2*1.6); vec3 l=normalize(vec3(d,.42-h*.2)); float df=max(0.,dot(n,l))/max(.35,.42);
  float key=dot(n,KEY)/KEY.z; vec3 day=vec3(1.)*(1.+(key-1.)*.62)+vec3(1.,.93,.80)*f*(.055+(df-1.)*.10); vec3 night=vec3(.030,.030,.052)*(.6+.4*key)+vec3(1.,.90,.74)*f*df*1.05; night=1.16*(1.-exp(-night*1.12)); return mix(max(day,0.),night,uDark); }
`;

export const SURFACE = `${HEAD}${NOISE}${LIGHT}
uniform vec2 uRes; uniform vec3 uCam; /* centre x,y in page units, px per unit */
uniform vec2 uPage; uniform int uDesk,uPaper; uniform float uDeskK,uCrumple,uDeskAspect,uSeed,uBare; uniform sampler2D uDeskTex,uTooth,uCr;
float box(vec2 p,vec2 c,vec2 h,float r){ vec2 q=abs(p-c)-h+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
vec3 desk(vec2 w,vec2 px,out vec3 n){ n=vec3(0,0,1); vec2 t=texture(uTooth,w/512.*1.1).rg-.5; float tb=texture(uTooth,w/512.*1.1).b-.5;
  if(uDesk==0||uDesk==3||uDesk==5){ vec2 q=(w-uPage*.5)/(vec2(2400.,1680.)*max(1.,uDeskK))+.5; float a=uDeskAspect/(2400./1680.); q=(q-.5)*(a>1.?vec2(1./a,1.):vec2(1.,a))+.5; q=1.-abs(mod(q,2.)-1.); n=normalize(vec3(-t*.12,1.)); return texture(uDeskTex,q).rgb; }
  if(uDesk==1){ vec3 c=vec3(.085,.30,.245)*(1.+tb*.28); c*=.94+.12*fbm(w*.004); vec2 g=abs(fract(w/50.+.5)-.5)*50.; vec2 g5=abs(fract(w/250.+.5)-.5)*250.; float l=max(smoothstep(1.1,.3,g.x),smoothstep(1.1,.3,g.y))*.28; l=max(l,max(smoothstep(1.7,.7,g5.x),smoothstep(1.7,.7,g5.y))*.62); float dg=abs(fract((w.x+w.y)/1000.)-.5)*707.; l=max(l,smoothstep(1.6,.6,dg)*.4); c=mix(c,vec3(.80,.88,.72),l*(.8+tb)); float cu=0.; for(float i=0.;i<9.;i++){ vec3 h=h23(vec2(i,3.)); vec2 a=(rot(h.z*3.1)*(w-(h.xy*2400.-400.))); cu=max(cu,smoothstep(1.3,.2,abs(a.y+sin(a.x*.02)*2.))*smoothstep(160.+h.x*300.,100.,abs(a.x))); } c=mix(c,c*.55+.08,cu*.8); n=normalize(vec3(-t*.55-vec2(0,cu*.5),1.)); return c; }
  if(uDesk==2){ float s=62.; vec2 fo=vec2(fbm(w*.0016+3.),fbm(w*.0016+30.))-.5; vec2 q=w+fo*60.; vec2 g=step(.5,fract(q/s*.5)); vec3 c=mix(vec3(.98,.96,.90),vec3(.80,.11,.13),(g.x+g.y)*.5); vec2 th=q*.42; float a=.5+.5*sin(th.x*TAU),b=.5+.5*sin(th.y*TAU); float ov=step(1.,mod(floor(th.x)+floor(th.y),2.)); c*=.84+.22*mix(a,b,ov); vec2 e=vec2(6.,0.); float f0=fbm(w*.0021+9.),fx=fbm((w+e.xy)*.0021+9.)-f0,fy=fbm((w+e.yx)*.0021+9.)-f0; n=normalize(vec3(-vec2(fx,fy)*26.-t*.5,1.)); return c; }
  vec3 c=vec3(.13,.19,.52)*(1.+tb*.6)*(.92+.16*fbm(w*.01)); float fz=vn(w*vec2(.9,.5)+vn(w*.2)*9.); c*=.86+.28*fz; n=normalize(vec3(-t*1.1,1.)); return c; }
vec3 sheet(vec2 w,out vec3 n){ vec2 uv=w/uPage; vec3 m=texture(uCr,uv*vec2(.96,.96)+.02).rgb*2.-1.; if(uSeed>.5) m=texture(uCr,vec2(1.-uv.x,uv.y)*.96+.02).rgb*2.-1., m.x=-m.x; vec4 tt=texture(uTooth,w/512.*1.35); vec2 t=tt.rg-.5; float cr=uCrumple; w+=m.xy*cr*5.; vec3 c=uPaper==4?vec3(.77,.61,.43):uPaper==5?vec3(.085,.083,.10):vec3(.968,.948,.905); c*=1.+(tt.b-.5)*(uPaper==4?.30:uPaper==5?.5:.055); if(uPaper==4) c=mix(c,vec3(.9,.78,.6),smoothstep(.7,.95,tt.b)*.5);
  float inkk=.72+.5*(tt.b-.5)*2.; vec3 lc=vec3(.33,.42,.56); float l=0.;
  if(uPaper==0){ vec2 g=abs(fract(w/40.+.5)-.5)*40.; l=max(smoothstep(1.25,.35,g.x),smoothstep(1.25,.35,g.y))*.42; }
  else if(uPaper==1){ float y=w.y-118.; float g=abs(fract(y/42.+.5)-.5)*42.; l=smoothstep(1.3,.4,g)*step(-10.,y)*.55; float mg=smoothstep(1.5,.5,abs(w.x-168.)); c=mix(c,vec3(.86,.30,.33),mg*.75*inkk); }
  else if(uPaper==2){ vec2 g=(fract(w/40.+.5)-.5)*40.; l=smoothstep(2.5,1.4,length(g))*.6; }
  c=mix(c,lc,l*inkk); c*=1.+m.z*cr*.055; n=normalize(vec3(-(m.xy*vec2(-1.)*cr*.62)*-1.-t*(uPaper==5?.35:.26),1.)); return c; }
void main(){ vec2 px=v*uRes; vec2 w=(px-uRes*.5)/uCam.z+uCam.xy; vec3 n; vec3 c; vec2 hc=uPage*.5; float aa=.7/uCam.z; float e=box(w,hc,hc,9.); if(uBare>1.5){ vec3 nd; vec3 dk=desk(w,px,nd); o=vec4(dk*light(px,nd,0.),1.); return; }
  if(uBare<.5||e<aa){ vec3 nd; vec3 dk=desk(w,px,nd); 
    float s1=box(w,hc+vec2(16.,26.),hc+2.,30.); float sh=smoothstep(34.,-26.,s1)*.52+smoothstep(130.,-40.,box(w,hc+vec2(20.,60.),hc,60.))*.26; float cs=smoothstep(12.,0.,e)*.35; vec3 dl=light(px,nd,0.)*(1.-clamp(sh+cs,0.,.8)*(1.-uDark*.35)); c=dk*dl;
    /* the rest of the pad: a few sheets peeking out underneath */
    for(int i=4;i>=1;i--){ float k=float(i); vec2 o=vec2(2.6*k+sin(k*2.1)*1.2,3.2*k); float r=k*.0009*(mod(k,2.)*2.-1.); float ee=box(rot(r)*(w-hc)+hc-o,hc,hc,9.); float m=smoothstep(aa,-aa,ee); vec3 pc=(uPaper==5?vec3(.12):uPaper==4?vec3(.70,.55,.38):vec3(.93,.905,.855))*(.90-.02*k); float up=box(rot(-r)*(w-hc)+hc-vec2(2.6*(k-1.),3.2*(k-1.)),hc,hc,9.); pc*=1.-.38*smoothstep(5.,0.,up); c=mix(c,pc*light(px,vec3(0,0,1),0.),m); }
    if(e<aa){ vec3 p=sheet(w,n); 
      /* punched holes along the wire */
      float hy=(fract((w.y-30.)/53.)-.5)*53.; float hole=box(vec2(w.x-30.,hy),vec2(0),vec2(6.5,9.),6.); if(w.y<34.||w.y>uPage.y-34.) hole=99.; float gut=smoothstep(90.,0.,w.x)*.13; float hs=smoothstep(3.,0.,hole)*.25; vec3 pl=p*light(px,n,0.)*(1.-gut-hs); pl*=1.-.10*smoothstep(26.,0.,-e)*(1.-uDark); pl=mix(pl,vec3(.05,.045,.05)*(1.-uDark*.8),smoothstep(aa,-aa,hole)); c=mix(c,pl,smoothstep(aa,-aa,e)); } }
  o=vec4(c,1.); }`;

/** Items are small bendable sheets, not flat quads: z lifts edges away from where you hold them. */
export const ITEM_VS = `#version 300 es
precision highp float;
in vec2 a; out vec2 v; out vec2 vPx; out vec3 vN; out float vZ;
uniform vec2 uRes; uniform vec3 uCam; uniform vec2 uPos,uHalf,uGrab,uVel; uniform float uRot,uScale,uLift,uFlip,uShadow,uDark; uniform vec2 uLamp; uniform float uCurl;
mat2 R(float r){ float c=cos(r),s=sin(r); return mat2(c,s,-s,c); }
float Z(vec2 q){ float ext=length(uHalf); float d=length(q-uGrab)/ext; float trail=max(0.,-dot(q-uGrab,uVel)/ext); return uLift*(8.+ext*.13*d*d*uCurl)+trail*trail*ext*.22*min(1.,length(uVel)); }
void main(){ vec2 q=(a-.5)*2.*uHalf; float z=Z(q); float e=2.; vec3 n=normalize(vec3(-(Z(q+vec2(e,0))-Z(q-vec2(e,0)))/(2.*e),-(Z(q+vec2(0,e))-Z(q-vec2(0,e)))/(2.*e),1.)); vec2 w=uPos+R(uRot)*(q*uScale*(1.+z*.0011)); n.xy=R(uRot)*n.xy;
  vec2 px=(w-uCam.xy)*uCam.z+uRes*.5; vPx=px;
  if(uShadow>.5){ vec2 day=vec2(.42,.62)*(z*1.15+3.); vec2 away=normalize(px-uLamp+1e-3)*(z*1.6+5.)*min(1.6,length(px-uLamp)/uRes.y*2.2); w+=mix(day,away,uDark); px=(w-uCam.xy)*uCam.z+uRes*.5; }
  v=vec2(uFlip>.5?1.-a.x:a.x,a.y); vN=n; vZ=z; gl_Position=vec4(px/uRes*2.-1.,0.,1.); }`;

export const SHADOW = `${HEAD} in vec2 vPx; in vec3 vN; in float vZ; uniform sampler2D uForm; uniform float uDark,uAlpha,uThin;
void main(){ float d=texture(uForm,v).r; float s=clamp(.10+vZ*.0075,.06,.46); float k=smoothstep(s,-s*.55,d); float str=mix(.44,.30,clamp(vZ/60.,0.,1.))*(1.+uDark*.5)*uThin; o=vec4(vec3(.055,.035,.07)*0.,k*str*uAlpha); }`;

export const ITEM = `${HEAD}${NOISE}${LIGHT}
in vec2 vPx; in vec3 vN; in float vZ; uniform sampler2D uSkin,uForm; uniform int uCoat; uniform float uAlpha,uRot2,uFlip2,uUnit,uGlow; uniform vec2 uSize;
mat2 R(float r){ float c=cos(r),s=sin(r); return mat2(c,s,-s,c); }
void main(){ vec4 k=texture(uSkin,v); if(k.a<.004) discard; vec4 f=texture(uForm,v); vec2 g=f.gb; if(uFlip2>.5) g.x=-g.x; g=R(uRot2)*g; vec3 n=normalize(vec3(-g+vN.xy*1.2,vN.z)); vec3 c=k.rgb/k.a; vec2 u=(v-.5)*uSize;
  vec3 L=light(vPx,n,clamp(vZ*.004,0.,.6)); vec3 r=c*L;
  /* highlights: the window, and your lamp */
  vec2 toL=(uLamp-vPx)/uLampR; vec3 l=normalize(vec3(toL,.55)); vec3 V=vec3(0,0,1); float hs=dot(n,normalize(l+V)); float fall=uLampOn/(1.+dot(toL,toL)*1.5); float gl=f.a; vec3 sp=vec3(0);
  if(uCoat==1){ sp+=vec3(1.,.97,.9)*pow(max(0.,hs),90.)*.22*fall*gl; float sw=dot(n.xy,vec2(.5,.62))*1.6+(vPx.x*.7+vPx.y)/uRes_()*0.; sp+=vec3(1)*pow(max(0.,dot(n,normalize(KEY+V))),26.)*.10*gl*(1.-uDark)*smoothstep(.0,.12,length(n.xy)); }
  if(uCoat==2){ vec3 rr=reflect(-V,n); float win=smoothstep(.62,.86,dot(rr,normalize(vec3(-.5,-.55,.55)))); sp+=vec3(1)*win*.55*(1.-uDark*.9)+vec3(1.,.95,.85)*pow(max(0.,hs),46.)*.75*fall; r=mix(r,c*(.72+.28*L),.55); r+=c*pow(1.-n.z,3.)*.2*(1.-uDark); }
  if(uCoat==3){ vec2 q=u*.011; float ph=dot(toL,vec2(.55,.4))*.55+fbm(q*1.4)*1.1+dot(q,vec2(.12,.2))+dot(n.xy,vec2(.8,.6)); vec3 ir=.5+.5*cos(TAU*(ph+vec3(0,.33,.67))); float str=.38*(.5+.5*lum(c)); vec3 h=ir*(uDark>.5?L*1.3:vec3(1)); r=mix(r,1.-(1.-r)*(1.-h*.75),str); sp+=ir*pow(max(0.,hs),30.)*.55*fall; sp+=vec3(1)*smoothstep(.72,.9,vn(q*4.+toL*2.))*.12*(1.-uDark*.6); }
  if(uCoat==4){ for(int j=0;j<2;j++){ vec2 q=rot(float(j)*.9)*u/(3.4+float(j)*1.7); vec2 i=floor(q),ff=fract(q)-.5; vec3 h=h23(i+float(j)*40.); float on=step(h.x,.62); vec2 fn=(h.yz-.5)*1.5; float s=pow(max(0.,dot(normalize(vec3(fn,1.)),normalize(l+V))),40.)*fall+pow(max(0.,dot(normalize(vec3(fn+vec2(.35,.4),1.)),normalize(KEY+V))),60.)*(1.-uDark)*.8; float m=smoothstep(.5,.36,length(ff)); vec3 tint=mix(c,.5+.5*cos(TAU*(h.y+vec3(0,.33,.67))),.35); r=mix(r,tint*L*(.75+.5*h.z),m*on*.5); sp+=tint*s*m*on*1.6; } }
  /* thickness: a lit lip on the edge that faces the light, and in the dark a rim glow on the nearest edge */
  float ed=smoothstep(.11,.0,-f.r); vec2 en=normalize(g+1e-5)*step(.02,length(g)); float facing=max(0.,dot(-en,normalize(toL+1e-4))); float near=1./(1.+dot(toL,toL)*3.2); r+=uDark*vec3(1.,.84,.60)*ed*facing*near*1.15*uLampOn; r+=(1.-uDark)*ed*max(0.,dot(-en,normalize(KEY.xy)))*.10;
  r+=uGlow*vec3(1.); r+=sp; o=vec4(clamp(r,0.,1.),1.)*k.a*uAlpha; }`.replace('+(vPx.x*.7+vPx.y)/uRes_()*0.', '');

export const RING = `${HEAD}${LIGHT} in vec2 vPx; in vec3 vN; in float vZ; uniform sampler2D uSkin; uniform float uAlpha; void main(){ vec4 k=texture(uSkin,v); vec3 L=mix(vec3(1.),light(vPx,vec3(0,0,1),0.)*1.35,uDark); o=vec4(k.rgb*L,k.a)*uAlpha; }`;

/** The tools panel: ONE continuous sheet whose left edge happens to be torn — there is no strip, so there is no seam. */
export const PANEL = `${HEAD}${NOISE}${LIGHT}
uniform vec2 uRes; uniform vec4 uP; /* x0,y0,x1,y1 px */ uniform bool uSheet; uniform sampler2D uTooth,uCr;
float tear(float y,out float inner){ float t=y/uDpr; float n=(fbm(vec2(t*.0085,2.))-.5)*64.+(fbm(vec2(t*.041,7.))-.5)*20.+(fbm(vec2(t*.17,4.))-.5)*5.; float w=fbm(vec2(t*.012,31.)); inner=3.+26.*smoothstep(.28,.72,w)+(fbm(vec2(t*.06,14.))-.5)*13.+(vn(vec2(t*.45,3.))-.5)*2.; inner=max(inner,1.5); return n*uDpr; }
void main(){ vec2 px=v*uRes; float inner; float along=uSheet?px.x:px.y; float e=uSheet?(uP.y-px.y):(uP.x-px.x); float n=tear(along,inner); inner*=uDpr; float d=e+n;                     /* <0 on the paper */
  float n2; float ds=(uSheet?(uP.y-px.y+(-9.)*uDpr):(uP.x-px.x-7.*uDpr))+tear(along-9.*uDpr,n2); float sh=smoothstep(34.*uDpr,-8.*uDpr,ds)*.40+smoothstep(9.*uDpr,-3.*uDpr,ds)*.18; vec4 r=vec4(0,0,0,sh*(1.-uDark*.3));
  vec2 q=(px-uP.xy)/uDpr; vec4 t=texture(uTooth,q/512.*1.15); vec4 tf=texture(uTooth,q/512.*vec2(1.6,4.2)+.2); float edge=d+((t.b-.5)*3.+(tf.b-.5)*5.)*uDpr; float a=smoothstep(1.3,-.9,edge);
  if(a>0.){ vec3 m=texture(uCr,fract(q/vec2(1500.,1000.)*.92+.03)).rgb*2.-1.; float body=smoothstep(1.2*uDpr,-1.2*uDpr,d+inner+(t.b-.5)*9.*uDpr);
    vec3 pc=mix(vec3(.957,.931,.868),vec3(.118,.112,.135),uDark); pc*=1.+(t.b-.5)*mix(.075,.30,uDark); vec3 nb=normalize(vec3(-m.xy*.13-(t.rg-.5)*.22,1.)); vec3 lb=mix(light(px,nb,0.),vec3(1.)+(light(px,nb,0.))*1.5*.9,uDark);
    vec4 t2=texture(uTooth,q/512.*2.3+.4); float into=clamp((d+inner)/inner,0.,1.); vec3 core_=mix(pc*1.03,vec3(.99,.982,.962),.75)*(1.-(t2.b-.5)*.26-(tf.b-.5)*.22)*(1.-.17*smoothstep(.55,1.,into)); vec3 nc=normalize(vec3(-(t2.rg-.5)*.8-(tf.rg-.5)*.5+vec2(-.22,0.)*into,1.)); vec3 lc=light(px,nc,0.)+uDark*vec3(.20,.19,.23);
    float lip=smoothstep(5.*uDpr,0.,abs(d+inner))*.0; vec3 c=mix(core_*lc,pc*lb,body); c*=1.-.05*smoothstep(1.5*uDpr,0.,abs(d+inner+1.*uDpr)); c+=.03*smoothstep(5.*uDpr,0.,-(d+inner))*body*(1.-uDark); vec4 p=vec4(clamp(c,0.,1.),1.)*a; r=p+r*(1.-a); }
  o=r; }`;

/** A page turning over the wire binding (cylinder curl), sampled from a snapshot of the old page. */
export const FLIP = `${HEAD}${NOISE}
uniform sampler2D uNew,uOld; uniform vec2 uRes; uniform vec4 uBox; uniform float uT; uniform float uDark; uniform vec3 uBack;
vec4 at(vec2 p){ return texture(uOld,(uBox.xy+p)/uRes); }
bool inn(vec2 p,vec2 s){ return p.x>=0.&&p.y>=0.&&p.x<=s.x&&p.y<=s.y; }
void main(){ vec2 px=v*uRes; vec4 base=texture(uNew,v); vec2 s=uBox.zw; vec2 p=px-uBox.xy; float ang=mix(.42,.0,smoothstep(.0,.8,uT)); vec2 dir=vec2(cos(ang),sin(ang)); float R=mix(.05,.16,sin(clamp(uT,0.,1.)*3.14159))*s.x; float span=dot(s,dir)+R*1.2; float axis=mix(span,-R*3.2-s.x*.02,uT); float x=dot(p,dir)-axis; vec4 c=base; float dim=mix(1.,.5,uDark);
  /* shadow the curl throws on the page beneath */
  if(x>0.&&inn(p,s)){ c.rgb*=1.-.42*exp(-max(0.,x-R*.9)/(R*.9))*step(R*.0,x); }
  if(x<=R){ float th=x>0.?asin(clamp(x/R,0.,1.)):0.; vec2 p1=p+dir*(x>0.?(th*R-x):0.); if(inn(p1,s)&&(x<=0.||true)){ vec4 f=at(p1); float sh=x>0.?mix(1.,.72,pow(th/1.5708,2.)):1.; c=vec4(f.rgb*sh,1.); }
    float arc=x>0.?(3.14159-th)*R:3.14159*R-x; vec2 p2=p+dir*(arc-x); if(inn(p2,s)&&uT<.999){ vec4 f=at(p2); float sh=x>0.?mix(.70,1.06,smoothstep(0.,1.,1.-th/1.5708)):1.; float tr=lum(f.rgb); vec3 b=uBack*mix(1.,.90+.10*tr,.9)*sh*dim*(1.-.12*smoothstep(R,0.,x)); c=vec4(b,1.); } else if(x<0.&&inn(p,s)){ float g=0.; vec2 pe=p+dir*(3.14159*R-2.*x); float over_=max(max(-pe.x,pe.x-s.x),max(-pe.y,pe.y-s.y)); g=smoothstep(R*.7,0.,over_); c.rgb*=1.-.28*g; } }
  o=c; }`;

export const BLIT = `${HEAD}${NOISE} uniform sampler2D uA; uniform vec2 uRes; uniform float uDark; void main(){ vec2 q=vec2(v.x,1.-v.y); vec3 c=texture(uA,q).rgb; vec2 e=q-.5; c*=1.-dot(e,e)*mix(.16,.35,uDark); c+=(h21(q*uRes)-.5)*.012; o=vec4(c,1.); }`;
