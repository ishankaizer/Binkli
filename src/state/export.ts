import type { Board } from '../gl/board';
import type { Tex } from '../gl/core';
import { PAGE_H, PAGE_W, type Item, type Page } from './doc';

export interface Format { id: string; name: string; note: string; w: number; h: number; desk: boolean }
export const FORMATS: Format[] = [
  { id: 'page', name: 'just the page', note: '3200 × 2240', w: 3200, h: 2240, desk: false },
  { id: 'square', name: 'square post', note: '2160 × 2160', w: 2160, h: 2160, desk: true },
  { id: 'story', name: 'story', note: '1080 × 1920', w: 1080, h: 1920, desk: true },
  { id: 'wide', name: 'wallpaper', note: '3840 × 2160', w: 3840, h: 2160, desk: true },
];
const canvasOf = (b: Board, t: Tex) => { const d = b.core.read(t); b.core.release(t); const c = document.createElement('canvas'); c.width = d.width; c.height = d.height; c.getContext('2d')!.putImageData(d, 0, 0); return c; };
const blobOf = (c: HTMLCanvasElement) => new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('encode'))), 'image/png'));

export function pageTex(b: Board, page: Page, f: Format, dark: boolean, k = 1): Tex {
  const w = Math.round(f.w * k), h = Math.round(f.h * k);
  const z = f.desk ? Math.min((w * 0.9) / PAGE_W, (h * 0.84) / PAGE_H) : w / PAGE_W;
  return b.renderPage(page, w, h, { x: PAGE_W / 2, y: PAGE_H / 2, z }, { dark, bare: !f.desk, lamp: dark ? [w * 0.46, h * 0.42] : undefined });
}
export async function pageBlob(b: Board, page: Page, f: Format, dark: boolean) { await b.load(page.items); return blobOf(canvasOf(b, pageTex(b, page, f, dark))); }
export async function itemBlob(b: Board, it: Item) { await b.load([it]); return blobOf(canvasOf(b, b.flat(it, 2400, { shadow: false }))); }

export function save(blob: Blob, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
