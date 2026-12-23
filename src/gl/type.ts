/** Lays out words / strokes into a mask canvas. Sizes are in em so the box can be derived from the text. */
export interface TextSpec { value: string; font: string; mat: string; c1: string; c2: string; align: 'left' | 'center' | 'right'; bend: number; jumble: number; spacing: number; leading: number; wave?: number; swell?: number; slant?: number; rise?: number; tall?: number }
/** `taper`: 0 = even like a marker, 1 = pointed at both ends like a brush. */
export interface Stroke { pts: number[]; w: number; taper?: number }

export type Face = 'chunky' | 'poster' | 'hand' | 'odd' | 'typed';
export const FACES: { id: Face; name: string }[] = [{ id: 'chunky', name: 'chunky' }, { id: 'hand', name: 'by hand' }, { id: 'odd', name: 'odd' }, { id: 'poster', name: 'poster' }, { id: 'typed', name: 'typed' }];
export const FONTS: { id: string; name: string; css: string; kind: Face; weight?: number; k?: number }[] = [
  { id: 'bagel', name: 'Bagel', css: '"Bagel Fat One"', kind: 'chunky' },
  { id: 'shantell', name: 'Shantell', css: '"Shantell Sans Variable"', kind: 'hand', weight: 800 },
  { id: 'climate', name: 'Climate', css: '"Climate Crisis"', kind: 'chunky', k: 0.72 },
  { id: 'chango', name: 'Chango', css: '"Chango"', kind: 'chunky', k: 0.8 },
  { id: 'dyna', name: 'Dyna', css: '"DynaPuff"', kind: 'chunky', weight: 700 },
  { id: 'modak', name: 'Modak', css: '"Modak"', kind: 'chunky', k: 1.25 },
  { id: 'shrikhand', name: 'Shrikhand', css: '"Shrikhand"', kind: 'chunky' },
  { id: 'oi', name: 'Oi', css: '"Oi"', kind: 'chunky', k: 0.7 },
  { id: 'righteous', name: 'Righteous', css: '"Righteous"', kind: 'chunky' },
  { id: 'unbounded', name: 'Unbounded', css: '"Unbounded"', kind: 'chunky', weight: 900, k: 0.76 },
  { id: 'gajraj', name: 'Gajraj', css: '"Gajraj One"', kind: 'chunky' },
  { id: 'anton', name: 'Anton', css: '"Anton"', kind: 'poster' },
  { id: 'abril', name: 'Abril', css: '"Abril Fatface"', kind: 'poster' },
  { id: 'bangers', name: 'Bangers', css: '"Bangers"', kind: 'poster', k: 1.15 },
  { id: 'danfo', name: 'Danfo', css: '"Danfo"', kind: 'poster' },
  { id: 'limelight', name: 'Limelight', css: '"Limelight"', kind: 'poster' },
  { id: 'monoton', name: 'Monoton', css: '"Monoton"', kind: 'poster' },
  { id: 'shade', name: 'Bungee', css: '"Bungee Shade"', kind: 'poster', k: 0.78 },
  { id: 'faster', name: 'Faster', css: '"Faster One"', kind: 'poster' },
  { id: 'londrina', name: 'Londrina', css: '"Londrina Shadow"', kind: 'poster', k: 1.15 },
  { id: 'rampart', name: 'Rampart', css: '"Rampart One"', kind: 'poster', k: 0.9 },
  { id: 'rye', name: 'Rye', css: '"Rye"', kind: 'poster', k: 0.85 },
  { id: 'instrument', name: 'Instrument', css: '"Instrument Serif"', kind: 'poster', k: 1.2 },
  { id: 'brush', name: 'Brush', css: '"Caveat Brush"', kind: 'hand', k: 1.1 },
  { id: 'rock', name: 'Rock Salt', css: '"Rock Salt"', kind: 'hand', k: 0.8 },
  { id: 'reenie', name: 'Reenie', css: '"Reenie Beanie"', kind: 'hand', k: 1.35 },
  { id: 'gloria', name: 'Gloria', css: '"Gloria Hallelujah"', kind: 'hand', k: 0.9 },
  { id: 'knewave', name: 'Knewave', css: '"Knewave"', kind: 'hand' },
  { id: 'potta', name: 'Potta', css: '"Potta One"', kind: 'hand', k: 0.92 },
  { id: 'pacifico', name: 'Pacifico', css: '"Pacifico"', kind: 'hand' },
  { id: 'sacramento', name: 'Sacramento', css: '"Sacramento"', kind: 'hand', k: 1.35 },
  { id: 'doulaise', name: 'La Doulaise', css: '"Monsieur La Doulaise"', kind: 'hand', k: 1.25 },
  { id: 'kablammo', name: 'Kablammo', css: '"Kablammo"', kind: 'odd' },
  { id: 'bubbles', name: 'Bubbles', css: '"Rubik Bubbles"', kind: 'odd', k: 0.95 },
  { id: 'wet', name: 'Wet Paint', css: '"Rubik Wet Paint"', kind: 'odd', k: 0.95 },
  { id: 'glitch', name: 'Glitched', css: '"Rubik Glitch"', kind: 'odd', k: 0.95 },
  { id: 'puddles', name: 'Puddles', css: '"Rubik Puddles"', kind: 'odd', k: 0.95 },
  { id: 'prism', name: 'Prism', css: '"Tilt Prism"', kind: 'odd' },
  { id: 'moirai', name: 'Moirai', css: '"Moirai One"', kind: 'odd' },
  { id: 'creep', name: 'Creepster', css: '"Creepster"', kind: 'odd', k: 1.1 },
  { id: 'butcher', name: 'Butcher', css: '"Butcherman"', kind: 'odd' },
  { id: 'fraktur', name: 'Fraktur', css: '"UnifrakturCook"', kind: 'odd', weight: 700, k: 1.1 },
  { id: 'jacquard', name: 'Jacquard', css: '"Jacquard 24"', kind: 'odd', k: 1.25 },
  { id: 'elite', name: 'Typed', css: '"Special Elite"', kind: 'typed' },
  { id: 'vt', name: 'Terminal', css: '"VT323"', kind: 'typed', k: 1.2 },
  { id: 'pixel', name: 'Pixelify', css: '"Pixelify Sans"', kind: 'typed', weight: 700, k: 1.05 },
  { id: 'silk', name: 'Silkscreen', css: '"Silkscreen"', kind: 'typed', weight: 700, k: 0.85 },
];
export const fontOf = (id: string) => FONTS.find((f) => f.id === id) ?? FONTS[0];
export const defaultText = (value = 'hello!'): TextSpec => ({ value, font: 'bagel', mat: 'puffy', c1: '#ff4a30', c2: '#ff4a30', align: 'center', bend: 0, jumble: 0, spacing: 0, leading: 100 });

let ruler: CanvasRenderingContext2D | null = null;
interface Glyph { ch: string; x: number; y: number; r: number; s: number; w: number; li: number }
export interface Layout { w: number; h: number; glyphs: Glyph[]; font: (px: number) => string; slant: number; tall: number }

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
      glyphs.push({ ch, x: off + r.xs[i] + cw / 2, y: li * lead + j(2) * 0.34 * q, r: j(1) * 0.75 * q, s: 1 + j(3) * 0.5 * q, w: cw, li });
    });
  });
  const swell = (t.swell ?? 0) / 100, wave = (t.wave ?? 0) / 100, rise = (t.rise ?? 0) / 100;
  if (swell || wave || rise) for (const g of glyphs) {
    const u = g.x / W, c = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);                       // 0 at the ends, 1 in the middle
    if (swell) { const k = swell > 0 ? 1 + swell * (c * 1.15 - 0.25) : 1 - swell * ((1 - c) * 1.15 - 0.25); g.s *= k; g.y += (k - 1) * 0.34; g.w *= k; }
    if (wave) { const a = u * W * 1.9; g.y += Math.sin(a) * wave * 0.34; g.r += Math.cos(a) * wave * 0.42; }
    if (rise) { const a = -rise * 0.6; g.y += (g.x - W / 2) * a; g.r += 0; }
  }
  if (swell) rows.forEach((_, li) => {                                                          // letters that grew push their neighbours along
    const l = glyphs.filter((g) => g.li === li); if (l.length < 2) return; const mid = (l[0].x + l[l.length - 1].x) / 2, was = l.map((g) => g.x); let push = 0;
    for (let i = 1; i < l.length; i++) { const need = (l[i].w / l[i].s + l[i - 1].w / l[i - 1].s) / 2, now = (l[i].w + l[i - 1].w) / 2; push += now - need; l[i].x = was[i] + push; }
    const off = mid - (l[0].x + l[l.length - 1].x) / 2; for (const g of l) g.x += off;
  });
  if (Math.abs(t.bend) > 1) {
    const ang = (t.bend / 100) * Math.PI * (1.15 + Math.max(0, Math.abs(t.bend) - 60) / 40 * 0.75), rad = W / ang;
    for (const g of glyphs) {
      const a = (g.x / W - 0.5) * ang, rr = rad - g.y;
      g.x = W / 2 + Math.sin(a) * rr; g.y = rad - Math.cos(a) * rr; g.r += a;
    }
  }
  const pad = 0.34, sl = Math.abs(t.slant ?? 0) / 100 * 0.6, tall = 1 + (t.tall ?? 0) / 100;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const g of glyphs) {
    const m = ruler.measureText(g.ch); const hw = Math.max(m.actualBoundingBoxLeft + m.actualBoundingBoxRight, m.width) / R / 2;
    const up = m.actualBoundingBoxAscent / R, dn = m.actualBoundingBoxDescent / R;
    const c = Math.abs(Math.cos(g.r)), s = Math.abs(Math.sin(g.r)), hh = ((up + dn) / 2) * tall;
    const bx = ((hw + hh * sl) * c + hh * s) * g.s, by = (hw * s + hh * c) * g.s, cy = g.y - ((up - dn) / 2) * tall * Math.cos(g.r), cx = g.x + ((up - dn) / 2) * tall * Math.sin(g.r);
    x0 = Math.min(x0, cx - bx); x1 = Math.max(x1, cx + bx); y0 = Math.min(y0, cy - by); y1 = Math.max(y1, cy + by);
  }
  if (!glyphs.length) { x0 = 0; x1 = 0.6; y0 = -0.7; y1 = 0; }
  for (const g of glyphs) { g.x += pad - x0; g.y += pad - y0; }
  return { w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2, glyphs, font, slant: (t.slant ?? 0) / 100 * 0.6, tall };
}

export function textMask(l: Layout, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!; const em = w / l.w;
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = l.font(em);
  for (const q of l.glyphs) { g.save(); g.translate(q.x * em, q.y * em); g.rotate(q.r); g.transform(q.s, 0, -l.slant * q.s * l.tall, q.s * l.tall, 0, 0); g.fillText(q.ch, 0, 0); g.restore(); }
  return c;
}

/** Points at even spacing, so smoothing treats a slow wobble and a fast swipe alike. */
export function evenly(p: number[], gap: number): number[] {
  if (p.length < 4) return p; const o = [p[0], p[1]]; let x = p[0], y = p[1], need = gap;
  for (let i = 2; i < p.length; i += 2) { let d = Math.hypot(p[i] - x, p[i + 1] - y); while (d >= need) { const k = need / d; x += (p[i] - x) * k; y += (p[i + 1] - y) * k; o.push(x, y); d -= need; need = gap; } need -= d; x = p[i]; y = p[i + 1]; }
  const n = p.length; if (Math.hypot(o[o.length - 2] - p[n - 2], o[o.length - 1] - p[n - 1]) > gap * 0.2) o.push(p[n - 2], p[n - 1]); return o;
}
/** Steady a shaky line: a moving average along the stroke, pinned at both ends. `amount` 0..100. Works in any units because it goes by point, not distance. */
export function steady(p: number[], amount: number): number[] {
  const n = p.length / 2, r = Math.round((amount / 100) ** 1.3 * 26); if (n < 4 || r < 1) return p; let a = p;
  for (let pass = 0; pass < 3; pass++) { const o = a.slice(); for (let i = 1; i < n - 1; i++) { const q = Math.min(r, i, n - 1 - i); let x = 0, y = 0; for (let j = i - q; j <= i + q; j++) { x += a[j * 2]; y += a[j * 2 + 1]; } o[i * 2] = x / (2 * q + 1); o[i * 2 + 1] = y / (2 * q + 1); } a = o; }
  return a;
}
/** Draw one stroke on any 2D context. Shared by the live pen and the finished thing, so nothing jumps when you let go. */
export function inkStroke(g: CanvasRenderingContext2D, p: number[], width: number, taper = 0) {
  g.lineCap = g.lineJoin = 'round'; const n = p.length;
  if (n <= 4) { g.beginPath(); g.arc(p[0], p[1], width / 2, 0, 7); g.fill(); return; }
  if (taper <= 0) { g.lineWidth = width; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < n - 2; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2); g.lineTo(p[n - 2], p[n - 1]); g.stroke(); return; }
  const m = n / 2, L: number[] = [], R: number[] = [];                                   // one filled outline, so there are no beads along the line
  const wide = (i: number) => { const t = i / (m - 1), e = Math.min(1, Math.min(t, 1 - t) / 0.34); return (width / 2) * (1 - taper + taper * Math.max(0.05, Math.sin((e * Math.PI) / 2) ** 0.8)); };
  for (let i = 0; i < m; i++) { const a = Math.max(0, i - 1) * 2, b = Math.min(m - 1, i + 1) * 2, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], d = Math.hypot(dx, dy) || 1, w = wide(i); L.push(p[i * 2] - (dy / d) * w, p[i * 2 + 1] + (dx / d) * w); R.push(p[i * 2] + (dy / d) * w, p[i * 2 + 1] - (dx / d) * w); }
  for (let i = 0; i < m - 1; i++) { g.beginPath(); g.moveTo(L[i * 2], L[i * 2 + 1]); g.lineTo(L[i * 2 + 2], L[i * 2 + 3]); g.lineTo(R[i * 2 + 2], R[i * 2 + 3]); g.lineTo(R[i * 2], R[i * 2 + 1]); g.closePath(); g.fill(); g.beginPath(); g.arc(p[i * 2], p[i * 2 + 1], wide(i), 0, 7); g.fill(); }
  g.beginPath(); g.arc(p[n - 2], p[n - 1], wide(m - 1), 0, 7); g.fill();
}
/** Strokes are stored normalised to the box (0..1) exactly as drawn; steadying happens here, so it can be changed later. */
export function strokeMask(strokes: Stroke[], w: number, h: number, smooth = 0): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!; g.strokeStyle = g.fillStyle = '#fff';
  for (const s of strokes) inkStroke(g, steady(s.pts, smooth).map((v, i) => v * (i % 2 ? h : w)), s.w * w, s.taper);
  return c;
}
