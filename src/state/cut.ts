/** "Cut it out": tap a thing, keep the thing. A small segmentation model runs in the browser; photos never leave it. */
import type { InteractiveSegmenter } from '@mediapipe/tasks-vision';
import loaderUrl from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmUrl from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import { picCanvas, putAsset } from './assets';

let seg: Promise<InteractiveSegmenter> | null = null;
const load = () => (seg ??= (async () => {
  const { InteractiveSegmenter: S } = await import('@mediapipe/tasks-vision');
  return S.createFromOptions({ wasmLoaderPath: loaderUrl, wasmBinaryPath: wasmUrl }, { baseOptions: { modelAssetPath: '/models/magic_touch.tflite', delegate: 'CPU' }, outputCategoryMask: false, outputConfidenceMasks: true });
})().catch((e) => { seg = null; throw e; }));
export const warmCutter = () => void load().catch(() => null);

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Edge-aware clean-up: pull the soft model mask onto real colour edges (a small guided filter on luminance). */
function guided(p: Float32Array, I: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const box = (a: Float32Array) => {
    const t = new Float32Array(w * h), o = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { if (x + r < w) s += a[y * w + x + r]; if (x - r - 1 >= 0) s -= a[y * w + x - r - 1]; if (x >= 0) t[y * w + x] = s / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1); } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += t[(y + r) * w + x]; if (y - r - 1 >= 0) s -= t[(y - r - 1) * w + x]; if (y >= 0) o[y * w + x] = s / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1); } }
    return o;
  };
  const mul = (a: Float32Array, b: Float32Array) => a.map((v, i) => v * b[i]);
  const mI = box(I), mp = box(p), cII = box(mul(I, I)), cIp = box(mul(I, p));
  const a = cIp.map((v, i) => (v - mI[i] * mp[i]) / (cII[i] - mI[i] * mI[i] + eps)), b = mp.map((v, i) => v - a[i] * mI[i]);
  const ma = box(a), mb = box(b);
  return ma.map((v, i) => v * I[i] + mb[i]);
}

interface Raw { m: Float32Array; w: number; h: number; c: HTMLCanvasElement; g: CanvasRenderingContext2D }
async function sheet(src: string): Promise<Pick<Raw, 'c' | 'g'>> {
  const c = await picCanvas(src, 1024), flat = document.createElement('canvas'); flat.width = c.width; flat.height = c.height;
  const g = flat.getContext('2d', { willReadFrequently: true })!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(c, 0, 0); return { c: flat, g };
}
/** The model's answer to "what is at this point?", as a soft mask. */
async function ask(p: Pick<Raw, 'c' | 'g'>, u: number, v: number): Promise<Raw> {
  const s = await load(), res = s.segment(p.c, { keypoint: { x: u, y: v } }), masks = res.confidenceMasks ?? []; if (!masks.length) throw new Error('no mask');
  const m = masks[masks.length - 1], r = { m: m.getAsFloat32Array().slice(), w: m.width, h: m.height, ...p }; res.close();
  const at = r.m[Math.min(r.h - 1, Math.floor(v * r.h)) * r.w + Math.min(r.w - 1, Math.floor(u * r.w))];
  if (at < 0.5 && r.m.reduce((t, k) => t + k, 0) / r.m.length > 0.5) r.m = r.m.map((k) => 1 - k);
  return r;
}
/** Snap a soft mask to the real edges in the photo and store it. */
async function finish({ m, w: mw, h: mh, c, g }: Raw): Promise<string> {
  const w = c.width, h = c.height, px = g.getImageData(0, 0, w, h).data, I = new Float32Array(w * h), p = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { I[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255; p[i] = m[Math.min(mh - 1, Math.floor((y / h) * mh)) * mw + Math.min(mw - 1, Math.floor((x / w) * mw))]; }
  const q = guided(p, I, w, h, Math.max(2, Math.round(Math.max(w, h) / 170)), 0.0009);
  const out = new ImageData(w, h); let area = 0;
  for (let i = 0; i < w * h; i++) { const a = smooth(0.34, 0.66, q[i]); area += a; out.data[i * 4] = out.data[i * 4 + 1] = out.data[i * 4 + 2] = 255; out.data[i * 4 + 3] = a * 255; }
  if (area < w * h * 0.004) throw new Error('nothing there');
  g.putImageData(out, 0, 0);
  return save(c);
}
/** u,v: tapped point in the full source image (0..1). Resolves to a mask asset. */
export const cutAround = async (src: string, u: number, v: number) => finish(await ask(await sheet(src), u, v));

const found = new Map<string, Promise<string>>();
/** No tap: ask about several likely spots and keep the answer the others agree with most. */
export function findSubject(src: string): Promise<string> {
  let p = found.get(src);
  if (!p) {
    p = (async () => {
      const s = await sheet(src), tries: { r: Raw; bits: Uint8Array; area: number; rim: number }[] = [];
      for (const [u, v] of [[0.5, 0.5], [0.5, 0.36], [0.5, 0.66], [0.36, 0.52], [0.64, 0.52]]) {
        const r = await ask(s, u, v), n = r.w * r.h, bits = new Uint8Array(n); let a = 0, e = 0;
        for (let i = 0; i < n; i++) if (r.m[i] > 0.5) { bits[i] = 1; a++; const x = i % r.w, y = (i - x) / r.w; if (x < 2 || x > r.w - 3 || y < 2) e++; }
        tries.push({ r, bits, area: a / n, rim: e / (r.w + 2 * r.h) / 2 }); await new Promise((q) => setTimeout(q));
      }
      const iou = (a: Uint8Array, b: Uint8Array) => { let i = 0, u = 0; for (let k = 0; k < a.length; k += 3) { i += a[k] & b[k]; u += a[k] | b[k]; } return u ? i / u : 0; };
      const mark = (t: (typeof tries)[number]) => tries.reduce((k, o) => k + (o === t ? 0 : iou(t.bits, o.bits)), 0) / 4 + Math.min(1, t.area / 0.1) * 0.9 - Math.max(0, t.area - 0.72) * 3 - Math.min(0.5, t.rim) * 1.2;
      return finish(tries.sort((a, b) => mark(b) - mark(a))[0].r);
    })();
    p.catch(() => found.delete(src)); found.set(src, p);
  }
  return p;
}
const save = async (c: HTMLCanvasElement) => putAsset(await new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('encode'))), 'image/png')));

/** Freehand scissors. `pts` are full-image coordinates (0..1). An existing mask is trimmed further. */
export async function snip(src: string, pts: number[], old?: string): Promise<string> {
  const c = await picCanvas(src, 1600), g = c.getContext('2d')!, w = c.width, h = c.height;
  g.clearRect(0, 0, w, h); g.fillStyle = '#fff'; g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i] * w, pts[i + 1] * h);
  g.closePath(); g.fill();
  if (old) { const m = await picCanvas(old, 1600); g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0, w, h); }
  return save(c);
}

/** Tight box around a mask, so handles hug the cut-out and not the old photo. */
export async function maskBounds(mask: string) {
  const c = await picCanvas(mask, 256), d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 60) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
  if (x1 <= x0) return null;
  /* where a peg would grip: the middle of the highest bit of the shape */
  let s = 0, n = 0; for (let y = y0; y < Math.min(c.height, y0 + 6); y++) for (let x = x0; x < x1; x++) if (d[(y * c.width + x) * 4 + 3] > 60) { s += x; n++; }
  let near = s / n, best = 1e9; for (let x = x0; x < x1; x++) if (d[((y0 + 3) * c.width + x) * 4 + 3] > 60 && Math.abs(x - s / n) < best) { best = Math.abs(x - s / n); near = x; }
  x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(c.width, x1 + 2); y1 = Math.min(c.height, y1 + 2);
  return { x: x0 / c.width, y: y0 / c.height, w: (x1 - x0) / c.width, h: (y1 - y0) / c.height, top: (near - x0) / (x1 - x0) };
}
