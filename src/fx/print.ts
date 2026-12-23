import { BLUE, fx, ink, INK, num, PAPER, pick, PINK, RED, SUN, words } from './types';

const inkTex = `
/* how solid a printed ink sits on this bit of paper */
float inky(vec2 px,float k){ float t=tooth(px/U*.9)-.5; return clamp(1.-k*smoothstep(.02,.24,t)-k*.35*smoothstep(.55,.9,vn(px/U*.02)),0.,1.); }
vec3 mul(vec3 paper,vec3 inkc,float a){ return paper*mix(vec3(1),inkc,a); }
`;
const cellDot = `
/* halftone coverage: rotated screen, tone read at the cell centre, antialiased */
float dotc(vec2 uv,float s,float ang,vec3 w,int shape){ mat2 R=rot(ang); vec2 q=R*PX/s, id=floor(q)+.5, f=q-id; vec2 c=(transpose(R)*id*s)/uRes;
  vec4 k=soft(clamp(c,0.,1.),s*.4); float t=clamp(1.-mix(1.,dot(k.rgb,w),k.a),0.,1.); float aa=.9/s;
  if(shape==1){ return smoothstep(-aa,aa,t*.5-abs(f.y)); }
  if(shape==2){ return smoothstep(-aa,aa,t*.72-max(abs(f.x),abs(f.y))); }
  if(shape==3){ return smoothstep(-aa,aa,t*.52-min(abs(f.x),abs(f.y))*1.15); }
  return smoothstep(-aa,aa,sqrt(t)*.74-length(f)); }
`;

function glyphs() {
  const set = " .'`,:;-~+=*xoahkbdpqwmZO0QLCJUYX%B@8&#M";
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.font = '700 54px "IBM Plex Mono", ui-monospace, Menlo, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 16; i++) g.fillText(set[Math.round((i / 15) * (set.length - 1))], i * 64 + 32, 34);
  return c;
}

export const PRINT = [
  fx('halftone', 'Halftone', 'print', {
    shape: pick('screen', ['dots', 'lines', 'squares', 'mesh']), size: num('screen size', 5, 60, 15), angle: num('angle', 0, 90, 22), punch: num('contrast', 0, 100, 35),
    ink: ink('ink', INK), paper: ink('paper', PAPER),
  }, `${inkTex}${cellDot}
  vec4 fx(vec2 uv){ float a=dotc(uv,p_size*U,radians(p_angle),vec3(.2126,.7152,.0722),int(p_shape)); float t=con(Lp(uv),0.);
    a=mix(a,a*smoothstep(1.,.55,t)+a*.0,p_punch*.004); a*=inky(PX,.35); return vec4(mul(p_paper,p_ink,a),S(uv).a); }`, { tags: 'dots newspaper comic' }),
  fx('rings', 'Record Groove', 'print', { size: num('ring gap', 6, 60, 16), cx: num('centre x', 0, 100, 50), cy: num('centre y', 0, 100, 50), ink: ink('ink', RED), paper: ink('paper', PAPER) }, `${inkTex}
  vec4 fx(vec2 uv){ vec2 c=vec2(p_cx,p_cy)*.01*uRes; float s=p_size*U,r=length(PX-c),f=abs(fract(r/s)-.5)*2.; float t=1.-mix(1.,lum(soft(uv,s*.35).rgb),S(uv).a);
    float a=smoothstep(-2./s,2./s,t*1.08-f)*inky(PX,.35); return vec4(mul(p_paper,p_ink,a),S(uv).a); }`, { tags: 'concentric halftone circle' }),
  fx('cmyk', 'CMYK Press', 'print', { size: num('screen size', 5, 40, 11), slip: num('misregister', 0, 30, 5), stock: ink('paper', PAPER) }, `${inkTex}${cellDot}
  vec4 fx(vec2 uv){ float s=p_size*U; vec2 d=p_slip*U/uRes; 
    float c=dotc(uv+d*vec2(1,.4),s,.262,vec3(1,0,0),0),m=dotc(uv-d*vec2(.6,1),s,1.309,vec3(0,1,0),0),y=dotc(uv+d*vec2(-.4,.7),s,0.,vec3(0,0,1),0);
    float k=smoothstep(.30,.02,Lp(uv))*.9; vec3 r=p_stock; r=mul(r,vec3(.02,.62,.88),c*.92*inky(PX,.2)); r=mul(r,vec3(.9,.09,.48),m*.92*inky(PX+31.,.2)); r=mul(r,vec3(1.,.87,.06),y*.95); r=mul(r,vec3(.12),k*dotc(uv,s*.8,.785,vec3(.33),0));
    return vec4(r,S(uv).a); }`, { tags: 'offset magazine four colour' }),
  fx('riso', 'Risograph', 'print', { ink1: ink('drum 1', RED), ink2: ink('drum 2', BLUE), size: num('grain', 2, 30, 7), slip: num('misregister', 0, 40, 9), wear: num('patchy ink', 0, 100, 45), stock: ink('paper', PAPER) }, `${inkTex}
  float gr(vec2 px,float t,float s,float seed){ vec2 q=px/s; float n=h21(floor(q)+seed)*.6+vn(q*.8+seed)*.4; return smoothstep(-.09,.09,t-n*.98-.01); }
  vec4 fx(vec2 uv){ vec2 d=p_slip*U/uRes*vec2(1.,-.55); float s=max(1.,p_size*U*.35); vec4 c=S(uv), c2=S(clamp(uv+d,0.,1.));
    float l=mix(1.,lum(c.rgb),c.a), warm=clamp(.5+(c.r-c.b)*.9,0.,1.); float l2=mix(1.,lum(c2.rgb),c2.a),cool=clamp(.5+(c2.b-c2.r)*.9,0.,1.);
    float t1=clamp((1.-l)*(.35+warm*1.1)+max(0.,c.r-c.g)*.5*c.a,0.,1.), t2=clamp((1.-l2)*(.35+cool*1.1),0.,1.);
    float w=p_wear*.01; float a=gr(PX,t1,s,3.)*(1.-w*.55*smoothstep(.45,.75,fbm(PX/U*.012)))*inky(PX,w*.7); float b=gr(PX,t2,s,11.)*(1.-w*.5*smoothstep(.5,.8,fbm(PX/U*.014+9.)))*inky(PX+77.,w*.7);
    return vec4(mul(mul(p_stock,p_ink1,a*.96),p_ink2,b*.92),c.a); }`, { tags: 'riso two colour' }),
  fx('screenprint', 'Screenprint', 'print', { ink1: ink('light', SUN), ink2: ink('mid', RED), ink3: ink('key', INK), stock: ink('paper', PAPER), bias: num('exposure', -50, 50, 0), slip: num('misregister', 0, 30, 7), smooth: num('simplify', 2, 40, 12) }, [
    { body: `vec4 fx(vec2 uv){ return soft(uv,p_smooth*U); }` }, { body: `vec4 fx(vec2 uv){ return soft(uv,p_smooth*U*.6); }` },
    { body: `${inkTex}
  vec4 fx(vec2 uv){ float b=p_bias*.005; vec2 d=p_slip*U/uRes; float n=(tooth(PX/U)-.5)*.05; float e=1.2/ (p_smooth+4.);
    float t1=Lp(uv+d*vec2(.8,.3))+b+n,t2=Lp(uv+d*vec2(-.5,.6))+b+n,t3=Lp(uv)+b+n;
    vec3 r=p_stock; r=mix(r,p_ink1*mix(vec3(1),p_stock,.3),smoothstep(.74+e,.74-e,t1)*inky(PX,.25)); r=mix(r,r*mix(vec3(1),p_ink2,.97),smoothstep(.5+e,.5-e,t2)*inky(PX+40.,.25)); r=mix(r,p_ink3,smoothstep(.25+e*.7,.25-e*.7,t3)*inky(PX+90.,.16));
    return vec4(r,O(uv).a); }` }], { tags: 'poster warhol pop' }),
  fx('photocopy', 'Photocopier', 'print', { dark: num('toner', 0, 100, 52), generations: num('copies of copies', 0, 100, 45), streaks: num('dirty glass', 0, 100, 40), ink: ink('toner', INK), paper: ink('paper', '#f3f1ea') }, `
  vec4 fx(vec2 uv){ float g=p_generations*.01; vec2 w=vec2((vn(vec2(uv.y*90.,3.))-.5),0)*g*8.*U/uRes; vec4 c=soft(uv+w,(1.+g*3.)*U); float hp=mix(1.,lum(c.rgb),c.a)-lum(soft(uv+w,26.*U).rgb);
    float t=mix(1.,lum(c.rgb),c.a)+hp*(1.+g*2.2); t+=(.5-p_dark*.01)*.9; t+=(h21(floor(PX/max(1.,U*1.1)))-.5)*(.25+g*.5);
    float a=smoothstep(.5+.22*(1.-g*.7),.5-.22*(1.-g*.7),t); float st=p_streaks*.01; a+=st*.5*smoothstep(.72,.95,vn(vec2(uv.x*140.,uv.y*1.4)))*(.4+.6*h21(floor(PX/U)));
    a+=st*smoothstep(.985,1.,h21(floor(PX/(U*3.))+5.))*.8; a+=st*.35*smoothstep(.06,0.,min(uv.x,1.-uv.y))*vn(PX/U*.05); a*=1.-.35*g*smoothstep(.5,.8,fbm(PX/U*.006));
    return vec4(mix(p_paper,p_ink,clamp(a,0.,1.)),c.a); }`, { tags: 'xerox zine punk photocopy' }),
  fx('dither', 'Dither', 'print', { palette: pick('palette', ['two ink', 'handheld', 'arcade', 'sunset', 'mac 1984', 'berry']), size: num('pixel', 2, 24, 5), punch: num('contrast', -50, 100, 20), ink: ink('dark', INK), paper: ink('light', PAPER) }, `
  float bay(vec2 a){ float r=0.,f=.25; ivec2 q=ivec2(mod(a,8.)); int x=q.x,y=q.y; int m=0; for(int i=2;i>=0;i--){ int b=1<<i; int xb=(x&b)>0?1:0,yb=(y&b)>0?1:0; m=m*1; r+=float((xb^yb)*2+yb)*pow(4.,float(2-i)); } return (r+.5)/64.; }
  vec4 fx(vec2 uv){ float s=max(1.,floor(p_size*U+.5)); vec2 id=floor(PX/s); vec2 c=(id+.5)*s/uRes; vec4 k=S(min(c,vec2(.999))); vec3 q=clamp((k.rgb-.5)*(1.+p_punch*.01)+.5,0.,1.); float b=bay(id)-.5,l=lum(q); int P=int(p_palette); vec3 r;
    if(P==0) r=mix(p_ink,p_paper,step(.5,l+b*.96)); else if(P==4) r=vec3(step(.5,l+b*.96)); else { vec3 a0,a1,a2,a3; 
      if(P==1){a0=vec3(.06,.13,.07);a1=vec3(.19,.38,.19);a2=vec3(.55,.67,.06);a3=vec3(.78,.86,.42);} else if(P==3){a0=vec3(.13,.04,.25);a1=vec3(.72,.12,.42);a2=vec3(1.,.45,.24);a3=vec3(1.,.88,.55);} else if(P==5){a0=vec3(.12,.07,.3);a1=vec3(.32,.2,.75);a2=vec3(1.,.42,.66);a3=vec3(1.,.93,.95);} 
      else { return vec4(floor(clamp(q+b*.34,0.,1.)*3.+.5)/3.,S(uv).a); }
      float z=clamp(l+b*.33,0.,.999)*4.; r=z<1.?a0:z<2.?a1:z<3.?a2:a3; }
    return vec4(r,k.a>.5?1.:0.); }`, { tags: 'pixel gameboy bayer 1-bit retro' }),
  fx('engrave', 'Banknote', 'print', { size: num('line gap', 5, 40, 11), bend: num('contour', 0, 100, 45), angle: num('angle', 0, 180, 28), ink: ink('ink', '#1d3f35'), paper: ink('paper', '#efecd9') }, `
  float ln(vec2 uv,float a,float t,float s){ vec2 q=rot(a)*PX; float h=(1.-Lp(uv))*p_bend*.01*5.; float f=abs(fract(q.y/s+h+sin(q.x/s*.05)*.6)-.5)*2.; return smoothstep(-1.6/s,1.6/s,t-f); }
  vec4 fx(vec2 uv){ float s=p_size*U; vec4 c=soft(uv,s*.25); float d=1.-mix(1.,lum(c.rgb),c.a); d=smoothstep(.02,.96,d); float a=radians(p_angle); float k=ln(uv,a,d*1.02,s); k=max(k,ln(uv,a+1.1,(d-.5)*1.5,s)); k=max(k,ln(uv,a+.55,(d-.74)*2.6,s));
    return vec4(mix(p_paper,p_ink,k*(.9+.1*tooth(PX))),S(uv).a); }`, { tags: 'engraving money lines etching' }),
  fx('linocut', 'Linocut', 'print', { cut: num('carve', 0, 100, 50), gouge: num('gouge size', 6, 50, 16), ink: ink('ink', '#17324d'), paper: ink('paper', PAPER) }, [
    { body: `vec4 fx(vec2 uv){ return soft(uv,p_gouge*U*.6); }` }, { body: `vec4 fx(vec2 uv){ return soft(uv,p_gouge*U*.45); }` },
    { body: `${inkTex}
  vec4 fx(vec2 uv){ vec2 g=grad(uv,p_gouge*U*.6); float a=atan(g.y,g.x)+1.57; float s=p_gouge*U; float t=Lp(uv); vec2 q=PX; float n=vn(q/s*.7)*1.6; float an=mix(.7,a,smoothstep(.12,.5,length(g))); vec2 r=rot(an)*q; 
    float f=abs(fract(r.y/s+n)-.5)*2.; float brk=vn(vec2(r.x/s*.35,floor(r.y/s+n)*3.7)); float carve=smoothstep(.12,-.12,f-((t-(1.-p_cut*.01)*.62)*2.6-(brk-.5)*.8)); float solid=smoothstep(.02,-.02,t-(.86-(p_cut*.01-.5)*.4));
    float k=(1.-carve)*solid; k*=inky(PX,.5)*(1.-.35*smoothstep(.55,.85,fbm(PX/U*.02))); return vec4(mul(p_paper,p_ink,k),O(uv).a); }` }], { tags: 'woodcut block print carve' }),
  fx('stamp', 'Rubber Stamp', 'print', { cut: num('threshold', 0, 100, 48), press: num('uneven press', 0, 100, 55), ink: ink('ink', '#c3202f'), bare: pick('backing', ['see-through', 'paper']), paper: ink('paper', PAPER) }, [
    { body: `vec4 fx(vec2 uv){ return soft(uv,5.*U); }` },
    { body: `
  vec4 fx(vec2 uv){ float t=Lp(uv)+(tooth(PX/U*.8)-.5)*.12; float c=p_cut*.01; float a=smoothstep(c+.05,c-.05,t); float halo=smoothstep(c+.05,c-.02,Lp(uv+vec2(2.5)*U/uRes)); float p=p_press*.01;
    a*=mix(1.,.72+.28*halo,p)*(1.-p*.85*smoothstep(.42,.78,fbm(PX/U*.011+uSeed)))*(1.-p*.7*smoothstep(.02,.2,tooth(PX/U)-.52)); float A=O(uv).a;
    return p_bare<.5?vec4(p_ink,a*A):vec4(p_paper*mix(vec3(1),p_ink,a),A); }` }], { tags: 'ink postmark transparent' }),
  fx('cyanotype', 'Cyanotype', 'print', { expose: num('exposure', -50, 50, 0), brush: num('brushed edge', 0, 100, 55), flip: pick('from', ['positive', 'negative']) }, `
  vec4 fx(vec2 uv){ vec4 c=soft(uv,1.6*U); float l=mix(1.,lum(c.rgb),c.a); if(p_flip>.5) l=1.-l; l=clamp(con(l,.35)+p_expose*.006,0.,1.); vec3 paper=vec3(.93,.93,.86)-(tooth(PX/U)-.5)*.12; 
    vec3 k=mix(vec3(.012,.07,.2),vec3(.05,.29,.55),smoothstep(0.,.45,l)); k=mix(k,vec3(.55,.74,.85),smoothstep(.4,.8,l)); k=mix(k,paper,smoothstep(.72,1.,l)); k*=1.-.12*fbm(PX/U*.01);
    vec2 e=min(uv,1.-uv)*uRes/U; float b=p_brush*.01; float edge=min(e.x+ (vn(vec2(uv.y*60.,1.))-.5)*70.*b,e.y+(vn(vec2(uv.x*22.,4.))-.5)*50.*b)-b*48.; float in_=smoothstep(-3.,4.,edge+(tooth(PX/U*.7)-.5)*26.*b); 
    return vec4(mix(paper,k,b<.01?1.:in_),c.a); }`, { tags: 'blueprint sun print alt process' }),
  fx('typewriter', 'Typewriter', 'print', { size: num('type size', 8, 60, 17), colour: pick('ink', ['one ink', 'from photo']), ink: ink('ink', BLUE), paper: ink('paper', PAPER) }, `
  vec4 fx(vec2 uv){ vec2 s=vec2(.62,1.)*p_size*U; vec2 id=floor(PX/s),f=fract(PX/s); vec2 c=(id+.5)*s/uRes; vec4 k=soft(min(c,vec2(.999)),s.x*.4); float d=1.-mix(1.,lum(k.rgb),k.a); float g=floor(clamp(pow(d,.7),0.,.999)*16.);
    vec2 j=(h22(id)-.5)*.08; vec2 gu=vec2((g+clamp((f.x+j.x-.5)*.78+.5,.02,.98))/16.,clamp(f.y+j.y,0.,1.)); float a=texture(uExtra,gu).a*(.72+.28*h21(id+3.)); vec3 q=p_colour>.5?mix(k.rgb,k.rgb*k.rgb,.5):p_ink; return vec4(mix(mix(p_paper,q,d*d*.42),q,clamp(a*1.6,0.,1.)),k.a>.4?1.:S(uv).a); }`,
    { tags: 'ascii text code terminal', extra: { key: () => 'glyphs', draw: glyphs } }),
  fx('wordfill', 'Made of Words', 'print', { words: words('words', 'make it weird'), size: num('type size', 12, 90, 26), colour: pick('ink', ['from photo', 'one ink']), ink: ink('ink', INK), paper: ink('paper', PAPER) }, `
  vec4 fx(vec2 uv){ vec4 k=S(uv); float a=texture(uExtra,uv).a; float l=lum(k.rgb); vec3 q=p_colour>.5?p_ink:rgb(hsl(k.rgb)*vec3(1,1.15,.86)); float t=p_colour>.5?smoothstep(.98,.5,l):1.; vec4 b=soft(uv,p_size*U*.4); return vec4(mix(mix(p_paper,p_colour>.5?p_ink:b.rgb,p_colour>.5?(1.-l)*.22:.34),q,a*t),k.a); }`,
    { tags: 'text mask type calligram', extra: {
      key: (p) => `w${p.words}|${p.size}`,
      draw: (p, w, h) => {
        const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h);
        const g = c.getContext('2d')!; const u = Math.min(w, h) / 1000; const s = Math.max(4, Number(p.size) * u);
        const list = (String(p.words).trim() || 'make it weird').split(/\s+/);
        const fonts = ['"Bagel Fat One"', '"Shantell Sans Variable"', 'Georgia', '"Courier New"'];
        let y = s * 0.7, i = 0, row = 0; g.fillStyle = '#fff'; g.textBaseline = 'middle';
        while (y < h + s) {
          let x = -((row * 47) % 5) * s * 0.4; row++;
          while (x < w) { g.font = `${i % 3 ? 800 : 400} ${s * (0.86 + ((i * 7) % 5) * 0.06)}px ${fonts[(i * 5 + row) % 4]}`; const t = list[i % list.length]; g.fillText(t, x, y); x += g.measureText(t).width + s * 0.26; i++; }
          y += s * 0.94;
        }
        return c;
      } } }),
  fx('led', 'LED Wall', 'print', { size: num('pitch', 6, 50, 14), glow: num('glow', 0, 100, 60) }, `
  vec4 fx(vec2 uv){ float s=p_size*U; vec2 id=floor(PX/s)+.5,f=PX/s-id; vec4 k=soft(id*s/uRes,s*.35); vec3 c=pow(k.rgb,vec3(1.3))*1.25; float d=length(f); float m=smoothstep(.42,.30,d),core=smoothstep(.3,.0,d); vec3 r=vec3(.018,.018,.024)+c*m*(.8+.6*core)+c*exp(-d*d*7.)*p_glow*.006; return vec4(r,S(uv).a); }`, { tags: 'dot matrix screen stadium' }),
  fx('popart', 'Comic Panel', 'print', { size: num('dot size', 5, 40, 12), line: num('ink line', 0, 100, 55), pop: num('colour pop', 0, 100, 60) }, [
    { body: `vec4 fx(vec2 uv){ return soft(uv,7.*U); }` }, { body: `${inkTex}
  vec4 fx(vec2 uv){ vec4 c=S(uv); vec3 h=hsl(c.rgb); h.y=clamp(h.y*(1.+p_pop*.018),0.,1.); float l=h.z; vec3 flat_=rgb(vec3(h.x,h.y,l>.72?.94:l>.42?.62:.34)); vec3 dark=rgb(vec3(h.x,h.y,l>.72?.72:l>.42?.44:.16)); float s=p_size*U; vec2 q=rot(.5)*PX/s; vec2 f=fract(q)-.5; float t=fract(clamp((l-.12)/.3,0.,2.99)); float dt=smoothstep(.06,-.06,length(f)-.62*sqrt(1.-t));
    vec3 r=mix(flat_,dark,dt); float e=length(grad(uv,2.2*U)); r=mix(r,vec3(.07,.06,.09),smoothstep(.62-p_line*.005,.78-p_line*.005,e+(.3-l)*.5*step(l,.16))); return vec4(r*mix(.97,1.,inky(PX,.2)),O(uv).a); }` }], { tags: 'comic cel lichtenstein cartoon' }),
  fx('newsclip', 'Newsprint', 'print', { size: num('screen size', 5, 30, 9), age: num('yellowing', 0, 100, 45), ghost: num('show-through', 0, 100, 35) }, `${inkTex}${cellDot}
  vec4 fx(vec2 uv){ float a=dotc(uv,p_size*U,.785,vec3(.2126,.7152,.0722),0); vec3 p=mix(vec3(.87,.86,.82),vec3(.86,.76,.55),p_age*.01*(.7+.6*fbm(PX/U*.006)))-(tooth(PX/U*.8)-.5)*.16; vec2 b=vec2(1.-uv.x,uv.y); float row=smoothstep(.5,.62,fract(PX.y/U/15.))*step(.36,vn(vec2(b.x*170.,floor(PX.y/U/15.)*9.))); p*=1.-row*.10*p_ghost*.01*step(fract(b.x*3.),.92); return vec4(mix(p,vec3(.13,.12,.13),a*.88*inky(PX,.5)),S(uv).a); }`, { tags: 'newspaper clipping old' }),
  fx('tri', 'Overprint', 'print', { ink1: ink('one', '#ffd21f'), ink2: ink('two', PINK), ink3: ink('three', '#17a2d8'), slip: num('slip', 0, 80, 26), stock: ink('paper', PAPER) }, `${inkTex}
  vec4 fx(vec2 uv){ vec2 d=p_slip*U/uRes; float a=1.-Lp(clamp(uv+d*vec2(-1,.2),0.,1.)),b=1.-Lp(uv),c=1.-Lp(clamp(uv+d*vec2(.8,.6),0.,1.)); vec3 r=mul(mul(mul(p_stock,p_ink1,smoothstep(.1,.75,a)*inky(PX,.25)),p_ink2,smoothstep(.2,.9,b)*inky(PX+9.,.25)),p_ink3,smoothstep(.3,1.,c)*inky(PX+50.,.25)); return vec4(r,S(uv).a); }`, { tags: 'multiply layers misprint' }),
];
