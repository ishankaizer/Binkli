/** Gradients: `#rrggbb@pos,…`. Blended in OKLab so the in-between colours stay bright instead of going muddy. */
export interface Stop { c: string; at: number }
export const parseRamp = (s: string): Stop[] => {
  const r = s.split(',').map((q) => { const [c, at] = q.split('@'); return { c: /^#[0-9a-f]{6}$/i.test(c) ? c : '#888888', at: Math.min(100, Math.max(0, Number(at) || 0)) }; });
  return r.length ? r.sort((a, b) => a.at - b.at) : [{ c: '#000000', at: 0 }, { c: '#ffffff', at: 100 }];
};
export const writeRamp = (r: Stop[]) => [...r].sort((a, b) => a.at - b.at).map((s) => `${s.c}@${Math.round(s.at * 10) / 10}`).join(',');

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), enc = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
function lab(c: string) {
  const n = parseInt(c.slice(1), 16), r = lin(((n >> 16) & 255) / 255), g = lin(((n >> 8) & 255) / 255), b = lin((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function unlab([L, a, b]: number[]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => Math.round(255 * Math.min(1, Math.max(0, enc(Math.max(0, v))))));
}
export function sampleRamp(r: Stop[], t: number): number[] {
  if (t <= r[0].at) return unlab(lab(r[0].c)); const last = r[r.length - 1]; if (t >= last.at) return unlab(lab(last.c));
  let i = 1; while (r[i].at < t) i++; const a = r[i - 1], b = r[i], k = (t - a.at) / Math.max(0.001, b.at - a.at), A = lab(a.c), B = lab(b.c);
  return unlab(A.map((v, j) => v + (B[j] - v) * k));
}
export function rampCanvas(s: string): HTMLCanvasElement {
  const r = parseRamp(s), c = document.createElement('canvas'); c.width = 256; c.height = 1; const g = c.getContext('2d')!, d = g.createImageData(256, 1);
  for (let i = 0; i < 256; i++) { const q = sampleRamp(r, (i / 255) * 100); d.data.set([q[0], q[1], q[2], 255], i * 4); }
  g.putImageData(d, 0, 0); return c;
}
export const rampCss = (s: string) => { const r = parseRamp(s); return `linear-gradient(90deg,${Array.from({ length: 13 }, (_, i) => `rgb(${sampleRamp(r, (i / 12) * 100).join(' ')}) ${(i / 12) * 100}%`).join(',')})`; };

export const RAMPS: { name: string; v: string }[] = [
  { name: 'sunset', v: '#14082f@0,#73106b@25,#ed3b42@50,#ff9a33@75,#fff2b8@100' }, { name: 'thermal', v: '#000033@0,#73009e@25,#f24033@52,#ffc01a@78,#ffffd9@100' },
  { name: 'peach cobalt', v: '#0d1550@0,#2f49d1@30,#ff7a59@62,#ffe3c7@100' }, { name: 'acid', v: '#0d001f@0,#005933@25,#8cf200@50,#fff21a@75,#ff4db3@100' },
  { name: 'violet', v: '#0f082e@0,#471f9e@25,#9e59f2@50,#f59ef2@75,#fff2fa@100' }, { name: 'deep sea', v: '#00081a@0,#00335c@25,#007a99@50,#59d1cc@75,#edfff2@100' },
  { name: 'forest', v: '#08140f@0,#14452b@25,#598533@50,#d1c766@75,#fcf5d6@100' }, { name: 'candy', v: '#331a73@0,#f2408c@25,#ff8ca6@50,#8cd9f2@75,#fffad9@100' },
  { name: 'red room', v: '#0a0004@0,#7a0014@40,#ff2a1f@72,#ffe0c2@100' }, { name: 'blueprint', v: '#04123f@0,#1c47b8@45,#7fb2ff@78,#ffffff@100' },
  { name: 'gold', v: '#150a02@0,#6b3a0c@30,#d49a2f@62,#fff0b5@100' }, { name: 'silver', v: '#0d0f1a@0,#8c99ad@28,#242a3d@50,#d1dbeb@76,#ffffff@100' },
  { name: 'mint choc', v: '#1c0f0a@0,#5a3423@35,#58c9a0@70,#eafff5@100' }, { name: 'toxic', v: '#0b0b0b@0,#19402a@35,#39ff14@72,#f3ffe8@100' },
  { name: 'faded print', v: '#2b2140@0,#a0596b@42,#e8b48c@72,#fbf0da@100' }, { name: 'negative', v: '#fff8ea@0,#e0874f@40,#4a2a52@75,#0a0714@100' },
];
