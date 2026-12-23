import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import type { Board } from './gl/board';
import { MAT } from './gl/materials';
import { PAPER_PRESETS, TAPE_PRESETS } from './gl/stock';
import { defaultText } from './gl/type';
import { loadPic, small } from './state/assets';
import { cloneItem, paper, photo, tape, words, type Item } from './state/doc';
import { PICTURES, SCENES, anyScene, fill } from './state/starter';
import { act, here, picked, restore, useStore, type Drawer } from './state/store';
import { Label } from './ui/bits';
import Desk, { NARROW, addFiles, desk, hangFiles } from './ui/Desk';
import { CrayonDrawer, ExportDrawer, KeysDrawer, PageDrawer, PapersDrawer, PhotosDrawer, RecipesDrawer, Stickers, TapeDrawer, WordsDrawer } from './ui/Drawers';
import Edit, { EditMany } from './ui/Edit';
import { BoardCtx, lettering, useMedia } from './ui/engine';
import LinePanel from './ui/Line';
import { ItemThumb } from './ui/Thumbs';

const Intro = lazy(() => import('./ui/Intro'));
const st = useStore.getState;
if (import.meta.env.DEV) (window as unknown as { __s: unknown }).__s = useStore;

const PALE = new Set(['black', 'blueprint', 'chalkboard', 'starmap']);
type Prop = Exclude<Drawer, null> | 'batch' | 'torch';
const TRAY: { id: Prop; name: string; art: string; r: number }[] = [
  { id: 'photos', name: 'photos', art: 'photos', r: -4 }, { id: 'batch', name: 'batch', art: 'line', r: 2 }, { id: 'stickers', name: 'stickers', art: 'stickers', r: 3 }, { id: 'words', name: 'words', art: 'letters', r: -2 }, { id: 'tape', name: 'tape', art: 'tape', r: 5 },
  { id: 'papers', name: 'paper', art: 'papers', r: -3 }, { id: 'crayon', name: 'draw', art: 'crayon', r: 4 }, { id: 'recipes', name: 'recipes', art: 'folders', r: -3 }, { id: 'torch', name: 'torch', art: 'torch', r: 2 },
];
const openDrawer = (id: Drawer) => { const s = st(), open = s.drawer === id ? null : id; s.set({ drawer: open, tool: open === 'crayon' ? 'crayon' : 'move', preview: null, aim: null, ...(open === 'crayon' ? { sel: null, more: [] } : {}) }); };

/* what's been copied. `fresh` means nothing has been copied elsewhere since */
const MARK = 'binkli copy ';
const clip = { items: [] as Item[], look: null as Pick<Item, 'stack' | 'finish'> | null, id: '', fresh: false };
const grab = () => { const l = picked(); if (!l.length) return false; clip.items = structuredClone(l); clip.id = MARK + Math.random().toString(36).slice(2, 9); clip.fresh = true; return true; };
async function putDown() {
  const s = st(), page = here(s.doc); if (page.kind === 'line') { const l = clip.items.filter((i) => i.src && i.kind === 'photo'); if (l.length) { const made = await Promise.all(l.map(async (i) => { const p = await loadPic(small(i.src!)); return { ...cloneItem(i, 0), nat: i.nat ?? ([p.nw, p.nh] as [number, number]) }; })); act.line(made); } return; }
  const l = clip.items.map((i) => { const c = cloneItem(i, 28); if (c.nat) { c.w *= 1.3; c.h *= 1.3; } delete c.nat; delete c.own; return c; }); clip.items = structuredClone(l); act.drop(l);
}

function Tray({ onBatch, away }: { onBatch: () => void; away: boolean }) {
  const { drawer, dark, doc } = useStore(), line = here(doc).kind === 'line';
  const press = (id: Prop) => {
    if (id === 'batch') { const i = doc.pages.findIndex((p) => p.kind === 'line'); if (line || i < 0) onBatch(); else act.go(i); }
    else if (id === 'torch') st().set({ dark: !dark });
    else openDrawer(id);
  };
  const props = line ? TRAY.filter((t) => t.id === 'batch' || t.id === 'torch').map((t) => (t.id === 'batch' ? { ...t, name: 'add photos', art: 'photos' } : t)) : TRAY;
  return (
    <nav className="tray" data-away={away} aria-label="things to put on the page">
      {props.map((t, i) => (
        <motion.button key={t.id} type="button" className="prop" data-lit aria-pressed={t.id === 'torch' ? dark : drawer === t.id} onClick={() => press(t.id)}
          initial={{ y: 170, rotate: t.r * 5 }} animate={{ y: drawer === t.id ? -16 : 0, rotate: drawer === t.id ? 0 : t.r }} transition={{ type: 'spring', stiffness: 420, damping: 20, delay: drawer ? 0 : i * 0.02 }}
          whileHover={{ y: -20, rotate: -t.r * 1.4, scale: 1.09, transition: { type: 'spring', stiffness: 520, damping: 15 } }} whileTap={{ scale: 0.93, y: -6, transition: { type: 'spring', stiffness: 900, damping: 26 } }}>
          <img src={`/art/props/${t.art}.webp`} alt="" draggable={false} /><span>{t.name}</span>
        </motion.button>
      ))}
    </nav>
  );
}
function Note({ text }: { text: string }) {
  return <motion.div className="note" role="status" initial={{ y: -90, rotate: -5 }} animate={{ y: 0, rotate: -1.2 }} exit={{ y: -110, rotate: 4 }} transition={{ type: 'spring', stiffness: 420, damping: 24 }}><ItemThumb it={{ ...tape(TAPE_PRESETS[0].stock, 0, 0), w: 420, h: 46, rot: 0, seed: 6 }} px={900} k="note" /><p>{text}</p></motion.div>;
}

const Working = ({ job }: { job: { what: string; at: number; of: number } }) => <motion.div className="note" role="status" initial={{ y: -90 }} animate={{ y: 0, rotate: 0.8 }} exit={{ y: -110 }}><ItemThumb it={{ ...tape(TAPE_PRESETS[5].stock, 0, 0), w: 420, h: 46, rot: 0, seed: 9 }} px={900} k="working" /><p>{job.what} {job.at} of {job.of}</p></motion.div>;
/** Dropped a big pile: edit them as one, or scatter them on the page? */
function Ask({ files }: { files: File[] }) {
  const go = (f?: () => void) => { st().set({ ask: null }); f?.(); }, box = useRef<HTMLDivElement>(null); useEffect(() => box.current?.querySelector('button')?.focus(), []);
  return <motion.div className="ask-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={(e) => e.target === e.currentTarget && go()}><motion.div ref={box} className="ask" role="dialog" aria-label="what should happen to these photos?" initial={{ y: 60, rotate: -6, scale: 0.8 }} animate={{ y: 0, rotate: -1.5, scale: 1 }} exit={{ y: 40, scale: 0.9 }} transition={{ type: 'spring', stiffness: 380, damping: 24 }}>
    <ItemThumb it={{ ...paper(PAPER_PRESETS[8].stock, 0, 0), w: 560, h: 360, rot: 0, seed: 4 }} px={1100} k="ask" />
    <div><h2>{files.length} photos!</h2><p>hang them up and give them all the same look, or stick them on this page?</p><div className="row"><Label tone="red" onClick={() => go(() => void hangFiles(files))}>edit them together</Label><Label tone="blue" onClick={() => go(() => void addFiles(files, undefined, true))}>on this page</Label></div></div></motion.div></motion.div>;
}
/** An empty page isn't empty: a few prints to grab, or let it set itself. */
function Blank({ id, pale, onPick }: { id: string; pale: boolean; onPick: () => void }) {
  const five = useMemo(() => { let h = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); const l = [...PICTURES], o: typeof PICTURES = []; while (o.length < 5) { h = (h * 1103515245 + 12345) >>> 0; o.push(l.splice((h >>> 8) % l.length, 1)[0]); } return o; }, [id]);
  return <div className="blank" data-pale={pale}><button type="button" className="empty" onClick={onPick}><b>drop a photo here</b><span>or tap to choose one</span></button>
    <p>or play with one of these</p>
    <div className="blank-pics">{five.map((p, i) => <button key={p.id} type="button" title={p.name} aria-label={p.name} style={{ rotate: `${[-5, 3, -2, 5, -4][i]}deg` }} onClick={() => act.add(photo(`/art/pictures/${p.id}.webp`, p.w, p.h, 800, 560, 760))}><ItemThumb it={{ ...photo(`/art/pictures/${p.id}.webp`, p.w, p.h, 0, 0, 480), rot: 0, seed: i }} px={260} /></button>)}</div>
    <Label tone="red" onClick={() => fill(anyScene())}>set it up for me</Label></div>;
}

export default function App() {
  const [board, setBoard] = useState<Board | null>(null); const [leaving, setLeaving] = useState(false); const [first, setFirst] = useState(true);
  const { doc, sel, more, drawer, intro, ready, dark, note, past, future, tool, job, ask } = useStore(); const page = here(doc), item = page.items.find((i) => i.id === sel) ?? null; const file = useRef<HTMLInputElement>(null), pile = useRef<HTMLInputElement>(null); const line = page.kind === 'line', many = more.length ? page.items.filter((i) => i.id === sel || more.includes(i.id)) : []; const narrow = useMedia(NARROW);

  useEffect(() => { void restore().then((had) => setFirst(!had)); }, []);
  const enter = (how: 'open' | 'photo') => {
    if (leaving) return; if (how === 'photo') file.current?.click();
    if (how === 'open' && first && !page.items.length) fill(import.meta.env.DEV && location.hash.includes('cow') ? SCENES[0] : anyScene(), true);
    setLeaving(true); setTimeout(() => { st().set({ intro: false }); setLeaving(false); }, 1150);
  };

  useEffect(() => {
    const typing = (el: EventTarget | null) => el instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && (el as HTMLInputElement).type !== 'range';
    const key = (e: KeyboardEvent) => {
      const s = st(), el = e.target as HTMLElement; if (e.defaultPrevented) return; if (typing(el)) { if (e.key === 'Escape') el.blur(); return; }
      if (s.intro) return; if (s.ask) { if (e.key === 'Escape') s.set({ ask: null }); return; }
      const page = here(s.doc), line = page.kind === 'line', it = page.items.find((i) => i.id === s.sel), m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), hit = () => e.preventDefault(), code = e.code;
      if (m && e.altKey) {
        if (code === 'KeyC' && it) { hit(); clip.look = structuredClone({ stack: it.stack, finish: it.finish }); s.say('look copied'); }
        else if (code === 'KeyV' && it && clip.look) { hit(); const { stack, finish } = clip.look; act.look(it.id, (i) => ({ stack: structuredClone(stack), ...(i.kind === 'tape' ? {} : { finish }) })); }
        return;
      }
      if (m) {
        if (k === 'z') { hit(); if (e.shiftKey) s.redo(); else s.undo(); } else if (k === 'y') { hit(); s.redo(); }
        else if (k === 'c') grab(); else if (k === 'x') { if (grab()) act.remove(); }
        else if (k === 'd') { hit(); if (it && !line) act.duplicate(); }
        else if (k === 'a') { hit(); const l = page.items.filter((i) => !i.locked).map((i) => i.id); if (l.length && !line) { s.set({ drawer: null, tool: 'move' }); s.select(l.at(-1)!, l); } }
        else if (k === 's') { hit(); s.set({ drawer: s.drawer === 'export' ? null : 'export', tool: 'move' }); }
        else if (k === '0') { hit(); desk.zoom(0); } else if (k === '=' || k === '+') { hit(); desk.zoom(1.3); } else if (k === '-') { hit(); desk.zoom(1 / 1.3); }
        return;
      }
      if (e.key === 'Escape') { if (s.tool !== 'move') s.set({ tool: 'move', drawer: s.drawer === 'crayon' ? null : s.drawer }); else if (s.drawer) s.set({ drawer: null }); else { s.select(null); s.set({ solo: false }); } return; }
      if (k === '?') { s.set({ drawer: s.drawer === 'keys' ? null : 'keys', tool: 'move' }); return; }
      if (k === 'l') { s.set({ dark: !s.dark }); return; }
      if (s.tool === 'crayon' && (k === '[' || k === ']')) { s.set({ crayon: { ...s.crayon, size: Math.round(Math.min(90, Math.max(4, s.crayon.size * (k === ']' ? 1.25 : 0.8)))) } }); return; }
      if (line) { if (!it) return; if (k === 'arrowright' || k === 'arrowleft') { if (el.tagName === 'INPUT') return; hit(); const l = page.items, i = l.indexOf(it) + (k === 'arrowright' ? 1 : -1), n = l[(i + l.length) % l.length]; s.set({ solo: !!n.own }); s.select(n.id); } else if (k === 'delete' || k === 'backspace') { hit(); act.remove(it.id); } return; }
      if (!e.shiftKey) {
        if (k === 'v') { s.set({ tool: 'move', drawer: s.drawer === 'crayon' ? null : s.drawer }); return; } if (k === 'b' || k === 'p') { if (s.tool !== 'crayon') openDrawer('crayon'); return; }
        if (k === 't') { openDrawer('words'); return; } if (k === 's') { openDrawer('stickers'); return; } if (k === 'i') { openDrawer('photos'); return; } if (k === 'r') { openDrawer('recipes'); return; }
        if (k === 'k') { if (it?.src) s.set({ tool: s.tool === 'scissors' ? 'move' : 'scissors', drawer: null, more: [] }); else s.say('pick a photo first, then press K to cut it'); return; }
      }
      if (!it || el.tagName === 'INPUT') return;
      if (k === 'delete' || k === 'backspace') { hit(); act.remove(); } else if (k === ']' || k === '}') act.restack(it.id, e.shiftKey ? 'front' : 'up'); else if (k === '[' || k === '{') act.restack(it.id, e.shiftKey ? 'back' : 'down');
      else if (k === 'h') { const ids = picked().map((i) => i.id); act.patchAll(ids, (i) => ({ flip: !i.flip })); }
      else if (k === 'enter' && it.kind === 'text' && el === document.body) { hit(); s.set({ drawer: null }); setTimeout(() => (document.querySelector('#words-input') as HTMLElement | null)?.focus(), 60); }
      else if (k.startsWith('arrow')) { hit(); const d = e.shiftKey ? 20 : 2, dx = k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0, dy = k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0; act.patchAll(picked().filter((i) => !i.locked).map((i) => i.id), (i) => ({ x: i.x + dx, y: i.y + dy }), 'nudge'); }
    };
    /* write a marker over whatever was on the clipboard, so an old screenshot doesn't come back instead */
    const copy = (e: ClipboardEvent) => { if (typing(e.target) || st().intro || !clip.fresh || !clip.items.length) return; e.preventDefault(); e.clipboardData?.setData('text/plain', clip.id); clip.fresh = false; };
    const paste = (e: ClipboardEvent) => {
      if (typing(e.target) || st().intro) return; const text = (e.clipboardData?.getData('text/plain') ?? '').trim(), f = [...(e.clipboardData?.files ?? [])];
      if (clip.items.length && (clip.fresh || text === clip.id)) { e.preventDefault(); void putDown(); return; }
      if (f.length) { e.preventDefault(); void addFiles(f); return; }
      if (text && !text.startsWith(MARK) && here(st().doc).kind !== 'line') { e.preventDefault(); const c = desk.centre(); act.add(words({ ...defaultText(text.slice(0, 160)), mat: 'cut', c1: MAT.get('cut')!.inks[0], c2: MAT.get('cut')!.inks[1] }, c.x, c.y, text.length > 40 ? 60 : text.length > 14 ? 100 : 150)); }
    };
    const stale = () => { clip.fresh = false; };
    addEventListener('keydown', key); addEventListener('copy', copy); addEventListener('cut', copy); addEventListener('paste', paste); addEventListener('blur', stale);
    return () => { removeEventListener('keydown', key); removeEventListener('copy', copy); removeEventListener('cut', copy); removeEventListener('paste', paste); removeEventListener('blur', stale); };
  }, []);

  /* the things lying on the desk are lit by the same torch as the page */
  useEffect(() => {
    document.documentElement.dataset.dark = String(dark); if (!dark) return; let raf = 0;
    const lit = (e: PointerEvent) => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => document.querySelectorAll<HTMLElement>('[data-lit]').forEach((n) => { const r = n.getBoundingClientRect(), d = Math.hypot(r.x + r.width / 2 - e.clientX, r.y + r.height / 2 - e.clientY) / (Math.min(innerWidth, innerHeight) * 0.36); n.style.setProperty('--lit', String(0.2 + 0.95 / (1 + d * d * 2.4))); })); };
    addEventListener('pointermove', lit, { passive: true }); return () => { removeEventListener('pointermove', lit); cancelAnimationFrame(raf); };
  }, [dark]);

  const D = line ? null : drawer === 'photos' ? PhotosDrawer : drawer === 'keys' ? KeysDrawer : drawer === 'stickers' ? Stickers : drawer === 'words' ? WordsDrawer : drawer === 'tape' ? TapeDrawer : drawer === 'papers' ? PapersDrawer : drawer === 'crayon' ? CrayonDrawer : drawer === 'recipes' ? RecipesDrawer : drawer === 'export' ? ExportDrawer : null;
  const view = line ? 'line' : drawer ?? (many.length ? 'many' : item ? `edit-${item.id}` : 'page'); const paperAt = doc.pages.findIndex((p) => !p.kind);
  return (
    <BoardCtx.Provider value={board}>
      <MotionConfig reducedMotion="user">
        <Desk onBoard={setBoard} />
        <input ref={file} type="file" accept="image/*" multiple hidden data-testid="photos" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void addFiles(f); }} />
        <input ref={pile} type="file" accept="image/*" multiple hidden data-testid="pile" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void hangFiles(f); }} />
        {!intro && (
          <>
            <header className="top">
              <button type="button" className="mark" data-lit aria-label="Binkli, back to the dark room" onClick={() => { setFirst(false); st().set({ intro: true, sel: null, more: [], preview: null, aim: null, drawer: null, tool: 'move' }); }}><ItemThumb it={lettering('Binkli', 'puffy', 'bagel')} px={420} k="mark" /></button>
              <div className="strip" data-lit><Label size={30} disabled={!past.length} onClick={() => st().undo()} title="undo">undo</Label><Label size={30} disabled={!future.length} onClick={() => st().redo()} title="redo">redo</Label></div>
              <div className="strip leaf" data-lit>{line ? <Label size={30} tone="blue" onClick={() => (paperAt < 0 ? act.fresh() : act.go(paperAt))}>notebook</Label> : <>{doc.at > 0 && <Label size={30} onClick={() => act.turn(-1)}>back</Label>}<Label size={30} tone="blue" onClick={() => act.turn(1)}>{doc.at < doc.pages.length - 1 ? 'next page' : 'new page'}</Label></>}<Label size={30} tone="red" onClick={() => st().set({ drawer: drawer === 'export' ? null : 'export', tool: 'move' })}>{drawer === 'export' ? 'done' : 'save'}</Label></div>
            </header>
            {ready && !page.items.length && tool === 'move' && (line ? <button type="button" className="empty" data-pale={PALE.has(page.paper)} onClick={() => pile.current?.click()}><b>drop a pile of photos here</b><span>or tap to choose them</span></button> : <Blank id={page.id} pale={PALE.has(page.paper)} onPick={() => file.current?.click()} />)}
            <Tray onBatch={() => pile.current?.click()} away={narrow && (!!drawer || !!item || (line && page.items.length > 0))} />
            <motion.aside className="panel" aria-label="tools" data-open={!narrow || !!drawer || !!item || (line && page.items.length > 0)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }}>
              <div className="panel-in" key={view}>
                {!line && (drawer || (narrow && item)) && <Word0 short={narrow} onClick={() => { st().set({ drawer: null, tool: 'move' }); if (!drawer) st().select(null); }} />}
                {line ? <LinePanel page={page} /> : D ? <D /> : many.length ? <EditMany items={many} /> : item ? <Edit item={item} /> : <PageDrawer />}
              </div>
            </motion.aside>
          </>
        )}
        <AnimatePresence>{job ? <Working key="job" job={job} /> : note && <Note key={note} text={note} />}</AnimatePresence>
        <AnimatePresence>{ask && <Ask files={ask} />}</AnimatePresence>
        {intro && <Suspense fallback={<div className="intro" />}><Intro first={first} leaving={leaving} onEnter={enter} /></Suspense>}
      </MotionConfig>
    </BoardCtx.Provider>
  );
}
const Word0 = ({ onClick, short }: { onClick: () => void; short: boolean }) => <button type="button" className="word shut" onClick={onClick}><span>{short ? 'done' : 'put it away'}</span></button>;
