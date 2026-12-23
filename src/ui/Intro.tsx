/** A dark room. Your cursor is the torch. The letters and creatures are really there: they catch it, throw shadows and get shoved about. */
import { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { Label } from './bits';

const RIM = { uTorch: { value: new T.Vector3() }, uRim: { value: 1 }, uGlow: { value: new T.Color('#ffc780') } };
function glow(m: T.MeshPhysicalMaterial) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, RIM);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTorch,uGlow; uniform float uRim;')
      .replace('#include <opaque_fragment>', `{ vec3 tl=uTorch+vViewPosition; float at=1./(1.+dot(tl.xy,tl.xy)*.07); vec2 nx=normal.xy/(length(normal.xy)+1e-4); float side=smoothstep(-.1,1.,dot(nx,normalize(tl.xy+1e-4))); float fr=pow(clamp(length(normal.xy),0.,1.),3.2); outgoingLight+=mix(uGlow,diffuseColor.rgb*2.2,.6)*fr*side*at*2.*uRim; }\n#include <opaque_fragment>`);
  };
  return m;
}
/** Blow up a flat picture into a cushion: height comes from how far each point is from the outline. */
function inflate(src: CanvasImageSource, w: number, h: number, size: number, fat: number, gloss: number): T.Group {
  const c = document.createElement('canvas'), k = 512 / Math.max(w, h); c.width = Math.round(w * k) + 16; c.height = Math.round(h * k) + 16; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(src, 8, 8, c.width - 16, c.height - 16);
  const N = 150, asp = c.width / c.height, nx = asp >= 1 ? N : Math.round(N * asp), ny = asp >= 1 ? Math.round(N / asp) : N; const px = g.getImageData(0, 0, c.width, c.height).data; const ins = new Float32Array((nx + 1) * (ny + 1));
  for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) { const i = (Math.min(c.height - 1, Math.round((y / ny) * (c.height - 1))) * c.width + Math.min(c.width - 1, Math.round((x / nx) * (c.width - 1)))) * 4 + 3; ins[y * (nx + 1) + x] = px[i] > 110 ? 1e3 : 0; }
  const W1 = nx + 1, D = Math.SQRT2, at = (x: number, y: number) => (x < 0 || y < 0 || x > nx || y > ny ? 0 : ins[y * W1 + x]);
  for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) if (ins[y * W1 + x]) ins[y * W1 + x] = Math.min(ins[y * W1 + x], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + D, at(x + 1, y - 1) + D);
  for (let y = ny; y >= 0; y--) for (let x = nx; x >= 0; x--) if (ins[y * W1 + x]) ins[y * W1 + x] = Math.min(ins[y * W1 + x], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + D, at(x - 1, y + 1) + D);
  const R = N * fat; let z: Float32Array = ins.map((d) => { const t = Math.min(1, Math.max(0, d - 0.6) / R); return Math.sqrt(1 - (1 - t) * (1 - t)) * R; });
  for (let p = 0; p < 6; p++) { const o = z.slice(); for (let y = 1; y < ny; y++) for (let x = 1; x < nx; x++) { const i = y * W1 + x; o[i] = (z[i] * 2 + z[i - 1] + z[i + 1] + z[i - W1] + z[i + W1]) / 6; } z = o; }
  z = z.map((v, i) => v * Math.min(1, Math.max(0, ins[i] - 0.4) / 2.4));
  const sw = asp >= 1 ? size : size * asp, sh = asp >= 1 ? size / asp : size, cell = sw / nx; const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  const mat = glow(new T.MeshPhysicalMaterial({ map: tex, alphaTest: 0.5, roughness: 0.42 - gloss * 0.2, clearcoat: gloss, clearcoatRoughness: 0.12, side: T.DoubleSide }));
  const grp = new T.Group();
  for (const s of [1, -1]) { const geo = new T.PlaneGeometry(sw, sh, nx, ny), P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, z[i] * cell * s); geo.computeVertexNormals(); const m = new T.Mesh(geo, mat); m.castShadow = s > 0; m.receiveShadow = true; grp.add(m); }
  return grp;
}
function letter(ch: string, col: string) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!; g.font = '430px "Bagel Fat One"'; const m = g.measureText(ch); const w = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight), h = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
  c.width = w; c.height = h; const q = c.getContext('2d')!; q.font = '430px "Bagel Fat One"'; q.fillStyle = col; q.fillText(ch, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent); return { c, w, h, drop: m.actualBoundingBoxDescent };
}

interface Body { o: T.Group; hx: number; hy: number; hz: number; x: number; y: number; vx: number; vy: number; r: number; vr: number; hr: number; tx: number; ty: number; rad: number; wait: number; ph: number }
/** What's hiding in the dark. Each pal is [picture, x, y, size, lean], places are -1..1 across the window. */
type Pal = [string, number, number, number, number];
interface Room { id: string; say: string; pals: Pal[]; inks: string[]; wall: string; torch: string; rim: string; /** 0 = springs back smartly, 1 = drifts about weightless */ float: number; bubbles?: string }
const REST = ['#ff4a30', '#ffc21f', '#2f63e0', '#ff7db8', '#23a36c', '#ff4a30'], F = '/art/stickers/';
const ROOMS: Room[] = [
  { id: 'critters', say: 'make it weird', wall: '#d9cfb9', torch: '#ffe2b4', rim: '#ffc780', float: 0, inks: REST, pals: [['cat-pink', -0.8, -0.5, 2.5, -0.12], ['star-face', 0.76, 0.56, 2.2, 0.2], ['tomato', -0.72, 0.6, 1.9, -0.2], ['trex', 0.8, -0.52, 2.5, 0.08], ['fish-starburst', 0.22, 0.74, 1.9, -0.1], ['monkey-red', -0.47, -0.72, 1.8, 0.16], ['worm-1', 0.47, -0.76, 2.1, -0.08], ['tiger-leap', -0.24, 0.76, 2, 0.1]] },
  { id: 'museum', say: 'please touch the art', wall: '#7d2a35', torch: '#ffe6bd', rim: '#ffd592', float: 0.1, inks: ['#e8b84a', '#f2d58c', '#e8b84a', '#f2d58c', '#e8b84a', '#f2d58c'], pals: [['ducreux', -0.76, -0.36, 3.7, -0.08], ['mona-lisa', 0.79, -0.4, 3.3, 0.07], ['pearl-earring', 0.74, 0.56, 2.7, 0.12], ['vangogh', -0.7, 0.58, 2.7, -0.12], ['hare', 0.42, -0.7, 2, 0.1], ['rhino', 0.02, 0.76, 2.6, -0.05], ['ermine', -0.42, -0.72, 2.1, 0.06]] },
  { id: 'sea', say: 'something down here is smiling', wall: '#2f7f95', torch: '#c9fff2', rim: '#8affea', float: 0.75, bubbles: '#bff7ff', inks: ['#ff7a5c', '#ffd35c', '#6fe3d2', '#ff9ec7', '#ffd35c', '#ff7a5c'], pals: [['fish-ok', -0.72, 0.5, 2.6, 0.12], ['shark-toilet', 0.78, -0.4, 3, 0.1], ['fish-starburst', 0.68, 0.58, 2.4, -0.18], ['frog', -0.74, -0.52, 2.6, -0.1], ['fishman-run', 0.05, 0.76, 2.2, 0.1], ['worm-4', 0.4, -0.74, 1.8, 0.4], ['dragon-blue', -0.4, -0.74, 2.1, -0.15]] },
  { id: 'space', say: 'nobody can hear you glue', wall: '#23244f', torch: '#e6ecff', rim: '#a9b8ff', float: 1, bubbles: '#ffffff', inks: ['#e9edf8', '#ff7a5c', '#e9edf8', '#8ea2ff', '#e9edf8', '#ffd35c'], pals: [['astronaut', 0.72, 0.42, 3.4, -0.2], ['@/art/pictures/blue-marble.webp', -0.72, 0.48, 3.2, 0.1], ['trex', -0.74, -0.52, 2.4, -0.5], ['nugget', 0.4, -0.72, 1.6, 0.6], ['monster-eye', 0.8, -0.5, 2.2, 0.3], ['star-face', 0.05, 0.78, 1.8, -0.2], ['tomato', -0.36, -0.74, 1.5, 0.9]] },
  { id: 'drawer', say: 'mind the scissors', wall: '#c58a4c', torch: '#fff0cf', rim: '#ffe0a8', float: 0, inks: ['#2f49d1', '#ff4a30', '#fbf6e6', '#23a36c', '#ffc21f', '#2f49d1'], pals: [['@/art/props/tape.webp', -0.76, 0.52, 2.7, -0.3], ['@/art/props/crayon.webp', 0.77, -0.42, 3.4, 0.3], ['@/art/props/pin.webp', 0.4, -0.74, 1.6, 0.5], ['@/art/props/torch.webp', -0.74, -0.48, 3.1, 0.2], ['@/art/props/letters.webp', 0.74, 0.54, 2.8, 0.1], ['@/art/props/ring.webp', -0.36, -0.74, 1.4, 0], ['@/art/props/papers.webp', 0.04, 0.78, 2.5, -0.2]] },
];

export default function Intro(props: { first: boolean; leaving: boolean; onEnter: (how: 'open' | 'photo') => void }) {
  /* a different room each visit, starting with the critters */
  const [n, setN] = useState(() => { let i = 0; try { i = (Number(localStorage.getItem('binkli-room') ?? -1) + 1) % ROOMS.length; } catch { /* private window */ } const h = ROOMS.findIndex((r) => location.hash.includes(r.id)); return h < 0 ? i : h; });
  useEffect(() => { try { localStorage.setItem('binkli-room', String(n)); } catch { /* fine */ } }, [n]);
  return <Scene key={n} room={ROOMS[n]} {...props} onNext={() => setN((n + 1) % ROOMS.length)} />;
}
function Scene({ room, first, leaving, onEnter, onNext }: { room: Room; first: boolean; leaving: boolean; onEnter: (how: 'open' | 'photo') => void; onNext: () => void }) {
  const host = useRef<HTMLCanvasElement>(null), out = useRef(leaving); out.current = leaving; const [flat, setFlat] = useState(false);
  useEffect(() => {
    const cv = host.current!; let r: T.WebGLRenderer; try { r = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); } catch { setFlat(true); return; }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let dead = false, raf = 0;
    r.setPixelRatio(Math.min(devicePixelRatio, 1.75)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    const scene = new T.Scene(); scene.background = new T.Color('#050409'); const cam = new T.PerspectiveCamera(34, 1, 0.1, 60); cam.position.z = 15;
    RIM.uGlow.value.set(room.rim); const load = new T.TextureLoader(); const crumple = load.load('/art/paper/crumple.webp'); crumple.wrapS = crumple.wrapT = T.MirroredRepeatWrapping; crumple.repeat.set(1.5, 1.5);
    // the packed map has normal x/y in RG and cavity in B; rebuild z so three can use it
    const wallMat = new T.MeshStandardMaterial({ color: room.wall, roughness: 0.95, normalMap: crumple, normalScale: new T.Vector2(1, -1) });
    wallMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0', 'vec3( texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0, 1.15 )')); };
    const wall = new T.Mesh(new T.PlaneGeometry(60, 40), wallMat); wall.position.z = -1.7; wall.receiveShadow = true; scene.add(wall);
    const amb = new T.HemisphereLight('#aab6ff', '#3a2a40', 0.11); scene.add(amb); const sun = new T.DirectionalLight('#fff4e0', 0); sun.position.set(-4, 6, 9); scene.add(sun);
    const spot = new T.SpotLight(room.torch, 150, 0, 0.8, 1, 1.75); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.radius = 6; spot.shadow.bias = -0.0008; spot.shadow.normalBias = 0.03; spot.shadow.camera.near = 1; spot.shadow.camera.far = 16; scene.add(spot, spot.target);
    const bodies: Body[] = []; let vw = 10, vh = 8;
    const put = (b: Body, hx: number, hy: number) => { b.hx = hx; b.hy = hy; };
    const letters: { b: Body; w: number; drop: number }[] = [], pals: { b: Body; f: Pal }[] = [];
    const body = (o: T.Group, rad: number, hr: number, hz: number, wait: number): Body => { const b = { o, hx: 0, hy: 0, hz, x: 0, y: 14, vx: 0, vy: 0, r: hr + (Math.random() - 0.5) * 2, vr: 0, hr, tx: 0, ty: 0, rad, wait, ph: Math.random() * 9 }; bodies.push(b); scene.add(o); return b; };
    const size = () => {
      const w = innerWidth, h = innerHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); vh = 2 * Math.tan((34 * Math.PI) / 360) * 15; vw = vh * cam.aspect; const tall = cam.aspect < 0.9;
      const total = letters.reduce((s, l) => s + l.w, 0) * 0.94, k = Math.min(1, (vw * (tall ? 0.9 : 0.62)) / (total || 1)); let x = (-total * k) / 2; for (const l of letters) { const lw = l.w * 0.94 * k; put(l.b, x + lw / 2, 0.62 + (l.b.ph % 1) * 0.12 - l.drop * k); l.b.o.scale.setScalar(k); x += lw; }
      for (const { b, f } of pals) { const s = tall ? 0.62 : Math.min(1, vw / 15); b.o.scale.setScalar(s); put(b, f[1] * (vw / 2) * (tall ? 0.86 : 0.98), f[2] * (vh / 2) * (tall ? 0.94 : 0.88)); }
    };
    void (async () => {
      await document.fonts.load('400 40px "Bagel Fat One"', 'Binkli').catch(() => null); if (dead) return;
      [...'Binkli'].forEach((ch, i) => { const l = letter(ch, room.inks[i]); const s = 3.7 / 330; const o = inflate(l.c, l.w, l.h, Math.max(l.w, l.h) * s, 0.15, 1); letters.push({ b: body(o, 1.15, (i % 2 ? 1 : -1) * 0.07, 0.5, 0.15 + i * 0.09), w: l.w * s + 0.2, drop: ((330 + 2 * l.drop - l.h) * s) / 2 }); }); size();
      await Promise.all(room.pals.map(async (f, i) => {
        const im = new Image(); im.src = f[0][0] === '@' ? f[0].slice(1) : `${F}${f[0]}.webp`; try { await im.decode(); } catch { return; } if (dead) return; let src: CanvasImageSource = im;
        if (f[0].includes('marble')) { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!; g.arc(256, 256, 252, 0, 7); g.clip(); g.drawImage(im, 22, 22, im.naturalWidth - 44, im.naturalHeight - 44, 0, 0, 512, 512); src = c; }
        const w = src instanceof HTMLCanvasElement ? 512 : im.naturalWidth, h = src instanceof HTMLCanvasElement ? 512 : im.naturalHeight, o = inflate(src, w, h, f[3], f[0].includes('marble') ? 0.5 : 0.17, 0.75); pals.push({ b: body(o, f[3] * 0.45, f[4], -0.25, 0.7 + i * 0.1), f }); size();
      }));
    })();
    const motes: { m: T.Mesh; v: number; p: number }[] = [];
    if (room.bubbles) { const sea = room.id === 'sea', geo = new T.SphereGeometry(1, sea ? 20 : 6, sea ? 14 : 4), mat = sea ? glow(new T.MeshPhysicalMaterial({ color: room.bubbles, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.34 })) : new T.MeshBasicMaterial({ color: room.bubbles, transparent: true, opacity: 0.8 }); for (let i = 0; i < (sea ? 34 : 130); i++) { const m = new T.Mesh(geo, mat); m.scale.setScalar(sea ? 0.05 + Math.random() ** 2 * 0.24 : 0.008 + Math.random() ** 3 * 0.03); m.position.set((Math.random() - 0.5) * 22, (Math.random() - 0.5) * 12, sea ? Math.random() * 2.2 - 0.6 : -1.6); motes.push({ m, v: sea ? 0.35 + m.scale.x * 3 : 0.03, p: Math.random() * 9 }); scene.add(m); } }
    const ptr = { x: 0, y: 0, vx: 0, vy: 0, live: false }, torch = new T.Vector3(0, 2, 0);
    const mv = (e: PointerEvent) => { const x = (e.clientX / innerWidth - 0.5) * vw, y = -(e.clientY / innerHeight - 0.5) * vh; ptr.vx = x - ptr.x; ptr.vy = y - ptr.y; ptr.x = x; ptr.y = y; ptr.live = true; };
    addEventListener('pointermove', mv); addEventListener('pointerdown', mv); addEventListener('resize', size); size();
    let t0 = performance.now(), t = 0, bye = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min(0.033, (now - t0) / 1000); t0 = now; t += dt; if (out.current) bye += dt;
      const gx = ptr.live ? ptr.x : Math.sin(t * 0.7) * vw * 0.3, gy = ptr.live ? ptr.y : Math.sin(t * 1.13 + 1) * vh * 0.2 + 0.4; const k = 1 - Math.exp(-dt * 11); torch.x += (gx - torch.x) * k; torch.y += (gy - torch.y) * k;
      const on = Math.min(1, bye / 0.45); spot.position.set(torch.x * 0.93, torch.y * 0.93 + 0.4, 6.4); spot.target.position.set(torch.x, torch.y, -1.7); spot.intensity = 150 * (1 - on * 0.7); amb.intensity = 0.11 + on * 2.4; sun.intensity = on * 2.2; RIM.uRim.value = 1 - on;
      cam.position.x = torch.x * 0.05; cam.position.y = torch.y * 0.05; cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); RIM.uTorch.value.set(torch.x, torch.y, 1.6).applyMatrix4(cam.matrixWorldInverse);
      for (const b of bodies) {
        if (t < b.wait) { b.o.visible = false; continue; } b.o.visible = true;
        if (calm) { b.x = b.hx; b.y = b.hy; b.r = b.hr; } else {
          const fl = room.float, bob = Math.sin(t * (1.1 - fl * 0.5) + b.ph) * (0.09 + fl * 0.16), sway = Math.sin(t * 0.43 + b.ph * 3) * fl * 0.16, K = 26 - fl * 20, D = 5.2 - fl * 1.7; let ax = (b.hx + sway - b.x) * K - b.vx * D, ay = (b.hy + bob - b.y) * K - b.vy * D, ar = (b.hr + sway * 0.8 - b.r) * (20 - fl * 17) - b.vr * (3.6 - fl * 1.6); if (bye > 0.5) { ax = b.vx * 0.4 + b.hx * 5; ay = -34; }
          const dx = b.x - gx, dy = b.y - gy, d = Math.hypot(dx, dy) + 1e-3, reach = b.rad * b.o.scale.x + 0.3; if (ptr.live && d < reach && !bye) { const p = (1 - d / reach) * 130; ax += (dx / d) * p + ptr.vx * 60; ay += (dy / d) * p + ptr.vy * 60; ar += (dx * ptr.vy - dy * ptr.vx) * 90; }
          b.vx += ax * dt; b.vy += ay * dt; b.vr += ar * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
        }
        const e = 1 - Math.exp(-dt * 7); b.tx += (Math.max(-0.5, Math.min(0.5, -(torch.y - b.y) * 0.05 - b.vy * 0.05)) - b.tx) * e; b.ty += (Math.max(-0.4, Math.min(0.4, (torch.x - b.x) * 0.028 + b.vx * 0.04)) - b.ty) * e; b.o.position.set(b.x, b.y, b.hz); b.o.rotation.set(b.tx, b.ty, b.r);
      }
      for (const q of motes) { if (room.id === 'sea') { q.m.position.y += q.v * dt; q.m.position.x += Math.sin(t * 1.6 + q.p) * dt * 0.12; if (q.m.position.y > 6.4) q.m.position.y = -6.4; } else q.m.position.x = ((q.m.position.x + q.v * dt + 11) % 22) - 11; }
      ptr.vx *= 0.8; ptr.vy *= 0.8; r.render(scene, cam);
    };
    raf = requestAnimationFrame(loop);
    return () => { dead = true; cancelAnimationFrame(raf); removeEventListener('pointermove', mv); removeEventListener('pointerdown', mv); removeEventListener('resize', size); scene.traverse((o) => { if (o instanceof T.Mesh) { o.geometry.dispose(); const m = o.material as T.MeshStandardMaterial; m.map?.dispose(); m.dispose(); } }); crumple.dispose(); r.dispose(); };
  }, [room]);
  return (
    <div className="intro" data-leaving={leaving} data-flat={flat}>
      <canvas ref={host} />
      {flat && <h1>Binkli</h1>}
      <div className="intro-words"><p>{room.say}</p><div className="row"><Label tone="red" size={52} onClick={() => onEnter('open')}>{first ? 'lights on' : 'open my notebook'}</Label><Label tone="black" size={52} onClick={() => onEnter('photo')}>start with a photo</Label></div><button type="button" className="another" onClick={onNext}>shine it somewhere else</button></div>
    </div>
  );
}
