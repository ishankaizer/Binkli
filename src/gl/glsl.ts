/** Shared GLSL. `HEAD` opens every fragment shader; `KIT` is the effect-author toolkit. */
export const HEAD = `#version 300 es
precision highp float;
precision highp int;
in vec2 v; out vec4 o;
`;

export const NOISE = `
#define TAU 6.2831853
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec3 h23(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
`;

export const KIT = `
uniform sampler2D uSrc, uOrig, uTooth, uCrumple, uExtra;
uniform vec2 uRes; uniform float uSeed; uniform float uSmall;
/* px-per-unit: every size in an effect is in thousandths of the short side, so preview == export */
#define U (min(uRes.x,uRes.y)*.001*max(1.,uSmall))
#define PX (uv*uRes)
vec4 S(vec2 uv){ vec4 c=texture(uSrc,uv); return vec4(c.a>.002?c.rgb/c.a:vec3(0),c.a); }
vec4 O(vec2 uv){ vec4 c=texture(uOrig,uv); return vec4(c.a>.002?c.rgb/c.a:vec3(0),c.a); }
vec4 inb(vec2 uv){ vec2 b=step(vec2(0),uv)*step(uv,vec2(1)); return S(uv)*vec4(1,1,1,b.x*b.y); }
float L(vec2 uv){ return lum(S(uv).rgb); }
/* luminance over white, for effects that lay ink on paper */
float Lp(vec2 uv){ vec4 c=S(uv); return mix(1.,lum(c.rgb),c.a); }
float con(float x,float k){ return clamp((x-.5)*(1.+k)+.5,0.,1.); }
float tooth(vec2 px){ return texture(uTooth,px/512.).b; }
vec3 hsl(vec3 c){ float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),d=mx-mn,l=(mx+mn)*.5,h=0.,s=0.;
  if(d>1e-4){ s=d/(1.-abs(2.*l-1.)+1e-4); h=mx==c.r?mod((c.g-c.b)/d,6.):mx==c.g?(c.b-c.r)/d+2.:(c.r-c.g)/d+4.; h/=6.; } return vec3(h,s,l); }
vec3 rgb(vec3 c){ vec3 r=clamp(abs(mod(c.x*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.); return c.z+c.y*(r-.5)*(1.-abs(2.*c.z-1.)); }
vec2 grad(vec2 uv,float r){ vec2 e=r/uRes; float a=L(uv-e),b=L(uv+vec2(e.x,-e.y)),c=L(uv+vec2(-e.x,e.y)),d=L(uv+e);
  float x1=L(uv-vec2(e.x,0)),x2=L(uv+vec2(e.x,0)),y1=L(uv-vec2(0,e.y)),y2=L(uv+vec2(0,e.y));
  return vec2((b+2.*x2+d)-(a+2.*x1+c),(c+2.*y2+d)-(a+2.*y1+b)); }
vec4 soft(vec2 uv,float r){ vec4 s=texture(uSrc,uv)*2.; float w=2.; for(int i=0;i<14;i++){ float a=float(i)*2.39996,q=sqrt((float(i)+.5)/14.); s+=texture(uSrc,uv+vec2(cos(a),sin(a))*q*r/uRes); w+=1.; }
  s/=w; return vec4(s.a>.002?s.rgb/s.a:vec3(0),s.a); }
`;
