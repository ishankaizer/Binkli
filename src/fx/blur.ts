/** Everything that goes soft. */
import { fx, num, pick, ink, ramp } from './types';
import { RAMPS } from './ramp';

export const gauss = (r: string, dir: string, src = 'uSrc') => `
  vec4 fx(vec2 uv){ float r=${r}*U; vec2 d=${dir}*r/uRes/12.; vec4 s=vec4(0); float w=0.; for(int i=-12;i<=12;i++){ float x=float(i),g=exp(-x*x/52.); s+=texture(${src},uv+d*x)*g; w+=g; } s/=w; return vec4(s.a>.002?s.rgb/s.a:vec3(0),s.a); }`;
/** Separable and doubled, so very large radii stay smooth instead of showing the sampling grid. */
const four = (r: string, x = '1.', y = '1.') => [`${r}*.45*${x}`, `${r}*.45*${y}`, `${r}*${x}`, `${r}*${y}`].map((q, i) => ({ body: gauss(q, i % 2 ? 'vec2(0,1)' : 'vec2(1,0)') }));
const keep = { body: 'vec4 fx(vec2 uv){ vec4 c=S(uv),k=O(uv); return vec4(c.a>.002?c.rgb:k.rgb,p_edge>.5?k.a:c.a); }' };

export const BLUR = [
  fx('blur', 'Gaussian Blur', 'blur', { radius: num('radius', 0, 300, 24, 0.5, 2.2), dir: pick('direction', ['both ways', 'sideways', 'up and down']), edge: pick('outline', ['blurs too', 'stays sharp']) },
    [...four('p_radius', '(p_dir==2.?0.:1.)', '(p_dir==1.?0.:1.)'), keep]),
  fx('lens', 'Lens Blur', 'blur', { radius: num('radius', 0, 160, 34, 0.5, 2), glow: num('bright spots', 0, 100, 60), blades: pick('aperture', ['round', '5 blades', '6 blades', '8 blades']) }, [{ body: `
    vec4 fx(vec2 uv){ float r=p_radius*U; vec3 s=vec3(0); float w=0.,al=0.; float n=p_blades<.5?0.:p_blades<1.5?5.:p_blades<2.5?6.:8.; for(int i=0;i<110;i++){ float a=float(i)*2.39996,q=sqrt((float(i)+.5)/110.); if(n>0.){ float k=TAU/n; q*=cos(k*.5)/cos(mod(a+.3,k)-k*.5); } vec4 c=texture(uSrc,uv+vec2(cos(a),sin(a))*q*r/uRes); float l=lum(c.rgb); float g=1.+pow(l,5.)*p_glow*.35; s+=c.rgb*g; al+=c.a*g; w+=g; } return vec4(al>.002?s/al:vec3(0),al/w); }` },
    { body: 'vec4 fx(vec2 uv){ return soft(uv,p_radius*U*.11+.01); }' }]),
  fx('fadeblur', 'Progressive Blur', 'blur', { radius: num('radius', 0, 200, 60, 0.5, 2), from: pick('blurs towards', ['bottom', 'top', 'left', 'right', 'edges', 'middle']), start: num('starts at', 0, 100, 35), ease: num('fade length', 5, 100, 55) }, [1, 0, 1, 0].map((h, i) => ({ body: `
    vec4 fx(vec2 uv){ int m=int(p_from); vec2 e=abs(uv-.5)*2.; float t=m==0?uv.y:m==1?1.-uv.y:m==2?1.-uv.x:m==3?uv.x:m==4?length(e)/1.2:1.-length(e)/1.2; float k=smoothstep(p_start*.01,p_start*.01+p_ease*.01,t); vec2 d=${h ? 'vec2(1,0)' : 'vec2(0,1)'}*p_radius*${i < 2 ? '.45' : '1.'}*U*k/uRes/12.; vec4 s=vec4(0); float w=0.; for(int i=-12;i<=12;i++){ float g=exp(-float(i*i)/52.); s+=texture(uSrc,uv+d*float(i))*g; w+=g; } s/=w; return vec4(s.a>.002?s.rgb/s.a:vec3(0),s.a); }` }))),
  fx('spinblur', 'Spin Blur', 'blur', { amount: num('spin', 0, 120, 26, 0.5, 1.6), cx: num('centre x', 0, 100, 50), cy: num('centre y', 0, 100, 50), hold: num('sharp middle', 0, 100, 22) }, `
    vec4 fx(vec2 uv){ vec2 A=vec2(uRes.x/uRes.y,1.),c=vec2(p_cx,p_cy)*.01,d=(uv-c)*A; float k=smoothstep(p_hold*.006,p_hold*.006+.3,length(d)); vec4 s=vec4(0); float j=h21(PX)-.5; for(int i=0;i<48;i++){ float t=(float(i)+j)/47.-.5; s+=texture(uSrc,c+rot(radians(p_amount)*t*k)*d/A); } s/=48.; return vec4(s.a>.002?s.rgb/s.a:vec3(0),s.a); }`),
  fx('frost', 'Frosted Glass', 'blur', { amount: num('frost', 0, 100, 40, 0.5, 1.5), size: num('grain of the glass', 1, 40, 5, 0.5, 1.5), shine: num('sheen', 0, 100, 25) }, [{ body: `
    vec4 fx(vec2 uv){ vec4 s=vec4(0); vec2 q=PX/(p_size*U); for(int i=0;i<10;i++){ vec2 o=vec2(vn(q+float(i)*17.3),vn(q+float(i)*31.7+5.))-.5; s+=texture(uSrc,uv+o*p_amount*2.6*U/uRes); } s/=10.; return vec4(s.a>.002?s.rgb/s.a:vec3(0),s.a); }` }, { body: `
    vec4 fx(vec2 uv){ vec4 c=soft(uv,1.2*U); vec2 q=PX/(p_size*U); float n=vn(q)-vn(q+vec2(.5,.7)); return vec4(c.rgb+n*p_shine*.0022+p_shine*.0009,c.a); }` }]),
];

export const GRADMAP = fx('gradmap', 'Gradient Map', 'colour', { map: ramp('gradient', RAMPS[0].v), punch: num('contrast', -60, 150, 15), soften: num('soften first', 0, 200, 0, 0.5, 2.2), slide: num('slide', -100, 100, 0), repeat: num('repeat', 1, 8, 1, 0.1), grain: num('grain', 0, 100, 0) },
  [...four('p_soften'), { body: `vec4 fx(vec2 uv){ vec4 k=S(uv); float t=con(lum(k.rgb),p_punch*.01)*p_repeat+p_slide*.01; if(p_repeat>1.||abs(p_slide)>0.) t=1.-abs(mod(t,2.)-1.); t+=(h21(floor(PX/max(1.,1.3*U))+uSeed)-.5)*p_grain*.006; vec3 c=texture(p_map,vec2(clamp(t,0.,1.)*.996+.002,.5)).rgb; return vec4(c,p_soften>0.?O(uv).a:k.a); }` }]);
export const AURA_INKS = [ink('left glow', '#ff4fa0'), ink('right glow', '#ff9a1f'), ink('crown', '#6a5cff')] as const;
