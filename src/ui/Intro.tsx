/** A dark room. Your cursor is the torch. The letters and creatures are really there: they catch it, throw shadows and get shoved about. */
import { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { Label } from './bits';

const RIM = { uTorch: { value: new T.Vector3() }, uRim: { value: 1 } };
function glow(m: T.MeshPhysicalMaterial) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, RIM);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTorch; uniform float uRim;')
      .replace('#include <opaque_fragment>', `{ vec3 tl=uTorch+vViewPosition; float at=1./(1.+dot(tl.xy,tl.xy)*.07); vec2 nx=normal.xy/(length(normal.xy)+1e-4); float side=smoothstep(-.1,1.,dot(nx,normalize(tl.xy+1e-4))); float fr=pow(clamp(length(normal.xy),0.,1.),3.2); outgoingLight+=mix(vec3(1.,.78,.5),diffuseColor.rgb*2.2,.6)*fr*side*at*2.*uRim; }\n#include <opaque_fragment>`);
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
const CRITTERS: [string, number, number, number, number][] = [['cat-pink', -0.74, -0.52, 2.5, -0.12], ['star-face', 0.76, 0.56, 2.2, 0.2], ['tomato', -0.72, 0.6, 1.9, -0.2], ['trex', 0.72, -0.56, 2.5, 0.08], ['fish-starburst', 0.22, 0.74, 1.9, -0.1], ['monkey-red', -0.27, -0.76, 1.8, 0.16], ['worm-1', 0.28, -0.8, 2.1, -0.08], ['tiger-leap', -0.24, 0.76, 2, 0.1]];

export default function Intro({ first, leaving, onEnter }: { first: boolean; leaving: boolean; onEnter: (how: 'open' | 'photo') => void }) {
  const host = useRef<HTMLCanvasElement>(null), out = useRef(leaving); out.current = leaving; const [flat, setFlat] = useState(false);
  useEffect(() => {
    const cv = host.current!; let r: T.WebGLRenderer; try { r = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); } catch { setFlat(true); return; }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let dead = false, raf = 0;
    r.setPixelRatio(Math.min(devicePixelRatio, 1.75)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    const scene = new T.Scene(); scene.background = new T.Color('#050409'); const cam = new T.PerspectiveCamera(34, 1, 0.1, 60); cam.position.z = 15;
    const load = new T.TextureLoader(); const crumple = load.load('/art/paper/crumple.webp'); crumple.wrapS = crumple.wrapT = T.MirroredRepeatWrapping; crumple.repeat.set(1.5, 1.5);
    // the packed map has normal x/y in RG and cavity in B; rebuild z so three can use it
    const wallMat = new T.MeshStandardMaterial({ color: '#d9cfb9', roughness: 0.95, normalMap: crumple, normalScale: new T.Vector2(1, -1) });
    wallMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0', 'vec3( texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0, 1.15 )')); };
    const wall = new T.Mesh(new T.PlaneGeometry(60, 40), wallMat); wall.position.z = -1.7; wall.receiveShadow = true; scene.add(wall);
    const amb = new T.HemisphereLight('#aab6ff', '#3a2a40', 0.11); scene.add(amb); const sun = new T.DirectionalLight('#fff4e0', 0); sun.position.set(-4, 6, 9); scene.add(sun);
    const spot = new T.SpotLight('#ffe2b4', 150, 0, 0.8, 1, 1.75); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.radius = 6; spot.shadow.bias = -0.0008; spot.shadow.normalBias = 0.03; spot.shadow.camera.near = 1; spot.shadow.camera.far = 16; scene.add(spot, spot.target);
    const bodies: Body[] = []; let vw = 10, vh = 8;
    const put = (b: Body, hx: number, hy: number) => { b.hx = hx; b.hy = hy; };
    const letters: { b: Body; w: number; drop: number }[] = [], pals: { b: Body; f: (typeof CRITTERS)[number] }[] = [];
    const body = (o: T.Group, rad: number, hr: number, hz: number, wait: number): Body => { const b = { o, hx: 0, hy: 0, hz, x: 0, y: 14, vx: 0, vy: 0, r: hr + (Math.random() - 0.5) * 2, vr: 0, hr, tx: 0, ty: 0, rad, wait, ph: Math.random() * 9 }; bodies.push(b); scene.add(o); return b; };
    const size = () => {
      const w = innerWidth, h = innerHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); vh = 2 * Math.tan((34 * Math.PI) / 360) * 15; vw = vh * cam.aspect; const tall = cam.aspect < 0.9;
      const total = letters.reduce((s, l) => s + l.w, 0) * 0.94, k = Math.min(1, (vw * (tall ? 0.9 : 0.62)) / (total || 1)); let x = (-total * k) / 2; for (const l of letters) { const lw = l.w * 0.94 * k; put(l.b, x + lw / 2, 0.35 + (l.b.ph % 1) * 0.12 - l.drop * k); l.b.o.scale.setScalar(k); x += lw; }
      for (const { b, f } of pals) { const s = tall ? 0.62 : Math.min(1, vw / 15); b.o.scale.setScalar(s); put(b, f[1] * (vw / 2) * (tall ? 0.86 : 0.98), f[2] * (vh / 2) * (tall ? 0.94 : 0.88)); }
    };
    void (async () => {
      await document.fonts.load('400 40px "Bagel Fat One"', 'Binkli').catch(() => null); if (dead) return;
      [...'Binkli'].forEach((ch, i) => { const l = letter(ch, ['#ff4a30', '#ffc21f', '#2f63e0', '#ff7db8', '#23a36c', '#ff4a30'][i]); const s = 3.7 / 330; const o = inflate(l.c, l.w, l.h, Math.max(l.w, l.h) * s, 0.15, 1); letters.push({ b: body(o, 1.15, (i % 2 ? 1 : -1) * 0.07, 0.5, 0.15 + i * 0.09), w: l.w * s + 0.2, drop: ((330 + 2 * l.drop - l.h) * s) / 2 }); }); size();
      await Promise.all(CRITTERS.map(async (f, i) => { const im = new Image(); im.src = `/art/stickers/${f[0]}.webp`; try { await im.decode(); } catch { return; } if (dead) return; const o = inflate(im, im.naturalWidth, im.naturalHeight, f[3], 0.17, 0.75); pals.push({ b: body(o, f[3] * 0.45, f[4], -0.25, 0.7 + i * 0.1), f }); size(); }));
    })();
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
          const bob = Math.sin(t * 1.1 + b.ph) * 0.09; let ax = (b.hx - b.x) * 26 - b.vx * 5.2, ay = (b.hy + bob - b.y) * 26 - b.vy * 5.2, ar = (b.hr - b.r) * 20 - b.vr * 3.6; if (bye > 0.5) { ax = b.vx * 0.4 + b.hx * 5; ay = -34; }
          const dx = b.x - gx, dy = b.y - gy, d = Math.hypot(dx, dy) + 1e-3, reach = b.rad * b.o.scale.x + 0.3; if (ptr.live && d < reach && !bye) { const p = (1 - d / reach) * 130; ax += (dx / d) * p + ptr.vx * 60; ay += (dy / d) * p + ptr.vy * 60; ar += (dx * ptr.vy - dy * ptr.vx) * 90; }
          b.vx += ax * dt; b.vy += ay * dt; b.vr += ar * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
        }
        const e = 1 - Math.exp(-dt * 7); b.tx += (Math.max(-0.5, Math.min(0.5, -(torch.y - b.y) * 0.05 - b.vy * 0.05)) - b.tx) * e; b.ty += (Math.max(-0.4, Math.min(0.4, (torch.x - b.x) * 0.028 + b.vx * 0.04)) - b.ty) * e; b.o.position.set(b.x, b.y, b.hz); b.o.rotation.set(b.tx, b.ty, b.r);
      }
      ptr.vx *= 0.8; ptr.vy *= 0.8; r.render(scene, cam);
    };
    raf = requestAnimationFrame(loop);
    return () => { dead = true; cancelAnimationFrame(raf); removeEventListener('pointermove', mv); removeEventListener('pointerdown', mv); removeEventListener('resize', size); scene.traverse((o) => { if (o instanceof T.Mesh) { o.geometry.dispose(); const m = o.material as T.MeshStandardMaterial; m.map?.dispose(); m.dispose(); } }); crumple.dispose(); r.dispose(); };
  }, []);
  return (
    <div className="intro" data-leaving={leaving} data-flat={flat}>
      <canvas ref={host} />
      {flat && <h1>Binkli</h1>}
      <div className="intro-words"><p>make it weird</p><div className="row"><Label tone="red" size={52} onClick={() => onEnter('open')}>{first ? 'lights on' : 'open my notebook'}</Label><Label tone="black" size={52} onClick={() => onEnter('photo')}>start with a photo</Label></div></div>
    </div>
  );
}
