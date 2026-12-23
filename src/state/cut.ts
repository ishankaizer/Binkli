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

/** u,v: tapped point in the full source image (0..1). Resolves to a mask asset. */
export async function cutAround(src: string, u: number, v: number): Promise<string> {
  const s = await load(), c = await picCanvas(src, 1024);
  const flat = document.createElement('canvas'); flat.width = c.width; flat.height = c.height;
  const g = flat.getContext('2d', { willReadFrequently: true })!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(c, 0, 0);
  const res = s.segment(flat, { keypoint: { x: u, y: v } });
  const masks = res.confidenceMasks ?? []; if (!masks.length) throw new Error('no mask');
  const m = masks[masks.length - 1], mw = m.width, mh = m.height, raw = m.getAsFloat32Array().slice();
  res.close();
  const w = c.width, h = c.height, at = (x: number, y: number) => raw[Math.min(mh - 1, Math.floor((y / h) * mh)) * mw + Math.min(mw - 1, Math.floor((x / w) * mw))];
  const px = g.getImageData(0, 0, w, h).data, I = new Float32Array(w * h), p = new Float32Array(w * h);
  const inv = at(u * w, v * h) < 0.5 && raw.reduce((t, k) => t + k, 0) / raw.length > 0.5;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { I[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255; const k = at(x, y); p[i] = inv ? 1 - k : k; }
  const q = guided(p, I, w, h, Math.max(2, Math.round(Math.max(w, h) / 170)), 0.0009);
  const out = new ImageData(w, h); let area = 0;
  for (let i = 0; i < w * h; i++) { const a = smooth(0.34, 0.66, q[i]); area += a; out.data[i * 4] = out.data[i * 4 + 1] = out.data[i * 4 + 2] = 255; out.data[i * 4 + 3] = a * 255; }
  if (area < w * h * 0.004) throw new Error('nothing there');
  g.putImageData(out, 0, 0);
  return save(flat);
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
  x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(c.width, x1 + 2); y1 = Math.min(c.height, y1 + 2);
  return { x: x0 / c.width, y: y0 / c.height, w: (x1 - x0) / c.width, h: (y1 - y0) / c.height };
}
