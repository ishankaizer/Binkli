import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { Board } from './gl/board';
import { TAPE_PRESETS } from './gl/stock';
import { cloneItem, tape, type Item } from './state/doc';
import { starterPage } from './state/starter';
import { act, here, restore, useStore, type Drawer } from './state/store';
import { Label } from './ui/bits';
import Desk, { NARROW, addFiles } from './ui/Desk';
import { CrayonDrawer, ExportDrawer, PageDrawer, PapersDrawer, RecipesDrawer, Stickers, TapeDrawer, WordsDrawer } from './ui/Drawers';
import Edit from './ui/Edit';
import { BoardCtx, lettering, useMedia } from './ui/engine';
import { ItemThumb } from './ui/Thumbs';

const Intro = lazy(() => import('./ui/Intro'));
const st = useStore.getState;
if (import.meta.env.DEV) (window as unknown as { __s: unknown }).__s = useStore;

const TRAY: { id: Exclude<Drawer, null> | 'photos' | 'torch'; name: string; art: string; r: number }[] = [
  { id: 'photos', name: 'photos', art: 'photos', r: -4 }, { id: 'stickers', name: 'stickers', art: 'stickers', r: 3 }, { id: 'words', name: 'words', art: 'letters', r: -2 }, { id: 'tape', name: 'tape', art: 'tape', r: 5 },
  { id: 'papers', name: 'paper', art: 'papers', r: -3 }, { id: 'crayon', name: 'draw', art: 'crayon', r: 4 }, { id: 'recipes', name: 'recipes', art: 'folders', r: -3 }, { id: 'torch', name: 'torch', art: 'torch', r: 2 },
];
let clip: Item | null = null;

function Tray({ onPhotos, away }: { onPhotos: () => void; away: boolean }) {
  const { drawer, dark } = useStore();
  const press = (id: (typeof TRAY)[number]['id']) => {
    if (id === 'photos') onPhotos();
    else if (id === 'torch') st().set({ dark: !dark });
    else { const open = drawer === id ? null : id; st().set({ drawer: open, tool: open === 'crayon' ? 'crayon' : 'move', preview: null, ...(open === 'crayon' ? { sel: null } : {}) }); }
  };
  return (
    <nav className="tray" data-away={away} aria-label="things to put on the page">
      {TRAY.map((t, i) => (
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

export default function App() {
  const [board, setBoard] = useState<Board | null>(null); const [leaving, setLeaving] = useState(false); const [first, setFirst] = useState(true);
  const { doc, sel, drawer, intro, ready, dark, note, past, future, tool } = useStore(); const page = here(doc), item = page.items.find((i) => i.id === sel) ?? null; const file = useRef<HTMLInputElement>(null); const narrow = useMedia(NARROW);

  useEffect(() => { void restore().then((had) => setFirst(!had)); }, []);
  const enter = (how: 'open' | 'photo') => {
    if (leaving) return; if (how === 'photo') file.current?.click();
    if (how === 'open' && first && !page.items.length) st().edit((d) => ({ ...d, pages: d.pages.map((p, i) => (i === d.at ? { ...p, items: starterPage() } : p)) }));
    setLeaving(true); setTimeout(() => { st().set({ intro: false }); setLeaving(false); }, 1150);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const s = st(), el = e.target as HTMLElement; if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && (el as HTMLInputElement).type !== 'range') { if (e.key === 'Escape') el.blur(); return; }
      if (s.intro) return; const it = here(s.doc).items.find((i) => i.id === s.sel), m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(); const hit = () => e.preventDefault();
      if (m && k === 'z') { hit(); if (e.shiftKey) s.redo(); else s.undo(); } else if (m && k === 'y') { hit(); s.redo(); } else if (m && k === 'd' && it) { hit(); act.duplicate(it.id); }
      else if (m && k === 'c' && it) { clip = it; } else if (m && k === 'x' && it) { clip = it; act.remove(it.id); }
      else if (m) return; else if (e.key === 'Escape') { if (s.tool !== 'move') s.set({ tool: 'move', drawer: s.drawer === 'crayon' ? null : s.drawer }); else if (s.drawer) s.set({ drawer: null }); else s.select(null); }
      else if (k === 't' ) s.set({ dark: !s.dark });
      else if (!it || el.tagName === 'INPUT') return;
      else if (k === 'delete' || k === 'backspace') { hit(); act.remove(it.id); } else if (k === ']') act.restack(it.id, e.shiftKey ? 'front' : 'up'); else if (k === '[') act.restack(it.id, e.shiftKey ? 'back' : 'down');
      else if (k.startsWith('arrow') && !it.locked) { hit(); const d = e.shiftKey ? 20 : 2; act.patch(it.id, { x: it.x + (k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0), y: it.y + (k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0) }, 'nudge'); }
    };
    const paste = (e: ClipboardEvent) => { if (/^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) return; const f = [...(e.clipboardData?.files ?? [])]; if (f.length) { e.preventDefault(); void addFiles(f); } else if (clip && !st().intro) { const c = cloneItem(clip); clip = c; act.add(c); } };
    addEventListener('keydown', key); addEventListener('paste', paste); return () => { removeEventListener('keydown', key); removeEventListener('paste', paste); };
  }, []);

  /* the things lying on the desk are lit by the same torch as the page */
  useEffect(() => {
    document.documentElement.dataset.dark = String(dark); if (!dark) return; let raf = 0;
    const lit = (e: PointerEvent) => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => document.querySelectorAll<HTMLElement>('[data-lit]').forEach((n) => { const r = n.getBoundingClientRect(), d = Math.hypot(r.x + r.width / 2 - e.clientX, r.y + r.height / 2 - e.clientY) / (Math.min(innerWidth, innerHeight) * 0.36); n.style.setProperty('--lit', String(0.2 + 0.95 / (1 + d * d * 2.4))); })); };
    addEventListener('pointermove', lit, { passive: true }); return () => { removeEventListener('pointermove', lit); cancelAnimationFrame(raf); };
  }, [dark]);

  const D = drawer === 'stickers' ? Stickers : drawer === 'words' ? WordsDrawer : drawer === 'tape' ? TapeDrawer : drawer === 'papers' ? PapersDrawer : drawer === 'crayon' ? CrayonDrawer : drawer === 'recipes' ? RecipesDrawer : drawer === 'export' ? ExportDrawer : null;
  const view = drawer ?? (item ? `edit-${item.id}` : 'page');
  return (
    <BoardCtx.Provider value={board}>
      <MotionConfig reducedMotion="user">
        <Desk onBoard={setBoard} />
        <input ref={file} type="file" accept="image/*" multiple hidden data-testid="photos" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void addFiles(f); }} />
        {!intro && (
          <>
            <header className="top">
              <button type="button" className="mark" data-lit aria-label="Binkli, back to the dark room" onClick={() => { setFirst(false); st().set({ intro: true, sel: null, drawer: null, tool: 'move' }); }}><ItemThumb it={lettering('Binkli', 'puffy', 'bagel')} px={420} k="mark" /></button>
              <div className="strip" data-lit><Label size={30} disabled={!past.length} onClick={() => st().undo()} title="undo">undo</Label><Label size={30} disabled={!future.length} onClick={() => st().redo()} title="redo">redo</Label></div>
              <div className="strip leaf" data-lit>{doc.at > 0 && <Label size={30} onClick={() => act.turn(-1)}>back</Label>}<Label size={30} tone="blue" onClick={() => act.turn(1)}>{doc.at < doc.pages.length - 1 ? 'next page' : 'new page'}</Label><Label size={30} tone="red" onClick={() => st().set({ drawer: drawer === 'export' ? null : 'export', tool: 'move' })}>{drawer === 'export' ? 'done' : 'save'}</Label></div>
            </header>
            {ready && !page.items.length && tool === 'move' && <button type="button" className="empty" onClick={() => file.current?.click()}><b>drop a photo here</b><span>or tap to choose one</span></button>}
            <Tray onPhotos={() => file.current?.click()} away={narrow && (!!drawer || !!item)} />
            <motion.aside className="panel" aria-label="tools" data-open={!narrow || !!drawer || !!item} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }}>
              <div className="panel-in" key={view}>
                {(drawer || (narrow && item)) && <Word0 short={narrow} onClick={() => { st().set({ drawer: null, tool: 'move' }); if (!drawer) st().select(null); }} />}
                {D ? <D /> : item ? <Edit item={item} /> : <PageDrawer />}
              </div>
            </motion.aside>
          </>
        )}
        <AnimatePresence>{note && <Note key={note} text={note} />}</AnimatePresence>
        {intro && <Suspense fallback={<div className="intro" />}><Intro first={first} leaving={leaving} onEnter={enter} /></Suspense>}
      </MotionConfig>
    </BoardCtx.Provider>
  );
}
const Word0 = ({ onClick, short }: { onClick: () => void; short: boolean }) => <button type="button" className="word shut" onClick={onClick}><span>{short ? 'done' : 'put it away'}</span></button>;
