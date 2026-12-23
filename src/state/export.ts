import type { Board } from '../gl/board';
import type { Tex } from '../gl/core';
import { CUT0, PAGE_H, PAGE_W, type Cut, type Item, type Page } from './doc';
import { cropTo } from './line';

export interface Format { id: string; name: string; note: string; w: number; h: number; desk: boolean }
export const FORMATS: Format[] = [
  { id: 'page', name: 'just the page', note: '3200 × 2240', w: 3200, h: 2240, desk: false },
  { id: 'square', name: 'square post', note: '2160 × 2160', w: 2160, h: 2160, desk: true },
  { id: 'post', name: 'tall post', note: '1080 × 1350', w: 1080, h: 1350, desk: true },
  { id: 'story', name: 'story', note: '1080 × 1920', w: 1080, h: 1920, desk: true },
  { id: 'wide', name: 'wallpaper', note: '3840 × 2160', w: 3840, h: 2160, desk: true },
];
const canvasOf = (b: Board, t: Tex) => { const d = b.core.read(t); b.core.release(t); const c = document.createElement('canvas'); c.width = d.width; c.height = d.height; c.getContext('2d')!.putImageData(d, 0, 0); return c; };
const blobOf = (c: HTMLCanvasElement, type: 'image/png' | 'image/jpeg' = 'image/png') => new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('encode'))), type, 0.9));
const seeThrough = (c: HTMLCanvasElement) => { const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false; };
/** Paper and film grain barely compress as PNG, so a small file is a JPG unless something shows through it. */
const encode = (c: HTMLCanvasElement, full: boolean) => blobOf(c, full || seeThrough(c) ? 'image/png' : 'image/jpeg');
export const extOf = (b: Blob) => (b.type === 'image/jpeg' ? 'jpg' : 'png');

export function pageTex(b: Board, page: Page, f: Format, dark: boolean, k = 1): Tex {
  const w = Math.round(f.w * k), h = Math.round(f.h * k);
  const z = f.desk ? Math.min((w * 0.9) / PAGE_W, (h * 0.84) / PAGE_H) : w / PAGE_W;
  return b.renderPage(page, w, h, { x: PAGE_W / 2, y: PAGE_H / 2, z }, { dark, bare: !f.desk, lamp: dark ? [w * 0.46, h * 0.42] : undefined });
}
export async function pageBlob(b: Board, page: Page, f: Format, dark: boolean, full: boolean) {
  await b.load(page.items); const c = canvasOf(b, pageTex(b, page, f, dark)); if (full) return blobOf(c);
  const g = c.getContext('2d')!; g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); return blobOf(c, 'image/jpeg');
}
export async function itemBlob(b: Board, it: Item, full: boolean) { await b.load([it]); return encode(canvasOf(b, b.flat(it, full ? 2400 : 1400, { shadow: false })), full); }

/** One photo off the line at its final size. `max` shrinks it for previews; leave it out for the real thing. */
export async function printOff(b: Board, it: Item, cut: Cut = CUT0, max = 4096): Promise<HTMLCanvasElement> {
  const real = max >= 4096; b.full = real;
  try {
    await b.load([it]);
    const crop = cropTo(it, cut), nat = it.nat ?? [it.w * 3, it.h * 3], nw = nat[0] * crop.w, nh = nat[1] * crop.h, lim = Math.min(cut.type === 'full' ? 4096 : it.mask ? 1600 : 2048, b.core.maxTex);
    const sized = cut.w > 0, k0 = Math.min(1, lim / Math.max(nw, nh)), W0 = sized ? cut.w : Math.round(nw * k0), H0 = sized ? cut.h : Math.round(nh * k0), k = Math.min(1, max / Math.max(W0, H0)), W = Math.max(1, Math.round(W0 * k)), H = Math.max(1, Math.round(H0 * k));
    const plain = it.finish.cut === 'bare' && it.finish.coat === 'paper' && !it.finish.round, c = document.createElement('canvas'), g = c.getContext('2d')!;
    /* the picture itself: pixel-for-pixel when nothing physical has been done to it, otherwise with its border and shine */
    const draw = (w: number, h: number) => { const q = { ...it, crop, w, h, rot: 0 }; if (plain) { const base = b.content(q, w, h), out = b.fx.stack(q.stack, base, q.seed, b.subject(q, q.stack)); if (out !== base) b.core.release(base); return canvasOf(b, out); } return canvasOf(b, b.flat(q, Math.max(w, h), { shadow: false })); };
    const a = nw / nh, fitting = sized && (cut.how === 'whole' || !!it.mask || !plain);
    c.width = W; c.height = H; if (cut.mat) { g.fillStyle = cut.mat; g.fillRect(0, 0, W, H); }
    if (!fitting) { const p = draw(W, H); if (p.width !== W || p.height !== H) { c.width = p.width; c.height = p.height; if (cut.mat) { g.fillStyle = cut.mat; g.fillRect(0, 0, c.width, c.height); } } flipped(g, p, 0, 0, c.width, c.height, it.flip); return c; }
    const room = it.mask || !plain ? 0.9 : 1, w = Math.round(Math.min(W * room, H * room * a)), h = Math.round(w / a), p = draw(w, h), s = Math.min((W * room) / p.width, (H * room) / p.height, 1), pw = p.width * s, ph = p.height * s;
    flipped(g, p, (W - pw) / 2, (H - ph) / 2, pw, ph, it.flip); return c;
  } finally { b.full = false; if (real && it.nat && it.src) b.drop(it.src); }
}
function flipped(g: CanvasRenderingContext2D, p: HTMLCanvasElement, x: number, y: number, w: number, h: number, flip: boolean) { g.imageSmoothingQuality = 'high'; if (flip) { g.save(); g.translate(x * 2 + w, 0); g.scale(-1, 1); } g.drawImage(p, x, y, w, h); if (flip) g.restore(); }

const clean = (s: string) => s.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'photo';
/** Everything on the line as separate files, one at a time so memory stays flat. Each goes to `out` the moment it's ready. */
export async function printAll(b: Board, items: Item[], cut: Cut, tell: (n: number) => void, out: (f: File) => unknown): Promise<{ done: number; failed: string[] }> {
  let done = 0; const failed: string[] = [], taken = new Set<string>();
  for (const [i, it] of items.entries()) {
    tell(i); await new Promise((r) => setTimeout(r));
    try { const blob = await encode(await printOff(b, it, cut), cut.type === 'full'); let n = `${clean(it.name ?? `photo ${i + 1}`)} binkli`; for (let k = 2; taken.has(n); k++) n = `${clean(it.name ?? 'photo')} binkli ${k}`; taken.add(n); await out(new File([blob], `${n}.${extOf(blob)}`, { type: blob.type })); done++; }
    catch (e) { console.warn('print', e); failed.push(it.name ?? `photo ${i + 1}`); }
  }
  return { done, failed };
}
export function save(blob: Blob, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
/** Browsers drop downloads that arrive all at once, so leave a gap between them. */
export async function saveEach(files: File[]) { for (const f of files) await saveOne(f); }
export async function saveOne(f: File) { save(f, f.name); await new Promise((r) => setTimeout(r, 350)); }
type Dir = { getFileHandle: (n: string, o: { create: boolean }) => Promise<{ createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> }>; name: string };
const pickDir = () => (window as unknown as { showDirectoryPicker?: (o: object) => Promise<Dir> }).showDirectoryPicker;
export const canFolder = () => !!pickDir();
export const askFolder = () => pickDir()!.call(window, { mode: 'readwrite', id: 'binkli' });
export async function toFolder(d: Dir, f: File) { const h = await d.getFileHandle(f.name, { create: true }), w = await h.createWritable(); await w.write(f); await w.close(); }
/** Phones: hand the pictures to the share sheet, where "save to photos" lives. */
export const canShare = () => { try { return matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [new File(['x'], 'x.jpg', { type: 'image/jpeg' })] }); } catch { return false; } };
