import { create } from 'zustand';
import type { Layer } from '../fx';
import type { Material } from './ui';
import type { Recipe } from './recipes';
import { kvGet, kvSet, sweepAssets } from './assets';
import { CUT0, blankPage, cloneItem, fitText, uid, type Doc, type Item, type Page } from './doc';
import { hang } from './line';

export type Drawer = null | 'photos' | 'stickers' | 'words' | 'tape' | 'papers' | 'recipes' | 'crayon' | 'export' | 'keys';
export type Tool = 'move' | 'crayon' | 'scissors' | 'pick';

interface State {
  doc: Doc;
  past: Doc[];
  future: Doc[];
  sel: string | null;
  /** Everything else that is picked up along with `sel`. */
  more: string[];
  drawer: Drawer;
  tool: Tool;
  dark: boolean;
  intro: boolean;
  ready: boolean;
  /** Live "what if" stack while hovering an effect or recipe; never saved. */
  preview: { ids: string[]; stack: Layer[] } | null;
  /** The layer whose spot can be dragged about on the picture itself. */
  aim: string | null;
  /** On the line: change only the chosen photo, not all of them. */
  solo: boolean;
  /** Recipes the person saved. */
  mine: Recipe[];
  /** Effects used lately, newest first. */
  lately: string[];
  /** A pile of files waiting to hear whether they go on this page or on the line. */
  ask: File[] | null;
  /** A long job: "cutting 3 of 12". */
  job: { what: string; at: number; of: number } | null;
  crayon: Material;
  note: string | null;
  flip: { dir: 1 | -1; n: number };
  /** Bumped to cross-fade instead of turning a page. */
  fade: number;

  edit: (f: (d: Doc) => Doc, tag?: string) => void;
  undo: () => void;
  redo: () => void;
  select: (id: string | null, more?: string[]) => void;
  set: (p: Partial<State>) => void;
  say: (s: string) => void;
}

let lastTag = '', lastAt = 0;
const keep = (d: Doc, sel: string | null, more: string[]) => { const ids = new Set(here(d).items.map((i) => i.id)), m = more.filter((i) => ids.has(i)); return sel && ids.has(sel) ? { sel, more: m } : { sel: null, more: [] }; };
export const useStore = create<State>((set, get) => ({
  doc: { pages: [blankPage()], at: 0, desk: 'meadow' },
  past: [], future: [], sel: null, more: [], drawer: null, tool: 'move', dark: false, intro: true, ready: false, preview: null, aim: null, solo: false, mine: [], lately: [], job: null, ask: null,
  crayon: { mat: 'crayon', c1: '#2f49d1', c2: '#2f49d1', size: 16, smooth: 45, taper: 0 }, note: null, flip: { dir: 1, n: 0 }, fade: 0,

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
  undo: () => { const { past, doc, future, sel, more } = get(); const p = past.at(-1); if (!p) return; lastTag = ''; set({ doc: p, past: past.slice(0, -1), future: [doc, ...future], ...keep(p, sel, more), preview: null }); },
  redo: () => { const { past, doc, future, sel, more } = get(); const n = future[0]; if (!n) return; lastTag = ''; set({ doc: n, past: [...past, doc], future: future.slice(1), ...keep(n, sel, more), preview: null }); },
  select: (sel, more = []) => { const s = get(); if (sel !== s.sel || more.length || s.more.length) set({ sel, more: more.filter((i) => i !== sel), preview: null, aim: null, tool: s.tool === 'crayon' ? 'crayon' : 'move' }); },
  set: (p) => set(p),
  say: (note) => { set({ note }); setTimeout(() => { if (get().note === note) set({ note: null }); }, 3200); },
}));

export const here = (d: Doc): Page => d.pages[d.at] ?? d.pages[0];
const onPage = (d: Doc, f: (items: Item[]) => Item[]): Doc => ({ ...d, pages: d.pages.map((p, i) => (i === d.at ? hang({ ...p, items: f(p.items) }) : p)) });
const st = () => useStore.getState();
const one = (i: Item, p: Partial<Item> | ((i: Item) => Partial<Item>)) => { const q = typeof p === 'function' ? p(i) : p, n = { ...i, ...q }; return 'text' in q || 'em' in q ? fitText(n) : n; };
/** Ids of everything picked up right now, bottom to top. */
export const picked = () => { const s = st(), ids = new Set([s.sel, ...s.more]); return here(s.doc).items.filter((i) => ids.has(i.id)); };
/** Who follows when this one's look changes: the whole line, or everything picked. */
export const followers = (id: string): string[] => {
  const s = st(), p = here(s.doc); if (p.kind === 'line') { if (s.solo) return [id]; const l = p.items.filter((i) => !i.own).map((i) => i.id); return l.length ? l : [id]; }
  return s.more.length ? [s.sel!, ...s.more] : [id];
};

export const act = {
  add: (...items: Item[]) => { st().edit((d) => onPage(d, (l) => [...l, ...items])); st().select(items.at(-1)!.id); },
  patch: (id: string, p: Partial<Item> | ((i: Item) => Partial<Item>), tag?: string) =>
    st().edit((d) => onPage(d, (l) => l.map((i) => (i.id === id ? one(i, p) : i))), tag && `${tag}:${id}`),
  patchAll: (ids: string[], p: (i: Item) => Partial<Item>, tag?: string) => { const s = new Set(ids); st().edit((d) => onPage(d, (l) => l.map((i) => (s.has(i.id) ? one(i, p(i)) : i))), tag); },
  /** Change effects or edges. Whatever this item ends up with, its followers get too. */
  look: (id: string, p: (i: Item) => Partial<Pick<Item, 'stack' | 'finish'>>, tag?: string) => {
    const it = here(st().doc).items.find((i) => i.id === id); if (!it) return; const q = p(it), ids = followers(id), line = here(st().doc).kind === 'line', solo = line && st().solo;
    act.patchAll(ids, (i) => (i.kind === 'tape' && 'finish' in q && i.id !== id ? {} : { ...q, ...(solo ? { own: true } : {}) }), tag && `${tag}:${id}`);
  },
  remove: (id?: string) => {
    const ids = new Set(id && id !== st().sel ? [id] : picked().map((i) => i.id)); if (!ids.size) return; st().edit((d) => onPage(d, (l) => l.filter((i) => !ids.has(i.id)))); if (ids.has(st().sel ?? '')) st().select(null);
  },
  duplicate: (id?: string) => { const l = id && id !== st().sel ? here(st().doc).items.filter((i) => i.id === id) : picked(); if (l.length) act.drop(l.map((i) => cloneItem(i))); },
  /** Add several and leave them all picked up. */
  drop: (items: Item[], tag?: string) => { st().edit((d) => onPage(d, (l) => [...l, ...items]), tag); st().select(items.at(-1)!.id, items.map((i) => i.id)); },
  restack: (id: string, to: 'front' | 'back' | 'up' | 'down') => st().edit((d) => onPage(d, (l) => {
    const ids = new Set(picked().map((i) => i.id)); if (ids.size > 1 && (to === 'front' || to === 'back')) { const a = l.filter((x) => ids.has(x.id)), b = l.filter((x) => !ids.has(x.id)); return to === 'front' ? [...b, ...a] : [...a, ...b]; }
    const i = l.findIndex((x) => x.id === id); if (i < 0) return l;
    const j = to === 'front' ? l.length - 1 : to === 'back' ? 0 : Math.max(0, Math.min(l.length - 1, i + (to === 'up' ? 1 : -1)));
    if (i === j) return l; const n = [...l]; n.splice(j, 0, ...n.splice(i, 1)); return n;
  })),
  page: (p: Partial<Page>, tag?: string) => st().edit((d) => ({ ...d, pages: d.pages.map((q, i) => (i === d.at ? hang({ ...q, ...p }) : q)) }), tag),
  /** Go to page `at`. Turning paper only makes sense between two sheets of paper. */
  go: (at: number) => {
    const { doc, edit, set, flip, fade } = st(); if (at === doc.at || !doc.pages[at]) return;
    set({ ...(doc.pages[at].kind || here(doc).kind ? { fade: fade + 1 } : { flip: { dir: at > doc.at ? 1 : -1, n: flip.n + 1 } }), sel: null, more: [], preview: null, aim: null, solo: false, tool: 'move' });
    edit((d) => ({ ...d, at }), 'turn');
  },
  turn: (dir: 1 | -1) => {
    const { doc } = st(); const at = doc.at + dir; if (at < 0) return;
    if (at >= doc.pages.length) act.fresh(); else act.go(at);
  },
  /** Flip to a clean sheet. The old page stays in the notebook. */
  fresh: () => {
    const { doc, edit, set, flip, fade } = st(); const cur = here(doc), last = doc.pages.filter((p) => !p.kind).at(-1) ?? cur;
    set({ ...(cur.kind ? { fade: fade + 1 } : { flip: { dir: 1, n: flip.n + 1 } }), sel: null, more: [], preview: null, aim: null, solo: false, tool: 'move' });
    edit((d) => ({ ...d, pages: [...d.pages.slice(0, d.at + 1), blankPage(last.paper, last.crumple), ...d.pages.slice(d.at + 1)], at: d.at + 1 }));
  },
  binPage: () => {
    const { doc, edit, set, flip, fade } = st(); const cur = here(doc), only = doc.pages.length === 1, next = only ? null : doc.pages.filter((_, i) => i !== doc.at)[Math.min(doc.at, doc.pages.length - 2)];
    set({ ...(cur.kind || next?.kind ? { fade: fade + 1 } : { flip: { dir: 1, n: flip.n + 1 } }), sel: null, more: [], preview: null, aim: null, solo: false });
    edit((d) => (only ? { ...d, pages: [blankPage(cur.paper, cur.crumple)], at: 0 } : { ...d, pages: d.pages.filter((_, i) => i !== d.at), at: Math.min(d.at, d.pages.length - 2) }));
  },
  /** Peg photos on the line: the one we're looking at, or a new one. */
  line: (items: Item[]) => {
    const s = st(), cur = here(s.doc);
    if (cur.kind === 'line') { const ref = cur.items.find((i) => !i.own); s.edit((d) => onPage(d, (l) => [...l, ...items.map((i) => (ref ? { ...i, stack: ref.stack, finish: ref.finish } : i))])); return; }
    s.set({ fade: s.fade + 1, sel: null, more: [], drawer: null, preview: null, aim: null, solo: false, tool: 'move', intro: false });
    const page = hang({ id: uid(), kind: 'line', paper: cur.paper, crumple: cur.crumple, items, cut: { ...CUT0 } });
    s.edit((d) => { const blank = !here(d).items.length && !here(d).kind; return blank ? { ...d, pages: d.pages.map((p, i) => (i === d.at ? page : p)) } : { ...d, pages: [...d.pages.slice(0, d.at + 1), page, ...d.pages.slice(d.at + 1)], at: d.at + 1 }; });
  },
  /** Facts the app worked out by itself; not something to undo. */
  learn: (src: string, p: Partial<Item>) => useStore.setState((s) => ({ doc: { ...s.doc, pages: s.doc.pages.map((q) => (q.items.some((i) => i.src === src) ? { ...q, items: q.items.map((i) => (i.src === src ? { ...i, ...p } : i)) } : q)) } })),
  /** Move a photo along the line. With `at` it floats under the finger while the others make room. */
  queue: (id: string, to: number, at: { x: number; y: number } | null, tag: string) => st().edit((d) => ({ ...d, pages: d.pages.map((p, i) => {
    if (i !== d.at) return p; const l = [...p.items], f = l.findIndex((x) => x.id === id); if (f < 0) return p; const [it] = l.splice(f, 1); l.splice(to, 0, at ? { ...it, ...at } : it); return hang({ ...p, items: l }, at ? id : undefined);
  }) }), tag),
  used: (fx: string) => { const l = [fx, ...st().lately.filter((x) => x !== fx)].slice(0, 6); st().set({ lately: l }); void kvSet('lately', l); },
  saveRecipe: (r: Recipe) => { const l = [r, ...st().mine]; st().set({ mine: l }); void kvSet('recipes', l); },
  binRecipe: (id: string) => { const l = st().mine.filter((r) => r.id !== id); st().set({ mine: l }); void kvSet('recipes', l); },
};

/** Autosave: debounced, and restored on the next visit. */
export async function restore(): Promise<boolean> {
  const [d, mine, lately] = await Promise.all([kvGet<Doc>('doc'), kvGet<Recipe[]>('recipes'), kvGet<string[]>('lately')]);
  if (Array.isArray(mine)) useStore.setState({ mine }); if (Array.isArray(lately)) useStore.setState({ lately });
  const ok = !!d && Array.isArray(d.pages) && d.pages.length > 0;
  if (ok) {
    useStore.setState({ doc: d });
    const used = new Set<string>();
    d.pages.forEach((p) => p.items.forEach((i) => { for (const a of [i.src, i.mask, i.subject]) if (a) used.add(a); }));
    if (d.deskSrc) used.add(d.deskSrc);
    void sweepAssets(used);
  }
  let t = 0;
  useStore.subscribe((s, p) => { if (s.doc !== p.doc) { clearTimeout(t); t = window.setTimeout(() => void kvSet('doc', s.doc), 500); } });
  window.addEventListener('pagehide', () => void kvSet('doc', useStore.getState().doc));
  return ok;
}
