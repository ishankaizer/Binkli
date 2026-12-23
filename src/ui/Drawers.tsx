import { useEffect, useMemo, useState } from 'react';
import { MAT, MATERIALS } from '../gl/materials';
import { PAPER_PRESETS, TAPE_PRESETS } from '../gl/stock';
import { defaultText } from '../gl/type';
import { putAsset } from '../state/assets';
import { DESKS, FIN, PAPERS, paper, sticker, tape, words, type DeskKind, type Item, type Page } from '../state/doc';
import { FORMATS, itemBlob, pageBlob, pageTex, save } from '../state/export';
import { RECIPES, cook } from '../state/recipes';
import { act, here, useStore } from '../state/store';
import { Head, Label, Paint, Slider, Word } from './bits';
import { MatGrid } from './Edit';
import { useBoard, useRender } from './engine';
import { ItemThumb, Peel, StackThumb, Swatch } from './Thumbs';

const st = useStore.getState;
const SHEET: [string, number][] = [['cat-pink', 0.875], ['trex', 0.99], ['tomato', 1.016], ['star-face', 0.889], ['shark-toilet', 0.655], ['monkey-red', 0.966], ['monkey-yellow', 0.983], ['frog', 1.68], ['dragon-blue', 1.16], ['caterpillar-clown', 1.056], ['fish-ok', 1.065], ['fish-starburst', 1.506], ['fishman-run', 1.362], ['tiger-fat', 1.183], ['tiger-leap', 1.194], ['nugget', 0.967], ['monster-eye', 0.898], ['sponge-doodle', 1.275], ['worm-1', 2.13], ['worm-2', 3.28], ['worm-4', 1.55]];

export function Stickers() {
  const [coat, setCoat] = useState<'gloss' | 'holo' | 'puffy' | 'glitter'>('gloss');
  return <section><Head>stickers</Head><p className="aside">tap one, or peel it off and drag it over</p>
    <div className="words">{(['gloss', 'holo', 'puffy', 'glitter'] as const).map((c) => <Word key={c} on={c === coat} onClick={() => setCoat(c)}>{c}</Word>)}</div>
    <div className="grid sheet">{SHEET.map(([n, a], i) => { const it = { ...sticker(`/art/stickers/${n}.webp`, a, 0, 0), seed: i, rot: 0, finish: { ...FIN.sticker, coat } }; return <Peel key={n} name={`${n.replace(/-/g, ' ')} sticker`} make={() => ({ ...sticker(`/art/stickers/${n}.webp`, a, 0, 0), finish: { ...FIN.sticker, coat } })}><ItemThumb it={it} px={210} /></Peel>; })}</div>
    <label className="filebtn word"><span>make one from your own picture</span><input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const { loadPic } = await import('../state/assets'); try { const src = await putAsset(f), p = await loadPic(src); act.add({ ...sticker(src, p.w / p.h, 800, 560, 340) }); st().set({ drawer: null, tool: 'pick' }); st().say('now tap the thing you want to keep'); } catch { st().say("couldn't open that one"); } }} /></label></section>;
}
const SAY: [string, string, string][] = [['weird', 'puffy', 'bagel'], ['oh no', 'balloon', 'climate'], ['LOVE', 'chrome', 'chango'], ['hiya!', 'cut', 'dyna'], ['nope', 'fur', 'bagel'], ['yum', 'jelly', 'bagel'], ['best day', 'stitched', 'pacifico'], ['open late', 'neon', 'shantell'], ['WOW', 'block', 'anton'], ['dear diary', 'crayon', 'brush'], ['exhibit a', 'label', 'anton'], ['squish', 'clay', 'dyna']];
export function WordsDrawer() {
  return <section><Head>words</Head><p className="aside">pick one, then write whatever you like</p><div className="grid says">{SAY.map(([v, m, f]) => { const mk = () => words({ ...defaultText(v), mat: m, font: f, c1: MAT.get(m)!.inks[0], c2: MAT.get(m)!.inks[1] }, 0, 0, v.length > 6 ? 120 : 170); return <Peel key={v} name={`${v} in ${MAT.get(m)!.name}`} make={mk}><ItemThumb it={{ ...mk(), rot: 0, seed: 3 }} k={`say|${v}|${m}|${f}`} px={260} /></Peel>; })}</div></section>;
}
export const TapeDrawer = () => <section><Head>tape</Head><p className="aside">pull off a strip</p><div className="grid tapes">{TAPE_PRESETS.map((p) => <Peel key={p.name} name={`${p.name} tape`} make={() => tape(p.stock, 0, 0)}><ItemThumb it={{ ...tape(p.stock, 0, 0), seed: 2, rot: 0 }} px={300} /></Peel>)}</div></section>;
export const PapersDrawer = () => <section><Head>paper scraps</Head><p className="aside">torn on the way out of the drawer</p><div className="grid papers">{PAPER_PRESETS.map((p) => <Peel key={p.name} name={`${p.name} paper`} make={() => paper(p.stock, 0, 0)}><ItemThumb it={{ ...paper(p.stock, 0, 0), seed: 5, rot: 0 }} px={220} /></Peel>)}</div></section>;

export function CrayonDrawer() {
  const { crayon, tool } = useStore(), m = MAT.get(crayon.mat) ?? MATERIALS[0], put = (p: Partial<typeof crayon>) => st().set({ crayon: { ...crayon, ...p } });
  return <section><Head>draw</Head><p className="aside">scribble on the page. it doesn't have to be crayon</p><Label tone={tool === 'crayon' ? 'red' : 'blue'} onClick={() => st().set({ tool: tool === 'crayon' ? 'move' : 'crayon' })}>{tool === 'crayon' ? 'stop drawing' : 'keep drawing'}</Label>
    <Slider label="how fat" min={4} max={90} def={16} value={crayon.size} onChange={(size) => put({ size })} /><Paint label={m.labels?.[0] ?? 'colour'} value={crayon.c1} onChange={(c1) => put({ c1 })} />{m.labels?.[1] && <Paint label={m.labels[1]} value={crayon.c2} onChange={(c2) => put({ c2 })} />}
    <MatGrid value={crayon.mat} onPick={(mat) => put({ mat, c1: MAT.get(mat)!.inks[0], c2: MAT.get(mat)!.inks[1], size: ['puffy', 'balloon', 'chrome', 'jelly', 'fur', 'block', 'clay', 'neon', 'stitched', 'cut', 'label'].includes(mat) ? Math.max(38, crayon.size) : crayon.size })} /></section>;
}

export function RecipesDrawer() {
  const { doc, sel } = useStore(); const items = here(doc).items; const it = items.find((i) => i.id === sel) ?? [...items].reverse().find((i) => i.kind === 'photo') ?? null;
  useEffect(() => () => st().set({ preview: null }), []);
  return <section><Head>recipes</Head><p className="aside">{it ? 'hover to try one on, tap to keep it' : 'put a photo on the page first, then come back'}</p><div className="folders">{RECIPES.map((r) => <Folder key={r.id} r={r} it={it} />)}</div></section>;
}
function Folder({ r, it }: { r: (typeof RECIPES)[number]; it: Item | null }) {
  const stack = useMemo(() => cook(r), [r]);
  return <button type="button" className="folder" disabled={!it} onPointerEnter={(e) => it && e.pointerType === 'mouse' && st().set({ preview: { id: it.id, stack } })} onPointerLeave={() => st().set({ preview: null })} onClick={() => { if (!it) return; st().set({ preview: null }); act.patch(it.id, { stack: cook(r) }); st().say(`${r.name}. nice.`); }}>
    <span className="folder-art">{it && <span className="folder-slip"><StackThumb k={r.id} it={it} stack={stack} /></span>}<img src={`/folders/${r.folder}.png`} alt="" draggable={false} loading="lazy" /></span><b>{r.name}</b><i>{r.note}</i></button>;
}

export function ExportDrawer() {
  const board = useBoard(), { doc, sel, dark } = useStore(), page = here(doc), item = page.items.find((i) => i.id === sel) ?? null; const [fmt, setFmt] = useState(FORMATS[0]); const [torch, setTorch] = useState(dark); const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<void>) => { if (busy) return; setBusy(true); await new Promise((r) => setTimeout(r, 40)); try { await f(); } catch (e) { console.warn(e); st().say("that didn't work. try a smaller size"); } finally { setBusy(false); } };
  const key = `x|${fmt.id}|${torch}|${doc.desk}|${doc.deskSrc ?? ''}|${JSON.stringify(page)}`; const ref = useRender(key, async (b) => { await b.load(page.items); return pageTex(b, page, fmt, torch, 560 / Math.max(fmt.w, fmt.h)); });
  return <section><Head>take it home</Head><div className="proof" data-f={fmt.id}><canvas ref={ref} /></div>
    <div className="words">{FORMATS.map((f) => <Word key={f.id} on={f.id === fmt.id} title={f.note} onClick={() => setFmt(f)}>{f.name}</Word>)}</div><div className="words"><Word on={torch} onClick={() => setTorch(!torch)}>by torchlight</Word><span className="aside">{fmt.note} png</span></div>
    <div className="row"><Label tone="red" disabled={busy || !board} onClick={() => void run(async () => { save(await pageBlob(board!, page, fmt, torch), `binkli-${fmt.id}.png`); st().say('saved to your downloads'); })}>{busy ? 'developing' : 'save picture'}</Label><Label tone="blue" disabled={busy || !board} onClick={() => void run(async () => { await navigator.clipboard.write([new ClipboardItem({ 'image/png': pageBlob(board!, page, fmt, torch) })]); st().say('copied'); })}>copy</Label></div>
    {item && <><Head>just this one</Head><p className="aside">the thing you picked, on its own, see-through behind</p><Label disabled={busy || !board} onClick={() => void run(async () => { save(await itemBlob(board!, item), 'binkli-cutout.png'); st().say('saved to your downloads'); })}>save cut-out</Label></>}</section>;
}

function PageThumb({ page }: { page: Page }) {
  const { desk, deskSrc } = useStore((s) => s.doc); void desk; void deskSrc;
  const ref = useRender(`pg|${JSON.stringify(page)}`, async (b) => { await b.load(page.items); return b.renderPage(page, 176, 123, { x: 800, y: 560, z: 0.11 }, { bare: true }); }); return <canvas ref={ref} />;
}
export function PageDrawer() {
  const { doc } = useStore(), page = here(doc);
  const ownDesk = async (f?: File) => { if (!f) return; try { const src = await putAsset(f); await import('../state/assets').then((m) => m.loadPic(src)); st().edit((d) => ({ ...d, desk: 'custom', deskSrc: src })); } catch { st().say("couldn't open that one"); } };
  return (
    <>
      <section><Head>notebook paper</Head><div className="grid sw">{PAPERS.map((p) => <button key={p.id} type="button" className="thing" aria-pressed={p.id === page.paper} onClick={() => act.page({ paper: p.id })}><span className="chipart"><Swatch kind="paper" paper={p.id} desk="felt" /></span><b>{p.name}</b></button>)}</div><Slider label="scrunched" min={0} max={100} def={45} value={page.crumple} onChange={(crumple) => act.page({ crumple }, 'crumple')} /></section>
      <section><Head>behind the notebook</Head><div className="grid sw">{DESKS.filter((d) => d.id !== 'custom').map((d) => <button key={d.id} type="button" className="thing" aria-pressed={d.id === doc.desk} onClick={() => st().edit((x) => ({ ...x, desk: d.id as DeskKind }))}><span className="chipart"><Swatch kind="desk" paper="plain" desk={d.id} /></span><b>{d.name}</b></button>)}
        <label className="thing filebtn" data-on={doc.desk === 'custom'}><span className="chipart">{doc.deskSrc ? <Swatch kind="desk" paper="plain" desk="custom" src={doc.deskSrc} /> : <em>+</em>}</span><b>your own</b><input type="file" accept="image/*" onChange={(e) => void ownDesk(e.target.files?.[0])} /></label></div></section>
      <section><Head>pages</Head><div className="pages">{doc.pages.map((p, i) => <button key={p.id} type="button" className="pagelet" aria-pressed={i === doc.at} aria-label={`page ${i + 1}`} onClick={() => { if (i === doc.at) return; const s = st(); s.set({ flip: { dir: i > doc.at ? 1 : -1, n: s.flip.n + 1 }, sel: null }); s.edit((d) => ({ ...d, at: i }), 'turn'); }}><PageThumb page={p} /></button>)}</div>
        <div className="row"><Label tone="blue" onClick={act.fresh}>fresh page</Label><Label tone="black" onClick={act.binPage}>bin this page</Label></div></section>
    </>
  );
}
