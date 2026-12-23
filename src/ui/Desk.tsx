import { useCallback, useEffect, useRef, useState } from 'react';
import { FX, type Layer } from '../fx';
import { Board } from '../gl/board';
import { evenly, inkStroke, steady, type Stroke } from '../gl/type';
import { loadPic, putAsset, small } from '../state/assets';
import { cutAround, findSubject, maskBounds, snip } from '../state/cut';
import { FIN, PAGE_H, PAGE_W, cloneItem, fitText, photo, uid, type Item } from '../state/doc';
import { slotAt } from '../state/line';
import { act, here, picked, useStore } from '../state/store';

export const PANEL_W = 400, NARROW = '(max-width: 860px)';
const st = () => useStore.getState();
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Lets drawers hand an item to the desk mid-drag ("peel a sticker off the sheet"). */
export const desk = {
  toPage: (_x: number, _y: number) => ({ x: PAGE_W / 2, y: PAGE_H / 2 }),
  carry: (_it: Item, _e: { clientX: number; clientY: number }) => {},
  centre: () => ({ x: PAGE_W / 2 + (Math.random() - 0.5) * 260, y: PAGE_H / 2 + (Math.random() - 0.5) * 160 }),
  /** 0 = step back to the whole page */
  zoom: (_k: number) => {},
};
let space = false;

const isPic = (f: File) => f.type.startsWith('image/') || /\.(heic|heif|avif)$/i.test(f.name);
const sorry = (bad: string[]) => { if (bad.length) st().say(bad.some((n) => /hei[cf]$/i.test(n)) ? "this browser can't read iPhone HEIC files. Safari can, or export them as JPG" : bad.length === 1 ? `couldn't open ${bad[0]}` : `${bad.length} of those wouldn't open`); };
export async function addFiles(files: File[], at?: { x: number; y: number }, sure = false) {
  const pics = files.filter(isPic);
  if (!pics.length) { if (files.length) st().say("that's not a picture I can open"); return; }
  if (here(st().doc).kind === 'line') { await hangFiles(pics); return; }
  if (pics.length > 3 && !sure) { st().set({ ask: pics, intro: false }); return; }
  const made: Item[] = [], bad: string[] = [], n = pics.length, cols = Math.ceil(Math.sqrt(n * 1.5)), rows = Math.ceil(n / cols);
  for (const [i, f] of pics.entries()) {
    try {
      const src = await putAsset(f), p = await loadPic(src), c = at ?? desk.centre();
      made.push(n > 3 ? photo(src, p.w, p.h, ((i % cols) + 0.5) * ((PAGE_W - 120) / cols) + 60, (Math.floor(i / cols) + 0.5) * ((PAGE_H - 80) / rows) + 40, Math.min(PAGE_W / cols, PAGE_H / rows) * 0.98) : photo(src, p.w, p.h, c.x + i * 46, c.y + i * 34, 460));
    } catch { bad.push(f.name); }
  }
  if (made.length) { st().set({ drawer: null, tool: 'move', intro: false }); act.add(...made); }
  sorry(bad);
}
/** Peg a pile of photos on the drying line, to be edited as one. */
export async function hangFiles(files: File[]) {
  const pics = files.filter(isPic), made: Item[] = [], bad: string[] = []; if (!pics.length) { if (files.length) st().say("those aren't pictures I can open"); return; }
  for (const [i, f] of pics.entries()) {
    st().set({ job: { what: 'pegging up', at: i + 1, of: pics.length } });
    try { const src = await putAsset(f), p = await loadPic(small(src)); made.push({ ...photo(src, p.nw, p.nh, PAGE_W / 2, PAGE_H / 2), nat: [p.nw, p.nh], name: f.name, finish: { ...FIN.bare } }); } catch { bad.push(f.name); }
  }
  st().set({ job: null, intro: false }); if (made.length) act.line(made); sorry(bad);
}

/** The layer being aimed, and where its centre sits on the picture (0..100). */
function aimed(it: Item | null, id: string | null): { l: Layer; x: number; y: number; where: boolean } | null {
  const l = id && it ? it.stack.find((q) => q.id === id) : null; if (!l || !l.on) return null; const p = FX.get(l.fx)?.params ?? {};
  if (l.where && l.where.on > 0 && l.where.on < 4) return { l, x: l.where.x, y: l.where.y, where: true };
  return 'cx' in p && 'cy' in p ? { l, x: Number(l.params.cx ?? 50), y: Number(l.params.cy ?? 50), where: false } : null;
}

/** Full-image coordinates of a page point on a photo. */
function onPhoto(it: Item, x: number, y: number) {
  const a = (-it.rot * Math.PI) / 180, dx = x - it.x, dy = y - it.y; let lx = dx * Math.cos(a) - dy * Math.sin(a); const ly = dx * Math.sin(a) + dy * Math.cos(a);
  if (it.flip) lx = -lx; const c = it.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  return { u: c.x + (lx / it.w + 0.5) * c.w, v: c.y + (ly / it.h + 0.5) * c.h };
}
/** After a cut, shrink the item to what is left without moving it on the page. */
async function fitToMask(it: Item, mask: string, more: Partial<Item>) {
  const b = await maskBounds(mask); if (!b) return;
  const c = it.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const x0 = Math.max(b.x, c.x), y0 = Math.max(b.y, c.y), x1 = Math.min(b.x + b.w, c.x + c.w), y1 = Math.min(b.y + b.h, c.y + c.h); if (x1 - x0 < 0.01 || y1 - y0 < 0.01) { st().say('nothing left after that cut'); return; }
  const n = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, kx = it.w / c.w, ky = it.h / c.h, a = (it.rot * Math.PI) / 180;
  let ox = (n.x + n.w / 2 - (c.x + c.w / 2)) * kx; const oy = (n.y + n.h / 2 - (c.y + c.h / 2)) * ky; if (it.flip) ox = -ox;
  act.patch(it.id, { mask, crop: n, w: n.w * kx, h: n.h * ky, x: it.x + ox * Math.cos(a) - oy * Math.sin(a), y: it.y + ox * Math.sin(a) + oy * Math.cos(a), ...more });
}

export default function Desk({ onBoard }: { onBoard: (b: Board) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), ink = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const board = useRef<Board | null>(null), picks = useRef(new Map<string, HTMLDivElement>()), aimEl = useRef<HTMLButtonElement>(null), aimRing = useRef<HTMLDivElement>(null), band = useRef<HTMLDivElement>(null);
  const fit = useRef({ z: 1, cx: 0, cy: 0, W: 1, H: 1 });
  const user = useRef({ z: 1, x: PAGE_W / 2, y: PAGE_H / 2 });
  const quality = useRef(1);
  const [zoom, setZoom] = useState(1);
  const [fail, setFail] = useState(false);
  const [drop, setDrop] = useState(false);
  const { doc, sel, more, dark, preview, tool, drawer, intro, flip, fade, aim } = useStore(); const line = here(doc).kind === 'line';
  const item = here(doc).items.find((i) => i.id === sel) ?? null;
  const panelOpen = !intro;

  /* camera: the page rests at a fixed fit; you can lean in, but it never drifts away */
  const applyCam = useCallback((jump = false) => {
    const b = board.current; if (!b) return; const f = fit.current, u = user.current; u.z = clamp(u.z, 1, 6);
    const z = f.z * u.z, lim = (size: number, avail: number) => Math.max(0, (size * z - avail) / 2 / z + (u.z > 1.01 ? 60 : 0));
    const lx = lim(PAGE_W, f.W), ly = lim(PAGE_H, f.H); if (u.z <= 1.001) { u.x = PAGE_W / 2; u.y = PAGE_H / 2; }
    u.x = clamp(u.x, PAGE_W / 2 - lx, PAGE_W / 2 + lx); u.y = clamp(u.y, PAGE_H / 2 - ly, PAGE_H / 2 + ly);
    b.cam = { x: u.x + (innerWidth / 2 - f.cx) / z, y: u.y + (innerHeight / 2 - f.cy) / z, z: z * b.dpr };
    if (jump) b.jumpCam(); else b.invalidate(); setZoom(u.z);
  }, []);

  const layout = useCallback((jump = false) => {
    const b = board.current, c = canvas.current; if (!b || !c) return;
    const W = innerWidth, H = innerHeight, narrow = matchMedia(NARROW).matches; b.dpr = Math.min(2, devicePixelRatio || 1, Math.sqrt(5.2e6 / (W * H))) * quality.current;
    const w = Math.round(W * b.dpr), h = Math.round(H * b.dpr); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const s = st(), open = !s.intro, busy = s.sel !== null || s.drawer !== null || here(s.doc).kind === 'line';
    const sheetTop = Math.round(H * (busy ? 0.54 : 1.2));
    b.panel = narrow ? { at: open ? sheetTop : H + 90, sheet: true } : { at: open ? W - PANEL_W : W + 90, sheet: false };
    document.documentElement.style.setProperty('--sheet-top', `${sheetTop}px`);
    const l = narrow ? 14 : 44, r = narrow ? W - 14 : W - (open ? PANEL_W + 52 : 44), t = narrow ? 62 : 74, bt = narrow ? (busy ? sheetTop - 26 : H - 120) : H - 118;
    fit.current = { z: Math.max(0.05, Math.min((r - l) / PAGE_W, (bt - t) / PAGE_H)), cx: (l + r) / 2, cy: (t + bt) / 2, W: r - l, H: bt - t };
    const f = fit.current; b.deskK = Math.max(1, (2 * Math.max(f.cx, (narrow || !open ? W : W - PANEL_W + 60) - f.cx)) / f.z / 2400, (H + 2 * Math.abs(f.cy - H / 2)) / f.z / 1680);
    applyCam(jump); if (jump) b.jumpPanel(); else b.invalidate();
  }, [applyCam]);

  useEffect(() => {
    const c = canvas.current!; let b: Board;
    try { b = new Board(c); } catch { setFail(true); return; }
    board.current = b; b.doc = st().doc; layout(true);
    void b.init().then(() => { onBoard(b); st().set({ ready: true }); });
    const lay = (el: HTMLElement, it: Item, v: { x: number; y: number; z: number }, pad: number) => {
      const p = b.pose(it.id) ?? { x: it.x, y: it.y, rot: (it.rot * Math.PI) / 180, s: 1 };
      el.style.width = `${(it.w + pad * 2) * v.z * p.s}px`; el.style.height = `${(it.h + pad * 2) * v.z * p.s}px`;
      el.style.transform = `translate(${(p.x - v.x) * v.z + innerWidth / 2}px, ${(p.y - v.y) * v.z + innerHeight / 2}px) rotate(${p.rot}rad) translate(-50%, -50%)`; return p;
    };
    const padOf = (it: Item) => (it.kind === 'text' || it.kind === 'drawing' ? -0.12 * Math.min(it.em ?? 60, 160) : it.finish.cut === 'bare' ? 4 : it.finish.border * 0.01 * Math.min(it.w, it.h) + 6);
    b.onFrame = (v) => {                                                    // keep the handles glued to the item, spring and all
      const s = st(), l = here(s.doc).items; for (const [id, el] of picks.current) { const it = l.find((i) => i.id === id); if (it) lay(el, it, v, padOf(it)); }
      const it = l.find((i) => i.id === s.sel); if (!it) return; if (box.current) lay(box.current, it, v, padOf(it));
      const t = aimed(it, s.aim), ae = aimEl.current; if (!t || !ae) return;
      const p = b.pose(it.id) ?? { x: it.x, y: it.y, rot: (it.rot * Math.PI) / 180, s: 1 }, lx = (t.x / 100 - 0.5) * it.w * (it.flip ? -1 : 1), ly = (t.y / 100 - 0.5) * it.h, c = Math.cos(p.rot), n = Math.sin(p.rot);
      const at = `translate(${(p.x + lx * c - ly * n - v.x) * v.z + innerWidth / 2}px, ${(p.y + lx * n + ly * c - v.y) * v.z + innerHeight / 2}px)`; ae.style.transform = at;
      const rg = aimRing.current; if (!rg) return; const w = t.l.where, m = Math.min(it.w, it.h) * v.z; rg.dataset.k = t.where ? String(w!.on) : '0'; if (!t.where) return;
      const L = Math.hypot(it.w, it.h) * v.z * 0.5, th = p.rot - ((w!.angle * Math.PI) / 180) * (it.flip ? -1 : 1), rx = w!.on === 1 ? (w!.size / 100) * m : L, ry = w!.on === 1 ? rx : w!.on === 2 ? (w!.size / 100) * 0.6 * m : 0;
      rg.style.width = `${rx * 2}px`; rg.style.height = `${ry * 2}px`; rg.style.transform = `${at} rotate(${th}rad) translate(-50%, -50%)`;
    };
    b.onSubject = (it) => { void findSubject(it.src!).then((subject) => act.learn(it.src!, { subject })).catch(() => st().say("couldn't tell what the subject is in that one")); };
    b.onFont = (id) => useStore.setState((s) => ({ doc: { ...s.doc, pages: s.doc.pages.map((p) => (p.items.some((i) => i.text?.font === id) ? { ...p, items: p.items.map((i) => (i.text?.font === id ? fitText(i) : i)) } : p)) } }));
    b.onSlow = () => { if (quality.current > 0.72 && !(import.meta.env.DEV && location.hash === '#hq')) { quality.current *= 0.82; layout(true); } };
    const rs = () => layout(true); addEventListener('resize', rs);
    const lamp = (e: PointerEvent) => {
      const s = st(), over = !s.intro && (b.panel.sheet ? e.clientY > b.panel.at : e.clientX > b.panel.at + 30);
      if (!over || !s.dark) { b.setLamp(e.clientX, e.clientY, 1); return; }
      const it = here(s.doc).items.find((i) => i.id === s.sel), v = b.view;        // while your hand is on the tools, leave the torch on the work
      b.setLamp(((it?.x ?? PAGE_W * 0.5) - v.x) * v.z + innerWidth / 2, ((it?.y ?? PAGE_H * 0.45) - v.y) * v.z + innerHeight / 2, 1);
    };
    const off = () => { if (!st().dark) b.setLamp(innerWidth / 2, innerHeight / 3, 0); };
    addEventListener('pointermove', lamp, { passive: true }); addEventListener('pointerdown', lamp, { passive: true }); document.documentElement.addEventListener('pointerleave', off);
    if (import.meta.env.DEV) (window as unknown as { __board: Board }).__board = b;
    return () => { removeEventListener('resize', rs); removeEventListener('pointermove', lamp); removeEventListener('pointerdown', lamp); document.documentElement.removeEventListener('pointerleave', off); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lastFlip = useRef(flip.n), lastFade = useRef(fade);
  useEffect(() => { const b = board.current; if (!b) return; if (fade !== lastFade.current) { lastFade.current = fade; b.startFade(); user.current.z = 1; applyCam(); } if (flip.n !== lastFlip.current) { lastFlip.current = flip.n; b.startFlip(flip.dir); user.current.z = 1; applyCam(); } b.doc = doc; b.invalidate(); }, [doc, flip, fade, applyCam]);
  useEffect(() => { board.current?.invalidate(); }, [sel, more, aim, tool]);
  useEffect(() => { const b = board.current; if (b) { b.dark = dark; b.preview = preview; b.invalidate(); } }, [dark, preview]);
  useEffect(() => { layout(); }, [sel === null && !line, drawer === null, panelOpen, layout]); // eslint-disable-line react-hooks/exhaustive-deps

  const toPage = useCallback((x: number, y: number) => { const b = board.current; if (!b) return { x: PAGE_W / 2, y: PAGE_H / 2 }; const v = b.view; return { x: (x - innerWidth / 2) / v.z + v.x, y: (y - innerHeight / 2) / v.z + v.y }; }, []);

  /* one gesture = one undo step */
  const gesture = useCallback((move: (e: PointerEvent) => void, up?: (e: PointerEvent) => void) => {
    const end = (e: PointerEvent) => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); up?.(e); };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }, []);

  /** Pick something up. Alt leaves a copy behind, shift keeps it on a straight line, and anything else that's picked comes along. */
  const drag = useCallback((it: Item, e: { clientX: number; clientY: number }, opts: { copy?: boolean; tap?: () => void; alone?: boolean } = {}) => {
    const b = board.current!, tag = `g:${uid()}`, p0 = toPage(e.clientX, e.clientY); let main = it, moved = false;
    const all = opts.alone ? [it] : picked(); let group = all.some((i) => i.id === it.id) ? all : [it];
    const lift = () => {
      if (opts.copy) { const c = group.map((i) => cloneItem(i, 0)); main = c[group.findIndex((i) => i.id === it.id)]; group = c; act.drop(c, tag); }
      const a = (-main.rot * Math.PI) / 180, dx = p0.x - main.x, dy = p0.y - main.y, skin = b.skinOf(it.id), hw = (it.w * (skin?.sx ?? 1)) / 2, hh = (it.h * (skin?.sy ?? 1)) / 2;
      b.hold = { id: main.id, gx: clamp(dx * Math.cos(a) - dy * Math.sin(a), -hw, hw), gy: clamp(dx * Math.sin(a) + dy * Math.cos(a), -hh, hh) }; b.invalidate();
    };
    if (!opts.copy) lift(); document.body.classList.add('is-holding');
    gesture((m) => {
      if (!moved) { if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 3) return; moved = true; if (opts.copy) lift(); }
      const p = toPage(m.clientX, m.clientY); let dx = p.x - p0.x, dy = p.y - p0.y; if (m.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const was = new Map(group.map((i) => [i.id, i])); act.patchAll(group.map((i) => i.id), (i) => { const o = was.get(i.id)!; return { x: clamp(o.x + dx, 0, PAGE_W), y: clamp(o.y + dy, 0, PAGE_H) }; }, tag);
    }, () => { b.hold = null; document.body.classList.remove('is-holding'); b.invalidate(); if (!moved) opts.tap?.(); });
  }, [gesture, toPage]);

  /** On the line, dragging a photo changes its place in the queue; the rest shuffle along. */
  const shuffle = useCallback((it: Item, e: { clientX: number; clientY: number }) => {
    const b = board.current!, tag = `g:${uid()}`, p0 = toPage(e.clientX, e.clientY); let moved = false;
    gesture((m) => {
      if (!moved) { if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 6) return; moved = true; b.hold = { id: it.id, gx: 0, gy: -it.h * 0.4 }; document.body.classList.add('is-holding'); }
      const p = toPage(m.clientX, m.clientY), page = here(st().doc), from = page.items.findIndex((i) => i.id === it.id), to = slotAt(page, p.x, p.y); act.queue(it.id, from === to ? from : to, { x: it.x + p.x - p0.x, y: it.y + p.y - p0.y }, tag);
    }, () => { if (!moved) return; b.hold = null; document.body.classList.remove('is-holding'); act.queue(it.id, here(st().doc).items.findIndex((i) => i.id === it.id), null, tag); b.invalidate(); });
  }, [gesture, toPage]);

  useEffect(() => {
    desk.toPage = toPage;
    desk.carry = (it, e) => { const p = toPage(e.clientX, e.clientY); const n = { ...it, x: p.x, y: p.y }; act.add(n); drag(n, e, { alone: true }); };
    desk.zoom = (k) => { const f = fit.current; if (k) lean(f.cx, f.cy, k); else user.current.z = 1; applyCam(); };
    desk.centre = () => { const f = fit.current, p = toPage(f.cx, f.cy); return { x: clamp(p.x + (Math.random() - 0.5) * 300, 120, PAGE_W - 120), y: clamp(p.y + (Math.random() - 0.5) * 200, 120, PAGE_H - 120) }; };
  }, [toPage, drag, applyCam]); // eslint-disable-line react-hooks/exhaustive-deps

  /* crayon + scissors draw on a light overlay, then become real things on release */
  const sketch = useCallback((e: React.PointerEvent, cut: Item | null) => {
    const c = ink.current!, began = performance.now(); const d = Math.min(2, devicePixelRatio); c.width = innerWidth * d; c.height = innerHeight * d; const g = c.getContext('2d')!; g.scale(d, d); g.lineCap = g.lineJoin = 'round';
    const k = st().crayon, z = board.current!.view.z, pts: number[] = [e.clientX, e.clientY]; g.strokeStyle = g.fillStyle = cut ? '#fff' : k.c1; g.lineWidth = 2.5; if (cut) { g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 3; g.setLineDash([9, 7]); } else c.style.opacity = '0.9';
    let raf = 0;
    const paint = () => { raf = 0; g.clearRect(0, 0, innerWidth, innerHeight); if (!cut) { inkStroke(g, steady(evenly(pts, 3), k.smooth), k.size * z, k.taper / 100); return; } g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); };
    paint();
    gesture((m) => { for (const q of m.getCoalescedEvents?.().length ? m.getCoalescedEvents() : [m]) { const l = pts.length; if (Math.hypot(q.clientX - pts[l - 2], q.clientY - pts[l - 1]) > 1.2) pts.push(q.clientX, q.clientY); } raf ||= requestAnimationFrame(paint); }, () => {
      cancelAnimationFrame(raf);
      const wipe = () => setTimeout(() => { g.clearRect(0, 0, 1e5, 1e5); c.style.opacity = ''; }, 60);
      if (cut) {
        wipe(); if (pts.length < 12) return; const uv: number[] = []; for (let i = 0; i < pts.length; i += 2) { const p = toPage(pts[i], pts[i + 1]), q = onPhoto(cut, p.x, p.y); uv.push(q.u, q.v); }
        st().set({ tool: 'move' }); void snip(cut.src!, uv, cut.mask).then((m) => fitToMask(cut, m, cut.finish.cut === 'print' || cut.finish.cut === 'instant' || cut.finish.cut === 'stamp' ? { finish: { ...cut.finish, cut: 'scissors', coat: 'paper', border: 3 } } : {})).catch(() => st().say("the scissors slipped, try that again")); return;
      }
      const P: number[] = [], even = evenly(pts, 3); for (let i = 0; i < even.length; i += 2) { const p = toPage(even[i], even[i + 1]); P.push(p.x, p.y); }
      const s = st(), prev = here(s.doc).items.at(-1); const join = prev?.kind === 'drawing' && prev.id === lastDraw.current.id && began - lastDraw.current.t < 2200 && prev.drawing?.mat === k.mat && prev.drawing.c1 === k.c1 && (prev.drawing.smooth ?? 0) === k.smooth && !prev.rot ? prev : null;
      const all: { p: number[]; w: number; taper?: number }[] = [{ p: P, w: k.size, taper: k.taper / 100 }]; if (join) for (const q of join.drawing!.strokes) all.unshift({ p: q.pts.map((v, i) => (i % 2 ? join.y + (v - 0.5) * join.h : join.x + (v - 0.5) * join.w)), w: q.w * join.w, taper: q.taper });
      const xs = all.flatMap((q) => q.p.filter((_, i) => !(i % 2))), ys = all.flatMap((q) => q.p.filter((_, i) => i % 2)), m = Math.max(...all.map((q) => q.w)) * 1.6 + 8;
      const x0 = Math.min(...xs) - m, x1 = Math.max(...xs) + m, y0 = Math.min(...ys) - m, y1 = Math.max(...ys) + m, w = x1 - x0, h = y1 - y0;
      const strokes: Stroke[] = all.map((q) => ({ w: q.w / w, taper: q.taper, pts: q.p.map((v, i) => (i % 2 ? (v - y0) / h : (v - x0) / w)) }));
      const it: Item = { id: join?.id ?? uid(), kind: 'drawing', x: (x0 + x1) / 2, y: (y0 + y1) / 2, w, h, rot: 0, flip: false, seed: join?.seed ?? 7, stack: join?.stack ?? [], finish: { ...FIN.bare }, drawing: { strokes, mat: k.mat, c1: k.c1, c2: k.c2, smooth: k.smooth } };
      if (join) act.patch(join.id, it); else st().edit((dd) => ({ ...dd, pages: dd.pages.map((p, i) => (i === dd.at ? { ...p, items: [...p.items, it] } : p)) }));
      lastDraw.current = { id: it.id, t: performance.now() }; wipe();
    });
  }, [gesture, toPage]);
  const lastDraw = useRef({ id: '', t: 0 });

  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const onDown = (e: React.PointerEvent) => {
    const b = board.current; if (!b || intro) return; (document.activeElement as HTMLElement | null)?.blur?.();
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 2) { pinch(); return; }
    if (space || e.button === 1) { e.preventDefault(); pan(e); return; }
    if (tool === 'crayon' && e.button === 0) { sketch(e, null); return; }
    const p = toPage(e.clientX, e.clientY);
    if (tool === 'scissors' && item?.src) { sketch(e, item); return; }
    const hit = e.button === 0 ? b.hit(p.x, p.y) : null;
    if (tool === 'pick') {
      st().set({ tool: 'move' }); const t = item?.src ? item : null; if (!t || hit?.id !== t.id) { st().say('tap the thing you want to keep, on the photo'); return; }
      const q = onPhoto(t, p.x, p.y); st().say('cutting…');
      void cutAround(t.src!, q.u, q.v).then(async (m) => { await fitToMask(t, m, { finish: { ...FIN.sticker } }); st().set({ note: null }); }).catch(() => st().say("couldn't find an edge there. try tapping the middle of it, or use the scissors")); return;
    }
    if (line) { if (hit) { st().set({ solo: !!hit.own }); st().select(hit.id); shuffle(hit, e); } else if (user.current.z > 1.01) pan(e); else { st().select(null); st().set({ solo: false }); } return; }
    if (hit) {
      if (drawer) st().set({ drawer: null }); const s = st(), ids = [s.sel, ...s.more].filter((i): i is string => !!i), inn = ids.includes(hit.id);
      if (e.shiftKey) { if (inn && ids.length > 1) { const l = ids.filter((i) => i !== hit.id); s.select(l[0], l.slice(1)); return; } if (!inn) s.select(hit.id, ids); }
      else if (!inn) s.select(hit.id);
      if (!hit.locked) drag(hit, e, { copy: e.altKey, tap: inn && ids.length > 1 && !e.shiftKey ? () => st().select(hit.id) : undefined }); return;
    }
    if (e.button) return; const clear = () => { st().select(null); if (st().drawer) st().set({ drawer: null }); };
    if (e.pointerType === 'touch' || (user.current.z > 1.01 && !e.shiftKey)) { pan(e, clear); return; }
    /* nothing under the pointer: draw a box round things to pick them all up */
    const el = band.current!, x0 = e.clientX, y0 = e.clientY, had = e.shiftKey ? picked().map((i) => i.id) : []; let on = false;
    gesture((m) => {
      if (!on && Math.hypot(m.clientX - x0, m.clientY - y0) < 5) return; on = true; const x = Math.min(x0, m.clientX), y = Math.min(y0, m.clientY), w = Math.abs(m.clientX - x0), h = Math.abs(m.clientY - y0); el.style.cssText = `display:block;left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
      const a = toPage(x, y), z = toPage(x + w, y + h), got = here(st().doc).items.filter((i) => { if (i.locked) return false; const r = (i.rot * Math.PI) / 180, bw = (Math.abs(i.w * Math.cos(r)) + Math.abs(i.h * Math.sin(r))) * 0.38, bh = (Math.abs(i.w * Math.sin(r)) + Math.abs(i.h * Math.cos(r))) * 0.38; return i.x + bw > a.x && i.x - bw < z.x && i.y + bh > a.y && i.y - bh < z.y; }).map((i) => i.id);
      const ids = [...new Set([...had, ...got])], s = st(); if (ids.join() !== [...s.more, s.sel ?? ''].join()) s.select(ids.at(-1) ?? null, ids.slice(0, -1));
    }, () => { el.style.display = ''; if (!on && !had.length) clear(); });
  };
  const pan = (e: { clientX: number; clientY: number }, tap?: () => void) => {
    const u0 = { ...user.current }, x0 = e.clientX, y0 = e.clientY; let moved = false;
    gesture((m) => { if (fingers.current.size > 1) return; if (Math.hypot(m.clientX - x0, m.clientY - y0) > 4) moved = true; const z = fit.current.z * user.current.z; user.current.x = u0.x - (m.clientX - x0) / z; user.current.y = u0.y - (m.clientY - y0) / z; applyCam(); }, () => { if (!moved) tap?.(); });
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.code !== 'Space' || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test((e.target as HTMLElement).tagName)) return; e.preventDefault(); space = true; document.body.classList.add('is-panning'); }, off = (e: KeyboardEvent) => { if (e.code === 'Space') { space = false; document.body.classList.remove('is-panning'); } }, lost = () => { space = false; document.body.classList.remove('is-panning'); };
    addEventListener('keydown', on); addEventListener('keyup', off); addEventListener('blur', lost); return () => { removeEventListener('keydown', on); removeEventListener('keyup', off); removeEventListener('blur', lost); };
  }, []);
  const pinch = () => {
    const d = () => { const [a, b] = [...fingers.current.values()]; return { l: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }; let p = d(); board.current!.hold = null;
    const mv = (e: PointerEvent) => { if (!fingers.current.has(e.pointerId) || fingers.current.size < 2) return; fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); const n = d(); lean(n.x, n.y, n.l / p.l); const z = fit.current.z * user.current.z; user.current.x -= (n.x - p.x) / z; user.current.y -= (n.y - p.y) / z; applyCam(); p = n; };
    addEventListener('pointermove', mv); const end = () => { if (fingers.current.size < 2) { removeEventListener('pointermove', mv); removeEventListener('pointerup', end); } }; addEventListener('pointerup', end);
  };
  useEffect(() => { const up = (e: PointerEvent) => fingers.current.delete(e.pointerId); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true); return () => { removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); }; }, []);

  /** Zoom keeping whatever is under the cursor under the cursor. */
  const lean = useCallback((x: number, y: number, k: number) => { const u = user.current, f = fit.current; const z0 = f.z * u.z; const px = u.x + (x - f.cx) / z0, py = u.y + (y - f.cy) / z0; u.z = clamp(u.z * k, 1, 6); const z1 = f.z * u.z; u.x = px - (x - f.cx) / z1; u.y = py - (y - f.cy) / z1; }, []);
  useEffect(() => {
    const c = canvas.current!; const wh = (e: WheelEvent) => { e.preventDefault(); if (st().intro) return; const mouse = e.deltaMode !== 0 || (Math.abs(e.deltaY) >= 80 && e.deltaX === 0 && Number.isInteger(e.deltaY)); if (e.ctrlKey || e.metaKey || mouse) lean(e.clientX, e.clientY, Math.exp(-clamp(e.deltaY, -120, 120) * (mouse ? 0.0022 : 0.011))); else { const z = fit.current.z * user.current.z; user.current.x += e.deltaX / z; user.current.y += e.deltaY / z; } applyCam(); };
    c.addEventListener('wheel', wh, { passive: false }); return () => c.removeEventListener('wheel', wh);
  }, [applyCam, lean]);

  const onHover = (e: React.PointerEvent) => { const b = board.current; if (!b || e.buttons || e.pointerType === 'touch' || tool !== 'move') return; const p = toPage(e.clientX, e.clientY), h = b.hit(p.x, p.y)?.id ?? null; if (h !== b.hover) { b.hover = h; canvas.current!.style.cursor = h ? 'grab' : ''; b.invalidate(); } };
  useEffect(() => { if (board.current) board.current.hover = null; }, [doc.at]);

  /* handles */
  const scale = (e: React.PointerEvent, sx: number, sy: number) => {
    e.stopPropagation(); const it = item!, tag = `g:${uid()}`, a = (it.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); const ax = it.x - (sx * it.w * c) / 2 + (sy * it.h * s) / 2, ay = it.y - (sx * it.w * s) / 2 - (sy * it.h * c) / 2;
    const diag = Math.hypot(it.w, it.h), ux = (sx * it.w * c - sy * it.h * s) / diag, uy = (sx * it.w * s + sy * it.h * c) / diag; const p0 = toPage(e.clientX, e.clientY), g0 = (p0.x - ax) * ux + (p0.y - ay) * uy;
    gesture((m) => { const p = toPage(m.clientX, m.clientY); const mid = m.altKey; const k = clamp((diag + ((p.x - ax) * ux + (p.y - ay) * uy - g0) * (mid ? 2 : 1)) / diag, 34 / Math.max(it.w, it.h), 2400 / Math.max(it.w, it.h)); const x = mid ? it.x : ax + ux * diag * k * 0.5, y = mid ? it.y : ay + uy * diag * k * 0.5; act.patch(it.id, it.kind === 'text' ? { em: (it.em ?? 150) * k, x, y } : { w: it.w * k, h: it.h * k, x, y }, tag); });
  };
  const turn = (e: React.PointerEvent) => { e.stopPropagation(); const it = item!, tag = `g:${uid()}`, p0 = toPage(e.clientX, e.clientY), a0 = Math.atan2(p0.y - it.y, p0.x - it.x); gesture((m) => { const p = toPage(m.clientX, m.clientY); let r = it.rot + ((Math.atan2(p.y - it.y, p.x - it.x) - a0) * 180) / Math.PI; r = ((r + 540) % 360) - 180; const grid = m.shiftKey ? 15 : 45, near = Math.round(r / grid) * grid; if (m.shiftKey || Math.abs(r - near) < 2.6) r = near; act.patch(it.id, { rot: r }, tag); }); };
  /** Side handles crop photos and stretch tape / paper. */
  const side = (e: React.PointerEvent, ax: 'x' | 'y', dir: 1 | -1) => {
    e.stopPropagation(); const it = item!, tag = `g:${uid()}`, a = (it.rot * Math.PI) / 180, vx = ax === 'x' ? Math.cos(a) : -Math.sin(a), vy = ax === 'x' ? Math.sin(a) : Math.cos(a), p0 = toPage(e.clientX, e.clientY), c = it.crop ?? { x: 0, y: 0, w: 1, h: 1 }; const L0 = ax === 'x' ? it.w : it.h, full = ax === 'x' ? it.w / c.w : it.h / c.h;
    const imgDir = ax === 'x' && it.flip ? -dir : dir, used = ax === 'x' ? c.x : c.y, span = ax === 'x' ? c.w : c.h, room = imgDir > 0 ? (1 - used) * full : (used + span) * full;
    gesture((m) => { const p = toPage(m.clientX, m.clientY), d = ((p.x - p0.x) * vx + (p.y - p0.y) * vy) * dir; const L = clamp(L0 + d, 30, it.src ? room : 1800), mv = ((L - L0) / 2) * dir; const q: Partial<Item> = { x: it.x + vx * mv, y: it.y + vy * mv }; if (ax === 'x') q.w = L; else q.h = L; if (it.src) { const n = { ...c }, f = L / full; if (ax === 'x') { if (imgDir < 0) n.x = c.x + c.w - f; n.w = f; } else { if (imgDir < 0) n.y = c.y + c.h - f; n.h = f; } q.crop = n; } act.patch(it.id, q, tag); });
  };

  const aimAt = (e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault(); const it = item!, t = aimed(it, aim); if (!t) return;
    gesture((m) => { const p = toPage(m.clientX, m.clientY), a = (-it.rot * Math.PI) / 180, dx = p.x - it.x, dy = p.y - it.y, lx = (dx * Math.cos(a) - dy * Math.sin(a)) * (it.flip ? -1 : 1), ly = dx * Math.sin(a) + dy * Math.cos(a), x = Math.round(clamp((lx / it.w + 0.5) * 100, 0, 100)), y = Math.round(clamp((ly / it.h + 0.5) * 100, 0, 100));
      act.look(it.id, (i) => ({ stack: i.stack.map((l) => (l.id !== t.l.id ? l : t.where ? { ...l, where: { ...l.where!, x, y } } : { ...l, params: { ...l.params, cx: x, cy: y } })) }), 'aim'); });
  };

  useEffect(() => {
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); setDrop(true); } }, leave = (e: DragEvent) => { if (!e.relatedTarget) setDrop(false); };
    const dr = (e: DragEvent) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); setDrop(false); void addFiles([...e.dataTransfer.files], st().intro ? undefined : toPage(e.clientX, e.clientY)); };
    addEventListener('dragover', over); addEventListener('dragleave', leave); addEventListener('drop', dr); return () => { removeEventListener('dragover', over); removeEventListener('dragleave', leave); removeEventListener('drop', dr); };
  }, [toPage]);

  const many = more.length > 0, boxed = item && tool === 'move' && !intro && !item.locked && !many && !line; const sides = item && ((item.kind === 'photo') || item.kind === 'tape' || item.kind === 'paper');
  const rings = !intro && (many || line) ? [sel, ...more].filter((i): i is string => !!i) : [], target = !intro && tool === 'move' ? aimed(item, aim) : null;
  return (
    <>
      <canvas ref={canvas} className="desk" data-tool={tool} onPointerDown={onDown} onPointerMove={onHover} onDoubleClick={() => { if (item?.kind === 'text') document.querySelector<HTMLTextAreaElement>('#words-input')?.focus(); }} onContextMenu={(e) => e.preventDefault()} aria-label="your scrapbook page" />
      <canvas ref={ink} className="ink" aria-hidden />
      {boxed && (
        <div ref={box} className="grip" data-testid="grip">
          {([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => <button key={`${x}${y}`} type="button" tabIndex={-1} aria-label="resize" className="corner" data-x={x} data-y={y} onPointerDown={(e) => scale(e, x, y)} />)}
          {sides && ([['x', 1], ['x', -1], ['y', 1], ['y', -1]] as const).filter(([a]) => item.kind !== 'tape' || a === 'x').map(([a, d]) => <button key={a + d} type="button" tabIndex={-1} aria-label={item.src ? 'crop this side' : 'stretch'} className="side" data-a={a} data-d={d} onPointerDown={(e) => side(e, a, d)} />)}
          <button type="button" tabIndex={-1} aria-label="turn" className="turn" onPointerDown={turn} />
        </div>
      )}
      {rings.map((id) => <div key={id} className="pickring" aria-hidden ref={(el) => { if (el) picks.current.set(id, el); else picks.current.delete(id); }} />)}
      {target && <><div ref={aimRing} className="aim-ring" aria-hidden /><button ref={aimEl} type="button" tabIndex={-1} className="aim" aria-label="drag to choose where" onPointerDown={aimAt} /></>}
      <div ref={band} className="band" aria-hidden />
      {zoom > 1.02 && !intro && <button type="button" className="zoomed" onClick={() => { user.current.z = 1; applyCam(); }}>{Math.round(zoom * 100)}%, step back</button>}
      {drop && <div className="dropping"><p>let go!</p></div>}
      {fail && <div className="nogl"><p>Binkli needs WebGL 2 to light the desk, and this browser has it switched off. Try a recent Chrome, Firefox or Safari, or turn on hardware acceleration.</p></div>}
    </>
  );
}
