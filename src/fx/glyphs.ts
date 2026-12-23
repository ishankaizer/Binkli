/** Character sheets drawn by the browser and read by the text effects. */
const cell = (n: number, w: number, h: number, rows = 1) => { const c = document.createElement('canvas'); c.width = n * w; c.height = h * rows; const g = c.getContext('2d', { willReadFrequently: true })!; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; return { c, g }; };
const MONO = 'ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace';
const SETS = [' .\'`,:;-~+=*xoahkbdpqwmZO0QLCJUYX%B@8&#M', '', '01', '', ''];
/** 16 glyphs from light to heavy on the top row; edge strokes | / - \ underneath. */
export function asciiSheet(set: number, own: string): HTMLCanvasElement {
  const W = 64, H = 106, { c, g } = cell(16, W, H, 2); g.font = `700 92px ${MONO}`;
  const put = (s: string, i: number, row = 0) => { g.save(); g.beginPath(); g.rect(i * W, row * H, W, H); g.clip(); const w = g.measureText(s).width; g.translate(i * W + W / 2, row * H + H * 0.53); g.scale(Math.min(1.12, 60 / Math.max(1, w)), 1); g.fillText(s, 0, 0); g.restore(); };
  if (set === 1) for (let i = 0; i < 16; i++) { const k = i / 15; for (let y = 0; y < 9; y++) for (let x = 0; x < 6; x++) { const t = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][(y % 4) * 4 + (x % 4)]; if (t / 16 < k) g.fillRect(i * W + (x * W) / 6, (y * H) / 9, W / 6 + 0.5, H / 9 + 0.5); } }
  else if (set === 3) for (let i = 0; i < 16; i++) { const n = Math.round((i / 15) * 8), order = [0, 7, 2, 5, 1, 6, 3, 4]; for (let q = 0; q < n; q++) { const d = order[q]; g.beginPath(); g.arc(i * W + W * (d % 2 ? 0.72 : 0.28), H * (0.14 + 0.24 * Math.floor(d / 2)), 10.5, 0, 7); g.fill(); } }
  else {
    const src = [...new Set(set === 4 ? [' ', ...(own || 'binkli')] : SETS[set])];
    const heavy = src.map((ch) => { const t = cell(1, 40, 60); t.g.font = `700 50px ${MONO}`; t.g.fillText(ch, 20, 30); const d = t.g.getImageData(0, 0, 40, 60).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; return { ch, s }; }).sort((a, b) => a.s - b.s);
    for (let i = 0; i < 16; i++) { if (set === 2) { if (i) { g.globalAlpha = 0.25 + (0.75 * i) / 15; put(i % 2 ? '1' : '0', i); g.globalAlpha = 1; } } else put(heavy[Math.round((i / 15) * (heavy.length - 1))].ch, i); }
  }
  ['|', '/', '-', '\\'].forEach((s, i) => put(s, i, 1)); return c;
}
/** 32 characters for falling code. Katakana where the system has it, symbols where it doesn't. */
export function codeSheet(): HTMLCanvasElement {
  const look = (ch: string) => { const t = cell(1, 40, 40); t.g.font = `32px ${MONO}`; t.g.fillText(ch, 20, 20); return t.c.toDataURL(); };
  const set = look('ｱ') !== look('ﾎ') ? 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇ0123456789Z' : '0123456789ABCDEF<>/+*=#$%&{}[]?!';
  const { c, g } = cell(32, 48, 64); g.font = `700 52px ${MONO}`; for (let i = 0; i < 32; i++) g.fillText([...set][i], i * 48 + 24, 34); return c;
}
export function digitSheet(chars = '0123456789.:xy%-'): HTMLCanvasElement { const { c, g } = cell(16, 40, 64); g.font = `700 56px ${MONO}`; for (let i = 0; i < 16; i++) g.fillText(chars[i] ?? ' ', i * 40 + 20, 34); return c; }

const EMOJI = ['🍎', '🍓', '❤️', '🌹', '🍅', '🧧', '🦞', '🍊', '🥕', '🎃', '🦊', '🏀', '🍋', '⭐', '🌼', '🐥', '🧀', '🍌', '🥑', '🌿', '🐸', '🍏', '🥦', '🌵', '🌲', '🐊', '💎', '🐳', '🌊', '🧊', '💙', '🫐', '🐬', '🌍', '🍆', '🍇', '🔮', '👾', '💜', '🌸', '🐷', '🧠', '👛', '🌷', '🩷', '🐻', '🍫', '🥔', '🍪', '🐴', '🥜', '🪵', '🖤', '🎱', '🎩', '🕶️', '🤍', '☁️', '🐑', '🍚', '🥚', '👻', '🐘', '🗿'];
/** 8×8 emoji, then a strip underneath holding each one's average colour for the shader to match against. */
export function emojiSheet(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = 512; c.height = 520; const g = c.getContext('2d', { willReadFrequently: true })!; g.font = '52px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  EMOJI.forEach((e, i) => { const x = (i % 8) * 64, y = Math.floor(i / 8) * 64; g.fillText(e, x + 32, y + 35); const d = g.getImageData(x, y, 64, 64).data; let r = 0, q = 0, b = 0, n = 1; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 128) { r += d[k]; q += d[k + 1]; b += d[k + 2]; n++; } g.fillStyle = `rgb(${r / n} ${q / n} ${b / n})`; g.fillRect(i * 8, 512, 8, 8); g.fillStyle = '#000'; });
  return c;
}
