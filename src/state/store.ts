import { create } from 'zustand';
import type { Layer } from '../fx';
import type { Material } from './ui';
import { kvGet, kvSet, sweepAssets } from './assets';
import { blankPage, cloneItem, fitText, type Doc, type Item, type Page } from './doc';

export type Drawer = null | 'stickers' | 'words' | 'tape' | 'papers' | 'recipes' | 'crayon' | 'export';
export type Tool = 'move' | 'crayon' | 'scissors' | 'pick';

interface State {
  doc: Doc;
  past: Doc[];
  future: Doc[];
  sel: string | null;
  drawer: Drawer;
  tool: Tool;
  dark: boolean;
  intro: boolean;
  ready: boolean;
  /** Live "what if" stack while hovering an effect or recipe; never saved. */
  preview: { id: string; stack: Layer[] } | null;
  crayon: Material;
  note: string | null;
  flip: { dir: 1 | -1; n: number };

  edit: (f: (d: Doc) => Doc, tag?: string) => void;
  undo: () => void;
  redo: () => void;
  select: (id: string | null) => void;
  set: (p: Partial<State>) => void;
  say: (s: string) => void;
}

let lastTag = '', lastAt = 0;
export const useStore = create<State>((set, get) => ({
  doc: { pages: [blankPage()], at: 0, desk: 'meadow' },
  past: [], future: [], sel: null, drawer: null, tool: 'move', dark: false, intro: true, ready: false, preview: null,
  crayon: { mat: 'crayon', c1: '#2f49d1', c2: '#2f49d1', size: 16 }, note: null, flip: { dir: 1, n: 0 },

  /** One undo step per call; calls sharing a `tag` in quick succession (slider drags) merge into one. */
  edit: (f, tag) => {
    const { doc, past } = get();
    const next = f(doc);
    if (next === doc) return;
    const now = performance.now();
    const merge = !!tag && tag === lastTag && (tag.startsWith('g:') || now - lastAt < 900);   // g: = one pointer gesture
    lastTag = tag ?? ''; lastAt = now;
    set({ doc: next, past: merge ? past : [...past.slice(-79), doc], future: [] });
  },
  undo: () => { const { past, doc, future, sel } = get(); const p = past.at(-1); if (!p) return; lastTag = ''; set({ doc: p, past: past.slice(0, -1), future: [doc, ...future], sel: here(p).items.some((i) => i.id === sel) ? sel : null, preview: null }); },
  redo: () => { const { past, doc, future, sel } = get(); const n = future[0]; if (!n) return; lastTag = ''; set({ doc: n, past: [...past, doc], future: future.slice(1), sel: here(n).items.some((i) => i.id === sel) ? sel : null, preview: null }); },
  select: (sel) => { if (sel !== get().sel) set({ sel, preview: null, tool: get().tool === 'crayon' ? 'crayon' : 'move' }); },
  set: (p) => set(p),
  say: (note) => { set({ note }); setTimeout(() => { if (get().note === note) set({ note: null }); }, 3200); },
}));

export const here = (d: Doc): Page => d.pages[d.at] ?? d.pages[0];
const onPage = (d: Doc, f: (items: Item[]) => Item[]): Doc => ({ ...d, pages: d.pages.map((p, i) => (i === d.at ? { ...p, items: f(p.items) } : p)) });
const st = () => useStore.getState();

export const act = {
  add: (...items: Item[]) => { st().edit((d) => onPage(d, (l) => [...l, ...items])); st().select(items.at(-1)!.id); },
  patch: (id: string, p: Partial<Item> | ((i: Item) => Partial<Item>), tag?: string) =>
    st().edit((d) => onPage(d, (l) => l.map((i) => { if (i.id !== id) return i; const q = typeof p === 'function' ? p(i) : p; const n = { ...i, ...q }; return 'text' in q || 'em' in q ? fitText(n) : n; })), tag && `${tag}:${id}`),
  remove: (id: string) => { st().edit((d) => onPage(d, (l) => l.filter((i) => i.id !== id))); if (st().sel === id) st().select(null); },
  duplicate: (id: string) => { const it = here(st().doc).items.find((i) => i.id === id); if (it) act.add(cloneItem(it)); },
  restack: (id: string, to: 'front' | 'back' | 'up' | 'down') => st().edit((d) => onPage(d, (l) => {
    const i = l.findIndex((x) => x.id === id); if (i < 0) return l;
    const j = to === 'front' ? l.length - 1 : to === 'back' ? 0 : Math.max(0, Math.min(l.length - 1, i + (to === 'up' ? 1 : -1)));
    if (i === j) return l; const n = [...l]; n.splice(j, 0, ...n.splice(i, 1)); return n;
  })),
  page: (p: Partial<Page>, tag?: string) => st().edit((d) => ({ ...d, pages: d.pages.map((q, i) => (i === d.at ? { ...q, ...p } : q)) }), tag),
  turn: (dir: 1 | -1) => {
    const { doc, edit, set, flip } = st(); const at = doc.at + dir;
    if (at < 0) return;
    set({ flip: { dir, n: flip.n + 1 }, sel: null, preview: null, tool: 'move' });
    const cur = here(doc);
    if (at >= doc.pages.length) edit((d) => ({ ...d, pages: [...d.pages, blankPage(cur.paper, cur.crumple)], at }));
    else edit((d) => ({ ...d, at }), 'turn');
  },
  /** Flip to a clean sheet. The old page stays in the notebook. */
  fresh: () => {
    const { doc, edit, set, flip } = st(); const cur = here(doc);
    set({ flip: { dir: 1, n: flip.n + 1 }, sel: null, preview: null, tool: 'move' });
    edit((d) => ({ ...d, pages: [...d.pages.slice(0, d.at + 1), blankPage(cur.paper, cur.crumple), ...d.pages.slice(d.at + 1)], at: d.at + 1 }));
  },
  binPage: () => {
    const { doc, edit, set, flip } = st(); const cur = here(doc);
    set({ flip: { dir: 1, n: flip.n + 1 }, sel: null, preview: null });
    edit((d) => (d.pages.length === 1 ? { ...d, pages: [blankPage(cur.paper, cur.crumple)], at: 0 } : { ...d, pages: d.pages.filter((_, i) => i !== d.at), at: Math.min(d.at, d.pages.length - 2) }));
  },
};

/** Autosave: debounced, and restored on the next visit. */
export async function restore(): Promise<boolean> {
  const d = await kvGet<Doc>('doc');
  const ok = !!d && Array.isArray(d.pages) && d.pages.length > 0;
  if (ok) {
    useStore.setState({ doc: d });
    const used = new Set<string>();
    d.pages.forEach((p) => p.items.forEach((i) => { if (i.src) used.add(i.src); if (i.mask) used.add(i.mask); }));
    if (d.deskSrc) used.add(d.deskSrc);
    void sweepAssets(used);
  }
  let t = 0;
  useStore.subscribe((s, p) => { if (s.doc !== p.doc) { clearTimeout(t); t = window.setTimeout(() => void kvSet('doc', s.doc), 500); } });
  window.addEventListener('pagehide', () => void kvSet('doc', useStore.getState().doc));
  return ok;
}
