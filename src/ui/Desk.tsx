import { useCallback, useEffect, useRef, useState } from 'react';
import { Board } from '../gl/board';
import type { Stroke } from '../gl/type';
import { loadPic, putAsset } from '../state/assets';
import { cutAround, maskBounds, snip } from '../state/cut';
import { FIN, PAGE_H, PAGE_W, photo, uid, type Item } from '../state/doc';
import { act, here, useStore } from '../state/store';

export const PANEL_W = 400, NARROW = '(max-width: 860px)';
const st = () => useStore.getState();
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Lets drawers hand an item to the desk mid-drag ("peel a sticker off the sheet"). */
export const desk = {
  toPage: (_x: number, _y: number) => ({ x: PAGE_W / 2, y: PAGE_H / 2 }),
  carry: (_it: Item, _e: { clientX: number; clientY: number }) => {},
  centre: () => ({ x: PAGE_W / 2 + (Math.random() - 0.5) * 260, y: PAGE_H / 2 + (Math.random() - 0.5) * 160 }),
};

export async function addFiles(files: File[], at?: { x: number; y: number }) {
  const pics = files.filter((f) => f.type.startsWith('image/'));
  if (!pics.length) { if (files.length) st().say("that's not a picture I can open"); return; }
  const made: Item[] = [];
  for (const [i, f] of pics.entries()) {
    try { const src = await putAsset(f); const p = await loadPic(src); const c = at ?? desk.centre(); made.push(photo(src, p.w, p.h, c.x + i * 46, c.y + i * 34, pics.length > 3 ? 320 : 460)); }
    catch { st().say(`couldn't open ${f.name}`); }
  }
  if (made.length) { st().set({ drawer: null, tool: 'move', intro: false }); act.add(...made); }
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
  const board = useRef<Board | null>(null);
  const fit = useRef({ z: 1, cx: 0, cy: 0, W: 1, H: 1 });
  const user = useRef({ z: 1, x: PAGE_W / 2, y: PAGE_H / 2 });
  const quality = useRef(1);
  const [zoom, setZoom] = useState(1);
  const [fail, setFail] = useState(false);
  const [drop, setDrop] = useState(false);
  const { doc, sel, dark, preview, tool, drawer, intro, flip, crayon } = useStore();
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
    const s = st(), open = !s.intro, busy = s.sel !== null || s.drawer !== null;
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
    b.onFrame = (v) => {                                                    // keep the handles glued to the item, spring and all
      const el = box.current, s = st(), it = here(s.doc).items.find((i) => i.id === s.sel); if (!el || !it) return;
      const p = b.pose(it.id) ?? { x: it.x, y: it.y, rot: (it.rot * Math.PI) / 180, s: 1 }; const pad = it.kind === 'text' || it.kind === 'drawing' ? -0.12 * Math.min(it.em ?? 60, 160) : it.finish.cut === 'bare' ? 4 : it.finish.border * 0.01 * Math.min(it.w, it.h) + 6;
      el.style.width = `${(it.w + pad * 2) * v.z * p.s}px`; el.style.height = `${(it.h + pad * 2) * v.z * p.s}px`;
      el.style.transform = `translate(${(p.x - v.x) * v.z + innerWidth / 2}px, ${(p.y - v.y) * v.z + innerHeight / 2}px) rotate(${p.rot}rad) translate(-50%, -50%)`;
    };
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

  const lastFlip = useRef(flip.n);
  useEffect(() => { const b = board.current; if (!b) return; if (flip.n !== lastFlip.current) { lastFlip.current = flip.n; b.startFlip(flip.dir); user.current.z = 1; applyCam(); } b.doc = doc; b.invalidate(); }, [doc, flip, applyCam]);
  useEffect(() => { const b = board.current; if (b) { b.dark = dark; b.preview = preview; b.invalidate(); } }, [dark, preview]);
  useEffect(() => { layout(); }, [sel === null, drawer === null, panelOpen, layout]); // eslint-disable-line react-hooks/exhaustive-deps

  const toPage = useCallback((x: number, y: number) => { const b = board.current; if (!b) return { x: PAGE_W / 2, y: PAGE_H / 2 }; const v = b.view; return { x: (x - innerWidth / 2) / v.z + v.x, y: (y - innerHeight / 2) / v.z + v.y }; }, []);

  /* one gesture = one undo step */
  const gesture = useCallback((move: (e: PointerEvent) => void, up?: (e: PointerEvent) => void) => {
    const end = (e: PointerEvent) => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); up?.(e); };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }, []);

  const drag = useCallback((it: Item, e: { clientX: number; clientY: number }) => {
    const b = board.current!; const p0 = toPage(e.clientX, e.clientY), tag = `g:${uid()}`; const a = (-it.rot * Math.PI) / 180, dx = p0.x - it.x, dy = p0.y - it.y;
    const skin = b.skinOf(it.id); const hw = (it.w * (skin?.sx ?? 1)) / 2, hh = (it.h * (skin?.sy ?? 1)) / 2;
    b.hold = { id: it.id, gx: clamp(dx * Math.cos(a) - dy * Math.sin(a), -hw, hw), gy: clamp(dx * Math.sin(a) + dy * Math.cos(a), -hh, hh) }; b.invalidate();
    document.body.classList.add('is-holding');
    gesture((m) => { const p = toPage(m.clientX, m.clientY); act.patch(it.id, { x: clamp(it.x + p.x - p0.x, 0, PAGE_W), y: clamp(it.y + p.y - p0.y, 0, PAGE_H) }, tag); }, () => { b.hold = null; document.body.classList.remove('is-holding'); b.invalidate(); });
  }, [gesture, toPage]);

  useEffect(() => {
    desk.toPage = toPage;
    desk.carry = (it, e) => { const p = toPage(e.clientX, e.clientY); const n = { ...it, x: p.x, y: p.y }; act.add(n); drag(n, e); };
    desk.centre = () => { const f = fit.current, p = toPage(f.cx, f.cy); return { x: clamp(p.x + (Math.random() - 0.5) * 300, 120, PAGE_W - 120), y: clamp(p.y + (Math.random() - 0.5) * 200, 120, PAGE_H - 120) }; };
  }, [toPage, drag]);

  /* crayon + scissors draw on a light overlay, then become real things on release */
  const sketch = useCallback((e: React.PointerEvent, cut: Item | null) => {
    const c = ink.current!, began = performance.now(); const d = Math.min(2, devicePixelRatio); c.width = innerWidth * d; c.height = innerHeight * d; const g = c.getContext('2d')!; g.scale(d, d); g.lineCap = g.lineJoin = 'round';
    const k = st().crayon, z = board.current!.view.z, pts: number[] = [e.clientX, e.clientY]; g.strokeStyle = cut ? '#fff' : k.c1; g.lineWidth = cut ? 2.5 : k.size * z; if (cut) { g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 3; g.setLineDash([9, 7]); } else g.globalAlpha = 0.9;
    const paint = () => { g.clearRect(0, 0, innerWidth, innerHeight); g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); if (pts.length <= 2) g.lineTo(pts[0] + 0.1, pts[1]); g.stroke(); };
    paint();
    gesture((m) => { const l = pts.length; if (Math.hypot(m.clientX - pts[l - 2], m.clientY - pts[l - 1]) > 2.2) { pts.push(m.clientX, m.clientY); paint(); } }, () => {
      const wipe = () => setTimeout(() => g.clearRect(0, 0, 1e5, 1e5), 60);
      if (cut) {
        wipe(); if (pts.length < 12) return; const uv: number[] = []; for (let i = 0; i < pts.length; i += 2) { const p = toPage(pts[i], pts[i + 1]), q = onPhoto(cut, p.x, p.y); uv.push(q.u, q.v); }
        st().set({ tool: 'move' }); void snip(cut.src!, uv, cut.mask).then((m) => fitToMask(cut, m, cut.finish.cut === 'print' || cut.finish.cut === 'instant' || cut.finish.cut === 'stamp' ? { finish: { ...cut.finish, cut: 'scissors', coat: 'paper', border: 3 } } : {})).catch(() => st().say("the scissors slipped, try that again")); return;
      }
      const P: number[] = []; for (let i = 0; i < pts.length; i += 2) { const p = toPage(pts[i], pts[i + 1]); P.push(p.x, p.y); }
      const s = st(), prev = here(s.doc).items.at(-1); const join = prev?.kind === 'drawing' && prev.id === lastDraw.current.id && began - lastDraw.current.t < 2200 && prev.drawing?.mat === k.mat && prev.drawing.c1 === k.c1 && !prev.rot ? prev : null;
      const all: { p: number[]; w: number }[] = [{ p: P, w: k.size }]; if (join) for (const q of join.drawing!.strokes) all.unshift({ p: q.pts.map((v, i) => (i % 2 ? join.y + (v - 0.5) * join.h : join.x + (v - 0.5) * join.w)), w: q.w * join.w });
      const xs = all.flatMap((q) => q.p.filter((_, i) => !(i % 2))), ys = all.flatMap((q) => q.p.filter((_, i) => i % 2)), m = Math.max(...all.map((q) => q.w)) * 1.6 + 8;
      const x0 = Math.min(...xs) - m, x1 = Math.max(...xs) + m, y0 = Math.min(...ys) - m, y1 = Math.max(...ys) + m, w = x1 - x0, h = y1 - y0;
      const strokes: Stroke[] = all.map((q) => ({ w: q.w / w, pts: q.p.map((v, i) => (i % 2 ? (v - y0) / h : (v - x0) / w)) }));
      const it: Item = { id: join?.id ?? uid(), kind: 'drawing', x: (x0 + x1) / 2, y: (y0 + y1) / 2, w, h, rot: 0, flip: false, seed: join?.seed ?? 7, stack: join?.stack ?? [], finish: { ...FIN.bare }, drawing: { strokes, mat: k.mat, c1: k.c1, c2: k.c2 } };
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
    if (tool === 'crayon' && e.button === 0) { sketch(e, null); return; }
    const p = toPage(e.clientX, e.clientY);
    if (tool === 'scissors' && item?.src) { sketch(e, item); return; }
    const hit = e.button === 0 ? b.hit(p.x, p.y) : null;
    if (tool === 'pick') {
      st().set({ tool: 'move' }); const t = item?.src ? item : null; if (!t || hit?.id !== t.id) { st().say('tap the thing you want to keep, on the photo'); return; }
      const q = onPhoto(t, p.x, p.y); st().say('cutting…');
      void cutAround(t.src!, q.u, q.v).then(async (m) => { await fitToMask(t, m, { finish: { ...FIN.sticker } }); st().set({ note: null }); }).catch(() => st().say("couldn't find an edge there. try tapping the middle of it, or use the scissors")); return;
    }
    if (hit) { if (drawer) st().set({ drawer: null }); st().select(hit.id); if (!hit.locked) drag(hit, e); return; }
    const u0 = { ...user.current }, x0 = e.clientX, y0 = e.clientY; let moved = false;
    gesture((m) => { if (fingers.current.size > 1) return; if (Math.hypot(m.clientX - x0, m.clientY - y0) > 4) moved = true; const z = fit.current.z * user.current.z; user.current.x = u0.x - (m.clientX - x0) / z; user.current.y = u0.y - (m.clientY - y0) / z; applyCam(); }, () => { if (!moved) { st().select(null); if (st().drawer) st().set({ drawer: null }); } });
  };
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

  /* handles */
  const scale = (e: React.PointerEvent, sx: number, sy: number) => {
    e.stopPropagation(); const it = item!, tag = `g:${uid()}`, a = (it.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); const ax = it.x - (sx * it.w * c) / 2 + (sy * it.h * s) / 2, ay = it.y - (sx * it.w * s) / 2 - (sy * it.h * c) / 2;
    const diag = Math.hypot(it.w, it.h), ux = (sx * it.w * c - sy * it.h * s) / diag, uy = (sx * it.w * s + sy * it.h * c) / diag; const p0 = toPage(e.clientX, e.clientY), g0 = (p0.x - ax) * ux + (p0.y - ay) * uy;
    gesture((m) => { const p = toPage(m.clientX, m.clientY); const k = clamp((diag + (p.x - ax) * ux + (p.y - ay) * uy - g0) / diag, 34 / Math.max(it.w, it.h), 2400 / Math.max(it.w, it.h)); const x = ax + ux * diag * k * 0.5, y = ay + uy * diag * k * 0.5; act.patch(it.id, it.kind === 'text' ? { em: (it.em ?? 150) * k, x, y } : { w: it.w * k, h: it.h * k, x, y }, tag); });
  };
  const turn = (e: React.PointerEvent) => { e.stopPropagation(); const it = item!, tag = `g:${uid()}`, p0 = toPage(e.clientX, e.clientY), a0 = Math.atan2(p0.y - it.y, p0.x - it.x); gesture((m) => { const p = toPage(m.clientX, m.clientY); let r = it.rot + ((Math.atan2(p.y - it.y, p.x - it.x) - a0) * 180) / Math.PI; r = ((r + 540) % 360) - 180; const near = Math.round(r / 45) * 45; if (Math.abs(r - near) < 2.6) r = near; act.patch(it.id, { rot: r }, tag); }); };
  /** Side handles crop photos and stretch tape / paper. */
  const side = (e: React.PointerEvent, ax: 'x' | 'y', dir: 1 | -1) => {
    e.stopPropagation(); const it = item!, tag = `g:${uid()}`, a = (it.rot * Math.PI) / 180, vx = ax === 'x' ? Math.cos(a) : -Math.sin(a), vy = ax === 'x' ? Math.sin(a) : Math.cos(a), p0 = toPage(e.clientX, e.clientY), c = it.crop ?? { x: 0, y: 0, w: 1, h: 1 }; const L0 = ax === 'x' ? it.w : it.h, full = ax === 'x' ? it.w / c.w : it.h / c.h;
    const imgDir = ax === 'x' && it.flip ? -dir : dir, used = ax === 'x' ? c.x : c.y, span = ax === 'x' ? c.w : c.h, room = imgDir > 0 ? (1 - used) * full : (used + span) * full;
    gesture((m) => { const p = toPage(m.clientX, m.clientY), d = ((p.x - p0.x) * vx + (p.y - p0.y) * vy) * dir; const L = clamp(L0 + d, 30, it.src ? room : 1800), mv = ((L - L0) / 2) * dir; const q: Partial<Item> = { x: it.x + vx * mv, y: it.y + vy * mv }; if (ax === 'x') q.w = L; else q.h = L; if (it.src) { const n = { ...c }, f = L / full; if (ax === 'x') { if (imgDir < 0) n.x = c.x + c.w - f; n.w = f; } else { if (imgDir < 0) n.y = c.y + c.h - f; n.h = f; } q.crop = n; } act.patch(it.id, q, tag); });
  };

  useEffect(() => {
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); setDrop(true); } }, leave = (e: DragEvent) => { if (!e.relatedTarget) setDrop(false); };
    const dr = (e: DragEvent) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); setDrop(false); void addFiles([...e.dataTransfer.files], st().intro ? undefined : toPage(e.clientX, e.clientY)); };
    addEventListener('dragover', over); addEventListener('dragleave', leave); addEventListener('drop', dr); return () => { removeEventListener('dragover', over); removeEventListener('dragleave', leave); removeEventListener('drop', dr); };
  }, [toPage]);

  const boxed = item && tool === 'move' && !intro && !item.locked; const sides = item && ((item.kind === 'photo') || item.kind === 'tape' || item.kind === 'paper');
  void crayon;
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
      {zoom > 1.02 && !intro && <button type="button" className="zoomed" onClick={() => { user.current.z = 1; applyCam(); }}>{Math.round(zoom * 100)}%, step back</button>}
      {drop && <div className="dropping"><p>let go!</p></div>}
      {fail && <div className="nogl"><p>Binkli needs WebGL 2 to light the desk, and this browser has it switched off. Try a recent Chrome, Firefox or Safari, or turn on hardware acceleration.</p></div>}
    </>
  );
}
