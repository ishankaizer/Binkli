/** Lays out words / strokes into a mask canvas. Sizes are in em so the box can be derived from the text. */
export interface TextSpec { value: string; font: string; mat: string; c1: string; c2: string; align: 'left' | 'center' | 'right'; bend: number; jumble: number; spacing: number; leading: number }
export interface Stroke { pts: number[]; w: number }

export const FONTS: { id: string; name: string; css: string; weight?: number; k?: number }[] = [
  { id: 'bagel', name: 'Bagel', css: '"Bagel Fat One"' }, { id: 'shantell', name: 'Shantell', css: '"Shantell Sans Variable"', weight: 800 }, { id: 'climate', name: 'Climate', css: '"Climate Crisis"', k: 0.72 },
  { id: 'chango', name: 'Chango', css: '"Chango"', k: 0.8 }, { id: 'dyna', name: 'Dyna', css: '"DynaPuff"' }, { id: 'abril', name: 'Abril', css: '"Abril Fatface"' }, { id: 'anton', name: 'Anton', css: '"Anton"' },
  { id: 'fraktur', name: 'Fraktur', css: '"UnifrakturCook"', weight: 700, k: 1.1 }, { id: 'pacifico', name: 'Pacifico', css: '"Pacifico"' }, { id: 'rock', name: 'Rock Salt', css: '"Rock Salt"', k: 0.8 },
  { id: 'brush', name: 'Brush', css: '"Caveat Brush"', k: 1.1 }, { id: 'elite', name: 'Typed', css: '"Special Elite"' }, { id: 'vt', name: 'Terminal', css: '"VT323"', k: 1.2 }, { id: 'monoton', name: 'Monoton', css: '"Monoton"' }, { id: 'limelight', name: 'Limelight', css: '"Limelight"' },
];
export const fontOf = (id: string) => FONTS.find((f) => f.id === id) ?? FONTS[0];
export const defaultText = (value = 'hello!'): TextSpec => ({ value, font: 'bagel', mat: 'puffy', c1: '#ff4a30', c2: '#ff4a30', align: 'center', bend: 0, jumble: 0, spacing: 0, leading: 100 });

let ruler: CanvasRenderingContext2D | null = null;
interface Glyph { ch: string; x: number; y: number; r: number; s: number }
export interface Layout { w: number; h: number; glyphs: Glyph[]; font: (px: number) => string }

export function layoutText(t: TextSpec): Layout {
  ruler ??= document.createElement('canvas').getContext('2d')!;
  const f = fontOf(t.font), k = f.k ?? 1, R = 100;
  const font = (px: number) => `${f.weight ?? 400} ${px * k}px ${f.css}, "Bagel Fat One", sans-serif`;
  ruler.font = font(R);
  const lines = (t.value || ' ').split('\n');
  const lead = (t.leading / 100) * 1.02;
  const rows = lines.map((l) => {
    const chars = [...l]; let x = 0; const xs: number[] = []; let prev = '';
    for (const ch of chars) { const next = prev + ch; const w = ruler!.measureText(next).width / R; const cw = ruler!.measureText(ch).width / R; xs.push(w - cw + xs.length * t.spacing * 0.01); prev = next; x = w + xs.length * t.spacing * 0.01; }
    return { chars, xs, w: x };
  });
  const W = Math.max(0.3, ...rows.map((r) => r.w));
  const glyphs: Glyph[] = [];
  rows.forEach((r, li) => {
    const off = t.align === 'left' ? 0 : t.align === 'right' ? W - r.w : (W - r.w) / 2;
    r.chars.forEach((ch, i) => {
      if (ch === ' ') return;
      const cw = ruler!.measureText(ch).width / R;
      const j = (n: number) => { const s = Math.sin((i * 12.9898 + li * 78.233 + n * 37.719) * 43758.5453); return s - Math.floor(s) - 0.5; };
      const q = t.jumble / 100;
      glyphs.push({ ch, x: off + r.xs[i] + cw / 2, y: li * lead + j(2) * 0.34 * q, r: j(1) * 0.75 * q, s: 1 + j(3) * 0.5 * q });
    });
  });
  if (Math.abs(t.bend) > 1) {
    const ang = (t.bend / 100) * Math.PI * 1.15, rad = W / ang;
    for (const g of glyphs) {
      const a = (g.x / W - 0.5) * ang, rr = rad - g.y;
      g.x = W / 2 + Math.sin(a) * rr; g.y = rad - Math.cos(a) * rr; g.r += a;
    }
  }
  const pad = 0.34;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const g of glyphs) {
    const m = ruler.measureText(g.ch); const hw = Math.max(m.actualBoundingBoxLeft + m.actualBoundingBoxRight, m.width) / R / 2;
    const up = m.actualBoundingBoxAscent / R, dn = m.actualBoundingBoxDescent / R;
    const c = Math.abs(Math.cos(g.r)), s = Math.abs(Math.sin(g.r)), hh = (up + dn) / 2;
    const bx = (hw * c + hh * s) * g.s, by = (hw * s + hh * c) * g.s, cy = g.y - ((up - dn) / 2) * Math.cos(g.r), cx = g.x + ((up - dn) / 2) * Math.sin(g.r);
    x0 = Math.min(x0, cx - bx); x1 = Math.max(x1, cx + bx); y0 = Math.min(y0, cy - by); y1 = Math.max(y1, cy + by);
  }
  if (!glyphs.length) { x0 = 0; x1 = 0.6; y0 = -0.7; y1 = 0; }
  for (const g of glyphs) { g.x += pad - x0; g.y += pad - y0; }
  return { w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2, glyphs, font };
}

export function textMask(l: Layout, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!; const em = w / l.w;
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = l.font(em);
  for (const q of l.glyphs) { g.save(); g.translate(q.x * em, q.y * em); g.rotate(q.r); g.scale(q.s, q.s); g.fillText(q.ch, 0, 0); g.restore(); }
  return c;
}

/** Strokes are stored normalised to the box (0..1), width relative to box width. */
export function strokeMask(strokes: Stroke[], w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!; g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
  for (const s of strokes) {
    g.lineWidth = s.w * w; const p = s.pts; g.beginPath();
    if (p.length <= 4) { g.arc(p[0] * w, p[1] * h, (s.w * w) / 2, 0, 7); g.fill(); continue; }
    g.moveTo(p[0] * w, p[1] * h);
    for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i] * w, p[i + 1] * h, ((p[i] + p[i + 2]) / 2) * w, ((p[i + 1] + p[i + 3]) / 2) * h);
    g.lineTo(p[p.length - 2] * w, p[p.length - 1] * h); g.stroke();
  }
  return c;
}
