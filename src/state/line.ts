/** Where everything hangs on the drying line. Pure geometry: photos in, positions out. */
import { CUT0, PAGE_H, PAGE_W, type Crop, type Cut, type Item, type Page } from './doc';

export const rowsFor = (n: number) => { let best = 1, most = 0; for (let r = 1; r <= 8; r++) { const c = Math.ceil(n / r), s = Math.min(PAGE_W / c / 0.92, PAGE_H / r / 1.12); if (s > most * 1.02) { most = s; best = r; } } return best; };
/** Height of the string at x, in the given row. It sags between its nails. */
export const sag = (x: number, row: number, rows: number) => { const h = PAGE_H / rows, t = x / PAGE_W; return row * h + h * 0.075 + 4 * t * (1 - t) * Math.min(46, h * 0.13); };
/** The part of a photo that survives being cut to the chosen shape. */
export function cropTo(it: Item, cut: Cut): Crop {
  const c = it.mask ? it.crop ?? { x: 0, y: 0, w: 1, h: 1 } : { x: 0, y: 0, w: 1, h: 1 }; if (it.mask || !cut.w || cut.how !== 'fill' || !it.nat) return c;
  const a = it.nat[0] / it.nat[1], b = cut.w / cut.h, w = a > b ? b / a : 1, h = a > b ? 1 : a / b, f = it.focus ?? [0.5, 0.5];
  return { x: Math.min(1 - w, Math.max(0, f[0] - w / 2)), y: Math.min(1 - h, Math.max(0, f[1] - h / 2)), w, h };
}
export function hang(p: Page, held?: string): Page {
  if (p.kind !== 'line') return p;
  const n = p.items.length, rows = rowsFor(Math.max(1, n)), cols = Math.ceil(n / rows), ch = PAGE_H / rows, cut = p.cut ?? CUT0;
  const items = p.items.map((it, i) => {
    const row = Math.floor(i / cols), inRow = row === rows - 1 ? n - cols * (rows - 1) : cols, cw = PAGE_W / Math.max(inRow, Math.min(cols, 2)), x = PAGE_W / 2 + (i % cols - (inRow - 1) / 2) * cw;
    const crop = cropTo(it, cut), nat = it.nat ?? [it.w, it.h], a = (nat[0] * crop.w) / (nat[1] * crop.h), bw = Math.min(cw, PAGE_W / cols) * 0.86, bh = ch * 0.8, w = Math.min(bw, bh * a), h = w / a;
    const slope = (sag(x + 20, row, rows) - sag(x - 20, row, rows)) / 40, rot = (Math.atan(slope) * 180) / Math.PI * 0.6 + (((it.seed * 37) % 100) / 100 - 0.5) * 3.2, y = sag(x, row, rows) + h / 2 + ch * 0.012;
    const q = { ...it, crop, w, h, rot, flip: it.flip }; return it.id === held ? q : { ...q, x: x - Math.sin((rot * Math.PI) / 180) * (h / 2), y };
  });
  return { ...p, items };
}
/** Which place in the queue a point on the page belongs to. */
export function slotAt(p: Page, x: number, y: number) {
  const n = p.items.length, rows = rowsFor(n), cols = Math.ceil(n / rows), row = Math.min(rows - 1, Math.max(0, Math.floor((y / PAGE_H) * rows))), inRow = row === rows - 1 ? n - cols * (rows - 1) : cols, cw = PAGE_W / Math.max(inRow, Math.min(cols, 2));
  return Math.min(n - 1, row * cols + Math.min(inRow - 1, Math.max(0, Math.round((x - PAGE_W / 2) / cw + (inRow - 1) / 2))));
}
